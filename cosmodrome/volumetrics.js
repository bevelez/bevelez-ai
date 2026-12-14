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
  uniform vec3 uTint;
  uniform float uOpacity;
  uniform float uGain;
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
    float topFade = smoothstep(0.0, 0.12, along);
    float botFade = pow(clamp(1.0 - along, 0.0, 1.0), 1.25);
    float floorCut = smoothstep(-0.35, 0.50, vWorldPos.y);

    // Grazing Fresnel silhouette fade eliminates hard cone borders completely
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vWorldNormal), viewDir));
    float fresnel = pow(clamp(ndv, 0.0, 1.0), 2.15);

    // Soft camera proximity fade when flying through a sunbeam
    float camDist = length(cameraPosition - vWorldPos);
    float nearFade = smoothstep(1.3, 4.6, camDist);

    // Crisp architectural skylight-mullion grid shadow striations + drifting hangar dust turbulence!
    float mullionPrimary = 0.48 + 0.52 * pow(0.5 + 0.5 * sin(vUv.x * 28.0 + uSeed * 2.3), 1.45);
    float mullionFine = 0.72 + 0.28 * sin(vUv.x * 56.0 - uSeed * 1.1);
    float streaks = mullionPrimary * mullionFine * (0.76 + 0.24 * noise2(vec2(vUv.x * 14.0 + uSeed, along * 2.2 - uTime * 0.04)));
    float wisp = 0.80 + 0.20 * noise2(vWorldPos.xz * 0.40 + vec2(uTime * 0.055, -uTime * 0.04));

    float alpha = uOpacity * uGain * topFade * botFade * floorCut * fresnel * nearFade * streaks * wisp;
    if (alpha < 0.001) discard;
    gl_FragColor = vec4(uColor * uTint * alpha, 1.0);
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
    float dist = max(1.2, -mvPos.z);
    vTwinkle = 0.42 + 0.58 * sin(uTime * 1.35 + aPhase * 3.1);
    gl_PointSize = clamp((aSize * uPixelRatio * 56.0) / dist, 1.2, 4.4);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DUST_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uTint;
  varying float vTwinkle;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;
    float soft = exp(-r2 * 19.0);
    vec3 col = vec3(1.42, 1.08, 0.62) * uTint * soft * vTwinkle * 0.46;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Billowing Cryogenic LOX Vapor Plume Shader (heavier-than-air cold venting jets + trench mist!)
const CRYO_VERT = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec3 aVel;
  attribute vec4 aMeta; // [phase, speed, baseScale, seed]
  attribute float aKind; // 0 = venting jet/spill, 1 = low flame-trench cryo mist
  uniform float uTime;
  varying vec2 vUv;
  varying float vLife;
  varying float vSeed;
  varying float vKind;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    float life = fract(aMeta.x + uTime * aMeta.y);
    vLife = life;
    vSeed = aMeta.w;
    vKind = aKind;

    vec3 wp = aOrigin;
    // Venting cryogenic LOX plume strictly at upper booster couplings & tank manifolds:
    // Sinks gently with cold-gas buoyancy, dissipating well above the flooded flame trench mirror!
    wp += aVel * life;
    wp.y -= life * life * 0.95;
    wp.y = max(wp.y, aKind > 0.5 ? 0.35 : 1.45);
    wp.x += sin(uTime * 0.55 + aMeta.w + life * 4.2) * (0.14 + life * 0.42);
    wp.z += cos(uTime * 0.48 + aMeta.w * 1.3 + life * 3.6) * (0.14 + life * 0.38);
    vWorldPos = wp;

    float grow = 0.36 + life * 1.18;
    float sx = aMeta.z * grow;
    float sy = aMeta.z * grow * 0.84;

    vec4 mv = modelViewMatrix * vec4(wp, 1.0);
    mv.x += position.x * sx;
    mv.y += position.y * sy;
    gl_Position = projectionMatrix * mv;
  }
