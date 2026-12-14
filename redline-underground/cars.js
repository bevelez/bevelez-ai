// REDLINE UNDERGROUND — Cassette No. 17
// Sculpted Blender 4.5 Sub-D Widebody JDM Tuner Coupes (`jdm_tuner_coupe.glb` — 19.3K tris,
// forward -Z, base Y=0, articulating Wheel_FL/FR/RL/RR pivots, pearlescent clearcoat PBR,
// carbon aero, tinted glass, HID projectors, brake-reactive LED taillights, animated N2O
// Mach-diamond exhaust plasma flames, subtle neon underglow) + wet drift smoke & sparks VFX.

import * as THREE from 'three';
import { GLSL_REDLINE_SH_MODULAR } from './gi-runtime.js';

// Injects real-time C++ 3-Bounce 3D L1 SH Probe sampling (diffuse + clearcoat mirror reflection)
// into Three.js MeshPhysicalMaterial / MeshStandardMaterial for JDM tuners & street traffic.
function createCarGIFrame() {
  return {
    uCarPos:        { value: new THREE.Vector3() },
    uCarTrackRight: { value: new THREE.Vector3(1, 0, 0) },
    uCarTrackUp:    { value: new THREE.Vector3(0, 1, 0) },
    uCarTrackTan:   { value: new THREE.Vector3(0, 0, -1) },
    uCarDist:       { value: 0.0 },
    uCarLat:        { value: 0.0 },
    uCarTunnel:     { value: 0.0 },
  };
}

function attachRedlineSHProbes(mat, giRuntime, carFrame, strength = 1.0) {
  if (!giRuntime || !giRuntime.uniforms) return;
  const giU = giRuntime.uniforms;
  const strUniform = { value: strength };
  mat.customProgramCacheKey = () => 'redline_car_sh_gi_v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGiSh0         = giU.uGiSh0;
    shader.uniforms.uGiShX         = giU.uGiShX;
    shader.uniforms.uGiShY         = giU.uGiShY;
    shader.uniforms.uGiShZ         = giU.uGiShZ;
    shader.uniforms.uGiProbeMin    = giU.uGiProbeMin;
    shader.uniforms.uGiProbeMax    = giU.uGiProbeMax;
    shader.uniforms.uGiIntensity   = giU.uGiIntensity;
    shader.uniforms.uCarPos        = carFrame.uCarPos;
    shader.uniforms.uCarTrackRight = carFrame.uCarTrackRight;
    shader.uniforms.uCarTrackUp    = carFrame.uCarTrackUp;
    shader.uniforms.uCarTrackTan   = carFrame.uCarTrackTan;
    shader.uniforms.uCarDist       = carFrame.uCarDist;
    shader.uniforms.uCarLat        = carFrame.uCarLat;
    shader.uniforms.uCarTunnel     = carFrame.uCarTunnel;
    shader.uniforms.uCarGiStrength = strUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRlWorldPos;
        varying vec3 vRlWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 rlWp = modelMatrix * vec4( transformed, 1.0 );
        vRlWorldPos = rlWp.xyz;
        vRlWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRlWorldPos;
        varying vec3 vRlWorldNormal;
        uniform vec3 uCarPos;
        uniform vec3 uCarTrackRight;
        uniform vec3 uCarTrackUp;
        uniform vec3 uCarTrackTan;
        uniform float uCarDist;
        uniform float uCarLat;
        uniform float uCarTunnel;
        uniform float uCarGiStrength;
        ${GLSL_REDLINE_SH_MODULAR}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec3 rlRel = vRlWorldPos - uCarPos;
          float rlLat = uCarLat + dot(rlRel, uCarTrackRight);
          float rlH   = clamp(dot(rlRel, uCarTrackUp), 0.18, 3.0);
          float rlS   = uCarDist + dot(rlRel, uCarTrackTan);
          vec3 rlN    = normalize(vRlWorldNormal);
          vec3 rlCanonN = normalize(vec3(
            dot(rlN, uCarTrackRight),
            dot(rlN, uCarTrackUp),
            dot(rlN, uCarTrackTan)
          ));
          vec3 rlIrr = sampleRedlineSH(rlLat, rlH, rlS, uCarTunnel, rlCanonN) * uCarGiStrength;
          reflectedLight.indirectDiffuse += (diffuseColor.rgb * (1.0 - metalnessFactor * 0.68) / 3.14159265) * rlIrr * 0.30;

          vec3 rlV = normalize(cameraPosition - vRlWorldPos);
          vec3 rlReflW = reflect(-rlV, rlN);
          vec3 rlReflCanon = normalize(vec3(
            dot(rlReflW, uCarTrackRight),
            dot(rlReflW, uCarTrackUp),
            dot(rlReflW, uCarTrackTan)
          ));
          vec3 rlReflIrr = sampleRedlineSH(rlLat, rlH + 0.35, rlS, uCarTunnel, rlReflCanon) * uCarGiStrength;
          float rlFres = pow(clamp(1.0 - clamp(dot(rlN, rlV), 0.0, 1.0), 0.0001, 1.0), 3.0);
          vec3 rlSpecTint = mix(vec3(0.08), diffuseColor.rgb * 0.78 + vec3(0.24), metalnessFactor);
          // Crisp nocturnal clearcoat rim highlight so widebody fenders read sharply against wet obsidian tarmac!
          vec3 rlMoonRim = vec3(0.14, 0.22, 0.34) * pow(clamp(1.0 - clamp(dot(rlN, rlV), 0.0, 1.0), 0.0001, 1.0), 3.6) * smoothstep(-0.2, 0.65, rlN.y);
          reflectedLight.indirectSpecular += rlSpecTint * rlReflIrr * (0.032 + 0.145 * rlFres) * (1.0 - roughnessFactor * 0.56)
            + rlMoonRim * (1.0 - roughnessFactor * 0.45);
        }`
      );
  };
}

export const UNDERGLOW_PRESETS = [
  { name: 'SAPPHIRE', hex: '#28b8ff', color: new THREE.Color(0.06, 0.54, 0.96), intensity: 0.42 },
  { name: 'CRIMSON',  hex: '#ff2848', color: new THREE.Color(0.96, 0.10, 0.22), intensity: 0.42 },
  { name: 'AMBER',    hex: '#ff8e1c', color: new THREE.Color(0.98, 0.46, 0.10), intensity: 0.42 },
  { name: 'VIOLET',   hex: '#7c4dff', color: new THREE.Color(0.44, 0.24, 0.98), intensity: 0.42 },
  { name: 'ICE',      hex: '#c8e6ff', color: new THREE.Color(0.68, 0.82, 0.98), intensity: 0.38 },
  { name: 'OFF',      hex: '#3b4658', color: new THREE.Color(0.0,  0.0,  0.0),  intensity: 0.0  }
];

export const RACER_SPECS = [
  {
    id: 'player',
    modelKey: 'tiara',
    name: 'YOU // TIARA GT \'83',
    paintColor: 0x061f3d,     // Deep Midnight Bayside Metallic Sapphire (mirrors neon kanban streaks!)
    metalness: 0.94,
    roughness: 0.08,
    iridescence: 0.48,
    iridescenceIOR: 1.38,
    iridescenceRange: [190, 420],
    accentColor: 0x32b8ff,
    caliperColor: 0x24c6ff,
    rimColor: 0xe6effa,
    underglowIdx: 0,
    isPlayer: true
  },
  {
    id: 'rival-1',
    modelKey: 'rx7',
    name: 'KAZE // RX-7 FD',
    paintColor: 0xa41224,     // Deep Candy Wine-Crimson Metallic Clearcoat
    metalness: 0.86,
    roughness: 0.12,
    iridescence: 0.24,
    iridescenceIOR: 1.32,
    iridescenceRange: [140, 310],
    accentColor: 0xff3b5c,
    caliperColor: 0xffc024,
    rimColor: 0xdcc694,       // Forged bronze-gold rims
    underglowIdx: 1,
    isPlayer: false
  },
  {
    id: 'rival-2',
    modelKey: 'porsche',
    name: 'BLACKBIRD // 930 TURBO',
    paintColor: 0x1a2334,     // Wangan Midnight Blackbird Obsidian-Steel Metallic Clearcoat
    metalness: 0.88,
    roughness: 0.10,
    iridescence: 0.30,
    iridescenceIOR: 1.35,
    iridescenceRange: [180, 380],
    accentColor: 0x70b8ff,
    caliperColor: 0xe81e36,
    rimColor: 0xe4ecf8,       // Polished Fuchs alloy lips
    underglowIdx: 4,
    isPlayer: false
  },
  {
    id: 'rival-3',
    modelKey: 'tiara',
    name: 'YUKI // TIARA SILVER',
    paintColor: 0xc8d4e4,     // Liquid Titanium-Silver Clearcoat
    metalness: 0.82,
    roughness: 0.12,
    iridescence: 0.36,
    iridescenceIOR: 1.35,
    iridescenceRange: [180, 380],
    accentColor: 0x38c0ff,
    caliperColor: 0xe81e36,
    rimColor: 0x222834,       // Forged dark gunmetal rims
    underglowIdx: 2,
    isPlayer: false
  }
];

// Vertex-verified orientation, grounding & wheel-node calibration for all 3 CC BY 4.0 Sketchfab GLBs
// Guarantees: strict forward = -Z, right = +X, up = +Y, tire bottoms flush on y = 0.000, realistic scale (~4.34–4.50m).
const SKETCHFAB_CAR_CONFIGS = {
  tiara: {
    promiseKey: 'tiaraPromise',
    centerX: 0.0,
    minY: 0.0506,
    centerZ: 0.0,
    rotY: Math.PI * 0.5,      // Native +X nose -> game -Z forward; native +Z right -> game +X right
    scale: 1.08,              // 4.50m L x 1.875m W x 1.314m H
    wheelRadius: 0.298,
    exhaustXs: [-0.48, 0.48],
    exhaustY: 0.23,
    exhaustZ: 2.12,
    headXs: [-0.56, 0.56],
    headY: 0.59,
    headZ: -2.10,
    rearBumperZ: 2.24,
    rearAxleZ: 1.20,
    rearTrackHalf: 0.70,
    wheels: [
      { name: 'TiaraGT83_WheelTuner_FL', front: true,  caliper: 'TiaraGT83_CaliperTuner_FL' },
      { name: 'TiaraGT83_WheelTuner_FR', front: true,  caliper: 'TiaraGT83_CaliperTuner_FR' },
      { name: 'TiaraGT83_WheelTuner_RL', front: false, caliper: 'TiaraGT83_CaliperTuner_RL' },
      { name: 'TiaraGT83_WheelTuner_RR', front: false, caliper: 'TiaraGT83_CaliperTuner_RR' }
    ]
  },
  rx7: {
    promiseKey: 'rx7Promise',
    centerX: 1.6227,
    minY: -1.1597,
    centerZ: 0.8377,
    rotY: Math.PI,            // Native +Z nose -> game -Z forward
    scale: 1.5315,            // 4.42m L x 1.91m W x 1.307m H
    wheelRadius: 0.336,
    exhaustXs: [-0.50, 0.50],
    exhaustY: 0.27,
    exhaustZ: 2.12,
    headXs: [-0.62, 0.62],
    headY: 0.56,
    headZ: -2.02,
    rearBumperZ: 2.21,
    rearAxleZ: 1.17,
    rearTrackHalf: 0.75,
    wheels: [
      { name: 'Circle.008_5', front: true },
      { name: 'Circle.009_6', front: true },
      { name: 'Circle.010_7', front: false },
      { name: 'Circle.011_8', front: false }
    ]
  },
  porsche: {
    promiseKey: 'porschePromise',
    centerX: -1.0930,
    minY: -1.5667,
    centerZ: 0.1152,
    rotY: Math.PI,            // Native +Z nose -> game -Z forward
    scale: 1.2783,            // 4.34m L x 1.785m W x 1.296m H
    wheelRadius: 0.3215,
    exhaustXs: [-0.44, 0.44],
    exhaustY: 0.25,
    exhaustZ: 2.12,
    headXs: [-0.60, 0.60],
    headY: 0.62,
    headZ: -1.96,
    rearBumperZ: 2.17,
    rearAxleZ: 1.07,
    rearTrackHalf: 0.72,
    wheels: [
      { name: 'Circle.002_12', front: true },
      { name: 'Circle.001_16', front: true },
      { name: 'Circle.004_14', front: false },
      { name: 'Circle.003_13', front: false }
    ]
  }
};

// Shared procedural twill carbon-fiber weave texture (generated once)
let _carbonTex = null;
function getCarbonTexture() {
  if (_carbonTex) return _carbonTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = diag ? '#252c3b' : '#10131a';
      ctx.fillRect(x, y, 7, 4);
      ctx.fillStyle = diag ? '#171d28' : '#2a3244';
      ctx.fillRect(x, y + 4, 7, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  _carbonTex = tex;
  return tex;
}

// Soft radial wet-road bounce decal helper (Meridian Drive tri-color optical standard!)
function createRoadBounceDecal(r, g, b, innerA, midA, opacity = 1.0) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
  gr.addColorStop(0.0, `rgba(${r},${g},${b},${innerA})`);
  gr.addColorStop(0.42, `rgba(${r},${g},${b},${midA})`);
  gr.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity
  });
}

// Soft exhaust-tip plasma flare sprite helper
function createSoftFlareSprite(r, g, b, opacity = 0.82) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  gr.addColorStop(0.0, `rgba(240,250,255,${opacity})`);
  gr.addColorStop(0.32, `rgba(${r},${g},${b},${opacity * 0.65})`);
  gr.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
}

// Volumetric White Xenon Headlight Beam Cone Shader (feathered Fresnel + fine rain mist shimmer, zero hard edges!)
function createHeadlightBeamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.28 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;

      float h21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float n2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
          mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // vUv.y = 1 at headlight lens apex, 0 at far spread end
        float fromLens = 1.0 - clamp(vUv.y, 0.0, 1.0);
        float lenFade = smoothstep(0.0, 0.07, fromLens) * pow(max(1.0 - fromLens, 0.0001), 1.85);
        float fres = pow(max(abs(dot(normalize(vNormal), normalize(vView))), 0.0001), 1.55);
        float rainHaze = 0.82 + 0.18 * n2(vec2(vUv.x * 14.0, fromLens * 7.0 - uTime * 3.8));
        vec3 col = mix(vec3(0.95, 0.98, 1.08), vec3(0.68, 0.84, 1.05), fromLens);
        float a = lenFade * fres * rainHaze * uOpacity;
        if (a < 0.002) discard;
        gl_FragColor = vec4(col, a);
      }
    `
  });
}

