import * as THREE from 'three';
import { BEACON_SPECS, EXTRACTION_BELL_POS, mapSDF, calcSDFNormal } from './sdf-cavern.js';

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
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`;

const FLOOD_CONE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform vec3 uBeamColor;

varying vec3 vLocalPos;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec2 vUv;

void main() {
  if (uIntensity <= 0.005) discard;

  // Axial coordinate 0 at lamp emitter -> 1 at 34m tip
  float axial = clamp(1.0 - vUv.y, 0.0, 1.0);
  float nearFade = smoothstep(0.0, 0.06, axial);
  float farFade = pow(1.0 - axial, 1.85);

  // Soft view-angle Fresnel edge fade so cone never exhibits hard silhouette seams
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewPos);
  float edge = pow(abs(dot(N, V)), 1.65);

  // Subtle drifting turbidity & caustic beam striations
  float swirl1 = sin(vUv.x * 18.8495 + uTime * 0.65 - axial * 6.0) * 0.5 + 0.5;
  float swirl2 = cos(vUv.x * 31.4159 - uTime * 0.42 + axial * 9.5) * 0.5 + 0.5;
  float turbidity = 0.72 + 0.28 * (swirl1 * 0.6 + swirl2 * 0.4);

  float alpha = nearFade * farFade * edge * turbidity * uIntensity * 0.24;
  vec3 col = mix(vec3(1.18, 1.08, 0.92), uBeamColor, smoothstep(0.05, 0.65, axial));
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

export function createFloodlightCones(parent, options = {}) {
  const { spread = 0.95, yOffset = -0.34, zOffset = -0.38, length = 34.0, tipRadius = 4.6 } = options;

  const group = new THREE.Group();
  parent.add(group);

  // Open-ended tapered cone along -Z
  const geo = new THREE.CylinderGeometry(0.14, tipRadius, length, 28, 1, true);
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0, -length * 0.5);

  const mat = new THREE.ShaderMaterial({
    vertexShader: FLOOD_CONE_VERT,
    fragmentShader: FLOOD_CONE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uBeamColor: { value: new THREE.Color(0x42cfe0) },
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

  // Inner hot core cones for volumetric realism
  const coreGeo = new THREE.CylinderGeometry(0.07, tipRadius * 0.42, length * 0.72, 20, 1, true);
  coreGeo.rotateX(Math.PI * 0.5);
  coreGeo.translate(0, 0, -length * 0.36);

  const coreMat = mat.clone();
  coreMat.uniforms = {
    uTime: mat.uniforms.uTime,
    uIntensity: mat.uniforms.uIntensity,
    uBeamColor: { value: new THREE.Color(0xdcf6ff) },
  };

  const leftCore = new THREE.Mesh(coreGeo, coreMat);
  leftCore.renderOrder = 16;
  leftCore.frustumCulled = false;
  leftPivot.add(leftCore);

  const rightCore = new THREE.Mesh(coreGeo, coreMat);
  rightCore.renderOrder = 16;
  rightCore.frustumCulled = false;
  rightPivot.add(rightCore);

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
      mat.dispose();
      coreMat.dispose();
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

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x425463,
    metalness: 0.74,
    roughness: 0.34,
    envMapIntensity: 1.85,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1a242c,
    metalness: 0.62,
    roughness: 0.42,
    envMapIntensity: 1.45,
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
    const trackMat = new THREE.MeshBasicMaterial({ color: 0x091620 });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.set(xPos, 0, 0);
    gaugeGroup.add(track);

    const fillGeo = new THREE.PlaneGeometry(width - 0.008, 0.013);
    fillGeo.translate((width - 0.008) * 0.5, 0, 0); // anchor left edge for clean scale.x
    const fillMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const fill = new THREE.Mesh(fillGeo, fillMat);
    fill.position.set(xPos - (width - 0.008) * 0.5, 0, 0.002);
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
    },
  };
}

// ----------------------------------------------------------------------------
// 3. External Bathyscaphe Submersible Model (Visible in C External Probe Cam)
// ----------------------------------------------------------------------------

export function createExternalProbe(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  const hullOchreMat = new THREE.MeshStandardMaterial({
    color: 0xf09c28,
    metalness: 0.32,
    roughness: 0.28,
    envMapIntensity: 1.55,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x465a6b,
    metalness: 0.84,
    roughness: 0.26,
    envMapIntensity: 1.75,
  });

  const domeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x5be3f0,
    metalness: 0.05,
    roughness: 0.08,
    transparent: true,
    opacity: 0.56,
    reflectivity: 0.95,
  });

  const glowCyanMat = new THREE.MeshBasicMaterial({ color: 0x5af8ff });
  const navRedMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
  const navGreenMat = new THREE.MeshBasicMaterial({ color: 0x36ff8f });

  // Pressure sphere + tapered aft hull via LatheGeometry
  const lathePts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const ang = t * Math.PI;
    const r = Math.sin(ang) * (t < 0.55 ? 0.96 : 0.82 * (1.0 - (t - 0.55) * 0.45));
    const y = Math.cos(ang) * 1.48;
    lathePts.push(new THREE.Vector2(Math.max(0.02, r), y));
  }
  const hullGeo = new THREE.LatheGeometry(lathePts, 24);
  hullGeo.rotateX(Math.PI * 0.5);
  const hullMesh = new THREE.Mesh(hullGeo, titaniumMat);
  root.add(hullMesh);

  // Front acrylic observation hemisphere
  const domeGeo = new THREE.SphereGeometry(0.76, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  domeGeo.rotateX(-Math.PI * 0.5);
  const domeMesh = new THREE.Mesh(domeGeo, domeGlassMat);
  domeMesh.position.set(0, -0.02, -0.82);
  root.add(domeMesh);

  // Warm cyan interior console glow inside observation sphere
  const innerCoreGeo = new THREE.SphereGeometry(0.32, 12, 10);
  const innerCore = new THREE.Mesh(innerCoreGeo, glowCyanMat);
  innerCore.position.set(0, -0.08, -0.82);
  root.add(innerCore);

  // Streamlined tapered syntactic-foam dorsal fairing (Lathe teardrop spine + beveled dorsal fin)
  const dorsalPts = [
    new THREE.Vector2(0.02, -1.05),
    new THREE.Vector2(0.56, -0.82),
    new THREE.Vector2(0.76, -0.35),
    new THREE.Vector2(0.72, 0.38),
    new THREE.Vector2(0.46, 0.96),
    new THREE.Vector2(0.18, 1.32),
    new THREE.Vector2(0.02, 1.44),
  ];
  const shroudGeo = new THREE.LatheGeometry(dorsalPts, 18);
  shroudGeo.rotateX(Math.PI * 0.5);
  shroudGeo.scale(0.95, 0.62, 1.0);
  shroudGeo.translate(0, 0.56, 0.08);
  const shroudMesh = new THREE.Mesh(shroudGeo, hullOchreMat);
  root.add(shroudMesh);

  // Vertical dorsal stabilizer fin + glowing stern telemetry strip
  const vFinShape = new THREE.Shape();
  vFinShape.moveTo(0, 0);
  vFinShape.lineTo(0.86, 0);
  vFinShape.lineTo(1.12, 0.56);
  vFinShape.lineTo(0.42, 0.56);
  vFinShape.closePath();
  const vFinGeo = new THREE.ExtrudeGeometry(vFinShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  vFinGeo.rotateY(Math.PI * 0.5);
  vFinGeo.translate(-0.035, 0.72, 1.15);
  root.add(new THREE.Mesh(vFinGeo, titaniumMat));

  const sternBarGeo = new THREE.CapsuleGeometry(0.032, 0.44, 6, 12);
  sternBarGeo.rotateZ(Math.PI * 0.5);
  const sternBar = new THREE.Mesh(sternBarGeo, glowCyanMat);
  sternBar.position.set(0, 0.52, 1.28);
  root.add(sternBar);

  // Beveled horizontal dive-plane stabilizers
  const finShape = new THREE.Shape();
  finShape.moveTo(0, -0.42);
  finShape.lineTo(0.75, -0.18);
  finShape.lineTo(0.68, 0.24);
  finShape.lineTo(0, 0.38);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  finGeo.rotateX(Math.PI * 0.5);

  const finR = new THREE.Mesh(finGeo, hullOchreMat);
  finR.position.set(0.68, 0.02, 0.28);
  const finL = new THREE.Mesh(finGeo, hullOchreMat);
  finL.scale.x = -1;
  finL.position.set(-0.68, 0.02, 0.28);
  root.add(finR, finL);

  // Benthic tubular crash skids (TubeGeometry)
  const skidCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, -0.58, -1.12),
    new THREE.Vector3(-0.84, -0.88, -0.55),
    new THREE.Vector3(-0.84, -0.88, 0.78),
    new THREE.Vector3(-0.62, -0.42, 1.15),
  ]);
  const skidCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.78, -0.58, -1.12),
    new THREE.Vector3(0.84, -0.88, -0.55),
    new THREE.Vector3(0.84, -0.88, 0.78),
    new THREE.Vector3(0.62, -0.42, 1.15),
  ]);
  const skidGeoL = new THREE.TubeGeometry(skidCurveL, 18, 0.055, 8, false);
  const skidGeoR = new THREE.TubeGeometry(skidCurveR, 18, 0.055, 8, false);
  root.add(new THREE.Mesh(skidGeoL, titaniumMat), new THREE.Mesh(skidGeoR, titaniumMat));

  // Twin ducted rear thrusters with spinning propellers & cavitation glow rings
  const ductPts = [
    new THREE.Vector2(0.24, -0.32),
    new THREE.Vector2(0.31, -0.18),
    new THREE.Vector2(0.30, 0.18),
    new THREE.Vector2(0.22, 0.34),
  ];
  const ductGeo = new THREE.LatheGeometry(ductPts, 16);
  ductGeo.rotateX(Math.PI * 0.5);

  const bladeGeo = new THREE.PlaneGeometry(0.38, 0.08);
  const cavGeo = new THREE.RingGeometry(0.11, 0.21, 16);
  const cavMat = new THREE.MeshBasicMaterial({
    color: 0x52f2ff,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const props = [];
  for (const side of [-1, 1]) {
    const pod = new THREE.Group();
    pod.position.set(side * 0.92, -0.05, 0.96);
    pod.add(new THREE.Mesh(ductGeo, titaniumMat));

    const hub = new THREE.Group();
    const b1 = new THREE.Mesh(bladeGeo, hullOchreMat);
    const b2 = new THREE.Mesh(bladeGeo, hullOchreMat);
    b2.rotation.z = Math.PI * 0.5;
    hub.add(b1, b2);
    pod.add(hub);

    const cav = new THREE.Mesh(cavGeo, cavMat);
    cav.position.z = 0.35;
    pod.add(cav);

    root.add(pod);
    props.push({ hub, cav });
  }

  // Twin bow floodlight housings + navigation lights
  const lampGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.24, 12);
  lampGeo.rotateX(Math.PI * 0.5);
  const lensGeo = new THREE.CircleGeometry(0.10, 12);
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff5d8 });

  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(lampGeo, titaniumMat);
    h.position.set(side * 0.92, -0.34, -0.58);
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(side * 0.92, -0.34, -0.71);
    lens.rotation.y = Math.PI;
    root.add(h, lens);
  }

  const navGeo = new THREE.SphereGeometry(0.065, 8, 8);
  const navL = new THREE.Mesh(navGeo, navRedMat);
  navL.position.set(-1.35, 0.08, 0.25);
  const navR = new THREE.Mesh(navGeo, navGreenMat);
  navR.position.set(1.35, 0.08, 0.25);
  root.add(navL, navR);

  return {
    root,
    setVisible(vis) {
      root.visible = vis;
    },
    update(dt, pos, quat, speedNorm, floodIntensity) {
      root.position.copy(pos);
      root.quaternion.copy(quat);
      const spin = (3.5 + speedNorm * 18.0) * dt;
      for (let i = 0; i < props.length; i++) {
        props[i].hub.rotation.z += spin * (i === 0 ? 1 : -1);
        const s = 0.7 + speedNorm * 0.55;
        props[i].cav.scale.setScalar(s);
      }
      cavMat.opacity = 0.16 + speedNorm * 0.58;
      lensMat.color.setRGB(
        0.2 + floodIntensity * 1.4,
        0.22 + floodIntensity * 1.32,
        0.24 + floodIntensity * 1.1
      );
    },
    dispose() {
      scene.remove(root);
      hullGeo.dispose();
      domeGeo.dispose();
      innerCoreGeo.dispose();
      shroudGeo.dispose();
      vFinGeo.dispose();
      sternBarGeo.dispose();
      finGeo.dispose();
      skidGeoL.dispose();
      skidGeoR.dispose();
      ductGeo.dispose();
      bladeGeo.dispose();
      cavGeo.dispose();
      lampGeo.dispose();
      lensGeo.dispose();
      navGeo.dispose();
      hullOchreMat.dispose();
      titaniumMat.dispose();
      domeGlassMat.dispose();
      glowCyanMat.dispose();
      navRedMat.dispose();
      navGreenMat.dispose();
      cavMat.dispose();
      lensMat.dispose();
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

  // Downward translucent docking guide beam
  const beamGeo = new THREE.CylinderGeometry(2.1, 4.2, 11.0, 24, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x35e8c8,
    transparent: true,
    opacity: 0.07,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = -6.5;
  group.add(beam);

  return {
    group,
    update(elapsed, extractionReady) {
      group.position.y = EXTRACTION_BELL_POS.y + Math.sin(elapsed * 0.85) * 0.35;
      group.rotation.y = Math.sin(elapsed * 0.28) * 0.12;
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * (extractionReady ? 5.2 : 1.6));
      if (extractionReady) {
        dockRingMat.color.setRGB(0.32 * pulse, 2.0 * pulse, 1.35 * pulse);
        dockRingMat.opacity = 0.95;
        dockRing.scale.setScalar(1.0 + 0.12 * Math.sin(elapsed * 4.0));
        beamMat.color.setHex(0x3affb0);
        beamMat.opacity = 0.14 + 0.08 * pulse;
      } else {
        dockRingMat.color.setRGB(0.25, 0.82, 0.95);
        dockRingMat.opacity = 0.35;
        dockRing.scale.setScalar(1.0);
        beamMat.color.setHex(0x28b8cc);
        beamMat.opacity = 0.045;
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
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPos);
  float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.4);

  // Dark obsidian abyssal flesh with eerie bioluminescent nerve pulses running along length
  vec3 baseCol = vec3(0.018, 0.024, 0.032);
  float pulse = pow(0.5 + 0.5 * sin(vUv.x * 24.0 - uTime * (4.0 + uAlert * 5.0) + uPhase), 5.0);
  float nodeBand = smoothstep(0.45, 0.92, pulse) * (1.0 - vUv.x * 0.35);

  vec3 calmGlow = vec3(0.10, 0.82, 0.98);
  vec3 huntGlow = vec3(1.85, 0.32, 0.14);
  vec3 glowCol = mix(calmGlow, huntGlow, uAlert);

  vec3 col = baseCol + glowCol * (rim * (0.45 + uAlert * 0.85) + nodeBand * (0.35 + uAlert * 0.95));
  gl_FragColor = vec4(col, 1.0);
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
