// SOLSTICE VAULT — Blender 4.5 FPV Cinewhoop Micro-Drone Mesh, Translucent Iridescent Glass Ghost,
// Dual-Mode 6-DOF Flight Physics (Arcade Auto-Level <-> Pro Acro), Surface-Skim Boost & Slide Collision.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued } from '../engine/afterlight/net-queue.js';
import { CIRCUIT_GATES, applyGISHProbeHook } from './temple.js';

export const START_POS = new THREE.Vector3(0.0, 0.44, 42.5);
export const GHOST_STORAGE_KEY = 'solstice_vault_best_ghost_v1';

const DRONE_GLB_URL = './assets/classics-v2/models/fpv_cinewhoop_drone.glb';
const DRONE_VISUAL_SCALE = 2.55; // 0.322m native -> ~0.82m hero chase-cam silhouette inside 0.58m flight radius

let cachedDroneGltfPromise = null;
function loadCinewhoopGLTF() {
  if (!cachedDroneGltfPromise) {
    const loader = new GLTFLoader();
    cachedDroneGltfPromise = loadGLBQueued(loader, DRONE_GLB_URL);
  }
  return cachedDroneGltfPromise;
}

// ============================================================================
// Blender 4.5 FPV Cinewhoop Micro-Drone Mesh + Translucent Iridescent Glass Ghost
// ============================================================================
function createCarbonWeaveTexture(size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tx = (x >> 2) & 3;
      const ty = (y >> 2) & 3;
      const diag = (tx + ty) & 3;
      const isWarp = diag < 2;
      const sub = isWarp ? ((x & 3) / 3.0) : ((y & 3) / 3.0);
      const sheen = 0.72 + Math.sin(sub * Math.PI) * 0.28;
      const v = Math.round((isWarp ? 34 : 22) * sheen);
      const o = (y * size + x) * 4;
      data[o + 0] = v;
      data[o + 1] = v + 2;
      data[o + 2] = v + 5;
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

let sharedCarbonTex = null;
function getCarbonWeaveTexture() {
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonWeaveTexture(128);
  return sharedCarbonTex;
}

function createGhostIridescentMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        // Smooth proximity dissolve so neck-and-neck FPV flight never blinds the camera lens
        float camDist = length(cameraPosition - vWorldPos);
        float distFade = smoothstep(2.2, 5.4, camDist);
        float vis = uOpacity * distFade;
        if (vis <= 0.004) discard;

        float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.1);
        float shift = sin(ndv * 5.0 + uTime * 2.2 + vWorldPos.y * 0.6) * 0.5 + 0.5;
        vec3 colA = vec3(0.38, 0.88, 0.96);
        vec3 colB = vec3(0.95, 0.74, 0.42);
        vec3 colC = vec3(0.58, 0.52, 0.94);
        vec3 irid = mix(mix(colA, colB, shift), colC, fresnel * 0.45);
        float alpha = clamp(0.14 + fresnel * 0.54, 0.0, 0.66) * vis;
        gl_FragColor = vec4(irid * (0.68 + fresnel * 0.62), alpha);
      }
    `
  });
}

export function createMicroDroneMesh(isGhost = false, temple = null) {
  const group = new THREE.Group();
  const rotors = []; // { node, dir }
  const propBlurMats = [];

  const ghostMat = isGhost ? createGhostIridescentMaterial() : null;
  const carbonMat = isGhost
    ? ghostMat
    : new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: getCarbonWeaveTexture(),
        roughness: 0.34,
        metalness: 0.46
      });
  const ductMat = isGhost
    ? ghostMat
    : new THREE.MeshStandardMaterial({
        color: 0x26282e,
        roughness: 0.58,
        metalness: 0.18
      });
  const goldAnodizedMat = isGhost
    ? ghostMat
    : new THREE.MeshStandardMaterial({
        color: 0xdca854,
        roughness: 0.22,
        metalness: 0.94
      });
  const propMat = isGhost
    ? ghostMat
    : new THREE.MeshStandardMaterial({
        color: 0x2b3038,
        roughness: 0.26,
        metalness: 0.42
      });
  const lensMat = isGhost
    ? ghostMat
    : new THREE.MeshStandardMaterial({
        color: 0x091a28,
        roughness: 0.05,
        metalness: 0.95,
        emissive: new THREE.Color(0x091f34),
        emissiveIntensity: 0.35
      });
  const rearLedMat = isGhost
    ? ghostMat
    : new THREE.MeshStandardMaterial({
        color: 0xffd175,
        emissive: new THREE.Color(0xffc663),
        emissiveIntensity: 2.2,
        roughness: 0.2,
        metalness: 0.1
      });

  // Dynamically light the micro-drone with live pre-baked C++ 3D L1 SH volumetric probes!
  if (!isGhost && temple && temple.giUniforms) {
    const opts = { clipReflection: true, clipUniform: temple.sharedUniforms.uClipReflection, giScale: 1.38 };
    applyGISHProbeHook(carbonMat, temple.giUniforms, opts);
    applyGISHProbeHook(ductMat, temple.giUniforms, opts);
    applyGISHProbeHook(goldAnodizedMat, temple.giUniforms, opts);
    applyGISHProbeHook(propMat, temple.giUniforms, opts);
    applyGISHProbeHook(lensMat, temple.giUniforms, opts);
  }

  const matBySlot = {
    drone_carbon: carbonMat,
    drone_gold_anodized: goldAnodizedMat,
    drone_duct_matte: ductMat,
    drone_prop: propMat,
    drone_lens: lensMat,
    drone_led: rearLedMat
  };

  // Load museum-grade Blender 4.5 FPV Cinewhoop Drone (forward -Z matches drone.js!)
  const readyPromise = loadCinewhoopGLTF()
    .then((gltf) => {
      const model = gltf.scene.clone(true);
      model.scale.setScalar(DRONE_VISUAL_SCALE);
      // Center vertically around drone physics pivot (native Y spans 0..0.108m)
      model.position.set(0, -0.048 * DRONE_VISUAL_SCALE, 0);

      model.traverse((obj) => {
        if (obj.isMesh) {
          const origName = obj.material?.name || '';
          obj.material = isGhost ? ghostMat : (matBySlot[origName] || carbonMat);
          obj.castShadow = !isGhost;
          obj.receiveShadow = !isGhost;
        }
      });

      // Bind the 4 exact motor-centered Blender propeller nodes with realistic CW/CCW torque directions
      const propSpecs = [
        { name: 'Prop_FL', dir:  1 },
        { name: 'Prop_FR', dir: -1 },
        { name: 'Prop_RL', dir: -1 },
        { name: 'Prop_RR', dir:  1 }
      ];
      const blurGeo = new THREE.RingGeometry(0.011, 0.058, 24);
      blurGeo.rotateX(-Math.PI * 0.5);

      for (const spec of propSpecs) {
        const node = model.getObjectByName(spec.name);
        if (node) {
          rotors.push({ node, dir: spec.dir });
          if (!isGhost) {
            const blurMat = new THREE.MeshBasicMaterial({
              color: 0xf6d38b,
              transparent: true,
              opacity: 0.16,
              side: THREE.DoubleSide,
              depthWrite: false
            });
            const blurDisc = new THREE.Mesh(blurGeo, blurMat);
            blurDisc.position.y = 0.004;
            node.add(blurDisc);
            propBlurMats.push(blurMat);
          }
        }
      }

      group.add(model);
      return model;
    })
    .catch((err) => {
      console.warn('[SolsticeVault] FPV Cinewhoop GLB load error:', err?.message || err);
      return null;
    });

  return {
    group,
    rotors,
    rearLedMat,
    ghostMat,
    readyPromise,
    updateVisuals(dt, throttle, elapsedTime, isSkimming, speed = 0) {
      const spinRate = 34.0 + throttle * 56.0 + Math.min(speed, 42.0) * 0.85;
      for (let i = 0; i < rotors.length; i++) {
        const r = rotors[i];
        r.node.rotation.y += r.dir * spinRate * dt;
      }
      const targetBlur = THREE.MathUtils.clamp(0.08 + throttle * 0.22 + Math.min(speed, 35) * 0.004, 0.08, 0.34);
      for (let i = 0; i < propBlurMats.length; i++) {
        propBlurMats[i].opacity = targetBlur;
      }
      if (ghostMat) {
        ghostMat.uniforms.uTime.value = elapsedTime;
      } else if (rearLedMat) {
        const hex = isSkimming ? 0x69f5e6 : 0xffc864;
        rearLedMat.color.setHex(hex);
        if (rearLedMat.emissive) rearLedMat.emissive.setHex(hex);
      }
    }
  };
}

// ============================================================================
// Built-In Smooth "Solstice Pacer" Ghost Trajectory (Replaced by Player Best)
// ============================================================================
function buildDefaultPacerGhost() {
  const controlPts = [
    new THREE.Vector3(0.0, 0.9, 42.5),
    new THREE.Vector3(0.0, 1.9, 26.0),   // Gate 1
    new THREE.Vector3(0.0, 2.7, 0.0),    // Gate 2 (threads open bronze Meridian Archway!)
    new THREE.Vector3(4.6, 2.1, -16.0),  // Graceful low-skim bank around the Celestial Armillary Island Dais!
    new THREE.Vector3(0.0, 1.15, -34.0), // Gate 3 (low water skim!)
    new THREE.Vector3(0.0, 4.3, -62.0),  // Gate 4
    new THREE.Vector3(-9.5, 4.4, -71.0), // North Apse bank
    new THREE.Vector3(-17.8, 3.6, -42.0),// Gate 5
    new THREE.Vector3(-17.8, 2.7, 0.0),  // Gate 6
    new THREE.Vector3(-17.8, 3.4, 38.0),
    new THREE.Vector3(-8.0, 4.8, 56.0),  // Gate 7
    new THREE.Vector3(8.0, 4.2, 68.0),   // South Apse sweep
    new THREE.Vector3(17.8, 3.5, 28.0),  // Gate 8
    new THREE.Vector3(17.5, 6.2, -10.0), // East open bay climb
    new THREE.Vector3(8.5, 13.5, -14.0),
    new THREE.Vector3(0.0, 14.2, -4.0),  // Gate 9 Oculus Crown
    new THREE.Vector3(0.0, 7.8, 24.0),
    new THREE.Vector3(0.0, 3.2, 48.0)    // Gate 10 Finish
  ];

  const curve = new THREE.CatmullRomCurve3(controlPts, false, 'catmullrom', 0.45);
  const duration = 39.5; // ~Silver/Gold benchmark pacer
  const sampleCount = Math.floor(duration / 0.05);
  const frames = [];
  const up = new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tangent = new THREE.Vector3();
  const nextTangent = new THREE.Vector3();
  const bankUp = new THREE.Vector3();

  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    const pos = curve.getPointAt(u);
    curve.getTangentAt(u, tangent).normalize();
    curve.getTangentAt(Math.min(1, u + 0.015), nextTangent).normalize();

    // Compute natural FPV banking angle from curvature
    const turn = new THREE.Vector3().crossVectors(tangent, nextTangent).y;
    const bankAngle = THREE.MathUtils.clamp(turn * 16.0, -0.75, 0.75);
    bankUp.copy(up).applyAxisAngle(tangent, bankAngle).normalize();

    m.lookAt(pos, pos.clone().add(tangent), bankUp);
    q.setFromRotationMatrix(m);
    frames.push([
      Number((u * duration).toFixed(3)),
      Number(pos.x.toFixed(3)),
      Number(pos.y.toFixed(3)),
      Number(pos.z.toFixed(3)),
      Number(q.x.toFixed(4)),
      Number(q.y.toFixed(4)),
      Number(q.z.toFixed(4)),
      Number(q.w.toFixed(4))
    ]);
  }

  return { time: duration, isPacer: true, frames };
}

export function loadBestGhost() {
  try {
    const raw = window.localStorage.getItem(GHOST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.frames) && parsed.frames.length > 10 && typeof parsed.time === 'number') {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return buildDefaultPacerGhost();
}

export function saveBestGhost(lapTime, frames) {
  const payload = {
    time: Number(lapTime.toFixed(3)),
    isPacer: false,
    frames
  };
  try {
    window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota issues
  }
  return payload;
}

// ============================================================================
// 6-DOF Drone Physics Controller (Arcade Auto-Level <-> Pro Acro)
// ============================================================================
export function createDroneController(colliders) {
  const position = START_POS.clone();
  const velocity = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();

  // Arcade orientation state
  let yaw = 0.0;
  let pitch = 0.0;
  let visualRoll = 0.0;
  let visualPitch = 0.0;

  // Mode & telemetry state
  let mode = 'arcade'; // 'arcade' | 'acro'
  let skimBoostEnergy = 0.55; // 0..1
  let isSkimming = false;
  let skimFactor = 0.0;
  let isBoosting = false;
  let throttleLevel = 0.28;
  let angularStress = 0.0;

  // Input state
  const keys = new Set();
  let mouseDeltaX = 0;
  let mouseDeltaY = 0;

  // Pre-allocated scratch math objects
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _accel = new THREE.Vector3();
  const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _dq = new THREE.Quaternion();
  const _axisX = new THREE.Vector3(1, 0, 0);
  const _axisY = new THREE.Vector3(0, 1, 0);
  const _axisZ = new THREE.Vector3(0, 0, 1);

  const DRONE_RADIUS = 0.58;

  function reset() {
    position.copy(START_POS);
    velocity.set(0, 0, 0);
    yaw = 0.0;
    pitch = 0.04;
    visualRoll = 0.0;
    visualPitch = 0.0;
    quaternion.identity();
    skimBoostEnergy = 0.55;
    isSkimming = false;
    skimFactor = 0.0;
    isBoosting = false;
    throttleLevel = 0.25;
    angularStress = 0.0;
    mouseDeltaX = 0;
    mouseDeltaY = 0;
  }

  function setMode(nextMode) {
    if (nextMode === mode) return mode;
    mode = nextMode;
    if (mode === 'arcade') {
      // Recover clean yaw/pitch from current quaternion so switching mid-flight never snaps wildly
      _euler.setFromQuaternion(quaternion, 'YXZ');
      yaw = _euler.y;
      pitch = THREE.MathUtils.clamp(_euler.x, -1.05, 1.05);
      visualRoll = 0;
      visualPitch = 0;
    }
    return mode;
  }

  function toggleMode() {
    return setMode(mode === 'arcade' ? 'acro' : 'arcade');
  }

  function addMouseDelta(dx, dy) {
    mouseDeltaX += dx;
    mouseDeltaY += dy;
  }

  // Smooth sphere-vs-cylinder & sphere-vs-AABB slide collision
  function resolveCollisions() {
    let maxImpact = 0.0;

    // 1. Water mirror floor & sanctuary roof bounds
    if (position.y < 0.24) {
      position.y = 0.24;
      if (velocity.y < 0) {
        maxImpact = Math.max(maxImpact, -velocity.y * 0.12);
        velocity.y = Math.max(0, -velocity.y * 0.15);
      }
    }

    // Roof ceiling limit (allow soaring slightly higher inside skylight oculus holes!)
    const inCentralOculus = position.x * position.x + position.z * position.z < 6.4 * 6.4;
    const inNorthOculus = position.x * position.x + (position.z + 34) * (position.z + 34) < 4.4 * 4.4;
    const inSouthOculus = position.x * position.x + (position.z - 34) * (position.z - 34) < 4.4 * 4.4;
    const insideSanctumRoof = Math.abs(position.x) < 23.0 && Math.abs(position.z) < 64.0;
    const maxY = insideSanctumRoof && !inCentralOculus && !inNorthOculus && !inSouthOculus ? 20.4 : 30.0;
    if (position.y > maxY) {
      position.y = maxY;
      if (velocity.y > 0) {
        maxImpact = Math.max(maxImpact, velocity.y * 0.08);
        velocity.y = 0;
      }
    }

    // Outer open apse arena perimeter
    if (position.x < -34) { position.x = -34; if (velocity.x < 0) velocity.x *= -0.2; }
    if (position.x > 34)  { position.x = 34;  if (velocity.x > 0) velocity.x *= -0.2; }
    if (position.z < -86) { position.z = -86; if (velocity.z < 0) velocity.z *= -0.2; }
    if (position.z > 86)  { position.z = 86;  if (velocity.z > 0) velocity.z *= -0.2; }

    // 2. Fluted Pier & Obelisk Cylinders
    for (let i = 0; i < colliders.cylinders.length; i++) {
      const c = colliders.cylinders[i];
      if (position.y + DRONE_RADIUS < c.yMin || position.y - DRONE_RADIUS > c.yMax) continue;
      const dx = position.x - c.x;
      const dz = position.z - c.z;
      const minDist = c.r + DRONE_RADIUS;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const push = minDist - dist;
        position.x += nx * push;
        position.z += nz * push;

        const vn = velocity.x * nx + velocity.z * nz;
        if (vn < 0) {
          maxImpact = Math.max(maxImpact, -vn * 0.09);
          // Slide cleanly along pillar tangent with gentle momentum scrub
          velocity.x -= nx * vn * 1.18;
          velocity.z -= nz * vn * 1.18;
          velocity.multiplyScalar(0.88);
        }
      }
    }

    // 3. Monolith, Architrave, Crypt Deck & Portal AABB Colliders
    for (let i = 0; i < colliders.boxes.length; i++) {
      const b = colliders.boxes[i];
      const cx = Math.max(b.minX, Math.min(position.x, b.maxX));
      const cy = Math.max(b.minY, Math.min(position.y, b.maxY));
      const cz = Math.max(b.minZ, Math.min(position.z, b.maxZ));

      const dx = position.x - cx;
      const dy = position.y - cy;
      const dz = position.z - cz;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq < DRONE_RADIUS * DRONE_RADIUS) {
        let nx = 0, ny = 0, nz = 0, push = 0;
        if (distSq > 1e-7) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          ny = dy / dist;
          nz = dz / dist;
          push = DRONE_RADIUS - dist;
        } else {
          // Center embedded inside box: push out along shallowest axis
          const ox1 = position.x - b.minX;
          const ox2 = b.maxX - position.x;
          const oy1 = position.y - b.minY;
          const oy2 = b.maxY - position.y;
          const oz1 = position.z - b.minZ;
          const oz2 = b.maxZ - position.z;
          const m = Math.min(ox1, ox2, oy1, oy2, oz1, oz2);
          if (m === ox1) { nx = -1; push = ox1 + DRONE_RADIUS; }
          else if (m === ox2) { nx = 1; push = ox2 + DRONE_RADIUS; }
          else if (m === oy1) { ny = -1; push = oy1 + DRONE_RADIUS; }
          else if (m === oy2) { ny = 1; push = oy2 + DRONE_RADIUS; }
          else if (m === oz1) { nz = -1; push = oz1 + DRONE_RADIUS; }
          else { nz = 1; push = oz2 + DRONE_RADIUS; }
        }

        position.x += nx * push;
        position.y += ny * push;
        position.z += nz * push;

        const vn = velocity.x * nx + velocity.y * ny + velocity.z * nz;
        if (vn < 0) {
          maxImpact = Math.max(maxImpact, -vn * 0.09);
          velocity.x -= nx * vn * 1.15;
          velocity.y -= ny * vn * 1.15;
          velocity.z -= nz * vn * 1.15;
          velocity.multiplyScalar(0.88);
        }
      }
    }

    return Math.min(1.0, maxImpact);
  }

  function step(dt, isActiveFlight, elapsedTime) {
    // Idle 40cm low-hover over glassy sunlit water before launch
    if (!isActiveFlight) {
      position.set(
        START_POS.x + Math.sin(elapsedTime * 1.15) * 0.08,
        START_POS.y + Math.sin(elapsedTime * 2.3) * 0.045,
        START_POS.z
      );
      velocity.set(0, 0, 0);
      _euler.set(0.035 + Math.sin(elapsedTime * 1.5) * 0.012, Math.sin(elapsedTime * 0.65) * 0.025, Math.cos(elapsedTime * 1.3) * 0.018, 'YXZ');
      quaternion.setFromEuler(_euler);
      throttleLevel = 0.34;
      isSkimming = true;
      skimFactor = 0.62;
      isBoosting = false;
      mouseDeltaX = 0;
      mouseDeltaY = 0;
      return { impact: 0, speed: 0 };
    }

    const forwardIn = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const strafeIn = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const vertIn =
      (keys.has('Space') || keys.has('KeyE') ? 1 : 0) -
      (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyQ') ? 1 : 0);
    const arrowYaw = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
    const arrowPitch = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    const boostPressed = keys.has('ShiftLeft') || keys.has('ShiftRight');

    // Surface-Skim detection (< 1.4m above glassy water)
    const speedHoriz = Math.hypot(velocity.x, velocity.z);
    isSkimming = position.y < 1.42 && speedHoriz > 3.5;
    const rawSkim = position.y < 1.42
      ? THREE.MathUtils.clamp((1.42 - position.y) / 1.05, 0, 1) * THREE.MathUtils.clamp(speedHoriz / 10.0, 0, 1)
      : 0;
    skimFactor += (rawSkim - skimFactor) * Math.min(1, dt * 8.0);

    // Charge Surface-Skim Boost energy rapidly while skimming, trickle-recharge slowly otherwise
    if (isSkimming) {
      skimBoostEnergy = Math.min(1.0, skimBoostEnergy + dt * (0.34 + skimFactor * 0.38));
    } else {
      skimBoostEnergy = Math.min(1.0, skimBoostEnergy + dt * 0.045);
    }

    isBoosting = boostPressed && skimBoostEnergy > 0.04;
    if (isBoosting) {
      skimBoostEnergy = Math.max(0.0, skimBoostEnergy - dt * 0.36);
    }

    // Consume accumulated mouse deltas smoothly
    const mdx = THREE.MathUtils.clamp(mouseDeltaX, -140, 140);
    const mdy = THREE.MathUtils.clamp(mouseDeltaY, -140, 140);
    mouseDeltaX = 0;
    mouseDeltaY = 0;

    if (mode === 'arcade') {
      // --- ARCADE AUTO-LEVEL MODE (Zero learning curve, crisp responsive banking) ---
      yaw -= mdx * 0.0024;
      yaw += arrowYaw * 2.1 * dt;
      pitch = THREE.MathUtils.clamp(pitch - mdy * 0.0021 + arrowPitch * 1.65 * dt, -1.05, 1.05);

      const targetVisualRoll = THREE.MathUtils.clamp(-strafeIn * 0.36 - mdx * 0.011 - arrowYaw * 0.22, -0.58, 0.58);
      const targetVisualPitch = THREE.MathUtils.clamp(-forwardIn * 0.22 - (isBoosting ? 0.14 : 0), -0.40, 0.28);
      visualRoll += (targetVisualRoll - visualRoll) * Math.min(1, dt * 10.0);
      visualPitch += (targetVisualPitch - visualPitch) * Math.min(1, dt * 9.0);

      // Build heading basis from yaw + pitch
      _euler.set(pitch, yaw, 0, 'YXZ');
      quaternion.setFromEuler(_euler);

      _fwd.set(0, 0, -1).applyQuaternion(quaternion);
      _right.set(1, 0, 0).applyQuaternion(quaternion);
      _up.set(0, 1, 0);

      // Apply visual roll + slight forward pitch bank onto drone quaternion
      _euler.set(pitch + visualPitch * 0.5, yaw, visualRoll, 'YXZ');
      quaternion.setFromEuler(_euler);

      const skimSpeedMul = 1.0 + skimFactor * 0.28;
      const boostMul = isBoosting ? 1.48 : 1.0;
      const thrustPower = 44.0 * skimSpeedMul * boostMul;

      _accel.set(0, 0, 0);
      _accel.addScaledVector(_fwd, forwardIn * thrustPower);
      _accel.addScaledVector(_right, strafeIn * 30.0 * skimSpeedMul);
      _accel.addScaledVector(_up, vertIn * 28.0);

      // Gentle boost forward assist even if just holding Shift + W
      if (isBoosting && forwardIn >= 0) {
        _accel.addScaledVector(_fwd, 18.0);
      }

      velocity.addScaledVector(_accel, dt);
      // Responsive aerodynamic drag (crisp cornering without floaty slide)
      const drag = Math.exp(-1.72 * dt);
      velocity.multiplyScalar(drag);

      // Soft speed cap (higher while skimming / boosting)
      const maxSpeed = (29.5 + skimFactor * 7.5) * (isBoosting ? 1.38 : 1.0);
      if (velocity.length() > maxSpeed) {
        velocity.setLength(maxSpeed);
      }

      angularStress = THREE.MathUtils.clamp(Math.abs(mdx) * 0.03 + Math.abs(mdy) * 0.03 + Math.abs(strafeIn) * 0.35, 0, 1);
      throttleLevel = THREE.MathUtils.clamp(
        0.24 + (velocity.length() / 36.0) * 0.56 + (isBoosting ? 0.25 : 0) + Math.abs(vertIn) * 0.14,
        0.18,
        1.0
      );
    } else {
      // --- PRO ACRO MODE (True 6-DOF Rate Controller: full power-loops & inverted flight!) ---
      const rollRate = -mdx * 0.0046 + (keys.has('KeyQ') ? 2.6 : 0) * dt - (keys.has('KeyE') ? 2.6 : 0) * dt;
      const pitchRate = -mdy * 0.0042 + arrowPitch * 2.8 * dt;
      const yawRate = (-strafeIn * 2.9 + arrowYaw * 2.9) * dt;

      // Apply local incremental rotations around body axes (no gimbal lock!)
      if (Math.abs(yawRate) > 1e-6) {
        _dq.setFromAxisAngle(_axisY, yawRate);
        quaternion.multiply(_dq);
      }
      if (Math.abs(pitchRate) > 1e-6) {
        _dq.setFromAxisAngle(_axisX, pitchRate);
        quaternion.multiply(_dq);
      }
      if (Math.abs(rollRate) > 1e-6) {
        _dq.setFromAxisAngle(_axisZ, rollRate);
        quaternion.multiply(_dq);
      }
      quaternion.normalize();

      // Collective throttle along drone's local +Y thrust vector (plus forward cinewhoop tilt bias)
      const collective = THREE.MathUtils.clamp(
        0.44 + forwardIn * 0.44 + (keys.has('Space') ? 0.42 : 0) + (isBoosting ? 0.34 : 0) - (keys.has('ControlLeft') ? 0.32 : 0),
        0.04,
        1.35
      );

      // Thrust vector tilted 22° forward relative to body +Y (authentic FPV racing geometry!)
      _up.set(0, 0.927, -0.375).applyQuaternion(quaternion).normalize();
      const thrustMag = collective * 36.0 * (1.0 + skimFactor * 0.24);
      _accel.copy(_up).multiplyScalar(thrustMag);
      _accel.y -= 13.8; // Crisp FPV gravity for juicy power-loops and dive pull-outs!

      velocity.addScaledVector(_accel, dt);
      velocity.multiplyScalar(Math.exp(-0.92 * dt));

      const maxAcroSpeed = 44.0 * (isBoosting ? 1.25 : 1.0);
      if (velocity.length() > maxAcroSpeed) {
        velocity.setLength(maxAcroSpeed);
      }

      angularStress = THREE.MathUtils.clamp((Math.abs(mdx) + Math.abs(mdy)) * 0.035 + Math.abs(strafeIn) * 0.4, 0, 1);
      throttleLevel = THREE.MathUtils.clamp(collective * 0.82, 0.15, 1.0);
    }

    position.addScaledVector(velocity, dt);
    const impact = resolveCollisions();

    return {
      impact,
      speed: velocity.length()
    };
  }

  return {
    position,
    velocity,
    quaternion,
    keys,
    reset,
    step,
    setMode,
    toggleMode,
    addMouseDelta,
    getMode: () => mode,
    getSkimBoostEnergy: () => skimBoostEnergy,
    isSkimming: () => isSkimming,
    getSkimFactor: () => skimFactor,
    isBoosting: () => isBoosting,
    getThrottle: () => throttleLevel,
    getAngularStress: () => angularStress
  };
}

// ============================================================================
// Ghost Lap Playback Interpolator
// ============================================================================
export function sampleGhostPose(ghostData, lapTime, outPos, outQuat) {
  if (!ghostData || !ghostData.frames || ghostData.frames.length < 2) return false;
  const frames = ghostData.frames;
  const totalT = ghostData.time || frames[frames.length - 1][0];
  const t = Math.min(Math.max(0, lapTime), totalT);

  // Binary search bracket
  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][0] <= t) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(0.0001, b[0] - a[0]);
  const alpha = THREE.MathUtils.clamp((t - a[0]) / span, 0, 1);

  outPos.set(
    THREE.MathUtils.lerp(a[1], b[1], alpha),
    THREE.MathUtils.lerp(a[2], b[2], alpha),
    THREE.MathUtils.lerp(a[3], b[3], alpha)
  );
  const qa = new THREE.Quaternion(a[4], a[5], a[6], a[7]);
  const qb = new THREE.Quaternion(b[4], b[5], b[6], b[7]);
  outQuat.copy(qa).slerp(qb, alpha);
  return true;
}

export { CIRCUIT_GATES };