// Dual-Layer Coaxial Meridian-Drive N2O Exhaust Plume Shaders (electric-blue/violet outer sheath + ice-white Mach-diamond core!)
function createFlameOuterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uBackfire: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uBackfire;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;

      void main() {
        // vUv.y = 0 at exhaust tip, 1 at trailing plasma cone point
        float along = clamp(vUv.y, 0.0, 1.0);
        float pulse = 0.84 + 0.16 * sin(uTime * 54.0 - along * 16.0) * cos(uTime * 33.0 + along * 10.0);
        // Smooth organic taper to exact 0.0 well before both UV edges (ZERO hard rectangular quad border!)
        float lenFade = smoothstep(0.0, 0.18, along) * smoothstep(1.0, 0.56, along) * pow(max(1.0 - along, 0.0001), 1.65);
        float fres = pow(max(abs(dot(normalize(vNormal), normalize(vView))), 0.0001), 1.45);

        // Sleek Meridian-Drive electric-cyan -> cobalt-sapphire -> deep electric-blue/violet N2O sheath!
        vec3 n2oSheath = mix(
          vec3(0.45, 0.94, 1.48),
          mix(vec3(0.14, 0.56, 1.44), vec3(0.28, 0.24, 1.32), smoothstep(0.45, 0.95, along)),
          smoothstep(0.06, 0.54, along)
        );
        vec3 popSheath = mix(vec3(1.38, 0.88, 0.28), vec3(1.26, 0.26, 0.12), smoothstep(0.10, 0.72, along));
        float mixPop = clamp(uBackfire / max(uIntensity + uBackfire, 0.001), 0.0, 1.0);
        vec3 col = mix(n2oSheath, popSheath, mixPop * 0.72);

        float total = clamp(uIntensity + uBackfire * 1.05, 0.0, 1.15);
        float alpha = lenFade * fres * pulse * total * 0.86;
        if (alpha < 0.006) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

function createFlameCoreMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uBackfire: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uBackfire;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;

      void main() {
        float along = clamp(vUv.y, 0.0, 1.0);
        float diamonds = 0.76 + 0.24 * sin(along * 28.0 - uTime * 68.0);
        float lenFade = smoothstep(0.0, 0.14, along) * smoothstep(1.0, 0.52, along) * pow(max(1.0 - along, 0.0001), 1.95);
        float fres = pow(max(abs(dot(normalize(vNormal), normalize(vView))), 0.0001), 1.25);

        vec3 n2oCore = mix(vec3(1.32, 1.44, 1.56), vec3(0.36, 0.82, 1.48), smoothstep(0.08, 0.74, along)) * diamonds;
        vec3 popCore = mix(vec3(1.46, 1.24, 0.68), vec3(1.36, 0.44, 0.14), smoothstep(0.10, 0.75, along)) * diamonds;
        float mixPop = clamp(uBackfire / max(uIntensity + uBackfire, 0.001), 0.0, 1.0);
        vec3 col = mix(n2oCore, popCore, mixPop * 0.72);

        float total = clamp(uIntensity + uBackfire * 1.1, 0.0, 1.15);
        float alpha = lenFade * fres * total * 0.90;
        if (alpha < 0.006) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// Procedural metallic flake + fine raindrop bead clearcoat normal map for wet JDM paint
let _rainFlakeNormTex = null;
function getRainFlakeNormalTexture() {
  if (_rainFlakeNormTex) return _rainFlakeNormTex;
  const sz = 128;
  const data = new Uint8Array(sz * sz * 4);
  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      // Fine metallic flake micro-sparkle
      const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const h2 = Math.sin(x * 39.346 + y * 11.135) * 24634.6345;
      let nx = ((h1 - Math.floor(h1)) - 0.5) * 0.24;
      let ny = ((h2 - Math.floor(h2)) - 0.5) * 0.24;
      // Add subtle beaded rain droplets on a 16px jittered grid
      const cx = Math.floor(x / 16);
      const cy = Math.floor(y / 16);
      const rDrop = Math.sin(cx * 91.7 + cy * 37.3) * 43758.5453;
      const fracR = rDrop - Math.floor(rDrop);
      if (fracR > 0.48) {
        const dx = ((x % 16) - (5.0 + (fracR * 6.0))) / 4.2;
        const dy = ((y % 16) - (5.0 + ((fracR * 13.7) % 1) * 6.0)) / 4.2;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.0) {
          const dome = Math.sqrt(Math.max(0.0, 1.0 - d2));
          nx += dx * dome * 0.85;
          ny += dy * dome * 0.85;
        }
      }
      const len = Math.hypot(nx, ny, 1.0);
      const o = (y * sz + x) * 4;
      data[o + 0] = Math.min(255, Math.max(0, Math.round(((nx / len) * 0.5 + 0.5) * 255)));
      data[o + 1] = Math.min(255, Math.max(0, Math.round(((ny / len) * 0.5 + 0.5) * 255)));
      data[o + 2] = Math.min(255, Math.max(0, Math.round(((1.0 / len) * 0.5 + 0.5) * 255)));
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, sz, sz, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.needsUpdate = true;
  _rainFlakeNormTex = tex;
  return tex;
}

// Build complete PBR material set for a cloned Blender 4.5 `jdm_tuner_coupe.glb`
function createCoupeMaterialSet(spec, giRuntime, carGIFrame, isTraffic = false) {
  const carbonTex = getCarbonTexture();
  const rainFlakeNorm = getRainFlakeNormalTexture();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.paintColor,
    metalness: spec.metalness ?? (isTraffic ? 0.78 : 0.94),
    roughness: spec.roughness ?? (isTraffic ? 0.18 : 0.08),
    clearcoat: 1.0,
    clearcoatRoughness: isTraffic ? 0.05 : 0.016,
    clearcoatNormalMap: isTraffic ? null : rainFlakeNorm,
    clearcoatNormalScale: new THREE.Vector2(0.11, 0.11),
    iridescence: spec.iridescence ?? 0.0,
    iridescenceIOR: spec.iridescenceIOR ?? 1.38,
    iridescenceThicknessRange: spec.iridescenceRange ?? [180, 380],
    envMapIntensity: isTraffic ? 1.85 : 3.65
  });
  attachRedlineSHProbes(paintMat, giRuntime, carGIFrame, isTraffic ? 0.80 : 1.0);

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x222836,
    map: carbonTex,
    roughness: 0.28,
    metalness: 0.34,
    clearcoat: 0.92,
    clearcoatRoughness: 0.10,
    envMapIntensity: 1.35
  });
  attachRedlineSHProbes(carbonMat, giRuntime, carGIFrame, 0.85);

  // Tinted glossy automotive glass (translucent so HID headlights shine right through front covers
  // and the sculpted interior cabin reads cleanly with crisp neon/sky specular reflections!)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060b16,
    roughness: 0.04,
    metalness: 0.10,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    envMapIntensity: 2.15
  });
  attachRedlineSHProbes(glassMat, giRuntime, carGIFrame, 0.75);

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x0c0f16,
    roughness: 0.82,
    metalness: 0.14
  });

  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x10141c,
    roughness: 0.46,
    metalness: 0.42,
    envMapIntensity: 0.95
  });

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: spec.rimColor ?? 0xd8e2ee,
    roughness: 0.14,
    metalness: 0.94,
    clearcoat: 0.55,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.65
  });
  attachRedlineSHProbes(rimMat, giRuntime, carGIFrame, 0.85);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x13161c,
    roughness: 0.84,
    metalness: 0.04
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: spec.caliperColor ?? 0xcc2028,
    roughness: 0.26,
    metalness: 0.62
  });

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0x9ab0cc,
    roughness: 0.18,
    metalness: 0.94,
    envMapIntensity: 1.55
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x8e99aa,
    roughness: 0.30,
    metalness: 0.88,
    emissive: new THREE.Color(0x000000),
    envMapIntensity: 1.25
  });

  // Calibrated HDR emitter colors (strictly crisp above 1.15 bloom threshold, zero washout!)
  const headLightMat = new THREE.MeshBasicMaterial({
    color: isTraffic
      ? new THREE.Color(1.24, 1.08, 0.78) // Warm halogen civilian beam
      : new THREE.Color(1.36, 1.48, 1.68) // Crisp HID xenon projector beam
  });

  const tailLightMat = new THREE.MeshBasicMaterial({
    color: isTraffic
      ? new THREE.Color(1.22, 0.08, 0.10)
      : new THREE.Color(1.34, 0.07, 0.11)
  });

  return {
    car_paint: paintMat,
    car_carbon: carbonMat,
    car_glass: glassMat,
    car_interior: interiorMat,
    car_trim_dark: trimDarkMat,
    wheel_rim: rimMat,
    tire_rubber: tireMat,
    brake_caliper: caliperMat,
    headlight_glow: headLightMat,
    taillight_glow: tailLightMat,
    exhaust_metal: exhaustMat,
    _rotorMat: rotorMat,
    _tailMat: tailLightMat
  };
}

