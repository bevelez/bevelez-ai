// roads/gi-nightdrive.js — C++20 Multi-Bounce GI Probe Runtime, Nano Banana Hybrid PBR + Sobel Wear,
// Shadow-Aware Volumetric Light Shafts & GPU Eye-Adaptation AgX Filmic Tone Mapping for Night Drive

import { loadGIBake } from '../tools/gi-baker/gi_loader.js';

export const GI_WORLD_CONFIGS = [
  {
    id: 'outrun',
    tileLen: 16,
    giIntensity: 0.46,
    carGiIntensity: 0.44,
    roadGiIntensity: 0.46,
    exposureTargetKey: 0.24,
    exposureMin: 0.88,
    exposureMax: 1.24,
    shaftCount: 8,
    shaftSpacing: 16,
    shaftColorA: '#ff4ca2',
    shaftColorB: '#ff9644',
    shaftDir: [0.22, -0.78, 0.58],
    shaftOpacity: 0.11,
    shaftRadius: 4.8,
    shaftLength: 24.0,
    shaftAnchorY: 13.5,
    shaftOffsetX: 6.4,
    bladeShadow: 0.0,
  },
  {
    id: 'reactor',
    tileLen: 16,
    giIntensity: 0.58,
    carGiIntensity: 0.52,
    roadGiIntensity: 0.52,
    exposureTargetKey: 0.23,
    exposureMin: 0.90,
    exposureMax: 1.30,
    shaftCount: 10,
    shaftSpacing: 16,
    shaftColorA: '#28ffba',
    shaftColorB: '#ffae3b',
    shaftDir: [0.34, -0.82, 0.46],
    shaftOpacity: 0.16,
    shaftRadius: 4.6,
    shaftLength: 23.0,
    shaftAnchorY: 13.0,
    shaftOffsetX: 6.2,
    bladeShadow: 0.0,
  },
  {
    id: 'midgar',
    tileLen: 16,
    giIntensity: 0.52,
    carGiIntensity: 0.48,
    roadGiIntensity: 0.46,
    exposureTargetKey: 0.23,
    exposureMin: 0.90,
    exposureMax: 1.28,
    shaftCount: 9,
    shaftSpacing: 16,
    shaftColorA: '#42f2d0',
    shaftColorB: '#ffaa44',
    shaftDir: [-0.30, -0.84, 0.45],
    shaftOpacity: 0.14,
    shaftRadius: 4.4,
    shaftLength: 22.0,
    shaftAnchorY: 12.2,
    shaftOffsetX: 6.0,
    bladeShadow: 0.0,
  },
  {
    id: 'city',
    tileLen: 16,
    giIntensity: 0.60,
    carGiIntensity: 0.52,
    roadGiIntensity: 0.54,
    exposureTargetKey: 0.25,
    exposureMin: 0.74,
    exposureMax: 1.04,
    shaftCount: 10,
    shaftSpacing: 16,
    shaftColorA: '#ff9652',
    shaftColorB: '#ffd488',
    shaftDir: [-0.46, -0.68, 0.56],
    shaftOpacity: 0.17,
    shaftRadius: 5.2,
    shaftLength: 26.0,
    shaftAnchorY: 14.5,
    shaftOffsetX: 7.4,
    bladeShadow: 0.0,
  },
  {
    id: 'windmill',
    tileLen: 24,
    giIntensity: 0.58,
    carGiIntensity: 0.48,
    roadGiIntensity: 0.46,
    exposureTargetKey: 0.24,
    exposureMin: 0.70,
    exposureMax: 0.98,
    shaftCount: 8,
    shaftSpacing: 24,
    shaftColorA: '#ffad44',
    shaftColorB: '#ff6c2c',
    shaftDir: [0.48, -0.62, 0.62],
    shaftOpacity: 0.16,
    shaftRadius: 6.6,
    shaftLength: 32.0,
    shaftAnchorY: 18.0,
    shaftOffsetX: 8.6,
    bladeShadow: 1.0,
  },
  {
    id: 'tunnel',
    tileLen: 12,
    giIntensity: 0.56,
    carGiIntensity: 0.50,
    roadGiIntensity: 0.52,
    exposureTargetKey: 0.22,
    exposureMin: 0.92,
    exposureMax: 1.32,
    shaftCount: 12,
    shaftSpacing: 12,
    shaftColorA: '#22d8f0',
    shaftColorB: '#ffad38',
    shaftDir: [0.06, -0.94, 0.33],
    shaftOpacity: 0.10,
    shaftRadius: 3.8,
    shaftLength: 13.5,
    shaftAnchorY: 8.6,
    shaftOffsetX: 2.2,
    bladeShadow: 0.0,
  },
];