`;

const CRYO_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uCryoGain;
  uniform vec3 uSunDir;
  uniform vec3 uSunTint;
  varying vec2 vUv;
  varying float vLife;
  varying float vSeed;
  varying float vKind;
  varying vec3 vWorldPos;

  float cHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float cNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x),
      mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float cFbm(vec2 p) {
    return cNoise(p) * 0.52 + cNoise(p * 2.08 + vec2(5.1, 2.3)) * 0.31 + cNoise(p * 4.25 - vec2(2.7, 4.1)) * 0.17;
  }

  void main() {
    vec2 dc = vUv - 0.5;
    float r2 = dot(dc, dc);
    if (r2 > 0.25) discard;

    float radial = pow(clamp(1.0 - r2 * 4.0, 0.0, 1.0), 1.65);
    // Swirled billowing vapor turbulence
    vec2 nUv = vUv * (vKind > 0.5 ? 2.6 : 3.2) + vec2(vSeed, -uTime * 0.18);
    float warp = cFbm(nUv);
    float puff = cFbm(nUv * 1.5 + vec2(warp * 1.2, uTime * 0.12));
    float billow = smoothstep(0.24, 0.78, puff * 0.68 + warp * 0.42);

    float fade = smoothstep(0.0, 0.16, vLife) * smoothstep(1.0, 0.26, vLife);
    float camDist = length(cameraPosition - vWorldPos);
    float nearFade = smoothstep(2.4, 5.4, camDist);

    // Sunbeam intersection catchlight: cold icy blue-white in deep shadow, warm amber-gold in skylight god-rays!
    float inSunZone = smoothstep(-7.5, 4.5, vWorldPos.x) * smoothstep(-10.0, 14.0, vWorldPos.z) * smoothstep(-0.4, 2.8, vWorldPos.y + 0.8);
    vec3 V = normalize(vWorldPos - cameraPosition);
    float hgFwd = pow(max(dot(V, normalize(uSunDir)), 0.0), 3.0);

    vec3 coldLox = vec3(0.56, 0.72, 0.86);
    vec3 sunlitGold = vec3(1.42, 1.14, 0.78) * uSunTint;
    vec3 col = mix(coldLox, sunlitGold, clamp(inSunZone * 0.62 + hgFwd * 0.48, 0.0, 1.0));
    col += vec3(0.22, 0.32, 0.40) * billow;

    // Hard-cut any vapor over the flooded flame trench below Y=1.2m so obsidian mirror water stays 100% razor-clean!
    float trenchClear = smoothstep(3.15, 4.35, abs(vWorldPos.x)) + smoothstep(1.15, 2.05, vWorldPos.y);
    trenchClear = clamp(trenchClear, 0.0, 1.0);

    float baseAlpha = (vKind < 0.5 ? 0.115 : 0.095) * uCryoGain * trenchClear;
    float alpha = radial * billow * fade * nearFade * baseAlpha;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.19));
  }
`;

