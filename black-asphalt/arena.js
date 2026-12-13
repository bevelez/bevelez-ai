// BLACK ASPHALT: WRECKAGE — Nocturnal Brutalist Viaduct Megastructure, Rainy Industrial Sky + PMREM IBL,
// High-Res `.webp` Weathered Concrete & Rust Steel PBR, Blender 4.5 Sculpted Overpass Support Piers &
// Stacked 40ft Shipping Container Perimeter Bays, Live C++20 3-Bounce GI Lightmaps & 3D L1 SH Probes,
// Volumetric Sodium-Vapor Floodlight Shafts, GPU Rain Streaks & Pooled Combat VFX.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildViaductStaticData } from './viaduct-geo.js';
import {
  GLSL_SAMPLE_GI_LIGHTMAP,
  GLSL_SAMPLE_SH_PROBES,
  attachSHProbeGI
} from './gi-runtime.js';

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

// Extract primitive BufferGeometries from a loaded GLB keyed by material name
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

// --- Triplanar High-Res `.webp` Weathered Board-Formed Concrete PBR (Albedo + Normal + Roughness) + C++ GI ---
function createBrutalistConcreteMaterial(sharedUniforms, giRuntime, mode = 'lightmap') {
  const isLightmap = mode === 'lightmap';
  const mat = new THREE.MeshStandardMaterial({
    color: 0x70757d,
    roughness: 0.84,
    metalness: 0.05,
    envMapIntensity: 0.92
  });

  mat.customProgramCacheKey = () => (isLightmap ? 'ba-v2-concrete-gi-lm-v3' : 'ba-v2-concrete-gi-sh-v3');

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

        // True 3-Map Triplanar PBR Sampling (cosmodrome_concrete_weathered.webp + -n + -r)
        void sampleConcreteTriplanarPBR(
          vec3 wp, vec3 wn,
          out vec3 outAlbedo, out vec3 outBumpedWN, out float outRough
        ) {
          vec3 aw = pow(abs(wn), vec3(6.0));
          aw /= max(aw.x + aw.y + aw.z, 1e-4);

          const float scale = 0.165; // ~6m board-formed architectural concrete panel
          const float nStr = 0.92;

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
          outRough = clamp(rgh, 0.35, 0.96);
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
        float rainStreak = cNoise(vec2((vArenaWPos.x - vArenaWPos.z) * 1.20, vArenaWPos.y * 0.13));
        float wetLower = 1.0 - smoothstep(0.15, 2.85 + uWetness * 1.4, vArenaWPos.y);

        vec3 concreteAlbedo = _cTexAlb * mix(0.84, 1.16, macroVar);
        concreteAlbedo *= mix(1.0, 0.74, smoothstep(0.46, 0.86, rainStreak) * (0.42 + 0.58 * uWetness));
        // Physically darker capillary wet concrete band above flooded deck
        concreteAlbedo *= mix(1.0, 0.48, wetLower);

        diffuseColor.rgb *= concreteAlbedo * 1.15;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float wetZoneR = 1.0 - smoothstep(0.08, 3.05 + uWetness * 1.55, vArenaWPos.y);
        float rainSheen = cNoise(vec2((vArenaWPos.x + vArenaWPos.z) * 0.62, vArenaWPos.y * 0.22));
        float baseR = mix(0.82, _cTexRough, uHasConcretePbr);
        roughnessFactor = mix(baseR, 0.18, clamp(wetZoneR * 0.86 + uWetness * 0.32 * rainSheen, 0.0, 0.88));
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        vec3 _cBumpViewN = normalize(mat3(viewMatrix) * _cBumpWN);
        normal = normalize(mix(normal, _cBumpViewN, 0.86));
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
              irradiance *= mix(0.10, 0.24, giBakedAO);
              iblIrradiance *= mix(0.16, 0.34, giBakedAO);
              irradiance += giIrrad * (uGiIntensity * 1.12);
              radiance *= mix(0.32, 1.0, giBakedAO);
              radiance += (giIrrad * 0.318309886) * (uGiIntensity * 0.24) * (1.0 - roughnessFactor * 0.65);
            } else {
              irradiance *= 0.12;
              iblIrradiance *= 0.14;
              radiance *= 0.34;
            }
          }
          #include <lights_fragment_end>
          `
          : /* glsl */ `
          {
            vec3 probeIrrad = sampleGISHProbes(vArenaWPos, _cBumpWN);
            if (uGiEnabled > 0.5) {
              irradiance *= 0.20;
              iblIrradiance *= 0.26;
              irradiance += probeIrrad * (uGiIntensity * 0.96);
              radiance += (probeIrrad * 0.318309886) * (uGiIntensity * 0.22) * (1.0 - roughnessFactor * 0.60);
            } else {
              irradiance *= 0.12;
              iblIrradiance *= 0.14;
              radiance *= 0.34;
            }
          }
          #include <lights_fragment_end>
          `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.24, 0.34, 0.55) * uLightning * smoothstep(3.0, 16.0, vArenaWPos.y) * 0.45;
        `
      );
  };

  return mat;
}

