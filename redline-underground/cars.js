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
          float rlFres = pow(clamp(1.0 - clamp(dot(rlN, rlV), 0.0, 1.0), 0.0001, 1.0), 3.2);
          vec3 rlSpecTint = mix(vec3(0.06), diffuseColor.rgb * 0.78 + vec3(0.22), metalnessFactor);
          reflectedLight.indirectSpecular += rlSpecTint * rlReflIrr * (0.026 + 0.11 * rlFres) * (1.0 - roughnessFactor * 0.56);
        }`
      );
  };
}

export const UNDERGLOW_PRESETS = [
  { name: 'TEAL',    hex: '#00e5dc', color: new THREE.Color(0.04, 0.84, 0.96), intensity: 0.78 },
  { name: 'MAGENTA', hex: '#ff2498', color: new THREE.Color(1.05, 0.12, 0.58), intensity: 0.78 },
  { name: 'LIME',    hex: '#42ff6e', color: new THREE.Color(0.22, 1.02, 0.36), intensity: 0.74 },
  { name: 'AMBER',   hex: '#ff8e1c', color: new THREE.Color(1.06, 0.46, 0.08), intensity: 0.78 },
  { name: 'ICE',     hex: '#d8f4ff', color: new THREE.Color(0.76, 0.88, 1.02), intensity: 0.72 },
  { name: 'OFF',     hex: '#3b4658', color: new THREE.Color(0.0,  0.0,  0.0),  intensity: 0.0  }
];

export const RACER_SPECS = [
  {
    id: 'player',
    name: 'YOU // SAPPHIRE',
    paintColor: 0x0b5280,     // Metallic Midnight-Sapphire / Electric-Teal Pearlescent Clearcoat
    metalness: 0.86,
    roughness: 0.15,
    iridescence: 0.72,
    iridescenceIOR: 1.38,
    iridescenceRange: [190, 420],
    accentColor: 0x00e5dc,
    caliperColor: 0x00e5ff,
    rimColor: 0xe6effa,
    underglowIdx: 0,
    isPlayer: true
  },
  {
    id: 'rival-1',
    name: 'KAZE // CRIMSON',
    paintColor: 0xb01128,     // Deep Metallic Crimson Clearcoat
    metalness: 0.84,
    roughness: 0.16,
    iridescence: 0.25,
    iridescenceIOR: 1.32,
    iridescenceRange: [140, 310],
    accentColor: 0xff3b5c,
    caliperColor: 0xffc024,
    rimColor: 0xdac692,       // Forged bronze-gold rims
    underglowIdx: 1,
    isPlayer: false
  },
  {
    id: 'rival-2',
    name: 'YUKI // PEARL',
    paintColor: 0xdce4ef,     // Luminous Metallic Pearl White
    metalness: 0.46,
    roughness: 0.13,
    iridescence: 0.48,
    iridescenceIOR: 1.35,
    iridescenceRange: [180, 380],
    accentColor: 0x38d8ff,
    caliperColor: 0xe81e36,
    rimColor: 0x262d3a,       // Forged dark gunmetal rims
    underglowIdx: 0,
    isPlayer: false
  },
  {
    id: 'rival-3',
    name: 'VENOM // LIME',
    paintColor: 0x5ec214,     // Metallic Acid Lime Clearcoat
    metalness: 0.80,
    roughness: 0.16,
    iridescence: 0.30,
    iridescenceIOR: 1.34,
    iridescenceRange: [160, 360],
    accentColor: 0x7cff32,
    caliperColor: 0xff5e14,
    rimColor: 0x202630,       // Matte forged obsidian-gunmetal rims
    underglowIdx: 2,
    isPlayer: false
  }
];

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

// Custom GLSL animated Mach-diamond plasma N2O exhaust flame shader
function createFlameMaterial() {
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
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uBackfire;
      varying vec2 vUv;

      void main() {
        float along = vUv.y;
        float flicker = 0.82 + 0.18 * sin(uTime * 68.0 + along * 24.0);
        float diamonds = 0.72 + 0.28 * sin(along * 26.0 - uTime * 55.0);
        float edge = smoothstep(0.0, 0.12, along) * smoothstep(1.0, 0.15, along);

        vec3 n2oCore = mix(vec3(0.95, 1.32, 1.62), vec3(0.10, 0.62, 1.50), smoothstep(0.08, 0.65, along));
        vec3 popCore = mix(vec3(1.48, 1.08, 0.42), vec3(1.38, 0.34, 0.12), smoothstep(0.1, 0.72, along));
        float mixPop = clamp(uBackfire / max(uIntensity + uBackfire, 0.001), 0.0, 1.0);
        vec3 col = mix(n2oCore, popCore, mixPop * 0.75) * diamonds;

        float total = clamp(uIntensity + uBackfire * 1.15, 0.0, 1.30);
        float alpha = edge * flicker * total * 0.90;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// Build complete PBR material set for a cloned Blender 4.5 `jdm_tuner_coupe.glb`
function createCoupeMaterialSet(spec, giRuntime, carGIFrame, isTraffic = false) {
  const carbonTex = getCarbonTexture();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.paintColor,
    metalness: spec.metalness ?? (isTraffic ? 0.74 : 0.84),
    roughness: spec.roughness ?? (isTraffic ? 0.22 : 0.16),
    clearcoat: isTraffic ? 0.88 : 1.0,
    clearcoatRoughness: isTraffic ? 0.09 : 0.04,
    iridescence: spec.iridescence ?? 0.0,
    iridescenceIOR: spec.iridescenceIOR ?? 1.35,
    iridescenceThicknessRange: spec.iridescenceRange ?? [180, 380],
    envMapIntensity: isTraffic ? 1.40 : 1.92
  });
  attachRedlineSHProbes(paintMat, giRuntime, carGIFrame, isTraffic ? 0.85 : 1.0);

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

// --- Build Widebody JDM Tuner Coupe (Player & AI Street-Racing Rivals) ---
export function createWidebodyTunerCar(spec = RACER_SPECS[0], giRuntime = null, v2Assets = null) {
  const root = new THREE.Group();    // World transform root (wheels planted at y=0, forward = -Z)
  const chassis = new THREE.Group(); // Dynamic body roll / pitch / squat suspension group
  root.add(chassis);

  const carGIFrame = createCarGIFrame();
  const mats = createCoupeMaterialSet(spec, giRuntime, carGIFrame, false);

  // Instant placeholder swapped seamlessly as soon as `jdm_tuner_coupe.glb` resolves
  let placeholder = buildPlaceholderShell(mats);
  chassis.add(placeholder);

  let frontPivots = [];
  let spinWheels = [];
  let wheelRadius = 0.338;
  let glbMounted = false;

  if (v2Assets?.models?.coupePromise) {
    v2Assets.models.coupePromise.then((gltf) => {
      if (!gltf) return;
      if (placeholder) {
        chassis.remove(placeholder);
        placeholder = null;
      }
      const mounted = mountSculptedCoupeGLB(gltf, root, chassis, mats);
      frontPivots = mounted.frontPivots;
      spinWheels = mounted.spinWheels;
      glbMounted = true;
    });
  }

  // Animated Mach-Diamond N2O Plasma Flame Cones aligned to exact GLB twin exhaust tips!
  // Verified from `jdm_tuner_coupe.glb`: left_rear avg=(-0.584, 0.234), right_rear avg=(+0.578, 0.234), maxZ=2.301
  const flameMat = createFlameMaterial();
  const flameCones = [];
  const exhaustXs = [-0.582, 0.580];
  for (let i = 0; i < exhaustXs.length; i++) {
    const coneGeo = new THREE.ConeGeometry(0.105, 1.05, 10, 1, true);
    coneGeo.rotateX(Math.PI * 0.5); // tip extends toward +Z
    coneGeo.translate(0, 0, 0.52);
    const flame = new THREE.Mesh(coneGeo, flameMat);
    flame.position.set(exhaustXs[i], 0.234, 2.28);
    flame.visible = false;
    chassis.add(flame);
    flameCones.push(flame);
  }

  // Subtle Neon Underglow Rocker Strips tucked cleanly beneath the sculpted floor pan
  const underglowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) });
  const ugLeft = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 1.72), underglowMat);
  ugLeft.position.set(-0.68, 0.178, 0.0);
  const ugRight = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 1.72), underglowMat);
  ugRight.position.set(0.68, 0.178, 0.0);
  const ugFront = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.022, 0.036), underglowMat);
  ugFront.position.set(0, 0.178, -1.62);
  const ugRear = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.022, 0.036), underglowMat);
  ugRear.position.set(0, 0.178, 1.62);
  chassis.add(ugLeft, ugRight, ugFront, ugRear);

  let underglowLight = null;
  if (spec.isPlayer) {
    underglowLight = new THREE.PointLight(0x00e5dc, 1.35, 10.5, 1.8);
    underglowLight.position.set(0, 0.36, 0.1);
    root.add(underglowLight);
  }

  let currentGlowIdx = spec.underglowIdx ?? 0;
  const activeGlowColor = new THREE.Color();
  let activeGlowIntensity = 0.78;

  function setUnderglowIndex(idx) {
    currentGlowIdx = ((idx % UNDERGLOW_PRESETS.length) + UNDERGLOW_PRESETS.length) % UNDERGLOW_PRESETS.length;
    const preset = UNDERGLOW_PRESETS[currentGlowIdx];
    activeGlowColor.copy(preset.color);
    activeGlowIntensity = preset.intensity;
    underglowMat.color.copy(preset.color).multiplyScalar(preset.intensity > 0 ? 1.04 : 0.0);
    ugLeft.visible = ugRight.visible = ugFront.visible = ugRear.visible = preset.intensity > 0;
    if (underglowLight) {
      underglowLight.color.set(preset.hex);
      underglowLight.intensity = preset.intensity > 0 ? 1.45 : 0.0;
    }
    return preset;
  }
  setUnderglowIndex(currentGlowIdx);

  // --- Per-Frame Visual Animation (4-wheel spin, front steer, suspension roll/pitch, brake glow, N2O flames) ---
  let wheelAngle = 0;
  let lastBraking = 0;
  function updateVisuals(dt, time, state) {
    const speed = state.speed || 0;
    wheelAngle -= (speed * dt) / wheelRadius;
    for (let i = 0; i < spinWheels.length; i++) {
      spinWheels[i].rotation.x = wheelAngle;
    }
    const steer = THREE.MathUtils.clamp(state.steerAngle || 0, -0.48, 0.48);
    for (let i = 0; i < frontPivots.length; i++) {
      frontPivots[i].rotation.y = steer;
    }

    // Refined suspension body roll, acceleration squat & braking dive (keeps calipers aligned cleanly inside rims)
    const targetRoll = THREE.MathUtils.clamp((state.roll || 0) * 0.65, -0.058, 0.058);
    const targetPitch = THREE.MathUtils.clamp((state.pitch || 0) * 0.72, -0.038, 0.038);
    chassis.rotation.z = THREE.MathUtils.lerp(chassis.rotation.z, targetRoll, Math.min(1, dt * 11));
    chassis.rotation.x = THREE.MathUtils.lerp(chassis.rotation.x, targetPitch, Math.min(1, dt * 11));

    // Braking intensifies sculpted LED taillights + subtle warm brake rotor glow
    const brk = state.brake ? 1.0 : 0.0;
    lastBraking = brk;
    mats._tailMat.color.setRGB(1.36 + brk * 0.56, 0.07 + brk * 0.06, 0.11 + brk * 0.04);
    mats._rotorMat.emissive.setRGB(brk * 0.72 * Math.min(1, Math.abs(speed) / 32), brk * 0.16, 0.0);

    // N2O Mach-diamond plasma flames & upshift backfire pops
    const nitro = state.nitro || 0;
    const backfire = state.backfire || 0;
    const activeFlame = nitro > 0.04 || backfire > 0.04;
    flameMat.uniforms.uTime.value = time;
    flameMat.uniforms.uIntensity.value = nitro;
    flameMat.uniforms.uBackfire.value = backfire;

    for (let i = 0; i < flameCones.length; i++) {
      const f = flameCones[i];
      f.visible = activeFlame;
      if (activeFlame) {
        const len = 0.52 + nitro * 1.45 + backfire * 0.82 + Math.sin(time * 52 + i * 2.1) * 0.15;
        const rad = 0.82 + nitro * 0.48 + backfire * 0.35;
        f.scale.set(rad, rad, len);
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
    isGLBMounted: () => glbMounted,
    isBraking: () => lastBraking > 0.5,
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
  // 1. Wet Tire Drift Smoke & Rain Spray (Point-sprite radial soft puffs)
  const SMOKE_MAX = 260;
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
      void main() {
        vLife = aLife;
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (210.0 / max(-mv.z, 2.2)), 1.0, 68.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vLife;
      varying vec3 vColor;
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
      void main() {
        if (vLife <= 0.01) discard;
        vec2 d = gl_PointCoord - 0.5;
        float r2 = dot(d, d);
        if (r2 > 0.25) discard;
        float wisp = 0.55 + 0.45 * n2(gl_PointCoord * 5.5 + vec2(vLife * 2.7, vLife * 1.9));
        float soft = exp(-r2 * 18.0) * wisp;
        float a = soft * vLife * 0.20;
        gl_FragColor = vec4(vColor, a);
      }
    `
  });
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  smokePoints.frustumCulled = false;
  scene.add(smokePoints);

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
      const stretch = 0.045;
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

  return { spawnSmoke, spawnSpark, update };
}
