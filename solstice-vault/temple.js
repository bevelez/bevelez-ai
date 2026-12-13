// SOLSTICE VAULT & CAUSTIC SANCTUM — Blender 4.5 Classical Flooded Sanctuary Architecture,
// 2K Travertine Marble & Mossy Paver PBR, C++20 3-Bounce GI Lightmap & 3D L1 SH Probes,
// Real Botanical 3x2 Atlas Ivy, Golden Mediterranean Sky Dome, Volumetric Skylight Sunbeams,
// Restrained Waterline Caustics & HalfFloat ACES Filmic + Clamped Unsharp Mask Post-Processing.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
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
    defaultElevation: 28,
    azimuthDeg: 36,
    sunColor: new THREE.Color(0xffc978),
    sunIntensity: 5.2,
    hemiSky: new THREE.Color(0x6d92be),
    hemiGround: new THREE.Color(0x332619),
    hemiIntensity: 0.34,
    fogColor: new THREE.Color(0xc49f77),
    fogDensity: 0.0044,
    causticColor: new THREE.Color(0xffd68e),
    beamColor: new THREE.Color(0xffca72),
    beamOpacity: 0.38,
    waterTint: new THREE.Color(0x113633),
    waterDeepTint: new THREE.Color(0x05171a),
    giTint: new THREE.Color(1.0, 0.98, 0.94),
    exposureBias: 1.00,
    envIntensity: 0.50,
    rainAmount: 0.0
  },
  storm: {
    id: 'storm',
    label: 'Storm Rain',
    moodIndex: 1.0,
    defaultElevation: 42,
    azimuthDeg: 50,
    sunColor: new THREE.Color(0x9fcbe6),
    sunIntensity: 2.9,
    hemiSky: new THREE.Color(0x3e566b),
    hemiGround: new THREE.Color(0x11191e),
    hemiIntensity: 0.40,
    fogColor: new THREE.Color(0x283845),
    fogDensity: 0.0080,
    causticColor: new THREE.Color(0x7be0ff),
    beamColor: new THREE.Color(0x8ec8e4),
    beamOpacity: 0.32,
    waterTint: new THREE.Color(0x06171f),
    waterDeepTint: new THREE.Color(0x02080d),
    giTint: new THREE.Color(0.46, 0.66, 0.80),
    exposureBias: 1.04,
    envIntensity: 0.36,
    rainAmount: 1.0
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight Moon',
    moodIndex: 2.0,
    defaultElevation: 48,
    azimuthDeg: 28,
    sunColor: new THREE.Color(0x7fb0ff),
    sunIntensity: 2.8,
    hemiSky: new THREE.Color(0x152748),
    hemiGround: new THREE.Color(0x060b13),
    hemiIntensity: 0.28,
    fogColor: new THREE.Color(0x09111f),
    fogDensity: 0.0062,
    causticColor: new THREE.Color(0x6ec4ff),
    beamColor: new THREE.Color(0x72b0ff),
    beamOpacity: 0.38,
    waterTint: new THREE.Color(0x04111d),
    waterDeepTint: new THREE.Color(0x01060c),
    giTint: new THREE.Color(0.26, 0.44, 0.78),
    exposureBias: 1.14,
    envIntensity: 0.32,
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
    waterlineDamp = false
  } = options;

  const hasSway = swayAmp > 0.0001 && !!timeUniform;
  const hasTranslucency = translucency > 0.001 && !!sunDirUniform;

  mat.customProgramCacheKey = () =>
    `solstice-gi-sh-v3-${clipReflection ? 'c' : 'nc'}-${hasSway ? 'sw' : 'ns'}-${hasTranslucency ? 'tr' : 'nt'}-${waterlineDamp ? 'wd' : 'nw'}-${giScale.toFixed(2)}`;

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
          if (uGiHasBake > 0.5) {
            vec3 shN = normalize(vGiProbeWn);
            vec3 shIrrad = sampleGISHProbes(vGiProbeWp, shN) * uGiTint * uGiIntensity * uGiScale;
            vec3 shDiff = (diffuseColor.rgb * (1.0 - metalnessFactor) / 3.14159265) * shIrrad;
            vec3 fullDiff = shDiff + reflectedLight.indirectDiffuse * 0.14;
            reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse * 0.06, fullDiff, shMask);

            vec3 shSpecBase = mix(vec3(0.32), vec3(0.68), metalnessFactor);
            vec3 shSpecTint = clamp(shSpecBase + shIrrad * 0.56, vec3(0.28), vec3(1.85));
            reflectedLight.indirectSpecular *= mix(vec3(0.26), shSpecTint, shMask);
          } else {
            reflectedLight.indirectDiffuse *= mix(0.08, 1.0, shMask);
          }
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

        vec3 triplanarColor(sampler2D tex, vec3 wp, vec3 blend, float scale) {
          vec3 cx = texture2D(tex, wp.zy * scale).rgb;
          vec3 cy = texture2D(tex, wp.xz * scale).rgb;
          vec3 cz = texture2D(tex, wp.xy * scale).rgb;
          return cx * blend.x + cy * blend.y + cz * blend.z;
        }

        // Architectural triplanar: vertical faces use travertine marble, horizontal soffits/tops use ashlar stone
        vec3 triplanarTravertineArch(sampler2D travTex, sampler2D ashlarTex, vec3 wp, vec3 blend, float vScale, float hScale) {
          vec3 cx = texture2D(travTex, wp.zy * vScale).rgb;
          vec3 cy = texture2D(ashlarTex, wp.xz * hScale).rgb;
          vec3 cz = texture2D(travTex, wp.xy * vScale).rgb;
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

        // 1. Crisp 2K Roman Travertine Marble (vertical ribs) + Limestone Ashlar (soffits/blocks) + Mossy Pavers (walkways/waterline)
        vec3 travArch = triplanarTravertineArch(uConcreteTex, uAshlarTex, sWp, sBlend, 0.18, 0.22);
        vec3 ashlarWall = triplanarColor(uAshlarTex, sWp, sBlend, 0.20);
        // Subtle architectural rhythm: travertine marble primary with Roman ashlar masonry on broad upper clerestory/roof faces
        float ashlarMix = smoothstep(8.5, 16.0, sWp.y) * 0.52 + sBlend.y * 0.45;
        vec3 nbConcrete = mix(travArch, ashlarWall, clamp(ashlarMix, 0.0, 0.78));
        vec3 nbMossTile = triplanarColor(uMossTileTex, sWp, sBlend, 0.24);

        float macroNoise = sFbm2(sWp.zy * 0.16) * sBlend.x + sFbm2(sWp.xz * 0.16) * sBlend.y + sFbm2(sWp.xy * 0.16) * sBlend.z;
        float mossNoise  = sFbm2(sWp.xz * 0.42 + vec2(sWp.y * 0.55, 2.7));
        float fineMoss   = sFbm2(sWp.xz * 1.65 - vec2(sWp.y * 1.15, 0.4));

        // Warm sunlit Mediterranean travertine marble weathering variation
        vec3 travertineTone = mix(vec3(0.89, 0.87, 0.83), vec3(1.06, 0.98, 0.88), macroNoise);
        vec3 baseMatCol = nbConcrete * travertineTone * 0.86;

        // Creeping waterline moss & damp mossy flagstone pavers on flooded walkways, terrace steps & plinths
        float dampAisle = smoothstep(10.0, 21.0, abs(sWp.x)) * (1.0 - smoothstep(6.5, 10.5, sWp.y));
        float walkwayTopMask = smoothstep(0.62, 0.92, sWn.y) * (1.0 - smoothstep(0.45, 1.85, sWp.y));
        float mossCreepHeight = 1.45 + mossNoise * 1.25 + dampAisle * 1.05;
        float waterlineMossBand = (1.0 - smoothstep(0.05, mossCreepHeight, sWp.y)) * smoothstep(-0.6, 0.05, sWp.y + 0.5);
        float ledgeMoss = smoothstep(0.56, 0.90, sWn.y) * smoothstep(0.42, 0.76, mossNoise) * 0.55 * (1.0 - smoothstep(12.0, 22.0, sWp.y));
        float sMossMask = clamp(max(max(waterlineMossBand * (0.58 + 0.42 * fineMoss), ledgeMoss), walkwayTopMask), 0.0, 1.0);
        if (uIsFloor > 0.5) sMossMask = 1.0;

        float mossVeins = smoothstep(0.40, 0.74, fineMoss * 0.62 + mossNoise * 0.38) * waterlineMossBand * (1.0 - walkwayTopMask * 0.55);
        vec3 mossCol = mix(nbMossTile * 0.90, vec3(0.14, 0.27, 0.10) * (0.76 + 0.50 * fineMoss), mossVeins * 0.52);

        vec3 surfaceAlbedo = mix(baseMatCol, mossCol, sMossMask);

        // Capillary waterline damp darkening (porous travertine absorbs water cleanly without plastic gloss)
        float waterEdgeStain = 1.0 - (1.0 - smoothstep(0.0, 1.35, abs(sWp.y))) * 0.16;
        float sWetness = 1.0 - smoothstep(-0.08, 0.82 + macroNoise * 0.28, sWp.y);
        if (uIsFloor > 0.5) sWetness = 1.0;
        float rainWet = smoothstep(0.25, 0.9, sWn.y) * step(0.5, uMood) * step(uMood, 1.5) * 0.42;
        sWetness = clamp(max(sWetness, rainWet), 0.0, 1.0);

        float sTexLuma = texLuma(surfaceAlbedo);
        vec3 sWorldBumpNormal = sWn;

        // Crisp dark crevice contact shadows at every column plinth step, walkway curb, monolith & alcove
        float microCavity = smoothstep(0.14, 0.46, sTexLuma);
        float sContactAO = mix(0.76, 1.0, microCavity);
        sContactAO *= mix(0.56, 1.0, smoothstep(-0.08, 0.46, sWp.y));

        vec2 axz = abs(sWp.xz);
        float zPier = clamp(floor((axz.y - 3.0) / 14.0 + 0.5), 0.0, 3.0) * 14.0 + 10.0;
        float pierDist = length(axz - vec2(12.5, zPier));
        float nearPier = 1.0 - smoothstep(1.12, 2.38, pierDist);
        float plinthCrease = min(
          smoothstep(0.0, 0.22, abs(sWp.y - 0.34)),
          smoothstep(0.0, 0.20, abs(sWp.y - 0.0))
        );
        sContactAO *= mix(1.0, mix(0.50, 1.0, plinthCrease), nearPier);

        float nearMono = (1.0 - smoothstep(1.8, 3.6, abs(axz.x - 5.2))) * (1.0 - smoothstep(2.4, 3.8, axz.y));
        float monoCrease = min(smoothstep(0.0, 0.18, abs(sWp.y - 0.20)), smoothstep(0.0, 0.18, abs(sWp.y - 0.50)));
        sContactAO *= mix(1.0, mix(0.52, 1.0, monoCrease), nearMono);

        float nearWalkway = 1.0 - smoothstep(0.2, 2.0, abs(axz.x - 12.15));
        float walkCrease = smoothstep(0.0, 0.16, abs(sWp.y - 0.34));
        sContactAO *= mix(1.0, mix(0.66, 1.0, walkCrease), nearWalkway * (1.0 - nearPier));

        float inOuterAlcove = smoothstep(21.4, 24.4, axz.x) * (1.0 - smoothstep(0.35, 1.25, sWp.y));
        sContactAO *= mix(1.0, 0.62, inOuterAlcove);

        diffuseColor.rgb = surfaceAlbedo * waterEdgeStain * mix(0.84, 1.0, sContactAO);
        diffuseColor.rgb *= mix(1.0, 0.58, sWetness);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float roughMicro = sFbm2(vSanctumWorldPos.xz * 1.4 + vSanctumWorldPos.y * 1.1);
        float roughWet = 1.0 - smoothstep(-0.08, 0.88, vSanctumWorldPos.y);
        if (uIsFloor > 0.5) roughWet = 1.0;
        float rainWetR = smoothstep(0.25, 0.9, normalize(vSanctumWorldNormal).y) * step(0.5, uMood) * step(uMood, 1.5) * 0.45;
        roughWet = clamp(max(roughWet, rainWetR), 0.0, 1.0);

        // Real 2K travertine & mossy paver PBR roughness maps, strictly matte-first architectural range [0.66..0.88]
        float travRoughSample = triplanarScalar(uConcreteRough, sWp, sBlend, 0.18);
        float mossRoughSample = triplanarScalar(uMossRough, sWp, sBlend, 0.24);
        float basePbrRough = mix(mix(0.66, 0.86, travRoughSample), mix(0.72, 0.88, mossRoughSample), sMossMask);
        roughnessFactor = clamp(basePbrRough + (roughMicro - 0.5) * 0.04, 0.66, 0.88);
        roughnessFactor = clamp(mix(roughnessFactor, 0.66, roughWet * 0.42), 0.66, 0.88);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Real 2K PBR Triplanar Normal Maps (solstice_travertine_marble-n & solstice_moss_pavers-n)
        float dampSmooth = 1.0 - sWetness * 0.18;
        vec3 travNrm = triplanarNormalPerturb(uConcreteNormal, sWp, sWn, sBlend, 0.18, 0.52 * dampSmooth * (1.0 - sBlend.y * 0.65));
        vec3 mossNrm = triplanarNormalPerturb(uMossNormal, sWp, sWn, sBlend, 0.24, 0.68 * dampSmooth);
        vec3 totalWorldPerturb = mix(travNrm, mossNrm, sMossMask);

        sWorldBumpNormal = normalize(sWn + totalWorldPerturb);
        normal = normalize(normal + mat3(viewMatrix) * totalWorldPerturb);
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          // Live G-Key Direct-Only vs Full C++ 3-Bounce Multi-Bounce GI Split
          float giScreenMask = step(uGiSplitX, gl_FragCoord.x / max(uGiRenderWidth, 1.0));
          float crispAO = sContactAO;
          if (uGiHasBake > 0.5) {
            float giBakedAO = 1.0;
            vec3 giIrrad = sampleGILightmap(vSanctumUv2, sWn, sWorldBumpNormal, giBakedAO);
            crispAO = pow(clamp(giBakedAO, 0.0, 1.0), 1.32) * sContactAO;
            vec3 giIndirectDiffuse = (diffuseColor.rgb / 3.14159265) * giIrrad * uGiTint * uGiIntensity * 1.28 * mix(0.55, 1.0, sContactAO);

            vec3 fullIndirect = giIndirectDiffuse + reflectedLight.indirectDiffuse * (0.10 * crispAO);
            vec3 directOnlyFloor = reflectedLight.indirectDiffuse * 0.04;
            reflectedLight.indirectDiffuse = mix(directOnlyFloor, fullIndirect, giScreenMask);
            reflectedLight.indirectSpecular *= mix(0.14, mix(0.16, 0.62, crispAO), giScreenMask);
          } else {
            reflectedLight.indirectDiffuse *= mix(0.05, sContactAO, giScreenMask);
          }

          // Crisp direct-light crevice grounding at column plinths & masonry seams
          reflectedLight.directDiffuse *= mix(0.74, 1.0, sContactAO);

          // Delicate shadow-masked waterline caustic shimmer (strictly < 2.15m & direct-sun exposed!)
          vec3 projCaustics = evalProjectedCaustics(sWp, sWn, uTime);
          float caustGiMask = mix(0.28, 1.0, giScreenMask);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * projCaustics * 1.65 * caustGiMask * crispAO;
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
          vec2 starGrid = floor(dir.xz / (dir.y + 0.35) * 145.0);
          float s = hash21(starGrid);
          float star = smoothstep(0.995, 0.9996, s) * smoothstep(0.06, 0.36, dir.y);
          nightSky += vec3(0.85, 0.92, 1.0) * star * 0.95;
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
          // Soft warm sunlit horizon veil matching scene.fog seamlessly on open apse horizons
          vec3 horizMist = mix(
            mix(vec3(0.95, 0.74, 0.50), vec3(0.22, 0.30, 0.36), clamp(uMood, 0.0, 1.0)),
            vec3(0.05, 0.09, 0.16),
            clamp(uMood - 1.0, 0.0, 1.0)
          );
          col = mix(col, horizMist, pow(1.0 - smoothstep(0.0, 0.14, dir.y), 2.2) * 0.55);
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
    side: THREE.DoubleSide,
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

        // Soft volumetric cylinder silhouette falloff
        float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float edgeSoft = pow(clamp(ndv, 0.0, 1.0), 1.68);

        // Longitudinal attenuation from skylight oculus down into mirror water mist
        float topFade = smoothstep(1.0, 0.80, vUv.y);
        float bottomFade = smoothstep(0.0, 0.22, vUv.y);

        // Henyey-Greenstein forward scattering phase function (g = 0.52)
        vec3 rayDir = normalize(vWorldPos - cameraPosition);
        vec3 sunDir = normalize(uSunDir);
        float cosTheta = dot(rayDir, sunDir);
        float g = 0.52;
        float hg = (1.0 - g * g) / (4.0 * 3.14159265 * pow(max(1.0 + g * g - 2.0 * g * cosTheta, 0.06), 1.5));
        float phaseBoost = clamp(0.68 + hg * 1.95, 0.62, 1.92);

        // 8-step IGN-jittered shadow-aware volumetric march STRICTLY INWARD through the sunlit skylight cone!
        float jitter = ign(gl_FragCoord.xy + fract(uTime * 0.61) * 19.0);
        vec3 inwardDir = gl_FrontFacing ? rayDir : -rayDir;
        float marchDepth = mix(0.8, 3.8, ndv);
        float volSum = 0.0;

        for (int i = 0; i < 8; i++) {
          float frac = (float(i) + jitter) / 8.0;
          vec3 sp = vWorldPos + inwardDir * (frac * marchDepth);
          float floorMask = smoothstep(-0.15, 2.0, sp.y);
          float shVis = sampleShadowVis(sp);
          // Blend shadow-map crispness (82%) with subtle atmospheric ambient scatter floor (18%)
          float lit = mix(0.18, 1.0, shVis);

          float mist1 = noise(vec2(sp.x * 0.22 + sp.z * 0.16 + uTime * 0.06, sp.y * 0.16 - uTime * 0.05));
          float mist2 = noise(vec2(sp.z * 0.36 - sp.x * 0.20 - uTime * 0.04, sp.y * 0.26 + uTime * 0.03));
          float mist = 0.68 + 0.32 * (mist1 * 0.6 + mist2 * 0.4);

          volSum += lit * mist * floorMask;
        }
        float volFactor = volSum / 8.0;

        // Subtle fine Tyndall striations along shaft UV
        float streak = 0.70 + 0.30 * noise(vec2(vUv.x * 20.0 + uTime * 0.04, vUv.y * 3.0 - uTime * 0.05));

        // Camera proximity softening so flying straight through a sunbeam never pops
        float camDist = length(cameraPosition - vWorldPos);
        float camFade = smoothstep(1.8, 7.2, camDist);

        float alpha = edgeSoft * topFade * bottomFade * volFactor * streak * camFade * uBeamOpacity;
        float coreBoost = pow(edgeSoft, 2.0) * 0.78 + 0.62;
        gl_FragColor = vec4(uBeamColor * alpha * 2.45 * coreBoost * phaseBoost, alpha);
      }
    `
  });
}

// ============================================================================
// Drifting Sunlit Dust Motes (+ Storm Rain Streaks)
// ============================================================================
function createDustMotes(sharedUniforms, count = 1600) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const inCore = i < count * 0.72;
    positions[i * 3 + 0] = (Math.random() - 0.5) * (inCore ? 26 : 44);
    positions[i * 3 + 1] = 0.6 + Math.random() * 20.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * (inCore ? 105 : 138);

    seeds[i * 3 + 0] = Math.random() * Math.PI * 2;
    seeds[i * 3 + 1] = 0.5 + Math.random() * 1.3;
    seeds[i * 3 + 2] = Math.random();
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uBeamColor: sharedUniforms.uBeamColor,
      uRainAmount: sharedUniforms.uRainAmount
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uRainAmount;
      varying float vAlpha;
      varying float vRain;
      void main() {
        vec3 p = position;
        float driftT = uTime * 0.28 + aSeed.x;
        p.x += sin(driftT * 0.9) * mix(0.85, 0.25, uRainAmount);
        p.z += cos(driftT * 0.75) * mix(0.85, 0.25, uRainAmount);
        float fallY = mod(p.y - uTime * mix(0.14, 14.5, uRainAmount) * aSeed.y, 21.0) + 0.35;
        p.y = fallY;

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPos;

        float dist = max(1.0, -mvPos.z);
        gl_PointSize = clamp((mix(22.0, 15.0, uRainAmount) * aSeed.y) / dist, 1.4, 7.5);

        float naveLight = 1.0 - smoothstep(6.5, 19.0, abs(p.x));
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.6 * aSeed.y + aSeed.x * 3.0);
        vAlpha = mix(0.22, 0.82, naveLight) * twinkle * smoothstep(95.0, 18.0, dist);
        vRain = uRainAmount;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBeamColor;
      varying float vAlpha;
      varying float vRain;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        vec2 scaled = mix(uv, vec2(uv.x * 3.4, uv.y * 0.9), vRain);
        float r = length(scaled);
        if (r > 0.5) discard;
        float glow = pow(1.0 - r * 2.0, 1.9);
        vec3 col = mix(uBeamColor * 1.45, vec3(0.75, 0.88, 0.98), vRain * 0.75);
        gl_FragColor = vec4(col * glow * vAlpha, glow * vAlpha);
      }
    `
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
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

    const outerRingGeo = new THREE.TorusGeometry(g.radius, 0.16, 10, 32);
    const outerMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    holder.add(outerMesh);

    const innerRingGeo = new THREE.TorusGeometry(g.radius - 0.22, 0.075, 8, 36);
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

  return { group, gateNodes, updateGateVisuals };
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

  // 5a. Lush cascading ivy curtains draping down from the 3 main circular skylight oculi
  for (const oc of oculusSpecs) {
    if (oc.radius < 4.0) continue;
    const isGrand = oc.radius > 6.0;
    const count = isGrand ? 14 : 10;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.16;
      const ca = Math.cos(a);
      const sa = -Math.sin(a);
      // Keep North (-Z) arc of Grand Oculus shorter so Gate 9 ([0, 14.2, -4.0]) stays wide open!
      const nearGate9 = isGrand && sa < -0.35;
      const sy = nearGate9 ? (0.72 + rand() * 0.24) : (isGrand ? (1.18 + rand() * 0.62) : (1.02 + rand() * 0.48));
      const sx = (isGrand ? 1.18 : 1.04) + rand() * 0.34;
      const rimR = oc.radius - 0.14;
      const ax = oc.x + ca * rimR;
      const az = oc.z + sa * rimR;
      // Top of climbing_ivy_cluster.glb is y=4.04*sy -> anchor cleanly into the oculus stone collar!
      const ay = oc.y - 4.04 * sy + 0.42;
      const inwardRy = Math.atan2(-ca, -sa);
      pushIvy(ax, ay, az, 0.08 + rand() * 0.06, inwardRy, (rand() - 0.5) * 0.12, sx, sy, sx);
    }
  }

  // 5b. Mid-height ivy cascading off the 4 cantilevered viewing balconies (z = +-22)
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const bx = sx * 8.6;
      const bz = sz * 22 - sz * 1.78;
      const faceRy = sz > 0 ? Math.PI : 0.0;
      for (const ox of [-2.0, 0.2, 2.2]) {
        const sy = 0.72 + rand() * 0.34;
        const sc = 0.92 + rand() * 0.24;
        pushIvy(bx + ox, 10.65 - 4.04 * sy + 0.25, bz, 0.08, faceRy + (rand() - 0.5) * 0.18, 0, sc, sy, sc);
      }
    }
  }

  // 5c. Organic botanical ivy clinging up the 24-fluted Corinthian marble columns (facing the sunlit nave!)
  const columnIvyZs = [-24, -10, 10, 24, 38];
  for (const sx of [-1, 1]) {
    for (const pz of columnIvyZs) {
      const inwardX = -sx;
      const colR = 1.02;
      const baseAngle = Math.atan2(inwardX, 0.28 * (pz > 0 ? 1 : -1));
      // Lower damp clinging cluster near base
      const yLow = 1.1 + rand() * 1.6;
      const syLow = 1.05 + rand() * 0.35;
      pushIvy(
        sx * 12.5 + Math.sin(baseAngle) * colR,
        yLow,
        pz + Math.cos(baseAngle) * colR,
        0, baseAngle, 0, 0.88 + rand() * 0.18, syLow, 0.88
      );
      // Higher sunlit trailing cluster creeping up toward the Corinthian acanthus capital
      const aHigh = baseAngle + (rand() - 0.5) * 0.75;
      const yHigh = 8.5 + rand() * 5.2;
      const syHigh = 1.12 + rand() * 0.42;
      pushIvy(
        sx * 12.5 + Math.sin(aHigh) * colR,
        yHigh,
        pz + Math.cos(aHigh) * colR,
        0, aHigh, 0, 0.86 + rand() * 0.22, syHigh, 0.86
      );
    }
  }

  // 5d. Subtle climbing ivy accenting the central split-monolith sunlit flank faces
  pushIvy(-6.28, 1.4,  2.62, 0,  0.04, 0, 0.92, 1.18, 0.92);
  pushIvy( 6.28, 2.2, -2.62, 0,  Math.PI - 0.04, 0, 0.92, 1.24, 0.92);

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

  const readyPromise = Promise.all(
    Object.entries(modelUrls).map(async ([key, url]) => {
      try {
        const gltf = await loadGLBQueued(gltfLoader, url);
        return [key, gltf.scene];
      } catch (err) {
        console.warn(`[SolsticeVault] GLB load failed (${url}):`, err?.message || err);
        return [key, null];
      }
    })
  ).then((entries) => {
    const scenes = Object.fromEntries(entries);
    const mount = (meshes) => {
      for (const m of meshes) {
        group.add(m);
        disposableMeshes.push(m);
      }
    };

    if (scenes.colRuin) {
      mount(buildInstancedMeshesFromGLTF(scenes.colRuin, glbMaterials.column, intactColumnMats));
    }
    if (scenes.colBroken) {
      mount(buildInstancedMeshesFromGLTF(scenes.colBroken, glbMaterials.column, brokenColumnMats));
    }
    if (scenes.statue) {
      mount(buildInstancedMeshesFromGLTF(scenes.statue, glbMaterials.statue, statueMats));
    }
    if (scenes.rubbleA) {
      mount(buildInstancedMeshesFromGLTF(scenes.rubbleA, glbMaterials.rubble, rubbleAMats));
    }
    if (scenes.rubbleB) {
      mount(buildInstancedMeshesFromGLTF(scenes.rubbleB, glbMaterials.rubble, rubbleBMats));
    }
    if (scenes.ivy) {
      mount(buildInstancedMeshesFromGLTF(scenes.ivy, glbMaterials.ivy, ivyMats, {
        isIvy: true,
        colors: ivyColors,
        castShadow: true,
        receiveShadow: true
      }));
    }

    // Hide the replaced blocky procedural columns, benches & rubble chunks seamlessly now that GLBs are mounted!
    if (scenes.colRuin && scenes.colBroken && typeof onColumnsMounted === 'function') {
      onColumnsMounted();
    }
    return true;
  });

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
    uCausticIntensity: { value: options.causticIntensity ?? 0.25 },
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
    giScale: 1.28,
    waterlineDamp: true
  });

  const statueMarbleMat = new THREE.MeshStandardMaterial({
    color: 0xfbf5ea,
    map: honedMarble.map,
    normalMap: honedMarble.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.50,
    metalness: 0.02
  });
  applyGISHProbeHook(statueMarbleMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.58,
    waterlineDamp: true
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
    roughness: 0.26,
    metalness: 0.78,
    envMapIntensity: 1.35,
    normalScale: new THREE.Vector2(0.55, 0.55)
  });
  applyGISHProbeHook(glbBronzeMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.52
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
    giScale: 1.24,
    waterlineDamp: true
  });

  const ivyStemMat = new THREE.MeshStandardMaterial({
    color: 0x453928,
    roughness: 0.88,
    metalness: 0.0
  });
  applyGISHProbeHook(ivyStemMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.35,
    swayAmp: 0.075,
    timeUniform: sharedUniforms.uTime
  });

  const ivyCardsMat = new THREE.MeshStandardMaterial({
    color: 0xeaf4d6,
    roughness: 0.66,
    metalness: 0.0,
    emissive: new THREE.Color(0x1f3011),
    emissiveIntensity: 0.42,
    alphaTest: 0.38,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
    normalScale: new THREE.Vector2(0.85, 0.85)
  });
  applyGISHProbeHook(ivyCardsMat, giUniforms, {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.85,
    swayAmp: 0.095,
    timeUniform: sharedUniforms.uTime,
    sunDirUniform: sharedUniforms.uSunDir,
    sunColorUniform: sharedUniforms.uBeamColor,
    translucency: 0.78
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
    causticCeiling: 2.15,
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

  scene.fog = new THREE.FogExp2(initialMood.fogColor.getHex(), initialMood.fogDensity);

  // ------------------------------------------------------------------
  // 8. VOLUMETRIC SHADOW-AWARE SKYLIGHT LIGHT-SHAFT CONES
  // ------------------------------------------------------------------
  const beamMat = createSunbeamMaterial(sharedUniforms);
  const beamGroup = new THREE.Group();
  const beamEntries = [];

  for (const oc of oculusSpecs) {
    const shaftLen = 36.0;
    const coneGeo = new THREE.CylinderGeometry(oc.radius * 0.88, oc.radius * 1.48, shaftLen, 32, 1, true);
    coneGeo.translate(0, -shaftLen * 0.5, 0);
    const mesh = new THREE.Mesh(coneGeo, beamMat);
    mesh.position.set(oc.x, oc.y + 0.4, oc.z);
    mesh.renderOrder = 10;
    beamGroup.add(mesh);
    beamEntries.push({ mesh, oculus: oc });
  }
  scene.add(beamGroup);

  // ------------------------------------------------------------------
  // 9. SUNLIT DUST MOTES & RAIN STREAKS
  // ------------------------------------------------------------------
  const dustMotes = createDustMotes(sharedUniforms, 1600);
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
// HalfFloat Action-Cam Post-Processing Composer
// (RenderPass -> Restrained UnrealBloomPass <= 0.18 -> FPV Barrel + Droplets +
//  Smooth Eye-Adaptation + ACES Filmic Tone Mapping -> Clamped Unsharp Mask Clarity Pass + GI Split Line)
// ============================================================================
const SanctumOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uExposure: { value: 1.05 },
    uBarrel: { value: 0.035 },
    uChroma: { value: 0.0012 },
    uDroplets: { value: 0.0 },
    uSpeedBoost: { value: 0.0 },
    uVignette: { value: 0.30 },
    uGiSplitX: { value: 0.0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uExposure;
    uniform float uBarrel;
    uniform float uChroma;
    uniform float uDroplets;
    uniform float uSpeedBoost;
    uniform float uVignette;
    varying vec2 vUv;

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

    // Procedural refractive water-skim / rain droplets concentrated around outer lens ring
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
      return diff * dropMask * dropActive * edgeMask * intensity * 0.26;
    }

    // Afterlight ACES Filmic Tone Mapping (Stephen Hill RRT + ODT fit)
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

    vec3 linearToSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      // Subtle authentic GoPro/cinema barrel distortion
      vec2 p = vUv * 2.0 - 1.0;
      float r2 = dot(p, p);
      float k = uBarrel + uSpeedBoost * 0.04;
      vec2 warped = p * (1.0 + k * r2) / (1.0 + k * 0.55);
      vec2 uv = warped * 0.5 + 0.5;

      // Water-skim lens droplet refraction offset
      vec2 dropOff = dropletRefraction(uv, uTime, uDroplets);
      vec2 sampleUv = clamp(uv + dropOff, vec2(0.001), vec2(0.999));

      // Subtle radial chromatic dispersion
      vec2 radDir = sampleUv - 0.5;
      float chromaAmp = uChroma + uSpeedBoost * 0.0028 + length(dropOff) * 0.08;
      float r = texture2D(tDiffuse, clamp(sampleUv + radDir * chromaAmp, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, sampleUv).g;
      float b = texture2D(tDiffuse, clamp(sampleUv - radDir * chromaAmp, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);

      // Subtle droplet specular highlight rim
      float dropSpec = clamp(length(dropOff) * 14.0, 0.0, 1.0);
      col += vec3(0.75, 0.85, 0.95) * dropSpec * 0.18;

      // Dynamic eye-adaptation exposure + ACES Filmic tone mapping
      col *= uExposure;
      col = acesFilmic(col);

      // Subtle Afterlight Mediterranean split tone (cool slate shadows, warm travertine highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 splitTint = mix(vec3(0.95, 0.98, 1.04), vec3(1.04, 1.01, 0.96), smoothstep(0.14, 0.82, luma));
      col = mix(col, col * splitTint, 0.28);

      // Clean architectural filmic vignette
      float vig = 1.0 - smoothstep(0.55, 1.48, length(p)) * uVignette;
      col *= vig;

      // Exact sRGB encoding (feeds Clamped Unsharp Mask Clarity Pass)
      col = linearToSRGB(clamp(col, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `
};

// Post-Tonemap Clamped Unsharp Mask Clarity Pass (-18%/+24% clamp, zero ringing!) + 35mm Grain + GI Split Hairline
const SanctumClarityShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpness: { value: 0.84 },
    uGrainStrength: { value: 0.011 },
    uTime: { value: 0 },
    uGiSplitX: { value: 0.0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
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

    void main() {
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 c = texture2D(tDiffuse, vUv).rgb;

      // 9-tap Gaussian Clamped Unsharp Mask (strictly clamped to [-18%, +24%] of pixel value)
      if (uSharpness > 0.001) {
        vec3 blur =
          c * 0.25 +
          (texture2D(tDiffuse, vUv + vec2( px.x,  0.0)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x,  0.0)).rgb +
           texture2D(tDiffuse, vUv + vec2( 0.0,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2( 0.0, -px.y)).rgb) * 0.125 +
          (texture2D(tDiffuse, vUv + vec2( px.x,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2( px.x, -px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x, -px.y)).rgb) * 0.0625;

        vec3 detail = (c - blur) * uSharpness;
        c = clamp(c + clamp(detail, -0.18 * c, 0.24 * c), 0.0, 1.0);
      }

      // Subtle luminance-weighted 35mm organic grain + blue-noise-style dither
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float midMask = 4.0 * luma * (1.0 - luma);
      float n1 = hash12(gl_FragCoord.xy + fract(uTime * 17.31) * 419.0);
      float n2 = hash12(gl_FragCoord.xy * 1.13 - fract(uTime * 11.73) * 283.0);
      float grain = (n1 + n2 - 1.0) * uGrainStrength * (0.25 + 0.75 * midMask);
      c = clamp(c + grain, 0.0, 1.0);

      // Razor-sharp translucent gold hairline divider when Split-Compare GI mode is active
      if (uGiSplitX > 0.05 && uGiSplitX < 0.95) {
        float pxDist = abs(vUv.x - uGiSplitX) * max(uResolution.x, 1.0);
        float line = 1.0 - smoothstep(0.6, 1.8, pxDist);
        c = mix(c, vec3(0.97, 0.82, 0.54), line * 0.78);
      }

      gl_FragColor = vec4(c, 1.0);
    }
  `
};

export function createSanctumComposer(renderer, scene, camera, options = {}) {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);

  const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const dprCap = isCoarsePointer ? 1.25 : 1.5;

  const renderTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(size.x)),
    Math.max(1, Math.floor(size.y)),
    {
      type: THREE.HalfFloatType,
      samples: 0,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat
    }
  );

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  composer.setSize(window.innerWidth, window.innerHeight);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Restrained Afterlight HDR bloom (strictly <= 0.18 strength)
  const clampedBloom = Math.min(0.18, options.bloomStrength ?? 0.16);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth * 0.5)), Math.max(1, Math.floor(window.innerHeight * 0.5))),
    clampedBloom,
    options.bloomRadius ?? 0.34,
    options.bloomThreshold ?? 1.18
  );
  composer.addPass(bloomPass);

  const opticsPass = new ShaderPass(SanctumOpticsShader);
  opticsPass.uniforms.uBarrel.value = options.barrel ?? 0.035;
  opticsPass.uniforms.uChroma.value = options.chroma ?? 0.0012;
  opticsPass.uniforms.uVignette.value = options.vignette ?? 0.28;
  opticsPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
  composer.addPass(opticsPass);

  const clarityPass = new ShaderPass(SanctumClarityShader);
  clarityPass.uniforms.uSharpness.value = options.sharpness ?? 0.84;
  clarityPass.uniforms.uResolution.value.set(Math.max(1, size.x), Math.max(1, size.y));
  composer.addPass(clarityPass);

  let adaptedExposure = 1.08;

  function resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    opticsPass.uniforms.uResolution.value.set(width, height);
    renderer.getDrawingBufferSize(size);
    clarityPass.uniforms.uResolution.value.set(Math.max(1, size.x), Math.max(1, size.y));
  }

  function setGiSplitX(splitX) {
    opticsPass.uniforms.uGiSplitX.value = splitX;
    clarityPass.uniforms.uGiSplitX.value = splitX;
  }

  function updateExposure(dt, localLightFactor, moodExposureBias = 1.02) {
    // Smooth biological eye-adaptation: iris constricts faster entering bright oculi, dilates smoothly in dark crypts
    const target = moodExposureBias * THREE.MathUtils.lerp(1.52, 0.94, localLightFactor);
    const rate = target < adaptedExposure ? 2.6 : 1.55;
    adaptedExposure += (target - adaptedExposure) * Math.min(1.0, dt * rate);
    opticsPass.uniforms.uExposure.value = adaptedExposure;
    return adaptedExposure;
  }

  return {
    composer,
    bloomPass,
    opticsPass,
    clarityPass,
    resize,
    setGiSplitX,
    updateExposure,
    render() {
      clarityPass.uniforms.uTime.value = opticsPass.uniforms.uTime.value;
      composer.render();
    },
    dispose() {
      renderTarget.dispose();
      composer.dispose();
    }
  };
}
