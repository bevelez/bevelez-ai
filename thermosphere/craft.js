import * as THREE from 'three';

/**
 * THERMOSPHERE — Zero-Blender Procedural Supersonic Delta-Wing Interceptor & FX
 *
 * - Faceted delta-wing airframe built strictly with beveled ExtrudeGeometry,
 *   LatheGeometry nozzles/radome, and TubeGeometry canopy struts & pitot probes.
 * - Animated elevon surfaces & twin Mach diamond-shock afterburner plumes.
 * - Fresnel incandescent Re-Entry Plasma Bow-Shock shader (altitude > 1400m) +
 *   180 GPU-instanced ionization / supersonic airflow streaks.
 * - Prandtl-Glauert Mach-1 Vapor Condensation Cone + dynamic Wingtip Vortex Ribbons.
 */

// --- Diamond-Shock Afterburner Plume Shader ---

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
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPos);
  float coreFade = pow(abs(dot(N, V)), 0.75);

  // vUv.y = 1.0 at nozzle exit -> 0.0 at plume tip
  float axial = clamp(1.0 - vUv.y, 0.0, 1.0);
  float tipFade = smoothstep(0.0, 0.07, axial) * pow(1.0 - axial, 1.35);

  // Standing supersonic Mach shock diamonds pulsing at high frequency
  float shockFreq = mix(18.0, 32.0, uAfterburner);
  float diamondWave = sin(axial * shockFreq - uTime * 38.0) * 0.5 + 0.5;
  float diamonds = pow(diamondWave, 3.5) * (1.0 - axial * 0.75);

  // Subtle high-speed exhaust flicker
  float flicker = 0.88 + 0.12 * sin(uTime * 67.0 + axial * 19.0);

  vec3 cruiseCol = mix(vec3(1.2, 0.42, 0.12), vec3(2.1, 1.15, 0.44), diamonds);
  vec3 burnerCol = mix(vec3(0.28, 0.62, 2.25), vec3(2.0, 2.15, 2.85), diamonds);
  vec3 coreCol = mix(cruiseCol, burnerCol, uAfterburner);

  // Crisp nozzle throat core
  float throat = exp(-axial * 7.5);
  coreCol += vec3(1.7, 1.45, 1.2) * throat * (0.45 + 0.55 * uAfterburner);

  float intensity = coreFade * tipFade * flicker * (0.40 + 0.55 * uThrottle + 0.75 * uAfterburner);
  gl_FragColor = vec4(coreCol * intensity, clamp(intensity, 0.0, 1.0));
}
`;

// --- Re-Entry Plasma Bow-Shock Fresnel Shader ---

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

  // Subtle high-energy bow-shock boundary oscillation
  float ripple = sin(position.z * 2.4 - uTime * 28.0 + position.x * 1.9) * 0.055 * uIntensity;
  vec3 displaced = position + normal * ripple;

  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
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

  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  // Brightest along grazing shock-front edges + hot stagnation nose
  float fresnel = pow(1.0 - abs(dot(N, V)), 1.65);

  // vUv.y = 0 at leading nose stagnation point -> 1 at trailing shock wake
  float noseHeat = exp(-vUv.y * 3.2);
  float wakeFade = (1.0 - smoothstep(0.25, 1.0, vUv.y)) * smoothstep(0.0, 0.06, vUv.y);

  // Fast convective turbulent plasma filaments streaming aft
  float n1 = noise(vec2(vUv.x * 10.0, vUv.y * 7.0 - uTime * 11.5));
  float n2 = noise(vec2(vUv.x * 22.0 + 4.1, vUv.y * 14.0 - uTime * 19.0));
  float streaks = 0.42 + 0.58 * (n1 * 0.6 + n2 * 0.4);

  // Physical re-entry blackbody + ionized nitrogen glow ramp (rich fiery orange-gold, never flat white)
  vec3 whiteHot = vec3(3.6, 2.35, 0.95);
  vec3 amberShock = vec3(3.4, 0.96, 0.14);
  vec3 orangeTail = vec3(2.3, 0.34, 0.05);
  vec3 ionViolet = vec3(0.95, 0.22, 1.35);

  vec3 col = mix(orangeTail, amberShock, 1.0 - smoothstep(0.14, 0.58, vUv.y));
  col = mix(col, whiteHot, noseHeat * 0.72);
  col = mix(col, ionViolet, smoothstep(0.68, 0.96, vUv.y) * 0.38);

  float energy = (fresnel * 1.15 + noseHeat * 0.65) * streaks * wakeFade * uIntensity;
  gl_FragColor = vec4(col * energy * 1.15, clamp(energy * 0.88, 0.0, 1.0));
}
`;