// Clones the loaded Blender 4.5 `jdm_tuner_coupe.glb`, rebinds materials, and extracts
// Wheel_FL/FR/RL/RR into independent ground-planted pivots so steering (Y) & spinning (X)
// operate cleanly without Euler coupling while the body rolls/pitches on `chassis`.
function mountSculptedCoupeGLB(gltf, root, chassis, mats) {
  const clone = gltf.scene.clone(true);
  clone.updateMatrixWorld(true);

  const wheelNames = [
    { name: 'Wheel_FL', front: true },
    { name: 'Wheel_FR', front: true },
    { name: 'Wheel_RL', front: false },
    { name: 'Wheel_RR', front: false }
  ];

  const frontPivots = [];
  const spinWheels = [];
  const wheelSet = new Set();
  const tmpPos = new THREE.Vector3();

  // First extract all 4 wheel nodes into clean root-level pivots at their exact GLB wheel centers
  for (let i = 0; i < wheelNames.length; i++) {
    const info = wheelNames[i];
    const wheelNode = clone.getObjectByName(info.name);
    if (!wheelNode) continue;

    wheelNode.getWorldPosition(tmpPos);
    wheelNode.parent?.remove(wheelNode);

    const pivot = new THREE.Group();
    pivot.name = `${info.name}_Pivot`;
    pivot.position.copy(tmpPos);
    root.add(pivot);

    wheelNode.position.set(0, 0, 0);
    wheelNode.rotation.set(0, 0, 0);
    wheelNode.scale.set(1, 1, 1);
    pivot.add(wheelNode);

    if (info.front) frontPivots.push(pivot);
    spinWheels.push(wheelNode);
    wheelSet.add(wheelNode);

    // Rebind wheel primitive materials (tire_rubber, wheel_rim, brake rotor exhaust_metal)
    wheelNode.traverse((child) => {
      if (!child.isMesh) return;
      const matName = child.material?.name || '';
      if (matName === 'exhaust_metal') {
        child.material = mats._rotorMat;
      } else if (mats[matName]) {
        child.material = mats[matName];
      }
      child.castShadow = false;
      child.receiveShadow = false;
    });
  }

  // Rebind body primitive materials
  clone.traverse((child) => {
    if (!child.isMesh) return;
    const matName = child.material?.name || '';
    if (mats[matName]) {
      child.material = mats[matName];
    }
    if (matName === 'car_glass') {
      child.renderOrder = 2;
    }
    child.castShadow = false;
    child.receiveShadow = false;
  });

  chassis.add(clone);
  return { bodyGroup: clone, frontPivots, spinWheels };
}