// ============================================================================
// 1. NANO BANANA WEATHERED PBR TEXTURE REGISTRY (WITH INSTANT PROCEDURAL FALLBACK)
// ============================================================================
function createProceduralFallbackTexture(THREE, kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  let seed = kind === 'asphalt' ? 101 : kind === 'concrete' ? 202 : kind === 'steel' ? 303 : 404;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (kind === 'asphalt') {
    ctx.fillStyle = '#323236';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4800; i++) {
      const v = 32 + Math.floor(rand() * 58);
      ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
      ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2);
    }
  } else if (kind === 'concrete') {
    ctx.fillStyle = '#9e978b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(55,50,44,0.35)';
    for (let y = 0; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    for (let i = 0; i < 2400; i++) {
      const v = 120 + Math.floor(rand() * 54);
      ctx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`;
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 3, 2 + rand() * 3);
    }
  } else if (kind === 'steel') {
    ctx.fillStyle = '#243a3d';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(8,14,16,0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 126);
    ctx.strokeRect(129, 1, 126, 126);
    ctx.strokeRect(1, 129, 126, 126);
    ctx.strokeRect(129, 129, 126, 126);
    for (let i = 0; i < 1600; i++) {
      const r = 24 + Math.floor(rand() * 36);
      const g = 42 + Math.floor(rand() * 44);
      const b = 46 + Math.floor(rand() * 42);
      ctx.fillStyle = `rgba(${r},${g},${b},0.38)`;
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 4, 2 + rand() * 6);
    }
  } else {
    ctx.fillStyle = '#a85a3a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const r = 135 + Math.floor(rand() * 68);
      const g = 65 + Math.floor(rand() * 44);
      const b = 42 + Math.floor(rand() * 32);
      ctx.fillStyle = `rgba(${r},${g},${b},0.45)`;
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 5, 2 + rand() * 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createNanoBananaTextureSet({ THREE, renderer }) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const loader = new THREE.TextureLoader();

  const specs = {
    asphalt: './assets/night-drive-v2/tex/la_asphalt_albedo.webp',
    concrete: './assets/night-drive-v2/tex/viaduct_concrete.webp',
    steel: './assets/night-drive/tex/mako_steel.jpg',
    rock: './assets/night-drive-v2/tex/desert_sandstone.webp',
  };

  const textures = {};
  const loadedFlags = { asphalt: false, concrete: false, steel: false, rock: false };

  for (const [key, url] of Object.entries(specs)) {
    const fallback = createProceduralFallbackTexture(THREE, key);
    fallback.anisotropy = maxAniso;
    // Uniform container so hot-swapping from procedural fallback -> Nano Banana JPG updates all bound shaders automatically!
    const uniform = { value: fallback };
    textures[key] = { uniform, fallback, texture: fallback, url };

    loader.load(
      url,
      (loadedTex) => {
        loadedTex.wrapS = THREE.RepeatWrapping;
        loadedTex.wrapT = THREE.RepeatWrapping;
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.anisotropy = maxAniso;
        loadedTex.generateMipmaps = true;
        loadedTex.minFilter = THREE.LinearMipmapLinearFilter;
        loadedTex.magFilter = THREE.LinearFilter;
        loadedTex.needsUpdate = true;
        textures[key].texture = loadedTex;
        uniform.value = loadedTex;
        loadedFlags[key] = true;
      },
      undefined,
      () => {
        // Keep seamless procedural fallback silently if texture unavailable
      }
    );
  }

  return {
    textures,
    loadedFlags,
    getUniform: (key) => textures[key]?.uniform || textures.concrete.uniform,
    dispose() {
      Object.values(textures).forEach((entry) => {
        entry.fallback?.dispose?.();
        if (entry.texture && entry.texture !== entry.fallback) {
          entry.texture.dispose();
        }
      });
    },
  };
}

// ============================================================================
// 2. C++20 MULTI-BOUNCE GI VOLUME MANAGER (ALL 6 REPEATING ROAD WORLDS)
// ============================================================================
function createNeutral1x1x1Probe(THREE, r = 0, g = 0, b = 0) {
  const halfOne = 0x3c00;
  const encodeH = (v) => {
    if (v <= 0) return 0;
    // Simple exact encoder for small non-negative fallback values
    const f = new Float32Array([v]);
    const u = new Uint32Array(f.buffer)[0];
    const sign = (u >>> 16) & 0x8000;
    const exp = ((u >>> 23) & 0xff) - 127 + 15;
    const mant = u & 0x007fffff;
    if (exp <= 0) return sign;
    if (exp >= 31) return sign | 0x7bff;
    return sign | (exp << 10) | (mant >>> 13);
  };
  const data = new Uint16Array([encodeH(r), encodeH(g), encodeH(b), halfOne]);
  const tex = new THREE.Data3DTexture(data, 1, 1, 1);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.HalfFloatType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function createNeutral2DTex(THREE, isHalfFloat = false) {
  const data = isHalfFloat
    ? new Uint16Array([0, 0, 0, 0x3c00])
    : new Uint8Array([128, 255, 128, 255]);
  const tex = new THREE.DataTexture(
    data,
    1,
    1,
    THREE.RGBAFormat,
    isHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType
  );
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createNightDriveGISystem({ THREE }) {
  const fallbackSh0 = createNeutral1x1x1Probe(THREE, 0.14, 0.12, 0.22);
  const fallbackShDir = createNeutral1x1x1Probe(THREE, 0.0, 0.0, 0.0);
  const fallbackIrr = createNeutral2DTex(THREE, true);
  const fallbackDir = createNeutral2DTex(THREE, false);

  const sharedUniforms = {
    uGiSh0: { value: fallbackSh0 },
    uGiShX: { value: fallbackShDir },
    uGiShY: { value: fallbackShDir },
    uGiShZ: { value: fallbackShDir },
    uGiIrradiance: { value: fallbackIrr },
    uGiDirection: { value: fallbackDir },
    uGiProbeMin: { value: new THREE.Vector3(-11.5, 0.12, -8.0) },
    uGiProbeMax: { value: new THREE.Vector3(11.5, 11.5, 8.0) },
    uGiTileLength: { value: 16.0 },
    uGiScrollZ: { value: 0.0 },
    uGiIntensity: { value: 0.42 },
    uGiCarIntensity: { value: 0.48 },
    uGiRoadIntensity: { value: 0.32 },
    uGiReady: { value: 0.0 },
  };

  const bakes = new Map();
  const loadingPromises = new Map();
  let activeModeIdx = 0;
  let scrollAccum = 0;

  function bindBake(modeIdx, gi) {
    const cfg = GI_WORLD_CONFIGS[modeIdx] || GI_WORLD_CONFIGS[0];
    if (gi) {
      sharedUniforms.uGiSh0.value = gi.probes.sh0;
      sharedUniforms.uGiShX.value = gi.probes.shX;
      sharedUniforms.uGiShY.value = gi.probes.shY;
      sharedUniforms.uGiShZ.value = gi.probes.shZ;
      sharedUniforms.uGiIrradiance.value = gi.irradianceTexture;
      sharedUniforms.uGiDirection.value = gi.directionTexture;
      sharedUniforms.uGiProbeMin.value.copy(gi.probes.probeMin);
      sharedUniforms.uGiProbeMax.value.copy(gi.probes.probeMax);
      sharedUniforms.uGiReady.value = 1.0;
    }
    sharedUniforms.uGiTileLength.value = cfg.tileLen;
    sharedUniforms.uGiIntensity.value = cfg.giIntensity;
    sharedUniforms.uGiCarIntensity.value = cfg.carGiIntensity;
    sharedUniforms.uGiRoadIntensity.value = cfg.roadGiIntensity;
  }

  function ensureLoaded(modeIdx, retryCount = 0) {
    const cfg = GI_WORLD_CONFIGS[modeIdx];
    if (!cfg) return Promise.resolve(null);
    if (bakes.has(cfg.id)) return Promise.resolve(bakes.get(cfg.id));
    if (loadingPromises.has(cfg.id)) return loadingPromises.get(cfg.id);

    const p = loadGIBake(`./assets/night-drive/${cfg.id}`, { THREE })
      .then((gi) => {
        bakes.set(cfg.id, gi);
        loadingPromises.delete(cfg.id);
        if (activeModeIdx === modeIdx) {
          bindBake(modeIdx, gi);
        }
        return gi;
      })
      .catch((err) => {
        loadingPromises.delete(cfg.id);
        if (retryCount < 2) {
          return new Promise((resolve) => {
            setTimeout(() => resolve(ensureLoaded(modeIdx, retryCount + 1)), 220 * (retryCount + 1));
          });
        }
        console.warn(`[NightDrive GI] Notice loading ${cfg.id}:`, err?.message || err);
        return null;
      });
    loadingPromises.set(cfg.id, p);
    return p;
  }

  function applyRoadMode(modeIdx) {
    activeModeIdx = modeIdx;
    const cfg = GI_WORLD_CONFIGS[modeIdx] || GI_WORLD_CONFIGS[0];
    scrollAccum = scrollAccum % cfg.tileLen;
    sharedUniforms.uGiScrollZ.value = scrollAccum;
    const cached = bakes.get(cfg.id);
    bindBake(modeIdx, cached || null);
    if (!cached) {
      ensureLoaded(modeIdx);
    }
  }

  function preloadAll() {
    // Load active road first, then sequentially preload the other 5 C++ GI volumes
    // one-by-one to avoid saturating single-threaded dev HTTP servers' socket queues.
    (async () => {
      await ensureLoaded(activeModeIdx);
      for (let i = 0; i < GI_WORLD_CONFIGS.length; i++) {
        if (i === activeModeIdx) continue;
        await new Promise((r) => setTimeout(r, 80));
        await ensureLoaded(i);
      }
    })();
  }

  function update({ dt, baseSpeed }) {
    const cfg = GI_WORLD_CONFIGS[activeModeIdx] || GI_WORLD_CONFIGS[0];
    scrollAccum = (scrollAccum + (baseSpeed || 48) * (dt || 0)) % cfg.tileLen;
    sharedUniforms.uGiScrollZ.value = scrollAccum;
  }

  function getStats() {
    const cfg = GI_WORLD_CONFIGS[activeModeIdx] || GI_WORLD_CONFIGS[0];
    const activeBake = bakes.get(cfg.id);
    return {
      activeWorld: cfg.id,
      loadedWorlds: Array.from(bakes.keys()),
      loadedCount: bakes.size,
      totalWorlds: GI_WORLD_CONFIGS.length,
      ready: Boolean(activeBake),
      probeDims: activeBake?.probes?.dims || null,
      tileLen: cfg.tileLen,
      scrollZ: scrollAccum,
    };
  }

  function dispose() {
    bakes.forEach((gi) => gi?.dispose?.());
    bakes.clear();
    fallbackSh0.dispose();
    fallbackShDir.dispose();
    fallbackIrr.dispose();
    fallbackDir.dispose();
  }

  return {
    uniforms: sharedUniforms,
    applyRoadMode,
    preloadAll,
    update,
    getStats,
    getActiveBake: () => bakes.get(GI_WORLD_CONFIGS[activeModeIdx]?.id),
    dispose,
  };
}

// ============================================================================
// 3. GLSL REPEATING-TILE 3D L1 SH PROBE SAMPLER & NANO BANANA PBR SHADER HOOKS
// ============================================================================
export const GLSL_NIGHTDRIVE_TILED_SH = /* glsl */ `
#if __VERSION__ >= 300
uniform highp sampler3D uGiSh0;
uniform highp sampler3D uGiShX;
uniform highp sampler3D uGiShY;
uniform highp sampler3D uGiShZ;
#endif
uniform vec3 uGiProbeMin;
uniform vec3 uGiProbeMax;
uniform float uGiTileLength;
uniform float uGiScrollZ;

vec3 sampleNightDriveSH(vec3 worldPos, vec3 worldNormal) {
#if __VERSION__ >= 300
  float tileL = max(uGiTileLength, 1.0);
  float localZ = mod(worldPos.z - uGiScrollZ + tileL * 0.5, tileL) - tileL * 0.5;
  vec3 tiledPos = vec3(worldPos.x, worldPos.y, localZ);
  vec3 span = max(uGiProbeMax - uGiProbeMin, vec3(1e-4));
  vec3 uvw = clamp((tiledPos - uGiProbeMin) / span, 0.0, 1.0);

  vec3 c0 = texture(uGiSh0, uvw).rgb;
  vec3 cx = texture(uGiShX, uvw).rgb;
  vec3 cy = texture(uGiShY, uvw).rgb;
  vec3 cz = texture(uGiShZ, uvw).rgb;
  vec3 n = normalize(worldNormal);
  vec3 linearSH = c0 + cx * n.x + cy * n.y + cz * n.z;
  return max(linearSH, c0 * 0.10);
#else
  return vec3(0.0);
#endif
}
`;

/**
 * Injects real C++ 3-bounce L1 SH indirect lighting onto the BTTF DeLorean (and fallback car),
 * composing cleanly with attachCarCausticsShader without clobbering existing shader hooks!
 */
export function attachCarGIProbeShader(material, giUniforms) {
  if (!material || !material.isMeshStandardMaterial || material.userData?.hasNightDriveCarGI) return;
  material.userData = material.userData || {};
  material.userData.hasNightDriveCarGI = true;

  const prevCompile = material.onBeforeCompile;
  const prevKey = typeof material.customProgramCacheKey === 'function'
    ? material.customProgramCacheKey()
    : '';
  material.customProgramCacheKey = () => `${prevKey}|nd-car-gi-v1`;

  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile(shader, renderer);
    }
    shader.uniforms.uGiSh0 = giUniforms.uGiSh0;
    shader.uniforms.uGiShX = giUniforms.uGiShX;
    shader.uniforms.uGiShY = giUniforms.uGiShY;
    shader.uniforms.uGiShZ = giUniforms.uGiShZ;
    shader.uniforms.uGiProbeMin = giUniforms.uGiProbeMin;
    shader.uniforms.uGiProbeMax = giUniforms.uGiProbeMax;
    shader.uniforms.uGiTileLength = giUniforms.uGiTileLength;
    shader.uniforms.uGiScrollZ = giUniforms.uGiScrollZ;
    shader.uniforms.uGiCarIntensity = giUniforms.uGiCarIntensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGiCarWorldPos;
        varying vec3 vGiCarWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vGiCarWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vGiCarWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGiCarIntensity;
        varying vec3 vGiCarWorldPos;
        varying vec3 vGiCarWorldNormal;
        ${GLSL_NIGHTDRIVE_TILED_SH}`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        if (uGiCarIntensity > 0.005) {
          vec3 giN = normalize(vGiCarWorldNormal);
          vec3 giV = normalize(cameraPosition - vGiCarWorldPos);
          vec3 giR = reflect(-giV, giN);
          vec3 giDiffIrr = sampleNightDriveSH(vGiCarWorldPos, giN);
          vec3 giSpecIrr = sampleNightDriveSH(vGiCarWorldPos, giR);
          float giFresnel = pow(1.0 - max(dot(giN, giV), 0.0), 3.4);
          // Clamp extreme specular spikes so brushed stainless steel catches rich color bleed without washing out
          giDiffIrr = min(giDiffIrr, vec3(3.6));
          giSpecIrr = min(giSpecIrr, vec3(3.2));
          vec3 giDiffuseContrib = (diffuseColor.rgb / 3.14159265) * giDiffIrr * (1.0 - metalnessFactor * 0.72);
          vec3 giMetalTint = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
          vec3 giSpecContrib = giMetalTint * giSpecIrr * (0.14 + 0.52 * giFresnel) * (1.0 - roughnessFactor * 0.65);
          outgoingLight += (giDiffuseContrib + giSpecContrib) * uGiCarIntensity;
        }
        #include <opaque_fragment>`
      );
  };
  material.needsUpdate = true;
}

