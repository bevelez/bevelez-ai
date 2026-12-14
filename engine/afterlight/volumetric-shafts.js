// engine/afterlight/volumetric-shafts.js — Volumetric God-Rays, Crepuscular Shafts,
// Atmospheric Bokeh Motes & Rayleigh/Mie Aerial Sky Dome for Afterlight WebGL2 (Three.js r170)
//
// Features:
//   - createVolumetricShafts(opts): GPU-fast volumetric light shafts for sunbeams, moonlight,
//     underwater caustics, streetlamp/headlight rain cones, volcanic updrafts & aurora curtains.
//     Includes Fresnel grazing edge softening (zero polygonal cone edges), Henyey-Greenstein
//     forward scattering, animated noise ribbing/caustics/rain-streaks, soft camera-proximity fade,
//     HDR NaN-safe clamp, and automatic `userData.skipWireframe = true`.
//   - createAtmosphereMotes(opts): Pure-GPU drifting bokeh dust motes, fireflies, autumn petals,
//     marine snow, volcanic embers, alpine snow sparkles, or slanted rain streaks.
//   - createAerialHazeDome(opts): Multi-stop Rayleigh + Mie sky dome with layered sunlit cloud wisps
//     and instant Time-of-Day / Atmosphere preset switching.

import * as THREE from 'three';

// Reusable Beer-Lambert Underwater Attenuation + 4-Wave Interference Caustics GLSL Snippet
// Ready to drop directly into underwater, caustic-sanctum, glass-tide, hadal, or beaufort shaders!
export const CAUSTICS_BEER_LAMBERT_GLSL = /* glsl */ `
// Physically inspired 4-wave chromatic-ready interference caustic lattice (returns 0..~2.0)
float alCaustics4Wave(vec2 p, float t) {
  float w1 = sin(p.x * 2.1 + p.y * 1.4 + t * 1.35);
  float w2 = sin(p.x * -1.7 + p.y * 2.5 - t * 1.12 + 0.8);
  float w3 = sin(p.x * 2.9 - p.y * 1.9 + t * 1.68 + 1.9);
  float w4 = sin(p.x * -2.3 - p.y * 2.1 - t * 1.44 + 3.1);
  float sum = (w1 + w2 + w3 + w4) * 0.25;
  // Sharp optical focusing peaks where wave slopes converge
  float focus = pow(clamp(1.0 - abs(sum), 0.0, 1.0), 4.2);
  float ridge = pow(clamp(sum * 0.5 + 0.5, 0.0, 1.0), 3.0) * 0.55;
  return focus * 1.35 + ridge;
}

// Chromatic dispersion RGB caustics (splits R/G/B slightly for prism realism)
vec3 alCausticsChromatic(vec2 p, float t, float dispersion) {
  vec2 d = vec2(dispersion, -dispersion * 0.72);
  return vec3(
    alCaustics4Wave(p + d, t),
    alCaustics4Wave(p, t),
    alCaustics4Wave(p - d, t)
  );
}

// Beer-Lambert exponential underwater light absorption & depth-scatter transmittance
// Default ocean absorption absorbs red fastest, green medium, blue slowest: vec3(0.42, 0.14, 0.06)
vec3 alBeerLambert(float dist, float reach, vec3 absorption) {
  return exp(-max(dist, 0.0) * max(reach, 0.001) * 0.072 * absorption);
}
`;

export const VOLUMETRIC_PRESETS = {
  sunbeam: {
    color: 0xffd78e,
    secondaryColor: 0xffecc4,
    opacity: 0.22,
    edgePower: 2.65,
    phaseG: 0.52,
    noiseScale: 2.4,
    noiseContrast: 0.65,
    speed: 0.16,
    causticBoost: 0.0,
    rainBoost: 0.0,
    topFade: 0.14,
    bottomFade: 0.30,
  },
  moonlight: {
    color: 0x8ec2ff,
    secondaryColor: 0xcbe4ff,
    opacity: 0.18,
    edgePower: 2.80,
    phaseG: 0.44,
    noiseScale: 2.6,
    noiseContrast: 0.58,
    speed: 0.11,
    causticBoost: 0.0,
    rainBoost: 0.0,
    topFade: 0.15,
    bottomFade: 0.32,
  },
  caustics: {
    color: 0x5ee6dc,
    secondaryColor: 0xffdf99,
    opacity: 0.22,
    edgePower: 2.45,
    phaseG: 0.38,
    noiseScale: 3.4,
    noiseContrast: 0.72,
    speed: 0.42,
    causticBoost: 0.85,
    rainBoost: 0.0,
    topFade: 0.12,
    bottomFade: 0.34,
  },
  streetlamp: {
    color: 0xffb85c,
    secondaryColor: 0xffe4b0,
    opacity: 0.20,
    edgePower: 2.35,
    phaseG: 0.48,
    noiseScale: 3.8,
    noiseContrast: 0.52,
    speed: 0.65,
    causticBoost: 0.0,
    rainBoost: 0.75,
    topFade: 0.06,
    bottomFade: 0.30,
  },
  headlight: {
    color: 0xfff0d4,
    secondaryColor: 0x9fd0ff,
    opacity: 0.24,
    edgePower: 2.20,
    phaseG: 0.58,
    noiseScale: 3.2,
    noiseContrast: 0.44,
    speed: 0.52,
    causticBoost: 0.0,
    rainBoost: 0.45,
    topFade: 0.05,
    bottomFade: 0.32,
  },
  volcanic: {
    color: 0xff6e2e,
    secondaryColor: 0xffbe64,
    opacity: 0.20,
    edgePower: 2.60,
    phaseG: 0.35,
    noiseScale: 2.8,
    noiseContrast: 0.68,
    speed: 0.34,
    causticBoost: 0.0,
    rainBoost: 0.0,
    topFade: 0.20,
    bottomFade: 0.24,
  },
  aurora: {
    color: 0x4ef2be,
    secondaryColor: 0x6f8cff,
    opacity: 0.18,
    edgePower: 2.10,
    phaseG: 0.20,
    noiseScale: 1.8,
    noiseContrast: 0.78,
    speed: 0.24,
    causticBoost: 0.45,
    rainBoost: 0.0,
    topFade: 0.18,
    bottomFade: 0.36,
  },
};

const SHAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewPos;
  varying float vAlong;

  void main() {
    vUv = uv;
    // CylinderGeometry uv.y runs 1.0 (top/source) down to 0.0 (bottom/floor)
    vAlong = 1.0 - uv.y;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 vp = viewMatrix * wp;
    vViewPos = vp.xyz;
    gl_Position = projectionMatrix * vp;
  }
`;

const SHAFT_FRAG = /* glsl */ `
  precision highp float;

  uniform vec3  uColor;
  uniform vec3  uSecondaryColor;
  uniform vec3  uLightDir;
  uniform float uOpacity;
  uniform float uEdgePower;
  uniform float uPhaseG;
  uniform float uNoiseScale;
  uniform float uNoiseContrast;
  uniform float uSpeed;
  uniform float uCausticBoost;
  uniform float uRainBoost;
  uniform float uTopFade;
  uniform float uBottomFade;
  uniform float uTime;
  uniform float uSeed;

  varying vec2  vUv;
  varying vec3  vWorldPos;
  varying vec3  vWorldNormal;
  varying vec3  vViewPos;
  varying float vAlong;

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = m * p * 2.04 + vec2(11.3, 19.7);
      a *= 0.5;
    }
    return v;
  }

  // Dual-lobe Henyey-Greenstein phase function (OdinLovis silver-lining forward peak + soft back-scatter)
  float hgPhase(float cosTheta, float g) {
    float g2 = g * g;
    float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.08);
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
  }

  float dualLobeHG(float cosTheta, float gFwd) {
    return mix(hgPhase(cosTheta, -0.25), hgPhase(cosTheta, gFwd), 0.72);
  }

  void main() {
    vec3 viewDirW = normalize(cameraPosition - vWorldPos);
    vec3 nW = normalize(vWorldNormal);

    // 1. Feathery Fresnel grazing edge attenuation (zero hard cone edges, zero milky washout!)
    float ndv = clamp(dot(nW, viewDirW), 0.0, 1.0);
    float edgeFade = pow(ndv, max(1.6, uEdgePower));

    // 2. Smooth longitudinal beam falloff (source iris -> floor dissipation)
    float topMask = smoothstep(0.0, max(uTopFade, 0.02), vAlong);
    float botMask = smoothstep(1.0, max(1.0 - uBottomFade, 0.02), vAlong);
    float distAtten = mix(1.0, 0.28, pow(clamp(vAlong, 0.0, 1.0), 1.35));

    // 3. Soft camera-proximity fade so Auto tour glides through shafts without popping
    float camDist = length(vViewPos);
    float nearFade = smoothstep(1.2, 4.2, camDist);

    // 4. Multi-lobe Henyey-Greenstein atmospheric forward scattering boost
    vec3 lightDir = normalize(uLightDir);
    float cosTheta = dot(-viewDirW, lightDir);
    float phase = clamp(0.62 + dualLobeHG(cosTheta, clamp(uPhaseG, 0.15, 0.82)) * 1.45, 0.50, 1.85);

    // 5. Animated volumetric mist curtains & directional crepuscular rays
    float angCoord = sin(vUv.x * 6.2831853) * 1.2 + cos(vUv.x * 6.2831853) * 0.9;
    vec2 rayCoord = vec2(angCoord * uNoiseScale + uSeed * 7.1, vAlong * (uNoiseScale * 0.65) - uTime * uSpeed * 0.55);
    float mist1 = fbm(rayCoord);
    float mist2 = vnoise(vec2(vUv.x * 12.0 + uSeed * 3.7 + uTime * uSpeed * 0.18, vAlong * 1.8));
    float rays = mix(1.0, clamp(0.18 + mist1 * 0.74 + mist2 * 0.45, 0.12, 1.35), uNoiseContrast);

    // 6. Optional underwater 4-wave interference caustic ribbing + Beer-Lambert depth tint
    if (uCausticBoost > 0.01) {
      vec2 cP = vec2(vUv.x * 12.566 + mist1 * 1.6, vAlong * 4.8);
      float w1 = sin(cP.x * 2.1 + cP.y * 1.4 + uTime * uSpeed * 2.8);
      float w2 = sin(cP.x * -1.7 + cP.y * 2.5 - uTime * uSpeed * 2.2 + 0.8);
      float w3 = sin(cP.x * 2.9 - cP.y * 1.9 + uTime * uSpeed * 3.3 + 1.9);
      float w4 = sin(cP.x * -2.3 - cP.y * 2.1 - uTime * uSpeed * 2.6 + 3.1);
      float cSum = (w1 + w2 + w3 + w4) * 0.25;
      float rib = pow(clamp(1.0 - abs(cSum), 0.0, 1.0), 3.8);
      rays += rib * uCausticBoost * 1.15;
    }

    // 7. Optional fine falling rain streaks illuminated inside streetlamp / headlight cones
    if (uRainBoost > 0.01) {
      vec2 rUv = vec2(vUv.x * 46.0 + uSeed * 5.3, vAlong * 7.5 - uTime * (uSpeed * 5.8));
      float streak = smoothstep(0.68, 0.97, vnoise(rUv));
      rays += streak * uRainBoost * 0.68;
    }

    // Color gradient: hotter secondary core near source, rich primary hue down shaft
    vec3 col = mix(uSecondaryColor, uColor, smoothstep(0.05, 0.72, vAlong));
    float intensity = edgeFade * topMask * botMask * distAtten * nearFade * phase * rays * uOpacity;

    // Strict HDR NaN-safe clamp so volumetric shafts never trip bloom fireflies
    vec3 outCol = clamp(max(col * intensity, vec3(0.0)), vec3(0.0), vec3(2.8));
    if (max(outCol.r, max(outCol.g, outCol.b)) < 0.0015) discard;

    gl_FragColor = vec4(outCol, 1.0);
  }