// Mounts a CC BY 4.0 Sketchfab vehicle GLB (`tiara_gt_83`, `mazda_rx7_fd`, `porsche_930_turbo`)
// in an isolated identity stage so orientation, grounding (y=0.000), scale, and game-space
// wheel steer/spin pivots are 100% mathematically exact regardless of live track position!
function mountSketchfabCarGLB(gltf, modelKey, spec, root, chassis, mats, giRuntime, carGIFrame) {
  const cfg = SKETCHFAB_CAR_CONFIGS[modelKey];
  const clone = gltf.scene.clone(true);

  // Build normalized car in an isolated identity stage at world origin (0,0,0)
  const stage = new THREE.Group();
  const stageBody = new THREE.Group();
  const stageWheels = new THREE.Group();
  stage.add(stageBody, stageWheels);

  const normRoot = new THREE.Group();
  normRoot.scale.setScalar(cfg.scale);
  normRoot.rotation.y = cfg.rotY;

  const innerOffset = new THREE.Group();
  innerOffset.position.set(-cfg.centerX, -cfg.minY, -cfg.centerZ);
  innerOffset.add(clone);
  normRoot.add(innerOffset);
  stageBody.add(normRoot);
  stage.updateMatrixWorld(true);

  const brakeMats = [];

  // Shared midnight automotive glass & clear headlight lens presets (zero transmission pass -> locked 60 FPS!)
  const darkGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060b16,
    roughness: 0.04,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    envMapIntensity: 2.25
  });
  attachRedlineSHProbes(darkGlassMat, giRuntime, carGIFrame, 0.80);

  const clearLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8ecff,
    roughness: 0.05,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    envMapIntensity: 1.85
  });

  // Upgrade every mesh material per Sketchfab vehicle while preserving native baked textures & UV detail
  clone.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = false;
    child.receiveShadow = false;

    const meshName = child.name || '';
    const parentName = child.parent?.name || '';
    const nodeTag = `${parentName} ${meshName}`;
    const origMat = child.material;
    const matName = origMat?.name || '';

    if (modelKey === 'tiara') {
      if (matName === 'TiaraGT83_Bodymat') {
        child.material = mats.car_paint;
        return;
      }
      if (nodeTag.includes('Brakelights')) {
        const m = origMat.clone();
        m.roughness = 0.06;
        m.metalness = 0.05;
        m.emissive = new THREE.Color(2.45, 0.05, 0.08);
        if (m.map) m.emissiveMap = m.map;
        m.emissiveIntensity = 1.75;
        m.toneMapped = true;
        child.material = m;
        brakeMats.push({
          mat: m,
          base: new THREE.Color(2.45, 0.05, 0.08),
          boost: new THREE.Color(3.65, 0.10, 0.14)
        });
        return;
      }
      if (nodeTag.includes('Headlights') && !nodeTag.includes('Headlight_Glass')) {
        const m = origMat.clone();
        m.roughness = 0.06;
        m.metalness = 0.05;
        m.emissive = new THREE.Color(1.55, 1.72, 1.98);
        if (m.map) m.emissiveMap = m.map;
        m.emissiveIntensity = 1.35;
        child.material = m;
        return;
      }
      if (nodeTag.includes('Headlight_Glass')) {
        child.material = clearLensMat;
        child.renderOrder = 2;
        return;
      }
      if (matName === 'UCB_Lights_and_Glass_Transperent') {
        child.material = darkGlassMat;
        child.renderOrder = 2;
        return;
      }
      if (nodeTag.includes('Blinkers')) {
        const m = origMat.clone();
        m.roughness = 0.12;
        m.emissive = new THREE.Color(0.85, 0.34, 0.04);
        if (m.map) m.emissiveMap = m.map;
        m.emissiveIntensity = 0.85;
        child.material = m;
        return;
      }
      if (nodeTag.includes('Reverselights')) {
        const m = origMat.clone();
        m.roughness = 0.12;
        m.emissive = new THREE.Color(0.35, 0.38, 0.42);
        if (m.map) m.emissiveMap = m.map;
        m.emissiveIntensity = 0.5;
        child.material = m;
        return;
      }
      // Preserve authentic baked textures on UCB_BOTTOM, RB1c_Tire_1k, UCB_Interiors_2, badges & plates!
      const m = origMat.clone();
      if ('transmission' in m) m.transmission = 0;
      if (matName === 'UCB_BOTTOM') {
        m.envMapIntensity = 1.25;
        m.roughness = Math.min(m.roughness ?? 0.55, 0.48);
        attachRedlineSHProbes(m, giRuntime, carGIFrame, 0.72);
      } else if (matName === 'RB1c_Tire_1k') {
        m.envMapIntensity = 1.45;
      } else if (matName === 'Numberplates_Misk_U' || matName === 'Carbadges_misc_U') {
        m.envMapIntensity = 1.1;
        m.depthWrite = false;
        child.renderOrder = 1;
      }
      child.material = m;
      return;
    }

    if (modelKey === 'rx7') {
      if (matName === 'Material.007') {
        child.material = mats.car_paint;
        return;
      }
      if (matName === 'Material.017') {
        const m = new THREE.MeshStandardMaterial({
          color: 0x2a0408,
          roughness: 0.08,
          metalness: 0.05,
          emissive: new THREE.Color(1.65, 0.06, 0.09),
          emissiveIntensity: 1.25
        });
        child.material = m;
        brakeMats.push({
          mat: m,
          base: new THREE.Color(1.65, 0.06, 0.09),
          boost: new THREE.Color(2.70, 0.11, 0.14)
        });
        return;
      }
      if (matName === 'Material.018') {
        const m = new THREE.MeshStandardMaterial({
          color: 0x301004,
          roughness: 0.14,
          metalness: 0.05,
          emissive: new THREE.Color(1.05, 0.36, 0.04),
          emissiveIntensity: 0.95
        });
        child.material = m;
        return;
      }
      if (matName === 'Material.016') {
        // Smoked taillight cover lens (transparent, no transmission pass)
        const m = new THREE.MeshPhysicalMaterial({
          color: 0x1a0306,
          roughness: 0.06,
          metalness: 0.08,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.38,
          depthWrite: false,
          envMapIntensity: 1.9
        });
        child.material = m;
        child.renderOrder = 2;
        return;
      }
      if (matName === 'Material.002' || matName === 'Material.008') {
        // Front headlight projector lenses
        const m = new THREE.MeshStandardMaterial({
          color: 0xdceeff,
          roughness: 0.05,
          metalness: 0.08,
          emissive: new THREE.Color(1.38, 1.52, 1.72),
          emissiveIntensity: 1.15,
          transparent: true,
          opacity: 0.85
        });
        child.material = m;
        return;
      }
      if (matName === 'Material.003') {
        child.material = darkGlassMat;
        child.renderOrder = 2;
        return;
      }
      if (matName === 'Material.014') {
        child.material = mats.wheel_rim;
        return;
      }
      const m = origMat.clone();
      if ('transmission' in m) m.transmission = 0;
      if (matName === 'Material.011') {
        m.roughness = 0.82;
        m.metalness = 0.06;
      } else if (matName === 'Material.009' || matName === 'Material.006') {
        m.roughness = 0.32;
        m.metalness = 0.55;
        m.envMapIntensity = 1.4;
      }
      child.material = m;
      return;
    }

    if (modelKey === 'porsche') {
      if (matName === 'Material.001') {
        child.material = mats.car_paint;
        return;
      }
      if (matName === 'Material.006') {
        // Iconic full-width Porsche 930 Turbo crimson tail reflector bar!
        const m = new THREE.MeshPhysicalMaterial({
          color: 0x66060b,
          roughness: 0.08,
          metalness: 0.06,
          clearcoat: 1.0,
          emissive: new THREE.Color(1.58, 0.05, 0.08),
          emissiveIntensity: 1.18
        });
        child.material = m;
        brakeMats.push({
          mat: m,
          base: new THREE.Color(1.58, 0.05, 0.08),
          boost: new THREE.Color(2.65, 0.10, 0.13)
        });
        return;
      }
      if (matName === 'Material.011') {
        const m = new THREE.MeshStandardMaterial({
          color: 0x3b1804,
          roughness: 0.14,
          emissive: new THREE.Color(0.85, 0.32, 0.03),
          emissiveIntensity: 0.85
        });
        child.material = m;
        return;
      }
      if (matName === 'Material.012') {
        const m = new THREE.MeshStandardMaterial({
          color: 0x8e9aa8,
          roughness: 0.15,
          emissive: new THREE.Color(0.32, 0.36, 0.42),
          emissiveIntensity: 0.55
        });
        child.material = m;
        return;
      }
      if (matName === 'Material.013') {
        // Classic round 911 Turbo headlamps (warm xenon glow)
        const m = new THREE.MeshStandardMaterial({
          color: 0xfff5e2,
          roughness: 0.06,
          metalness: 0.05,
          emissive: new THREE.Color(1.48, 1.42, 1.24),
          emissiveIntensity: 1.18
        });
        child.material = m;
        return;
      }
      if (matName === 'Material.010') {
        const m = new THREE.MeshStandardMaterial({
          color: 0xffa628,
          roughness: 0.10,
          emissive: new THREE.Color(1.02, 0.48, 0.06),
          emissiveIntensity: 0.90
        });
        child.material = m;
        return;
      }
      if (matName === 'Material.014') {
        child.material = darkGlassMat;
        child.renderOrder = 2;
        return;
      }
      if (matName === 'Material.005') {
        child.material = mats.wheel_rim;
        return;
      }
      if (matName === 'Material.008') {
        child.material = mats.tire_rubber;
        return;
      }
      const m = origMat.clone();
      if ('transmission' in m) m.transmission = 0;
      if (matName === 'Material.007') {
        m.roughness = 0.16;
        m.metalness = 0.88;
        m.envMapIntensity = 1.75;
      } else if (matName === 'Material.002') {
        m.color.setHex(0x141820);
        m.roughness = 0.36;
        m.metalness = 0.48;
        m.envMapIntensity = 1.25;
      }
      child.material = m;
    }
  });

  // Extract all 4 wheels into game-space aligned steerPivot -> spinHub groups!
  const frontPivots = [];
  const spinWheels = [];
  const rotorGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.15, 0.42, 0.05),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const rotorHotCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.65, 1.25, 0.24),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const wheelBox = new THREE.Box3();
  const wheelCenter = new THREE.Vector3();
  let measuredRadiusSum = 0;
  let measuredWheelCount = 0;
  let minTireY = Infinity;

  stage.updateMatrixWorld(true);

  for (let i = 0; i < cfg.wheels.length; i++) {
    const info = cfg.wheels[i];
    const wheelNode = clone.getObjectByName(info.name);
    if (!wheelNode) continue;

    wheelBox.setFromObject(wheelNode);
    if (wheelBox.isEmpty()) continue;

    wheelBox.getCenter(wheelCenter);
    const radius = (wheelBox.max.y - wheelBox.min.y) * 0.5;
    if (radius > 0.12 && radius < 0.65) {
      measuredRadiusSum += radius;
      measuredWheelCount++;
    }
    if (wheelBox.min.y < minTireY) minTireY = wheelBox.min.y;

    const steerPivot = new THREE.Group();
    steerPivot.name = `${modelKey}_${info.name}_SteerPivot`;
    steerPivot.position.copy(wheelCenter);
    stageWheels.add(steerPivot);

    const spinHub = new THREE.Group();
    spinHub.name = `${modelKey}_${info.name}_SpinHub`;
    steerPivot.add(spinHub);

    stage.updateMatrixWorld(true);
    spinHub.attach(wheelNode);

    // Attach matching brake caliper to steerPivot (steers with wheel, does NOT spin!)
    if (info.caliper) {
      const calNode = clone.getObjectByName(info.caliper);
      if (calNode) steerPivot.attach(calNode);
    }

    // Dual-layer incandescent glowing ventilated brake rotor discs inside wheel hub (flares cherry-red -> orange-white!)
    const rOuter = (radius || cfg.wheelRadius) * 0.64;
    const rInner = (radius || cfg.wheelRadius) * 0.26;
    const rotorRing = new THREE.Mesh(new THREE.RingGeometry(rInner, rOuter, 24), rotorGlowMat);
    rotorRing.rotation.y = Math.PI * 0.5;
    rotorRing.position.x = wheelCenter.x >= 0 ? -0.012 : 0.012;
    rotorRing.renderOrder = 2;
    steerPivot.add(rotorRing);

    const rotorCore = new THREE.Mesh(new THREE.RingGeometry(rInner * 1.15, rOuter * 0.86, 24), rotorHotCoreMat);
    rotorCore.rotation.y = Math.PI * 0.5;
    rotorCore.position.x = wheelCenter.x >= 0 ? 0.015 : -0.015;
    rotorCore.renderOrder = 3;
    steerPivot.add(rotorCore);

    if (info.front) frontPivots.push(steerPivot);
    spinWheels.push(spinHub);
  }

  // Sub-millimeter grounding pass: ensure tire bottoms sit strictly flush at y = 0.000!
  if (Number.isFinite(minTireY) && Math.abs(minTireY) > 0.001) {
    stageBody.position.y -= minTireY;
    stageWheels.position.y -= minTireY;
  }

  // Reparent finalized normalized body & ground-planted wheel pivots onto live car root/chassis
  chassis.add(stageBody);
  root.add(stageWheels);

  const wheelRadius = measuredWheelCount > 0 ? (measuredRadiusSum / measuredWheelCount) : cfg.wheelRadius;
  return {
    bodyGroup: stageBody,
    frontPivots,
    spinWheels,
    wheelRadius,
    brakeMats,
    rotorGlowMat,
    rotorHotCoreMat
  };
}

