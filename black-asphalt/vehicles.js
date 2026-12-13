// BLACK ASPHALT: WRECKAGE — Sculpted Blender 4.5 '69 Fastback Muscle Interceptor & Derby Rivals
// Uses `assets/vehicles-v2/models/muscle_interceptor.glb` (18.7K tris, Y-up, base Y=0, forward -Z
// oriented cleanly to Black Asphalt's +Z forward via PI yaw pivot) with detached spinning & steering
// `Wheel_FL`/`Wheel_FR`/`Wheel_RL`/`Wheel_RR` nodes, Bullitt emerald-obsidian player clearcoat,
// 5 varied weathered AI derby liveries, gleaming chrome supercharger & side pipes, grounded contact AO,
// volumetric headlight cones, working HDR brake glow, recoiling hood flak cannons & 3D SH Probe GI.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attachSHProbeGI } from './gi-runtime.js';

let _defaultGIRuntime = null;
let _defaultV2Assets = null;
let _rivalLiveryCursor = 0;

export function setVehicleGIRuntime(giRuntime) {
  _defaultGIRuntime = giRuntime || null;
}

export function setVehicleV2Assets(v2Assets) {
  _defaultV2Assets = v2Assets || null;
}

// --- Varied Weathered Derby Muscle Liveries ---
const PLAYER_LIVERY = {
  name: 'BULLITT DARK EMERALD',
  paintHex: 0x13422d, // Iconic Bullitt highland dark emerald clearcoat that catches wet sodium & storm-sky sheen
  metalness: 0.68,
  roughness: 0.20,
  clearcoat: 0.96,
  clearcoatRoughness: 0.08,
  rimHex: 0xd6dde6,
  steelHex: 0x222730
};

const RIVAL_DERBY_LIVERIES = [
  {
    name: 'RUSTED CRIMSON',
    paintHex: 0x6b1814,
    metalness: 0.48,
    roughness: 0.36,
    clearcoat: 0.56,
    clearcoatRoughness: 0.28,
    rimHex: 0xa2a8b0,
    steelHex: 0x342924
  },
  {
    name: 'MATTE GUNMETAL',
    paintHex: 0x2f3640,
    metalness: 0.62,
    roughness: 0.44,
    clearcoat: 0.32,
    clearcoatRoughness: 0.36,
    rimHex: 0x8e959e,
    steelHex: 0x282c32
  },
  {
    name: 'BURNT OCHRE',
    paintHex: 0x874714,
    metalness: 0.42,
    roughness: 0.38,
    clearcoat: 0.50,
    clearcoatRoughness: 0.30,
    rimHex: 0xaeb3ba,
    steelHex: 0x362a22
  },
  {
    name: 'MIDNIGHT NAVY',
    paintHex: 0x132442,
    metalness: 0.68,
    roughness: 0.28,
    clearcoat: 0.76,
    clearcoatRoughness: 0.18,
    rimHex: 0xc4ccd6,
    steelHex: 0x252a34
  },
  {
    name: 'FADED YELLOW',
    paintHex: 0x947318,
    metalness: 0.34,
    roughness: 0.42,
    clearcoat: 0.44,
    clearcoatRoughness: 0.34,
    rimHex: 0x969ba2,
    steelHex: 0x322b23
  }
];

const BOSS_LIVERY = {
  name: 'SCORCHED WAR-OBSIDIAN',
  paintHex: 0x22191a,
  metalness: 0.68,
  roughness: 0.36,
  clearcoat: 0.55,
  clearcoatRoughness: 0.24,
  rimHex: 0x7d838c,
  steelHex: 0x3a2820
};

