import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  createCelMaterial,
  createHiFiMesh,
  createMetallicCelMaterial,
  mergeStaticGroupMeshes,
  createLightPoolTexture,
  createContactShadowDecal
} from './shared.js?v=20261019g';

// ============================================================================
// 0. BLENDER 4.5 GLB & HIGH-RES WEBP PBR ASSET CACHE (CLASSICS-V2)
// ============================================================================
const _pbrTexLoader = new THREE.TextureLoader();
const _pbrBaseCache = new Map();
const _pbrVariantCache = new Map();
const _pbrPendingPromises = [];
const _glbLoader = new GLTFLoader();
const _glbCache = new Map();

function loadBasePBRTexture(url, isColor) {
  if (_pbrBaseCache.has(url)) return _pbrBaseCache.get(url);
  const entry = { tex: null, loaded: false, clones: [] };
  const promise = new Promise((resolve) => {
    const tex = _pbrTexLoader.load(
      url,
      (loaded) => {
        entry.loaded = true;
        loaded.wrapS = THREE.RepeatWrapping;
        loaded.wrapT = THREE.RepeatWrapping;
        loaded.anisotropy = 8;
        loaded.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        loaded.needsUpdate = true;
        for (let i = 0; i < entry.clones.length; i++) {
          const c = entry.clones[i];
          c.source = loaded.source;
          c.needsUpdate = true;
        }
        resolve(loaded);
      },
      undefined,
      (err) => {
        console.warn('[kronos] failed to load PBR texture:', url, err);
        resolve(null);
      }
    );
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    entry.tex = tex;
  });
  _pbrPendingPromises.push(promise);
  _pbrBaseCache.set(url, entry);
  return entry;
}

function getPBRTextureVariant(url, isColor, repeatX = 1, repeatY = 1, flipY = true) {
  const key = `${url}|${repeatX.toFixed(3)}|${repeatY.toFixed(3)}|${flipY ? 1 : 0}`;
  if (_pbrVariantCache.has(key)) return _pbrVariantCache.get(key);
  const base = loadBasePBRTexture(url, isColor);
  const t = base.tex.clone();
  t.source = base.tex.source;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.flipY = flipY;
  t.anisotropy = 8;
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  if (!base.loaded) base.clones.push(t);
  _pbrVariantCache.set(key, t);
  return t;
}

export function getKronosPBRSet(kind = 'concrete', repeatX = 1, repeatY = 1, flipY = true) {
  const baseName = kind === 'metal' ? 'kronos_brushed_metal' : 'kronos_club_concrete';
  const root = './assets/classics-v2/tex/';
  return {
    map: getPBRTextureVariant(`${root}${baseName}.webp`, true, repeatX, repeatY, flipY),
    normalMap: getPBRTextureVariant(`${root}${baseName}-n.webp`, false, repeatX, repeatY, flipY),
    roughnessMap: getPBRTextureVariant(`${root}${baseName}-r.webp`, false, repeatX, repeatY, flipY)
  };
}

const _pbrMaterialCache = new Map();

export function createClubConcreteMaterial(options = {}) {
  const rx = options.repeatX ?? 2;
  const ry = options.repeatY ?? 2;
  const color = options.color ?? 0x626874;
  const roughness = options.roughness ?? 0.86;
  const metalness = options.metalness ?? 0.06;
  const normalScaleVal = options.normalScale ?? 0.72;
  const envMapIntensity = options.envMapIntensity ?? 1.05;
  const emissive = options.emissive ?? 0x000000;
  const side = options.side ?? THREE.FrontSide;
  const cacheKey = `conc|${color}|${rx}|${ry}|${roughness}|${metalness}|${normalScaleVal}|${envMapIntensity}|${emissive}|${side}|${options.aoMap ? options.aoMap.uuid : 0}|${options.lightMap ? options.lightMap.uuid : 0}`;
  if (!options.unique && _pbrMaterialCache.has(cacheKey)) {
    return _pbrMaterialCache.get(cacheKey);
  }
  const maps = getKronosPBRSet('concrete', rx, ry, true);
  const mat = new THREE.MeshStandardMaterial({
    color,
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(normalScaleVal, normalScaleVal),
    roughnessMap: maps.roughnessMap,
    roughness,
    metalness,
    envMapIntensity,
    emissive,
    emissiveIntensity: options.emissiveIntensity ?? 1.0,
    side,
    ...(options.aoMap ? { aoMap: options.aoMap, aoMapIntensity: options.aoMapIntensity ?? 0.65 } : {}),
    ...(options.lightMap ? { lightMap: options.lightMap, lightMapIntensity: options.lightMapIntensity ?? 0.45 } : {})
  });
  if (!options.unique) _pbrMaterialCache.set(cacheKey, mat);
  return mat;
}

export function createBrushedMetalMaterial(options = {}) {
  const rx = options.repeatX ?? 2;
  const ry = options.repeatY ?? 2;
  const color = options.color ?? 0x7c8698;
  const roughness = options.roughness ?? 0.44;
  const metalness = options.metalness ?? 0.86;
  const normalScaleVal = options.normalScale ?? 0.55;
  const envMapIntensity = options.envMapIntensity ?? 1.45;
  const emissive = options.emissive ?? 0x000000;
  const side = options.side ?? THREE.FrontSide;
  const useAlbedoMap = options.useAlbedoMap !== false;
  const cacheKey = `met|${color}|${rx}|${ry}|${roughness}|${metalness}|${normalScaleVal}|${envMapIntensity}|${emissive}|${side}|${useAlbedoMap ? 1 : 0}`;
  if (!options.unique && _pbrMaterialCache.has(cacheKey)) {
    return _pbrMaterialCache.get(cacheKey);
  }
  const maps = getKronosPBRSet('metal', rx, ry, true);
  const mat = new THREE.MeshStandardMaterial({
    color,
    ...(useAlbedoMap ? { map: maps.map } : {}),
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(normalScaleVal, normalScaleVal),
    roughnessMap: maps.roughnessMap,
    roughness,
    metalness,
    envMapIntensity,
    emissive,
    emissiveIntensity: options.emissiveIntensity ?? 1.0,
    side
  });
  if (!options.unique) _pbrMaterialCache.set(cacheKey, mat);
  return mat;
}

export function loadKronosGLB(url) {
  if (_glbCache.has(url)) return _glbCache.get(url);
  const p = new Promise((resolve, reject) => {
    _glbLoader.load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      (err) => reject(err)
    );
  });
  _pbrPendingPromises.push(p.catch(() => null));
  _glbCache.set(url, p);
  return p;
}

export function whenKronosV2AssetsReady() {
  return Promise.all(_pbrPendingPromises);
}

// Shared volumetric beam shader for PA Truss Tower moving-head spotlights
const TRUSS_BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const TRUSS_BEAM_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uBeatPulse;
  uniform float uFever;
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  void main() {
    float axial = clamp(vUv.y, 0.0, 1.0);
    float lensSoft = smoothstep(1.0, 0.92, axial);
    float tipFade = smoothstep(0.0, 0.40, axial);
    float falloff = pow(axial, 1.05) * tipFade * lensSoft;
    float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float edgeSoft = pow(clamp(ndotv, 0.0, 1.0), 1.95);
    float coreHot = pow(clamp(ndotv, 0.0, 1.0), 5.0) * 0.45;
    float groundFade = smoothstep(0.05, 0.85, vWorldPos.y);
    float shimmer = 0.88 + 0.12 * sin(vUv.x * 18.8495 + uTime * 1.4 + uPhase);
    vec3 col = mix(uColor, vec3(1.0, 0.96, 0.86), clamp(coreHot * 0.45, 0.0, 0.45));
    float alpha = (edgeSoft + coreHot) * falloff * groundFade * shimmer * uIntensity * (0.78 + 0.52 * uBeatPulse + 0.48 * uFever);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.34));
  }
