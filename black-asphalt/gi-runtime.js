// BLACK ASPHALT: WRECKAGE — Shared C++20 Multi-Bounce GI Runtime State & Dynamic 3D L1 SH Probe Binder
// Manages zero-warning frame-0 placeholder textures, live hot-swap from `tools/gi-baker/gi_loader.js`,
// G-key Direct-Only vs Full 3-Bounce C++ GI toggle, and `onBeforeCompile` 3D SH probe injection for
// moving vehicles, wheels, destructible pillars, Jersey barriers, tumbling concrete slabs & armor shards.

import * as THREE from 'three';
import {
  loadGIBake,
  floatToHalf,
  GLSL_SAMPLE_GI_LIGHTMAP,
  GLSL_SAMPLE_SH_PROBES
} from '../tools/gi-baker/gi_loader.js';
import { GI_BAKE_CONFIG } from './viaduct-geo.js';

export { GLSL_SAMPLE_GI_LIGHTMAP, GLSL_SAMPLE_SH_PROBES };

function makePlaceholder2DHalf(r, g, b) {
  const data = new Uint16Array(2 * 2 * 4);
  const hr = floatToHalf(r), hg = floatToHalf(g), hb = floatToHalf(b), ha = floatToHalf(1.0);
  for (let i = 0; i < 4; i++) {
    data[i * 4 + 0] = hr;
    data[i * 4 + 1] = hg;
    data[i * 4 + 2] = hb;
    data[i * 4 + 3] = ha;
  }
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePlaceholder2DDir() {
  const data = new Uint8Array(2 * 2 * 4);
  for (let i = 0; i < 4; i++) {
    data[i * 4 + 0] = 128;
    data[i * 4 + 1] = 240; // upward bounce
    data[i * 4 + 2] = 128;
    data[i * 4 + 3] = 255; // full AO visibility
  }
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePlaceholder3DHalf(r, g, b) {
  const data = new Uint16Array(2 * 2 * 2 * 4);
  const hr = floatToHalf(r), hg = floatToHalf(g), hb = floatToHalf(b), ha = floatToHalf(1.0);
  for (let i = 0; i < 8; i++) {
    data[i * 4 + 0] = hr;
    data[i * 4 + 1] = hg;
    data[i * 4 + 2] = hb;
    data[i * 4 + 3] = ha;
  }
  const tex = new THREE.Data3DTexture(data, 2, 2, 2);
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

/**
 * Creates the singleton shared GI runtime state & uniform pool for Black Asphalt.
 */
export function createGIRuntime() {
  const phIrr = makePlaceholder2DHalf(0.45, 0.30, 0.20);
  const phDir = makePlaceholder2DDir();
  const phSh0 = makePlaceholder3DHalf(0.42, 0.28, 0.18);
  const phShZero = makePlaceholder3DHalf(0.0, 0.0, 0.0);

  const uniforms = {
    uGiIrradiance: { value: phIrr },
    uGiDirection:  { value: phDir },
    uGiSh0:        { value: phSh0 },
    uGiShX:        { value: phShZero },
    uGiShY:        { value: phShZero },
    uGiShZ:        { value: phShZero },
    uGiProbeMin:   { value: new THREE.Vector3(...GI_BAKE_CONFIG.probeMin) },
    uGiProbeMax:   { value: new THREE.Vector3(...GI_BAKE_CONFIG.probeMax) },
    uGiIntensity:  { value: 1.28 },
    uGiEnabled:    { value: 1.0 }
  };

  let bakedHandle = null;
  let loaded = false;
  let enabled = true;
  let meta = null;

  async function loadFromAssets(baseUrl = './assets/black-asphalt') {
    const gi = await loadGIBake(baseUrl, { THREE });
    bakedHandle = gi;
    meta = gi.meta;
    loaded = true;

    uniforms.uGiIrradiance.value = gi.irradianceTexture;
    uniforms.uGiDirection.value = gi.directionTexture;
    uniforms.uGiSh0.value = gi.probes.sh0;
    uniforms.uGiShX.value = gi.probes.shX;
    uniforms.uGiShY.value = gi.probes.shY;
    uniforms.uGiShZ.value = gi.probes.shZ;
    uniforms.uGiProbeMin.value.copy(gi.probes.probeMin);
    uniforms.uGiProbeMax.value.copy(gi.probes.probeMax);

    phIrr.dispose();
    phDir.dispose();
    phSh0.dispose();
    phShZero.dispose();

    return gi;
  }

  function setEnabled(flag) {
    enabled = !!flag;
    uniforms.uGiEnabled.value = enabled ? 1.0 : 0.0;
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function dispose() {
    if (bakedHandle) {
      bakedHandle.dispose();
      bakedHandle = null;
    } else {
      phIrr.dispose();
      phDir.dispose();
      phSh0.dispose();
      phShZero.dispose();
    }
  }

  return {
    uniforms,
    loadFromAssets,
    setEnabled,
    toggle,
    isEnabled: () => enabled,
    isLoaded: () => loaded,
    getMeta: () => meta,
    sampleCPU(x, y, z, nx = 0, ny = 1, nz = 0) {
      return bakedHandle ? bakedHandle.probes.sampleCPU(x, y, z, nx, ny, nz) : [0.42, 0.28, 0.18];
    },
    dispose
  };
}

/**
 * Patches any Three.js MeshStandardMaterial or MeshPhysicalMaterial (regular Mesh OR InstancedMesh!)
 * to sample the live C++ 24x10x24 3D L1 Spherical Harmonics volumetric probe grid in world space!
 */
export function attachSHProbeGI(material, giRuntime, opts = {}) {
  if (!material || !giRuntime) return material;
  const cacheTag = opts.cacheKey || 'ba-sh-probe-v1';
  const giScale = opts.giScale ?? 1.15;
  const specBounceScale = opts.specBounceScale ?? 0.34;
  const ambientKeep = opts.ambientKeep ?? 0.28;
  const iblKeep = opts.iblKeep ?? 0.36;

  const prevCompile = material.onBeforeCompile;
  material.customProgramCacheKey = () => cacheTag;

  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile(shader, renderer);
    }

    const u = giRuntime.uniforms;
    shader.uniforms.uGiSh0 = u.uGiSh0;
    shader.uniforms.uGiShX = u.uGiShX;
    shader.uniforms.uGiShY = u.uGiShY;
    shader.uniforms.uGiShZ = u.uGiShZ;
    shader.uniforms.uGiProbeMin = u.uGiProbeMin;
    shader.uniforms.uGiProbeMax = u.uGiProbeMax;
    shader.uniforms.uGiIntensity = u.uGiIntensity;
    shader.uniforms.uGiEnabled = u.uGiEnabled;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vGiProbeWPos;
        varying vec3 vGiProbeWNorm;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 _giWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          _giWp = instanceMatrix * _giWp;
        #endif
        _giWp = modelMatrix * _giWp;
        vGiProbeWPos = _giWp.xyz;
        mat3 _giNMat = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          _giNMat = _giNMat * mat3(instanceMatrix);
        #endif
        vGiProbeWNorm = normalize(_giNMat * objectNormal);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uGiIntensity;
        uniform float uGiEnabled;
        varying vec3 vGiProbeWPos;
        varying vec3 vGiProbeWNorm;
        ${GLSL_SAMPLE_SH_PROBES}
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        {
          vec3 _giWN = normalize(vGiProbeWNorm);
          if (!gl_FrontFacing) _giWN = -_giWN;
          vec3 _giProbeE = sampleGISHProbes(vGiProbeWPos, _giWN);
          if (uGiEnabled > 0.5) {
            irradiance *= ${ambientKeep.toFixed(3)};
            iblIrradiance *= ${iblKeep.toFixed(3)};
            irradiance += _giProbeE * (uGiIntensity * ${giScale.toFixed(3)});
            radiance += (_giProbeE * 0.318309886) * (uGiIntensity * ${specBounceScale.toFixed(3)});
          } else {
            irradiance *= 0.14;
            iblIrradiance *= 0.15;
            radiance *= 0.35;
          }
        }
        #include <lights_fragment_end>
        `
      );
  };

  material.needsUpdate = true;
  return material;
}
