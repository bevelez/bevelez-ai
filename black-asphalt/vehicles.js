// BLACK ASPHALT: WRECKAGE — Verified CC BY 4.0 Sketchfab Hero Fleet + Blender 4.5 Heavy Bruisers/Boss
// Hero Default: Porsche 911 (930) Turbo (`assets/redline-sketchfab/porsche_930_turbo.glb`, CC BY 4.0)
// Selectable Heroes & Scout Rivals: Mazda RX-7 FD (`mazda_rx7_fd.glb`), Tiara GT '83 (`tiara_gt_83.glb`),
// plus Heavy Bruisers & Wave-3 Juggernaut Boss (`assets/vehicles-v2/models/muscle_interceptor.glb`).
// Features gleaming clearcoat metallic PBR, grounded spinning/steering wheels, glowing red brake discs,
// bold dual-layer volumetric headlight cones, and long glowing crimson tail-light ribbon streaks!

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attachSHProbeGI } from './gi-runtime.js';

let _defaultGIRuntime = null;
let _defaultV2Assets = null;
let _rivalLiveryCursor = 0;

export function setVehicleGIRuntime(giRuntime) {
  _defaultGIRuntime = giRuntime || null;
}

export function setVehicleV2Assets(v2Assets) {
  _defaultV2Assets = v2Assets || null;
}

// Selectable Hero Garage Fleet (All CC BY 4.0 Sketchfab or original Blender 4.5)
export const HERO_FLEET = [
  {
    key: 'porsche',
    label: '930 TURBO',
    subtitle: 'Liquid Titanium',
    paintHex: 0xc2cedd, // Gleaming Liquid Titanium-Silver metallic clearcoat — catches golden dusk & cobalt sky!
    metalness: 0.90,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    iridescence: 0.22,
    rimHex: 0xf0f5fc,
    steelHex: 0x1e242e,
    caliperHex: 0xe61c1c
  },
  {
    key: 'rx7',
    label: 'RX-7 FD',
    subtitle: 'Crimson Pearl',
    paintHex: 0xb81a28, // Deep Candy Crimson Metallic Clearcoat
    metalness: 0.86,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.28,
    rimHex: 0xe4c78a, // Forged champagne bronze alloys
    steelHex: 0x1c2028,
    caliperHex: 0xffb824
  },
  {
    key: 'tiara',
    label: 'TIARA GT \'83',
    subtitle: 'Cobalt Aero',
    paintHex: 0x1862b0, // Deep Metallic Cobalt-Sapphire Clearcoat
    metalness: 0.88,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.44,
    rimHex: 0xe8f0fa,
    steelHex: 0x1a202c,
    caliperHex: 0xff3b28
  },
  {
    key: 'muscle',
    label: '\'69 MUSCLE',
    subtitle: 'Bullitt Emerald',
    paintHex: 0x1a5c40, // Lifted Bullitt Metallic Emerald Clearcoat
    metalness: 0.78,
    roughness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.16,
    rimHex: 0xe4ebf4,
    steelHex: 0x262c36,
    caliperHex: 0xe22018
  }
];

const RIVAL_DERBY_LIVERIES = [
  {
    name: 'COPPER CRIMSON',
    modelKey: 'rx7',
    paintHex: 0x9c2018,
    metalness: 0.76,
    roughness: 0.20,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    rimHex: 0xd8c49a,
    steelHex: 0x2e2624
  },
  {
    name: 'TITANIUM SLATE',
    modelKey: 'tiara',
    paintHex: 0x5c6878,
    metalness: 0.82,
    roughness: 0.18,
    clearcoat: 0.86,
    clearcoatRoughness: 0.12,
    rimHex: 0xd8e0ea,
    steelHex: 0x262c34
  },
  {
    name: 'BURNT AMBER',
    modelKey: 'rx7',
    paintHex: 0xb85a1c,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.84,
    clearcoatRoughness: 0.14,
    rimHex: 0xd4dae2,
    steelHex: 0x322822
  },
  {
    name: 'COBALT INTERCEPT',
    modelKey: 'tiara',
    paintHex: 0x1f4878,
    metalness: 0.82,
    roughness: 0.18,
    clearcoat: 0.90,
    clearcoatRoughness: 0.10,
    rimHex: 0xdce4ee,
    steelHex: 0x242a34
  },
  {
    name: 'CHAMPAGNE GOLD',
    modelKey: 'porsche',
    paintHex: 0xb8964e,
    metalness: 0.80,
    roughness: 0.18,
    clearcoat: 0.92,
    clearcoatRoughness: 0.10,
    rimHex: 0xe2e6ec,
    steelHex: 0x2c2824
  }
];

const BOSS_LIVERY = {
  name: 'SCORCHED WAR-OBSIDIAN',
  modelKey: 'muscle',
  paintHex: 0x322628,
  metalness: 0.76,
  roughness: 0.28,
  clearcoat: 0.72,
  clearcoatRoughness: 0.16,
  rimHex: 0xb4bcc8,
  steelHex: 0x423228
};

// Vertex-verified orientation, grounding & wheel-node calibration for CC BY 4.0 Sketchfab GLBs
// Oriented strictly into Black Asphalt's coordinate frame: +Z forward, +X left, +Y up, tire bottoms y = 0.000!
const SKETCHFAB_BA_CONFIGS = {
  porsche: {
    filename: 'porsche_930_turbo.glb',
    promiseKey: 'porschePromise',
    centerX: -1.0930,
    minY: -1.5667,
    centerZ: 0.1152,
    rotY: 0.0,               // Native +Z nose -> Black Asphalt +Z forward!
    scale: 1.2783 * 1.07,    // ~4.64m L x 1.91m W x 1.39m H
    wheelRadius: 0.344,
    headXs: [-0.64, 0.64],
    headY: 0.66,
    headZ: 2.08,
    tailXs: [-0.60, 0.60],
    tailY: 0.69,
    tailZ: -2.10,
    exhaustXs: [-0.47, 0.47],
    exhaustY: 0.27,
    exhaustZ: -2.26,
    flakY: 0.38,
    flakXs: [-0.56, 0.56],
    flakZ: 1.78,
    wheels: [
      { name: 'Circle002_12', front: true },
      { name: 'Circle001_16', front: true },
      { name: 'Circle004_14', front: false },
      { name: 'Circle003_13', front: false }
    ]
  },
  rx7: {
    filename: 'mazda_rx7_fd.glb',
    promiseKey: 'rx7Promise',
    centerX: 1.6227,
    minY: -1.1597,
    centerZ: 0.8377,
    rotY: 0.0,               // Native +Z nose -> Black Asphalt +Z forward!
    scale: 1.5315 * 1.05,    // ~4.64m L x 2.00m W x 1.37m H
    wheelRadius: 0.352,
    headXs: [-0.65, 0.65],
    headY: 0.59,
    headZ: 2.12,
    tailXs: [-0.62, 0.62],
    tailY: 0.70,
    tailZ: -2.14,
    exhaustXs: [-0.52, 0.52],
    exhaustY: 0.28,
    exhaustZ: -2.22,
    flakY: 0.36,
    flakXs: [-0.58, 0.58],
    flakZ: 1.82,
    wheels: [
      { name: 'Circle008_5', front: true },
      { name: 'Circle009_6', front: true },
      { name: 'Circle010_7', front: false },
      { name: 'Circle011_8', front: false }
    ]
  },
  tiara: {
    filename: 'tiara_gt_83.glb',
    promiseKey: 'tiaraPromise',
    centerX: 0.0,
    minY: 0.0506,
    centerZ: 0.0,
    rotY: -Math.PI * 0.5,    // Native +X nose -> Black Asphalt +Z forward; native +Z right -> -X right!
    scale: 1.08 * 1.04,      // ~4.68m L x 1.95m W x 1.36m H
    wheelRadius: 0.310,
    headXs: [-0.58, 0.58],
    headY: 0.62,
    headZ: 2.18,
    tailXs: [-0.60, 0.60],
    tailY: 0.70,
    tailZ: -2.18,
    exhaustXs: [-0.50, 0.50],
    exhaustY: 0.25,
    exhaustZ: -2.20,
    flakY: 0.38,
    flakXs: [-0.56, 0.56],
    flakZ: 1.85,
    wheels: [
      { name: 'TiaraGT83_WheelTuner_FL', front: true,  caliper: 'TiaraGT83_CaliperTuner_FL' },
      { name: 'TiaraGT83_WheelTuner_FR', front: true,  caliper: 'TiaraGT83_CaliperTuner_FR' },
      { name: 'TiaraGT83_WheelTuner_RL', front: false, caliper: 'TiaraGT83_CaliperTuner_RL' },
      { name: 'TiaraGT83_WheelTuner_RR', front: false, caliper: 'TiaraGT83_CaliperTuner_RR' }
    ]
  }
};

