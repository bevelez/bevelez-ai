// SOLSTICE VAULT & CAUSTIC SANCTUM — Blender 4.5 Classical Flooded Sanctuary Architecture,
// 2K Travertine Marble & Mossy Paver PBR, C++20 3-Bounce GI Lightmap & 3D L1 SH Probes,
// Real Botanical 3x2 Atlas Ivy, Golden Mediterranean Sky Dome, Volumetric Skylight Sunbeams,
// Restrained Waterline Caustics & HalfFloat ACES Filmic + Clamped Unsharp Mask Post-Processing.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';
import {
  loadGIBake,
  GLSL_SAMPLE_GI_LIGHTMAP,
  GLSL_SAMPLE_SH_PROBES,
  floatToHalf
} from '../tools/gi-baker/gi_loader.js';
import {
  buildSolsticeTempleGeometryData,
  PROBE_BOUNDS
} from './geometry.js';

export const MAX_RIPPLES = 16;

export const GI_MODES = Object.freeze([
  { id: 'full',   label: 'GI: C++ 3-BOUNCE [G]', short: 'FULL C++ 3-BOUNCE GI', splitX: 0.0,  intensity: 1.0 },
  { id: 'split',  label: 'GI: SPLIT COMPARE [G]', short: 'SPLIT: DIRECT | C++ GI', splitX: 0.5,  intensity: 1.0 },
  { id: 'direct', label: 'GI: DIRECT ONLY [G]',   short: 'DIRECT SUN ONLY',        splitX: 1.05, intensity: 0.0 }
]);

export const LIGHTING_MOODS = Object.freeze({
  golden: {
    id: 'golden',
    label: 'Golden Hour',
    moodIndex: 0.0,
    defaultElevation: 23,
    azimuthDeg: 38,
    sunColor: new THREE.Color(0xffba54),
    sunIntensity: 6.75,
    hemiSky: new THREE.Color(0x244982),
    hemiGround: new THREE.Color(0x0c1424),
    hemiIntensity: 0.22,
    fogColor: new THREE.Color(0x9a7852),
    fogDensity: 0.0052,
    causticColor: new THREE.Color(0xffd47a),
    beamColor: new THREE.Color(0xffc052),
    beamOpacity: 0.62,
    waterTint: new THREE.Color(0x0e3d42),
    waterDeepTint: new THREE.Color(0x041620),
    giTint: new THREE.Color(1.04, 0.92, 0.80),
    exposureBias: 1.08,
    envIntensity: 0.52,
    rainAmount: 0.0
  },
  storm: {
    id: 'storm',
    label: 'Storm Rain',
    moodIndex: 1.0,
    defaultElevation: 40,
    azimuthDeg: 48,
    sunColor: new THREE.Color(0xa6d2ee),
    sunIntensity: 4.15,
    hemiSky: new THREE.Color(0x38546e),
    hemiGround: new THREE.Color(0x121c26),
    hemiIntensity: 0.42,
    fogColor: new THREE.Color(0x283c4c),
    fogDensity: 0.0080,
    causticColor: new THREE.Color(0x78dcf8),
    beamColor: new THREE.Color(0x8ecbe8),
    beamOpacity: 0.36,
    waterTint: new THREE.Color(0x0b2c3d),
    waterDeepTint: new THREE.Color(0x03111c),
    giTint: new THREE.Color(0.52, 0.72, 0.90),
    exposureBias: 1.18,
    envIntensity: 0.52,
    rainAmount: 1.0
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight Moon',
    moodIndex: 2.0,
    defaultElevation: 46,
    azimuthDeg: 28,
    sunColor: new THREE.Color(0x8ec0ff),
    sunIntensity: 4.05,
    hemiSky: new THREE.Color(0x193158),
    hemiGround: new THREE.Color(0x080f1c),
    hemiIntensity: 0.28,
    fogColor: new THREE.Color(0x0a1528),
    fogDensity: 0.0064,
    causticColor: new THREE.Color(0x6ec4ff),
    beamColor: new THREE.Color(0x78b8ff),
    beamOpacity: 0.44,
    waterTint: new THREE.Color(0x061b30),
    waterDeepTint: new THREE.Color(0x020b18),
    giTint: new THREE.Color(0.34, 0.56, 0.92),
    exposureBias: 1.24,
    envIntensity: 0.44,
    rainAmount: 0.0
  }
});

// 10-gate architectural FPV time-trial circuit strictly verified in open airspace
export const CIRCUIT_GATES = Object.freeze([
  { id: 1,  name: 'SOUTH NAVE ENTRY',    pos: [0.0,   2.2,  26.0], dir: [0.0,   0.0, -1.0], radius: 4.3 },
  { id: 2,  name: 'SOLSTICE MONOLITH',   pos: [0.0,   3.0,   0.0], dir: [0.0,   0.0, -1.0], radius: 4.0 },
  { id: 3,  name: 'NORTH NAVE SKIM',     pos: [0.0,   1.6, -34.0], dir: [0.0,   0.0, -1.0], radius: 4.3 },
  { id: 4,  name: 'NORTH PORTAL ARCH',   pos: [0.0,   4.4, -62.0], dir: [-0.25, 0.0, -0.97], radius: 4.6 },
  { id: 5,  name: 'WEST CRYPT NORTH',    pos: [-17.8, 3.6, -42.0], dir: [0.0,   0.0,  1.0], radius: 3.7 },
  { id: 6,  name: 'WEST CRYPT COLONNADE',pos: [-17.8, 2.8,   0.0], dir: [0.0,   0.0,  1.0], radius: 3.7 },
  { id: 7,  name: 'SOUTH APSE SWEEP',    pos: [-8.0,  4.8,  56.0], dir: [0.82,  0.0,  0.57], radius: 4.6 },
  { id: 8,  name: 'EAST CRYPT ARCH',     pos: [17.8,  3.5,  28.0], dir: [0.0,   0.0, -1.0], radius: 3.7 },
  { id: 9,  name: 'OCULUS CROWN',        pos: [0.0,  14.2,  -4.0], dir: [0.0,  -0.25, 0.97], radius: 4.6 },
  { id: 10, name: 'SANCTUARY FINISH',    pos: [0.0,   3.2,  48.0], dir: [0.0,   0.0,  1.0], radius: 4.6 }
]);

