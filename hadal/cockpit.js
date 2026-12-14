import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BEACON_SPECS, EXTRACTION_BELL_POS, mapSDF, calcSDFNormal } from './sdf-cavern.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';

// Shared Kronos Brushed Metal PBR Texture Set helper via 503-proof queue (flipY=false for GLB UVs, flipY=true for procedural meshes)
function loadBrushedMetalPBR(flipY = false, repeat = 2.4) {
  const make = (url, isColor) => {
    const tex = loadTextureQueued(url, {
      srgb: isColor,
      flipY,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: 8,
    });
    tex.repeat.set(repeat, repeat);
    return tex;
  };
  return {
    map: make('./assets/classics-v2/tex/kronos_brushed_metal.webp', true),
    normalMap: make('./assets/classics-v2/tex/kronos_brushed_metal-n.webp', false),
    roughnessMap: make('./assets/classics-v2/tex/kronos_brushed_metal-r.webp', false),
    dispose() {
      this.map.dispose();
      this.normalMap.dispose();
      this.roughnessMap.dispose();
    },
  };
}

// ============================================================================
// HADAL — Bathyscaphe Cockpit, External Probe (v2 + v3 hot-swap hook),
// Silky Tyndall Volumetric Floodlight Cones + Internal Scattering Dust Motes,
// Salvage Beacons, Extraction Bell, Breadcrumb Buoys & Stalking Leviathans
// ============================================================================

export const BATHYSCAPHE_MODEL_PATHS = {
  v2: './assets/wave3-v2/models/hadal_bathyscaphe.glb',
  v3: './assets/craft-v3/hadal_bathyscaphe_v3.glb',
};

// Using @blender-craft's museum-grade 6,624-tri Blender 4.5 v3 bathyscaphe with baked WebP PBR,
// COLOR_0 BVH AO, and articulated Arm_L/Arm_R/Thruster_L/Thruster_R nodes (graceful fallback to v2!)
export const USE_V3_BATHYSCAPHE = true;

// ----------------------------------------------------------------------------
// 1. Dimmable Twin Silky Tyndall Volumetric Floodlight Cones + Internal Motes
//    Occludes pixel-perfectly against SDF rock via exact gl_FragDepth!
// ----------------------------------------------------------------------------

const FLOOD_CONE_VERT = /* glsl */ `
varying vec3 vLocalPos;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vLocalPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  vNormalView = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const FLOOD_CONE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform vec3 uBeamColor;
uniform float uCoreBoost;

varying vec3 vLocalPos;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec2 vUv;

void main() {
  if (uIntensity <= 0.005) discard;

  // Axial coordinate 0 at xenon lamp emitter -> 1 at far tip
  float axial = clamp(1.0 - vUv.y, 0.0, 1.0);
  float nearFade = smoothstep(0.0, 0.055, axial);
  float invA = max(1.0 - axial, 1e-4);
  float farFade = pow(invA, mix(1.48, 1.85, uCoreBoost)) * smoothstep(1.0, 0.78, axial);

  // Steep silky-smooth NaN-proof Fresnel edge feather so cone NEVER looks like a hard white wedge!
  float nLen2 = dot(vNormalView, vNormalView);
  float vLen2 = dot(vViewPos, vViewPos);
  vec3 N = nLen2 > 1e-8 ? vNormalView * inversesqrt(nLen2) : vec3(0.0, 0.0, 1.0);
  vec3 V = vLen2 > 1e-8 ? vViewPos * inversesqrt(vLen2) : vec3(0.0, 0.0, 1.0);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float edge = pow(max(ndv, 1e-4), mix(2.75, 3.35, uCoreBoost));

  // Silky animated Tyndall volumetric god-ray curtain striations & organic aquatic caustic shafts inside the cone!
  float ray1 = sin(vUv.x * 25.1327 + uTime * 0.36 - axial * 3.2) * 0.5 + 0.5;
  float ray2 = cos(vUv.x * 43.9823 - uTime * 0.28 + axial * 6.4) * 0.5 + 0.5;
  float causticShaft = pow(clamp(ray1 * 0.55 + ray2 * 0.45, 0.0, 1.0), 1.6);
  float wisp = sin(axial * 14.0 - uTime * 0.95 + vUv.x * 12.5663) * 0.5 + 0.5;
  float tyndall = 0.56 + 0.34 * causticShaft + 0.16 * wisp * wisp;

  // Warm xenon emitter halo transitioning cleanly into soft volumetric aquamarine god-ray mist
  float emitterHot = exp(-axial * 10.5) * (0.30 + 0.38 * uCoreBoost);
  float baseStrength = mix(0.175, 0.24, uCoreBoost);
  float alpha = nearFade * farFade * edge * tyndall * uIntensity * baseStrength;
  alpha = clamp(alpha + emitterHot * edge * uIntensity * 0.15, 0.0, 0.46);

  // Physical underwater Beer-Lambert spectral shift: warm amber-ivory xenon near lens -> luminous cyan-teal downbeam
  vec3 warmXenon = vec3(1.36, 1.06, 0.72);
  vec3 col = mix(warmXenon, uBeamColor, smoothstep(0.05, 0.42, axial));
  gl_FragColor = vec4(clamp(max(col * alpha, vec3(0.0)), vec3(0.0), vec3(2.25)), alpha);
}
`;

const BEAM_MOTE_VERT = /* glsl */ `
attribute vec4 aSeed; // x = axial u [0..1], y = angle, z = radial frac, w = size/phase

uniform float uTime;
uniform float uIntensity;
uniform float uLength;
uniform float uTipRadius;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vUv = uv;
  float phase = aSeed.w * 6.283185;
  // Slowly drift motes outward/sideways through the volumetric beam cone
  float u = fract(aSeed.x + uTime * (0.014 + fract(aSeed.w * 11.3) * 0.018));
  float z = -0.35 - u * (uLength * 0.72);
  float coneR = mix(0.12, uTipRadius * 0.62, u);
  float ang = aSeed.y + sin(uTime * 0.38 + phase) * 0.65;
  float rad = coneR * sqrt(max(aSeed.z, 0.02));

  vec3 localPos = vec3(
    cos(ang) * rad + sin(uTime * 0.55 + phase) * 0.14,
    sin(ang) * rad + cos(uTime * 0.48 + phase * 1.3) * 0.14,
    z
  );

  float coreFocus = smoothstep(1.0, 0.12, aSeed.z);
  float axialFade = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.28, u);
  float sparkle = 0.35 + 0.65 * pow(max(0.5 + 0.5 * sin(uTime * (2.6 + fract(aSeed.w * 7.1) * 3.0) + phase), 1e-4), 3.0);

  vec3 warmCol = vec3(1.55, 1.36, 0.96);
  vec3 aquaCol = vec3(0.36, 1.22, 1.42);
  vColor = mix(warmCol, aquaCol, smoothstep(0.06, 0.48, u)) * (0.78 + 1.15 * sparkle);
  vAlpha = clamp(axialFade * (0.40 + 0.60 * coreFocus) * sparkle * uIntensity * 1.0, 0.0, 0.95);

  float moteSize = (0.028 + fract(aSeed.w * 3.7) * 0.048) * (0.78 + 0.58 * u);
  vec4 mvCenter = modelViewMatrix * vec4(localPos, 1.0);
  mvCenter.xy += position.xy * moteSize;
  gl_Position = projectionMatrix * mvCenter;
}
`;

const BEAM_MOTE_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  if (vAlpha <= 0.01) discard;
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 >= 0.999) discard;
  float s = clamp(1.0 - r2, 0.0, 1.0);
  float a = s * s * vAlpha;
  gl_FragColor = vec4(clamp(max(vColor * a, vec3(0.0)), vec3(0.0), vec3(4.5)), a);
}
`;

const EMITTER_GLOW_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mvCenter.xy += position.xy;
  gl_Position = projectionMatrix * mvCenter;
}
`;

const EMITTER_GLOW_FRAG = /* glsl */ `
uniform float uIntensity;
varying vec2 vUv;
void main() {
  if (uIntensity <= 0.01) discard;
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 >= 0.999) discard;
  float core = exp(-r2 * 16.0);
  float halo = exp(-r2 * 4.5) * 0.28;
  // Crisp horizontal anamorphic xenon lens flare streak
  float streak = exp(-p.y * p.y * 58.0) * exp(-p.x * p.x * 2.6) * 0.36;
  float a = clamp((core * 0.78 + halo + streak) * uIntensity * 0.52, 0.0, 0.85);
  vec3 col = mix(vec3(0.32, 0.88, 1.08), vec3(1.42, 1.28, 0.98), clamp(core * 1.5, 0.0, 1.0));
  gl_FragColor = vec4(clamp(max(col * a, vec3(0.0)), vec3(0.0), vec3(2.8)), a);
}
`;