// --- Archetype Gameplay Specs (100% Physics & Combat Parity Preserved!) ---
export const VEHICLE_SPECS = {
  player: {
    name: 'WRAITH-08 INTERCEPTOR',
    length: 4.9,
    width: 2.24,
    radius: 1.95,
    mass: 1.35,
    maxHp: 120,
    topSpeed: 37.5,
    nitroSpeed: 50.0,
    accel: 34.0,
    bodyColor: 0x123224,
    trimColor: 0x252b34,
    headlightColor: new THREE.Color(1.48, 1.56, 1.72),
    beamColor: new THREE.Color(0.58, 0.70, 0.92),
    rideHeight: 0.44,
    modelScale: 1.08
  },
  scout: {
    name: 'RAZOR SCOUT',
    length: 4.3,
    width: 2.02,
    radius: 1.72,
    mass: 0.92,
    maxHp: 68,
    topSpeed: 35.5,
    nitroSpeed: 42.0,
    accel: 29.0,
    bodyColor: 0x7a441a,
    trimColor: 0x2a2d33,
    headlightColor: new THREE.Color(1.65, 1.18, 0.52),
    beamColor: new THREE.Color(0.86, 0.58, 0.22),
    rideHeight: 0.42,
    modelScale: 0.97
  },
  bruiser: {
    name: 'IRON BRUISER',
    length: 5.35,
    width: 2.48,
    radius: 2.25,
    mass: 1.85,
    maxHp: 118,
    topSpeed: 30.5,
    nitroSpeed: 37.0,
    accel: 24.0,
    bodyColor: 0x6a1c17,
    trimColor: 0x26292e,
    headlightColor: new THREE.Color(1.72, 1.02, 0.42),
    beamColor: new THREE.Color(0.90, 0.48, 0.18),
    rideHeight: 0.48,
    modelScale: 1.16
  },
  juggernaut: {
    name: 'JUGGERNAUT RIG',
    length: 8.6,
    width: 3.25,
    radius: 3.15,
    mass: 3.8,
    maxHp: 390,
    topSpeed: 29.0,
    nitroSpeed: 39.5,
    accel: 22.0,
    bodyColor: 0x262022,
    trimColor: 0x3b2c24,
    headlightColor: new THREE.Color(1.85, 1.06, 0.36),
    beamColor: new THREE.Color(0.98, 0.52, 0.16),
    rideHeight: 0.62,
    modelScale: 1.56
  }
};

// --- Geometry Helpers for Auxiliary Combat Attachments (Flak Barrels, Boss Plow, Volumetric Beams) ---
function prepGeo(geo, matrix = null) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  if (!g.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5;
      uvs[i * 2 + 1] = pos.getZ(i) * 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  geo.dispose();
  return g;
}

function m4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function extrudePlanProfile(pts, height, bevel = 0.05) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], idx) => {
    if (idx === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  });
  shape.closePath();
  const innerH = Math.max(0.04, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2
  });
  geo.translate(0, 0, -innerH * 0.5);
  geo.rotateX(Math.PI * 0.5);
  return geo;
}

let _sharedFlakBarrelGeo = null;
function getFlakBarrelGeo() {
  if (_sharedFlakBarrelGeo) return _sharedFlakBarrelGeo;
  const pts = [
    new THREE.Vector2(0.008, 0.0),
    new THREE.Vector2(0.048, 0.0),
    new THREE.Vector2(0.048, 0.26),
    new THREE.Vector2(0.036, 0.29),
    new THREE.Vector2(0.033, 0.78),
    new THREE.Vector2(0.046, 0.81),
    new THREE.Vector2(0.046, 0.92),
    new THREE.Vector2(0.024, 0.92),
    new THREE.Vector2(0.024, 0.74),
    new THREE.Vector2(0.008, 0.74)
  ];
  const barrel = new THREE.LatheGeometry(pts, 12);
  barrel.rotateX(Math.PI * 0.5); // Points forward +Z
  // Low-profile bolted receiver housing seated flush into the hood panel (zero floating gap!)
  const mount = new THREE.BoxGeometry(0.11, 0.12, 0.34);
  const merged = mergeGeometries([prepGeo(barrel), prepGeo(mount, m4(0, -0.05, 0.16))], false);
  _sharedFlakBarrelGeo = merged;
  return _sharedFlakBarrelGeo;
}

