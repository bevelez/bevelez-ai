// REDLINE UNDERGROUND — Cassette No. 17
// Closed ~2.15 km Wet-Neon City Street Circuit, Glossy Wet Midnight Asphalt Shader,
// Animated Neon Chevron Turn-Barrier Walls, Elevated Overpass Deck, Start/Finish Gantry,
// and Illuminated Steel-Ribbed Sub-Harbor Tunnel.

import * as THREE from 'three';
import { GLSL_SAMPLE_GI_LIGHTMAP } from '../tools/gi-baker/gi_loader.js';
import {
  GLSL_REDLINE_SH_MODULAR,
  GLSL_TUNNEL_UV2_BOUNDS,
  GLSL_SOBEL_HELPER,
} from './gi-runtime.js';

export const ROAD_HALF_WIDTH = 11.5; // 23m wide 4-lane downtown boulevard
export const TRACK_SAMPLES = 760;
export const MAX_UNDERGLOWS = 6;

// Control points carefully laid out for a smooth, zero-self-intersection ~2.15 km closed loop:
// Downtown Start/Finish Straight -> Chinatown Turn 1 -> Skyway Overpass (+13.5m) ->
// Dockside S-Chicane & Drift Hairpin -> Illuminated Sub-Harbor Tunnel -> Final Sweeper
const RAW_CONTROL_POINTS = [
  new THREE.Vector3(-265,  0.0,  155), // 0: Final corner exit onto Start/Finish straight
  new THREE.Vector3(-265,  0.0,   35), // 1: Start/Finish gantry & grid
  new THREE.Vector3(-265,  0.0, -115), // 2: High-speed downtown straight end
  new THREE.Vector3(-232,  0.4, -245), // 3: Turn 1 Chinatown sweeping right
  new THREE.Vector3(-108,  2.2, -300), // 4: Mid-Town fast apex -> begins ramp
  new THREE.Vector3(  25,  7.8, -258), // 5: Skyway Overpass climb
  new THREE.Vector3( 162, 13.6, -280), // 6: Skyway Overpass crest
  new THREE.Vector3( 288, 12.6, -208), // 7: Elevated high-speed sweeper
  new THREE.Vector3( 322,  6.2,  -72), // 8: Overpass descent ramp
  new THREE.Vector3( 238,  0.8,   35), // 9: Dockside S-chicane left apex
  new THREE.Vector3( 318,  0.0,  150), // 10: Dockside wide outer swing
  new THREE.Vector3( 248,  0.0,  275), // 11: Dockside Drift Hairpin apex
  new THREE.Vector3( 112,  0.0,  228), // 12: Hairpin exit -> Tunnel approach
  new THREE.Vector3(   4, -2.6,  272), // 13: Sub-Harbor Tunnel entry
  new THREE.Vector3(-118, -3.6,  282), // 14: Sub-Harbor Tunnel deep sweep
  new THREE.Vector3(-228, -1.6,  246), // 15: Sub-Harbor Tunnel exit ramp
];

const UP_WORLD = new THREE.Vector3(0, 1, 0);