`;

let _trussBeamGeo = null;
function getTrussBeamGeo() {
  if (!_trussBeamGeo) {
    const len = 8.4;
    _trussBeamGeo = new THREE.CylinderGeometry(0.085, 0.96, len, 18, 1, true);
    _trussBeamGeo.rotateX(-Math.PI / 2);
    _trussBeamGeo.translate(0, 0, len * 0.5);
  }
  return _trussBeamGeo;
}

/**
 * Instantiates a Blender 4.5 sculpted `kronos_truss_speaker_tower.glb` with
 * brushed-metal PBR binding (flipY=false), beat-pulsing top moving-head lenses,
 * neon cyan sub accent, and sweeping volumetric club light cones.
 */
export function createKronosTrussTowerInstance(options = {}) {
  const {
    name = 'kronos_truss_tower',
    position = [0, 0, 0],
    rotationY = 0,
    scale = 1.0,
    beamColorHex = 0x24e5ff,
    phaseOffset = 0,
    beamIntensity = 0.17,
    castShadow = false
  } = options;

  const group = new THREE.Group();
  group.name = name;
  group.position.set(position[0], position[1], position[2]);
  group.rotation.y = rotationY;
  group.scale.setScalar(scale);

  const lensMaterials = [];
  const cyanMaterials = [];
  const coneMeshes = [];
  const beamPivots = [];
  const beamBaseColor = new THREE.Color(beamColorHex);
  const scratchCol = new THREE.Color();
  const goldAccent = new THREE.Color(0xffcf40);

  // Create 3 moving-head volumetric club beam cones anchored to the top 3 fixtures of the GLB (y=7.41, z=0.78)
  const fixtureXs = [-0.54, 0.0, 0.54];
  const beamGeo = getTrussBeamGeo();
  fixtureXs.forEach((fx, idx) => {
    const pivot = new THREE.Group();
    pivot.name = `${name}_beam_pivot_${idx}`;
    pivot.rotation.order = 'YXZ';
    pivot.position.set(fx, 7.38, 0.80);
    const basePitch = 0.62 + (idx === 1 ? 0.08 : 0.0);
    const baseYaw = -fx * 0.18;
    pivot.rotation.set(basePitch, baseYaw, 0);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: beamBaseColor.clone() },
        uIntensity: { value: beamIntensity },
        uBeatPulse: { value: 0.0 },
        uFever: { value: 0.0 },
        uTime: { value: 0.0 },
        uPhase: { value: phaseOffset + idx * 1.1 }
      },
      vertexShader: TRUSS_BEAM_VERT,
      fragmentShader: TRUSS_BEAM_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      toneMapped: false
    });
    const cone = new THREE.Mesh(beamGeo, mat);
    cone.name = `${name}_volumetric_beam_${idx}`;
    cone.layers.set(1);
    cone.frustumCulled = false;
    pivot.add(cone);
    group.add(pivot);
    beamPivots.push({ pivot, mat, basePitch, baseYaw, idx });
  });

  // Subtle grounded contact shadow beneath truss base plate
  const towerShadow = createContactShadowDecal(2.35, 2.05, 0.62);
  towerShadow.position.set(0, 0.008, 0.05);
  towerShadow.layers.set(1);
  group.add(towerShadow);

  const glbMetalMaps = getKronosPBRSet('metal', 2, 2, false);
  const readyPromise = loadKronosGLB('./assets/classics-v2/models/kronos_truss_speaker_tower.glb')
    .then((gltf) => {
      const clone = gltf.scene.clone(true);
      clone.name = `${name}_glb`;
      clone.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = castShadow;
        node.receiveShadow = true;
        const origMats = Array.isArray(node.material) ? node.material : [node.material];
        const newMats = origMats.map((m) => {
          if (!m) return m;
          const mat = m.clone();
          const mn = (mat.name || '').toLowerCase();
          if (mn === 'truss_aluminum') {
            mat.color.setHex(0xcfd8e6);
            mat.metalness = 0.92;
            mat.roughness = 0.34;
            mat.normalMap = glbMetalMaps.normalMap;
            mat.normalScale = new THREE.Vector2(0.40, 0.40);
            mat.roughnessMap = glbMetalMaps.roughnessMap;
            mat.envMapIntensity = 1.65;
          } else if (mn === 'booth_dark_steel') {
            mat.color.setHex(0x464f60);
            mat.map = glbMetalMaps.map;
            mat.normalMap = glbMetalMaps.normalMap;
            mat.normalScale = new THREE.Vector2(0.55, 0.55);
            mat.roughnessMap = glbMetalMaps.roughnessMap;
            mat.metalness = 0.84;
            mat.roughness = 0.48;
            mat.envMapIntensity = 1.45;
          } else if (mn === 'speaker_cabinet') {
            mat.color.setHex(0x282d38);
            mat.map = glbMetalMaps.map;
            mat.normalMap = glbMetalMaps.normalMap;
            mat.normalScale = new THREE.Vector2(0.35, 0.35);
            mat.roughnessMap = glbMetalMaps.roughnessMap;
            mat.metalness = 0.24;
            mat.roughness = 0.78;
            mat.envMapIntensity = 0.95;
          } else if (mn === 'speaker_cone') {
            mat.color.setHex(0x3a404f);
            mat.metalness = 0.20;
            mat.roughness = 0.56;
            mat.envMapIntensity = 1.05;
            coneMeshes.push(node);
          } else if (mn === 'light_lens') {
            mat.color.copy(beamBaseColor);
            mat.emissive.copy(beamBaseColor);
            mat.emissiveIntensity = 1.55;
            mat.roughness = 0.08;
            mat.metalness = 0.05;
            lensMaterials.push(mat);
          } else if (mn === 'booth_neon_cyan') {
            mat.color.setHex(0x2cebff);
            mat.emissive.setHex(0x18e0ff);
            mat.emissiveIntensity = 1.35;
            mat.roughness = 0.16;
            mat.metalness = 0.10;
            cyanMaterials.push(mat);
          }
          mat.needsUpdate = true;
          return mat;
        });
        node.material = Array.isArray(node.material) ? newMats : newMats[0];
      });
      group.add(clone);
      return clone;
    })
    .catch((err) => {
      console.warn('[kronos] failed to load truss speaker tower GLB:', err);
      return null;
    });

  function update(elapsed = 0, beatPulse = 0, bass = 0, strobeColorA = null, strobeColorB = null, strobeIntensity = 1.0, feverRatio = 0, reducedMotion = false) {
    const bp = Math.max(0, Math.min(1.5, beatPulse || 0));
    const fever = Math.max(0, Math.min(1.0, feverRatio || 0));
    const strobe = Math.max(0.4, Math.min(1.8, strobeIntensity || 1.0));

    scratchCol.copy(beamBaseColor);
    const targetStrobe = ((Math.round(phaseOffset) & 1) === 0) ? strobeColorB : strobeColorA;
    if (targetStrobe && targetStrobe.isColor) {
      scratchCol.lerp(targetStrobe, 0.42);
    }
    if (fever > 0.01) {
      scratchCol.lerp(goldAccent, fever * 0.35);
    }

    const lensIntensity = (1.35 + bp * 1.05 + fever * 0.55) * Math.min(1.25, strobe);
    for (let i = 0; i < lensMaterials.length; i++) {
      lensMaterials[i].emissive.copy(scratchCol);
      lensMaterials[i].color.copy(scratchCol);
      lensMaterials[i].emissiveIntensity = lensIntensity;
    }

    const cyanIntensity = (1.15 + bp * 0.85 + (bass || 0) * 0.45 + fever * 0.45);
    for (let i = 0; i < cyanMaterials.length; i++) {
      cyanMaterials[i].emissiveIntensity = cyanIntensity;
    }

    const sweepSpeed = reducedMotion ? 0.0 : (0.65 + fever * 0.55);
    for (let i = 0; i < beamPivots.length; i++) {
      const b = beamPivots[i];
      const yawOsc = reducedMotion ? 0 : Math.sin(elapsed * sweepSpeed + phaseOffset + b.idx * 0.9) * 0.24;
      const pitchOsc = reducedMotion ? 0 : Math.cos(elapsed * sweepSpeed * 0.7 + phaseOffset + b.idx * 1.3) * 0.09;
      b.pivot.rotation.y = b.baseYaw + yawOsc;
      b.pivot.rotation.x = b.basePitch + pitchOsc - (reducedMotion ? 0 : bp * 0.03);
      b.mat.uniforms.uColor.value.copy(scratchCol);
      b.mat.uniforms.uBeatPulse.value = reducedMotion ? bp * 0.25 : bp;
      b.mat.uniforms.uFever.value = fever;
      b.mat.uniforms.uTime.value = elapsed;
      b.mat.uniforms.uIntensity.value = beamIntensity * (0.85 + 0.15 * strobe);
    }
  }

  return { group, update, readyPromise };
}

// ============================================================================
// 4. BOOMBOX SOUND-SYSTEM STAGE (BLENDER 4.5 DJ BOOTH & FESTIVAL PA RIG)
// ============================================================================
let _marqueeTex = null;
function createMarqueeTexture() {
  if (_marqueeTex) return _marqueeTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#06040c';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#ff3898';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 1004, 236);

  ctx.strokeStyle = '#24e5ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 976, 208);

  ctx.font = '900 122px "Chakra Petch", Impact, sans-serif';
  ctx.textBaseline = 'middle';

  ctx.shadowColor = '#24e5ff';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#52f2ff';
  ctx.fillText('KRONOS', 64, 132);

  ctx.shadowColor = '#ff2a85';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#ff4da6';
  ctx.fillText('BEATS', 575, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _marqueeTex = tex;
  return tex;
}

let _truckSubBannerTex = null;
function createTruckSubBannerTexture() {
  if (_truckSubBannerTex) return _truckSubBannerTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#18142c';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.strokeStyle = '#382e5c';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 1016, 120);

  ctx.fillStyle = '#e02828';
  ctx.beginPath();
  ctx.arc(58, 64, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc(58, 64, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '800 38px "Chakra Petch", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d8f0ff';
  ctx.fillText('BOOMBOX SOUND-SYSTEM TRUCK', 112, 66);

  ctx.fillStyle = '#ff9838';
  ctx.fillText('LEVEL 3', 825, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _truckSubBannerTex = tex;
  return tex;
}


let _brassInteriorTex = null;
function createBrassInteriorTexture() {
  if (_brassInteriorTex) return _brassInteriorTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#381e08');
  grad.addColorStop(0.45, '#9e6818');
  grad.addColorStop(0.80, '#e8b438');
  grad.addColorStop(1.0, '#fff088');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _brassInteriorTex = tex;
  return tex;
}

// ============================================================================
// PROCEDURAL CANVAS TEXTURES & HARDWARE GENERATORS (100% CLIENT-SIDE STATIC)
// ============================================================================

let _brickWarehouseTex = null;
export function createBrickWarehouseTexture() {
  if (_brickWarehouseTex) return _brickWarehouseTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Deep mortar base
  ctx.fillStyle = '#221f28';
  ctx.fillRect(0, 0, 1024, 1024);

  const brickW = 60;
  const brickH = 26;
  const seam = 4;
  const rows = Math.ceil(1024 / (brickH + seam));
  const cols = Math.ceil(1024 / (brickW + seam)) + 2;

  const brickTones = [
    '#963929', '#7e2d1f', '#aa4734', '#8b3222', '#b54e38',
    '#913626', '#6e2418', '#a1412e', '#842f1f', '#ba543d'
  ];

  for (let r = 0; r < rows; r++) {
    const y = r * (brickH + seam);
    const xOffset = (r % 2 === 0) ? 0 : -(brickW + seam) / 2;
    for (let col = -1; col < cols; col++) {
      const x = col * (brickW + seam) + xOffset;
      const toneIdx = Math.floor(Math.sin(r * 12.9898 + col * 78.233) * 43758.5453) % brickTones.length;
      const baseTone = brickTones[Math.abs(toneIdx)];
      ctx.fillStyle = baseTone;
      ctx.fillRect(x, y, brickW, brickH);

      // Subtle soot / wear stippling on brick face
      ctx.fillStyle = 'rgba(20, 16, 26, 0.22)';
      ctx.fillRect(x, y + brickH - 4, brickW, 4);
      ctx.fillStyle = 'rgba(255, 200, 180, 0.14)';
      ctx.fillRect(x, y, brickW, 3);

      // Graphic-novel comic ink cross-hatching in bottom-right shadow corner
      ctx.strokeStyle = 'rgba(12, 8, 18, 0.45)';
      ctx.lineWidth = 1.2;
      for (let h = 0; h < 4; h++) {
        ctx.beginPath();
        ctx.moveTo(x + brickW - 14 + h * 3, y + brickH);
        ctx.lineTo(x + brickW, y + brickH - 14 + h * 3);
        ctx.stroke();
      }
    }
  }

  // Weathering streaks & grime washes
  for (let s = 0; s < 14; s++) {
    const sx = Math.random() * 1024;
    const sw = 20 + Math.random() * 80;
    const grad = ctx.createLinearGradient(sx, 0, sx, 1024);
    grad.addColorStop(0, 'rgba(15, 12, 22, 0.40)');
    grad.addColorStop(0.3 + Math.random() * 0.4, 'rgba(25, 20, 32, 0.18)');
    grad.addColorStop(1, 'rgba(15, 12, 22, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, 0, sw, 1024);
  }

  _brickWarehouseTex = new THREE.CanvasTexture(c);
  _brickWarehouseTex.wrapS = THREE.RepeatWrapping;
  _brickWarehouseTex.wrapT = THREE.RepeatWrapping;
  _brickWarehouseTex.repeat.set(4, 3);
  _brickWarehouseTex.colorSpace = THREE.SRGBColorSpace;
  _brickWarehouseTex.anisotropy = 4;
  return _brickWarehouseTex;
}

let _brickWarehouseBumpTex = null;
export function createBrickWarehouseBumpMap() {
  if (_brickWarehouseBumpTex) return _brickWarehouseBumpTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Deep recessed mortar baseline (#202020)
  ctx.fillStyle = '#202020';
  ctx.fillRect(0, 0, 1024, 1024);

  const brickW = 60;
  const brickH = 26;
  const seam = 4;
  const rows = Math.ceil(1024 / (brickH + seam));
  const cols = Math.ceil(1024 / (brickW + seam)) + 2;

  for (let r = 0; r < rows; r++) {
    const y = r * (brickH + seam);
    const xOffset = (r % 2 === 0) ? 0 : -(brickW + seam) / 2;
    for (let col = -1; col < cols; col++) {
      const x = col * (brickW + seam) + xOffset;
      const bH = 190 + Math.floor(Math.sin(r * 31.4 + col * 17.8) * 30);
      ctx.fillStyle = `rgb(${bH}, ${bH}, ${bH})`;
      ctx.fillRect(x + 1, y + 1, brickW - 2, brickH - 2);

      // Top bevel highlight (raised)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 1, y + 1, brickW - 2, 2);

      // Bottom bevel shadow (depressed)
      ctx.fillStyle = '#454545';
      ctx.fillRect(x + 1, y + brickH - 3, brickW - 2, 2);

      // Comic hatch groove incisions
      ctx.strokeStyle = '#383838';
      ctx.lineWidth = 1.5;
      for (let h = 0; h < 3; h++) {
        ctx.beginPath();
        ctx.moveTo(x + brickW - 12 + h * 3, y + brickH - 1);
        ctx.lineTo(x + brickW - 1, y + brickH - 12 + h * 3);
        ctx.stroke();
      }
    }
  }

  _brickWarehouseBumpTex = new THREE.CanvasTexture(c);
  _brickWarehouseBumpTex.wrapS = THREE.RepeatWrapping;
  _brickWarehouseBumpTex.wrapT = THREE.RepeatWrapping;
  _brickWarehouseBumpTex.repeat.set(4, 3);
  _brickWarehouseBumpTex.anisotropy = 4;
  return _brickWarehouseBumpTex;
}

let _loftWindowTex = null;
export function createIndustrialLoftWindowTexture() {
  if (_loftWindowTex) return _loftWindowTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Outer dark iron frame
  ctx.fillStyle = '#141620';
  ctx.fillRect(0, 0, 1024, 1024);

  // Intense warm golden incandescent interior glow
  const grad = ctx.createRadialGradient(512, 440, 60, 512, 512, 560);
  grad.addColorStop(0.0, '#fff4b8');
  grad.addColorStop(0.35, '#ffbe42');
  grad.addColorStop(0.75, '#ea7818');
  grad.addColorStop(1.0, '#8c3508');

  // 4 columns x 5 rows of industrial glass panes
  const cols = 4;
  const rows = 5;
  const margin = 28;
  const mullion = 18;
  const paneW = (1024 - margin * 2 - (cols - 1) * mullion) / cols;
  const paneH = (1024 - margin * 2 - (rows - 1) * mullion) / rows;

  for (let r = 0; r < rows; r++) {
    for (let cl = 0; cl < cols; cl++) {
      const px = margin + cl * (paneW + mullion);
      const py = margin + r * (paneH + mullion);
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, paneW, paneH);

      // Dirty glass corner grime & soot washes
      ctx.fillStyle = 'rgba(25, 18, 12, 0.45)';
      ctx.fillRect(px, py + paneH - 16, paneW, 16);
      ctx.fillRect(px, py, 14, paneH);

      // Glass specular reflection highlights
      ctx.fillStyle = 'rgba(255, 255, 255, 0.40)';
      ctx.fillRect(px + 6, py + 6, paneW - 12, 10);
      ctx.fillRect(px + 6, py + 6, 10, paneH - 12);

      // Diagonal comic reflection glint
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(px + 12, py + paneH - 12);
      ctx.lineTo(px + paneW - 12, py + 12);
      ctx.stroke();

      // Inked perimeter around pane
      ctx.strokeStyle = '#0e1018';
      ctx.lineWidth = 4;
      ctx.strokeRect(px + 2, py + 2, paneW - 4, paneH - 4);
    }
  }

  _loftWindowTex = new THREE.CanvasTexture(c);
  _loftWindowTex.colorSpace = THREE.SRGBColorSpace;
  _loftWindowTex.anisotropy = 4;
  return _loftWindowTex;
}

let _loftWindowBumpTex = null;
export function createIndustrialLoftWindowBumpMap() {
  if (_loftWindowBumpTex) return _loftWindowBumpTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Prominently raised iron frame baseline (#e8e8e8)
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, 1024, 1024);

  const cols = 4;
  const rows = 5;
  const margin = 28;
  const mullion = 18;
  const paneW = (1024 - margin * 2 - (cols - 1) * mullion) / cols;
  const paneH = (1024 - margin * 2 - (rows - 1) * mullion) / rows;

  for (let r = 0; r < rows; r++) {
    for (let cl = 0; cl < cols; cl++) {
      const px = margin + cl * (paneW + mullion);
      const py = margin + r * (paneH + mullion);
      // Recessed glass pane
      ctx.fillStyle = '#222222';
      ctx.fillRect(px, py, paneW, paneH);

      // Glass bevel near frame
      ctx.fillStyle = '#383838';
      ctx.fillRect(px + 4, py + 4, paneW - 8, paneH - 8);
    }
  }

  _loftWindowBumpTex = new THREE.CanvasTexture(c);
  _loftWindowBumpTex.anisotropy = 4;
  return _loftWindowBumpTex;
}

let _corrugatedShutterTex = null;
export function createCorrugatedShutterTexture() {
  if (_corrugatedShutterTex) return _corrugatedShutterTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#3a4150';
  ctx.fillRect(0, 0, 1024, 1024);

  const slatH = 24;
  const numSlats = Math.ceil(1024 / slatH);

  for (let s = 0; s < numSlats; s++) {
    const y = s * slatH;
    const grad = ctx.createLinearGradient(0, y, 0, y + slatH);
    grad.addColorStop(0.0, '#141720'); // deep inter-slat seam
    grad.addColorStop(0.18, '#2d3444');
    grad.addColorStop(0.48, '#76829c'); // metallic highlight ridge
    grad.addColorStop(0.78, '#444d60');
    grad.addColorStop(1.0, '#1e222c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 1024, slatH);

    // Weathering rust / dirt wash
    if (s % 4 === 0) {
      ctx.fillStyle = 'rgba(130, 65, 30, 0.15)';
      ctx.fillRect(0, y + 2, 1024, slatH - 4);
    }
  }

  _corrugatedShutterTex = new THREE.CanvasTexture(c);
  _corrugatedShutterTex.colorSpace = THREE.SRGBColorSpace;
  _corrugatedShutterTex.anisotropy = 4;
  return _corrugatedShutterTex;
}

let _corrugatedShutterBumpTex = null;
export function createCorrugatedShutterBumpMap() {
  if (_corrugatedShutterBumpTex) return _corrugatedShutterBumpTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  const slatH = 24;
  const numSlats = Math.ceil(1024 / slatH);

  for (let s = 0; s < numSlats; s++) {
    const y = s * slatH;
    const grad = ctx.createLinearGradient(0, y, 0, y + slatH);
    grad.addColorStop(0.0, '#1c1c1c'); // recessed groove seam
    grad.addColorStop(0.50, '#e8e8e8'); // raised convex peak
    grad.addColorStop(1.0, '#1c1c1c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 1024, slatH);
  }

  _corrugatedShutterBumpTex = new THREE.CanvasTexture(c);
  _corrugatedShutterBumpTex.anisotropy = 4;
  return _corrugatedShutterBumpTex;
}

let _streetArtMuralTex = null;
export function createStreetArtMuralTexture() {
  if (_streetArtMuralTex) return _streetArtMuralTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.clearRect(0, 0, 1024, 512);

  ctx.save();
  ctx.translate(480, 240);
  ctx.rotate(-0.06);

  // Background aerosol spray cloud
  const cloudGrad = ctx.createRadialGradient(0, 0, 50, 0, 0, 380);
  cloudGrad.addColorStop(0.0, 'rgba(0, 240, 255, 0.45)');
  cloudGrad.addColorStop(0.4, 'rgba(255, 42, 133, 0.35)');
  cloudGrad.addColorStop(0.8, 'rgba(255, 220, 0, 0.20)');
  cloudGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = cloudGrad;
  ctx.fillRect(-450, -220, 900, 440);

  // 1. Deep 3D drop-shadow
  ctx.font = '900 130px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0a0814';
  for (let d = 16; d >= 6; d--) {
    ctx.fillText('REVENGE', d, d + 12);
  }

  // 2. Midnight purple bold outline
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#181035';
  ctx.strokeText('REVENGE', 0, 0);

  // 3. Vibrant wildstyle spray gradient
  const sprayGrad = ctx.createLinearGradient(-350, -70, 350, 70);
  sprayGrad.addColorStop(0.0, '#00f0ff');  // electric cyan
  sprayGrad.addColorStop(0.25, '#2ef064'); // neon lime
  sprayGrad.addColorStop(0.50, '#ffea00'); // vivid yellow
  sprayGrad.addColorStop(0.75, '#ff6b00'); // intense orange
  sprayGrad.addColorStop(1.0, '#ff2a85');  // hot magenta
  ctx.fillStyle = sprayGrad;
  ctx.fillText('REVENGE', 0, 0);

  // 4. White spray top ridges & shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '900 124px Impact, sans-serif';
  ctx.fillText('REVENGE', -3, -4);

  // 5. Spray drips & paint splatters
  ctx.fillStyle = '#00f0ff';
  const dripXs = [-280, -180, -40, 110, 220, 310];
  dripXs.forEach((dx) => {
    ctx.beginPath();
    ctx.arc(dx, 45, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(dx - 3, 45, 6, 25 + (Math.abs(dx * 13) % 40));
    ctx.beginPath();
    ctx.arc(dx, 70 + (Math.abs(dx * 13) % 40), 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Urban tag secondary texts: "KRONOS" & "BEAT" & stars
  ctx.font = '900 46px cursive, sans-serif';
  ctx.fillStyle = '#ffea00';
  ctx.fillText('★ KRONOS ★', 120, -95);
  ctx.fillStyle = '#00f0ff';
  ctx.fillText('CYPHER', -220, 110);

  ctx.restore();

  _streetArtMuralTex = new THREE.CanvasTexture(c);
  _streetArtMuralTex.colorSpace = THREE.SRGBColorSpace;
  return _streetArtMuralTex;
}

let _honeycombGrilleTex = null;
export function createHoneycombGrilleTexture() {
  if (_honeycombGrilleTex) return _honeycombGrilleTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Dark speaker cavity behind grille
  ctx.fillStyle = '#0a0812';
  ctx.fillRect(0, 0, 1024, 1024);

  const hexR = 14;
  const dx = hexR * Math.sqrt(3);
  const dy = hexR * 1.5;
  const cols = Math.ceil(1024 / dx) + 1;
  const rows = Math.ceil(1024 / dy) + 1;

  for (let r = 0; r < rows; r++) {
    const y = r * dy;
    const xOff = (r % 2 === 0) ? 0 : dx / 2;
    for (let cl = 0; cl < cols; cl++) {
      const x = cl * dx + xOff;

      // Outer hexagonal perforated metal cell
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = x + (hexR + 2) * Math.cos(a);
        const py = y + (hexR + 2) * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#323644';
      ctx.fill();

      // Top-edge comic highlight rim
      ctx.strokeStyle = '#6e7a96';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Inner perforated hole (void)
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = x + (hexR - 2.5) * Math.cos(a);
        const py = y + (hexR - 2.5) * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#08060c';
      ctx.fill();
    }
  }

  _honeycombGrilleTex = new THREE.CanvasTexture(c);
  _honeycombGrilleTex.wrapS = THREE.RepeatWrapping;
  _honeycombGrilleTex.wrapT = THREE.RepeatWrapping;
  _honeycombGrilleTex.repeat.set(2, 2);
  _honeycombGrilleTex.colorSpace = THREE.SRGBColorSpace;
  _honeycombGrilleTex.anisotropy = 4;
  return _honeycombGrilleTex;
}

let _honeycombGrilleBumpTex = null;
export function createHoneycombGrilleBumpMap() {
  if (_honeycombGrilleBumpTex) return _honeycombGrilleBumpTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Deep recessed void behind holes
  ctx.fillStyle = '#101010';
  ctx.fillRect(0, 0, 1024, 1024);

  const hexR = 14;
  const dx = hexR * Math.sqrt(3);
  const dy = hexR * 1.5;
  const cols = Math.ceil(1024 / dx) + 1;
  const rows = Math.ceil(1024 / dy) + 1;

  for (let r = 0; r < rows; r++) {
    const y = r * dy;
    const xOff = (r % 2 === 0) ? 0 : dx / 2;
    for (let cl = 0; cl < cols; cl++) {
      const x = cl * dx + xOff;

      // Raised hexagonal perforated metal web plate
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = x + (hexR + 2) * Math.cos(a);
        const py = y + (hexR + 2) * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#e8e8e8';
      ctx.fill();

      // Deep punched center hole
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = x + (hexR - 2.5) * Math.cos(a);
        const py = y + (hexR - 2.5) * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#050505';
      ctx.fill();
    }
  }

  _honeycombGrilleBumpTex = new THREE.CanvasTexture(c);
  _honeycombGrilleBumpTex.wrapS = THREE.RepeatWrapping;
  _honeycombGrilleBumpTex.wrapT = THREE.RepeatWrapping;
  _honeycombGrilleBumpTex.repeat.set(2, 2);
  _honeycombGrilleBumpTex.anisotropy = 4;
  return _honeycombGrilleBumpTex;
}

let _ampGrilleTex = null;
export function createAmpGrilleTexture() {
  if (_ampGrilleTex) return _ampGrilleTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#181716';
  ctx.fillRect(0, 0, 1024, 1024);

  // Woven wheat / black basketweave (upgraded to 1024px)
  const cell = 16;
  for (let y = 0; y < 1024; y += cell) {
    for (let x = 0; x < 1024; x += cell) {
      const isEven = ((x / cell) + (y / cell)) % 2 === 0;
      if (isEven) {
        ctx.fillStyle = '#3e372a';
        ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = '#b89d6e'; // golden wheat highlight thread
        ctx.fillRect(x + 3, y + 3, cell - 6, 3);
      } else {
        ctx.fillStyle = '#1c1b18';
        ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = '#5c4e36';
        ctx.fillRect(x + 3, y + 3, 3, cell - 6);
      }
    }
  }

  _ampGrilleTex = new THREE.CanvasTexture(c);
  _ampGrilleTex.wrapS = THREE.RepeatWrapping;
  _ampGrilleTex.wrapT = THREE.RepeatWrapping;
  _ampGrilleTex.repeat.set(2, 2);
  _ampGrilleTex.colorSpace = THREE.SRGBColorSpace;
  _ampGrilleTex.anisotropy = 4;
  return _ampGrilleTex;
}

let _jerseyBarrierTex = null;
export function createJerseyBarrierTexture() {
  if (_jerseyBarrierTex) return _jerseyBarrierTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Weathered concrete base
  ctx.fillStyle = '#828792';
  ctx.fillRect(0, 0, 1024, 512);

  // Concrete aggregate noise (1,200 specks)
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(50, 55, 65, 0.30)' : 'rgba(215, 220, 230, 0.30)';
    ctx.fillRect(Math.random() * 1024, Math.random() * 512, 3 + Math.random() * 8, 2 + Math.random() * 6);
  }

  // Chipped concrete gouges & hairline fracture cracks
  ctx.strokeStyle = '#32343c';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    let x = Math.random() * 1024;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (Math.random() - 0.5) * 45;
      y += (Math.random() - 0.5) * 35;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Diagonal reflective orange and white hazard stripes
  const stripeW = 96;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 80, 1024, 280); // stripe band along mid-section
  ctx.clip();

  for (let x = -400; x < 1400; x += stripeW * 2) {
    ctx.fillStyle = '#ff6d00'; // vibrant safety orange
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x + stripeW, 512);
    ctx.lineTo(x + stripeW + 320, 0);
    ctx.lineTo(x + 320, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f0f2f5'; // reflective white
    ctx.beginPath();
    ctx.moveTo(x + stripeW, 512);
    ctx.lineTo(x + stripeW * 2, 512);
    ctx.lineTo(x + stripeW * 2 + 320, 0);
    ctx.lineTo(x + stripeW + 320, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Dark asphalt grime at bottom edge
  const grimeGrad = ctx.createLinearGradient(0, 400, 0, 512);
  grimeGrad.addColorStop(0, 'rgba(25, 30, 40, 0.0)');
  grimeGrad.addColorStop(1, 'rgba(20, 24, 32, 0.70)');
  ctx.fillStyle = grimeGrad;
  ctx.fillRect(0, 400, 1024, 112);

  _jerseyBarrierTex = new THREE.CanvasTexture(c);
  _jerseyBarrierTex.colorSpace = THREE.SRGBColorSpace;
  _jerseyBarrierTex.anisotropy = 4;
  return _jerseyBarrierTex;
}

let _jerseyBarrierBumpTex = null;
export function createJerseyBarrierBumpMap() {
  if (_jerseyBarrierBumpTex) return _jerseyBarrierBumpTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Baseline concrete height (#808080)
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 1024, 512);

  // Concrete aggregate tooth
  for (let i = 0; i < 1500; i++) {
    const val = 110 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgb(${val}, ${val}, ${val})`;
    ctx.fillRect(Math.random() * 1024, Math.random() * 512, 3, 3);
  }

  // Chipped corner fractures (deep gouges)
  ctx.strokeStyle = '#282828';
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    let x = Math.random() * 1024;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (Math.random() - 0.5) * 45;
      y += (Math.random() - 0.5) * 35;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Raised reflective vinyl warning stripe band
  ctx.fillStyle = '#b8b8b8';
  ctx.fillRect(0, 80, 1024, 280);

  _jerseyBarrierBumpTex = new THREE.CanvasTexture(c);
  _jerseyBarrierBumpTex.anisotropy = 4;
  return _jerseyBarrierBumpTex;
}

