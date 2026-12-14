// BLACK ASPHALT: WRECKAGE — Dramatic Golden-Dusk / Midnight Storm / Amber Heat Brutalist Viaduct Arena
// Features multi-stop Rayleigh/Mie atmospheric scattering sky dome with backlit storm-break clouds,
// live PMREM IBL, warm golden sunset key + cool indigo rim lighting, diagonal volumetric pier sun shafts,
// overhead sodium-vapor floodlight cones, foreground raindrop/mist bokeh motes, weathered concrete &
// rain-streaked steel containers, Blender 4.5 overpass piers, and live C++20 3-Bounce GI & 3D SH Probes.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildViaductStaticData } from './viaduct-geo.js';
import {
  GLSL_SAMPLE_GI_LIGHTMAP,
  GLSL_SAMPLE_SH_PROBES,
  attachSHProbeGI
} from './gi-runtime.js';

// --- Live Switchable Atmospheric Presets (Syncs Sky, PMREM IBL, Lights, Shafts, Fog & Wet Asphalt!) ---
export const ATMOSPHERE_PRESETS = [
  {
    id: 'golden-dusk',
    label: 'Golden Dusk',
    sunDir: new THREE.Vector3(0.46, 0.14, -0.87).normalize(),
    sunColor: new THREE.Color(2.95, 1.08, 0.30),
    horizonColor: new THREE.Color(2.25, 0.54, 0.10),
    midColor: new THREE.Color(0.24, 0.14, 0.38),
    zenithColor: new THREE.Color(0.024, 0.068, 0.24),
    cloudLitColor: new THREE.Color(2.45, 0.88, 0.24),
    cloudDarkColor: new THREE.Color(0.042, 0.062, 0.155),
    keyLightHex: 0xff9a3e,
    keyLightIntensity: 3.45,
    rimLightHex: 0x5898ff,
    rimLightIntensity: 1.65,
    hemiSkyHex: 0x4c78cc,
    hemiGroundHex: 0x161b2a,
    hemiIntensity: 0.78,
    fogHex: 0x0b101d,
    fogDensity: 0.0038,
    shaftColorA: new THREE.Color(1.45, 0.62, 0.16),
    shaftColorB: new THREE.Color(2.05, 1.05, 0.36),
    shaftStrength: 1.35,
    heatShimmer: 0.38,
    postWarmth: 0.03,
    postExposureEV: 0.12,
    wireAccent: 0xffa84c,
    wireSecondary: 0x72c8ff
  },
  {
    id: 'midnight-storm',
    label: 'Midnight Storm',
    sunDir: new THREE.Vector3(-0.42, 0.26, -0.86).normalize(),
    sunColor: new THREE.Color(0.95, 1.42, 2.25),
    horizonColor: new THREE.Color(0.24, 0.44, 0.82),
    midColor: new THREE.Color(0.065, 0.145, 0.34),
    zenithColor: new THREE.Color(0.016, 0.042, 0.14),
    cloudLitColor: new THREE.Color(0.55, 0.82, 1.25),
    cloudDarkColor: new THREE.Color(0.025, 0.042, 0.11),
    keyLightHex: 0x9ac6ff,
    keyLightIntensity: 2.85,
    rimLightHex: 0xff8e32,
    rimLightIntensity: 1.45,
    hemiSkyHex: 0x4872b8,
    hemiGroundHex: 0x141824,
    hemiIntensity: 0.76,
    fogHex: 0x080f1e,
    fogDensity: 0.0044,
    shaftColorA: new THREE.Color(0.52, 0.82, 1.32),
    shaftColorB: new THREE.Color(1.38, 0.78, 0.28),
    shaftStrength: 1.15,
    heatShimmer: 0.05,
    postWarmth: -0.14,
    postExposureEV: 0.16,
    wireAccent: 0x74caff,
    wireSecondary: 0xffb258
  },
  {
    id: 'amber-heat',
    label: 'Amber Heat',
    sunDir: new THREE.Vector3(0.54, 0.12, -0.83).normalize(),
    sunColor: new THREE.Color(3.25, 1.28, 0.28),
    horizonColor: new THREE.Color(2.45, 0.78, 0.14),
    midColor: new THREE.Color(0.62, 0.22, 0.14),
    zenithColor: new THREE.Color(0.09, 0.07, 0.16),
    cloudLitColor: new THREE.Color(2.35, 0.96, 0.26),
    cloudDarkColor: new THREE.Color(0.12, 0.07, 0.10),
    keyLightHex: 0xffa838,
    keyLightIntensity: 3.65,
    rimLightHex: 0x5c8ab8,
    rimLightIntensity: 1.25,
    hemiSkyHex: 0xaa6c3c,
    hemiGroundHex: 0x241612,
    hemiIntensity: 0.82,
    fogHex: 0x1d120e,
    fogDensity: 0.0044,
    shaftColorA: new THREE.Color(1.72, 0.78, 0.18),
    shaftColorB: new THREE.Color(2.25, 1.24, 0.38),
    shaftStrength: 1.48,
    heatShimmer: 1.0,
    postWarmth: 0.18,
    postExposureEV: 0.08,
    wireAccent: 0xffbe52,
    wireSecondary: 0xff6238
  }
];

// --- Geometry Helpers ---
function prepGeo(geo, matrix = null) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  if (!g.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.25;
      uvs[i * 2 + 1] = pos.getY(i) * 0.25 + pos.getZ(i) * 0.25;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'aLayer') {
      g.deleteAttribute(key);
    }
  }
  geo.dispose();
  return g;
}

function makeMat4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function buildBufferGeoFromStatic(part, withUv2 = false) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(part.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(part.uvs, 2));
  if (withUv2 && part.uv2s) {
    geo.setAttribute('uv2', new THREE.BufferAttribute(part.uv2s, 2));
  }
  geo.setIndex(new THREE.BufferAttribute(part.indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

function extractGLBPrimitivesByMaterial(gltf) {
  const byMat = new Map();
  if (!gltf?.scene) return byMat;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const matName = obj.material?.name || 'default';
    const g = obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    if (!byMat.has(matName)) byMat.set(matName, []);
    byMat.get(matName).push(g);
  });
  const merged = new Map();
  for (const [matName, geos] of byMat.entries()) {
    if (geos.length === 1) {
      merged.set(matName, geos[0]);
    } else {
      const m = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      merged.set(matName, m);
    }
  }
  return merged;
}

// --- Procedural Weathered Hazard Chevron Stripe Texture for Pier Plinth Bumpers ---
function createHazardChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, 256, 64);

  // Diagonal weathered industrial hazard stripes
  ctx.fillStyle = '#c47e1c';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x - 8, 64);
    ctx.lineTo(x - 24, 64);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle grime & top/bottom dark steel bezel edges
  ctx.fillStyle = 'rgba(12, 14, 18, 0.72)';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 56, 256, 8);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(18, 16, 14, ${0.15 + Math.random() * 0.35})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 64, 2 + Math.random() * 5, 1 + Math.random() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  return tex;
}

// --- Destructible & Debris Profile Builders ---
function createJerseyBarrierGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.44, 0.0);
  shape.lineTo(0.44, 0.0);
  shape.lineTo(0.42, 0.16);
  shape.lineTo(0.24, 0.42);
  shape.lineTo(0.15, 1.16);
  shape.lineTo(-0.15, 1.16);
  shape.lineTo(-0.24, 0.42);
  shape.lineTo(-0.42, 0.16);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 4.1,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2
  });
  geo.translate(0, 0.05, -2.05);
  return geo;
}

function createConcreteSlabGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.72, -0.45);
  shape.lineTo(0.18, -0.58);
  shape.lineTo(0.76, -0.18);
  shape.lineTo(0.58, 0.48);
  shape.lineTo(-0.22, 0.62);
  shape.lineTo(-0.82, 0.16);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 1
  });
  geo.center();
  return geo;
}

function createArmorShardGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.22);
  shape.lineTo(0.45, -0.32);
  shape.lineTo(0.62, 0.14);
  shape.lineTo(-0.24, 0.34);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 1
  });
  geo.center();
  return geo;
}

function createOverchargeCoreGeo() {
  const shape = new THREE.Shape();
  const r = 0.62;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.10,
    bevelSegments: 2
  });
  geo.center();
  return geo;
}