export function createFloodlightCones(parent, options = {}) {
  const { spread = 0.95, yOffset = -0.34, zOffset = -0.38, length = 36.0, tipRadius = 5.1 } = options;

  const group = new THREE.Group();
  parent.add(group);

  // Open-ended tapered volumetric outer veil cone along -Z
  const geo = new THREE.CylinderGeometry(0.14, tipRadius * 0.86, length, 36, 1, true);
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0, -length * 0.5);

  const mat = new THREE.ShaderMaterial({
    vertexShader: FLOOD_CONE_VERT,
    fragmentShader: FLOOD_CONE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uBeamColor: { value: new THREE.Color(0x1db4d4) },
      uCoreBoost: { value: 0.0 },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const leftPivot = new THREE.Group();
  leftPivot.position.set(-spread, yOffset, zOffset);
  const leftCone = new THREE.Mesh(geo, mat);
  leftCone.renderOrder = 15;
  leftCone.frustumCulled = false;
  leftCone.userData.skipWireframe = true;
  leftPivot.add(leftCone);

  const rightPivot = new THREE.Group();
  rightPivot.position.set(spread, yOffset, zOffset);
  const rightCone = new THREE.Mesh(geo, mat);
  rightCone.renderOrder = 15;
  rightCone.frustumCulled = false;
  rightCone.userData.skipWireframe = true;
  rightPivot.add(rightCone);

  // Narrow silky Tyndall xenon inner core cone
  const coreGeo = new THREE.CylinderGeometry(0.065, tipRadius * 0.30, length * 0.72, 28, 1, true);
  coreGeo.rotateX(Math.PI * 0.5);
  coreGeo.translate(0, 0, -length * 0.36);

  const coreMat = mat.clone();
  coreMat.uniforms = {
    uTime: mat.uniforms.uTime,
    uIntensity: mat.uniforms.uIntensity,
    uBeamColor: { value: new THREE.Color(0x76e4f8) },
    uCoreBoost: { value: 1.0 },
  };

  const leftCore = new THREE.Mesh(coreGeo, coreMat);
  leftCore.renderOrder = 16;
  leftCore.frustumCulled = false;
  leftCore.userData.skipWireframe = true;
  leftPivot.add(leftCore);

  const rightCore = new THREE.Mesh(coreGeo, coreMat);
  rightCore.renderOrder = 16;
  rightCore.frustumCulled = false;
  rightCore.userData.skipWireframe = true;
  rightPivot.add(rightCore);

  // Dedicated GPU-instanced internal Tyndall dust motes sparkling brightly inside BOTH floodlight cones!
  const MOTE_COUNT = 420;
  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const moteGeo = new THREE.InstancedBufferGeometry();
  moteGeo.index = baseQuad.index;
  moteGeo.attributes.position = baseQuad.attributes.position;
  moteGeo.attributes.uv = baseQuad.attributes.uv;
  moteGeo.instanceCount = MOTE_COUNT;
  const moteSeeds = new Float32Array(MOTE_COUNT * 4);
  let mSeed = 42719;
  const mRand = () => {
    mSeed = (mSeed * 1664525 + 1013904223) >>> 0;
    return mSeed / 4294967296;
  };
  for (let i = 0; i < MOTE_COUNT; i++) {
    moteSeeds[i * 4 + 0] = mRand();
    moteSeeds[i * 4 + 1] = mRand() * Math.PI * 2.0;
    moteSeeds[i * 4 + 2] = mRand();
    moteSeeds[i * 4 + 3] = mRand();
  }
  moteGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(moteSeeds, 4));
  baseQuad.dispose();

  const moteMat = new THREE.ShaderMaterial({
    vertexShader: BEAM_MOTE_VERT,
    fragmentShader: BEAM_MOTE_FRAG,
    uniforms: {
      uTime: mat.uniforms.uTime,
      uIntensity: mat.uniforms.uIntensity,
      uLength: { value: length },
      uTipRadius: { value: tipRadius },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const leftMotes = new THREE.Mesh(moteGeo, moteMat);
  leftMotes.frustumCulled = false;
  leftMotes.renderOrder = 17;
  leftMotes.userData.skipWireframe = true;
  leftPivot.add(leftMotes);

  const rightMotes = new THREE.Mesh(moteGeo, moteMat);
  rightMotes.frustumCulled = false;
  rightMotes.renderOrder = 17;
  rightMotes.userData.skipWireframe = true;
  rightPivot.add(rightMotes);

  // Subtle anamorphic xenon emitter lens-flare sprites anchored at each lamp housing
  const flareGeo = new THREE.PlaneGeometry(0.85, 0.85);
  const flareMat = new THREE.ShaderMaterial({
    vertexShader: EMITTER_GLOW_VERT,
    fragmentShader: EMITTER_GLOW_FRAG,
    uniforms: {
      uIntensity: mat.uniforms.uIntensity,
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const leftFlare = new THREE.Mesh(flareGeo, flareMat);
  leftFlare.position.set(0, 0, -0.05);
  leftFlare.renderOrder = 17;
  leftFlare.userData.skipWireframe = true;
  leftPivot.add(leftFlare);

  const rightFlare = new THREE.Mesh(flareGeo, flareMat);
  rightFlare.position.set(0, 0, -0.05);
  rightFlare.renderOrder = 17;
  rightFlare.userData.skipWireframe = true;
  rightPivot.add(rightFlare);

  group.add(leftPivot, rightPivot);

  // Dynamic Warm-Amber & Deep-Cyan Volumetric Spotlight Bounce PointLights illuminating passing rock walls, hull & fauna!
  const beamAmberBounce = new THREE.PointLight(0xffb454, 10.5, 24.0, 1.45);
  beamAmberBounce.position.set(0, yOffset + 0.2, zOffset - 5.2);
  group.add(beamAmberBounce);

  const beamCyanBounce = new THREE.PointLight(0x28e2ff, 12.0, 32.0, 1.35);
  beamCyanBounce.position.set(0, yOffset - 0.1, zOffset - 12.5);
  group.add(beamCyanBounce);

  const targetQuat = new THREE.Quaternion();
  const baseForward = new THREE.Vector3(0, 0, -1);

  return {
    group,
    leftPivot,
    rightPivot,
    setIntensity(val) {
      mat.uniforms.uIntensity.value = val;
      beamAmberBounce.intensity = 10.5 * val;
      beamCyanBounce.intensity = 12.0 * val;
    },
    setEmitterOffsets(newSpread, newY, newZ) {
      leftPivot.position.set(-newSpread, newY, newZ);
      rightPivot.position.set(newSpread, newY, newZ);
    },
    setLocalAim(dirLocal) {
      targetQuat.setFromUnitVectors(baseForward, dirLocal);
      leftPivot.quaternion.copy(targetQuat);
      rightPivot.quaternion.copy(targetQuat);
    },
    update(elapsed) {
      mat.uniforms.uTime.value = elapsed;
    },
    dispose() {
      parent.remove(group);
      geo.dispose();
      coreGeo.dispose();
      moteGeo.dispose();
      flareGeo.dispose();
      mat.dispose();
      coreMat.dispose();
      moteMat.dispose();
      flareMat.dispose();
    },
  };
}

// ----------------------------------------------------------------------------
// 2. First-Person Pressurized Bathyscaphe Viewport Cockpit
//    Beveled ExtrudeGeometry pressure frame + TubeGeometry struts +
//    InstancedMesh flange bolts + Diegetic 3D glowing Depth/Battery/Hull/Sonar bars
// ----------------------------------------------------------------------------

export function createCockpitRig(camera) {
  const root = new THREE.Group();
  camera.add(root);

  const swayGroup = new THREE.Group();
  root.add(swayGroup);

  const cockpitPBR = loadBrushedMetalPBR(true, 1.8);

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x5c7284,
    map: cockpitPBR.map,
    normalMap: cockpitPBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: cockpitPBR.roughnessMap,
    metalness: 0.78,
    roughness: 0.52,
    envMapIntensity: 1.95,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x24313c,
    normalMap: cockpitPBR.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: cockpitPBR.roughnessMap,
    metalness: 0.68,
    roughness: 0.56,
    envMapIntensity: 1.55,
  });

  const ochreAccentMat = new THREE.MeshStandardMaterial({
    color: 0xd98624,
    metalness: 0.34,
    roughness: 0.36,
    envMapIntensity: 1.4,
  });

  const boltMat = new THREE.MeshStandardMaterial({
    color: 0x8ea4b5,
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 1.9,
  });

  // Outer octagonal-rounded viewport bulkhead frame with huge wide-open central window
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-1.35, -0.82);
  frameShape.lineTo(1.35, -0.82);
  frameShape.lineTo(1.35, 0.82);
  frameShape.lineTo(-1.35, 0.82);
  frameShape.closePath();

  // Wide panoramic bathyscaphe viewport cutout (leaves >76% of screen clear!)
  const hole = new THREE.Path();
  const hx = 0.78;
  const hy = 0.43;
  const ch = 0.16;
  hole.moveTo(-hx + ch, -hy + 0.04);
  hole.lineTo(hx - ch, -hy + 0.04);
  hole.lineTo(hx, -hy + ch + 0.04);
  hole.lineTo(hx, hy - ch);
  hole.lineTo(hx - ch, hy);
  hole.lineTo(-hx + ch, hy);
  hole.lineTo(-hx, hy - ch);
  hole.lineTo(-hx, -hy + ch + 0.04);
  hole.closePath();
  frameShape.holes.push(hole);

  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 3,
  });
  const frameMesh = new THREE.Mesh(frameGeo, titaniumMat);
  frameMesh.position.set(0, 0.01, -0.76);
  swayGroup.add(frameMesh);

  // Inner beveled chamfer pressure gasket collar
  const gasketShape = new THREE.Shape();
  gasketShape.moveTo(-hx + ch - 0.03, -hy + 0.01);
  gasketShape.lineTo(hx - ch + 0.03, -hy + 0.01);
  gasketShape.lineTo(hx + 0.03, -hy + ch + 0.01);
  gasketShape.lineTo(hx + 0.03, hy - ch + 0.03);
  gasketShape.lineTo(hx - ch + 0.03, hy + 0.03);
  gasketShape.lineTo(-hx + ch - 0.03, hy + 0.03);
  gasketShape.lineTo(-hx - 0.03, hy - ch + 0.03);
  gasketShape.lineTo(-hx - 0.03, -hy + ch + 0.01);
  gasketShape.closePath();

  const gasketHole = new THREE.Path();
  const gx = hx - 0.022;
  const gy = hy - 0.022;
  const gch = ch - 0.01;
  gasketHole.moveTo(-gx + gch, -gy + 0.04);
  gasketHole.lineTo(gx - gch, -gy + 0.04);
  gasketHole.lineTo(gx, -gy + gch + 0.04);
  gasketHole.lineTo(gx, gy - gch);
  gasketHole.lineTo(gx - gch, gy);
  gasketHole.lineTo(-gx + gch, gy);
  gasketHole.lineTo(-gx, gy - gch);
  gasketHole.lineTo(-gx, -gy + gch + 0.04);
  gasketHole.closePath();
  gasketShape.holes.push(gasketHole);

  const gasketGeo = new THREE.ExtrudeGeometry(gasketShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  const gasketMesh = new THREE.Mesh(gasketGeo, darkTrimMat);
  gasketMesh.position.set(0, 0.01, -0.71);
  swayGroup.add(gasketMesh);

  // Curved TubeGeometry structural reinforcement struts & hydraulic grab-bars
  const strutCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.88, -0.42, -0.58),
      new THREE.Vector3(-0.78, -0.18, -0.66),
      new THREE.Vector3(-0.76, 0.25, -0.67),
      new THREE.Vector3(-0.62, 0.44, -0.66),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.88, -0.42, -0.58),
      new THREE.Vector3(0.78, -0.18, -0.66),
      new THREE.Vector3(0.76, 0.25, -0.67),
      new THREE.Vector3(0.62, 0.44, -0.66),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.66, 0.43, -0.66),
      new THREE.Vector3(-0.22, 0.445, -0.68),
      new THREE.Vector3(0.22, 0.445, -0.68),
      new THREE.Vector3(0.66, 0.43, -0.66),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.66, -0.37, -0.63),
      new THREE.Vector3(-0.26, -0.355, -0.65),
      new THREE.Vector3(0.26, -0.355, -0.65),
      new THREE.Vector3(0.66, -0.37, -0.63),
    ]),
  ];

  const strutGeos = [];
  for (let i = 0; i < strutCurves.length; i++) {
    const tGeo = new THREE.TubeGeometry(strutCurves[i], 20, i < 2 ? 0.017 : 0.012, 10, false);
    strutGeos.push(tGeo);
    const m = new THREE.Mesh(tGeo, i === 2 ? ochreAccentMat : titaniumMat);
    swayGroup.add(m);
  }

  // 16 InstancedMesh riveted pressure bolts around the viewport flange
  const boltGeo = new THREE.CylinderGeometry(0.012, 0.013, 0.02, 6);
  boltGeo.rotateX(Math.PI * 0.5);
  const boltPositions = [
    [-0.58, 0.455], [-0.32, 0.465], [0.0, 0.468], [0.32, 0.465], [0.58, 0.455],
    [0.79, 0.30], [0.815, 0.05], [0.80, -0.20],
    [0.58, -0.41], [0.28, -0.415], [-0.28, -0.415], [-0.58, -0.41],
    [-0.80, -0.20], [-0.815, 0.05], [-0.79, 0.30], [0.0, -0.42],
  ];
  const boltsMesh = new THREE.InstancedMesh(boltGeo, boltMat, boltPositions.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < boltPositions.length; i++) {
    dummy.position.set(boltPositions[i][0], boltPositions[i][1], -0.655);
    dummy.rotation.set(0, 0, i * 0.45);
    dummy.updateMatrix();
    boltsMesh.setMatrixAt(i, dummy.matrix);
  }
  boltsMesh.instanceMatrix.needsUpdate = true;
  swayGroup.add(boltsMesh);

  // --------------------------------------------------------------------------
  // Sculpted 3D Multi-Bay Pressurized Bathyscaphe Flight Deck Console
  // (Replaces flat 2D trapezoid with chamfered 3D metallic housings, beveled
  // recessed gauge bezels, circular CRT sonar binnacle w/ curved glass cover,
  // 6 physical 3D toggle switches, knurled pilot hand-grips & canopy ribs!)
  // --------------------------------------------------------------------------
  const gunmetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b242d,
    map: cockpitPBR.map,
    normalMap: cockpitPBR.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: cockpitPBR.roughnessMap,
    metalness: 0.76,
    roughness: 0.44,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.75,
  });

  const rubberGripMat = new THREE.MeshStandardMaterial({
    color: 0x101418,
    roughness: 0.86,
    metalness: 0.08,
    envMapIntensity: 0.65,
  });

  const bezelChromeMat = new THREE.MeshPhysicalMaterial({
    color: 0x9bb2c4,
    metalness: 0.92,
    roughness: 0.20,
    clearcoat: 0.6,
    envMapIntensity: 2.4,
  });

  const glassCoverMat = new THREE.MeshPhysicalMaterial({
    color: 0x265468,
    metalness: 0.05,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    envMapIntensity: 3.0,
  });

  // Extra internal ribbed titanium pressure-canopy reinforcement arches & bolted corner gussets
  const extraDisposableGeos = [];
  const extraDisposableMats = [];
  const extraDisposableTexs = [];

  // --------------------------------------------------------------------------
  // Procedural High-DPI Submarine Avionics CanvasTextures (Zero Flat Vectors!)
  // Generates graduated analog pressure/depth dial faces, silkscreened brushed
  // titanium switch escutcheons, and graduated gauge scale headers!
  // --------------------------------------------------------------------------
  function makeAnalogDialTexture(title, unit, ticks, redStartFrac, accentStr) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256, cy = 256, rad = 242;

    // Deep charcoal recessed dial face with subtle inner bezel shadow
    const bg = ctx.createRadialGradient(cx - 28, cy - 32, 18, cx, cy, rad);
    bg.addColorStop(0, '#131d25');
    bg.addColorStop(0.74, '#091016');
    bg.addColorStop(1, '#020508');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Subtle concentric machined dial rings
    ctx.strokeStyle = 'rgba(130, 178, 200, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 188, 0, Math.PI * 2);
    ctx.stroke();

    // Active gauge sweep arc (135 deg -> 405 deg = 270 deg)
    const startA = Math.PI * 0.75;
    const spanA = Math.PI * 1.5;

    // Crimson redline hazard arc
    ctx.strokeStyle = 'rgba(235, 68, 48, 0.85)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 206, startA + spanA * redStartFrac, startA + spanA);
    ctx.stroke();

    // Fine 60-step graduated radial tick marks + bold major scale ticks + numeric readouts
    const totalTicks = 50;
    for (let i = 0; i <= totalTicks; i++) {
      const f = i / totalTicks;
      const a = startA + f * spanA;
      const isMajor = i % 10 === 0;
      const isMid = i % 5 === 0 && !isMajor;
      const rOut = 224;
      const rIn = isMajor ? 184 : isMid ? 198 : 208;
      ctx.strokeStyle = f >= redStartFrac
        ? '#ff5a44'
        : isMajor
          ? accentStr
          : 'rgba(210, 232, 242, 0.62)';
      ctx.lineWidth = isMajor ? 5 : isMid ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.stroke();

      if (isMajor) {
        const idx = i / 10;
        const label = ticks[idx] ?? '';
        const tr = 148;
        ctx.fillStyle = f >= redStartFrac ? '#ff7d6b' : '#d6eef8';
        ctx.font = 'bold 30px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx + Math.cos(a) * tr, cy + Math.sin(a) * tr);
      }
    }

    // Center title & unit silkscreen engraving
    ctx.fillStyle = accentStr;
    ctx.font = 'bold 26px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy + 72);
    ctx.fillStyle = 'rgba(176, 212, 228, 0.72)';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(unit, cx, cy + 106);

    // Subtle glass inner lip bevel vignette
    ctx.strokeStyle = 'rgba(180, 224, 240, 0.28)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, rad - 4, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    extraDisposableTexs.push(tex);
    return tex;
  }

  function makeWingFasciaTexture(headerText, topLabels, botLabels) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');

    // Brushed dark anodized gunmetal titanium grain
    ctx.fillStyle = '#0e151c';
    ctx.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 2) {
      const v = 14 + ((y * 19) % 7);
      ctx.fillStyle = `rgb(${v}, ${v + 7}, ${v + 13})`;
      ctx.fillRect(0, y, 512, 1);
    }

    // Engraved hairline recessed panel border + corner hex bolts
    ctx.strokeStyle = 'rgba(130, 178, 200, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.strokeStyle = 'rgba(244, 178, 78, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, 42);
    ctx.lineTo(490, 42);
    ctx.stroke();

    for (const [bx, by] of [[24, 24], [488, 24], [24, 232], [488, 232]]) {
      ctx.fillStyle = '#3c5060';
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090e13';
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(220, 240, 248, 0.85)';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(headerText, 256, 30);

    if (topLabels) {
      ctx.fillStyle = 'rgba(246, 198, 118, 0.82)';
      ctx.font = 'bold 15px "JetBrains Mono", monospace';
      for (const [txt, x] of topLabels) ctx.fillText(txt, x, 64);
    }
    if (botLabels) {
      ctx.fillStyle = 'rgba(156, 208, 228, 0.78)';
      ctx.font = 'bold 14px "JetBrains Mono", monospace';
      for (const [txt, x] of botLabels) ctx.fillText(txt, x, 224);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    extraDisposableTexs.push(tex);
    return tex;
  }

  function makeGaugeScaleTexture(label, ticks) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#070e14';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(182, 226, 242, 0.82)';
    ctx.font = 'bold 26px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, 14, 34);

    // Graduated tick ruler strip along top of bar
    ctx.strokeStyle = 'rgba(152, 212, 232, 0.58)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 20; i++) {
      const tx = 14 + (i / 20) * 484;
      const major = i % 5 === 0;
      ctx.beginPath();
      ctx.moveTo(tx, major ? 44 : 52);
      ctx.lineTo(tx, 62);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(150, 202, 222, 0.72)';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(ticks, 498, 34);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    extraDisposableTexs.push(tex);
    return tex;
  }
  const canopyArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, 0.26, -0.62),
    new THREE.Vector3(-0.54, 0.43, -0.64),
    new THREE.Vector3(0.0, 0.47, -0.65),
    new THREE.Vector3(0.54, 0.43, -0.64),
    new THREE.Vector3(0.74, 0.26, -0.62),
  ]);
  const canopyArchGeo = new THREE.TubeGeometry(canopyArchCurve, 28, 0.016, 10, false);
  extraDisposableGeos.push(canopyArchGeo);
  swayGroup.add(new THREE.Mesh(canopyArchGeo, gunmetalMat));

  // Twin braided hydraulic pillar conduits + knurled rubber pilot hand-grips bolted to lower side pillars
  for (const side of [-1, 1]) {
    // Knurled rubber pilot hand-grip bar
    const gripCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.72, -0.06, -0.63),
      new THREE.Vector3(side * 0.66, -0.10, -0.57),
      new THREE.Vector3(side * 0.64, -0.23, -0.56),
      new THREE.Vector3(side * 0.70, -0.28, -0.62),
    ]);
    const gripGeo = new THREE.TubeGeometry(gripCurve, 16, 0.014, 10, false);
    extraDisposableGeos.push(gripGeo);
    swayGroup.add(new THREE.Mesh(gripGeo, rubberGripMat));

    // Machined brushed-steel grip end collars & pillar gusset flanges
    const collarG = new THREE.CylinderGeometry(0.020, 0.020, 0.024, 12);
    extraDisposableGeos.push(collarG);
    const cTop = new THREE.Mesh(collarG, bezelChromeMat);
    cTop.position.set(side * 0.70, -0.075, -0.61);
    cTop.rotation.z = side * 0.6;
    const cBot = new THREE.Mesh(collarG, bezelChromeMat);
    cBot.position.set(side * 0.68, -0.265, -0.60);
    cBot.rotation.z = -side * 0.6;
    swayGroup.add(cTop, cBot);

    // Subtle secondary hydraulic pressure conduit curving along upper bulkhead
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.76, -0.32, -0.62),
      new THREE.Vector3(side * 0.79, 0.02, -0.65),
      new THREE.Vector3(side * 0.72, 0.34, -0.65),
    ]);
    const hoseGeo = new THREE.TubeGeometry(hoseCurve, 18, 0.0075, 8, false);
    extraDisposableGeos.push(hoseGeo);
    swayGroup.add(new THREE.Mesh(hoseGeo, ochreAccentMat));
  }

  // Subtle curved acrylic viewport glass upper reflection arc (adds authentic thick pressure glass feel)
  const glassGlintGeo = new THREE.RingGeometry(0.68, 0.74, 36, 1, Math.PI * 0.18, Math.PI * 0.64);
  const glassGlintMat = new THREE.MeshBasicMaterial({
    color: 0x76d8f2,
    transparent: true,
    opacity: 0.06,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  extraDisposableGeos.push(glassGlintGeo);
  const glassGlint = new THREE.Mesh(glassGlintGeo, glassGlintMat);
  glassGlint.position.set(0, -0.18, -0.69);
  swayGroup.add(glassGlint);

  // Sculpted 3-Bay Instrument Flight Deck Assembly
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, -0.295, -0.635);
  deckGroup.rotation.x = -0.30;
  swayGroup.add(deckGroup);

  // Base sculpted chamfered titanium console chassis (3-bay faceted hull)
  const consoleShape = new THREE.Shape();
  consoleShape.moveTo(-0.48, -0.068);
  consoleShape.lineTo(0.48, -0.068);
  consoleShape.lineTo(0.41, 0.044);
  consoleShape.lineTo(0.16, 0.056);
  consoleShape.lineTo(-0.16, 0.056);
  consoleShape.lineTo(-0.41, 0.044);
  consoleShape.closePath();

  const consoleGeo = new THREE.ExtrudeGeometry(consoleShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  const consoleMesh = new THREE.Mesh(consoleGeo, gunmetalMat);
  consoleMesh.position.set(0, 0, -0.095);
  deckGroup.add(consoleMesh);

  // Overhanging sculpted glare-shield brow hood + recessed warm amber instrument strip
  const browGeo = new THREE.BoxGeometry(0.78, 0.016, 0.072);
  extraDisposableGeos.push(browGeo);
  const browMesh = new THREE.Mesh(browGeo, gunmetalMat);
  browMesh.position.set(0, 0.058, -0.008);
  deckGroup.add(browMesh);

  const browGlowGeo = new THREE.PlaneGeometry(0.72, 0.0035);
  const browGlowMat = new THREE.MeshBasicMaterial({ color: 0xc87a24 });
  extraDisposableGeos.push(browGlowGeo);
  const browGlow = new THREE.Mesh(browGlowGeo, browGlowMat);
  browGlow.position.set(0, 0.049, 0.016);
  deckGroup.add(browGlow);

  // Left & Right chamfered instrument wing housings with silkscreened brushed-titanium fascia plates!
  const leftWingTex = makeWingFasciaTexture(
    'BATHYMETRY · PRESSURE',
    [['DEPTH / TRIM', 256]],
    [['DEPTH x100M', 165], ['HYD BAR', 345]]
  );
  const rightWingTex = makeWingFasciaTexture(
    'XENON ARRAY · SWITCHES',
    [['LO', 160], ['MED', 248], ['HI', 336]],
    [['PWR', 112], ['SON', 184], ['BUY', 256], ['PMP', 328], ['AUX', 400]]
  );
  const leftWingPlateMat = new THREE.MeshStandardMaterial({
    map: leftWingTex,
    roughness: 0.42,
    metalness: 0.65,
    envMapIntensity: 1.4,
  });
  const rightWingPlateMat = new THREE.MeshStandardMaterial({
    map: rightWingTex,
    roughness: 0.42,
    metalness: 0.65,
    envMapIntensity: 1.4,
  });
  extraDisposableMats.push(leftWingPlateMat, rightWingPlateMat);

  const wingGeo = new THREE.BoxGeometry(0.20, 0.082, 0.026);
  const wingFaceGeo = new THREE.PlaneGeometry(0.194, 0.078);
  extraDisposableGeos.push(wingGeo, wingFaceGeo);

  const leftWing = new THREE.Mesh(wingGeo, darkTrimMat);
  leftWing.position.set(-0.275, -0.004, 0.004);
  leftWing.rotation.y = 0.14;
  const leftFace = new THREE.Mesh(wingFaceGeo, leftWingPlateMat);
  leftFace.position.set(0, 0, 0.0135);
  leftWing.add(leftFace);

  const rightWing = new THREE.Mesh(wingGeo, darkTrimMat);
  rightWing.position.set(0.275, -0.004, 0.004);
  rightWing.rotation.y = -0.14;
  const rightFace = new THREE.Mesh(wingFaceGeo, rightWingPlateMat);
  rightFace.position.set(0, 0, 0.0135);
  rightWing.add(rightFace);
  deckGroup.add(leftWing, rightWing);

  // Center raised sonar binnacle pod housing (satin gunmetal bezel — zero blown glare!)
  const binnaclePodGeo = new THREE.CylinderGeometry(0.054, 0.062, 0.036, 28);
  binnaclePodGeo.rotateX(Math.PI * 0.5);
  extraDisposableGeos.push(binnaclePodGeo);
  const binnaclePod = new THREE.Mesh(binnaclePodGeo, gunmetalMat);
  binnaclePod.position.set(0, 0.006, 0.016);
  deckGroup.add(binnaclePod);

  const binnacleRimMat = new THREE.MeshPhysicalMaterial({
    color: 0x627788,
    metalness: 0.84,
    roughness: 0.34,
    clearcoat: 0.35,
    envMapIntensity: 1.55,
  });
  extraDisposableMats.push(binnacleRimMat);

  const binnacleRimGeo = new THREE.TorusGeometry(0.048, 0.0058, 12, 32);
  extraDisposableGeos.push(binnacleRimGeo);
  const binnacleRim = new THREE.Mesh(binnacleRimGeo, binnacleRimMat);
  binnacleRim.position.set(0, 0.006, 0.036);
  deckGroup.add(binnacleRim);

  // Diegetic Illuminated 16-Segment Recessed Avionics Bar-Meters (Zero flat MeshBasicMaterial bars!)
  const gaugeGroup = new THREE.Group();
  gaugeGroup.position.set(0, 0.0, 0.029);
  deckGroup.add(gaugeGroup);

  const gaugeBezelMat = binnacleRimMat;
  function makeDiegeticBar(xPos, yPos, width, colorHex, label, ticks, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(xPos, yPos, 0);
    g.rotation.y = rotY;
    gaugeGroup.add(g);

    // 3D sculpted chamfered brushed-titanium bezel frame around each recessed meter
    const frameG = new THREE.BoxGeometry(width + 0.014, 0.034, 0.009);
    extraDisposableGeos.push(frameG);
    const frameM = new THREE.Mesh(frameG, gaugeBezelMat);
    frameM.position.set(0, 0, -0.0045);
    g.add(frameM);

    // Engraved top ruler header strip (CanvasTexture with crisp mono label & ticks)
    const scaleTex = makeGaugeScaleTexture(label, ticks);
    const trackGeo = new THREE.PlaneGeometry(width, 0.024);
    const trackMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.55,
      metalness: 0.25,
      emissive: new THREE.Color(0x163848),
      emissiveMap: scaleTex,
      emissiveIntensity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.set(0, 0, 0.001);
    g.add(track);

    // 16-segment illuminated phosphor LED cell bar shader (discrete cells, dividers, scanlines & glass sheen!)
    const fillGeo = new THREE.PlaneGeometry(width - 0.008, 0.0115);
    const fillMat = new THREE.ShaderMaterial({
      uniforms: {
        uFill: { value: 1.0 },
        uColor: { value: new THREE.Color(colorHex) },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uFill;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float segs = 16.0;
          float idx = floor(vUv.x * segs);
          float cellU = fract(vUv.x * segs);
          float cellMask = smoothstep(0.08, 0.20, cellU) * smoothstep(0.92, 0.80, cellU)
                         * smoothstep(0.06, 0.22, vUv.y) * smoothstep(0.94, 0.78, vUv.y);
          float segFrac = (idx + 0.5) / segs;
          float isLit = step(segFrac, max(uFill, 0.04));
          // Vertical phosphor glow gradient + delicate horizontal CRT scanline texture
          float coreGlow = 0.65 + 0.55 * (1.0 - abs(vUv.y - 0.5) * 1.6);
          float scan = 0.88 + 0.12 * sin(vUv.y * 42.0);
          // Crisp subtle diagonal glass specular streak
          float glassStreak = exp(-pow((vUv.x * 1.6 - vUv.y * 0.65 - 0.35) * 5.2, 2.0)) * 0.16;
          vec3 unlitCol = vec3(0.025, 0.048, 0.062) * cellMask;
          vec3 litCol = uColor * cellMask * coreGlow * scan * (0.72 + 0.38 * segFrac);
          vec3 col = mix(unlitCol, litCol, isLit) + vec3(0.45, 0.72, 0.85) * glassStreak;
          gl_FragColor = vec4(clamp(col, 0.0, 2.6), 1.0);
        }
      `,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const fill = new THREE.Mesh(fillGeo, fillMat);
    fill.position.set(0, -0.0048, 0.0024);
    g.add(fill);

    // Reflective protective curved glass strip over each recessed meter
    const glassG = new THREE.PlaneGeometry(width + 0.002, 0.025);
    extraDisposableGeos.push(glassG);
    const glassM = new THREE.Mesh(glassG, glassCoverMat);
    glassM.position.set(0, 0, 0.0044);
    g.add(glassM);

    return {
      track,
      fill,
      fillMat,
      trackGeo,
      trackMat,
      fillGeo,
      setFill(frac, col) {
        fillMat.uniforms.uFill.value = frac;
        fillMat.uniforms.uColor.value.copy(col);
      },
    };
  }

  const depthBar = makeDiegeticBar(-0.275, 0.015, 0.146, 0x3ef0ff, 'DEPTH', '4000M', 0.14);
  const batteryBar = makeDiegeticBar(-0.118, -0.004, 0.106, 0x36f29c, 'PWR CELL', '100%', 0.0);
  const hullBar = makeDiegeticBar(0.118, -0.004, 0.106, 0x72e6ff, 'HULL BAR', '40MPa', 0.0);

  // Left Wing Dual Recessed Analog Pressure & Depth Dials (512px CanvasTexture faces, 3D needles & convex glass!)
  const depthDialTex = makeAnalogDialTexture('DEPTH', 'x100M', ['0', '8', '16', '24', '32', '40'], 0.80, '#5ef0ff');
  const pressDialTex = makeAnalogDialTexture('PRESS', 'MPa', ['0', '10', '20', '30', '40', '50'], 0.78, '#ffb648');

  const auxDialRingGeo = new THREE.TorusGeometry(0.0165, 0.0028, 10, 24);
  const auxDialFaceGeo = new THREE.CircleGeometry(0.0152, 24);
  const auxDialGlassGeo = new THREE.SphereGeometry(0.0158, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.34);
  auxDialGlassGeo.rotateX(Math.PI * 0.5);
  const auxNeedleGeo = new THREE.BoxGeometry(0.0016, 0.0115, 0.001);
  auxNeedleGeo.translate(0, 0.0042, 0);
  const auxCapGeo = new THREE.CylinderGeometry(0.0024, 0.0028, 0.0022, 12);
  auxCapGeo.rotateX(Math.PI * 0.5);
  extraDisposableGeos.push(auxDialRingGeo, auxDialFaceGeo, auxDialGlassGeo, auxNeedleGeo, auxCapGeo);

  const dialNeedleMats = [
    new THREE.MeshBasicMaterial({ color: 0xff6240 }),
    new THREE.MeshBasicMaterial({ color: 0xffb846 }),
  ];
  const dialFaceMats = [
    new THREE.MeshStandardMaterial({ map: depthDialTex, emissiveMap: depthDialTex, emissive: new THREE.Color(0x9ceeff), emissiveIntensity: 0.72, roughness: 0.45, metalness: 0.15 }),
    new THREE.MeshStandardMaterial({ map: pressDialTex, emissiveMap: pressDialTex, emissive: new THREE.Color(0xffc97a), emissiveIntensity: 0.72, roughness: 0.45, metalness: 0.15 }),
  ];
  extraDisposableMats.push(...dialNeedleMats, ...dialFaceMats);

  const analogNeedles = [];
  for (let d = 0; d < 2; d++) {
    const dx = -0.308 + d * 0.064;
    const dialG = new THREE.Group();
    dialG.position.set(dx, -0.021, 0.006);
    dialG.rotation.y = 0.14;
    gaugeGroup.add(dialG);

    const dr = new THREE.Mesh(auxDialRingGeo, binnacleRimMat);
    dr.position.z = 0.0012;
    const face = new THREE.Mesh(auxDialFaceGeo, dialFaceMats[d]);
    face.position.z = -0.0005;
    const needle = new THREE.Mesh(auxNeedleGeo, dialNeedleMats[d]);
    needle.position.z = 0.0014;
    needle.rotation.z = d === 0 ? 1.25 : 0.65;
    const cap = new THREE.Mesh(auxCapGeo, bezelChromeMat);
    cap.position.z = 0.0022;
    const lens = new THREE.Mesh(auxDialGlassGeo, glassCoverMat);
    lens.position.z = -0.0068;
    dialG.add(dr, face, needle, cap, lens);
    analogNeedles.push(needle);
  }

  // Live Glowing Phosphor CRT Sonar Oscilloscope (degree ticks, scanlines, echo blips & curved glass vignette!)
  const radarGeo = new THREE.CircleGeometry(0.041, 36);
  const radarMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPing: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPing;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float sweep = mod(ang + uTime * 2.2, 6.283185) / 6.283185;
        float beam = pow(max(1.0 - sweep, 1e-4), 5.2);
        float leadLine = smoothstep(0.024, 0.002, sweep);

        // Delicate recessed range rings + 36 peripheral compass degree ticks + cardinal hairlines
        float rings = smoothstep(0.036, 0.008, abs(fract(r * 3.0) - 0.5)) * 0.34 * step(r, 0.90);
        float tickStep = abs(fract((ang / 6.283185) * 36.0) - 0.5);
        float degTicks = smoothstep(0.14, 0.02, tickStep) * smoothstep(0.82, 0.85, r) * step(r, 0.94) * 0.45;
        float crossH = (smoothstep(0.018, 0.004, abs(p.x)) + smoothstep(0.018, 0.004, abs(p.y))) * 0.16 * step(r, 0.88);

        // Subtle acoustic terrain/fauna phosphor echo blips illuminated as the sweep crosses them
        float b1 = exp(-dot(p - vec2(0.36, 0.28), p - vec2(0.36, 0.28)) * 90.0) * (0.28 + 0.72 * beam);
        float b2 = exp(-dot(p - vec2(-0.42, -0.22), p - vec2(-0.42, -0.22)) * 110.0) * (0.24 + 0.76 * beam);
        float b3 = exp(-dot(p - vec2(0.14, -0.54), p - vec2(0.14, -0.54)) * 120.0) * (0.20 + 0.80 * beam);

        // Horizontal CRT phosphor scanlines + deep recessed bezel inner shadow vignette
        float scanline = 0.86 + 0.14 * sin(vUv.y * 135.0);
        float innerVig = smoothstep(1.02, 0.74, r);
        float glint = exp(-dot(p - vec2(-0.34, 0.34), p - vec2(-0.34, 0.34)) * 12.0) * 0.24;

        vec3 col = vec3(0.006, 0.034, 0.048);
        col += vec3(0.10, 0.92, 1.08) * (beam * 0.56 + leadLine * 0.85 + rings + degTicks + crossH) * scanline;
        col += vec3(1.35, 0.92, 0.26) * ((b1 + b2 + b3) * 1.15 + uPing * exp(-abs(r - (1.0 - uPing)) * 14.0) * 1.25);
        col *= (0.35 + 0.65 * innerVig);
        col += vec3(0.62, 0.88, 0.96) * glint;
        gl_FragColor = vec4(clamp(col, 0.0, 2.8), 1.0);
      }
    `,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const radarDisc = new THREE.Mesh(radarGeo, radarMat);
  radarDisc.position.set(0.0, 0.006, 0.006);
  gaugeGroup.add(radarDisc);

  // Curved reflective protective glass dome over the center CRT radar screen
  const radarGlassGeo = new THREE.SphereGeometry(0.043, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.32);
  radarGlassGeo.rotateX(Math.PI * 0.5);
  extraDisposableGeos.push(radarGlassGeo);
  const radarGlass = new THREE.Mesh(radarGlassGeo, glassCoverMat);
  radarGlass.position.set(0.0, 0.006, -0.015);
  gaugeGroup.add(radarGlass);

  // Center Sonar Ping Charge Ring Dial
  const sonarRingGeo = new THREE.RingGeometry(0.040, 0.0435, 36);
  const sonarRingMat = new THREE.MeshBasicMaterial({
    color: 0x32d4e8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });
  const sonarRing = new THREE.Mesh(sonarRingGeo, sonarRingMat);
  sonarRing.position.set(0.0, 0.006, 0.008);
  gaugeGroup.add(sonarRing);

  // Right Wing: Physical 3D Metal Toggle-Switch Bank + 3D Domed Glass Jeweled Pilot Lamps!
  const toggleNutGeo = new THREE.CylinderGeometry(0.0062, 0.0068, 0.005, 6);
  toggleNutGeo.rotateX(Math.PI * 0.5);
  const toggleBatGeo = new THREE.CylinderGeometry(0.0020, 0.0030, 0.017, 10);
  toggleBatGeo.rotateX(Math.PI * 0.5);
  extraDisposableGeos.push(toggleNutGeo, toggleBatGeo);

  for (let s = 0; s < 5; s++) {
    const sx = 0.214 + s * 0.029;
    const nut = new THREE.Mesh(toggleNutGeo, binnacleRimMat);
    nut.position.set(sx, -0.017, 0.004);
    nut.rotation.y = -0.14;
    const bat = new THREE.Mesh(toggleBatGeo, bezelChromeMat);
    bat.position.set(sx, -0.017 + (s % 2 === 0 ? 0.003 : -0.003), 0.012);
    bat.rotation.set(s % 2 === 0 ? -0.45 : 0.45, -0.14, 0);
    gaugeGroup.add(nut, bat);
  }

  // Floodlight intensity 3D domed glass pilot-lamp jewels inside knurled chrome bezels (ZERO flat yellow circles!)
  const lampPipGeo = new THREE.SphereGeometry(0.0072, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  lampPipGeo.rotateX(Math.PI * 0.5);
  const pipCollarGeo = new THREE.TorusGeometry(0.0086, 0.0020, 10, 20);
  extraDisposableGeos.push(pipCollarGeo);
  const lampPips = [];
  for (let i = 0; i < 3; i++) {
    const px = 0.232 + i * 0.036;
    const collar = new THREE.Mesh(pipCollarGeo, binnacleRimMat);
    collar.position.set(px, 0.014, 0.005);
    collar.rotation.y = -0.14;
    gaugeGroup.add(collar);

    const m = new THREE.MeshPhysicalMaterial({
      color: 0x3a2408,
      emissive: new THREE.Color(0xffa832),
      emissiveIntensity: 1.35,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.2,
    });
    const pip = new THREE.Mesh(lampPipGeo, m);
    pip.position.set(px, 0.014, 0.0042);
    pip.rotation.y = -0.14;
    gaugeGroup.add(pip);
    lampPips.push({ mesh: pip, mat: m });
  }

  // Twin Upper Bulkhead Warning Strobe Beacons (flash on Leviathan proximity / critical hull)
  const strobeGeo = new THREE.CylinderGeometry(0.017, 0.024, 0.038, 12);
  const strobeMatL = new THREE.MeshBasicMaterial({ color: 0x2a0b0b });
  const strobeMatR = new THREE.MeshBasicMaterial({ color: 0x2a0b0b });
  const strobeL = new THREE.Mesh(strobeGeo, strobeMatL);
  strobeL.position.set(-0.62, 0.39, -0.66);
  strobeL.rotation.z = -0.35;
  const strobeR = new THREE.Mesh(strobeGeo, strobeMatR);
  strobeR.position.set(0.62, 0.39, -0.66);
  strobeR.rotation.z = 0.35;
  swayGroup.add(strobeL, strobeR);

  // Restrained console bevel fill lights (clean brushed metallic reflections without blown center hotspot!)
  const cockpitFill = new THREE.PointLight(0x46b8d2, 1.05, 3.2, 1.5);
  cockpitFill.position.set(-0.18, -0.10, -0.24);
  swayGroup.add(cockpitFill);

  const cockpitRim = new THREE.PointLight(0xffb454, 0.65, 2.8, 1.6);
  cockpitRim.position.set(0, 0.24, -0.32);
  swayGroup.add(cockpitRim);

  const strobeLight = new THREE.PointLight(0xff2818, 0.0, 2.6, 1.8);
  strobeLight.position.set(0, 0.28, -0.45);
  swayGroup.add(strobeLight);

  const cCyan = new THREE.Color(0x3ef0ff);
  const cGreen = new THREE.Color(0x36f29c);
  const cAmber = new THREE.Color(0xffaa34);
  const cRed = new THREE.Color(0xff2d2d);
  const cOff = new THREE.Color(0x1f2830);

  let swayX = 0;
  let swayY = 0;
  let swayRoll = 0;

  return {
    root,
    setVisible(vis) {
      root.visible = vis;
    },
    update(dt, elapsed, state) {
      if (!root.visible) return;

      // Spring-damped inertial cockpit weight during turns & 6-DOF thrust
      const targetSwayX = THREE.MathUtils.clamp(-(state.yawVel || 0) * 0.018 - (state.strafeVel || 0) * 0.0025, -0.028, 0.028);
      const targetSwayY = THREE.MathUtils.clamp(-(state.pitchVel || 0) * 0.016 - (state.vertVel || 0) * 0.0025, -0.024, 0.024);
      const targetRoll = THREE.MathUtils.clamp(-(state.yawVel || 0) * 0.032 - (state.strafeVel || 0) * 0.004, -0.055, 0.055);

      const k = 1.0 - Math.exp(-dt * 8.5);
      swayX += (targetSwayX - swayX) * k;
      swayY += (targetSwayY - swayY) * k;
      swayRoll += (targetRoll - swayRoll) * k;

      const shake = (state.shake || 0);
      const jx = shake > 0.001 ? Math.sin(elapsed * 57.0) * shake * 0.014 : 0;
      const jy = shake > 0.001 ? Math.cos(elapsed * 63.0) * shake * 0.014 : 0;

      swayGroup.position.set(swayX + jx, swayY + jy, 0);
      swayGroup.rotation.z = swayRoll;

      // Diegetic 16-segment depth/pressure meter + live analog dial needles!
      const depthNorm = THREE.MathUtils.clamp((state.depth || 40) / 480.0, 0.14, 1.0);
      const tmpDepthCol = cCyan.clone().lerp(cAmber, THREE.MathUtils.smoothstep(depthNorm, 0.45, 0.85));
      depthBar.setFill(depthNorm, tmpDepthCol);
      analogNeedles[0].rotation.z = 2.15 - depthNorm * 3.85;
      analogNeedles[1].rotation.z = 1.95 - THREE.MathUtils.clamp(depthNorm * 0.88 + 0.12 * Math.sin(elapsed * 1.4), 0.1, 1.0) * 3.6;

      // Diegetic 16-segment power cell meter
      const batt = THREE.MathUtils.clamp(state.battery ?? 1.0, 0.02, 1.0);
      batteryBar.setFill(batt, batt > 0.35 ? cGreen : batt > 0.18 ? cAmber : cRed);

      // Diegetic 16-segment hull integrity meter
      const hull = THREE.MathUtils.clamp(state.hull ?? 1.0, 0.02, 1.0);
      hullBar.setFill(hull, hull > 0.45 ? cCyan : hull > 0.25 ? cAmber : cRed);

      // Sonar ring charge pulse & live rotating CRT radar scope
      const charge = THREE.MathUtils.clamp(state.sonarCharge ?? 1.0, 0.0, 1.0);
      const pingPulse = state.sonarFlash || 0;
      radarMat.uniforms.uTime.value = elapsed;
      radarMat.uniforms.uPing.value = pingPulse;
      const ringScale = 0.86 + charge * 0.14 + pingPulse * 0.32;
      sonarRing.scale.setScalar(ringScale);
      sonarRingMat.color.setRGB(
        0.18 + pingPulse * 1.1,
        0.82 + pingPulse * 0.9,
        0.94 + pingPulse * 0.9
      );

      // Floodlight 3D domed glass jewel pilot-lamp array
      const floodLvl = state.floodLevel ?? 2; // 2=HI, 1=DIM, 0=SILENT
      for (let i = 0; i < 3; i++) {
        const lit = (floodLvl === 2) || (floodLvl === 1 && i < 2) || (floodLvl === 0 && i === 0);
        if (lit) {
          lampPips[i].mat.emissive.copy(floodLvl === 0 ? cCyan : cAmber);
          lampPips[i].mat.emissiveIntensity = 1.45;
        } else {
          lampPips[i].mat.emissive.copy(cOff);
          lampPips[i].mat.emissiveIntensity = 0.12;
        }
      }

      // Warning strobes when leviathan alert is active or hull/battery critical
      const alert = Math.max(state.threatLevel || 0, hull < 0.3 ? 0.85 : 0, batt < 0.16 ? 0.75 : 0);
      if (alert > 0.12) {
        const pulseL = Math.pow(Math.max(0, Math.sin(elapsed * (7.5 + alert * 5.0))), 3.0) * alert;
        const pulseR = Math.pow(Math.max(0, Math.sin(elapsed * (7.5 + alert * 5.0) + Math.PI)), 3.0) * alert;
        strobeMatL.color.setRGB(0.2 + pulseL * 2.4, 0.03 + pulseL * 0.28, 0.02);
        strobeMatR.color.setRGB(0.2 + pulseR * 2.4, 0.03 + pulseR * 0.28, 0.02);
        strobeLight.intensity = (pulseL + pulseR) * 1.8;
      } else {
        strobeMatL.color.setRGB(0.12, 0.03, 0.03);
        strobeMatR.color.setRGB(0.12, 0.03, 0.03);
        strobeLight.intensity = 0;
      }

      // Modulate subtle interior console glow with depth
      cockpitFill.intensity = 0.92 + (state.floodIntensity || 0) * 0.32;
    },
    dispose() {
      camera.remove(root);
      frameGeo.dispose();
      gasketGeo.dispose();
      consoleGeo.dispose();
      boltGeo.dispose();
      radarGeo.dispose();
      radarMat.dispose();
      sonarRingGeo.dispose();
      lampPipGeo.dispose();
      strobeGeo.dispose();
      strutGeos.forEach((g) => g.dispose());
      extraDisposableGeos.forEach((g) => g.dispose());
      extraDisposableMats.forEach((m) => m.dispose());
      extraDisposableTexs.forEach((t) => t.dispose());
      depthBar.trackGeo.dispose();
      depthBar.trackMat.dispose();
      depthBar.fillGeo.dispose();
      depthBar.fillMat.dispose();
      batteryBar.trackGeo.dispose();
      batteryBar.trackMat.dispose();
      batteryBar.fillGeo.dispose();
      batteryBar.fillMat.dispose();
      hullBar.trackGeo.dispose();
      hullBar.trackMat.dispose();
      hullBar.fillGeo.dispose();
      hullBar.fillMat.dispose();
      lampPips.forEach((p) => p.mat.dispose());
      titaniumMat.dispose();
      darkTrimMat.dispose();
      gunmetalMat.dispose();
      rubberGripMat.dispose();
      bezelChromeMat.dispose();
      glassCoverMat.dispose();
      glassGlintMat.dispose();
      browGlowMat.dispose();
      ochreAccentMat.dispose();
      boltMat.dispose();
      sonarRingMat.dispose();
      strobeMatL.dispose();
      strobeMatR.dispose();
      cockpitPBR.dispose();
    },
  };
}

// ----------------------------------------------------------------------------
// 3. External Bathyscaphe Submersible Model (Blender 4.5 hadal_bathyscaphe.glb
//    with clean hot-swap hook for craft-v3/hadal_bathyscaphe_v3.glb!)
//    Upgraded wet clearcoat marine titanium PBR + transparent optical acrylic
//    dome with live illuminated interior sonar/amber cockpit instrumentation +
//    port/starboard marine navigation beacons!
// ----------------------------------------------------------------------------

export function createExternalProbe(scene, options = {}) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  const glbPBR = loadBrushedMetalPBR(false, 1.35);
  let ledLensMat = null;
  let viewportMat = null;
  let cockpitGlowMat = null;
  let activeModel = null;
  let activeModelUrl = null;
  let isActiveV3 = false;
  let armLNode = null;
  let armRNode = null;
  let thrusterLNode = null;
  let thrusterRNode = null;
  let armLBaseRot = new THREE.Euler();
  let armRBaseRot = new THREE.Euler();
  let thrusterLBaseRot = new THREE.Euler();
  let thrusterRBaseRot = new THREE.Euler();

  const modelHolder = new THREE.Group();
  root.add(modelHolder);

  const gltfLoader = new GLTFLoader();

  function upgradeBathyscapheMaterials(model, isV3) {
    ledLensMat = null;
    viewportMat = null;
    cockpitGlowMat = null;
    armLNode = model.getObjectByName('Arm_L') || null;
    armRNode = model.getObjectByName('Arm_R') || null;
    thrusterLNode = model.getObjectByName('Thruster_L') || null;
    thrusterRNode = model.getObjectByName('Thruster_R') || null;
    if (armLNode) armLBaseRot.copy(armLNode.rotation);
    if (armRNode) armRBaseRot.copy(armRNode.rotation);
    if (thrusterLNode) thrusterLBaseRot.copy(thrusterLNode.rotation);
    if (thrusterRNode) thrusterRBaseRot.copy(thrusterRNode.rotation);

    model.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const hasVCol = Boolean(child.geometry?.attributes?.color);
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      const replaced = [];

      for (let i = 0; i < mats.length; i++) {
        const src = mats[i];
        const rawName = (src.name || child.name || '').toLowerCase();
        let mat = src;

        if (isV3 && src.isMeshStandardMaterial) {
          // Preserve @blender-craft's baked WebP PBR maps & COLOR_0 BVH AO while adding wet physical clearcoat!
          if (rawName === 'viewport_acrylic' || rawName.includes('viewport') || rawName.includes('acrylic')) {
            mat = new THREE.MeshPhysicalMaterial({
              name: src.name,
              color: 0x164458,
              metalness: 0.08,
              roughness: 0.03,
              clearcoat: 1.0,
              clearcoatRoughness: 0.02,
              reflectivity: 1.0,
              transparent: true,
              opacity: 0.34,
              depthWrite: false,
              emissive: new THREE.Color(0xff922e),
              emissiveIntensity: 0.16,
              envMapIntensity: 3.35,
            });
            child.renderOrder = 14;
            viewportMat = mat;
          } else if (rawName === 'cockpit_glow' || rawName.includes('cockpit')) {
            // Hide the v3 GLB's floating orange torus hoop completely — replaced by our sealed ribbed
            // titanium pressure bulkhead, ergonomic pilot seat, backlit console & dual joysticks!
            mat = src.clone();
            mat.visible = false;
            if (!Array.isArray(child.material)) child.visible = false;
            cockpitGlowMat = null;
          } else if (rawName === 'led_lens' || rawName.includes('led')) {
            mat = new THREE.MeshStandardMaterial({
              name: src.name,
              color: 0xfff2d6,
              metalness: 0.0,
              roughness: 0.08,
              emissive: new THREE.Color(0xffdfa6),
              emissiveIntensity: 1.75,
            });
            ledLensMat = mat;
          } else if (rawName.includes('ochre') || rawName.includes('yellow')) {
            // Wet clearcoat marine-urethane deep-sea expedition ochre (crisp ocean specular + weathered 1024px v3 scuffs, rivets & ballast vents!)
            const warmTint = src.color ? src.color.clone().multiply(new THREE.Color(1.10, 0.90, 0.62)) : new THREE.Color(0xec961c);
            mat = new THREE.MeshPhysicalMaterial({
              name: src.name,
              color: warmTint,
              map: src.map || null,
              normalMap: src.normalMap || null,
              normalScale: src.normalScale ? src.normalScale.clone().multiplyScalar(1.25) : new THREE.Vector2(1.25, 1.25),
              roughnessMap: src.roughnessMap || null,
              metalnessMap: src.metalnessMap || null,
              metalness: Math.max(0.24, src.metalness ?? 0.26),
              roughness: Math.min(0.32, src.roughness ?? 0.30),
              clearcoat: 0.88,
              clearcoatRoughness: 0.12,
              vertexColors: hasVCol,
              envMapIntensity: 2.42,
            });
          } else if (rawName.includes('arm') || rawName.includes('steel')) {
            mat = new THREE.MeshPhysicalMaterial({
              name: src.name,
              color: src.color ? src.color.clone() : new THREE.Color(0xdce8f4),
              map: src.map || null,
              normalMap: src.normalMap || null,
              normalScale: src.normalScale ? src.normalScale.clone() : new THREE.Vector2(0.75, 0.75),
              roughnessMap: src.roughnessMap || null,
              metalnessMap: src.metalnessMap || null,
              metalness: Math.max(0.84, src.metalness ?? 0.90),
              roughness: Math.min(0.28, src.roughness ?? 0.22),
              clearcoat: 0.55,
              clearcoatRoughness: 0.10,
              vertexColors: hasVCol,
              envMapIntensity: 2.85,
            });
          } else {
            // sub_titanium_dark & structural skids/thrusters
            mat = new THREE.MeshPhysicalMaterial({
              name: src.name,
              color: src.color ? src.color.clone() : new THREE.Color(0x5c7488),
              map: src.map || null,
              normalMap: src.normalMap || null,
              normalScale: src.normalScale ? src.normalScale.clone() : new THREE.Vector2(0.8, 0.8),
              roughnessMap: src.roughnessMap || null,
              metalnessMap: src.metalnessMap || null,
              metalness: Math.max(0.72, src.metalness ?? 0.78),
              roughness: Math.min(0.38, src.roughness ?? 0.30),
              clearcoat: 0.48,
              clearcoatRoughness: 0.14,
              vertexColors: hasVCol,
              envMapIntensity: 2.55,
            });
          }
        } else if (rawName === 'sub_titanium_yellow' || rawName.includes('yellow') || rawName.includes('ochre') || rawName.includes('hull')) {
          mat = new THREE.MeshPhysicalMaterial({
            name: src.name,
            color: 0xec9e1c,
            metalness: 0.34,
            roughness: 0.30,
            clearcoat: 0.68,
            clearcoatRoughness: 0.14,
            normalMap: glbPBR.normalMap,
            normalScale: new THREE.Vector2(0.14, 0.14),
            envMapIntensity: 1.95,
          });
        } else if (rawName === 'sub_dark_frame' || rawName.includes('frame') || rawName.includes('skid') || rawName.includes('dark') || rawName.includes('thruster')) {
          mat = new THREE.MeshPhysicalMaterial({
            name: src.name,
            color: 0x627c92,
            map: glbPBR.map,
            normalMap: glbPBR.normalMap,
            normalScale: new THREE.Vector2(0.45, 0.45),
            roughnessMap: glbPBR.roughnessMap,
            metalness: 0.80,
            roughness: 0.28,
            clearcoat: 0.45,
            clearcoatRoughness: 0.16,
            envMapIntensity: 2.55,
          });
        } else if (rawName === 'arm_steel' || rawName.includes('arm') || rawName.includes('claw') || rawName.includes('steel') || rawName.includes('chrome')) {
          mat = new THREE.MeshPhysicalMaterial({
            name: src.name,
            color: 0xdce9f4,
            map: glbPBR.map,
            normalMap: glbPBR.normalMap,
            normalScale: new THREE.Vector2(0.38, 0.38),
            roughnessMap: glbPBR.roughnessMap,
            metalness: 0.92,
            roughness: 0.20,
            clearcoat: 0.52,
            clearcoatRoughness: 0.10,
            envMapIntensity: 2.85,
          });
        } else if (rawName === 'viewport_acrylic' || rawName.includes('viewport') || rawName.includes('acrylic') || rawName.includes('glass') || rawName.includes('dome')) {
          mat = new THREE.MeshPhysicalMaterial({
            name: src.name,
            color: 0x1a485c,
            metalness: 0.08,
            roughness: 0.03,
            clearcoat: 1.0,
            clearcoatRoughness: 0.02,
            reflectivity: 1.0,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
            emissive: new THREE.Color(0xff922e),
            emissiveIntensity: 0.22,
            envMapIntensity: 3.15,
          });
          child.renderOrder = 14;
          viewportMat = mat;
        } else if (rawName === 'led_lens' || rawName.includes('led') || rawName.includes('lamp') || rawName.includes('light')) {
          mat = new THREE.MeshStandardMaterial({
            name: src.name,
            color: 0xfff6e2,
            metalness: 0.0,
            roughness: 0.06,
            emissive: new THREE.Color(0xffe9c2),
            emissiveIntensity: 2.4,
          });
          ledLensMat = mat;
        } else if (src.isMeshStandardMaterial) {
          src.envMapIntensity = Math.max(src.envMapIntensity || 1.0, 1.85);
          src.needsUpdate = true;
        }

        replaced.push(mat);
        if (mat !== src && typeof src.dispose === 'function') src.dispose();
      }

      child.material = Array.isArray(child.material) ? replaced : replaced[0];
    });
  }

  function loadBathyscapheModel(url, fallbackUrl = null) {
    activeModelUrl = url;
    return loadGLBQueued(gltfLoader, url)
      .then((gltf) => {
        if (activeModel) {
          modelHolder.remove(activeModel);
          activeModel = null;
        }
        const model = gltf.scene;
        const isV3 = url.includes('hadal_bathyscaphe_v3.glb');
        const isV2 = url.includes('wave3-v2/models/hadal_bathyscaphe.glb');
        isActiveV3 = isV3;

        if (isV3) {
          // Measured v3 bbox: 3.78 x 2.84 x 5.574m, base Y=0, forward -Z.
          // Scale 0.74 -> 2.80 x 2.10 x 4.12m; center Y around pressure sphere axis (-1.04m).
          model.scale.setScalar(0.74);
          model.position.set(0, -1.04, 0);
        } else if (isV2) {
          model.scale.setScalar(0.78);
          model.position.set(0, -1.11, 0);
        } else {
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.01);
          model.scale.setScalar(4.0 / maxDim);
          const scaledBox = new THREE.Box3().setFromObject(model);
          const center = scaledBox.getCenter(new THREE.Vector3());
          model.position.set(-center.x, -center.y, -center.z);
        }

        upgradeBathyscapheMaterials(model, isV3);
        // Position our watertight sealed titanium pressure cabin & roll-cage weld brackets for v3 vs v2!
        weldBracketsGroup.visible = isV3;
        if (isV3) {
          interiorGroup.position.set(0, -0.065, -1.245);
          interiorGroup.scale.setScalar(1.0);
          cabinHalo.position.set(0, -0.10, -1.68);
          navPort.g.position.set(-1.22, 0.28, 1.12);
          navStbd.g.position.set(1.22, 0.28, 1.12);
          navDorsal.g.position.set(0.0, 1.14, 0.18);
          cavRings[0].position.set(-1.08, 0.01, 1.18);
          cavRings[1].position.set(1.08, 0.01, 1.18);
        } else {
          interiorGroup.position.set(0, -0.04, -1.06);
          interiorGroup.scale.setScalar(0.88);
          cabinHalo.position.set(0, -0.04, -1.36);
          navPort.g.position.set(-1.14, 0.16, 0.96);
          navStbd.g.position.set(1.14, 0.16, 0.96);
          navDorsal.g.position.set(0.0, 1.30, 0.36);
          cavRings[0].position.set(-1.05, 0.03, 1.35);
          cavRings[1].position.set(1.05, 0.03, 1.35);
        }

        activeModel = model;
        modelHolder.add(model);
        return url;
      })
      .catch((err) => {
        if (fallbackUrl && fallbackUrl !== url) {
          return loadBathyscapheModel(fallbackUrl, null);
        }
        console.error('[Hadal] Failed to load bathyscaphe GLB:', err);
        return null;
      });
  }

  const wantsV3 =
    options.useV3 !== false &&
    (USE_V3_BATHYSCAPHE === true ||
      (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('bathyscaphe') === 'v3'));
  const initialUrl = options.modelUrl || (wantsV3 ? BATHYSCAPHE_MODEL_PATHS.v3 : BATHYSCAPHE_MODEL_PATHS.v2);
  loadBathyscapheModel(initialUrl, wantsV3 ? BATHYSCAPHE_MODEL_PATHS.v2 : null);

  // --------------------------------------------------------------------------
  // Watertight Sealed Ribbed Titanium Pressure Cabin Interior (100% blocks all
  // hollow exterior ballast sightlines through the transparent acrylic dome!)
  // Includes: dark matte ribbed pressure bulkhead, sculpted pilot bucket seat
  // & headrest, recessed gunmetal multi-screen instrument console, backlit
  // amber/cyan LEDs, dual control joysticks & warm interior cabin downlight!
  // --------------------------------------------------------------------------
  const interiorGroup = new THREE.Group();
  interiorGroup.position.set(0, -0.065, -1.245);
  root.add(interiorGroup);

  const probeExtraGeos = [];
  const probeExtraMats = [];
  const probeExtraTexs = [];

  // Procedural high-DPI interior dome textures (quilted neoprene upholstery, diamond-tread deck, glowing telemetry screens!)
  function makeQuiltedSeatTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#181e26';
    ctx.fillRect(0, 0, 256, 256);
    // Horizontal padded marine-neoprene tuck-and-roll ribs + crisp contrast stitching
    for (let y = 0; y < 256; y += 32) {
      const grad = ctx.createLinearGradient(0, y, 0, y + 32);
      grad.addColorStop(0, '#0d1117');
      grad.addColorStop(0.22, '#222b35');
      grad.addColorStop(0.55, '#28333f');
      grad.addColorStop(0.88, '#171d24');
      grad.addColorStop(1, '#090c10');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, 256, 32);
      ctx.strokeStyle = 'rgba(218, 148, 52, 0.26)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y + 3);
      ctx.lineTo(256, y + 3);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    probeExtraTexs.push(tex);
    return tex;
  }

  function makeTreadPlateTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#10171f';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#293744';
    for (let gy = 8; gy < 256; gy += 24) {
      for (let gx = 8; gx < 256; gx += 24) {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(((gx + gy) / 24) % 2 === 0 ? Math.PI * 0.25 : -Math.PI * 0.25);
        ctx.fillRect(-7, -2, 14, 4);
        ctx.restore();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    probeExtraTexs.push(tex);
    return tex;
  }

  function makeCabinTelemetryTex(header, lines, primaryStr, accentStr) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#040c12';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(72, 208, 232, 0.22)';
    ctx.lineWidth = 2;
    for (let x = 32; x < 512; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 48); ctx.lineTo(x, 240); ctx.stroke();
    }
    for (let y = 64; y < 240; y += 36) {
      ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(496, y); ctx.stroke();
    }
    ctx.fillStyle = primaryStr;
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillStyle = '#030a10';
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    ctx.fillText(header, 16, 29);
    // Crisp glowing waveform trace
    ctx.strokeStyle = accentStr;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 18; x < 494; x += 6) {
      const t = (x - 18) / 476;
      const y = 132 + Math.sin(t * 16.0) * 28 * Math.cos(t * 4.8) + Math.sin(t * 33.0) * 9;
      if (x === 18) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Crisp digital telemetry readouts & segmented bars
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    lines.forEach((txt, idx) => {
      ctx.fillStyle = idx === 0 ? accentStr : primaryStr;
      ctx.fillText(txt, 20, 198 + idx * 28);
    });
    for (let b = 0; b < 10; b++) {
      const h = 18 + ((b * 17 + 9) % 44);
      ctx.fillStyle = b > 7 ? accentStr : primaryStr;
      ctx.fillRect(298 + b * 19, 240 - h, 13, h);
    }
    ctx.strokeStyle = primaryStr;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 504, 248);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    probeExtraTexs.push(tex);
    return tex;
  }

  const seatQuiltTex = makeQuiltedSeatTexture();
  const treadDeckTex = makeTreadPlateTexture();
  const cabinLeftTex = makeCabinTelemetryTex('BATHYMETRY · 4082M', ['PRESS 41.2 MPa', 'O2 98% · TRIM 0.2'], '#38e0f6', '#ffb442');
  const cabinRightTex = makeCabinTelemetryTex('HYDROPHONE · 42 KHZ', ['THRUST 74% · NOM', 'BALLAST LOCKED'], '#42f2a8', '#52e8ff');
  const eyebrowTex = makeCabinTelemetryTex('DSV HADAL-IV · LIFE SUPP NOM · O2 OK · COMMS 42K', ['CABIN 1.01 ATM · HULL 100%'], '#f6a838', '#46f0ff');

  const bulkheadMat = new THREE.MeshStandardMaterial({
    color: 0x0b1117,
    normalMap: glbPBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: glbPBR.roughnessMap,
    metalness: 0.56,
    roughness: 0.72,
    side: THREE.DoubleSide,
    envMapIntensity: 0.85,
  });
  const ribTitaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x26323d,
    metalness: 0.82,
    roughness: 0.34,
    clearcoat: 0.28,
    envMapIntensity: 1.75,
  });
  const dashMat = new THREE.MeshPhysicalMaterial({
    color: 0x161f28,
    normalMap: glbPBR.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    metalness: 0.72,
    roughness: 0.40,
    clearcoat: 0.22,
    envMapIntensity: 1.55,
  });
  const seatLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    roughness: 0.82,
    metalness: 0.08,
    envMapIntensity: 0.75,
  });
  const harnessOchreMat = new THREE.MeshStandardMaterial({
    color: 0xd48520,
    roughness: 0.58,
    metalness: 0.14,
  });
  const steelClampMat = new THREE.MeshPhysicalMaterial({
    color: 0x627788,
    map: glbPBR.map,
    normalMap: glbPBR.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: glbPBR.roughnessMap,
    metalness: 0.86,
    roughness: 0.26,
    clearcoat: 0.5,
    envMapIntensity: 2.45,
  });
  probeExtraMats.push(bulkheadMat, ribTitaniumMat, dashMat, seatLeatherMat, harnessOchreMat, steelClampMat);

  // 1. Sealed Opaque Dark Matte Titanium Pressure Chamber Liner (flush inside the 0.62m bolted collar!)
  const linerCylGeo = new THREE.CylinderGeometry(0.605, 0.605, 0.56, 32, 1, true);
  linerCylGeo.rotateX(Math.PI * 0.5);
  const linerCyl = new THREE.Mesh(linerCylGeo, bulkheadMat);
  linerCyl.position.set(0, 0, 0.26); // extends cleanly aft inside the pressure hull (z: -1.26 -> -0.70)
  interiorGroup.add(linerCyl);
  probeExtraGeos.push(linerCylGeo);

  // Solid sealed curved aft pressure bulkhead dome cap (100% opaque, zero light or ballast bleed!)
  const aftCapGeo = new THREE.SphereGeometry(0.605, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55);
  aftCapGeo.rotateX(Math.PI * 0.5);
  const aftCap = new THREE.Mesh(aftCapGeo, bulkheadMat);
  aftCap.position.set(0, 0, 0.42);
  interiorGroup.add(aftCap);
  probeExtraGeos.push(aftCapGeo);

  // Solid circular diamond-tread titanium floorplate strictly inscribed inside 0.605m liner & 0.622m acrylic bubble!
  const deckPlateMat = new THREE.MeshPhysicalMaterial({
    color: 0x26323d,
    map: treadDeckTex,
    roughness: 0.48,
    metalness: 0.78,
    clearcoat: 0.25,
    envMapIntensity: 1.5,
  });
  const seatQuiltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: seatQuiltTex,
    roughness: 0.78,
    metalness: 0.08,
    envMapIntensity: 0.85,
  });
  const cableBraidMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d5c,
    metalness: 0.72,
    roughness: 0.42,
    envMapIntensity: 1.45,
  });
  const gaiterRubberMat = new THREE.MeshStandardMaterial({
    color: 0x11151b,
    roughness: 0.88,
    metalness: 0.08,
  });
  probeExtraMats.push(deckPlateMat, seatQuiltMat, cableBraidMat, gaiterRubberMat);

  const floorDeckGeo = new THREE.CylinderGeometry(0.41, 0.37, 0.045, 28);
  const floorDeck = new THREE.Mesh(floorDeckGeo, deckPlateMat);
  floorDeck.position.set(0, -0.44, 0.26);
  interiorGroup.add(floorDeck);
  probeExtraGeos.push(floorDeckGeo);

  // 4 machined concentric internal titanium pressure ribs + 6 curved longitudinal wall stringers
  const ribRingGeo = new THREE.TorusGeometry(0.585, 0.018, 10, 32);
  probeExtraGeos.push(ribRingGeo);
  for (let r = 0; r < 4; r++) {
    const rib = new THREE.Mesh(ribRingGeo, ribTitaniumMat);
    rib.position.set(0, 0, 0.02 + r * 0.145);
    interiorGroup.add(rib);
  }
  const stringerGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.54, 8);
  stringerGeo.rotateX(Math.PI * 0.5);
  probeExtraGeos.push(stringerGeo);
  for (let s = 0; s < 6; s++) {
    const ang = -Math.PI * 0.12 + (s / 5) * Math.PI * 1.24;
    const st = new THREE.Mesh(stringerGeo, ribTitaniumMat);
    st.position.set(Math.cos(ang) * 0.575, Math.sin(ang) * 0.575, 0.25);
    interiorGroup.add(st);
  }

  // 6 Braided Hydraulic & Instrumentation Cable Bundles curving smoothly along inner titanium pressure ribs!
  const cableSpecs = [
    [new THREE.Vector3(-0.54, 0.14, 0.44), new THREE.Vector3(-0.55, 0.18, 0.22), new THREE.Vector3(-0.46, 0.12, 0.12)],
    [new THREE.Vector3(-0.52, -0.18, 0.44), new THREE.Vector3(-0.53, -0.16, 0.18), new THREE.Vector3(-0.34, -0.24, 0.02)],
    [new THREE.Vector3(0.54, 0.16, 0.44), new THREE.Vector3(0.55, 0.14, 0.18), new THREE.Vector3(0.32, -0.22, 0.02)],
    [new THREE.Vector3(0.52, -0.14, 0.44), new THREE.Vector3(0.52, -0.24, 0.16), new THREE.Vector3(0.28, -0.32, 0.01)],
    [new THREE.Vector3(-0.34, 0.44, 0.44), new THREE.Vector3(-0.32, 0.46, 0.22), new THREE.Vector3(-0.16, 0.45, 0.05)],
    [new THREE.Vector3(0.34, 0.44, 0.44), new THREE.Vector3(0.32, 0.46, 0.22), new THREE.Vector3(0.16, 0.45, 0.05)],
  ];
  for (let ci = 0; ci < cableSpecs.length; ci++) {
    const cCurve = new THREE.CatmullRomCurve3(cableSpecs[ci]);
    const cGeo = new THREE.TubeGeometry(cCurve, 18, ci % 2 === 0 ? 0.012 : 0.0085, 8, false);
    probeExtraGeos.push(cGeo);
    interiorGroup.add(new THREE.Mesh(cGeo, ci % 3 === 0 ? harnessOchreMat : cableBraidMat));
  }

  // Overhead Annunciator Eyebrow Bar + Warm 2700K Reading Lamp mounted cleanly at upper inner pressure collar!
  const overheadFixtureGeo = new THREE.CylinderGeometry(0.068, 0.084, 0.028, 16);
  const overheadLensGeo = new THREE.CircleGeometry(0.058, 16);
  const overheadLensMat = new THREE.MeshBasicMaterial({ color: 0xffc670 });
  const eyebrowBodyGeo = new THREE.CylinderGeometry(0.026, 0.030, 0.34, 12);
  eyebrowBodyGeo.rotateZ(Math.PI * 0.5);
  const eyebrowScreenGeo = new THREE.PlaneGeometry(0.29, 0.032);
  const eyebrowScreenMat = new THREE.MeshBasicMaterial({ map: eyebrowTex, side: THREE.DoubleSide });
  probeExtraGeos.push(overheadFixtureGeo, overheadLensGeo, eyebrowBodyGeo, eyebrowScreenGeo);
  probeExtraMats.push(overheadLensMat, eyebrowScreenMat);

  const ovFix = new THREE.Mesh(overheadFixtureGeo, ribTitaniumMat);
  ovFix.position.set(0, 0.525, 0.14);
  const ovLens = new THREE.Mesh(overheadLensGeo, overheadLensMat);
  ovLens.rotation.x = Math.PI * 0.5;
  ovLens.position.set(0, 0.509, 0.14);
  const eyebrowPod = new THREE.Mesh(eyebrowBodyGeo, dashMat);
  eyebrowPod.position.set(0, 0.455, 0.03);
  const eyebrowScreen = new THREE.Mesh(eyebrowScreenGeo, eyebrowScreenMat);
  eyebrowScreen.position.set(0, 0.442, 0.004);
  eyebrowScreen.rotation.x = 0.58;
  interiorGroup.add(ovFix, ovLens, eyebrowPod, eyebrowScreen);

  // 2. Sculpted Quilted Ergonomic Deep-Sea Pilot Bucket Seat (ZERO flat primitive boxes!)
  const seatGroup = new THREE.Group();
  seatGroup.position.set(0, -0.34, 0.30);
  interiorGroup.add(seatGroup);

  // Tubular titanium shock-absorber seat pedestal
  const seatPedGeo = new THREE.CylinderGeometry(0.052, 0.068, 0.11, 14);
  const seatBaseShape = new THREE.Shape();
  seatBaseShape.absarc(0, 0, 0.16, 0, Math.PI * 2, false);
  const seatShellShape = new THREE.Shape();
  seatShellShape.moveTo(-0.15, -0.02);
  seatShellShape.quadraticCurveTo(-0.19, 0.22, -0.15, 0.44);
  seatShellShape.quadraticCurveTo(0.0, 0.49, 0.15, 0.44);
  seatShellShape.quadraticCurveTo(0.19, 0.22, 0.15, -0.02);
  seatShellShape.closePath();
  const seatShellGeo = new THREE.ExtrudeGeometry(seatShellShape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 4,
  });
  const backPadGeo = new THREE.CapsuleGeometry(0.028, 0.22, 6, 12);
  backPadGeo.rotateZ(Math.PI * 0.5);
  const panPadGeo = new THREE.CapsuleGeometry(0.030, 0.24, 6, 12);
  panPadGeo.rotateZ(Math.PI * 0.5);
  const sideBolsterGeo = new THREE.CapsuleGeometry(0.040, 0.32, 8, 12);
  const thighBolsterGeo = new THREE.CapsuleGeometry(0.036, 0.20, 8, 12);
  thighBolsterGeo.rotateX(Math.PI * 0.5);
  const headrestGeo = new THREE.CapsuleGeometry(0.042, 0.125, 8, 14);
  headrestGeo.rotateZ(Math.PI * 0.5);
  const buckleGeo = new THREE.CylinderGeometry(0.030, 0.032, 0.022, 16);
  buckleGeo.rotateX(Math.PI * 0.5);
  probeExtraGeos.push(seatPedGeo, seatShellGeo, backPadGeo, panPadGeo, sideBolsterGeo, thighBolsterGeo, headrestGeo, buckleGeo);

  const seatPed = new THREE.Mesh(seatPedGeo, ribTitaniumMat);
  seatPed.position.set(0, -0.05, 0.0);
  const seatShell = new THREE.Mesh(seatShellGeo, dashMat);
  seatShell.position.set(0, 0.05, 0.09);
  seatShell.rotation.x = -0.17;
  seatGroup.add(seatPed, seatShell);

  // 4 rounded horizontal quilted backrest cushion bolsters + 3 rounded seat-pan cushions!
  for (let b = 0; b < 4; b++) {
    const pad = new THREE.Mesh(backPadGeo, seatQuiltMat);
    pad.position.set(0, 0.12 + b * 0.088, 0.072 + b * 0.014);
    pad.rotation.x = -0.17;
    seatGroup.add(pad);
  }
  for (let p = 0; p < 3; p++) {
    const pan = new THREE.Mesh(panPadGeo, seatQuiltMat);
    pan.position.set(0, 0.042, -0.11 + p * 0.075);
    seatGroup.add(pan);
  }
  for (const side of [-1, 1]) {
    const sb = new THREE.Mesh(sideBolsterGeo, seatQuiltMat);
    sb.position.set(side * 0.158, 0.26, 0.055);
    sb.rotation.set(-0.17, 0, -side * 0.08);
    const tb = new THREE.Mesh(thighBolsterGeo, seatQuiltMat);
    tb.position.set(side * 0.155, 0.055, -0.035);
    seatGroup.add(sb, tb);

    // Curved TubeGeometry 4-point safety harness strap hugging the FRONT of the sculpted quilted cushions into the steel buckle!
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.095, 0.44, 0.095),
      new THREE.Vector3(side * 0.092, 0.34, 0.046),
      new THREE.Vector3(side * 0.068, 0.22, 0.028),
      new THREE.Vector3(side * 0.022, 0.132, 0.022),
    ]);
    const strapTubeGeo = new THREE.TubeGeometry(strapCurve, 14, 0.015, 8, false);
    probeExtraGeos.push(strapTubeGeo);
    seatGroup.add(new THREE.Mesh(strapTubeGeo, harnessOchreMat));
  }

  const headrest = new THREE.Mesh(headrestGeo, seatQuiltMat);
  headrest.position.set(0, 0.515, 0.122);
  const buckle = new THREE.Mesh(buckleGeo, steelClampMat);
  buckle.position.set(0, 0.132, 0.024);
  seatGroup.add(headrest, buckle);

  // 3. Curved Sculpted Aerospace Avionics Console strictly inside the 0.622m acrylic bubble (R <= 0.54m everywhere!)
  // ZERO flat untextured dark blocks — curved beveled flight deck w/ high-DPI CanvasTexture screens, CRT sonar & ribbed HOTAS!
  const consolePodGroup = new THREE.Group();
  consolePodGroup.position.set(0, -0.32, -0.04);
  interiorGroup.add(consolePodGroup);

  // Curved beveled fiberglass/titanium avionics binnacle shell (ExtrudeGeometry w/ 4-seg rounded bevels!)
  const binnacleShape = new THREE.Shape();
  binnacleShape.moveTo(-0.29, -0.07);
  binnacleShape.quadraticCurveTo(-0.31, 0.02, -0.22, 0.068);
  binnacleShape.quadraticCurveTo(0.0, 0.094, 0.22, 0.068);
  binnacleShape.quadraticCurveTo(0.31, 0.02, 0.29, -0.07);
  binnacleShape.quadraticCurveTo(0.0, -0.09, -0.29, -0.07);
  const binnacleBodyGeo = new THREE.ExtrudeGeometry(binnacleShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 4,
  });
  const binnacleBody = new THREE.Mesh(binnacleBodyGeo, dashMat);
  binnacleBody.position.set(0, 0.00, -0.09);
  binnacleBody.rotation.x = 0.34;
  consolePodGroup.add(binnacleBody);
  probeExtraGeos.push(binnacleBodyGeo);

  // Curved tubular brushed-titanium console grab-bar & protective coaming rail
  const grabRailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0.045, -0.04),
    new THREE.Vector3(-0.18, 0.095, -0.135),
    new THREE.Vector3(0.0, 0.105, -0.155),
    new THREE.Vector3(0.18, 0.095, -0.135),
    new THREE.Vector3(0.27, 0.045, -0.04),
  ]);
  const grabRailGeo = new THREE.TubeGeometry(grabRailCurve, 24, 0.009, 8, false);
  probeExtraGeos.push(grabRailGeo);
  consolePodGroup.add(new THREE.Mesh(grabRailGeo, steelClampMat));

  // Forward-facing brushed-steel & amber diagnostic plate mounted flush on the front nose of the console (zero blank dark slab!)
  const frontNosePlateGeo = new THREE.BoxGeometry(0.36, 0.056, 0.012);
  const frontNoseScreenGeo = new THREE.PlaneGeometry(0.32, 0.036);
  probeExtraGeos.push(frontNosePlateGeo, frontNoseScreenGeo);
  const frontNosePlate = new THREE.Mesh(frontNosePlateGeo, steelClampMat);
  frontNosePlate.position.set(0, 0.018, -0.114);
  frontNosePlate.rotation.x = 0.34;
  const frontNoseScreen = new THREE.Mesh(frontNoseScreenGeo, eyebrowScreenMat);
  frontNoseScreen.position.set(0, 0.020, -0.122);
  frontNoseScreen.rotation.set(-0.34, Math.PI, 0);
  consolePodGroup.add(frontNosePlate, frontNoseScreen);

  // Machined brushed-steel radar bezel collar + live rotating cyan CRT sonar oscilloscope (visibly clear above coaming!)
  const probeRadarBezelGeo = new THREE.TorusGeometry(0.066, 0.008, 10, 28);
  probeExtraGeos.push(probeRadarBezelGeo);
  const probeRadarBezel = new THREE.Mesh(probeRadarBezelGeo, steelClampMat);
  probeRadarBezel.position.set(0.0, 0.124, -0.022);
  probeRadarBezel.rotation.set(-Math.PI * 0.5 + 0.68, 0, 0);
  consolePodGroup.add(probeRadarBezel);

  const probeRadarGeo = new THREE.CircleGeometry(0.062, 28);
  const probeRadarMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float sweep = mod(ang + uTime * 2.4, 6.283185) / 6.283185;
        float beam = pow(max(1.0 - sweep, 1e-4), 4.2);
        float rings = smoothstep(0.06, 0.015, abs(fract(r * 3.0) - 0.5)) * 0.58;
        float ticks = smoothstep(0.16, 0.02, abs(fract((ang / 6.283185) * 24.0) - 0.5)) * step(0.80, r) * 0.65;
        float crossH = (smoothstep(0.04, 0.01, abs(p.x)) + smoothstep(0.04, 0.01, abs(p.y))) * 0.25;
        float blip = exp(-dot(p - vec2(0.35, 0.25), p - vec2(0.35, 0.25)) * 75.0) * 1.4;
        float rim = smoothstep(0.84, 0.98, r);
        vec3 col = vec3(0.015, 0.11, 0.16) + vec3(0.16, 1.55, 1.85) * (beam * 0.90 + rings + ticks + crossH) + vec3(1.85, 1.12, 0.26) * (rim * 0.65 + blip);
        gl_FragColor = vec4(clamp(col, 0.0, 3.8), 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
  const probeRadar = new THREE.Mesh(probeRadarGeo, probeRadarMat);
  probeRadar.position.set(0.0, 0.128, -0.020);
  probeRadar.rotation.set(-Math.PI * 0.5 + 0.68, 0, 0);
  consolePodGroup.add(probeRadar);

  // High-DPI CanvasTexture Submersible Telemetry Displays mounted cleanly atop left & right console bays (clearly readable in MACRO!)
  const mfdGeo = new THREE.PlaneGeometry(0.148, 0.086);
  const mfdFrameGeo = new THREE.BoxGeometry(0.162, 0.098, 0.014);
  const mfdLeftMat = new THREE.MeshBasicMaterial({ map: cabinLeftTex, side: THREE.DoubleSide });
  const mfdRightMat = new THREE.MeshBasicMaterial({ map: cabinRightTex, side: THREE.DoubleSide });
  probeExtraGeos.push(mfdGeo, mfdFrameGeo);
  probeExtraMats.push(mfdLeftMat, mfdRightMat);

  for (const side of [-1, 1]) {
    const fM = new THREE.Mesh(mfdFrameGeo, steelClampMat);
    fM.position.set(side * 0.182, 0.116, 0.008);
    fM.rotation.set(-Math.PI * 0.5 + 0.64, -side * 0.10, -side * 0.30);
    consolePodGroup.add(fM);

    const screen = new THREE.Mesh(mfdGeo, side < 0 ? mfdLeftMat : mfdRightMat);
    screen.position.set(side * 0.182, 0.124, 0.008);
    screen.rotation.set(-Math.PI * 0.5 + 0.64, -side * 0.10, -side * 0.30);
    consolePodGroup.add(screen);
  }

  // Keep live animated shader material for port bulkhead avionics waterfall screen
  const makeMfdMat = (primaryHex, accentHex, seedVal) => {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: probeRadarMat.uniforms.uTime,
        uPrimary: { value: new THREE.Color(primaryHex) },
        uAccent: { value: new THREE.Color(accentHex) },
        uSeed: { value: seedVal },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uPrimary;
        uniform vec3 uAccent;
        uniform float uSeed;
        varying vec2 vUv;
        void main() {
          vec2 uv = vUv;
          vec3 col = vec3(0.02, 0.045, 0.062);
          float grid = smoothstep(0.06, 0.0, abs(fract(uv.x * 6.0) - 0.5)) * 0.28 + smoothstep(0.08, 0.0, abs(fract(uv.y * 4.0) - 0.5)) * 0.28;
          float waveY = 0.54 + 0.20 * sin(uv.x * 11.0 + uTime * 1.8 + uSeed) * cos(uv.x * 4.2 - uTime * 0.7);
          float trace = smoothstep(0.065, 0.014, abs(uv.y - waveY));
          float barCol = floor(uv.x * 10.0);
          float barH = 0.16 + 0.22 * (0.5 + 0.5 * sin(barCol * 1.7 + uTime * 1.3 + uSeed));
          float bar = step(uv.y, barH) * smoothstep(0.12, 0.24, fract(uv.x * 10.0)) * smoothstep(0.88, 0.76, fract(uv.x * 10.0));
          float border = step(0.93, max(abs(uv.x * 2.0 - 1.0), abs(uv.y * 2.0 - 1.0)));
          col += uPrimary * (grid + bar * 0.95 + border * 0.55) + uAccent * trace * 1.75;
          gl_FragColor = vec4(clamp(col, 0.0, 3.8), 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });
    probeExtraMats.push(m);
    return m;
  };
  const mfdCyanMat = makeMfdMat(0x2ce0f8, 0x84ffd0, 2.7);

  // Port-Side Recessed Bulkhead Avionics Panel (beveled chassis, live sonar waterfall + CRT + rocker LEDs!)
  const sideRackGroup = new THREE.Group();
  sideRackGroup.position.set(-0.44, 0.04, 0.14);
  sideRackGroup.rotation.set(0, Math.PI * 0.38, 0);
  interiorGroup.add(sideRackGroup);

  const rackShape = new THREE.Shape();
  rackShape.moveTo(-0.115, -0.135);
  rackShape.lineTo(0.115, -0.135);
  rackShape.lineTo(0.115, 0.135);
  rackShape.lineTo(-0.115, 0.135);
  rackShape.closePath();
  const rackChassisGeo = new THREE.ExtrudeGeometry(rackShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
  });
  const rackScreenGeo = new THREE.PlaneGeometry(0.185, 0.115);
  const rackLedGeo = new THREE.BoxGeometry(0.016, 0.010, 0.008);
  probeExtraGeos.push(rackChassisGeo, rackScreenGeo, rackLedGeo);

  const rackChassis = new THREE.Mesh(rackChassisGeo, dashMat);
  rackChassis.position.z = -0.012;
  sideRackGroup.add(rackChassis);

  const rackScreen = new THREE.Mesh(rackScreenGeo, mfdCyanMat);
  rackScreen.position.set(0, 0.048, 0.022);
  sideRackGroup.add(rackScreen);

  const rackRadar = new THREE.Mesh(probeRadarGeo, probeRadarMat);
  rackRadar.scale.setScalar(0.64);
  rackRadar.position.set(-0.044, -0.068, 0.022);
  sideRackGroup.add(rackRadar);

  const ledAmberMat = new THREE.MeshBasicMaterial({ color: 0xffb444 });
  const ledCyanMat = new THREE.MeshBasicMaterial({ color: 0x45f4ff });
  const ledGreenMat = new THREE.MeshBasicMaterial({ color: 0x3ef29c });
  probeExtraMats.push(ledAmberMat, ledCyanMat, ledGreenMat);

  for (let i = 0; i < 6; i++) {
    const rLed = new THREE.Mesh(rackLedGeo, i % 3 === 0 ? ledAmberMat : i % 3 === 1 ? ledCyanMat : ledGreenMat);
    rLed.position.set(0.040 + (i % 2) * 0.034, -0.036 - Math.floor(i / 2) * 0.030, 0.022);
    sideRackGroup.add(rLed);
  }

  // Bank of 10 crisp backlit illuminated tactile rocker-switch annunciators along console brow
  const miniLedGeo = new THREE.BoxGeometry(0.014, 0.007, 0.010);
  probeExtraGeos.push(miniLedGeo);
  for (let i = 0; i < 10; i++) {
    const lx = -0.118 + (i / 9) * 0.236;
    const mat = i % 3 === 0 ? ledAmberMat : i % 3 === 1 ? ledCyanMat : ledGreenMat;
    const led = new THREE.Mesh(miniLedGeo, mat);
    led.position.set(lx, 0.110, -0.102);
    consolePodGroup.add(led);
  }

  // Detailed Twin HOTAS Flight Joysticks w/ 5-Ring Accordion Rubber Gaiter Boots & Contoured Grips!
  const gaiterPts = [
    new THREE.Vector2(0.034, 0.00),
    new THREE.Vector2(0.024, 0.010),
    new THREE.Vector2(0.031, 0.020),
    new THREE.Vector2(0.021, 0.030),
    new THREE.Vector2(0.027, 0.040),
    new THREE.Vector2(0.018, 0.050),
    new THREE.Vector2(0.022, 0.060),
    new THREE.Vector2(0.014, 0.070),
  ];
  const gaiterGeo = new THREE.LatheGeometry(gaiterPts, 14);
  const gimbalCollarGeo = new THREE.TorusGeometry(0.036, 0.006, 8, 16);
  gimbalCollarGeo.rotateX(Math.PI * 0.5);
  const gripGeo = new THREE.CapsuleGeometry(0.016, 0.078, 6, 10);
  const hatSwitchGeo = new THREE.CylinderGeometry(0.011, 0.008, 0.012, 8);
  const triggerMat = new THREE.MeshBasicMaterial({ color: 0xff5238 });
  probeExtraGeos.push(gaiterGeo, gimbalCollarGeo, gripGeo, hatSwitchGeo);
  probeExtraMats.push(triggerMat);

  for (const side of [-1, 1]) {
    const jg = new THREE.Group();
    jg.position.set(side * 0.215, 0.015, 0.125);
    const collar = new THREE.Mesh(gimbalCollarGeo, steelClampMat);
    const gaiter = new THREE.Mesh(gaiterGeo, gaiterRubberMat);
    const grip = new THREE.Mesh(gripGeo, seatQuiltMat);
    grip.position.set(0, 0.105, -0.012);
    grip.rotation.set(0.22, 0, -side * 0.10);
    const hat = new THREE.Mesh(hatSwitchGeo, triggerMat);
    hat.position.set(-side * 0.008, 0.152, -0.024);
    hat.rotation.x = 0.22;
    jg.add(collar, gaiter, grip, hat);
    consolePodGroup.add(jg);
  }

  // Balanced warm tungsten reading pool + subtle cyan instrument bounce (zero blown white glare on console!)
  const cabinInnerLight = new THREE.PointLight(0xffa44c, 2.2, 2.1, 1.5);
  cabinInnerLight.position.set(0.06, 0.36, 0.06);
  const consoleCyanLight = new THREE.PointLight(0x38e2ff, 1.15, 1.4, 1.6);
  consoleCyanLight.position.set(0, -0.06, -0.06);
  interiorGroup.add(cabinInnerLight, consoleCyanLight);

  // --------------------------------------------------------------------------
  // Machined Brushed-Steel Roll-Cage Weld-Collar Mounting Brackets (v3 Fix!)
  // Clamps directly onto the exact measured roll-cage bar ends (+-0.804, -0.057, -1.105)
  // and bolts them solidly into the bolted viewport collar flange & lower titanium skid!
  // --------------------------------------------------------------------------
  const weldBracketsGroup = new THREE.Group();
  root.add(weldBracketsGroup);

  const clampSleeveGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.095, 14);
  const gussetPadGeo = new THREE.BoxGeometry(0.075, 0.092, 0.065);
  const weldBoltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.022, 6);
  weldBoltGeo.rotateZ(Math.PI * 0.5);
  probeExtraGeos.push(clampSleeveGeo, gussetPadGeo, weldBoltGeo);

  for (const side of [-1, 1]) {
    // 1. Machined steel weld-collar sleeve clamping right over the sloping roll-cage end
    const sleeve = new THREE.Mesh(clampSleeveGeo, steelClampMat);
    sleeve.position.set(side * 0.802, -0.057, -1.106);
    sleeve.rotation.set(0.32, 0, -side * 0.22);
    weldBracketsGroup.add(sleeve);

    // 2. Curved forged steel gusset strut welding the roll-cage tip solidly into the bolted viewport collar!
    const collarStrutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.802, -0.057, -1.106),
      new THREE.Vector3(side * 0.765, -0.062, -1.215),
      new THREE.Vector3(side * 0.655, -0.065, -1.285),
    ]);
    const collarStrutGeo = new THREE.TubeGeometry(collarStrutCurve, 12, 0.024, 10, false);
    probeExtraGeos.push(collarStrutGeo);
    weldBracketsGroup.add(new THREE.Mesh(collarStrutGeo, steelClampMat));

    // Bolted steel gusset flange welded flush onto the viewport ring side
    const pad = new THREE.Mesh(gussetPadGeo, steelClampMat);
    pad.position.set(side * 0.665, -0.065, -1.272);
    weldBracketsGroup.add(pad);

    for (const dy of [-0.024, 0.024]) {
      const bolt = new THREE.Mesh(weldBoltGeo, steelClampMat);
      bolt.position.set(side * 0.706, -0.065 + dy, -1.272);
      weldBracketsGroup.add(bolt);
    }

    // 3. Lower diagonal structural anchor strut tying the weld collar down into the lower titanium frame & hull!
    const anchorCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.802, -0.057, -1.106),
      new THREE.Vector3(side * 0.775, -0.26, -1.095),
      new THREE.Vector3(side * 0.705, -0.49, -1.075),
    ]);
    const anchorGeo = new THREE.TubeGeometry(anchorCurve, 12, 0.022, 10, false);
    probeExtraGeos.push(anchorGeo);
    weldBracketsGroup.add(new THREE.Mesh(anchorGeo, steelClampMat));

    const lowerBase = new THREE.Mesh(clampSleeveGeo, steelClampMat);
    lowerBase.position.set(side * 0.705, -0.49, -1.075);
    lowerBase.rotation.z = side * 0.16;
    weldBracketsGroup.add(lowerBase);
  }

  // Flush Weathered Expedition Identification Nameplates ("DSV HADAL-IV · 4000M") bolted onto BOTH side rub-strakes!
  const stencilCanvas = document.createElement('canvas');
  stencilCanvas.width = 512;
  stencilCanvas.height = 112;
  const sctx = stencilCanvas.getContext('2d');
  sctx.fillStyle = '#121920';
  sctx.fillRect(0, 0, 512, 112);
  // Subtle salt patina & brushed horizontal steel scratches
  for (let i = 0; i < 42; i++) {
    sctx.fillStyle = `rgba(180, 210, 224, ${0.02 + (i % 5) * 0.012})`;
    sctx.fillRect((i * 37) % 480, (i * 19) % 108, 34 + (i % 4) * 18, 2);
  }
  // High-contrast industrial amber hazard chevrons at both ends
  sctx.fillStyle = '#d98a1e';
  for (const bx of [12, 462]) {
    for (let k = 0; k < 3; k++) {
      sctx.beginPath();
      sctx.moveTo(bx + k * 13, 18);
      sctx.lineTo(bx + k * 13 + 7, 18);
      sctx.lineTo(bx + k * 13 - 2, 94);
      sctx.lineTo(bx + k * 13 - 9, 94);
      sctx.closePath();
      sctx.fill();
    }
  }
  sctx.strokeStyle = 'rgba(218, 166, 78, 0.52)';
  sctx.lineWidth = 3;
  sctx.strokeRect(56, 14, 396, 84);
  sctx.fillStyle = '#ebd7b0';
  sctx.font = 'bold 34px "JetBrains Mono", monospace';
  sctx.textAlign = 'center';
  sctx.fillText('DSV HADAL-IV', 254, 54);
  sctx.fillStyle = 'rgba(146, 206, 224, 0.85)';
  sctx.font = '600 18px "JetBrains Mono", monospace';
  sctx.fillText('WHOI · 4000M DEEP SUBMERSIBLE', 254, 84);
  const stencilTex = new THREE.CanvasTexture(stencilCanvas);
  stencilTex.colorSpace = THREE.SRGBColorSpace;
  stencilTex.anisotropy = 4;
  const stencilMat = new THREE.MeshStandardMaterial({
    map: stencilTex,
    roughness: 0.52,
    metalness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const stencilGeo = new THREE.PlaneGeometry(1.16, 0.25);
  probeExtraGeos.push(stencilGeo);
  probeExtraMats.push(stencilMat);
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(stencilGeo, stencilMat);
    plate.position.set(side * 0.990, -0.086, 0.06);
    plate.rotation.y = side * Math.PI * 0.5;
    weldBracketsGroup.add(plate);
  }

  // --------------------------------------------------------------------------
  // Aerospace-Grade Engineered Bathyscaphe Exterior Hull Hardware (100% Flush!)
  // Breaks smooth ovoid silhouette into a bolted multi-section titanium DSV:
  // 2 circumferential bolted hull girth rib bands, circular side maintenance
  // hatches, 4 sacrificial zinc anodes, 4 stainless dorsal lifting pad-eyes,
  // and machined aft thruster intake bolts, stator guide vanes & spinner cones!
  // --------------------------------------------------------------------------
  const zincAnodeMat = new THREE.MeshStandardMaterial({
    color: 0x9aa8b4,
    metalness: 0.58,
    roughness: 0.62,
    envMapIntensity: 1.4,
  });
  const hatchGasketMat = new THREE.MeshStandardMaterial({
    color: 0x0d1217,
    roughness: 0.85,
    metalness: 0.12,
  });
  probeExtraMats.push(zincAnodeMat, hatchGasketMat);

  // 1. Bolted Circular Side Maintenance & Ballast Access Hatches (Port & Starboard upper flanks — 100% flush, zero rub-strake clip!)
  const hullBoltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.020, 6);
  probeExtraGeos.push(hullBoltGeo);
  const hatchRimGeo = new THREE.CylinderGeometry(0.155, 0.168, 0.028, 22);
  const hatchLidGeo = new THREE.CylinderGeometry(0.132, 0.142, 0.036, 22);
  const hatchHandleGeo = new THREE.TorusGeometry(0.042, 0.008, 8, 16, Math.PI);
  probeExtraGeos.push(hatchRimGeo, hatchLidGeo, hatchHandleGeo);
  for (const side of [-1, 1]) {
    const hg = new THREE.Group();
    hg.position.set(side * 0.848, 0.344, -0.14);
    const outDir = new THREE.Vector3(side * 0.72, 0.69, 0).normalize();
    hg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outDir);
    const gasket = new THREE.Mesh(hatchRimGeo, hatchGasketMat);
    const lid = new THREE.Mesh(hatchLidGeo, steelClampMat);
    lid.position.y = 0.006;
    const handle = new THREE.Mesh(hatchHandleGeo, steelClampMat);
    handle.position.y = 0.022;
    hg.add(gasket, lid, handle);
    for (let hb = 0; hb < 8; hb++) {
      const a = (hb / 8) * Math.PI * 2;
      const bMesh = new THREE.Mesh(hullBoltGeo, steelClampMat);
      bMesh.position.set(Math.cos(a) * 0.115, 0.024, Math.sin(a) * 0.115);
      hg.add(bMesh);
    }
    weldBracketsGroup.add(hg);
  }

  // 3. Four Sacrificial Zinc Marine Anodes bolted 100% FLUSH & tangential along BOTH lower hull chines!
  const anodeGeo = new THREE.BoxGeometry(0.022, 0.056, 0.165);
  probeExtraGeos.push(anodeGeo);
  for (const side of [-1, 1]) {
    for (const [az, ax, ay] of [[-0.42, 0.805, -0.430], [0.46, 0.790, -0.420]]) {
      const ag = new THREE.Mesh(anodeGeo, zincAnodeMat);
      ag.position.set(side * ax, ay, az);
      ag.rotation.set(0, 0, side * 0.62);
      weldBracketsGroup.add(ag);
    }
  }

  // 4. Four Forged Stainless-Steel Dorsal Lifting Pad-Eyes (Hoist Rings) ahead & aft of conning tower
  const padEyeGeo = new THREE.TorusGeometry(0.052, 0.012, 8, 18, Math.PI);
  const padBaseGeo = new THREE.CylinderGeometry(0.058, 0.066, 0.024, 12);
  probeExtraGeos.push(padEyeGeo, padBaseGeo);
  for (const side of [-1, 1]) {
    for (const pz of [-0.74, 0.74]) {
      const pg = new THREE.Group();
      pg.position.set(side * 0.44, 0.515, pz);
      pg.rotation.z = -side * 0.42;
      const pb = new THREE.Mesh(padBaseGeo, steelClampMat);
      const pe = new THREE.Mesh(padEyeGeo, steelClampMat);
      pe.position.y = 0.012;
      pg.add(pb, pe);
      weldBracketsGroup.add(pg);
    }
  }

  // 5. Detailed Machined Aft Thruster Shroud Hardware (flush nozzle collar ring, 8 hex bolts, 4 stator vanes & nose cones!)
  const ductFlangeGeo = new THREE.TorusGeometry(0.285, 0.015, 10, 28);
  const statorVaneGeo = new THREE.BoxGeometry(0.018, 0.25, 0.068);
  const spinnerConeGeo = new THREE.ConeGeometry(0.065, 0.135, 16);
  spinnerConeGeo.rotateX(Math.PI * 0.5);
  probeExtraGeos.push(ductFlangeGeo, statorVaneGeo, spinnerConeGeo);
  for (const side of [-1, 1]) {
    const tg = new THREE.Group();
    tg.position.set(side * 1.08, 0.012, 1.15);
    const aftRing = new THREE.Mesh(ductFlangeGeo, steelClampMat);
    aftRing.position.z = 0.20;
    const cone = new THREE.Mesh(spinnerConeGeo, harnessOchreMat);
    cone.position.z = 0.13;
    tg.add(aftRing, cone);
    for (let sv = 0; sv < 4; sv++) {
      const a = (sv / 4) * Math.PI * 2 + Math.PI * 0.25;
      const vane = new THREE.Mesh(statorVaneGeo, steelClampMat);
      vane.position.set(Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0.13);
      vane.rotation.z = a + Math.PI * 0.5;
      tg.add(vane);
    }
    for (let tb = 0; tb < 8; tb++) {
      const a = (tb / 8) * Math.PI * 2;
      const tbMesh = new THREE.Mesh(hullBoltGeo, steelClampMat);
      tbMesh.position.set(Math.cos(a) * 0.285, Math.sin(a) * 0.285, 0.215);
      tbMesh.rotation.x = Math.PI * 0.5;
      tg.add(tbMesh);
    }
    weldBracketsGroup.add(tg);
  }

  // Subtle warm tungsten interior cockpit glow halo (restrained so glass reflections stay crisp!)
  const cabinHaloGeo = new THREE.PlaneGeometry(1.18, 1.18);
  const cabinHaloMat = new THREE.ShaderMaterial({
    vertexShader: EMITTER_GLOW_VERT,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 >= 0.999) discard;
        float glow = exp(-r2 * 5.6) * 0.24 + exp(-r2 * 14.0) * 0.20;
        vec3 col = mix(vec3(1.15, 0.56, 0.14), vec3(1.48, 1.02, 0.44), clamp(glow * 1.5, 0.0, 1.0));
        gl_FragColor = vec4(clamp(max(col * glow * 0.34, vec3(0.0)), vec3(0.0), vec3(2.0)), glow * 0.34);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cabinHalo = new THREE.Mesh(cabinHaloGeo, cabinHaloMat);
  cabinHalo.position.set(0, -0.10, -1.68);
  cabinHalo.renderOrder = 15;
  cabinHalo.userData.skipWireframe = true;
  root.add(cabinHalo);

  // --------------------------------------------------------------------------
  // Storm-Passage Marine Navigation Beacons (Port Red / Starboard Emerald / Dorsal Amber)
  // --------------------------------------------------------------------------
  const navBulbGeo = new THREE.SphereGeometry(0.042, 10, 8);
  const navGlowGeo = new THREE.PlaneGeometry(0.46, 0.46);
  function makeNavBeacon(pos, hex, haloColor) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const bulbMat = new THREE.MeshBasicMaterial({ color: hex });
    const bulb = new THREE.Mesh(navBulbGeo, bulbMat);
    g.add(bulb);
    const hMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(haloColor) },
        uPulse: { value: 1.0 },
      },
      vertexShader: EMITTER_GLOW_VERT,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uPulse;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r2 = dot(p, p);
          if (r2 >= 0.999) discard;
          float a = (exp(-r2 * 12.0) * 0.72 + exp(-r2 * 3.8) * 0.28) * uPulse;
          gl_FragColor = vec4(clamp(uColor * a * 1.4, 0.0, 3.5), a);
        }
      `,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(navGlowGeo, hMat);
    halo.renderOrder = 18;
    halo.userData.skipWireframe = true;
    g.add(halo);
    root.add(g);
    return { g, bulbMat, hMat };
  }

  const navPort = makeNavBeacon(new THREE.Vector3(-1.14, 0.16, 0.96), 0xff3b42, 0xff2834);
  const navStbd = makeNavBeacon(new THREE.Vector3(1.14, 0.16, 0.96), 0x2cff9c, 0x1ce880);
  const navDorsal = makeNavBeacon(new THREE.Vector3(0.0, 1.30, 0.36), 0xffc65c, 0xff9e2c);

  // Subtle hydrodynamic cavitation glow rings centered strictly inside GLB twin thruster ducts
  // Measured GLB duct centers: cx = +-1.351, cy = 1.459, z = 1.74 -> *0.78 & y-1.11 = (+-1.054, +0.028, +1.35)
  const cavGeo = new THREE.RingGeometry(0.06, 0.16, 20);
  const cavMat = new THREE.MeshBasicMaterial({
    color: 0x62f4ff,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cavRings = [];
  for (const side of [-1, 1]) {
    const cav = new THREE.Mesh(cavGeo, cavMat);
    cav.position.set(side * 1.05, 0.03, 1.35);
    cav.userData.skipWireframe = true;
    root.add(cav);
    cavRings.push(cav);
  }

  // Crisp GPU-instanced Translucent Fresnel Hydrodynamic Thruster Wake Bubbles streaming aft from both ducts!
  const WAKE_COUNT = 112;
  const wakeGeo = new THREE.SphereGeometry(0.052, 10, 8);
  const wakeMat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        #ifdef USE_INSTANCING
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vNormalView = normalMatrix * mat3(instanceMatrix) * normal;
        #else
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalMatrix * normal;
        #endif
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float nLen2 = dot(vNormalView, vNormalView);
        float vLen2 = dot(vViewPos, vViewPos);
        vec3 N = nLen2 > 1e-8 ? vNormalView * inversesqrt(nLen2) : vec3(0.0, 0.0, 1.0);
        vec3 V = vLen2 > 1e-8 ? vViewPos * inversesqrt(vLen2) : vec3(0.0, 0.0, 1.0);
        // Realistic hollow underwater air bubble: luminous Fresnel rim + specular top glint + sheer center!
        float rim = clamp(1.0 - abs(dot(N, V)), 0.0, 1.0);
        float rimGlow = pow(max(rim, 1e-4), 1.85);
        vec3 L = normalize(vec3(0.35, 0.85, 0.42));
        vec3 HV = L + V;
        float hLen2 = dot(HV, HV);
        vec3 H = hLen2 > 1e-8 ? HV * inversesqrt(hLen2) : vec3(0.0, 1.0, 0.0);
        float spec = pow(max(dot(N, H), 1e-4), 28.0);
        float a = clamp(0.10 + rimGlow * 0.62 + spec * 0.85, 0.0, 0.92);
        vec3 col = mix(vec3(0.32, 0.88, 1.05), vec3(1.18, 1.28, 1.32), clamp(spec * 1.4, 0.0, 1.0));
        gl_FragColor = vec4(clamp(col * a, vec3(0.0), vec3(2.5)), a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
  });
  const wakeMesh = new THREE.InstancedMesh(wakeGeo, wakeMat, WAKE_COUNT);
  wakeMesh.frustumCulled = false;
  wakeMesh.renderOrder = 18;
  wakeMesh.userData.skipWireframe = true;
  root.add(wakeMesh);

  const wakeSeeds = [];
  let wSeed = 918273;
  const wRand = () => {
    wSeed = (wSeed * 1664525 + 1013904223) >>> 0;
    return wSeed / 4294967296;
  };
  for (let i = 0; i < WAKE_COUNT; i++) {
    wakeSeeds.push({
      side: i % 2 === 0 ? -1 : 1,
      phase: i / WAKE_COUNT + wRand() * 0.08,
      radial: 0.02 + wRand() * 0.11,
      angle: wRand() * Math.PI * 2.0,
      size: 0.28 + Math.pow(wRand(), 2.1) * 0.82,
      buoyancy: 0.18 + wRand() * 0.34,
      speed: 0.72 + wRand() * 0.56,
    });
  }
  const wakeDummy = new THREE.Object3D();
  let wakeClock = 0;

  // Cinema 3-Point Abyssal Submersible Lighting Rig (mounted in sub-local space):
  // 1. Controlled warm-neutral key so industrial golden-ochre hull reads sculptural without clipping highlights
  const hullKeyLight = new THREE.PointLight(0xffeed0, 3.4, 15.0, 1.35);
  hullKeyLight.position.set(2.8, 2.3, 1.5);
  root.add(hullKeyLight);

  // 2. Crisp overhead turquoise Snell's-window rim separating dorsal fin, spine & titanium roll-cage from abyss
  const hullTealRim = new THREE.PointLight(0x26e6ff, 5.8, 14.0, 1.3);
  hullTealRim.position.set(-1.2, 3.4, -1.2);
  root.add(hullTealRim);

  // 3. Lower-aft cyan metallic bounce so titanium skids, thruster shrouds & wake bubbles catch sleek bevel reflections
  const hullUnderRim = new THREE.PointLight(0x38c8e8, 2.6, 11.0, 1.45);
  hullUnderRim.position.set(2.2, -1.6, 1.9);
  root.add(hullUnderRim);

  // 4. Warm amber interior cockpit spill warming the curved front acrylic sphere, titanium bezel & manipulator arms
  const cockpitAmberSpill = new THREE.PointLight(0xff982e, 5.2, 8.5, 1.4);
  cockpitAmberSpill.position.set(0.55, -0.05, -1.85);
  root.add(cockpitAmberSpill);

  // 5. Subtle cool-white xenon bow bounce light illuminating the lightbar & front claws
  const bowSpillLight = new THREE.PointLight(0xdaf6ff, 2.4, 11.0, 1.4);
  bowSpillLight.position.set(0, 0.72, -2.55);
  root.add(bowSpillLight);

  return {
    root,
    getModelUrl() {
      return activeModelUrl;
    },
    swapModel(url) {
      return loadBathyscapheModel(url, BATHYSCAPHE_MODEL_PATHS.v2);
    },
    setVisible(vis) {
      root.visible = vis;
    },
    update(dt, pos, quat, speedNorm, floodIntensity) {
      root.position.copy(pos);
      root.quaternion.copy(quat);
      wakeClock += dt;

      probeRadarMat.uniforms.uTime.value = wakeClock;
      const dorsalPulse = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(wakeClock * 2.4)), 4.0);
      navDorsal.hMat.uniforms.uPulse.value = dorsalPulse;
      navPort.hMat.uniforms.uPulse.value = 0.80 + 0.20 * Math.sin(wakeClock * 1.9);
      navStbd.hMat.uniforms.uPulse.value = 0.80 + 0.20 * Math.sin(wakeClock * 1.9 + Math.PI);

      // Subtle living hydraulic articulation on v3 manipulator arms & gimballed thruster ducts!
      if (armLNode) {
        armLNode.rotation.x = armLBaseRot.x + Math.sin(wakeClock * 0.65) * 0.055;
        armLNode.rotation.y = armLBaseRot.y + Math.cos(wakeClock * 0.48) * 0.04;
      }
      if (armRNode) {
        armRNode.rotation.x = armRBaseRot.x + Math.cos(wakeClock * 0.62 + 0.8) * 0.055;
        armRNode.rotation.y = armRBaseRot.y - Math.sin(wakeClock * 0.45) * 0.04;
      }
      if (thrusterLNode && thrusterRNode) {
        const gimbal = Math.sin(wakeClock * 0.9) * 0.06 + speedNorm * 0.08;
        thrusterLNode.rotation.x = thrusterLBaseRot.x + gimbal;
        thrusterRNode.rotation.x = thrusterRBaseRot.x + gimbal;
      }

      const s = 0.80 + speedNorm * 0.42;
      for (let i = 0; i < cavRings.length; i++) {
        cavRings[i].scale.setScalar(s);
        cavRings[i].rotation.z += (4.8 + speedNorm * 16.0) * dt * (i === 0 ? 1 : -1);
      }
      cavMat.opacity = 0.24 + speedNorm * 0.46;

      // Animate streaming cavitation wake micro-bubbles trailing aft & gently rising from both thruster ducts
      const wakeFlow = 0.78 + speedNorm * 1.45;
      const wakeLen = 2.6 + speedNorm * 2.4;
      const ductX = isActiveV3 ? 1.08 : 1.05;
      const ductY = isActiveV3 ? 0.01 : 0.03;
      const ductZ = isActiveV3 ? 1.24 : 1.42;
      for (let i = 0; i < WAKE_COUNT; i++) {
        const ws = wakeSeeds[i];
        const age = (ws.phase + wakeClock * ws.speed * 0.52 * wakeFlow) % 1.0;
        const spreadR = ws.radial + age * 0.44;
        const swirl = ws.angle + age * 5.2 * ws.side;
        const bx = ws.side * ductX + Math.cos(swirl) * spreadR;
        const by = ductY + Math.sin(swirl) * spreadR * 0.8 + age * age * ws.buoyancy * 1.15;
        const bz = ductZ + age * wakeLen;
        const env = Math.sin(age * Math.PI);
        const sc = ws.size * env * (0.65 + 0.55 * (1.0 - age));
        wakeDummy.position.set(bx, by, bz);
        wakeDummy.scale.setScalar(Math.max(0.001, sc));
        wakeDummy.updateMatrix();
        wakeMesh.setMatrixAt(i, wakeDummy.matrix);
      }
      wakeMesh.instanceMatrix.needsUpdate = true;

      if (ledLensMat) {
        ledLensMat.emissiveIntensity = 0.24 + floodIntensity * 1.65;
      }
      if (viewportMat) {
        viewportMat.emissiveIntensity = (isActiveV3 ? 0.12 : 0.20) + 0.03 * Math.sin(wakeClock * 1.8);
      }
      if (cockpitGlowMat) {
        cockpitGlowMat.emissiveIntensity = 0.56 + 0.10 * Math.sin(wakeClock * 1.6);
      }
      bowSpillLight.intensity = 0.55 + floodIntensity * 2.35;
    },
    dispose() {
      scene.remove(root);
      cavGeo.dispose();
      cavMat.dispose();
      cabinHaloGeo.dispose();
      cabinHaloMat.dispose();
      probeRadarGeo.dispose();
      probeRadarMat.dispose();
      probeExtraGeos.forEach((g) => g.dispose());
      probeExtraMats.forEach((m) => m.dispose());
      probeExtraTexs.forEach((t) => t.dispose());
      stencilTex.dispose();
      navBulbGeo.dispose();
      navGlowGeo.dispose();
      navPort.bulbMat.dispose();
      navPort.hMat.dispose();
      navStbd.bulbMat.dispose();
      navStbd.hMat.dispose();
      navDorsal.bulbMat.dispose();
      navDorsal.hMat.dispose();
      wakeGeo.dispose();
      wakeMat.dispose();
      glbPBR.dispose();
    },
  };
}

// ----------------------------------------------------------------------------
// 4. Four Deep-Sea Black-Box Salvage Beacons + Volumetric Sonar Lock Halos
// ----------------------------------------------------------------------------

export function createSalvageBeacons(scene) {
  const hexShape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * 0.85;
    const y = Math.sin(a) * 0.85;
    if (i === 0) hexShape.moveTo(x, y);
    else hexShape.lineTo(x, y);
  }
  hexShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(hexShape, {
    depth: 1.45,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  bodyGeo.center();

  const corePts = [
    new THREE.Vector2(0.05, -1.05),
    new THREE.Vector2(0.42, -0.75),
    new THREE.Vector2(0.48, 0.0),
    new THREE.Vector2(0.42, 0.75),
    new THREE.Vector2(0.05, 1.05),
  ];
  const coreGeo = new THREE.LatheGeometry(corePts, 14);
  const mastCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.75, 0),
    new THREE.Vector3(0.08, 1.55, 0.04),
    new THREE.Vector3(0.0, 2.35, 0),
  ]);
  const mastGeo = new THREE.TubeGeometry(mastCurve, 12, 0.055, 8, false);
  const ringGeo = new THREE.TorusGeometry(1.85, 0.045, 10, 36);
  const strobeGeo = new THREE.OctahedronGeometry(0.32, 1);

  const haloGeo = new THREE.PlaneGeometry(7.2, 7.2);
  const haloShaderMat = () => new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xff9b26) },
      uPulse: { value: 0.5 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Camera-facing billboard in view space
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mvCenter.xy += position.xy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uPulse;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float core = exp(-r * r * 7.5);
        float ring = smoothstep(0.62, 0.74, r) * (1.0 - smoothstep(0.74, 0.88, r)) * 0.45;
        float a = (core + ring) * uPulse;
        gl_FragColor = vec4(uColor * a * 1.4, a);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const casingMat = new THREE.MeshStandardMaterial({
    color: 0xd15d16,
    metalness: 0.42,
    roughness: 0.36,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x3b4954,
    metalness: 0.86,
    roughness: 0.25,
  });

  const items = [];

  for (let i = 0; i < BEACON_SPECS.length; i++) {
    const spec = BEACON_SPECS[i];
    const group = new THREE.Group();
    group.position.copy(spec.pos);
    scene.add(group);

    const body = new THREE.Mesh(bodyGeo, casingMat);
    const core = new THREE.Mesh(coreGeo, metalMat);
    const mast = new THREE.Mesh(mastGeo, metalMat);

    const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffb838 });
    const strobe = new THREE.Mesh(strobeGeo, strobeMat);
    strobe.position.set(0, 2.42, 0);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffa82c,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    const ring2 = new THREE.Mesh(ringGeo, ringMat);
    ring2.rotation.x = Math.PI * 0.5;

    const haloMat = haloShaderMat();
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.set(0, 0.4, 0);
    halo.renderOrder = 22;

    group.add(body, core, mast, strobe, ring1, ring2, halo);

    items.push({
      spec,
      group,
      ring1,
      ring2,
      strobe,
      strobeMat,
      ringMat,
      haloMat,
      halo,
      collected: false,
      lockProgress: 0,
      sonarPingBoost: 0,
      lastWaveSeen: -1,
    });
  }

  return {
    items,
    reset() {
      for (const b of items) {
        b.collected = false;
        b.lockProgress = 0;
        b.sonarPingBoost = 0;
        b.group.visible = true;
        b.group.scale.setScalar(1);
        b.group.position.copy(b.spec.pos);
      }
    },
    triggerEcho(index) {
      if (items[index] && !items[index].collected) {
        items[index].sonarPingBoost = 1.0;
      }
    },
    markCollected(index) {
      const b = items[index];
      if (!b) return;
      b.collected = true;
      b.lockProgress = 1.0;
      b.group.visible = false;
    },
    update(dt, elapsed) {
      for (let i = 0; i < items.length; i++) {
        const b = items[i];
        if (b.collected) continue;

        b.sonarPingBoost = Math.max(0, b.sonarPingBoost - dt * 0.55);

        // Gentle abyssal buoyancy bobbing & slow spin
        b.group.position.y = b.spec.pos.y + Math.sin(elapsed * 1.35 + i * 1.7) * 0.55;
        b.group.rotation.y = elapsed * (0.45 + b.lockProgress * 2.8) + i;

        b.ring1.rotation.x = elapsed * 0.9 + i;
        b.ring1.rotation.y = elapsed * 0.6;
        b.ring2.rotation.z = -elapsed * 1.1;

        const lockScale = 1.0 - b.lockProgress * 0.42 + b.sonarPingBoost * 0.35;
        b.ring1.scale.setScalar(lockScale);
        b.ring2.scale.setScalar(lockScale * 0.85);

        const blink = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(elapsed * 3.8 + i * 1.2)), 4.0);
        const energy = blink + b.sonarPingBoost * 1.35 + b.lockProgress * 1.2;

        // Shift amber -> brilliant cyan-white as player locks on or pings
        const r = 1.4 + b.sonarPingBoost * 0.3;
        const g = 0.72 + b.lockProgress * 1.15 + b.sonarPingBoost * 0.95;
        const bl = 0.16 + b.lockProgress * 1.45 + b.sonarPingBoost * 1.35;
        b.strobeMat.color.setRGB(r * energy, g * energy, bl * energy);
        b.ringMat.color.setRGB(r, g, bl);
        b.ringMat.opacity = Math.min(1.0, 0.38 + energy * 0.42);

        b.haloMat.uniforms.uColor.value.setRGB(r, g, bl);
        b.haloMat.uniforms.uPulse.value = 0.42 + blink * 0.4 + b.sonarPingBoost * 0.85 + b.lockProgress * 0.6;
      }
    },
    dispose() {
      for (const b of items) {
        scene.remove(b.group);
        b.strobeMat.dispose();
        b.ringMat.dispose();
        b.haloMat.dispose();
      }
      bodyGeo.dispose();
      coreGeo.dispose();
      mastGeo.dispose();
      ringGeo.dispose();
      strobeGeo.dispose();
      haloGeo.dispose();
      casingMat.dispose();
      metalMat.dispose();
    },
  };
}

// ----------------------------------------------------------------------------
// 5. Extraction Bell (Suspended in Upper Sunlit Trench Fissure)
// ----------------------------------------------------------------------------

export function createExtractionBell(scene) {
  const group = new THREE.Group();
  group.position.copy(EXTRACTION_BELL_POS);
  scene.add(group);

  const bellPBR = loadBrushedMetalPBR(true, 2.0);
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0x7e9cb0,
    map: bellPBR.map,
    normalMap: bellPBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: bellPBR.roughnessMap,
    metalness: 0.56,
    roughness: 0.36,
    clearcoat: 0.42,
    clearcoatRoughness: 0.18,
    envMapIntensity: 2.45,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: 0xec9c22,
    metalness: 0.36,
    roughness: 0.30,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.95,
  });

  // Heavy lathe pressure bell dome (ordered strictly bottom -> top for outward-facing CCW normals!)
  const bellPts = [
    new THREE.Vector2(1.85, -1.05),
    new THREE.Vector2(2.45, -1.05),
    new THREE.Vector2(2.75, -0.7),
    new THREE.Vector2(2.35, 0.1),
    new THREE.Vector2(2.15, 1.5),
    new THREE.Vector2(1.4, 2.55),
    new THREE.Vector2(0.05, 2.8),
  ];
  const bellGeo = new THREE.LatheGeometry(bellPts, 28);
  const bellMesh = new THREE.Mesh(bellGeo, steelMat);
  group.add(bellMesh);

  // Yellow safety docking collar ring + upper structural pressure rib ring
  const collarGeo = new THREE.TorusGeometry(2.55, 0.18, 12, 32);
  collarGeo.rotateX(Math.PI * 0.5);
  const collarMesh = new THREE.Mesh(collarGeo, trimMat);
  collarMesh.position.y = -0.78;
  group.add(collarMesh);

  const bellExtraGeos = [];
  const bellExtraMats = [];

  const upperRibGeo = new THREE.TorusGeometry(2.17, 0.085, 10, 32);
  upperRibGeo.rotateX(Math.PI * 0.5);
  bellExtraGeos.push(upperRibGeo);
  const upperRib = new THREE.Mesh(upperRibGeo, steelMat);
  upperRib.position.y = 1.44;
  group.add(upperRib);

  // 4 sloped structural buttress ribs tucked flush beneath upperRib + 4 flush brass-barrel warm-amber portholes!
  const portSleeveGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.18, 22);
  portSleeveGeo.rotateX(Math.PI * 0.5);
  const portBezelGeo = new THREE.TorusGeometry(0.30, 0.048, 10, 22);
  const portGlassGeo = new THREE.CircleGeometry(0.28, 20);
  const portGlassMat = new THREE.MeshBasicMaterial({ color: 0xffc466 });
  const buttressGeo = new THREE.BoxGeometry(0.16, 1.32, 0.22);
  const winchShackleGeo = new THREE.CylinderGeometry(0.75, 0.92, 0.42, 16);
  bellExtraGeos.push(portSleeveGeo, portBezelGeo, portGlassGeo, buttressGeo, winchShackleGeo);
  bellExtraMats.push(portGlassMat);

  const winchBlock = new THREE.Mesh(winchShackleGeo, steelMat);
  winchBlock.position.y = 2.75;
  group.add(winchBlock);

  const bellSlopeTilt = 0.142; // matches exact Lathe slope from (r=2.35, y=0.1) to (r=2.15, y=1.5)
  for (let k = 0; k < 4; k++) {
    const pAng = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
    const pGroup = new THREE.Group();
    pGroup.position.set(Math.sin(pAng) * 2.27, 0.72, Math.cos(pAng) * 2.27);
    pGroup.rotation.order = 'YXZ';
    pGroup.rotation.set(-bellSlopeTilt, pAng, 0);
    const sleeve = new THREE.Mesh(portSleeveGeo, trimMat);
    sleeve.position.z = -0.02;
    const bezel = new THREE.Mesh(portBezelGeo, trimMat);
    bezel.position.z = 0.07;
    const glass = new THREE.Mesh(portGlassGeo, portGlassMat);
    glass.position.z = 0.068;
    pGroup.add(sleeve, bezel, glass);
    group.add(pGroup);

    const bAng = (k / 4) * Math.PI * 2;
    const rib = new THREE.Mesh(buttressGeo, steelMat);
    rib.position.set(Math.sin(bAng) * 2.25, 0.72, Math.cos(bAng) * 2.25);
    rib.rotation.order = 'YXZ';
    rib.rotation.set(-bellSlopeTilt, bAng, 0);
    group.add(rib);
  }

  // Physically welded steel lower docking bumper cage (4 vertical stanchions tying lower bumper solidly to collar — ZERO floating ring!)
  const bumperRingGeo = new THREE.TorusGeometry(2.42, 0.085, 10, 32);
  bumperRingGeo.rotateX(Math.PI * 0.5);
  const stanchionGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.72, 10);
  bellExtraGeos.push(bumperRingGeo, stanchionGeo);
  const bumperRing = new THREE.Mesh(bumperRingGeo, steelMat);
  bumperRing.position.y = -1.42;
  group.add(bumperRing);

  for (let s = 0; s < 4; s++) {
    const sAng = (s / 4) * Math.PI * 2 + Math.PI * 0.25;
    const leg = new THREE.Mesh(stanchionGeo, steelMat);
    leg.position.set(Math.sin(sAng) * 2.42, -1.08, Math.cos(sAng) * 2.42);
    group.add(leg);
  }

  // Twin steel umbilical tethers ascending 26m up into the sunlit ocean surface
  const cableGeos = [];
  for (const offset of [[-0.65, 0.25], [0.65, -0.25], [0, 0]]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(offset[0], 2.5, offset[1]),
      new THREE.Vector3(offset[0] * 1.15, 10.0, offset[1] * 1.15),
      new THREE.Vector3(offset[0] * 0.9, 26.0, offset[1] * 0.9),
    ]);
    const g = new THREE.TubeGeometry(curve, 14, offset[0] === 0 ? 0.11 : 0.06, 8, false);
    cableGeos.push(g);
    group.add(new THREE.Mesh(g, steelMat));
  }

  // Flush recessed luminous docking hatch beacon ring mounted inside the bell skirt (zero floating halo!)
  const dockRingGeo = new THREE.TorusGeometry(2.12, 0.085, 10, 36);
  dockRingGeo.rotateX(Math.PI * 0.5);
  const dockRingMat = new THREE.MeshBasicMaterial({
    color: 0x3ef4ff,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dockRing = new THREE.Mesh(dockRingGeo, dockRingMat);
  dockRing.position.y = -1.04;
  group.add(dockRing);

  // Local ocean-shaft cyan rim light + warm internal hatch welcome glow so the steel bell reads richly sculpted!
  const bellRimLight = new THREE.PointLight(0x52dcff, 6.8, 18.0, 1.3);
  bellRimLight.position.set(3.4, 2.4, 3.8);
  const bellHatchLight = new THREE.PointLight(0xffb44c, 5.4, 12.0, 1.35);
  bellHatchLight.position.set(0.0, -1.15, 0.0);
  group.add(bellRimLight, bellHatchLight);

  // Silky Fresnel-feathered volumetric docking guide shaft beneath the extraction bell
  // (Eliminates the razor-sharp hard diagonal cone silhouette seam from flat MeshBasicMaterial!)
  const beamGeo = new THREE.CylinderGeometry(1.9, 3.6, 9.5, 32, 1, true);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x28b8cc) },
      uOpacity: { value: 0.06 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalMatrix * normal;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        if (uOpacity <= 0.002) discard;
        float nLen2 = dot(vNormalView, vNormalView);
        float vLen2 = dot(vViewPos, vViewPos);
        vec3 N = nLen2 > 1e-8 ? vNormalView * inversesqrt(nLen2) : vec3(0.0, 0.0, 1.0);
        vec3 V = vLen2 > 1e-8 ? vViewPos * inversesqrt(vLen2) : vec3(0.0, 0.0, 1.0);
        // Strong Fresnel silhouette feathering so cylinder edges dissolve seamlessly into water
        float edge = pow(max(abs(dot(N, V)), 1e-4), 2.5);
        // Smooth top & bottom vertical feathering (zero hard circular rim cutoffs!)
        float vFade = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float curtain = 0.75 + 0.25 * sin(vUv.x * 18.8495 + uTime * 0.9 - vUv.y * 5.0);
        float a = clamp(edge * vFade * curtain * uOpacity, 0.0, 0.65);
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = -5.8;
  group.add(beam);

  return {
    group,
    update(elapsed, extractionReady) {
      group.position.y = EXTRACTION_BELL_POS.y + Math.sin(elapsed * 0.85) * 0.35;
      group.rotation.y = Math.sin(elapsed * 0.28) * 0.12;
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * (extractionReady ? 5.2 : 1.6));
      beamMat.uniforms.uTime.value = elapsed;
      if (extractionReady) {
        dockRingMat.color.setRGB(0.32 * pulse, 2.0 * pulse, 1.35 * pulse);
        dockRingMat.opacity = 0.95;
        dockRing.scale.setScalar(1.0 + 0.12 * Math.sin(elapsed * 4.0));
        beamMat.uniforms.uColor.value.setHex(0x3affb0);
        beamMat.uniforms.uOpacity.value = 0.26 + 0.12 * pulse;
      } else {
        dockRingMat.color.setRGB(0.25, 0.82, 0.95);
        dockRingMat.opacity = 0.35;
        dockRing.scale.setScalar(1.0);
        beamMat.uniforms.uColor.value.setHex(0x28b8cc);
        beamMat.uniforms.uOpacity.value = 0.065;
      }
    },
    dispose() {
      scene.remove(group);
      bellGeo.dispose();
      collarGeo.dispose();
      dockRingGeo.dispose();
      beamGeo.dispose();
      cableGeos.forEach((g) => g.dispose());
      bellExtraGeos.forEach((g) => g.dispose());
      bellExtraMats.forEach((m) => m.dispose());
      steelMat.dispose();
      trimMat.dispose();
      bellPBR.dispose();
      dockRingMat.dispose();
      beamMat.dispose();
    },
  };
}

// ----------------------------------------------------------------------------
// 6. Glowing Golden Breadcrumb Tether Buoys (F key, pooled InstancedMesh!)
// ----------------------------------------------------------------------------

export function createBreadcrumbBuoys(scene, maxCount = 24) {
  // Sleek scientific deep-sea golden transponder float
  const floatPts = [
    new THREE.Vector2(0.02, -0.34),
    new THREE.Vector2(0.16, -0.18),
    new THREE.Vector2(0.22, 0.03),
    new THREE.Vector2(0.14, 0.24),
    new THREE.Vector2(0.02, 0.36),
  ];
  const floatGeo = new THREE.LatheGeometry(floatPts, 14);
  const floatMat = new THREE.MeshBasicMaterial({ color: 0xffd268 });

  const lineGeo = new THREE.CylinderGeometry(0.018, 0.018, 4.2, 6);
  lineGeo.translate(0, -2.1, 0);
  const lineMat = new THREE.MeshBasicMaterial({
    color: 0xffa634,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const ringGeo = new THREE.TorusGeometry(0.62, 0.03, 8, 20);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffe28a,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const floats = new THREE.InstancedMesh(floatGeo, floatMat, maxCount);
  const lines = new THREE.InstancedMesh(lineGeo, lineMat, maxCount);
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, maxCount);
  floats.frustumCulled = false;
  lines.frustumCulled = false;
  rings.frustumCulled = false;
  floats.count = 0;
  lines.count = 0;
  rings.count = 0;

  scene.add(floats, lines, rings);

  const positions = [];
  let writeCursor = 0;
  const dummy = new THREE.Object3D();

  return {
    get count() {
      return positions.length;
    },
    drop(pos) {
      if (positions.length < maxCount) {
        positions.push(pos.clone());
      } else {
        positions[writeCursor].copy(pos);
        writeCursor = (writeCursor + 1) % maxCount;
      }
      const n = positions.length;
      floats.count = n;
      lines.count = n;
      rings.count = n;
      return n;
    },
    reset() {
      positions.length = 0;
      writeCursor = 0;
      floats.count = 0;
      lines.count = 0;
      rings.count = 0;
    },
    update(elapsed) {
      const n = positions.length;
      if (n === 0) return;
      for (let i = 0; i < n; i++) {
        const p = positions[i];
        const bob = Math.sin(elapsed * 1.9 + i * 1.3) * 0.18;

        dummy.position.set(p.x, p.y + bob, p.z);
        dummy.rotation.set(0, elapsed * 0.8 + i, 0);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        floats.setMatrixAt(i, dummy.matrix);
        lines.setMatrixAt(i, dummy.matrix);

        const s = 0.85 + 0.28 * Math.sin(elapsed * 3.1 + i * 2.1);
        dummy.rotation.set(Math.PI * 0.5, 0, elapsed * 1.2 + i);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        rings.setMatrixAt(i, dummy.matrix);
      }
      floats.instanceMatrix.needsUpdate = true;
      lines.instanceMatrix.needsUpdate = true;
      rings.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      scene.remove(floats, lines, rings);
      floatGeo.dispose();
      lineGeo.dispose();
      ringGeo.dispose();
      floatMat.dispose();
      lineMat.dispose();
      ringMat.dispose();
    },
  };
}

// ----------------------------------------------------------------------------
// 7. Stalking Abyssal Leviathan Tendrils (Attracted to Sonar Pings!)
//    GPU-undulating procedural TubeGeometry tentacles + glowing bioluminescent eyes
// ----------------------------------------------------------------------------

const TENDRIL_VERT = /* glsl */ `
uniform float uTime;
uniform float uAlert;
uniform float uPhase;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  // u = along tentacle length (0 at head -> 1 at whip tip)
  float along = uv.x;
  float freq = 2.6 + uAlert * 2.4;
  float amp = along * along * (1.25 + uAlert * 0.65);

  vec3 pos = position;
  pos.x += sin(along * 7.5 - uTime * freq + uPhase) * amp;
  pos.y += cos(along * 6.2 - uTime * (freq * 0.85) + uPhase * 1.4) * amp * 0.85;

  // Taper radius organically from base to razor whip tip
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`;

const TENDRIL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uAlert;
uniform float uPhase;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

void main() {
  float nLen2 = dot(vNormal, vNormal);
  float vLen2 = dot(vViewPos, vViewPos);
  vec3 N = nLen2 > 1e-8 ? vNormal * inversesqrt(nLen2) : vec3(0.0, 1.0, 0.0);
  vec3 V = vLen2 > 1e-8 ? vViewPos * inversesqrt(vLen2) : vec3(0.0, 0.0, 1.0);
  float rimTerm = clamp(1.0 - abs(dot(N, V)), 0.0, 1.0);
  float rim = pow(max(rimTerm, 1e-4), 2.4);

  // Dark obsidian abyssal flesh with eerie bioluminescent nerve pulses running along length
  vec3 baseCol = vec3(0.018, 0.024, 0.032);
  float pSin = clamp(0.5 + 0.5 * sin(vUv.x * 24.0 - uTime * (4.0 + uAlert * 5.0) + uPhase), 0.0, 1.0);
  float p2 = pSin * pSin;
  float pulse = p2 * p2 * pSin;
  float nodeBand = smoothstep(0.45, 0.92, pulse) * (1.0 - vUv.x * 0.35);

  vec3 calmGlow = vec3(0.10, 0.82, 0.98);
  vec3 huntGlow = vec3(1.85, 0.32, 0.14);
  vec3 glowCol = mix(calmGlow, huntGlow, uAlert);

  vec3 col = baseCol + glowCol * (rim * (0.45 + uAlert * 0.85) + nodeBand * (0.35 + uAlert * 0.95));
  gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(6.0)), 1.0);
}
`;