export function createCosmodromeVolumetrics(renderer) {
  const group = new THREE.Group();
  group.name = 'CosmodromeVolumetrics';

  const beamDir = new THREE.Vector3(-SUN_DIR[0], -SUN_DIR[1], -SUN_DIR[2]).normalize();
  const downAxis = new THREE.Vector3(0, -1, 0);
  const beamQuat = new THREE.Quaternion().setFromUnitVectors(downAxis, beamDir);

  const shaftMats = [];

  const sharedTint = new THREE.Vector3(1.0, 1.0, 1.0);

  function addShaft({ origin, topRadius, botRadius, length, color, opacity, seed }) {
    const geo = new THREE.CylinderGeometry(topRadius, botRadius, length, 24, 1, true);
    geo.translate(0, -length * 0.5, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor:   { value: new THREE.Color(color) },
        uTint:    { value: sharedTint },
        uOpacity: { value: opacity * 1.24 },
        uGain:    { value: 1.0 },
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
    mesh.userData.skipWireframe = true;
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

  // 5. Shimmering Golden Steppe Dust Motes floating strictly inside the sunlit shafts!
  const MOTE_COUNT = 620;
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
      uTint: { value: sharedTint },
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
  dustPoints.userData.skipWireframe = true;
  group.add(dustPoints);

  // 6. Crisp Localized Cryogenic LOX Relief Plumes (Upper Booster Couplings & Side Cryo Tanks — ZERO Flame-Trench Smear!)
  const CRYO_COUNT = 84;
  const cryoBaseGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const cryoGeo = new THREE.InstancedBufferGeometry();
  cryoGeo.index = cryoBaseGeo.index;
  cryoGeo.attributes.position = cryoBaseGeo.attributes.position;
  cryoGeo.attributes.uv = cryoBaseGeo.attributes.uv;

  const cryoOrigins = new Float32Array(CRYO_COUNT * 3);
  const cryoVels = new Float32Array(CRYO_COUNT * 3);
  const cryoMeta = new Float32Array(CRYO_COUNT * 4);
  const cryoKind = new Float32Array(CRYO_COUNT);

  // Localized relief vents strictly along mid-booster couplings & side cryo tank skids (clear of trench water!)
  const ventEmitters = [
    { pos: [-2.25, 3.65,  1.8], vel: [-1.45, -0.15,  0.15], scale: 1.35, kind: 0.0 }, // Mid-West booster umbilical coupling
    { pos: [ 2.25, 3.65, -2.4], vel: [ 1.35, -0.15,  0.20], scale: 1.32, kind: 0.0 }, // Mid-East booster umbilical coupling
    { pos: [-2.15, 3.45, -5.8], vel: [-1.30, -0.20, -0.15], scale: 1.28, kind: 0.0 }, // Forward-West umbilical vent
    { pos: [-8.25, 1.85, -3.6], vel: [ 1.35, -0.18,  0.30], scale: 1.55, kind: 1.0 }, // West Cryo Tank Manifold relief stack
    { pos: [ 8.05, 1.85,-13.2], vel: [-1.35, -0.18,  0.28], scale: 1.55, kind: 1.0 }, // East Cryo Tank Manifold relief stack
    { pos: [-8.25, 1.85,-13.5], vel: [ 1.25, -0.18,  0.28], scale: 1.50, kind: 1.0 }, // NW Cryo Tank Manifold relief stack
  ];

  for (let i = 0; i < CRYO_COUNT; i++) {
    const em = ventEmitters[i % ventEmitters.length];
    cryoOrigins[i * 3 + 0] = em.pos[0] + (rng() - 0.5) * 0.28;
    cryoOrigins[i * 3 + 1] = em.pos[1] + (rng() - 0.5) * 0.22;
    cryoOrigins[i * 3 + 2] = em.pos[2] + (rng() - 0.5) * 0.38;
    cryoVels[i * 3 + 0] = em.vel[0] * (0.72 + rng() * 0.52);
    cryoVels[i * 3 + 1] = em.vel[1] * (0.68 + rng() * 0.48);
    cryoVels[i * 3 + 2] = em.vel[2] + (rng() - 0.5) * 0.45;
    cryoMeta[i * 4 + 0] = rng();
    cryoMeta[i * 4 + 1] = 0.14 + rng() * 0.09;
    cryoMeta[i * 4 + 2] = em.scale * (0.72 + rng() * 0.48);
    cryoMeta[i * 4 + 3] = rng() * 18.0;
    cryoKind[i] = em.kind;
  }
  cryoGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(cryoOrigins, 3));
  cryoGeo.setAttribute('aVel', new THREE.InstancedBufferAttribute(cryoVels, 3));
  cryoGeo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(cryoMeta, 4));
  cryoGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(cryoKind, 1));

  const cryoMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime:     { value: 0 },
      uCryoGain: { value: 1.0 },
      uSunDir:   { value: new THREE.Vector3(...SUN_DIR).normalize() },
      uSunTint:  { value: sharedTint },
    },
    vertexShader: CRYO_VERT,
    fragmentShader: CRYO_FRAG,
    transparent: true,
    depthWrite: false,
  });
  const cryoPlumes = new THREE.Mesh(cryoGeo, cryoMat);
  cryoPlumes.name = 'CryogenicLOXVaporPlumes';
  cryoPlumes.renderOrder = 9;
  cryoPlumes.frustumCulled = false;
  cryoPlumes.userData.skipWireframe = true;
  group.add(cryoPlumes);

  function update(time) {
    for (let i = 0; i < shaftMats.length; i++) {
      shaftMats[i].uniforms.uTime.value = time;
    }
    dustMat.uniforms.uTime.value = time;
    dustMat.uniforms.uPixelRatio.value = renderer?.getPixelRatio?.() ?? 1;
    cryoMat.uniforms.uTime.value = time;
  }

  function setAtmosphere({ shaftGain = 1.0, shaftTint = [1, 1, 1], cryoGain = 1.0 } = {}) {
    sharedTint.set(shaftTint[0], shaftTint[1], shaftTint[2]);
    for (let i = 0; i < shaftMats.length; i++) {
      shaftMats[i].uniforms.uGain.value = shaftGain;
    }
    cryoMat.uniforms.uCryoGain.value = cryoGain;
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
    cryoMat.dispose();
    cryoBaseGeo.dispose();
  }

  return { group, cryoPlumes, dustPoints, update, setAtmosphere, setEnabled, dispose };
}