/**
 * Fuses Nano Banana weathered PBR texture (world or object tri-planar, zero UV stretching!)
 * + 4-tap GLSL Sobel micro-normals + vertical rain grime streaks + micro-roughness wear
 * + real C++ 3-bounce L1 SH probe indirect GI onto any architectural MeshStandardMaterial!
 */
export function attachWeatheredPBRAndGIShader(material, {
  texUniform,
  giUniforms,
  scale = 0.24,
  albedoBlend = 0.45,
  sobelStrength = 0.42,
  grimeStrength = 0.28,
  wetSheen = 0.24,
  giScale = 1.0,
  useLocalTriplanar = true,
  sampleWorldGI = true,
  tag = 'pbr',
}) {
  if (!material || !material.isMeshStandardMaterial || material.userData?.hasNdWeatheredPBR) return;
  material.userData = material.userData || {};
  material.userData.hasNdWeatheredPBR = true;

  const prevCompile = material.onBeforeCompile;
  const prevKey = typeof material.customProgramCacheKey === 'function'
    ? material.customProgramCacheKey()
    : '';
  material.customProgramCacheKey = () => `${prevKey}|nd-weathered-pbr-${tag}-${useLocalTriplanar ? 'L' : 'W'}-${sampleWorldGI ? 'G' : 'N'}`;

  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile(shader, renderer);
    }

    shader.uniforms.uNbTex = texUniform;
    shader.uniforms.uNbScale = { value: scale };
    shader.uniforms.uNbAlbedoBlend = { value: albedoBlend };
    shader.uniforms.uNbSobelStrength = { value: sobelStrength };
    shader.uniforms.uNbGrimeStrength = { value: grimeStrength };
    shader.uniforms.uNbWetSheen = { value: wetSheen };
    shader.uniforms.uNbGiScale = { value: giScale };

    if (sampleWorldGI && giUniforms) {
      shader.uniforms.uGiSh0 = giUniforms.uGiSh0;
      shader.uniforms.uGiShX = giUniforms.uGiShX;
      shader.uniforms.uGiShY = giUniforms.uGiShY;
      shader.uniforms.uGiShZ = giUniforms.uGiShZ;
      shader.uniforms.uGiProbeMin = giUniforms.uGiProbeMin;
      shader.uniforms.uGiProbeMax = giUniforms.uGiProbeMax;
      shader.uniforms.uGiTileLength = giUniforms.uGiTileLength;
      shader.uniforms.uGiScrollZ = giUniforms.uGiScrollZ;
      shader.uniforms.uGiIntensity = giUniforms.uGiIntensity;
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vNbWorldPos;
        varying vec3 vNbWorldNormal;
        varying vec3 vNbLocalPos;
        varying vec3 vNbLocalNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vNbLocalPos = transformed;
        vNbLocalNormal = normalize(objectNormal);
        vNbWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vNbWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    const sampleGIBlock = sampleWorldGI && giUniforms ? GLSL_NIGHTDRIVE_TILED_SH : '';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNbTex;
        uniform float uNbScale;
        uniform float uNbAlbedoBlend;
        uniform float uNbSobelStrength;
        uniform float uNbGrimeStrength;
        uniform float uNbWetSheen;
        uniform float uNbGiScale;
        ${sampleWorldGI && giUniforms ? 'uniform float uGiIntensity;' : ''}
        varying vec3 vNbWorldPos;
        varying vec3 vNbWorldNormal;
        varying vec3 vNbLocalPos;
        varying vec3 vNbLocalNormal;
        ${sampleGIBlock}

        float nbLuma(vec3 c) {
          return dot(c, vec3(0.299, 0.587, 0.114));
        }

        // Seamless tri-planar Nano Banana albedo + luminance tap
        vec3 nbSampleTriplanar(vec3 p, vec3 nAbs, float sc) {
          vec3 w = pow(max(nAbs, vec3(0.001)), vec3(4.0));
          w /= (w.x + w.y + w.z);
          vec3 cx = texture2D(uNbTex, p.zy * sc).rgb;
          vec3 cy = texture2D(uNbTex, p.xz * sc).rgb;
          vec3 cz = texture2D(uNbTex, p.xy * sc).rgb;
          return cx * w.x + cy * w.y + cz * w.z;
        }

        // Fast procedural vertical rain-streak / crevice weathering grime
        float nbRainGrime(vec3 p) {
          float s1 = sin(p.x * 2.7 + sin(p.z * 1.9) * 1.6) * 0.5 + 0.5;
          float s2 = sin(p.z * 3.1 - p.x * 1.3 + p.y * 0.25) * 0.5 + 0.5;
          float streak = pow(s1 * s2, 1.85);
          float baseDirt = smoothstep(5.5, 0.15, max(p.y, 0.0));
          return clamp(streak * 0.62 + baseDirt * 0.48, 0.0, 1.0);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 nbCoordP = ${useLocalTriplanar ? 'vNbLocalPos' : 'vNbWorldPos'};
        vec3 nbCoordN = abs(normalize(${useLocalTriplanar ? 'vNbLocalNormal' : 'vNbWorldNormal'}));
        vec3 nbTexCol = nbSampleTriplanar(nbCoordP, nbCoordN, uNbScale);
        float nbTexLum = nbLuma(nbTexCol);
        float nbGrime = nbRainGrime(nbCoordP);

        // Fuse photographic Nano Banana weathered detail while preserving each road's art-directed tint
        vec3 nbMod = mix(vec3(1.0), nbTexCol * 1.65, uNbAlbedoBlend);
        diffuseColor.rgb *= nbMod;
        // Darken crevices & lower rain-runoff streaks subtly
        diffuseColor.rgb *= mix(1.0, 0.68, nbGrime * uNbGrimeStrength);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // Micro-roughness variation from Nano Banana texture cavities + damp vertical rain streaks
        float nbRoughDelta = (0.5 - nbTexLum) * 0.34 - nbGrime * uNbWetSheen;
        roughnessFactor = clamp(roughnessFactor + nbRoughDelta, 0.10, 0.96);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // On-the-fly 4-tap Sobel micro-normal perturbation from Nano Banana photographic luminance!
        float nbCamDist = length(cameraPosition - vNbWorldPos);
        float nbDetailFade = smoothstep(145.0, 16.0, nbCamDist);
        if (uNbSobelStrength > 0.01 && nbDetailFade > 0.01) {
          float eps = 0.08 / max(uNbScale, 0.05);
          float hx = nbLuma(nbSampleTriplanar(nbCoordP + vec3(eps, 0.0, 0.0), nbCoordN, uNbScale))
                   - nbLuma(nbSampleTriplanar(nbCoordP - vec3(eps, 0.0, 0.0), nbCoordN, uNbScale));
          float hy = nbLuma(nbSampleTriplanar(nbCoordP + vec3(0.0, eps, 0.0), nbCoordN, uNbScale))
                   - nbLuma(nbSampleTriplanar(nbCoordP - vec3(0.0, eps, 0.0), nbCoordN, uNbScale));
          float hz = nbLuma(nbSampleTriplanar(nbCoordP + vec3(0.0, 0.0, eps), nbCoordN, uNbScale))
                   - nbLuma(nbSampleTriplanar(nbCoordP - vec3(0.0, 0.0, eps), nbCoordN, uNbScale));
          vec3 nbGradW = vec3(hx, hy, hz);
          vec3 nbGradV = (viewMatrix * vec4(nbGradW, 0.0)).xyz;
          // Project gradient onto surface tangent plane so normal stays physically unit-length
          nbGradV -= normal * dot(nbGradV, normal);
          normal = normalize(normal - nbGradV * (uNbSobelStrength * 1.45 * nbDetailFade));
        }`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        ${sampleWorldGI && giUniforms ? `
        if (uGiIntensity > 0.005 && uNbGiScale > 0.005) {
          float nbGiDistFade = smoothstep(210.0, 24.0, length(cameraPosition - vNbWorldPos));
          vec3 nbGiIrr = min(sampleNightDriveSH(vNbWorldPos, normalize(vNbWorldNormal)), vec3(4.0));
          // Avoid over-brightening self-luminous neon signs on atlas textures
          float nbEmMask = 1.0 - clamp(nbLuma(totalEmissiveRadiance) * 0.85, 0.0, 0.92);
          vec3 nbGiBounce = (diffuseColor.rgb / 3.14159265) * nbGiIrr * uGiIntensity * uNbGiScale * nbGiDistFade * nbEmMask;
          outgoingLight += nbGiBounce;
        }` : ''}
        #include <opaque_fragment>`
      );
  };
  material.needsUpdate = true;
}

