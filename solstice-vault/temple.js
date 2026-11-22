// SOLSTICE VAULT & CAUSTIC SANCTUM — Shared Brutalist Architecture, Procedural Concrete +
// Projected Voronoi Caustics Shader, Analytical Nishita Sky, Dynamic PMREM IBL,
// Volumetric Skylight Sunbeams, Dust Motes & HalfFloat Action-Cam Post-Processing.
// 100% Pure Code / Zero Blender / Zero External Assets (Three.js 0.170.0).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const MAX_RIPPLES = 16;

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
    hemiGround: new THREE.Color(0x3a2b1c),
    hemiIntensity: 0.44,
    fogColor: new THREE.Color(0x9b724f),
    fogDensity: 0.0054,
    causticColor: new THREE.Color(0xffd68e),
    beamColor: new THREE.Color(0xffca72),
    beamOpacity: 0.48,
    waterTint: new THREE.Color(0x0c3430),
    waterDeepTint: new THREE.Color(0x041517),
    exposureBias: 0.96,
    envIntensity: 0.56,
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
    hemiGround: new THREE.Color(0x131c21),
    hemiIntensity: 0.52,
    fogColor: new THREE.Color(0x283845),
    fogDensity: 0.0082,
    causticColor: new THREE.Color(0x7be0ff),
    beamColor: new THREE.Color(0x8ec8e4),
    beamOpacity: 0.34,
    waterTint: new THREE.Color(0x08212b),
    waterDeepTint: new THREE.Color(0x030d14),
    exposureBias: 1.02,
    envIntensity: 0.48,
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
    hemiGround: new THREE.Color(0x070d16),
    hemiIntensity: 0.38,
    fogColor: new THREE.Color(0x09111f),
    fogDensity: 0.0064,
    causticColor: new THREE.Color(0x6ec4ff),
    beamColor: new THREE.Color(0x72b0ff),
    beamOpacity: 0.42,
    waterTint: new THREE.Color(0x051829),
    waterDeepTint: new THREE.Color(0x010811),
    exposureBias: 1.12,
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
// Procedural Geometry Helpers (Strict non-indexed attribute normalization)
// ============================================================================
function normalizeForMerge(geo) {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  const posAttr = nonIndexed.getAttribute('position');
  if (!nonIndexed.getAttribute('uv')) {
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvs[i * 2] = posAttr.getX(i) * 0.1;
      uvs[i * 2 + 1] = posAttr.getZ(i) * 0.1;
    }
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  // Keep only position, normal, uv for clean mergeGeometries compatibility
  for (const key of Object.keys(nonIndexed.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIndexed.deleteAttribute(key);
    }
  }
  return nonIndexed;
}

function addPart(list, geo, matrix) {
  const g = normalizeForMerge(geo);
  if (matrix) g.applyMatrix4(matrix);
  list.push(g);
}

function makeTransform(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

// Chamfered brutalist slab via ExtrudeGeometry (zero sharp programmer boxes)
function createChamferedSlab(width, height, depth, bevel = 0.12) {
  const hw = Math.max(0.05, width * 0.5 - bevel);
  const hh = Math.max(0.05, height * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const extrudeDepth = Math.max(0.05, depth - bevel * 2);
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

// Fluted monolithic octagonal/grooved pier shaft via ExtrudeGeometry
function createFlutedPierGeometry(radius, height, flutes = 12, fluteDepth = 0.11) {
  const shape = new THREE.Shape();
  const steps = flutes * 4;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wave = Math.cos(a * flutes);
    const r = radius - (0.5 - 0.5 * wave) * fluteDepth;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08
  });
  // Extrude runs along +Z; rotate so it rises along +Y
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// Roof vault slab with circular skylight oculus cutout (ExtrudeGeometry + Path hole)
function createOculusRoofBay(width, length, thickness, oculusRadius, segments = 40) {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hl);
  shape.lineTo(hw, -hl);
  shape.lineTo(hw, hl);
  shape.lineTo(-hw, hl);
  shape.closePath();

  if (oculusRadius > 0.2) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, oculusRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.16,
    bevelThickness: 0.16,
    curveSegments: segments
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// Brutalist portal wall with monumental arched cutout
function createArchedPortalWall(width, height, depth, archHalfWidth, archSpringY, archRadius) {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height);
  shape.lineTo(-hw, height);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-archHalfWidth, -0.5);
  hole.lineTo(-archHalfWidth, archSpringY);
  hole.absarc(0, archSpringY, archRadius, Math.PI, 0, true);
  hole.lineTo(archHalfWidth, -0.5);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.2, depth - 0.28),
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.14,
    bevelThickness: 0.14,
    curveSegments: 28
  });
  geo.translate(0, 0, -(depth - 0.28) * 0.5);
  return geo;
}

// Sculpted central split-monolith blade (angled trapezoidal brutalist slab)
function createMonolithBlade(mirrorSign) {
  const s = new THREE.Shape();
  // Cross section in XY plane, extruded along Z
  s.moveTo(mirrorSign * 3.4, -1.4);
  s.lineTo(mirrorSign * 6.8, -1.4);
  s.lineTo(mirrorSign * 6.2, 6.4);
  s.lineTo(mirrorSign * 4.1, 10.6);
  s.lineTo(mirrorSign * 2.9, 10.2);
  s.lineTo(mirrorSign * 3.8, 5.6);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 5.2,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.14,
    bevelThickness: 0.14
  });
  geo.translate(0, 0, -2.6);
  return geo;
}

// Beveled coffered oculus collar ring (LatheGeometry)
function createOculusCollar(radius, height) {
  const pts = [
    new THREE.Vector2(radius - 0.02, 0.0),
    new THREE.Vector2(radius + 0.55, 0.0),
    new THREE.Vector2(radius + 0.72, height * 0.28),
    new THREE.Vector2(radius + 0.48, height * 0.72),
    new THREE.Vector2(radius + 0.85, height),
    new THREE.Vector2(radius - 0.02, height),
    new THREE.Vector2(radius - 0.22, height * 0.6),
    new THREE.Vector2(radius - 0.02, 0.0)
  ];
  return new THREE.LatheGeometry(pts, 48);
}