function buildTrackData() {
  const curve = new THREE.CatmullRomCurve3(RAW_CONTROL_POINTS, true, 'centripetal', 0.5);
  const totalLength = curve.getLength();

  const samples = [];
  const rawCurv = new Float32Array(TRACK_SAMPLES);

  // Pass 1: uniform arc-length positions & horizontal frames
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const u = i / TRACK_SAMPLES;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const rightFlat = new THREE.Vector3().crossVectors(tangent, UP_WORLD).normalize();
    const upFlat = new THREE.Vector3().crossVectors(rightFlat, tangent).normalize();
    samples.push({
      index: i,
      u,
      dist: u * totalLength,
      pos,
      tangent,
      right: rightFlat,
      up: upFlat,
      curvature: 0,
      bank: 0,
      halfWidth: ROAD_HALF_WIDTH,
      isTunnel: false,
      isOverpass: false,
      zone: 'downtown'
    });
  }

  // Pass 2: signed horizontal curvature (positive = right turn, negative = left turn)
  const ds = totalLength / TRACK_SAMPLES;
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const prev = samples[(i - 2 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = samples[(i + 2) % TRACK_SAMPLES];
    const dt = new THREE.Vector3().subVectors(next.tangent, prev.tangent).divideScalar(4 * ds);
    rawCurv[i] = dt.dot(samples[i].right);
  }

  // Smooth curvature over a 9-sample window for clean banking & chevron detection
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    let sum = 0;
    for (let k = -4; k <= 4; k++) {
      sum += rawCurv[(i + k + TRACK_SAMPLES) % TRACK_SAMPLES];
    }
    const c = sum / 9;
    const s = samples[i];
    s.curvature = c;

    // Zone classification by arc fraction u
    // Tunnel spans roughly control points 13..15 (u ~ 0.745 .. 0.915)
    // Overpass spans elevated section where pos.y > 4.2m
    const inTunnel = s.u >= 0.745 && s.u <= 0.912;
    const onOverpass = !inTunnel && s.pos.y >= 4.2;
    s.isTunnel = inTunnel;
    // Smooth 0..1 tunnel portal blend (~16m ramp at entry & exit for silky GI + AgX transitions)
    const tunIn = THREE.MathUtils.smoothstep(s.u, 0.738, 0.752);
    const tunOut = 1.0 - THREE.MathUtils.smoothstep(s.u, 0.905, 0.919);
    s.tunnelBlend = tunIn * tunOut;
    s.isOverpass = onOverpass;
    if (inTunnel) s.zone = 'tunnel';
    else if (onOverpass) s.zone = 'overpass';
    else if (s.u >= 0.57 && s.u <= 0.72) s.zone = 'hairpin';
    else if (s.u >= 0.14 && s.u <= 0.28) s.zone = 'chinatown';
    else s.zone = 'downtown';

    // Gentle authentic road banking into corners (up to ~8.5 deg, toned down in tunnel)
    const maxBank = inTunnel ? 0.065 : 0.145;
    const bank = THREE.MathUtils.clamp(-c * 14.5, -maxBank, maxBank);
    s.bank = bank;

    // Rotate right & up around tangent by bank angle
    const cosB = Math.cos(bank);
    const sinB = Math.sin(bank);
    const r0 = s.right.clone();
    const u0 = s.up.clone();
    s.right.copy(r0).multiplyScalar(cosB).addScaledVector(u0, sinB).normalize();
    s.up.copy(u0).multiplyScalar(cosB).addScaledVector(r0, -sinB).normalize();
  }

  // Locate start/finish line exact distance (near control point 1: x=-265, z=35)
  let startDist = 0;
  let bestStartD2 = Infinity;
  const startTarget = RAW_CONTROL_POINTS[1];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const d2 = samples[i].pos.distanceToSquared(startTarget);
    if (d2 < bestStartD2) {
      bestStartD2 = d2;
      startDist = samples[i].dist;
    }
  }

  function wrapDist(dist) {
    let d = dist % totalLength;
    if (d < 0) d += totalLength;
    return d;
  }

  function sampleAtDist(dist, out = {}) {
    const d = wrapDist(dist);
    const fIdx = (d / totalLength) * TRACK_SAMPLES;
    const i0 = Math.floor(fIdx) % TRACK_SAMPLES;
    const i1 = (i0 + 1) % TRACK_SAMPLES;
    const alpha = fIdx - Math.floor(fIdx);
    const a = samples[i0];
    const b = samples[i1];

    if (!out.pos) out.pos = new THREE.Vector3();
    if (!out.tangent) out.tangent = new THREE.Vector3();
    if (!out.right) out.right = new THREE.Vector3();
    if (!out.up) out.up = new THREE.Vector3();

    out.pos.lerpVectors(a.pos, b.pos, alpha);
    out.tangent.lerpVectors(a.tangent, b.tangent, alpha).normalize();
    out.right.lerpVectors(a.right, b.right, alpha).normalize();
    out.up.crossVectors(out.right, out.tangent).normalize();
    out.dist = d;
    out.u = d / totalLength;
    out.curvature = a.curvature + (b.curvature - a.curvature) * alpha;
    out.bank = a.bank + (b.bank - a.bank) * alpha;
    out.halfWidth = ROAD_HALF_WIDTH;
    out.isTunnel = alpha < 0.5 ? a.isTunnel : b.isTunnel;
    out.tunnelBlend = a.tunnelBlend + (b.tunnelBlend - a.tunnelBlend) * alpha;
    out.isOverpass = alpha < 0.5 ? a.isOverpass : b.isOverpass;
    out.zone = alpha < 0.5 ? a.zone : b.zone;
    return out;
  }

  // Fast local-window spline projection with global fallback
  const _tmpDiff = new THREE.Vector3();
  function projectWorldToTrack(worldPos, hintDist = null, out = {}) {
    let bestIdx = 0;
    let bestD2 = Infinity;

    if (hintDist !== null && Number.isFinite(hintDist)) {
      const centerIdx = Math.floor((wrapDist(hintDist) / totalLength) * TRACK_SAMPLES) % TRACK_SAMPLES;
      const win = 24;
      for (let k = -win; k <= win; k++) {
        const idx = (centerIdx + k + TRACK_SAMPLES) % TRACK_SAMPLES;
        const p = samples[idx].pos;
        const dx = worldPos.x - p.x;
        const dz = worldPos.z - p.z;
        const dy = (worldPos.y - p.y) * 0.5;
        const d2 = dx * dx + dz * dz + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
    }

    // Fallback global scan if far from hint
    if (bestD2 > 2200) {
      bestD2 = Infinity;
      for (let i = 0; i < TRACK_SAMPLES; i++) {
        const p = samples[i].pos;
        const dx = worldPos.x - p.x;
        const dz = worldPos.z - p.z;
        const dy = (worldPos.y - p.y) * 0.45;
        const d2 = dx * dx + dz * dz + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
    }

    const base = samples[bestIdx];
    _tmpDiff.subVectors(worldPos, base.pos);
    const along = _tmpDiff.dot(base.tangent);
    const refinedDist = wrapDist(base.dist + along);
    sampleAtDist(refinedDist, out);

    _tmpDiff.subVectors(worldPos, out.pos);
    out.lateral = _tmpDiff.dot(out.right);
    out.vertical = _tmpDiff.dot(out.up);
    return out;
  }

  // Distance check helper for city building clearance
  function minDistanceToTrackXZ(x, z) {
    let minD2 = Infinity;
    for (let i = 0; i < TRACK_SAMPLES; i += 2) {
      const p = samples[i].pos;
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    return Math.sqrt(minD2);
  }

  return {
    curve,
    samples,
    totalLength,
    startDist,
    halfWidth: ROAD_HALF_WIDTH,
    wrapDist,
    sampleAtDist,
    projectWorldToTrack,
    minDistanceToTrackXZ
  };
}

// --- WESTLINE-Style Wet Midnight Asphalt Material (GLSL3 + High-Res WebP PBR Albedo/Normal/Rough/Puddle + Sky/Taillight Reflections + C++ 3D SH GI) ---
const MAX_CAR_FX = 4;

function createWetAsphaltMaterial(startDist, totalLength, giRuntime, v2Assets = null) {
  const glowPos = [];
  const glowColor = [];
  for (let i = 0; i < MAX_UNDERGLOWS; i++) {
    glowPos.push(new THREE.Vector4(0, -100, 0, 1.0));
    glowColor.push(new THREE.Vector4(0, 0, 0, 0.0));
  }

  const tailPos = [];
  const tailDir = [];
  const carPos = [];
  const carFwd = [];
  const carRight = [];
  for (let i = 0; i < MAX_CAR_FX; i++) {
    tailPos.push(new THREE.Vector4(0, -100, 0, 0.0));
    tailDir.push(new THREE.Vector3(0, 0, -1));
    carPos.push(new THREE.Vector3(0, -100, 0));
    carFwd.push(new THREE.Vector3(0, 0, -1));
    carRight.push(new THREE.Vector3(1, 0, 0));
  }

  const giU = giRuntime?.uniforms ?? {};
  const fallbackNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  fallbackNormal.needsUpdate = true;
  const fallbackRough = new THREE.DataTexture(new Uint8Array([204, 204, 204, 255]), 1, 1);
  fallbackRough.needsUpdate = true;
  const fallbackPuddle = new THREE.DataTexture(new Uint8Array([56, 56, 56, 255]), 1, 1);
  fallbackPuddle.needsUpdate = true;
  const fallbackSky = new THREE.DataTexture(new Uint8Array([14, 24, 46, 255]), 1, 1);
  fallbackSky.colorSpace = THREE.SRGBColorSpace;
  fallbackSky.needsUpdate = true;
  const fallbackReflect = new THREE.DataTexture(new Uint8Array([10, 16, 28, 255]), 1, 1);
  fallbackReflect.needsUpdate = true;

  const uHasSkyMap = { value: v2Assets?.sky?.getTexture?.() ? 1.0 : 0.0 };
  if (v2Assets?.sky?.onReady) {
    v2Assets.sky.onReady(() => {
      uHasSkyMap.value = 1.0;
    });
  }

  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uTime: { value: 0 },
      uStartDist: { value: startDist },
      uTotalLength: { value: totalLength },
      uGlowPos: { value: glowPos },
      uGlowColor: { value: glowColor },
      uTailPos: { value: tailPos },
      uTailDir: { value: tailDir },
      uCarPos: { value: carPos },
      uCarFwd: { value: carFwd },
      uCarRight: { value: carRight },
      uHeadPos: { value: new THREE.Vector3(0, 1, 0) },
      uHeadDir: { value: new THREE.Vector3(0, 0, -1) },
      uHeadRight: { value: new THREE.Vector3(1, 0, 0) },
      uFogColor: { value: new THREE.Color(0x0d1526) },
      uFogDensity: { value: 0.0036 },
      uNitroBoost: { value: 0.0 },
      uReflectMap: { value: fallbackReflect },
      uReflectVP: { value: new THREE.Matrix4() },
      uHasReflectMap: { value: 0.0 },
      uAsphaltMap: v2Assets?.asphalt?.albedoUniform ?? giU.uAsphaltMap ?? { value: null },
      uAsphaltNormalMap: v2Assets?.asphalt?.normalUniform ?? { value: fallbackNormal },
      uAsphaltRoughMap: v2Assets?.asphalt?.roughUniform ?? { value: fallbackRough },
      uPuddleMaskMap: v2Assets?.asphalt?.puddleUniform ?? { value: fallbackPuddle },
      uSkyMap: v2Assets?.sky?.uniform ?? { value: fallbackSky },
      uHasSkyMap,
      uGiSh0: giU.uGiSh0 ?? { value: null },
      uGiShX: giU.uGiShX ?? { value: null },
      uGiShY: giU.uGiShY ?? { value: null },
      uGiShZ: giU.uGiShZ ?? { value: null },
      uGiProbeMin: giU.uGiProbeMin ?? { value: new THREE.Vector3(-20, -13, 0) },
      uGiProbeMax: giU.uGiProbeMax ?? { value: new THREE.Vector3(20, 15, 68) },
      uGiIntensity: giU.uGiIntensity ?? { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      in float aCurvature;
      in float aTunnel;
      in vec3 aRoadRight;
      in vec3 aRoadTan;
      out vec3 vWorldPos;
      out vec3 vWorldNormal;
      out vec3 vRoadRight;
      out vec3 vRoadTan;
      out vec2 vRoadUv; // x = across [-1.08..1.08], y = longitudinal meters
      out float vCurvature;
      out float vTunnel;

      void main() {
        vRoadUv = uv;
        vCurvature = aCurvature;
        vTunnel = aTunnel;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        mat3 m3 = mat3(modelMatrix);
        vWorldNormal = normalize(m3 * normal);
        vRoadRight = normalize(m3 * aRoadRight);
        vRoadTan = normalize(m3 * aRoadTan);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      #define MAX_GLOWS ${MAX_UNDERGLOWS}
      #define MAX_CARS ${MAX_CAR_FX}

      uniform float uTime;
      uniform float uStartDist;
      uniform float uTotalLength;
      uniform vec4 uGlowPos[MAX_GLOWS];
      uniform vec4 uGlowColor[MAX_GLOWS];
      uniform vec4 uTailPos[MAX_CARS];
      uniform vec3 uTailDir[MAX_CARS];
      uniform vec3 uCarPos[MAX_CARS];
      uniform vec3 uCarFwd[MAX_CARS];
      uniform vec3 uCarRight[MAX_CARS];
      uniform vec3 uHeadPos;
      uniform vec3 uHeadDir;
      uniform vec3 uHeadRight;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uNitroBoost;
      uniform sampler2D uReflectMap;
      uniform mat4 uReflectVP;
      uniform float uHasReflectMap;
      uniform sampler2D uAsphaltMap;
      uniform sampler2D uAsphaltNormalMap;
      uniform sampler2D uAsphaltRoughMap;
      uniform sampler2D uPuddleMaskMap;
      uniform sampler2D uSkyMap;
      uniform float uHasSkyMap;

      ${GLSL_REDLINE_SH_MODULAR}
      ${GLSL_SOBEL_HELPER}

      in vec3 vWorldPos;
      in vec3 vWorldNormal;
      in vec3 vRoadRight;
      in vec3 vRoadTan;
      in vec2 vRoadUv;
      in float vCurvature;
      in float vTunnel;

      out vec4 fragColor;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // Rich 3-octave animated concentric raindrop micro-ripples + splash crowns across wet asphalt!
      vec3 rainRipplesAndSplash(vec2 p, float t) {
        vec2 grad = vec2(0.0);
        float splash = 0.0;
        for (int i = 0; i < 3; i++) {
          float sc = i == 0 ? 1.35 : (i == 1 ? 2.25 : 3.65);
          vec2 uv = p * sc;
          vec2 id = floor(uv);
          vec2 gv = fract(uv) - 0.5;
          float rnd = hash21(id + float(i) * 17.3);
          float phase = fract(t * (1.15 + rnd * 0.65) + rnd);
          vec2 c = (vec2(hash21(id + 3.1), hash21(id + 9.7)) - 0.5) * 0.52;
          vec2 d = gv - c;
          float dist = length(d) + 1e-4;
          float ring = sin((dist - phase * 0.48) * 48.0) * exp(-dist * 7.2) * (1.0 - phase) * smoothstep(0.0, 0.06, phase);
          grad += (d / dist) * ring * (i == 2 ? 0.055 : 0.088);
          // Crisp tiny white-lit raindrop splash crown right at impact (phase 0..0.16)
          float impact = smoothstep(0.16, 0.02, phase) * smoothstep(0.095, 0.015, dist) * step(0.35, rnd);
          splash += impact * (0.45 + 0.55 * sin(dist * 70.0));
        }
        return vec3(grad, clamp(splash, 0.0, 1.0));
      }

      // Subtle moody midnight-twilight sky reflection lookup (strictly dark navy/sapphire, NEVER milky cyan!)
      vec3 sampleSkyReflection(vec3 dir) {
        float h = clamp(max(dir.y, 0.0), 0.0, 1.0);
        vec3 baseTwilight = mix(vec3(0.052, 0.088, 0.155), vec3(0.012, 0.022, 0.048), smoothstep(0.0, 0.55, h));
        if (uHasSkyMap < 0.5) return baseTwilight;
        float az = atan(dir.x, abs(dir.z) < 1e-5 && abs(dir.x) < 1e-5 ? 1e-5 : -dir.z);
        float el = asin(clamp(max(dir.y, 0.01), 0.0, 1.0));
        float u = 0.5 + az / 2.25;
        float v = clamp(el / 0.88 + 0.02, 0.008, 0.992);
        vec3 tex = texture(uSkyMap, vec2(u, v)).rgb;
        // Desaturate and deepen storm sky so wet tarmac stays rich obsidian-navy instead of cyan paint
        float tLum = rlLuma(tex);
        vec3 moodyTex = mix(vec3(tLum), tex, 0.45) * vec3(0.32, 0.42, 0.62);
        return moodyTex * 0.55 + baseTwilight * 0.72;
      }

      void main() {
        float x = vRoadUv.x; // -1..1 across tarmac, outside is curb shoulder
        float s = vRoadUv.y; // longitudinal distance in meters
        float absX = abs(x);
        float viewDist = length(cameraPosition - vWorldPos);
        float detailFade = smoothstep(175.0, 14.0, viewDist);

        // --- High-Res WebP Wet Asphalt PBR Maps (Multi-Scale Anti-Tile Blend + Macro Tar Variation) ---
        vec2 uvFine  = vec2(x * 4.8, s * 0.30);
        vec2 uvMacro = vec2(x * 1.65, s * 0.095) + vec2(0.37, 0.21);
        vec3 texFine = texture(uAsphaltMap, uvFine).rgb;
        vec3 texMacro = texture(uAsphaltMap, uvMacro).rgb;
        vec3 asphaltTex = mix(texFine, texMacro, 0.34);
        float texLum = rlLuma(asphaltTex);
        // Large non-repeating bituminous tar patch variation breaks up any longitudinal repetition
        float tarPatch = vnoise(vec2(x * 1.35 + 2.1, s * 0.018)) * 0.65 + vnoise(vec2(x * 3.1, s * 0.045)) * 0.35;

        float roughFine = texture(uAsphaltRoughMap, uvFine).r;
        float roughMacro = texture(uAsphaltRoughMap, uvMacro).r;
        float roughMapVal = mix(roughFine, roughMacro, 0.34);

        // Subtle aggregate porosity, dark tar crevices & polished rain-slicked tire channels
        float crackMask = smoothstep(0.065, 0.022, texLum);
        // Helper: Metal-safe squared Gaussian (NEVER use pow(signed, 2.0) in GLSL -> NaN on Apple Silicon!)
        float wt1 = (absX - 0.19) * 8.5;
        float wt2 = (absX - 0.36) * 8.5;
        float wt3 = (absX - 0.61) * 8.5;
        float wt4 = (absX - 0.78) * 8.5;
        float wheelTracks = exp(-wt1 * wt1) + exp(-wt2 * wt2) + exp(-wt3 * wt3) + exp(-wt4 * wt4);
        float curbGutter = smoothstep(0.80, 0.94, absX);

        // --- Lane-Aligned Feathered Rain Puddles (~22% coverage strictly in tire ruts, gutters & road dips!) ---
        // Elongated along longitudinal travel axis s (ZERO giant 50% cookie-cutter amoeba blobs!)
        vec2 pWarp = vec2(
          vnoise(vec2(x * 3.6, s * 0.022) + vec2(1.7, 4.3)) - 0.5,
          vnoise(vec2(x * 3.6, s * 0.022) + vec2(9.1, 2.7)) - 0.5
        ) * 0.14;
        float pTex = texture(uPuddleMaskMap, vec2(x * 2.2, s * 0.015) + pWarp).r;
        float laneRunoff = vnoise(vec2(x * 4.4, s * 0.018) + pWarp * 1.1);
        float fineBreak = vnoise(vec2(x * 14.0, s * 0.14) + vec2(4.2, 7.8));
        float gritBreak = (clamp(texLum * 2.4, 0.0, 1.0) - 0.5) * 0.14;

        float wetField = clamp(
          0.16
            + wheelTracks * 0.42
            + curbGutter * 0.44
            + (laneRunoff - 0.46) * 0.36
            + (pTex - 0.50) * 0.22
            + (fineBreak - 0.50) * 0.16
            + crackMask * 0.06
            + gritBreak
            - vTunnel * 0.34,
          0.0, 1.0
        );

        // Continuous rain-drenched damp film across ENTIRE road + wide feathered wet-darkened rim around ~22% puddles!
        float dampMask = smoothstep(0.04, 0.38, wetField) * mix(1.0, 0.72, vTunnel);
        float puddleRim = smoothstep(0.42, 0.58, wetField) * (1.0 - smoothstep(0.60, 0.76, wetField)) * mix(1.0, 0.35, vTunnel);
        float puddle = smoothstep(0.52, 0.76, wetField) * mix(1.0, 0.38, vTunnel);

        // Wet damp asphalt (0.28..0.56 textured grit breakup) smoothly contrasting against glassy mirror puddles (0.042..0.075)!
        float baseRough = clamp(mix(0.36, 0.58, roughMapVal) - wheelTracks * 0.11, 0.24, 0.60);
        float dampRough = mix(baseRough, 0.20, dampMask * 0.68);
        float roughness = mix(dampRough, 0.042, puddle);

        // Rich dark rain-soaked Shutoko charcoal asphalt with darkened capillary wet-ring around every puddle!
        vec3 dryAlbedo = asphaltTex * vec3(0.14, 0.16, 0.20) * (0.80 + 0.34 * tarPatch) + vec3(0.003, 0.005, 0.008);
        dryAlbedo *= mix(1.0, 0.72, wheelTracks * 0.52);
        vec3 baseCol = dryAlbedo * mix(1.0, 0.54, dampMask) * mix(1.0, 0.65, puddleRim) * mix(1.0, 0.54, puddle);

        // Grounded dark contact ambient occlusion welding BOTH concrete Jersey guardrail bases firmly into the wet tarmac!
        float guardrailContactAO = 1.0 - 0.78 * smoothstep(0.84, 0.97, absX);
        baseCol *= guardrailContactAO;

        // --- Refined Weathered Midnight Highway Markings (Subtle Wet Thermoplastics) ---
        float centerDouble = smoothstep(0.015, 0.007, abs(absX - 0.024));
        vec3 paintCol = vec3(0.76, 0.48, 0.14); // grounded warm highway amber
        float paintMask = centerDouble * 0.76;

        float dashPattern = step(0.50, fract(s * 0.082));
        float laneDash = smoothstep(0.013, 0.006, abs(absX - 0.48)) * dashPattern;
        paintCol = mix(paintCol, vec3(0.64, 0.70, 0.78), laneDash);
        paintMask = max(paintMask, laneDash * 0.62);

        float edgeLine = smoothstep(0.015, 0.007, abs(absX - 0.905));
        paintCol = mix(paintCol, vec3(0.66, 0.72, 0.80), edgeLine);
        paintMask = max(paintMask, edgeLine * 0.68);

        // --- Sleek Matte Carbon-Slate Curbs + Recessed Warm-Amber / Deep-Crimson LED Cat's-Eye Markers ---
        // (Zero screaming pink-and-white arcade candy-cane stripes!)
        float sharpCurve = smoothstep(0.0040, 0.0092, abs(vCurvature));
        float onCurb = smoothstep(0.925, 0.955, absX);
        float curbJoint = smoothstep(0.06, 0.0, abs(fract(s * 0.36) - 0.5));
        vec3 curbSlate = (vec3(0.042, 0.048, 0.062) + asphaltTex * 0.045) * (1.0 - curbJoint * 0.42);
        baseCol = mix(baseCol, curbSlate, onCurb * 0.92);
        roughness = mix(roughness, 0.44, onCurb * 0.75);

        // Recessed highway cat's-eye LED edge markers every 7.5m along both curb lips!
        float studPhase = abs(fract(s / 7.5) - 0.5) * 7.5;
        float studLong = exp(-studPhase * studPhase * 5.2);
        float studLatD = (absX - 0.935) / 0.014;
        float studGlowD = (absX - 0.92) / 0.055;
        float studLat  = exp(-studLatD * studLatD);
        float studCore = studLong * studLat;
        float studGlow = exp(-studPhase * studPhase * 0.85) * exp(-studGlowD * studGlowD);
        vec3 studTint = mix(vec3(1.12, 0.52, 0.10), vec3(1.20, 0.11, 0.16), sharpCurve);

        // Start / Finish authentic worn Japanese expressway double white threshold bar (ZERO arcade checkerboard or cyan laser!)
        float dStart = abs(mod(s - uStartDist + uTotalLength * 0.5, uTotalLength) - uTotalLength * 0.5);
        float startBar = (smoothstep(0.20, 0.08, abs(dStart - 0.34)) + smoothstep(0.20, 0.08, abs(dStart + 0.34))) * step(absX, 0.88);
        paintCol = mix(paintCol, vec3(0.68, 0.73, 0.80), clamp(startBar, 0.0, 1.0));
        paintMask = max(paintMask, startBar * 0.52);

        // Weathered road paint (aggregate grit chips cleanly through paint!)
        float paintWear = clamp(0.52 + texLum * 3.4, 0.42, 0.90) * (1.0 - crackMask * 0.48);
        baseCol = mix(baseCol, paintCol * 0.48, paintMask * paintWear);

        // --- Heavy Grounded Contact Ambient Occlusion Beneath All 4 Racers & Explicit 4-Tire Contact Creases! ---
        // Applied AFTER lane markings so yellow/white road paint darkens realistically beneath every tire!
        float carShadow = 1.0;
        for (int i = 0; i < MAX_CARS; i++) {
          vec3 dCar = vWorldPos - uCarPos[i];
          if (abs(dCar.y) > 2.2) continue;
          float rawLat = dot(dCar, uCarRight[i]);
          float rawFwd = dot(dCar, uCarFwd[i]);
          float cLat = rawLat / 1.02;
          float cFwd = rawFwd / 2.26;
          float cDist2 = cLat * cLat + cFwd * cFwd;
          float bodyAO = 1.0 - 0.95 * exp(-cDist2 * 2.55);
          // Pitch-black contact crease directly beneath all 4 tire footprints so cars weld heavy into wet tarmac!
          float tLat = abs(rawLat) - 0.76;
          float tFwd = abs(rawFwd) - 1.22;
          float tireDist2 = (tLat * tLat) / 0.11 + (tFwd * tFwd) / 0.18;
          float tireAO = 1.0 - 0.97 * exp(-tireDist2 * 2.9);
          carShadow *= min(bodyAO, tireAO);
        }
        baseCol *= carShadow;

        // --- Real Tangent-Space PBR Normal Map + Micro-Puddle Flattening & Raindrop Ripples ---
        vec3 N0 = normalize(vWorldNormal);
        vec3 R_axis = normalize(vRoadRight);
        vec3 T_axis = normalize(vRoadTan);

        vec3 nFine = texture(uAsphaltNormalMap, uvFine).xyz * 2.0 - 1.0;
        vec3 nMacro = texture(uAsphaltNormalMap, uvMacro).xyz * 2.0 - 1.0;
        vec2 nXY = nFine.xy * 0.72 + nMacro.xy * 0.36;
        // Preserve crisp stone micro-grain on wet film + longitudinal worn tire-groove micro-normals + active raindrop ripples!
        float stoneBump = mix(1.22, 0.26, puddle) * (1.0 - dampMask * 0.08) * detailFade;
        float tireGrooveMicro = (cos(x * 168.0) * 0.55 + cos(x * 310.0 + 1.1) * 0.32) * wheelTracks * (1.0 - puddle * 0.65) * 0.075 * detailFade;
        vec3 ripSplash = rainRipplesAndSplash(vWorldPos.xz * 0.92, uTime);
        vec2 ripGrad = ripSplash.xy * (0.42 * dampMask + 1.08 * puddle) * (1.0 - vTunnel) * detailFade;
        float splashCrown = ripSplash.z * (0.35 * dampMask + 0.95 * puddle) * (1.0 - vTunnel) * smoothstep(65.0, 6.0, viewDist);
        vec3 N = normalize(
          N0
          + R_axis * (nXY.x * stoneBump + tireGrooveMicro + ripGrad.x)
          + T_axis * (nXY.y * stoneBump + ripGrad.y)
        );

        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = clamp(dot(N, V), 0.001, 0.9999);
        // Physical Schlick water Fresnel (F0 = 0.02) — strictly positive base for Metal/WebGL2 pow()!
        float fresnel = 0.02 + 0.98 * pow(max(1.0 - NdotV, 0.0001), 4.8);

        // --- C++ 3-Bounce Modular 3D L1 SH Volumetric Neon-City & Tunnel GI (Tastefully Calibrated!) ---
        vec3 canonN = normalize(vec3(
          dot(N, R_axis),
          max(dot(N, N0), 0.15),
          dot(N, T_axis)
        ));
        float roadLatM = x * ${ROAD_HALF_WIDTH.toFixed(2)};
        vec3 giIrradRaw = sampleRedlineSH(roadLatM, 0.28, s, vTunnel, canonN);
        // Desaturate extreme magenta/cyan spikes slightly so tarmac keeps cohesive midnight cinema tone
        vec3 giIrrad = mix(vec3(rlLuma(giIrradRaw)), giIrradRaw, 0.58);
        vec3 reflDirW = reflect(-V, N);
        vec3 reflCanon = normalize(vec3(
          dot(reflDirW, R_axis),
          max(dot(reflDirW, N0), 0.08),
          dot(reflDirW, T_axis)
        ));
        vec3 giReflRaw = sampleRedlineSH(roadLatM, 0.65, s, vTunnel, reflCanon);
        vec3 giRefl = mix(vec3(rlLuma(giReflRaw)), giReflRaw, 0.52);

        // --- True Physical Wet-Asphalt Specular Reflections of Overhead Warm-Sodium & Cool-Sapphire Streetlamps ---
        // Evaluate BOTH bracketing streetlamp pairs (k0, k0+1) with smooth Gaussian rolloff -> ZERO midpoint seam!
        vec3 skyRefl = sampleSkyReflection(reflDirW);

        float lampGrid = s / 34.0 - 0.5;
        float k0 = floor(lampGrid);
        vec3 colWarmSodium = vec3(1.18, 0.64, 0.22);
        vec3 colCoolSapphire = vec3(0.28, 0.72, 1.18);
        float specPow = mix(28.0, 210.0, (1.0 - roughness) * (1.0 - roughness));
        float sheenPow = mix(10.0, 38.0, 1.0 - roughness);

        vec3 lampDiffuseTint = vec3(0.0);
        vec3 lampSpecAccum = vec3(0.0);
        for (int li = 0; li < 2; li++) {
          float k = k0 + float(li);
          float lampDz = (k + 0.5) * 34.0 - s;
          float pairFade = exp(-lampDz * lampDz * 0.0038);

          vec3 lampOffsetL = R_axis * (-9.9 - roadLatM) + T_axis * lampDz + N0 * 9.35;
          vec3 lampOffsetR = R_axis * ( 9.9 - roadLatM) + T_axis * lampDz + N0 * 9.35;
          vec3 lampDirL = normalize(lampOffsetL);
          vec3 lampDirR = normalize(lampOffsetR);
          float lampAttL = pairFade / (1.0 + dot(lampOffsetL, lampOffsetL) * 0.0044);
          float lampAttR = pairFade / (1.0 + dot(lampOffsetR, lampOffsetR) * 0.0044);

          vec3 hLSum = lampDirL + V;
          vec3 hRSum = lampDirR + V;
          vec3 hL = dot(hLSum, hLSum) > 1e-5 ? normalize(hLSum) : N0;
          vec3 hR = dot(hRSum, hRSum) > 1e-5 ? normalize(hRSum) : N0;
          float specL = pow(max(dot(N, hL), 0.0001), specPow) * lampAttL;
          float specR = pow(max(dot(N, hR), 0.0001), specPow) * lampAttR;
          float sheenL = pow(max(dot(N, hL), 0.0001), sheenPow) * lampAttL;
          float sheenR = pow(max(dot(N, hR), 0.0001), sheenPow) * lampAttR;

          float isAmberL = step(0.5, fract((k + 0.0) * 0.5));
          float isAmberR = step(0.5, fract((k + 1.0) * 0.5));
          vec3 lampColL = mix(colCoolSapphire, colWarmSodium, isAmberL);
          vec3 lampColR = mix(colCoolSapphire, colWarmSodium, isAmberR);

          lampDiffuseTint += lampColL * lampAttL + lampColR * lampAttR;
          lampSpecAccum += lampColL * (specL * 1.62 + sheenL * 0.30) + lampColR * (specR * 1.62 + sheenR * 0.30);
        }

        // Wet mirror modulation: continuous dark wet sheen + glassy liquid puddles (blacked cleanly inside tire & barrier contact AO!)
        float aoSpecMask = mix(0.06, 1.0, carShadow) * mix(0.28, 1.0, guardrailContactAO);
        float wetSheen = (0.14 + 0.34 * dampMask + 0.62 * puddle) * fresnel * aoSpecMask;
        float puddleSpecBoost = (0.48 + 0.58 * dampMask + 0.96 * puddle) * aoSpecMask;

        // Diffuse lighting: deep wet obsidian tarmac illuminated by crisp overhead streetlamp pools & subtle C++ 3-bounce GI
        vec3 col = baseCol * (0.24 + lampDiffuseTint * 1.48 * (1.0 - vTunnel))
          + (baseCol / 3.14159265) * giIrrad * 0.34;

        // --- REAL-TIME PLANAR WET-ASPHALT MIRROR REFLECTION (Rippled, Vertically Shimmering & Feathered — Zero Flat Glass!) ---
        if (uHasReflectMap > 0.5) {
          vec4 reflClip = uReflectVP * vec4(vWorldPos, 1.0);
          if (reflClip.w > 0.05) {
            vec2 rawReflUv = (reflClip.xy / reflClip.w) * 0.5 + 0.5;
            // Fine asphalt micro-noise + active concentric raindrop ripples shimmer & distort reflections realistically!
            float fineShimmer = (vnoise(vWorldPos.xz * 3.8 + vec2(0.0, uTime * 0.4)) - 0.5) * 0.008;
            float distScale = mix(0.032, 0.013, puddle);
            vec2 uvPerturb = (nXY * stoneBump * distScale + ripGrad * 0.088 + vec2(fineShimmer, fineShimmer * 1.6)) * detailFade;
            vec2 rUv = rawReflUv + uvPerturb;
            float edgeOk = smoothstep(0.0, 0.035, rUv.x) * smoothstep(1.0, 0.965, rUv.x)
              * smoothstep(0.0, 0.035, rUv.y) * smoothstep(1.0, 0.965, rUv.y);
            // Smooth anisotropic vertical wet smear (damp asphalt streaks vertically; rain puddles shimmer gently!)
            float vStretch = mix(0.011, 0.0032, puddle);
            vec3 r0 = texture(uReflectMap, clamp(rUv, vec2(0.003), vec2(0.997))).rgb;
            vec3 r1 = texture(uReflectMap, clamp(rUv + vec2(0.0,  vStretch), vec2(0.003), vec2(0.997))).rgb;
            vec3 r2 = texture(uReflectMap, clamp(rUv + vec2(0.0, -vStretch), vec2(0.003), vec2(0.997))).rgb;
            vec3 r3 = texture(uReflectMap, clamp(rUv + vec2(0.0,  vStretch * 2.0), vec2(0.003), vec2(0.997))).rgb;
            vec3 r4 = texture(uReflectMap, clamp(rUv + vec2(0.0, -vStretch * 2.0), vec2(0.003), vec2(0.997))).rgb;
            vec3 planarCol = r0 * 0.30 + (r1 + r2) * 0.24 + (r3 + r4) * 0.11;
            bvec3 badP = bvec3(isnan(planarCol.r) || isinf(planarCol.r), isnan(planarCol.g) || isinf(planarCol.g), isnan(planarCol.b) || isinf(planarCol.b));
            planarCol = vec3(badP.x ? 0.0 : clamp(planarCol.r, 0.0, 10.0), badP.y ? 0.0 : clamp(planarCol.g, 0.0, 10.0), badP.z ? 0.0 : clamp(planarCol.b, 0.0, 10.0));
            // Smooth physical Schlick Fresnel transition: damp asphalt carries stretched specular sheen, puddles carry rich rippled reflection!
            float mirrorWeight = mix(0.24 * dampMask, 0.84, puddle) * mix(0.24, 1.0, fresnel) * edgeOk * aoSpecMask;
            col += planarCol * mirrorWeight * 0.86;
          }
        }

        // Crisp wet-asphalt Fresnel fallback sky + overhead sodium/sapphire lamp specular ribbons!
        col += skyRefl * wetSheen * 0.24 * (1.0 - vTunnel * 0.88);
        col += giRefl * wetSheen * (0.025 + 0.045 * puddle);
        col += lampSpecAccum * puddleSpecBoost * (0.46 + 0.88 * fresnel) * (1.0 - vTunnel);

        // Animated raindrop ripple glints & crisp rain-impact splash crowns sparkling on wet tarmac (strictly Metal NaN-safe!)
        float ripMag = length(ripGrad);
        float rippleGlint = pow(max(clamp(ripMag * 6.5, 0.0, 1.0), 1e-4), 1.5) * smoothstep(0.002, 0.015, ripMag) * fresnel * (0.35 * dampMask + puddle) * (1.0 - vTunnel);
        col += mix(vec3(0.45, 0.80, 1.18), vec3(1.18, 0.68, 0.28), 0.5 + 0.5 * sin(s * 0.12)) * rippleGlint * 0.48 * aoSpecMask;
        col += vec3(0.55, 0.72, 0.94) * splashCrown * (0.28 + 0.65 * fresnel) * aoSpecMask;

        // Overhead tunnel strip reflections inside Sub-Harbor Tunnel
        if (vTunnel > 0.01) {
          float tunBay = fract(s / 14.0);
          float stripD = abs(tunBay - 0.5);
          float stripGlow = exp(-stripD * stripD * 42.0);
          float cReflD = x * 1.45;
          float sReflD = (absX - 0.82) * 5.0;
          float centerRefl = exp(-cReflD * cReflD);
          float sideRefl = exp(-sReflD * sReflD);
          vec3 tunLight = mix(vec3(0.36, 0.78, 1.12), vec3(1.12, 0.58, 0.18), step(0.5, fract(floor(s / 14.0) * 0.5)));
          col += tunLight * stripGlow * (0.18 + 0.82 * wetSheen) * (centerRefl * 0.46 + sideRefl * 0.30) * vTunnel;
        }

        // Refined recessed amber/crimson cat's-eye curb markers (ZERO arcade cyan laser line!)
        col += studTint * studCore * 1.02;
        col += studTint * studGlow * (0.08 + 0.18 * wetSheen) * 0.42;

        // --- Real-Time Dual Xenon Headlight Beam Projection Sweeping the Wet Road Ahead ---
        vec3 toFrag = vWorldPos - uHeadPos;
        float fwd = dot(toFrag, uHeadDir);
        if (fwd > 0.5 && fwd < 110.0) {
          float lat = dot(toFrag, uHeadRight);
          float spread = 2.35 + fwd * 0.22;
          float bLD = (lat + 0.68) / (spread * 0.50);
          float bRD = (lat - 0.68) / (spread * 0.50);
          float beamL = exp(-bLD * bLD);
          float beamR = exp(-bRD * bRD);
          float beam = clamp(beamL + beamR, 0.0, 1.48);
          float atten = smoothstep(110.0, 6.0, fwd) * smoothstep(0.5, 2.6, fwd);
          vec3 headLightCol = vec3(0.96, 0.98, 1.08);
          vec3 headL = normalize(uHeadPos + vec3(0.0, 0.62, 0.0) - vWorldPos);
          vec3 headSum = headL + V;
          vec3 headH = dot(headSum, headSum) > 1e-5 ? normalize(headSum) : N0;
          float headSpec = pow(max(dot(N, headH), 0.0001), mix(26.0, 145.0, 0.45 + 0.55 * puddle));
          float curbTame = 1.0 - onCurb * 0.62;
          col += (baseCol * 4.4 + vec3(0.048, 0.062, 0.086) * (0.45 + 0.55 * dampMask)
            + vec3(0.42) * headSpec * (0.42 + 0.58 * puddle))
            * headLightCol * beam * atten * curbTame * 1.24;
          col += paintCol * paintMask * beam * atten * 0.82;
        }

        // --- Subtle Localized Wet-Tarmac Taillight Scatter Directly Under Rear Valence (Real Planar Mirror Carries Streaks!) ---
        for (int i = 0; i < MAX_CARS; i++) {
          vec4 tp = uTailPos[i];
          if (tp.w <= 0.01) continue;
          vec3 td = vWorldPos - tp.xyz;
          if (abs(td.y) > 2.2) continue;
          float behind = dot(td, -uTailDir[i]);
          if (behind > -0.25 && behind < 5.6) {
            vec3 tCross = cross(uTailDir[i], N0);
            vec3 tRight = dot(tCross, tCross) > 1e-5 ? normalize(tCross) : R_axis;
            float lat = dot(td, tRight) + nXY.x * 0.08 + ripGrad.x * 0.28;
            float spread = 0.24 + max(behind, 0.0) * 0.065;
            float tLD = (lat + 0.60) / spread;
            float tRD = (lat - 0.60) / spread;
            float tND = lat / 0.85;
            float twinL = exp(-tLD * tLD);
            float twinR = exp(-tRD * tRD);
            float longFade = exp(-max(behind, 0.0) * 0.55) * smoothstep(-0.25, 0.24, behind);
            float tailWet = 0.18 + dampMask * 0.26 + puddle * (0.36 + 0.54 * fresnel) * 0.65;
            float n2oClear = (i == 0) ? (1.0 - uNitroBoost * 0.50 * exp(-tND * tND)) : 1.0;
            vec3 tailReflectCol = vec3(1.22, 0.04, 0.05);
            col += tailReflectCol * tp.w * (twinL + twinR) * longFade * tailWet * n2oClear * 0.34;
          }
        }

        // --- Crisp Focused Electric-Cyan / Sapphire N2O Exhaust Wet-Road Reflection Behind Hero Car ---
        if (uNitroBoost > 0.015) {
          vec4 tp0 = uTailPos[0];
          vec3 td = vWorldPos - tp0.xyz;
          if (abs(td.y) < 2.2) {
            float behind = dot(td, -uTailDir[0]);
            if (behind > -0.15 && behind < 8.5) {
              vec3 tCross = cross(uTailDir[0], N0);
              vec3 tRight = dot(tCross, tCross) > 1e-5 ? normalize(tCross) : R_axis;
              float lat = dot(td, tRight);
              float spread = 0.22 + max(behind, 0.0) * 0.048;
              float jLD = (lat + 0.58) / spread;
              float jRD = (lat - 0.58) / spread;
              float jetL = exp(-jLD * jLD);
              float jetR = exp(-jRD * jRD);
              float fade = exp(-max(behind, 0.0) * 0.42) * smoothstep(-0.15, 0.35, behind);
              float wetJet = 0.22 + dampMask * 0.28 + puddle * (0.42 + 0.58 * fresnel) * 0.88;
              vec3 n2oCol = mix(vec3(0.28, 0.88, 1.45), vec3(0.08, 0.44, 1.32), smoothstep(0.6, 5.2, behind));
              col += n2oCol * uNitroBoost * (jetL + jetR) * fade * wetJet * 0.68;
            }
          }
        }

        // --- Subtle Understated Chassis Underglow Reflection (Tamed Inside Dark Tire Contact Shadow!) ---
        for (int i = 0; i < MAX_GLOWS; i++) {
          vec4 gc = uGlowColor[i];
          if (gc.a <= 0.001) continue;
          vec4 gp = uGlowPos[i];
          vec3 delta = vWorldPos - gp.xyz;
          float d2 = delta.x * delta.x + delta.z * delta.z + delta.y * delta.y * 6.0;
          float rad2 = max(gp.w * gp.w, 1.0);
          float core = exp(-d2 / (rad2 * 0.28));
          float halo = exp(-d2 / (rad2 * 1.15));
          float wetMirrorGlow = 0.16 + 0.24 * dampMask + 0.52 * puddle * (0.42 + 0.58 * fresnel);
          // Let underglow spill softly AROUND the dark grounded tire shadow without lifting tires off the road!
          float spillMask = mix(0.22, 1.0, smoothstep(0.10, 0.72, carShadow));
          col += gc.rgb * gc.a * (core * 0.34 + halo * 0.14 * wetMirrorGlow) * spillMask;
        }

        // Cohesive Atmospheric Midnight Mist Fog (blends far road seamlessly into twilight skyline haze!)
        float fogD = viewDist * uFogDensity;
        float fogFactor = 1.0 - exp(-fogD * fogD);
        vec3 mistColor = uFogColor * vec3(1.0, 1.08, 1.24);
        col = mix(col, mistColor, clamp(fogFactor, 0.0, 1.0));
        bvec3 badR = bvec3(isnan(col.r) || isinf(col.r), isnan(col.g) || isinf(col.g), isnan(col.b) || isinf(col.b));
        col = vec3(badR.x ? 0.0 : clamp(col.r, 0.0, 24.0), badR.y ? 0.0 : clamp(col.g, 0.0, 24.0), badR.z ? 0.0 : clamp(col.b, 0.0, 24.0));

        fragColor = vec4(col, 1.0);
      }
    `
  });
}

// --- Build Main Road Ribbon + Weathered Concrete Jersey Barriers & Overpass Deck ---
function buildRoadMeshes(track, asphaltMat, v2Assets = null) {
  const group = new THREE.Group();
  const N = track.samples.length;
  const cols = 10; // smooth camber across 23m width
  const widthPlusCurb = track.halfWidth + 0.95;

  const positions = [];
  const normals = [];
  const roadRights = [];
  const roadTans = [];
  const uvs = [];
  const curvatures = [];
  const tunnels = [];
  const indices = [];

  for (let i = 0; i <= N; i++) {
    const s = track.samples[i % N];
    const dist = i === N ? track.totalLength : s.dist;

    for (let j = 0; j <= cols; j++) {
      const frac = (j / cols) * 2 - 1; // -1..1
      const lat = frac * widthPlusCurb;
      // Slight road crown in middle, subtle step up at outer curb lip
      const absF = Math.abs(frac);
      let h = (1 - frac * frac) * 0.08;
      if (absF > 0.92) {
        h += ((absF - 0.92) / 0.08) * 0.22;
      }

      const px = s.pos.x + s.right.x * lat + s.up.x * h;
      const py = s.pos.y + s.right.y * lat + s.up.y * h;
      const pz = s.pos.z + s.right.z * lat + s.up.z * h;

      positions.push(px, py, pz);
      normals.push(s.up.x, s.up.y, s.up.z);
      roadRights.push(s.right.x, s.right.y, s.right.z);
      roadTans.push(s.tangent.x, s.tangent.y, s.tangent.z);
      uvs.push(frac * (widthPlusCurb / track.halfWidth), dist);
      curvatures.push(s.curvature);
      tunnels.push(s.tunnelBlend);
    }
  }

  const stride = cols + 1;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  roadGeo.setAttribute('aRoadRight', new THREE.Float32BufferAttribute(roadRights, 3));
  roadGeo.setAttribute('aRoadTan', new THREE.Float32BufferAttribute(roadTans, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setAttribute('aCurvature', new THREE.Float32BufferAttribute(curvatures, 1));
  roadGeo.setAttribute('aTunnel', new THREE.Float32BufferAttribute(tunnels, 1));
  roadGeo.setIndex(indices);

  const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
  roadMesh.frustumCulled = false;
  group.add(roadMesh);

  // --- Side Weathered Concrete Barriers / Overpass Deck Underside ---
  const railPos = [];
  const railNorm = [];
  const railUv = [];
  const railIdx = [];
  let rVert = 0;

  const deckPos = [];
  const deckNorm = [];
  const deckUv = [];
  const deckIdx = [];
  let dVert = 0;

  const railOffset = track.halfWidth + 0.92;
  const railH = 1.02;
  const railThick = 0.55;

  function addSideBarrier(sideSign) {
    const baseVert = rVert;
    const latIn = sideSign * railOffset;
    const latOut = sideSign * (railOffset + railThick);
    const profiles = [
      [latIn, 0.0, -sideSign, 0, 0.0],
      [latIn, railH, -sideSign, 0, 0.34],
      [latOut, railH, 0, 1, 0.52],
      [latOut, 0.0, sideSign, 0, 0.86]
    ];

    for (let i = 0; i <= N; i++) {
      const s = track.samples[i % N];
      const dist = i === N ? track.totalLength : s.dist;
      for (let p = 0; p < 4; p++) {
        const [lat, h, nxS, nyS, vCoord] = profiles[p];
        const px = s.pos.x + s.right.x * lat + s.up.x * h;
        const py = s.pos.y + s.right.y * lat + s.up.y * h;
        const pz = s.pos.z + s.right.z * lat + s.up.z * h;
        railPos.push(px, py, pz);
        const nx = s.right.x * nxS + s.up.x * nyS;
        const ny = s.right.y * nxS + s.up.y * nyS;
        const nz = s.right.z * nxS + s.up.z * nyS;
        railNorm.push(nx, ny, nz);
        railUv.push(dist * 0.22, vCoord);
        rVert++;
      }
    }

    for (let i = 0; i < N; i++) {
      const row0 = baseVert + i * 4;
      const row1 = baseVert + (i + 1) * 4;
      for (let p = 0; p < 3; p++) {
        const a = row0 + p;
        const b = row1 + p;
        const c = row1 + p + 1;
        const d = row0 + p + 1;
        if (sideSign > 0) {
          railIdx.push(a, d, b, b, d, c);
        } else {
          railIdx.push(a, b, d, b, c, d);
        }
      }
    }
  }

  addSideBarrier(-1);
  addSideBarrier(1);

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNorm, 3));
  railGeo.setAttribute('uv', new THREE.Float32BufferAttribute(railUv, 2));
  railGeo.setIndex(railIdx);

  const concreteRoad = v2Assets?.concreteRoad;
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x262e3c,
    map: concreteRoad?.map || null,
    normalMap: concreteRoad?.normalMap || null,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: concreteRoad?.roughnessMap || null,
    roughness: 0.72,
    metalness: 0.18,
    envMapIntensity: 0.95
  });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  railMesh.frustumCulled = false;
  group.add(railMesh);

  // Sleek recessed dark-steel channel + intermittent warm-amber / deep-crimson LED edge markers along Jersey barriers!
  const stripPos = [];
  const stripUv = [];
  const stripCurv = [];
  const stripIdx = [];
  let sVert = 0;
  function addSafetyStrip(sideSign) {
    const baseV = sVert;
    const lat = sideSign * (railOffset - 0.04);
    for (let i = 0; i <= N; i++) {
      const s = track.samples[i % N];
      const dist = i === N ? track.totalLength : s.dist;
      for (let k = 0; k < 2; k++) {
        const h = k === 0 ? 0.54 : 0.72;
        stripPos.push(
          s.pos.x + s.right.x * lat + s.up.x * h,
          s.pos.y + s.right.y * lat + s.up.y * h,
          s.pos.z + s.right.z * lat + s.up.z * h
        );
        stripUv.push(dist, k);
        stripCurv.push(Math.abs(s.curvature));
        sVert++;
      }
    }
    for (let i = 0; i < N; i++) {
      const a = baseV + i * 2;
      const b = baseV + (i + 1) * 2;
      if (sideSign > 0) {
        stripIdx.push(a, b, a + 1, b, b + 1, a + 1);
      } else {
        stripIdx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  addSafetyStrip(-1);
  addSafetyStrip(1);
  const stripGeo = new THREE.BufferGeometry();
  stripGeo.setAttribute('position', new THREE.Float32BufferAttribute(stripPos, 3));
  stripGeo.setAttribute('uv', new THREE.Float32BufferAttribute(stripUv, 2));
  stripGeo.setAttribute('aCurv', new THREE.Float32BufferAttribute(stripCurv, 1));
  stripGeo.setIndex(stripIdx);
  const stripMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uFogColor: { value: new THREE.Color(0x0a1426) },
      uFogDensity: { value: 0.0038 }
    },
    vertexShader: /* glsl */ `
      attribute float aCurv;
      varying vec2 vUv;
      varying float vCurv;
      varying float vDist;
      void main() {
        vUv = uv;
        vCurv = aCurv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying float vCurv;
      varying float vDist;
      void main() {
        // Dark anodized steel guardrail channel with discrete recessed warm-amber / deep-crimson LED markers every 9m
        float phase = fract(vUv.x / 9.0);
        float ledX = smoothstep(0.025, 0.045, phase) * smoothstep(0.145, 0.125, phase);
        float ledY = smoothstep(0.24, 0.36, vUv.y) * smoothstep(0.76, 0.64, vUv.y);
        float led = ledX * ledY;
        float sharp = smoothstep(0.0042, 0.0092, vCurv);
        vec3 railDark = vec3(0.032, 0.042, 0.058) + vec3(0.022, 0.028, 0.038) * smoothstep(0.70, 0.98, vUv.y);
        vec3 ledCol = mix(vec3(1.16, 0.56, 0.12), vec3(1.22, 0.12, 0.18), sharp);
        vec3 col = mix(railDark, ledCol, led);
        float fogF = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
        col = mix(col, uFogColor * vec3(1.0, 1.08, 1.24), clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const stripMesh = new THREE.Mesh(stripGeo, stripMat);
  stripMesh.frustumCulled = false;
  group.add(stripMesh);

  // Elevated Overpass Concrete Deck Slab Underside (so overpass looks thick & architectural)
  const deckW = railOffset + railThick;
  const deckDepth = 1.65;
  for (let i = 0; i <= N; i++) {
    const s = track.samples[i % N];
    const dist = i === N ? track.totalLength : s.dist;
    const pts = [
      [-deckW, 0.0, 0.0],
      [-deckW * 0.85, -deckDepth, 0.25],
      [ deckW * 0.85, -deckDepth, 0.75],
      [ deckW, 0.0, 1.0]
    ];
    for (let p = 0; p < 4; p++) {
      const [lat, h, vC] = pts[p];
      deckPos.push(
        s.pos.x + s.right.x * lat + s.up.x * h,
        s.pos.y + s.right.y * lat + s.up.y * h,
        s.pos.z + s.right.z * lat + s.up.z * h
      );
      deckNorm.push(0, -1, 0);
      deckUv.push(dist * 0.14, vC * 3.0);
      dVert++;
    }
  }
  for (let i = 0; i < N; i++) {
    const r0 = i * 4;
    const r1 = (i + 1) * 4;
    for (let p = 0; p < 3; p++) {
      deckIdx.push(r0 + p, r1 + p, r0 + p + 1, r1 + p, r1 + p + 1, r0 + p + 1);
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
  deckGeo.setAttribute('normal', new THREE.Float32BufferAttribute(deckNorm, 3));
  deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(deckUv, 2));
  deckGeo.setIndex(deckIdx);
  deckGeo.computeVertexNormals();
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x3b4454,
    map: concreteRoad?.map || null,
    normalMap: concreteRoad?.normalMap || null,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: concreteRoad?.roughnessMap || null,
    roughness: 0.84,
    metalness: 0.12
  });
  group.add(new THREE.Mesh(deckGeo, deckMat));

  return { group, roadMesh };
}

// --- Grounded Metallic Midnight Highway Curve Turn-Boards w/ Moody Backlit Amber/Crimson Chevrons ---
function buildNeonChevronBarriers(track) {
  const N = track.samples.length;
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  let vCount = 0;

  // Identify continuous corner runs where |curvature| exceeds threshold
  const curvThresh = 0.0046;
  let i = 0;
  let runIdx = 0;
  while (i < N) {
    const s = track.samples[i];
    if (!s.isTunnel && Math.abs(s.curvature) >= curvThresh) {
      const sign = Math.sign(s.curvature); // + = right turn -> outside barrier is on LEFT (-1)
      let j = i;
      while (j < N && !track.samples[j].isTunnel && Math.abs(track.samples[j].curvature) >= curvThresh * 0.75 && Math.sign(track.samples[j].curvature) === sign) {
        j++;
      }
      if (j - i >= 6) {
        // Place sleek grounded metallic highway chevron turn-board neatly atop the outer Jersey barrier
        const outsideSide = -sign;
        const lat = outsideSide * (track.halfWidth + 0.96);
        const h0 = 1.02;
        const h1 = 2.06; // refined 1.04m tall highway board (never dominates or blows out the frame!)
        // Grounded Tokyo Wangan palette: moody backlit warm sodium-amber & subtle crimson-amber on hairpins
        const isHairpin = Math.abs(track.samples[Math.floor((i + j) * 0.5)].curvature) > 0.0072;
        const col = isHairpin
          ? new THREE.Color(1.06, 0.24, 0.14)  // Hairpin deep crimson-amber
          : new THREE.Color(1.05, 0.52, 0.10); // Highway backlit warm amber
        runIdx++;

        const startV = vCount;
        let runDist = 0;
        for (let k = i; k <= j; k++) {
          const sm = track.samples[k % N];
          if (k > i) {
            runDist += sm.pos.distanceTo(track.samples[(k - 1) % N].pos);
          }
          // UV.x in meters along the barrier (signed for turn direction)
          const uCoord = runDist * 0.34 * (sign > 0 ? 1.0 : -1.0);
          const p0x = sm.pos.x + sm.right.x * lat + sm.up.x * h0;
          const p0y = sm.pos.y + sm.right.y * lat + sm.up.y * h0;
          const p0z = sm.pos.z + sm.right.z * lat + sm.up.z * h0;

          const p1x = sm.pos.x + sm.right.x * lat + sm.up.x * h1;
          const p1y = sm.pos.y + sm.right.y * lat + sm.up.y * h1;
          const p1z = sm.pos.z + sm.right.z * lat + sm.up.z * h1;

          // Inward-facing normal toward the track
          const nx = -outsideSide * sm.right.x;
          const ny = -outsideSide * sm.right.y;
          const nz = -outsideSide * sm.right.z;

          positions.push(p0x, p0y, p0z, p1x, p1y, p1z);
          normals.push(nx, ny, nz, nx, ny, nz);
          uvs.push(uCoord, 0, uCoord, 1);
          colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
          vCount += 2;
        }

        const segs = j - i;
        for (let k = 0; k < segs; k++) {
          const a = startV + k * 2;
          const b = startV + (k + 1) * 2;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      i = j + 2;
    } else {
      i++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);

  const mat = new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0a1426) },
      uFogDensity: { value: 0.0038 }
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec2 vUv;
      varying vec3 vColor;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vDist;
      void main() {
        vUv = uv;
        vColor = color;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mv = viewMatrix * wp;
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying vec3 vColor;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vDist;

      void main() {
        // Modular dark brushed-steel highway turn-board panels with crisp vertical seams
        float uAbs = abs(vUv.x);
        float panelIdx = floor(uAbs);
        float cellU = fract(uAbs);
        float seamMask = smoothstep(0.03, 0.08, cellU) * smoothstep(0.97, 0.92, cellU);
        float frameY = smoothstep(0.06, 0.14, vUv.y) * smoothstep(0.94, 0.86, vUv.y);
        float innerPanel = seamMask * frameY;

        // Grounded dark anodized steel housing + subtle wet specular Fresnel rim light
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fres = pow(max(1.0 - abs(dot(N, V)), 0.0001), 3.2);
        float topRim = smoothstep(0.84, 0.99, vUv.y);
        vec3 metalBase = vec3(0.022, 0.028, 0.040) * (0.72 + 0.28 * innerPanel);
        vec3 wetSpec = vec3(0.11, 0.18, 0.28) * (fres * 0.65 + topRim * 0.45);

        // Moody backlit amber chevron tucked cleanly inside each steel board module (gentle traveling pulse!)
        float yCenter = abs(vUv.y - 0.5) * 2.0; // 0 at center, 1 at edges
        float chevCoord = cellU - yCenter * 0.34;
        float arrow = smoothstep(0.24, 0.30, chevCoord) * smoothstep(0.50, 0.44, chevCoord) * innerPanel;
        // Subtle fine LED matrix grid texture inside the backlit chevron
        float ledDot = 0.80 + 0.20 * sin(cellU * 75.0) * sin(vUv.y * 42.0);
        // Gentle directional chase pulse across consecutive highway sign modules (low-key, never flashy!)
        float wave = 0.62 + 0.38 * (0.5 + 0.5 * sin(panelIdx * 0.85 - uTime * 3.8));
        // Soft backlit diffuser halo around the arrow on the dark wet steel face
        float halo = smoothstep(0.14, 0.32, chevCoord) * smoothstep(0.62, 0.42, chevCoord) * innerPanel * 0.12;

        // Calibrated luminance (~0.62..0.95) so chevrons guide corners clearly without EVER blowing out the frame!
        vec3 col = metalBase + wetSpec
          + vColor * (arrow * 0.78 * ledDot * wave + halo * wave);

        // Blend seamlessly into cohesive midnight atmospheric mist
        float fogF = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
        col = mix(col, uFogColor * vec3(1.0, 1.08, 1.24), clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, material: mat };
}

// --- Illuminated Steel-Ribbed Sub-Harbor Tunnel (C++ 3-Bounce Directional UV2 Lightmap +
//     Nano Banana Underground Brick PBR + Sobel Micro-Normals + Diagonal Portal Light Shafts!) ---
function buildSteelRibbedTunnel(track, giRuntime, v2Assets = null) {
  const group = new THREE.Group();
  const N = track.samples.length;
  const giU = giRuntime?.uniforms ?? {};
  const shaftMats = [];

  // Find tunnel sample range
  const tunnelIndices = [];
  for (let i = 0; i < N; i++) {
    if (track.samples[i].isTunnel) tunnelIndices.push(i);
  }
  if (tunnelIndices.length < 4) return { group, update: () => {} };

  const startIdx = tunnelIndices[0];
  const endIdx = tunnelIndices[tunnelIndices.length - 1];
  const archW = track.halfWidth + 1.45;
  const archH = 9.4;
  const archSegs = 24; // Smooth Tokyo Shutoko metro-expressway barrel vault!

  // 1. Vaulted Tunnel Shell (C++ 3-Bounce Directional Lightmap + Weathered Underground Brick + Tile Band)
  const shellPos = [];
  const shellNorm = [];
  const shellUv = [];
  const shellIdx = [];

  for (let k = 0; k < tunnelIndices.length; k++) {
    const s = track.samples[tunnelIndices[k]];
    const dist = s.dist;
    for (let a = 0; a <= archSegs; a++) {
      const theta = (a / archSegs) * Math.PI; // 0 = right base -> PI = left base
      const lat = Math.cos(theta) * archW;
      const h = Math.sin(theta) * archH;

      shellPos.push(
        s.pos.x + s.right.x * lat + s.up.x * h,
        s.pos.y + s.right.y * lat + s.up.y * h,
        s.pos.z + s.right.z * lat + s.up.z * h
      );
      // Inward-pointing normal
      const nx = -s.right.x * Math.cos(theta) - s.up.x * Math.sin(theta);
      const ny = -s.right.y * Math.cos(theta) - s.up.y * Math.sin(theta);
      const nz = -s.right.z * Math.cos(theta) - s.up.z * Math.sin(theta);
      shellNorm.push(nx, ny, nz);
      shellUv.push(a / archSegs, dist);
    }
  }

  const stride = archSegs + 1;
  for (let k = 0; k < tunnelIndices.length - 1; k++) {
    for (let a = 0; a < archSegs; a++) {
      const p0 = k * stride + a;
      const p1 = (k + 1) * stride + a;
      const p2 = (k + 1) * stride + a + 1;
      const p3 = k * stride + a + 1;
      shellIdx.push(p0, p3, p1, p1, p3, p2);
    }
  }

  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(shellPos, 3));
  shellGeo.setAttribute('normal', new THREE.Float32BufferAttribute(shellNorm, 3));
  shellGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shellUv, 2));
  shellGeo.setIndex(shellIdx);

  const shellMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: {
      uFogColor: { value: new THREE.Color(0x0a1426) },
      uFogDensity: { value: 0.0038 },
      uBrickMap: giU.uBrickMap ?? { value: null },
      uGiIrradiance: giU.uGiIrradiance ?? { value: null },
      uGiDirection: giU.uGiDirection ?? { value: null },
      uGiIntensity: giU.uGiIntensity ?? { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      out vec3 vWorldPos;
      out vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform sampler2D uBrickMap;
      uniform float uGiIntensity;

      ${GLSL_SAMPLE_GI_LIGHTMAP}
      ${GLSL_TUNNEL_UV2_BOUNDS}
      ${GLSL_SOBEL_HELPER}

      in vec2 vUv;
      in vec3 vWorldPos;
      in vec3 vWorldNormal;
      out vec4 fragColor;

      void main() {
        float theta = vUv.x; // 0 = right wall, 0.5 = crown, 1 = left wall
        float s = vUv.y;

        // Tokyo Metropolitan Expressway Glazed Ceramic Subway Lower/Mid Wall Tiles + Dark Acoustic Ribbed Crown!
        vec2 brickUv = vec2(s * 0.36, theta * 14.5);
        vec3 brickTex = texture(uBrickMap, brickUv).rgb;
        vec2 brickGrad = sampleSobelGrad(uBrickMap, brickUv, 1.0 / 512.0);

        float wallElev = min(theta, 1.0 - theta);
        float lowerBand = 1.0 - smoothstep(0.27, 0.31, wallElev);
        // Glossy rectangular glazed ceramic tiles (0.65m x 0.25m) with crisp dark recessed mortar grout
        vec2 tileCell = vec2(fract(s * 1.55), fract(theta * 54.0));
        float tileGrouts = smoothstep(0.035, 0.075, tileCell.x) * smoothstep(0.965, 0.925, tileCell.x)
          * smoothstep(0.06, 0.12, tileCell.y) * smoothstep(0.94, 0.88, tileCell.y);
        // Dark exhaust grime gradient near curb base & crisp dark steel dado trim rail separating tile from vault
        float exhaustGrime = smoothstep(0.0, 0.09, wallElev);
        float dadoRail = smoothstep(0.012, 0.004, abs(wallElev - 0.285));
        vec3 upperVaultAlbedo = brickTex * vec3(0.22, 0.25, 0.31) + vec3(0.008, 0.011, 0.016);
        vec3 lowerTileAlbedo = mix(vec3(0.032, 0.042, 0.056), vec3(0.145, 0.170, 0.205), tileGrouts)
          * mix(0.56, 1.0, exhaustGrime)
          * (0.80 + 0.35 * rlLuma(brickTex));
        vec3 wallAlbedo = mix(upperVaultAlbedo, lowerTileAlbedo, lowerBand);
        wallAlbedo = mix(wallAlbedo, vec3(0.025, 0.032, 0.044), dadoRail);

        // Canonical inward arch normal + Sobel micro-bump for directional C++ lightmap sampling!
        float thRad = theta * 3.14159265;
        vec3 geomCanonN = normalize(vec3(-cos(thRad), -sin(thRad), 0.0));
        vec3 archTanTheta = normalize(vec3(-sin(thRad), cos(thRad), 0.0));
        vec3 archTanZ = vec3(0.0, 0.0, 1.0);
        float bumpAmt = mix(3.2, 0.85, lowerBand);
        vec3 bumpCanonN = normalize(geomCanonN - archTanZ * brickGrad.x * bumpAmt - archTanTheta * brickGrad.y * bumpAmt);

        // Sample REAL C++ 3-Bounce Modular Tunnel UV2 Directional Lightmap + Steel-Rib Baked AO!
        vec2 uv2 = redlineTunnelUv2(theta, s);
        float bakedAO = 1.0;
        vec3 giIrrad = sampleGILightmap(uv2, geomCanonN, bumpCanonN, bakedAO) * uGiIntensity;

        // Glossy glazed ceramic tile specular sheen + wet concrete vault highlight
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 wN = normalize(vWorldNormal);
        float fres = pow(max(1.0 - clamp(dot(wN, V), 0.0, 1.0), 0.0001), 3.0);

        // Rhythmic illuminated bays every 14 meters (matches bake-scene.mjs 28m 2-bay period!)
        float bay = fract(s / 14.0);
        float bayAlt = step(0.5, fract(floor(s / 14.0) * 0.5));
        vec3 lightTint = mix(vec3(0.45, 0.88, 1.18), vec3(1.18, 0.64, 0.18), bayAlt);

        // Overhead crown linear light strip (backed by 3D fixture housings!) + wall glazed-tile glossy reflection band
        float crownStrip = smoothstep(0.036, 0.012, abs(theta - 0.5)) * smoothstep(0.18, 0.30, bay) * smoothstep(0.82, 0.70, bay);
        float bayD = (bay - 0.5) * 3.6;
        float tileGlint = lowerBand * tileGrouts * fres * (0.28 + 0.72 * exp(-bayD * bayD));
        // Side safety amber/cyan wall dash markers
        float sideDash = smoothstep(0.013, 0.005, abs(wallElev - 0.11)) * smoothstep(0.32, 0.42, bay) * smoothstep(0.68, 0.58, bay);
        vec3 dashTint = mix(vec3(1.18, 0.58, 0.12), vec3(0.24, 0.96, 1.24), bayAlt);

        // Physical Lambertian diffuse from C++ 3-bounce directional lightmap + glossy subway ceramic specular bounce
        vec3 col = (wallAlbedo / 3.14159265) * giIrrad * 0.96 * mix(0.45, 1.0, bakedAO);
        col += giIrrad * fres * mix(0.024, 0.095, lowerBand) * bakedAO;
        col += lightTint * tileGlint * 0.22;
        col += lightTint * crownStrip * 1.14;
        col += dashTint * sideDash * 1.02;

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity * 0.85, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        fragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(shellGeo, shellMat));

  // 2. Structural Arched Steel I-Beam Ribs every ~14m inside tunnel
  const ribCurvePts = [];
  for (let a = 0; a <= 16; a++) {
    const theta = (a / 16) * Math.PI;
    ribCurvePts.push(new THREE.Vector3(Math.cos(theta) * (archW - 0.25), Math.sin(theta) * (archH - 0.22), 0));
  }
  const ribCurve = new THREE.CatmullRomCurve3(ribCurvePts);
  const ribGeo = new THREE.TubeGeometry(ribCurve, 22, 0.34, 6, false);
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x3b485c,
    map: v2Assets?.rustSteelGLB?.map || null,
    normalMap: v2Assets?.rustSteelGLB?.normalMap || null,
    roughnessMap: v2Assets?.rustSteelGLB?.roughnessMap || null,
    roughness: 0.52,
    metalness: 0.78
  });

  const ribStep = 5; // every ~14m
  const ribMatrices = [];
  const mat4 = new THREE.Matrix4();
  const basis = new THREE.Matrix4();
  const negTan = new THREE.Vector3();

  for (let k = 0; k < tunnelIndices.length; k += ribStep) {
    const s = track.samples[tunnelIndices[k]];
    negTan.copy(s.tangent).negate();
    basis.makeBasis(s.right, s.up, negTan);
    mat4.copy(basis).setPosition(s.pos);
    ribMatrices.push(mat4.clone());
  }

  const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, ribMatrices.length);
  ribMatrices.forEach((m, idx) => ribInst.setMatrixAt(idx, m));
  ribInst.instanceMatrix.needsUpdate = true;
  group.add(ribInst);

  // 2b. 3D Overhead Linear Fluorescent Fixture Housings & Detailed Industrial Twin Jet-Ventilation Turbines!
  const fixGeo = new THREE.BoxGeometry(1.15, 0.28, 7.6);
  const fixMat = new THREE.MeshStandardMaterial({ color: 0x1e2532, roughness: 0.42, metalness: 0.78 });
  const fanGeo = new THREE.CylinderGeometry(0.56, 0.56, 2.25, 16, 1, true);
  fanGeo.rotateX(Math.PI * 0.5);
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.36, metalness: 0.84, side: THREE.DoubleSide });
  const fanRingGeo = new THREE.TorusGeometry(0.57, 0.065, 8, 18);
  const fanRingMat = new THREE.MeshStandardMaterial({ color: 0x8ea0b6, roughness: 0.24, metalness: 0.92 });
  const fanCoreGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.8, 10);
  fanCoreGeo.rotateX(Math.PI * 0.5);
  const fanCoreMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.5, metalness: 0.7 });
  const fanBracketGeo = new THREE.BoxGeometry(0.18, 1.15, 0.42);
  const fixMats = [];
  const fanMats = [];
  const ringMats = [];
  const bracketMats = [];
  const _offPos = new THREE.Vector3();
  const _offM = new THREE.Matrix4();
  for (let k = 2; k < tunnelIndices.length - 2; k += ribStep) {
    const s = track.samples[tunnelIndices[k]];
    negTan.copy(s.tangent).negate();
    basis.makeBasis(s.right, s.up, negTan);
    _offPos.copy(s.pos).addScaledVector(s.up, archH - 0.34);
    _offM.copy(basis).setPosition(_offPos);
    fixMats.push(_offM.clone());

    if (k % (ribStep * 2) === 2) {
      for (const side of [-3.6, 3.6]) {
        _offPos.copy(s.pos).addScaledVector(s.right, side).addScaledVector(s.up, archH - 1.38);
        _offM.copy(basis).setPosition(_offPos);
        fanMats.push(_offM.clone());
        // Twin brushed-steel bellmouth intake/exhaust collar rings
        for (const zOff of [-1.12, 1.12]) {
          _offPos.copy(s.pos).addScaledVector(s.right, side).addScaledVector(s.up, archH - 1.38).addScaledVector(s.tangent, zOff);
          _offM.copy(basis).setPosition(_offPos);
          ringMats.push(_offM.clone());
        }
        // Overhead steel ceiling hanger strut
        _offPos.copy(s.pos).addScaledVector(s.right, side).addScaledVector(s.up, archH - 0.62);
        _offM.copy(basis).setPosition(_offPos);
        bracketMats.push(_offM.clone());
      }
    }
  }
  if (fixMats.length > 0) {
    const fixInst = new THREE.InstancedMesh(fixGeo, fixMat, fixMats.length);
    fixMats.forEach((m, idx) => fixInst.setMatrixAt(idx, m));
    fixInst.instanceMatrix.needsUpdate = true;
    group.add(fixInst);
  }
  if (fanMats.length > 0) {
    const fanInst = new THREE.InstancedMesh(fanGeo, fanMat, fanMats.length);
    const coreInst = new THREE.InstancedMesh(fanCoreGeo, fanCoreMat, fanMats.length);
    fanMats.forEach((m, idx) => { fanInst.setMatrixAt(idx, m); coreInst.setMatrixAt(idx, m); });
    fanInst.instanceMatrix.needsUpdate = true;
    coreInst.instanceMatrix.needsUpdate = true;
    const ringInst = new THREE.InstancedMesh(fanRingGeo, fanRingMat, ringMats.length);
    ringMats.forEach((m, idx) => ringInst.setMatrixAt(idx, m));
    ringInst.instanceMatrix.needsUpdate = true;
    const brkInst = new THREE.InstancedMesh(fanBracketGeo, fixMat, bracketMats.length);
    bracketMats.forEach((m, idx) => brkInst.setMatrixAt(idx, m));
    brkInst.instanceMatrix.needsUpdate = true;
    group.add(fanInst, coreInst, ringInst, brkInst);
  }

  // 3. Dramatic Lit Tunnel Entrance & Exit Portals (Weathered Brutalist Concrete PBR + Diagonal Light Shafts!)
  const concreteRoad = v2Assets?.concreteRoad;
  const portalMat = new THREE.MeshStandardMaterial({
    color: 0x556072,
    map: concreteRoad?.map || giU.uBrickMap?.value || null,
    normalMap: concreteRoad?.normalMap || null,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: concreteRoad?.roughnessMap || null,
    roughness: 0.76,
    metalness: 0.14
  });
  const portalNeonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.18, 1.05, 1.38)
  });

  // Diagonal Volumetric Tunnel Portal Light Shaft Shader (soft Fresnel + rain mist streaks, zero hard edges!)
  const makePortalShaftMat = (r, g, b) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(r, g, b) },
        uOpacity: { value: 0.22 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying float vDist;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          vec4 mv = viewMatrix * wp;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vDist;
        varying vec3 vNormalW;
        varying vec3 vViewDir;

        float pHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float vNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(pHash(i), pHash(i + vec2(1.0, 0.0)), u.x),
            mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          // Soft horizontal beam profile + vertical fade from emitter down onto wet tarmac
          float xEdge = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
          float yFade = pow(clamp(vUv.y, 0.0001, 1.0), 1.55) * smoothstep(1.0, 0.86, vUv.y);
          // Soft view-angle Fresnel prevents hard grazing card artifacts
          float viewSoft = pow(max(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0001), 0.65);
          // Subtle diagonal rain-mist curtains drifting through the shaft
          float streak = 0.68 + 0.32 * vNoise(vec2(vUv.x * 9.0, vUv.y * 4.5 + uTime * 1.1));
          float streak2 = 0.75 + 0.25 * vNoise(vec2(vUv.x * 21.0 - 1.7, vUv.y * 8.0 + uTime * 2.2));
          float distFade = smoothstep(260.0, 36.0, vDist) * smoothstep(1.8, 10.5, vDist);
          float a = xEdge * yFade * viewSoft * streak * streak2 * distFade * uOpacity;
          if (a < 0.002) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `
    });
    shaftMats.push(mat);
    return mat;
  };

  const entryShaftMat = makePortalShaftMat(0.18, 0.84, 1.18); // Electric cyan mist pouring at tunnel mouth
  const exitShaftMat  = makePortalShaftMat(1.18, 0.62, 0.16); // Warm sodium amber shaft pouring out exit!

  [startIdx, endIdx].forEach((idx, pIdx) => {
    const s = track.samples[idx];
    const portalGroup = new THREE.Group();
    negTan.copy(s.tangent).negate();
    const b = new THREE.Matrix4().makeBasis(s.right, s.up, negTan);
    portalGroup.position.copy(s.pos);
    portalGroup.quaternion.setFromRotationMatrix(b);

    // Heavy portal fascia box frame
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(archW * 2.25, 2.4, 2.2), portalMat);
    topBeam.position.set(0, archH + 0.6, 0);
    portalGroup.add(topBeam);

    const pillarGeo = new THREE.BoxGeometry(2.2, archH + 1.4, 2.4);
    const leftP = new THREE.Mesh(pillarGeo, portalMat);
    leftP.position.set(-archW - 0.6, (archH + 1.4) * 0.5, 0);
    portalGroup.add(leftP);
    const rightP = new THREE.Mesh(pillarGeo, portalMat);
    rightP.position.set(archW + 0.6, (archH + 1.4) * 0.5, 0);
    portalGroup.add(rightP);

    // Crisp neon portal halo bar (cyan on entry, electric amber on exit)
    const neonBar = new THREE.Mesh(
      new THREE.BoxGeometry(archW * 2.04, 0.24, 0.26),
      pIdx === 0 ? portalNeonMat : new THREE.MeshBasicMaterial({ color: new THREE.Color(1.32, 0.62, 0.14) })
    );
    neonBar.position.set(0, archH - 0.55, pIdx === 0 ? 1.15 : -1.15);
    portalGroup.add(neonBar);

    // Dramatic Diagonal Volumetric Portal Light Shafts slanting across the wet tunnel mouth!
    const sMat = pIdx === 0 ? entryShaftMat : exitShaftMat;
    const outZ = pIdx === 0 ? 1 : -1;
    // 3 overlapping diagonal shaft curtains pouring cleanly from the glowing portal halo bar down onto the road
    const shaftConfigs = [
      { x: -6.2, w: 7.4, h: 10.2, zOff: outZ * 4.4, tiltX: outZ * 0.44, tiltZ:  0.16 },
      { x:  0.0, w: 9.8, h: 10.6, zOff: outZ * 5.2, tiltX: outZ * 0.48, tiltZ:  0.03 },
      { x:  6.2, w: 7.4, h: 10.2, zOff: outZ * 4.4, tiltX: outZ * 0.44, tiltZ: -0.16 },
    ];
    for (const sc of shaftConfigs) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(sc.w, sc.h), sMat);
      plane.position.set(sc.x, archH * 0.43, sc.zOff);
      plane.rotation.set(sc.tiltX, 0, sc.tiltZ);
      plane.renderOrder = 3;
      portalGroup.add(plane);

      // Crossed diagonal sheet so shafts keep full 3D depth from sweeping chase angles!
      const crossPlane = new THREE.Mesh(new THREE.PlaneGeometry(sc.w * 0.85, sc.h), sMat);
      crossPlane.position.set(sc.x, archH * 0.43, sc.zOff);
      crossPlane.rotation.set(sc.tiltX * 0.72, Math.PI * 0.32 * (sc.x >= 0 ? 1 : -1), sc.tiltZ);
      crossPlane.renderOrder = 3;
      portalGroup.add(crossPlane);
    }

    group.add(portalGroup);
  });

  function update(time) {
    for (let i = 0; i < shaftMats.length; i++) {
      shaftMats[i].uniforms.uTime.value = time;
    }
  }

  return { group, update };
}

// --- Start / Finish Overhead Neon Gantry with Live Countdown Lights ---
function buildStartFinishGantry(track, v2Assets = null) {
  const s = track.sampleAtDist(track.startDist);
  const gantry = new THREE.Group();
  const negTan = s.tangent.clone().negate();
  const basis = new THREE.Matrix4().makeBasis(s.right, s.up, negTan);
  gantry.position.copy(s.pos);
  gantry.quaternion.setFromRotationMatrix(basis);

  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x3b4658,
    map: v2Assets?.rustSteelGLB?.map || null,
    normalMap: v2Assets?.rustSteelGLB?.normalMap || null,
    roughnessMap: v2Assets?.rustSteelGLB?.roughnessMap || null,
    roughness: 0.46,
    metalness: 0.78
  });

  const span = track.halfWidth * 2 + 3.2;
  const h = 9.2;

  // Twin side steel lattice towers (open truss chords + diagonal bracing!)
  const legGeo = new THREE.BoxGeometry(0.32, h + 1.4, 0.32);
  const braceGeo = new THREE.BoxGeometry(0.14, 2.35, 0.14);
  for (const side of [-1, 1]) {
    const px = side * span * 0.5;
    for (const dx of [-0.42, 0.42]) {
      for (const dz of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(legGeo, trussMat);
        leg.position.set(px + dx, (h + 1.4) * 0.5, dz);
        gantry.add(leg);
      }
    }
    for (let k = 0; k < 5; k++) {
      const by = 1.3 + k * 1.9;
      const br = new THREE.Mesh(braceGeo, trussMat);
      br.position.set(px, by, 0.52);
      br.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.52;
      gantry.add(br);
    }
  }

  // Horizontal span beam + upper steel catwalk truss frame
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.4, 2.1, 1.35), trussMat);
  beam.position.set(0, h, 0);
  gantry.add(beam);

  const upperChord = new THREE.Mesh(new THREE.BoxGeometry(span + 1.8, 0.28, 1.55), trussMat);
  upperChord.position.set(0, h + 1.45, 0);
  gantry.add(upperChord);
  const trussDiagGeo = new THREE.BoxGeometry(0.14, 1.65, 0.14);
  for (let k = -6; k <= 6; k++) {
    const td = new THREE.Mesh(trussDiagGeo, trussMat);
    td.position.set(k * 1.95, h + 0.72, 0.68);
    td.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.62;
    gantry.add(td);
  }

  // Procedural CanvasTexture banner: "REDLINE // UNDERGROUND"
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, c.width, c.height);

  // Refined Tokyo Wangan warm-amber / sapphire edge trim on sleek obsidian gantry board
  const grad = ctx.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0, '#38b6ff');
  grad.addColorStop(0.5, '#f09a38');
  grad.addColorStop(1, '#38b6ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, 8);
  ctx.fillRect(0, c.height - 8, c.width, 8);

  // Subtle architectural speed dashes
  ctx.fillStyle = 'rgba(56, 182, 255, 0.14)';
  for (let x = 24; x < 160; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, c.height - 18);
    ctx.lineTo(x + 14, c.height - 18);
    ctx.lineTo(x + 42, 18);
    ctx.lineTo(x + 28, 18);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(240, 154, 56, 0.16)';
  for (let x = c.width - 170; x < c.width - 34; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, c.height - 18);
    ctx.lineTo(x + 14, c.height - 18);
    ctx.lineTo(x + 42, 18);
    ctx.lineTo(x + 28, 18);
    ctx.fill();
  }

  ctx.font = '700 66px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#dcebfa';
  ctx.fillText('REDLINE // UNDERGROUND', c.width * 0.5, c.height * 0.52);

  const bannerTex = new THREE.CanvasTexture(c);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  bannerTex.anisotropy = 4;
  const bannerMat = new THREE.MeshBasicMaterial({
    map: bannerTex,
    color: new THREE.Color(0.92, 0.95, 1.02)
  });

  // Front (+Z facing oncoming drivers) and back (-Z) sign faces
  const signF = new THREE.Mesh(new THREE.PlaneGeometry(span - 1.6, 1.85), bannerMat);
  signF.position.set(0, h, 0.72);
  const signB = new THREE.Mesh(new THREE.PlaneGeometry(span - 1.6, 1.85), bannerMat);
  signB.position.set(0, h, -0.72);
  signB.rotation.y = Math.PI;
  gantry.add(signF, signB);

  // 4 Countdown Race Signal Pods suspended below beam
  const lights = [];
  const podGeo = new THREE.BoxGeometry(0.9, 0.9, 0.7);
  const bulbGeo = new THREE.CircleGeometry(0.32, 16);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 1.9;
    const pod = new THREE.Mesh(podGeo, trussMat);
    pod.position.set(x, h - 1.55, 0);
    gantry.add(pod);

    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 0.04, 0.04) });
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.set(x, h - 1.55, 0.38);
    gantry.add(bulb);
    lights.push(mat);
  }

  function setCountdownState(state) {
    // state: 'idle' | '3' | '2' | '1' | 'go'
    for (let i = 0; i < 4; i++) {
      if (state === 'go') {
        lights[i].color.setRGB(0.16, 1.38, 0.52);
      } else if (state === '1') {
        lights[i].color.setRGB(1.38, 0.68, 0.08);
      } else if (state === '2') {
        lights[i].color.setRGB(i < 3 ? 1.38 : 0.14, 0.12, 0.10);
      } else if (state === '3') {
        lights[i].color.setRGB(i < 2 ? 1.38 : 0.14, 0.12, 0.10);
      } else {
        lights[i].color.setRGB(0.12, 0.85, 1.15);
      }
    }
  }

  return { group: gantry, setCountdownState };
}

export function createUndergroundRoad(scene, giRuntime = null, v2Assets = null) {
  const track = buildTrackData();
  const root = new THREE.Group();

  const asphaltMat = createWetAsphaltMaterial(track.startDist, track.totalLength, giRuntime, v2Assets);
  const { group: roadGroup, roadMesh } = buildRoadMeshes(track, asphaltMat, v2Assets);
  const chevrons = buildNeonChevronBarriers(track);
  const tunnel = buildSteelRibbedTunnel(track, giRuntime, v2Assets);
  const gantry = buildStartFinishGantry(track, v2Assets);

  root.add(roadGroup);
  root.add(chevrons.mesh);
  root.add(tunnel.group);
  root.add(gantry.group);
  scene.add(root);

  function update(time, nitroBoost, underglows, headlight, taillights = null, carContacts = null) {
    asphaltMat.uniforms.uTime.value = time;
    asphaltMat.uniforms.uNitroBoost.value = nitroBoost;
    chevrons.material.uniforms.uTime.value = time;
    tunnel.update(time);

    if (headlight) {
      asphaltMat.uniforms.uHeadPos.value.copy(headlight.pos);
      asphaltMat.uniforms.uHeadDir.value.copy(headlight.dir);
      asphaltMat.uniforms.uHeadRight.value.copy(headlight.right);
    }

    const posArr = asphaltMat.uniforms.uGlowPos.value;
    const colArr = asphaltMat.uniforms.uGlowColor.value;
    const count = Math.min(underglows ? underglows.length : 0, MAX_UNDERGLOWS);
    for (let i = 0; i < MAX_UNDERGLOWS; i++) {
      if (i < count && underglows[i].intensity > 0.001) {
        const g = underglows[i];
        posArr[i].set(g.pos.x, g.pos.y, g.pos.z, g.radius);
        colArr[i].set(g.color.r, g.color.g, g.color.b, g.intensity);
      } else {
        colArr[i].set(0, 0, 0, 0);
      }
    }

    const tPosArr = asphaltMat.uniforms.uTailPos.value;
    const tDirArr = asphaltMat.uniforms.uTailDir.value;
    const tCount = Math.min(taillights ? taillights.length : 0, MAX_CAR_FX);
    for (let i = 0; i < MAX_CAR_FX; i++) {
      if (i < tCount) {
        const t = taillights[i];
        tPosArr[i].set(t.pos.x, t.pos.y, t.pos.z, t.intensity);
        tDirArr[i].copy(t.dir);
      } else {
        tPosArr[i].set(0, -100, 0, 0);
      }
    }

    const cPosArr = asphaltMat.uniforms.uCarPos.value;
    const cFwdArr = asphaltMat.uniforms.uCarFwd.value;
    const cRightArr = asphaltMat.uniforms.uCarRight.value;
    const cCount = Math.min(carContacts ? carContacts.length : 0, MAX_CAR_FX);
    for (let i = 0; i < MAX_CAR_FX; i++) {
      if (i < cCount) {
        const c = carContacts[i];
        cPosArr[i].copy(c.pos);
        cFwdArr[i].copy(c.forward);
        cRightArr[i].copy(c.right);
      } else {
        cPosArr[i].set(0, -100, 0);
      }
    }
  }

  return {
    track,
    root,
    roadMesh,
    asphaltMat,
    setCountdownState: gantry.setCountdownState,
    update
  };
}