// --- Triplanar Weathered Board-Formed Concrete PBR + Golden-Dusk Grazing Light + C++ GI ---
function createBrutalistConcreteMaterial(sharedUniforms, giRuntime, mode = 'lightmap') {
  const isLightmap = mode === 'lightmap';
  const mat = new THREE.MeshStandardMaterial({
    color: 0x8a8f98,
    roughness: 0.80,
    metalness: 0.06,
    envMapIntensity: 1.18
  });

  mat.customProgramCacheKey = () => (isLightmap ? 'ba-v3-concrete-gi-lm-v1' : 'ba-v3-concrete-gi-sh-v1');

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = sharedUniforms.uWetness;
    shader.uniforms.uLightning = sharedUniforms.uLightning;
    shader.uniforms.uConcreteMap = sharedUniforms.uConcreteMap;
    shader.uniforms.uConcreteNormalMap = sharedUniforms.uConcreteNormalMap;
    shader.uniforms.uConcreteRoughMap = sharedUniforms.uConcreteRoughMap;
    shader.uniforms.uHasConcretePbr = sharedUniforms.uHasConcretePbr;

    if (giRuntime) {
      const gu = giRuntime.uniforms;
      shader.uniforms.uGiIntensity = gu.uGiIntensity;
      shader.uniforms.uGiEnabled = gu.uGiEnabled;
      if (isLightmap) {
        shader.uniforms.uGiIrradiance = gu.uGiIrradiance;
        shader.uniforms.uGiDirection = gu.uGiDirection;
      } else {
        shader.uniforms.uGiSh0 = gu.uGiSh0;
        shader.uniforms.uGiShX = gu.uGiShX;
        shader.uniforms.uGiShY = gu.uGiShY;
        shader.uniforms.uGiShZ = gu.uGiShZ;
        shader.uniforms.uGiProbeMin = gu.uGiProbeMin;
        shader.uniforms.uGiProbeMax = gu.uGiProbeMax;
      }
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        ${isLightmap ? 'attribute vec2 uv2;\nvarying vec2 vGiUv2;' : ''}
        varying vec3 vArenaWPos;
        varying vec3 vArenaWNorm;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        ${isLightmap ? 'vGiUv2 = uv2;' : ''}
        vec4 arenaWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          arenaWp = instanceMatrix * arenaWp;
        #endif
        arenaWp = modelMatrix * arenaWp;
        vArenaWPos = arenaWp.xyz;
        mat3 arenaNMat = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          arenaNMat = arenaNMat * mat3(instanceMatrix);
        #endif
        vArenaWNorm = normalize(arenaNMat * objectNormal);
        `
      );

    const giSnippet = isLightmap ? GLSL_SAMPLE_GI_LIGHTMAP : GLSL_SAMPLE_SH_PROBES;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uWetness;
        uniform float uLightning;
        uniform sampler2D uConcreteMap;
        uniform sampler2D uConcreteNormalMap;
        uniform sampler2D uConcreteRoughMap;
        uniform float uHasConcretePbr;
        uniform float uGiIntensity;
        uniform float uGiEnabled;
        ${isLightmap ? 'varying vec2 vGiUv2;' : ''}
        varying vec3 vArenaWPos;
        varying vec3 vArenaWNorm;
        ${giSnippet}

        float cHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.12);
          return fract(p.x * p.y);
        }
        float cNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x),
            mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void sampleConcreteTriplanarPBR(
          vec3 wp, vec3 wn,
          out vec3 outAlbedo, out vec3 outBumpedWN, out float outRough
        ) {
          vec3 aw = pow(abs(wn), vec3(6.0));
          aw /= max(aw.x + aw.y + aw.z, 1e-4);

          const float scale = 0.165;
          const float nStr = 0.96;

          vec3 col = vec3(0.0);
          float rgh = 0.0;
          vec3 nAccum = vec3(0.0);

          if (aw.x > 0.02) {
            vec2 uvX = wp.zy * scale;
            col += texture2D(uConcreteMap, uvX).rgb * aw.x;
            rgh += texture2D(uConcreteRoughMap, uvX).r * aw.x;
            vec3 tn = texture2D(uConcreteNormalMap, uvX).xyz * 2.0 - 1.0;
            tn.xy *= nStr;
            vec3 wnX = vec3(wn.x, tn.y + wn.y, tn.x * sign(wn.x) + wn.z);
            nAccum += normalize(wnX) * aw.x;
          }
          if (aw.y > 0.02) {
            vec2 uvY = wp.xz * scale;
            col += texture2D(uConcreteMap, uvY).rgb * aw.y;
            rgh += texture2D(uConcreteRoughMap, uvY).r * aw.y;
            vec3 tn = texture2D(uConcreteNormalMap, uvY).xyz * 2.0 - 1.0;
            tn.xy *= nStr;
            vec3 wnY = vec3(tn.x + wn.x, wn.y, -tn.y * sign(wn.y) + wn.z);
            nAccum += normalize(wnY) * aw.y;
          }
          if (aw.z > 0.02) {
            vec2 uvZ = wp.xy * scale;
            col += texture2D(uConcreteMap, uvZ).rgb * aw.z;
            rgh += texture2D(uConcreteRoughMap, uvZ).r * aw.z;
            vec3 tn = texture2D(uConcreteNormalMap, uvZ).xyz * 2.0 - 1.0;
            tn.xy *= nStr;
            vec3 wnZ = vec3(tn.x * sign(wn.z) + wn.x, tn.y + wn.y, wn.z);
            nAccum += normalize(wnZ) * aw.z;
          }

          outAlbedo = col;
          outRough = clamp(rgh, 0.30, 0.94);
          outBumpedWN = normalize(mix(wn, normalize(nAccum), uHasConcretePbr));
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 _cGeomWN = normalize(vArenaWNorm);
        if (!gl_FrontFacing) _cGeomWN = -_cGeomWN;
        vec3 _cTexAlb;
        vec3 _cBumpWN;
        float _cTexRough;
        sampleConcreteTriplanarPBR(vArenaWPos, _cGeomWN, _cTexAlb, _cBumpWN, _cTexRough);

        float macroVar = cNoise(vec2((vArenaWPos.x + vArenaWPos.z) * 0.13, vArenaWPos.y * 0.11));
        float rainStreak = cNoise(vec2((vArenaWPos.x - vArenaWPos.z) * 1.25, vArenaWPos.y * 0.14));
        float wetLower = 1.0 - smoothstep(0.15, 2.95 + uWetness * 1.4, vArenaWPos.y);

        vec3 concreteAlbedo = _cTexAlb * mix(0.86, 1.18, macroVar);
        concreteAlbedo *= mix(1.0, 0.76, smoothstep(0.46, 0.86, rainStreak) * (0.40 + 0.56 * uWetness));
        concreteAlbedo *= mix(1.0, 0.56, wetLower);

        diffuseColor.rgb *= concreteAlbedo * 1.28;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float wetZoneR = 1.0 - smoothstep(0.08, 3.2 + uWetness * 1.6, vArenaWPos.y);
        float rainSheen = cNoise(vec2((vArenaWPos.x + vArenaWPos.z) * 0.62, vArenaWPos.y * 0.22));
        float baseR = mix(0.78, _cTexRough, uHasConcretePbr);
        roughnessFactor = mix(baseR, 0.16, clamp(wetZoneR * 0.86 + uWetness * 0.36 * rainSheen, 0.0, 0.88));
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        vec3 _cBumpViewN = normalize(mat3(viewMatrix) * _cBumpWN);
        normal = normalize(mix(normal, _cBumpViewN, 0.88));
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        isLightmap
          ? /* glsl */ `
          {
            float giBakedAO = 1.0;
            vec3 giIrrad = sampleGILightmap(vGiUv2, _cGeomWN, _cBumpWN, giBakedAO);
            if (uGiEnabled > 0.5) {
              // Preserve dramatic golden-dusk directional sun & cool indigo sky IBL while adding 3-bounce C++ GI!
              irradiance *= mix(0.42, 0.78, giBakedAO);
              iblIrradiance *= mix(0.46, 0.84, giBakedAO);
              irradiance += giIrrad * (uGiIntensity * 0.82);
              radiance *= mix(0.55, 1.0, giBakedAO);
              radiance += (giIrrad * 0.318309886) * (uGiIntensity * 0.22) * (1.0 - roughnessFactor * 0.60);
            } else {
              irradiance *= 0.45;
              iblIrradiance *= 0.42;
              radiance *= 0.62;
            }
          }
          #include <lights_fragment_end>
          `
          : /* glsl */ `
          {
            vec3 probeIrrad = sampleGISHProbes(vArenaWPos, _cBumpWN);
            if (uGiEnabled > 0.5) {
              irradiance *= 0.58;
              iblIrradiance *= 0.68;
              irradiance += probeIrrad * (uGiIntensity * 0.76);
              radiance += (probeIrrad * 0.318309886) * (uGiIntensity * 0.22) * (1.0 - roughnessFactor * 0.58);
            } else {
              irradiance *= 0.45;
              iblIrradiance *= 0.42;
              radiance *= 0.62;
            }
          }
          #include <lights_fragment_end>
          `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.28, 0.38, 0.62) * uLightning * smoothstep(3.0, 16.0, vArenaWPos.y) * 0.48;
        `
      );
  };

  return mat;
}