// --- Archetype Gameplay Specs (100% Physics & Combat Parity Preserved!) ---
export const VEHICLE_SPECS = {
  player: {
    name: '930 TURBO INTERCEPTOR',
    length: 4.9,
    width: 2.24,
    radius: 1.95,
    mass: 1.35,
    maxHp: 120,
    topSpeed: 37.5,
    nitroSpeed: 50.0,
    accel: 34.0,
    bodyColor: 0xc2cedd,
    trimColor: 0x252b34,
    headlightColor: new THREE.Color(2.45, 2.30, 1.98),
    beamColor: new THREE.Color(1.00, 0.90, 0.74),
    rideHeight: 0.44,
    modelScale: 1.08
  },
  scout: {
    name: 'RAZOR SCOUT',
    length: 4.3,
    width: 2.02,
    radius: 1.72,
    mass: 0.92,
    maxHp: 68,
    topSpeed: 35.5,
    nitroSpeed: 42.0,
    accel: 29.0,
    bodyColor: 0x9c2018,
    trimColor: 0x2a2d33,
    headlightColor: new THREE.Color(2.35, 1.78, 0.96),
    beamColor: new THREE.Color(1.00, 0.72, 0.36),
    rideHeight: 0.42,
    modelScale: 0.98
  },
  bruiser: {
    name: 'IRON BRUISER',
    length: 5.35,
    width: 2.48,
    radius: 2.25,
    mass: 1.85,
    maxHp: 118,
    topSpeed: 30.5,
    nitroSpeed: 37.0,
    accel: 24.0,
    bodyColor: 0x7c221a,
    trimColor: 0x26292e,
    headlightColor: new THREE.Color(2.45, 1.65, 0.82),
    beamColor: new THREE.Color(1.02, 0.64, 0.28),
    rideHeight: 0.48,
    modelScale: 1.16
  },
  juggernaut: {
    name: 'JUGGERNAUT RIG',
    length: 8.6,
    width: 3.25,
    radius: 3.15,
    mass: 3.8,
    maxHp: 390,
    topSpeed: 29.0,
    nitroSpeed: 39.5,
    accel: 22.0,
    bodyColor: 0x322628,
    trimColor: 0x3b2c24,
    headlightColor: new THREE.Color(2.65, 1.55, 0.65),
    beamColor: new THREE.Color(1.08, 0.62, 0.24),
    rideHeight: 0.62,
    modelScale: 1.56
  }
};

// --- Geometry Helpers ---
function prepGeo(geo, matrix = null) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  if (!g.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5;
      uvs[i * 2 + 1] = pos.getZ(i) * 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'aBeamLayer') {
      g.deleteAttribute(key);
    }
  }
  geo.dispose();
  return g;
}

function m4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function extrudePlanProfile(pts, height, bevel = 0.05) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], idx) => {
    if (idx === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  });
  shape.closePath();
  const innerH = Math.max(0.04, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2
  });
  geo.translate(0, 0, -innerH * 0.5);
  geo.rotateX(Math.PI * 0.5);
  return geo;
}

let _sharedFlakBarrelGeo = null;
function getFlakBarrelGeo() {
  if (_sharedFlakBarrelGeo) return _sharedFlakBarrelGeo;
  const pts = [
    new THREE.Vector2(0.008, 0.0),
    new THREE.Vector2(0.042, 0.0),
    new THREE.Vector2(0.042, 0.24),
    new THREE.Vector2(0.032, 0.27),
    new THREE.Vector2(0.029, 0.72),
    new THREE.Vector2(0.040, 0.75),
    new THREE.Vector2(0.040, 0.86),
    new THREE.Vector2(0.021, 0.86),
    new THREE.Vector2(0.021, 0.70),
    new THREE.Vector2(0.008, 0.70)
  ];
  const barrel = new THREE.LatheGeometry(pts, 12);
  barrel.rotateX(Math.PI * 0.5);
  const mount = new THREE.BoxGeometry(0.10, 0.10, 0.30);
  const merged = mergeGeometries([prepGeo(barrel), prepGeo(mount, m4(0, -0.04, 0.14))], false);
  _sharedFlakBarrelGeo = merged;
  return _sharedFlakBarrelGeo;
}

let _sharedContactShadowTex = null;
let _sharedContactShadowGeo = null;
function createContactShadowMesh(width, length) {
  if (!_sharedContactShadowTex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.94)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.70)');
    grad.addColorStop(0.84, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    _sharedContactShadowTex = new THREE.CanvasTexture(c);
    _sharedContactShadowTex.needsUpdate = true;
  }
  if (!_sharedContactShadowGeo) {
    _sharedContactShadowGeo = new THREE.PlaneGeometry(1, 1);
    _sharedContactShadowGeo.rotateX(-Math.PI / 2);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: _sharedContactShadowTex,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  const mesh = new THREE.Mesh(_sharedContactShadowGeo, mat);
  mesh.position.y = 0.024;
  mesh.renderOrder = 2;
  mesh.scale.set(width * 1.24, 1.0, length * 1.16);
  mesh.userData.skipWireframe = true;
  return mesh;
}

// --- Bold Dual-Layer Volumetric Headlight Cone Shader (Core Beam + Atmospheric Rain/Mist Scatter) ---
let _sharedBeamMat = null;
function getHeadlightBeamMaterial() {
  if (_sharedBeamMat) return _sharedBeamMat;
  _sharedBeamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(1.0, 0.90, 0.74) },
      uOpacity: { value: 0.24 },
      uTime: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      attribute float aBeamLayer;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying float vLayer;
      void main() {
        vUv = uv;
        vLayer = aBeamLayer;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying float vLayer;

      float bHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float bNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x),
          mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 toCam = cameraPosition - vPosW;
        float camDist = length(toCam);
        vec3 V = toCam / max(camDist, 1e-4);

        // Smooth cylindrical Fresnel soft-edge (zero hard geometry silhouette!)
        float ndv = max(0.0001, abs(dot(normalize(vNormalW), V)));
        float edge = pow(ndv, mix(2.15, 1.55, vLayer));

        // Near-lens hot focus tapering gracefully downrange into wet mist
        float axial = pow(max(vUv.y, 0.0001), mix(1.45, 2.05, vLayer)) * smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float nearCamFade = smoothstep(0.55, 2.2, camDist);

        // Animated rain-curtain & mist wisps illuminated inside headlight cone
        float mist = 0.78 + 0.22 * bNoise(vec2(vPosW.x * 0.45 + vPosW.z * 0.45, vPosW.y * 1.4 + uTime * 3.8));
        float layerW = mix(0.46, 1.0, vLayer);
        float a = edge * axial * nearCamFade * mist * uOpacity * layerW;

        vec3 col = mix(uColor, vec3(1.18, 1.12, 1.02), vLayer * 0.45 * vUv.y);
        gl_FragColor = vec4(col * a, a);
      }
    `
  });
  return _sharedBeamMat;
}

function buildDualLayerBeamGeo(xs, y, z, beamLen, radiusScale = 1.0) {
  const parts = [];
  for (const x of xs) {
    // Outer soft atmospheric mist scatter cone
    const outer = new THREE.CylinderGeometry(0.18 * radiusScale, 2.75 * radiusScale, beamLen, 14, 1, true);
    outer.rotateX(-Math.PI * 0.5);
    const outerP = prepGeo(outer, m4(x, y, z + beamLen * 0.5, 0.042, Math.sign(x) * 0.025, 0));
    const outerL = new Float32Array(outerP.attributes.position.count).fill(0.0);
    outerP.setAttribute('aBeamLayer', new THREE.BufferAttribute(outerL, 1));
    parts.push(outerP);

    // Inner bright focused projector core cone
    const inner = new THREE.CylinderGeometry(0.10 * radiusScale, 1.18 * radiusScale, beamLen * 0.86, 12, 1, true);
    inner.rotateX(-Math.PI * 0.5);
    const innerP = prepGeo(inner, m4(x, y, z + beamLen * 0.43, 0.036, Math.sign(x) * 0.018, 0));
    const innerL = new Float32Array(innerP.attributes.position.count).fill(1.0);
    innerP.setAttribute('aBeamLayer', new THREE.BufferAttribute(innerL, 1));
    parts.push(innerP);
  }
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

// --- Soft Photographic Crimson Tail-Light Motion-Blur Streaks (2.4-3.6m, Strictly Aft of Rear Bumper!) ---
const RIBBON_SEGS = 14;
let _sharedRibbonMat = null;
function getTailRibbonMaterial() {
  if (_sharedRibbonMat) return _sharedRibbonMat;
  _sharedRibbonMat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColorCore: { value: new THREE.Color(2.15, 0.05, 0.055) },
      uColorEdge: { value: new THREE.Color(1.25, 0.014, 0.022) },
      uIntensity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorCore;
      uniform vec3 uColorEdge;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        // vUv.x: 1.0 at rear tail lens -> 0.0 at 2.5-3.6m aft (velvety shutter-blur fade, zero laser wire!)
        float u = clamp(vUv.x, 0.0, 1.0);
        float along = pow(max(u, 0.0001), 3.0) * smoothstep(0.0, 0.24, u) * smoothstep(1.0, 0.92, u);
        float across = abs(vUv.y - 0.5) * 2.0;
        float core = exp(-across * across * 3.8);
        float halo = exp(-across * across * 1.35);
        vec3 col = mix(uColorEdge, uColorCore, core * 0.72);
        float alpha = clamp((core * 0.48 + halo * 0.42) * along * uIntensity, 0.0, 0.85);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `
  });
  return _sharedRibbonMat;
}