`;

function toVec3(v, fallback = [0, 1, 0]) {
  if (v && v.isVector3) return v.clone();
  if (Array.isArray(v)) return new THREE.Vector3(v[0] ?? fallback[0], v[1] ?? fallback[1], v[2] ?? fallback[2]);
  return new THREE.Vector3(...fallback);
}

/**
 * Creates a GPU-fast group of volumetric god-ray / crepuscular light shafts.
 *
 * @param {object} [opts]
 * @param {'sunbeam'|'moonlight'|'caustics'|'streetlamp'|'headlight'|'volcanic'|'aurora'} [opts.preset='sunbeam']
 * @param {Array<object>} [opts.shafts] - Explicit shaft descriptors: { origin, dir|target, length, topRadius, bottomRadius, color, secondaryColor, opacity, seed }
 * @param {number} [opts.count=5] - Used when `opts.shafts` is omitted (auto-scatters balanced shafts)
 * @param {number[]} [opts.origin=[0,16,-4]] - Center origin for auto-layout
 * @param {number[]} [opts.spread=[14,2,10]] - XYZ spread for auto-layout
 * @param {number[]} [opts.dir=[0.32,-0.88,0.34]] - World-space propagation direction (source -> floor)
 * @param {number} [opts.length=22]
 * @param {number} [opts.topRadius=1.2]
 * @param {number} [opts.bottomRadius=4.6]
 * @param {number} [opts.radialSegments=24]
 */
export function createVolumetricShafts(opts = {}) {
  const presetKey = opts.preset && VOLUMETRIC_PRESETS[opts.preset] ? opts.preset : 'sunbeam';
  const basePreset = { ...VOLUMETRIC_PRESETS[presetKey] };

  const group = new THREE.Group();
  group.name = opts.name ?? `AfterlightVolumetricShafts_${presetKey}`;
  group.userData.skipWireframe = true;

  const radialSegments = Math.max(12, Math.min(40, opts.radialSegments ?? 24));
  const sharedGeos = [];
  const materials = [];
  const meshes = [];

  const defaultDir = toVec3(opts.dir, [0.32, -0.88, 0.34]).normalize();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const downAxis = new THREE.Vector3(0, -1, 0);

  let descriptors = Array.isArray(opts.shafts) && opts.shafts.length > 0 ? opts.shafts : null;
  if (!descriptors) {
    const count = Math.max(1, opts.count ?? 5);
    const center = toVec3(opts.origin, [0, 16, -4]);
    const spread = toVec3(opts.spread, [14, 1.5, 10]);
    descriptors = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : (i / (count - 1)) - 0.5;
      const jitter = Math.sin(i * 12.9898 + 4.1414) * 0.5;
      descriptors.push({
        origin: [
          center.x + t * spread.x + jitter * 1.1,
          center.y + Math.cos(i * 3.7) * spread.y * 0.5,
          center.z + Math.sin(i * 2.4) * spread.z * 0.5,
        ],
        dir: defaultDir.clone(),
        length: (opts.length ?? 22) * (0.9 + 0.2 * Math.abs(Math.sin(i * 1.9))),
        topRadius: (opts.topRadius ?? 1.1) * (0.85 + 0.3 * ((i * 37) % 10) / 10),
        bottomRadius: (opts.bottomRadius ?? 4.5) * (0.85 + 0.3 * ((i * 53) % 10) / 10),
        opacity: (opts.opacity ?? basePreset.opacity) * (0.82 + 0.32 * Math.cos(i * 1.7)),
        seed: i * 1.618 + 0.37,
      });
    }
  }

  for (let i = 0; i < descriptors.length; i++) {
    const d = descriptors[i];
    const p = (d.preset && VOLUMETRIC_PRESETS[d.preset])
      ? { ...VOLUMETRIC_PRESETS[d.preset] }
      : basePreset;

    const origin = toVec3(d.origin, [0, 14, 0]);
    let dir;
    let length = d.length ?? opts.length ?? 20;
    if (d.target) {
      const target = toVec3(d.target, [0, 0, 0]);
      dir = target.clone().sub(origin);
      if (d.length === undefined) length = Math.max(0.5, dir.length());
      dir.normalize();
    } else {
      dir = toVec3(d.dir ?? defaultDir, [0.32, -0.88, 0.34]).normalize();
    }

    const topR = Math.max(0.05, d.topRadius ?? opts.topRadius ?? 1.0);
    const botR = Math.max(0.1, d.bottomRadius ?? opts.bottomRadius ?? 4.2);

    // Open-ended tapered frustum oriented along -Y from y=0 (origin/source) to y=-length (floor)
    const geo = new THREE.CylinderGeometry(topR, botR, length, radialSegments, 1, true);
    geo.translate(0, -length * 0.5, 0);
    sharedGeos.push(geo);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor:          { value: new THREE.Color(d.color ?? opts.color ?? p.color) },
        uSecondaryColor: { value: new THREE.Color(d.secondaryColor ?? opts.secondaryColor ?? p.secondaryColor) },
        uLightDir:       { value: dir.clone().negate() }, // points toward light source
        uOpacity:        { value: d.opacity ?? opts.opacity ?? p.opacity },
        uEdgePower:      { value: d.edgePower ?? opts.edgePower ?? p.edgePower },
        uPhaseG:         { value: d.phaseG ?? opts.phaseG ?? p.phaseG },
        uNoiseScale:     { value: d.noiseScale ?? opts.noiseScale ?? p.noiseScale },
        uNoiseContrast:  { value: d.noiseContrast ?? opts.noiseContrast ?? p.noiseContrast },
        uSpeed:          { value: d.speed ?? opts.speed ?? p.speed },
        uCausticBoost:   { value: d.causticBoost ?? opts.causticBoost ?? p.causticBoost },
        uRainBoost:      { value: d.rainBoost ?? opts.rainBoost ?? p.rainBoost },
        uTopFade:        { value: d.topFade ?? opts.topFade ?? p.topFade },
        uBottomFade:     { value: d.bottomFade ?? opts.bottomFade ?? p.bottomFade },
        uTime:           { value: 0.0 },
        uSeed:           { value: d.seed ?? (i * 1.73 + 0.29) },
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    materials.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    // Align local -Y axis with propagation direction `dir`
    if (dir.dot(downAxis) < -0.9995) {
      mesh.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    } else if (dir.dot(upAxis) < 0.9995) {
      mesh.quaternion.setFromUnitVectors(downAxis, dir);
    }
    mesh.renderOrder = opts.renderOrder ?? 6;
    mesh.userData.skipWireframe = true;
    mesh.userData.baseOpacity = mat.uniforms.uOpacity.value;
    group.add(mesh);
    meshes.push(mesh);
  }

  let opacityScale = 1.0;
  let elapsed = 0.0;

  function update(dt = 0.016, elapsedSec = null) {
    elapsed = elapsedSec !== null ? elapsedSec : elapsed + Math.min(0.1, Math.max(0, dt));
    for (let i = 0; i < materials.length; i++) {
      materials[i].uniforms.uTime.value = elapsed;
    }
  }

  function setOpacity(mult) {
    opacityScale = Math.max(0, Number(mult) || 0);
    for (let i = 0; i < meshes.length; i++) {
      materials[i].uniforms.uOpacity.value = meshes[i].userData.baseOpacity * opacityScale;
    }
  }

  function setColor(primaryHex, secondaryHex = null) {
    for (let i = 0; i < materials.length; i++) {
      materials[i].uniforms.uColor.value.set(primaryHex);
      if (secondaryHex !== null) materials[i].uniforms.uSecondaryColor.value.set(secondaryHex);
    }
  }

  function setPreset(name, overrides = {}) {
    const p = VOLUMETRIC_PRESETS[name];
    if (!p) return false;
    const merged = { ...p, ...overrides };
    for (let i = 0; i < materials.length; i++) {
      const u = materials[i].uniforms;
      u.uColor.value.set(merged.color);
      u.uSecondaryColor.value.set(merged.secondaryColor);
      meshes[i].userData.baseOpacity = merged.opacity;
      u.uOpacity.value = merged.opacity * opacityScale;
      u.uEdgePower.value = merged.edgePower;
      u.uPhaseG.value = merged.phaseG;
      u.uNoiseScale.value = merged.noiseScale;
      u.uNoiseContrast.value = merged.noiseContrast;
      u.uSpeed.value = merged.speed;
      u.uCausticBoost.value = merged.causticBoost;
      u.uRainBoost.value = merged.rainBoost;
      u.uTopFade.value = merged.topFade;
      u.uBottomFade.value = merged.bottomFade;
    }
    return true;
  }

  function setLightDir(vec) {
    const v = toVec3(vec, [0.3, 0.9, 0.3]).normalize();
    for (let i = 0; i < materials.length; i++) {
      materials[i].uniforms.uLightDir.value.copy(v);
    }
  }

  function setVisible(vis) {
    group.visible = Boolean(vis);
  }

  function dispose() {
    for (let i = 0; i < sharedGeos.length; i++) sharedGeos[i].dispose();
    for (let i = 0; i < materials.length; i++) materials[i].dispose();
  }

  return {
    group,
    meshes,
    materials,
    update,
    setOpacity,
    setColor,
    setPreset,
    setLightDir,
    setVisible,
    dispose,
  };
}

// ============================================================================
// 2. GPU-Animated Soft-Bokeh Atmospheric Motes (Dust, Fireflies, Petals,
//    Marine Snow, Embers, Alpine Snow, Rain Streaks)
// ============================================================================

export const MOTE_PRESETS = {
  dust: {
    colorA: 0xffe6b3,
    colorB: 0xffffff,
    size: 28,
    opacity: 0.58,
    drift: [0.18, 0.08, 0.14],
    swirl: 0.45,
    twinkle: 0.35,
    streak: 0.0,
  },
  fireflies: {
    colorA: 0xffe066,
    colorB: 0xb8ff78,
    size: 46,
    opacity: 0.88,
    drift: [0.12, 0.10, 0.12],
    swirl: 1.15,
    twinkle: 0.88,
    streak: 0.0,
  },
  petals: {
    colorA: 0xff8a7a,
    colorB: 0xffd2b8,
    size: 44,
    opacity: 0.78,
    drift: [0.55, -0.38, 0.25],
    swirl: 0.95,
    twinkle: 0.18,
    streak: 0.0,
  },
  marineSnow: {
    colorA: 0x8ef2ee,
    colorB: 0xdaf8ff,
    size: 32,
    opacity: 0.55,
    drift: [0.06, -0.14, 0.08],
    swirl: 0.52,
    twinkle: 0.48,
    streak: 0.0,
  },
  embers: {
    colorA: 0xff621a,
    colorB: 0xffe082,
    size: 38,
    opacity: 0.92,
    drift: [0.22, 1.35, 0.18],
    swirl: 0.90,
    twinkle: 0.62,
    streak: 0.0,
  },
  snow: {
    colorA: 0xeaf4ff,
    colorB: 0xffffff,
    size: 30,
    opacity: 0.72,
    drift: [0.65, -1.15, 0.30],
    swirl: 0.62,
    twinkle: 0.30,
    streak: 0.0,
  },
  rain: {
    colorA: 0xb9d8f2,
    colorB: 0xeaf5ff,
    size: 42,
    opacity: 0.45,
    drift: [0.60, -8.50, 0.20],
    swirl: 0.08,
    twinkle: 0.12,
    streak: 1.0,
  },
};

const MOTE_VERT = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform vec3  uCenter;
  uniform vec3  uBounds;
  uniform vec3  uDrift;
  uniform float uSwirl;
  uniform float uSize;
  uniform float uPixelRatio;

  varying float vPhase;
  varying float vTint;
  varying float vDepthFade;

  void main() {
    // Periodic wrap inside volume bounds around uCenter (zero CPU loop!)
    vec3 p = position + uDrift * uTime * (0.65 + 0.70 * aSeed.x);
    p.x += sin(uTime * (0.55 + aSeed.y * 0.65) + aSeed.z * 6.2831) * uSwirl;
    p.y += cos(uTime * (0.48 + aSeed.x * 0.55) + aSeed.y * 6.2831) * (uSwirl * 0.65);
    p.z += sin(uTime * (0.62 + aSeed.z * 0.50) + aSeed.x * 6.2831) * uSwirl;

    vec3 halfB = max(uBounds * 0.5, vec3(0.5));
    vec3 rel = mod(p - uCenter + halfB, uBounds) - halfB;
    vec3 worldPos = uCenter + rel;

    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    float dist = max(-mvPos.z, 0.35);

    // Gentle fade at volume border & near-camera clip
    vec3 edgeNorm = abs(rel) / halfB;
    float boxFade = 1.0 - smoothstep(0.76, 1.0, max(edgeNorm.x, max(edgeNorm.y, edgeNorm.z)));
    float nearFade = smoothstep(0.45, 2.2, dist);
    float farFade = 1.0 - smoothstep(length(halfB) * 1.1, length(halfB) * 2.1, dist);
    vDepthFade = boxFade * nearFade * farFade;

    vPhase = aSeed.z * 6.2831853 + uTime * (1.2 + aSeed.y * 2.1);
    vTint = aSeed.x;

    float ptSize = uSize * (0.55 + 0.90 * aSeed.y) * uPixelRatio / dist;
    // Slight near-field bokeh swell
    ptSize *= mix(1.55, 1.0, smoothstep(1.2, 5.5, dist));
    gl_PointSize = clamp(ptSize, 1.5, 52.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MOTE_FRAG = /* glsl */ `
  precision highp float;

  uniform vec3  uColorA;
  uniform vec3  uColorB;
  uniform float uOpacity;
  uniform float uTwinkle;
  uniform float uStreak;

  varying float vPhase;
  varying float vTint;
  varying float vDepthFade;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float alpha;
    if (uStreak > 0.5) {
      // Crisp slanted raindrop streak
      float sx = abs(p.x + p.y * 0.14);
      float sy = abs(p.y);
      alpha = exp(-sx * sx * 48.0) * (1.0 - smoothstep(0.55, 1.0, sy));
    } else {
      // Creamy photographic circular bokeh disc with soft core + subtle rim
      float r = length(p);
      if (r > 1.0) discard;
      float disc = smoothstep(1.0, 0.42, r);
      float core = exp(-r * r * 3.8);
      alpha = mix(disc * 0.72, core, 0.45);
    }

    float pulse = mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * sin(vPhase)), uTwinkle);
    vec3 col = mix(uColorA, uColorB, vTint);
    float a = alpha * pulse * vDepthFade * uOpacity;
    if (a < 0.004) discard;
    vec3 safeCol = clamp(max(col * a * 1.45, vec3(0.0)), vec3(0.0), vec3(6.0));
    gl_FragColor = vec4(safeCol, clamp(a, 0.0, 1.0));
  }