// Lightweight instant placeholder while GLB fetches (<80ms locally) so Frame 0 never renders empty
function buildPlaceholderShell(mats) {
  const placeholder = new THREE.Group();
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 4.46), mats.car_paint);
  lower.position.set(0, 0.48, 0);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.46, 2.15), mats.car_glass);
  cabin.position.set(0, 0.96, 0.16);
  placeholder.add(lower, cabin);
  return placeholder;
}

// --- Build Widebody Street-Racing Tuner (Hero Tiara GT '83 + Sketchfab RX-7 FD & Porsche 930 Rivals) ---
export function createWidebodyTunerCar(spec = RACER_SPECS[0], giRuntime = null, v2Assets = null) {
  const root = new THREE.Group();    // World transform root (wheels planted at y=0, forward = -Z)
  const chassis = new THREE.Group(); // Dynamic body roll / pitch / squat suspension group
  root.add(chassis);

  const modelKey = spec.modelKey || 'tiara';
  const cfg = SKETCHFAB_CAR_CONFIGS[modelKey] || SKETCHFAB_CAR_CONFIGS.tiara;

  const carGIFrame = createCarGIFrame();
  const mats = createCoupeMaterialSet(spec, giRuntime, carGIFrame, false);

  // Instant placeholder swapped seamlessly as soon as the Sketchfab GLB resolves
  let placeholder = buildPlaceholderShell(mats);
  chassis.add(placeholder);

  let frontPivots = [];
  let spinWheels = [];
  let brakeMats = [];
  let rotorGlowMat = null;
  let rotorHotCoreMat = null;
  let wheelRadius = cfg.wheelRadius;
  let glbMounted = false;

  const modelPromise = v2Assets?.models?.[cfg.promiseKey] || v2Assets?.models?.coupePromise;
  if (modelPromise) {
    modelPromise.then((gltf) => {
      if (!gltf) return;
      if (placeholder) {
        chassis.remove(placeholder);
        placeholder = null;
      }
      if (v2Assets?.models?.[cfg.promiseKey]) {
        const mounted = mountSketchfabCarGLB(gltf, modelKey, spec, root, chassis, mats, giRuntime, carGIFrame);
        frontPivots = mounted.frontPivots;
        spinWheels = mounted.spinWheels;
        wheelRadius = mounted.wheelRadius;
        brakeMats = mounted.brakeMats;
        rotorGlowMat = mounted.rotorGlowMat;
        rotorHotCoreMat = mounted.rotorHotCoreMat;
      } else {
        const mounted = mountSculptedCoupeGLB(gltf, root, chassis, mats);
        frontPivots = mounted.frontPivots;
        spinWheels = mounted.spinWheels;
      }
      glbMounted = true;
    });
  }

  // Dual-Layer Coaxial Electric-Blue/Violet N2O Exhaust Boost Plumes aligned cleanly to each car's rear valence!
  const flameOuterMat = createFlameOuterMaterial();
  const flameCoreMat = createFlameCoreMaterial();
  const flameOuterCones = [];
  const flameCoreCones = [];
  const exhaustFlares = [];
  const exhaustXs = cfg.exhaustXs;
  for (let i = 0; i < exhaustXs.length; i++) {
    // Outer sleek elongated electric-cyan/blue-violet N2O boost plume
    const outerGeo = new THREE.ConeGeometry(0.155, 2.65, 16, 1, true);
    outerGeo.translate(0, 1.325, 0);
    outerGeo.rotateX(Math.PI * 0.5);
    const outerFlame = new THREE.Mesh(outerGeo, flameOuterMat);
    outerFlame.position.set(exhaustXs[i], cfg.exhaustY, cfg.exhaustZ);
    outerFlame.visible = false;
    outerFlame.renderOrder = 3;
    outerFlame.userData.skipWireframe = true;
    chassis.add(outerFlame);
    flameOuterCones.push(outerFlame);

    // Inner incandescent ice-white/cyan supersonic Mach-diamond core
    const coreGeo = new THREE.ConeGeometry(0.072, 1.50, 12, 1, true);
    coreGeo.translate(0, 0.75, 0);
    coreGeo.rotateX(Math.PI * 0.5);
    const coreFlame = new THREE.Mesh(coreGeo, flameCoreMat);
    coreFlame.position.set(exhaustXs[i], cfg.exhaustY, cfg.exhaustZ + 0.02);
    coreFlame.visible = false;
    coreFlame.renderOrder = 4;
    coreFlame.userData.skipWireframe = true;
    chassis.add(coreFlame);
    flameCoreCones.push(coreFlame);

    // Subtle exhaust-tip plasma flare (strictly tight to muffler tip, zero cartoonish oval blob!)
    const flare = createSoftFlareSprite(96, 206, 255, 0.55);
    flare.position.set(exhaustXs[i], cfg.exhaustY + 0.01, cfg.exhaustZ + 0.04);
    flare.scale.set(0.28, 0.24, 1);
    flare.visible = false;
    flare.userData.skipWireframe = true;
    chassis.add(flare);
    exhaustFlares.push(flare);
  }

  // Tight grounded ruby-crimson taillight wet-road reflection bounce directly behind rear bumper
  const tailRoadBounceMat = createRoadBounceDecal(240, 18, 24, 0.34, 0.11, spec.isPlayer ? 0.38 : 0.32);
  const tailRoadBounce = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.0), tailRoadBounceMat);
  tailRoadBounce.rotation.x = -Math.PI * 0.5;
  tailRoadBounce.position.set(0, 0.028, cfg.rearBumperZ + 0.38);
  tailRoadBounce.renderOrder = 2;
  tailRoadBounce.userData.skipWireframe = true;
  root.add(tailRoadBounce);

  // Hero-exclusive Volumetric White Xenon Headlight Beams, Headlight Road Fan, Dynamic Colored Bounce PointLights!
  let headBeamMat = null;
  let boostRoadBounceMat = null;
  let boostRoadLight = null;
  let tailGlowLight = null;
  let viaductPoolLight = null;
  if (spec.isPlayer) {
    headBeamMat = createHeadlightBeamMaterial();
    cfg.headXs.forEach((hx) => {
      // Cone apex at headlight projector lens, opening forward (-Z) onto the rain-slicked tarmac!
      const beamGeo = new THREE.ConeGeometry(2.35, 20.0, 18, 1, true);
      beamGeo.translate(0, -10.0, 0);     // apex at y=0, open base at y=-20.0
      beamGeo.rotateX(Math.PI * 0.5);     // open base now extends toward -Z (forward)!
      const beam = new THREE.Mesh(beamGeo, headBeamMat);
      beam.position.set(hx, cfg.headY, cfg.headZ);
      beam.rotation.x = -0.026;           // skim gracefully right above the wet obsidian road all the way out!
      beam.rotation.y = hx < 0 ? 0.065 : -0.065;
      beam.renderOrder = 3;
      beam.userData.skipWireframe = true;
      chassis.add(beam);
    });

    // Crisp white-xenon headlight wet-road bounce fan sweeping ahead of the nose
    const headRoadBounceMat = createRoadBounceDecal(242, 246, 255, 0.44, 0.18, 0.88);
    const headRoadBounce = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 17.5), headRoadBounceMat);
    headRoadBounce.rotation.x = -Math.PI * 0.5;
    headRoadBounce.position.set(0, 0.026, -10.2);
    headRoadBounce.renderOrder = 2;
    headRoadBounce.userData.skipWireframe = true;
    root.add(headRoadBounce);

    // Focused electric-cyan/blue N2O exhaust wet-road bounce pool directly behind rear diffuser
    boostRoadBounceMat = createRoadBounceDecal(56, 186, 255, 0.58, 0.24, 0.0);
    const boostRoadBounce = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6), boostRoadBounceMat);
    boostRoadBounce.rotation.x = -Math.PI * 0.5;
    boostRoadBounce.position.set(0, 0.030, cfg.rearBumperZ + 1.55);
    boostRoadBounce.renderOrder = 2;
    boostRoadBounce.userData.skipWireframe = true;
    root.add(boostRoadBounce);

    // Dynamic Gliding Overhead Viaduct Pool PointLight (sweeps warm amber / Shinjuku magenta / cyan over wet clearcoat!)
    viaductPoolLight = new THREE.PointLight(0xff9a38, 4.2, 13.5, 1.55);
    viaductPoolLight.position.set(0.45, 3.35, -1.8);
    root.add(viaductPoolLight);

    // Deep Crimson Brake/Taillight Bounce PointLight glowing across wet tarmac & guardrails behind the car!
    tailGlowLight = new THREE.PointLight(0xff1426, 2.8, 15.5, 1.48);
    tailGlowLight.position.set(0, 0.48, cfg.rearBumperZ + 0.92);
    root.add(tailGlowLight);

    // Electric Cyan-Blue N2O Exhaust Afterburner Bounce PointLight illuminating tarmac, diffuser & passing guardrails!
    boostRoadLight = new THREE.PointLight(0x22ccff, 0.0, 20.0, 1.40);
    boostRoadLight.position.set(0, 0.62, cfg.rearBumperZ + 1.25);
    root.add(boostRoadLight);
  }

  // Diffuse Underglow Tarmac Bounce ONLY (NO exposed rigid ruler bars peeking under rocker panels!)
  let underglowLight = null;
  if (spec.isPlayer) {
    underglowLight = new THREE.PointLight(0x28b8ff, 0.65, 7.2, 1.9);
    underglowLight.position.set(0, 0.30, 0.1);
    root.add(underglowLight);
  }

  let currentGlowIdx = spec.underglowIdx ?? 0;
  const activeGlowColor = new THREE.Color();
  let activeGlowIntensity = 0.42;

  function setUnderglowIndex(idx) {
    currentGlowIdx = ((idx % UNDERGLOW_PRESETS.length) + UNDERGLOW_PRESETS.length) % UNDERGLOW_PRESETS.length;
    const preset = UNDERGLOW_PRESETS[currentGlowIdx];
    activeGlowColor.copy(preset.color);
    activeGlowIntensity = spec.isPlayer ? preset.intensity : preset.intensity * 0.58;
    if (underglowLight) {
      underglowLight.color.set(preset.hex);
      underglowLight.intensity = preset.intensity > 0 ? 0.65 : 0.0;
    }
    return preset;
  }
  setUnderglowIndex(currentGlowIdx);

  // --- Per-Frame Visual Animation (4-wheel spin, real front counter-steer, damped suspension roll/pitch/heave, brake rotor glow, N2O plumes) ---
  let wheelAngle = 0;
  let lastBraking = 0;
  const _emTmp = new THREE.Color();

  function updateVisuals(dt, time, state) {
    const speed = state.speed || 0;
    wheelAngle -= (speed * dt) / Math.max(0.22, wheelRadius);
    for (let i = 0; i < spinWheels.length; i++) {
      spinWheels[i].rotation.x = wheelAngle;
    }

    // Real front wheel kingpin steering & counter-steering (positive rotation.y = turn LEFT, negative = turn RIGHT)
    const steer = THREE.MathUtils.clamp(state.steerAngle || 0, -0.54, 0.54);
    for (let i = 0; i < frontPivots.length; i++) {
      frontPivots[i].rotation.y = steer;
    }

    // Direct physical 2nd-order damped suspension roll, pitch & subtle compression heave (solved in race.js!)
    const rollRad = THREE.MathUtils.clamp(state.roll || 0, -0.088, 0.088);
    const pitchRad = THREE.MathUtils.clamp(state.pitch || 0, -0.052, 0.048);
    const heave = THREE.MathUtils.clamp(state.heave || 0, -0.045, 0.025);
    chassis.rotation.z = rollRad;
    chassis.rotation.x = pitchRad;
    // Planted coilover stance (-3.6cm drop) seats widebody rocker sills cleanly over grounded contact AO!
    chassis.position.y = heave - 0.036;

    // Braking intensifies Sketchfab ruby-crimson taillights + wet-road crimson bounce + warm orange-white brake rotor glow
    const brk = typeof state.brake === 'number' ? THREE.MathUtils.clamp(state.brake, 0, 1) : (state.brake ? 1.0 : 0.0);
    const brakeHeat = THREE.MathUtils.clamp(state.brakeHeat ?? brk * Math.min(1, Math.abs(speed) / 34), 0, 1);
    lastBraking = brk;

    mats._tailMat.color.setRGB(1.48 + brk * 0.72, 0.06 + brk * 0.05, 0.10 + brk * 0.04);
    mats._rotorMat.emissive.setRGB(brakeHeat * 1.85, brakeHeat * 0.42, brakeHeat * 0.05);
    for (let i = 0; i < brakeMats.length; i++) {
      const bm = brakeMats[i];
      _emTmp.copy(bm.base).lerp(bm.boost, brk);
      bm.mat.emissive.copy(_emTmp);
    }
    if (rotorGlowMat) {
      rotorGlowMat.opacity = Math.min(0.95, brakeHeat * 0.92);
    }
    if (rotorHotCoreMat) {
      rotorHotCoreMat.opacity = Math.min(0.92, Math.max(0, brakeHeat - 0.18) * 1.05);
    }

    tailRoadBounceMat.opacity = ((spec.isPlayer ? 0.42 : 0.30) + brk * 0.32) * (1.0 - (state.nitro || 0) * 0.28);
    if (tailGlowLight) tailGlowLight.intensity = 2.6 + brk * 7.8 + brakeHeat * 1.4;
    if (headBeamMat) headBeamMat.uniforms.uTime.value = time;

    // Glide overhead viaduct sodium-amber / Shinjuku magenta / cyan pool smoothly over the wet clearcoat bodywork!
    if (viaductPoolLight) {
      const dist = state.dist || 0;
      const inTun = state.tunnelBlend || 0;
      const period = inTun > 0.5 ? 14.0 : 34.0;
      const phase = ((dist % period) + period) / period; // 0..1 as car passes under each overhead lamp/bay
      const bayIdx = Math.floor(dist / period);
      const zGlide = -5.2 + phase * 10.4;
      const arcBright = Math.sin(phase * Math.PI);
      const xSide = (bayIdx % 2 === 0 ? -1.4 : 1.4);
      viaductPoolLight.position.set(xSide, 3.15 + (1.0 - arcBright) * 0.9, zGlide);
      if (inTun > 0.5) {
        if (bayIdx % 2 === 0) viaductPoolLight.color.setHex(0x42ccff);
        else viaductPoolLight.color.setHex(0xff9632);
      } else {
        const pal = bayIdx % 3;
        if (pal === 0) viaductPoolLight.color.setHex(0xff9838);      // warm Shuto sodium amber
        else if (pal === 1) viaductPoolLight.color.setHex(0xff348c); // Shinjuku neon magenta
        else viaductPoolLight.color.setHex(0x30c8ff);                // electric bayshore cyan
      }
      viaductPoolLight.intensity = 1.65 + arcBright * 4.4;
    }

    // Dual-layer electric-blue/violet N2O Mach-diamond plasma plumes & upshift backfire pops
    const nitro = state.nitro || 0;
    const backfire = state.backfire || 0;
    const activeFlame = nitro > 0.08 || backfire > 0.12;
    const totalPower = Math.min(1.0, nitro + backfire * 0.85);
    flameOuterMat.uniforms.uTime.value = time;
    flameOuterMat.uniforms.uIntensity.value = nitro;
    flameOuterMat.uniforms.uBackfire.value = backfire;
    flameCoreMat.uniforms.uTime.value = time;
    flameCoreMat.uniforms.uIntensity.value = nitro;
    flameCoreMat.uniforms.uBackfire.value = backfire;

    for (let i = 0; i < flameOuterCones.length; i++) {
      const outer = flameOuterCones[i];
      const core = flameCoreCones[i];
      const flare = exhaustFlares[i];
      outer.visible = activeFlame;
      core.visible = activeFlame;
      flare.visible = activeFlame && totalPower > 0.22;
      if (activeFlame) {
        const flutter = Math.sin(time * 52 + i * 2.1) * 0.08;
        const lenOuter = 0.44 + nitro * 0.84 + backfire * 0.44 + flutter;
        const radOuter = 0.72 + nitro * 0.26 + backfire * 0.20;
        outer.scale.set(radOuter, radOuter, lenOuter);
        core.scale.set(radOuter * 0.88, radOuter * 0.88, lenOuter * 0.86);
        const fScale = 0.20 + totalPower * 0.20 + flutter * 0.12;
        flare.scale.set(fScale * 1.05, fScale * 0.88, 1);
      }
    }
    if (boostRoadBounceMat) boostRoadBounceMat.opacity = nitro * 0.86 + backfire * 0.36;
    if (boostRoadLight) {
      const flicker = 0.88 + 0.12 * Math.sin(time * 62.0);
      if (nitro > 0.08) {
        boostRoadLight.color.setHex(0x22ccff);
        boostRoadLight.intensity = (nitro * 13.8 + backfire * 3.5) * flicker;
      } else if (backfire > 0.08) {
        // Warm fiery orange-amber bounce flash across tarmac & rear diffuser during upshift backfire!
        boostRoadLight.color.setHex(0xff7e20);
        boostRoadLight.intensity = backfire * 8.2 * flicker;
      } else {
        boostRoadLight.intensity = 0.0;
      }
    }
  }

  function setTrackGI(worldPos, trackRight, trackUp, trackTan, dist, lat, tunnelMix) {
    carGIFrame.uCarPos.value.copy(worldPos);
    carGIFrame.uCarTrackRight.value.copy(trackRight);
    carGIFrame.uCarTrackUp.value.copy(trackUp);
    carGIFrame.uCarTrackTan.value.copy(trackTan);
    carGIFrame.uCarDist.value = dist;
    carGIFrame.uCarLat.value = lat;
    carGIFrame.uCarTunnel.value = tunnelMix;
  }

  return {
    root,
    chassis,
    spec,
    modelKey,
    getMetrics: () => ({
      rearAxleZ: cfg.rearAxleZ,
      rearTrackHalf: cfg.rearTrackHalf,
      rearBumperZ: cfg.rearBumperZ,
      wheelRadius
    }),
    isGLBMounted: () => glbMounted,
    isBraking: () => lastBraking > 0.35,
    getUnderglowData: () => ({
      color: activeGlowColor,
      intensity: activeGlowIntensity,
      preset: UNDERGLOW_PRESETS[currentGlowIdx]
    }),
    cycleUnderglow: () => setUnderglowIndex(currentGlowIdx + 1),
    setUnderglowIndex,
    setTrackGI,
    updateVisuals
  };
}