function createTailLightRibbons(isPlayer = false) {
  const group = new THREE.Group();
  group.frustumCulled = false;
  group.userData.skipWireframe = true;

  const mat = getTailRibbonMaterial().clone();
  const ribbons = [];
  const _wPos = new THREE.Vector3();

  for (let side = 0; side < 2; side++) {
    const vertCount = RIBBON_SEGS * 4;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];
    for (let plane = 0; plane < 2; plane++) {
      const baseV = plane * RIBBON_SEGS * 2;
      for (let i = 0; i < RIBBON_SEGS; i++) {
        const u = 1.0 - i / (RIBBON_SEGS - 1);
        const vi = baseV + i * 2;
        uvs[(vi + 0) * 2 + 0] = u;
        uvs[(vi + 0) * 2 + 1] = 0.0;
        uvs[(vi + 1) * 2 + 0] = u;
        uvs[(vi + 1) * 2 + 1] = 1.0;
        if (i < RIBBON_SEGS - 1) {
          const a = vi;
          const b = vi + 1;
          const c = vi + 2;
          const d = vi + 3;
          indices.push(a, b, c, b, d, c);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.userData.skipWireframe = true;
    group.add(mesh);

    const pts = [];
    for (let i = 0; i < RIBBON_SEGS; i++) {
      pts.push({ x: 0, y: -50, z: 0, h: 0.075, rx: 1, rz: 0 });
    }
    ribbons.push({ geo, mesh, positions, pts, initialized: false });
  }

  let sampleAccum = 0;

  function reset() {
    for (const r of ribbons) {
      r.initialized = false;
      for (let i = 0; i < RIBBON_SEGS; i++) {
        r.pts[i].y = -50;
      }
      r.positions.fill(0);
      r.geo.attributes.position.needsUpdate = true;
    }
  }

  function update(root, chassisRig, tailXs, tailY, tailZ, speed, driftFactor, braking, nitro, isWrecked, dt) {
    if (isWrecked || speed < 7.5) {
      group.visible = false;
      return;
    }
    group.visible = true;

    const speedFactor = Math.min(1.0, Math.max(0.0, (speed - 10.0) / 24.0));
    const drama = Math.min(1.15, 0.24 * speedFactor + driftFactor * 0.55 + (braking ? 0.34 : 0.0) + nitro * 0.45);
    mat.uniforms.uIntensity.value = (isPlayer ? 0.56 : 0.32) * Math.max(0.10 * speedFactor, drama);
    if (nitro > 0.2) {
      mat.uniforms.uColorCore.value.setRGB(2.45, 0.11, 0.055);
    } else {
      mat.uniforms.uColorCore.value.setRGB(2.15, 0.05, 0.055);
    }

    // Soft photographic bloom width & capped 2.2-3.6m aft trail span (ZERO infinite laser lines!)
    const halfH = (isPlayer ? 0.095 : 0.070) * (1.0 + driftFactor * 0.28 + (braking ? 0.16 : 0.0) + nitro * 0.20);
    const maxTrailLen = isPlayer
      ? (1.95 + speedFactor * 1.15 + nitro * 0.48)
      : (1.40 + speedFactor * 0.85);
    const segStep = maxTrailLen / (RIBBON_SEGS - 1);

    sampleAccum += dt;
    const stepNow = sampleAccum >= 0.012;
    if (stepNow) sampleAccum = 0;

    // Update root's world matrix FIRST so chassisRig.matrixWorld is 100% locked to the current frame!
    root.updateMatrixWorld(true);
    const mEl = chassisRig.matrixWorld.elements;
    const rLen = Math.hypot(mEl[0], mEl[2]) || 1;
    const rightX = mEl[0] / rLen; // +X car left/right basis
    const rightZ = mEl[2] / rLen;
    const fLen = Math.hypot(mEl[8], mEl[10]) || 1;
    const fwdX = mEl[8] / fLen;   // +Z car forward basis
    const fwdZ = mEl[10] / fLen;

    for (let s = 0; s < 2; s++) {
      const r = ribbons[s];
      // Anchor slightly aft of the taillight lens so trail never intersects rear bodywork
      _wPos.set(tailXs[s], tailY, tailZ - 0.08).applyMatrix4(chassisRig.matrixWorld);

      if (!r.initialized) {
        for (let i = 0; i < RIBBON_SEGS; i++) {
          const back = i * segStep * 0.55;
          r.pts[i].x = _wPos.x - fwdX * back;
          r.pts[i].y = _wPos.y;
          r.pts[i].z = _wPos.z - fwdZ * back;
          r.pts[i].h = halfH;
          r.pts[i].rx = rightX;
          r.pts[i].rz = rightZ;
        }
        r.initialized = true;
      } else {
        const dx = _wPos.x - r.pts[0].x;
        const dy = _wPos.y - r.pts[0].y;
        const dz = _wPos.z - r.pts[0].z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > 36.0) {
          for (let i = 0; i < RIBBON_SEGS; i++) {
            const back = i * segStep * 0.55;
            r.pts[i].x = _wPos.x - fwdX * back;
            r.pts[i].y = _wPos.y;
            r.pts[i].z = _wPos.z - fwdZ * back;
            r.pts[i].h = halfH;
            r.pts[i].rx = rightX;
            r.pts[i].rz = rightZ;
          }
        } else if (stepNow && distSq > 0.004) {
          for (let i = RIBBON_SEGS - 1; i > 0; i--) {
            r.pts[i].x = r.pts[i - 1].x;
            r.pts[i].y = r.pts[i - 1].y;
            r.pts[i].z = r.pts[i - 1].z;
            r.pts[i].h = r.pts[i - 1].h * 0.97;
            r.pts[i].rx = r.pts[i - 1].rx;
            r.pts[i].rz = r.pts[i - 1].rz;
          }
          r.pts[0].x = _wPos.x;
          r.pts[0].y = _wPos.y;
          r.pts[0].z = _wPos.z;
          r.pts[0].h = halfH;
          r.pts[0].rx = rightX;
          r.pts[0].rz = rightZ;
        } else {
          r.pts[0].x = _wPos.x;
          r.pts[0].y = _wPos.y;
          r.pts[0].z = _wPos.z;
          r.pts[0].h = halfH;
          r.pts[0].rx = rightX;
          r.pts[0].rz = rightZ;
        }

        // STRICT AFT-ONLY PROJECTION & MAX-LENGTH CAP:
        // Guarantees NO taillight streak EVER slices forward past the rear bumper/door or stretches > 3.6m!
        let cumDist = 0;
        for (let i = 1; i < RIBBON_SEGS; i++) {
          const prev = r.pts[i - 1];
          const pt = r.pts[i];
          // Clamp segment spacing to segStep so total length never exceeds maxTrailLen
          const sx = pt.x - prev.x;
          const sy = pt.y - prev.y;
          const sz = pt.z - prev.z;
          const slen = Math.hypot(sx, sy, sz);
          if (slen > segStep) {
            const inv = segStep / slen;
            pt.x = prev.x + sx * inv;
            pt.y = prev.y + sy * inv;
            pt.z = prev.z + sz * inv;
          }
          cumDist += Math.min(slen, segStep);

          // Project into car's local (right, fwd) frame anchored at taillight lens
          const ox = pt.x - _wPos.x;
          const oz = pt.z - _wPos.z;
          let localFwd = ox * fwdX + oz * fwdZ;
          let localLat = ox * rightX + oz * rightZ;

          // Force every trailing point strictly behind the rear bumper plane (localFwd <= -minAft)
          const minAft = Math.max(0.05, i * segStep * 0.35);
          if (localFwd > -minAft) localFwd = -minAft;
          // Limit lateral sweep cone so drifts curve naturally aft instead of sweeping across the side flank!
          const maxLat = Math.abs(localFwd) * 0.58;
          if (localLat > maxLat) localLat = maxLat;
          else if (localLat < -maxLat) localLat = -maxLat;

          pt.x = _wPos.x + fwdX * localFwd + rightX * localLat;
          pt.z = _wPos.z + fwdZ * localFwd + rightZ * localLat;
          pt.y = Math.max(0.32, _wPos.y * (1.0 - (i / RIBBON_SEGS) * 0.14));
          // Slightly blend trail width to stay soft
          if (cumDist > maxTrailLen) {
            pt.h *= 0.6;
          }
        }
      }

      const posArr = r.positions;
      const baseHPlane = RIBBON_SEGS * 2;
      for (let i = 0; i < RIBBON_SEGS; i++) {
        const pt = r.pts[i];
        const frac = i / (RIBBON_SEGS - 1);
        const taper = 1.0 - frac * 0.58;
        const h = pt.h * taper;
        // Plane 0: Vertical soft glow ribbon
        const v0 = (i * 2 + 0) * 3;
        const v1 = (i * 2 + 1) * 3;
        posArr[v0 + 0] = pt.x;
        posArr[v0 + 1] = pt.y - h;
        posArr[v0 + 2] = pt.z;
        posArr[v1 + 0] = pt.x;
        posArr[v1 + 1] = pt.y + h;
        posArr[v1 + 2] = pt.z;
        // Plane 1: Horizontal soft glow ribbon
        const h0 = (baseHPlane + i * 2 + 0) * 3;
        const h1 = (baseHPlane + i * 2 + 1) * 3;
        posArr[h0 + 0] = pt.x - pt.rx * h * 1.25;
        posArr[h0 + 1] = pt.y;
        posArr[h0 + 2] = pt.z - pt.rz * h * 1.25;
        posArr[h1 + 0] = pt.x + pt.rx * h * 1.25;
        posArr[h1 + 1] = pt.y;
        posArr[h1 + 2] = pt.z + pt.rz * h * 1.25;
      }
      r.geo.attributes.position.needsUpdate = true;
    }
  }

  function dispose() {
    for (const r of ribbons) r.geo.dispose();
    mat.dispose();
  }

  return { group, reset, update, dispose };
}

// --- Shared Automotive Trim Materials ---
let _sharedCarMats = null;
function getSharedCarMaterials(giRuntime, v2Assets) {
  if (_sharedCarMats) return _sharedCarMats;

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f6fc,
    metalness: 0.98,
    roughness: 0.05,
    clearcoat: 0.45,
    clearcoatRoughness: 0.05,
    envMapIntensity: 2.55
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d16,
    metalness: 0.16,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
    envMapIntensity: 2.45
  });

  const clearLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2ff,
    metalness: 0.06,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    envMapIntensity: 2.0
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x101218,
    metalness: 0.08,
    roughness: 0.80,
    envMapIntensity: 0.55
  });

  // Tactile molded rubber tire sidewall grain & shoulder groove texture (visible up close in Macro Wheel!)
  const tireBumpCanvas = document.createElement('canvas');
  tireBumpCanvas.width = 256;
  tireBumpCanvas.height = 256;
  const tbCtx = tireBumpCanvas.getContext('2d');
  tbCtx.fillStyle = '#787878';
  tbCtx.fillRect(0, 0, 256, 256);
  // Subtle concentric vulcanized tread/shoulder ribs & fine rubber stipple
  for (let y = 0; y < 256; y += 6) {
    tbCtx.fillStyle = y % 12 === 0 ? 'rgba(205,205,205,0.22)' : 'rgba(35,35,35,0.24)';
    tbCtx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 8) {
    tbCtx.fillStyle = 'rgba(185,185,185,0.16)';
    tbCtx.fillRect(x, 0, 2, 256);
  }
  for (let i = 0; i < 1600; i++) {
    const shade = 92 + ((i * 53) % 72);
    tbCtx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
    tbCtx.fillRect((i * 79) % 256, (i * 137) % 256, 2, 2);
  }
  const tireBumpTex = new THREE.CanvasTexture(tireBumpCanvas);
  tireBumpTex.wrapS = THREE.RepeatWrapping;
  tireBumpTex.wrapT = THREE.RepeatWrapping;
  tireBumpTex.repeat.set(4, 4);
  tireBumpTex.needsUpdate = true;

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    metalness: 0.04,
    roughness: 0.56,
    bumpMap: tireBumpTex,
    bumpScale: 0.014,
    roughnessMap: tireBumpTex,
    envMapIntensity: 0.78
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xe81e18,
    metalness: 0.42,
    roughness: 0.22,
    envMapIntensity: 1.35
  });

  const gunmetalBarrelMat = new THREE.MeshStandardMaterial({
    color: 0x2c3440,
    metalness: 0.90,
    roughness: 0.28,
    envMapIntensity: 1.75
  });
  if (v2Assets?.textures?.glbVehicleSteel) {
    gunmetalBarrelMat.normalMap = v2Assets.textures.glbVehicleSteel.normalMap;
    gunmetalBarrelMat.normalScale = new THREE.Vector2(0.22, 0.22);
    gunmetalBarrelMat.roughnessMap = v2Assets.textures.glbVehicleSteel.roughnessMap;
  }

  if (giRuntime) {
    attachSHProbeGI(tireMat, giRuntime, {
      cacheKey: 'ba-v3-tire-sh-v1',
      giScale: 1.05,
      specBounceScale: 0.30,
      ambientKeep: 0.42,
      iblKeep: 0.82
    });
    attachSHProbeGI(gunmetalBarrelMat, giRuntime, {
      cacheKey: 'ba-v3-barrel-sh-v1',
      giScale: 1.12,
      specBounceScale: 0.44,
      ambientKeep: 0.40,
      iblKeep: 0.88
    });
  }

  _sharedCarMats = {
    chromeMat,
    glassMat,
    clearLensMat,
    interiorMat,
    tireMat,
    caliperMat,
    gunmetalBarrelMat
  };
  return _sharedCarMats;
}