// ============================================================================
// Procedural Brutalist Concrete + Live Projected Voronoi Caustics Material
// ============================================================================
function createBrutalistConcreteMaterial(sharedUniforms, options = {}) {
  const {
    baseColor = 0xb8b0a3,
    roughness = 0.78,
    metalness = 0.04,
    causticCeiling = 9.5,
    isSubmergedFloor = false
  } = options;

  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness,
    metalness
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uCausticColor = sharedUniforms.uCausticColor;
    shader.uniforms.uCausticIntensity = sharedUniforms.uCausticIntensity;
    shader.uniforms.uClipReflection = sharedUniforms.uClipReflection;
    shader.uniforms.uRipples = sharedUniforms.uRipples;
    shader.uniforms.uMood = sharedUniforms.uMood;
    shader.uniforms.uCausticCeiling = { value: causticCeiling };
    shader.uniforms.uIsFloor = { value: isSubmergedFloor ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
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
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uCausticColor;
        uniform float uCausticIntensity;
        uniform float uClipReflection;
        uniform vec4 uRipples[${MAX_RIPPLES}];
        uniform float uMood;
        uniform float uCausticCeiling;
        uniform float uIsFloor;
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

        // Sharp dual-octave Voronoi ridge network for optical water caustics
        float voronoiCausticLayer(vec2 uv, float t) {
          vec2 n = floor(uv);
          vec2 f = fract(uv);
          float md1 = 8.0;
          float md2 = 8.0;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 o = sHash22(n + g);
              o = 0.5 + 0.42 * sin(t * 1.15 + 6.28318 * o);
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
          return pow(clamp(1.0 - smoothstep(0.0, 0.28, edge), 0.0, 1.0), 2.6);
        }

        vec3 evalProjectedCaustics(vec3 wp, vec3 wn, float t) {
          // Project along reflected sun bounce vector from water surface y=0
          vec3 bounceDir = normalize(vec3(uSunDir.x, max(uSunDir.y, 0.28), uSunDir.z));
          vec2 projXZ = wp.xz - wp.y * (bounceDir.xz / max(bounceDir.y, 0.32)) * 0.55;

          // Subtle ripple-driven distortion on projected caustics
          float rippleBoost = 0.0;
          vec2 rippleWarp = vec2(0.0);
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 rp = uRipples[i];
            if (rp.w > 0.001) {
              float age = t - rp.z;
              if (age > 0.0 && age < 6.0) {
                vec2 diff = projXZ - rp.xy;
                float dist = length(diff);
                float radius = age * 7.2;
                float ring = exp(-pow((dist - radius) * 0.72, 2.0)) * exp(-age * 0.65) * rp.w;
                float wave = sin((dist - radius) * 4.4);
                rippleBoost += ring * (0.5 + 0.5 * wave);
                rippleWarp += normalize(diff + vec2(0.0001)) * ring * wave * 0.45;
              }
            }
          }

          // Organic fluid domain warp so Voronoi caustic web curves naturally like real optical water
          vec2 warpPos = projXZ + rippleWarp;
          vec2 fluidWarp = vec2(
            sin(warpPos.y * 0.42 + t * 0.72) * 0.48 + cos(warpPos.x * 0.28 - t * 0.54) * 0.32,
            cos(warpPos.x * 0.44 - t * 0.68) * 0.48 + sin(warpPos.y * 0.31 + t * 0.58) * 0.32
          );
          vec2 pA = (warpPos + fluidWarp) * 0.48 + vec2(t * 0.12, -t * 0.09);
          vec2 pB = ((warpPos - fluidWarp * 0.65) * 0.72) * mat2(0.82, -0.57, 0.57, 0.82) + vec2(-t * 0.10, t * 0.14);

          // Chromatic dispersion across R/G/B channels
          float cR = voronoiCausticLayer(pA + vec2(0.016, 0.0), t) * 0.65 + voronoiCausticLayer(pB + vec2(0.012, 0.01), t * 1.2) * 0.52;
          float cG = voronoiCausticLayer(pA, t) * 0.65 + voronoiCausticLayer(pB, t * 1.2) * 0.52;
          float cB = voronoiCausticLayer(pA - vec2(0.016, 0.008), t) * 0.65 + voronoiCausticLayer(pB - vec2(0.014, 0.0), t * 1.2) * 0.52;
          vec3 caust = vec3(cR, cG, cB);
          caust = pow(max(caust, vec3(0.0)), vec3(1.28)) * (1.0 + rippleBoost * 1.65);

          // Height attenuation up to uCausticCeiling (~9.5m)
          float heightMask;
          if (uIsFloor > 0.5) {
            heightMask = 1.15;
          } else {
            float aboveWater = smoothstep(-0.35, 0.15, wp.y);
            float upFade = 1.0 - smoothstep(0.4, uCausticCeiling, wp.y);
            // Underside arches & vertical pillars catch bounce light most vividly
            float facingBounce = clamp(0.42 + 0.58 * max(0.0, dot(wn, normalize(vec3(-uSunDir.x, -0.55, -uSunDir.z)))), 0.25, 1.0);
            float soffitBoost = 1.0 + max(0.0, -wn.y) * 0.65;
            heightMask = aboveWater * upFade * facingBounce * soffitBoost;
          }

          // Focus strongest caustics under sunlit nave & around open bays, softer deep inside crypts
          float naveSunMask = mix(0.46, 1.0, 1.0 - smoothstep(10.5, 22.0, abs(wp.x)));
          return caust * uCausticColor * uCausticIntensity * heightMask * naveSunMask;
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

        // Triplanar architectural board-formed concrete
        vec2 uvX = sWp.zy;
        vec2 uvY = sWp.xz;
        vec2 uvZ = sWp.xy;

        float macroNoise = sFbm2(uvX * 0.18) * sBlend.x + sFbm2(uvY * 0.18) * sBlend.y + sFbm2(uvZ * 0.18) * sBlend.z;
        float microPit   = sFbm2(uvX * 2.2)  * sBlend.x + sFbm2(uvY * 2.2)  * sBlend.y + sFbm2(uvZ * 2.2)  * sBlend.z;

        // Horizontal poured-concrete lift seams every 1.25m + vertical panel joints every 3.6m
        float wallMask = 1.0 - sBlend.y;
        float liftPhase = fract(sWp.y / 1.25);
        float liftSeam = smoothstep(0.0, 0.022, liftPhase) * smoothstep(1.0, 0.978, liftPhase);
        float boardGrain = sNoise2(vec2(sWp.y * 14.0, (sWp.x + sWp.z) * 0.85));
        float panelCoord = mix(sWp.z, sWp.x, step(sBlend.x, sBlend.z));
        float panelPhase = fract(panelCoord / 3.6);
        float panelJoint = smoothstep(0.0, 0.012, panelPhase) * smoothstep(1.0, 0.988, panelPhase);

        // Recessed brutalist formwork tie-rod holes
        vec2 tieCell = fract(vec2(panelCoord / 1.8, sWp.y / 1.25)) - 0.5;
        float tieHole = 1.0 - smoothstep(0.028, 0.055, length(tieCell * vec2(1.8, 1.25)));

        // Floor stone slab joints
        vec2 floorCell = fract(sWp.xz / 4.0);
        float floorJoint = smoothstep(0.0, 0.015, floorCell.x) * smoothstep(1.0, 0.985, floorCell.x)
                         * smoothstep(0.0, 0.015, floorCell.y) * smoothstep(1.0, 0.985, floorCell.y);

        float seamFactor = mix(floorJoint, liftSeam * mix(0.88, 1.0, panelJoint), wallMask);

        // Deeper architectural travertine/poured-concrete palette for dramatic chiaroscuro
        vec3 warmLimestone = vec3(0.56, 0.52, 0.46);
        vec3 coolMineral   = vec3(0.36, 0.36, 0.35);
        vec3 concreteTint = mix(coolMineral, warmLimestone, clamp(macroNoise * 0.8 + boardGrain * 0.2, 0.0, 1.0));
        concreteTint *= mix(0.84, 1.07, microPit);
        concreteTint *= mix(0.60, 1.0, seamFactor);
        concreteTint *= (1.0 - tieHole * 0.40 * wallMask);

        // Architectural crevice AO: darker deep in vaulted roof pockets, under soffits, and near corners
        float ceilingCrevice = 1.0 - smoothstep(19.5, 22.8, sWp.y) * 0.24;
        float soffitAO = mix(0.76, 1.0, smoothstep(-0.8, 0.2, sWn.y));
        float aisleAO = mix(1.0, 0.78, smoothstep(13.0, 22.5, abs(sWp.x)) * (1.0 - smoothstep(8.5, 11.0, sWp.y)));
        float waterEdgeStain = 1.0 - (1.0 - smoothstep(0.0, 1.65, abs(sWp.y))) * 0.22;

        // Height-gradient capillary wetness near y = 0
        float sWetness = 1.0 - smoothstep(-0.08, 1.38 + macroNoise * 0.45, sWp.y);
        if (uIsFloor > 0.5) sWetness = 1.0;
        // Rain mood wets exposed upper faces slightly too
        float rainWet = smoothstep(0.2, 0.9, sWn.y) * step(0.5, uMood) * step(uMood, 1.5) * 0.52;
        sWetness = clamp(max(sWetness, rainWet), 0.0, 1.0);

        diffuseColor.rgb = concreteTint * ceilingCrevice * soffitAO * aisleAO * waterEdgeStain;
        diffuseColor.rgb *= mix(1.0, 0.44, sWetness);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float roughMicro = sFbm2(vSanctumWorldPos.xz * 1.4 + vSanctumWorldPos.y * 1.1);
        float roughWet = 1.0 - smoothstep(-0.08, 1.42, vSanctumWorldPos.y);
        if (uIsFloor > 0.5) roughWet = 1.0;
        float rainWetR = smoothstep(0.2, 0.9, normalize(vSanctumWorldNormal).y) * step(0.5, uMood) * step(uMood, 1.5) * 0.55;
        roughWet = clamp(max(roughWet, rainWetR), 0.0, 1.0);
        roughnessFactor = clamp(mix(0.62, 0.94, roughMicro), 0.1, 0.98);
        roughnessFactor = mix(roughnessFactor, 0.09, roughWet * 0.92);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Procedural triplanar micro-relief + board-formwork normal bump in view space
        float bumpStep = 0.045;
        float h0 = sNoise2(vSanctumWorldPos.xz * 2.4 + vec2(vSanctumWorldPos.y * 3.1, 0.0));
        float hx = sNoise2((vSanctumWorldPos.xz + vec2(bumpStep, 0.0)) * 2.4 + vec2(vSanctumWorldPos.y * 3.1, 0.0));
        float hz = sNoise2((vSanctumWorldPos.xz + vec2(0.0, bumpStep)) * 2.4 + vec2(vSanctumWorldPos.y * 3.1, 0.0));
        float liftSlope = (smoothstep(0.015, 0.03, fract(vSanctumWorldPos.y / 1.25)) - smoothstep(0.97, 0.985, fract(vSanctumWorldPos.y / 1.25))) * 0.14;
        vec3 wPerturb = vec3((h0 - hx) * 0.35, liftSlope, (h0 - hz) * 0.35);
        normal = normalize(normal + mat3(viewMatrix) * wPerturb * 0.45);
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 projCaustics = evalProjectedCaustics(vSanctumWorldPos, normalize(vSanctumWorldNormal), uTime);
        totalEmissiveRadiance += projCaustics * 0.72;
        `
      );
  };

  return mat;
}

// Brushed bronze / inlaid architectural brass material with reflection clipping
function createBronzeTrimMaterial(sharedUniforms) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xc29b61,
    roughness: 0.26,
    metalness: 0.88
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uClipReflection = sharedUniforms.uClipReflection;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTrimWp;`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvTrimWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uClipReflection;\nvarying vec3 vTrimWp;`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\nif (uClipReflection > 0.5 && vTrimWp.y < -0.02) discard;`
      );
  };

  return mat;
}