// ----------------------------------------------------------------------------
// NEW PROCEDURAL TEXTURES & PROPS FOR MILESTONE 3
// (APARTMENTS, AMBULANCE, STAGE, ROOF, CHAIN-LINK FENCE, PALLETS & CRATES)
// ----------------------------------------------------------------------------

let _aptBrickTex = null;
export function createApartmentBrickTexture() {
  if (_aptBrickTex) return _aptBrickTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Dark weathered mortar base
  ctx.fillStyle = '#2b2730';
  ctx.fillRect(0, 0, 1024, 1024);

  const brickW = 56;
  const brickH = 24;
  const seam = 4;
  const rows = Math.ceil(1024 / (brickH + seam));
  const cols = Math.ceil(1024 / (brickW + seam)) + 2;

  // Rich urban brownstone / burnt terracotta brick palette
  const brickTones = [
    '#6e2c22', '#5c221a', '#7d3326', '#4f1d16', '#753024',
    '#65271e', '#541f17', '#83392a', '#5f241c', '#722e23'
  ];

  for (let r = 0; r < rows; r++) {
    const y = r * (brickH + seam);
    const xOffset = (r % 2 === 0) ? 0 : -(brickW + seam) / 2;
    for (let col = -1; col < cols; col++) {
      const x = col * (brickW + seam) + xOffset;
      const toneIdx = Math.abs(Math.floor(Math.sin(r * 17.13 + col * 43.17) * 43758.5453)) % brickTones.length;
      ctx.fillStyle = brickTones[toneIdx];
      ctx.fillRect(x, y, brickW, brickH);

      // Bottom shadow bevel on each brick
      ctx.fillStyle = 'rgba(15, 10, 20, 0.28)';
      ctx.fillRect(x, y + brickH - 3, brickW, 3);
      // Top highlight
      ctx.fillStyle = 'rgba(255, 210, 190, 0.10)';
      ctx.fillRect(x, y, brickW, 2);
    }
  }

  // Vertical water / soot grime stains
  for (let s = 0; s < 14; s++) {
    const sx = (s * 73) % 1024;
    const sw = 18 + (s * 31) % 45;
    const grad = ctx.createLinearGradient(sx, 0, sx, 1024);
    grad.addColorStop(0, 'rgba(10, 8, 16, 0.45)');
    grad.addColorStop(0.4, 'rgba(18, 14, 24, 0.20)');
    grad.addColorStop(1, 'rgba(10, 8, 16, 0.02)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, 0, sw, 1024);
  }

  _aptBrickTex = new THREE.CanvasTexture(c);
  _aptBrickTex.wrapS = THREE.RepeatWrapping;
  _aptBrickTex.wrapT = THREE.RepeatWrapping;
  _aptBrickTex.repeat.set(2.5, 4.0);
  _aptBrickTex.colorSpace = THREE.SRGBColorSpace;
  return _aptBrickTex;
}

let _ambulanceSideTex = null;
export function createAmbulanceSideTexture() {
  if (_ambulanceSideTex) return _ambulanceSideTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Hospital White / Cool Slate Base
  ctx.fillStyle = '#e4e8f0';
  ctx.fillRect(0, 0, 1024, 512);

  // Lower Dark Charcoal Chassis Skirt
  ctx.fillStyle = '#222630';
  ctx.fillRect(0, 420, 1024, 92);

  // Fluorescent Safety Orange Chevron Stripe along Beltline
  ctx.fillStyle = '#ff6200';
  ctx.fillRect(0, 220, 1024, 75);

  // Cyan reflective accent pinstripes
  ctx.fillStyle = '#00f0ff';
  ctx.fillRect(0, 208, 1024, 8);
  ctx.fillRect(0, 298, 1024, 8);

  // Bold Typography: "AMBULANCE"
  ctx.font = '900 68px Impact, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText('AMBULANCE', 520, 282);

  // Secondary Markings
  ctx.font = '900 24px monospace, sans-serif';
  ctx.fillStyle = '#181c26';
  ctx.fillText('EMERGENCY SOUND UNIT  •  UNIT 09', 520, 180);

  // Medical Cross / Audio Waveform Emblem
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(80, 80, 110, 110);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 4;
  ctx.strokeRect(80, 80, 110, 110);

  ctx.fillStyle = '#ff2a85';
  ctx.fillRect(123, 95, 24, 80);
  ctx.fillRect(95, 123, 80, 24);

  // Door Shut Lines / Panel Seams
  ctx.strokeStyle = '#12141a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(340, 60); ctx.lineTo(340, 420);
  ctx.moveTo(880, 60); ctx.lineTo(880, 420);
  ctx.stroke();

  // Door Handle
  ctx.fillStyle = '#12141a';
  ctx.fillRect(360, 240, 36, 12);
  ctx.fillStyle = '#d0d8e8';
  ctx.fillRect(362, 242, 32, 8);

  // Side cab window
  ctx.fillStyle = '#182436';
  ctx.fillRect(180, 75, 140, 95);
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 5;
  ctx.strokeRect(180, 75, 140, 95);

  _ambulanceSideTex = new THREE.CanvasTexture(c);
  _ambulanceSideTex.colorSpace = THREE.SRGBColorSpace;
  return _ambulanceSideTex;
}

let _vanGrilleTex = null;
export function createVanGrilleTexture() {
  if (_vanGrilleTex) return _vanGrilleTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0e1014';
  ctx.fillRect(0, 0, 512, 256);

  const numSlats = 8;
  const slatH = 20;
  for (let i = 0; i < numSlats; i++) {
    const y = 30 + i * 25;
    const grad = ctx.createLinearGradient(0, y, 0, y + slatH);
    grad.addColorStop(0, '#788296');
    grad.addColorStop(0.5, '#f0f4fc');
    grad.addColorStop(1, '#424856');
    ctx.fillStyle = grad;
    ctx.fillRect(30, y, 452, slatH);
  }

  ctx.strokeStyle = '#c8d4e6';
  ctx.lineWidth = 12;
  ctx.strokeRect(15, 15, 482, 226);

  ctx.fillStyle = '#f5c211';
  ctx.beginPath();
  ctx.arc(256, 128, 28, 0, Math.PI * 2);
  ctx.fill();

  _vanGrilleTex = new THREE.CanvasTexture(c);
  _vanGrilleTex.colorSpace = THREE.SRGBColorSpace;
  return _vanGrilleTex;
}

let _stageChassisTex = null;
export function createStageChassisTexture() {
  if (_stageChassisTex) return _stageChassisTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1c182c';
  ctx.fillRect(0, 0, 1024, 512);

  // Stamped Vertical Structural Panel Seams
  ctx.strokeStyle = '#0e0c18';
  ctx.lineWidth = 6;
  for (let px = 256; px < 1024; px += 256) {
    ctx.beginPath();
    ctx.moveTo(px, 15);
    ctx.lineTo(px, 395);
    ctx.stroke();
  }

  // Horizontal ribbed trailer skirt
  const slatH = 48;
  for (let y = 20; y < 390; y += slatH) {
    const grad = ctx.createLinearGradient(0, y, 0, y + slatH);
    grad.addColorStop(0, '#0e0c18');
    grad.addColorStop(0.2, '#28233e');
    grad.addColorStop(0.5, '#483f6c');
    grad.addColorStop(0.8, '#26213a');
    grad.addColorStop(1, '#0c0a16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 1024, slatH - 5);

    // Stamped bolt heads / rivets
    for (let rx = 32; rx < 1024; rx += 64) {
      ctx.fillStyle = '#0a0812';
      ctx.beginPath();
      ctx.arc(rx, y + slatH / 2 + 1, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f5c211';
      ctx.beginPath();
      ctx.arc(rx, y + slatH / 2, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(rx - 1, y + slatH / 2 - 1, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Diagonal safety hazard chevrons along bottom edge
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 400, 1024, 112);
  ctx.clip();
  const chevW = 64;
  for (let x = -200; x < 1400; x += chevW * 2) {
    ctx.fillStyle = '#f5c211';
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x + chevW, 512);
    ctx.lineTo(x + chevW + 80, 400);
    ctx.lineTo(x + 80, 400);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#121218';
    ctx.beginPath();
    ctx.moveTo(x + chevW, 512);
    ctx.lineTo(x + chevW * 2, 512);
    ctx.lineTo(x + chevW * 2 + 80, 400);
    ctx.lineTo(x + chevW + 80, 400);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Amber Running Marker Lamps
  for (let mx = 80; mx < 1024; mx += 180) {
    ctx.fillStyle = '#ff9900';
    ctx.beginPath();
    ctx.arc(mx, 395, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx - 2, 393, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  _stageChassisTex = new THREE.CanvasTexture(c);
  _stageChassisTex.colorSpace = THREE.SRGBColorSpace;
  _stageChassisTex.anisotropy = 4;
  return _stageChassisTex;
}

let _stageChassisBumpTex = null;
export function createStageChassisBumpMap() {
  if (_stageChassisBumpTex) return _stageChassisBumpTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Neutral chassis plate baseline
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, 1024, 512);

  // Recessed Stamped Vertical Seams
  ctx.fillStyle = '#181818';
  for (let px = 256; px < 1024; px += 256) {
    ctx.fillRect(px - 3, 15, 6, 380);
  }

  // Ribbed Skirt Slats
  const slatH = 48;
  for (let y = 20; y < 390; y += slatH) {
    const grad = ctx.createLinearGradient(0, y, 0, y + slatH);
    grad.addColorStop(0, '#1c1c1c'); // recessed groove
    grad.addColorStop(0.5, '#c8c8c8'); // raised ridge apex
    grad.addColorStop(1, '#1c1c1c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 1024, slatH - 5);

    // Raised Bolt Head Stud Relief (#ffffff)
    for (let rx = 32; rx < 1024; rx += 64) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(rx, y + slatH / 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Raised Hazard Chevron Band
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 400, 1024, 112);

  _stageChassisBumpTex = new THREE.CanvasTexture(c);
  _stageChassisBumpTex.anisotropy = 4;
  return _stageChassisBumpTex;
}

let _roofGravelTex = null;
export function createRoofGravelTexture() {
  if (_roofGravelTex) return _roofGravelTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#2c2f38';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 800; i++) {
    const tones = ['rgba(70, 75, 88, 0.5)', 'rgba(35, 38, 46, 0.6)', 'rgba(120, 125, 140, 0.35)', 'rgba(18, 20, 24, 0.7)'];
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 5, 3 + Math.random() * 5);
  }

  ctx.strokeStyle = '#181a20';
  ctx.lineWidth = 6;
  for (let x = 120; x < 512; x += 130) {
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x, 512);
    ctx.stroke();
  }

  for (let p = 0; p < 6; p++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const pr = 25 + Math.random() * 40;
    const pGrad = ctx.createRadialGradient(px, py, 5, px, py, pr);
    pGrad.addColorStop(0, 'rgba(15, 18, 24, 0.45)');
    pGrad.addColorStop(1, 'rgba(15, 18, 24, 0.0)');
    ctx.fillStyle = pGrad;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  _roofGravelTex = new THREE.CanvasTexture(c);
  _roofGravelTex.wrapS = THREE.RepeatWrapping;
  _roofGravelTex.wrapT = THREE.RepeatWrapping;
  _roofGravelTex.repeat.set(3, 2);
  _roofGravelTex.colorSpace = THREE.SRGBColorSpace;
  return _roofGravelTex;
}

let _chainLinkTex = null;
export function createChainLinkTexture() {
  if (_chainLinkTex) return _chainLinkTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = '#8a98a8';
  ctx.lineWidth = 2.4;
  const step = 16;
  for (let i = -256; i < 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  _chainLinkTex = new THREE.CanvasTexture(c);
  _chainLinkTex.wrapS = THREE.RepeatWrapping;
  _chainLinkTex.wrapT = THREE.RepeatWrapping;
  _chainLinkTex.colorSpace = THREE.SRGBColorSpace;
  return _chainLinkTex;
}

export function createChainLinkFenceSection(width = 3.2, height = 2.4) {
  const fenceGroup = new THREE.Group();
  const wireTex = createChainLinkTexture();
  const wireTexClone = wireTex.clone();
  wireTexClone.repeat.set(width * 2, height * 2);

  // Galvanized steel posts at left and right
  const postGeo = new THREE.CylinderGeometry(0.045, 0.045, height, 8);
  [-width / 2, width / 2].forEach(px => {
    const post = createHiFiMesh(postGeo, 0x6e7888, 0.02);
    post.position.set(px, height / 2, 0);
    fenceGroup.add(post);
  });

  // Top tension rail pipe
  const topRailGeo = new THREE.CylinderGeometry(0.035, 0.035, width, 8);
  topRailGeo.rotateZ(Math.PI / 2);
  const topRail = createHiFiMesh(topRailGeo, 0x6e7888, 0.02);
  topRail.position.set(0, height, 0);
  fenceGroup.add(topRail);

  // Bottom tension rail pipe
  const botRailGeo = new THREE.CylinderGeometry(0.025, 0.025, width, 8);
  botRailGeo.rotateZ(Math.PI / 2);
  const botRail = createHiFiMesh(botRailGeo, 0x6e7888, 0.02);
  botRail.position.set(0, 0.12, 0);
  fenceGroup.add(botRail);

  // Diamond chain-link wire mesh
  const meshMat = new THREE.MeshBasicMaterial({
    map: wireTexClone,
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide
  });
  const meshPlane = new THREE.Mesh(new THREE.PlaneGeometry(width, height - 0.20), meshMat);
  meshPlane.position.set(0, height / 2 + 0.05, 0);
  fenceGroup.add(meshPlane);

  // Coiled concertina razor wire along top rail
  const numCoils = Math.floor(width / 0.35);
  const coilGeo = new THREE.TorusGeometry(0.22, 0.016, 6, 16);
  for (let c = 0; c <= numCoils; c++) {
    const coil = createHiFiMesh(coilGeo, 0x9aa4b4, 0.02);
    coil.position.set(-width / 2 + c * 0.35 + 0.17, height + 0.20, 0);
    coil.rotation.y = 0.25 * (c % 2 === 0 ? 1 : -1);
    fenceGroup.add(coil);
  }

  return fenceGroup;
}

export function createWoodenPallet(w = 1.2, h = 0.14, d = 1.0) {
  const palletGroup = new THREE.Group();
  const woodCol = 0x785e42;
  // Top deck slats
  for (let s = -d / 2 + 0.06; s <= d / 2 - 0.06; s += 0.16) {
    const slat = createHiFiMesh(new THREE.BoxGeometry(w, 0.022, 0.10), woodCol, 0.015);
    slat.position.set(0, h - 0.011, s);
    palletGroup.add(slat);
  }
  // 3 Stringer runner blocks
  [-w / 2 + 0.06, 0, w / 2 - 0.06].forEach(px => {
    const runner = createHiFiMesh(new THREE.BoxGeometry(0.08, h - 0.044, d), 0x5a4632, 0.015);
    runner.position.set(px, h / 2, 0);
    palletGroup.add(runner);
  });
  // Bottom deck slats
  [-d / 2 + 0.1, 0, d / 2 - 0.1].forEach(pz => {
    const botSlat = createHiFiMesh(new THREE.BoxGeometry(w, 0.022, 0.12), woodCol, 0.015);
    botSlat.position.set(0, 0.011, pz);
    palletGroup.add(botSlat);
  });
  return palletGroup;
}

export function createWoodenCrate(size = 0.85) {
  const crateGroup = new THREE.Group();
  const box = createHiFiMesh(new THREE.BoxGeometry(size, size, size), 0x826648, 0.02);
  box.position.y = size / 2;
  crateGroup.add(box);
  // Cross battens
  const battenGeo = new THREE.BoxGeometry(size * 0.96, 0.035, size * 0.96);
  const batten = createHiFiMesh(battenGeo, 0x624c34, 0.015);
  batten.position.y = size / 2;
  crateGroup.add(batten);
  return crateGroup;
}

let _courtAsphaltTex = null;
export function createHighDetailCourtAsphaltTexture() {
  if (_courtAsphaltTex) return _courtAsphaltTex;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 2048;
  const ctx = c.getContext('2d');

  // 1. Base Dark Slate Asphalt (#1e212b to #222530)
  ctx.fillStyle = '#20232e';
  ctx.fillRect(0, 0, 2048, 2048);

  // 2. High-Frequency Fine Mineral Aggregate Speckling (8,000 tactile specks)
  const speckleTones = [
    'rgba(12, 14, 20, 0.55)',
    'rgba(40, 46, 60, 0.45)',
    'rgba(70, 80, 105, 0.28)',
    'rgba(130, 145, 175, 0.20)',
    'rgba(200, 210, 230, 0.12)'
  ];
  for (let i = 0; i < 8000; i++) {
    ctx.fillStyle = speckleTones[i % speckleTones.length];
    const sz = 1.5 + Math.random() * 3.5;
    ctx.fillRect(
      Math.random() * 2048,
      Math.random() * 2048,
      sz,
      sz
    );
  }

  // 3. Oil / Water Puddle Sheen & Damp Pavement Patches
  const puddleCoords = [
    { x: 820, y: 1200, rx: 180, ry: 90, rot: -0.2 },
    { x: 1280, y: 780, rx: 140, ry: 75, rot: 0.3 },
    { x: 950, y: 880, rx: 90, ry: 50, rot: 0.1 },
    { x: 620, y: 1420, rx: 160, ry: 80, rot: -0.4 }
  ];
  puddleCoords.forEach(({ x, y, rx, ry, rot }) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    const pGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, rx);
    pGrad.addColorStop(0.0, 'rgba(10, 12, 16, 0.65)'); // dark damp asphalt core
    pGrad.addColorStop(0.6, 'rgba(16, 20, 28, 0.35)');
    pGrad.addColorStop(0.85, 'rgba(40, 70, 90, 0.18)'); // subtle petrol rainbow sheen
    pGrad.addColorStop(1.0, 'rgba(10, 12, 16, 0.0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // 4. Broad Asphalt Rubber Tire Skids
  ctx.strokeStyle = 'rgba(10, 12, 18, 0.60)';
  ctx.lineWidth = 46;
  ctx.beginPath();
  ctx.arc(1024, 1024, 420, 0.35, 2.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1024, 1024, 310, 3.1, 5.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1024, 1024, 620, 1.2, 2.8);
  ctx.stroke();

  // 5. Streetball Court Lines & Cypher Ring
  const courtYellow = '#f5c211';
  const courtWhite = '#f4f5f8';

  // A. Yellow Basketball Key Rectangle (centered towards stage)
  ctx.strokeStyle = courtYellow;
  ctx.lineWidth = 14;
  ctx.strokeRect(724, 560, 600, 520);

  // Free-throw line & circle arc
  ctx.beginPath();
  ctx.arc(1024, 1080, 200, 0, Math.PI);
  ctx.stroke();

  // Dashed upper semi-circle of free-throw circle
  ctx.setLineDash([24, 18]);
  ctx.beginPath();
  ctx.arc(1024, 1080, 200, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3-Point Perimeter Arc
  ctx.beginPath();
  ctx.arc(1024, 480, 680, 0.45, Math.PI - 0.45);
  ctx.stroke();

  // B. Circular White Battle Cypher Ring (r = 4.8m in world space, ~460px canvas radius)
  ctx.strokeStyle = courtWhite;
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(1024, 1024, 460, 0, Math.PI * 2);
  ctx.stroke();

  // Eroded Stencil Paint Porous Bite: Stipple asphalt pores through cypher paint markings
  ctx.fillStyle = '#20232e';
  for (let a = 0; a < Math.PI * 2; a += 0.015) {
    if (Math.sin(a * 42) > 0.3) {
      const rOffset = (Math.random() - 0.5) * 16;
      const px = 1024 + (460 + rOffset) * Math.cos(a);
      const py = 1024 + (460 + rOffset) * Math.sin(a);
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
  }

  // Outer yellow boundary square
  ctx.strokeStyle = 'rgba(245, 194, 20, 0.70)';
  ctx.lineWidth = 12;
  ctx.strokeRect(380, 380, 1288, 1288);

  // 6. Authentic Street Graffiti Decals ("DJ KRONOS", "BEATDOWN", "RHYTHM!")
  // Decal 1: "DJ KRONOS"
  ctx.save();
  ctx.translate(680, 940);
  ctx.rotate(-0.16);
  ctx.font = '900 85px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#06050b';
  ctx.fillText('DJ KRONOS', 8, 8);
  const gradKronos = ctx.createLinearGradient(-180, -50, 180, 50);
  gradKronos.addColorStop(0.0, '#00f5ff');
  gradKronos.addColorStop(0.55, '#ff2a8d');
  gradKronos.addColorStop(1.0, '#ffe600');
  ctx.fillStyle = gradKronos;
  ctx.fillText('DJ KRONOS', 0, 0);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.font = '900 80px Impact, sans-serif';
  ctx.fillText('DJ KRONOS', -2, -2);
  ctx.restore();

  // Decal 2: "BEATDOWN"
  ctx.save();
  ctx.translate(1360, 1140);
  ctx.rotate(0.22);
  ctx.font = '900 78px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#07050a';
  ctx.fillText('BEATDOWN', 7, 7);
  const gradBeat = ctx.createLinearGradient(-160, 0, 160, 0);
  gradBeat.addColorStop(0.0, '#ff1744');
  gradBeat.addColorStop(1.0, '#ff9100');
  ctx.fillStyle = gradBeat;
  ctx.fillText('BEATDOWN', 0, 0);
  ctx.fillStyle = 'rgba(255, 23, 68, 0.85)';
  for (let s = 0; s < 14; s++) {
    const rx = (Math.random() - 0.5) * 320;
    const ry = (Math.random() - 0.5) * 90;
    ctx.beginPath();
    ctx.arc(rx, ry, 2 + Math.random() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Decal 3: "RHYTHM!"
  ctx.save();
  ctx.translate(690, 1280);
  ctx.rotate(-0.28);
  ctx.font = '900 72px cursive, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#08070d';
  ctx.fillText('RHYTHM!', 6, 6);
  ctx.fillStyle = '#ffea00';
  ctx.fillText('RHYTHM!', 0, 0);
  ctx.restore();

  // 7. Branching Crevice Cracks (48 branched lines)
  ctx.strokeStyle = '#0e1017';
  for (let i = 0; i < 48; i++) {
    ctx.lineWidth = 2.5 + Math.random() * 2.5;
    ctx.beginPath();
    let x = Math.random() * 2048;
    let y = Math.random() * 2048;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 110;
      y += (Math.random() - 0.5) * 110;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  _courtAsphaltTex = new THREE.CanvasTexture(c);
  _courtAsphaltTex.colorSpace = THREE.SRGBColorSpace;
  _courtAsphaltTex.anisotropy = 4;

  if (typeof window !== 'undefined' && window.floorMesh && window.floorMesh.material) {
    window.floorMesh.material.map = _courtAsphaltTex;
    window.floorMesh.material.bumpMap = createCourtAsphaltBumpMap();
    window.floorMesh.material.bumpScale = 0.04;
    _courtAsphaltTex.anisotropy = 4;
  }

  return _courtAsphaltTex;
}

let _courtAsphaltBumpTex = null;
export function createCourtAsphaltBumpMap() {
  if (_courtAsphaltBumpTex) return _courtAsphaltBumpTex;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 2048;
  const ctx = c.getContext('2d');

  // 1. Base Neutral Mid-Gray (#808080 = 128/255 height)
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 2048, 2048);

  // 2. High-Frequency Mineral Aggregate Speckling (8,000 tactile specks)
  for (let i = 0; i < 8000; i++) {
    const val = 100 + Math.floor(Math.random() * 55); // height 100 to 155
    ctx.fillStyle = `rgb(${val}, ${val}, ${val})`;
    const sz = 1.5 + Math.random() * 3.5;
    ctx.fillRect(Math.random() * 2048, Math.random() * 2048, sz, sz);
  }

  // 3. Raised Court Paint Lines (Height ~175-190 with etched dark boundary bevel ~90)
  function drawRaisedPaintLine(drawFn, lineWidth) {
    ctx.strokeStyle = '#555555';
    ctx.lineWidth = lineWidth + 6;
    drawFn();
    ctx.strokeStyle = '#b8b8b8';
    ctx.lineWidth = lineWidth;
    drawFn();
  }

  // Basketball key rect
  drawRaisedPaintLine(() => {
    ctx.strokeRect(724, 560, 600, 520);
  }, 14);

  // Free-throw circle arc
  drawRaisedPaintLine(() => {
    ctx.beginPath();
    ctx.arc(1024, 1080, 200, 0, Math.PI);
    ctx.stroke();
  }, 14);

  // 3-Point perimeter arc
  drawRaisedPaintLine(() => {
    ctx.beginPath();
    ctx.arc(1024, 480, 680, 0.45, Math.PI - 0.45);
    ctx.stroke();
  }, 14);

  // Circular battle cypher ring (r = 460 at 1024, 1024)
  drawRaisedPaintLine(() => {
    ctx.beginPath();
    ctx.arc(1024, 1024, 460, 0, Math.PI * 2);
    ctx.stroke();
  }, 18);

  // Outer boundary square
  drawRaisedPaintLine(() => {
    ctx.strokeRect(380, 380, 1288, 1288);
  }, 12);

  // 4. Raised Graffiti Text Relief
  ctx.save();
  ctx.translate(680, 940);
  ctx.rotate(-0.16);
  ctx.font = '900 85px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#444444';
  ctx.fillText('DJ KRONOS', 4, 4);
  ctx.fillStyle = '#b0b0b0';
  ctx.fillText('DJ KRONOS', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(1360, 1140);
  ctx.rotate(0.22);
  ctx.font = '900 78px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#444444';
  ctx.fillText('BEATDOWN', 4, 4);
  ctx.fillStyle = '#b0b0b0';
  ctx.fillText('BEATDOWN', 0, 0);
  ctx.restore();

  // 5. Deep Etched Crevice Cracks (Height 25 to 50 = deep fissures)
  ctx.strokeStyle = '#222222';
  for (let i = 0; i < 48; i++) {
    ctx.lineWidth = 2.5 + Math.random() * 2.5;
    ctx.beginPath();
    let x = Math.random() * 2048;
    let y = Math.random() * 2048;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 110;
      y += (Math.random() - 0.5) * 110;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  _courtAsphaltBumpTex = new THREE.CanvasTexture(c);
  _courtAsphaltBumpTex.anisotropy = 4;
  return _courtAsphaltBumpTex;
}

let _lightPoolTex = null;

let _arenaAOTex = null;
export function createBakedArenaAOMapTexture() {
  if (_arenaAOTex) return _arenaAOTex;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 2048;
  const ctx = c.getContext('2d');

  // Base is pure white (1.0 = no ambient occlusion)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 2048, 2048);

  // World center (0, 0) -> (1024, 1024). Floor mesh radius 42m -> 24.38095 px/m.
  const toPxX = (wx) => 1024 + wx * 24.38095;
  const toPxY = (wz) => 1024 + wz * 24.38095;

  // 1. Stage Shadow Footprint (Boombox Truck + Wing Towers) - Aligned 1:1 with soundRigGroup at (2.35, 0, -5.6)
  const stagePxX = toPxX(2.35);
  const stagePxY = toPxY(-5.6);
  const stageGrad = ctx.createRadialGradient(stagePxX, stagePxY, 30, stagePxX, stagePxY, 160);
  stageGrad.addColorStop(0.0, 'rgba(25, 25, 35, 0.85)');
  stageGrad.addColorStop(0.50, 'rgba(40, 40, 55, 0.60)');
  stageGrad.addColorStop(0.85, 'rgba(120, 120, 140, 0.22)');
  stageGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = stageGrad;
  ctx.beginPath();
  ctx.ellipse(stagePxX, stagePxY, 160, 90, -0.22, 0, Math.PI * 2);
  ctx.fill();

  // Dense occlusion core under center cabinet (rotated -0.22 rad with soundRigGroup)
  ctx.save();
  ctx.translate(stagePxX, stagePxY);
  ctx.rotate(-0.22);
  ctx.fillStyle = 'rgba(15, 15, 25, 0.80)';
  ctx.fillRect(-3.8 * 24.38095, -1.5 * 24.38095, 7.6 * 24.38095, 3.0 * 24.38095);
  ctx.restore();

  // 2. West Warehouse Base Seam Crevice AO & Contact Shadow
  // Base crevice is sampled at x = -8.2, z in [-1.5, 2.5]. Asphalt sample is at x = -6.8.
  const wX_dark = toPxX(-10.2);
  const wX_clear = toPxX(-7.2);
  const wY_start = toPxY(-4.5);
  const wY_end = toPxY(4.5);

  const westCreviceGrad = ctx.createLinearGradient(wX_dark, 0, wX_clear, 0);
  westCreviceGrad.addColorStop(0.0, 'rgba(10, 10, 15, 0.98)');
  westCreviceGrad.addColorStop(0.72, 'rgba(15, 15, 22, 0.94)'); // Deep occlusion covering x = -8.2
  westCreviceGrad.addColorStop(0.90, 'rgba(50, 50, 65, 0.40)'); // Rapid falloff at x = -7.5
  westCreviceGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)'); // Completely unoccluded at x = -7.2
  ctx.fillStyle = westCreviceGrad;
  ctx.fillRect(wX_dark, wY_start, wX_clear - wX_dark, wY_end - wY_start);

  // 3. East Viaduct Arch Footings & Bodega Base Seam Crevice AO
  // Base crevice is sampled at x = 8.2, z in [-2.0, 2.0]. Asphalt sample is at x = 6.8.
  const vX_dark = toPxX(10.5);
  const vX_clear = toPxX(7.0);
  const vY_start = toPxY(-4.5);
  const vY_end = toPxY(4.5);

  const eastCreviceGrad = ctx.createLinearGradient(vX_dark, 0, vX_clear, 0);
  eastCreviceGrad.addColorStop(0.0, 'rgba(10, 10, 15, 0.98)');
  eastCreviceGrad.addColorStop(0.70, 'rgba(15, 15, 22, 0.95)'); // Deep occlusion covering x = 8.2
  eastCreviceGrad.addColorStop(0.88, 'rgba(50, 50, 65, 0.40)'); // Rapid falloff at x = 7.4
  eastCreviceGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)'); // Completely unoccluded at x = 7.0
  ctx.fillStyle = eastCreviceGrad;
  ctx.fillRect(vX_clear, vY_start, vX_dark - vX_clear, vY_end - vY_start);

  // 4. East Viaduct Pier Footings Contact Circles
  [-6.0, -2.5, 1.0, 4.5].forEach((wz) => {
    const py = toPxY(wz);
    const px = toPxX(10.5);
    const pierGrad = ctx.createRadialGradient(px, py, 4, px, py, 42);
    pierGrad.addColorStop(0.0, 'rgba(15, 15, 22, 0.85)');
    pierGrad.addColorStop(0.50, 'rgba(55, 55, 70, 0.50)');
    pierGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = pierGrad;
    ctx.beginPath();
    ctx.arc(px, py, 42, 0, Math.PI * 2);
    ctx.fill();
  });

  // 5. South Entrance Arch Pillars & Van Contact
  [[-4.2, 11.4], [4.2, 11.4]].forEach(([wx, wz]) => {
    const px = toPxX(wx);
    const py = toPxY(wz);
    const archGrad = ctx.createRadialGradient(px, py, 3, px, py, 32);
    archGrad.addColorStop(0.0, 'rgba(25, 25, 35, 0.75)');
    archGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = archGrad;
    ctx.beginPath();
    ctx.arc(px, py, 32, 0, Math.PI * 2);
    ctx.fill();
  });

  // Sound-crew van at (1.5, 12.6)
  const vanPx = toPxX(1.5);
  const vanPy = toPxY(12.6);
  const vanGrad = ctx.createRadialGradient(vanPx, vanPy, 15, vanPx, vanPy, 70);
  vanGrad.addColorStop(0.0, 'rgba(20, 20, 30, 0.80)');
  vanGrad.addColorStop(0.60, 'rgba(60, 60, 75, 0.40)');
  vanGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = vanGrad;
  ctx.beginPath();
  ctx.ellipse(vanPx, vanPy, 45, 75, 0.18, 0, Math.PI * 2);
  ctx.fill();

  // 6. Outer Perimeter Ground Curbs Darkening
  const edgeGrad = ctx.createRadialGradient(1024, 1024, 940, 1024, 1024, 1024);
  edgeGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  edgeGrad.addColorStop(0.80, 'rgba(255, 255, 255, 0.0)');
  edgeGrad.addColorStop(0.95, 'rgba(40, 40, 55, 0.35)');
  edgeGrad.addColorStop(1.0, 'rgba(20, 20, 30, 0.65)');
  ctx.fillStyle = edgeGrad;
  ctx.beginPath();
  ctx.arc(1024, 1024, 1024, 0, Math.PI * 2);
  ctx.fill();

  _arenaAOTex = new THREE.CanvasTexture(c);
  _arenaAOTex.colorSpace = THREE.SRGBColorSpace;
  _arenaAOTex.generateMipmaps = false;
  _arenaAOTex.minFilter = THREE.LinearFilter;
  return _arenaAOTex;
}

let _arenaLightMapTex = null;
export function createBakedArenaLightMapTexture() {
  if (_arenaLightMapTex) return _arenaLightMapTex;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 2048;
  const ctx = c.getContext('2d');

  // Base is black (0.0 = no added irradiance)
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 2048, 2048);

  const toPxX = (wx) => 1024 + wx * 24.38095;
  const toPxY = (wz) => 1024 + wz * 24.38095;

  // 1. 4 Streetlamp Warm Bounce Pools at Lamp Posts
  [
    [-6.5, -4.6],
    [7.4,  -3.6],
    [-6.6,  5.8],
    [6.6,   5.8]
  ].forEach(([lx, lz]) => {
    const px = toPxX(lx);
    const py = toPxY(lz);
    const lampGrad = ctx.createRadialGradient(px, py, 4, px, py, 95);
    lampGrad.addColorStop(0.0, 'rgba(255, 209, 92, 0.62)');
    lampGrad.addColorStop(0.35, 'rgba(255, 185, 70, 0.38)');
    lampGrad.addColorStop(0.70, 'rgba(255, 160, 50, 0.14)');
    lampGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = lampGrad;
    ctx.beginPath();
    ctx.arc(px, py, 95, 0, Math.PI * 2);
    ctx.fill();
  });

  // 2. West Warehouse Loft Windows Warm Incandescent Spill
  const westSpillX = toPxX(-8.2);
  const westSpillY = toPxY(-2.2);
  const westSpillGrad = ctx.createRadialGradient(westSpillX, westSpillY, 15, westSpillX, westSpillY, 160);
  westSpillGrad.addColorStop(0.0, 'rgba(255, 168, 52, 0.45)');
  westSpillGrad.addColorStop(0.40, 'rgba(255, 140, 40, 0.25)');
  westSpillGrad.addColorStop(0.80, 'rgba(255, 110, 30, 0.08)');
  westSpillGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = westSpillGrad;
  ctx.beginPath();
  ctx.ellipse(westSpillX, westSpillY, 110, 160, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // 3. South Van Forward Headlight Pools
  const vanHeadL_X = toPxX(0.7);
  const vanHeadL_Y = toPxY(9.8);
  const vanHeadR_X = toPxX(2.3);
  const vanHeadR_Y = toPxY(9.8);
  [vanHeadL_X, vanHeadR_X].forEach((hx) => {
    const hGrad = ctx.createRadialGradient(hx, vanHeadL_Y, 8, hx, vanHeadL_Y - 25, 110);
    hGrad.addColorStop(0.0, 'rgba(255, 240, 153, 0.55)');
    hGrad.addColorStop(0.40, 'rgba(255, 230, 130, 0.28)');
    hGrad.addColorStop(0.80, 'rgba(255, 210, 100, 0.08)');
    hGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.ellipse(hx, vanHeadL_Y - 25, 50, 95, -0.18, 0, Math.PI * 2);
    ctx.fill();
  });

  // 4. Subtle Stage-Front Theatrical Warm Glow - Aligned 1:1 with soundRigGroup at X=2.35
  const stageGlowX = toPxX(2.35);
  const stageGlowY = toPxY(-4.2);
  const stageGlowGrad = ctx.createRadialGradient(stageGlowX, stageGlowY, 15, stageGlowX, stageGlowY, 140);
  stageGlowGrad.addColorStop(0.0, 'rgba(255, 56, 152, 0.25)');
  stageGlowGrad.addColorStop(0.50, 'rgba(36, 229, 255, 0.15)');
  stageGlowGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = stageGlowGrad;
  ctx.beginPath();
  ctx.ellipse(stageGlowX, stageGlowY, 150, 60, -0.22, 0, Math.PI * 2);
  ctx.fill();

  // 5. East Dual Neon Signs ("BOOMBOX BATTLE") Cyan/Magenta Floor Wash
  const neonWashX = toPxX(8.6);
  const neonWashY = toPxY(0.8);
  const neonWashGrad = ctx.createRadialGradient(neonWashX, neonWashY, 4, neonWashX, neonWashY, 28);
  neonWashGrad.addColorStop(0.0, 'rgba(36, 229, 255, 0.95)');
  neonWashGrad.addColorStop(0.35, 'rgba(36, 229, 255, 0.75)');
  neonWashGrad.addColorStop(0.70, 'rgba(255, 42, 133, 0.35)');
  neonWashGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = neonWashGrad;
  ctx.beginPath();
  ctx.arc(neonWashX, neonWashY, 28, 0, Math.PI * 2);
  ctx.fill();

  // 6. East Bodega Shopfront Window Warm Golden Bounce Pool
  const eastSpillX = toPxX(9.2);
  const eastSpillY = toPxY(2.2);
  const eastSpillGrad = ctx.createRadialGradient(eastSpillX, eastSpillY, 4, eastSpillX, eastSpillY, 32);
  eastSpillGrad.addColorStop(0.0, 'rgba(255, 184, 54, 0.95)');
  eastSpillGrad.addColorStop(0.40, 'rgba(255, 160, 40, 0.65)');
  eastSpillGrad.addColorStop(0.75, 'rgba(255, 130, 30, 0.25)');
  eastSpillGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = eastSpillGrad;
  ctx.beginPath();
  ctx.arc(eastSpillX, eastSpillY, 32, 0, Math.PI * 2);
  ctx.fill();

  _arenaLightMapTex = new THREE.CanvasTexture(c);
  _arenaLightMapTex.colorSpace = THREE.SRGBColorSpace;
  _arenaLightMapTex.generateMipmaps = false;
  _arenaLightMapTex.minFilter = THREE.LinearFilter;
  return _arenaLightMapTex;
}

export function createFlightCase(w = 1.1, h = 0.85, d = 0.85, color = 0x262a34, stencilText = 'KRONOS SOUND') {
  const caseGroup = new THREE.Group();
  const bodyMat = createBrushedMetalMaterial({
    color: color === 0x181820 ? 0x383e4a : color,
    repeatX: 1.5,
    repeatY: 1.5,
    metalness: 0.42,
    roughness: 0.68,
    normalScale: 0.55,
    envMapIntensity: 1.0
  });
  const trimMat = createBrushedMetalMaterial({
    color: 0xc2ccd8,
    repeatX: 2,
    repeatY: 1,
    metalness: 0.90,
    roughness: 0.30,
    normalScale: 0.35,
    envMapIntensity: 1.55,
    useAlbedoMap: false
  });
  const latchMat = createBrushedMetalMaterial({
    color: 0x8e98a8,
    repeatX: 1,
    repeatY: 1,
    metalness: 0.88,
    roughness: 0.36,
    useAlbedoMap: false
  });

  const mainBox = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  mainBox.name = 'flight_case_mesh';
  mainBox.castShadow = true;
  mainBox.receiveShadow = true;
  caseGroup.add(mainBox);

  const edgeT = 0.032;
  [-h / 2, h / 2].forEach((ey) => {
    [-d / 2, d / 2].forEach((ez) => {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, edgeT, edgeT), trimMat);
      edge.position.set(0, ey, ez);
      caseGroup.add(edge);
    });
  });
  [-w / 2, w / 2].forEach((ex) => {
    [-d / 2, d / 2].forEach((ez) => {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(edgeT, h + 0.004, edgeT), trimMat);
      edge.position.set(ex, 0, ez);
      caseGroup.add(edge);
    });
  });
  [-w / 2, w / 2].forEach((ex) => {
    [-h / 2, h / 2].forEach((ey) => {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(edgeT, edgeT, d + 0.004), trimMat);
      edge.position.set(ex, ey, 0);
      caseGroup.add(edge);
    });
  });

  const cornerR = 0.048;
  [-w / 2, w / 2].forEach((cx) => {
    [-h / 2, h / 2].forEach((cy) => {
      [-d / 2, d / 2].forEach((cz) => {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(cornerR, 8, 8), trimMat);
        ball.position.set(cx, cy, cz);
        caseGroup.add(ball);
      });
    });
  });

  [-w * 0.28, w * 0.28].forEach((lx) => {
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.022), latchMat);
    latch.position.set(lx, 0, d / 2 + 0.012);
    caseGroup.add(latch);
  });

  [-w / 2 - 0.01, w / 2 + 0.01].forEach((hx) => {
    const handleDish = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.22), latchMat);
    handleDish.position.set(hx, 0, 0);
    caseGroup.add(handleDish);
  });

  if (stencilText) {
    const stCanvas = document.createElement('canvas');
    stCanvas.width = 256;
    stCanvas.height = 64;
    const sCtx = stCanvas.getContext('2d');
    sCtx.clearRect(0, 0, 256, 64);
    sCtx.font = '900 24px Impact, monospace';
    sCtx.fillStyle = 'rgba(235, 220, 175, 0.80)';
    sCtx.textAlign = 'center';
    sCtx.fillText(stencilText, 128, 42);
    const stTex = new THREE.CanvasTexture(stCanvas);
    stTex.colorSpace = THREE.SRGBColorSpace;
    const stMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.65, (w * 0.65) * 0.25),
      new THREE.MeshBasicMaterial({ map: stTex, transparent: true })
    );
    stMesh.position.set(0, h * 0.2, d / 2 + 0.018);
    caseGroup.add(stMesh);
  }

  return caseGroup;
}

let _clubHazardStripeTex = null;
function getClubHazardStripeTex() {
  if (_clubHazardStripeTex) return _clubHazardStripeTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#191d26';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#c49228';
  for (let x = -128; x < 640; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x - 16, 128);
    ctx.lineTo(x - 44, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle dark grit overlay so hazard plates look weathered Berlin concrete/steel, not bright plastic
  ctx.fillStyle = 'rgba(10, 12, 18, 0.34)';
  ctx.fillRect(0, 0, 512, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _clubHazardStripeTex = tex;
  return tex;
}

export function createJerseyBarrier(w = 2.2, h = 0.88, d = 0.62) {
  const barrierGroup = new THREE.Group();
  const concreteMat = createClubConcreteMaterial({
    color: 0x5c626e,
    repeatX: 1.6,
    repeatY: 0.8,
    roughness: 0.88,
    metalness: 0.06,
    normalScale: 0.85,
    envMapIntensity: 0.95
  });
  const metalPlateMat = createBrushedMetalMaterial({
    color: 0x4b5364,
    repeatX: 1.5,
    repeatY: 0.5,
    roughness: 0.45,
    metalness: 0.82
  });

  const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), concreteMat);
  basePlinth.name = 'jersey_barrier_mesh';
  basePlinth.position.y = 0.14;
  basePlinth.castShadow = true;
  basePlinth.receiveShadow = true;
  barrierGroup.add(basePlinth);

  const midSlope = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d * 0.70), concreteMat);
  midSlope.position.y = 0.39;
  midSlope.castShadow = true;
  midSlope.receiveShadow = true;
  barrierGroup.add(midSlope);

  const stem = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, d * 0.38), concreteMat);
  stem.position.y = 0.69;
  stem.castShadow = true;
  stem.receiveShadow = true;
  barrierGroup.add(stem);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(d * 0.19, d * 0.19, w, 10), concreteMat);
  cap.rotation.z = Math.PI / 2;
  cap.position.y = 0.88;
  barrierGroup.add(cap);

  // Subtle brushed-steel weathered gold/black industrial hazard band (replaces bright cartoon stripes)
  const stripeMat = new THREE.MeshStandardMaterial({
    map: getClubHazardStripeTex(),
    roughness: 0.52,
    metalness: 0.38,
    envMapIntensity: 1.0,
    side: THREE.DoubleSide
  });

  const frontStripe = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.88, 0.14), stripeMat);
  frontStripe.position.set(0, 0.66, d * 0.38 * 0.5 + 0.008);
  barrierGroup.add(frontStripe);

  const backStripe = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.88, 0.14), stripeMat);
  backStripe.position.set(0, 0.66, -d * 0.38 * 0.5 - 0.008);
  backStripe.rotation.y = Math.PI;
  barrierGroup.add(backStripe);

  [-w * 0.32, w * 0.32].forEach((fx) => {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, d + 0.02), metalPlateMat);
    slot.position.set(fx, 0.05, 0);
    barrierGroup.add(slot);
  });

  return barrierGroup;
}