// ============================================================================
// 4. SHADOW-AWARE VOLUMETRIC LIGHT SHAFTS (LA VIADUCT, MAKO VENTS, MOJAVE BLADES, TUNNEL)
// ============================================================================
const VOL_SHAFT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vBeamPhase;

  attribute float aPhase;

  void main() {
    vUv = uv;
    vBeamPhase = aPhase;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const VOL_SHAFT_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uAudioBass;
  uniform float uBoostBlend;
  uniform float uBladeShadow;
  uniform float uBladeAngle;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vBeamPhase;

  // Interleaved Gradient Noise (Jimenez 2014) for artifact-free dithered raymarching
  float ign(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }

  float vHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(vHash(i), vHash(i + vec2(1.0, 0.0)), u.x),
      mix(vHash(i + vec2(0.0, 1.0)), vHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = normalize(vWorldNormal);
    // Soft volumetric cylinder Fresnel: brightest through beam core, fades seamlessly at silhouette edges!
    float edgeSoft = pow(abs(dot(N, V)), 1.55);

    // Along-beam attenuation: soft fade at aperture origin (vUv.y=1) and ground spill (vUv.y=0)
    float along = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
    float beamTopGlow = smoothstep(0.15, 0.92, vUv.y);

    // 6-step IGN-jittered raymarch through drifting volumetric mist/steam & shadow-slit occlusion
    float jitter = ign(gl_FragCoord.xy + fract(uTime * 17.3) * 64.0);
    float accum = 0.0;
    for (int i = 0; i < 6; i++) {
      float tStep = (float(i) + jitter) / 6.0;
      vec2 sampleCoord = vec2(
        vUv.x * 4.5 + vBeamPhase * 1.7 + tStep * 0.65 - uTime * 0.08,
        vUv.y * 2.8 - uTime * 0.14 + tStep * 0.55
      );
      float n1 = vNoise(sampleCoord * 1.8);
      float n2 = vNoise(sampleCoord * 3.7 + vec2(4.2, -2.9));
      float wisps = 0.55 + 0.45 * (n1 * 0.65 + n2 * 0.35);

      // Subtle architectural rib / vent crepuscular sub-rays inside each shaft
      float subRay = 0.68 + 0.32 * sin((vUv.x * 18.8495) + vBeamPhase * 2.1 + tStep * 0.8);
      accum += wisps * subRay;
    }
    accum /= 6.0;

    // Mojave Windmill rotating 3-blade shadow occluder strobe cutting across sunlit shafts!
    float bladeOcc = 1.0;
    if (uBladeShadow > 0.5) {
      float bladePhase = uBladeAngle * 3.0 + vBeamPhase * 2.3 + vUv.y * 3.4 + vUv.x * 1.8;
      float bladeSlice = smoothstep(0.58, 0.94, sin(bladePhase));
      bladeOcc = 1.0 - 0.56 * bladeSlice;
    }

    float camDist = length(cameraPosition - vWorldPos);
    float nearFade = smoothstep(6.0, 24.0, camDist);
    float farFade = smoothstep(185.0, 34.0, camDist);
    float groundFade = smoothstep(-0.2, 1.6, vWorldPos.y);

    vec3 col = mix(uColorB, uColorA, beamTopGlow);
    float energy = accum * edgeSoft * along * nearFade * farFade * groundFade * bladeOcc;
    float alpha = energy * uOpacity * (0.94 + uAudioBass * 0.22 + uBoostBlend * 0.12);

    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col * alpha * 1.35, alpha);
  }