// ============================================================================
// Analytical Nishita Rayleigh + Mie Physical Sky Dome
// ============================================================================
function createNishitaSkyMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uTime: sharedUniforms.uTime,
      uMood: sharedUniforms.uMood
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
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float cloudFbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = r * p * 2.05 + vec2(4.2, 1.9);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunDir = normalize(uSunDir);
        float y = max(dir.y, 0.001);
        float cosTheta = dot(dir, sunDir);

        // Analytical Rayleigh + Mie optical depth
        float zenithFactor = pow(1.0 - clamp(dir.y, 0.0, 1.0), 3.2);
        float sunHeight = clamp(sunDir.y, 0.04, 1.0);

        // Golden Hour (mood 0)
        vec3 goldenZenith  = mix(vec3(0.08, 0.22, 0.48), vec3(0.14, 0.36, 0.68), sunHeight);
        vec3 goldenHorizon = mix(vec3(1.45, 0.62, 0.24), vec3(0.95, 0.78, 0.60), smoothstep(0.12, 0.65, sunHeight));
        vec3 goldenSky = mix(goldenZenith, goldenHorizon, zenithFactor);
        float miePhase = pow(max(cosTheta, 0.0), 8.0) * 0.65 + pow(max(cosTheta, 0.0), 64.0) * 1.4;
        goldenSky += vec3(1.5, 0.92, 0.48) * miePhase * mix(1.35, 0.6, sunHeight);
        // Solar disc
        float sunDisc = smoothstep(0.9991, 0.99975, cosTheta);
        goldenSky += vec3(6.5, 4.4, 2.2) * sunDisc;

        // Storm Rain (mood 1)
        vec3 stormZenith  = vec3(0.07, 0.11, 0.16);
        vec3 stormHorizon = vec3(0.24, 0.32, 0.38);
        vec3 stormSky = mix(stormZenith, stormHorizon, pow(1.0 - clamp(dir.y, 0.0, 1.0), 2.1));
        stormSky += vec3(0.55, 0.72, 0.84) * pow(max(cosTheta, 0.0), 10.0) * 0.55;

        // Midnight Moon (mood 2)
        vec3 nightZenith  = vec3(0.015, 0.032, 0.078);
        vec3 nightHorizon = vec3(0.06, 0.12, 0.22);
        vec3 nightSky = mix(nightZenith, nightHorizon, pow(1.0 - clamp(dir.y, 0.0, 1.0), 2.8));
        nightSky += vec3(0.38, 0.62, 1.0) * pow(max(cosTheta, 0.0), 16.0) * 0.72;
        float moonDisc = smoothstep(0.9986, 0.9994, cosTheta);
        nightSky += vec3(3.6, 4.4, 5.8) * moonDisc;
        // Crisp stars above horizon
        if (dir.y > 0.04) {
          vec2 starGrid = floor(dir.xz / (dir.y + 0.35) * 140.0);
          float s = hash21(starGrid);
          float star = smoothstep(0.994, 0.9995, s) * smoothstep(0.04, 0.35, dir.y);
          nightSky += vec3(0.85, 0.92, 1.0) * star * 1.25;
        }

        // High-altitude sculpted cloud deck
        if (dir.y > 0.015) {
          vec2 cloudUV = dir.xz / (y + 0.18) * 1.15 + vec2(uTime * 0.008, -uTime * 0.004);
          float c = cloudFbm(cloudUV);
          float cMaskGolden = smoothstep(0.46, 0.78, c) * smoothstep(0.015, 0.22, dir.y);
          vec3 goldenCloudCol = mix(vec3(0.75, 0.52, 0.42), vec3(1.85, 1.18, 0.65), pow(max(cosTheta, 0.0), 3.0) * 0.75 + 0.25);
          goldenSky = mix(goldenSky, goldenCloudCol, cMaskGolden * 0.52);

          float cMaskStorm = smoothstep(0.28, 0.74, c) * smoothstep(0.01, 0.18, dir.y);
          vec3 stormCloudCol = mix(vec3(0.08, 0.11, 0.15), vec3(0.42, 0.52, 0.60), pow(max(cosTheta, 0.0), 4.0) * 0.5 + 0.2);
          stormSky = mix(stormSky, stormCloudCol, cMaskStorm * 0.82);

          float cMaskNight = smoothstep(0.50, 0.82, c) * smoothstep(0.02, 0.25, dir.y);
          vec3 nightCloudCol = mix(vec3(0.03, 0.05, 0.10), vec3(0.24, 0.38, 0.58), pow(max(cosTheta, 0.0), 5.0));
          nightSky = mix(nightSky, nightCloudCol, cMaskNight * 0.42);
        }

        // Blend cleanly by uMood (0=golden, 1=storm, 2=midnight)
        vec3 col = mix(goldenSky, stormSky, clamp(uMood, 0.0, 1.0));
        col = mix(col, nightSky, clamp(uMood - 1.0, 0.0, 1.0));

        // Below horizon warm/deep water-bounce fill (helps PMREM lower hemisphere look lush)
        if (dir.y < 0.0) {
          vec3 lowerBounce = mix(
            mix(vec3(0.18, 0.16, 0.12), vec3(0.07, 0.11, 0.13), clamp(uMood, 0.0, 1.0)),
            vec3(0.02, 0.05, 0.09),
            clamp(uMood - 1.0, 0.0, 1.0)
          );
          col = mix(col, lowerBounce, smoothstep(0.0, -0.25, dir.y));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

// ============================================================================
// Volumetric Skylight Sunbeam Cones (Additive Soft Depth-Faded Shafts)
// ============================================================================
function createSunbeamMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uBeamColor: sharedUniforms.uBeamColor,
      uBeamOpacity: sharedUniforms.uBeamOpacity,
      uClipReflection: sharedUniforms.uClipReflection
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
      uniform float uTime;
      uniform vec3 uBeamColor;
      uniform float uBeamOpacity;
      uniform float uClipReflection;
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

      void main() {
        if (uClipReflection > 0.5 && vWorldPos.y < 0.02) discard;
        // Soft cylinder edge falloff so rays never show geometric edges
        float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float edgeSoft = pow(clamp(ndv, 0.0, 1.0), 1.85);

        // Longitudinal attenuation (brightest near oculus, fading softly into water mist)
        float topFade = smoothstep(1.0, 0.80, vUv.y);
        float bottomFade = smoothstep(0.0, 0.24, vUv.y);
        float waterFloorFade = smoothstep(-0.2, 2.2, vWorldPos.y);

        // Internal drifting volumetric striations
        float streak1 = noise(vec2(vUv.x * 16.0 + uTime * 0.05, vUv.y * 2.5 - uTime * 0.06));
        float streak2 = noise(vec2(vUv.x * 28.0 - uTime * 0.04, vUv.y * 4.5 + uTime * 0.03));
        float streaks = 0.62 + 0.38 * (streak1 * 0.65 + streak2 * 0.35);

        // Camera proximity softening so flying right through a beam never pops
        float camDist = length(cameraPosition - vWorldPos);
        float camFade = smoothstep(1.8, 7.5, camDist);

        float alpha = edgeSoft * topFade * bottomFade * waterFloorFade * streaks * camFade * uBeamOpacity;
        float coreBoost = pow(edgeSoft, 2.2) * 0.65 + 0.55;
        gl_FragColor = vec4(uBeamColor * alpha * 1.85 * coreBoost, alpha);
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
    // Concentrate motes inside the sunlit nave & skylight columns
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
        // Slow float in Golden/Midnight; swift fall in Storm Rain
        p.x += sin(driftT * 0.9) * mix(0.85, 0.25, uRainAmount);
        p.z += cos(driftT * 0.75) * mix(0.85, 0.25, uRainAmount);
        float fallY = mod(p.y - uTime * mix(0.14, 14.5, uRainAmount) * aSeed.y, 21.0) + 0.35;
        p.y = fallY;

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPos;

        float dist = max(1.0, -mvPos.z);
        gl_PointSize = clamp((mix(22.0, 15.0, uRainAmount) * aSeed.y) / dist, 1.4, 7.5);

        // Brighter inside central skylight corridors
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
        // Circular soft bokeh dust OR vertical stretched raindrop streak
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
// Architectural Circuit Gate Rings (Used in SOLSTICE VAULT)
// ============================================================================
export function createCircuitGateMeshes(scene) {
  const group = new THREE.Group();
  const gateNodes = [];

  for (const g of CIRCUIT_GATES) {
    const holder = new THREE.Group();
    holder.position.set(g.pos[0], g.pos[1], g.pos[2]);

    const dirVec = new THREE.Vector3(g.dir[0], g.dir[1], g.dir[2]).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirVec);
    holder.quaternion.copy(q);

    // Outer chamfered architectural obsidian-bronze octagram ring
    const outerRingGeo = new THREE.TorusGeometry(g.radius, 0.16, 10, 32);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x26231f,
      metalness: 0.86,
      roughness: 0.28
    });
    const outerMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    holder.add(outerMesh);

    // Inner glowing energy halo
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

    // 4 architectural bronze corner brackets around the ring
    const finGeo = createChamferedSlab(0.24, 0.72, 0.42, 0.04);
    const finMat = new THREE.MeshStandardMaterial({
      color: 0xc9a05e,
      metalness: 0.9,
      roughness: 0.22
    });
    for (let k = 0; k < 4; k++) {
      const angle = k * Math.PI * 0.5 + Math.PI * 0.25;
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.set(Math.cos(angle) * (g.radius + 0.15), Math.sin(angle) * (g.radius + 0.15), 0);
      fin.rotation.z = angle - Math.PI * 0.5;
      holder.add(fin);
    }

    // Subtle holographic center chevron pointing along flight direction
    const chevShape = new THREE.Shape();
    chevShape.moveTo(0, 0.42);
    chevShape.lineTo(0.45, -0.25);
    chevShape.lineTo(0.26, -0.25);
    chevShape.lineTo(0, 0.15);
    chevShape.lineTo(-0.26, -0.25);
    chevShape.lineTo(-0.45, -0.25);
    chevShape.closePath();
    const chevGeo = new THREE.ShapeGeometry(chevShape);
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
// Main Sanctum Architecture Builder
// ============================================================================
export function createSanctumTemple(renderer, scene, options = {}) {
  const initialMoodKey = options.initialMood || 'golden';
  const initialMood = LIGHTING_MOODS[initialMoodKey] || LIGHTING_MOODS.golden;

  // Shared shader uniforms driven across concrete, sky, sunbeams, dust & water
  const rippleArray = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    rippleArray.push(new THREE.Vector4(0, 0, -999, 0));
  }

  const sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.48, 0.68).normalize() },
    uCausticColor: { value: initialMood.causticColor.clone() },
    uCausticIntensity: { value: options.causticIntensity ?? 1.28 },
    uBeamColor: { value: initialMood.beamColor.clone() },
    uBeamOpacity: { value: initialMood.beamOpacity },
    uClipReflection: { value: 0.0 },
    uRipples: { value: rippleArray },
    uMood: { value: initialMood.moodIndex },
    uRainAmount: { value: initialMood.rainAmount },
    uWaterTint: { value: initialMood.waterTint.clone() },
    uWaterDeepTint: { value: initialMood.waterDeepTint.clone() }
  };

  // --- Geometry Collections (Merged into <= 4 draw calls!) ---
  const concreteParts = [];
  const floorParts = [];
  const trimParts = [];

  // Static collision geometry (exact match to visual temple for FPV drone)
  const colliders = {
    cylinders: [], // { x, z, r, yMin, yMax }
    boxes: []      // { minX, maxX, minY, maxY, minZ, maxZ }
  };

  function addBoxCollider(cx, cy, cz, sx, sy, sz) {
    colliders.boxes.push({
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minY: cy - sy * 0.5,
      maxY: cy + sy * 0.5,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5
    });
  }

  function addCylinderCollider(x, z, r, yMin, yMax) {
    colliders.cylinders.push({ x, z, r, yMin, yMax });
  }

  // ------------------------------------------------------------------
  // 1. SUBMERGED BASIN FLOOR (y = -1.35) + Recessed Channel Plinths
  // ------------------------------------------------------------------
  const mainBasin = createChamferedSlab(140, 0.6, 200, 0.08);
  addPart(floorParts, mainBasin, makeTransform(0, -1.65, 0));

  // Stepped submerged sanctuary walkways flanking the central nave
  for (const sx of [-1, 1]) {
    const submergedStep = createChamferedSlab(4.2, 0.65, 132, 0.1);
    addPart(floorParts, submergedStep, makeTransform(sx * 12.5, -1.02, 0));

    // Brass inlaid drainage channel trim visible beneath clear water
    const brassStrip = createChamferedSlab(0.18, 0.08, 128, 0.02);
    addPart(trimParts, brassStrip, makeTransform(sx * 9.8, -1.30, 0));
  }

  // Central sunken sanctuary concentric stepped ring beneath the grand oculus
  for (let ring = 0; ring < 2; ring++) {
    const rad = 11.2 - ring * 2.6;
    const stepDisk = new THREE.CylinderGeometry(rad, rad + 0.35, 0.34, 48);
    addPart(floorParts, stepDisk, makeTransform(0, -1.18 + ring * 0.28, 0));
  }
  // Subtle circular brass inlay on submerged central dais
  const daisRing = new THREE.TorusGeometry(8.5, 0.07, 8, 56);
  daisRing.rotateX(Math.PI * 0.5);
  addPart(trimParts, daisRing, makeTransform(0, -0.74, 0));

  // ------------------------------------------------------------------
  // 2. MONUMENTAL FLUTED COLONNADE PIERS (Inner Nave + Outer Perimeter)
  // ------------------------------------------------------------------
  const innerPierZs = [-52, -38, -24, -10, 10, 24, 38, 52];
  const flutedPierGeo = createFlutedPierGeometry(1.18, 21.8, 12, 0.11);
  const pierPlinthGeo = createChamferedSlab(3.15, 1.85, 3.15, 0.14);
  const pierCapGeo = createChamferedSlab(3.65, 1.35, 3.65, 0.15);
  const pierBrassCollar = new THREE.CylinderGeometry(1.26, 1.26, 0.14, 24);

  const pillarFoamPositions = []; // Passed to water.js for shoreline meniscus foam!

  for (const sx of [-1, 1]) {
    const px = sx * 12.5;
    for (const pz of innerPierZs) {
      // Submerged & water-breaking brutalist plinth
      addPart(concreteParts, pierPlinthGeo, makeTransform(px, -0.42, pz));
      // Fluted shaft rising cleanly to roof vault
      addPart(concreteParts, flutedPierGeo, makeTransform(px, 0.45, pz));
      // Cantilevered capital
      addPart(concreteParts, pierCapGeo, makeTransform(px, 21.35, pz));
      // Inlaid bronze waterline accent ring
      addPart(trimParts, pierBrassCollar, makeTransform(px, 0.52, pz));

      addCylinderCollider(px, pz, 1.55, -1.4, 22.5);
      pillarFoamPositions.push([px, pz, 1.72]);
    }

    // Continuous monumental longitudinal architrave beam atop inner colonnade
    const naveBeam = createChamferedSlab(3.1, 2.2, 126, 0.16);
    addPart(concreteParts, naveBeam, makeTransform(px, 21.8, 0));
    addBoxCollider(px, 21.8, 0, 3.2, 2.4, 126);

    // Monumental upper nave clerestory concrete walls (y = 10.6..21.4) with deep rhythmic light slits!
    // Encloses the upper nave vault so the circular skylight oculi carve blazing golden shafts through shadow.
    // Keeps East ascent bay (sx > 0, z ∈ [-18..4]) completely open for Gate 8 -> Gate 9 vertical climb!
    const clerestoryBays = [-59, -45, -31, -17, 0, 17, 31, 45, 59];
    for (const cz of clerestoryBays) {
      if (sx > 0 && cz >= -18 && cz <= 2) continue;
      const bayWidth = cz === 0 ? 15.6 : 10.2;
      const clerePanel = createChamferedSlab(1.5, 10.4, bayWidth, 0.12);
      addPart(concreteParts, clerePanel, makeTransform(px + sx * 0.35, 15.8, cz));
      addBoxCollider(px + sx * 0.35, 15.8, cz, 1.7, 10.6, bayWidth);
    }

    // Side-aisle lower vault soffit deck (creates deep shadowed crypt tunnels x ∈ [13.5..23.5], y = 9.4)
    // Open bay slot near z ∈ [-16..-2] on East side so Gate 8 -> Gate 9 climbs seamlessly into the Oculus!
    const aisleRoofSegments = sx > 0
      ? [
          { z1: -62, z2: -20 },
          { z1: 4, z2: 62 }
        ]
      : [
          { z1: -62, z2: 62 }
        ];
    for (const seg of aisleRoofSegments) {
      const len = seg.z2 - seg.z1;
      const cz = (seg.z1 + seg.z2) * 0.5;
      const aisleDeck = createChamferedSlab(10.6, 1.35, len, 0.12);
      addPart(concreteParts, aisleDeck, makeTransform(sx * 18.2, 9.65, cz));
      addBoxCollider(sx * 18.2, 9.65, cz, 10.6, 1.4, len);
    }

    // Heavy transverse crypt vault ribs along the flooded side aisles (creates dramatic light/shadow cadence!)
    const ribZs = [-52, -38, -24, 10, 24, 38, 52];
    const cryptRibGeo = createChamferedSlab(9.2, 1.15, 1.05, 0.1);
    for (const rz of ribZs) {
      addPart(concreteParts, cryptRibGeo, makeTransform(sx * 18.0, 8.6, rz));
    }

    // Outer Perimeter Colonnade & Slotted Brise-Soleil Brutalist Wall (x = ±23.6)
    // Tall monolithic wall fins with rhythmic vertical light slits letting golden sun slice into crypts!
    const outerFinGeo = createChamferedSlab(1.85, 19.5, 4.4, 0.12);
    const outerPlinthGeo = createChamferedSlab(2.4, 2.1, 4.9, 0.14);
    for (let z = -60; z <= 60; z += 10) {
      addPart(concreteParts, outerPlinthGeo, makeTransform(sx * 23.6, -0.35, z));
      addPart(concreteParts, outerFinGeo, makeTransform(sx * 23.6, 9.8, z));
      pillarFoamPositions.push([sx * 23.6, z, 1.85]);
    }
    // Outer continuous upper fascia & lower submerged foundation
    const outerFascia = createChamferedSlab(2.1, 3.0, 134, 0.14);
    addPart(concreteParts, outerFascia, makeTransform(sx * 23.6, 20.6, 0));
    addBoxCollider(sx * 23.6, 10.5, 0, 2.2, 24.0, 136);
  }

  // ------------------------------------------------------------------
  // 3. COFFERED ROOF VAULT WITH MONUMENTAL CIRCULAR SKYLIGHT OCULI (y = 22)
  // ------------------------------------------------------------------
  const roofBays = [
    { z: 0,   len: 32, oculusR: 7.4 },  // Grand Central Solstice Oculus
    { z: -34, len: 36, oculusR: 5.1 },  // North Nave Oculus
    { z: 34,  len: 36, oculusR: 5.1 }   // South Nave Oculus
  ];

  const oculusSpecs = [];

  for (const bay of roofBays) {
    const bayGeo = createOculusRoofBay(24.6, bay.len, 1.75, bay.oculusR, 44);
    addPart(concreteParts, bayGeo, makeTransform(0, 21.8, bay.z));

    // Sculpted LatheGeometry coffered collar lining each skylight oculus
    const collarGeo = createOculusCollar(bay.oculusR, 2.15);
    addPart(concreteParts, collarGeo, makeTransform(0, 21.45, bay.z));

    // Inlaid bronze sun-ring catching bright golden specular glints at the oculus rim
    const bronzeOculus = new THREE.TorusGeometry(bay.oculusR - 0.08, 0.12, 10, 56);
    bronzeOculus.rotateX(Math.PI * 0.5);
    addPart(trimParts, bronzeOculus, makeTransform(0, 21.7, bay.z));

    oculusSpecs.push({ x: 0, y: 22.0, z: bay.z, radius: bay.oculusR });
  }

  // North & South roof end caps between z = ±52 and z = ±65
  for (const sz of [-1, 1]) {
    const endRoof = createOculusRoofBay(24.6, 15.0, 1.75, 3.2, 32);
    addPart(concreteParts, endRoof, makeTransform(0, 21.8, sz * 59.5));
    oculusSpecs.push({ x: 0, y: 22.0, z: sz * 59.5, radius: 3.2 });
  }

  // Transverse monumental roof ribs framing the oculi
  for (const rz of [-52, -17, 17, 52]) {
    const roofRib = createChamferedSlab(23.5, 2.2, 1.85, 0.14);
    addPart(concreteParts, roofRib, makeTransform(0, 21.2, rz));
  }

  // Twin Cantilevered Brutalist Viewing Balconies at z = ±22 (reaching inward from x = ±12.5 to ±5.2,
  // preserving an open 10.4m vertical central nave canyon for high-speed power-loops!)
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const canti = createChamferedSlab(7.2, 1.05, 3.6, 0.12);
      addPart(concreteParts, canti, makeTransform(sx * 8.6, 10.6, sz * 22));
      addBoxCollider(sx * 8.6, 10.6, sz * 22, 7.2, 1.15, 3.6);

      // Subtle bronze handrail accent along cantilevered deck
      const rail = createChamferedSlab(6.8, 0.1, 0.1, 0.02);
      addPart(trimParts, rail, makeTransform(sx * 8.6, 11.45, sz * 22 - sz * 1.65));
    }
  }

  // ------------------------------------------------------------------
  // 4. CENTRAL SPLIT-MONOLITH SANCTUARY ARCHWAY (x = 0, z = 0)
  // ------------------------------------------------------------------
  for (const sx of [-1, 1]) {
    const blade = createMonolithBlade(sx);
    addPart(concreteParts, blade, makeTransform(0, 0, 0));
    addBoxCollider(sx * 5.1, 4.8, 0, 3.2, 11.6, 5.4);
    pillarFoamPositions.push([sx * 5.0, 0.0, 2.35]);

    // Glowing inlaid vertical brass meridian stripe on inner face of split monolith
    const brassMeridian = createChamferedSlab(0.12, 8.8, 0.24, 0.02);
    addPart(trimParts, brassMeridian, makeTransform(sx * 3.45, 4.4, 0));
  }
  // Dramatic floating chamfered monolithic crown lintel bridging above the split blades at y = 10.6
  // (Clear flight opening underneath: 6.8m wide × 9.6m tall!)
  const monoCrown = createChamferedSlab(10.8, 1.15, 4.4, 0.14);
  addPart(concreteParts, monoCrown, makeTransform(0, 10.65, 0));
  addBoxCollider(0, 10.65, 0, 10.8, 1.25, 4.4);

  // ------------------------------------------------------------------
  // 5. NORTH & SOUTH MONUMENTAL TRIUMPHAL ARCHWAYS + FLOODED APSES (z = ±64..±82)
  // ------------------------------------------------------------------
  const portalWallGeo = createArchedPortalWall(24.0, 22.8, 2.8, 6.2, 6.8, 6.2);
  for (const sz of [-1, 1]) {
    const pz = sz * 64.0;
    addPart(concreteParts, portalWallGeo, makeTransform(0, -1.2, pz));

    // Left and right solid portal abutments (leaving open 12.4m wide × 12.8m tall arched central portal!)
    addBoxCollider(-9.3, 10.5, pz, 5.4, 23.0, 3.0);
    addBoxCollider(9.3, 10.5, pz, 5.4, 23.0, 3.0);
    addBoxCollider(0, 18.2, pz, 13.0, 8.8, 3.0);

    // Sculpted submerged obelisk monoliths standing in the open sunlit North & South Apses (z = ±78)
    for (const sx of [-1, 1]) {
      const obelisk = createChamferedSlab(2.6, 14.5, 2.6, 0.15);
      addPart(concreteParts, obelisk, makeTransform(sx * 14.5, 6.2, sz * 76.5, 0, sx * 0.25, 0));
      addCylinderCollider(sx * 14.5, sz * 76.5, 1.7, -1.4, 14.0);
      pillarFoamPositions.push([sx * 14.5, sz * 76.5, 1.9]);
    }

    // Curved/faceted apse backdrop colonnade wall at z = ±84 framing dramatic distant light
    for (let k = -3; k <= 3; k++) {
      const angle = k * 0.24;
      const ax = Math.sin(angle) * 26.0;
      const az = sz * (66.0 + Math.cos(angle) * 19.5);
      const apsePylon = createChamferedSlab(2.4, 18.0, 2.4, 0.14);
      addPart(concreteParts, apsePylon, makeTransform(ax, 7.8, az, 0, -angle * sz, 0));
      addCylinderCollider(ax, az, 1.6, -1.4, 17.5);
      pillarFoamPositions.push([ax, az, 1.7]);
    }
  }

  // Outer distant monumental horizon monoliths standing in the outer mirror water for epic depth!
  const distantMonoliths = [
    [-46, -34, 4.2, 24.0, 4.2],
    [46,  -28, 4.2, 26.0, 4.2],
    [-48,  26, 3.8, 20.0, 3.8],
    [48,   32, 4.5, 22.0, 4.5],
    [-38, -82, 5.0, 28.0, 3.5],
    [38,   82, 5.0, 28.0, 3.5]
  ];
  for (const [mx, mz, mw, mh, md] of distantMonoliths) {
    const mono = createChamferedSlab(mw, mh, md, 0.2);
    addPart(concreteParts, mono, makeTransform(mx, mh * 0.5 - 1.5, mz));
  }

  // --- Merge Geometries into Ultra-Lean Draw Calls ---
  const mergedConcreteGeo = mergeGeometries(concreteParts, false);
  const mergedFloorGeo = mergeGeometries(floorParts, false);
  const mergedTrimGeo = mergeGeometries(trimParts, false);

  for (const g of concreteParts) g.dispose();
  for (const g of floorParts) g.dispose();
  for (const g of trimParts) g.dispose();

  const concreteMat = createBrutalistConcreteMaterial(sharedUniforms, {
    baseColor: 0xbcb4a6,
    roughness: 0.78,
    metalness: 0.04,
    causticCeiling: 9.8,
    isSubmergedFloor: false
  });

  const floorMat = createBrutalistConcreteMaterial(sharedUniforms, {
    baseColor: 0x6f756e,
    roughness: 0.22,
    metalness: 0.05,
    causticCeiling: 2.0,
    isSubmergedFloor: true
  });

  const trimMat = createBronzeTrimMaterial(sharedUniforms);

  const templeGroup = new THREE.Group();

  const concreteMesh = new THREE.Mesh(mergedConcreteGeo, concreteMat);
  concreteMesh.castShadow = true;
  concreteMesh.receiveShadow = true;
  templeGroup.add(concreteMesh);

  const floorMesh = new THREE.Mesh(mergedFloorGeo, floorMat);
  floorMesh.receiveShadow = true;
  templeGroup.add(floorMesh);

  const trimMesh = new THREE.Mesh(mergedTrimGeo, trimMat);
  trimMesh.castShadow = false;
  trimMesh.receiveShadow = true;
  templeGroup.add(trimMesh);

  scene.add(templeGroup);

  // ------------------------------------------------------------------
  // 6. SKY DOME + DYNAMIC PMREM GENERATOR IBL
  // ------------------------------------------------------------------
  const skyGeo = new THREE.SphereGeometry(420, 32, 20);
  const skyMat = createNishitaSkyMaterial(sharedUniforms);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  // Offscreen sky scene for fast dynamic PMREM IBL updates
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

  // ------------------------------------------------------------------
  // 7. DIRECTIONAL SUNLIGHT (2048x2048 PCFSoftShadowMap) + HEMI + FOG
  // ------------------------------------------------------------------
  const sunLight = new THREE.DirectionalLight(initialMood.sunColor, initialMood.sunIntensity);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 220;
  const shadowExtent = 78;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(
    initialMood.hemiSky,
    initialMood.hemiGround,
    initialMood.hemiIntensity
  );
  scene.add(hemiLight);

  // Subtle upward golden-emerald caustic bounce fill light in central atrium
  const bounceLight = new THREE.PointLight(0xffcf88, 18.0, 42, 1.5);
  bounceLight.position.set(0, 2.2, 0);
  scene.add(bounceLight);

  scene.fog = new THREE.FogExp2(initialMood.fogColor.getHex(), initialMood.fogDensity);

  // ------------------------------------------------------------------
  // 8. VOLUMETRIC SKYLIGHT LIGHT-SHAFT CONES (Dynamic Sun-Tracking!)
  // ------------------------------------------------------------------
  const beamMat = createSunbeamMaterial(sharedUniforms);
  const beamGroup = new THREE.Group();
  const beamEntries = [];

  for (const oc of oculusSpecs) {
    const shaftLen = 36.0;
    // Open-ended tapered cone whose top aperture matches the skylight oculus
    const coneGeo = new THREE.CylinderGeometry(oc.radius * 0.88, oc.radius * 1.48, shaftLen, 32, 1, true);
    // Shift origin to top aperture so rotating pivots cleanly right inside the ceiling oculus!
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
  // Sun Angle & Lighting Mood Controller
  // ------------------------------------------------------------------
  let currentMood = initialMood;
  let sunElevationDeg = initialMood.defaultElevation;
  let sunAzimuthDeg = initialMood.azimuthDeg;
  let lastPmremElev = -999;
  let lastPmremMood = '';
  let lastPmremTime = -999;

  const _up = new THREE.Vector3(0, 1, 0);
  const _beamDir = new THREE.Vector3();
  const _beamQuat = new THREE.Quaternion();

  function applySunOrientation(forcePmrem = false) {
    const elevRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(sunElevationDeg, 10, 82));
    // Gently sweep azimuth alongside elevation so dragging the single Sun Angle slider
    // creates an epic diagonal light sweep across every colonnade pillar!
    const azimRad = THREE.MathUtils.degToRad(sunAzimuthDeg + (sunElevationDeg - 30) * 0.72);

    const cosE = Math.cos(elevRad);
    const sx = Math.sin(azimRad) * cosE;
    const sy = Math.sin(elevRad);
    const sz = Math.cos(azimRad) * cosE;

    sharedUniforms.uSunDir.value.set(sx, sy, sz).normalize();
    sunLight.position.copy(sharedUniforms.uSunDir.value).multiplyScalar(92);
    sunLight.target.position.set(0, 2, 0);
    sunLight.target.updateMatrixWorld();

    // Tilt volumetric skylight shafts along incoming ray (-sunDir)
    _beamDir.copy(sharedUniforms.uSunDir.value).normalize();
    // Cylinder local +Y points upward toward the sun!
    _beamQuat.setFromUnitVectors(_up, _beamDir);
    for (const entry of beamEntries) {
      entry.mesh.quaternion.copy(_beamQuat);
    }

    // Dynamic warm/gold shift as sun drops lower in Golden Hour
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

    sunLight.color.copy(mood.sunColor);
    sunLight.intensity = mood.sunIntensity;
    hemiLight.color.copy(mood.hemiSky);
    hemiLight.groundColor.copy(mood.hemiGround);
    hemiLight.intensity = mood.hemiIntensity;
    bounceLight.color.copy(mood.causticColor);
    bounceLight.intensity = mood.id === 'golden' ? 20.0 : mood.id === 'midnight' ? 14.0 : 12.0;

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

  // Analytical brightness estimate at camera world position (drives authentic dynamic exposure adaptation!)
  function sampleLocalLightFactor(worldPos) {
    // Deep inside flooded crypt side aisles (|x| > 13.2 && y < 9.5) is deeply shadowed
    const inSideCrypt =
      THREE.MathUtils.smoothstep(Math.abs(worldPos.x), 12.2, 16.0) *
      (1.0 - THREE.MathUtils.smoothstep(worldPos.y, 8.2, 10.6));

    // Near central oculus or nave oculi is blazing sunlit!
    let oculusGlow = 0.0;
    for (const oc of oculusSpecs) {
      const dx = worldPos.x - oc.x;
      const dz = worldPos.z - oc.z;
      const dist = Math.hypot(dx, dz);
      oculusGlow = Math.max(oculusGlow, 1.0 - THREE.MathUtils.smoothstep(dist, oc.radius * 0.5, oc.radius * 2.1));
    }

    // Open apses beyond z = ±64 are sunlit
    const inOpenApse = THREE.MathUtils.smoothstep(Math.abs(worldPos.z), 61.0, 68.0);
    const sunlit = Math.max(oculusGlow * (1.0 - inSideCrypt), inOpenApse);
    return THREE.MathUtils.clamp(0.32 + sunlit * 0.68 - inSideCrypt * 0.24, 0.14, 1.0);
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
    colliders,
    pillarFoamPositions,
    oculusSpecs,
    getMood: () => currentMood,
    getSunElevation: () => sunElevationDeg,
    setMood,
    setSunElevation,
    setCausticIntensity,
    sampleLocalLightFactor,
    update(elapsedTime) {
      sharedUniforms.uTime.value = elapsedTime;
      // Subtle warm shimmer on central caustic bounce light
      const shimmer = 1.0 + 0.08 * Math.sin(elapsedTime * 2.4) + 0.05 * Math.cos(elapsedTime * 3.9);
      bounceLight.intensity = (currentMood.id === 'golden' ? 20.0 : currentMood.id === 'midnight' ? 14.0 : 12.0) * shimmer;
    },
    dispose() {
      if (envRT) envRT.dispose();
      pmremGenerator.dispose();
    }
  };
}