export function buildBoomboxStage(scene) {
  const soundRigGroup = new THREE.Group();
  soundRigGroup.position.set(2.35, 0, -5.6);
  soundRigGroup.rotation.y = -0.22;
  soundRigGroup.scale.setScalar(0.86);
  scene.add(soundRigGroup);

  // Shared PBR Materials for Cyberpunk Mega-Club Stage Hardware
  const stageConcreteMat = createClubConcreteMaterial({
    color: 0x525866,
    repeatX: 4,
    repeatY: 1.5,
    roughness: 0.84,
    metalness: 0.08,
    normalScale: 0.80,
    envMapIntensity: 1.10
  });
  const stageDarkSteelMat = createBrushedMetalMaterial({
    color: 0x303744,
    repeatX: 3,
    repeatY: 2,
    roughness: 0.40,
    metalness: 0.88,
    normalScale: 0.52,
    envMapIntensity: 1.55
  });
  const stageTrimAluminumMat = createBrushedMetalMaterial({
    color: 0xc4cedd,
    repeatX: 4,
    repeatY: 1,
    roughness: 0.30,
    metalness: 0.92,
    normalScale: 0.38,
    envMapIntensity: 1.65,
    useAlbedoMap: false
  });
  const stageGoldHardwareMat = createBrushedMetalMaterial({
    color: 0xdca836,
    repeatX: 2,
    repeatY: 1,
    roughness: 0.28,
    metalness: 0.92,
    normalScale: 0.30,
    envMapIntensity: 1.65,
    useAlbedoMap: false
  });
  const stageDarkCabinetMat = createBrushedMetalMaterial({
    color: 0x343a46,
    repeatX: 2,
    repeatY: 2,
    roughness: 0.62,
    metalness: 0.55,
    normalScale: 0.50,
    envMapIntensity: 1.15
  });

  // 1. Two-Tier Industrial Berlin Club Concrete & Brushed-Steel DJ Riser (Top Flush at Y = 0.90)
  const lowerPlinth = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.34, 3.85), stageConcreteMat);
  lowerPlinth.position.set(0, 0.17, 0.52);
  lowerPlinth.castShadow = true;
  lowerPlinth.receiveShadow = true;
  soundRigGroup.add(lowerPlinth);

  const stageBase = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.56, 3.45), stageDarkSteelMat);
  stageBase.position.set(0, 0.62, 0.55);
  stageBase.castShadow = true;
  stageBase.receiveShadow = true;
  soundRigGroup.add(stageBase);

  // Machined aluminum front step nosing & subtle recessed beat-reactive LED accent strips
  const stepNosing = new THREE.Mesh(new THREE.BoxGeometry(8.66, 0.055, 0.08), stageTrimAluminumMat);
  stepNosing.position.set(0, 0.89, 2.27);
  soundRigGroup.add(stepNosing);

  const riserLedCyanMat = new THREE.MeshStandardMaterial({
    color: 0x2cebff,
    emissive: 0x18e0ff,
    emissiveIntensity: 1.25,
    roughness: 0.18,
    metalness: 0.10
  });
  const riserLedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffd24a,
    emissive: 0xffb824,
    emissiveIntensity: 1.25,
    roughness: 0.18,
    metalness: 0.10
  });

  const lowerLedStrip = new THREE.Mesh(new THREE.BoxGeometry(8.95, 0.032, 0.04), riserLedCyanMat);
  lowerLedStrip.position.set(0, 0.345, 2.44);
  soundRigGroup.add(lowerLedStrip);

  const upperLedStrip = new THREE.Mesh(new THREE.BoxGeometry(8.45, 0.028, 0.04), riserLedGoldMat);
  upperLedStrip.position.set(0, 0.845, 2.285);
  soundRigGroup.add(upperLedStrip);

  // Side step stairs leading onto the DJ riser (left & right flanks)
  [-4.45, 4.45].forEach((sx) => {
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.30, 1.35), stageConcreteMat);
    step1.position.set(sx, 0.15, 0.45);
    step1.receiveShadow = true;
    soundRigGroup.add(step1);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.60, 1.35), stageDarkSteelMat);
    step2.position.set(sx > 0 ? sx - 0.12 : sx + 0.12, 0.30, 0.45);
    step2.receiveShadow = true;
    soundRigGroup.add(step2);
  });

  // 2. Center Mega-Club Stage Backdrop Housing (Z = -0.82 so front face sits at Z = -0.22, giving DJ Kronos room at Z = 0.34)
  const centerCabinet = new THREE.Mesh(new THREE.BoxGeometry(4.95, 4.65, 1.20), stageDarkSteelMat);
  centerCabinet.position.set(0, 2.95, -0.82);
  centerCabinet.castShadow = true;
  centerCabinet.receiveShadow = true;
  soundRigGroup.add(centerCabinet);

  // Vertical brushed-aluminum structural columns framing the stage backdrop LED wall
  [-2.38, 2.38].forEach((cx) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.72, 0.18), stageTrimAluminumMat);
    col.position.set(cx, 2.95, -0.21);
    soundRigGroup.add(col);
  });

  // Thin vertical cyan LED edge accents flanking the live spectrum backdrop
  [-2.22, 2.22].forEach((lx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.10, 0.05), riserLedCyanMat);
    rail.position.set(lx, 2.52, -0.20);
    soundRigGroup.add(rail);
  });

  // 2B. Sculpted Blender 4.5 Hero DJ Booth (`kronos_dj_booth.glb`) Seated Flush on Riser at Y = 0.90
  // Crowd fascia faces +Z, DJ deck faces -Z; DJ Kronos stands cleanly behind at (0, 0.90, 0.34)
  const djAnchor = { x: 0, y: 0.90, z: 0.34, scale: 1.06 };
  const djBoothAnchor = new THREE.Group();
  djBoothAnchor.name = 'kronos_dj_booth_anchor';
  djBoothAnchor.position.set(0, 0.90, 1.48);
  djBoothAnchor.scale.setScalar(0.96);
  soundRigGroup.add(djBoothAnchor);

  const boothGoldMats = [riserLedGoldMat];
  const boothCyanMats = [riserLedCyanMat];
  const boothConeNodes = [];
  const turntablePlatters = [];

  const glbBoothMetalMaps = getKronosPBRSet('metal', 2, 2, false);
  const djBoothReadyPromise = loadKronosGLB('./assets/classics-v2/models/kronos_dj_booth.glb')
    .then((gltf) => {
      const boothRoot = gltf.scene.clone(true);
      boothRoot.name = 'KronosDJBooth_v2';
      boothRoot.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
        const origMats = Array.isArray(node.material) ? node.material : [node.material];
        const newMats = origMats.map((m) => {
          if (!m) return m;
          const mat = m.clone();
          const mn = (mat.name || '').toLowerCase();
          if (mn === 'booth_dark_steel') {
            mat.color.setHex(0x4a5364);
            mat.map = glbBoothMetalMaps.map;
            mat.normalMap = glbBoothMetalMaps.normalMap;
            mat.normalScale = new THREE.Vector2(0.58, 0.58);
            mat.roughnessMap = glbBoothMetalMaps.roughnessMap;
            mat.metalness = 0.86;
            mat.roughness = 0.44;
            mat.envMapIntensity = 1.60;
          } else if (mn === 'deck_aluminum') {
            mat.color.setHex(0xd4dce9);
            mat.normalMap = glbBoothMetalMaps.normalMap;
            mat.normalScale = new THREE.Vector2(0.32, 0.32);
            mat.roughnessMap = glbBoothMetalMaps.roughnessMap;
            mat.metalness = 0.94;
            mat.roughness = 0.26;
            mat.envMapIntensity = 1.75;
          } else if (mn === 'mixer_dark') {
            mat.color.setHex(0x3a4150);
            mat.map = glbBoothMetalMaps.map;
            mat.normalMap = glbBoothMetalMaps.normalMap;
            mat.normalScale = new THREE.Vector2(0.45, 0.45);
            mat.roughnessMap = glbBoothMetalMaps.roughnessMap;
            mat.metalness = 0.68;
            mat.roughness = 0.42;
            mat.envMapIntensity = 1.38;
          } else if (mn === 'speaker_cabinet') {
            mat.color.setHex(0x282d38);
            mat.map = glbBoothMetalMaps.map;
            mat.normalMap = glbBoothMetalMaps.normalMap;
            mat.normalScale = new THREE.Vector2(0.35, 0.35);
            mat.roughnessMap = glbBoothMetalMaps.roughnessMap;
            mat.metalness = 0.24;
            mat.roughness = 0.72;
            mat.envMapIntensity = 1.05;
          } else if (mn === 'speaker_cone') {
            mat.color.setHex(0x3a404f);
            mat.metalness = 0.18;
            mat.roughness = 0.54;
            mat.envMapIntensity = 1.05;
            boothConeNodes.push(node);
          } else if (mn === 'booth_neon_gold') {
            mat.color.setHex(0xffd652);
            mat.emissive.setHex(0xffb824);
            mat.emissiveIntensity = 1.38;
            mat.roughness = 0.16;
            mat.metalness = 0.14;
            boothGoldMats.push(mat);
          } else if (mn === 'booth_neon_cyan') {
            mat.color.setHex(0x2cebff);
            mat.emissive.setHex(0x18e0ff);
            mat.emissiveIntensity = 1.32;
            mat.roughness = 0.16;
            mat.metalness = 0.12;
            boothCyanMats.push(mat);
          }
          mat.needsUpdate = true;
          return mat;
        });
        node.material = Array.isArray(node.material) ? newMats : newMats[0];
      });
      djBoothAnchor.add(boothRoot);
      return boothRoot;
    })
    .catch((err) => {
      console.warn('[kronos] failed to load kronos_dj_booth.glb:', err);
      return null;
    });

  // 3. High-Resolution 20-Column Live Spectrum LED Backdrop Wall Behind DJ Kronos (1024x384)
  const eqCanvas = document.createElement('canvas');
  eqCanvas.width = 1024;
  eqCanvas.height = 384;
  const eqCtx = eqCanvas.getContext('2d');
  const eqTex = new THREE.CanvasTexture(eqCanvas);
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const eqBezel = new THREE.Mesh(new THREE.BoxGeometry(4.32, 2.08, 0.10), stageDarkCabinetMat);
  eqBezel.position.set(0, 2.52, -0.24);
  soundRigGroup.add(eqBezel);

  const eqScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(4.12, 1.88),
    new THREE.MeshBasicMaterial({ map: eqTex })
  );
  eqScreen.name = 'stage_eq_backdrop_screen';
  eqScreen.position.set(0, 2.52, -0.185);
  soundRigGroup.add(eqScreen);

  const numCols = 20;
  const numSegs = 14;
  const colW = 42;
  const colGap = 7;
  const segH = 20;
  const segGap = 5;
  const startX = 24;
  const baseY = 360;

  const peakLevels = new Float32Array(numCols);
  const peakHoldTimers = new Int32Array(numCols);

  // 4. Dual Warm-Amber Analog VU Meter Console Mounted Above Spectrum Wall (1024x360)
  const vuCanvas = document.createElement('canvas');
  vuCanvas.width = 1024;
  vuCanvas.height = 360;
  const vuCtx = vuCanvas.getContext('2d');
  const vuTex = new THREE.CanvasTexture(vuCanvas);
  vuTex.colorSpace = THREE.SRGBColorSpace;

  const vuBezel = new THREE.Mesh(new THREE.BoxGeometry(3.62, 1.08, 0.12), stageDarkSteelMat);
  vuBezel.position.set(0, 4.18, -0.22);
  soundRigGroup.add(vuBezel);

  const vuPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(3.42, 0.94),
    new THREE.MeshBasicMaterial({ map: vuTex })
  );
  vuPanel.name = 'stage_vu_panel';
  vuPanel.position.set(0, 4.18, -0.155);
  soundRigGroup.add(vuPanel);

  const vuBallistics = {
    angleL: -0.75,
    velL: 0,
    angleR: -0.75,
    velR: 0
  };
  const kSpring = 145.0;
  const cDamp = 16.5;

  const cachedVuGradL = vuCtx.createRadialGradient(256, 310, 20, 256, 240, 210);
  cachedVuGradL.addColorStop(0.0, '#fff4cc');
  cachedVuGradL.addColorStop(0.55, '#f0be4a');
  cachedVuGradL.addColorStop(1.0, '#b57b1c');
  const cachedVuGradR = vuCtx.createRadialGradient(768, 310, 20, 768, 240, 210);
  cachedVuGradR.addColorStop(0.0, '#fff4cc');
  cachedVuGradR.addColorStop(0.55, '#f0be4a');
  cachedVuGradR.addColorStop(1.0, '#b57b1c');

  // 4B. Industrial Brushed-Steel Stage Canopy Awning & Iconic KRONOS BEATS Marquee
  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(0, 5.10, 0.12);
  canopyGroup.rotation.x = -0.34;
  soundRigGroup.add(canopyGroup);

  const canopySlab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 2.15), stageDarkSteelMat);
  canopySlab.castShadow = true;
  canopyGroup.add(canopySlab);

  const canopyLining = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.06, 1.90), stageDarkCabinetMat);
  canopyLining.position.set(0, -0.12, 0);
  canopyGroup.add(canopyLining);

  // Subtle warm-amber architectural under-canopy pinspots (restrained emissive, zero washout)
  const chaseBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffd266,
    emissive: 0xffb830,
    emissiveIntensity: 1.35,
    roughness: 0.20,
    metalness: 0.10
  });
  const chaseBulbGeo = new THREE.SphereGeometry(0.055, 8, 8);
  for (let bx = -2.40; bx <= 2.40; bx += 0.40) {
    const bulb = new THREE.Mesh(chaseBulbGeo, chaseBulbMat);
    bulb.position.set(bx, -0.155, 0.96);
    canopyGroup.add(bulb);
  }

  // Twin brushed-gold & steel hydraulic struts supporting the canopy
  [-2.35, 2.35].forEach((sx) => {
    const strutOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.25, 10), stageGoldHardwareMat);
    strutOuter.position.set(sx, 3.95, -0.12);
    strutOuter.rotation.x = 0.28;
    soundRigGroup.add(strutOuter);

    const strutRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 10), stageTrimAluminumMat);
    strutRod.position.set(sx, 4.55, 0.10);
    strutRod.rotation.x = 0.28;
    soundRigGroup.add(strutRod);
  });

  const subBanner = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.52, 0.52), stageDarkSteelMat);
  subBanner.position.set(0, 0.36, 0.62);
  canopyGroup.add(subBanner);

  const subBannerPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.82, 0.46),
    new THREE.MeshBasicMaterial({ map: createTruckSubBannerTexture() })
  );
  subBannerPlane.position.set(0, 0.36, 0.89);
  canopyGroup.add(subBannerPlane);

  const marqueeBox = new THREE.Mesh(new THREE.BoxGeometry(4.55, 1.12, 0.66), stageDarkSteelMat);
  marqueeBox.position.set(0, 1.18, 0.42);
  canopyGroup.add(marqueeBox);

  const marqueePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.36, 1.02),
    new THREE.MeshBasicMaterial({
      map: createMarqueeTexture(),
      fog: false
    })
  );
  marqueePlane.name = 'stage_marquee_banner';
  marqueePlane.position.set(0, 1.18, 0.76);
  canopyGroup.add(marqueePlane);

  // 5. Left & Right Brushed-Steel Subwoofer Arrays & Signature Kronos Brass Horns
  const wooferCones = [];
  const conePts = [
    new THREE.Vector2(0.01, -0.05),
    new THREE.Vector2(0.20, 0.06),
    new THREE.Vector2(0.56, -0.14),
    new THREE.Vector2(0.64, -0.14),
    new THREE.Vector2(0.66, 0.0)
  ];
  const wooferGeo = new THREE.LatheGeometry(conePts, 24);
  wooferGeo.rotateX(Math.PI / 2);

  const wooferConeMat = new THREE.MeshStandardMaterial({
    color: 0x222632,
    roughness: 0.58,
    metalness: 0.22,
    envMapIntensity: 1.10
  });
  const ampGrilleTex = createAmpGrilleTexture();
  const ampGrilleMat = new THREE.MeshStandardMaterial({
    map: ampGrilleTex,
    roughness: 0.72,
    metalness: 0.25,
    envMapIntensity: 0.90
  });

  function buildSpeakerCabinet(side) {
    const wing = new THREE.Group();
    wing.position.set(side * 3.42, 2.68, -0.12);
    wing.rotation.y = side * -0.26;

    // Sleek dark brushed-steel subwoofer enclosure (replaces flat cartoon pink box)
    const wingTruss = new THREE.Mesh(new THREE.BoxGeometry(2.35, 3.60, 1.75), stageDarkSteelMat);
    wingTruss.castShadow = true;
    wingTruss.receiveShadow = true;
    wing.add(wingTruss);

    // Brushed-aluminum vertical corner channels on cabinet
    [-1.16, 1.16].forEach((cx) => {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.64, 0.12), stageTrimAluminumMat);
      ch.position.set(cx, 0, 0.86);
      wing.add(ch);
    });

    // Subtle slim edge-accent LED strips along outer side of cabinet (gold left, cyan right)
    const edgeAccent = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 3.30, 0.045),
      side < 0 ? riserLedGoldMat : riserLedCyanMat
    );
    edgeAccent.position.set(side * 1.18, 0, 0.90);
    wing.add(edgeAccent);

    // A. 4x12 Amplifier Cabinet with woven grille & brushed-gold corner hardware
    const cab412 = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.28, 0.62), stageDarkCabinetMat);
    cab412.position.set(side * -0.32, 0.94, 0.78);
    wing.add(cab412);

    const cabGrille = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.18), ampGrilleMat);
    cabGrille.position.set(side * -0.32, 0.94, 1.10);
    wing.add(cabGrille);

    [-0.58, 0.58].forEach((cx) => {
      [-0.60, 0.60].forEach((cy) => {
        const cornerCap = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.085), stageGoldHardwareMat);
        cornerCap.position.set(side * -0.32 + cx, 0.94 + cy, 1.07);
        wing.add(cornerCap);
      });
    });

    const ampHead = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.54), stageDarkSteelMat);
    ampHead.position.set(side * -0.32, 1.84, 0.74);
    wing.add(ampHead);

    const facePlate = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 0.02), stageGoldHardwareMat);
    facePlate.position.set(side * -0.32, 1.84, 1.02);
    wing.add(facePlate);

    // B. High-Excursion Matte-Carbon Woofers with Slim Calibrated LED Rings (Zero Blinding Pink Donuts!)
    const bigW = new THREE.Group();
    bigW.position.set(side * 0.40, -0.58, 0.94);
    bigW.scale.setScalar(1.32);

    const bigDrv = new THREE.Mesh(wooferGeo, wooferConeMat);
    bigW.add(bigDrv);

    const bigCap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), stageGoldHardwareMat);
    bigCap.scale.set(1, 1, 0.42);
    bigCap.position.z = 0.04;
    bigW.add(bigCap);

    // Brushed aluminum mounting flange + slim subtle cyan/gold LED trim ring
    const bigBezel = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.042, 12, 32), stageTrimAluminumMat);
    bigBezel.position.z = 0.025;
    bigW.add(bigBezel);

    const bigRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.59, 0.018, 10, 32),
      side < 0 ? riserLedGoldMat : riserLedCyanMat
    );
    bigRing.position.z = 0.045;
    bigW.add(bigRing);

    wing.add(bigW);
    wooferCones.push(bigW);

    const smallW = new THREE.Group();
    smallW.position.set(side * 0.48, 0.86, 0.93);
    smallW.scale.setScalar(0.68);

    const drv = new THREE.Mesh(wooferGeo, wooferConeMat);
    smallW.add(drv);

    const smallBezel = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.042, 10, 24), stageTrimAluminumMat);
    smallBezel.position.z = 0.025;
    smallW.add(smallBezel);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.020, 10, 24),
      side < 0 ? riserLedCyanMat : riserLedGoldMat
    );
    ring.position.z = 0.045;
    smallW.add(ring);

    wing.add(smallW);
    wooferCones.push(smallW);

    return wing;
  }

  const leftWingTower = buildSpeakerCabinet(-1);
  const rightWingTower = buildSpeakerCabinet(1);
  soundRigGroup.add(leftWingTower);
  soundRigGroup.add(rightWingTower);

  // 6. Signature 5 Brushed-Gold Brass Horn Bells Mounted on Stage Wing Rigging
  const hornPts = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    const r = 0.048 + Math.pow(u, 2.45) * 0.272;
    hornPts.push(new THREE.Vector2(r, u * 1.45));
  }
  const brassHornGeo = new THREE.LatheGeometry(hornPts, 32);
  brassHornGeo.rotateX(Math.PI / 2);

  const brassTex = createBrassInteriorTexture();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe6be54,
    map: brassTex,
    metalness: 0.92,
    roughness: 0.26,
    envMapIntensity: 1.70,
    side: THREE.DoubleSide
  });

  const solidBackingMat = new THREE.MeshStandardMaterial({
    color: 0x140f08,
    roughness: 0.85,
    metalness: 0.2,
    side: THREE.DoubleSide
  });

  const hornSpecs = [
    { pos: [-3.35, 5.12, 0.55], rot: [0.14, -0.28, 0], baseScale: 0.96 },
    { pos: [3.35, 5.25, 0.55], rot: [0.16, 0.24, 0], baseScale: 0.96 },
    { pos: [4.38, 4.05, 0.35], rot: [0.08, 0.22, 0], baseScale: 0.78 },
    { pos: [4.38, 2.95, 0.35], rot: [0.05, 0.22, 0], baseScale: 0.78 },
    { pos: [4.38, 1.85, 0.35], rot: [0.02, 0.22, 0], baseScale: 0.78 }
  ];

  const brassHorns = [];
  hornSpecs.forEach(({ pos, rot, baseScale }) => {
    const hGroup = new THREE.Group();
    hGroup.position.set(...pos);
    hGroup.rotation.set(...rot);
    hGroup.scale.setScalar(baseScale);

    const bell = new THREE.Mesh(brassHornGeo, brassMat);
    hGroup.add(bell);

    const lipRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.030, 12, 32), stageGoldHardwareMat);
    lipRing.position.z = 1.44;
    hGroup.add(lipRing);

    const throatDisc = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), solidBackingMat);
    throatDisc.position.z = 0.45;
    hGroup.add(throatDisc);

    const basePlugCap = new THREE.Mesh(new THREE.CircleGeometry(0.048, 16), solidBackingMat);
    basePlugCap.position.z = 0.01;
    hGroup.add(basePlugCap);

    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.65, 8), stageDarkSteelMat);
    bracket.position.set(0, -0.28, -0.15);
    bracket.rotation.x = Math.PI / 4;
    hGroup.add(bracket);

    soundRigGroup.add(hGroup);
    brassHorns.push({ hGroup, baseScale });
  });

  // 7. Flanking VIP Velvet-Rope Stanchions (Positioned Wide So Center Sculpted DJ Booth Fascia Is 100% Clear!)
  const velvetRopeMat = new THREE.MeshStandardMaterial({
    color: 0x9e1828,
    roughness: 0.78,
    metalness: 0.08
  });
  [
    [-3.75, -2.50],
    [2.50, 3.75]
  ].forEach(([sxA, sxB]) => {
    [sxA, sxB].forEach((sx) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 14), stageGoldHardwareMat);
      base.position.set(sx, 0.02, 2.75);
      soundRigGroup.add(base);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.88, 10), stageGoldHardwareMat);
      post.position.set(sx, 0.46, 2.75);
      soundRigGroup.add(post);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), stageGoldHardwareMat);
      finial.position.set(sx, 0.92, 2.75);
      soundRigGroup.add(finial);
    });
    const ropePts = [];
    for (let r = 0; r <= 10; r++) {
      const u = r / 10;
      ropePts.push(new THREE.Vector3(THREE.MathUtils.lerp(sxA, sxB, u), 0.80 - Math.sin(u * Math.PI) * 0.22, 2.75));
    }
    const ropeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts), 12, 0.028, 8, false);
    soundRigGroup.add(new THREE.Mesh(ropeGeo, velvetRopeMat));
  });

  // 8. Brushed-Steel Stage Monitor Wedges Flanking the Front Stage Apron
  [-3.05, 3.05].forEach((mx) => {
    const monWedge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.50), stageDarkSteelMat);
    monWedge.position.set(mx, 0.22, 2.66);
    monWedge.rotation.x = -0.38;
    monWedge.castShadow = true;
    soundRigGroup.add(monWedge);

    const monGrille = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.24, 0.03), stageDarkCabinetMat);
    monGrille.position.set(0, 0.03, 0.25);
    monWedge.add(monGrille);
  });

  // 9. Twin Hero Blender 4.5 `kronos_truss_speaker_tower.glb` Flanking Main Stage PA Towers
  const stageTrussTowers = [
    createKronosTrussTowerInstance({
      name: 'stage_truss_tower_left',
      position: [-5.45, 0.0, 0.95],
      rotationY: 0.24,
      scale: 1.0,
      beamColorHex: 0x24e5ff,
      phaseOffset: 0.4,
      beamIntensity: 0.16,
      castShadow: true
    }),
    createKronosTrussTowerInstance({
      name: 'stage_truss_tower_right',
      position: [5.45, 0.0, 0.95],
      rotationY: -0.24,
      scale: 1.0,
      beamColorHex: 0xffcf40,
      phaseOffset: 2.1,
      beamIntensity: 0.16,
      castShadow: true
    })
  ];
  stageTrussTowers.forEach((t) => soundRigGroup.add(t.group));

  // 10. Overhead Sculpted Open Box-Truss Lighting Bridge Connecting the Twin 7.5m PA Towers
  // Seated at y = 7.36 so KRONOS BEATS marquee below is 100% unobstructed from elevated Orbit View!
  const trussBridgeGroup = new THREE.Group();
  trussBridgeGroup.position.set(0, 7.36, 1.05);
  soundRigGroup.add(trussBridgeGroup);

  const trussSpan = 10.6;
  const chordGeo = new THREE.CylinderGeometry(0.036, 0.036, trussSpan, 8);
  chordGeo.rotateZ(Math.PI / 2);
  [
    [-0.18, -0.18],
    [ 0.18, -0.18],
    [-0.18,  0.18],
    [ 0.18,  0.18]
  ].forEach(([cy, cz]) => {
    const chord = new THREE.Mesh(chordGeo, stageTrimAluminumMat);
    chord.position.set(0, cy, cz);
    trussBridgeGroup.add(chord);
  });
  // Diagonal aluminum cross-bracing along the overhead box-truss
  const braceGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.52, 6);
  for (let bx = -4.9; bx <= 4.9; bx += 0.54) {
    [-0.18, 0.18].forEach((cz) => {
      const diag = new THREE.Mesh(braceGeo, stageTrimAluminumMat);
      diag.position.set(bx, 0, cz);
      diag.rotation.z = ((Math.round(bx * 2) & 1) === 0 ? 1 : -1) * 0.78;
      trussBridgeGroup.add(diag);
    });
    const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 6), stageTrimAluminumMat);
    vert.position.set(bx, 0, 0.18);
    trussBridgeGroup.add(vert);
  }

  // 11. 6 Sweeping Volumetric Stage Spotlight Cones & Floor Pools
  const spotColors = [0xffcf40, 0xff2a85, 0x24e5ff, 0x24e5ff, 0xffcf40, 0xff2a85];
  const VOL_CONE_LEN = 11.4;
  // Cylinder apex (r=0.16, uv.y=1) placed at z=0 (can lens), expanding to r=1.62 (uv.y=0) at z=VOL_CONE_LEN
  const volConeGeo = new THREE.CylinderGeometry(0.16, 1.62, VOL_CONE_LEN, 28, 1, true);
  volConeGeo.rotateX(-Math.PI / 2);
  volConeGeo.translate(0, 0, VOL_CONE_LEN * 0.5);

  const volSpotVertexShader = /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;

    void main() {
      vUv = uv;
      vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
      vWorldPos = worldPosition.xyz;
      vec4 mvPosition = viewMatrix * worldPosition;
      vNormalView = normalize( normalMatrix * normal );
      vViewDir = normalize( -mvPosition.xyz );
      gl_Position = projectionMatrix * mvPosition;
    }
  `;

  const volSpotFragmentShader = /* glsl */ `
    precision highp float;

    uniform vec3 uColor;
    uniform vec3 uAccentColor;
    uniform float uIntensity;
    uniform float uBeatPulse;
    uniform float uFever;
    uniform float uTime;
    uniform float uPhase;

    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;

    void main() {
      float axial = clamp( vUv.y, 0.0, 1.0 );

      // Smooth axial fade: hot focused beam near lens, silky volumetric dissipation toward floor
      float lensSoft = smoothstep( 1.0, 0.94, axial );
      float tipFade = smoothstep( 0.0, 0.34, axial );
      float beamFalloff = pow( axial, 0.88 ) * tipFade * lensSoft;

      // Soft Fresnel edge falloff: bright volumetric core, zero hard silhouette seams
      float ndotv = abs( dot( normalize( vNormalView ), normalize( vViewDir ) ) );
      float edgeSoft = pow( clamp( ndotv, 0.0, 1.0 ), 1.60 );
      float coreHot = pow( clamp( ndotv, 0.0, 1.0 ), 4.2 ) * 0.65;

      // Seamless fade at floor plane so sweeping beams melt into projected floor pools
      float groundFade = smoothstep( -0.02, 0.58, vWorldPos.y );

      // Subtle atmospheric concert haze shafts & drifting light shimmer
      float angleRad = vUv.x * 6.2831853;
      float rays = 0.84 + 0.16 * sin( angleRad * 5.0 + uTime * 1.45 + uPhase ) * cos( axial * 8.5 - uTime * 2.1 );
      float hazeWave = 0.90 + 0.10 * sin( vWorldPos.y * 2.6 - uTime * 2.8 + uPhase * 1.7 );

      vec3 beamCol = mix( uColor, uAccentColor, uFever * 0.42 * ( 0.5 + 0.5 * sin( uTime * 6.2 + uPhase ) ) );
      beamCol = mix( beamCol, vec3( 1.0, 0.97, 0.90 ), clamp( coreHot * ( 0.38 + 0.36 * uBeatPulse + 0.32 * uFever ), 0.0, 0.68 ) );

      float flare = uIntensity * ( 0.85 + 0.85 * uBeatPulse + 0.95 * uFever );
      float alpha = ( edgeSoft + coreHot ) * beamFalloff * groundFade * rays * hazeWave * flare;
      alpha = clamp( alpha, 0.0, 0.54 );

      gl_FragColor = vec4( beamCol, alpha );
    }
  `;

  const poolGeo = new THREE.PlaneGeometry(3.4, 2.5);
  poolGeo.rotateX(-Math.PI / 2);
  const poolTex = createLightPoolTexture();

  const spotlightRig = [];
  const spotlightCanGroups = [];
  const spotlightFloorPools = [];
  const spotMountXs = [-3.6, -2.2, -0.9, 0.9, 2.2, 3.6];

  spotMountXs.forEach((sx, sIdx) => {
    const canGroup = new THREE.Group();
    canGroup.name = `stage_spotlight_head_${sIdx}`;
    canGroup.rotation.order = 'YXZ';
    canGroup.position.set(sx, 7.08, 1.15);
    const basePitch = 0.62 + (sIdx % 2) * 0.08;
    const baseYaw = -sx * 0.095;
    canGroup.rotation.x = basePitch;
    canGroup.rotation.y = baseYaw;
    soundRigGroup.add(canGroup);
    spotlightCanGroups.push(canGroup);

    const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.38, 12), stageDarkSteelMat);
    canBody.rotation.x = Math.PI / 2;
    canGroup.add(canBody);

    const lensMat = new THREE.MeshBasicMaterial({ color: spotColors[sIdx], toneMapped: false });
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.15, 14),
      lensMat
    );
    lens.position.z = 0.20;
    canGroup.add(lens);

    const baseColor = new THREE.Color(spotColors[sIdx]);
    const coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: baseColor.clone() },
        uAccentColor: { value: new THREE.Color(0xffe042) },
        uIntensity: { value: 0.32 },
        uBeatPulse: { value: 0.0 },
        uFever: { value: 0.0 },
        uTime: { value: 0.0 },
        uPhase: { value: sIdx * 1.15 }
      },
      vertexShader: volSpotVertexShader,
      fragmentShader: volSpotFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      toneMapped: false
    });
    const coneMesh = new THREE.Mesh(volConeGeo, coneMat);
    coneMesh.name = `spotlight_volumetric_cone_${sIdx}`;
    coneMesh.position.z = 0.18;
    coneMesh.frustumCulled = false;
    coneMesh.layers.set(1);
    canGroup.add(coneMesh);

    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      color: spotColors[sIdx],
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    });
    const poolMesh = new THREE.Mesh(poolGeo, poolMat);
    poolMesh.name = `spotlight_floor_pool_${sIdx}`;
    poolMesh.position.set(sx * 1.25, 0.028, 5.2);
    poolMesh.layers.set(1);
    soundRigGroup.add(poolMesh);
    spotlightFloorPools.push(poolMesh);

    spotlightRig.push({
      index: sIdx,
      sx,
      canGroup,
      lensMat,
      coneMesh,
      coneMat,
      poolMesh,
      poolMat,
      baseColor,
      basePitch,
      baseYaw,
      sweepSpeed: 0.72 + (sIdx % 3) * 0.21,
      sweepAmpYaw: 0.34 + (sIdx % 2) * 0.12,
      sweepAmpPitch: 0.13 + ((sIdx + 1) % 2) * 0.05,
      phase: sIdx * 1.15,
      usePrimaryStrobe: sIdx % 2 === 1
    });
  });

  // 11B. GPU-Instanced Beat-Reactive Pyrotechnic Spark Bursts (Single InstancedMesh Draw Call)
  const PYRO_EMITTERS = [
    { x: -3.95, y: 0.96, z: 2.18, dirX: -0.28, dirY: 1.35, dirZ: 0.30 }, // Front Left Riser Edge
    { x:  3.95, y: 0.96, z: 2.18, dirX:  0.28, dirY: 1.35, dirZ: 0.30 }, // Front Right Riser Edge
    { x: -2.28, y: 0.96, z: 2.18, dirX: -0.16, dirY: 1.42, dirZ: 0.32 }, // Left DJ Booth Flank
    { x:  2.28, y: 0.96, z: 2.18, dirX:  0.16, dirY: 1.42, dirZ: 0.32 }, // Right DJ Booth Flank
    { x: -3.40, y: 4.55, z: 0.68, dirX: -0.38, dirY: 1.25, dirZ: 0.26 }, // Upper Left Sub Wing
    { x:  3.40, y: 4.55, z: 0.68, dirX:  0.38, dirY: 1.25, dirZ: 0.26 }  // Upper Right Sub Wing
  ];

  // Physical stage pyro mortar nozzles (brushed steel)
  PYRO_EMITTERS.forEach((em) => {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.24, 10), stageDarkSteelMat);
    nozzle.position.set(em.x, em.y - 0.08, em.z);
    nozzle.rotation.z = -em.dirX * 0.35;
    nozzle.rotation.x = em.dirZ * 0.30;
    soundRigGroup.add(nozzle);

    const muzzleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.018, 6, 12),
      stageGoldHardwareMat
    );
    muzzleRing.rotation.x = Math.PI / 2;
    muzzleRing.position.set(0, 0.12, 0);
    nozzle.add(muzzleRing);
  });

  const MAX_PYRO_SPARKS = 512;
  const pyroOriginArr = new Float32Array(MAX_PYRO_SPARKS * 3);
  const pyroVelArr = new Float32Array(MAX_PYRO_SPARKS * 3);
  const pyroLifeArr = new Float32Array(MAX_PYRO_SPARKS * 2);
  const pyroSeedArr = new Float32Array(MAX_PYRO_SPARKS * 3);

  for (let i = 0; i < MAX_PYRO_SPARKS; i++) {
    pyroLifeArr[i * 2] = -100.0;
    pyroLifeArr[i * 2 + 1] = 0.001;
    pyroSeedArr[i * 3] = 1.0;
    pyroSeedArr[i * 3 + 1] = 0.0;
    pyroSeedArr[i * 3 + 2] = 0.9;
  }

  const pyroBaseGeo = new THREE.OctahedronGeometry(1.0, 0);
  const pyroOriginAttr = new THREE.InstancedBufferAttribute(pyroOriginArr, 3);
  const pyroVelAttr = new THREE.InstancedBufferAttribute(pyroVelArr, 3);
  const pyroLifeAttr = new THREE.InstancedBufferAttribute(pyroLifeArr, 2);
  const pyroSeedAttr = new THREE.InstancedBufferAttribute(pyroSeedArr, 3);
  pyroOriginAttr.setUsage(THREE.DynamicDrawUsage);
  pyroVelAttr.setUsage(THREE.DynamicDrawUsage);
  pyroLifeAttr.setUsage(THREE.DynamicDrawUsage);
  pyroSeedAttr.setUsage(THREE.DynamicDrawUsage);

  pyroBaseGeo.setAttribute('aOrigin', pyroOriginAttr);
  pyroBaseGeo.setAttribute('aVelocity', pyroVelAttr);
  pyroBaseGeo.setAttribute('aLife', pyroLifeAttr);
  pyroBaseGeo.setAttribute('aSeed', pyroSeedAttr);

  const pyroSparkMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uFever: { value: 0.0 },
      uBeatPulse: { value: 0.0 },
      uStrobeColorA: { value: new THREE.Color(0xff3898) },
      uStrobeColorB: { value: new THREE.Color(0x24e5ff) }
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOrigin;
      attribute vec3 aVelocity;
      attribute vec2 aLife;
      attribute vec3 aSeed;

      uniform float uTime;
      uniform float uFever;
      uniform float uBeatPulse;

      varying float vLifeNorm;
      varying float vColorMode;
      varying float vFlickerSeed;
      varying float vCoreMask;

      void main() {
        float age = uTime - aLife.x;
        float maxAge = aLife.y;

        if ( age < 0.0 || age > maxAge || maxAge <= 0.001 ) {
          gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
          vLifeNorm = 1.0;
          vColorMode = 0.0;
          vFlickerSeed = 0.0;
          vCoreMask = 0.0;
          return;
        }

        float tNorm = clamp( age / maxAge, 0.0, 1.0 );
        float drag = aSeed.z;
        float expDrag = exp( -drag * age );
        float dragInt = ( 1.0 - expDrag ) / max( drag, 0.001 );
        vec3 gravity = vec3( 0.0, -9.8, 0.0 );

        vec3 sparkPos = aOrigin + aVelocity * dragInt + 0.5 * gravity * age * age;
        vec3 instVel = aVelocity * expDrag + gravity * age;

        // Skittering floor bounce across stage apron & wet asphalt
        if ( sparkPos.y < 0.06 ) {
          float pen = 0.06 - sparkPos.y;
          sparkPos.y = 0.06 + pen * 0.36;
          instVel.y = abs( instVel.y ) * 0.42;
        }

        float speed = length( instVel );
        vec3 velDir = speed > 0.05 ? ( instVel / speed ) : vec3( 0.0, 1.0, 0.0 );
        vec3 refAxis = abs( velDir.y ) < 0.94 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
        vec3 sideA = normalize( cross( refAxis, velDir ) );
        vec3 sideB = cross( velDir, sideA );

        float sizeFade = ( 1.0 - smoothstep( 0.42, 1.0, tNorm ) ) * aSeed.x * ( 1.0 + 0.20 * uFever + 0.12 * uBeatPulse );
        float streakLen = clamp( speed * 0.044, 0.06, 0.42 ) * sizeFade;
        float radius = 0.019 * sizeFade;

        vec3 localOffset = sideA * ( position.x * radius )
                         + sideB * ( position.z * radius )
                         + velDir * ( position.y * streakLen );

        vec4 mvPosition = modelViewMatrix * vec4( sparkPos + localOffset, 1.0 );
        gl_Position = projectionMatrix * mvPosition;

        vLifeNorm = tNorm;
        vColorMode = aSeed.y;
        vFlickerSeed = aLife.x * 19.3 + aSeed.x * 37.1;
        vCoreMask = clamp( 1.0 - abs( position.y ), 0.0, 1.0 );
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform float uTime;
      uniform float uFever;
      uniform vec3 uStrobeColorA;
      uniform vec3 uStrobeColorB;

      varying float vLifeNorm;
      varying float vColorMode;
      varying float vFlickerSeed;
      varying float vCoreMask;

      void main() {
        if ( vLifeNorm >= 0.995 ) discard;

        vec3 whiteHot = vec3( 1.0, 0.96, 0.78 );
        vec3 goldCore = vec3( 1.0, 0.76, 0.14 );
        vec3 orangeTail = vec3( 1.0, 0.34, 0.04 );
        vec3 emberRed = vec3( 0.85, 0.09, 0.05 );

        vec3 pyroCol = mix( whiteHot, goldCore, smoothstep( 0.0, 0.16, vLifeNorm ) );
        pyroCol = mix( pyroCol, orangeTail, smoothstep( 0.16, 0.56, vLifeNorm ) );
        pyroCol = mix( pyroCol, emberRed, smoothstep( 0.54, 1.0, vLifeNorm ) );

        vec3 neonTint = mix( uStrobeColorA, uStrobeColorB, step( 0.5, fract( vColorMode * 3.7 ) ) );
        float neonWeight = clamp( ( vColorMode > 0.74 ? 0.58 : 0.08 ) + uFever * 0.42, 0.0, 0.80 );
        vec3 finalCol = mix( pyroCol, mix( goldCore, neonTint, smoothstep( 0.04, 0.38, vLifeNorm ) ), neonWeight );

        finalCol = mix( finalCol, whiteHot, vCoreMask * 0.28 * ( 1.0 - vLifeNorm ) );

        float crackle = 0.72 + 0.28 * sin( uTime * 52.0 + vFlickerSeed );
        float alpha = ( 1.0 - smoothstep( 0.50, 1.0, vLifeNorm ) ) * crackle;

        gl_FragColor = vec4( finalCol * 1.28, clamp( alpha, 0.0, 1.0 ) );
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false
  });

  const pyroSparkMesh = new THREE.InstancedMesh(pyroBaseGeo, pyroSparkMat, MAX_PYRO_SPARKS);
  pyroSparkMesh.name = 'stage_pyro_sparks';
  pyroSparkMesh.frustumCulled = false;
  pyroSparkMesh.layers.set(1);

  const _identityMat4 = new THREE.Matrix4();
  for (let i = 0; i < MAX_PYRO_SPARKS; i++) {
    pyroSparkMesh.setMatrixAt(i, _identityMat4);
  }
  pyroSparkMesh.instanceMatrix.needsUpdate = true;
  soundRigGroup.add(pyroSparkMesh);

  let pyroClock = 0.0;
  let pyroCursor = 0;
  let pyroRngState = 133791;
  const _spotScratchCol = new THREE.Color();
  const _feverGoldCol = new THREE.Color(0xffe042);
  const _feverPinkCol = new THREE.Color(0xff3fb4);

  function nextPyroRand() {
    pyroRngState = (pyroRngState * 1664525 + 1013904223) >>> 0;
    return pyroRngState / 4294967296;
  }

  function triggerPyroBurst(intensity = 1.0, feverActive = false, emitterHint = -1) {
    const clampedIntensity = Math.max(0.25, Math.min(2.0, intensity || 1.0));
    const useAllSix = feverActive || clampedIntensity >= 1.1;
    const emitterCount = useAllSix ? PYRO_EMITTERS.length : 4;
    const sparksPerEmitter = Math.max(6, Math.min(34, Math.round((feverActive ? 20 : 14) * clampedIntensity)));
    const nowT = pyroClock;

    for (let e = 0; e < emitterCount; e++) {
      // For lighter regular beats, fire alternating stereo pairs to keep silhouettes dynamic
      if (!useAllSix && clampedIntensity < 0.72 && emitterHint >= 0 && ((e + emitterHint) & 1) !== 0) {
        continue;
      }
      const em = PYRO_EMITTERS[e];
      for (let s = 0; s < sparksPerEmitter; s++) {
        const idx = pyroCursor;
        pyroCursor = (pyroCursor + 1) % MAX_PYRO_SPARKS;

        const i3 = idx * 3;
        const i2 = idx * 2;
        const spreadA = (nextPyroRand() - 0.5) * 2.0;
        const spreadB = (nextPyroRand() - 0.5) * 2.0;
        const speed = (6.6 + nextPyroRand() * 5.2) * (0.85 + 0.30 * clampedIntensity) * (feverActive ? 1.16 : 1.0);

        pyroOriginArr[i3] = em.x + spreadA * 0.09;
        pyroOriginArr[i3 + 1] = em.y;
        pyroOriginArr[i3 + 2] = em.z + spreadB * 0.09;

        const vx = em.dirX + spreadA * 0.48;
        const vy = em.dirY + nextPyroRand() * 0.55;
        const vz = em.dirZ + spreadB * 0.42;
        const invLen = 1.0 / Math.max(0.001, Math.hypot(vx, vy, vz));

        pyroVelArr[i3] = vx * invLen * speed;
        pyroVelArr[i3 + 1] = vy * invLen * speed;
        pyroVelArr[i3 + 2] = vz * invLen * speed;

        pyroLifeArr[i2] = nowT + nextPyroRand() * 0.055;
        pyroLifeArr[i2 + 1] = (0.90 + nextPyroRand() * 0.68) * (feverActive ? 1.15 : 1.0);

        pyroSeedArr[i3] = (0.75 + nextPyroRand() * 0.62) * (feverActive ? 1.12 : 1.0);
        pyroSeedArr[i3 + 1] = nextPyroRand();
        pyroSeedArr[i3 + 2] = 0.55 + nextPyroRand() * 0.85;
      }
    }

    pyroOriginAttr.needsUpdate = true;
    pyroVelAttr.needsUpdate = true;
    pyroLifeAttr.needsUpdate = true;
    pyroSeedAttr.needsUpdate = true;
  }

  function updateSpotlights(elapsed, beatPulse = 0, bass = 0, strobeColorA = null, strobeColorB = null, strobeIntensity = 1.0, feverRatio = 0, reducedMotion = false) {
    const t = elapsed || 0;
    const bp = Math.max(0, Math.min(1.5, beatPulse || 0));
    const fever = Math.max(0, Math.min(1.0, feverRatio || 0));
    const strobe = Math.max(0.3, Math.min(2.0, strobeIntensity || 1.0));
    const speedScale = reducedMotion ? 0.0 : (1.0 + fever * 0.85 + Math.min(0.45, (bass || 0) * 0.35));
    const sweepTime = t * speedScale;

    for (let i = 0; i < spotlightRig.length; i++) {
      const sp = spotlightRig[i];
      const yawOsc = reducedMotion
        ? 0.0
        : Math.sin(sweepTime * sp.sweepSpeed + sp.phase) * sp.sweepAmpYaw * (1.0 + fever * 0.45);
      const pitchOsc = reducedMotion
        ? 0.0
        : Math.cos(sweepTime * (sp.sweepSpeed * 0.72) + sp.phase * 1.3) * sp.sweepAmpPitch * (1.0 + fever * 0.35);

      const pitch = sp.basePitch + pitchOsc - bp * (reducedMotion ? 0.0 : 0.045);
      const yaw = sp.baseYaw + yawOsc;

      sp.canGroup.rotation.x = pitch;
      sp.canGroup.rotation.y = yaw;

      // Analytical ray intersection of sweeping spotlight cone onto floor y = 0.028 (zero allocations)
      const sinP = Math.max(0.22, Math.sin(pitch));
      const cosP = Math.cos(pitch);
      const distToFloor = (7.08 - 0.028) / sinP;
      const hitX = sp.sx + cosP * Math.sin(yaw) * distToFloor;
      const hitZ = 1.15 + cosP * Math.cos(yaw) * distToFloor;

      sp.poolMesh.position.set(hitX, 0.028, hitZ);
      const poolScale = 0.94 + bp * 0.26 + fever * 0.28;
      sp.poolMesh.scale.set(poolScale, 1.0, poolScale * (1.05 + (1.0 - sinP) * 0.45));

      _spotScratchCol.copy(sp.baseColor);
      const targetStrobe = sp.usePrimaryStrobe ? strobeColorA : strobeColorB;
      if (targetStrobe && targetStrobe.isColor) {
        _spotScratchCol.lerp(targetStrobe, 0.52);
      }
      if (fever > 0.01) {
        _spotScratchCol.lerp((i & 1) === 0 ? _feverGoldCol : _feverPinkCol, fever * 0.38);
      }

      const u = sp.coneMat.uniforms;
      u.uColor.value.copy(_spotScratchCol);
      u.uAccentColor.value.copy((i & 1) === 0 ? _feverGoldCol : _feverPinkCol);
      u.uIntensity.value = (0.20 + 0.06 * strobe) * (reducedMotion ? 0.85 : 1.0);
      u.uBeatPulse.value = reducedMotion ? bp * 0.25 : bp;
      u.uFever.value = fever;
      u.uTime.value = t;

      sp.lensMat.color.copy(_spotScratchCol);
      sp.poolMat.color.copy(_spotScratchCol);
      sp.poolMat.opacity = Math.min(0.34, (0.14 + bp * 0.12 + fever * 0.10) * strobe);
    }

    // Sync twin hero stage PA truss towers (moving-head lenses, neon strips, volumetric beams)
    for (let i = 0; i < stageTrussTowers.length; i++) {
      stageTrussTowers[i].update(t, bp, bass, strobeColorA, strobeColorB, strobe, fever, reducedMotion);
    }

    // Pulse sculpted DJ booth gold/cyan EQ bars & deck LED rings cleanly on the music beat!
    const goldPulse = (1.18 + bp * 0.78 + Math.min(0.65, (bass || 0) * 0.52) + fever * 0.42) * Math.min(1.22, strobe);
    const cyanPulse = (1.12 + bp * 0.72 + fever * 0.48) * Math.min(1.22, strobe);
    for (let i = 0; i < boothGoldMats.length; i++) {
      boothGoldMats[i].emissiveIntensity = goldPulse;
    }
    for (let i = 0; i < boothCyanMats.length; i++) {
      boothCyanMats[i].emissiveIntensity = cyanPulse;
    }
  }

  function updatePyroSparks(dt, elapsed, beatPulse = 0, strobeColorA = null, strobeColorB = null, feverRatio = 0) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.0), 0.1);
    pyroClock += safeDt;

    const u = pyroSparkMat.uniforms;
    u.uTime.value = pyroClock;
    u.uBeatPulse.value = Math.max(0, Math.min(1.5, beatPulse || 0));
    u.uFever.value = Math.max(0, Math.min(1.0, feverRatio || 0));
    if (strobeColorA && strobeColorA.isColor) {
      u.uStrobeColorA.value.copy(strobeColorA);
    }
    if (strobeColorB && strobeColorB.isColor) {
      u.uStrobeColorB.value.copy(strobeColorB);
    }
  }

  // Static Ground Contact Shadow Decals beneath Transforming Boombox Stage
  const stageTruckContactShadow = createContactShadowDecal(9.2, 3.8, 0.75);
  stageTruckContactShadow.position.set(0, 0.005, 0.5);
  soundRigGroup.add(stageTruckContactShadow);

  [-4.15, 4.15].forEach((tx) => {
    const wingContactShadow = createContactShadowDecal(2.4, 2.4, 0.70);
    wingContactShadow.position.set(tx, 0.005, 0.5);
    soundRigGroup.add(wingContactShadow);
  });

  // Stage road equipment flight cases on stage flanks (upgraded brushed-metal PBR)
  [-4.15, 4.15].forEach((fx) => {
    const stageCase = createFlightCase(0.9, 0.7, 0.7, 0x343a46, 'KRONOS SOUND');
    stageCase.position.set(fx, 0.35, 2.22);
    stageCase.rotation.y = fx > 0 ? -0.22 : 0.22;
    soundRigGroup.add(stageCase);
  });

  let lastUpdateTime = performance.now();
  let canvasUpdateAccum = 1.0;

  function updateStageDisplays(freqData, bass, beatPulse, dtArg) {
    const now = performance.now();
    const dt = dtArg !== undefined ? dtArg : Math.min((now - lastUpdateTime) * 0.001, 0.05) || 0.016;
    lastUpdateTime = now;

    const targetL = -0.75 + Math.min(1.50, Math.pow(bass * 1.15 + beatPulse * 0.40, 1.2) * 1.35);
    const rightHighEnergy = freqData ? (freqData[12] || 100) / 255 : 0.4;
    const targetR = -0.75 + Math.min(1.50, Math.pow(bass * 0.95 + rightHighEnergy * 0.65, 1.2) * 1.35);

    const safeDt = Math.min(dt, 0.033);
    const aL = kSpring * (targetL - vuBallistics.angleL) - cDamp * vuBallistics.velL;
    vuBallistics.velL += aL * safeDt;
    vuBallistics.angleL += vuBallistics.velL * safeDt;

    const aR = kSpring * (targetR - vuBallistics.angleR) - cDamp * vuBallistics.velR;
    vuBallistics.velR += aR * safeDt;
    vuBallistics.angleR += vuBallistics.velR * safeDt;

    brassHorns.forEach(({ hGroup, baseScale }) => {
      const pump = baseScale * (1.0 + beatPulse * 0.08 + bass * 0.06);
      hGroup.scale.setScalar(pump);
    });

    // Throttled to <= 20 Hz (0.055s = 18.18 Hz) with zero ctx.shadowBlur in per-frame EQ/VU canvas redraws
    const STAGE_DISPLAY_THROTTLE_SEC = 0.055;
    canvasUpdateAccum += safeDt;
    if (canvasUpdateAccum < STAGE_DISPLAY_THROTTLE_SEC) return;
    canvasUpdateAccum = 0;

    // A. Update 20-Column Segmented Equalizer Display
    eqCtx.fillStyle = '#080812';
    eqCtx.fillRect(0, 0, 1024, 384);

    for (let c = 0; c < numCols; c++) {
      let rawVal = 0.45;
      if (freqData && freqData.length > 0) {
        const binIdx = Math.floor(Math.pow(c / numCols, 1.4) * (freqData.length * 0.65));
        rawVal = freqData[binIdx] / 255;
      }
      const centerFactor = 1.0 - Math.abs(c - numCols * 0.45) / (numCols * 0.7);
      const targetAmp = Math.min(1.0, rawVal * 0.82 + centerFactor * 0.32 + beatPulse * 0.28);
      const activeSegs = Math.max(1, Math.floor(targetAmp * numSegs));

      if (activeSegs >= peakLevels[c]) {
        peakLevels[c] = activeSegs;
        peakHoldTimers[c] = 12;
      } else {
        if (peakHoldTimers[c] > 0) {
          peakHoldTimers[c]--;
        } else {
          peakLevels[c] = Math.max(0, peakLevels[c] - 0.35);
        }
      }

      const x = startX + c * (colW + colGap);

      for (let s = 0; s < numSegs; s++) {
        const y = baseY - s * (segH + segGap);
        const isActive = s < activeSegs;

        if (isActive) {
          if (s < 4) {
            eqCtx.fillStyle = '#00f5ff';
          } else if (s < 8) {
            eqCtx.fillStyle = '#2ef064';
          } else if (s < 11) {
            eqCtx.fillStyle = '#ffdd00';
          } else {
            eqCtx.fillStyle = '#ff204e';
          }
          eqCtx.fillRect(x, y, colW, segH);
        } else {
          eqCtx.fillStyle = '#101422';
          eqCtx.fillRect(x, y, colW, segH);
          eqCtx.strokeStyle = 'rgba(28, 38, 58, 0.6)';
          eqCtx.lineWidth = 1;
          eqCtx.strokeRect(x + 0.5, y + 0.5, colW - 1, segH - 1);
        }
      }

      const pIdx = Math.floor(peakLevels[c]);
      if (pIdx > 0 && pIdx < numSegs) {
        const py = baseY - pIdx * (segH + segGap);
        eqCtx.fillStyle = '#ffffff';
        eqCtx.fillRect(x, py, colW, 4);
      }
    }
    eqTex.needsUpdate = true;

    // B. Update Dual Analog VU Meters with Cached Radial Gradients
    vuCtx.fillStyle = '#100d1c';
    vuCtx.fillRect(0, 0, 1024, 360);

    const vuCenters = [
      { cx: 256, label: 'CH-L // MASTER', angle: vuBallistics.angleL, grad: cachedVuGradL },
      { cx: 768, label: 'CH-R // BASS', angle: vuBallistics.angleR, grad: cachedVuGradR }
    ];

    vuCenters.forEach(({ cx, label, angle, grad }) => {
      vuCtx.fillStyle = grad;
      vuCtx.fillRect(cx - 225, 20, 450, 315);

      vuCtx.lineWidth = 8;
      vuCtx.strokeStyle = '#08060e';
      vuCtx.strokeRect(cx - 225, 20, 450, 315);

      const cy = 310;
      const rScale = 195;

      // Normal Arc (-20 dB to 0 dB)
      vuCtx.strokeStyle = '#0a0812';
      vuCtx.lineWidth = 5;
      vuCtx.beginPath();
      vuCtx.arc(cx, cy, rScale, -Math.PI * 0.5 - 0.75, -Math.PI * 0.5 + 0.28);
      vuCtx.stroke();

      // Red Overload Arc (0 dB to +3 dB)
      vuCtx.strokeStyle = '#d62020';
      vuCtx.lineWidth = 8;
      vuCtx.beginPath();
      vuCtx.arc(cx, cy, rScale, -Math.PI * 0.5 + 0.28, -Math.PI * 0.5 + 0.72);
      vuCtx.stroke();

      const ticks = [
        { a: -0.75, txt: '-20' },
        { a: -0.52, txt: '-10' },
        { a: -0.32, txt: '-7' },
        { a: -0.15, txt: '-5' },
        { a: 0.05, txt: '-3' },
        { a: 0.28, txt: '0' },
        { a: 0.50, txt: '+1' },
        { a: 0.72, txt: '+3' }
      ];

      vuCtx.font = 'bold 15px monospace';
      vuCtx.textAlign = 'center';

      ticks.forEach(({ a, txt }) => {
        const rad = -Math.PI * 0.5 + a;
        const x1 = cx + Math.cos(rad) * (rScale - 4);
        const y1 = cy + Math.sin(rad) * (rScale - 4);
        const x2 = cx + Math.cos(rad) * (rScale + 12);
        const y2 = cy + Math.sin(rad) * (rScale + 12);
        const isRed = a >= 0.28;

        vuCtx.strokeStyle = isRed ? '#d62020' : '#0c0a14';
        vuCtx.lineWidth = isRed ? 4 : 3;
        vuCtx.beginPath();
        vuCtx.moveTo(x1, y1);
        vuCtx.lineTo(x2, y2);
        vuCtx.stroke();

        const tx = cx + Math.cos(rad) * (rScale - 22);
        const ty = cy + Math.sin(rad) * (rScale - 22);
        vuCtx.fillStyle = isRed ? '#a61212' : '#0c0a14';
        vuCtx.fillText(txt, tx, ty);
      });

      vuCtx.font = '900 28px serif';
      vuCtx.fillStyle = '#0c0a14';
      vuCtx.fillText('VU', cx, 155);

      vuCtx.font = 'bold 13px sans-serif';
      vuCtx.fillStyle = '#3a2e10';
      vuCtx.fillText(label, cx, 185);

      // Bouncing needle with soft drop shadow
      const nRad = -Math.PI * 0.5 + angle;
      const nLen = 205;

      vuCtx.strokeStyle = 'rgba(60, 35, 10, 0.35)';
      vuCtx.lineWidth = 5;
      vuCtx.beginPath();
      vuCtx.moveTo(cx + 4, cy + 4);
      vuCtx.lineTo(cx + Math.cos(nRad) * nLen + 4, cy + Math.sin(nRad) * nLen + 4);
      vuCtx.stroke();

      vuCtx.strokeStyle = '#08060d';
      vuCtx.lineWidth = 4;
      vuCtx.beginPath();
      vuCtx.moveTo(cx, cy);
      vuCtx.lineTo(cx + Math.cos(nRad) * nLen, cy + Math.sin(nRad) * nLen);
      vuCtx.stroke();

      vuCtx.fillStyle = '#0c0a14';
      vuCtx.beginPath();
      vuCtx.arc(cx, cy, 18, 0, Math.PI * 2);
      vuCtx.fill();
      vuCtx.fillStyle = '#9e96aa';
      vuCtx.beginPath();
      vuCtx.arc(cx, cy, 6, 0, Math.PI * 2);
      vuCtx.fill();
    });
    vuTex.needsUpdate = true;

  }

  turntablePlatters.forEach((p) => mergeStaticGroupMeshes(p));
  wooferCones.forEach((w) => mergeStaticGroupMeshes(w));
  brassHorns.forEach(({ hGroup }) => mergeStaticGroupMeshes(hGroup));

  const preservedStageSet = new Set([
    djBoothAnchor,
    ...stageTrussTowers.map((t) => t.group),
    ...turntablePlatters,
    ...wooferCones,
    ...brassHorns.map((h) => h.hGroup),
    ...spotlightCanGroups,
    ...spotlightFloorPools,
    lowerLedStrip,
    upperLedStrip,
    pyroSparkMesh,
    eqScreen,
    vuPanel,
    marqueePlane
  ]);
  mergeStaticGroupMeshes(soundRigGroup, (obj) => preservedStageSet.has(obj));

  return {
    soundRigGroup,
    djAnchor,
    djBoothAnchor,
    djBoothReadyPromise,
    stageTrussTowers,
    leftWingTower,
    rightWingTower,
    wooferCones,
    platters: turntablePlatters,
    updateStageDisplays,
    updateSpotlights,
    updatePyroSparks,
    triggerPyroBurst,
    spotlightRig,
    pyroSparkMesh
  };
}


export const createBoomboxStage = buildBoomboxStage;