`;

export function createVolumetricShaftsSystem({ THREE, scene }) {
  const group = new THREE.Group();
  group.name = 'NightDriveVolumetricShafts';
  scene.add(group);

  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.16 },
    uColorA: { value: new THREE.Color('#ff9652') },
    uColorB: { value: new THREE.Color('#ffd488') },
    uAudioBass: { value: 0 },
    uBoostBlend: { value: 0 },
    uBladeShadow: { value: 0 },
    uBladeAngle: { value: 0 },
  };

  const shaftMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VOL_SHAFT_VERTEX,
    fragmentShader: VOL_SHAFT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });

  // Reusable pool of 12 tapered open-ended volumetric light cylinders (zero allocations on road switch!)
  const MAX_SHAFTS = 12;
  const shafts = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  for (let i = 0; i < MAX_SHAFTS; i++) {
    const geo = new THREE.CylinderGeometry(0.42, 1.0, 1.0, 14, 1, true);
    const vCount = geo.attributes.position.count;
    const phaseArr = new Float32Array(vCount);
    phaseArr.fill(i * 1.37 + 0.5);
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));

    const mesh = new THREE.Mesh(geo, shaftMat);
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    group.add(mesh);
    shafts.push({ mesh, geo, side: i % 2 === 0 ? -1 : 1 });
  }

  let activeCfg = GI_WORLD_CONFIGS[0];
  let activeSpan = 128;
  let bladeAngleAccum = 0;

  function applyRoadMode(modeIdx) {
    activeCfg = GI_WORLD_CONFIGS[modeIdx] || GI_WORLD_CONFIGS[0];
    uniforms.uOpacity.value = activeCfg.shaftOpacity;
    uniforms.uColorA.value.set(activeCfg.shaftColorA);
    uniforms.uColorB.value.set(activeCfg.shaftColorB);
    uniforms.uBladeShadow.value = activeCfg.bladeShadow;

    const count = Math.min(MAX_SHAFTS, activeCfg.shaftCount);
    const spacing = activeCfg.shaftSpacing;
    activeSpan = count * spacing;

    for (let i = 0; i < MAX_SHAFTS; i++) {
      const sh = shafts[i];
      if (i >= count) {
        sh.mesh.visible = false;
        continue;
      }
      sh.mesh.visible = true;
      const side = (modeIdx === 3 || modeIdx === 4) ? (activeCfg.shaftDir[0] < 0 ? 1 : -1) : sh.side;
      const xDir = (modeIdx === 3 || modeIdx === 4) ? activeCfg.shaftDir[0] : -side * Math.abs(activeCfg.shaftDir[0]);
      dirVec.set(xDir, activeCfg.shaftDir[1], activeCfg.shaftDir[2]).normalize();
      // Align cylinder -Y axis with light propagation direction
      quat.setFromUnitVectors(upVec, dirVec.clone().negate());
      sh.mesh.quaternion.copy(quat);

      const len = activeCfg.shaftLength;
      const rad = activeCfg.shaftRadius;
      sh.mesh.scale.set(rad, len, rad);

      const originX = side * activeCfg.shaftOffsetX;
      const originY = activeCfg.shaftAnchorY;
      const zPos = 10 - i * spacing;
      // Offset center halfway along the light beam direction from aperture origin
      sh.mesh.position.set(
        originX + dirVec.x * (len * 0.42),
        originY + dirVec.y * (len * 0.42),
        zPos + dirVec.z * (len * 0.42)
      );
    }
  }

  function update({ dt, elapsed, baseSpeed, boostBlend, metrics }) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    uniforms.uTime.value = elapsed || 0;
    uniforms.uAudioBass.value = metrics?.bass || 0;
    uniforms.uBoostBlend.value = boostBlend || 0;

    if (activeCfg.bladeShadow > 0.5) {
      bladeAngleAccum += ((baseSpeed || 48) * 0.05 + 1.2) * safeDt;
      uniforms.uBladeAngle.value = bladeAngleAccum;
    }

    const wrapZ = 24;
    const count = Math.min(MAX_SHAFTS, activeCfg.shaftCount);
    const dz = (baseSpeed || 48) * safeDt;
    for (let i = 0; i < count; i++) {
      const m = shafts[i].mesh;
      m.position.z += dz;
      if (m.position.z > wrapZ) {
        m.position.z -= activeSpan;
      }
    }
  }

  function dispose() {
    shafts.forEach((s) => s.geo.dispose());
    shaftMat.dispose();
  }

  return {
    group,
    uniforms,
    applyRoadMode,
    update,
    dispose,
  };
}

// ============================================================================
// 5. GPU 1x1 EYE-ADAPTATION AUTO-EXPOSURE + AGX FILMIC NIGHT GRADE SHADER
// ============================================================================
const ADAPT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const ADAPT_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D tScene;
  uniform sampler2D tPrevAdapt;
  uniform float uDt;
  uniform float uTargetKey;
  uniform float uMinExposure;
  uniform float uMaxExposure;
  uniform float uFirstFrame;

  void main() {
    // 7x5 center-weighted metering grid across rendered HDR frame (skips top/bottom HUD strips)
    float logSum = 0.0;
    float weightSum = 0.0;
    for (int iy = 0; iy < 5; iy++) {
      float vy = mix(0.20, 0.80, float(iy) / 4.0);
      for (int ix = 0; ix < 7; ix++) {
        float vx = mix(0.16, 0.84, float(ix) / 6.0);
        vec2 uv = vec2(vx, vy);
        vec3 hdr = max(texture2D(tScene, uv).rgb, vec3(0.0));
        float lum = dot(hdr, vec3(0.2126, 0.7152, 0.0722));
        // Clamp extreme neon/sun spikes in meter so one small lamp never crushes the whole frame
        lum = min(lum, 6.5);
        vec2 d = uv - vec2(0.5, 0.48);
        float w = exp(-dot(d, d) * 3.2);
        logSum += log(max(lum, 0.015)) * w;
        weightSum += w;
      }
    }
    float avgLum = exp(logSum / max(weightSum, 0.001));
    float targetExp = clamp(uTargetKey / max(avgLum, 0.04), uMinExposure, uMaxExposure);

    float prevExp = uFirstFrame > 0.5 ? targetExp : texture2D(tPrevAdapt, vec2(0.5)).r;
    // Asymmetric human eye adaptation: cones adapt faster to brightness, rods adapt gently into darkness
    float tau = targetExp < prevExp ? 0.65 : 1.35;
    float alpha = 1.0 - exp(-max(uDt, 0.001) / tau);
    float adaptedExp = mix(prevExp, targetExp, clamp(alpha, 0.0, 1.0));
    gl_FragColor = vec4(adaptedExp, avgLum, targetExp, 1.0);
  }
`;