// ============================================================================
// HalfFloat Action-Cam Post-Processing Composer
// (RenderPass -> UnrealBloomPass -> Custom FPV Barrel + Dynamic Exposure +
//  Water-Skim Droplet Refraction + ACESFilmic Tone Mapping ShaderPass)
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
    uVignette: { value: 0.32 }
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

    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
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

      // Subtle radial chromatic dispersion (stronger at boost/outer glass)
      vec2 radDir = sampleUv - 0.5;
      float chromaAmp = uChroma + uSpeedBoost * 0.0028 + length(dropOff) * 0.08;
      float r = texture2D(tDiffuse, clamp(sampleUv + radDir * chromaAmp, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, sampleUv).g;
      float b = texture2D(tDiffuse, clamp(sampleUv - radDir * chromaAmp, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);

      // Subtle droplet specular highlight rim
      float dropSpec = clamp(length(dropOff) * 14.0, 0.0, 1.0);
      col += vec3(0.75, 0.85, 0.95) * dropSpec * 0.18;

      // Dynamic eye-adaptation exposure
      col *= uExposure;

      // Single ACESFilmic tone-mapping pass
      col = acesFilmic(col);

      // Clean architectural filmic vignette
      float vig = 1.0 - smoothstep(0.55, 1.48, length(p)) * uVignette;
      col *= vig;

      // Exact sRGB encoding + subtle blue-noise-style hash dither
      col = linearToSRGB(col);
      float dither = (hash12(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) / 255.0;
      col = clamp(col + dither, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export function createSanctumComposer(renderer, scene, camera, options = {}) {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);

  const renderTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(size.x)),
    Math.max(1, Math.floor(size.y)),
    {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat
    }
  );

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  composer.setSize(window.innerWidth, window.innerHeight);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth * 0.5)), Math.max(1, Math.floor(window.innerHeight * 0.5))),
    options.bloomStrength ?? 0.24,
    options.bloomRadius ?? 0.36,
    options.bloomThreshold ?? 1.06
  );
  composer.addPass(bloomPass);

  const opticsPass = new ShaderPass(SanctumOpticsShader);
  opticsPass.uniforms.uBarrel.value = options.barrel ?? 0.035;
  opticsPass.uniforms.uChroma.value = options.chroma ?? 0.0012;
  opticsPass.uniforms.uVignette.value = options.vignette ?? 0.30;
  opticsPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
  composer.addPass(opticsPass);

  let adaptedExposure = 1.05;

  function resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    opticsPass.uniforms.uResolution.value.set(width, height);
  }

  function updateExposure(dt, localLightFactor, moodExposureBias = 1.05) {
    // Shadowed crypts raise exposure smoothly; bursting into sunlit courtyards flares then settles!
    const target = moodExposureBias * THREE.MathUtils.lerp(1.42, 0.90, localLightFactor);
    const rate = target < adaptedExposure ? 2.4 : 1.7;
    adaptedExposure += (target - adaptedExposure) * Math.min(1.0, dt * rate);
    opticsPass.uniforms.uExposure.value = adaptedExposure;
    return adaptedExposure;
  }

  return {
    composer,
    bloomPass,
    opticsPass,
    resize,
    updateExposure,
    render() {
      composer.render();
    },
    dispose() {
      renderTarget.dispose();
      composer.dispose();
    }
  };
}
