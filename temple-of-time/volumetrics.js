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
    float fresnel = pow(clamp(ndv, 0.0, 1.0), 2.15);

    // Soft camera proximity fade so walking inside a sunbeam never pops
    float camDist = length(cameraPosition - vWorldPos);
    float nearFade = smoothstep(1.2, 4.2, camDist);

    // Delicate drifting atmospheric wisps & ray striations
    float streaks = 0.72 + 0.28 * noise2(vec2(vUv.x * 11.0 + uSeed, along * 2.2 - uTime * 0.04));
    float dust = 0.85 + 0.15 * noise2(vWorldPos.xz * 0.55 + vec2(uTime * 0.06, -uTime * 0.04));

    float alpha = uOpacity * topFade * botFade * floorCut * fresnel * nearFade * streaks * dust;
    if (alpha < 0.001) discard;
    gl_FragColor = vec4(uColor * alpha, 1.0);
  }
`;

const DUST_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.32 + aPhase) * 0.22;
    p.y += cos(uTime * 0.24 + aPhase * 1.37) * 0.18;
    p.z += sin(uTime * 0.28 + aPhase * 0.73) * 0.22;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    float dist = max(1.2, -mvPos.z);
    vTwinkle = 0.40 + 0.60 * sin(uTime * 1.45 + aPhase * 3.1);
    gl_PointSize = clamp((aSize * uPixelRatio * 52.0) / dist, 1.0, 3.4);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DUST_FRAG = /* glsl */ `
  precision highp float;
  varying float vTwinkle;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;
    float soft = exp(-r2 * 22.0);
    vec3 col = vec3(1.18, 0.92, 0.50) * soft * vTwinkle * 0.16;
    gl_FragColor = vec4(col, 1.0);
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
        uOpacity: { value: opacity },
        uTime:    { value: 0 },
        uSeed:    { value: seed },
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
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
    botRadius: 3.90,
    length: 20.5,
    color: 0xffd182,
    opacity: 0.175,
    seed: 1.7,
  });
  addShaft({
    origin: [3.8, 14.4, -5.8],
    topRadius: 1.45,
    botRadius: 2.65,
    length: 18.5,
    color: 0xffe09c,
    opacity: 0.135,
    seed: 4.3,
  });

  // 2. Monumental Triforce Rose Window Golden Sanctuary Shaft!
  addShaft({
    origin: [0.0, 12.23, L.apseWallZ + 0.35],
    topRadius: 2.65,
    botRadius: 4.10,
    length: 18.2,
    color: 0xffd778,
    opacity: 0.185,
    seed: 8.1,
  });

  // 2B. Focused Oblique Sacred Master Sword & Pedestal Halo Sunbeam pouring directly from the upper-right Triforce Rose Window!
  const swordBeamGeo = new THREE.CylinderGeometry(0.62, 2.05, 11.4, 28, 1, true);
  swordBeamGeo.translate(0, -5.7, 0);
  const swordBeamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor:   { value: new THREE.Color(0xffde84) },
      uOpacity: { value: 0.165 },
      uTime:    { value: 0 },
      uSeed:    { value: 9.7 },
    },
    vertexShader: SHAFT_VERT,
    fragmentShader: SHAFT_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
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
    [-3.45, 5.4, 0x3ce882, 0.115, 11.2],
    [-2.75, 5.1, 0x3ce882, 0.105, 12.1],
    [-0.38, 5.7, 0xffd868, 0.135, 14.6],
    [ 0.38, 5.5, 0xffd868, 0.135, 15.8],
    [ 2.75, 5.4, 0x4ca4ff, 0.115, 18.4],
    [ 3.45, 5.1, 0x4ca4ff, 0.105, 19.3],
  ].forEach(([ox, oy, col, op, sd]) => {
    addShaft({
      origin: [ox, oy, L.apseWallZ + 0.35],
      topRadius: 0.42,
      botRadius: 0.96,
      length: 9.8,
      color: col,
      opacity: op,
      seed: sd,
    });
  });

  // 4. Twin Sunlit East Clerestory & Shattered Side-Aisle Lancet Beams!
  addShaft({
    origin: [5.35, 13.3, 2.7],
    topRadius: 1.25,
    botRadius: 2.35,
    length: 17.5,
    color: 0xffce7a,
    opacity: 0.115,
    seed: 22.9,
  });
  addShaft({
    origin: [9.0, 5.6, 2.7],
    topRadius: 1.00,
    botRadius: 1.85,
    length: 8.6,
    color: 0xffd486,
    opacity: 0.115,
    seed: 27.1,
  });
  addShaft({
    origin: [9.0, 5.6, -2.7],
    topRadius: 1.00,
    botRadius: 1.85,
    length: 8.6,
    color: 0xffd486,
    opacity: 0.120,
    seed: 31.5,
  });

  // 5. Delicate Golden Dust Motes floating strictly inside the sunlit shafts (kept clean & clear of Zelda's window!)
  const MOTE_COUNT = 105;
  const positions = new Float32Array(MOTE_COUNT * 3);
  const phases = new Float32Array(MOTE_COUNT);
  const sizes = new Float32Array(MOTE_COUNT);

  const moteZones = [
    { o: [3.6, 14.5, -5.3], r: 2.4, len: 15.5 }, // Collapsed vault breach shaft
    { o: [0.0, 11.8, -16.8], r: 2.4, len: 10.5 }, // Rose window & upper sanctuary shaft
    { o: [0.0,  4.8, -14.8], r: 2.6, len: 5.0 },  // Forward dais haze (clear of Apse stained glass!)
    { o: [8.4,  5.4,  0.0],  r: 2.8, len: 6.0 },  // Shattered east lancets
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
