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
// HADAL — Zero-Blender Procedural Bathyscaphe Cockpit, External Probe,
// Volumetric Floodlight Cones, Salvage Beacons, Extraction Bell,
// Breadcrumb Tether Buoys & Stalking Abyssal Leviathan Tendrils
// ============================================================================

// ----------------------------------------------------------------------------
// 1. Dimmable Twin Volumetric Floodlight Cones (Soft Fresnel Edge + Caustic Dust)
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

  // Axial coordinate 0 at xenon lamp emitter -> 1 at 38m far tip
  float axial = clamp(1.0 - vUv.y, 0.0, 1.0);
  float nearFade = smoothstep(0.0, 0.035, axial);
  float invA = max(1.0 - axial, 1e-4);
  float farFade = pow(invA, mix(1.28, 1.55, uCoreBoost)) * smoothstep(1.0, 0.82, axial);

  // Silky-smooth NaN-proof Fresnel edge fade so cone NEVER shows hard polygon borders
  float nLen2 = dot(vNormalView, vNormalView);
  float vLen2 = dot(vViewPos, vViewPos);
  vec3 N = nLen2 > 1e-8 ? vNormalView * inversesqrt(nLen2) : vec3(0.0, 0.0, 1.0);
  vec3 V = vLen2 > 1e-8 ? vViewPos * inversesqrt(vLen2) : vec3(0.0, 0.0, 1.0);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float edge = pow(max(ndv, 1e-4), mix(1.95, 2.45, uCoreBoost));

  // Delicate drifting Tyndall turbidity & fine particulate beam striations
  float swirl1 = sin(vUv.x * 18.8495 + uTime * 0.55 - axial * 5.2) * 0.5 + 0.5;
  float swirl2 = cos(vUv.x * 31.4159 - uTime * 0.38 + axial * 8.4) * 0.5 + 0.5;
  float dustDrift = sin(axial * 24.0 - uTime * 1.45 + vUv.x * 6.2831) * 0.5 + 0.5;
  float turbidity = 0.78 + 0.14 * (swirl1 * 0.55 + swirl2 * 0.45) + 0.08 * dustDrift;

  // Hot xenon emitter boost right near the lamp lens
  float emitterHot = exp(-axial * 8.0) * (0.40 + 0.55 * uCoreBoost);
  float alpha = nearFade * farFade * edge * turbidity * uIntensity * mix(0.32, 0.44, uCoreBoost);
  alpha = clamp(alpha + emitterHot * edge * uIntensity * 0.24, 0.0, 0.82);

  // Physical underwater Beer-Lambert spectral shift: warm incandescent xenon core -> luminous aquamarine beam
  vec3 hotXenon = vec3(1.48, 1.38, 1.16);
  vec3 col = mix(hotXenon, uBeamColor, smoothstep(0.05, 0.46, axial));
  gl_FragColor = vec4(clamp(col * alpha, vec3(0.0), vec3(3.4)), alpha);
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
  float core = exp(-r2 * 10.5);
  float halo = exp(-r2 * 3.2) * 0.38;
  // Subtle horizontal anamorphic xenon streak
  float streak = exp(-p.y * p.y * 42.0) * exp(-p.x * p.x * 2.8) * 0.32;
  float a = clamp((core + halo + streak) * uIntensity * 0.65, 0.0, 1.0);
  vec3 col = mix(vec3(0.45, 0.95, 1.12), vec3(1.55, 1.44, 1.20), clamp(core * 1.4, 0.0, 1.0));
  gl_FragColor = vec4(clamp(col * a, vec3(0.0), vec3(3.5)), a);
}
`;

export function createFloodlightCones(parent, options = {}) {
  const { spread = 0.95, yOffset = -0.34, zOffset = -0.38, length = 36.0, tipRadius = 5.1 } = options;

  const group = new THREE.Group();
  parent.add(group);

  // Open-ended tapered volumetric outer cone along -Z
  const geo = new THREE.CylinderGeometry(0.15, tipRadius, length, 32, 1, true);
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0, -length * 0.5);

  const mat = new THREE.ShaderMaterial({
    vertexShader: FLOOD_CONE_VERT,
    fragmentShader: FLOOD_CONE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uBeamColor: { value: new THREE.Color(0x28b8d6) },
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
  leftPivot.add(leftCone);

  const rightPivot = new THREE.Group();
  rightPivot.position.set(spread, yOffset, zOffset);
  const rightCone = new THREE.Mesh(geo, mat);
  rightCone.renderOrder = 15;
  rightCone.frustumCulled = false;
  rightPivot.add(rightCone);

  // Inner silky xenon core cones for authentic dual-density Tyndall volumetric realism
  const coreGeo = new THREE.CylinderGeometry(0.075, tipRadius * 0.36, length * 0.78, 24, 1, true);
  coreGeo.rotateX(Math.PI * 0.5);
  coreGeo.translate(0, 0, -length * 0.39);

  const coreMat = mat.clone();
  coreMat.uniforms = {
    uTime: mat.uniforms.uTime,
    uIntensity: mat.uniforms.uIntensity,
    uBeamColor: { value: new THREE.Color(0x9beeff) },
    uCoreBoost: { value: 1.0 },
  };

  const leftCore = new THREE.Mesh(coreGeo, coreMat);
  leftCore.renderOrder = 16;
  leftCore.frustumCulled = false;
  leftPivot.add(leftCore);

  const rightCore = new THREE.Mesh(coreGeo, coreMat);
  rightCore.renderOrder = 16;
  rightCore.frustumCulled = false;
  rightPivot.add(rightCore);

  // Subtle xenon emitter lens-flare sprites anchored at each lamp housing
  const flareGeo = new THREE.PlaneGeometry(0.95, 0.95);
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
  leftPivot.add(leftFlare);

  const rightFlare = new THREE.Mesh(flareGeo, flareMat);
  rightFlare.position.set(0, 0, -0.05);
  rightFlare.renderOrder = 17;
  rightPivot.add(rightFlare);

  group.add(leftPivot, rightPivot);

  const targetQuat = new THREE.Quaternion();
  const baseForward = new THREE.Vector3(0, 0, -1);

  return {
    group,
    leftPivot,
    rightPivot,
    setIntensity(val) {
      mat.uniforms.uIntensity.value = val;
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
      flareGeo.dispose();
      mat.dispose();
      coreMat.dispose();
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
    const m = new THREE.Mesh(tGeo, i < 2 ? titaniumMat : ochreAccentMat);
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

  // Lower Diegetic Instrument Console Bar (beveled trapezoidal desk housing)
  const consoleShape = new THREE.Shape();
  consoleShape.moveTo(-0.46, -0.055);
  consoleShape.lineTo(0.46, -0.055);
  consoleShape.lineTo(0.39, 0.048);
  consoleShape.lineTo(-0.39, 0.048);
  consoleShape.closePath();

  const consoleGeo = new THREE.ExtrudeGeometry(consoleShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  const consoleMesh = new THREE.Mesh(consoleGeo, darkTrimMat);
  consoleMesh.position.set(0, -0.342, -0.685);
  consoleMesh.rotation.x = -0.32;
  swayGroup.add(consoleMesh);

  // Diegetic Illuminated Bar Gauges mounted prominently on the lower viewport bevel
  const gaugeGroup = new THREE.Group();
  gaugeGroup.position.set(0, -0.312, -0.598);
  gaugeGroup.rotation.x = -0.32;
  swayGroup.add(gaugeGroup);

  function makeDiegeticBar(xPos, width, colorHex) {
    const trackGeo = new THREE.PlaneGeometry(width, 0.019);
    const trackMat = new THREE.MeshBasicMaterial({
      color: 0x091620,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.set(xPos, 0, 0);
    gaugeGroup.add(track);

    const fillGeo = new THREE.PlaneGeometry(width - 0.008, 0.013);
    fillGeo.translate((width - 0.008) * 0.5, 0, 0); // anchor left edge for clean scale.x
    const fillMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const fill = new THREE.Mesh(fillGeo, fillMat);
    fill.position.set(xPos - (width - 0.008) * 0.5, 0, 0.003);
    gaugeGroup.add(fill);

    return { track, fill, fillMat, trackGeo, trackMat, fillGeo };
  }

  const depthBar = makeDiegeticBar(-0.245, 0.145, 0x3ef0ff);
  const batteryBar = makeDiegeticBar(-0.088, 0.122, 0x36f29c);
  const hullBar = makeDiegeticBar(0.088, 0.122, 0x72e6ff);

  // Center Sonar Ping Charge Ring Dial
  const sonarRingGeo = new THREE.RingGeometry(0.019, 0.027, 24);
  const sonarRingMat = new THREE.MeshBasicMaterial({
    color: 0x3ef4ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.96,
  });
  const sonarRing = new THREE.Mesh(sonarRingGeo, sonarRingMat);
  sonarRing.position.set(0.0, 0.0, 0.003);
  gaugeGroup.add(sonarRing);

  // Floodlight intensity 3-pip diegetic indicator on right of console
  const lampPipGeo = new THREE.CircleGeometry(0.0085, 12);
  const lampPips = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    const pip = new THREE.Mesh(lampPipGeo, m);
    pip.position.set(0.195 + i * 0.027, 0.0, 0.003);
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

  // Dual internal console & rim fill lights so metallic titanium bevels and rivets gleam
  const cockpitFill = new THREE.PointLight(0x55cde2, 1.85, 3.4, 1.4);
  cockpitFill.position.set(0, -0.14, -0.26);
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

      // Diegetic depth/pressure bar
      const depthNorm = THREE.MathUtils.clamp((state.depth || 40) / 480.0, 0.06, 1.0);
      depthBar.fill.scale.x = depthNorm;
      depthBar.fillMat.color.copy(cCyan).lerp(cAmber, THREE.MathUtils.smoothstep(depthNorm, 0.45, 0.85));

      // Diegetic battery bar
      const batt = THREE.MathUtils.clamp(state.battery ?? 1.0, 0.02, 1.0);
      batteryBar.fill.scale.x = batt;
      batteryBar.fillMat.color.copy(batt > 0.35 ? cGreen : batt > 0.18 ? cAmber : cRed);

      // Diegetic hull integrity bar
      const hull = THREE.MathUtils.clamp(state.hull ?? 1.0, 0.02, 1.0);
      hullBar.fill.scale.x = hull;
      hullBar.fillMat.color.copy(hull > 0.45 ? cCyan : hull > 0.25 ? cAmber : cRed);

      // Sonar ring charge pulse
      const charge = THREE.MathUtils.clamp(state.sonarCharge ?? 1.0, 0.0, 1.0);
      const pingPulse = state.sonarFlash || 0;
      const ringScale = 0.75 + charge * 0.25 + pingPulse * 0.45;
      sonarRing.scale.setScalar(ringScale);
      sonarRingMat.color.setRGB(
        0.24 + pingPulse * 1.4,
        0.95 + pingPulse * 1.1,
        1.0 + pingPulse * 1.1
      );

      // Floodlight 3-pip level indicator
      const floodLvl = state.floodLevel ?? 2; // 2=HI, 1=DIM, 0=SILENT
      for (let i = 0; i < 3; i++) {
        const lit = (floodLvl === 2) || (floodLvl === 1 && i < 2) || (floodLvl === 0 && i === 0);
        if (lit) {
          lampPips[i].mat.color.copy(floodLvl === 0 ? cCyan : cAmber);
        } else {
          lampPips[i].mat.color.copy(cOff);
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
      cockpitFill.intensity = 1.55 + (state.floodIntensity || 0) * 0.45;
    },
    dispose() {
      camera.remove(root);
      frameGeo.dispose();
      gasketGeo.dispose();
      consoleGeo.dispose();
      boltGeo.dispose();
      sonarRingGeo.dispose();
      lampPipGeo.dispose();
      strobeGeo.dispose();
      strutGeos.forEach((g) => g.dispose());
      titaniumMat.dispose();
      darkTrimMat.dispose();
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
// 3. External Bathyscaphe Submersible Model (Blender 4.5 hadal_bathyscaphe.glb)
//    Binds kronos_brushed_metal.webp (-n, -r, flipY = false) for titanium detail!
// ----------------------------------------------------------------------------

export function createExternalProbe(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  const glbPBR = loadBrushedMetalPBR(false, 2.2);
  let ledLensMat = null;
  let viewportMat = null;

  const modelHolder = new THREE.Group();
  root.add(modelHolder);

  const gltfLoader = new GLTFLoader();
  loadGLBQueued(gltfLoader, './assets/wave3-v2/models/hadal_bathyscaphe.glb')
    .then((gltf) => {
      const model = gltf.scene;
      // Model bbox: 3.54 x 3.134 x 5.084m, base Y=0, forward -Z.
      // Scale 0.78 -> 2.76 x 2.44 x 3.97m; center Y around pressure sphere axis (-1.11m).
      model.scale.setScalar(0.78);
      model.position.set(0, -1.11, 0);

      model.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i];
          const name = mat.name || '';
          if (name === 'sub_titanium_yellow') {
            // Industrial deep-sea brushed ochre-gold titanium coating (rich warm metallic sheen)
            mat.color.setHex(0xf29f18);
            mat.metalness = 0.38;
            mat.roughness = 0.36;
            mat.normalMap = glbPBR.normalMap;
            mat.normalScale = new THREE.Vector2(0.42, 0.42);
            mat.roughnessMap = glbPBR.roughnessMap;
            mat.envMapIntensity = 1.75;
          } else if (name === 'sub_dark_frame') {
            // Brushed titanium-slate structural skids, thrusters & pressure frame
            mat.color.setHex(0x748ea3);
            mat.map = glbPBR.map;
            mat.normalMap = glbPBR.normalMap;
            mat.normalScale = new THREE.Vector2(0.66, 0.66);
            mat.roughnessMap = glbPBR.roughnessMap;
            mat.metalness = 0.78;
            mat.roughness = 0.32;
            mat.envMapIntensity = 2.45;
          } else if (name === 'arm_steel') {
            // Machined stainless-titanium hydraulic manipulator arms & claws
            mat.color.setHex(0xdce8f2);
            mat.map = glbPBR.map;
            mat.normalMap = glbPBR.normalMap;
            mat.normalScale = new THREE.Vector2(0.58, 0.58);
            mat.roughnessMap = glbPBR.roughnessMap;
            mat.metalness = 0.90;
            mat.roughness = 0.26;
            mat.envMapIntensity = 2.55;
          } else if (name === 'viewport_acrylic') {
            // Curved optical acrylic hemisphere illuminated from within by warm amber pilot-cabin console glow!
            mat.color.setHex(0x2a4e5e);
            mat.metalness = 0.12;
            mat.roughness = 0.04;
            mat.emissive = new THREE.Color(0xff9830);
            mat.emissiveIntensity = 1.15;
            mat.envMapIntensity = 2.65;
            viewportMat = mat;
          } else if (name === 'led_lens') {
            mat.color.setHex(0xfff6e2);
            mat.metalness = 0.0;
            mat.roughness = 0.06;
            mat.emissive = new THREE.Color(0xffe9c2);
            mat.emissiveIntensity = 2.6;
            ledLensMat = mat;
          }
          mat.needsUpdate = true;
        }
      });

      modelHolder.add(model);
    })
    .catch((err) => {
      console.error('[Hadal] Failed to load hadal_bathyscaphe.glb:', err);
    });

  // Subtle glowing amber pilot-cabin halo nested slightly forward of the acrylic sphere for realistic dome spill
  const cabinHaloGeo = new THREE.PlaneGeometry(1.45, 1.45);
  const cabinHaloMat = new THREE.ShaderMaterial({
    vertexShader: EMITTER_GLOW_VERT,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 >= 0.999) discard;
        float glow = exp(-r2 * 4.2) * 0.42 + exp(-r2 * 12.0) * 0.35;
        vec3 col = mix(vec3(1.15, 0.54, 0.12), vec3(1.55, 1.08, 0.48), clamp(glow * 1.4, 0.0, 1.0));
        gl_FragColor = vec4(col * glow * 0.55, glow * 0.55);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cabinHalo = new THREE.Mesh(cabinHaloGeo, cabinHaloMat);
  cabinHalo.position.set(0, -0.02, -1.48);
  cabinHalo.renderOrder = 14;
  root.add(cabinHalo);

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
    setVisible(vis) {
      root.visible = vis;
    },
    update(dt, pos, quat, speedNorm, floodIntensity) {
      root.position.copy(pos);
      root.quaternion.copy(quat);
      wakeClock += dt;

      const s = 0.80 + speedNorm * 0.42;
      for (let i = 0; i < cavRings.length; i++) {
        cavRings[i].scale.setScalar(s);
        cavRings[i].rotation.z += (4.8 + speedNorm * 16.0) * dt * (i === 0 ? 1 : -1);
      }
      cavMat.opacity = 0.24 + speedNorm * 0.46;

      // Animate streaming cavitation wake micro-bubbles trailing aft & gently rising from both thruster ducts
      const wakeFlow = 0.78 + speedNorm * 1.45;
      const wakeLen = 2.6 + speedNorm * 2.4;
      for (let i = 0; i < WAKE_COUNT; i++) {
        const ws = wakeSeeds[i];
        const age = (ws.phase + wakeClock * ws.speed * 0.52 * wakeFlow) % 1.0;
        const spreadR = ws.radial + age * 0.44;
        const swirl = ws.angle + age * 5.2 * ws.side;
        const bx = ws.side * 1.05 + Math.cos(swirl) * spreadR;
        const by = 0.03 + Math.sin(swirl) * spreadR * 0.8 + age * age * ws.buoyancy * 1.15;
        const bz = 1.42 + age * wakeLen;
        const env = Math.sin(age * Math.PI);
        const sc = ws.size * env * (0.65 + 0.55 * (1.0 - age));
        wakeDummy.position.set(bx, by, bz);
        wakeDummy.scale.setScalar(Math.max(0.001, sc));
        wakeDummy.updateMatrix();
        wakeMesh.setMatrixAt(i, wakeDummy.matrix);
      }
      wakeMesh.instanceMatrix.needsUpdate = true;

      if (ledLensMat) {
        ledLensMat.emissiveIntensity = 0.28 + floodIntensity * 2.55;
      }
      if (viewportMat) {
        viewportMat.emissiveIntensity = 1.08 + 0.12 * Math.sin(wakeClock * 1.8);
      }
      bowSpillLight.intensity = 0.55 + floodIntensity * 2.45;
    },
    dispose() {
      scene.remove(root);
      cavGeo.dispose();
      cavMat.dispose();
      cabinHaloGeo.dispose();
      cabinHaloMat.dispose();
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

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d5a,
    metalness: 0.82,
    roughness: 0.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.35,
    roughness: 0.38,
  });

  // Heavy lathe pressure bell dome
  const bellPts = [
    new THREE.Vector2(0.05, 2.8),
    new THREE.Vector2(1.4, 2.55),
    new THREE.Vector2(2.15, 1.5),
    new THREE.Vector2(2.35, 0.1),
    new THREE.Vector2(2.75, -0.7),
    new THREE.Vector2(2.45, -1.05),
    new THREE.Vector2(1.85, -1.05),
  ];
  const bellGeo = new THREE.LatheGeometry(bellPts, 24);
  const bellMesh = new THREE.Mesh(bellGeo, steelMat);
  group.add(bellMesh);

  // Yellow safety docking collar ring
  const collarGeo = new THREE.TorusGeometry(2.55, 0.18, 12, 28);
  collarGeo.rotateX(Math.PI * 0.5);
  const collarMesh = new THREE.Mesh(collarGeo, trimMat);
  collarMesh.position.y = -0.78;
  group.add(collarMesh);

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

  // Luminous docking aperture ring beneath the bell
  const dockRingGeo = new THREE.TorusGeometry(2.9, 0.09, 10, 36);
  dockRingGeo.rotateX(Math.PI * 0.5);
  const dockRingMat = new THREE.MeshBasicMaterial({
    color: 0x3ef4ff,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dockRing = new THREE.Mesh(dockRingGeo, dockRingMat);
  dockRing.position.y = -1.6;
  group.add(dockRing);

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
      steelMat.dispose();
      trimMat.dispose();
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