// --- Prandtl-Glauert Mach-1 Vapor Condensation Cone Shader ---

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

  // Soft feathery condensation profile along axial length (vUv.y: 0=rear flare, 1=front collar)
  float edgeProfile = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
  float rim = pow(1.0 - abs(dot(N, V)), 0.85) * 0.65 + 0.35;

  // High-speed radial vapor striations
  float n1 = noise(vec2(vUv.x * 16.0, vUv.y * 5.0 - uTime * 16.0));
  float n2 = noise(vec2(vUv.x * 32.0 + 2.3, vUv.y * 10.0 - uTime * 26.0));
  float mist = 0.45 + 0.55 * (n1 * 0.65 + n2 * 0.35);

  // Sunlit silver-white forward scattering + subtle golden rim (kept below HDR bloom threshold for crisp translucency)
  float backLight = pow(max(dot(-V, L), 0.0), 4.0);
  vec3 vaporCol = mix(vec3(0.76, 0.84, 0.94), vec3(1.16, 0.96, 0.76), backLight * 0.52);

  float alpha = edgeProfile * rim * mist * uStrength * 0.44;
  gl_FragColor = vec4(vaporCol, clamp(alpha, 0.0, 0.62));
}
`;

// --- Helper Geometry Builders (Zero Primitive Boxes!) ---

function buildDeltaWingGeometry() {
  // Cranked-arrow supersonic delta wing planform in XY (extruded along thickness, then rotated into XZ)
  const s = new THREE.Shape();
  s.moveTo(0.0, -5.8);       // Forward chine root
  s.lineTo(1.15, -2.6);      // LERX strake inflection
  s.lineTo(4.85, 3.25);      // Swept starboard wingtip leading edge
  s.lineTo(4.7, 4.35);       // Wingtip chord
  s.lineTo(1.35, 3.85);      // Trailing edge notch
  s.lineTo(0.0, 4.45);       // Center tail root
  s.lineTo(-1.35, 3.85);
  s.lineTo(-4.7, 4.35);
  s.lineTo(-4.85, 3.25);     // Swept port wingtip leading edge
  s.lineTo(-1.15, -2.6);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.16,
    bevelSegments: 3,
  });
  // Rotate so shape XY maps cleanly to XZ (with -Y mapping to -Z forward!)
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.08, 0);
  return geo;
}

function buildFuselageSpineGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0.0, -6.1);
  s.lineTo(0.95, -2.2);
  s.lineTo(1.35, 1.4);
  s.lineTo(1.22, 4.8);
  s.lineTo(0.0, 5.15);
  s.lineTo(-1.22, 4.8);
  s.lineTo(-1.35, 1.4);
  s.lineTo(-0.95, -2.2);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.24,
    bevelSize: 0.28,
    bevelSegments: 3,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.44, 0);
  return geo;
}

function buildVerticalStabilizerGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0.0, 0.0);
  s.lineTo(2.9, 0.0);
  s.lineTo(3.45, 2.05);
  s.lineTo(2.45, 2.15);
  s.lineTo(0.4, 0.35);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.055,
    bevelSegments: 2,
  });
  geo.translate(-1.5, 0, -0.04);
  // Align fin chord along +Z
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function buildElevonGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0.0, 0.0);
  s.lineTo(2.15, 0.22);
  s.lineTo(2.05, 0.88);
  s.lineTo(0.0, 0.72);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

function buildOgiveNoseGeometry() {
  // Smooth tangent-ogive hypersonic nose cone via LatheGeometry
  const pts = [];
  const segs = 16;
  const len = 3.6;
  const maxR = 0.72;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const r = maxR * Math.pow(t, 0.68);
    const y = (1.0 - t) * len;
    pts.push(new THREE.Vector2(Math.max(0.015, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 18);
  // Point cone along -Z
  geo.rotateX(-Math.PI / 2);
  // Slightly flatten vertically for stealth chine aesthetic
  geo.scale(1.18, 0.68, 1.0);
  return geo;
}

function buildNozzleGeometry() {
  // Fluted converging-diverging vectoring afterburner nozzle via LatheGeometry
  const pts = [
    new THREE.Vector2(0.54, 0.0),
    new THREE.Vector2(0.58, 0.35),
    new THREE.Vector2(0.48, 0.95),
    new THREE.Vector2(0.41, 1.35),
    new THREE.Vector2(0.46, 1.65),
    new THREE.Vector2(0.39, 1.65),
    new THREE.Vector2(0.34, 1.1),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  // Exhaust points toward +Z
  geo.rotateX(Math.PI / 2);
  return geo;
}

function buildPlasmaBowShockGeometry() {
  // Parametric delta-matched paraboloid mantle wrapping nose and swept leading edges
  const uSegs = 36;
  const vSegs = 22;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = nose tip, 1 = trailing wing wake
    const z = -8.5 + v * 13.8;
    const rx = 0.35 + Math.pow(v, 0.85) * 5.65;
    const ry = 0.32 + Math.pow(v, 0.65) * 1.48;
    const yDrop = -0.18 * v;

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = u * Math.PI * 2.0;
      const x = Math.cos(theta) * rx;
      // Flatten underside slightly to hug hypersonic belly shock wave
      const rawY = Math.sin(theta) * ry;
      const y = (rawY < 0 ? rawY * 0.72 : rawY * 1.05) + 0.15 + yDrop;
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
  // Sculpted flared Prandtl-Glauert vapor collar wrapping aft fuselage & wings
  const pts = [
    new THREE.Vector2(4.9, 0.0),
    new THREE.Vector2(3.6, 0.9),
    new THREE.Vector2(2.35, 2.2),
    new THREE.Vector2(1.45, 3.6),
    new THREE.Vector2(1.05, 4.6),
  ];
  const geo = new THREE.LatheGeometry(pts, 40, 0, Math.PI * 2);
  // Orient apex forward (-Z), wide condensation disc aft (+Z)
  geo.rotateX(-Math.PI / 2);
  geo.scale(1.15, 0.86, 1.0);
  return geo;
}

/**
 * Dynamic world-space wingtip vortex condensation ribbon (zero per-frame allocations).
 */
class VortexRibbon {
  constructor(scene, segments = 34) {
    this.segments = segments;
    this.points = new Float32Array(segments * 3);
    this.widths = new Float32Array(segments);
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
        uColor: { value: new THREE.Color(0.95, 0.97, 1.05) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float crossFade = sin(vUv.y * 3.14159265);
          float tailFade = smoothstep(0.0, 0.08, vUv.x) * pow(1.0 - vUv.x, 1.8);
          float a = crossFade * tailFade * uOpacity;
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
    if (!this.initialized) this.reset(tipWorldPos);

    // Shift trail history back by 1 slot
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
      const halfW = 0.07 + t * 0.42;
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
    this.mesh.visible = opacity > 0.015;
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

    // --- Physically Based Titanium, Thermal Ceramic & Clearcoat Visor Materials ---
    const titaniumMat = new THREE.MeshPhysicalMaterial({
      color: 0xd2d8e0,
      metalness: 0.86,
      roughness: 0.21,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.55,
    });

    const gunmetalMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b414c,
      metalness: 0.88,
      roughness: 0.34,
      clearcoat: 0.35,
      envMapIntensity: 1.35,
    });

    const thermalTileMat = new THREE.MeshStandardMaterial({
      color: 0x16181e,
      metalness: 0.24,
      roughness: 0.68,
      envMapIntensity: 0.85,
    });

    const accentStripeMat = new THREE.MeshPhysicalMaterial({
      color: 0xeb6b24,
      metalness: 0.42,
      roughness: 0.26,
      clearcoat: 0.85,
      envMapIntensity: 1.25,
    });

    const canopyGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x18202c,
      metalness: 0.92,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 0.9,
      iridescenceIOR: 1.45,
      envMapIntensity: 2.0,
    });

    const nozzleGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffb060,
      emissive: 0xff7b28,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });

    this.airframeGroup = new THREE.Group();
    this.root.add(this.airframeGroup);

    // 1. Cranked-Arrow Delta Wings (beveled ExtrudeGeometry)
    const wingMesh = new THREE.Mesh(buildDeltaWingGeometry(), titaniumMat);
    this.airframeGroup.add(wingMesh);

    // Underside carbon-carbon thermal heat shield panel
    const heatShieldGeo = buildDeltaWingGeometry();
    heatShieldGeo.scale(0.92, 0.45, 0.94);
    const heatShield = new THREE.Mesh(heatShieldGeo, thermalTileMat);
    heatShield.position.y = -0.14;
    this.airframeGroup.add(heatShield);

    // 2. Sculpted Central Fuselage Spine
    const spineMesh = new THREE.Mesh(buildFuselageSpineGeometry(), titaniumMat);
    this.airframeGroup.add(spineMesh);

    // Aerospace orange-gold racing accent stripes along leading strakes
    const stripeCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78, 0.34, -3.9),
      new THREE.Vector3(-1.35, 0.25, -0.5),
      new THREE.Vector3(-3.8, 0.21, 3.1),
    ]);
    const stripeCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.78, 0.34, -3.9),
      new THREE.Vector3(1.35, 0.25, -0.5),
      new THREE.Vector3(3.8, 0.21, 3.1),
    ]);
    this.airframeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(stripeCurveL, 14, 0.065, 6, false), accentStripeMat));
    this.airframeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(stripeCurveR, 14, 0.065, 6, false), accentStripeMat));

    // 3. Ogive Ceramic-Titanium Nose Cone (LatheGeometry)
    const noseMesh = new THREE.Mesh(buildOgiveNoseGeometry(), titaniumMat);
    noseMesh.position.set(0, 0.14, -4.6);
    this.airframeGroup.add(noseMesh);

    // Reinforced dark carbon nose tip cap for re-entry heat
    const noseTipGeo = buildOgiveNoseGeometry();
    noseTipGeo.scale(0.42, 0.42, 0.36);
    const noseTip = new THREE.Mesh(noseTipGeo, thermalTileMat);
    noseTip.position.set(0, 0.14, -6.95);
    this.airframeGroup.add(noseTip);

    // 4. Articulated Elevon Control Surfaces (pitch + roll animation)
    const elevonGeo = buildElevonGeometry();
    this.leftElevon = new THREE.Mesh(elevonGeo, gunmetalMat);
    this.leftElevon.position.set(-1.45, 0.08, 3.78);
    this.leftElevon.scale.x = -1;
    this.airframeGroup.add(this.leftElevon);

    this.rightElevon = new THREE.Mesh(elevonGeo, gunmetalMat);
    this.rightElevon.position.set(1.45, 0.08, 3.78);
    this.airframeGroup.add(this.rightElevon);

    // 5. Twin Canted V-Tail Vertical Stabilizers (beveled ExtrudeGeometry)
    const finGeo = buildVerticalStabilizerGeometry();
    const leftFin = new THREE.Mesh(finGeo, gunmetalMat);
    leftFin.position.set(-1.35, 0.38, 3.45);
    leftFin.rotation.z = 0.44;
    this.airframeGroup.add(leftFin);

    const rightFin = new THREE.Mesh(finGeo, gunmetalMat);
    rightFin.position.set(1.35, 0.38, 3.45);
    rightFin.rotation.z = -0.44;
    this.airframeGroup.add(rightFin);

    // 6. Bubble Canopy + TubeGeometry Titanium Canopy Frame & Nose Pitot Probes
    const canopyGeo = new THREE.SphereGeometry(0.86, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54);
    canopyGeo.scale(0.82, 0.72, 2.75);
    this.canopyGlass = new THREE.Mesh(canopyGeo, canopyGlassMat);
    this.canopyGlass.position.set(0, 0.62, -1.65);
    this.airframeGroup.add(this.canopyGlass);

    // Curved TubeGeometry canopy bow & sills (wide panoramic framing in GoPro cockpit cam!)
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
    // Sleek angled HUD combiner rails framing lower cockpit windshield
    const hudFrameL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.28, 0.72, -2.75),
      new THREE.Vector3(-0.26, 1.04, -2.58),
    ]);
    const hudFrameR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.28, 0.72, -2.75),
      new THREE.Vector3(0.26, 1.04, -2.58),
    ]);
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 24, 0.038, 8, false), gunmetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(railL, 12, 0.042, 6, false), gunmetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(railR, 12, 0.042, 6, false), gunmetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(hudFrameL, 6, 0.015, 6, false), gunmetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(hudFrameR, 6, 0.015, 6, false), gunmetalMat));

    // Twin forward pitot-static air-data probes (TubeGeometry)
    const pitotL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.46, 0.24, -5.6),
      new THREE.Vector3(-0.56, 0.22, -7.25),
    ]);
    const pitotR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.46, 0.24, -5.6),
      new THREE.Vector3(0.56, 0.22, -7.25),
    ]);
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(pitotL, 6, 0.022, 6, false), titaniumMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(pitotR, 6, 0.022, 6, false), titaniumMat));
    this.root.add(this.cockpitStrutGroup);

    // Subtle wingtip navigation strobes (HDR emissive for selective bloom)
    const navGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const navLeft = new THREE.Mesh(
      navGeo,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 0.35, 0.25) })
    );
    navLeft.position.set(-4.78, 0.14, 3.6);
    this.airframeGroup.add(navLeft);

    const navRight = new THREE.Mesh(
      navGeo,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 2.8, 4.2) })
    );
    navRight.position.set(4.78, 0.14, 3.6);
    this.airframeGroup.add(navRight);

    // 7. Twin Afterburner Nozzles (LatheGeometry) & Diamond-Shock Exhaust Plumes
    const nozzleGeo = buildNozzleGeometry();
    const glowRingGeo = new THREE.TorusGeometry(0.34, 0.06, 8, 16);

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

    const plumeGeo = new THREE.CylinderGeometry(0.39, 0.03, 7.6, 16, 1, true);
    plumeGeo.rotateX(Math.PI / 2);
    plumeGeo.translate(0, 0, 3.8);

    this.plumes = [];
    for (const side of [-1, 1]) {
      const nozzle = new THREE.Mesh(nozzleGeo, gunmetalMat);
      nozzle.position.set(side * 0.72, 0.22, 4.45);
      this.airframeGroup.add(nozzle);

      const throat = new THREE.Mesh(glowRingGeo, nozzleGlowMat);
      throat.position.set(side * 0.72, 0.22, 5.8);
      this.airframeGroup.add(throat);

      const plume = new THREE.Mesh(plumeGeo, this.exhaustMat);
      plume.position.set(side * 0.72, 0.22, 5.75);
      this.airframeGroup.add(plume);
      this.plumes.push(plume);
    }

    // 8. Re-Entry Plasma Bow-Shock Shell + Warm Plasma Glow Light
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

    this.plasmaLight = new THREE.PointLight(0xff7a22, 0, 26, 1.4);
    this.plasmaLight.position.set(0, 1.2, -6.5);
    this.root.add(this.plasmaLight);

    // Afterburner thruster warm-cyan bounce light on tail fins
    this.burnerLight = new THREE.PointLight(0x66bbff, 2.5, 16, 1.5);
    this.burnerLight.position.set(0, 0.5, 6.8);
    this.root.add(this.burnerLight);

    // 9. Prandtl-Glauert Mach-1 Vapor Condensation Cone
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
    this.machConeMesh.position.set(0, 0.18, 2.65);
    this.machConeMesh.visible = false;
    this.root.add(this.machConeMesh);

    // 10. Wingtip Vortex Condensation Ribbons
    this.leftVortex = new VortexRibbon(scene, 34);
    this.rightVortex = new VortexRibbon(scene, 34);

    // 11. GPU-Instanced Ionization Plasma Streaks & Supersonic Airflow Motes (180 instances)
    this._initStreakPool(scene);

    // Pre-allocated scratch vectors (zero per-frame allocations)
    this._tipLeft = new THREE.Vector3();
    this._tipRight = new THREE.Vector3();
    this._upVec = new THREE.Vector3();
    this._dummyObj = new THREE.Object3D();
    this._tmpColor = new THREE.Color();
  }

  _initStreakPool(scene) {
    this.streakCount = 180;
    const streakGeo = new THREE.CylinderGeometry(0.035, 0.008, 1.0, 5, 1);
    streakGeo.rotateX(Math.PI / 2);

    this.streakMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.streakMesh = new THREE.InstancedMesh(streakGeo, this.streakMat, this.streakCount);
    this.streakMesh.frustumCulled = false;
    // Attach streaks to craft root so they stream cleanly in craft airflow space!
    this.root.add(this.streakMesh);

    this.streaks = [];
    for (let i = 0; i < this.streakCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const spanT = Math.random();
      this.streaks.push({
        x: side * (0.45 + spanT * 4.75) + (Math.random() - 0.5) * 1.4,
        y: (Math.random() - 0.5) * 1.65,
        z: -7.5 + spanT * 24.0,
        speed: 55 + Math.random() * 85,
        len: 1.8 + Math.random() * 3.4,
        phase: Math.random() * 6.28,
      });
    }
  }

  setCockpitView(isCockpit) {
    // Keep sleek canopy frame struts & nose visible in GoPro cockpit view while hiding glass dome
    this.canopyGlass.visible = !isCockpit;
    this.machConeMesh.renderOrder = isCockpit ? 4 : 2;
  }

  resetTrails() {
    this.root.updateMatrixWorld(true);
    this._tipLeft.set(-4.78, 0.14, 3.85).applyMatrix4(this.root.matrixWorld);
    this._tipRight.set(4.78, 0.14, 3.85).applyMatrix4(this.root.matrixWorld);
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

    // 1. Animate articulated elevon surfaces
    this.leftElevon.rotation.x = THREE.MathUtils.lerp(
      this.leftElevon.rotation.x,
      pitchInput * 0.34 - rollInput * 0.28,
      Math.min(1, dt * 14)
    );
    this.rightElevon.rotation.x = THREE.MathUtils.lerp(
      this.rightElevon.rotation.x,
      pitchInput * 0.34 + rollInput * 0.28,
      Math.min(1, dt * 14)
    );

    // 2. Twin Diamond-Shock Afterburner Plumes
    const throttle = THREE.MathUtils.clamp((speed - 80) / 260, 0.35, 1.0);
    this.exhaustMat.uniforms.uTime.value = time;
    this.exhaustMat.uniforms.uThrottle.value = throttle;
    this.exhaustMat.uniforms.uAfterburner.value = afterburner;

    const plumeScaleZ = 0.65 + throttle * 0.55 + afterburner * 1.45 + Math.sin(time * 54) * 0.06;
    const plumeScaleXY = 0.82 + afterburner * 0.42;
    for (let i = 0; i < this.plumes.length; i++) {
      this.plumes[i].scale.set(plumeScaleXY, plumeScaleXY, plumeScaleZ);
    }

    this.burnerLight.intensity = 2.0 + afterburner * 6.5;
    this.burnerLight.color.setRGB(
      THREE.MathUtils.lerp(1.0, 0.42, afterburner),
      THREE.MathUtils.lerp(0.55, 0.78, afterburner),
      THREE.MathUtils.lerp(0.22, 1.0, afterburner)
    );

    // 3. Re-Entry Plasma Bow-Shock Shader (blazing incandescent for altitude > 1400m)
    this.plasmaMat.uniforms.uTime.value = time;
    this.plasmaMat.uniforms.uIntensity.value = isCockpit ? plasmaIntensity * 0.42 : plasmaIntensity;
    this.plasmaMesh.visible = plasmaIntensity > 0.008;
    this.plasmaMesh.scale.setScalar(isCockpit ? 1.18 : 1.0);
    this.plasmaLight.intensity = plasmaIntensity * 12.0;

    // 4. Prandtl-Glauert Mach-1 Vapor Condensation Cone
    // Peaks dramatically as craft punches through Mach 0.96 -> 1.18 and flares under high-G supersonic turns
    const transonicPeak =
      THREE.MathUtils.smoothstep(mach, 0.92, 1.01) *
      (1.0 - THREE.MathUtils.smoothstep(mach, 1.16, 1.42) * 0.55);
    const highGSupersonic = THREE.MathUtils.smoothstep(mach, 0.86, 1.05) * Math.max(0, gLoad - 1.3) * 0.35;
    const coneStrength = THREE.MathUtils.clamp(transonicPeak + highGSupersonic, 0, 1) * (1.0 - plasmaIntensity * 0.85);
    this.machConeMat.uniforms.uTime.value = time;
    this.machConeMat.uniforms.uStrength.value = coneStrength;
    if (sunDir) this.machConeMat.uniforms.uSunDir.value.copy(sunDir);
    this.machConeMesh.visible = coneStrength > 0.015 && !isCockpit;
    const coneScale = 0.88 + coneStrength * 0.32;
    this.machConeMesh.scale.set(coneScale, coneScale, 0.78 + coneStrength * 0.45);

    // 5. Wingtip Vortex Ribbons (world-space trails)
    this.root.updateMatrixWorld(true);
    this._tipLeft.set(-4.78, 0.14, 3.85).applyMatrix4(this.root.matrixWorld);
    this._tipRight.set(4.78, 0.14, 3.85).applyMatrix4(this.root.matrixWorld);
    this._upVec.set(0, 1, 0).applyQuaternion(this.root.quaternion);

    // Suppress moisture wingtip trails in dry upper stratosphere / orbital vacuum!
    const lowAirMask = 1.0 - THREE.MathUtils.smoothstep(this.root.position.y, 480, 950);
    const vortexOpacity =
      THREE.MathUtils.clamp(
        Math.abs(rollInput) * 0.38 +
          Math.max(0, gLoad - 1.05) * 0.26 +
          humidity * 0.45 +
          afterburner * 0.22 +
          coneStrength * 0.35,
        0.0,
        0.65
      ) * lowAirMask;

    this.leftVortex.update(this._tipLeft, this._upVec, vortexOpacity);
    this.rightVortex.update(this._tipRight, this._upVec, vortexOpacity);

    // 6. GPU-Instanced Ionization Plasma Streaks / Supersonic Wind Motes
    const isPlasmaMode = plasmaIntensity > 0.08;
    const streakSpeedMul = isPlasmaMode ? 2.2 : 0.9 + mach * 1.15;
    const activeOpacity = isPlasmaMode
      ? (isCockpit ? 0.25 : 0.35 + plasmaIntensity * 0.45)
      : THREE.MathUtils.clamp((mach - 0.55) * 0.36 + afterburner * 0.20 + humidity * 0.22, 0.05, 0.38);
    this.streakMat.opacity = activeOpacity;

    for (let i = 0; i < this.streakCount; i++) {
      const s = this.streaks[i];
      s.z += s.speed * streakSpeedMul * dt;
      if (s.z > 20) {
        if (isPlasmaMode) {
          // Shed molten ionization sparks strictly along the nose & swept delta wing leading edges!
          const side = i % 2 === 0 ? 1 : -1;
          const spanT = Math.random();
          s.z = -7.5 + spanT * 11.5;
          s.x = side * (0.45 + spanT * 4.75) + (Math.random() - 0.5) * 1.4;
          s.y = (Math.random() - 0.5) * 1.65;
        } else {
          s.z = -36 - Math.random() * 26;
          const angle = Math.random() * Math.PI * 2;
          const rad = 5.5 + Math.random() * 20.0;
          s.x = Math.cos(angle) * rad;
          s.y = Math.sin(angle) * rad * 0.65;
        }
      }

      const stretch = s.len * (isPlasmaMode ? 1.35 : 0.65 + mach * 0.85);
      this._dummyObj.position.set(s.x, s.y, s.z);
      this._dummyObj.scale.set(
        isPlasmaMode ? 0.85 : 0.55,
        isPlasmaMode ? 0.85 : 0.55,
        stretch
      );
      this._dummyObj.updateMatrix();
      this.streakMesh.setMatrixAt(i, this._dummyObj.matrix);

      if (isPlasmaMode) {
        const hot = Math.sin(s.phase + time * 11.0) * 0.5 + 0.5;
        this._tmpColor.setRGB(2.6, 0.58 + hot * 0.85, 0.08 + hot * 0.22);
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
  }
}