// --- Night-Cruising Street Traffic Coupe (Sculpted Blender 4.5 JDM Coupe in Street Liveries) ---
const TRAFFIC_RIM_COLORS = [0x9aa4b4, 0x303642, 0xc8cdd8, 0x5c6472];

export function createTrafficCar(colorHex = 0x3b4454, giRuntime = null, v2Assets = null, variantIdx = 0) {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const carGIFrame = createCarGIFrame();
  const spec = {
    paintColor: colorHex,
    metalness: 0.72,
    roughness: 0.24,
    iridescence: 0.0,
    caliperColor: 0x3c4452,
    rimColor: TRAFFIC_RIM_COLORS[variantIdx % TRAFFIC_RIM_COLORS.length]
  };
  const mats = createCoupeMaterialSet(spec, giRuntime, carGIFrame, true);

  let placeholder = buildPlaceholderShell(mats);
  chassis.add(placeholder);

  let spinWheels = [];
  const wheelRadius = 0.338;

  if (v2Assets?.models?.coupePromise) {
    v2Assets.models.coupePromise.then((gltf) => {
      if (!gltf) return;
      if (placeholder) {
        chassis.remove(placeholder);
        placeholder = null;
      }
      const mounted = mountSculptedCoupeGLB(gltf, root, chassis, mats);
      spinWheels = mounted.spinWheels;
    });
  }

  function setTrackGI(worldPos, trackRight, trackUp, trackTan, dist, lat, tunnelMix) {
    carGIFrame.uCarPos.value.copy(worldPos);
    carGIFrame.uCarTrackRight.value.copy(trackRight);
    carGIFrame.uCarTrackUp.value.copy(trackUp);
    carGIFrame.uCarTrackTan.value.copy(trackTan);
    carGIFrame.uCarDist.value = dist;
    carGIFrame.uCarLat.value = lat;
    carGIFrame.uCarTunnel.value = tunnelMix;
  }

  function update(dt, speed) {
    const dAng = -(speed * dt) / wheelRadius;
    for (let i = 0; i < spinWheels.length; i++) {
      spinWheels[i].rotation.x += dAng;
    }
  }

  return { root, setTrackGI, update };
}