// ============================================================================
// Procedural Fallback Textures (Zero-Pop Instant Frame-0 Before Nano Banana JPEGs)
// ============================================================================
function createProceduralConcreteFallback(size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const plank = Math.floor((y / size) * 8);
    const seamY = (y % Math.floor(size / 8)) < 2 ? 0.78 : 1.0;
    for (let x = 0; x < size; x++) {
      const h = Math.sin(x * 0.17 + plank * 4.3) * 0.5 + 0.5;
      const g = Math.sin(x * 0.65 + y * 0.25) * 0.04;
      const base = (0.72 + (h - 0.5) * 0.08 + g) * seamY;
      const o = (y * size + x) * 4;
      data[o + 0] = Math.min(255, Math.max(0, Math.round(base * 212)));
      data[o + 1] = Math.min(255, Math.max(0, Math.round(base * 204)));
      data[o + 2] = Math.min(255, Math.max(0, Math.round(base * 188)));
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createProceduralMossTileFallback(size = 128) {
  const data = new Uint8Array(size * size * 4);
  const cell = Math.floor(size / 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = x % cell;
      const gy = y % cell;
      const isGrout = gx < 2 || gy < 2 || gx >= cell - 1 || gy >= cell - 1;
      const n = Math.sin(x * 0.23 + y * 0.19) * 0.5 + 0.5;
      const o = (y * size + x) * 4;
      if (isGrout) {
        data[o + 0] = Math.round(52 + n * 24);
        data[o + 1] = Math.round(82 + n * 34);
        data[o + 2] = Math.round(42 + n * 18);
      } else {
        const s = 0.64 + n * 0.14;
        data[o + 0] = Math.round(s * 178);
        data[o + 1] = Math.round(s * 174);
        data[o + 2] = Math.round(s * 162);
      }
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createDummyGITextures() {
  const irrData = new Uint16Array([
    floatToHalf(0.52), floatToHalf(0.45), floatToHalf(0.36), floatToHalf(1.0)
  ]);
  const irrTex = new THREE.DataTexture(irrData, 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  irrTex.minFilter = THREE.LinearFilter;
  irrTex.magFilter = THREE.LinearFilter;
  irrTex.flipY = false;
  irrTex.generateMipmaps = false;
  irrTex.needsUpdate = true;

  const dirData = new Uint8Array([128, 255, 128, 255]);
  const dirTex = new THREE.DataTexture(dirData, 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  dirTex.minFilter = THREE.LinearFilter;
  dirTex.magFilter = THREE.LinearFilter;
  dirTex.flipY = false;
  dirTex.generateMipmaps = false;
  dirTex.needsUpdate = true;

  const make3D = (r, g, b) => {
    const arr = new Uint16Array([floatToHalf(r), floatToHalf(g), floatToHalf(b), floatToHalf(1.0)]);
    const t = new THREE.Data3DTexture(arr, 1, 1, 1);
    t.format = THREE.RGBAFormat;
    t.type = THREE.HalfFloatType;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  };

  const dummyWhite = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  dummyWhite.needsUpdate = true;

  const dummyFlatNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat);
  dummyFlatNormal.wrapS = THREE.RepeatWrapping;
  dummyFlatNormal.wrapT = THREE.RepeatWrapping;
  dummyFlatNormal.needsUpdate = true;

  const dummyRough = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1, THREE.RGBAFormat);
  dummyRough.wrapS = THREE.RepeatWrapping;
  dummyRough.wrapT = THREE.RepeatWrapping;
  dummyRough.needsUpdate = true;

  return {
    irrTex,
    dirTex,
    sh0: make3D(0.55, 0.48, 0.38),
    shX: make3D(0, 0, 0),
    shY: make3D(0, 0, 0),
    shZ: make3D(0, 0, 0),
    dummyWhite,
    dummyFlatNormal,
    dummyRough
  };
}

// Smooth honed Roman Carrara-Travertine marble DataTexture for Classical Oracle Statues
// (preserves warm ivory travertine tone & subtle organic veining with zero vertical fluting stripes across faces!)
function createHonedMarbleTexture(size = 256) {
  const albedo = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const hBuf = new Float32Array(size * size);

  const hash = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vnoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1);
    const d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const fbm = (x, y) => {
    let v = 0, amp = 0.5, freq = 1;
    for (let i = 0; i < 4; i++) {
      v += amp * vnoise(x * freq, y * freq);
      freq *= 2.02;
      amp *= 0.5;
    }
    return v;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 4.0;
      const v = (y / size) * 4.0;
      const n1 = fbm(u, v);
      const n2 = fbm(u * 2.4 + n1 * 1.6, v * 2.4 - n1 * 1.2);
      const vein = Math.pow(1.0 - Math.abs(Math.sin((u * 1.8 + v * 1.1 + n1 * 2.8) * Math.PI)), 7.0);
      const pore = vnoise(u * 14.0, v * 14.0) > 0.86 ? 0.08 : 0.0;

      const base = 0.89 + (n2 - 0.5) * 0.08 - vein * 0.14 - pore;
      const warm = vein * 0.05 + (n1 - 0.5) * 0.04;
      const o = (y * size + x) * 4;
      albedo[o + 0] = Math.min(255, Math.max(0, Math.round((base + warm) * 246)));
      albedo[o + 1] = Math.min(255, Math.max(0, Math.round((base + warm * 0.4) * 238)));
      albedo[o + 2] = Math.min(255, Math.max(0, Math.round((base - warm * 0.5) * 222)));
      albedo[o + 3] = 255;
      hBuf[y * size + x] = base;
    }
  }

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (hBuf[y * size + xp] - hBuf[y * size + xm]) * 1.8;
      const dy = (hBuf[yp * size + x] - hBuf[ym * size + x]) * 1.8;
      const invLen = 1.0 / Math.hypot(-dx, -dy, 1.0);
      const o = (y * size + x) * 4;
      normal[o + 0] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      normal[o + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      normal[o + 2] = Math.round((1.0 * invLen * 0.5 + 0.5) * 255);
      normal[o + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  const normalMap = new THREE.DataTexture(normal, size, size, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.flipY = false;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.needsUpdate = true;

  return { map, normalMap };
}

// Chamfered slab helper (used for small dynamic gate brackets)
function createChamferedSlab(width, height, depth, bevel = 0.04) {
  const hw = Math.max(0.02, width * 0.5 - bevel);
  const hh = Math.max(0.02, height * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const extrudeDepth = Math.max(0.02, depth - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel
  });
  geo.translate(0, 0, -extrudeDepth * 0.5);
  return geo;
}

function buildBufferGeometryFromGroup(grp) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(grp.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(grp.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(grp.uvs, 2));
  // Bind packed UV2 to uv2 AND custom aGiUv (zero-copy) for full Three r170 GLSL compatibility
  const uv2Attr = new THREE.BufferAttribute(grp.uv2s, 2);
  geo.setAttribute('uv2', uv2Attr);
  geo.setAttribute('aGiUv', uv2Attr);
  geo.setIndex(new THREE.BufferAttribute(grp.indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

// ============================================================================
// Reusable C++ 3D L1 SH Volumetric Probe Hook (Bronze Trim, Gates, Ivy & Micro-Drone!)
// Supports both regular Mesh and THREE.InstancedMesh + optional wind sway & leaf translucency!
// ============================================================================
export function applyGISHProbeHook(mat, giUniforms, options = {}) {
  const {
    clipReflection = false,
    clipUniform = null,
    giScale = 1.2,
    swayAmp = 0.0,
    timeUniform = null,
    sunDirUniform = null,
    sunColorUniform = null,
    translucency = 0.0,
    waterlineDamp = false,
    waterCaustics = false,
    sharedUniforms = null
  } = options;

  const hasSway = swayAmp > 0.0001 && !!timeUniform;
  const hasTranslucency = translucency > 0.001 && !!sunDirUniform;
  const hasWaterCaustics = Boolean(waterCaustics && sharedUniforms);

  mat.customProgramCacheKey = () =>
    `solstice-gi-sh-v4-${clipReflection ? 'c' : 'nc'}-${hasSway ? 'sw' : 'ns'}-${hasTranslucency ? 'tr' : 'nt'}-${waterlineDamp ? 'wd' : 'nw'}-${hasWaterCaustics ? 'wc' : 'nc'}-${giScale.toFixed(2)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGiSh0 = giUniforms.uGiSh0;
    shader.uniforms.uGiShX = giUniforms.uGiShX;
    shader.uniforms.uGiShY = giUniforms.uGiShY;
    shader.uniforms.uGiShZ = giUniforms.uGiShZ;
    shader.uniforms.uGiProbeMin = giUniforms.uGiProbeMin;
    shader.uniforms.uGiProbeMax = giUniforms.uGiProbeMax;
    shader.uniforms.uGiIntensity = giUniforms.uGiIntensity;
    shader.uniforms.uGiHasBake = giUniforms.uGiHasBake;
    shader.uniforms.uGiTint = giUniforms.uGiTint;
    shader.uniforms.uGiSplitX = giUniforms.uGiSplitX;
    shader.uniforms.uGiRenderWidth = giUniforms.uGiRenderWidth;
    shader.uniforms.uGiScale = { value: giScale };
    if (clipReflection && clipUniform) {
      shader.uniforms.uClipReflection = clipUniform;
    }
    if (hasSway) {
      shader.uniforms.uSwayTime = timeUniform;
    }
    if (hasTranslucency) {
      shader.uniforms.uSunDir = sunDirUniform;
      shader.uniforms.uLeafSunTint = sunColorUniform || { value: new THREE.Color(0xffe094) };
    }
    if (hasWaterCaustics) {
      shader.uniforms.uCaustTime = sharedUniforms.uTime;
      shader.uniforms.uCaustColor = sharedUniforms.uCausticColor;
      shader.uniforms.uCaustInt = sharedUniforms.uCausticIntensity;
      shader.uniforms.uCaustSunDir = sharedUniforms.uSunDir;
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${hasSway ? 'attribute float aSwayWeight;\nuniform float uSwayTime;' : ''}
        varying vec3 vGiProbeWp;
        varying vec3 vGiProbeWn;
        `
      )
      .replace(
        '#include <project_vertex>',
        hasSway
          ? `
        vec4 mvPosition = vec4( transformed, 1.0 );
        vec3 giLocalNrm = objectNormal;
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          giLocalNrm = mat3( instanceMatrix ) * giLocalNrm;
        #endif
        vec4 giWorldPos = modelMatrix * mvPosition;
        float swayPhase = uSwayTime * 1.08 + giWorldPos.x * 0.42 + giWorldPos.z * 0.36 + giWorldPos.y * 0.28;
        float swayAmt = aSwayWeight * ${swayAmp.toFixed(4)};
        giWorldPos.x += sin(swayPhase) * swayAmt;
        giWorldPos.z += cos(swayPhase * 0.84 + 1.15) * swayAmt * 0.82;
        vGiProbeWp = giWorldPos.xyz;
        vGiProbeWn = normalize( mat3( modelMatrix ) * giLocalNrm );
        mvPosition = viewMatrix * giWorldPos;
        gl_Position = projectionMatrix * mvPosition;
        `
          : `#include <project_vertex>
        {
          vec4 giLocalPos = vec4( transformed, 1.0 );
          vec3 giLocalNrm = objectNormal;
          #ifdef USE_INSTANCING
            giLocalPos = instanceMatrix * giLocalPos;
            giLocalNrm = mat3( instanceMatrix ) * giLocalNrm;
          #endif
          vGiProbeWp = ( modelMatrix * giLocalPos ).xyz;
          vGiProbeWn = normalize( mat3( modelMatrix ) * giLocalNrm );
        }
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${GLSL_SAMPLE_SH_PROBES}
        uniform float uGiIntensity;
        uniform float uGiHasBake;
        uniform vec3 uGiTint;
        uniform float uGiSplitX;
        uniform float uGiRenderWidth;
        uniform float uGiScale;
        ${clipReflection ? 'uniform float uClipReflection;' : ''}
        ${hasTranslucency ? 'uniform vec3 uSunDir;\nuniform vec3 uLeafSunTint;' : ''}
        ${hasWaterCaustics ? `
        uniform float uCaustTime;
        uniform vec3 uCaustColor;
        uniform float uCaustInt;
        uniform vec3 uCaustSunDir;
        // 4-wave interference optical water-bounce caustics for carved columns, marble statues & gleaming bronze!
        float probeWaterCaustic(vec2 p, float t) {
          vec2 q = p * 0.92;
          float w1 = sin(q.x * 2.1 + q.y * 1.4 + t * 1.35);
          float w2 = sin(q.x * -1.7 + q.y * 2.5 - t * 1.12);
          float w3 = sin((q.x * 1.3 - q.y * 1.9) * 1.45 + t * 1.62 + w1 * 0.65);
          float w4 = cos((q.x * 2.4 + q.y * 0.8) * 1.15 - t * 1.40 + w2 * 0.65);
          float net = abs(w1 + w2) * 0.35 + abs(w3 + w4) * 0.35;
          return pow(clamp(1.0 - smoothstep(0.0, 0.72, net), 0.0, 1.0), 2.1);
        }
        ` : ''}
        varying vec3 vGiProbeWp;
        varying vec3 vGiProbeWn;
        `
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        ${clipReflection ? 'if (uClipReflection > 0.5 && vGiProbeWp.y < -0.02) discard;' : ''}
        `
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${waterlineDamp ? `
        // Natural capillary damp darkening & waterline grounding on columns, ruins & marble plinths
        {
          float wdBand = 1.0 - smoothstep(-0.08, 0.92, vGiProbeWp.y);
          float wdContact = mix(0.68, 1.0, smoothstep(-0.06, 0.36, vGiProbeWp.y));
          diffuseColor.rgb *= mix(1.0, 0.64, wdBand * 0.78) * wdContact;
        }
        ` : ''}
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          float shMask = step(uGiSplitX, gl_FragCoord.x / max(uGiRenderWidth, 1.0));
          vec3 shN = normalize(vGiProbeWn);
          if (uGiHasBake > 0.5) {
            vec3 shIrrad = sampleGISHProbes(vGiProbeWp, shN) * uGiTint * uGiIntensity * uGiScale;
            vec3 shDiff = (diffuseColor.rgb * (1.0 - metalnessFactor) / 3.14159265) * shIrrad;
            vec3 fullDiff = shDiff + reflectedLight.indirectDiffuse * 0.14;
            reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse * 0.06, fullDiff, shMask);

            vec3 shSpecBase = mix(vec3(0.32), vec3(0.72), metalnessFactor);
            vec3 shSpecTint = clamp(shSpecBase + shIrrad * 0.58, vec3(0.28), vec3(1.95));
            reflectedLight.indirectSpecular *= mix(vec3(0.26), shSpecTint, shMask);
          } else {
            reflectedLight.indirectDiffuse *= mix(0.08, 1.0, shMask);
          }
          ${hasWaterCaustics ? `
          // Shimmering upward water-reflected caustics dancing on sunlit fluted columns, statues & bronze armillary!
          if (uCaustInt > 0.001 && vGiProbeWp.y > -0.15 && vGiProbeWp.y < 6.8) {
            float hFade = smoothstep(-0.12, 0.18, vGiProbeWp.y) * pow(1.0 - smoothstep(0.15, 6.8, vGiProbeWp.y), 1.45);
            float naveLit = 1.0 - smoothstep(9.5, 16.5, abs(vGiProbeWp.x));
            float downSide = clamp(0.62 - shN.y * 0.45, 0.18, 1.0);
            float sunSide = smoothstep(-0.35, 0.55, dot(shN, normalize(uCaustSunDir))) * 0.65 + 0.35;
            vec2 cProj = vGiProbeWp.xz - max(vGiProbeWp.y, 0.0) * vec2(0.24, 0.32);
            float cR = probeWaterCaustic(cProj + vec2(0.03, 0.0), uCaustTime);
            float cG = probeWaterCaustic(cProj, uCaustTime);
            float cB = probeWaterCaustic(cProj - vec2(0.03, 0.0), uCaustTime);
            vec3 cGlow = vec3(cR, cG, cB) * uCaustColor * uCaustInt * hFade * naveLit * downSide * sunSide * mix(0.35, 1.0, shMask);
            reflectedLight.indirectDiffuse += diffuseColor.rgb * cGlow * 1.45;
            reflectedLight.indirectSpecular += mix(vec3(0.12), diffuseColor.rgb, metalnessFactor) * cGlow * (0.45 + 0.95 * metalnessFactor);
          }
          ` : ''}
          ${hasTranslucency ? `
          // Rich botanical backlit & skylight subsurface translucency (prevents dark silhouette ivy under oculi!)
          vec3 leafV = normalize(cameraPosition - vGiProbeWp);
          vec3 leafL = normalize(uSunDir);
          float backScatter = pow(clamp(dot(-leafV, leafL), 0.0, 1.0), 2.2) * 0.62 + 0.34;
          float skyLit = 0.42 + 0.58 * smoothstep(2.0, 19.5, vGiProbeWp.y);
          reflectedLight.directDiffuse += diffuseColor.rgb * uLeafSunTint * backScatter * skyLit * ${translucency.toFixed(3)};
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.22, 0.30, 0.14) * skyLit * 0.48 * shMask;
          ` : ''}
        }
        `
      );
  };

  mat.needsUpdate = true;
  return mat;
}

// ============================================================================
// 2K Travertine Marble & Mossy Pavers PBR + Real Triplanar Normal/Roughness Maps +
// True C++ 3-Bounce Directional GI Lightmap + Matte-First Stone + Restrained Caustics (< 2.2m)
// ============================================================================
function createBrutalistConcreteMaterial(sharedUniforms, giUniforms, options = {}) {
  const {
    baseColor = 0xe8dfd0,
    roughness = 0.80,
    metalness = 0.0,
    causticCeiling = 2.15,
    isSubmergedFloor = false
  } = options;

  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness,
    metalness
  });

  mat.customProgramCacheKey = () => `solstice-travertine-gi-pbr-v4-${isSubmergedFloor ? 'floor' : 'arch'}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uCausticColor = sharedUniforms.uCausticColor;
    shader.uniforms.uCausticIntensity = sharedUniforms.uCausticIntensity;
    shader.uniforms.uClipReflection = sharedUniforms.uClipReflection;
    shader.uniforms.uRipples = sharedUniforms.uRipples;
    shader.uniforms.uMood = sharedUniforms.uMood;
    shader.uniforms.uConcreteTex = sharedUniforms.uConcreteTex;
    shader.uniforms.uConcreteNormal = sharedUniforms.uConcreteNormal;
    shader.uniforms.uConcreteRough = sharedUniforms.uConcreteRough;
    shader.uniforms.uMossTileTex = sharedUniforms.uMossTileTex;
    shader.uniforms.uMossNormal = sharedUniforms.uMossNormal;
    shader.uniforms.uMossRough = sharedUniforms.uMossRough;
    shader.uniforms.uAshlarTex = sharedUniforms.uAshlarTex;
    shader.uniforms.uSunShadowMap = sharedUniforms.uSunShadowMap;
    shader.uniforms.uSunShadowMatrix = sharedUniforms.uSunShadowMatrix;
    shader.uniforms.uHasShadowMap = sharedUniforms.uHasShadowMap;
    shader.uniforms.uCausticCeiling = { value: causticCeiling };
    shader.uniforms.uIsFloor = { value: isSubmergedFloor ? 1.0 : 0.0 };

    // C++ Multi-Bounce Directional GI Lightmap uniforms
    shader.uniforms.uGiIrradiance = giUniforms.uGiIrradiance;
    shader.uniforms.uGiDirection = giUniforms.uGiDirection;
    shader.uniforms.uGiIntensity = giUniforms.uGiIntensity;
    shader.uniforms.uGiHasBake = giUniforms.uGiHasBake;
    shader.uniforms.uGiTint = giUniforms.uGiTint;
    shader.uniforms.uGiSplitX = giUniforms.uGiSplitX;
    shader.uniforms.uGiRenderWidth = giUniforms.uGiRenderWidth;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aGiUv;
        varying vec2 vSanctumUv2;
        varying vec3 vSanctumWorldPos;
        varying vec3 vSanctumWorldNormal;
        `
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 sanctumWp = modelMatrix * vec4( transformed, 1.0 );
        vSanctumWorldPos = sanctumWp.xyz;
        vSanctumWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
        vSanctumUv2 = aGiUv;
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <packing>',
        `#include <packing>
        ${GLSL_SAMPLE_GI_LIGHTMAP}
        uniform sampler2D uConcreteTex;
        uniform sampler2D uConcreteNormal;
        uniform sampler2D uConcreteRough;
        uniform sampler2D uMossTileTex;
        uniform sampler2D uMossNormal;
        uniform sampler2D uMossRough;
        uniform sampler2D uAshlarTex;
        uniform sampler2D uSunShadowMap;
        uniform mat4 uSunShadowMatrix;
        uniform float uHasShadowMap;
        uniform float uGiIntensity;
        uniform float uGiHasBake;
        uniform vec3 uGiTint;
        uniform float uGiSplitX;
        uniform float uGiRenderWidth;

        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uCausticColor;
        uniform float uCausticIntensity;
        uniform float uClipReflection;
        uniform vec4 uRipples[${MAX_RIPPLES}];
        uniform float uMood;
        uniform float uCausticCeiling;
        uniform float uIsFloor;

        varying vec2 vSanctumUv2;
        varying vec3 vSanctumWorldPos;
        varying vec3 vSanctumWorldNormal;

        float sHash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        vec2 sHash22(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.xx + p3.yz) * p3.zy);
        }

        float sNoise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = sHash21(i);
          float b = sHash21(i + vec2(1.0, 0.0));
          float c = sHash21(i + vec2(0.0, 1.0));
          float d = sHash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float sFbm2(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * sNoise2(p);
            p = rot * p * 2.04 + vec2(11.3, 7.1);
            a *= 0.5;
          }
          return v;
        }

        // Monumental Running-Bond Roman Travertine Ashlar Masonry (0.9–1.35m blocks, per-block jitter & zero bathroom-tile grid!)
        vec3 evalAshlarBlock(vec2 p, vec2 blockDim) {
          vec2 scaled = p / blockDim;
          float row = floor(scaled.y);
          float stagger = mod(row, 2.0) * 0.5;
          vec2 cell = vec2(floor(scaled.x + stagger), row);
          vec2 f = fract(vec2(scaled.x + stagger, scaled.y));
          // 1.6cm recessed chamfered mortar seam
          vec2 seamW = vec2(0.016, 0.026);
          float edgeX = smoothstep(0.0, seamW.x, f.x) * smoothstep(1.0, 1.0 - seamW.x, f.x);
          float edgeY = smoothstep(0.0, seamW.y, f.y) * smoothstep(1.0, 1.0 - seamW.y, f.y);
          float mortar = edgeX * edgeY;
          float h1 = sHash21(cell + vec2(13.7, 29.3));
          float h2 = sHash21(cell * 1.37 + vec2(71.1, 11.9));
          return vec3(mortar, h1, h2);
        }

        vec3 sampleAntiTiledTravertine(sampler2D tex, vec2 uv, float hSeed) {
          // Dual-rotated anti-tiled sampling breaks any periodic texture grid at all distances!
          vec2 offA = vec2(hSeed * 0.61, fract(hSeed * 3.17) * 0.61);
          vec2 uvA = uv * 0.072 + offA;
          vec2 uvB = (uv * 0.048) * mat2(0.80, -0.60, 0.60, 0.80) - offA * 0.7;
          vec3 cA = texture2D(tex, uvA).rgb;
          vec3 cB = texture2D(tex, uvB).rgb;
          return mix(cA, cB, 0.48);
        }

        // Architectural triplanar: monumental 1.25m x 0.62m Roman ashlar travertine blocks with stochastic veining
        vec3 triplanarAshlarTravertine(sampler2D travTex, sampler2D ashlarTex, vec3 wp, vec3 blend, out float outMortar, out float outBlockRough) {
          vec3 bX = evalAshlarBlock(wp.zy, vec2(1.28, 0.64));
          vec3 bY = evalAshlarBlock(wp.xz, vec2(1.18, 1.18));
          vec3 bZ = evalAshlarBlock(wp.xy, vec2(1.28, 0.64));

          outMortar = bX.x * blend.x + bY.x * blend.y + bZ.x * blend.z;
          float hHue = bX.y * blend.x + bY.y * blend.y + bZ.y * blend.z;
          float hVal = bX.z * blend.x + bY.z * blend.y + bZ.z * blend.z;
          outBlockRough = (hHue - 0.5) * 0.14;

          vec3 tX = sampleAntiTiledTravertine(travTex, wp.zy, bX.y);
          vec3 tY = sampleAntiTiledTravertine(ashlarTex, wp.xz, bY.y);
          vec3 tZ = sampleAntiTiledTravertine(travTex, wp.xy, bZ.y);
          vec3 stone = tX * blend.x + tY * blend.y + tZ * blend.z;

          // Authentic per-block Roman travertine hue & value jitter (warm cream, ochre-buff, weathered limestone)
          vec3 blockTint = mix(vec3(0.86, 0.82, 0.76), vec3(1.10, 1.03, 0.91), hHue) * mix(0.88, 1.08, hVal);
          vec3 mortarCol = stone * vec3(0.46, 0.43, 0.38);
          return mix(mortarCol, stone * blockTint, mix(0.32, 1.0, outMortar));
        }

        vec3 triplanarColor(sampler2D tex, vec3 wp, vec3 blend, float scale) {
          vec3 cx = texture2D(tex, wp.zy * scale).rgb;
          vec3 cy = texture2D(tex, wp.xz * scale).rgb;
          vec3 cz = texture2D(tex, wp.xy * scale).rgb;
          return cx * blend.x + cy * blend.y + cz * blend.z;
        }

        float triplanarScalar(sampler2D tex, vec3 wp, vec3 blend, float scale) {
          float rx = texture2D(tex, wp.zy * scale).r;
          float ry = texture2D(tex, wp.xz * scale).r;
          float rz = texture2D(tex, wp.xy * scale).r;
          return rx * blend.x + ry * blend.y + rz * blend.z;
        }

        // World-space Triplanar Normal-Map Perturbation from real 2K PBR -n.webp normal maps
        vec3 triplanarNormalPerturb(sampler2D nrmTex, vec3 wp, vec3 wn, vec3 blend, float scale, float strength) {
          vec3 perturb = vec3(0.0);
          if (blend.x > 0.04) {
            vec2 tn = texture2D(nrmTex, wp.zy * scale).xy * 2.0 - 1.0;
            perturb += vec3(0.0, tn.y, tn.x * sign(wn.x)) * blend.x;
          }
          if (blend.y > 0.04) {
            vec2 tn = texture2D(nrmTex, wp.xz * scale).xy * 2.0 - 1.0;
            perturb += vec3(tn.x, 0.0, tn.y * sign(wn.y)) * blend.y;
          }
          if (blend.z > 0.04) {
            vec2 tn = texture2D(nrmTex, wp.xy * scale).xy * 2.0 - 1.0;
            perturb += vec3(tn.x * sign(wn.z), tn.y, 0.0) * blend.z;
          }
          return perturb * strength;
        }

        float texLuma(vec3 c) {
          return dot(c, vec3(0.299, 0.587, 0.114));
        }

        // Exact 2048^2 directional sun shadow visibility test so shadowed recesses NEVER get caustic plastering
        float sampleConcreteSunShadow(vec3 wp) {
          if (uHasShadowMap < 0.5) {
            return 1.0 - smoothstep(10.5, 14.5, abs(wp.x));
          }
          vec4 sc = uSunShadowMatrix * vec4(wp, 1.0);
          vec3 proj = sc.xyz / max(sc.w, 1e-5);
          if (proj.x <= 0.002 || proj.x >= 0.998 || proj.y <= 0.002 || proj.y >= 0.998 || proj.z <= 0.0 || proj.z >= 1.0) {
            return 1.0 - smoothstep(10.5, 14.5, abs(wp.x));
          }
          float mapDepth = unpackRGBAToDepth(texture2D(uSunShadowMap, proj.xy));
          return smoothstep(proj.z - 0.0044, proj.z - 0.0006, mapDepth);
        }

        // Fine, soft optical water caustic shimmer (restrained & non-intrusive)
        float voronoiCausticLayer(vec2 uv, float t) {
          vec2 n = floor(uv);
          vec2 f = fract(uv);
          float md1 = 8.0;
          float md2 = 8.0;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 o = sHash22(n + g);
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

        vec3 evalProjectedCaustics(vec3 wp, vec3 wn, float t) {
          if (uCausticIntensity <= 0.001) return vec3(0.0);
          // Strictly confined to < 2.15m above waterline on architectural stone!
          if (uIsFloor < 0.5 && (wp.y > uCausticCeiling || wp.y < -0.25)) return vec3(0.0);

          vec3 sunN = normalize(uSunDir);
          vec3 bounceDir = normalize(vec3(sunN.x, max(sunN.y, 0.28), sunN.z));
          vec2 projXZ = wp.xz - max(wp.y, 0.0) * (bounceDir.xz / max(bounceDir.y, 0.32)) * 0.48;

          // Clean direct-sun exposure mask: shadowed pillars, shaded column backs & alcoves stay 100% clean!
          float waterSunVis = sampleConcreteSunShadow(vec3(projXZ.x, 0.16, projXZ.y));
          float surfSunVis = uIsFloor > 0.5 ? waterSunVis : sampleConcreteSunShadow(wp + wn * 0.22);
          float sunFacing = uIsFloor > 0.5 ? 1.0 : smoothstep(-0.08, 0.42, dot(wn, sunN));
          float directSunMask = waterSunVis * smoothstep(0.08, 0.85, surfSunVis) * sunFacing;
          if (directSunMask <= 0.015) return vec3(0.0);

          float rippleBoost = 0.0;
          vec2 rippleWarp = vec2(0.0);
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 rp = uRipples[i];
            if (rp.w > 0.001) {
              float age = t - rp.z;
              if (age > 0.0 && age < 6.0) {
                vec2 diff = projXZ - rp.xy;
                float dist = length(diff);
                float radius = age * 6.8;
                float ring = exp(-pow((dist - radius) * 0.78, 2.0)) * exp(-age * 0.72) * rp.w;
                float wave = sin((dist - radius) * 4.4);
                rippleBoost += ring * (0.5 + 0.5 * wave);
                rippleWarp += normalize(diff + vec2(0.0001)) * ring * wave * 0.30;
              }
            }
          }

          vec2 warpPos = projXZ + rippleWarp;
          vec2 fluidWarp = vec2(
            sin(warpPos.y * 0.56 + t * 0.68) * 0.32 + cos(warpPos.x * 0.38 - t * 0.52) * 0.22,
            cos(warpPos.x * 0.58 - t * 0.64) * 0.32 + sin(warpPos.y * 0.42 + t * 0.55) * 0.22
          );
          vec2 pA = (warpPos + fluidWarp) * 0.88 + vec2(t * 0.10, -t * 0.08);
          vec2 pB = ((warpPos - fluidWarp * 0.6) * 1.32) * mat2(0.82, -0.57, 0.57, 0.82) + vec2(-t * 0.09, t * 0.11);

          float cR = voronoiCausticLayer(pA + vec2(0.007, 0.0), t) * 0.56 + voronoiCausticLayer(pB + vec2(0.005, 0.004), t * 1.15) * 0.44;
          float cG = voronoiCausticLayer(pA, t) * 0.56 + voronoiCausticLayer(pB, t * 1.15) * 0.44;
          float cB = voronoiCausticLayer(pA - vec2(0.007, 0.004), t) * 0.56 + voronoiCausticLayer(pB - vec2(0.005, 0.0), t * 1.15) * 0.44;
          vec3 caust = pow(max(vec3(cR, cG, cB), vec3(0.0)), vec3(1.18)) * (1.0 + rippleBoost * 0.72);

          float heightMask;
          if (uIsFloor > 0.5) {
            heightMask = 0.58;
          } else {
            float aboveWater = smoothstep(-0.18, 0.12, wp.y);
            float upFade = pow(1.0 - smoothstep(0.08, uCausticCeiling, wp.y), 1.85);
            float sideWeight = 0.62 + 0.38 * (1.0 - abs(wn.y));
            heightMask = aboveWater * upFade * sideWeight;
          }

          return caust * uCausticColor * uCausticIntensity * heightMask * directSunMask;
        }
        `
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uClipReflection > 0.5 && vSanctumWorldPos.y < -0.03) discard;
        `
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 sWp = vSanctumWorldPos;
        vec3 sWn = normalize(vSanctumWorldNormal);
        vec3 sBlend = pow(abs(sWn), vec3(4.0));
        sBlend /= max(sBlend.x + sBlend.y + sBlend.z, 0.0001);

        // 1. Monumental 1.25m x 0.62m Roman Ashlar Travertine Masonry (zero small bathroom tiles!)
        float sAshlarMortar = 1.0;
        float sBlockRoughJitter = 0.0;
        vec3 ashlarTrav = triplanarAshlarTravertine(uConcreteTex, uAshlarTex, sWp, sBlend, sAshlarMortar, sBlockRoughJitter);
        vec3 nbMossTile = triplanarColor(uMossTileTex, sWp, sBlend, 0.14);

        float macroNoise = sFbm2(sWp.zy * 0.09) * sBlend.x + sFbm2(sWp.xz * 0.09) * sBlend.y + sFbm2(sWp.xy * 0.09) * sBlend.z;
        float grimeNoise = sFbm2(sWp.xz * 0.24 + vec2(sWp.y * 0.18, 4.1));
        float mossNoise  = sFbm2(sWp.xz * 0.36 + vec2(sWp.y * 0.52, 2.7));
        float fineMoss   = sFbm2(sWp.xz * 1.45 - vec2(sWp.y * 1.05, 0.4));

        // Macro weathering & architectural soot/grime gradients under slabs, soffits & deep corners
        vec3 travertineTone = mix(vec3(0.88, 0.84, 0.78), vec3(1.08, 1.00, 0.88), macroNoise);
        float underSlabSoot = smoothstep(-0.35, -0.92, sWn.y) * (0.20 + 0.18 * grimeNoise);
        float upperCorniceGrime = smoothstep(18.5, 22.0, sWp.y) * (0.12 + 0.14 * grimeNoise);
        float bayDepthGrime = smoothstep(13.0, 23.0, abs(sWp.x)) * (0.16 + 0.12 * grimeNoise);
        float sootFactor = clamp(1.0 - max(underSlabSoot, max(upperCorniceGrime, bayDepthGrime)), 0.66, 1.0);
        vec3 baseMatCol = ashlarTrav * travertineTone * sootFactor * 0.94;

        // Distinct Dark Wet Algae-Tinted Waterline Band (0..0.48m above water!) + damp mossy walkways
        float dampAisle = smoothstep(10.0, 21.0, abs(sWp.x)) * (1.0 - smoothstep(6.5, 10.5, sWp.y));
        float walkwayTopMask = smoothstep(0.62, 0.92, sWn.y) * (1.0 - smoothstep(0.45, 1.65, sWp.y));
        float algaeHeight = 0.46 + mossNoise * 0.28 + fineMoss * 0.14;
        float algaeBand = (1.0 - smoothstep(0.02, algaeHeight, sWp.y)) * smoothstep(-0.65, 0.02, sWp.y + 0.5);
        float upperMossCreep = (1.0 - smoothstep(0.35, 1.45 + mossNoise * 0.9 + dampAisle * 0.8, sWp.y)) * smoothstep(0.46, 0.82, mossNoise);
        float ledgeMoss = smoothstep(0.58, 0.92, sWn.y) * smoothstep(0.46, 0.78, mossNoise) * 0.48 * (1.0 - smoothstep(12.0, 22.0, sWp.y));
        float sMossMask = clamp(max(max(algaeBand * (0.68 + 0.32 * fineMoss), upperMossCreep * 0.55), max(ledgeMoss, walkwayTopMask * 0.72)), 0.0, 1.0);
        if (uIsFloor > 0.5) sMossMask = 1.0;

        vec3 algaePatina = vec3(0.08, 0.17, 0.09) * (0.65 + 0.55 * fineMoss);
        vec3 mossCol = mix(nbMossTile * 0.78, algaePatina, clamp(algaeBand * 0.78 + (1.0 - walkwayTopMask) * 0.25, 0.0, 0.88));
        vec3 surfaceAlbedo = mix(baseMatCol, mossCol, sMossMask);

        // Capillary waterline damp darkening (distinct dark wet 0..48cm zone with wet specular sheen!)
        float sWetness = 1.0 - smoothstep(-0.08, 0.54 + macroNoise * 0.22, sWp.y);
        if (uIsFloor > 0.5) sWetness = 1.0;
        float rainWet = smoothstep(0.25, 0.9, sWn.y) * step(0.5, uMood) * step(uMood, 1.5) * 0.48;
        sWetness = clamp(max(sWetness, rainWet), 0.0, 1.0);

        float sTexLuma = texLuma(surfaceAlbedo);
        vec3 sWorldBumpNormal = sWn;

        // Crisp dark crevice contact shadows at every column plinth step, walkway curb, pylon & alcove
        float microCavity = smoothstep(0.14, 0.46, sTexLuma);
        float sContactAO = mix(0.70, 1.0, microCavity) * mix(0.76, 1.0, sAshlarMortar);
        sContactAO *= mix(0.46, 1.0, smoothstep(-0.08, 0.48, sWp.y));

        vec2 axz = abs(sWp.xz);
        float zPier = clamp(floor((axz.y - 3.0) / 14.0 + 0.5), 0.0, 3.0) * 14.0 + 10.0;
        float pierDist = length(axz - vec2(12.5, zPier));
        float nearPier = 1.0 - smoothstep(1.12, 2.38, pierDist);
        float plinthCrease = min(
          smoothstep(0.0, 0.22, abs(sWp.y - 0.34)),
          smoothstep(0.0, 0.20, abs(sWp.y - 0.0))
        );
        sContactAO *= mix(1.0, mix(0.46, 1.0, plinthCrease), nearPier);

        float nearMono = (1.0 - smoothstep(1.8, 3.6, abs(axz.x - 5.2))) * (1.0 - smoothstep(2.4, 3.8, axz.y));
        float monoCrease = min(smoothstep(0.0, 0.18, abs(sWp.y - 0.20)), smoothstep(0.0, 0.18, abs(sWp.y - 0.50)));
        sContactAO *= mix(1.0, mix(0.48, 1.0, monoCrease), nearMono);

        float nearWalkway = 1.0 - smoothstep(0.2, 2.0, abs(axz.x - 12.15));
        float walkCrease = smoothstep(0.0, 0.16, abs(sWp.y - 0.34));
        sContactAO *= mix(1.0, mix(0.62, 1.0, walkCrease), nearWalkway * (1.0 - nearPier));

        float inOuterAlcove = smoothstep(21.4, 24.4, axz.x) * (1.0 - smoothstep(0.35, 1.25, sWp.y));
        sContactAO *= mix(1.0, 0.54, inOuterAlcove);

        diffuseColor.rgb = surfaceAlbedo * mix(0.76, 1.0, sContactAO);
        diffuseColor.rgb *= mix(1.0, 0.44, sWetness);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float roughMicro = sFbm2(vSanctumWorldPos.xz * 1.4 + vSanctumWorldPos.y * 1.1);
        float roughWet = 1.0 - smoothstep(-0.08, 0.52, vSanctumWorldPos.y);
        if (uIsFloor > 0.5) roughWet = 1.0;
        float rainWetR = smoothstep(0.25, 0.9, normalize(vSanctumWorldNormal).y) * step(0.5, uMood) * step(uMood, 1.5) * 0.48;
        roughWet = clamp(max(roughWet, rainWetR), 0.0, 1.0);

        // Large-scale ashlar stone roughness w/ per-block jitter; glossy wet capillary edge [0.36..0.52] right at waterline!
        float travRoughSample = triplanarScalar(uConcreteRough, sWp, sBlend, 0.075);
        float mossRoughSample = triplanarScalar(uMossRough, sWp, sBlend, 0.14);
        float basePbrRough = mix(mix(0.70, 0.90, travRoughSample), mix(0.74, 0.90, mossRoughSample), sMossMask);
        roughnessFactor = clamp(basePbrRough + sBlockRoughJitter + (roughMicro - 0.5) * 0.05, 0.66, 0.92);
        roughnessFactor = clamp(mix(roughnessFactor, 0.36, roughWet * 0.72), 0.34, 0.92);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Large-scale anti-tiled travertine & mossy paver normal perturbation (matches 1.25m ashlar blocks!)
        float dampSmooth = 1.0 - sWetness * 0.25;
        vec3 travNrm = triplanarNormalPerturb(uConcreteNormal, sWp, sWn, sBlend, 0.075, 0.46 * dampSmooth * (1.0 - sBlend.y * 0.55));
        vec3 mossNrm = triplanarNormalPerturb(uMossNormal, sWp, sWn, sBlend, 0.14, 0.62 * dampSmooth);
        vec3 totalWorldPerturb = mix(travNrm, mossNrm, sMossMask);

        sWorldBumpNormal = normalize(sWn + totalWorldPerturb);
        normal = normalize(normal + mat3(viewMatrix) * totalWorldPerturb);
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          // Live G-Key Direct-Only vs Full C++ 3-Bounce Multi-Bounce GI Split with Chiaroscuro Shadow Depth!
          float giScreenMask = step(uGiSplitX, gl_FragCoord.x / max(uGiRenderWidth, 1.0));
          float crispAO = sContactAO;
          if (uGiHasBake > 0.5) {
            float giBakedAO = 1.0;
            vec3 giIrrad = sampleGILightmap(vSanctumUv2, sWn, sWorldBumpNormal, giBakedAO);
            // Balanced Baroque chiaroscuro: deep cool-umber shaded bays with legible Roman ashlar vs luminous sunlit nave!
            crispAO = pow(clamp(giBakedAO, 0.0, 1.0), 1.24) * sContactAO;
            float sideBayShadow = 1.0 - smoothstep(12.2, 22.8, abs(sWp.x)) * 0.28;
            vec3 giIndirectDiffuse = (diffuseColor.rgb / 3.14159265) * giIrrad * uGiTint * uGiIntensity * 1.12 * sideBayShadow * mix(0.48, 1.0, crispAO);

            vec3 fullIndirect = giIndirectDiffuse + reflectedLight.indirectDiffuse * (0.14 * crispAO);
            vec3 directOnlyFloor = reflectedLight.indirectDiffuse * 0.05;
            reflectedLight.indirectDiffuse = mix(directOnlyFloor, fullIndirect, giScreenMask);
            reflectedLight.indirectSpecular *= mix(0.14, mix(0.22, 0.64, crispAO), giScreenMask);
          } else {
            reflectedLight.indirectDiffuse *= mix(0.04, sContactAO * 0.65, giScreenMask);
          }

          // Crisp direct-light crevice grounding at column plinths & masonry seams
          reflectedLight.directDiffuse *= mix(0.68, 1.0, sContactAO);

          // Water-bounce caustics projected cleanly onto wet lower walls & columns ABOVE waterline!
          vec3 projCaustics = evalProjectedCaustics(sWp, sWn, uTime);
          float caustGiMask = mix(0.32, 1.0, giScreenMask);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * projCaustics * 2.15 * caustGiMask * crispAO;
        }
        `
      );
  };

  return mat;
}

