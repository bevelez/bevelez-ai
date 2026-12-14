import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';

/**
 * THERMOSPHERE — Blender 4.5 Orbital Re-Entry Capsule & Supersonic Plasma FX
 *
 * - Loads Cycles-verified `assets/wave3-v2/models/orbital_reentry_capsule.glb`
 *   oriented blunt-heatshield-first into the atmospheric plasma bow shock
 *   (with lifting-body angle-of-attack trim and dynamic white-amber incandescent
 *   thermal-load emission on `heatshield_ablative`).
 * - Binds brushed aerospace titanium PBR maps (`flipY = false`) to RCS/trim.
 * - Sculpted spherical-cap Re-Entry Plasma Bow-Shock Fresnel shader +
 *   180 GPU-instanced ablation sparks + aft thruster diamond-shock plumes +
 *   Prandtl-Glauert Mach-1 Vapor Condensation Collar + Wake Vortex Ribbons.
 */

// --- Diamond-Shock Thruster Plume Shader ---

const EXHAUST_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const EXHAUST_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uThrottle;    // 0.3 .. 1.0 (base cruise -> full afterburner)
uniform float uAfterburner; // 0.0 .. 1.0

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

void main() {
  vec3 N = normalize(vNormal + vec3(0.0, 0.0, 1e-5));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 1e-5));
  float coreFade = pow(max(abs(dot(N, V)), 0.0001), 0.78);

  // vUv.y = 1.0 at nozzle exit -> 0.0 at plume tip
  float axial = clamp(1.0 - vUv.y, 0.0, 1.0);
  float tipFade = smoothstep(0.0, 0.08, axial) * pow(max(1.0 - axial, 0.0001), 1.45);

  // Standing supersonic Mach shock diamonds pulsing at high frequency
  float shockFreq = mix(18.0, 32.0, uAfterburner);
  float diamondWave = sin(axial * shockFreq - uTime * 38.0) * 0.5 + 0.5;
  float diamonds = pow(max(diamondWave, 0.0001), 3.5) * (1.0 - axial * 0.75);

  float flicker = 0.88 + 0.12 * sin(uTime * 67.0 + axial * 19.0);

  vec3 cruiseCol = mix(vec3(0.42, 0.76, 2.35), vec3(2.25, 2.38, 2.95), diamonds);
  vec3 burnerCol = mix(vec3(0.24, 0.68, 2.85), vec3(2.45, 2.68, 3.40), diamonds);
  vec3 coreCol = mix(cruiseCol, burnerCol, uAfterburner);

  float throat = exp(-axial * 6.2);
  coreCol += vec3(2.15, 2.35, 2.75) * throat * (0.55 + 0.55 * uAfterburner);

  float intensity = coreFade * tipFade * flicker * (0.44 + 0.56 * uThrottle + 0.92 * uAfterburner);
  gl_FragColor = vec4(coreCol * intensity, clamp(intensity, 0.0, 1.0));
}
`;

// --- Re-Entry Plasma Bow-Shock Fresnel Shader (Blunt-Body Capsule Envelope) ---

const PLASMA_VERT = /* glsl */ `
uniform float uTime;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vLocalPos = position;

  // High-energy shock-layer boundary oscillation along turbulent wake
  float wakeAmt = smoothstep(0.05, 0.65, uv.y);
  float ripple = sin(position.z * 2.8 - uTime * 30.0 + atan(position.y, position.x) * 4.0) * 0.06 * wakeAmt * uIntensity;
  vec3 displaced = position + normal * ripple;

  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vec3 wn = mat3(modelMatrix) * normal;
  vNormal = wn / max(length(wn), 1e-4);
  vec3 toCam = cameraPosition - wp.xyz;
  vViewDir = toCam / max(length(toCam), 1e-4);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const PLASMA_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vLocalPos;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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
  if (uIntensity <= 0.005) discard;

  vec3 N = vNormal / max(length(vNormal), 1e-4);
  vec3 V = vViewDir / max(length(vViewDir), 1e-4);
  // Crisp grazing bow-shock rim (Metal NaN-safe clamp + pow keeps orbital bloom 100% artifact-free!)
  float ndv = clamp(abs(dot(N, V)), 0.0, 0.9999);
  float fresnel = pow(max(1.0 - ndv, 0.0001), 1.95);

  // vUv.y = 0 at leading blunt heatshield stagnation cap -> 1 at trailing plasma wake
  float stagHeat = exp(-vUv.y * 4.4);
  float rimBand = exp(-pow((vUv.y - 0.24) / 0.16, 2.0));
  float wakeFade = (1.0 - smoothstep(0.28, 1.0, vUv.y)) * smoothstep(0.0, 0.05, vUv.y);

  // Convective hypersonic plasma filaments streaming aft off the blunt heatshield shoulder
  float n1 = noise(vec2(vUv.x * 12.0, vUv.y * 8.0 - uTime * 12.5));
  float n2 = noise(vec2(vUv.x * 24.0 + 4.1, vUv.y * 16.0 - uTime * 21.0));
  float streaks = 0.44 + 0.56 * (n1 * 0.6 + n2 * 0.4);

  // Physical re-entry blackbody + ionized nitrogen wake ramp
  vec3 whiteAmber = vec3(3.4, 2.35, 1.05);
  vec3 amberShock = vec3(3.15, 0.92, 0.14);
  vec3 crimsonTail = vec3(2.1, 0.30, 0.05);
  vec3 ionViolet = vec3(0.95, 0.24, 1.38);

  vec3 col = mix(crimsonTail, amberShock, 1.0 - smoothstep(0.16, 0.62, vUv.y));
  col = mix(col, whiteAmber, clamp(stagHeat * 0.78 + rimBand * 0.38, 0.0, 1.0));
  col = mix(col, ionViolet, smoothstep(0.66, 0.96, vUv.y) * 0.42);

  float energy = (fresnel * 1.25 + rimBand * fresnel * 0.75 + stagHeat * 0.42) * streaks * wakeFade * uIntensity;
  gl_FragColor = vec4(col * energy * 1.05, clamp(energy * 0.84, 0.0, 1.0));
}
`;

// --- Prandtl-Glauert Mach-1 Vapor Condensation Collar Shader ---

const MACH_CONE_VERT = /* glsl */ `
uniform float uTime;
uniform float uStrength;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  float pulse = sin(uv.x * 25.13 + uTime * 22.0) * 0.08 * uStrength;
  vec3 pos = position + normal * pulse;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const MACH_CONE_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uStrength;