// --- Particle VFX: Wet Drift Tire Smoke Plumes & Metallic Guardrail / Exhaust Sparks ---
export function createCarEffects(scene) {
  // 1. Grounded Wet-Asphalt Tire Drift Mist & Rain Rooster-Tail Spray (Soft translucent puffs)
  const SMOKE_MAX = 360;
  const smokePos = new Float32Array(SMOKE_MAX * 3);
  const smokeLife = new Float32Array(SMOKE_MAX);
  const smokeSize = new Float32Array(SMOKE_MAX);
  const smokeCol = new Float32Array(SMOKE_MAX * 3);
  const smokeVel = [];
  for (let i = 0; i < SMOKE_MAX; i++) {
    smokeVel.push(new THREE.Vector3());
    smokePos[i * 3 + 1] = -999;
  }
  let smokeCursor = 0;

  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  smokeGeo.setAttribute('aLife', new THREE.BufferAttribute(smokeLife, 1));
  smokeGeo.setAttribute('aSize', new THREE.BufferAttribute(smokeSize, 1));
  smokeGeo.setAttribute('aColor', new THREE.BufferAttribute(smokeCol, 3));

  const smokeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 1.25 : 1.5) }
    },
    vertexShader: /* glsl */ `
      attribute float aLife;
      attribute float aSize;
      attribute vec3 aColor;
      uniform float uPixelRatio;
      varying float vLife;
      varying vec3 vColor;
      varying float vCamFade;
      void main() {
        vLife = aLife;
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vCamFade = smoothstep(2.0, 5.4, -mv.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (240.0 / max(-mv.z, 2.2)), 3.0, 92.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vLife;
      varying vec3 vColor;
      varying float vCamFade;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float n2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbmMist(vec2 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 3; i++) {
          v += a * n2(p);
          p = p * 2.15 + vec2(3.1, 7.4);
          a *= 0.48;
        }
        return v;
      }
      void main() {
        if (vLife <= 0.01 || vCamFade <= 0.01) discard;
        vec2 d = gl_PointCoord - 0.5;
        // Crisp turbulent wet tire-spray mist sheet + fine spray micro-droplets (ZERO blurry cotton balls!)
        vec2 sd = vec2(d.x * 1.25, d.y * 1.48);
        float r2 = dot(sd, sd);
        if (r2 > 0.25) discard;
        float turb = fbmMist(gl_PointCoord * 5.8 + vec2(vLife * 4.2, -vLife * 2.8));
        float droplet = smoothstep(0.68, 0.90, n2(gl_PointCoord * 16.0 + vec2(vLife * 7.0, 2.1)));
        float radBase = max(1.0 - r2 * 4.0, 0.0);
        float wisp = pow(radBase, 1.65) * smoothstep(0.24, 0.82, turb);
        float a = (wisp * 0.22 + droplet * radBase * 0.14) * vLife * vCamFade;
        if (a < 0.004) discard;
        vec3 sprayCol = mix(vColor * 0.85, vec3(0.86, 0.94, 1.08), droplet * 0.55 + (1.0 - vLife) * 0.2);
        gl_FragColor = vec4(sprayCol, a);
      }
    `
  });
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  smokePoints.frustumCulled = false;
  smokePoints.userData.skipWireframe = true;
  scene.add(smokePoints);

  // 1b. Crisp 3-Stage Hot-Core-to-Smoke Exhaust Afterburner / Backfire Particle Pool!
  // Stage 1 (life > 0.65): white-hot core -> Stage 2 (0.30..0.65): cyan/amber flame -> Stage 3 (< 0.30): cooling dark exhaust wisp
  const EXH_MAX = 160;
  const exhPos = new Float32Array(EXH_MAX * 3);
  const exhLife = new Float32Array(EXH_MAX);
  const exhSize = new Float32Array(EXH_MAX);
  const exhMode = new Float32Array(EXH_MAX); // 1.0 = N2O electric cyan, 0.0 = fiery backfire amber
  const exhVel = [];
  for (let i = 0; i < EXH_MAX; i++) {
    exhVel.push(new THREE.Vector3());
    exhPos[i * 3 + 1] = -999;
  }
  let exhCursor = 0;

  const exhGeo = new THREE.BufferGeometry();
  exhGeo.setAttribute('position', new THREE.BufferAttribute(exhPos, 3));
  exhGeo.setAttribute('aLife', new THREE.BufferAttribute(exhLife, 1));
  exhGeo.setAttribute('aSize', new THREE.BufferAttribute(exhSize, 1));
  exhGeo.setAttribute('aMode', new THREE.BufferAttribute(exhMode, 1));

  const exhMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 1.25 : 1.5) }
    },
    vertexShader: /* glsl */ `
      attribute float aLife;
      attribute float aSize;
      attribute float aMode;
      uniform float uPixelRatio;
      varying float vLife;
      varying float vMode;
      void main() {
        vLife = aLife;
        vMode = aMode;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (135.0 / max(-mv.z, 1.8)), 2.5, 32.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vLife;
      varying float vMode;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) {
        vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      void main() {
        if (vLife <= 0.01) discard;
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d);
        if (r > 0.5) discard;
        float turb = vn(gl_PointCoord * 5.2 + vec2(vLife * 7.5, vMode * 3.1));
        float gauss = exp(-r * r * (13.5 + (1.0 - vLife) * 4.0));
        float shape = gauss * (0.72 + 0.38 * turb) * smoothstep(0.50, 0.20, r);
        if (shape < 0.01) discard;

        // 3-Stage Color Ramp: White-Hot Core -> Vibrant Plasma Flame -> Cooling Ember Wisp!
        vec3 coreN2O = vec3(1.70, 1.85, 2.10);
        vec3 midN2O  = vec3(0.18, 0.88, 1.72);
        vec3 tailN2O = vec3(0.08, 0.22, 0.55);

        vec3 corePop = vec3(1.90, 1.56, 0.85);
        vec3 midPop  = vec3(1.55, 0.52, 0.10);
        vec3 tailPop = vec3(0.38, 0.12, 0.06);

        vec3 cCore = mix(corePop, coreN2O, vMode);
        vec3 cMid  = mix(midPop,  midN2O,  vMode);
        vec3 cTail = mix(tailPop, tailN2O, vMode);

        vec3 col = vLife > 0.58
          ? mix(cMid, cCore, (vLife - 0.58) / 0.42)
          : mix(cTail, cMid, clamp((vLife - 0.14) / 0.44, 0.0, 1.0));
        float a = shape * smoothstep(0.0, 0.30, vLife) * (0.38 + 0.58 * vLife);
        gl_FragColor = vec4(col, a);
      }
    `
  });
  const exhPoints = new THREE.Points(exhGeo, exhMat);
  exhPoints.frustumCulled = false;
  exhPoints.userData.skipWireframe = true;
  scene.add(exhPoints);

  // 2. Crisp Metallic Sparks (Guardrail Grind & Upshift Backfire Trails)
  const SPARK_MAX = 200;
  const sparkPos = new Float32Array(SPARK_MAX * 6);
  const sparkCol = new Float32Array(SPARK_MAX * 6);
  const sparks = [];
  for (let i = 0; i < SPARK_MAX; i++) {
    sparks.push({
      pos: new THREE.Vector3(0, -999, 0),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.4,
      color: new THREE.Color(1.4, 0.82, 0.25)
    });
  }
  let sparkCursor = 0;

  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sparkLines = new THREE.LineSegments(sparkGeo, sparkMat);
  sparkLines.frustumCulled = false;
  sparkLines.userData.skipWireframe = true;
  scene.add(sparkLines);

  function spawnSmoke(worldPos, vel, size = 1.6, tintColor = null) {
    const idx = smokeCursor;
    smokeCursor = (smokeCursor + 1) % SMOKE_MAX;
    smokePos[idx * 3 + 0] = worldPos.x;
    smokePos[idx * 3 + 1] = worldPos.y;
    smokePos[idx * 3 + 2] = worldPos.z;
    smokeVel[idx].copy(vel);
    smokeLife[idx] = 1.0;
    smokeSize[idx] = size;
    const r = tintColor ? 0.46 + tintColor.r * 0.22 : 0.56;
    const g = tintColor ? 0.52 + tintColor.g * 0.22 : 0.64;
    const b = tintColor ? 0.62 + tintColor.b * 0.22 : 0.78;
    smokeCol[idx * 3 + 0] = Math.min(r, 0.95);
    smokeCol[idx * 3 + 1] = Math.min(g, 0.95);
    smokeCol[idx * 3 + 2] = Math.min(b, 1.0);
  }

  function spawnExhaustBurst(worldPos, vel, isNitro = true, size = 0.55) {
    const idx = exhCursor;
    exhCursor = (exhCursor + 1) % EXH_MAX;
    exhPos[idx * 3 + 0] = worldPos.x;
    exhPos[idx * 3 + 1] = worldPos.y;
    exhPos[idx * 3 + 2] = worldPos.z;
    exhVel[idx].copy(vel);
    exhLife[idx] = 1.0;
    exhSize[idx] = size;
    exhMode[idx] = isNitro ? 1.0 : 0.0;
  }

  function spawnSpark(worldPos, vel, isBlue = false) {
    const sp = sparks[sparkCursor];
    sparkCursor = (sparkCursor + 1) % SPARK_MAX;
    sp.pos.copy(worldPos);
    sp.vel.copy(vel);
    sp.maxLife = 0.24 + Math.random() * 0.28;
    sp.life = sp.maxLife;
    if (isBlue) {
      sp.color.setRGB(0.32, 1.05, 1.48);
    } else {
      sp.color.setRGB(1.48, 0.78 + Math.random() * 0.35, 0.22);
    }
  }

  function update(dt) {
    for (let i = 0; i < SMOKE_MAX; i++) {
      if (smokeLife[i] <= 0) continue;
      smokeLife[i] = Math.max(0, smokeLife[i] - dt * 1.45);
      smokePos[i * 3 + 0] += smokeVel[i].x * dt;
      smokePos[i * 3 + 1] += smokeVel[i].y * dt;
      smokePos[i * 3 + 2] += smokeVel[i].z * dt;
      smokeVel[i].multiplyScalar(Math.max(0, 1 - dt * 2.4));
      smokeVel[i].y += dt * 1.25;
      smokeSize[i] += dt * 2.6;
      if (smokeLife[i] <= 0.01) smokePos[i * 3 + 1] = -999;
    }
    smokeGeo.attributes.position.needsUpdate = true;
    smokeGeo.attributes.aLife.needsUpdate = true;
    smokeGeo.attributes.aSize.needsUpdate = true;
    smokeGeo.attributes.aColor.needsUpdate = true;

    for (let i = 0; i < EXH_MAX; i++) {
      if (exhLife[i] <= 0) continue;
      exhLife[i] = Math.max(0, exhLife[i] - dt * 6.2);
      exhPos[i * 3 + 0] += exhVel[i].x * dt;
      exhPos[i * 3 + 1] += exhVel[i].y * dt;
      exhPos[i * 3 + 2] += exhVel[i].z * dt;
      exhVel[i].multiplyScalar(Math.max(0, 1 - dt * 6.5));
      exhVel[i].y += dt * 0.65;
      exhSize[i] += dt * 0.45;
      if (exhLife[i] <= 0.01) exhPos[i * 3 + 1] = -999;
    }
    exhGeo.attributes.position.needsUpdate = true;
    exhGeo.attributes.aLife.needsUpdate = true;
    exhGeo.attributes.aSize.needsUpdate = true;
    exhGeo.attributes.aMode.needsUpdate = true;

    for (let i = 0; i < SPARK_MAX; i++) {
      const sp = sparks[i];
      const base = i * 6;
      if (sp.life <= 0) {
        sparkPos[base + 1] = -999;
        sparkPos[base + 4] = -999;
        continue;
      }
      sp.life -= dt;
      const tailX = sp.pos.x;
      const tailY = sp.pos.y;
      const tailZ = sp.pos.z;

      sp.vel.y -= 18.0 * dt;
      sp.pos.addScaledVector(sp.vel, dt);

      const f = Math.max(0, sp.life / sp.maxLife);
      const stretch = 0.011;
      sparkPos[base + 0] = sp.pos.x;
      sparkPos[base + 1] = sp.pos.y;
      sparkPos[base + 2] = sp.pos.z;
      sparkPos[base + 3] = tailX - sp.vel.x * stretch;
      sparkPos[base + 4] = tailY - sp.vel.y * stretch;
      sparkPos[base + 5] = tailZ - sp.vel.z * stretch;

      sparkCol[base + 0] = sp.color.r * f;
      sparkCol[base + 1] = sp.color.g * f;
      sparkCol[base + 2] = sp.color.b * f;
      sparkCol[base + 3] = sp.color.r * f * 0.25;
      sparkCol[base + 4] = sp.color.g * f * 0.25;
      sparkCol[base + 5] = sp.color.b * f * 0.25;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
  }

  return { spawnSmoke, spawnExhaustBurst, spawnSpark, update };
}
