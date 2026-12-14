// temple-of-time/volumetrics.js — Subtle Depth-Feathered Cathedral Sunbeam Shafts & Dust Motes
// Restrained Fresnel-feathered additive volumetric cones aligned strictly with -SUN_DIR from:
//   - The collapsed +X clerestory vault breach
//   - The 6.56m Triforce Rose Window & 3 Apse Sage Lancets
//   - The sunlit East clerestory & shattered East side-aisle lancet windows
// NEVER milky fog washing out the room — preserves deep Afterlight contrast!

import * as THREE from 'three';
import { SUN_DIR, TEMPLE_LAYOUT } from './layout.js';

const SHAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SHAFT_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // Smooth longitudinal falloff (soft near window, fades gently toward floor)
    float along = 1.0 - vUv.y; // 0 at top source, 1 at bottom floor
    float topFade = smoothstep(0.0, 0.16, along);
    float botFade = pow(clamp(1.0 - along, 0.0, 1.0), 1.45);
    float floorCut = smoothstep(-0.05, 0.55, vWorldPos.y);

    // Grazing Fresnel silhouette fade eliminates any hard cone edge!
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vWorldNormal), viewDir));
    float fresnel = pow(clamp(ndv, 0.0, 1.0), 1.95);

    // Subtle Henyey-Greenstein forward scattering when gazing toward the golden sunbeam source
    float cosTheta = clamp(dot(-viewDir, normalize(vec3(0.30, 0.78, -0.55))), -1.0, 1.0);
    float hg = 0.78 + 0.55 * pow(max(0.0, cosTheta * 0.5 + 0.5), 3.2);

    // Soft camera proximity fade so walking inside a sunbeam never pops
    float camDist = length(cameraPosition - vWorldPos);
    float nearFade = smoothstep(1.2, 4.2, camDist);

    // Delicate drifting cathedral crepuscular ray striations & swirling incense haze
    float rayRibs = 0.62 + 0.38 * sin(vUv.x * 25.1327 + uSeed * 2.0 + sin(along * 4.0 - uTime * 0.14) * 0.6);
    float streaks = 0.68 + 0.32 * noise2(vec2(vUv.x * 13.0 + uSeed, along * 2.4 - uTime * 0.045));
    float dust = 0.80 + 0.25 * noise2(vWorldPos.xz * 0.55 + vec2(uTime * 0.06, -uTime * 0.045));

    float alpha = uOpacity * topFade * botFade * floorCut * fresnel * nearFade * rayRibs * streaks * dust * hg;
    if (alpha < 0.001) discard;
    vec3 col = clamp(uColor * alpha, vec3(0.0), vec3(4.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const DUST_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;
  varying float vWarmth;
  void main() {
    vec3 p = position;
    // Swirling golden thermal convection currents inside the cathedral light shafts
    float swirl = uTime * 0.26 + aPhase;
    p.x += sin(swirl) * 0.34 + cos(uTime * 0.15 + aPhase * 2.1) * 0.14;
    p.y += cos(uTime * 0.22 + aPhase * 1.37) * 0.26 + sin(uTime * 0.11 + aPhase) * 0.12;
    p.z += cos(swirl * 0.88 + 0.7) * 0.32;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    float dist = max(1.1, -mvPos.z);
    vTwinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 1.65 + aPhase * 3.7), 1.5);
    vWarmth = fract(aPhase * 1.618);
    gl_PointSize = clamp((aSize * uPixelRatio * 78.0) / dist, 1.6, 6.8);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DUST_FRAG = /* glsl */ `
  precision highp float;
  varying float vTwinkle;
  varying float vWarmth;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;
    float core = exp(-r2 * 44.0);
    float halo = exp(-r2 * 11.5) * 0.48;
    vec3 tint = mix(vec3(1.45, 1.12, 0.56), vec3(1.65, 1.42, 0.94), vWarmth);
    vec3 col = tint * (core + halo) * vTwinkle * 0.52;
    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(3.0)), 1.0);
  }
`;

export function createTempleVolumetrics(renderer) {
  const group = new THREE.Group();
  group.name = 'TempleVolumetrics';

  const L = TEMPLE_LAYOUT;
  const beamDir = new THREE.Vector3(-SUN_DIR[0], -SUN_DIR[1], -SUN_DIR[2]).normalize();
  const downAxis = new THREE.Vector3(0, -1, 0);
  const beamQuat = new THREE.Quaternion().setFromUnitVectors(downAxis, beamDir);

  const shaftMats = [];

  function addShaft({ origin, topRadius, botRadius, length, color, opacity, seed }) {
    const geo = new THREE.CylinderGeometry(topRadius, botRadius, length, 24, 1, true);
    // Shift cylinder so top sits at origin and extends downward along local -Y
    geo.translate(0, -length * 0.5, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor:   { value: new THREE.Color(color) },
        uOpacity: { value: opacity * 1.32 },
        uTime:    { value: 0 },
        uSeed:    { value: seed },
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide, // FrontSide halves volumetric cone overdraw while keeping identical soft Fresnel halo!
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(origin[0], origin[1], origin[2]);
    mesh.quaternion.copy(beamQuat);
    mesh.renderOrder = 10;
    mesh.frustumCulled = false;
    group.add(mesh);
    shaftMats.push(mat);
  }

  // 1. Primary Dramatic Sunbeam pouring from the Collapsed +X Clerestory Vault Breach!
  addShaft({
    origin: [3.2, 15.6, -4.0],
    topRadius: 2.35,
    botRadius: 4.10,
    length: 21.0,
    color: 0xffd27e,
    opacity: 0.25,
    seed: 1.7,
  });
  addShaft({
    origin: [3.8, 14.4, -5.8],
    topRadius: 1.50,
    botRadius: 2.85,
    length: 19.0,
    color: 0xffe29c,
    opacity: 0.195,
    seed: 4.3,
  });

  // 2. Monumental Triforce Rose Window Golden Sanctuary Shaft!
  addShaft({
    origin: [0.0, 12.23, L.apseWallZ + 0.35],
    topRadius: 2.75,
    botRadius: 4.45,
    length: 19.5,
    color: 0xffd878,
    opacity: 0.255,
    seed: 8.1,
  });

  // 2B. Focused Oblique Sacred Master Sword & Pedestal Halo Sunbeam pouring directly from the upper-right Triforce Rose Window!
  const swordBeamGeo = new THREE.CylinderGeometry(0.62, 2.05, 11.4, 28, 1, true);
  swordBeamGeo.translate(0, -5.7, 0);
  const swordBeamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor:   { value: new THREE.Color(0xffe08a) },
      uOpacity: { value: 0.235 * 1.32 },
      uTime:    { value: 0 },
      uSeed:    { value: 9.7 },
    },
    vertexShader: SHAFT_VERT,
    fragmentShader: SHAFT_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const swordBeam = new THREE.Mesh(swordBeamGeo, swordBeamMat);
  swordBeam.position.set(2.35, 10.65, -18.85);
  swordBeam.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(-2.55, -9.25, 2.35).normalize()
  );
  swordBeam.renderOrder = 10;
  swordBeam.frustumCulled = false;
  group.add(swordBeam);
  shaftMats.push(swordBeamMat);

  // 3. Crisp Twin Narrow Volumetric Shafts per Wind Waker Sage Lancet (paired with real SpotLight.map projections!)
  [
    [-3.45, 5.4, 0x3ce882, 0.165, 11.2],
    [-2.75, 5.1, 0x3ce882, 0.150, 12.1],
    [-0.38, 5.7, 0xffd868, 0.185, 14.6],
    [ 0.38, 5.5, 0xffd868, 0.185, 15.8],
    [ 2.75, 5.4, 0x4ca4ff, 0.165, 18.4],
    [ 3.45, 5.1, 0x4ca4ff, 0.150, 19.3],
  ].forEach(([ox, oy, col, op, sd]) => {
    addShaft({
      origin: [ox, oy, L.apseWallZ + 0.35],
      topRadius: 0.42,
      botRadius: 1.05,
      length: 10.6,
      color: col,
      opacity: op,
      seed: sd,
    });
  });

  // 4. Twin Sunlit East Clerestory & Shattered Side-Aisle Lancet Beams!
  addShaft({
    origin: [5.35, 13.3, 2.7],
    topRadius: 1.30,
    botRadius: 2.55,
    length: 18.2,
    color: 0xffce7a,
    opacity: 0.175,
    seed: 22.9,
  });
  addShaft({
    origin: [9.0, 5.6, 2.7],
    topRadius: 1.05,
    botRadius: 2.05,
    length: 9.2,
    color: 0xffd486,
    opacity: 0.165,
    seed: 27.1,
  });
  addShaft({
    origin: [9.0, 5.6, -2.7],
    topRadius: 1.05,
    botRadius: 2.05,
    length: 9.2,
    color: 0xffd486,
    opacity: 0.175,
    seed: 31.5,
  });

  // 5. Shimmering Swirling Golden Dust Motes floating strictly inside the sunlit cathedral shafts!
  const MOTE_COUNT = 360;
  const positions = new Float32Array(MOTE_COUNT * 3);
  const phases = new Float32Array(MOTE_COUNT);
  const sizes = new Float32Array(MOTE_COUNT);

  const moteZones = [
    { o: [3.6, 14.5, -5.3], r: 2.8, len: 16.0 }, // Collapsed vault breach shaft
    { o: [0.0, 11.8, -16.2], r: 2.6, len: 11.0 }, // Rose window & upper sanctuary shaft
    { o: [0.0,  5.2, -13.8], r: 2.8, len: 5.5 },  // Forward dais haze around Master Sword (clear of Apse stained glass!)
    { o: [5.0, 12.2,  2.2],  r: 2.4, len: 14.0 }, // Central nave diagonal golden beam
    { o: [8.4,  5.4,  0.0],  r: 2.8, len: 6.5 },  // Shattered east lancets
  ];

  let s = 918273;
  const rng = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < MOTE_COUNT; i++) {
    const z = moteZones[i % moteZones.length];
    const t = rng() * z.len;
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * z.r;
    const px = z.o[0] + beamDir.x * t + Math.cos(ang) * rad;
    const py = Math.max(0.45, z.o[1] + beamDir.y * t + (rng() - 0.5) * 1.4);
    const pz = z.o[2] + beamDir.z * t + Math.sin(ang) * rad;
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    phases[i] = rng() * Math.PI * 2;
    sizes[i] = 0.75 + rng() * 1.55;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer?.getPixelRatio?.() ?? 1 },
    },
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.renderOrder = 11;
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  function update(time) {
    for (let i = 0; i < shaftMats.length; i++) {
      shaftMats[i].uniforms.uTime.value = time;
    }
    dustMat.uniforms.uTime.value = time;
    dustMat.uniforms.uPixelRatio.value = renderer?.getPixelRatio?.() ?? 1;
  }

  function setEnabled(v) {
    group.visible = Boolean(v);
  }

  function dispose() {
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    for (const m of shaftMats) m.dispose();
    dustMat.dispose();
  }

  return { group, update, setEnabled, dispose };
}