uniform vec3 uSunDir;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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
  if (uStrength <= 0.01) discard;

  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(uSunDir);

  float edgeProfile = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
  float rim = pow(max(1.0 - abs(dot(N, V)), 0.0001), 0.85) * 0.65 + 0.35;

  float n1 = noise(vec2(vUv.x * 16.0, vUv.y * 5.0 - uTime * 16.0));
  float n2 = noise(vec2(vUv.x * 32.0 + 2.3, vUv.y * 10.0 - uTime * 26.0));
  float mist = 0.45 + 0.55 * (n1 * 0.65 + n2 * 0.35);

  float backLight = pow(max(dot(-V, L), 0.0001), 3.2);
  vec3 vaporCol = mix(vec3(0.74, 0.86, 1.02), vec3(1.55, 1.15, 0.78), backLight * 0.68);

  float alpha = edgeProfile * rim * mist * uStrength * 0.48;
  gl_FragColor = vec4(vaporCol, clamp(alpha, 0.0, 0.62));
}
`;

// --- Capsule-Matched Blunt-Body Plasma Bow-Shock & Mach Collar Geometries ---

function buildPlasmaBowShockGeometry() {
  // Detached blunt-body spherical-cap paraboloid bow shock wrapping the circular ablative heatshield
  // Capsule (scale 1.42, centered y=-1.75, rx=+PI/2-0.14): heatshield face ~ z=-2.5, radius ~3.18m, apex ~ z=+3.2
  const uSegs = 40;
  const vSegs = 24;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = stagnation apex ahead of heatshield, 1 = trailing wake aft of capsule
    let r, z;
    if (v < 0.28) {
      // Smooth spherical-cap bow shock standoff hugging blunt heatshield (non-zero apex radius avoids degenerate normals!)
      const capT = v / 0.28;
      const phi = 0.04 + capT * (Math.PI * 0.46 - 0.04);
      r = Math.sin(phi) * 3.72;
      z = -3.65 + (1.0 - Math.cos(phi)) * 1.95;
    } else {
      // Flared hypersonic shock wake streaming aft around conical ceramic hull
      const wakeT = (v - 0.28) / 0.72;
      r = 3.72 + Math.pow(wakeT, 0.85) * 1.15;
      z = -1.70 + wakeT * 6.9;
    }

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = u * Math.PI * 2.0;
      const x = Math.cos(theta) * r;
      // Subtle lifting-body vertical offset matching heatshield AoA tilt
      const y = Math.sin(theta) * r - 0.24 * (1.0 - v);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildMachConeGeometry() {
  // Sculpted flared Prandtl-Glauert vapor collar wrapping capsule mid-aft cone
  const pts = [
    new THREE.Vector2(5.1, 0.0),
    new THREE.Vector2(4.0, 0.9),
    new THREE.Vector2(2.95, 2.2),
    new THREE.Vector2(2.15, 3.6),
    new THREE.Vector2(1.75, 4.6),
  ];
  const geo = new THREE.LatheGeometry(pts, 40, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Dynamic world-space wake vortex condensation ribbon (zero per-frame allocations).
 * Fades cleanly near the chase camera and resets on discontinuities so trails NEVER
 * slice diagonally across the viewport lens!
 */
class VortexRibbon {
  constructor(scene, segments = 16) {
    this.segments = segments;
    this.points = new Float32Array(segments * 3);
    this.initialized = false;

    const vertCount = segments * 2;
    this.positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];

    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      uvs[i * 4] = t;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = t;
      uvs[i * 4 + 3] = 1;
      if (i < segments - 1) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geo.setIndex(indices);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0.0 },
        uColor: { value: new THREE.Color(1.08, 0.95, 0.84) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying float vCamDist;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vCamDist = length(wp.xyz - cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vCamDist;
        void main() {
          float crossFade = pow(max(sin(vUv.y * 3.14159265), 0.0001), 1.4);
          float tailFade = smoothstep(0.0, 0.14, vUv.x) * pow(max(1.0 - vUv.x, 0.0001), 2.2);
          // Fade out smoothly before ever reaching the chase camera near plane!
          float camFade = smoothstep(8.5, 22.0, vCamDist);
          float a = crossFade * tailFade * camFade * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  reset(tipWorldPos) {
    for (let i = 0; i < this.segments; i++) {
      this.points[i * 3] = tipWorldPos.x;
      this.points[i * 3 + 1] = tipWorldPos.y;
      this.points[i * 3 + 2] = tipWorldPos.z;
    }
    this.initialized = true;
  }

  update(tipWorldPos, craftUp, opacity) {
    if (opacity <= 0.015) {
      this.initialized = false;
      this.mesh.visible = false;
      this.mat.uniforms.uOpacity.value = 0.0;
      return;
    }

    if (!this.initialized) {
      this.reset(tipWorldPos);
    } else {
      const ddx = tipWorldPos.x - this.points[0];
      const ddy = tipWorldPos.y - this.points[1];
      const ddz = tipWorldPos.z - this.points[2];
      // Reset cleanly on any teleport/loop wrap or large frame discontinuity
      if (ddx * ddx + ddy * ddy + ddz * ddz > 48.0 * 48.0) {
        this.reset(tipWorldPos);
      }
    }

    for (let i = this.segments - 1; i > 0; i--) {
      this.points[i * 3] = this.points[(i - 1) * 3];
      this.points[i * 3 + 1] = this.points[(i - 1) * 3 + 1];
      this.points[i * 3 + 2] = this.points[(i - 1) * 3 + 2];
    }
    this.points[0] = tipWorldPos.x;
    this.points[1] = tipWorldPos.y;
    this.points[2] = tipWorldPos.z;

    const ux = craftUp.x;
    const uy = craftUp.y;
    const uz = craftUp.z;

    for (let i = 0; i < this.segments; i++) {
      const t = i / (this.segments - 1);
      const halfW = 0.06 + t * 0.34;
      const px = this.points[i * 3];
      const py = this.points[i * 3 + 1];
      const pz = this.points[i * 3 + 2];

      const v0 = i * 6;
      this.positions[v0] = px - ux * halfW;
      this.positions[v0 + 1] = py - uy * halfW;
      this.positions[v0 + 2] = pz - uz * halfW;
      this.positions[v0 + 3] = px + ux * halfW;
      this.positions[v0 + 4] = py + uy * halfW;
      this.positions[v0 + 5] = pz + uz * halfW;
    }

    this.posAttr.needsUpdate = true;
    this.mat.uniforms.uOpacity.value = opacity;
    this.mesh.visible = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

export class SupersonicCraft {
  constructor(scene, sunDir) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.airframeGroup = new THREE.Group();
    this.root.add(this.airframeGroup);

    // 1. Museum-grade Blender 4.5 Orbital Re-Entry Capsule (replaces procedural delta-wing!)
    this.capsuleGroup = new THREE.Group();
    this.capsuleTiltGroup = new THREE.Group();
    // Base attitude: blunt ablative heatshield (-Y in GLB) faces forward (-Z) into the plasma bow shock,
    // conical TPS ceramic hull & portholes angle cleanly aft/upward (+Z/+Y) for crisp chase visibility!
    this.capsuleTiltGroup.rotation.x = Math.PI * 0.5 - 0.14;
    this.capsuleGroup.add(this.capsuleTiltGroup);
    this.airframeGroup.add(this.capsuleGroup);

    this.heatshieldMat = null;
    this.viewportMat = null;
    this.ceramicMat = null;
    this.rcsMat = null;
    this.goldFoilMat = null;
    this.loadedTextures = [];
    this._currentTrimPitch = 0;
    this._currentTrimYaw = 0;
    this._currentTrimRoll = 0;

    this._loadCapsuleGLB();

    // 2. First-Person GoPro Cockpit Strut Rig (visible strictly in Cockpit Cam [C]!)
    const cockpitMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b4452,
      metalness: 0.86,
      roughness: 0.34,
      clearcoat: 0.35,
      envMapIntensity: 1.45,
    });
    this._cockpitMetalMat = cockpitMetalMat;

    this.cockpitStrutGroup = new THREE.Group();
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.98, 0.66, -2.55),
      new THREE.Vector3(-0.88, 1.38, -2.72),
      new THREE.Vector3(0.0, 1.62, -2.82),
      new THREE.Vector3(0.88, 1.38, -2.72),
      new THREE.Vector3(0.98, 0.66, -2.55),
    ]);
    const railL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.84, 0.64, -3.55),
      new THREE.Vector3(-0.96, 0.72, -1.8),
      new THREE.Vector3(-0.74, 0.68, 0.45),
    ]);
    const railR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.84, 0.64, -3.55),
      new THREE.Vector3(0.96, 0.72, -1.8),
      new THREE.Vector3(0.74, 0.68, 0.45),
    ]);
    const hudFrameL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.28, 0.72, -2.75),
      new THREE.Vector3(-0.26, 1.04, -2.58),
    ]);
    const hudFrameR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.28, 0.72, -2.75),
      new THREE.Vector3(0.26, 1.04, -2.58),
    ]);
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 24, 0.038, 8, false), cockpitMetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(railL, 12, 0.042, 6, false), cockpitMetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(railR, 12, 0.042, 6, false), cockpitMetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(hudFrameL, 6, 0.015, 6, false), cockpitMetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(hudFrameR, 6, 0.015, 6, false), cockpitMetalMat));
    this.cockpitStrutGroup.visible = false;
    this.root.add(this.cockpitStrutGroup);

    // 3. Aft Vernier / Orbital Boost Thruster Diamond-Shock Plumes (anchored around aft RCS ring)
    this.exhaustMat = new THREE.ShaderMaterial({
      vertexShader: EXHAUST_VERT,
      fragmentShader: EXHAUST_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uThrottle: { value: 0.7 },
        uAfterburner: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const plumeGeo = new THREE.CylinderGeometry(0.36, 0.04, 5.2, 18, 1, true);
    plumeGeo.rotateX(Math.PI / 2);
    plumeGeo.translate(0, 0, 2.6);

    this.plumes = [];
    const thrusterOffsets = [
      [-1.32, -0.68, 2.55],
      [1.32, -0.68, 2.55],
    ];
    for (const [tx, ty, tz] of thrusterOffsets) {
      const plume = new THREE.Mesh(plumeGeo, this.exhaustMat);
      plume.position.set(tx, ty, tz);
      this.capsuleGroup.add(plume);
      this.plumes.push(plume);
    }

    // 4. Blunt-Body Re-Entry Plasma Bow-Shock Shell + Dynamic Heatshield Rim Bounce Light
    this.plasmaMat = new THREE.ShaderMaterial({
      vertexShader: PLASMA_VERT,
      fragmentShader: PLASMA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.plasmaMesh = new THREE.Mesh(buildPlasmaBowShockGeometry(), this.plasmaMat);
    this.root.add(this.plasmaMesh);

    // Warm incandescent plasma rim light illuminating ceramic TPS tiles & gold foil from the bow shock!
    this.plasmaLight = new THREE.PointLight(0xff8c2e, 0, 32, 1.35);
    this.plasmaLight.position.set(0, -1.6, -4.2);
    this.root.add(this.plasmaLight);

    // Crisp cool cerulean zenith rim light sculpting upper-aft ceramic tiles & titanium docking ring
    this.rimFillLight = new THREE.PointLight(0x78b8ff, 2.2, 20, 1.45);
    this.rimFillLight.position.set(-1.5, 4.2, 4.8);
    this.root.add(this.rimFillLight);

    // Warm golden-terracotta canyon-wall bounce light wrapping around capsule underside inside the gorge!
    this.canyonBounceLight = new THREE.PointLight(0xff8a3c, 0, 24, 1.4);
    this.canyonBounceLight.position.set(-4.0, -3.2, 0.8);
    this.root.add(this.canyonBounceLight);

    // Glowing electric cyan-white thruster bounce light on aft titanium collar
    this.burnerLight = new THREE.PointLight(0x70d2ff, 3.6, 18, 1.45);
    this.burnerLight.position.set(0, 0.1, 4.9);
    this.root.add(this.burnerLight);

    // 5. Prandtl-Glauert Mach-1 Vapor Condensation Collar
    this.machConeMat = new THREE.ShaderMaterial({
      vertexShader: MACH_CONE_VERT,
      fragmentShader: MACH_CONE_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uStrength: { value: 0.0 },
        uSunDir: { value: sunDir.clone().normalize() },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.machConeMesh = new THREE.Mesh(buildMachConeGeometry(), this.machConeMat);
    this.machConeMesh.position.set(0, 0.0, 2.2);
    this.machConeMesh.visible = false;
    this.root.add(this.machConeMesh);

    // 6. Shoulder Wake Vortex Condensation Ribbons (sleek 16-segment camera-faded wake)
    this.leftVortex = new VortexRibbon(scene, 16);
    this.rightVortex = new VortexRibbon(scene, 16);

    // 7. GPU-Instanced Ablation Plasma Sparks & Supersonic Airflow Motes (180 instances)
    this._initStreakPool();

    // Pre-allocated scratch vectors (zero per-frame heap allocations)
    this._tipLeft = new THREE.Vector3();
    this._tipRight = new THREE.Vector3();
    this._upVec = new THREE.Vector3();
    this._dummyObj = new THREE.Object3D();
    this._tmpColor = new THREE.Color();
    this._heatColorCold = new THREE.Color(0x5a1002);
    this._heatColorMid = new THREE.Color(0xff6b14);
    this._heatColorHot = new THREE.Color(0xfff0c2);
  }

  _loadCapsuleGLB() {
    const loadGLBTex = (url, isColor = false, repeat = 2.0) => {
      const tex = loadTextureQueued(url, {
        srgb: isColor,
        flipY: false, // Mandatory for Blender GLB UV convention
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: 8,
      });
      tex.repeat.set(repeat, repeat);
      this.loadedTextures.push(tex);
      return tex;
    };

    const brushedN = loadGLBTex('./assets/classics-v2/tex/kronos_brushed_metal-n.webp', false, 2.5);
    const brushedR = loadGLBTex('./assets/classics-v2/tex/kronos_brushed_metal-r.webp', false, 2.5);
    const brushedA = loadGLBTex('./assets/classics-v2/tex/kronos_brushed_metal.webp', true, 2.5);

    const gltfLoader = new GLTFLoader();
    loadGLBQueued(gltfLoader, './assets/wave3-v2/models/orbital_reentry_capsule.glb')
      .then((gltf) => {
        const model = gltf.scene;
        // Center capsule vertically around its conical center of mass (bbox Y: 0..4.02 -> shift -1.72),
        // rotate Y by PI so the 3 gold-rimmed crew portholes face the chase camera, and scale 1.42x!
        model.position.set(0, -1.72, 0);
        model.rotation.y = Math.PI;
        model.scale.setScalar(1.42);

        model.traverse((child) => {
          if (!child.isMesh || !child.material) return;
          child.castShadow = false;
          child.receiveShadow = false;

          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (let i = 0; i < mats.length; i++) {
            const mat = mats[i];
            const name = mat.name || '';

            if (name === 'capsule_ceramic_white') {
              mat.color.setHex(0xf3f5f9);
              mat.metalness = 0.14;
              mat.roughness = 0.34;
              mat.normalMap = brushedN;
              mat.normalScale = new THREE.Vector2(0.22, 0.22);
              mat.envMapIntensity = 1.85;
              this.ceramicMat = mat;
            } else if (name === 'heatshield_ablative') {
              // Dark carbon-phenolic TPS base that glows incandescent white-amber under reentry thermal load!
              mat.color.setHex(0x1b1716);
              mat.metalness = 0.12;
              mat.roughness = 0.76;
              mat.normalMap = brushedN;
              mat.normalScale = new THREE.Vector2(0.45, 0.45);
              mat.emissive = new THREE.Color(0xff7c24);
              mat.emissiveIntensity = 0.15;
              mat.envMapIntensity = 1.25;
              this.heatshieldMat = mat;
            } else if (name === 'rcs_titanium') {
              mat.color.setHex(0xb4beca);
              mat.map = brushedA;
              mat.normalMap = brushedN;
              mat.normalScale = new THREE.Vector2(0.72, 0.72);
              mat.roughnessMap = brushedR;
              mat.metalness = 0.92;
              mat.roughness = 0.32;
              mat.envMapIntensity = 2.25;
              this.rcsMat = mat;
            } else if (name === 'viewport_glass') {
              mat.color.setHex(0x0c1d30);
              mat.metalness = 0.42;
              mat.roughness = 0.04;
              mat.emissive = new THREE.Color(0x2884b0);
              mat.emissiveIntensity = 0.55;
              mat.envMapIntensity = 2.65;
              this.viewportMat = mat;
            } else if (name === 'trim_gold_foil') {
              mat.color.setHex(0xf7c244);
              mat.metalness = 0.96;
              mat.roughness = 0.20;
              mat.normalMap = brushedN;
              mat.normalScale = new THREE.Vector2(0.58, 0.58);
              mat.envMapIntensity = 2.35;
              this.goldFoilMat = mat;
            }
            mat.needsUpdate = true;
          }
        });

        this.capsuleTiltGroup.add(model);
      })
      .catch((err) => {
        console.error('[Thermosphere] Failed to load orbital_reentry_capsule.glb:', err);
      });
  }

  _initStreakPool() {
    this.streakCount = 150;
    const streakGeo = new THREE.CylinderGeometry(0.016, 0.004, 1.0, 5, 1);
    streakGeo.rotateX(Math.PI / 2);

    this.streakMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.streakMesh = new THREE.InstancedMesh(streakGeo, this.streakMat, this.streakCount);
    this.streakMesh.frustumCulled = false;
    this.root.add(this.streakMesh);

    this.streaks = [];
    for (let i = 0; i < this.streakCount; i++) {
      const ang = Math.random() * Math.PI * 2.0;
      const rad = 3.15 + Math.random() * 1.45;
      this.streaks.push({
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad,
        z: -3.2 + Math.random() * 14.0,
        speed: 55 + Math.random() * 80,
        len: 1.1 + Math.random() * 2.1,
        phase: Math.random() * 6.28,
      });
    }
  }

  setCockpitView(isCockpit) {
    // Hide external capsule shell in GoPro Cockpit Cam while revealing sleek viewport frame struts!
    this.capsuleGroup.visible = !isCockpit;
    this.cockpitStrutGroup.visible = Boolean(isCockpit);
    this.machConeMesh.renderOrder = isCockpit ? 4 : 2;
  }

  resetTrails() {
    this.root.updateMatrixWorld(true);
    this._tipLeft.set(-3.15, 0.0, 0.45).applyMatrix4(this.root.matrixWorld);
    this._tipRight.set(3.15, 0.0, 0.45).applyMatrix4(this.root.matrixWorld);
    this.leftVortex.reset(this._tipLeft);
    this.rightVortex.reset(this._tipRight);
  }

  update(dt, time, state, sunDir) {
    const {
      mach,
      afterburner,
      plasmaIntensity,
      pitchInput,
      rollInput,
      gLoad,
      humidity,
      isCockpit,
      speed,
    } = state;

    // 1. Subtle lifting-body reentry attitude trim & RCS gimbal feedback
    const baseTilt = THREE.MathUtils.lerp(Math.PI * 0.5 - 0.22, Math.PI * 0.5 - 0.10, plasmaIntensity);
    const kTrim = Math.min(1, dt * 8.5);
    this._currentTrimPitch = THREE.MathUtils.lerp(this._currentTrimPitch, pitchInput * 0.14, kTrim);
    this._currentTrimYaw = THREE.MathUtils.lerp(this._currentTrimYaw, -rollInput * 0.12, kTrim);
    this._currentTrimRoll = THREE.MathUtils.lerp(this._currentTrimRoll, rollInput * 0.16, kTrim);

    this.capsuleTiltGroup.rotation.set(
      baseTilt + this._currentTrimPitch,
      this._currentTrimYaw,
      this._currentTrimRoll
    );

    // 2. Dynamic Incandescent White-Amber Thermal Emission on `heatshield_ablative`!
    const machHeat = THREE.MathUtils.smoothstep(mach, 0.90, 1.75);
    const thermalLoad = THREE.MathUtils.clamp(
      plasmaIntensity * 1.0 + afterburner * 0.42 + machHeat * 0.34,
      0.0,
      1.15
    );
    if (this.heatshieldMat) {
      const flicker = 0.92 + 0.08 * Math.sin(time * 27.0) + 0.05 * Math.cos(time * 43.0);
      if (thermalLoad < 0.45) {
        const t = thermalLoad / 0.45;
        this.heatshieldMat.emissive.copy(this._heatColorCold).lerp(this._heatColorMid, t);
      } else {
        const t = Math.min(1.0, (thermalLoad - 0.45) / 0.60);
        this.heatshieldMat.emissive.copy(this._heatColorMid).lerp(this._heatColorHot, t);
      }
      this.heatshieldMat.emissiveIntensity = (0.08 + Math.pow(thermalLoad, 1.65) * 2.55) * flicker;
    }

    // 3. Aft Vernier / Orbital Boost Thruster Diamond-Shock Plumes
    const throttle = THREE.MathUtils.clamp((speed - 80) / 260, 0.35, 1.0);
    this.exhaustMat.uniforms.uTime.value = time;
    this.exhaustMat.uniforms.uThrottle.value = throttle;
    this.exhaustMat.uniforms.uAfterburner.value = afterburner;

    // Compact precision vernier plumes aloft (never clips chase camera!), crisp glowing blue-white Mach-1 plumes in canyon!
    const orbitalScale = 1.0 - plasmaIntensity * 0.80;
    const plumeScaleZ = (0.85 + throttle * 0.42 + afterburner * 0.72 + Math.sin(time * 54) * 0.05) * orbitalScale;
    const plumeScaleXY = (1.02 + afterburner * 0.34) * (0.55 + 0.45 * orbitalScale);
    for (let i = 0; i < this.plumes.length; i++) {
      this.plumes[i].scale.set(plumeScaleXY, plumeScaleXY, plumeScaleZ);
    }

    // Crisp electric cyan-white thruster rim bounce on aft titanium hull
    this.burnerLight.intensity = 2.8 + afterburner * 7.5;
    this.burnerLight.color.setRGB(
      THREE.MathUtils.lerp(0.56, 0.38, afterburner),
      THREE.MathUtils.lerp(0.84, 0.88, afterburner),
      1.0
    );

    // Subtle warm sunlit terracotta canyon-wall radiosity bounce onto the capsule underside inside the gorge!
    const inCanyonMask = 1.0 - THREE.MathUtils.smoothstep(this.root.position.y, 140, 420);
    this.canyonBounceLight.intensity = inCanyonMask * 4.4 * (1.0 - plasmaIntensity);

    // 4. Re-Entry Plasma Bow-Shock Shader (blazing incandescent around blunt heatshield for altitude > 1250m)
    this.plasmaMat.uniforms.uTime.value = time;
    this.plasmaMat.uniforms.uIntensity.value = isCockpit ? plasmaIntensity * 0.38 : plasmaIntensity;
    this.plasmaMesh.visible = plasmaIntensity > 0.008;
    this.plasmaMesh.scale.setScalar(isCockpit ? 1.18 : 1.0);
    this.plasmaLight.intensity = plasmaIntensity * 16.5 + thermalLoad * 2.4;

    // 5. Prandtl-Glauert Mach-1 Vapor Condensation Collar
    const transonicPeak =
      THREE.MathUtils.smoothstep(mach, 0.90, 1.01) *
      (1.0 - THREE.MathUtils.smoothstep(mach, 1.24, 1.55) * 0.50);
    const highGSupersonic = THREE.MathUtils.smoothstep(mach, 0.85, 1.02) * Math.max(0, gLoad - 1.2) * 0.38;
    const coneStrength = THREE.MathUtils.clamp(transonicPeak + highGSupersonic, 0, 1) * (1.0 - plasmaIntensity * 0.85);
    this.machConeMat.uniforms.uTime.value = time;
    this.machConeMat.uniforms.uStrength.value = coneStrength;
    if (sunDir) this.machConeMat.uniforms.uSunDir.value.copy(sunDir);
    this.machConeMesh.visible = coneStrength > 0.015 && !isCockpit;
    const coneScale = 0.90 + coneStrength * 0.32;
    this.machConeMesh.scale.set(coneScale, coneScale, 0.82 + coneStrength * 0.44);

    // 6. Shoulder Wake Vortex Condensation Ribbons (only active cleanly inside canyon carving, zero dive clipping!)
    this.root.updateMatrixWorld(true);
    this._tipLeft.set(-3.15, 0.0, 0.45).applyMatrix4(this.root.matrixWorld);
    this._tipRight.set(3.15, 0.0, 0.45).applyMatrix4(this.root.matrixWorld);
    this._upVec.set(0, 1, 0).applyQuaternion(this.root.quaternion);

    const lowAirMask = 1.0 - THREE.MathUtils.smoothstep(this.root.position.y, 180, 340);
    const vortexOpacity =
      THREE.MathUtils.clamp(
        Math.abs(rollInput) * 0.24 +
          Math.max(0, gLoad - 1.15) * 0.16 +
          humidity * 0.28 +
          afterburner * 0.14 +
          coneStrength * 0.22,
        0.0,
        0.34
      ) * lowAirMask;

    this.leftVortex.update(this._tipLeft, this._upVec, vortexOpacity);
    this.rightVortex.update(this._tipRight, this._upVec, vortexOpacity);

    // 7. GPU-Instanced Ablation Plasma Sparks / Supersonic Wind Motes (cleanly restrained in low canyon!)
    const isPlasmaMode = plasmaIntensity > 0.08;
    const streakSpeedMul = isPlasmaMode ? 2.15 : 0.9 + mach * 1.15;
    const activeOpacity = isPlasmaMode
      ? (isCockpit ? 0.20 : 0.24 + plasmaIntensity * 0.30)
      : THREE.MathUtils.clamp((mach - 0.96) * 0.16 + afterburner * 0.08, 0.0, 0.12);
    this.streakMat.opacity = activeOpacity;
    this.streakMesh.visible = activeOpacity > 0.015;

    for (let i = 0; i < this.streakCount; i++) {
      const s = this.streaks[i];
      s.z += s.speed * streakSpeedMul * dt;
      if (s.z > 13.5) {
        if (isPlasmaMode) {
          // Shed fine molten ablation sparks strictly around the outer blunt heatshield rim!
          const ang = Math.random() * Math.PI * 2.0;
          const rad = 3.25 + Math.random() * 1.45;
          s.z = -3.3 + Math.random() * 3.2;
          s.x = Math.cos(ang) * rad;
          s.y = Math.sin(ang) * rad - 0.18;
        } else {
          s.z = -36 - Math.random() * 26;
          const angle = Math.random() * Math.PI * 2;
          const rad = 5.5 + Math.random() * 20.0;
          s.x = Math.cos(angle) * rad;
          s.y = Math.sin(angle) * rad * 0.65;
        }
      }

      const stretch = s.len * (isPlasmaMode ? 0.92 : 0.65 + mach * 0.85);
      this._dummyObj.position.set(s.x, s.y, s.z);
      this._dummyObj.scale.set(
        isPlasmaMode ? 0.72 : 0.55,
        isPlasmaMode ? 0.72 : 0.55,
        stretch
      );
      this._dummyObj.updateMatrix();
      this.streakMesh.setMatrixAt(i, this._dummyObj.matrix);

      if (isPlasmaMode) {
        const hot = Math.sin(s.phase + time * 11.0) * 0.5 + 0.5;
        const wakeFade = THREE.MathUtils.clamp(1.0 - (s.z + 3.0) / 16.0, 0.18, 1.0);
        this._tmpColor.setRGB(2.2 * wakeFade, (0.52 + hot * 0.78) * wakeFade, (0.08 + hot * 0.20) * wakeFade);
      } else {
        this._tmpColor.setRGB(1.15, 0.88, 0.55);
      }
      this.streakMesh.setColorAt(i, this._tmpColor);
    }
    this.streakMesh.instanceMatrix.needsUpdate = true;
    if (this.streakMesh.instanceColor) this.streakMesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.leftVortex.dispose();
    this.rightVortex.dispose();
    this.exhaustMat.dispose();
    this.plasmaMat.dispose();
    this.machConeMat.dispose();
    this.streakMat.dispose();
    this._cockpitMetalMat.dispose();
    for (const tex of this.loadedTextures) tex.dispose();
  }
}