// --- Moody Rainy Industrial Night Sky Dome (`underground_neon_sky.webp`) + Live PMREM IBL ---
function buildRainCitySkyAndPMREM(renderer, scene, sharedUniforms, v2Assets) {
  const skyGeo = new THREE.SphereGeometry(280, 32, 20);
  const skySlot = v2Assets?.textures?.sky;

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uLightning: sharedUniforms.uLightning,
      uWetness: sharedUniforms.uWetness,
      uSkyTex: skySlot ? skySlot.uniform : { value: null },
      uHasSkyTex: skySlot ? skySlot.loadedFlag : { value: 0.0 }
    },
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
      uniform sampler2D uSkyTex;
      uniform float uHasSkyTex;
      varying vec3 vDir;

      vec3 sampleStormSkyTex(vec3 d) {
        float az = atan(d.x, -d.z);
        float el = asin(clamp(d.y, -1.0, 1.0));
        // Seamless mirrored wrap horizontally + gentle storm cloud drift
        float u = 0.5 + az / 2.25 + uTime * 0.0025;
        float v = clamp(el / 0.90 + 0.025, 0.008, 0.992);
        vec3 col = texture2D(uSkyTex, vec2(u, v)).rgb;

        // Smooth zenith blend so top pole has zero azimuth pinch
        float zenithFade = smoothstep(0.68, 1.08, el);
        if (zenithFade > 0.001) {
          vec3 zCol = texture2D(uSkyTex, vec2(0.5, 0.98)).rgb;
          col = mix(col, zCol, zenithFade);
        }

        // Lift storm cloud contrast so moody rainy night sky reads clearly between viaduct girders & on car clearcoat
        col = col * 1.72 + max(col - vec3(0.20), vec3(0.0)) * 0.65;

        // Subtle below-horizon continuity for wet reflections
        if (d.y < 0.0) {
          vec3 horiz = texture2D(uSkyTex, vec2(u, 0.02)).rgb * 1.25;
          col = mix(horiz * 0.52, vec3(0.014, 0.018, 0.032), clamp(-d.y * 4.2, 0.0, 1.0));
        }
        return col;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Fallback nocturnal storm gradient before WebP finishes decoding (~10ms)
        vec3 fallbackCol = mix(vec3(0.11, 0.082, 0.068), vec3(0.042, 0.064, 0.108), smoothstep(0.0, 0.34, h));
        fallbackCol = mix(fallbackCol, vec3(0.014, 0.022, 0.046), smoothstep(0.28, 0.88, h));

        vec3 col = mix(fallbackCol, sampleStormSkyTex(d), uHasSkyTex);

        // Restrained industrial sodium-vapor horizon haze tying arena floodlights into stormy night sky
        float sodiumBand = exp(-pow((d.y - 0.042) * 9.5, 2.0));
        float cityMod = 0.65 + 0.35 * sin(atan(d.z, d.x) * 4.0 + 0.8);
        col += vec3(0.46, 0.22, 0.075) * sodiumBand * cityMod * 0.36;

        // Distant storm lightning illuminating stormcloud undersides
        float cloudLuma = dot(col, vec3(0.299, 0.587, 0.114));
        col += vec3(0.75, 0.95, 1.45) * uLightning * (0.28 + 1.85 * smoothstep(0.02, 0.25, cloudLuma)) * smoothstep(0.05, 0.65, h);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  let currentEnvRT = null;

  function bakePMREM(skyTexture = null) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const envSkyGeo = new THREE.SphereGeometry(60, 28, 18);
    const envSkyMat = skyMat.clone();
    envSkyMat.uniforms = {
      uTime: { value: 0 },
      uLightning: { value: 0.10 },
      uWetness: { value: 0.72 },
      uSkyTex: { value: skyTexture || (skySlot ? skySlot.uniform.value : null) },
      uHasSkyTex: { value: skyTexture ? 1.0 : 0.0 }
    };
    envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));

    // Calibrated overhead sodium-vapor industrial light strips + cool rainy sky key cards
    // so Bullitt emerald clearcoat, chrome superchargers & deep-dish mags gleam photorealistically!
    const stripGeo = new THREE.PlaneGeometry(18, 2.6);
    const sodiumCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 1.85, 0.62), side: THREE.DoubleSide });
    const coolCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.48, 2.25), side: THREE.DoubleSide });
    const rimCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.32, 0.22), side: THREE.DoubleSide });
    const zenithSoftMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 0.68, 1.05), side: THREE.DoubleSide });

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const card = new THREE.Mesh(stripGeo, i % 2 === 0 ? sodiumCardMat : coolCardMat);
      card.position.set(Math.cos(a) * 26, 15.5, Math.sin(a) * 26);
      card.lookAt(0, 0, 0);
      envScene.add(card);
    }
    // Overhead viaduct skylight band for crisp glossy hood & roof highlights!
    const topStripGeo = new THREE.PlaneGeometry(34, 6.0);
    const topStrip = new THREE.Mesh(topStripGeo, zenithSoftMat);
    topStrip.position.set(0, 28, 0);
    topStrip.rotation.x = Math.PI * 0.5;
    envScene.add(topStrip);

    const lowRedGeo = new THREE.PlaneGeometry(24, 2.2);
    const lowRedCard = new THREE.Mesh(lowRedGeo, rimCardMat);
    lowRedCard.position.set(0, 3.8, -30);
    lowRedCard.lookAt(0, 2, 0);
    envScene.add(lowRedCard);

    const nextRT = pmrem.fromScene(envScene, 0.032);
    scene.environment = nextRT.texture;
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = nextRT;

    envSkyGeo.dispose();
    envSkyMat.dispose();
    stripGeo.dispose();
    topStripGeo.dispose();
    lowRedGeo.dispose();
    sodiumCardMat.dispose();
    coolCardMat.dispose();
    rimCardMat.dispose();
    zenithSoftMat.dispose();
    pmrem.dispose();
  }

  // Bake immediate moody PMREM on frame 0; rebuild automatically once `underground_neon_sky.webp` arrives!
  bakePMREM(null);

  return {
    skyDome,
    rebuildPMREM: (tex) => bakePMREM(tex),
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
  // Orient each T-bent overpass pier perpendicular to the elevated concrete highway girder it cradles!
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

// --- Perimeter Industrial Bays & Stacked 40ft Shipping Container Layout (Strictly Outside WALL_LIMIT!) ---
function getShippingContainerPlacements() {
  // Rich weathered industrial shipping container liveries catching sodium floodlights & puddle reflections
  const palette = [
    0xb23b2c, // Oxidized freight red
    0x3a648a, // Weathered maritime slate blue
    0xb87828, // Faded industrial ochre
    0x2f6866, // Weathered dockyard teal
    0x4e6246, // Industrial olive drab
    0xbd5426  // Rusted freight orange
  ];

  const items = [];
  let colorIdx = 0;
  const push = (x, y, z, rotY) => {
    items.push({ x, y, z, rotY, colorHex: palette[colorIdx++ % palette.length] });
  };

  // Straight perimeter wall industrial cargo bays (center at +-73.0 -> inner face at +-71.775, strictly outside max car flank!)
  const bayCoords = [-29, 29];
  for (const c of bayCoords) {
    // North & South walls (length 12.2m runs along X -> rotY = PI/2)
    push(c, 0.0, -73.0, Math.PI * 0.5);
    push(c, 0.0,  73.0, Math.PI * 0.5);
    // West & East walls (length 12.2m runs along Z -> rotY = 0)
    push(-73.0, 0.0, c, 0.0);
    push( 73.0, 0.0, c, 0.0);
  }

  // 2nd-tier stacked perimeter containers (y = 2.59m, slight organic yaw jitter for gritty yard realism!)
  push(-29.2, 2.59, -73.1, Math.PI * 0.5 + 0.03);
  push( 28.8, 2.59,  73.1, Math.PI * 0.5 - 0.025);
  push(-73.1, 2.59,  29.2,  0.03);
  push( 73.1, 2.59, -28.8, -0.025);

  // Center-bay perimeter containers perched on elevated blast-wall parapet deck (y = 6.20m)
  push(0, 6.20, -74.3, Math.PI * 0.5);
  push(0, 6.20,  74.3, Math.PI * 0.5);
  push(-74.3, 6.20, 0, 0.0);
  push( 74.3, 6.20, 0, 0.0);

  // 45-degree octagonal chamfer corner bays (normal dist 82.6 -> x,z = +-58.4, inner face strictly outside car reach!)
  const diag = 58.55;
  push(-diag, 0.0, -diag, -Math.PI * 0.25);
  push( diag, 0.0, -diag,  Math.PI * 0.25);
  push( diag, 0.0,  diag, -Math.PI * 0.25);
  push(-diag, 0.0,  diag,  Math.PI * 0.25);
  // 2nd-tier stacked corner containers
  push(-diag - 0.1, 2.59, -diag - 0.1, -Math.PI * 0.25 + 0.03);
  push( diag + 0.1, 2.59,  diag + 0.1, -Math.PI * 0.25 - 0.03);

  // Elevated outer freight stacks flanking the viaduct approaches (dramatic silhouette against stormy sky!)
  push(-32, 6.20, -75.0, Math.PI * 0.5 + 0.04);
  push( 32, 6.20,  75.0, Math.PI * 0.5 - 0.04);
  push(-75.0, 6.20, -32, -0.04);
  push( 75.0, 6.20,  32,  0.04);

  return items;
}

/**
 * Builds the nocturnal brutalist viaduct arena upgraded with Blender 4.5 highway overpass piers,
 * stacked 40ft industrial shipping container bays, high-res `.webp` concrete & rust steel PBR maps,
 * moody rainy industrial sky dome + PMREM IBL, live C++20 3-bounce GI lightmaps & 3D L1 SH probes.
 */
export function createBrutalistArena(renderer, scene, giRuntime = null, v2Assets = null) {
  const concreteSlots = v2Assets?.textures?.concreteShader;

  const sharedUniforms = {
    uTime: { value: 0.0 },
    uWetness: { value: 0.48 },
    uLightning: { value: 0.0 },
    uConcreteMap: concreteSlots ? concreteSlots.albedo.uniform : { value: null },
    uConcreteNormalMap: concreteSlots ? concreteSlots.normal.uniform : { value: null },
    uConcreteRoughMap: concreteSlots ? concreteSlots.rough.uniform : { value: null },
    uHasConcretePbr: concreteSlots ? concreteSlots.normal.loadedFlag : { value: 0.0 }
  };

  scene.fog = new THREE.FogExp2(0x070b13, 0.0080);
  const { skyDome, rebuildPMREM, disposeEnv } = buildRainCitySkyAndPMREM(renderer, scene, sharedUniforms, v2Assets);

  // --- Lighting Rig (Tightly Budgeted for Locked 60fps) ---
  const hemiLight = new THREE.HemisphereLight(0x5576a4, 0x2c1c12, 0.76);
  scene.add(hemiLight);

  const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const shadowRes = isCoarsePointer ? 1024 : 2048;
  const moonLight = new THREE.DirectionalLight(0xaac8f2, 1.56);
  moonLight.position.set(-34, 58, -40);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(shadowRes, shadowRes);
  moonLight.shadow.camera.near = 12;
  moonLight.shadow.camera.far = 160;
  const sSpan = 62;
  moonLight.shadow.camera.left = -sSpan;
  moonLight.shadow.camera.right = sSpan;
  moonLight.shadow.camera.top = sSpan;
  moonLight.shadow.camera.bottom = -sSpan;
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.04;
  scene.add(moonLight);
  scene.add(moonLight.target);

  // 2 Pooled Dynamic Combat PointLights (Explosion/Nitro Flare + Sodium Accent)
  const combatLightA = new THREE.PointLight(0xff7a22, 0, 42, 1.6);
  combatLightA.position.set(0, -20, 0);
  scene.add(combatLightA);

  const combatLightB = new THREE.PointLight(0xff2a1a, 0, 26, 1.7);
  combatLightB.position.set(0, -20, 0);
  scene.add(combatLightB);

  // --- Materials (High-Res `.webp` PBR + Hybrid C++ Directional UV2 Lightmap + 3D L1 SH Probes) ---
  const staticConcreteMat = createBrutalistConcreteMaterial(sharedUniforms, giRuntime, 'lightmap');
  const dynamicConcreteMat = createBrutalistConcreteMaterial(sharedUniforms, giRuntime, 'probes');

  const glbConcreteTex = v2Assets?.textures?.glbConcrete;
  const glbRustTex = v2Assets?.textures?.glbRustSteel;
  const glbContTex = v2Assets?.textures?.glbContainerSteel;

  // GLB Overpass Pier Materials (strictly flipY = false via v2Assets!)
  const pierConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x8d9198,
    map: glbConcreteTex?.map || null,
    normalMap: glbConcreteTex?.normalMap || null,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: glbConcreteTex?.roughnessMap || null,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.72
  });
  attachSHProbeGI(pierConcreteMat, giRuntime, {
    cacheKey: 'ba-v2-pier-conc-sh-v1',
    giScale: 1.05,
    specBounceScale: 0.24,
    ambientKeep: 0.24,
    iblKeep: 0.45
  });

  const pierSteelMat = new THREE.MeshStandardMaterial({
    color: 0x626870,
    map: glbRustTex?.map || null,
    normalMap: glbRustTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: glbRustTex?.roughnessMap || null,
    roughness: 0.50,
    metalness: 0.84,
    envMapIntensity: 1.25
  });
  attachSHProbeGI(pierSteelMat, giRuntime, {
    cacheKey: 'ba-v2-pier-steel-sh-v1',
    giScale: 1.05,
    specBounceScale: 0.36,
    ambientKeep: 0.24,
    iblKeep: 0.62
  });

  // GLB Shipping Container Materials (strictly flipY = false via v2Assets! Weathered corrugated paint w/ rust-steel normal & roughness!)
  const containerPaintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: glbContTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: glbContTex?.roughnessMap || null,
    roughness: 0.56,
    metalness: 0.38,
    envMapIntensity: 1.38
  });
  attachSHProbeGI(containerPaintMat, giRuntime, {
    cacheKey: 'ba-v2-cont-paint-sh-v3',
    giScale: 1.38,
    specBounceScale: 0.34,
    ambientKeep: 0.32,
    iblKeep: 0.70
  });

  const containerSteelMat = new THREE.MeshStandardMaterial({
    color: 0x454b54,
    normalMap: glbContTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: glbContTex?.roughnessMap || null,
    roughness: 0.44,
    metalness: 0.86,
    envMapIntensity: 1.32
  });
  attachSHProbeGI(containerSteelMat, giRuntime, {
    cacheKey: 'ba-v2-cont-steel-sh-v1',
    giScale: 1.04,
    specBounceScale: 0.36,
    ambientKeep: 0.26,
    iblKeep: 0.64
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    map: glbRustTex?.map || null,
    normalMap: glbRustTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: glbRustTex?.roughnessMap || null,
    roughness: 0.44,
    metalness: 0.84,
    envMapIntensity: 1.30
  });
  attachSHProbeGI(steelMat, giRuntime, { cacheKey: 'ba-v2-steel-sh-v2', giScale: 1.0, specBounceScale: 0.40 });

  // Calibrated HDR sodium strip emissive (crisp warm glow, strictly below bloom washout!)
  const sodiumEmissiveMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.68, 0.94, 0.34)
  });

  const hazardCollarMat = new THREE.MeshStandardMaterial({
    color: 0xd48e1a,
    roughness: 0.48,
    metalness: 0.25,
    emissive: new THREE.Color(0x3a1c04),
    emissiveIntensity: 0.50
  });
  attachSHProbeGI(hazardCollarMat, giRuntime, { cacheKey: 'ba-collar-sh-v1', giScale: 1.05, specBounceScale: 0.22 });

  // --- Build Exact Shared Static Viaduct Megastructure (Bit-Exact Parity with C++ GI Bake!) ---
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

  const skylineMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.88,
    metalness: 0.15
  });
  const skylineMesh = new THREE.Mesh(
    buildBufferGeoFromStatic(staticData.skyline, false),
    skylineMat
  );
  scene.add(skylineMesh);

  // --- Elevated North-South Viaduct Cross-Decks (Rest Flush at Y=14.56m Directly Atop Every Destructible Overpass Pier Cap!) ---
  const crossDeckParts = [
    prepGeo(new THREE.BoxGeometry(5.2, 2.55, 146), makeMat4(-24, 15.85, 0)),
    prepGeo(new THREE.BoxGeometry(5.2, 2.55, 146), makeMat4( 24, 15.85, 0)),
    prepGeo(new THREE.BoxGeometry(6.4, 2.55, 132), makeMat4(-46, 15.85, 0)),
    prepGeo(new THREE.BoxGeometry(6.4, 2.55, 132), makeMat4( 46, 15.85, 0))
  ];
  const crossDeckGeo = mergeGeometries(crossDeckParts, false);
  for (const g of crossDeckParts) g.dispose();
  const crossDeckMesh = new THREE.Mesh(crossDeckGeo, dynamicConcreteMat);
  crossDeckMesh.castShadow = true;
  crossDeckMesh.receiveShadow = true;
  scene.add(crossDeckMesh);

  // --- Dual-Layer Rain-Textured Volumetric Sodium-Vapor Floodlight Shafts (Calibrated for Crisp Contrast) ---
  const lampPositions = staticData.lampPositions;
  const coneParts = [];
  for (const lp of lampPositions) {
    const outerGeo = new THREE.CylinderGeometry(1.40, 11.4, 14.5, 16, 1, true);
    const outerN = prepGeo(outerGeo, makeMat4(lp.x, 7.55, lp.z));
    const outerLayer = new Float32Array(outerN.attributes.position.count);
    outerLayer.fill(0.0);
    outerN.setAttribute('aLayer', new THREE.BufferAttribute(outerLayer, 1));
    coneParts.push(outerN);

    const innerGeo = new THREE.CylinderGeometry(0.88, 4.9, 14.4, 14, 1, true);
    const innerN = prepGeo(innerGeo, makeMat4(lp.x, 7.60, lp.z));
    const innerLayer = new Float32Array(innerN.attributes.position.count);
    innerLayer.fill(1.0);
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
      uLightning: sharedUniforms.uLightning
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

        float ndv = abs(dot(normalize(vWorldNormal), V));
        float edge = pow(ndv, mix(2.35, 1.75, vLayer));

        float topSoft = smoothstep(1.0, 0.88, vUv.y);
        float floorSoft = smoothstep(0.0, 2.85, vWorldPos.y);
        float vert = pow(vUv.y, mix(1.40, 1.80, vLayer)) * topSoft * floorSoft;

        float wallEdge = smoothstep(74.0, 62.5, max(abs(vWorldPos.x), abs(vWorldPos.z)))
                       * smoothstep(118.0, 102.0, abs(vWorldPos.x) + abs(vWorldPos.z));

        float nearFade = smoothstep(2.0, 8.2, camDist);
        float farFade = smoothstep(142.0, 20.0, camDist);

        float windShear = vWorldPos.y * 0.16;
        vec2 rainUvA = vec2(vUv.x * 16.0 + windShear * 0.55 - uTime * 0.12, vWorldPos.y * 0.55 + uTime * 4.4);
        vec2 rainUvB = vec2(vUv.x * 28.0 - windShear * 0.35 + uTime * 0.08, vWorldPos.y * 1.05 + uTime * 6.8);
        float curtain = 0.68 + 0.32 * vNoise(rainUvA) * (0.65 + 0.35 * vNoise(rainUvB));
        float fogWisp = 0.78 + 0.22 * vNoise(vec2(vWorldPos.x * 0.16 + uTime * 0.28, vWorldPos.z * 0.16 - uTime * 0.19) + vWorldPos.y * 0.12);

        float mieLift = 1.0 + 0.36 * pow(max(0.0, -V.y), 2.4);

        // Restrained cinematic shaft density so concrete piers, cars & containers stay razor-sharp!
        float baseDensity = mix(0.032 + 0.022 * uWetness, 0.042 + 0.022 * uWetness, vLayer);
        float alpha = edge * vert * wallEdge * nearFade * farFade * curtain * fogWisp * mieLift * baseDensity;

        vec3 outerCol = mix(vec3(0.92, 0.42, 0.11), vec3(1.06, 0.60, 0.22), vUv.y);
        vec3 coreCol  = mix(vec3(1.02, 0.56, 0.19), vec3(1.14, 0.76, 0.34), vUv.y);
        vec3 col = mix(outerCol, coreCol, vLayer);
        col += vec3(0.28, 0.38, 0.60) * uLightning * 0.32;

        gl_FragColor = vec4(col * alpha, alpha);
      }
    `
  });
  const volShaftMesh = new THREE.Mesh(mergeGeometries(coneParts, false), volShaftMat);
  volShaftMesh.renderOrder = 4;
  scene.add(volShaftMesh);
  for (const g of coneParts) g.dispose();

  // --- BLENDER 4.5 DESTRUCTIBLE HIGHWAY OVERPASS PIERS (`street_overpass_pillar.glb`) + HAZARD COLLARS ---
  const layout = getInitialDestructiblesLayout();
  const pillarIntactFlags = layout.pillars.map(() => true);

  // Subtle industrial hazard warning collar band hugging each destructible pier shaft
  const collarGeo = new THREE.CylinderGeometry(1.42, 1.46, 0.42, 8);
  collarGeo.rotateY(Math.PI / 8);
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
      // Scale street_overpass_pillar.glb (height 9.10m) to 14.56m flush under the overhead viaduct girders!
      _pPos.set(p.x, 0, p.z);
      _pEuler.set(0, p.rotY || 0, 0);
      _pQuat.setFromEuler(_pEuler);
      _pScale.set(1.08, 1.60, 1.16);
      _pMat.compose(_pPos, _pQuat, _pScale);

      if (pillarConcreteInst) pillarConcreteInst.setMatrixAt(index, _pMat);
      if (pillarSteelInst) pillarSteelInst.setMatrixAt(index, _pMat);

      _pPos.set(p.x, 1.72, p.z);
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

  // Mount Blender 4.5 `street_overpass_pillar.glb` for all 12 destructible arena pillars + 8 outer viaduct piers!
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

      // Sync current intact/shattered state immediately
      for (let i = 0; i < layout.pillars.length; i++) {
        applyPillarInstanceMatrix(i, pillarIntactFlags[i]);
      }
      flushPillarMatrices();

      // Monumental outer highway viaduct approach piers flanking the perimeter arches strictly outside blast walls!
      const outerPiers = [];
      for (const az of [-48, -16, 16, 48]) {
        const px = az === -48 || az === 48 ? 71.6 : 75.6;
        outerPiers.push({ x: -px, z: az, rotY: Math.PI * 0.5 });
        outerPiers.push({ x:  px, z: az, rotY: Math.PI * 0.5 });
      }
      if (concGeo) {
        outerPierConcreteInst = new THREE.InstancedMesh(concGeo, pierConcreteMat, outerPiers.length);
        outerPierConcreteInst.castShadow = false;
        outerPierConcreteInst.receiveShadow = true;
        outerPierConcreteInst.frustumCulled = false;
        scene.add(outerPierConcreteInst);
      }
      if (pipeGeo) {
        outerPierSteelInst = new THREE.InstancedMesh(pipeGeo, pierSteelMat, outerPiers.length);
        outerPierSteelInst.castShadow = false;
        outerPierSteelInst.receiveShadow = true;
        outerPierSteelInst.frustumCulled = false;
        scene.add(outerPierSteelInst);
      }
      for (let i = 0; i < outerPiers.length; i++) {
        const op = outerPiers[i];
        _pPos.set(op.x, 0, op.z);
        _pEuler.set(0, op.rotY, 0);
        _pQuat.setFromEuler(_pEuler);
        _pScale.set(1.12, 1.62, 1.18);
        _pMat.compose(_pPos, _pQuat, _pScale);
        if (outerPierConcreteInst) outerPierConcreteInst.setMatrixAt(i, _pMat);
        if (outerPierSteelInst) outerPierSteelInst.setMatrixAt(i, _pMat);
      }
      if (outerPierConcreteInst) outerPierConcreteInst.instanceMatrix.needsUpdate = true;
      if (outerPierSteelInst) outerPierSteelInst.instanceMatrix.needsUpdate = true;
    }).catch(() => {});
  }

  // --- BLENDER 4.5 STACKED 40ft SHIPPING CONTAINERS (`shipping_container.glb`) — PERIMETER INDUSTRIAL BAYS ---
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

  // --- Destructible Concrete Jersey Barriers (High-Res Weathered Concrete PBR + 3D SH Probes) ---
  const barrierGeo = createJerseyBarrierGeo();
  const barrierMesh = new THREE.InstancedMesh(barrierGeo, dynamicConcreteMat, layout.barriers.length);
  barrierMesh.castShadow = true;
  barrierMesh.receiveShadow = true;
  barrierMesh.frustumCulled = false;
  scene.add(barrierMesh);

  // --- PRE-ALLOCATED POOLED COMBAT DEBRIS, HDR SPARKS, SPRAY/FIRE, TRACERS & CORES ---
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
    roughness: 0.34,
    metalness: 0.85,
    envMapIntensity: 1.4
  });
  attachSHProbeGI(shardMat, giRuntime, { cacheKey: 'ba-v2-shard-sh-v1', giScale: 1.1, specBounceScale: 0.4 });
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, MAX_SHARDS);
  shardMesh.castShadow = false;
  shardMesh.frustumCulled = false;
  scene.add(shardMesh);

  const MAX_SPARKS = 240;
  const sparkGeo = new THREE.BoxGeometry(0.048, 0.048, 0.82);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 6;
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
        if (r2 > 1.0) discard;
        float soft = pow(1.0 - r2, 1.85);
        float lum = max(vColor.r, max(vColor.g, vColor.b));
        float alpha = soft * (lum > 1.2 ? 0.54 : 0.24);
        gl_FragColor = vec4(vColor, alpha);
      }
    `
  });
  const puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
  puffMesh.frustumCulled = false;
  puffMesh.renderOrder = 5;
  scene.add(puffMesh);

  const MAX_TRACERS = 48;
  const tracerGeo = new THREE.BoxGeometry(0.10, 0.10, 2.35);
  const tracerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.15, 1.08, 0.30),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false
  });
  const tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, MAX_TRACERS);
  tracerMesh.frustumCulled = false;
  tracerMesh.renderOrder = 7;
  scene.add(tracerMesh);

  const MAX_CORES = 12;
  const coreGeo = createOverchargeCoreGeo();
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.85, 1.08, 0.28)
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

  // --- GPU-ANIMATED SLANTED STORM RAIN STREAKS (1 Draw Call, Zero CPU Loop!) ---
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

        float activeDrop = step(aSeed, 0.32 + uWetness * 0.68);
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
      varying float vAlpha;
      varying float vSodium;
      void main() {
        if (vAlpha <= 0.002) discard;
        vec3 baseRain = mix(vec3(0.42, 0.54, 0.72), vec3(1.18, 0.72, 0.32), vSodium * 0.85);
        baseRain += vec3(0.75, 0.9, 1.2) * uLightning;
        gl_FragColor = vec4(baseRain, vAlpha);
      }
    `
  });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 8;
  scene.add(rainMesh);

  let lightningFlash = 0.0;
  let nextAutoLightning = 9.0;

  function pulseLightning(strength = 1.0) {
    lightningFlash = Math.max(lightningFlash, strength);
  }

  function update(dt, timeSec, wetness, camPos, playerPos) {
    sharedUniforms.uTime.value = timeSec;
    sharedUniforms.uWetness.value = wetness;

    lightningFlash = Math.max(0.0, lightningFlash - dt * 2.85);
    if (wetness > 0.65 && timeSec > nextAutoLightning) {
      nextAutoLightning = timeSec + 8.5 + Math.random() * 9.5;
      lightningFlash = Math.max(lightningFlash, 0.68 + Math.random() * 0.32);
    }
    sharedUniforms.uLightning.value = lightningFlash;
    moonLight.intensity = 1.56 + lightningFlash * 2.4;

    if (playerPos) {
      moonLight.position.set(playerPos.x - 32, 58, playerPos.z - 38);
      moonLight.target.position.set(playerPos.x, 0, playerPos.z);
      moonLight.target.updateMatrixWorld();
    }

    if (camPos) {
      rainMat.uniforms.uCamPos.value.copy(camPos);
      skyDome.position.set(camPos.x, 0, camPos.z);
    }
  }

  function dispose() {
    disposeEnv();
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
    rebuildPMREM,
    pools: {
      slabMesh, MAX_SLABS,
      shardMesh, MAX_SHARDS,
      sparkMesh, MAX_SPARKS,
      puffMesh, MAX_PUFFS,
      tracerMesh, MAX_TRACERS,
      coreMesh, MAX_CORES
    },
    rainMesh,
    volShaftMesh,
    combatLightA,
    combatLightB,
    pulseLightning,
    getLightning: () => lightningFlash,
    update,
    dispose
  };
}