// Unified HDR Eye-Adaptation + Troy Sobotka AgX Filmic Tone Mapping + Linear->sRGB + Optics Grade
export const AgXNightGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tAdaptation: { value: null },
    uResolution: { value: null },
    uTime: { value: 0 },
    uExposureMul: { value: 1.0 },
    uAberration: { value: 0.0005 },
    uGrain: { value: 0.014 },
    uVignette: { value: 0.16 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tDiffuse;
    uniform sampler2D tAdaptation;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uExposureMul;
    uniform float uAberration;
    uniform float uGrain;
    uniform float uVignette;

    varying vec2 vUv;

    // Troy Sobotka AgX Filmic Inset / Sigmoid / Outset Tone Mapping (GLSL column-major)
    vec3 agxDefaultContrastApprox(vec3 x) {
      vec3 x2 = x * x;
      vec3 x4 = x2 * x2;
      return + 15.5     * x4 * x2
             - 40.14    * x4 * x
             + 31.96    * x4
             - 6.868    * x2 * x
             + 0.4298   * x2
             + 0.1191   * x
             - 0.00232;
    }

    vec3 agxToneMap(vec3 col) {
      const mat3 agxMat = mat3(
        0.842479062253094,  0.0423282422610123, 0.0423756549057051,
        0.0784335999999992, 0.878468636469772,  0.0784336,
        0.0792237451477643, 0.0791661274605434, 0.879142973793104
      );
      const mat3 agxMatInv = mat3(
         1.19687900512017,   -0.0528968517574562, -0.0529716355144438,
        -0.0980208811401368,  1.15190312990417,   -0.0980434501171241,
        -0.0990297440797205, -0.0989611768448433,  1.15107367264116
      );

      vec3 val = max(col, vec3(0.0));
      val = agxMat * val;
      const float minEv = -12.47393;
      const float maxEv = 4.026069;
      val = clamp(log2(max(val, vec3(1e-6))), minEv, maxEv);
      val = (val - minEv) / (maxEv - minEv);
      val = agxDefaultContrastApprox(val);
      val = agxMatInv * val;

      // AgX Punchy cinema look (outputs directly in display sRGB — preserves obsidian noir blacks & vivid neon highlights!)
      val = pow(max(val, vec3(0.0)), vec3(1.24));
      float luma = dot(val, vec3(0.2126, 0.7152, 0.0722));
      val = mix(vec3(luma), val, 1.22);
      return clamp(val, 0.0, 1.0);
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);

      // Subtle lens chromatic aberration in HDR space before AgX rolloff
      vec2 shift = c * (uAberration * (0.3 + r2 * 3.2));
      float cr = texture2D(tDiffuse, vUv + shift).r;
      float cg = texture2D(tDiffuse, vUv).g;
      float cb = texture2D(tDiffuse, vUv - shift).b;
      vec3 hdr = max(vec3(cr, cg, cb), vec3(0.0));

      // Real-time GPU Eye-Adaptation Auto-Exposure
      float adaptedExp = texture2D(tAdaptation, vec2(0.5)).r;
      float exposure = clamp(adaptedExp, 0.65, 1.55) * uExposureMul;
      hdr *= exposure;

      // AgX Punchy Filmic Highlight Rolloff (outputs display sRGB directly, zero double-gamma!)
      vec3 col = agxToneMap(hdr);

      // Subtle crisp optical vignette
      col *= 1.0 - uVignette * smoothstep(0.28, 1.02, r2 * 1.9);

      // Whisper-fine luminance-weighted 35mm film grain (peaks softly in midtones, clean blacks & highlights)
      float g = hash(vUv * uResolution + fract(uTime * 0.731) * 977.0) - 0.5;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      float midMask = 4.0 * luma * (1.0 - luma);
      col += g * uGrain * (0.24 + 0.76 * midMask);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

// Post-Tonemap Clamped Unsharp Mask Clarity Pass (Afterlight-grade optical crispness, zero ringing!)
export const NightDriveClarityShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: null },
    uSharpness: { value: 0.72 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpness;
    varying vec2 vUv;

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uSharpness > 0.001) {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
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
        c = clamp(c + clamp(detail, -0.16 * c, 0.22 * c), 0.0, 1.0);
      }
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