// --- Silky Mach-Diamond Nitro Plasma Afterburner Plume (Zero Cartoon Polygon Edges!) ---
let _sharedNitroGeo = null;
function createNitroFlameMesh() {
  if (!_sharedNitroGeo) {
    _sharedNitroGeo = new THREE.CylinderGeometry(0.015, 0.12, 1.05, 14, 1, true);
    _sharedNitroGeo.rotateX(Math.PI * 0.5); // Wide nozzle base at z=0, soft tip pointing -Z
    _sharedNitroGeo.translate(0, 0, -0.525);
  }
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uIntensity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 V = normalize(cameraPosition - vPosW);
        float edge = pow(max(0.0001, abs(dot(normalize(vNormalW), V))), 2.25);
        // vUv.y: 0.0 at nozzle -> 1.0 at exhaust plume tip
        float baseFade = smoothstep(0.0, 0.14, vUv.y);
        float tipFade = pow(max(0.0001, 1.0 - vUv.y), 1.55);
        float diamonds = 0.65 + 0.35 * sin(vUv.y * 22.0 - uTime * 42.0);
        float alpha = edge * baseFade * tipFade * diamonds * uIntensity * 0.78;
        if (alpha < 0.005) discard;
        // Hot sapphire-white Mach core fading into fiery amber-crimson exhaust plasma!
        vec3 core = vec3(1.4, 2.2, 4.2);
        vec3 mid  = vec3(3.4, 1.25, 0.25);
        vec3 tail = vec3(2.4, 0.28, 0.05);
        vec3 col = mix(core, mid, smoothstep(0.08, 0.42, vUv.y));
        col = mix(col, tail, smoothstep(0.45, 0.92, vUv.y));
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `
  });
  const mesh = new THREE.Mesh(_sharedNitroGeo, mat);
  mesh.visible = false;
  mesh.renderOrder = 6;
  mesh.userData.skipWireframe = true;
  return mesh;
}

/**
 * Builds a gleaming CC BY 4.0 Sketchfab Hero Coupe (`porsche` default, `rx7`, `tiara`) or sculpted
 * Blender 4.5 Muscle Interceptor (`muscle` for heavy bruisers/boss), complete with grounded
 * spinning/steering wheels, glowing red thermal brake rotors, dual-layer volumetric headlight cones,
 * and world-space HDR crimson tail-light ribbon streaks!
 */
export function createArmoredVehicleMesh(type = 'player', giRuntime = null, options = {}) {
  const activeGI = giRuntime || _defaultGIRuntime;
  const v2Assets = _defaultV2Assets;
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.player;
  const s = spec.modelScale || 1.08;
  const pivotY = spec.rideHeight;

  // Choose model & livery
  let livery;
  let modelKey;
  if (type === 'player') {
    const reqKey = options.modelKey || 'porsche';
    livery = HERO_FLEET.find((h) => h.key === reqKey) || HERO_FLEET[0];
    modelKey = livery.key;
  } else if (type === 'juggernaut') {
    livery = BOSS_LIVERY;
    modelKey = 'muscle';
  } else if (type === 'bruiser') {
    const base = RIVAL_DERBY_LIVERIES[_rivalLiveryCursor % RIVAL_DERBY_LIVERIES.length];
    _rivalLiveryCursor++;
    livery = { ...base, modelKey: 'muscle' };
    modelKey = 'muscle';
  } else {
    livery = RIVAL_DERBY_LIVERIES[_rivalLiveryCursor % RIVAL_DERBY_LIVERIES.length];
    _rivalLiveryCursor++;
    modelKey = livery.modelKey || 'rx7';
  }

  const isSketchfab = modelKey in SKETCHFAB_BA_CONFIGS;
  const sfCfg = isSketchfab ? SKETCHFAB_BA_CONFIGS[modelKey] : null;

  const root = new THREE.Group();

  // Chassis suspension rig (pitches/rolls/heaves around suspension roll center `pivotY`)
  const chassisRig = new THREE.Group();
  chassisRig.rotation.order = 'YXZ';
  chassisRig.position.y = pivotY;
  root.add(chassisRig);

  // Detached grounded wheel rig at Y = 0
  const wheelRig = new THREE.Group();
  if (!isSketchfab) {
    wheelRig.rotation.y = Math.PI;
    wheelRig.scale.setScalar(s);
  }
  root.add(wheelRig);

  // Body pivot inside chassisRig (cancels pivotY so rest height = Y=0)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, -pivotY, 0);
  if (!isSketchfab) {
    bodyPivot.rotation.y = Math.PI;
    bodyPivot.scale.setScalar(s);
  }
  chassisRig.add(bodyPivot);

  // Grounded elliptical Contact AO shadow
  const contactShadow = createContactShadowMesh(
    isSketchfab ? 2.15 : 2.04 * s,
    isSketchfab ? 4.85 : 4.86 * s
  );
  root.add(contactShadow);

  // --- Per-Vehicle Automotive PBR Materials ---
  const sharedMats = getSharedCarMaterials(activeGI, v2Assets);
  const basePaintCol = new THREE.Color(livery.paintHex);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: basePaintCol.clone(),
    metalness: livery.metalness,
    roughness: livery.roughness,
    clearcoat: livery.clearcoat,
    clearcoatRoughness: livery.clearcoatRoughness,
    iridescence: livery.iridescence || 0.0,
    iridescenceIOR: 1.36,
    iridescenceThicknessRange: [180, 380],
    envMapIntensity: type === 'player' ? 2.65 : 2.15,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0
  });

  const steelRamMat = new THREE.MeshStandardMaterial({
    color: livery.steelHex,
    metalness: 0.88,
    roughness: type === 'player' ? 0.30 : 0.42,
    envMapIntensity: 1.65
  });
  if (v2Assets?.textures?.glbVehicleSteel) {
    steelRamMat.normalMap = v2Assets.textures.glbVehicleSteel.normalMap;
    steelRamMat.normalScale = new THREE.Vector2(0.28, 0.28);
    steelRamMat.roughnessMap = v2Assets.textures.glbVehicleSteel.roughnessMap;
  }

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: livery.rimHex,
    metalness: 0.95,
    roughness: type === 'player' ? 0.11 : 0.18,
    clearcoat: 0.55,
    clearcoatRoughness: 0.06,
    envMapIntensity: 2.35
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ea,
    roughness: 0.05,
    metalness: 0.05,
    emissive: spec.headlightColor.clone(),
    emissiveIntensity: 1.35,
    toneMapped: true
  });

  const taillightMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c0609,
    roughness: 0.06,
    metalness: 0.06,
    clearcoat: 1.0,
    emissive: new THREE.Color(2.45, 0.07, 0.08),
    emissiveIntensity: 1.25,
    toneMapped: true
  });

  // Glowing thermal carbon-ceramic brake rotor disc material (visible inside wheels!)
  const rotorGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.6, 0.48, 0.08),
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  if (activeGI) {
    attachSHProbeGI(paintMat, activeGI, {
      cacheKey: 'ba-v3-paint-sh-v1',
      giScale: 1.08,
      specBounceScale: 0.42,
      ambientKeep: 0.52,
      iblKeep: 1.0 // Full golden-dusk + cobalt PMREM reflections on clearcoat!
    });
    attachSHProbeGI(steelRamMat, activeGI, {
      cacheKey: 'ba-v3-steel-sh-v1',
      giScale: 1.08,
      specBounceScale: 0.42,
      ambientKeep: 0.44,
      iblKeep: 0.88
    });
    attachSHProbeGI(rimMat, activeGI, {
      cacheKey: 'ba-v3-rim-sh-v1',
      giScale: 1.05,
      specBounceScale: 0.44,
      ambientKeep: 0.48,
      iblKeep: 0.96
    });
  }

  const localDisposableMats = [paintMat, steelRamMat, rimMat, headlightMat, taillightMat, rotorGlowMat, contactShadow.material];
  const localDisposableGeos = [];
  const brakeMats = [{
    mat: taillightMat,
    base: new THREE.Color(2.45, 0.07, 0.08),
    boost: new THREE.Color(4.45, 0.14, 0.12)
  }];

  // --- Bold Dual-Layer Volumetric Headlight Cones ---
  const beamLen = type === 'juggernaut' ? 26.0 : (type === 'player' ? 23.0 : 18.5);
  const hlXs = isSketchfab ? sfCfg.headXs : [-0.62 * s, 0.62 * s];
  const hlY = (isSketchfab ? sfCfg.headY : 0.58 * s) - pivotY;
  const hlZ = isSketchfab ? sfCfg.headZ : 2.24 * s;
  const beamGeo = buildDualLayerBeamGeo(hlXs, hlY, hlZ, beamLen, isSketchfab ? 1.02 : s);
  const beamMat = getHeadlightBeamMaterial().clone();
  beamMat.uniforms.uColor.value.copy(spec.beamColor);
  beamMat.uniforms.uOpacity.value = type === 'juggernaut' ? 0.28 : (type === 'player' ? 0.24 : 0.17);
  localDisposableGeos.push(beamGeo);
  localDisposableMats.push(beamMat);

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.renderOrder = 5;
  beamMesh.userData.skipWireframe = true;
  chassisRig.add(beamMesh);

  // --- Long Glowing Crimson Tail-Light Ribbon Streaks (World Space, Attached to Scene by physics.js!) ---
  const tailXs = isSketchfab ? sfCfg.tailXs : [-0.66 * s, 0.66 * s];
  const tailY = (isSketchfab ? sfCfg.tailY : 0.66 * s) - pivotY;
  const tailZ = isSketchfab ? sfCfg.tailZ : -2.38 * s;
  const tailRibbons = createTailLightRibbons(type === 'player');

  // --- Player Flak Autocannons & Exhaust Nitro Afterburners ---
  const flakBarrels = [];
  const muzzleFlashes = [];
  const nitroFlames = [];
  const flakBaseZ = isSketchfab ? sfCfg.flakZ : 0.84 * s;

  if (type === 'player') {
    const barrelGeo = getFlakBarrelGeo();
    const flashGeo = new THREE.ConeGeometry(0.11, 0.52, 7, 1, true);
    flashGeo.rotateX(Math.PI * 0.5);
    flashGeo.translate(0, 0, 0.26);
    const flashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.25, 0.34),
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    localDisposableGeos.push(flashGeo);
    localDisposableMats.push(flashMat);

    const fXs = isSketchfab ? sfCfg.flakXs : [-0.53 * s, 0.53 * s];
    const fY = (isSketchfab ? sfCfg.flakY : 0.865 * s) - pivotY;
    const exXs = isSketchfab ? sfCfg.exhaustXs : [-0.54 * s, 0.54 * s];
    const exY = (isSketchfab ? sfCfg.exhaustY : 0.28 * s) - pivotY;
    const exZ = isSketchfab ? sfCfg.exhaustZ : -2.32 * s;

    for (let i = 0; i < 2; i++) {
      const barrel = new THREE.Mesh(barrelGeo, sharedMats.gunmetalBarrelMat);
      barrel.position.set(fXs[i], fY, flakBaseZ);
      barrel.scale.setScalar(isSketchfab ? 0.68 : 1.0);
      barrel.castShadow = true;
      chassisRig.add(barrel);
      flakBarrels.push(barrel);

      const flash = new THREE.Mesh(flashGeo, flashMat);
      flash.position.set(fXs[i], fY, flakBaseZ + (isSketchfab ? 0.62 : 0.96));
      flash.visible = false;
      flash.userData.skipWireframe = true;
      chassisRig.add(flash);
      muzzleFlashes.push(flash);

      const flame = createNitroFlameMesh();
      flame.position.set(exXs[i], exY, exZ);
      chassisRig.add(flame);
      nitroFlames.push(flame);
      localDisposableMats.push(flame.material);
    }
  } else if (type === 'juggernaut') {
    const bossArmorParts = [];
    for (const sx of [-1, 1]) {
      bossArmorParts.push(
        prepGeo(
          extrudePlanProfile(
            [
              [sx * 0.14, 3.35],
              [sx * 1.66, 3.18],
              [sx * 1.56, 4.02],
              [sx * 0.34, 4.46]
            ],
            0.96,
            0.06
          ),
          m4(0, 0.52 - pivotY, 0)
        )
      );
      const stack = new THREE.CylinderGeometry(0.14, 0.18, 2.35, 10);
      bossArmorParts.push(prepGeo(stack, m4(sx * 1.52, 1.88 - pivotY, -0.58)));

      const flame = createNitroFlameMesh();
      flame.position.set(sx * 1.52, 3.06 - pivotY, -0.58);
      flame.rotation.x = Math.PI * 0.5;
      flame.scale.set(1.25, 1.25, 1.15);
      chassisRig.add(flame);
      nitroFlames.push(flame);
      localDisposableMats.push(flame.material);
    }
    const bossArmorGeo = mergeGeometries(bossArmorParts, false);
    for (const g of bossArmorParts) g.dispose();
    localDisposableGeos.push(bossArmorGeo);
    const bossArmorMesh = new THREE.Mesh(bossArmorGeo, steelRamMat);
    bossArmorMesh.castShadow = true;
    bossArmorMesh.receiveShadow = true;
    chassisRig.add(bossArmorMesh);

    const roofBarGeo = new THREE.BoxGeometry(1.78, 0.16, 0.16);
    localDisposableGeos.push(roofBarGeo);
    const roofBar = new THREE.Mesh(roofBarGeo, headlightMat);
    roofBar.position.set(0, 1.44 * s - pivotY, 0.34 * s);
    chassisRig.add(roofBar);
  }

  // --- Mount GLB Model (Sketchfab CC BY 4.0 OR Blender 4.5 Muscle Interceptor) ---
  const wheelEntries = []; // { steerNode, spinNode, front, baseY, spinSign }
  let disposed = false;
  let lastState = null;

  function applySketchfabGLB(gltf) {
    if (disposed || !gltf?.scene) return;
    const cfg = sfCfg;
    const clone = gltf.scene.clone(true);

    // Isolated identity normalization stage -> exact y=0 grounding & +Z forward!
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

    clone.traverse((child) => {
      if (!child.isMesh) return;
      const meshName = child.name || '';
      const parentName = child.parent?.name || '';
      const nodeTag = `${parentName} ${meshName}`;
      const origMat = child.material;
      const matName = origMat?.name || '';

      child.castShadow = true;
      child.receiveShadow = true;

      if (modelKey === 'porsche') {
        if (matName === 'Material.001') {
          child.material = paintMat;
          return;
        }
        if (matName === 'Material.006') {
          // Iconic full-width Porsche 930 Turbo crimson lightbar!
          child.material = taillightMat;
          child.castShadow = false;
          return;
        }
        if (matName === 'Material.011') {
          const m = new THREE.MeshStandardMaterial({
            color: 0x451a04,
            roughness: 0.12,
            emissive: new THREE.Color(1.45, 0.52, 0.05),
            emissiveIntensity: 1.05
          });
          localDisposableMats.push(m);
          child.material = m;
          child.castShadow = false;
          return;
        }
        if (matName === 'Material.012') {
          const m = new THREE.MeshStandardMaterial({
            color: 0x9aa6b5,
            roughness: 0.14,
            emissive: new THREE.Color(0.50, 0.54, 0.62),
            emissiveIntensity: 0.65
          });
          localDisposableMats.push(m);
          child.material = m;
          child.castShadow = false;
          return;
        }
        if (matName === 'Material.013') {
          child.material = headlightMat;
          child.castShadow = false;
          return;
        }
        if (matName === 'Material.010') {
          const m = new THREE.MeshStandardMaterial({
            color: 0xffb030,
            roughness: 0.10,
            emissive: new THREE.Color(1.65, 0.72, 0.08),
            emissiveIntensity: 1.05
          });
          localDisposableMats.push(m);
          child.material = m;
          child.castShadow = false;
          return;
        }
        if (matName === 'Material.014') {
          child.material = sharedMats.glassMat;
          child.castShadow = false;
          child.renderOrder = 2;
          return;
        }
        if (matName === 'Material.005') {
          child.material = rimMat;
          return;
        }
        if (matName === 'Material.008') {
          child.material = sharedMats.tireMat;
          return;
        }
        const m = origMat.clone();
        if ('transmission' in m) m.transmission = 0;
        if (matName === 'Material.007') {
          m.roughness = 0.14;
          m.metalness = 0.90;
          m.envMapIntensity = 2.05;
        } else if (matName === 'Material.002') {
          m.color.setHex(0x161b24);
          m.roughness = 0.34;
          m.metalness = 0.52;
          m.envMapIntensity = 1.45;
        } else {
          m.envMapIntensity = 1.35;
        }
        localDisposableMats.push(m);
        child.material = m;
        return;
      }

      if (modelKey === 'rx7') {
        if (matName === 'Material.007') {
          child.material = paintMat;
          return;
        }
        if (matName === 'Material.017') {
          child.material = taillightMat;
          child.castShadow = false;
          return;
        }
        if (matName === 'Material.018') {
          const m = new THREE.MeshStandardMaterial({
            color: 0x3b1204,
            roughness: 0.12,
            emissive: new THREE.Color(1.45, 0.50, 0.06),
            emissiveIntensity: 1.05
          });
          localDisposableMats.push(m);
          child.material = m;
          child.castShadow = false;
          return;
        }
        if (matName === 'Material.016') {
          const m = new THREE.MeshPhysicalMaterial({
            color: 0x220408,
            roughness: 0.06,
            metalness: 0.08,
            clearcoat: 1.0,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
            envMapIntensity: 2.0
          });
          localDisposableMats.push(m);
          child.material = m;
          child.castShadow = false;
          child.renderOrder = 2;
          return;
        }
        if (matName === 'Material.002' || matName === 'Material.008') {
          child.material = headlightMat;
          child.castShadow = false;
          return;
        }
        if (matName === 'Material.003') {
          child.material = sharedMats.glassMat;
          child.castShadow = false;
          child.renderOrder = 2;
          return;
        }
        if (matName === 'Material.014') {
          child.material = rimMat;
          return;
        }
        const m = origMat.clone();
        if ('transmission' in m) m.transmission = 0;
        if (matName === 'Material.011') {
          m.roughness = 0.56;
          m.metalness = 0.06;
        } else if (matName === 'Material.009' || matName === 'Material.006') {
          m.roughness = 0.28;
          m.metalness = 0.65;
          m.envMapIntensity = 1.65;
        }
        localDisposableMats.push(m);
        child.material = m;
        return;
      }

      if (modelKey === 'tiara') {
        if (matName === 'TiaraGT83_Bodymat') {
          child.material = paintMat;
          return;
        }
        if (nodeTag.includes('Brakelights')) {
          const m = origMat.clone();
          m.roughness = 0.06;
          m.metalness = 0.06;
          m.emissive = new THREE.Color(2.65, 0.06, 0.08);
          if (m.map) m.emissiveMap = m.map;
          m.emissiveIntensity = 1.85;
          localDisposableMats.push(m);
          child.material = m;
          child.castShadow = false;
          brakeMats.push({
            mat: m,
            base: new THREE.Color(2.65, 0.06, 0.08),
            boost: new THREE.Color(4.5, 0.14, 0.12)
          });
          return;
        }
        if (nodeTag.includes('Headlights') && !nodeTag.includes('Headlight_Glass')) {
          const m = origMat.clone();
          m.roughness = 0.05;
          m.emissive = spec.headlightColor.clone();
          if (m.map) m.emissiveMap = m.map;
          m.emissiveIntensity = 1.45;
          localDisposableMats.push(m);
          child.material = m;
          child.castShadow = false;
          return;
        }
        if (nodeTag.includes('Headlight_Glass')) {
          child.material = sharedMats.clearLensMat;
          child.castShadow = false;
          child.renderOrder = 2;
          return;
        }
        if (matName === 'UCB_Lights_and_Glass_Transperent') {
          child.material = sharedMats.glassMat;
          child.castShadow = false;
          child.renderOrder = 2;
          return;
        }
        if (nodeTag.includes('Blinkers')) {
          const m = origMat.clone();
          m.roughness = 0.10;
          m.emissive = new THREE.Color(1.25, 0.48, 0.05);
          if (m.map) m.emissiveMap = m.map;
          m.emissiveIntensity = 1.0;
          localDisposableMats.push(m);
          child.material = m;
          child.castShadow = false;
          return;
        }
        const m = origMat.clone();
        if ('transmission' in m) m.transmission = 0;
        if (matName === 'UCB_BOTTOM') {
          m.envMapIntensity = 1.45;
          m.roughness = Math.min(m.roughness ?? 0.5, 0.44);
        } else if (matName === 'RB1c_Tire_1k') {
          m.envMapIntensity = 1.55;
        } else if (matName === 'Numberplates_Misk_U' || matName === 'Carbadges_misc_U') {
          m.depthWrite = false;
          child.renderOrder = 1;
          child.castShadow = false;
        }
        localDisposableMats.push(m);
        child.material = m;
      }
    });

    // Exact sub-millimeter X-symmetry centering before wheel extraction so left/right lamps & wheels are 100% symmetric!
    const symBox = new THREE.Box3().setFromObject(stageBody);
    const symCenter = new THREE.Vector3();
    symBox.getCenter(symCenter);
    if (Number.isFinite(symCenter.x) && Math.abs(symCenter.x) > 0.002) {
      normRoot.position.x -= symCenter.x;
      stage.updateMatrixWorld(true);
    }

    // Extract all 4 wheel nodes into clean grounded steerPivot -> spinHub groups + glowing red brake discs!
    // Uses exact world-vertex minY/maxY scan (zero Box3 AABB corner expansion!) so ALL 4 tires on Porsche 930,
    // Mazda RX-7 FD & Tiara GT '83 sit strictly flush at y = 0.0000m!
    const wheelCenter = new THREE.Vector3();
    const _vScan = new THREE.Vector3();
    let minTireY = Infinity;

    stage.updateMatrixWorld(true);
    for (let i = 0; i < cfg.wheels.length; i++) {
      const info = cfg.wheels[i];
      const wheelNode =
        clone.getObjectByName(info.name) ||
        clone.getObjectByName(info.name.replace(/\./g, ''));
      if (!wheelNode) continue;

      let vMinX = Infinity, vMaxX = -Infinity;
      let vMinY = Infinity, vMaxY = -Infinity;
      let vMinZ = Infinity, vMaxZ = -Infinity;
      wheelNode.traverse((m) => {
        if (!m.isMesh || !m.geometry?.attributes?.position) return;
        const pos = m.geometry.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          _vScan.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);
          if (_vScan.x < vMinX) vMinX = _vScan.x;
          if (_vScan.x > vMaxX) vMaxX = _vScan.x;
          if (_vScan.y < vMinY) vMinY = _vScan.y;
          if (_vScan.y > vMaxY) vMaxY = _vScan.y;
          if (_vScan.z < vMinZ) vMinZ = _vScan.z;
          if (_vScan.z > vMaxZ) vMaxZ = _vScan.z;
        }
      });
      if (!Number.isFinite(vMinY)) continue;

      wheelCenter.set((vMinX + vMaxX) * 0.5, (vMinY + vMaxY) * 0.5, (vMinZ + vMaxZ) * 0.5);
      const radius = (vMaxY - vMinY) * 0.5 || cfg.wheelRadius;
      const tireMinY = vMinY;
      if (tireMinY < minTireY) minTireY = tireMinY;

      // Individually ground each tire bottom strictly flush to y = 0.000 (zero hovering front/rear wheel!)
      const steerPivot = new THREE.Group();
      steerPivot.position.copy(wheelCenter);
      stageWheels.add(steerPivot);

      const spinHub = new THREE.Group();
      steerPivot.add(spinHub);

      stage.updateMatrixWorld(true);
      spinHub.attach(wheelNode);

      if (info.caliper) {
        const calNode =
          clone.getObjectByName(info.caliper) ||
          clone.getObjectByName(info.caliper.replace(/\./g, ''));
        if (calNode) steerPivot.attach(calNode);
      }

      // Shift the entire grounded wheel pivot ONCE so tire bottom sits strictly flush at y = 0.000
      steerPivot.position.y -= tireMinY;

      // Glowing thermal carbon-ceramic brake disc nestled right inside the deep alloy spokes!
      const rOuter = radius * 0.62;
      const rInner = radius * 0.34;
      const rotorGeo = new THREE.RingGeometry(rInner, rOuter, 24);
      localDisposableGeos.push(rotorGeo);
      const rotorRing = new THREE.Mesh(rotorGeo, rotorGlowMat);
      rotorRing.rotation.y = Math.PI * 0.5;
      rotorRing.position.x = wheelCenter.x >= 0 ? 0.048 : -0.048;
      rotorRing.renderOrder = 3;
      rotorRing.userData.skipWireframe = true;
      steerPivot.add(rotorRing);

      wheelEntries.push({
        steerNode: steerPivot,
        spinNode: spinHub,
        front: wheelCenter.z > 0.05,
        baseY: steerPivot.position.y,
        spinSign: 1.0
      });
    }

    // Sub-millimeter body ride-height grounding matching the 4 individually grounded tires (y = 0.000)
    if (Number.isFinite(minTireY) && Math.abs(minTireY) > 0.001) {
      stageBody.position.y -= minTireY;
    }

    bodyPivot.add(stageBody);
    wheelRig.add(stageWheels);

    if (lastState) setVisualState(lastState);
  }

  function applyMuscleGLB(gltf) {
    if (disposed || !gltf?.scene) return;
    const modelClone = gltf.scene.clone(true);
    const foundWheels = [];

    modelClone.traverse((obj) => {
      if (obj.name === 'Wheel_FL' || obj.name === 'Wheel_FR' || obj.name === 'Wheel_RL' || obj.name === 'Wheel_RR') {
        foundWheels.push(obj);
      }
      if (obj.isMesh) {
        const matName = obj.material?.name || '';
        obj.castShadow = matName !== 'car_glass' && matName !== 'headlight_glow' && matName !== 'taillight_glow';
        obj.receiveShadow = true;

        if (matName === 'car_paint') obj.material = paintMat;
        else if (matName === 'car_steel_ram') obj.material = steelRamMat;
        else if (matName === 'car_chrome') obj.material = sharedMats.chromeMat;
        else if (matName === 'car_glass') obj.material = sharedMats.glassMat;
        else if (matName === 'car_interior') obj.material = sharedMats.interiorMat;
        else if (matName === 'wheel_rim') obj.material = rimMat;
        else if (matName === 'tire_rubber') obj.material = sharedMats.tireMat;
        else if (matName === 'brake_caliper') obj.material = sharedMats.caliperMat;
        else if (matName === 'headlight_glow') obj.material = headlightMat;
        else if (matName === 'taillight_glow') obj.material = taillightMat;
      }
    });

    for (const wNode of foundWheels) {
      const localPos = wNode.position.clone();
      if (wNode.parent) wNode.parent.remove(wNode);
      wNode.position.copy(localPos);
      wNode.rotation.order = 'YXZ';
      wheelRig.add(wNode);

      const rotorGeo = new THREE.RingGeometry(0.11, 0.24, 20);
      localDisposableGeos.push(rotorGeo);
      const rotorRing = new THREE.Mesh(rotorGeo, rotorGlowMat);
      rotorRing.rotation.y = Math.PI * 0.5;
      rotorRing.position.x = localPos.x >= 0 ? -0.02 : 0.02;
      rotorRing.userData.skipWireframe = true;
      wNode.add(rotorRing);

      const isFront = wNode.name === 'Wheel_FL' || wNode.name === 'Wheel_FR';
      wheelEntries.push({
        steerNode: wNode,
        spinNode: wNode,
        front: isFront,
        baseY: localPos.y,
        spinSign: -1.0
      });
    }

    bodyPivot.add(modelClone);
    if (lastState) setVisualState(lastState);
  }

  if (v2Assets?.models) {
    if (isSketchfab) {
      const cached = v2Assets.models.getCached(sfCfg.filename);
      if (cached) {
        applySketchfabGLB(cached);
      } else {
        const prom = v2Assets.models[sfCfg.promiseKey];
        if (prom) prom.then(applySketchfabGLB).catch(() => {});
      }
    } else {
      const cached = v2Assets.models.getCached('muscle_interceptor.glb');
      if (cached) {
        applyMuscleGLB(cached);
      } else {
        v2Assets.models.musclePromise.then(applyMuscleGLB).catch(() => {});
      }
    }
  }

  let damageRatio = 0;
  let rotorHeat = 0.42;

  function setVisualState(state) {
    lastState = state;
    const {
      pitch = 0,
      roll = 0,
      heave = 0,
      spinAngle = 0,
      steerAngle = 0,
      braking = false,
      nitro = 0,
      damage = 0,
      isWrecked = false,
      barrelRecoilL = 0,
      barrelRecoilR = 0,
      muzzleFlashL = 0,
      muzzleFlashR = 0,
      hoodCamMode = false,
      speed = 0,
      slipSpeed = 0,
      dt = 0.016,
      timeSec = 0
    } = state;

    // Sprung chassis leans/squats realistically while detached wheelRig stays 100% planted flush on tarmac (y=0.000)!
    chassisRig.rotation.x = Math.max(-0.055, Math.min(0.055, pitch * 0.38));
    chassisRig.rotation.z = Math.max(-0.068, Math.min(0.068, roll * 0.32));
    chassisRig.position.y = pivotY + Math.max(-0.035, Math.min(0.055, heave * 0.24));

    for (let i = 0; i < wheelEntries.length; i++) {
      const w = wheelEntries[i];
      // Lock all 4 tire bottoms strictly flush to y = 0.000 tarmac (zero wheel lift/hover during drifts!)
      w.steerNode.position.y = w.baseY;
      w.steerNode.rotation.y = w.front ? steerAngle : 0;
      w.spinNode.rotation.x = spinAngle * w.spinSign;
    }

    // Glowing red-orange thermal brake rotor disc heat (flares brightly on drift/braking!)
    const driftFactor = Math.min(1.0, slipSpeed / 12.0);
    const targetHeat = isWrecked
      ? 0.0
      : Math.min(1.0, (braking ? 0.98 : 0.28) + driftFactor * 0.65 + (speed > 24 ? 0.14 : 0.0));
    rotorHeat += (targetHeat - rotorHeat) * Math.min(1, dt * 6.5);
    rotorGlowMat.opacity = rotorHeat * 0.85;
    rotorGlowMat.color.setRGB(
      2.2 + rotorHeat * 1.4,
      0.24 + rotorHeat * 0.48,
      0.04 + rotorHeat * 0.12
    );

    // Working calibrated HDR headlights, brake taillights & volumetric headlight cones
    beamMat.uniforms.uTime.value = timeSec;
    if (isWrecked) {
      for (const bm of brakeMats) bm.mat.emissive.setRGB(0.20, 0.03, 0.02);
      headlightMat.emissive.setRGB(0.14, 0.10, 0.06);
      beamMesh.visible = false;
    } else {
      const brakeSurge = braking || driftFactor > 0.45;
      for (const bm of brakeMats) {
        bm.mat.emissive.copy(brakeSurge ? bm.boost : bm.base);
      }
      headlightMat.emissive.copy(spec.headlightColor);
      beamMesh.visible = true;
      const baseOp = type === 'juggernaut' ? 0.34 : (type === 'player' ? 0.32 : 0.22);
      beamMat.uniforms.uOpacity.value = hoodCamMode ? 0.08 : baseOp * (nitro > 0.1 ? 1.25 : 1.0);
    }

    // Update continuous glowing crimson tail-light ribbon streaks (strictly synced to current root.matrixWorld!)
    tailRibbons.update(root, chassisRig, tailXs, tailY, tailZ, speed, driftFactor, braking, nitro, isWrecked, dt);

    // Nitro Mach-diamond exhaust plasma plumes
    for (let i = 0; i < nitroFlames.length; i++) {
      const fl = nitroFlames[i];
      if (!isWrecked && nitro > 0.05) {
        fl.visible = true;
        const jitter = 0.88 + 0.24 * Math.sin(timeSec * 58.0 + i * 2.1);
        const lenScale = (0.52 + nitro * 0.74) * jitter;
        fl.scale.set(0.76 + nitro * 0.28, 0.76 + nitro * 0.28, lenScale);
        if (fl.material.uniforms) {
          fl.material.uniforms.uTime.value = timeSec + i * 0.7;
          fl.material.uniforms.uIntensity.value = 0.65 + nitro * 0.55;
        }
      } else {
        fl.visible = false;
      }
    }

    // Player flak barrels & muzzle flashes
    if (flakBarrels.length === 2) {
      flakBarrels[0].position.z = flakBaseZ - barrelRecoilL * 0.16;
      flakBarrels[1].position.z = flakBaseZ - barrelRecoilR * 0.16;
      muzzleFlashes[0].visible = muzzleFlashL > 0.01;
      muzzleFlashes[1].visible = muzzleFlashR > 0.01;
      const hoodScale = hoodCamMode ? 0.54 : 1.0;
      if (muzzleFlashL > 0.01) {
        muzzleFlashes[0].scale.setScalar((0.52 + muzzleFlashL * 0.58) * hoodScale);
        muzzleFlashes[0].rotation.z = timeSec * 41.0;
      }
      if (muzzleFlashR > 0.01) {
        muzzleFlashes[1].scale.setScalar((0.52 + muzzleFlashR * 0.58) * hoodScale);
        muzzleFlashes[1].rotation.z = -timeSec * 41.0;
      }
    }

    // Subtle damage wear
    damageRatio = damage;
    if (isWrecked) {
      paintMat.color.copy(basePaintCol).multiplyScalar(0.22);
      paintMat.roughness = 0.82;
      paintMat.clearcoat = 0.06;
      const firePulse = 0.65 + 0.35 * Math.sin(timeSec * 19.0 + root.position.x);
      paintMat.emissive.setRGB(0.32 * firePulse, 0.07 * firePulse, 0.01);
      paintMat.emissiveIntensity = 1.0;
    } else {
      paintMat.color.copy(basePaintCol).multiplyScalar(1.0 - damageRatio * 0.32);
      paintMat.roughness = Math.min(0.60, livery.roughness + damageRatio * 0.24);
      paintMat.clearcoat = Math.max(0.25, livery.clearcoat * (1.0 - damageRatio * 0.50));
      if (damageRatio > 0.70) {
        const sparkEm = (damageRatio - 0.70) * 0.65 * (0.6 + 0.4 * Math.sin(timeSec * 16.0));
        paintMat.emissive.setRGB(sparkEm * 0.9, sparkEm * 0.22, sparkEm * 0.03);
        paintMat.emissiveIntensity = 1.0;
      } else {
        paintMat.emissiveIntensity = 0.0;
      }
    }
  }

  function resetRibbons() {
    tailRibbons.reset();
  }

  function dispose() {
    disposed = true;
    tailRibbons.dispose();
    for (const g of localDisposableGeos) g.dispose();
    for (const m of localDisposableMats) m.dispose();
  }

  return {
    type,
    modelKey,
    spec,
    livery,
    root,
    chassisRig,
    beamMesh,
    tailRibbonGroup: tailRibbons.group,
    resetRibbons,
    setVisualState,
    dispose
  };
}