`;

/**
 * Creates a GPU-animated soft-bokeh particle field (dust, fireflies, petals, embers, marine snow, snow, rain).
 */
export function createAtmosphereMotes(opts = {}) {
  const presetKey = opts.preset && MOTE_PRESETS[opts.preset] ? opts.preset : 'dust';
  const preset = { ...MOTE_PRESETS[presetKey] };

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
  const count = Math.max(16, Math.floor((opts.count ?? 420) * (isMobile ? 0.62 : 1.0)));
  const center = toVec3(opts.center, [0, 4, 0]);
  const bounds = toVec3(opts.bounds, [28, 14, 28]);

  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  let s = (opts.seed ?? 1337) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = center.x + (rand() - 0.5) * bounds.x;
    positions[i * 3 + 1] = center.y + (rand() - 0.5) * bounds.y;
    positions[i * 3 + 2] = center.z + (rand() - 0.5) * bounds.z;
    seeds[i * 3 + 0] = rand();
    seeds[i * 3 + 1] = rand();
    seeds[i * 3 + 2] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime:       { value: 0.0 },
      uCenter:     { value: center.clone() },
      uBounds:     { value: bounds.clone() },
      uDrift:      { value: toVec3(opts.drift ?? preset.drift, [0.1, 0.1, 0.1]) },
      uSwirl:      { value: opts.swirl ?? preset.swirl },
      uSize:       { value: opts.size ?? preset.size },
      uPixelRatio: { value: dpr },
      uColorA:     { value: new THREE.Color(opts.colorA ?? preset.colorA) },
      uColorB:     { value: new THREE.Color(opts.colorB ?? preset.colorB) },
      uOpacity:    { value: opts.opacity ?? preset.opacity },
      uTwinkle:    { value: opts.twinkle ?? preset.twinkle },
      uStreak:     { value: opts.streak ?? preset.streak },
    },
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.name = opts.name ?? `AfterlightMotes_${presetKey}`;
  points.frustumCulled = false;
  points.renderOrder = opts.renderOrder ?? 7;
  points.userData.skipWireframe = true;

  let elapsed = 0.0;

  function update(dt = 0.016, elapsedSec = null, followCenter = null) {
    elapsed = elapsedSec !== null ? elapsedSec : elapsed + Math.min(0.1, Math.max(0, dt));
    mat.uniforms.uTime.value = elapsed;
    if (followCenter) {
      if (followCenter.isVector3) mat.uniforms.uCenter.value.copy(followCenter);
      else if (Array.isArray(followCenter)) mat.uniforms.uCenter.value.set(followCenter[0], followCenter[1], followCenter[2]);
    }
  }

  function setPreset(name, overrides = {}) {
    const p = MOTE_PRESETS[name];
    if (!p) return false;
    const m = { ...p, ...overrides };
    mat.uniforms.uColorA.value.set(m.colorA);
    mat.uniforms.uColorB.value.set(m.colorB);
    mat.uniforms.uSize.value = m.size;
    mat.uniforms.uOpacity.value = m.opacity;
    mat.uniforms.uDrift.value.copy(toVec3(m.drift, [0.1, 0.1, 0.1]));
    mat.uniforms.uSwirl.value = m.swirl;
    mat.uniforms.uTwinkle.value = m.twinkle;
    mat.uniforms.uStreak.value = m.streak;
    return true;
  }

  function setOpacity(v) {
    mat.uniforms.uOpacity.value = Math.max(0, Number(v) || 0);
  }

  function setVisible(vis) {
    points.visible = Boolean(vis);
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return {
    points,
    material: mat,
    update,
    setPreset,
    setOpacity,
    setVisible,
    dispose,
  };
}

// ============================================================================
// 3. Rayleigh/Mie Atmospheric Scattering & Volumetric Cloud-Wisp Sky Dome
// ============================================================================

export const AERIAL_SKY_PRESETS = {
  goldenDusk: {
    zenith: 0x0f1930,
    midSky: 0x2c3b5e,
    horizon: 0xd97338,
    ground: 0x0b0c10,
    sunColor: 0xffd28a,
    sunDir: [0.52, 0.18, -0.83],
    cloudDensity: 0.54,
    cloudWarmth: 0.85,
    starStrength: 0.16,
    fogColor: 0x2a242b,
  },
  blueHour: {
    zenith: 0x070d1c,
    midSky: 0x162744,
    horizon: 0x3b587d,
    ground: 0x060910,
    sunColor: 0xffb36c,
    sunDir: [-0.45, 0.08, -0.89],
    cloudDensity: 0.45,
    cloudWarmth: 0.45,
    starStrength: 0.55,
    fogColor: 0x142034,
  },
  moonlit: {
    zenith: 0x050914,
    midSky: 0x111f38,
    horizon: 0x2a4162,
    ground: 0x05070c,
    sunColor: 0xcbe3ff,
    sunDir: [0.34, 0.36, -0.87],
    cloudDensity: 0.42,
    cloudWarmth: 0.18,
    starStrength: 0.82,
    fogColor: 0x121d2e,
  },
  stormBreak: {
    zenith: 0x0a1019,
    midSky: 0x1e2c3a,
    horizon: 0x5d696e,
    ground: 0x070a0f,
    sunColor: 0xffd89c,
    sunDir: [0.40, 0.24, -0.88],
    cloudDensity: 0.78,
    cloudWarmth: 0.62,
    starStrength: 0.0,
    fogColor: 0x1d2732,
  },
  alpenglow: {
    zenith: 0x152748,
    midSky: 0x4b5c84,
    horizon: 0xf09d78,
    ground: 0x19202e,
    sunColor: 0xffe0b2,
    sunDir: [0.62, 0.15, -0.77],
    cloudDensity: 0.48,
    cloudWarmth: 0.90,
    starStrength: 0.08,
    fogColor: 0x4b5670,
  },
  volcanicAsh: {
    zenith: 0x0d090a,
    midSky: 0x291614,
    horizon: 0x993518,
    ground: 0x0a0504,
    sunColor: 0xff7b36,
    sunDir: [0.28, 0.14, -0.95],
    cloudDensity: 0.72,
    cloudWarmth: 0.95,
    starStrength: 0.0,
    fogColor: 0x2a140f,
  },
  abyssalDepth: {
    zenith: 0x02121b,
    midSky: 0x042533,
    horizon: 0x083e4d,
    ground: 0x01090d,
    sunColor: 0x70f0e8,
    sunDir: [0.15, 0.92, -0.35],
    cloudDensity: 0.30,
    cloudWarmth: 0.10,
    starStrength: 0.0,
    fogColor: 0x031a24,
  },
};

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  precision highp float;

  uniform vec3  uZenith;
  uniform vec3  uMidSky;
  uniform vec3  uHorizon;
  uniform vec3  uGround;
  uniform vec3  uSunColor;
  uniform vec3  uSunDir;
  uniform float uCloudDensity;
  uniform float uCloudWarmth;
  uniform float uStarStrength;
  uniform float uTime;

  varying vec3 vDir;

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbmClouds(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = m * p * 2.08 + vec2(7.3, -11.4);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 sDir = normalize(uSunDir);

    // 1. Rayleigh atmospheric vertical gradient
    float h = clamp(d.y, 0.0, 1.0);
    vec3 sky = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, h));
    sky = mix(sky, uZenith, smoothstep(0.22, 0.88, h));

    // 2. Mie solar / lunar forward-scatter horizon aureole + disc
    float sunDot = max(dot(d, sDir), 0.0);
    float horizonGlow = exp(-abs(d.y) * 5.2) * pow(sunDot, 2.4);
    float mieHalo = pow(sunDot, 18.0) * 0.58 + pow(sunDot, 220.0) * 2.6;
    sky += uSunColor * (horizonGlow * 0.62 + mieHalo);

    // 3. Layered backlit cumulus / cirrus cloud deck with multi-lobe Henyey-Greenstein silver linings (zero grid tiling!)
    if (uCloudDensity > 0.01 && d.y > 0.01) {
      vec2 baseUv = d.xz / (d.y + 0.24) * 1.05;
      // Domain warp prevents any axis-aligned horizon repetition
      vec2 warp = vec2(
        fbmClouds(baseUv * 0.65 + vec2(3.1, -5.4)),
        fbmClouds(baseUv * 0.65 + vec2(-8.2, 4.7))
      );
      vec2 cloudUv = baseUv + (warp - 0.5) * 0.72;
      float c1 = fbmClouds(cloudUv + vec2(uTime * 0.012, -uTime * 0.006));
      float c2 = fbmClouds(cloudUv * 2.25 - vec2(uTime * 0.018, uTime * 0.008));
      float density = smoothstep(0.56 - uCloudDensity * 0.34, 0.88, c1 * 0.70 + c2 * 0.36);
      float cloudFade = smoothstep(0.01, 0.16, d.y) * (1.0 - smoothstep(0.76, 1.0, d.y) * 0.22);

      // Dual-lobe HG forward-scattering silver lining + beer-powder sunlit crest contrast
      float gFwd = 0.76;
      float hgFwd = (1.0 - gFwd * gFwd) / max(4.0 * 3.14159 * pow(max(1.0 + gFwd * gFwd - 2.0 * gFwd * sunDot, 0.06), 1.5), 1e-4);
      float gBack = -0.25;
      float hgBack = (1.0 - gBack * gBack) / max(4.0 * 3.14159 * pow(max(1.0 + gBack * gBack - 2.0 * gBack * sunDot, 0.08), 1.5), 1e-4);
      float hgDual = clamp(mix(hgBack, hgFwd, 0.76), 0.05, 3.2);
      float powder = 1.0 - exp(-density * 2.8);
      float silverLining = hgDual * (1.0 - density * 0.58) * (0.45 + 0.55 * powder);

      vec3 shadowBase = mix(uZenith * 0.75, uMidSky * 0.68, clamp(d.y * 1.4, 0.0, 1.0));
      vec3 sunlitCrest = mix(uMidSky * 0.92, uHorizon * 1.15, uCloudWarmth) + uSunColor * (silverLining * 0.72 + 0.32 * c2 * uCloudWarmth);
      vec3 cloudLit = mix(shadowBase, sunlitCrest, clamp(0.28 + 0.72 * c2 + silverLining * 0.35, 0.0, 1.0));
      sky = mix(sky, cloudLit, clamp(density * cloudFade * uCloudDensity * 1.18, 0.0, 0.90));
    }

    // 4. Crisp night starfield near zenith
    if (uStarStrength > 0.01 && d.y > 0.08) {
      vec2 starUv = floor(vec2(atan(d.x, d.z) * 115.0, asin(clamp(d.y, -1.0, 1.0)) * 115.0));
      float st = hash21(starUv);
      float star = smoothstep(0.9965, 0.9998, st) * smoothstep(0.12, 0.55, d.y);
      sky += vec3(0.88, 0.93, 1.0) * star * uStarStrength * 1.65;
    }

    // Smooth ground blend below horizon
    vec3 finalCol = mix(uGround, sky, smoothstep(-0.08, 0.04, d.y));
    gl_FragColor = vec4(clamp(max(finalCol, vec3(0.0)), vec3(0.0), vec3(12.0)), 1.0);
  }
`;