// --- Multi-Stop Rayleigh/Mie Golden-Dusk / Storm-Break Atmospheric Scattering Sky Dome + Live PMREM IBL ---
function buildAtmosphericSkyAndPMREM(renderer, scene, sharedUniforms, initialPreset) {
  const skyGeo = new THREE.SphereGeometry(280, 40, 24);

  const skyUniforms = {
    uTime: sharedUniforms.uTime,
    uLightning: sharedUniforms.uLightning,
    uWetness: sharedUniforms.uWetness,
    uSunDir: { value: initialPreset.sunDir.clone() },
    uSunCol: { value: initialPreset.sunColor.clone() },
    uHorizonCol: { value: initialPreset.horizonColor.clone() },
    uMidCol: { value: initialPreset.midColor.clone() },
    uZenithCol: { value: initialPreset.zenithColor.clone() },
    uCloudLitCol: { value: initialPreset.cloudLitColor.clone() },
    uCloudDarkCol: { value: initialPreset.cloudDarkColor.clone() }
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLightning;
      uniform float uWetness;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uHorizonCol;
      uniform vec3 uMidCol;
      uniform vec3 uZenithCol;
      uniform vec3 uCloudLitCol;
      uniform vec3 uCloudDarkCol;
      varying vec3 vDir;

      float sHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 37.21);
        return fract(p.x * p.y);
      }

      float sNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
          mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float cloudFbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        const mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * sNoise(p);
          p = rot * p * 2.04 + vec2(1.7, 3.1);
          a *= 0.50;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 sunD = normalize(uSunDir);
        float y = d.y;
        float h = clamp(y, 0.0, 1.0);

        // Multi-stop Rayleigh vertical twilight gradient: blazing molten amber-crimson horizon -> twilight violet -> deep cobalt storm zenith!
        vec3 sky = mix(uHorizonCol, uMidCol, smoothstep(0.0, 0.18, h));
        sky = mix(sky, uZenithCol, smoothstep(0.14, 0.52, h));

        // Azimuthal horizon glow peaking strongly toward setting sun / moonbreak
        float sunDot = max(dot(d, sunD), 0.0);
        float horizBand = exp(-abs(y - 0.035) * 11.5);
        float sunAzimuth = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sunD.x, 0.0, sunD.z))), 0.0), 2.2);
        sky += uSunCol * horizBand * (0.24 + 0.92 * sunAzimuth);

        // Multi-lobe Henyey-Greenstein solar aureole & low desert-highway twilight sun disc
        float mieWide = pow(sunDot, 4.5) * 0.58;
        float mieTight = pow(sunDot, 32.0) * 1.35;
        float sunDisc = smoothstep(0.9980, 0.9993, sunDot) * 4.5;
        sky += uSunCol * (mieWide + mieTight + sunDisc) * smoothstep(-0.03, 0.07, y);

        // Dramatic sculpted storm-break twilight clouds visible right through the viaduct arches (y = 0.04..0.55)!
        if (y > 0.012) {
          float planeT = 1.0 / (y + 0.22);
          vec2 cUv = d.xz * planeT * 0.56 + vec2(uTime * 0.011, -uTime * 0.007);
          float warp = cloudFbm(cUv * 0.72 + vec2(2.3, -1.1));
          float n1 = cloudFbm(cUv + vec2(warp * 0.95, -warp * 0.65));
          float n2 = cloudFbm(cUv * 2.35 - vec2(uTime * 0.018, warp * 0.45));
          float density = smoothstep(0.32, 0.72, n1 * 0.68 + n2 * 0.32);
          float edgeRim = smoothstep(0.24, 0.50, n1 * 0.68 + n2 * 0.32) * (1.0 - smoothstep(0.52, 0.78, n1 * 0.68 + n2 * 0.32));
          float horizonFade = smoothstep(0.015, 0.08, y) * smoothstep(0.92, 0.42, y);

          float backlit = pow(max(sunDot, 0.0001), 2.4) * (1.45 - density * 0.55) + horizBand * 0.55 + edgeRim * 0.78;
          vec3 cCol = mix(uCloudDarkCol * 0.85, uCloudLitCol * 1.15, clamp(backlit * 1.12, 0.0, 1.4));
          cCol += vec3(0.75, 0.94, 1.45) * uLightning * (0.35 + 1.35 * density);

          sky = mix(sky, cCol, density * horizonFade * 0.88);
        }

        // Subtle urban sodium horizon haze tying into viaduct lights
        float cityDy = (y - 0.025) * 14.0;
        float cityGlow = exp(-(cityDy * cityDy)) * (0.6 + 0.4 * sin(atan(d.z, d.x) * 5.0 + 1.2));
        sky += vec3(0.55, 0.24, 0.08) * cityGlow * 0.30;

        // Smooth below-horizon continuation for crisp planar puddle reflections
        if (y < 0.0) {
          vec3 refHoriz = uHorizonCol * 0.55 + uSunCol * 0.25 * sunAzimuth;
          sky = mix(refHoriz, uZenithCol * 0.35, clamp(-y * 4.5, 0.0, 1.0));
        }

        // Airtight HDR clamp for NaN-safe reflections & bloom
        sky = clamp(max(sky, vec3(0.0)), vec3(0.0), vec3(14.0));
        gl_FragColor = vec4(sky, 1.0);
      }
    `
  });

  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  skyDome.userData.skipWireframe = true;
  scene.add(skyDome);

  let currentEnvRT = null;

  function bakePMREM(preset) {
    const p = preset || initialPreset;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const envSkyGeo = new THREE.SphereGeometry(60, 28, 18);
    const envSkyMat = skyMat.clone();
    envSkyMat.uniforms = {
      uTime: { value: 1.2 },
      uLightning: { value: 0.0 },
      uWetness: { value: 0.65 },
      uSunDir: { value: p.sunDir.clone() },
      uSunCol: { value: p.sunColor.clone() },
      uHorizonCol: { value: p.horizonColor.clone() },
      uMidCol: { value: p.midColor.clone() },
      uZenithCol: { value: p.zenithColor.clone() },
      uCloudLitCol: { value: p.cloudLitColor.clone() },
      uCloudDarkCol: { value: p.cloudDarkColor.clone() }
    };
    envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));

    // High-contrast sunset/sodium & cool sky key cards for razor-sharp car clearcoat & Fuchs wheel reflections!
    const stripGeo = new THREE.PlaneGeometry(20, 3.0);
    const warmCardMat = new THREE.MeshBasicMaterial({
      color: p.sunColor.clone().multiplyScalar(1.65),
      side: THREE.DoubleSide
    });
    const coolCardMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.rimLightHex).multiplyScalar(1.95),
      side: THREE.DoubleSide
    });
    const zenithCardMat = new THREE.MeshBasicMaterial({
      color: p.zenithColor.clone().multiplyScalar(3.2).add(new THREE.Color(0.28, 0.42, 0.72)),
      side: THREE.DoubleSide
    });

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const card = new THREE.Mesh(stripGeo, i % 2 === 0 ? warmCardMat : coolCardMat);
      card.position.set(Math.cos(a) * 26, 13.5, Math.sin(a) * 26);
      card.lookAt(0, 1.0, 0);
      envScene.add(card);
    }

    // Low blazing sunset reflection ribbon along sun direction so metallic car flanks gleam golden-amber!
    const sunsetBandGeo = new THREE.PlaneGeometry(36, 5.5);
    const sunsetBand = new THREE.Mesh(sunsetBandGeo, warmCardMat);
    sunsetBand.position.copy(p.sunDir).multiplyScalar(32);
    sunsetBand.position.y = Math.max(4.5, sunsetBand.position.y);
    sunsetBand.lookAt(0, 1.5, 0);
    envScene.add(sunsetBand);

    const topStripGeo = new THREE.PlaneGeometry(34, 7.5);
    const topStrip = new THREE.Mesh(topStripGeo, zenithCardMat);
    topStrip.position.set(0, 28, 0);
    topStrip.rotation.x = Math.PI * 0.5;
    envScene.add(topStrip);

    const nextRT = pmrem.fromScene(envScene, 0.028);
    scene.environment = nextRT.texture;
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = nextRT;

    envSkyGeo.dispose();
    envSkyMat.dispose();
    stripGeo.dispose();
    sunsetBandGeo.dispose();
    topStripGeo.dispose();
    warmCardMat.dispose();
    coolCardMat.dispose();
    zenithCardMat.dispose();
    pmrem.dispose();
  }

  bakePMREM(initialPreset);

  return {
    skyDome,
    skyUniforms,
    rebuildPMREM: (preset) => bakePMREM(preset),
    disposeEnv: () => {
      if (currentEnvRT) {
        currentEnvRT.dispose();
        currentEnvRT = null;
      }
    }
  };
}

// --- Destructible Pillar & Jersey Barrier Layout (100% Gameplay Physics Parity!) ---
export function getInitialDestructiblesLayout() {
  const pillars = [
    { x: -24, z: -24, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x:  24, z: -24, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x: -24, z:  24, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x:  24, z:  24, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x:   0, z: -48, radius: 1.78, height: 14.5, rotY: Math.PI * 0.5 },
    { x:   0, z:  48, radius: 1.78, height: 14.5, rotY: Math.PI * 0.5 },
    { x: -48, z:   0, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x:  48, z:   0, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x: -44, z: -44, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x:  44, z: -44, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x: -44, z:  44, radius: 1.78, height: 14.5, rotY: 0.0 },
    { x:  44, z:  44, radius: 1.78, height: 14.5, rotY: 0.0 }
  ];

  const barriers = [
    { x: -12, z: -36, yaw: 0.0 },
    { x:  12, z: -36, yaw: 0.0 },
    { x: -12, z:  36, yaw: 0.0 },
    { x:  12, z:  36, yaw: 0.0 },
    { x: -36, z: -12, yaw: Math.PI * 0.5 },
    { x: -36, z:  12, yaw: Math.PI * 0.5 },
    { x:  36, z: -12, yaw: Math.PI * 0.5 },
    { x:  36, z:  12, yaw: Math.PI * 0.5 },
    { x: -34, z: -34, yaw:  Math.PI * 0.25 },
    { x:  34, z: -34, yaw: -Math.PI * 0.25 },
    { x: -34, z:  34, yaw: -Math.PI * 0.25 },
    { x:  34, z:  34, yaw:  Math.PI * 0.25 },
    { x: -55, z: -22, yaw: Math.PI * 0.5 },
    { x:  55, z:  22, yaw: Math.PI * 0.5 },
    { x: -22, z:  55, yaw: 0.0 },
    { x:  22, z: -55, yaw: 0.0 }
  ];

  return { pillars, barriers };
}

// --- Perimeter Industrial Bays & Stacked 40ft Shipping Containers (Refined Weathered Rain-Streaked Palette!) ---
function getShippingContainerPlacements() {
  // Grounded desaturated maritime industrial tones (ZERO flat orange/muddy brick!)
  const palette = [
    0x2c4b68, // Rain-streaked maritime slate blue
    0x7c3428, // Weathered oxidized cargo crimson
    0x2a565a, // Deep dockyard teal-steel
    0x48545e, // Brushed battleship gunmetal
    0x4b5c49, // Weathered industrial olive
    0x8a5e2c  // Faded weathered ochre
  ];

  const items = [];
  let colorIdx = 0;
  const push = (x, y, z, rotY) => {
    items.push({ x, y, z, rotY, colorHex: palette[colorIdx++ % palette.length] });
  };

  const bayCoords = [-29, 29];
  for (const c of bayCoords) {
    push(c, 0.0, -73.0, Math.PI * 0.5);
    push(c, 0.0,  73.0, Math.PI * 0.5);
    push(-73.0, 0.0, c, 0.0);
    push( 73.0, 0.0, c, 0.0);
  }

  push(-29.2, 2.59, -73.1, Math.PI * 0.5 + 0.03);
  push( 28.8, 2.59,  73.1, Math.PI * 0.5 - 0.025);
  push(-73.1, 2.59,  29.2,  0.03);
  push( 73.1, 2.59, -28.8, -0.025);

  const diag = 58.55;
  push(-diag, 0.0, -diag, -Math.PI * 0.25);
  push( diag, 0.0, -diag,  Math.PI * 0.25);
  push( diag, 0.0,  diag, -Math.PI * 0.25);
  push(-diag, 0.0,  diag,  Math.PI * 0.25);
  push(-diag - 0.1, 2.59, -diag - 0.1, -Math.PI * 0.25 + 0.03);
  push( diag + 0.1, 2.59,  diag + 0.1, -Math.PI * 0.25 - 0.03);

  return items;
}

/**
 * Builds the brutalist viaduct arena with golden-dusk/storm atmospheric scattering,
 * directional sunset key + cool indigo rim lights, diagonal volumetric light shafts,
 * foreground raindrop bokeh, weathered steel/concrete PBR, and C++ 3-bounce GI.
 */
export function createBrutalistArena(renderer, scene, giRuntime = null, v2Assets = null) {
  const concreteSlots = v2Assets?.textures?.concreteShader;
  let activePresetIdx = 0;
  let activePreset = ATMOSPHERE_PRESETS[0];

  const sharedUniforms = {
    uTime: { value: 0.0 },
    uWetness: { value: 0.48 },
    uLightning: { value: 0.0 },
    uConcreteMap: concreteSlots ? concreteSlots.albedo.uniform : { value: null },
    uConcreteNormalMap: concreteSlots ? concreteSlots.normal.uniform : { value: null },
    uConcreteRoughMap: concreteSlots ? concreteSlots.rough.uniform : { value: null },
    uHasConcretePbr: concreteSlots ? concreteSlots.normal.loadedFlag : { value: 0.0 }
  };

  scene.fog = new THREE.FogExp2(activePreset.fogHex, activePreset.fogDensity);
  const { skyDome, skyUniforms, rebuildPMREM, disposeEnv } = buildAtmosphericSkyAndPMREM(
    renderer,
    scene,
    sharedUniforms,
    activePreset
  );

  // --- 3-Point Atmospheric Lighting Rig (Warm Sunset Key + Cool Cobalt-Indigo Rim + Sky/Ground Hemi) ---
  const hemiLight = new THREE.HemisphereLight(
    activePreset.hemiSkyHex,
    activePreset.hemiGroundHex,
    activePreset.hemiIntensity
  );
  scene.add(hemiLight);

  const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const shadowRes = isCoarsePointer ? 1024 : 2048;

  // Low-angle dramatic sunset/moon directional key casting crisp viaduct pier shadows!
  const keyLight = new THREE.DirectionalLight(activePreset.keyLightHex, activePreset.keyLightIntensity);
  keyLight.position.set(42, 26, -60);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.camera.near = 8;
  keyLight.shadow.camera.far = 175;
  const sSpan = 64;
  keyLight.shadow.camera.left = -sSpan;
  keyLight.shadow.camera.right = sSpan;
  keyLight.shadow.camera.top = sSpan;
  keyLight.shadow.camera.bottom = -sSpan;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.04;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Opposite cool cobalt-indigo sky rim light for sculptural warm-vs-cool contrast on cars & concrete!
  const rimLight = new THREE.DirectionalLight(activePreset.rimLightHex, activePreset.rimLightIntensity);
  rimLight.position.set(-40, 42, 52);
  scene.add(rimLight);

  // 2 Pooled Dynamic Combat PointLights
  const combatLightA = new THREE.PointLight(0xff7a22, 0, 42, 1.6);
  combatLightA.position.set(0, -20, 0);
  scene.add(combatLightA);

  const combatLightB = new THREE.PointLight(0xff2a1a, 0, 26, 1.7);
  combatLightB.position.set(0, -20, 0);
  scene.add(combatLightB);

  // --- Architectural PBR Materials ---
  const staticConcreteMat = createBrutalistConcreteMaterial(sharedUniforms, giRuntime, 'lightmap');
  const dynamicConcreteMat = createBrutalistConcreteMaterial(sharedUniforms, giRuntime, 'probes');

  const glbConcreteTex = v2Assets?.textures?.glbConcrete;
  const glbRustTex = v2Assets?.textures?.glbRustSteel;
  const glbContTex = v2Assets?.textures?.glbContainerSteel;

  const pierConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xa2a7b0,
    map: glbConcreteTex?.map || null,
    normalMap: glbConcreteTex?.normalMap || null,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: glbConcreteTex?.roughnessMap || null,
    roughness: 0.78,
    metalness: 0.05,
    envMapIntensity: 1.05
  });
  attachSHProbeGI(pierConcreteMat, giRuntime, {
    cacheKey: 'ba-v3-pier-conc-sh-v1',
    giScale: 0.90,
    specBounceScale: 0.26,
    ambientKeep: 0.56,
    iblKeep: 0.80
  });

  const pierSteelMat = new THREE.MeshStandardMaterial({
    color: 0x727a84,
    map: glbRustTex?.map || null,
    normalMap: glbRustTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: glbRustTex?.roughnessMap || null,
    roughness: 0.42,
    metalness: 0.86,
    envMapIntensity: 1.55
  });
  attachSHProbeGI(pierSteelMat, giRuntime, {
    cacheKey: 'ba-v3-pier-steel-sh-v1',
    giScale: 0.95,
    specBounceScale: 0.40,
    ambientKeep: 0.50,
    iblKeep: 0.85
  });

  // Rain-streaked metallic corrugated shipping containers catching golden sunset rim highlights!
  const containerPaintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: glbContTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: glbContTex?.roughnessMap || null,
    roughness: 0.36,
    metalness: 0.48,
    envMapIntensity: 1.85
  });
  attachSHProbeGI(containerPaintMat, giRuntime, {
    cacheKey: 'ba-v3-cont-paint-sh-v1',
    giScale: 1.05,
    specBounceScale: 0.38,
    ambientKeep: 0.54,
    iblKeep: 0.92
  });

  const containerSteelMat = new THREE.MeshStandardMaterial({
    color: 0x525a64,
    normalMap: glbContTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: glbContTex?.roughnessMap || null,
    roughness: 0.38,
    metalness: 0.88,
    envMapIntensity: 1.65
  });
  attachSHProbeGI(containerSteelMat, giRuntime, {
    cacheKey: 'ba-v3-cont-steel-sh-v1',
    giScale: 0.95,
    specBounceScale: 0.38,
    ambientKeep: 0.50,
    iblKeep: 0.85
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x4c5460,
    map: glbRustTex?.map || null,
    normalMap: glbRustTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: glbRustTex?.roughnessMap || null,
    roughness: 0.38,
    metalness: 0.86,
    envMapIntensity: 1.55
  });
  attachSHProbeGI(steelMat, giRuntime, {
    cacheKey: 'ba-v3-steel-sh-v1',
    giScale: 0.95,
    specBounceScale: 0.42,
    ambientKeep: 0.52,
    iblKeep: 0.86
  });

  // Crisp HDR sodium-vapor floodlight diffuser strips
  const sodiumEmissiveMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.15, 1.18, 0.44)
  });

  // Sleek weathered chevron hazard steel bumper collar (replaces ugly flat orange polygon!)
  const hazardTex = createHazardChevronTexture();
  const hazardCollarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hazardTex,
    roughness: 0.46,
    metalness: 0.42,
    envMapIntensity: 1.25
  });
  attachSHProbeGI(hazardCollarMat, giRuntime, {
    cacheKey: 'ba-v3-collar-sh-v1',
    giScale: 0.92,
    specBounceScale: 0.25,
    ambientKeep: 0.48,
    iblKeep: 0.72
  });

  // --- Static Viaduct Megastructure (Bit-Exact Parity with C++ GI Bake!) ---
  const staticData = buildViaductStaticData();

  const staticConcreteMesh = new THREE.Mesh(
    buildBufferGeoFromStatic(staticData.concrete, true),
    staticConcreteMat
  );
  staticConcreteMesh.castShadow = true;
  staticConcreteMesh.receiveShadow = true;
  scene.add(staticConcreteMesh);

  const staticSteelMesh = new THREE.Mesh(
    buildBufferGeoFromStatic(staticData.steel, false),
    steelMat
  );
  staticSteelMesh.castShadow = false;
  staticSteelMesh.receiveShadow = true;
  scene.add(staticSteelMesh);

  const staticEmissiveMesh = new THREE.Mesh(
    buildBufferGeoFromStatic(staticData.emissiveVisual, false),
    sodiumEmissiveMat
  );
  scene.add(staticEmissiveMesh);

  // Atmospheric backlit megacity skyline silhouettes (catches horizon sunset haze + faint amber skyscraper windows!)
  const skylineMat = new THREE.ShaderMaterial({
    uniforms: {
      uHorizonCol: skyUniforms.uHorizonCol,
      uMidCol: skyUniforms.uMidCol,
      uSunDir: skyUniforms.uSunDir,
      uSunCol: skyUniforms.uSunCol
    },
    vertexShader: /* glsl */ `
      varying vec3 vWPos;
      varying vec3 vWNorm;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vWNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizonCol;
      uniform vec3 uMidCol;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      varying vec3 vWPos;
      varying vec3 vWNorm;

      float bHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 41.3);
        return fract(p.x * p.y);
      }

      void main() {
        // Architectural twilight megacity skyline with recessed curtain-wall mullions, horizontal floor spandrels,
        // mixed 2700K/5000K interior room blinds variance & rooftop red aviation beacons!
        vec3 wn = normalize(vWNorm);
        float isRoof = step(0.75, abs(wn.y));
        vec3 base = mix(vec3(0.024, 0.032, 0.056), uMidCol * 0.20, clamp(vWPos.y / 36.0, 0.0, 1.0));

        // Curtain-wall glass mullions & horizontal concrete floor spandrel bands
        float hCoord = abs(wn.x) > 0.5 ? vWPos.z : vWPos.x;
        vec2 facadeUv = vec2(hCoord * 0.42, vWPos.y * 0.34);
        vec2 cellId = floor(facadeUv);
        vec2 cellF = fract(facadeUv);
        float floorId = cellId.y;
        float bldgId = floor((vWPos.x * 0.05 + vWPos.z * 0.07));

        float spandrel = step(0.78, cellF.y) + step(cellF.y, 0.14);
        float mullion = step(0.90, cellF.x) + step(cellF.x, 0.10);
        float glassMask = (1.0 - clamp(spandrel + mullion, 0.0, 1.0)) * (1.0 - isRoof);

        // Glass reflects twilight sunset slightly more than concrete spandrels
        float rim = pow(max(dot(wn, normalize(uSunDir)), 0.0001), 2.0);
        base += uSunCol * rim * mix(0.14, 0.34, glassMask);
        base *= mix(1.0, 0.72, clamp(spandrel * 0.65, 0.0, 0.65));

        // Realistic 35% office/apartment occupancy with floor-wide bands + mixed 2700K warm / 5000K cool interior blinds!
        float floorBand = step(0.45, bHash(vec2(floorId, bldgId * 3.7)));
        float roomRnd = bHash(cellId + vec2(bldgId * 11.3, 4.1));
        float lit = step(0.58 - floorBand * 0.22, roomRnd) * smoothstep(3.5, 8.0, vWPos.y) * glassMask;
        // Venetian blinds vertical shading inside each lit room
        float blinds = smoothstep(0.18, 0.72, cellF.y) * (0.55 + 0.45 * fract(roomRnd * 13.7));
        vec3 warmRoom = vec3(1.55, 0.86, 0.34);
        vec3 coolRoom = vec3(0.68, 0.88, 1.25);
        vec3 roomCol = mix(warmRoom, coolRoom, step(0.74, fract(roomRnd * 5.9)));
        base += roomCol * lit * blinds * 0.58;

        // Subtle low-horizon atmospheric perspective mist
        float dist = length(cameraPosition - vWPos);
        float baseHaze = exp(-max(vWPos.y, 0.0) * 0.095) * smoothstep(75.0, 175.0, dist) * 0.38;
        vec3 col = mix(base, uHorizonCol * 0.38, clamp(baseHaze, 0.0, 0.42));
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(6.0)), 1.0);
      }
    `
  });
  const skylineMesh = new THREE.Mesh(
    buildBufferGeoFromStatic(staticData.skyline, false),
    skylineMat
  );
  // Push skyline further & lower so dramatic golden-dusk sky & backlit clouds blaze openly between viaduct piers!
  skylineMesh.scale.set(1.38, 0.44, 1.38);
  skylineMesh.position.y = -3.0;
  skylineMesh.userData.skipWireframe = true;
  scene.add(skylineMesh);

  // Elevated North-South Viaduct Cross-Decks + Grounded Perimeter Concrete Abutment Piers
  // (Grounds every diagonal overpass haunch & overhead girder end solidly to y=0.0 outside drivable wall limits!)
  const crossDeckParts = [
    prepGeo(new THREE.BoxGeometry(5.2, 2.55, 150), makeMat4(-24, 15.85, 0)),
    prepGeo(new THREE.BoxGeometry(5.2, 2.55, 150), makeMat4( 24, 15.85, 0)),
    prepGeo(new THREE.BoxGeometry(6.4, 2.55, 144), makeMat4(-46, 15.85, 0)),
    prepGeo(new THREE.BoxGeometry(6.4, 2.55, 144), makeMat4( 46, 15.85, 0))
  ];

  // Straight-wall monumental concrete abutment piers, floor plinths & upper bolster caps anchoring az = ±16 A-frame struts
  for (const sx of [-1, 1]) {
    for (const az of [-16, 16]) {
      crossDeckParts.push(
        prepGeo(new THREE.BoxGeometry(3.5, 16.8, 5.8), makeMat4(sx * 74.10, 8.4, az)),
        prepGeo(new THREE.BoxGeometry(2.8, 1.8, 6.2), makeMat4(sx * 73.75, 0.9, az)),
        prepGeo(new THREE.BoxGeometry(4.6, 1.3, 5.2), makeMat4(sx * 68.0, 15.15, az))
      );
    }
  }

  // Octagonal chamfer-wall monumental abutment pilasters, floor footings & bolster caps anchoring az = ±48 struts & rx = ±48 ribs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const chamferRy = Math.atan2(sz, -sx);
      // Anchors az = ±48 A-frame struts squarely onto floor footing plinth (y=0..1.7m) & overhead girder bolster (y=14.5..17.8m)
      crossDeckParts.push(
        prepGeo(new THREE.BoxGeometry(6.6, 17.8, 8.8), makeMat4(sx * 72.5, 8.9, sz * 50.5, 0, chamferRy, 0)),
        prepGeo(new THREE.BoxGeometry(3.0, 1.8, 5.4), makeMat4(sx * 72.1, 0.9, sz * 48)),
        prepGeo(new THREE.BoxGeometry(9.6, 2.8, 5.2), makeMat4(sx * 69.4, 16.4, sz * 48)),
        prepGeo(new THREE.BoxGeometry(4.8, 1.3, 5.2), makeMat4(sx * 66.2, 15.15, sz * 48))
      );
      // Anchors rx = ±48 upper longitudinal ceiling ribs & x = ±46 cross-decks into chamfer wall down to y = 0
      crossDeckParts.push(
        prepGeo(new THREE.BoxGeometry(6.6, 18.8, 8.8), makeMat4(sx * 49.4, 9.4, sz * 71.4, 0, chamferRy, 0)),
        prepGeo(new THREE.BoxGeometry(3.6, 2.3, 8.4), makeMat4(sx * 48, 17.6, sz * 68.8))
      );
    }
  }

  const crossDeckGeo = mergeGeometries(crossDeckParts, false);
  for (const g of crossDeckParts) g.dispose();
  const crossDeckMesh = new THREE.Mesh(crossDeckGeo, dynamicConcreteMat);
  crossDeckMesh.castShadow = true;
  crossDeckMesh.receiveShadow = true;
  scene.add(crossDeckMesh);

  // --- 1. Overhead Volumetric Sodium-Vapor Floodlight Shafts ---
  const lampPositions = staticData.lampPositions;
  const coneParts = [];
  for (const lp of lampPositions) {
    const outerGeo = new THREE.CylinderGeometry(1.45, 11.8, 14.5, 16, 1, true);
    const outerN = prepGeo(outerGeo, makeMat4(lp.x, 7.55, lp.z));
    const outerLayer = new Float32Array(outerN.attributes.position.count).fill(0.0);
    outerN.setAttribute('aLayer', new THREE.BufferAttribute(outerLayer, 1));
    coneParts.push(outerN);

    const innerGeo = new THREE.CylinderGeometry(0.92, 5.2, 14.4, 14, 1, true);
    const innerN = prepGeo(innerGeo, makeMat4(lp.x, 7.60, lp.z));
    const innerLayer = new Float32Array(innerN.attributes.position.count).fill(1.0);
    innerN.setAttribute('aLayer', new THREE.BufferAttribute(innerLayer, 1));
    coneParts.push(innerN);
  }

  const volShaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWetness: sharedUniforms.uWetness,
      uLightning: sharedUniforms.uLightning,
      uShaftColorA: { value: activePreset.shaftColorA.clone() },
      uShaftColorB: { value: activePreset.shaftColorB.clone() },
      uShaftStrength: { value: activePreset.shaftStrength }
    },
    vertexShader: /* glsl */ `
      attribute float aLayer;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying float vLayer;
      void main() {
        vUv = uv;
        vLayer = aLayer;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWetness;
      uniform float uLightning;
      uniform vec3 uShaftColorA;
      uniform vec3 uShaftColorB;
      uniform float uShaftStrength;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying float vLayer;

      float vHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 37.2);
        return fract(p.x * p.y);
      }
      float vNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(vHash(i), vHash(i + vec2(1.0, 0.0)), f.x),
          mix(vHash(i + vec2(0.0, 1.0)), vHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 toCam = cameraPosition - vWorldPos;
        float camDist = length(toCam);
        vec3 V = toCam / max(camDist, 1e-4);

        float ndv = max(0.0001, abs(dot(normalize(vWorldNormal), V)));
        float edge = pow(ndv, mix(2.2, 1.65, vLayer));

        float topSoft = smoothstep(1.0, 0.86, vUv.y);
        float floorSoft = smoothstep(0.0, 2.4, vWorldPos.y);
        float vert = pow(max(vUv.y, 0.0001), mix(1.30, 1.65, vLayer)) * topSoft * floorSoft;

        float wallEdge = smoothstep(74.0, 62.5, max(abs(vWorldPos.x), abs(vWorldPos.z)))
                       * smoothstep(118.0, 102.0, abs(vWorldPos.x) + abs(vWorldPos.z));

        float nearFade = smoothstep(2.0, 7.5, camDist);
        float farFade = smoothstep(148.0, 18.0, camDist);

        float windShear = vWorldPos.y * 0.16;
        vec2 rainUvA = vec2(vUv.x * 16.0 + windShear * 0.55 - uTime * 0.12, vWorldPos.y * 0.55 + uTime * 4.4);
        vec2 rainUvB = vec2(vUv.x * 28.0 - windShear * 0.35 + uTime * 0.08, vWorldPos.y * 1.05 + uTime * 6.8);
        float curtain = 0.68 + 0.32 * vNoise(rainUvA) * (0.65 + 0.35 * vNoise(rainUvB));
        float fogWisp = 0.78 + 0.22 * vNoise(vec2(vWorldPos.x * 0.16 + uTime * 0.28, vWorldPos.z * 0.16 - uTime * 0.19) + vWorldPos.y * 0.12);

        float baseDensity = mix(0.052 + 0.025 * uWetness, 0.068 + 0.025 * uWetness, vLayer) * uShaftStrength;
        float alpha = edge * vert * wallEdge * nearFade * farFade * curtain * fogWisp * baseDensity;

        vec3 col = mix(uShaftColorA, uShaftColorB, clamp(vUv.y * 0.65 + vLayer * 0.35, 0.0, 1.0));
        col += vec3(0.32, 0.44, 0.68) * uLightning * 0.36;

        gl_FragColor = vec4(col * alpha, alpha);
      }
    `
  });
  const volShaftMesh = new THREE.Mesh(mergeGeometries(coneParts, false), volShaftMat);
  volShaftMesh.renderOrder = 4;
  volShaftMesh.userData.skipWireframe = true;
  scene.add(volShaftMesh);
  for (const g of coneParts) g.dispose();

  // --- 2. Dramatic Diagonal Volumetric Golden-Dusk Sun Shafts Pouring Between Viaduct Piers! ---
  const diagShaftParts = [];
  const diagBayPositions = [
    { x: -32, z: -32 }, { x: 0, z: -32 }, { x: 32, z: -32 },
    { x: -32, z: 0 },   { x: 0, z: 0 },   { x: 32, z: 0 },
    { x: -32, z: 32 },  { x: 0, z: 32 },  { x: 32, z: 32 }
  ];
  for (const bay of diagBayPositions) {
    // Slanted broad volumetric sunbeam cylinder pouring diagonally from the low dusk horizon gap down across the wet deck
    const beam = new THREE.CylinderGeometry(2.6, 8.8, 36.0, 14, 1, true);
    const beamGeo = prepGeo(beam, makeMat4(bay.x + 8.0, 10.5, bay.z - 10.0, 0.62, 0.54, -0.34));
    const layerAttr = new Float32Array(beamGeo.attributes.position.count).fill(1.0);
    beamGeo.setAttribute('aLayer', new THREE.BufferAttribute(layerAttr, 1));
    diagShaftParts.push(beamGeo);
  }
  const diagShaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uColor: { value: activePreset.sunColor.clone().multiplyScalar(0.68) },
      uStrength: { value: activePreset.shaftStrength }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWPos;
      varying vec3 vWNorm;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vWNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec3 vWPos;
      varying vec3 vWNorm;
      varying vec2 vUv;

      float dHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 31.7);
        return fract(p.x * p.y);
      }
      float dNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(dHash(i), dHash(i + vec2(1.0, 0.0)), f.x),
          mix(dHash(i + vec2(0.0, 1.0)), dHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        if (vWPos.y < 0.05 || vWPos.y > 17.2) discard;
        vec3 toCam = cameraPosition - vWPos;
        float camDist = length(toCam);
        vec3 V = toCam / max(camDist, 1e-4);

        float ndv = max(0.0001, abs(dot(normalize(vWNorm), V)));
        float edge = pow(ndv, 2.35);
        float vert = smoothstep(0.05, 3.8, vWPos.y) * smoothstep(17.2, 11.5, vWPos.y);
        float nearFade = smoothstep(4.5, 13.0, camDist);
        float farFade = smoothstep(138.0, 26.0, camDist);

        float dust = 0.72 + 0.28 * dNoise(vec2(vWPos.x * 0.14 + uTime * 0.24, vWPos.y * 0.28 - uTime * 0.18));
        float a = edge * vert * nearFade * farFade * dust * 0.118 * uStrength;
        gl_FragColor = vec4(uColor * a, a);
      }
    `
  });
  const diagShaftMesh = new THREE.Mesh(mergeGeometries(diagShaftParts, false), diagShaftMat);
  diagShaftMesh.renderOrder = 4;
  diagShaftMesh.userData.skipWireframe = true;
  scene.add(diagShaftMesh);
  for (const g of diagShaftParts) g.dispose();

  // --- BLENDER 4.5 DESTRUCTIBLE HIGHWAY OVERPASS PIERS + SLEEK WEATHERED HAZARD BUMPERS ---
  const layout = getInitialDestructiblesLayout();
  const pillarIntactFlags = layout.pillars.map(() => true);

  // Snug beveled concrete/steel plinth hazard collar hugging pier base (ZERO floating orange polygon!)
  const collarGeo = new THREE.CylinderGeometry(1.26, 1.32, 0.34, 16, 1, true);
  const collarMesh = new THREE.InstancedMesh(collarGeo, hazardCollarMat, layout.pillars.length);
  collarMesh.frustumCulled = false;
  scene.add(collarMesh);

  let pillarConcreteInst = null;
  let pillarSteelInst = null;
  let outerPierConcreteInst = null;
  let outerPierSteelInst = null;
  let containerPaintInst = null;
  let containerSteelInst = null;
  const glbPropDisposables = [];

  const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const _pPos = new THREE.Vector3();
  const _pQuat = new THREE.Quaternion();
  const _pEuler = new THREE.Euler();
  const _pScale = new THREE.Vector3();
  const _pMat = new THREE.Matrix4();

  function applyPillarInstanceMatrix(index, intact) {
    pillarIntactFlags[index] = !!intact;
    const p = layout.pillars[index];
    if (!p) return;

    if (intact) {
      _pPos.set(p.x, 0, p.z);
      _pEuler.set(0, p.rotY || 0, 0);
      _pQuat.setFromEuler(_pEuler);
      _pScale.set(1.08, 1.60, 1.16);
      _pMat.compose(_pPos, _pQuat, _pScale);

      if (pillarConcreteInst) pillarConcreteInst.setMatrixAt(index, _pMat);
      if (pillarSteelInst) pillarSteelInst.setMatrixAt(index, _pMat);

      // Seated neatly at low pier plinth (y=0.58m), flush around concrete base
      _pPos.set(p.x, 0.58, p.z);
      _pQuat.identity();
      _pScale.set(1, 1, 1);
      _pMat.compose(_pPos, _pQuat, _pScale);
      collarMesh.setMatrixAt(index, _pMat);
    } else {
      if (pillarConcreteInst) pillarConcreteInst.setMatrixAt(index, _zeroMat);
      if (pillarSteelInst) pillarSteelInst.setMatrixAt(index, _zeroMat);
      collarMesh.setMatrixAt(index, _zeroMat);
    }
  }

  function flushPillarMatrices() {
    if (pillarConcreteInst) pillarConcreteInst.instanceMatrix.needsUpdate = true;
    if (pillarSteelInst) pillarSteelInst.instanceMatrix.needsUpdate = true;
    collarMesh.instanceMatrix.needsUpdate = true;
  }

  if (v2Assets?.models?.pillarPromise) {
    v2Assets.models.pillarPromise.then((gltf) => {
      const prims = extractGLBPrimitivesByMaterial(gltf);
      const concGeo = prims.get('concrete_urban');
      const pipeGeo = prims.get('steel_pipe');
      if (concGeo) glbPropDisposables.push(concGeo);
      if (pipeGeo) glbPropDisposables.push(pipeGeo);

      if (concGeo) {
        pillarConcreteInst = new THREE.InstancedMesh(concGeo, pierConcreteMat, layout.pillars.length);
        pillarConcreteInst.castShadow = true;
        pillarConcreteInst.receiveShadow = true;
        pillarConcreteInst.frustumCulled = false;
        scene.add(pillarConcreteInst);
      }
      if (pipeGeo) {
        pillarSteelInst = new THREE.InstancedMesh(pipeGeo, pierSteelMat, layout.pillars.length);
        pillarSteelInst.castShadow = true;
        pillarSteelInst.receiveShadow = true;
        pillarSteelInst.frustumCulled = false;
        scene.add(pillarSteelInst);
      }

      for (let i = 0; i < layout.pillars.length; i++) {
        applyPillarInstanceMatrix(i, pillarIntactFlags[i]);
      }
      flushPillarMatrices();
    }).catch(() => {});
  }

  // --- BLENDER 4.5 STACKED 40ft SHIPPING CONTAINERS ---
  if (v2Assets?.models?.containerPromise) {
    v2Assets.models.containerPromise.then((gltf) => {
      const prims = extractGLBPrimitivesByMaterial(gltf);
      const paintGeo = prims.get('container_paint');
      const steelGeo = prims.get('container_steel');
      if (paintGeo) glbPropDisposables.push(paintGeo);
      if (steelGeo) glbPropDisposables.push(steelGeo);

      const placements = getShippingContainerPlacements();
      if (paintGeo) {
        containerPaintInst = new THREE.InstancedMesh(paintGeo, containerPaintMat, placements.length);
        containerPaintInst.castShadow = true;
        containerPaintInst.receiveShadow = true;
        containerPaintInst.frustumCulled = false;
        scene.add(containerPaintInst);
      }
      if (steelGeo) {
        containerSteelInst = new THREE.InstancedMesh(steelGeo, containerSteelMat, placements.length);
        containerSteelInst.castShadow = true;
        containerSteelInst.receiveShadow = true;
        containerSteelInst.frustumCulled = false;
        scene.add(containerSteelInst);
      }

      const cTmp = new THREE.Color();
      for (let i = 0; i < placements.length; i++) {
        const it = placements[i];
        _pPos.set(it.x, it.y, it.z);
        _pEuler.set(0, it.rotY, 0);
        _pQuat.setFromEuler(_pEuler);
        _pScale.set(1, 1, 1);
        _pMat.compose(_pPos, _pQuat, _pScale);
        if (containerPaintInst) {
          containerPaintInst.setMatrixAt(i, _pMat);
          containerPaintInst.setColorAt(i, cTmp.setHex(it.colorHex));
        }
        if (containerSteelInst) {
          containerSteelInst.setMatrixAt(i, _pMat);
        }
      }
      if (containerPaintInst) {
        containerPaintInst.instanceMatrix.needsUpdate = true;
        if (containerPaintInst.instanceColor) containerPaintInst.instanceColor.needsUpdate = true;
      }
      if (containerSteelInst) {
        containerSteelInst.instanceMatrix.needsUpdate = true;
      }
    }).catch(() => {});
  }

  // --- Destructible Concrete Jersey Barriers ---
  const barrierGeo = createJerseyBarrierGeo();
  const barrierMesh = new THREE.InstancedMesh(barrierGeo, dynamicConcreteMat, layout.barriers.length);
  barrierMesh.castShadow = true;
  barrierMesh.receiveShadow = true;
  barrierMesh.frustumCulled = false;
  scene.add(barrierMesh);

  // --- POOLED COMBAT DEBRIS, SPARKS, PUFFS, TRACERS & CORES ---
  const MAX_SLABS = 84;
  const slabGeo = createConcreteSlabGeo();
  const slabMesh = new THREE.InstancedMesh(slabGeo, dynamicConcreteMat, MAX_SLABS);
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;
  slabMesh.frustumCulled = false;
  scene.add(slabMesh);

  const MAX_SHARDS = 64;
  const shardGeo = createArmorShardGeo();
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: glbRustTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: glbRustTex?.roughnessMap || null,
    roughness: 0.32,
    metalness: 0.85,
    envMapIntensity: 1.55
  });
  attachSHProbeGI(shardMat, giRuntime, { cacheKey: 'ba-v3-shard-sh-v1', giScale: 1.0, specBounceScale: 0.4, ambientKeep: 0.5, iblKeep: 0.85 });
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, MAX_SHARDS);
  shardMesh.castShadow = false;
  shardMesh.frustumCulled = false;
  scene.add(shardMesh);

  const MAX_SPARKS = 240;
  const sparkGeo = new THREE.BoxGeometry(0.022, 0.022, 0.54);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 6;
  sparkMesh.userData.skipWireframe = true;
  scene.add(sparkMesh);

  const MAX_PUFFS = 120;
  const puffGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const puffMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0);
        #endif
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        vec2 d = vUv * 2.0 - 1.0;
        float r2 = dot(d, d);
        if (r2 >= 0.992) discard;
        float soft = pow(max(0.0001, 1.0 - r2), 1.85);
        float lum = max(vColor.r, max(vColor.g, vColor.b));
        float alpha = soft * (lum > 1.2 ? 0.54 : 0.22);
        gl_FragColor = vec4(max(vColor, vec3(0.0)), clamp(alpha, 0.0, 1.0));
      }
    `
  });
  const puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
  puffMesh.frustumCulled = false;
  puffMesh.renderOrder = 5;
  puffMesh.userData.skipWireframe = true;
  scene.add(puffMesh);

  const MAX_TRACERS = 48;
  const tracerGeo = new THREE.CylinderGeometry(0.018, 0.048, 1.85, 6);
  tracerGeo.rotateX(Math.PI * 0.5);
  const tracerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.85, 1.05, 0.22),
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.85,
    depthWrite: false
  });
  const tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, MAX_TRACERS);
  tracerMesh.frustumCulled = false;
  tracerMesh.renderOrder = 7;
  tracerMesh.userData.skipWireframe = true;
  scene.add(tracerMesh);

  const MAX_CORES = 12;
  const coreGeo = createOverchargeCoreGeo();
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.15, 1.24, 0.32)
  });
  const coreMesh = new THREE.InstancedMesh(coreGeo, coreMat, MAX_CORES);
  coreMesh.frustumCulled = false;
  scene.add(coreMesh);

  const _whiteCol = new THREE.Color(1, 1, 1);
  for (const [mesh, count, hasColor] of [
    [slabMesh, MAX_SLABS, false],
    [shardMesh, MAX_SHARDS, true],
    [sparkMesh, MAX_SPARKS, true],
    [puffMesh, MAX_PUFFS, true],
    [tracerMesh, MAX_TRACERS, false],
    [coreMesh, MAX_CORES, false]
  ]) {
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, _zeroMat);
      if (hasColor) mesh.setColorAt(i, _whiteCol);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (hasColor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // --- GPU-ANIMATED SLANTED RAIN STREAKS (1 Draw Call) ---
  const RAIN_COUNT = 2200;
  const rainBase = new Float32Array(RAIN_COUNT * 6);
  const rainSeeds = new Float32Array(RAIN_COUNT * 2);
  const rainEnds = new Float32Array(RAIN_COUNT * 2);
  for (let i = 0; i < RAIN_COUNT; i++) {
    const rx = Math.random() * 68.0;
    const ry = Math.random() * 28.0;
    const rz = Math.random() * 68.0;
    const seed = Math.random();
    rainBase[i * 6 + 0] = rx;
    rainBase[i * 6 + 1] = ry;
    rainBase[i * 6 + 2] = rz;
    rainBase[i * 6 + 3] = rx;
    rainBase[i * 6 + 4] = ry;
    rainBase[i * 6 + 5] = rz;
    rainSeeds[i * 2 + 0] = seed;
    rainSeeds[i * 2 + 1] = seed;
    rainEnds[i * 2 + 0] = 0.0;
    rainEnds[i * 2 + 1] = 1.0;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainBase, 3));
  rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rainSeeds, 1));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rainEnds, 1));

  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWetness: sharedUniforms.uWetness,
      uLightning: sharedUniforms.uLightning,
      uTint: { value: activePreset.shaftColorB.clone() },
      uCamPos: { value: new THREE.Vector3() }
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aEnd;
      uniform float uTime;
      uniform float uWetness;
      uniform vec3 uCamPos;
      varying float vAlpha;
      varying float vSodium;

      void main() {
        float boxXZ = 68.0;
        float boxY = 28.0;
        float fallSpeed = (24.0 + aSeed * 12.0) * (0.85 + 0.35 * uWetness);
        vec3 p = position;
        p.y -= uTime * fallSpeed;
        p.x += uTime * (2.8 + uWetness * 3.5);

        vec3 rel = mod(p - uCamPos + vec3(boxXZ * 0.5, 4.0, boxXZ * 0.5), vec3(boxXZ, boxY, boxXZ))
                 - vec3(boxXZ * 0.5, 4.0, boxXZ * 0.5);
        vec3 wp = uCamPos + rel;
        wp.y = max(0.05, wp.y);

        float streakLen = (0.72 + aSeed * 0.62) * (0.75 + 0.55 * uWetness);
        wp += vec3(-0.14 * uWetness, -1.0, 0.06) * streakLen * aEnd;

        float activeDrop = step(aSeed, 0.30 + uWetness * 0.65);
        float dist = length(wp - uCamPos);
        float fade = smoothstep(38.0, 6.0, dist) * smoothstep(1.2, 4.2, dist);
        vAlpha = activeDrop * fade * mix(0.24, 0.035, aEnd) * (0.55 + 0.65 * uWetness);

        vec2 lampC = (clamp(floor((wp.xz + 48.0) / 32.0 + 0.5), vec2(0.0), vec2(3.0)) - vec2(1.5)) * 32.0;
        vSodium = exp(-length(wp.xz - lampC) * 0.095);

        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightning;
      uniform vec3 uTint;
      varying float vAlpha;
      varying float vSodium;
      void main() {
        if (vAlpha <= 0.002) discard;
        vec3 baseRain = mix(vec3(0.54, 0.66, 0.88), uTint * 0.92, vSodium * 0.85);
        baseRain += vec3(0.75, 0.9, 1.2) * uLightning;
        gl_FragColor = vec4(baseRain, vAlpha);
      }
    `
  });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 8;
  rainMesh.userData.skipWireframe = true;
  scene.add(rainMesh);

  // --- Foreground Backlit Raindrop & Mist Bokeh Motes (Creamy Luminous Orbs Catching Sunset!) ---
  const BOKEH_COUNT = 340;
  const bokehPos = new Float32Array(BOKEH_COUNT * 3);
  const bokehSeed = new Float32Array(BOKEH_COUNT);
  for (let i = 0; i < BOKEH_COUNT; i++) {
    bokehPos[i * 3 + 0] = (Math.random() - 0.5) * 34.0;
    bokehPos[i * 3 + 1] = Math.random() * 9.5;
    bokehPos[i * 3 + 2] = (Math.random() - 0.5) * 34.0;
    bokehSeed[i] = Math.random();
  }
  const bokehGeo = new THREE.BufferGeometry();
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
  bokehGeo.setAttribute('aSeed', new THREE.BufferAttribute(bokehSeed, 1));
  const bokehMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uCamPos: { value: new THREE.Vector3() },
      uWarmCol: { value: activePreset.sunColor.clone().multiplyScalar(0.85) },
      uCoolCol: { value: new THREE.Color(activePreset.rimLightHex) }
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform vec3 uCamPos;
      varying float vAlpha;
      varying float vMix;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * (0.35 + aSeed * 0.4) + aSeed * 19.0) * 1.4 + uTime * 0.7;
        p.y += sin(uTime * 0.6 + aSeed * 12.0) * 0.45 - uTime * (0.45 + aSeed * 0.55);
        p.z += cos(uTime * (0.30 + aSeed * 0.35) + aSeed * 11.0) * 1.4;

        vec3 rel = mod(p - uCamPos + vec3(17.0, 2.0, 17.0), vec3(34.0, 10.5, 34.0)) - vec3(17.0, 2.0, 17.0);
        vec3 wp = uCamPos + rel;
        wp.y = max(0.18, wp.y);

        vec4 mv = viewMatrix * vec4(wp, 1.0);
        float dist = max(1.0, -mv.z);
        // Fine sunlit rain-mist droplets only (ZERO giant fake floating circles in mid-air!)
        gl_PointSize = clamp((5.0 + aSeed * 8.0) / dist, 1.5, 6.5);
        vAlpha = smoothstep(20.0, 4.5, dist) * smoothstep(1.8, 3.8, dist) * 0.14;
        vMix = fract(aSeed * 7.13);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uWarmCol;
      uniform vec3 uCoolCol;
      varying float vAlpha;
      varying float vMix;
      void main() {
        vec2 d = gl_PointCoord * 2.0 - 1.0;
        float r = length(d);
        if (r > 1.0) discard;
        // Soft circular bokeh disc with subtle luminous optical edge ring!
        float disc = smoothstep(1.0, 0.35, r);
        float dr = (r - 0.72) * 6.5;
        float ring = exp(-(dr * dr)) * 0.45;
        vec3 col = mix(uWarmCol, uCoolCol, step(0.68, vMix));
        float a = (disc * 0.65 + ring) * vAlpha;
        gl_FragColor = vec4(col * a, a);
      }
    `
  });
  const bokehMotes = new THREE.Points(bokehGeo, bokehMat);
  bokehMotes.frustumCulled = false;
  bokehMotes.renderOrder = 8;
  bokehMotes.userData.skipWireframe = true;
  scene.add(bokehMotes);

  // --- Live Atmosphere Preset Switcher ---
  function setAtmosphere(indexOrId) {
    let idx = activePresetIdx;
    if (typeof indexOrId === 'number') {
      idx = ((indexOrId % ATMOSPHERE_PRESETS.length) + ATMOSPHERE_PRESETS.length) % ATMOSPHERE_PRESETS.length;
    } else if (typeof indexOrId === 'string') {
      const found = ATMOSPHERE_PRESETS.findIndex((p) => p.id === indexOrId);
      if (found >= 0) idx = found;
    }
    activePresetIdx = idx;
    activePreset = ATMOSPHERE_PRESETS[idx];

    skyUniforms.uSunDir.value.copy(activePreset.sunDir);
    skyUniforms.uSunCol.value.copy(activePreset.sunColor);
    skyUniforms.uHorizonCol.value.copy(activePreset.horizonColor);
    skyUniforms.uMidCol.value.copy(activePreset.midColor);
    skyUniforms.uZenithCol.value.copy(activePreset.zenithColor);
    skyUniforms.uCloudLitCol.value.copy(activePreset.cloudLitColor);
    skyUniforms.uCloudDarkCol.value.copy(activePreset.cloudDarkColor);

    keyLight.color.setHex(activePreset.keyLightHex);
    keyLight.intensity = activePreset.keyLightIntensity;
    rimLight.color.setHex(activePreset.rimLightHex);
    rimLight.intensity = activePreset.rimLightIntensity;
    rimLight.position.set(
      -activePreset.sunDir.x * 58,
      44,
      -activePreset.sunDir.z * 58
    );

    hemiLight.color.setHex(activePreset.hemiSkyHex);
    hemiLight.groundColor.setHex(activePreset.hemiGroundHex);
    hemiLight.intensity = activePreset.hemiIntensity;

    scene.fog.color.setHex(activePreset.fogHex);
    scene.fog.density = activePreset.fogDensity;

    volShaftMat.uniforms.uShaftColorA.value.copy(activePreset.shaftColorA);
    volShaftMat.uniforms.uShaftColorB.value.copy(activePreset.shaftColorB);
    volShaftMat.uniforms.uShaftStrength.value = activePreset.shaftStrength;

    diagShaftMat.uniforms.uColor.value.copy(activePreset.sunColor).multiplyScalar(0.68);
    diagShaftMat.uniforms.uStrength.value = activePreset.shaftStrength;

    rainMat.uniforms.uTint.value.copy(activePreset.shaftColorB);
    bokehMat.uniforms.uWarmCol.value.copy(activePreset.sunColor).multiplyScalar(0.85);
    bokehMat.uniforms.uCoolCol.value.setHex(activePreset.rimLightHex);

    rebuildPMREM(activePreset);
    return activePreset;
  }

  let lightningFlash = 0.0;
  let nextAutoLightning = 9.0;

  function pulseLightning(strength = 1.0) {
    lightningFlash = Math.max(lightningFlash, strength);
  }

  function update(dt, timeSec, wetness, camPos, playerPos) {
    sharedUniforms.uTime.value = timeSec;
    sharedUniforms.uWetness.value = wetness;

    lightningFlash = Math.max(0.0, lightningFlash - dt * 2.85);
    if ((wetness > 0.65 || activePreset.id === 'midnight-storm') && timeSec > nextAutoLightning) {
      nextAutoLightning = timeSec + 8.5 + Math.random() * 9.5;
      lightningFlash = Math.max(lightningFlash, 0.55 + Math.random() * 0.35);
    }
    sharedUniforms.uLightning.value = lightningFlash;
    keyLight.intensity = activePreset.keyLightIntensity + lightningFlash * 1.85;

    if (playerPos) {
      const sd = activePreset.sunDir;
      keyLight.position.set(
        playerPos.x + sd.x * 78,
        Math.max(24, sd.y * 120),
        playerPos.z + sd.z * 78
      );
      keyLight.target.position.set(playerPos.x, 0, playerPos.z);
      keyLight.target.updateMatrixWorld();
    }

    if (camPos) {
      rainMat.uniforms.uCamPos.value.copy(camPos);
      bokehMat.uniforms.uCamPos.value.copy(camPos);
      skyDome.position.set(camPos.x, 0, camPos.z);
    }
  }

  function dispose() {
    disposeEnv();
    hazardTex.dispose();
    skyDome.geometry.dispose();
    skyDome.material.dispose();
    staticConcreteMesh.geometry.dispose();
    staticSteelMesh.geometry.dispose();
    staticEmissiveMesh.geometry.dispose();
    skylineMesh.geometry.dispose();
    skylineMat.dispose();
    crossDeckGeo.dispose();
    volShaftMesh.geometry.dispose();
    volShaftMat.dispose();
    diagShaftMesh.geometry.dispose();
    diagShaftMat.dispose();
    collarGeo.dispose();
    barrierGeo.dispose();
    slabGeo.dispose();
    shardGeo.dispose();
    sparkGeo.dispose();
    puffGeo.dispose();
    tracerGeo.dispose();
    coreGeo.dispose();
    rainGeo.dispose();
    rainMat.dispose();
    bokehGeo.dispose();
    bokehMat.dispose();
    staticConcreteMat.dispose();
    dynamicConcreteMat.dispose();
    pierConcreteMat.dispose();
    pierSteelMat.dispose();
    containerPaintMat.dispose();
    containerSteelMat.dispose();
    steelMat.dispose();
    sodiumEmissiveMat.dispose();
    hazardCollarMat.dispose();
    shardMat.dispose();
    sparkMat.dispose();
    puffMat.dispose();
    tracerMat.dispose();
    coreMat.dispose();
    for (const g of glbPropDisposables) g.dispose();
  }

  return {
    sharedUniforms,
    lampPositions,
    asphaltUv2Rect: staticData.asphaltUv2Rect,
    atlasStats: staticData.concrete.stats,
    layout,
    setPillarState: applyPillarInstanceMatrix,
    flushPillarMatrices,
    collarMesh,
    barrierMesh,
    skyDome,
    rebuildPMREM: () => rebuildPMREM(activePreset),
    setAtmosphere,
    getAtmosphere: () => activePreset,
    getAtmosphereIndex: () => activePresetIdx,
    pools: {
      slabMesh, MAX_SLABS,
      shardMesh, MAX_SHARDS,
      sparkMesh, MAX_SPARKS,
      puffMesh, MAX_PUFFS,
      tracerMesh, MAX_TRACERS,
      coreMesh, MAX_CORES
    },
    rainMesh,
    bokehMotes,
    volShaftMesh,
    diagShaftMesh,
    combatLightA,
    combatLightB,
    pulseLightning,
    getLightning: () => lightningFlash,
    update,
    dispose
  };
}