export function createLeviathans(scene) {
  const configs = [
    {
      home: new THREE.Vector3(-12, -30, -20),
      patrolRadius: 15.0,
      speedPatrol: 4.8,
      speedHunt: 11.4,
      phase: 0.0,
    },
    {
      home: new THREE.Vector3(16, -56, -34),
      patrolRadius: 17.0,
      speedPatrol: 5.2,
      speedHunt: 12.2,
      phase: 2.1,
    },
    {
      home: new THREE.Vector3(-10, -80, -52),
      patrolRadius: 18.0,
      speedPatrol: 5.8,
      speedHunt: 12.8,
      phase: 4.2,
    },
  ];

  // Sculpted armored abyssal carapace head via LatheGeometry
  const headPts = [
    new THREE.Vector2(0.02, -2.4),
    new THREE.Vector2(0.85, -1.8),
    new THREE.Vector2(1.55, -0.7),
    new THREE.Vector2(1.75, 0.5),
    new THREE.Vector2(1.25, 1.6),
    new THREE.Vector2(0.45, 2.3),
    new THREE.Vector2(0.02, 2.5),
  ];
  const headGeo = new THREE.LatheGeometry(headPts, 16);
  headGeo.rotateX(Math.PI * 0.5);

  const eyeGeo = new THREE.SphereGeometry(0.18, 10, 8);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x0b1016,
    metalness: 0.55,
    roughness: 0.28,
  });

  // Base tapered tendril geometry (5 curved tentacles per leviathan)
  function buildTendrilGeo(angleOffset, len) {
    const pts = [];
    for (let s = 0; s <= 8; s++) {
      const u = s / 8;
      const spread = 0.8 + u * 2.1;
      pts.push(
        new THREE.Vector3(
          Math.cos(angleOffset) * spread,
          Math.sin(angleOffset) * spread * 0.85,
          1.4 + u * len
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 26, 0.34, 7, false);
    // Taper tube cross-section down along uv.x so whip tips look razor organic
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const center = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i);
      curve.getPointAt(Math.min(1, Math.max(0, u)), center);
      const scale = Math.max(0.14, 1.0 - u * 0.86);
      pos.setXYZ(
        i,
        center.x + (pos.getX(i) - center.x) * scale,
        center.y + (pos.getY(i) - center.y) * scale,
        center.z + (pos.getZ(i) - center.z) * scale
      );
    }
    geo.computeVertexNormals();
    return geo;
  }

  const sharedTendrilGeos = [];
  for (let t = 0; t < 5; t++) {
    sharedTendrilGeos.push(buildTendrilGeo((t / 5) * Math.PI * 2, 13.5 + (t % 2) * 3.0));
  }

  const entities = [];

  for (let i = 0; i < configs.length; i++) {
    const cfg = configs[i];
    const group = new THREE.Group();
    group.position.copy(cfg.home);
    scene.add(group);

    const head = new THREE.Mesh(headGeo, headMat);
    group.add(head);

    // 3 pairs of eerie glowing bioluminescent eyes along the bow crest
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x35e8ff });
    const eyeOffsets = [
      [-0.78, 0.32, -1.25], [0.78, 0.32, -1.25],
      [-1.08, 0.08, -0.78], [1.08, 0.08, -0.78],
      [-0.65, -0.18, -1.48], [0.65, -0.18, -1.48],
    ];
    for (const eo of eyeOffsets) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(eo[0], eo[1], eo[2]);
      group.add(eye);
    }

    const tendrilMats = [];
    for (let t = 0; t < 5; t++) {
      const tm = new THREE.ShaderMaterial({
        vertexShader: TENDRIL_VERT,
        fragmentShader: TENDRIL_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uAlert: { value: 0 },
          uPhase: { value: cfg.phase + t * 1.25 },
        },
      });
      tendrilMats.push(tm);
      const mesh = new THREE.Mesh(sharedTendrilGeos[t], tm);
      group.add(mesh);
    }

    entities.push({
      cfg,
      group,
      eyeMat,
      tendrilMats,
      pos: cfg.home.clone(),
      vel: new THREE.Vector3(),
      target: cfg.home.clone(),
      alert: 0, // 0 = patrol, 0.5 = investigating ping, 1.0 = hunting
      investigateTimer: 0,
      pingTarget: new THREE.Vector3(),
      attackCooldown: 0,
    });
  }

  const tmpDir = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpMat = new THREE.Matrix4();
  const upVec = new THREE.Vector3(0, 1, 0);

  return {
    entities,
    reset() {
      for (const e of entities) {
        e.pos.copy(e.cfg.home);
        e.vel.set(0, 0, 0);
        e.alert = 0;
        e.investigateTimer = 0;
        e.attackCooldown = 0;
        e.group.position.copy(e.pos);
      }
    },
    notifySonarPing(origin) {
      let alertedAny = false;
      for (const e of entities) {
        const d = e.pos.distanceTo(origin);
        // Active Sonar reveals 165m of cave, but draws Leviathans within 115m straight to ping origin!
        if (d < 115.0) {
          e.pingTarget.copy(origin);
          e.investigateTimer = 11.5;
          e.alert = Math.max(e.alert, 0.78);
          alertedAny = true;
        }
      }
      return alertedAny;
    },
    update(dt, elapsed, playerPos, floodIntensity, sdfParams) {
      let nearestDist = 999;
      let maxThreat = 0;
      let hitDamage = 0;
      const hitImpulse = new THREE.Vector3();

      for (let i = 0; i < entities.length; i++) {
        const e = entities[i];
        e.attackCooldown = Math.max(0, e.attackCooldown - dt);

        const distToPlayer = e.pos.distanceTo(playerPos);
        if (distToPlayer < nearestDist) nearestDist = distToPlayer;

        // Core stealth risk-reward: dimming floodlights cuts visual detection range from 31m down to 10.5m!
        const detectRadius = 10.5 + floodIntensity * 21.5;
        let desiredSpeed = e.cfg.speedPatrol;

        if (distToPlayer < detectRadius && playerPos.y < -4.0) {
          // Direct visual / proximity aggro!
          e.target.copy(playerPos);
          e.alert = Math.min(1.0, e.alert + dt * 1.9);
          desiredSpeed = e.cfg.speedHunt;
        } else if (e.investigateTimer > 0) {
          // Converging on the player's last Active Sonar ping origin!
          e.investigateTimer = Math.max(0, e.investigateTimer - dt);
          e.target.copy(e.pingTarget);
          const dPing = e.pos.distanceTo(e.pingTarget);
          if (dPing < 5.5) {
            // Orbit menacingly around ping origin searching for prey
            e.target.set(
              e.pingTarget.x + Math.cos(elapsed * 0.9 + i) * 7.0,
              e.pingTarget.y + Math.sin(elapsed * 0.7 + i) * 3.5,
              e.pingTarget.z + Math.sin(elapsed * 0.9 + i) * 7.0
            );
          }
          e.alert = Math.max(0.48, e.alert - dt * 0.08);
          desiredSpeed = e.cfg.speedPatrol + (e.cfg.speedHunt - e.cfg.speedPatrol) * 0.78;
        } else {
          // Dormant deep abyssal patrol
          e.alert = Math.max(0, e.alert - dt * 0.35);
          const ang = elapsed * 0.24 + e.cfg.phase;
          e.target.set(
            e.cfg.home.x + Math.cos(ang) * e.cfg.patrolRadius,
            e.cfg.home.y + Math.sin(ang * 1.3) * 5.0,
            e.cfg.home.z + Math.sin(ang) * e.cfg.patrolRadius
          );
        }

        // Keep Leviathans below the sunlit upper extraction fissure
        e.target.y = Math.min(e.target.y, -7.0);

        tmpDir.subVectors(e.target, e.pos);
        const distT = tmpDir.length();
        if (distT > 0.1) tmpDir.divideScalar(distT);
        else tmpDir.set(0, 0, -1);

        // Soft SDF rock avoidance so Leviathans weave organically around monolith columns
        const sdfD = mapSDF(e.pos.x, e.pos.y, e.pos.z, sdfParams);
        if (sdfD < 3.6) {
          calcSDFNormal(e.pos.x, e.pos.y, e.pos.z, tmpNorm, sdfParams);
          tmpDir.addScaledVector(tmpNorm, (3.6 - sdfD) * 0.85).normalize();
        }

        e.vel.lerp(tmpDir.multiplyScalar(desiredSpeed), 1.0 - Math.exp(-dt * 2.4));
        e.pos.addScaledVector(e.vel, dt);

        // Hard pushout if ever grazing solid rock
        const postD = mapSDF(e.pos.x, e.pos.y, e.pos.z, sdfParams);
        if (postD < 1.5) {
          calcSDFNormal(e.pos.x, e.pos.y, e.pos.z, tmpNorm, sdfParams);
          e.pos.addScaledVector(tmpNorm, 1.5 - postD);
        }

        e.group.position.copy(e.pos);
        if (e.vel.lengthSq() > 0.04) {
          tmpDir.copy(e.pos).add(e.vel);
          tmpMat.lookAt(e.pos, tmpDir, upVec);
          tmpQuat.setFromRotationMatrix(tmpMat);
          e.group.quaternion.slerp(tmpQuat, 1.0 - Math.exp(-dt * 4.5));
        }

        // Update eye glow & tendril wave shader uniforms
        const eyePulse = 0.75 + 0.25 * Math.sin(elapsed * (3.5 + e.alert * 7.0) + i);
        e.eyeMat.color.setRGB(
          (0.18 + e.alert * 2.15) * eyePulse,
          (0.95 - e.alert * 0.62) * eyePulse,
          (1.15 - e.alert * 0.98) * eyePulse
        );
        for (const tm of e.tendrilMats) {
          tm.uniforms.uTime.value = elapsed;
          tm.uniforms.uAlert.value = e.alert;
        }

        // Threat telemetry for HUD & cockpit warning strobes
        const proxThreat = THREE.MathUtils.clamp(1.0 - (distToPlayer - 8.0) / 36.0, 0, 1);
        maxThreat = Math.max(maxThreat, proxThreat * (0.35 + e.alert * 0.75));

        // Impact strike check
        if (distToPlayer < 4.3 && e.attackCooldown <= 0) {
          e.attackCooldown = 3.2;
          hitDamage = 0.28;
          hitImpulse.subVectors(playerPos, e.pos).normalize().multiplyScalar(14.5);
          // Recoil leviathan back slightly after strike so player can escape
          e.vel.addScaledVector(hitImpulse, -0.7);
          e.investigateTimer = 2.0;
        }
      }

      return { nearestDist, threatLevel: maxThreat, hitDamage, hitImpulse };
    },
    dispose() {
      for (const e of entities) {
        scene.remove(e.group);
        e.eyeMat.dispose();
        e.tendrilMats.forEach((m) => m.dispose());
      }
      headGeo.dispose();
      eyeGeo.dispose();
      headMat.dispose();
      sharedTendrilGeos.forEach((g) => g.dispose());
    },
  };
}