/**
 * Creates a lightweight Rayleigh+Mie scattering + volumetric cloud-wisp sky dome.
 */
export function createAerialHazeDome(opts = {}) {
  const presetKey = opts.preset && AERIAL_SKY_PRESETS[opts.preset] ? opts.preset : 'goldenDusk';
  const preset = { ...AERIAL_SKY_PRESETS[presetKey] };

  const geo = new THREE.SphereGeometry(opts.radius ?? 260, 40, 24);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith:       { value: new THREE.Color(opts.zenith ?? preset.zenith) },
      uMidSky:       { value: new THREE.Color(opts.midSky ?? preset.midSky) },
      uHorizon:      { value: new THREE.Color(opts.horizon ?? preset.horizon) },
      uGround:       { value: new THREE.Color(opts.ground ?? preset.ground) },
      uSunColor:     { value: new THREE.Color(opts.sunColor ?? preset.sunColor) },
      uSunDir:       { value: toVec3(opts.sunDir ?? preset.sunDir, [0.5, 0.2, -0.8]).normalize() },
      uCloudDensity: { value: opts.cloudDensity ?? preset.cloudDensity },
      uCloudWarmth:  { value: opts.cloudWarmth ?? preset.cloudWarmth },
      uStarStrength: { value: opts.starStrength ?? preset.starStrength },
      uTime:         { value: 0.0 },
    },
    vertexShader: SKY_DOME_VERT,
    fragmentShader: SKY_DOME_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = opts.name ?? `AfterlightAerialSky_${presetKey}`;
  mesh.renderOrder = -20;
  mesh.userData.skipWireframe = true;

  let currentPreset = preset;
  let elapsed = 0.0;

  function update(dt = 0.016, elapsedSec = null, cameraPos = null) {
    elapsed = elapsedSec !== null ? elapsedSec : elapsed + Math.min(0.1, Math.max(0, dt));
    mat.uniforms.uTime.value = elapsed;
    if (cameraPos && cameraPos.isVector3) {
      mesh.position.copy(cameraPos);
    }
  }

  function setPreset(name, overrides = {}) {
    const p = AERIAL_SKY_PRESETS[name];
    if (!p) return false;
    const m = { ...p, ...overrides };
    currentPreset = m;
    mat.uniforms.uZenith.value.set(m.zenith);
    mat.uniforms.uMidSky.value.set(m.midSky);
    mat.uniforms.uHorizon.value.set(m.horizon);
    mat.uniforms.uGround.value.set(m.ground);
    mat.uniforms.uSunColor.value.set(m.sunColor);
    mat.uniforms.uSunDir.value.copy(toVec3(m.sunDir, [0.5, 0.2, -0.8]).normalize());
    mat.uniforms.uCloudDensity.value = m.cloudDensity;
    mat.uniforms.uCloudWarmth.value = m.cloudWarmth;
    mat.uniforms.uStarStrength.value = m.starStrength;
    return true;
  }

  function getFogColor() {
    return new THREE.Color(currentPreset.fogColor ?? currentPreset.horizon);
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return {
    mesh,
    material: mat,
    update,
    setPreset,
    getFogColor,
    dispose,
  };
}
