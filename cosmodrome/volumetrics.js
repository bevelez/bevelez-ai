// cosmodrome/volumetrics.js — Restrained Volumetric Golden-Steppe Skylight Shafts & Backlit Dust Motes
// Fresnel-feathered additive light cones aligned 1:1 with -SUN_DIR pouring through the 3 shattered
// East roof skylight bays & upper East clerestory windows onto the orbital booster, crane hook & trench!
// Strictly restrained so deep slate-blue brutalist shadows keep full photographic contrast.

import * as THREE from 'three';
import { SUN_DIR } from './layout.js';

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
    float along = 1.0 - vUv.y; // 0 at skylight aperture, 1 near floor
    float topFade = smoothstep(0.0, 0.14, along);
    float botFade = pow(clamp(1.0 - along, 0.0, 1.0), 1.35);
    float floorCut = smoothstep(-0.35, 0.55, vWorldPos.y);

    // Grazing Fresnel silhouette fade eliminates hard cone borders completely
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vWorldNormal), viewDir));
    float fresnel = pow(clamp(ndv, 0.0, 1.0), 2.35);

    // Soft camera proximity fade when flying through a sunbeam
    float camDist = length(cameraPosition - vWorldPos);
    float nearFade = smoothstep(1.4, 5.0, camDist);

    // Subtle skylight mullion ray striations + drifting steppe dust wisps
    float streaks = 0.70 + 0.30 * noise2(vec2(vUv.x * 13.0 + uSeed, along * 2.0 - uTime * 0.035));
    float wisp = 0.84 + 0.16 * noise2(vWorldPos.xz * 0.42 + vec2(uTime * 0.05, -uTime * 0.035));

    float alpha = uOpacity * topFade * botFade * floorCut * fresnel * nearFade * streaks * wisp;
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
    p.x += sin(uTime * 0.28 + aPhase) * 0.28;
    p.y += cos(uTime * 0.22 + aPhase * 1.31) * 0.22;
    p.z += sin(uTime * 0.25 + aPhase * 0.77) * 0.28;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    float dist = max(1.4, -mvPos.z);
    vTwinkle = 0.35 + 0.65 * sin(uTime * 1.25 + aPhase * 3.1);
    gl_PointSize = clamp((aSize * uPixelRatio * 48.0) / dist, 1.0, 3.2);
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
    vec3 col = vec3(1.16, 0.90, 0.52) * soft * vTwinkle * 0.32;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createCosmodromeVolumetrics(renderer) {
  const group = new THREE.Group();
  group.name = 'CosmodromeVolumetrics';

  const beamDir = new THREE.Vector3(-SUN_DIR[0], -SUN_DIR[1], -SUN_DIR[2]).normalize();
  const downAxis = new THREE.Vector3(0, -1, 0);
  const beamQuat = new THREE.Quaternion().setFromUnitVectors(downAxis, beamDir);

  const shaftMats = [];

  function addShaft({ origin, topRadius, botRadius, length, color, opacity, seed }) {
    const geo = new THREE.CylinderGeometry(topRadius, botRadius, length, 24, 1, true);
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

  // 1. Primary Dramatic Golden-Steppe Shafts pouring through Shattered Skylight Bay A (Z=-7.4..-0.6)
  //    Hits safety-orange crane hook, forward white booster hull & flooded flame trench!
  addShaft({
    origin: [5.2, 17.5, -3.6],
    topRadius: 2.55,
    botRadius: 4.35,
    length: 23.0,
    color: 0xffd284,
    opacity: 0.145,
    seed: 1.4,
  });
  addShaft({
    origin: [8.4, 17.5, -4.4],
    topRadius: 1.85,
    botRadius: 3.35,
    length: 22.5,
    color: 0xffdc96,
    opacity: 0.115,
    seed: 3.9,
  });

  // 2. Central Shattered Skylight Bay B (Z=+0.6..+7.4)
  //    Slices directly across the booster interstage, crane hook, sheared East catwalk & scissor lift!
  addShaft({
    origin: [5.4, 17.5, 3.6],
    topRadius: 2.75,
    botRadius: 4.55,
    length: 23.0,
    color: 0xffcf7e,
    opacity: 0.155,
    seed: 7.2,
  });
  addShaft({
    origin: [8.8, 17.5, 4.2],
    topRadius: 1.75,
    botRadius: 3.10,
    length: 21.5,
    color: 0xffe09c,
    opacity: 0.115,
    seed: 11.6,
  });

  // 3. South-East Skylight Bay C (Z=+8.6..+15.4) — illuminates the 5 Gimballed Titanium Engine Nozzles!
  addShaft({
    origin: [7.2, 17.5, 12.2],
    topRadius: 2.25,
    botRadius: 3.85,
    length: 22.0,
    color: 0xffd68a,
    opacity: 0.135,
    seed: 15.8,
  });

  // 4. Raking Upper East Clerestory Window Shafts (Y=14.0, X=+12.5)
  addShaft({
    origin: [12.4, 14.4, -12.0],
    topRadius: 1.35,
    botRadius: 2.60,
    length: 18.5,
    color: 0xffcc78,
    opacity: 0.088,
    seed: 20.1,
  });
  addShaft({
    origin: [12.4, 14.4, 4.0],
    topRadius: 1.45,
    botRadius: 2.75,
    length: 18.5,
    color: 0xffd182,
    opacity: 0.095,
    seed: 24.7,
  });
  addShaft({
    origin: [12.4, 14.4, 12.0],
    topRadius: 1.35,
    botRadius: 2.55,
    length: 18.0,
    color: 0xffd488,
    opacity: 0.088,
    seed: 29.3,
  });

  // 5. Delicate Golden Steppe Dust Motes floating strictly inside the sunlit shafts!
  const MOTE_COUNT = 260;
  const positions = new Float32Array(MOTE_COUNT * 3);
  const phases = new Float32Array(MOTE_COUNT);
  const sizes = new Float32Array(MOTE_COUNT);

  const moteZones = [
    { o: [5.5, 16.5, -3.5], r: 3.4, len: 18.5 },
    { o: [5.8, 16.5,  3.8], r: 3.6, len: 18.5 },
    { o: [7.2, 16.5, 12.2], r: 3.0, len: 17.5 },
    { o: [11.6, 13.8, 2.0], r: 3.2, len: 14.5 },
  ];

  let s = 4041988;
  const rng = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < MOTE_COUNT; i++) {
    const z = moteZones[i % moteZones.length];
    const t = rng() * z.len;
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * z.r;
    positions[i * 3 + 0] = z.o[0] + beamDir.x * t + Math.cos(ang) * rad;
    positions[i * 3 + 1] = Math.max(0.5, z.o[1] + beamDir.y * t + (rng() - 0.5) * 1.6);
    positions[i * 3 + 2] = z.o[2] + beamDir.z * t + Math.sin(ang) * rad;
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