/**
 * Zero-readback GPU Ping-Pong 1x1 Eye-Adaptation Auto-Exposure Pass.
 * Drop directly into EffectComposer right before gradePass (after bloomPass)!
 */
export function createEyeAdaptationPass({ THREE, Pass, gradePass }) {
  const make1x1 = () => {
    const rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  };

  let rtPrev = make1x1();
  let rtCurr = make1x1();

  const adaptUniforms = {
    tScene: { value: null },
    tPrevAdapt: { value: rtPrev.texture },
    uDt: { value: 0.016 },
    uTargetKey: { value: 0.24 },
    uMinExposure: { value: 0.88 },
    uMaxExposure: { value: 1.24 },
    uFirstFrame: { value: 1.0 },
  };

  const adaptMat = new THREE.ShaderMaterial({
    uniforms: adaptUniforms,
    vertexShader: ADAPT_VERTEX,
    fragmentShader: ADAPT_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });

  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  quadScene.add(new THREE.Mesh(quadGeo, adaptMat));

  gradePass.uniforms.tAdaptation.value = rtCurr.texture;

  class EyeAdaptationPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
      this.dt = 0.016;
      this.firstFrame = true;
    }

    applyRoadMode(modeIdx) {
      const cfg = GI_WORLD_CONFIGS[modeIdx] || GI_WORLD_CONFIGS[0];
      adaptUniforms.uTargetKey.value = cfg.exposureTargetKey;
      adaptUniforms.uMinExposure.value = cfg.exposureMin;
      adaptUniforms.uMaxExposure.value = cfg.exposureMax;
    }

    setDelta(dt) {
      this.dt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
    }

    render(renderer, _writeBuffer, readBuffer) {
      adaptUniforms.tScene.value = readBuffer.texture;
      adaptUniforms.tPrevAdapt.value = rtPrev.texture;
      adaptUniforms.uDt.value = this.dt;
      adaptUniforms.uFirstFrame.value = this.firstFrame ? 1.0 : 0.0;

      const prevTarget = renderer.getRenderTarget();
      renderer.setRenderTarget(rtCurr);
      renderer.render(quadScene, quadCam);
      renderer.setRenderTarget(prevTarget);

      gradePass.uniforms.tAdaptation.value = rtCurr.texture;
      this.firstFrame = false;

      // Ping-pong for next frame
      const tmp = rtPrev;
      rtPrev = rtCurr;
      rtCurr = tmp;
    }

    dispose() {
      rtPrev.dispose();
      rtCurr.dispose();
      quadGeo.dispose();
      adaptMat.dispose();
    }
  }

  return new EyeAdaptationPass();
}