// Brushed bronze / inlaid architectural brass material with C++ L1 SH Probes & reflection clipping
function createBronzeTrimMaterial(sharedUniforms, giUniforms, bronzePBR = null) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xd4aa68,
    map: bronzePBR?.map || null,
    normalMap: bronzePBR?.normalMap || null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: bronzePBR?.roughnessMap || null,
    roughness: 0.30,
    metalness: 0.88
  });

  return applyGISHProbeHook(mat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.28
  });
}

// ============================================================================
// Golden Mediterranean Cathedral Sky Dome + Storm & Midnight Panoramas + Dynamic Sun Disc
// ============================================================================
function createNishitaSkyMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uTime: sharedUniforms.uTime,
      uMood: sharedUniforms.uMood,
      uSkyGolden: sharedUniforms.uSkyGolden,
      uSkyStorm: sharedUniforms.uSkyStorm,
      uSkyNight: sharedUniforms.uSkyNight,
      uHasSkyGolden: sharedUniforms.uHasSkyGolden,
      uHasSkyStorm: sharedUniforms.uHasSkyStorm,
      uHasSkyNight: sharedUniforms.uHasSkyNight
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uMood;
      uniform sampler2D uSkyGolden;
      uniform sampler2D uSkyStorm;
      uniform sampler2D uSkyNight;
      uniform float uHasSkyGolden;
      uniform float uHasSkyStorm;
      uniform float uHasSkyNight;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunDir = normalize(uSunDir);
        float cosTheta = dot(dir, sunDir);
        float sunHeight = clamp(sunDir.y, 0.04, 1.0);
        float zenithFactor = pow(1.0 - clamp(dir.y, 0.0, 1.0), 3.0);

        // Seamless mirrored-repeat sky UV aligned with Mediterranean sunlight through the oculi
        float az = atan(dir.x, -dir.z);
        float u = (az - 0.55) / 3.14159265 + uTime * 0.0012;
        float v = clamp(dir.y * 0.90 + 0.14, 0.02, 0.98);
        vec2 skyUv = vec2(u, v);

        // 1. Golden Hour Mediterranean Sky (golden_cathedral_sky.webp + dynamic sun elevation Mie halo)
        vec3 goldenZenith  = mix(vec3(0.09, 0.24, 0.52), vec3(0.16, 0.40, 0.72), sunHeight);
        vec3 goldenHorizon = mix(vec3(1.42, 0.64, 0.26), vec3(0.98, 0.80, 0.62), smoothstep(0.12, 0.65, sunHeight));
        vec3 goldenSky = mix(goldenZenith, goldenHorizon, zenithFactor);
        if (uHasSkyGolden > 0.5) {
          vec3 panoGold = texture2D(uSkyGolden, skyUv).rgb;
          // Lift HDR sky luminance cleanly while tinting subtly with live Sunbeam Angle elevation
          vec3 elevTint = mix(vec3(1.16, 0.94, 0.76), vec3(0.96, 1.02, 1.08), smoothstep(0.20, 0.72, sunHeight));
          goldenSky = mix(goldenSky, panoGold * 1.48 * elevTint, 0.86);
        }
        float miePhase = pow(max(cosTheta, 0.0), 9.0) * 0.68 + pow(max(cosTheta, 0.0), 64.0) * 1.45;
        goldenSky += vec3(1.55, 0.96, 0.50) * miePhase * mix(1.30, 0.58, sunHeight);
        float sunDisc = smoothstep(0.9990, 0.99972, cosTheta);
        goldenSky += vec3(6.2, 4.3, 2.2) * sunDisc;

        // 2. Storm Rain Sky (storm_ocean_sky.webp)
        vec3 stormSky = mix(vec3(0.07, 0.11, 0.16), vec3(0.24, 0.32, 0.38), pow(1.0 - clamp(dir.y, 0.0, 1.0), 2.1));
        if (uHasSkyStorm > 0.5) {
          vec3 panoStorm = texture2D(uSkyStorm, skyUv).rgb;
          stormSky = mix(stormSky, panoStorm * 1.15 * vec3(0.86, 0.94, 1.04), 0.88);
        }
        stormSky += vec3(0.50, 0.68, 0.82) * pow(max(cosTheta, 0.0), 10.0) * 0.45;

        // 3. Midnight Moon Sky (paris_moonlight_sky.webp)
        vec3 nightSky = mix(vec3(0.015, 0.032, 0.078), vec3(0.06, 0.12, 0.22), pow(1.0 - clamp(dir.y, 0.0, 1.0), 2.8));
        if (uHasSkyNight > 0.5) {
          vec3 panoNight = texture2D(uSkyNight, skyUv).rgb;
          nightSky = mix(nightSky, panoNight * 1.32, 0.88);
        }
        nightSky += vec3(0.36, 0.58, 1.0) * pow(max(cosTheta, 0.0), 18.0) * 0.62;
        float moonDisc = smoothstep(0.9987, 0.99945, cosTheta);
        nightSky += vec3(3.2, 4.0, 5.4) * moonDisc;
        if (dir.y > 0.06) {
          vec2 starUv = dir.xz / (dir.y + 0.35) * 160.0;
          vec2 starId = floor(starUv);
          vec2 starLocal = fract(starUv) - 0.5;
          float s = hash21(starId);
          float s2 = hash21(starId + vec2(17.3, 41.9));
          vec2 offset = (vec2(s, s2) - 0.5) * 0.55;
          float dStar = length(starLocal - offset);
          float pinpoint = smoothstep(0.16, 0.015, dStar) * step(0.986, s);
          float twinkle = 0.72 + 0.28 * sin(uTime * 2.2 + s2 * 40.0);
          nightSky += vec3(0.86, 0.93, 1.0) * pinpoint * twinkle * smoothstep(0.06, 0.34, dir.y) * 1.15;
        }

        vec3 col = mix(goldenSky, stormSky, clamp(uMood, 0.0, 1.0));
        col = mix(col, nightSky, clamp(uMood - 1.0, 0.0, 1.0));

        if (dir.y < 0.0) {
          vec3 lowerBounce = mix(
            mix(vec3(0.28, 0.24, 0.18), vec3(0.08, 0.12, 0.15), clamp(uMood, 0.0, 1.0)),
            vec3(0.02, 0.05, 0.09),
            clamp(uMood - 1.0, 0.0, 1.0)
          );
          col = mix(col, lowerBounce, smoothstep(0.0, -0.22, dir.y));
        } else {
          // Layered coastal mountain ridges + thick atmospheric mist veil eliminating any stark flat horizon cutoff!
          float ridgeA = 0.045 + 0.032 * sin(az * 3.0 + 0.8) + 0.018 * sin(az * 7.0 - 1.4) + 0.010 * cos(az * 13.0 + 0.5);
          float ridgeB = 0.022 + 0.018 * sin(az * 5.0 - 2.1) + 0.010 * cos(az * 11.0 + 1.2);
          float farMtn = smoothstep(ridgeA + 0.008, ridgeA - 0.006, dir.y);
          float nearMtn = smoothstep(ridgeB + 0.006, ridgeB - 0.005, dir.y);

          vec3 horizMist = mix(
            mix(vec3(0.84, 0.64, 0.44), vec3(0.16, 0.24, 0.30), clamp(uMood, 0.0, 1.0)),
            vec3(0.04, 0.07, 0.14),
            clamp(uMood - 1.0, 0.0, 1.0)
          );
          vec3 farRidgeCol = horizMist * vec3(0.78, 0.78, 0.86);
          vec3 nearRidgeCol = horizMist * vec3(0.58, 0.60, 0.68);
          col = mix(col, farRidgeCol, farMtn * 0.62);
          col = mix(col, nearRidgeCol, nearMtn * 0.52);

          // Lush exponential sea-mist veil hugging the horizon so water & sky merge poetically
          float mistBank = pow(1.0 - smoothstep(0.0, 0.24, dir.y), 2.1);
          col = mix(col, horizMist, mistBank * 0.84);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

// ============================================================================
// Shadow-Aware Jittered Volumetric Skylight Sunbeams (Henyey-Greenstein + Real Shadow Map!)
// ============================================================================
function createSunbeamMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uBeamColor: sharedUniforms.uBeamColor,
      uBeamOpacity: sharedUniforms.uBeamOpacity,
      uClipReflection: sharedUniforms.uClipReflection,
      uSunShadowMap: sharedUniforms.uSunShadowMap,
      uSunShadowMatrix: sharedUniforms.uSunShadowMatrix,
      uHasShadowMap: sharedUniforms.uHasShadowMap
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <packing>

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uBeamColor;
      uniform float uBeamOpacity;
      uniform float uClipReflection;
      uniform sampler2D uSunShadowMap;
      uniform mat4 uSunShadowMatrix;
      uniform float uHasShadowMap;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float ign(vec2 fc) {
        return fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715))));
      }

      float sampleShadowVis(vec3 wp) {
        if (uHasShadowMap < 0.5) return 1.0;
        vec4 sc = uSunShadowMatrix * vec4(wp, 1.0);
        vec3 proj = sc.xyz / max(sc.w, 1e-5);
        if (proj.x <= 0.002 || proj.x >= 0.998 || proj.y <= 0.002 || proj.y >= 0.998 || proj.z <= 0.0 || proj.z >= 1.0) {
          return 1.0;
        }
        float mapDepth = unpackRGBAToDepth(texture2D(uSunShadowMap, proj.xy));
        return smoothstep(proj.z - 0.0036, proj.z - 0.0005, mapDepth);
      }

      void main() {
        if (uClipReflection > 0.5 && vWorldPos.y < 0.02) discard;

        // Ultra-silky FrontSide Fresnel radial feathering (eliminates harsh double-wall cones & wedges!)
        float ndv = max(dot(normalize(vNormalView), normalize(vViewDir)), 0.0);
        float edgeSoft = pow(clamp(ndv, 0.0, 1.0), 2.35);

        // Longitudinal attenuation from skylight oculus down into mirror water mist
        float topFade = smoothstep(1.0, 0.76, vUv.y);
        float bottomFade = smoothstep(0.0, 0.28, vUv.y);

        // Henyey-Greenstein forward scattering phase function (g = 0.52)
        vec3 rayDir = normalize(vWorldPos - cameraPosition);
        vec3 sunDir = normalize(uSunDir);
        float cosTheta = dot(rayDir, sunDir);
        float g = 0.52;
        float hg = (1.0 - g * g) / (4.0 * 3.14159265 * pow(max(1.0 + g * g - 2.0 * g * cosTheta, 0.06), 1.5));
        float phaseBoost = clamp(0.68 + hg * 1.85, 0.62, 1.85);

        // 4-step IGN-jittered shadow-soft volumetric march STRICTLY INWARD through the sunlit skylight cone!
        float jitter = ign(gl_FragCoord.xy + fract(uTime * 0.61) * 19.0);
        float marchDepth = mix(0.6, 3.2, ndv);
        float volSum = 0.0;

        for (int i = 0; i < 4; i++) {
          float frac = (float(i) + jitter) / 4.0;
          vec3 sp = vWorldPos + rayDir * (frac * marchDepth);
          float floorMask = smoothstep(-0.15, 2.2, sp.y);
          float shVis = sampleShadowVis(sp);
          // Soft volumetric scatter floor (0.50..1.0) so Storm/Golden shafts NEVER cut a sharp black triangular wedge!
          float lit = mix(0.50, 1.0, smoothstep(0.10, 0.90, shVis));

          float mist1 = noise(vec2(sp.x * 0.22 + sp.z * 0.16 + uTime * 0.06, sp.y * 0.16 - uTime * 0.05));
          float mist2 = noise(vec2(sp.z * 0.36 - sp.x * 0.20 - uTime * 0.04, sp.y * 0.26 + uTime * 0.03));
          float mist = 0.68 + 0.32 * (mist1 * 0.6 + mist2 * 0.4);

          volSum += lit * mist * floorMask;
        }
        float volFactor = volSum * 0.25;

        // Subtle fine & broad multi-band Tyndall crepuscular striations along shaft UV
        float streakFine = 0.66 + 0.34 * noise(vec2(vUv.x * 24.0 + uTime * 0.04, vUv.y * 3.0 - uTime * 0.045));
        float streakBroad = 0.58 + 0.42 * sin(vUv.x * 6.2831853 * 5.0 + noise(vec2(vUv.x * 7.0, uTime * 0.08)) * 2.0);
        float streak = streakFine * (0.72 + 0.28 * streakBroad);

        // Camera proximity softening so flying straight through a sunbeam never pops
        float camDist = length(cameraPosition - vWorldPos);
        float camFade = smoothstep(2.0, 7.6, camDist);

        float alpha = edgeSoft * topFade * bottomFade * volFactor * streak * camFade * uBeamOpacity;
        float coreBoost = pow(edgeSoft, 1.6) * 0.82 + 0.65;
        gl_FragColor = vec4(uBeamColor * alpha * 2.45 * coreBoost * phaseBoost, alpha);
      }
    `
  });
}

// ============================================================================
// Drifting Backlit Golden Dust Motes & Bokeh Pollen (+ Storm Rain Streaks)
// ============================================================================
function createDustMotes(sharedUniforms, count = 2800) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const r = Math.random();
    if (r < 0.28) {
      // Concentrated shimmering motes swirling inside the Grand Oculus & Celestial Armillary sunbeams!
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * 9.5;
      const hubZ = Math.random() < 0.55 ? -15.0 : 0.0;
      positions[i * 3 + 0] = Math.cos(ang) * rad;
      positions[i * 3 + 1] = 0.45 + Math.random() * 19.5;
      positions[i * 3 + 2] = hubZ + Math.sin(ang) * rad * 1.15;
    } else {
      const inCore = r < 0.78;
      positions[i * 3 + 0] = (Math.random() - 0.5) * (inCore ? 24 : 44);
      positions[i * 3 + 1] = 0.45 + Math.random() * 20.8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * (inCore ? 102 : 138);
    }

    seeds[i * 3 + 0] = Math.random() * Math.PI * 2;
    // Stratified sizes: crisp micro-motes + ~14% dreamy luminous golden bokeh motes
    const isBokehOrb = Math.random() < 0.14;
    seeds[i * 3 + 1] = isBokehOrb ? (1.85 + Math.random() * 1.45) : (0.55 + Math.random() * 1.15);
    seeds[i * 3 + 2] = isBokehOrb ? 1.0 : Math.random() * 0.7;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uBeamColor: sharedUniforms.uBeamColor,
      uRainAmount: sharedUniforms.uRainAmount
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uRainAmount;
      varying float vAlpha;
      varying float vRain;
      varying float vBokeh;
      void main() {
        vec3 p = position;
        float driftT = uTime * 0.34 + aSeed.x;
        // Gentle helical cathedral thermal drift inside the sunlit shafts
        float swirlAmp = mix(1.05, 0.24, uRainAmount);
        p.x += sin(driftT * 0.92 + p.y * 0.22) * swirlAmp;
        p.z += cos(driftT * 0.78 + p.y * 0.18) * swirlAmp;
        float fallSpeed = mix(-0.10 + aSeed.z * 0.22, 15.2, uRainAmount);
        float fallY = mod(p.y - uTime * fallSpeed * (0.65 + 0.45 * aSeed.y), 21.2) + 0.32;
        p.y = fallY;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec4 mvPos = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPos;

        float dist = max(1.0, -mvPos.z);
        float basePt = mix(26.0, 16.0, uRainAmount) * aSeed.y;
        gl_PointSize = clamp(basePt / dist, 1.4, mix(14.5, 7.5, uRainAmount));

        // Backlit sun-phase forward scatter & oculus shaft boost
        vec3 viewDir = normalize(wp.xyz - cameraPosition);
        float backLit = 0.62 + 0.85 * pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 2.4);
        float naveLight = 1.0 - smoothstep(6.2, 18.5, abs(p.x));
        float armillaryBoost = 1.0 + 0.65 * exp(-dot(p.xz - vec2(0.0, -16.0), p.xz - vec2(0.0, -16.0)) / 95.0);
        float twinkle = 0.52 + 0.48 * sin(uTime * 1.9 * aSeed.y + aSeed.x * 3.7);
        float nearFade = smoothstep(0.8, 2.4, dist);
        vAlpha = clamp(mix(0.24, 0.92, naveLight) * twinkle * backLit * armillaryBoost * smoothstep(98.0, 14.0, dist) * nearFade, 0.0, 1.0);
        vRain = uRainAmount;
        vBokeh = step(0.85, aSeed.z);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBeamColor;
      varying float vAlpha;
      varying float vRain;
      varying float vBokeh;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        vec2 scaled = mix(uv, vec2(uv.x * 3.4, uv.y * 0.9), vRain);
        float r = length(scaled);
        if (r > 0.5) discard;
        // Soft circular golden bokeh disc for larger foreground pollen motes
        float crispGlow = pow(1.0 - r * 2.0, 1.85);
        float bokehDisc = smoothstep(0.5, 0.34, r) * (0.48 + 0.52 * smoothstep(0.18, 0.42, r));
        float shape = mix(crispGlow, bokehDisc * 0.72, vBokeh * (1.0 - vRain));
        vec3 warmGold = mix(uBeamColor * 1.55, vec3(1.0, 0.90, 0.66), 0.35);
        vec3 col = mix(warmGold, vec3(0.75, 0.88, 0.98), vRain * 0.75);
        gl_FragColor = vec4(col * shape * vAlpha, shape * vAlpha);
      }
    `
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.skipWireframe = true;
  return pts;
}