let _sharedContactShadowTex = null;
let _sharedContactShadowGeo = null;
function createContactShadowMesh(width, length) {
  if (!_sharedContactShadowTex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.92)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.68)');
    grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.24)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    _sharedContactShadowTex = new THREE.CanvasTexture(c);
    _sharedContactShadowTex.needsUpdate = true;
  }
  if (!_sharedContactShadowGeo) {
    _sharedContactShadowGeo = new THREE.PlaneGeometry(1, 1);
    _sharedContactShadowGeo.rotateX(-Math.PI / 2);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: _sharedContactShadowTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  const mesh = new THREE.Mesh(_sharedContactShadowGeo, mat);
  mesh.position.y = 0.026;
  mesh.renderOrder = 2;
  mesh.scale.set(width * 1.24, 1.0, length * 1.16);
  mesh.renderOrder = 2;
  return mesh;
}

// --- Shared Volumetric Headlight Cone Shader ---
let _sharedBeamMat = null;
function getHeadlightBeamMaterial() {
  if (_sharedBeamMat) return _sharedBeamMat;
  _sharedBeamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0.75, 0.86, 1.05) },
      uOpacity: { value: 0.09 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 V = normalize(cameraPosition - vPosW);
        float edge = pow(abs(dot(normalize(vNormalW), V)), 1.55);
        float axial = pow(vUv.y, 1.75) * smoothstep(0.0, 0.20, vUv.y);
        float a = edge * axial * uOpacity;
        gl_FragColor = vec4(uColor * a, a);
      }
    `
  });
  return _sharedBeamMat;
}

// --- Shared Automotive Trim Materials (Photorealistic Clearcoat / Chrome / Glass / Rubber / Calipers) ---
let _sharedCarMats = null;
function getSharedCarMaterials(giRuntime, v2Assets) {
  if (_sharedCarMats) return _sharedCarMats;

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf0f6,
    metalness: 0.98,
    roughness: 0.07,
    clearcoat: 0.35,
    clearcoatRoughness: 0.06,
    envMapIntensity: 2.35
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1118,
    metalness: 0.14,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 2.25
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x0e0f12,
    metalness: 0.06,
    roughness: 0.84,
    envMapIntensity: 0.42
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111316,
    metalness: 0.04,
    roughness: 0.56, // Rain-damp rubber sidewalls
    envMapIntensity: 0.65
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xd41a12,
    metalness: 0.36,
    roughness: 0.24,
    envMapIntensity: 1.15
  });

  const gunmetalBarrelMat = new THREE.MeshStandardMaterial({
    color: 0x262c34,
    metalness: 0.90,
    roughness: 0.32,
    envMapIntensity: 1.65
  });
  if (v2Assets?.textures?.glbVehicleSteel) {
    gunmetalBarrelMat.normalMap = v2Assets.textures.glbVehicleSteel.normalMap;
    gunmetalBarrelMat.normalScale = new THREE.Vector2(0.22, 0.22);
    gunmetalBarrelMat.roughnessMap = v2Assets.textures.glbVehicleSteel.roughnessMap;
  }

  if (giRuntime) {
    attachSHProbeGI(tireMat, giRuntime, {
      cacheKey: 'ba-v2-tire-sh-v1',
      giScale: 1.05,
      specBounceScale: 0.28,
      ambientKeep: 0.30,
      iblKeep: 0.68
    });
    attachSHProbeGI(gunmetalBarrelMat, giRuntime, {
      cacheKey: 'ba-v2-barrel-sh-v1',
      giScale: 1.12,
      specBounceScale: 0.44,
      ambientKeep: 0.28,
      iblKeep: 0.76
    });
  }

  _sharedCarMats = {
    chromeMat,
    glassMat,
    interiorMat,
    tireMat,
    caliperMat,
    gunmetalBarrelMat
  };
  return _sharedCarMats;
}

// --- Nitro Afterburner Flame Cone ---
function createNitroFlameMesh() {
  const geo = new THREE.ConeGeometry(0.11, 0.98, 10, 1, true);
  geo.rotateX(-Math.PI * 0.5); // Tip points backward -Z
  geo.translate(0, 0, -0.49);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.85, 0.95, 0.30),
    transparent: true,
    opacity: 0.74,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}

/**
 * Builds a sculpted Blender 4.5 `muscle_interceptor.glb` vehicle rig for any archetype
 * ('player' | 'scout' | 'bruiser' | 'juggernaut') with detached spinning/steering wheels,
 * Bullitt emerald-obsidian or varied weathered derby liveries, and full combat FX wiring.
 */
export function createArmoredVehicleMesh(type = 'player', giRuntime = null) {
  const activeGI = giRuntime || _defaultGIRuntime;
  const v2Assets = _defaultV2Assets;
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.player;
  const s = spec.modelScale || 1.08;
  const pivotY = spec.rideHeight;

  // Select authentic livery (Player = Bullitt Dark Emerald-Obsidian; Rivals = 5 Weathered Derby Muscle Liveries)
  let livery;
  if (type === 'player') {
    livery = PLAYER_LIVERY;
  } else if (type === 'juggernaut') {
    livery = BOSS_LIVERY;
  } else {
    livery = RIVAL_DERBY_LIVERIES[_rivalLiveryCursor % RIVAL_DERBY_LIVERIES.length];
    _rivalLiveryCursor++;
  }

  const root = new THREE.Group();

  // Chassis suspension rig (pitches/rolls/heaves cleanly around suspension roll center `pivotY`)
  const chassisRig = new THREE.Group();
  chassisRig.rotation.order = 'YXZ';
  chassisRig.position.y = pivotY;
  root.add(chassisRig);

  // Detached wheel rig grounded at Y = 0, oriented +Z forward via PI Y rotation (matching bodyPivot!)
  const wheelRig = new THREE.Group();
  wheelRig.rotation.y = Math.PI;
  wheelRig.scale.setScalar(s);
  root.add(wheelRig);

  // Body pivot inside chassisRig: cancels pivotY so rest height = Y=0, rotates GLB -Z forward -> +Z forward
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, -pivotY, 0);
  bodyPivot.rotation.y = Math.PI;
  bodyPivot.scale.setScalar(s);
  chassisRig.add(bodyPivot);

  // Grounded elliptical Contact AO shadow directly underneath the sculpted car
  const contactShadow = createContactShadowMesh(2.04 * s, 4.86 * s);
  root.add(contactShadow);

  // --- Per-Vehicle Automotive PBR Materials (Disposed cleanly on rival respawn!) ---
  const sharedMats = getSharedCarMaterials(activeGI, v2Assets);
  const basePaintCol = new THREE.Color(livery.paintHex);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: basePaintCol.clone(),
    metalness: livery.metalness,
    roughness: livery.roughness,
    clearcoat: livery.clearcoat,
    clearcoatRoughness: livery.clearcoatRoughness,
    envMapIntensity: type === 'player' ? 2.35 : 1.75,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0
  });

  const steelRamMat = new THREE.MeshStandardMaterial({
    color: livery.steelHex,
    metalness: 0.86,
    roughness: type === 'player' ? 0.36 : 0.48,
    envMapIntensity: 1.45
  });
  if (v2Assets?.textures?.glbVehicleSteel) {
    steelRamMat.normalMap = v2Assets.textures.glbVehicleSteel.normalMap;
    steelRamMat.normalScale = new THREE.Vector2(0.28, 0.28);
    steelRamMat.roughnessMap = v2Assets.textures.glbVehicleSteel.roughnessMap;
  }

  const rimMat = new THREE.MeshStandardMaterial({
    color: livery.rimHex,
    metalness: 0.94,
    roughness: type === 'player' ? 0.14 : 0.22,
    envMapIntensity: 2.05
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff4dc,
    roughness: 0.08,
    metalness: 0.05,
    emissive: spec.headlightColor.clone(),
    emissiveIntensity: 1.0,
    toneMapped: true
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x420606,
    roughness: 0.10,
    metalness: 0.05,
    emissive: new THREE.Color(1.35, 0.06, 0.04),
    emissiveIntensity: 1.0,
    toneMapped: true
  });

  if (activeGI) {
    attachSHProbeGI(paintMat, activeGI, {
      cacheKey: 'ba-v2-paint-sh-v1',
      giScale: 1.15,
      specBounceScale: 0.42,
      ambientKeep: 0.28,
      iblKeep: 0.84 // Preserve crisp rainy night sky & sodium reflections on clearcoat!
    });
    attachSHProbeGI(steelRamMat, activeGI, {
      cacheKey: 'ba-v2-steel-sh-v1',
      giScale: 1.10,
      specBounceScale: 0.40,
      ambientKeep: 0.28,
      iblKeep: 0.74
    });
    attachSHProbeGI(rimMat, activeGI, {
      cacheKey: 'ba-v2-rim-sh-v1',
      giScale: 1.05,
      specBounceScale: 0.44,
      ambientKeep: 0.28,
      iblKeep: 0.82
    });
  }

  const localDisposableMats = [paintMat, steelRamMat, rimMat, headlightMat, taillightMat, contactShadow.material];
  const localDisposableGeos = [];

  // --- Volumetric Headlight Cones (Aligned Precisely to GLB Quad Headlamps!) ---
  const beamParts = [];
  const beamLen = type === 'juggernaut' ? 23.0 : (type === 'player' ? 18.5 : 15.0);
  const hlX = 0.62 * s;
  const hlY = 0.58 * s - pivotY;
  const hlZ = 2.24 * s;
  for (const sx of [-1, 1]) {
    const cone = new THREE.CylinderGeometry(0.18 * s, 2.2 * s, beamLen, 12, 1, true);
    cone.rotateX(-Math.PI * 0.5);
    beamParts.push(prepGeo(cone, m4(sx * hlX, hlY, hlZ + beamLen * 0.5, 0.045, sx * 0.03, 0)));
  }
  const beamMat = getHeadlightBeamMaterial().clone();
  beamMat.uniforms.uColor.value.copy(spec.beamColor);
  beamMat.uniforms.uOpacity.value = type === 'juggernaut' ? 0.12 : 0.085;
  const beamGeo = mergeGeometries(beamParts, false);
  for (const g of beamParts) g.dispose();
  localDisposableGeos.push(beamGeo);
  localDisposableMats.push(beamMat);

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.renderOrder = 5;
  chassisRig.add(beamMesh);

  // --- Player-Specific Recoiling Hood Flak Autocannons & Rear Exhaust Nitro Flames ---
  const flakBarrels = [];
  const muzzleFlashes = [];
  const nitroFlames = [];

  if (type === 'player') {
    const barrelGeo = getFlakBarrelGeo();
    const flashGeo = new THREE.ConeGeometry(0.11, 0.48, 7, 1, true);
    flashGeo.rotateX(Math.PI * 0.5);
    flashGeo.translate(0, 0, 0.24);
    const flashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.95, 1.05, 0.28),
      transparent: true,
      opacity: 0.80,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    localDisposableGeos.push(flashGeo);
    localDisposableMats.push(flashMat);

    // Seated flush onto the fastback hood shoulders flanking the chrome supercharger blower!
    const barrelY = 0.865 * s - pivotY;
    const barrelBaseZ = 0.84 * s;
    for (const sx of [-1, 1]) {
      const barrel = new THREE.Mesh(barrelGeo, sharedMats.gunmetalBarrelMat);
      barrel.position.set(sx * 0.53 * s, barrelY, barrelBaseZ);
      barrel.castShadow = true;
      chassisRig.add(barrel);
      flakBarrels.push(barrel);

      const flash = new THREE.Mesh(flashGeo, flashMat);
      flash.position.set(sx * 0.53 * s, barrelY, barrelBaseZ + 0.96);
      flash.visible = false;
      chassisRig.add(flash);
      muzzleFlashes.push(flash);

      // Rear twin exhaust nitro jets aligned to rear lower valence
      const flame = createNitroFlameMesh();
      flame.position.set(sx * 0.54 * s, 0.28 * s - pivotY, -2.32 * s);
      chassisRig.add(flame);
      nitroFlames.push(flame);
      localDisposableGeos.push(flame.geometry);
      localDisposableMats.push(flame.material);
    }
  } else if (type === 'juggernaut') {
    // Wave-3 Boss War-Rig Upgrades mounted seamlessly onto the giant sculpted Muscle Interceptor!
    const bossArmorParts = [];
    // Twin hydraulic front ramming plow blades extending ahead of the bull-bar
    for (const sx of [-1, 1]) {
      bossArmorParts.push(
        prepGeo(
          extrudePlanProfile(
            [
              [sx * 0.14, 3.35],
              [sx * 1.66, 3.18],
              [sx * 1.56, 4.02],
              [sx * 0.34, 4.46]
            ],
            0.96,
            0.06
          ),
          m4(0, 0.52 - pivotY, 0)
        )
      );
      // Towering dual vertical smokestack exhaust pipes flanking the fastback roof
      const stack = new THREE.CylinderGeometry(0.14, 0.18, 2.35, 10);
      bossArmorParts.push(prepGeo(stack, m4(sx * 1.52, 1.88 - pivotY, -0.58)));

      const flame = createNitroFlameMesh();
      flame.position.set(sx * 1.52, 3.06 - pivotY, -0.58);
      flame.rotation.x = Math.PI * 0.5;
      flame.scale.set(1.25, 1.25, 1.15);
      chassisRig.add(flame);
      nitroFlames.push(flame);
      localDisposableGeos.push(flame.geometry);
      localDisposableMats.push(flame.material);
    }
    const bossArmorGeo = mergeGeometries(bossArmorParts, false);
    for (const g of bossArmorParts) g.dispose();
    localDisposableGeos.push(bossArmorGeo);
    const bossArmorMesh = new THREE.Mesh(bossArmorGeo, steelRamMat);
    bossArmorMesh.castShadow = true;
    bossArmorMesh.receiveShadow = true;
    chassisRig.add(bossArmorMesh);

    // Roof amber war-searchlight bar
    const roofBarGeo = new THREE.BoxGeometry(1.78, 0.16, 0.16);
    localDisposableGeos.push(roofBarGeo);
    const roofBar = new THREE.Mesh(roofBarGeo, headlightMat);
    roofBar.position.set(0, 1.44 * s - pivotY, 0.34 * s);
    chassisRig.add(roofBar);
  }

  // --- Mount Sculpted Blender 4.5 `muscle_interceptor.glb` (Detaching Wheel_FL..RR for Spin & Steer!) ---
  const wheelEntries = []; // { node, front, baseY }
  let disposed = false;
  let lastState = null;

  function applyGLBToVehicle(gltf) {
    if (disposed || !gltf?.scene) return;

    const modelClone = gltf.scene.clone(true);
    const foundWheels = [];

    // Rebind every GLB material slot to calibrated photorealistic PBR materials
    modelClone.traverse((obj) => {
      if (obj.name === 'Wheel_FL' || obj.name === 'Wheel_FR' || obj.name === 'Wheel_RL' || obj.name === 'Wheel_RR') {
        foundWheels.push(obj);
      }
      if (obj.isMesh) {
        const matName = obj.material?.name || '';
        obj.castShadow = matName !== 'car_glass' && matName !== 'headlight_glow' && matName !== 'taillight_glow';
        obj.receiveShadow = true;

        if (matName === 'car_paint') {
          obj.material = paintMat;
        } else if (matName === 'car_steel_ram') {
          obj.material = steelRamMat;
        } else if (matName === 'car_chrome') {
          obj.material = sharedMats.chromeMat;
        } else if (matName === 'car_glass') {
          obj.material = sharedMats.glassMat;
        } else if (matName === 'car_interior') {
          obj.material = sharedMats.interiorMat;
        } else if (matName === 'wheel_rim') {
          obj.material = rimMat;
        } else if (matName === 'tire_rubber') {
          obj.material = sharedMats.tireMat;
        } else if (matName === 'brake_caliper') {
          obj.material = sharedMats.caliperMat;
        } else if (matName === 'headlight_glow') {
          obj.material = headlightMat;
        } else if (matName === 'taillight_glow') {
          obj.material = taillightMat;
        }
      }
    });

    // Reparent the 4 wheel pivot nodes into grounded `wheelRig` so body pitches/rolls while tires stay planted on Y=0!
    for (const wNode of foundWheels) {
      const localPos = wNode.position.clone();
      if (wNode.parent) wNode.parent.remove(wNode);
      wNode.position.copy(localPos);
      wNode.rotation.order = 'YXZ';
      wheelRig.add(wNode);
      const isFront = wNode.name === 'Wheel_FL' || wNode.name === 'Wheel_FR';
      wheelEntries.push({ node: wNode, front: isFront, baseY: localPos.y });
    }

    bodyPivot.add(modelClone);

    // Apply most recent visual state immediately so wheels/damage/brakes sync on the very first frame!
    if (lastState) {
      setVisualState(lastState);
    }
  }

  if (v2Assets?.models) {
    const cached = v2Assets.models.getCached('muscle_interceptor.glb');
    if (cached) {
      applyGLBToVehicle(cached);
    } else {
      v2Assets.models.musclePromise.then(applyGLBToVehicle).catch(() => {});
    }
  }

  let damageRatio = 0;

  function setVisualState(state) {
    lastState = state;
    const {
      pitch = 0,
      roll = 0,
      heave = 0,
      spinAngle = 0,
      steerAngle = 0,
      braking = false,
      nitro = 0,
      damage = 0,
      isWrecked = false,
      barrelRecoilL = 0,
      barrelRecoilR = 0,
      muzzleFlashL = 0,
      muzzleFlashR = 0,
      hoodCamMode = false,
      timeSec = 0
    } = state;

    // Calibrated muscle-car suspension travel: crisp visible squat/dive & corner lean while keeping tires tucked cleanly in sculpted fender arches!
    chassisRig.rotation.x = pitch * 0.65;
    chassisRig.rotation.z = roll * 0.45;
    chassisRig.position.y = pivotY + heave * 0.52;

    // Spin & Steer Blender-pivoted deep-dish mag wheels (GLB local forward = -Z -> forward roll = -spinAngle, left steer = +steerAngle!)
    const wheelBounce = Math.max(-0.012, (heave * 0.10) / s);
    for (let i = 0; i < wheelEntries.length; i++) {
      const w = wheelEntries[i];
      w.node.position.y = w.baseY + wheelBounce;
      w.node.rotation.y = w.front ? steerAngle : 0;
      w.node.rotation.x = -spinAngle;
    }

    // Working calibrated HDR headlights & crimson brake taillights (crisp glow, zero hazy bloom bleed!)
    if (isWrecked) {
      taillightMat.emissive.setRGB(0.22, 0.03, 0.02);
      headlightMat.emissive.setRGB(0.14, 0.10, 0.06);
      beamMesh.visible = false;
    } else {
      const bBoost = braking ? 2.15 : 1.25;
      taillightMat.emissive.setRGB(bBoost, braking ? 0.06 : 0.03, braking ? 0.04 : 0.02);
      headlightMat.emissive.copy(spec.headlightColor);
      beamMesh.visible = true;
      beamMat.uniforms.uOpacity.value = hoodCamMode ? 0.035 : (type === 'juggernaut' ? 0.11 : 0.08);
    }

    // Nitro exhaust flames
    for (let i = 0; i < nitroFlames.length; i++) {
      const fl = nitroFlames[i];
      if (!isWrecked && nitro > 0.05) {
        fl.visible = true;
        const jitter = 0.86 + 0.28 * Math.sin(timeSec * 58.0 + i * 2.1);
        const lenScale = (0.48 + nitro * 0.68) * jitter;
        fl.scale.set(0.70 + nitro * 0.30, 0.70 + nitro * 0.30, lenScale);
        fl.material.color.setRGB(1.65 + nitro * 0.85, 0.88 + nitro * 0.45, 0.28 + nitro * 0.72);
      } else {
        fl.visible = false;
      }
    }

    // Player hood flak barrels & muzzle flashes
    if (flakBarrels.length === 2) {
      const baseZ = 0.84 * s;
      flakBarrels[0].position.z = baseZ - barrelRecoilL * 0.18;
      flakBarrels[1].position.z = baseZ - barrelRecoilR * 0.18;
      muzzleFlashes[0].visible = muzzleFlashL > 0.01;
      muzzleFlashes[1].visible = muzzleFlashR > 0.01;
      const hoodScale = hoodCamMode ? 0.54 : 1.0;
      if (muzzleFlashL > 0.01) {
        muzzleFlashes[0].scale.setScalar((0.52 + muzzleFlashL * 0.58) * hoodScale);
        muzzleFlashes[0].rotation.z = timeSec * 41.0;
      }
      if (muzzleFlashR > 0.01) {
        muzzleFlashes[1].scale.setScalar((0.52 + muzzleFlashR * 0.58) * hoodScale);
        muzzleFlashes[1].rotation.z = -timeSec * 41.0;
      }
    }

    // Subtle damage darkening, clearcoat dulling & charred-ash wrecked finish (zero solid yellow body glow!)
    damageRatio = damage;
    if (isWrecked) {
      paintMat.color.copy(basePaintCol).multiplyScalar(0.18);
      paintMat.roughness = 0.84;
      paintMat.clearcoat = 0.05;
      const firePulse = 0.65 + 0.35 * Math.sin(timeSec * 19.0 + root.position.x);
      paintMat.emissive.setRGB(0.28 * firePulse, 0.06 * firePulse, 0.01);
      paintMat.emissiveIntensity = 1.0;
    } else {
      paintMat.color.copy(basePaintCol).multiplyScalar(1.0 - damageRatio * 0.36);
      paintMat.roughness = Math.min(0.68, livery.roughness + damageRatio * 0.28);
      paintMat.clearcoat = Math.max(0.18, livery.clearcoat * (1.0 - damageRatio * 0.55));
      if (damageRatio > 0.70) {
        const sparkEm = (damageRatio - 0.70) * 0.65 * (0.6 + 0.4 * Math.sin(timeSec * 16.0));
        paintMat.emissive.setRGB(sparkEm * 0.9, sparkEm * 0.22, sparkEm * 0.03);
        paintMat.emissiveIntensity = 1.0;
      } else {
        paintMat.emissiveIntensity = 0.0;
      }
    }
  }

  function dispose() {
    disposed = true;
    for (const g of localDisposableGeos) g.dispose();
    for (const m of localDisposableMats) m.dispose();
  }

  return {
    type,
    spec,
    livery,
    root,
    chassisRig,
    beamMesh,
    setVisualState,
    dispose
  };
}