// ============================================================================
// 6. HIGH-FIDELITY PROCEDURAL GEOMETRY MERGE & STRUCTURAL STRUT HELPERS
// ============================================================================
export function mergeSimpleGeometries(THREE, rawGeos) {
  const prepared = [];
  let totalVerts = 0;

  for (let i = 0; i < rawGeos.length; i++) {
    const src = rawGeos[i];
    if (!src) continue;
    const g = src.index ? src.toNonIndexed() : src;
    if (!g.attributes.position) {
      if (g !== src) g.dispose();
      continue;
    }
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    totalVerts += g.attributes.position.count;
    prepared.push({ g, owned: g !== src, src });
  }

  const posOut = new Float32Array(totalVerts * 3);
  const normOut = new Float32Array(totalVerts * 3);
  const uvOut = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (let i = 0; i < prepared.length; i++) {
    const { g, owned, src } = prepared[i];
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const count = pos.count;

    posOut.set(pos.array, offset * 3);
    if (norm) {
      normOut.set(norm.array, offset * 3);
    }
    if (uv && uv.array.length >= count * 2) {
      uvOut.set(uv.array.subarray(0, count * 2), offset * 2);
    }
    offset += count;
    if (owned) g.dispose();
    src.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normOut, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
  merged.computeBoundingSphere();
  return merged;
}

const _strutUp = { x: 0, y: 1, z: 0 };
export function makeStrutGeometry(THREE, x1, y1, z1, x2, y2, z2, rTop, rBot = rTop, radialSegs = 6) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const delta = new THREE.Vector3().subVectors(p2, p1);
  const len = delta.length();
  if (len < 1e-4) return null;
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, radialSegs, 1, false);
  const dir = delta.clone().divideScalar(len);
  const up = new THREE.Vector3(_strutUp.x, _strutUp.y, _strutUp.z);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, dir);
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return geo;
}