// ============================================================================
// Architectural Circuit Gate Rings (Used in SOLSTICE VAULT — Lit by C++ L1 SH Probes!)
// ============================================================================
export function createCircuitGateMeshes(scene, temple = null) {
  const group = new THREE.Group();
  const gateNodes = [];

  const outerRingMat = new THREE.MeshStandardMaterial({
    color: 0x26231f,
    metalness: 0.86,
    roughness: 0.28
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: 0xc9a05e,
    metalness: 0.9,
    roughness: 0.22
  });

  if (temple && temple.giUniforms) {
    applyGISHProbeHook(outerRingMat, temple.giUniforms, {
      clipReflection: true,
      clipUniform: temple.sharedUniforms.uClipReflection,
      giScale: 1.35
    });
    applyGISHProbeHook(finMat, temple.giUniforms, {
      clipReflection: true,
      clipUniform: temple.sharedUniforms.uClipReflection,
      giScale: 1.35
    });
  }

  const finGeo = createChamferedSlab(0.24, 0.72, 0.42, 0.04);

  const chevShape = new THREE.Shape();
  chevShape.moveTo(0, 0.42);
  chevShape.lineTo(0.45, -0.25);
  chevShape.lineTo(0.26, -0.25);
  chevShape.lineTo(0, 0.15);
  chevShape.lineTo(-0.26, -0.25);
  chevShape.lineTo(-0.45, -0.25);
  chevShape.closePath();
  const chevGeo = new THREE.ShapeGeometry(chevShape);

  for (const g of CIRCUIT_GATES) {
    const holder = new THREE.Group();
    holder.position.set(g.pos[0], g.pos[1], g.pos[2]);

    const dirVec = new THREE.Vector3(g.dir[0], g.dir[1], g.dir[2]).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirVec);
    holder.quaternion.copy(q);

    const outerRingGeo = new THREE.TorusGeometry(g.radius, 0.15, 18, 72);
    const outerMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    holder.add(outerMesh);

    const innerRingGeo = new THREE.TorusGeometry(g.radius - 0.21, 0.068, 14, 72);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc86b,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const innerMesh = new THREE.Mesh(innerRingGeo, innerRingMat);
    holder.add(innerMesh);

    for (let k = 0; k < 4; k++) {
      const angle = k * Math.PI * 0.5 + Math.PI * 0.25;
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.set(Math.cos(angle) * (g.radius + 0.15), Math.sin(angle) * (g.radius + 0.15), 0);
      fin.rotation.z = angle - Math.PI * 0.5;
      holder.add(fin);
    }

    const chevMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const chevMesh = new THREE.Mesh(chevGeo, chevMat);
    chevMesh.position.set(0, -g.radius + 0.95, 0.1);
    holder.add(chevMesh);

    group.add(holder);
    gateNodes.push({
      def: g,
      holder,
      innerMat: innerRingMat,
      chevMat,
      outerMesh
    });
  }

  scene.add(group);

  function updateGateVisuals(activeIndex, elapsedTime) {
    for (let i = 0; i < gateNodes.length; i++) {
      const node = gateNodes[i];
      const isActive = i === activeIndex;
      const isNext = i === (activeIndex + 1) % gateNodes.length;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.2);

      if (isActive) {
        node.innerMat.color.setHex(0xffd269);
        node.innerMat.opacity = 0.78 + 0.22 * pulse;
        node.chevMat.opacity = 0.48 + 0.35 * pulse;
        node.holder.scale.setScalar(1.0 + 0.025 * pulse);
      } else if (isNext) {
        node.innerMat.color.setHex(0x69e2ff);
        node.innerMat.opacity = 0.36;
        node.chevMat.opacity = 0.2;
        node.holder.scale.setScalar(0.96);
      } else {
        node.innerMat.color.setHex(0x7c8a96);
        node.innerMat.opacity = 0.14;
        node.chevMat.opacity = 0.05;
        node.holder.scale.setScalar(0.92);
      }
    }
  }

  function setVisible(visible) {
    group.visible = Boolean(visible);
  }

  return { group, gateNodes, updateGateVisuals, setVisible };
}

// ============================================================================
// Blender 4.5 Classical Flooded Sanctuary Assets:
// 24-Fluted Corinthian Columns, Snapped Broken Ruins w/ Bronze Pins, Classical Marble
// Oracle Statues, Sculpted Travertine Rubble Slabs & 3x2 RGBA Botanical Climbing Ivy
// ============================================================================
function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Union-Find connected-component UV remapping for 3x2 ivy_foliage_atlas.webp (flipY = false!)
function remapFoliageCardUVs(geometry, cols, rows, seed = 701) {
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  if (!posAttr || !uvAttr) return;

  const vertCount = posAttr.count;
  const idx = geometry.index ? geometry.index.array : null;
  const triCount = Math.floor((idx ? idx.length : vertCount) / 3);

  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3]     : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    unite(i0, i1);
    unite(i1, i2);
  }

  const rng = mulberry32(seed);
  const compCell = new Map();
  const totalCells = cols * rows;
  const newUv = new Float32Array(vertCount * 2);
  const srcUv = uvAttr.array;

  for (let i = 0; i < vertCount; i++) {
    const root = find(i);
    let cell = compCell.get(root);
    if (cell === undefined) {
      cell = Math.floor(rng() * totalCells);
      compCell.set(root, cell);
    }
    const c = cell % cols;
    const r = Math.floor(cell / cols);
    const u = Math.min(0.985, Math.max(0.015, srcUv[i * 2]));
    // Card v=1 is stem/top, v=0 is tip; with flipY=false image top is v'=0 -> invert v!
    const v = Math.min(0.985, Math.max(0.015, 1.0 - srcUv[i * 2 + 1]));
    newUv[i * 2]     = (c + u) / cols;
    newUv[i * 2 + 1] = (r + v) / rows;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
}

// Compute organic per-vertex breeze sway weight on climbing_ivy_cluster.glb
// (tips sticking outward along +Z sway gently; stem backs anchored to stone at z≈0 stay planted!)
function attachIvySwayAttribute(geometry) {
  const posAttr = geometry.attributes.position;
  if (!posAttr) return;
  const sway = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const zOut = THREE.MathUtils.clamp((z + 0.02) / 0.34, 0.0, 1.0);
    const yEnv = 0.35 + 0.65 * Math.sin(THREE.MathUtils.clamp(y / 4.04, 0.0, 1.0) * Math.PI);
    sway[i] = zOut * yEnv;
  }
  geometry.setAttribute('aSwayWeight', new THREE.BufferAttribute(sway, 1));
}

function buildInstancedMeshesFromGLTF(gltfRoot, materialMap, matrices, options = {}) {
  const {
    castShadow = true,
    receiveShadow = true,
    isIvy = false,
    colors = null
  } = options;
  const created = [];
  if (!matrices.length) return created;

  gltfRoot.updateMatrixWorld(true);
  const localMat = new THREE.Matrix4();
  const finalMat = new THREE.Matrix4();

  gltfRoot.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const origMatName = obj.material?.name || '';
    const geo = obj.geometry.clone();

    if (isIvy) {
      if (origMatName === 'foliage_ivy_cards') {
        remapFoliageCardUVs(geo, 3, 2, 701);
      }
      attachIvySwayAttribute(geo);
    }

    const mat = materialMap[origMatName] || materialMap.default;
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
    localMat.copy(obj.matrixWorld);

    for (let i = 0; i < matrices.length; i++) {
      finalMat.copy(matrices[i]).multiply(localMat);
      inst.setMatrixAt(i, finalMat);
      if (colors && colors[i]) {
        inst.setColorAt(i, colors[i]);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = castShadow && origMatName !== 'ivy_stem';
    inst.receiveShadow = receiveShadow;
    inst.frustumCulled = false; // Large cathedral spread across Z=[-80..+80]
    created.push(inst);
  });

  return created;
}

function buildBlenderSanctumAssetBundle(oculusSpecs, colliders, glbMaterials, onColumnsMounted) {
  const group = new THREE.Group();
  group.name = 'Blender45SanctumHeroes';
  const disposableMeshes = [];

  const dummy = new THREE.Object3D();
  const makeMat = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz, 'YXZ');
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  };

  // 1. 18 Monumental 24-Fluted Corinthian Columns (16 inner colonnade piers + 2 sunlit apse towers!)
  const intactColumnMats = [];
  const innerPierZs = [-52, -38, -24, -10, 10, 24, 38, 52];
  let colIdx = 0;
  for (const sx of [-1, 1]) {
    for (const pz of innerPierZs) {
      // Orthogonal 90-deg turns vary moss patina while keeping square abacus & plinth aligned with nave!
      const ry = ((colIdx++) % 4) * (Math.PI * 0.5);
      // Base rests flush atop Tier 2 stepped water plinth (y = 0.365m, 2.5cm proud of +0.34m walkway); top docks cleanly into architrave!
      intactColumnMats.push(makeMat(sx * 12.5, 0.365, pz, 0, ry, 0, 2.78, 3.00, 2.78));
    }
  }
  // 2 Freestanding intact Corinthian apse columns rising out of the distant flooded apses
  intactColumnMats.push(makeMat(-14.5, -0.35, -76.5, 0, 0.25, 0, 2.22, 2.28, 2.22));
  intactColumnMats.push(makeMat( 14.5, -0.35,  76.5, 0, -0.25, 0, 2.22, 2.28, 2.22));

  // 2. 12 Snapped Broken Corinthian Column Ruins w/ Bronze Dowel Pins
  // (Staggered cleanly into open bays so NO statue sightline is ever occluded & all 10 FPV gates stay 100% open!)
  const brokenSpecs = [
    // Circular flooded dome sanctuary ring framing the Grand Central Oculus & Split Monolith
    { x: -9.55, y: -0.32, z:   7.4, ry:  0.42, sx: 1.50, sy: 1.56 },
    { x:  9.55, y: -0.32, z:   7.4, ry: -0.58, sx: 1.46, sy: 1.46 },
    { x: -9.55, y: -0.32, z:  -7.4, ry:  2.25, sx: 1.50, sy: 1.55 },
    { x:  9.55, y: -0.32, z:  -7.4, ry: -0.85, sx: 1.58, sy: 1.66 },
    // Hero foreground & midground nave water-edge ruins (staggered neatly at z = 21.8 / 12.6, clear of statues at z = 17!)
    { x:  9.55, y: -0.28, z:  12.6, ry: -0.35, sx: 1.34, sy: 1.38 },
    { x: -9.60, y: -0.28, z:  21.8, ry:  0.65, sx: 1.26, sy: 1.24 },
    // South launch corridor & North nave water-edge broken ruins (clear of statues at z = +-31!)
    { x:  9.60, y: -0.30, z:  35.8, ry:  2.35, sx: 1.32, sy: 1.34 },
    { x: -9.60, y: -0.30, z:  35.4, ry: -0.45, sx: 1.24, sy: 1.20 },
    { x: -9.60, y: -0.30, z: -21.6, ry:  1.35, sx: 1.40, sy: 1.44 },
    { x:  9.60, y: -0.30, z: -26.4, ry: -2.45, sx: 1.30, sy: 1.32 },
    // Distant flooded North & South apse monumental snapped ruins
    { x:  14.5, y: -0.35, z: -76.5, ry: -0.60, sx: 2.30, sy: 2.50, skipCol: true },
    { x: -14.5, y: -0.35, z:  76.5, ry:  2.40, sx: 2.30, sy: 2.50, skipCol: true }
  ];
  const brokenColumnMats = [];
  for (const s of brokenSpecs) {
    brokenColumnMats.push(makeMat(s.x, s.y, s.z, 0, s.ry, 0, s.sx, s.sy, s.sx));
    if (!s.skipCol && colliders && colliders.cylinders) {
      colliders.cylinders.push({
        x: s.x,
        z: s.z,
        r: 0.48 * s.sx,
        yMin: -0.5,
        yMax: s.y + 3.5 * s.sy
      });
    }
  }

  // 3. 18 Classical Draped Marble Oracle Statues w/ Golden Diadem & Celestial Orb (facing +Z natively!)
  const statueSpecs = [
    // 2 Hero Sunlit Sanctuary Oracle Statues flanking the circular flooded dome center (directly bathed in Grand Oculus sunlight!)
    { x: -8.35, y: -0.06, z:   4.4, ry:  Math.PI * 0.24, s: 2.18 },
    { x:  8.35, y: -0.06, z:   4.4, ry: -Math.PI * 0.24, s: 2.18 },
    // 4 Hero Nave Colonnade Oracle Statues standing forward on the sunlit inner walkway edge (100% unobstructed!)
    { x: -11.45, y: 0.34, z:  17.0, ry:  Math.PI * 0.42, s: 2.12 },
    { x:  11.45, y: 0.34, z:  17.0, ry: -Math.PI * 0.42, s: 2.12 },
    { x: -11.45, y: 0.34, z: -17.0, ry:  Math.PI * 0.56, s: 2.12 },
    { x:  11.45, y: 0.34, z: -17.0, ry: -Math.PI * 0.56, s: 2.12 },
    // 4 South & North Colonnade Sentinel Oracle Statues framing the flight nave
    { x: -11.45, y: 0.34, z:  31.0, ry:  Math.PI * 0.40, s: 1.98 },
    { x:  11.45, y: 0.34, z:  31.0, ry: -Math.PI * 0.40, s: 1.98 },
    { x: -11.45, y: 0.34, z: -31.0, ry:  Math.PI * 0.58, s: 1.98 },
    { x:  11.45, y: 0.34, z: -31.0, ry: -Math.PI * 0.58, s: 1.98 },
    // 4 Triumphal Portal Niche Oracle Statues perched cleanly on the carved portal sills (z = +-62.15)
    { x: -9.25, y: 1.26, z: -62.15, ry: 0.0,     s: 1.88 },
    { x:  9.25, y: 1.26, z: -62.15, ry: 0.0,     s: 1.88 },
    { x: -9.25, y: 1.26, z:  62.15, ry: Math.PI, s: 1.88 },
    { x:  9.25, y: 1.26, z:  62.15, ry: Math.PI, s: 1.88 },
    // 4 Side-Aisle Recessed Alcove Oracle Statues facing across the shadowed crypt water aisles
    { x: -23.48, y: 1.47, z:  5.0, ry:  Math.PI * 0.5, s: 1.76 },
    { x:  23.48, y: 1.47, z:  5.0, ry: -Math.PI * 0.5, s: 1.76 },
    { x: -23.48, y: 1.47, z: -5.0, ry:  Math.PI * 0.5, s: 1.76 },
    { x:  23.48, y: 1.47, z: -5.0, ry: -Math.PI * 0.5, s: 1.76 }
  ];
  const statueMats = statueSpecs.map((s) => makeMat(s.x, s.y, s.z, 0, s.ry, 0, s.s, s.s, s.s));
  // Add subtle cylinder colliders for the 2 freestanding circular-sanctuary statues (clear of Gate 2!)
  if (colliders && colliders.cylinders) {
    colliders.cylinders.push({ x: -8.35, z: 4.4, r: 0.85, yMin: -0.2, yMax: 4.9 });
    colliders.cylinders.push({ x:  8.35, z: 4.4, r: 0.85, yMin: -0.2, yMax: 4.9 });
  }

  // 4. Sculpted Blender Travertine Rubble Slabs clustered around the water-edge ruins
  const rubbleAMats = [
    makeMat( 8.70, -0.06,  11.0,  0.14,  0.62, -0.18, 1.55, 1.45, 1.55),
    makeMat(-8.75, -0.08,  20.2, -0.16,  1.25,  0.14, 1.48, 1.38, 1.48),
    makeMat( 8.85, -0.04,   5.9,  0.18, -0.82,  0.12, 1.38, 1.32, 1.38),
    makeMat(-8.80, -0.06,  -5.8, -0.14,  2.15, -0.16, 1.50, 1.42, 1.50),
    makeMat(-8.95, -0.06, -19.8,  0.16, -0.45,  0.18, 1.44, 1.35, 1.44),
    makeMat( 8.85, -0.08,  34.2, -0.12,  0.95, -0.14, 1.46, 1.38, 1.46),
    makeMat(-14.6, -0.04,  15.2,  0.14,  0.85, -0.12, 1.32, 1.25, 1.32),
    makeMat( 14.6, -0.04, -14.8, -0.14, -0.78,  0.14, 1.32, 1.25, 1.32)
  ];
  const rubbleBMats = [
    makeMat( 9.85, -0.02,  14.2, -0.10, -0.42,  0.16, 1.58, 1.45, 1.58),
    makeMat(-9.95, -0.02,  23.4,  0.12,  1.88, -0.14, 1.62, 1.48, 1.62),
    makeMat(-8.55, -0.05,   8.8,  0.14,  0.34,  0.10, 1.48, 1.38, 1.48),
    makeMat( 8.60, -0.05,  -8.4, -0.12, -1.65, -0.12, 1.56, 1.45, 1.56),
    makeMat( 9.25, -0.06, -24.8,  0.10,  2.42,  0.14, 1.58, 1.46, 1.58),
    makeMat(-9.15, -0.04,  37.0, -0.14, -0.88, -0.10, 1.50, 1.40, 1.50)
  ];

  // 5. Real Botanical Climbing & Cascading Ivy Clusters (climbing_ivy_cluster.glb + 3x2 RGBA atlas!)
  // (Model spans y = 0..4.04m, leaves face +Z -> orient inward around oculi, balconies & Corinthian columns!)
  const rand = mulberry32(20261212);
  const ivyMats = [];
  const ivyColors = [];
  const ivyTintPalette = [
    new THREE.Color(0xc8dca4),
    new THREE.Color(0xd8e8b8),
    new THREE.Color(0xe6f0cc),
    new THREE.Color(0xb8d094)
  ];
  const pushIvy = (x, y, z, rx, ry, rz, sx, sy, sz) => {
    ivyMats.push(makeMat(x, y, z, rx, ry, rz, sx, sy, sz));
    ivyColors.push(ivyTintPalette[Math.floor(rand() * ivyTintPalette.length)].clone());
  };

  // 5a. Organic cascading ivy draping around the 3 main circular skylight oculi (restrained length, zero ceiling zigzag strips!)
  for (const oc of oculusSpecs) {
    if (oc.radius < 4.0) continue;
    const isGrand = oc.radius > 6.0;
    const count = isGrand ? 9 : 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.22;
      const ca = Math.cos(a);
      const sa = -Math.sin(a);
      const nearGate9 = isGrand && sa < -0.35;
      const sy = nearGate9 ? (0.58 + rand() * 0.18) : (isGrand ? (0.76 + rand() * 0.34) : (0.68 + rand() * 0.28));
      const sx = (isGrand ? 0.96 : 0.88) + rand() * 0.22;
      const rimR = oc.radius - 0.16;
      const ax = oc.x + ca * rimR;
      const az = oc.z + sa * rimR;
      const ay = oc.y - 4.04 * sy + 0.52;
      const inwardRy = Math.atan2(-ca, -sa);
      pushIvy(ax, ay, az, 0.06 + rand() * 0.05, inwardRy, (rand() - 0.5) * 0.10, sx, sy, sx);
    }
  }

  // (5b floating cantilevered balconies removed for structurally grounded classical architecture!)

  // 5c. Organic botanical ivy clinging up the 24-fluted Corinthian marble columns (facing the sunlit nave!)
  const columnIvyZs = [-24, -10, 10, 24, 38];
  for (const sx of [-1, 1]) {
    for (const pz of columnIvyZs) {
      const inwardX = -sx;
      const colR = 1.02;
      const baseAngle = Math.atan2(inwardX, 0.28 * (pz > 0 ? 1 : -1));
      const yLow = 1.1 + rand() * 1.4;
      const syLow = 0.94 + rand() * 0.28;
      pushIvy(
        sx * 12.5 + Math.sin(baseAngle) * colR,
        yLow,
        pz + Math.cos(baseAngle) * colR,
        0, baseAngle, 0, 0.82 + rand() * 0.16, syLow, 0.82
      );
      const aHigh = baseAngle + (rand() - 0.5) * 0.55;
      const yHigh = 9.2 + rand() * 4.4;
      const syHigh = 0.96 + rand() * 0.32;
      pushIvy(
        sx * 12.5 + Math.sin(aHigh) * colR,
        yHigh,
        pz + Math.cos(aHigh) * colR,
        0, aHigh, 0, 0.82 + rand() * 0.18, syHigh, 0.82
      );
    }
  }

  // Load all verified Blender 4.5 .glb models in parallel
  const gltfLoader = new GLTFLoader();
  const modelUrls = {
    colRuin:   './assets/classics-v2/models/corinthian_column_ruin.glb',
    colBroken: './assets/classics-v2/models/corinthian_column_broken.glb',
    statue:    './assets/classics-v2/models/classical_bust_statue.glb',
    rubbleA:   './assets/temple-v2/models/rubble_slab_a.glb',
    rubbleB:   './assets/temple-v2/models/rubble_slab_b.glb',
    ivy:       './assets/temple-v2/models/climbing_ivy_cluster.glb'
  };

  const mount = (meshes) => {
    for (const m of meshes) {
      group.add(m);
      disposableMeshes.push(m);
    }
  };

  // Mount each Blender 4.5 GLB progressively as soon as it lands (fast first-paint, zero stalling!)
  const readyPromise = Promise.allSettled(
    Object.entries(modelUrls).map(async ([key, url]) => {
      try {
        const gltf = await loadGLBQueued(gltfLoader, url);
        const s = gltf.scene;
        if (!s) return false;
        if (key === 'colRuin') {
          mount(buildInstancedMeshesFromGLTF(s, glbMaterials.column, intactColumnMats));
          // Swap out replaced brutalist balconies/monoliths/procedural columns the instant Corinthian piers land!
          if (typeof onColumnsMounted === 'function') onColumnsMounted();
        } else if (key === 'colBroken') {
          mount(buildInstancedMeshesFromGLTF(s, glbMaterials.column, brokenColumnMats));
        } else if (key === 'statue') {
          mount(buildInstancedMeshesFromGLTF(s, glbMaterials.statue, statueMats));
        } else if (key === 'rubbleA') {
          mount(buildInstancedMeshesFromGLTF(s, glbMaterials.rubble, rubbleAMats));
        } else if (key === 'rubbleB') {
          mount(buildInstancedMeshesFromGLTF(s, glbMaterials.rubble, rubbleBMats));
        } else if (key === 'ivy') {
          mount(buildInstancedMeshesFromGLTF(s, glbMaterials.ivy, ivyMats, {
            isIvy: true,
            colors: ivyColors,
            castShadow: true,
            receiveShadow: true
          }));
        }
        return true;
      } catch (err) {
        console.warn(`[SolsticeVault] GLB load failed (${url}):`, err?.message || err);
        return false;
      }
    })
  ).then(() => true);

  return {
    group,
    readyPromise,
    dispose() {
      for (const m of disposableMeshes) {
        if (m.geometry) m.geometry.dispose();
      }
    }
  };
}

// ============================================================================
// Main Sanctum Architecture Builder
// ============================================================================
export function createSanctumTemple(renderer, scene, options = {}) {
  const initialMoodKey = options.initialMood || 'golden';
  const initialMood = LIGHTING_MOODS[initialMoodKey] || LIGHTING_MOODS.golden;

  // Synchronous procedural fallback textures (replaced seamlessly when 2K WebP PBR maps load)
  const fallbackConcreteTex = createProceduralConcreteFallback(128);
  const fallbackMossTileTex = createProceduralMossTileFallback(128);
  const dummyGI = createDummyGITextures();
  const honedMarble = createHonedMarbleTexture(256);

  const rippleArray = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    rippleArray.push(new THREE.Vector4(0, 0, -999, 0));
  }

  const drawBufSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(drawBufSize);

  const sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.5008, 0.4695, 0.7271).normalize() },
    uCausticColor: { value: initialMood.causticColor.clone() },
    uCausticIntensity: { value: options.causticIntensity ?? 0.58 },
    uBeamColor: { value: initialMood.beamColor.clone() },
    uBeamOpacity: { value: initialMood.beamOpacity },
    uClipReflection: { value: 0.0 },
    uRipples: { value: rippleArray },
    uMood: { value: initialMood.moodIndex },
    uRainAmount: { value: initialMood.rainAmount },
    uWaterTint: { value: initialMood.waterTint.clone() },
    uWaterDeepTint: { value: initialMood.waterDeepTint.clone() },
    uConcreteTex: { value: fallbackConcreteTex },
    uConcreteNormal: { value: dummyGI.dummyFlatNormal },
    uConcreteRough: { value: dummyGI.dummyRough },
    uMossTileTex: { value: fallbackMossTileTex },
    uMossNormal: { value: dummyGI.dummyFlatNormal },
    uMossRough: { value: dummyGI.dummyRough },
    uAshlarTex: { value: fallbackConcreteTex },
    uSkyGolden: { value: dummyGI.dummyWhite },
    uSkyStorm: { value: dummyGI.dummyWhite },
    uSkyNight: { value: dummyGI.dummyWhite },
    uHasSkyGolden: { value: 0.0 },
    uHasSkyStorm: { value: 0.0 },
    uHasSkyNight: { value: 0.0 },
    uSunShadowMap: { value: dummyGI.dummyWhite },
    uSunShadowMatrix: { value: new THREE.Matrix4() },
    uHasShadowMap: { value: 0.0 }
  };

  const giUniforms = {
    uGiIrradiance:  { value: dummyGI.irrTex },
    uGiDirection:   { value: dummyGI.dirTex },
    uGiSh0:         { value: dummyGI.sh0 },
    uGiShX:         { value: dummyGI.shX },
    uGiShY:         { value: dummyGI.shY },
    uGiShZ:         { value: dummyGI.shZ },
    uGiProbeMin:    { value: new THREE.Vector3(...PROBE_BOUNDS.min) },
    uGiProbeMax:    { value: new THREE.Vector3(...PROBE_BOUNDS.max) },
    uGiIntensity:   { value: 1.0 },
    uGiHasBake:     { value: 0.0 },
    uGiTint:        { value: initialMood.giTint.clone() },
    uGiSplitX:      { value: 0.0 },
    uGiRenderWidth: { value: Math.max(1, drawBufSize.x) }
  };

  // Load 2K/1K WebP PBR Texture Sets via global max-4 / 5x-retry net-queue
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);
  const loadedTextures = [];
  const texPromises = [];

  function loadTexAsync(url, { srgb = false, flipY = true, wrapS = THREE.RepeatWrapping, wrapT = THREE.RepeatWrapping, aniso = maxAniso } = {}) {
    const p = new Promise((resolve) => {
      loadTextureQueued(url, {
        srgb,
        flipY,
        wrapS,
        wrapT,
        anisotropy: aniso,
        onLoad: (tex) => {
          loadedTextures.push(tex);
          resolve(tex);
        },
        onError: () => resolve(null)
      });
    });
    texPromises.push(p);
    return p;
  }

  // Architecture triplanar PBR sets (flipY = true)
  loadTexAsync('./assets/classics-v2/tex/solstice_travertine_marble.webp', { srgb: true, flipY: true }).then((t) => {
    if (t) sharedUniforms.uConcreteTex.value = t;
  });
  loadTexAsync('./assets/classics-v2/tex/solstice_travertine_marble-n.webp', { flipY: true }).then((t) => {
    if (t) sharedUniforms.uConcreteNormal.value = t;
  });
  loadTexAsync('./assets/classics-v2/tex/solstice_travertine_marble-r.webp', { flipY: true }).then((t) => {
    if (t) sharedUniforms.uConcreteRough.value = t;
  });
  loadTexAsync('./assets/classics-v2/tex/solstice_moss_pavers.webp', { srgb: true, flipY: true }).then((t) => {
    if (t) sharedUniforms.uMossTileTex.value = t;
  });
  loadTexAsync('./assets/classics-v2/tex/solstice_moss_pavers-n.webp', { flipY: true }).then((t) => {
    if (t) sharedUniforms.uMossNormal.value = t;
  });
  loadTexAsync('./assets/classics-v2/tex/solstice_moss_pavers-r.webp', { flipY: true }).then((t) => {
    if (t) sharedUniforms.uMossRough.value = t;
  });
  loadTexAsync('./assets/temple-v2/tex/limestone_ashlar.webp', { srgb: true, flipY: true }).then((t) => {
    if (t) sharedUniforms.uAshlarTex.value = t;
  });

  // GLB PBR sets (flipY = false strictly for glTF UV conventions!)
  function createGLBMaterialSet(basePath, { wrap = THREE.RepeatWrapping } = {}) {
    const set = { map: null, normalMap: null, roughnessMap: null };
    const p1 = loadTexAsync(`${basePath}.webp`, { srgb: true, flipY: false, wrapS: wrap, wrapT: wrap }).then((t) => { set.map = t; });
    const p2 = loadTexAsync(`${basePath}-n.webp`, { flipY: false, wrapS: wrap, wrapT: wrap }).then((t) => { set.normalMap = t; });
    const p3 = loadTexAsync(`${basePath}-r.webp`, { flipY: false, wrapS: wrap, wrapT: wrap }).then((t) => { set.roughnessMap = t; });
    set.ready = Promise.all([p1, p2, p3]);
    return set;
  }

  const glbTravPBR   = createGLBMaterialSet('./assets/classics-v2/tex/solstice_travertine_marble');
  const glbMossPBR   = createGLBMaterialSet('./assets/classics-v2/tex/solstice_moss_pavers');
  const glbAshlarPBR = createGLBMaterialSet('./assets/temple-v2/tex/limestone_ashlar');
  const glbBronzePBR = createGLBMaterialSet('./assets/temple-v2/tex/gold_bronze_relief');
  const glbIvyPBR    = createGLBMaterialSet('./assets/temple-v2/tex/ivy_foliage_atlas', { wrap: THREE.ClampToEdgeWrapping });

  // Build museum-grade PBR materials for Blender 4.5 GLBs (updated cleanly once async WebPs land!)
  const colTravMat = new THREE.MeshStandardMaterial({
    color: 0xf4ede0,
    roughness: 0.78,
    metalness: 0.0,
    normalScale: new THREE.Vector2(0.55, 0.55)
  });
  applyGISHProbeHook(colTravMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.32,
    waterlineDamp: true,
    waterCaustics: true,
    sharedUniforms
  });

  const statueMarbleMat = new THREE.MeshStandardMaterial({
    color: 0xeae0ce,
    map: honedMarble.map,
    normalMap: honedMarble.normalMap,
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughness: 0.38,
    metalness: 0.02
  });
  applyGISHProbeHook(statueMarbleMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.22,
    waterlineDamp: true,
    waterCaustics: true,
    sharedUniforms
  });

  const glbMossMat = new THREE.MeshStandardMaterial({
    color: 0x7e9960,
    roughness: 0.90,
    metalness: 0.0,
    normalScale: new THREE.Vector2(0.75, 0.75)
  });
  applyGISHProbeHook(glbMossMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.28,
    waterlineDamp: true
  });

  const glbBronzeMat = new THREE.MeshStandardMaterial({
    color: 0xf4cc76,
    roughness: 0.24,
    metalness: 0.82,
    envMapIntensity: 1.48,
    normalScale: new THREE.Vector2(0.55, 0.55)
  });
  applyGISHProbeHook(glbBronzeMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.55,
    waterCaustics: true,
    sharedUniforms
  });

  const rubbleStoneMat = new THREE.MeshStandardMaterial({
    color: 0xded4c3,
    roughness: 0.84,
    metalness: 0.0,
    normalScale: new THREE.Vector2(0.85, 0.85)
  });
  applyGISHProbeHook(rubbleStoneMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.26,
    waterlineDamp: true,
    waterCaustics: true,
    sharedUniforms
  });

  // Textured weathered vine-bark map so ivy stems NEVER read as flat black untextured tubes!
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = 128;
  barkCanvas.height = 128;
  const bCtx = barkCanvas.getContext('2d');
  bCtx.fillStyle = '#4f3f2c';
  bCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 64; i++) {
    const x = (i * 19) % 128;
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(116,96,68,0.45)' : 'rgba(38,28,18,0.55)';
    bCtx.fillRect(x, 0, 2 + (i % 3), 128);
  }
  const barkTex = new THREE.CanvasTexture(barkCanvas);
  barkTex.wrapS = THREE.RepeatWrapping;
  barkTex.wrapT = THREE.RepeatWrapping;
  barkTex.repeat.set(2, 6);
  barkTex.colorSpace = THREE.SRGBColorSpace;
  loadedTextures.push(barkTex);

  const ivyStemMat = new THREE.MeshStandardMaterial({
    color: 0x766248,
    map: barkTex,
    bumpMap: barkTex,
    bumpScale: 0.05,
    roughness: 0.86,
    metalness: 0.0
  });
  applyGISHProbeHook(ivyStemMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.35,
    swayAmp: 0.065,
    timeUniform: sharedUniforms.uTime
  });

  const ivyCardsMat = new THREE.MeshStandardMaterial({
    color: 0x9cb478,
    roughness: 0.64,
    metalness: 0.0,
    emissive: new THREE.Color(0x14220c),
    emissiveIntensity: 0.28,
    alphaTest: 0.46,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
    normalScale: new THREE.Vector2(0.85, 0.85)
  });
  applyGISHProbeHook(ivyCardsMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.55,
    swayAmp: 0.085,
    timeUniform: sharedUniforms.uTime,
    sunDirUniform: sharedUniforms.uSunDir,
    sunColorUniform: sharedUniforms.uBeamColor,
    translucency: 0.62
  });

  const glbDisposables = [colTravMat, statueMarbleMat, glbMossMat, glbBronzeMat, rubbleStoneMat, ivyStemMat, ivyCardsMat];

  glbTravPBR.ready.then(() => {
    if (glbTravPBR.map) colTravMat.map = glbTravPBR.map;
    if (glbTravPBR.normalMap) colTravMat.normalMap = glbTravPBR.normalMap;
    if (glbTravPBR.roughnessMap) colTravMat.roughnessMap = glbTravPBR.roughnessMap;
    colTravMat.needsUpdate = true;
  });
  glbMossPBR.ready.then(() => {
    if (glbMossPBR.map) glbMossMat.map = glbMossPBR.map;
    if (glbMossPBR.normalMap) glbMossMat.normalMap = glbMossPBR.normalMap;
    if (glbMossPBR.roughnessMap) glbMossMat.roughnessMap = glbMossPBR.roughnessMap;
    glbMossMat.needsUpdate = true;
  });
  glbAshlarPBR.ready.then(() => {
    if (glbAshlarPBR.map) rubbleStoneMat.map = glbAshlarPBR.map;
    if (glbAshlarPBR.normalMap) rubbleStoneMat.normalMap = glbAshlarPBR.normalMap;
    if (glbAshlarPBR.roughnessMap) rubbleStoneMat.roughnessMap = glbAshlarPBR.roughnessMap;
    rubbleStoneMat.needsUpdate = true;
  });
  glbBronzePBR.ready.then(() => {
    if (glbBronzePBR.map) glbBronzeMat.map = glbBronzePBR.map;
    if (glbBronzePBR.normalMap) glbBronzeMat.normalMap = glbBronzePBR.normalMap;
    if (glbBronzePBR.roughnessMap) glbBronzeMat.roughnessMap = glbBronzePBR.roughnessMap;
    glbBronzeMat.needsUpdate = true;
  });
  glbIvyPBR.ready.then(() => {
    if (glbIvyPBR.map) ivyCardsMat.map = glbIvyPBR.map;
    if (glbIvyPBR.normalMap) ivyCardsMat.normalMap = glbIvyPBR.normalMap;
    if (glbIvyPBR.roughnessMap) ivyCardsMat.roughnessMap = glbIvyPBR.roughnessMap;
    ivyCardsMat.needsUpdate = true;
  });

  const glbMaterials = {
    column: {
      marble_travertine: colTravMat,
      marble_moss: glbMossMat,
      bronze_inlay: glbBronzeMat,
      default: colTravMat
    },
    statue: {
      marble_travertine: statueMarbleMat,
      marble_moss: glbMossMat,
      bronze_inlay: glbBronzeMat,
      default: statueMarbleMat
    },
    rubble: {
      rubble_stone: rubbleStoneMat,
      rubble_moss: glbMossMat,
      default: rubbleStoneMat
    },
    ivy: {
      ivy_stem: ivyStemMat,
      foliage_ivy_cards: ivyCardsMat,
      default: ivyCardsMat
    }
  };

  // Load Pre-Baked C++20 3-Bounce Multi-Bounce GI Lightmap & 24x12x24 L1 SH Probes
  let giBake = null;
  const giReadyPromise = loadGIBake('./assets/solstice-vault', { THREE })
    .then((bake) => {
      giBake = bake;
      giUniforms.uGiIrradiance.value = bake.irradianceTexture;
      giUniforms.uGiDirection.value = bake.directionTexture;
      giUniforms.uGiSh0.value = bake.probes.sh0;
      giUniforms.uGiShX.value = bake.probes.shX;
      giUniforms.uGiShY.value = bake.probes.shY;
      giUniforms.uGiShZ.value = bake.probes.shZ;
      giUniforms.uGiProbeMin.value.copy(bake.probes.probeMin);
      giUniforms.uGiProbeMax.value.copy(bake.probes.probeMax);
      giUniforms.uGiHasBake.value = 1.0;
      return bake;
    })
    .catch((err) => {
      console.warn('[SolsticeVault] C++ GI bake load fallback:', err?.message || err);
      return null;
    });

  // --- Build Identical Pure-JS Geometry + Non-Overlapping UV2 Atlas ---
  const geomData = buildSolsticeTempleGeometryData();
  const { colliders, pillarFoamPositions, oculusSpecs } = geomData;

  const mergedConcreteGeo = buildBufferGeometryFromGroup(geomData.groups.concrete);
  const mergedFloorGeo = buildBufferGeometryFromGroup(geomData.groups.floor);
  const mergedTrimGeo = buildBufferGeometryFromGroup(geomData.groups.trim);

  const concreteMat = createBrutalistConcreteMaterial(sharedUniforms, giUniforms, {
    baseColor: 0xe8dfd0,
    roughness: 0.80,
    metalness: 0.0,
    causticCeiling: 5.8,
    isSubmergedFloor: false
  });

  const floorMat = createBrutalistConcreteMaterial(sharedUniforms, giUniforms, {
    baseColor: 0x9aa494,
    roughness: 0.78,
    metalness: 0.0,
    causticCeiling: 1.5,
    isSubmergedFloor: true
  });

  const trimMat = createBronzeTrimMaterial(sharedUniforms, giUniforms);
  glbBronzePBR.ready.then(() => {
    if (glbBronzePBR.map) {
      const m = glbBronzePBR.map.clone();
      m.flipY = true;
      m.needsUpdate = true;
      trimMat.map = m;
      loadedTextures.push(m);
    }
    if (glbBronzePBR.roughnessMap) {
      const r = glbBronzePBR.roughnessMap.clone();
      r.flipY = true;
      r.needsUpdate = true;
      trimMat.roughnessMap = r;
      loadedTextures.push(r);
    }
    trimMat.needsUpdate = true;
  });

  const templeGroup = new THREE.Group();

  const concreteMesh = new THREE.Mesh(mergedConcreteGeo, concreteMat);
  concreteMesh.castShadow = true;
  concreteMesh.receiveShadow = true;
  templeGroup.add(concreteMesh);

  const floorMesh = new THREE.Mesh(mergedFloorGeo, floorMat);
  floorMesh.receiveShadow = true;
  templeGroup.add(floorMesh);

  const trimMesh = new THREE.Mesh(mergedTrimGeo, trimMat);
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  templeGroup.add(trimMesh);

  // Swap out blocky procedural columns/rubble/statue-benches cleanly as soon as Blender 4.5 GLBs mount!
  // (UV2 atlas remains 100% unchanged so pre-baked C++ 3-bounce GI stays pixel-locked on every vault & wall!)
  let replacedSwapped = false;
  const swapOutProceduralColumns = () => {
    if (replacedSwapped) return;
    replacedSwapped = true;
    if (geomData.groups.concrete.filteredIndices) {
      mergedConcreteGeo.setIndex(new THREE.BufferAttribute(geomData.groups.concrete.filteredIndices, 1));
    }
    if (geomData.groups.trim.filteredIndices) {
      mergedTrimGeo.setIndex(new THREE.BufferAttribute(geomData.groups.trim.filteredIndices, 1));
    }
  };

  // Mount Blender 4.5 Corinthian columns, snapped ruins, classical marble oracle statues, travertine rubble & 3x2 ivy!
  const blenderHeroes = buildBlenderSanctumAssetBundle(oculusSpecs, colliders, glbMaterials, swapOutProceduralColumns);
  templeGroup.add(blenderHeroes.group);

  scene.add(templeGroup);

  // ------------------------------------------------------------------
  // 6. GOLDEN MEDITERRANEAN SKY DOME + DYNAMIC PMREM GENERATOR IBL
  // ------------------------------------------------------------------
  const skyGeo = new THREE.SphereGeometry(420, 32, 20);
  const skyMat = createNishitaSkyMaterial(sharedUniforms);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.userData.skipWireframe = true;
  scene.add(skyMesh);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileCubemapShader();
  const pmremScene = new THREE.Scene();
  const pmremSkyMesh = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), skyMat);
  pmremScene.add(pmremSkyMesh);
  let envRT = null;

  function updatePMREM() {
    const nextRT = pmremGenerator.fromScene(pmremScene, 0.04);
    if (envRT) envRT.dispose();
    envRT = nextRT;
    scene.environment = envRT.texture;
  }

  // Load panoramic sky textures (MirroredRepeatWrapping along U eliminates any 360-deg seam!)
  loadTexAsync('./assets/temple-v2/tex/golden_cathedral_sky.webp', {
    srgb: true,
    flipY: true,
    wrapS: THREE.MirroredRepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    aniso: 1
  }).then((t) => {
    if (t) {
      sharedUniforms.uSkyGolden.value = t;
      sharedUniforms.uHasSkyGolden.value = 1.0;
      updatePMREM();
    }
  });
  loadTexAsync('./assets/classics-v2/tex/storm_ocean_sky.webp', {
    srgb: true,
    flipY: true,
    wrapS: THREE.MirroredRepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    aniso: 1
  }).then((t) => {
    if (t) {
      sharedUniforms.uSkyStorm.value = t;
      sharedUniforms.uHasSkyStorm.value = 1.0;
      if (currentMood.id === 'storm') updatePMREM();
    }
  });
  loadTexAsync('./assets/classics-v2/tex/paris_moonlight_sky.webp', {
    srgb: true,
    flipY: true,
    wrapS: THREE.MirroredRepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    aniso: 1
  }).then((t) => {
    if (t) {
      sharedUniforms.uSkyNight.value = t;
      sharedUniforms.uHasSkyNight.value = 1.0;
      if (currentMood.id === 'midnight') updatePMREM();
    }
  });

  const assetsReadyPromise = Promise.all([
    giReadyPromise,
    blenderHeroes.readyPromise,
    Promise.all(texPromises)
  ]).then(() => {
    updatePMREM();
    return true;
  });

  // ------------------------------------------------------------------
  // 7. DIRECTIONAL SUNLIGHT (2048x2048 PCFSoftShadowMap) + HEMI + FOG
  // ------------------------------------------------------------------
  const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const shadowRes = isCoarsePointer ? 1024 : 2048;
  const sunLight = new THREE.DirectionalLight(initialMood.sunColor, initialMood.sunIntensity);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 220;
  const shadowExtent = 78;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.00048;
  sunLight.shadow.normalBias = 0.048;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(
    initialMood.hemiSky,
    initialMood.hemiGround,
    initialMood.hemiIntensity
  );
  scene.add(hemiLight);

  // Restrained central water-bounce fill (C++ 3-bounce GI lightmap handles true indirect radiosity!)
  const bounceLight = new THREE.PointLight(0xffcf88, 3.2, 34, 1.8);
  bounceLight.position.set(0, 2.2, 0);
  scene.add(bounceLight);

  // Flickering Warm Amber Sanctuary Braziers flanking the Central Triumphal Arch Pillars & Statues!
  const brazierGroup = new THREE.Group();
  const brazierBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x3b2d1e,
    roughness: 0.36,
    metalness: 0.86,
    envMapIntensity: 1.15
  });
  const brazierEmberMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.4, 1.35, 0.28)
  });

  // Soft warm radial ember halo sprite (zero external texture fetch!)
  const bHaloCanvas = document.createElement('canvas');
  bHaloCanvas.width = 64;
  bHaloCanvas.height = 64;
  const bhCtx = bHaloCanvas.getContext('2d');
  const bhGrad = bhCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
  bhGrad.addColorStop(0.0, 'rgba(255, 224, 148, 0.95)');
  bhGrad.addColorStop(0.28, 'rgba(255, 138, 42, 0.55)');
  bhGrad.addColorStop(0.65, 'rgba(214, 76, 18, 0.16)');
  bhGrad.addColorStop(1.0, 'rgba(180, 48, 8, 0.0)');
  bhCtx.fillStyle = bhGrad;
  bhCtx.fillRect(0, 0, 64, 64);
  const bHaloTex = new THREE.CanvasTexture(bHaloCanvas);
  bHaloTex.colorSpace = THREE.SRGBColorSpace;

  const brazierPlacements = [
    { x: -5.25, y: 0.72, z:  2.75, phase: 0.0 },
    { x:  5.25, y: 0.72, z:  2.75, phase: 1.9 },
    { x: -5.25, y: 0.72, z: -2.75, phase: 3.4 },
    { x:  5.25, y: 0.72, z: -2.75, phase: 5.1 }
  ];
  const brazierHalos = [];
  const brazierBaseGeo = new THREE.CylinderGeometry(0.22, 0.34, 0.88, 12);
  const brazierBowlGeo = new THREE.CylinderGeometry(0.46, 0.24, 0.28, 14);
  const brazierEmberGeo = new THREE.SphereGeometry(0.32, 12, 8);
  for (const bp of brazierPlacements) {
    const unit = new THREE.Group();
    unit.position.set(bp.x, bp.y, bp.z);
    const ped = new THREE.Mesh(brazierBaseGeo, brazierBronzeMat);
    ped.position.y = 0.44;
    const bowl = new THREE.Mesh(brazierBowlGeo, brazierBronzeMat);
    bowl.position.y = 0.96;
    const embers = new THREE.Mesh(brazierEmberGeo, brazierEmberMat);
    embers.scale.set(1.0, 0.36, 1.0);
    embers.position.y = 1.08;
    const haloMat = new THREE.SpriteMaterial({
      map: bHaloTex,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = 1.42;
    halo.scale.set(1.75, 2.05, 1.0);
    halo.userData.skipWireframe = true;
    halo.userData.phase = bp.phase;
    brazierHalos.push(halo);
    unit.add(ped, bowl, embers, halo);
    brazierGroup.add(unit);
  }
  scene.add(brazierGroup);

  // 2 High-Impact Warm Amber Brazier PointLights casting dynamic firelight across the central triumphal arch pillars & statues!
  const brazierLightWest = new THREE.PointLight(0xff8e2e, 7.8, 22, 1.75);
  brazierLightWest.position.set(-5.25, 2.35, 0.4);
  scene.add(brazierLightWest);

  const brazierLightEast = new THREE.PointLight(0xff8e2e, 7.8, 22, 1.75);
  brazierLightEast.position.set(5.25, 2.35, 0.4);
  scene.add(brazierLightEast);

  scene.fog = new THREE.FogExp2(initialMood.fogColor.getHex(), initialMood.fogDensity);

  // ------------------------------------------------------------------
  // 8. LAYERED VOLUMETRIC CREPUSCULAR SKYLIGHT SHAFTS (+ ARMILLARY HERO BEAM)
  // ------------------------------------------------------------------
  const beamMat = createSunbeamMaterial(sharedUniforms);
  const beamGroup = new THREE.Group();
  const beamEntries = [];

  for (const oc of oculusSpecs) {
    const shaftLen = 38.0;
    // Outer soft atmospheric crepuscular cone
    const coneGeo = new THREE.CylinderGeometry(oc.radius * 0.90, oc.radius * 1.56, shaftLen, 36, 1, true);
    coneGeo.translate(0, -shaftLen * 0.5, 0);
    const mesh = new THREE.Mesh(coneGeo, beamMat);
    mesh.position.set(oc.x, oc.y + 0.4, oc.z);
    mesh.renderOrder = 10;
    mesh.userData.skipWireframe = true;
    beamGroup.add(mesh);
    beamEntries.push({ mesh, oculus: oc });

    // Focused inner golden crepuscular core shaft on the 3 primary oculi for unmistakable volumetric depth!
    if (oc.radius >= 4.5) {
      const coreGeo = new THREE.CylinderGeometry(oc.radius * 0.42, oc.radius * 0.86, shaftLen, 28, 1, true);
      coreGeo.translate(0, -shaftLen * 0.5, 0);
      const coreMesh = new THREE.Mesh(coreGeo, beamMat);
      coreMesh.position.set(oc.x, oc.y + 0.35, oc.z);
      coreMesh.renderOrder = 11;
      coreMesh.userData.skipWireframe = true;
      beamGroup.add(coreMesh);
      beamEntries.push({ mesh: coreMesh, oculus: oc });
    }
  }

  // Dedicated Hero Observatory Sunbeam Shaft catching the Bronze Celestial Armillary at (0, 4.85, -16)
  {
    const heroShaftLen = 34.0;
    const heroConeGeo = new THREE.CylinderGeometry(2.6, 5.4, heroShaftLen, 32, 1, true);
    heroConeGeo.translate(0, -heroShaftLen * 0.5, 0);
    const heroBeam = new THREE.Mesh(heroConeGeo, beamMat);
    // Anchored high along the northern vault light-well so the sunbeam rakes cleanly through (0, 4.85, -16)!
    heroBeam.position.set(7.4, 21.8, -6.2);
    heroBeam.renderOrder = 11;
    heroBeam.userData.skipWireframe = true;
    beamGroup.add(heroBeam);
    beamEntries.push({ mesh: heroBeam, oculus: { x: 7.4, y: 21.8, z: -6.2, radius: 3.2 }, followArmillary: true });
  }
  scene.add(beamGroup);

  // ------------------------------------------------------------------
  // 9. SWIRLING BACKLIT GOLDEN DUST MOTES & RAIN STREAKS
  // ------------------------------------------------------------------
  const dustMotes = createDustMotes(sharedUniforms, 2800);
  scene.add(dustMotes);

  // ------------------------------------------------------------------
  // Sun Angle, Lighting Mood & Live G-Key C++ GI Split Controller
  // ------------------------------------------------------------------
  let currentMood = initialMood;
  let sunElevationDeg = initialMood.defaultElevation;
  let sunAzimuthDeg = initialMood.azimuthDeg;
  let giModeIndex = 0; // 0 = FULL GI, 1 = SPLIT COMPARE, 2 = DIRECT ONLY
  let lastPmremElev = -999;
  let lastPmremMood = '';
  let lastPmremTime = -999;

  const _up = new THREE.Vector3(0, 1, 0);
  const _beamDir = new THREE.Vector3();
  const _beamQuat = new THREE.Quaternion();

  function setGiMode(idx) {
    giModeIndex = ((idx % GI_MODES.length) + GI_MODES.length) % GI_MODES.length;
    const mode = GI_MODES[giModeIndex];
    giUniforms.uGiSplitX.value = mode.splitX;
    giUniforms.uGiIntensity.value = mode.intensity;
    // When full Direct-Only mode is active, dim the central dynamic bounce point light too
    const baseBounce = currentMood.id === 'golden' ? 3.2 : currentMood.id === 'midnight' ? 2.4 : 2.2;
    bounceLight.intensity = mode.id === 'direct' ? 0.0 : baseBounce;
    return mode;
  }

  function cycleGiMode() {
    return setGiMode(giModeIndex + 1);
  }

  function syncViewportWidth(pixelWidth) {
    giUniforms.uGiRenderWidth.value = Math.max(1, pixelWidth);
  }

  function applySunOrientation(forcePmrem = false) {
    const elevRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(sunElevationDeg, 10, 82));
    const azimRad = THREE.MathUtils.degToRad(sunAzimuthDeg + (sunElevationDeg - 30) * 0.72);

    const cosE = Math.cos(elevRad);
    const sx = Math.sin(azimRad) * cosE;
    const sy = Math.sin(elevRad);
    const sz = Math.cos(azimRad) * cosE;

    sharedUniforms.uSunDir.value.set(sx, sy, sz).normalize();
    sunLight.position.copy(sharedUniforms.uSunDir.value).multiplyScalar(92);
    sunLight.target.position.set(0, 2, 0);
    sunLight.target.updateMatrixWorld();

    _beamDir.copy(sharedUniforms.uSunDir.value).normalize();
    _beamQuat.setFromUnitVectors(_up, _beamDir);
    for (const entry of beamEntries) {
      if (entry.followArmillary) {
        // Keep the Hero Observatory sunbeam anchored so it always pierces straight across (0, 4.85, -16.0)!
        entry.mesh.position.set(
          _beamDir.x * 20.5,
          4.85 + _beamDir.y * 20.5,
          -16.0 + _beamDir.z * 20.5
        );
      }
      entry.mesh.quaternion.copy(_beamQuat);
    }

    if (currentMood.id === 'golden') {
      const lowFactor = 1.0 - THREE.MathUtils.smoothstep(sunElevationDeg, 12, 52);
      sunLight.color.setRGB(
        1.0,
        THREE.MathUtils.lerp(0.90, 0.72, lowFactor),
        THREE.MathUtils.lerp(0.76, 0.42, lowFactor)
      );
      sharedUniforms.uBeamColor.value.copy(sunLight.color);
      sharedUniforms.uCausticColor.value.setRGB(
        1.0,
        THREE.MathUtils.lerp(0.92, 0.80, lowFactor),
        THREE.MathUtils.lerp(0.74, 0.50, lowFactor)
      );
      bounceLight.color.copy(sharedUniforms.uCausticColor.value);
      // Warm GI tint slightly as sun drops lower toward sunset horizon
      giUniforms.uGiTint.value.setRGB(
        THREE.MathUtils.lerp(0.96, 1.05, lowFactor),
        THREE.MathUtils.lerp(0.98, 0.94, lowFactor),
        THREE.MathUtils.lerp(1.02, 0.84, lowFactor)
      );
    }

    const now = performance.now();
    if (
      forcePmrem ||
      lastPmremMood !== currentMood.id ||
      (Math.abs(sunElevationDeg - lastPmremElev) > 2.2 && now - lastPmremTime > 220)
    ) {
      updatePMREM();
      lastPmremElev = sunElevationDeg;
      lastPmremMood = currentMood.id;
      lastPmremTime = now;
    }
  }

  function setMood(moodKey, preserveSunAngle = false) {
    const mood = LIGHTING_MOODS[moodKey] || LIGHTING_MOODS.golden;
    currentMood = mood;
    sharedUniforms.uMood.value = mood.moodIndex;
    sharedUniforms.uCausticColor.value.copy(mood.causticColor);
    sharedUniforms.uBeamColor.value.copy(mood.beamColor);
    sharedUniforms.uBeamOpacity.value = mood.beamOpacity;
    sharedUniforms.uRainAmount.value = mood.rainAmount;
    sharedUniforms.uWaterTint.value.copy(mood.waterTint);
    sharedUniforms.uWaterDeepTint.value.copy(mood.waterDeepTint);
    giUniforms.uGiTint.value.copy(mood.giTint);

    sunLight.color.copy(mood.sunColor);
    sunLight.intensity = mood.sunIntensity;
    hemiLight.color.copy(mood.hemiSky);
    hemiLight.groundColor.copy(mood.hemiGround);
    hemiLight.intensity = mood.hemiIntensity;
    bounceLight.color.copy(mood.causticColor);

    const mode = GI_MODES[giModeIndex];
    const baseBounce = mood.id === 'golden' ? 3.2 : mood.id === 'midnight' ? 2.4 : 2.2;
    bounceLight.intensity = mode.id === 'direct' ? 0.0 : baseBounce;

    scene.fog.color.copy(mood.fogColor);
    scene.fog.density = mood.fogDensity;
    scene.environmentIntensity = mood.envIntensity;

    sunAzimuthDeg = mood.azimuthDeg;
    if (!preserveSunAngle) {
      sunElevationDeg = mood.defaultElevation;
    }
    applySunOrientation(true);
    return { mood, sunElevationDeg };
  }

  function setSunElevation(deg) {
    sunElevationDeg = THREE.MathUtils.clamp(deg, 12, 78);
    applySunOrientation(false);
  }

  function setCausticIntensity(val) {
    sharedUniforms.uCausticIntensity.value = THREE.MathUtils.clamp(val, 0.0, 2.2);
  }

  // Hybrid Analytical + Live C++ L1 SH Volumetric Probe Eye-Adaptation Luminance Estimator!
  function sampleLocalLightFactor(worldPos) {
    const inSideCrypt =
      THREE.MathUtils.smoothstep(Math.abs(worldPos.x), 12.2, 16.0) *
      (1.0 - THREE.MathUtils.smoothstep(worldPos.y, 8.2, 10.6));

    let oculusGlow = 0.0;
    for (const oc of oculusSpecs) {
      const dx = worldPos.x - oc.x;
      const dz = worldPos.z - oc.z;
      const dist = Math.hypot(dx, dz);
      oculusGlow = Math.max(oculusGlow, 1.0 - THREE.MathUtils.smoothstep(dist, oc.radius * 0.5, oc.radius * 2.1));
    }

    const inOpenApse = THREE.MathUtils.smoothstep(Math.abs(worldPos.z), 61.0, 68.0);
    const sunlit = Math.max(oculusGlow * (1.0 - inSideCrypt), inOpenApse);
    let factor = THREE.MathUtils.clamp(0.32 + sunlit * 0.68 - inSideCrypt * 0.24, 0.14, 1.0);

    // Fuse actual pre-baked C++ 3D L1 SH volumetric probe irradiance when loaded!
    if (giBake && giBake.probes) {
      const [ir, ig, ib] = giBake.probes.sampleCPU(worldPos.x, worldPos.y, worldPos.z, 0, 1, 0);
      const probeLum = 0.2126 * ir + 0.7152 * ig + 0.0722 * ib;
      const probeNorm = THREE.MathUtils.clamp((probeLum - 0.22) / 1.35, 0.08, 1.0);
      factor = factor * 0.55 + probeNorm * 0.45;
    }

    return THREE.MathUtils.clamp(factor, 0.12, 1.0);
  }

  // Initial mood + PMREM bake
  setMood(initialMoodKey, false);

  return {
    templeGroup,
    concreteMesh,
    floorMesh,
    trimMesh,
    skyMesh,
    beamGroup,
    dustMotes,
    sunLight,
    sharedUniforms,
    giUniforms,
    pbrSets: { travertine: glbTravPBR, bronze: glbBronzePBR },
    giReadyPromise,
    assetsReadyPromise,
    colliders,
    pillarFoamPositions,
    oculusSpecs,
    getMood: () => currentMood,
    getSunElevation: () => sunElevationDeg,
    getGiMode: () => GI_MODES[giModeIndex],
    setGiMode,
    cycleGiMode,
    syncViewportWidth,
    setMood,
    setSunElevation,
    setCausticIntensity,
    sampleLocalLightFactor,
    update(elapsedTime) {
      sharedUniforms.uTime.value = elapsedTime;

      // Sync real directional shadow map to volumetric shafts, concrete caustics & calm Fresnel water!
      if (sunLight.shadow && sunLight.shadow.map && sunLight.shadow.map.texture) {
        sharedUniforms.uSunShadowMap.value = sunLight.shadow.map.texture;
        sharedUniforms.uSunShadowMatrix.value.copy(sunLight.shadow.matrix);
        sharedUniforms.uHasShadowMap.value = 1.0;
      }

      const mode = GI_MODES[giModeIndex];
      if (mode.id === 'direct') {
        bounceLight.intensity = 0.0;
      } else {
        const shimmer = 1.0 + 0.06 * Math.sin(elapsedTime * 2.4) + 0.04 * Math.cos(elapsedTime * 3.9);
        bounceLight.intensity = (currentMood.id === 'golden' ? 3.2 : currentMood.id === 'midnight' ? 2.4 : 2.2) * shimmer;
      }

      // Organic multi-frequency warm amber brazier firelight flicker on central triumphal arch pillars & statues
      const brazierBase = currentMood.id === 'golden' ? 7.8 : currentMood.id === 'midnight' ? 9.2 : 6.2;
      const flW = 1.0 + Math.sin(elapsedTime * 6.3) * 0.14 + Math.cos(elapsedTime * 14.7) * 0.08 + Math.sin(elapsedTime * 23.1) * 0.04;
      const flE = 1.0 + Math.sin(elapsedTime * 5.9 + 2.1) * 0.14 + Math.cos(elapsedTime * 13.4 + 1.3) * 0.08 + Math.sin(elapsedTime * 21.7 + 0.7) * 0.04;
      brazierLightWest.intensity = brazierBase * flW;
      brazierLightEast.intensity = brazierBase * flE;
      for (let i = 0; i < brazierHalos.length; i++) {
        const h = brazierHalos[i];
        const ph = h.userData.phase || 0;
        const pulse = 1.0 + Math.sin(elapsedTime * 7.2 + ph) * 0.11 + Math.cos(elapsedTime * 16.3 + ph) * 0.05;
        h.scale.set(1.70 * pulse, 2.02 * (0.94 + 0.12 * pulse), 1.0);
        h.material.opacity = THREE.MathUtils.clamp(0.76 * pulse, 0.55, 0.96);
      }
    },
    dispose() {
      if (envRT) envRT.dispose();
      pmremGenerator.dispose();
      blenderHeroes.dispose();
      for (const m of glbDisposables) m.dispose();
      honedMarble.map.dispose();
      honedMarble.normalMap.dispose();
      fallbackConcreteTex.dispose();
      fallbackMossTileTex.dispose();
      dummyGI.irrTex.dispose();
      dummyGI.dirTex.dispose();
      dummyGI.sh0.dispose();
      dummyGI.shX.dispose();
      dummyGI.shY.dispose();
      dummyGI.shZ.dispose();
      dummyGI.dummyWhite.dispose();
      dummyGI.dummyFlatNormal.dispose();
      dummyGI.dummyRough.dispose();
      for (const t of loadedTextures) t.dispose();
      if (giBake) giBake.dispose();
    }
  };
}

// ============================================================================
// WebGL2 RGBA16F 4x MSAA + Depth Circular Bokeh DoF + HDR NaN/Inf Firewall +
// 5-Mip Separable Gaussian Bloom + Filmic Action-Cam Optics + FXAA 3.11 +
// Edge-Safe Luminance Clarity Post-Processing Composer
// ============================================================================
const SANCTUM_FS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Airtight WebGL2 / Metal HDR NaN & Inf Firewall:
// Guarantees ZERO NaN/Inf black boxes in bloom, DoF, or tonemapping!
const SANCTUM_HDR_FIREWALL_GLSL = /* glsl */ `
  float sSafeHDRChan(float x) {
    if (x >= 0.0 && x <= 65000.0) return clamp(max(x, 0.0), 0.0, 24.0);
    if (x > 65000.0) return 24.0;
    return 0.0;
  }
  vec3 sSanitizeHDR(vec3 c) {
    vec3 safe = vec3(sSafeHDRChan(c.r), sSafeHDRChan(c.g), sSafeHDRChan(c.b));
    return clamp(max(safe, vec3(0.0)), vec3(0.0), vec3(24.0));
  }
`;

const SANCTUM_BLOOM_PREFILTER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;
  ${SANCTUM_HDR_FIREWALL_GLSL}

  void main() {
    vec3 col = sSanitizeHDR(texture2D(tInput, vUv).rgb);
    float br = max(col.r, max(col.g, col.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = (soft * soft) / max(4.0 * uKnee, 1e-4);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
    gl_FragColor = vec4(sSanitizeHDR(col * max(contrib, 0.0)), 1.0);
  }
`;

const SANCTUM_SEPARABLE_BLUR_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2 uDirection;
  varying vec2 vUv;
  ${SANCTUM_HDR_FIREWALL_GLSL}

  void main() {
    vec3 sum = sSanitizeHDR(texture2D(tInput, vUv).rgb) * 0.22702703;
    sum += sSanitizeHDR(texture2D(tInput, vUv + uDirection * 1.38461538).rgb) * 0.31621622;
    sum += sSanitizeHDR(texture2D(tInput, vUv - uDirection * 1.38461538).rgb) * 0.31621622;
    sum += sSanitizeHDR(texture2D(tInput, vUv + uDirection * 3.23076923).rgb) * 0.07027027;
    sum += sSanitizeHDR(texture2D(tInput, vUv - uDirection * 3.23076923).rgb) * 0.07027027;
    gl_FragColor = vec4(sSanitizeHDR(sum), 1.0);
  }
`;

const SANCTUM_BLOOM_COMBINE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tMip0;
  uniform sampler2D tMip1;
  uniform sampler2D tMip2;
  uniform sampler2D tMip3;
  uniform sampler2D tMip4;
  varying vec2 vUv;
  ${SANCTUM_HDR_FIREWALL_GLSL}

  void main() {
    vec3 b0 = sSanitizeHDR(texture2D(tMip0, vUv).rgb) * 0.14;
    vec3 b1 = sSanitizeHDR(texture2D(tMip1, vUv).rgb) * 0.20;
    vec3 b2 = sSanitizeHDR(texture2D(tMip2, vUv).rgb) * 0.24;
    vec3 b3 = sSanitizeHDR(texture2D(tMip3, vUv).rgb) * 0.23;
    vec3 b4 = sSanitizeHDR(texture2D(tMip4, vUv).rgb) * 0.19;
    gl_FragColor = vec4(sSanitizeHDR(b0 + b1 + b2 + b3 + b4), 1.0);
  }
`;

// Film-Grade Zero-Noise 4-Pass Separated Near/Far Circular Bokeh Depth-of-Field (Jimenez / UE5 Circle-DoF)
// Eliminates ALL hollow 8-dot wagon-wheel rings & IGN stipple on macro close-ups!
const SANCTUM_DOF_COC_GLSL = /* glsl */ `
  float dofLinearDepth(float d, float nearZ, float farZ) {
    float z = clamp(d, 0.0, 0.999999) * 2.0 - 1.0;
    return (2.0 * nearZ * farZ) / max(farZ + nearZ - z * (farZ - nearZ), 1e-5);
  }
  float dofSignedCoC(float dist, float focusDist, float focalLengthMm, float aperture, float resY, float maxCoC) {
    float f = focalLengthMm * 0.001;
    float focus = max(focusDist, f + 0.15);
    float signedMeters = (dist - focus) / max(dist, 0.08) * (f * f) / max(aperture * (focus - f), 1e-4);
    float cocPx = (signedMeters / 0.024) * resY;
    return clamp(cocPx, -maxCoC, maxCoC);
  }
  float dofEncodeCoC(float c, float maxCoC) {
    return clamp(c / max(maxCoC, 1.0), -1.0, 1.0) * 0.5 + 0.5;
  }
  float dofDecodeCoC(float a, float maxCoC) {
    return (a * 2.0 - 1.0) * maxCoC;
  }
`;

const SANCTUM_DOF_PREFILTER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform vec2  uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;
  uniform float uFocalLengthMm;
  uniform float uAperture;
  uniform float uMaxCoC;
  varying vec2 vUv;
  ${SANCTUM_HDR_FIREWALL_GLSL}
  ${SANCTUM_DOF_COC_GLSL}

  void main() {
    vec2 hPx = 0.5 / max(uResolution, vec2(1.0));
    vec2 uv0 = clamp(vUv + vec2(-hPx.x, -hPx.y), vec2(0.001), vec2(0.999));
    vec2 uv1 = clamp(vUv + vec2( hPx.x, -hPx.y), vec2(0.001), vec2(0.999));
    vec2 uv2 = clamp(vUv + vec2(-hPx.x,  hPx.y), vec2(0.001), vec2(0.999));
    vec2 uv3 = clamp(vUv + vec2( hPx.x,  hPx.y), vec2(0.001), vec2(0.999));

    vec3 col0 = sSanitizeHDR(texture2D(tScene, uv0).rgb);
    vec3 col1 = sSanitizeHDR(texture2D(tScene, uv1).rgb);
    vec3 col2 = sSanitizeHDR(texture2D(tScene, uv2).rgb);
    vec3 col3 = sSanitizeHDR(texture2D(tScene, uv3).rgb);

    float c0 = dofSignedCoC(dofLinearDepth(texture2D(tDepth, uv0).r, uNear, uFar), uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);
    float c1 = dofSignedCoC(dofLinearDepth(texture2D(tDepth, uv1).r, uNear, uFar), uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);
    float c2 = dofSignedCoC(dofLinearDepth(texture2D(tDepth, uv2).r, uNear, uFar), uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);
    float c3 = dofSignedCoC(dofLinearDepth(texture2D(tDepth, uv3).r, uNear, uFar), uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);

    float cMin = min(min(c0, c1), min(c2, c3));
    float outCoC;
    vec3 outCol;
    if (cMin < -0.5) {
      outCoC = cMin;
      float w0 = 1.0 / (1.0 + max(0.0, c0 - cMin) * 1.5);
      float w1 = 1.0 / (1.0 + max(0.0, c1 - cMin) * 1.5);
      float w2 = 1.0 / (1.0 + max(0.0, c2 - cMin) * 1.5);
      float w3 = 1.0 / (1.0 + max(0.0, c3 - cMin) * 1.5);
      outCol = (col0 * w0 + col1 * w1 + col2 * w2 + col3 * w3) / max(w0 + w1 + w2 + w3, 1e-4);
    } else {
      outCoC = (c0 + c1 + c2 + c3) * 0.25;
      float w0 = 1.0 / (1.0 + max(col0.r, max(col0.g, col0.b)) * 0.06);
      float w1 = 1.0 / (1.0 + max(col1.r, max(col1.g, col1.b)) * 0.06);
      float w2 = 1.0 / (1.0 + max(col2.r, max(col2.g, col2.b)) * 0.06);
      float w3 = 1.0 / (1.0 + max(col3.r, max(col3.g, col3.b)) * 0.06);
      outCol = (col0 * w0 + col1 * w1 + col2 * w2 + col3 * w3) / max(w0 + w1 + w2 + w3, 1e-4);
    }
    gl_FragColor = vec4(sSanitizeHDR(outCol), dofEncodeCoC(outCoC, uMaxCoC));
  }
`;

const SANCTUM_DOF_NEAR_DILATE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2  uDirection;
  uniform float uMaxCoC;
  uniform float uFirstPass;
  varying vec2 vUv;

  void main() {
    float maxNear = 0.0;
    float blurSum = 0.0;
    float wSum = 0.0;
    for (int k = -4; k <= 4; k++) {
      float fk = float(k);
      vec2 suv = clamp(vUv + uDirection * fk, vec2(0.001), vec2(0.999));
      vec4 s = texture2D(tInput, suv);
      float nVal = (uFirstPass > 0.5)
        ? clamp(max(-((s.a * 2.0 - 1.0) * uMaxCoC), 0.0) / max(uMaxCoC, 1.0), 0.0, 1.0)
        : s.r;
      float falloff = 1.0 - abs(fk) * 0.14;
      maxNear = max(maxNear, nVal * falloff);
      float gw = exp(-(fk * fk) * 0.18);
      blurSum += ((uFirstPass > 0.5) ? nVal : s.g) * gw;
      wSum += gw;
    }
    gl_FragColor = vec4(clamp(maxNear, 0.0, 1.0), clamp(blurSum / max(wSum, 1e-4), 0.0, 1.0), 0.0, 1.0);
  }
`;

function buildSanctumDofFarFrag(rings = 3) {
  const numRings = rings >= 3 ? 3 : 2;
  const maxJ = numRings === 3 ? 18 : 12;
  return /* glsl */ `
    precision highp float;
    uniform sampler2D tHalf;
    uniform vec2  uResolution;
    uniform float uMaxCoC;
    uniform float uBokehHighlight;
    varying vec2 vUv;
    ${SANCTUM_HDR_FIREWALL_GLSL}
    ${SANCTUM_DOF_COC_GLSL}

    void main() {
      vec4 center = texture2D(tHalf, vUv);
      float centerCoC = dofDecodeCoC(center.a, uMaxCoC);
      vec3 centerCol = sSanitizeHDR(center.rgb);
      if (centerCoC <= 0.35) {
        gl_FragColor = vec4(centerCol, 0.0);
        return;
      }
      vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
      vec3 acc = centerCol;
      float wSum = 1.0;
      for (int rIdx = 1; rIdx <= ${numRings}; rIdx++) {
        float ringFrac = float(rIdx) / ${numRings}.0;
        int segs = rIdx * 6;
        float stepAng = 6.2831853 / float(segs);
        float phaseOff = float(rIdx) * 0.5235988;
        float sampleR = ringFrac * centerCoC;
        for (int j = 0; j < ${maxJ}; j++) {
          if (j >= segs) break;
          float ang = float(j) * stepAng + phaseOff;
          vec2 off = vec2(cos(ang), sin(ang)) * sampleR * invRes;
          vec2 suv = clamp(vUv + off, vec2(0.001), vec2(0.999));
          vec4 s = texture2D(tHalf, suv);
          float sCoC = dofDecodeCoC(s.a, uMaxCoC);
          if (sCoC > 0.10) {
            vec3 sCol = sSanitizeHDR(s.rgb);
            float bgAccept = smoothstep(0.10, 1.35, sCoC) * smoothstep(centerCoC * 0.28, centerCoC * 0.85 + 0.45, sCoC + 0.55);
            float discCov = smoothstep(sampleR - 1.35, sampleR + 0.95, sCoC + 0.65);
            float luma = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
            float lumBoost = 1.0 + pow(clamp(luma - 0.85, 0.0, 5.0), 1.25) * uBokehHighlight;
            float w = bgAccept * discCov * lumBoost;
            acc += sCol * w;
            wSum += w;
          }
        }
      }
      gl_FragColor = vec4(sSanitizeHDR(acc / max(wSum, 1e-4)), clamp(centerCoC / max(uMaxCoC, 1.0), 0.0, 1.0));
    }
  `;
}

function buildSanctumDofNearFrag(rings = 2) {
  const numRings = rings >= 3 ? 3 : 2;
  const maxJ = numRings === 3 ? 18 : 12;
  const totalTaps = numRings === 3 ? 37.0 : 19.0;
  return /* glsl */ `
    precision highp float;
    uniform sampler2D tHalf;
    uniform sampler2D tNearDilate;
    uniform vec2  uResolution;
    uniform float uMaxCoC;
    uniform float uBokehHighlight;
    varying vec2 vUv;
    ${SANCTUM_HDR_FIREWALL_GLSL}
    ${SANCTUM_DOF_COC_GLSL}

    void main() {
      vec2 dil = texture2D(tNearDilate, vUv).rg;
      float dilatedNear = max(dil.r, dil.g) * uMaxCoC;
      if (dilatedNear <= 0.35) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        return;
      }
      vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
      vec4 center = texture2D(tHalf, vUv);
      float cNear = max(-dofDecodeCoC(center.a, uMaxCoC), 0.0);
      vec3 acc = vec3(0.0);
      float wSum = 0.0;
      float covSum = 0.0;
      if (cNear > 0.20) {
        vec3 cCol = sSanitizeHDR(center.rgb);
        float w0 = smoothstep(0.20, 1.2, cNear);
        acc += cCol * w0;
        wSum += w0;
        covSum += w0;
      }
      for (int rIdx = 1; rIdx <= ${numRings}; rIdx++) {
        float ringFrac = float(rIdx) / ${numRings}.0;
        int segs = rIdx * 6;
        float stepAng = 6.2831853 / float(segs);
        float phaseOff = float(rIdx) * 0.5235988;
        float sampleR = ringFrac * dilatedNear;
        for (int j = 0; j < ${maxJ}; j++) {
          if (j >= segs) break;
          float ang = float(j) * stepAng + phaseOff;
          vec2 off = vec2(cos(ang), sin(ang)) * sampleR * invRes;
          vec2 suv = clamp(vUv + off, vec2(0.001), vec2(0.999));
          vec4 s = texture2D(tHalf, suv);
          float sNear = max(-dofDecodeCoC(s.a, uMaxCoC), 0.0);
          if (sNear > 0.25) {
            float reach = smoothstep(sampleR - 1.35, sampleR + 0.85, sNear + 0.45);
            if (reach > 0.001) {
              vec3 sCol = sSanitizeHDR(s.rgb);
              float luma = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
              float lumBoost = 1.0 + pow(clamp(luma - 0.85, 0.0, 5.0), 1.25) * (uBokehHighlight * 0.75);
              acc += sCol * (reach * lumBoost);
              wSum += reach * lumBoost;
              covSum += reach;
            }
          }
        }
      }
      if (wSum <= 1e-4) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        return;
      }
      vec3 nearCol = sSanitizeHDR(acc / wSum);
      float nearAlpha = clamp((covSum / ${totalTaps.toFixed(1)}) * 2.15 * smoothstep(0.35, 2.4, dilatedNear), 0.0, 1.0);
      gl_FragColor = vec4(nearCol, nearAlpha);
    }
  `;
}

const SANCTUM_DOF_COMPOSITE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tFar;
  uniform sampler2D tNear;
  uniform vec2  uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;
  uniform float uFocalLengthMm;
  uniform float uAperture;
  uniform float uMaxCoC;
  varying vec2 vUv;
  ${SANCTUM_HDR_FIREWALL_GLSL}
  ${SANCTUM_DOF_COC_GLSL}

  vec4 sampleTent(sampler2D tex, vec2 uv, vec2 halfTexel) {
    vec4 s = texture2D(tex, uv) * 0.25;
    s += texture2D(tex, clamp(uv + vec2( halfTexel.x,  0.0), vec2(0.001), vec2(0.999))) * 0.125;
    s += texture2D(tex, clamp(uv + vec2(-halfTexel.x,  0.0), vec2(0.001), vec2(0.999))) * 0.125;
    s += texture2D(tex, clamp(uv + vec2( 0.0,  halfTexel.y), vec2(0.001), vec2(0.999))) * 0.125;
    s += texture2D(tex, clamp(uv + vec2( 0.0, -halfTexel.y), vec2(0.001), vec2(0.999))) * 0.125;
    s += texture2D(tex, clamp(uv + vec2( halfTexel.x,  halfTexel.y), vec2(0.001), vec2(0.999))) * 0.0625;
    s += texture2D(tex, clamp(uv + vec2(-halfTexel.x,  halfTexel.y), vec2(0.001), vec2(0.999))) * 0.0625;
    s += texture2D(tex, clamp(uv + vec2( halfTexel.x, -halfTexel.y), vec2(0.001), vec2(0.999))) * 0.0625;
    s += texture2D(tex, clamp(uv + vec2(-halfTexel.x, -halfTexel.y), vec2(0.001), vec2(0.999))) * 0.0625;
    return s;
  }

  void main() {
    vec3 sharpCol = sSanitizeHDR(texture2D(tScene, vUv).rgb);
    float depth = dofLinearDepth(texture2D(tDepth, vUv).r, uNear, uFar);
    float signedCoC = dofSignedCoC(depth, uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);

    vec2 halfTexel = 2.0 / max(uResolution, vec2(2.0));
    vec4 farSample = sampleTent(tFar, vUv, halfTexel);
    vec4 nearSample = sampleTent(tNear, vUv, halfTexel);

    float farBlend = smoothstep(0.45, 2.8, max(signedCoC, 0.0)) * smoothstep(0.005, 0.06, farSample.a);
    vec3 col = mix(sharpCol, sSanitizeHDR(farSample.rgb), farBlend);

    float nearValid = smoothstep(0.004, 0.04, nearSample.a);
    float nearBlend = clamp(max(nearSample.a, smoothstep(0.55, 2.6, max(-signedCoC, 0.0)) * nearValid), 0.0, 1.0) * nearValid;
    col = mix(col, sSanitizeHDR(nearSample.rgb), nearBlend);

    float blurMask = clamp(max(farBlend, nearBlend), 0.0, 1.0);
    gl_FragColor = vec4(sSanitizeHDR(col), blurMask);
  }
`;

// Optics + Pre-Scaled Zero-Smear Barrel UV + Sanitized Bloom + Dynamic Eye Adaptation + Filmic Tone Mapping
const SANCTUM_OPTICS_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform sampler2D tBloom;
  uniform float uBloomStrength;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uExposure;
  uniform float uBarrel;
  uniform float uChroma;
  uniform float uDroplets;
  uniform float uSpeedBoost;
  uniform float uVignette;
  uniform float uDofActive;
  varying vec2 vUv;
  ${SANCTUM_HDR_FIREWALL_GLSL}

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  vec2 dropletRefraction(vec2 uv, float t, float intensity) {
    if (intensity <= 0.005) return vec2(0.0);
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 centered = (uv - 0.5) * vec2(aspect, 1.0);
    float edgeMask = smoothstep(0.18, 0.62, length(centered));

    vec2 grid = vec2(uv.x * aspect * 7.5, uv.y * 7.5 + t * 0.55);
    vec2 id = floor(grid);
    vec2 f = fract(grid) - 0.5;

    vec2 rnd = hash22(id);
    vec2 center = (rnd - 0.5) * 0.52;
    center.y += sin(t * 1.4 + rnd.x * 6.28) * 0.08;

    vec2 diff = f - center;
    float r = length(diff);
    float dropRadius = mix(0.09, 0.21, rnd.y);
    float dropMask = smoothstep(dropRadius, dropRadius * 0.35, r);
    float dropActive = step(0.42, hash12(id + floor(t * 0.35)));
    return diff * dropMask * dropActive * edgeMask * intensity * 0.24;
  }

  vec3 acesFilmic(vec3 x) {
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
    return clamp(ACESOutputMat * (a / b), 0.0, 1.0);
  }

  vec3 agxCurve(vec3 x) {
    vec3 x2 = x * x;
    vec3 x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  }

  vec3 agxPunchy(vec3 color) {
    const mat3 INSET = mat3(
      0.8566271533, 0.1373189729, 0.1118982130,
      0.0951212405, 0.7612419906, 0.0767994186,
      0.0482516061, 0.1014390365, 0.8113023684
    );
    const mat3 OUTSET = mat3(
      1.1271005818, -0.1413297635, -0.1413297635,
     -0.1106066431,  1.1578237022, -0.1106066431,
     -0.0164939387, -0.0164939387,  1.2519364066
    );
    vec3 v = max(INSET * max(color, vec3(0.0)), vec3(1e-6));
    v = (clamp(log2(v), -12.47393, 4.026069) + 12.47393) / 16.5;
    v = clamp(OUTSET * clamp(agxCurve(v), 0.0, 1.0), 0.0, 1.0);
    v = pow(max(v, vec3(0.0)), vec3(1.14));
    float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
    v = clamp(vec3(l) + 1.15 * (v - vec3(l)), 0.0, 1.0);
    return pow(clamp(v, 0.0, 1.0), vec3(2.2));
  }

  vec3 linearToSRGB(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    // Exact pre-scaled barrel distortion: guaranteed strictly inside [0.002, 0.998] at every corner -> ZERO UV-clamp edge smear!
    vec2 p = vUv * 2.0 - 1.0;
    float r2 = dot(p, p);
    float k = uBarrel + uSpeedBoost * 0.028;
    float chromaAmp = uChroma + uSpeedBoost * 0.0022;
    float maxScale = 1.0 + k * 2.02 + chromaAmp * 2.5 + 0.006;
    vec2 warped = p * (1.0 + k * r2) / maxScale;
    vec2 uv = warped * 0.5 + 0.5;

    vec2 dropOff = dropletRefraction(uv, uTime, uDroplets);
    // Attenuate droplet refraction near outer 3% border so droplets NEVER cause border smear either
    float borderSafe = smoothstep(0.0, 0.035, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
    vec2 sampleUv = clamp(uv + dropOff * borderSafe, vec2(0.002), vec2(0.998));

    vec2 radDir = sampleUv - 0.5;
    float fullChroma = chromaAmp + length(dropOff) * 0.06;
    vec4 centerTap = texture2D(tDiffuse, sampleUv);
    float dofBlurMask = uDofActive > 0.5 ? clamp(centerTap.a, 0.0, 1.0) : 0.0;
    vec3 col;
    if (fullChroma > 0.00005) {
      float r = sSafeHDRChan(texture2D(tDiffuse, clamp(sampleUv + radDir * fullChroma, 0.002, 0.998)).r);
      float g = sSafeHDRChan(centerTap.g);
      float b = sSafeHDRChan(texture2D(tDiffuse, clamp(sampleUv - radDir * fullChroma, 0.002, 0.998)).b);
      col = vec3(r, g, b);
    } else {
      col = sSanitizeHDR(centerTap.rgb);
    }

    vec3 bloom = sSanitizeHDR(texture2D(tBloom, sampleUv).rgb);
    col = sSanitizeHDR(col + bloom * uBloomStrength);

    float dropSpec = clamp(length(dropOff) * 14.0, 0.0, 1.0);
    col += vec3(0.75, 0.85, 0.95) * dropSpec * 0.16;

    // Dynamic eye-adaptation exposure + hybrid AgX Punchy / ACES Filmic chiaroscuro grade
    col = sSanitizeHDR(col * uExposure);
    vec3 colAces = acesFilmic(col);
    vec3 colAgx  = agxPunchy(col);
    col = mix(colAces, colAgx, 0.65);

    // Rich observatory chiaroscuro split-tone: velvety cool-indigo shadows with readable ashlar detail vs warm golden travertine sun!
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 splitTint = mix(vec3(0.90, 0.95, 1.08), vec3(1.06, 1.01, 0.92), smoothstep(0.08, 0.74, luma));
    col = mix(col, col * splitTint, 0.36);

    float vig = 1.0 - smoothstep(0.56, 1.48, length(p)) * uVignette;
    col *= vig;

    col = linearToSRGB(clamp(col, 0.0, 1.0));
    gl_FragColor = vec4(col, dofBlurMask);
  }
`;

// Post-Tonemap Real FXAA 3.11 + CoC-Masked & Edge-Masked Clarity + 35mm Grain + GI Split Hairline
const SANCTUM_FXAA_CLARITY_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform float uSharpness;
  uniform float uGrainStrength;
  uniform float uTime;
  uniform float uGiSplitX;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float fxaaLuma(vec3 rgb) {
    return dot(rgb, vec3(0.299, 0.587, 0.114));
  }

  vec3 sampleSafe(vec2 uv) {
    vec3 c = texture2D(tDiffuse, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb;
    return clamp(c, 0.0, 1.0);
  }

  vec3 evalFXAA(vec2 uv, vec2 px, out float edgeStrength) {
    vec3 rgbM  = sampleSafe(uv);
    vec3 rgbNW = sampleSafe(uv + vec2(-px.x, -px.y));
    vec3 rgbNE = sampleSafe(uv + vec2( px.x, -px.y));
    vec3 rgbSW = sampleSafe(uv + vec2(-px.x,  px.y));
    vec3 rgbSE = sampleSafe(uv + vec2( px.x,  px.y));

    float lumaM  = fxaaLuma(rgbM);
    float lumaNW = fxaaLuma(rgbNW);
    float lumaNE = fxaaLuma(rgbNE);
    float lumaSW = fxaaLuma(rgbSW);
    float lumaSE = fxaaLuma(rgbSE);

    float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
    float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
    float lumaRange = lumaMax - lumaMin;
    edgeStrength = lumaRange;

    if (lumaRange < max(0.0312, lumaMax * 0.125)) {
      return rgbM;
    }

    vec2 dir;
    dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
    dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));

    float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 1.0 / 128.0);
    float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * px;

    vec3 rgbA = 0.5 * (
      sampleSafe(uv + dir * (1.0 / 3.0 - 0.5)) +
      sampleSafe(uv + dir * (2.0 / 3.0 - 0.5))
    );
    vec3 rgbB = rgbA * 0.5 + 0.25 * (
      sampleSafe(uv + dir * -0.5) +
      sampleSafe(uv + dir *  0.5)
    );

    float lumaB = fxaaLuma(rgbB);
    if (lumaB < lumaMin || lumaB > lumaMax) {
      return rgbA;
    }
    return rgbB;
  }

  void main() {
    vec2 px = 1.0 / max(uResolution, vec2(1.0));
    float dofBlurMask = clamp(texture2D(tDiffuse, vUv).a, 0.0, 1.0);

    float edgeRange = 0.0;
    vec3 c = evalFXAA(vUv, px, edgeRange);

    // CoC-masked AND edge-masked micro-clarity: tack-sharp bronze/stone in focus, zero sharpening of bokeh or jaggies!
    float focusMask = 1.0 - smoothstep(0.08, 0.65, dofBlurMask);
    if (uSharpness > 0.001 && focusMask > 0.01) {
      float edgeMask = (1.0 - smoothstep(0.08, 0.26, edgeRange)) * focusMask;
      if (edgeMask > 0.01) {
        vec3 n = sampleSafe(vUv + vec2(0.0,  px.y));
        vec3 s = sampleSafe(vUv + vec2(0.0, -px.y));
        vec3 e = sampleSafe(vUv + vec2( px.x, 0.0));
        vec3 w = sampleSafe(vUv + vec2(-px.x, 0.0));
        vec3 blur = c * 0.5 + (n + s + e + w) * 0.125;
        vec3 detail = (c - blur) * (uSharpness * edgeMask);
        c = clamp(c + clamp(detail, -0.10 * c, 0.13 * c), 0.0, 1.0);
      }
    }

    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float midMask = 4.0 * luma * (1.0 - luma);
    float n1 = hash12(gl_FragCoord.xy + fract(uTime * 17.31) * 419.0);
    float n2 = hash12(gl_FragCoord.xy * 1.13 - fract(uTime * 11.73) * 283.0);
    float grain = (n1 + n2 - 1.0) * uGrainStrength * (0.25 + 0.75 * midMask);
    c = clamp(c + grain, 0.0, 1.0);

    if (uGiSplitX > 0.05 && uGiSplitX < 0.95) {
      float pxDist = abs(vUv.x - uGiSplitX) * max(uResolution.x, 1.0);
      float line = 1.0 - smoothstep(0.6, 1.8, pxDist);
      c = mix(c, vec3(0.97, 0.82, 0.54), line * 0.78);
    }

    gl_FragColor = vec4(c, 1.0);
  }
`;

export function createSanctumComposer(renderer, scene, camera, options = {}) {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  let qualityTier = options.qualityTier === 'ultra' ? 'ultra' : 'balanced';
  let dprCap = qualityTier === 'ultra'
    ? (isCoarsePointer ? 1.75 : 2.0)
    : (isCoarsePointer ? 1.15 : 1.25);

  const gl = renderer.getContext?.();
  const isWebGL2 = renderer.capabilities?.isWebGL2 ?? (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext);
  const halfFloatRenderable = gl
    ? (isWebGL2
        ? Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
        : Boolean(gl.getExtension('EXT_color_buffer_half_float')))
    : true;
  const hdrType = halfFloatRenderable ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const hwMaxSamples = renderer.capabilities?.maxSamples ?? 0;
  // Balanced uses Real FXAA 3.11 (0x HDR MSAA -> eliminates expensive Apple TBDR RGBA16F resolve!), Ultra uses 4x MSAA
  const getSamplesForTier = (tier) => (
    tier === 'ultra'
      ? Math.min(isCoarsePointer ? 2 : 4, hwMaxSamples)
      : 0
  );
  let activeSamples = getSamplesForTier(qualityTier);

  const drawSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(drawSize);
  let width = Math.max(1, drawSize.x | 0);
  let height = Math.max(1, drawSize.y | 0);

  const makeRT = (w, h, rtOpts = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: rtOpts.type ?? hdrType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: rtOpts.depthBuffer ?? false,
    stencilBuffer: false,
    samples: rtOpts.samples ?? 0,
    depthTexture: rtOpts.depthTexture ?? null
  });

  // 1. WebGL2 MSAA (2x Balanced 60fps / 4x Ultra) RGBA16F HDR primary target
  let hdrMsaaTarget = makeRT(width, height, {
    type: hdrType,
    depthBuffer: true,
    samples: activeSamples
  });

  // 2. Depth-textured HDR target + 4-Pass Zero-Noise Separated Near/Far Bokeh DoF targets
  const depthTex = new THREE.DepthTexture(width, height);
  depthTex.type = THREE.UnsignedIntType;
  depthTex.minFilter = THREE.NearestFilter;
  depthTex.magFilter = THREE.NearestFilter;
  const hdrDepthTarget = makeRT(width, height, {
    type: hdrType,
    depthBuffer: true,
    samples: 0,
    depthTexture: depthTex
  });
  const halfW = Math.max(1, width >> 1);
  const halfH = Math.max(1, height >> 1);
  const qtrW = Math.max(1, width >> 2);
  const qtrH = Math.max(1, height >> 2);
  const dofHalfTarget = makeRT(halfW, halfH, { type: hdrType });
  const dofDilateA = makeRT(qtrW, qtrH, { type: THREE.UnsignedByteType });
  const dofDilateB = makeRT(qtrW, qtrH, { type: THREE.UnsignedByteType });
  const dofFarTarget = makeRT(halfW, halfH, { type: hdrType });
  const dofNearTarget = makeRT(halfW, halfH, { type: hdrType });
  const dofTarget = makeRT(width, height, { type: hdrType });
  const tonemapTarget = makeRT(width, height, { type: THREE.UnsignedByteType });

  // 3. 5-mip separable Gaussian bloom pyramid (NaN-firewalled on every pass!)
  const BLOOM_MIPS = 5;
  const bloomA = [];
  const bloomB = [];
  for (let i = 0; i < BLOOM_MIPS; i++) {
    const mw = Math.max(1, width >> (i + 1));
    const mh = Math.max(1, height >> (i + 1));
    bloomA.push(makeRT(mw, mh, { type: hdrType }));
    bloomB.push(makeRT(mw, mh, { type: hdrType }));
  }
  const bloomCombined = makeRT(halfW, halfH, { type: hdrType });

  const fsGeo = new THREE.PlaneGeometry(2, 2);
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const makePass = (mat) => {
    const s = new THREE.Scene();
    const m = new THREE.Mesh(fsGeo, mat);
    m.frustumCulled = false;
    s.add(m);
    return { scene: s, material: mat, uniforms: mat.uniforms };
  };

  const prefilterPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uThreshold: { value: options.bloomThreshold ?? 1.12 },
      uKnee: { value: 0.45 }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: SANCTUM_BLOOM_PREFILTER_FRAG,
    depthTest: false,
    depthWrite: false
  }));

  const blurPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uDirection: { value: new THREE.Vector2(1 / width, 0) }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: SANCTUM_SEPARABLE_BLUR_FRAG,
    depthTest: false,
    depthWrite: false
  }));

  const bloomCombinePass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tMip0: { value: bloomA[0].texture },
      tMip1: { value: bloomA[1].texture },
      tMip2: { value: bloomA[2].texture },
      tMip3: { value: bloomA[3].texture },
      tMip4: { value: bloomA[4].texture }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: SANCTUM_BLOOM_COMBINE_FRAG,
    depthTest: false,
    depthWrite: false
  }));

  const dofState = {
    enabled: false,
    focusDist: 6.2,
    aperture: 2.0,
    focalLengthMm: 50.0,
    maxCoC: isCoarsePointer ? 14.0 : 20.0,
    bokehHighlight: 0.30
  };

  const dofPrefilterPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: hdrDepthTarget.texture },
      tDepth: { value: depthTex },
      uResolution: { value: new THREE.Vector2(width, height) },
      uNear: { value: camera.near ?? 0.26 },
      uFar: { value: camera.far ?? 520.0 },
      uFocusDist: { value: dofState.focusDist },
      uFocalLengthMm: { value: dofState.focalLengthMm },
      uAperture: { value: dofState.aperture },
      uMaxCoC: { value: dofState.maxCoC }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: SANCTUM_DOF_PREFILTER_FRAG,
    depthTest: false,
    depthWrite: false
  }));

  const dofDilatePass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uDirection: { value: new THREE.Vector2(1 / width, 0) },
      uMaxCoC: { value: dofState.maxCoC },
      uFirstPass: { value: 1.0 }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: SANCTUM_DOF_NEAR_DILATE_FRAG,
    depthTest: false,
    depthWrite: false
  }));

  const dofFarPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tHalf: { value: dofHalfTarget.texture },
      uResolution: { value: new THREE.Vector2(width, height) },
      uMaxCoC: { value: dofState.maxCoC },
      uBokehHighlight: { value: dofState.bokehHighlight }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: buildSanctumDofFarFrag(isCoarsePointer ? 2 : 3),
    depthTest: false,
    depthWrite: false
  }));

  const dofNearPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tHalf: { value: dofHalfTarget.texture },
      tNearDilate: { value: dofDilateB.texture },
      uResolution: { value: new THREE.Vector2(width, height) },
      uMaxCoC: { value: dofState.maxCoC },
      uBokehHighlight: { value: dofState.bokehHighlight }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: buildSanctumDofNearFrag(isCoarsePointer ? 2 : 3),
    depthTest: false,
    depthWrite: false
  }));

  const dofCompositePass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: hdrDepthTarget.texture },
      tDepth: { value: depthTex },
      tFar: { value: dofFarTarget.texture },
      tNear: { value: dofNearTarget.texture },
      uResolution: { value: new THREE.Vector2(width, height) },
      uNear: { value: camera.near ?? 0.26 },
      uFar: { value: camera.far ?? 520.0 },
      uFocusDist: { value: dofState.focusDist },
      uFocalLengthMm: { value: dofState.focalLengthMm },
      uAperture: { value: dofState.aperture },
      uMaxCoC: { value: dofState.maxCoC }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: SANCTUM_DOF_COMPOSITE_FRAG,
    depthTest: false,
    depthWrite: false
  }));

  const clampedBloom = Math.min(0.24, options.bloomStrength ?? 0.18);
  const opticsPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      tBloom: { value: bloomCombined.texture },
      uBloomStrength: { value: clampedBloom },
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uExposure: { value: 1.06 },
      uBarrel: { value: options.barrel ?? 0.014 },
      uChroma: { value: options.chroma ?? 0.0008 },
      uDroplets: { value: 0.0 },
      uSpeedBoost: { value: 0.0 },
      uVignette: { value: options.vignette ?? 0.28 },
      uGiSplitX: { value: 0.0 },
      uDofActive: { value: 0.0 }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: SANCTUM_OPTICS_FRAG,
    depthTest: false,
    depthWrite: false
  }));

  const defaultSharp = isCoarsePointer ? 0.26 : 0.34;
  const requestedSharp = options.sharpness !== undefined ? Math.min(0.45, options.sharpness) : defaultSharp;
  const clarityPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: tonemapTarget.texture },
      uResolution: { value: new THREE.Vector2(width, height) },
      uSharpness: { value: requestedSharp },
      uGrainStrength: { value: isCoarsePointer ? 0.008 : 0.011 },
      uTime: { value: 0 },
      uGiSplitX: { value: 0.0 }
    },
    vertexShader: SANCTUM_FS_VERT,
    fragmentShader: SANCTUM_FXAA_CLARITY_FRAG,
    depthTest: false,
    depthWrite: false
  }));

  let adaptedExposure = 1.04;

  function syncBufferSizes(nw, nh) {
    if (nw === width && nh === height) return;
    width = Math.max(1, nw | 0);
    height = Math.max(1, nh | 0);
    const hw = Math.max(1, width >> 1);
    const hh = Math.max(1, height >> 1);
    const qw = Math.max(1, width >> 2);
    const qh = Math.max(1, height >> 2);

    hdrMsaaTarget.setSize(width, height);
    hdrDepthTarget.setSize(width, height);
    dofHalfTarget.setSize(hw, hh);
    dofDilateA.setSize(qw, qh);
    dofDilateB.setSize(qw, qh);
    dofFarTarget.setSize(hw, hh);
    dofNearTarget.setSize(hw, hh);
    dofTarget.setSize(width, height);
    tonemapTarget.setSize(width, height);
    bloomCombined.setSize(hw, hh);
    for (let i = 0; i < BLOOM_MIPS; i++) {
      bloomA[i].setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)));
      bloomB[i].setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)));
    }
    dofPrefilterPass.uniforms.uResolution.value.set(width, height);
    dofFarPass.uniforms.uResolution.value.set(width, height);
    dofNearPass.uniforms.uResolution.value.set(width, height);
    dofCompositePass.uniforms.uResolution.value.set(width, height);
    clarityPass.uniforms.uResolution.value.set(width, height);
  }

  function resize(w, h, dprOverride = null) {
    const dpr = typeof dprOverride === 'number'
      ? dprOverride
      : Math.min(window.devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    opticsPass.uniforms.uResolution.value.set(w, h);
    renderer.getDrawingBufferSize(drawSize);
    syncBufferSizes(drawSize.x, drawSize.y);
  }

  function setQuality(tier, dprOverride = null) {
    qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
    dprCap = qualityTier === 'ultra'
      ? (isCoarsePointer ? 1.75 : 2.0)
      : (isCoarsePointer ? 1.15 : 1.25);
    const nextSamples = getSamplesForTier(qualityTier);
    if (nextSamples !== activeSamples) {
      activeSamples = nextSamples;
      hdrMsaaTarget.dispose();
      hdrMsaaTarget = makeRT(width, height, {
        type: hdrType,
        depthBuffer: true,
        samples: activeSamples
      });
    }
    resize(window.innerWidth, window.innerHeight, dprOverride);
  }

  function setGiSplitX(splitX) {
    opticsPass.uniforms.uGiSplitX.value = splitX;
    clarityPass.uniforms.uGiSplitX.value = splitX;
  }

  function setDof(cfg = {}) {
    if (cfg.enabled !== undefined) dofState.enabled = Boolean(cfg.enabled);
    if (cfg.focusDist !== undefined) dofState.focusDist = Math.max(0.5, Number(cfg.focusDist));
    if (cfg.aperture !== undefined) dofState.aperture = Math.max(1.2, Number(cfg.aperture));
    if (cfg.focalLengthMm !== undefined) dofState.focalLengthMm = Math.max(18.0, Number(cfg.focalLengthMm));
    if (cfg.maxCoC !== undefined) dofState.maxCoC = Math.max(0.0, Number(cfg.maxCoC));
    if (cfg.bokehHighlight !== undefined) dofState.bokehHighlight = Math.max(0.0, Number(cfg.bokehHighlight));

    for (const p of [dofPrefilterPass, dofCompositePass]) {
      p.uniforms.uFocusDist.value = dofState.focusDist;
      p.uniforms.uAperture.value = dofState.aperture;
      p.uniforms.uFocalLengthMm.value = dofState.focalLengthMm;
      p.uniforms.uMaxCoC.value = dofState.maxCoC;
    }
    dofDilatePass.uniforms.uMaxCoC.value = dofState.maxCoC;
    dofFarPass.uniforms.uMaxCoC.value = dofState.maxCoC;
    dofFarPass.uniforms.uBokehHighlight.value = dofState.bokehHighlight;
    dofNearPass.uniforms.uMaxCoC.value = dofState.maxCoC;
    dofNearPass.uniforms.uBokehHighlight.value = dofState.bokehHighlight;
    opticsPass.uniforms.uDofActive.value = dofState.enabled ? 1.0 : 0.0;
  }

  function updateExposure(dt, localLightFactor, moodExposureBias = 0.98) {
    const target = moodExposureBias * THREE.MathUtils.lerp(1.38, 0.94, localLightFactor);
    const rate = target < adaptedExposure ? 2.4 : 1.45;
    adaptedExposure += (target - adaptedExposure) * Math.min(1.0, dt * rate);
    opticsPass.uniforms.uExposure.value = adaptedExposure;
    return adaptedExposure;
  }

  function render() {
    renderer.getDrawingBufferSize(drawSize);
    syncBufferSizes(drawSize.x, drawSize.y);

    const prevToneMapping = renderer.toneMapping;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;

    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;

    // 1. Capture Linear HDR Scene (4x MSAA desktop / 2x mobile when DoF off; DepthTexture when Macro DoF active)
    const captureTarget = dofState.enabled ? hdrDepthTarget : hdrMsaaTarget;
    renderer.setRenderTarget(captureTarget);
    renderer.render(scene, camera);

    // 2. Film-Grade 4-Pass Zero-Noise Separated Near/Far Circular Bokeh DoF
    let hdrTex = captureTarget.texture;
    if (dofState.enabled) {
      const nearZ = camera.near ?? 0.26;
      const farZ = camera.far ?? 520.0;

      // Pass 2A: Half-Res Karis-Stabilized Prefilter + Signed CoC
      dofPrefilterPass.uniforms.uNear.value = nearZ;
      dofPrefilterPass.uniforms.uFar.value = farZ;
      renderer.setRenderTarget(dofHalfTarget);
      renderer.render(dofPrefilterPass.scene, fsCam);

      // Pass 2B: Quarter-Res Separable H+V Near-Field CoC Dilation
      const dilStep = Math.max(1.0, dofState.maxCoC * 0.22);
      dofDilatePass.uniforms.tInput.value = dofHalfTarget.texture;
      dofDilatePass.uniforms.uDirection.value.set(dilStep / Math.max(1, width), 0.0);
      dofDilatePass.uniforms.uFirstPass.value = 1.0;
      renderer.setRenderTarget(dofDilateA);
      renderer.render(dofDilatePass.scene, fsCam);

      dofDilatePass.uniforms.tInput.value = dofDilateA.texture;
      dofDilatePass.uniforms.uDirection.value.set(0.0, dilStep / Math.max(1, height));
      dofDilatePass.uniforms.uFirstPass.value = 0.0;
      renderer.setRenderTarget(dofDilateB);
      renderer.render(dofDilatePass.scene, fsCam);

      // Pass 2C: Deterministic 3-Ring Concentric Far & Near Circular Bokeh Gathers
      renderer.setRenderTarget(dofFarTarget);
      renderer.render(dofFarPass.scene, fsCam);

      renderer.setRenderTarget(dofNearTarget);
      renderer.render(dofNearPass.scene, fsCam);

      // Pass 2D: Full-Res 3x3 Tent Reconstruction + Sharp Focal Plane Composite + CoC Mask
      dofCompositePass.uniforms.uNear.value = nearZ;
      dofCompositePass.uniforms.uFar.value = farZ;
      renderer.setRenderTarget(dofTarget);
      renderer.render(dofCompositePass.scene, fsCam);
      hdrTex = dofTarget.texture;
    }

    // 3. NaN-Firewalled 5-Mip Separable Gaussian Bloom
    const bloomStrength = opticsPass.uniforms.uBloomStrength.value;
    if (bloomStrength > 0.0005) {
      prefilterPass.uniforms.tInput.value = hdrTex;
      renderer.setRenderTarget(bloomA[0]);
      renderer.render(prefilterPass.scene, fsCam);

      for (let i = 0; i < BLOOM_MIPS; i++) {
        const mw = bloomA[i].width;
        const mh = bloomA[i].height;
        blurPass.uniforms.tInput.value = (i === 0) ? bloomA[0].texture : bloomA[i - 1].texture;
        blurPass.uniforms.uDirection.value.set(1.0 / mw, 0.0);
        renderer.setRenderTarget(bloomB[i]);
        renderer.render(blurPass.scene, fsCam);

        blurPass.uniforms.tInput.value = bloomB[i].texture;
        blurPass.uniforms.uDirection.value.set(0.0, 1.0 / mh);
        renderer.setRenderTarget(bloomA[i]);
        renderer.render(blurPass.scene, fsCam);
      }

      renderer.setRenderTarget(bloomCombined);
      renderer.render(bloomCombinePass.scene, fsCam);
    }

    // 4. Zero-Smear Barrel Optics + Sanitized Bloom + Filmic AgX/ACES -> tonemapTarget
    opticsPass.uniforms.tDiffuse.value = hdrTex;
    opticsPass.uniforms.tBloom.value = bloomCombined.texture;
    renderer.setRenderTarget(tonemapTarget);
    renderer.render(opticsPass.scene, fsCam);

    // 5. Real FXAA 3.11 + CoC-Masked Clarity + 35mm Grain + GI Split Hairline -> Screen
    clarityPass.uniforms.tDiffuse.value = tonemapTarget.texture;
    clarityPass.uniforms.uTime.value = opticsPass.uniforms.uTime.value;
    renderer.setRenderTarget(prevTarget);
    renderer.render(clarityPass.scene, fsCam);

    renderer.toneMapping = prevToneMapping;
    renderer.autoClear = prevAutoClear;
  }

  function dispose() {
    fsGeo.dispose();
    hdrMsaaTarget.dispose();
    hdrDepthTarget.dispose();
    depthTex.dispose();
    dofHalfTarget.dispose();
    dofDilateA.dispose();
    dofDilateB.dispose();
    dofFarTarget.dispose();
    dofNearTarget.dispose();
    dofTarget.dispose();
    tonemapTarget.dispose();
    bloomCombined.dispose();
    for (let i = 0; i < BLOOM_MIPS; i++) {
      bloomA[i].dispose();
      bloomB[i].dispose();
    }
    prefilterPass.material.dispose();
    blurPass.material.dispose();
    bloomCombinePass.material.dispose();
    dofPrefilterPass.material.dispose();
    dofDilatePass.material.dispose();
    dofFarPass.material.dispose();
    dofNearPass.material.dispose();
    dofCompositePass.material.dispose();
    opticsPass.material.dispose();
    clarityPass.material.dispose();
  }

  return {
    composer: null,
    bloomPass: {
      get strength() { return opticsPass.uniforms.uBloomStrength.value; },
      set strength(v) { opticsPass.uniforms.uBloomStrength.value = Math.min(0.24, Math.max(0, v)); }
    },
    opticsPass,
    clarityPass,
    dofState,
    setDof,
    setQuality,
    resize,
    setGiSplitX,
    updateExposure,
    render,
    dispose
  };
}
