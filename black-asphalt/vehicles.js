// BLACK ASPHALT: WRECKAGE — 100% Procedural Armored Interceptors & Boss Rig
// Zero-Blender beveled ExtrudeGeometry armored bodies, LatheGeometry deep-dish combat wheels
// & twin turbo intakes, TubeGeometry exo-rollcages, volumetric headlight cones, working HDR
// brake bars, recoiling hood flak autocannons, and visible suspension pitch/roll/heave.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

// Extrudes a 2D side-profile shape (x = car Z length, y = car Y height) across car width (X)
function extrudeSideProfile(pts, width, bevel = 0.08) {
  const shape = new THREE.Shape();
  pts.forEach(([z, y], idx) => {
    if (idx === 0) shape.moveTo(z, y);
    else shape.lineTo(z, y);
  });
  shape.closePath();

  const innerW = Math.max(0.08, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 3
  });
  // Extrude runs along +Z; rotateY(-PI/2) maps shape X->car +Z, shape Y->car +Y, extrude Z->car -X
  geo.translate(0, 0, -innerW * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  return geo;
}

// Extrudes a 2D plan-view wedge (x = car X width, y = car Z length) vertically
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

function makeTube(points, radius = 0.048, tubularSegments = 14, radialSegments = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

// --- Shared LatheGeometry Deep-Dish Armored Combat Tire ---
let _sharedWheelGeo = null;
let _sharedWheelMat = null;

function getSharedWheelAssets() {
  if (_sharedWheelGeo && _sharedWheelMat) {
    return { geo: _sharedWheelGeo, mat: _sharedWheelMat };
  }
  // Lathe profile around Y, then rotated around Z so wheel axis aligns with car X!
  const pts = [
    new THREE.Vector2(0.01, -0.22),
    new THREE.Vector2(0.16, -0.22),
    new THREE.Vector2(0.24, -0.17),
    new THREE.Vector2(0.27, -0.20),
    new THREE.Vector2(0.36, -0.20),
    new THREE.Vector2(0.42, -0.15),
    new THREE.Vector2(0.42,  0.15),
    new THREE.Vector2(0.36,  0.20),
    new THREE.Vector2(0.27,  0.20),
    new THREE.Vector2(0.23,  0.09), // Deep-dish steel rim cavity
    new THREE.Vector2(0.14,  0.09),
    new THREE.Vector2(0.12,  0.23), // Armored spiked lug hub
    new THREE.Vector2(0.01,  0.24)
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 18);
  tireGeo.rotateZ(-Math.PI * 0.5); // Axle along +X

  // Add 6 armored lug-spoke ribs inside the deep-dish rim so wheel spin is unmistakably visible!
  const parts = [prepGeo(tireGeo)];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.BoxGeometry(0.14, 0.055, 0.24);
    parts.push(prepGeo(spoke, m4(0.13, Math.sin(a) * 0.16, Math.cos(a) * 0.16, a, 0, 0)));
  }
  _sharedWheelGeo = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();

  _sharedWheelMat = new THREE.MeshStandardMaterial({
    color: 0x16191e,
    roughness: 0.42,
    metalness: 0.38,
    envMapIntensity: 1.25
  });
  return { geo: _sharedWheelGeo, mat: _sharedWheelMat };
}

// --- LatheGeometry Twin Turbo Intake & Exhaust Barrel ---
function createTurboIntakeGeo(scale = 1.0) {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.16 * scale, 0.0),
    new THREE.Vector2(0.19 * scale, 0.16 * scale),
    new THREE.Vector2(0.15 * scale, 0.34 * scale),
    new THREE.Vector2(0.19 * scale, 0.44 * scale),
    new THREE.Vector2(0.13 * scale, 0.44 * scale),
    new THREE.Vector2(0.11 * scale, 0.28 * scale),
    new THREE.Vector2(0.01, 0.28 * scale)
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.rotateX(Math.PI * 0.5); // Points forward +Z
  return geo;
}

function createFlakBarrelGeo() {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.095, 0.0),
    new THREE.Vector2(0.095, 0.36),
    new THREE.Vector2(0.068, 0.40),
    new THREE.Vector2(0.064, 1.05),
    new THREE.Vector2(0.088, 1.08), // Slotted muzzle brake
    new THREE.Vector2(0.088, 1.24),
    new THREE.Vector2(0.048, 1.24),
    new THREE.Vector2(0.048, 0.98),
    new THREE.Vector2(0.01, 0.98)
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateX(Math.PI * 0.5); // Points forward +Z
  return geo;
}

// --- Volumetric Headlight Cone Shader (Shared) ---
let _sharedBeamMat = null;
function getHeadlightBeamMaterial() {
  if (_sharedBeamMat) return _sharedBeamMat;
  _sharedBeamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0.85, 0.94, 1.15) },
      uOpacity: { value: 0.14 }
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
        float edge = pow(abs(dot(normalize(vNormalW), V)), 1.45);
        // vUv.y = 1 at lamp tip, 0 at far cone mouth
        float axial = pow(vUv.y, 1.65) * smoothstep(0.0, 0.18, vUv.y);
        float a = edge * axial * uOpacity;
        gl_FragColor = vec4(uColor * a, a);
      }
    `
  });
  return _sharedBeamMat;
}

// --- Nitro Afterburner Flame Cone ---
function createNitroFlameMesh() {
  const geo = new THREE.ConeGeometry(0.13, 1.08, 10, 1, true);
  geo.rotateX(-Math.PI * 0.5); // Tip points backward -Z
  geo.translate(0, 0, -0.54);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.2, 1.15, 0.34),
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}

// --- Archetype Specifications ---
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
    bodyColor: 0x1d242e,
    trimColor: 0x2f3640,
    headlightColor: new THREE.Color(2.1, 2.35, 2.75),
    beamColor: new THREE.Color(0.62, 0.72, 0.92),
    rideHeight: 0.44,
    wheels: [
      { x:  1.06, y: 0.42, z:  1.48, front: true,  scale: 1.04 },
      { x: -1.06, y: 0.42, z:  1.48, front: true,  scale: 1.04 },
      { x:  1.10, y: 0.45, z: -1.46, front: false, scale: 1.12 },
      { x: -1.10, y: 0.45, z: -1.46, front: false, scale: 1.12 }
    ]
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
    bodyColor: 0x4b3826,
    trimColor: 0x262a30,
    headlightColor: new THREE.Color(2.6, 1.8, 0.62),
    beamColor: new THREE.Color(0.88, 0.60, 0.22),
    rideHeight: 0.42,
    wheels: [
      { x:  0.96, y: 0.40, z:  1.34, front: true,  scale: 0.98 },
      { x: -0.96, y: 0.40, z:  1.34, front: true,  scale: 0.98 },
      { x:  1.02, y: 0.44, z: -1.30, front: false, scale: 1.08 },
      { x: -1.02, y: 0.44, z: -1.30, front: false, scale: 1.08 }
    ]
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
    bodyColor: 0x56201c,
    trimColor: 0x23262b,
    headlightColor: new THREE.Color(2.7, 1.45, 0.48),
    beamColor: new THREE.Color(0.92, 0.50, 0.18),
    rideHeight: 0.50,
    wheels: [
      { x:  1.18, y: 0.48, z:  1.62, front: true,  scale: 1.18 },
      { x: -1.18, y: 0.48, z:  1.62, front: true,  scale: 1.18 },
      { x:  1.22, y: 0.52, z: -1.58, front: false, scale: 1.26 },
      { x: -1.22, y: 0.52, z: -1.58, front: false, scale: 1.26 }
    ]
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
    bodyColor: 0x262930,
    trimColor: 0x3b3028,
    headlightColor: new THREE.Color(3.0, 1.6, 0.42),
    beamColor: new THREE.Color(1.0, 0.54, 0.16),
    rideHeight: 0.62,
    wheels: [
      { x:  1.52, y: 0.60, z:  2.75, front: true,  scale: 1.44 },
      { x: -1.52, y: 0.60, z:  2.75, front: true,  scale: 1.44 },
      { x:  1.56, y: 0.62, z: -0.75, front: false, scale: 1.50 },
      { x: -1.56, y: 0.62, z: -0.75, front: false, scale: 1.50 },
      { x:  1.56, y: 0.62, z: -2.65, front: false, scale: 1.50 },
      { x: -1.56, y: 0.62, z: -2.65, front: false, scale: 1.50 }
    ]
  }
};

/**
 * Procedurally fabricates an armored vehicle mesh rig for any archetype ('player'|'scout'|'bruiser'|'juggernaut').
 */
export function createArmoredVehicleMesh(type = 'player') {
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.player;
  const root = new THREE.Group();
  const chassisRig = new THREE.Group();
  chassisRig.rotation.order = 'YXZ';
  chassisRig.position.y = spec.rideHeight;
  root.add(chassisRig);

  const bodyParts = [];
  const trimParts = [];
  const headlightParts = [];
  const brakeParts = [];
  const beamParts = [];

  if (type === 'player') {
    // --- PLAYER: WRAITH-08 WIDEBODY MUSCLE-INTERCEPTOR ---
    // Sculpted side-profile fastback armored shell
    bodyParts.push(
      prepGeo(
        extrudeSideProfile(
          [
            [-2.32, 0.08],
            [ 2.28, 0.04],
            [ 2.40, 0.42],
            [ 1.95, 0.56],
            [ 0.65, 0.64], // Long muscular armored hood
            [ 0.08, 1.06], // Raked armored windshield visor
            [-0.86, 1.06], // Low roof
            [-1.95, 0.68], // Fastback rear deck
            [-2.38, 0.72], // Integrated ducktail lip
            [-2.42, 0.30]
          ],
          1.84,
          0.09
        )
      )
    );
    // Widebody beveled front & rear armored fender flares
    for (const sx of [-1, 1]) {
      bodyParts.push(
        prepGeo(
          extrudeSideProfile(
            [[0.78, 0.14], [2.18, 0.14], [2.02, 0.58], [0.98, 0.58]],
            0.34,
            0.05
          ),
          m4(sx * 0.94, 0, 0)
        )
      );
      bodyParts.push(
        prepGeo(
          extrudeSideProfile(
            [[-2.22, 0.16], [-0.72, 0.16], [-0.94, 0.68], [-2.10, 0.66]],
            0.40,
            0.06
          ),
          m4(sx * 0.98, 0, 0)
        )
      );
    }

    // Serrated V-wedge front ram-plow
    trimParts.push(
      prepGeo(
        extrudePlanProfile(
          [[-1.14, 2.22], [1.14, 2.22], [0.92, 2.66], [0.0, 2.86], [-0.92, 2.66]],
          0.42,
          0.04
        ),
        m4(0, 0.24, 0)
      )
    );
    // Twin LatheGeometry supercharger intakes emerging from hood power dome
    trimParts.push(prepGeo(createTurboIntakeGeo(1.02), m4( 0.28, 0.76, 1.02)));
    trimParts.push(prepGeo(createTurboIntakeGeo(1.02), m4(-0.28, 0.76, 1.02)));

    // Armored windshield visor slats & rear louvers (proud of beveled fastback)
    trimParts.push(prepGeo(new THREE.BoxGeometry(1.48, 0.08, 0.55), m4(0, 0.94, 0.40, 0.58, 0, 0)));
    for (let i = 0; i < 4; i++) {
      trimParts.push(
        prepGeo(new THREE.BoxGeometry(1.42, 0.055, 0.24), m4(0, 1.07 - i * 0.092, -1.04 - i * 0.25, -0.34, 0, 0))
      );
    }
    // External TubeGeometry exo-rollcage wrapping roof & rear fenders
    for (const sx of [-1, 1]) {
      trimParts.push(
        prepGeo(
          makeTube(
            [
              [sx * 0.96, 0.56,  0.65],
              [sx * 0.86, 1.18,  0.04],
              [sx * 0.86, 1.18, -0.92],
              [sx * 1.02, 0.78, -2.06]
            ],
            0.052
          )
        )
      );
      // Twin angled rear exhaust cannons
      trimParts.push(prepGeo(createTurboIntakeGeo(0.76), m4(sx * 0.62, 0.22, -2.36, 0, Math.PI, 0)));
    }
    // Roof crossbar
    trimParts.push(prepGeo(makeTube([[-0.86, 1.18, -0.45], [0.86, 1.18, -0.45]], 0.048, 6, 6)));

    // Twin Xenon Headlights + Iconic Full-Width Twin Crimson LED Taillight Bar (flush outside bevel)
    headlightParts.push(prepGeo(new THREE.BoxGeometry(0.48, 0.14, 0.08), m4( 0.64, 0.44, 2.50)));
    headlightParts.push(prepGeo(new THREE.BoxGeometry(0.48, 0.14, 0.08), m4(-0.64, 0.44, 2.50)));
    brakeParts.push(prepGeo(new THREE.BoxGeometry(1.92, 0.12, 0.09), m4(0, 0.58, -2.52)));
    brakeParts.push(prepGeo(new THREE.BoxGeometry(1.72, 0.055, 0.09), m4(0, 0.43, -2.52)));

    // Twin Volumetric Headlight Cones slicing forward through the rain
    for (const sx of [-1, 1]) {
      const cone = new THREE.CylinderGeometry(0.22, 2.65, 19.5, 12, 1, true);
      cone.rotateX(-Math.PI * 0.5);
      beamParts.push(prepGeo(cone, m4(sx * 0.68, 0.42, 12.1, 0.05, sx * 0.04, 0)));
    }
  } else if (type === 'scout') {
    // --- RIVAL 1: RAZOR SCOUT (AGILE CYBER-WEDGE FLANKER) ---
    bodyParts.push(
      prepGeo(
        extrudeSideProfile(
          [
            [-2.05, 0.12],
            [ 2.15, 0.06],
            [ 2.24, 0.34],
            [ 1.35, 0.56],
            [ 0.18, 0.96],
            [-0.78, 0.94],
            [-1.72, 0.64],
            [-2.10, 0.54]
          ],
          1.56,
          0.08
        )
      )
    );
    // Front razor splitter + high rear aero combat wing
    trimParts.push(
      prepGeo(
        extrudePlanProfile(
          [[-1.02, 1.92], [1.02, 1.92], [0.76, 2.38], [0.0, 2.52], [-0.76, 2.38]],
          0.26,
          0.03
        ),
        m4(0, 0.18, 0)
      )
    );
    trimParts.push(prepGeo(new THREE.BoxGeometry(1.96, 0.09, 0.44), m4(0, 1.18, -1.86, -0.14, 0, 0)));
    for (const sx of [-1, 1]) {
      trimParts.push(prepGeo(new THREE.BoxGeometry(0.08, 0.62, 0.32), m4(sx * 0.64, 0.86, -1.82)));
      trimParts.push(
        prepGeo(
          makeTube(
            [
              [sx * 0.84, 0.42,  1.25],
              [sx * 0.64, 1.04,  0.15],
              [sx * 0.64, 1.02, -0.88],
              [sx * 0.88, 0.64, -1.92]
            ],
            0.048
          )
        )
      );
    }
    headlightParts.push(prepGeo(new THREE.BoxGeometry(0.42, 0.14, 0.08), m4( 0.56, 0.38, 2.34)));
    headlightParts.push(prepGeo(new THREE.BoxGeometry(0.42, 0.14, 0.08), m4(-0.56, 0.38, 2.34)));
    brakeParts.push(prepGeo(new THREE.BoxGeometry(0.58, 0.16, 0.09), m4( 0.50, 0.50, -2.20)));
    brakeParts.push(prepGeo(new THREE.BoxGeometry(0.58, 0.16, 0.09), m4(-0.50, 0.50, -2.20)));
    for (const sx of [-1, 1]) {
      const cone = new THREE.CylinderGeometry(0.18, 2.1, 15.0, 10, 1, true);
      cone.rotateX(-Math.PI * 0.5);
      beamParts.push(prepGeo(cone, m4(sx * 0.56, 0.38, 9.7, 0.05, 0, 0)));
    }
  } else if (type === 'bruiser') {
    // --- RIVAL 2: IRON BRUISER (HEAVY ARMORED RAMMING TRUCK) ---
    bodyParts.push(
      prepGeo(
        extrudeSideProfile(
          [
            [-2.52, 0.14],
            [ 2.48, 0.10],
            [ 2.58, 0.78],
            [ 1.12, 0.88],
            [ 0.72, 1.46], // Tall armored truck cab
            [-0.65, 1.46],
            [-0.86, 0.86], // Recessed rear combat flatbed
            [-2.54, 0.86]
          ],
          2.12,
          0.10
        )
      )
    );
    // Heavy spiked bull-plow bumper
    trimParts.push(
      prepGeo(
        extrudePlanProfile(
          [[-1.32, 2.38], [1.32, 2.38], [1.14, 2.86], [0.0, 3.08], [-1.14, 2.86]],
          0.66,
          0.05
        ),
        m4(0, 0.42, 0)
      )
    );
    // Twin rear flatbed fuel drums (Lathe/Cylinder) + heavy TubeGeometry exo-rails
    const drumL = new THREE.CylinderGeometry(0.32, 0.32, 1.25, 12);
    drumL.rotateX(Math.PI * 0.5);
    trimParts.push(prepGeo(drumL, m4( 0.46, 1.06, -1.68)));
    const drumR = new THREE.CylinderGeometry(0.32, 0.32, 1.25, 12);
    drumR.rotateX(Math.PI * 0.5);
    trimParts.push(prepGeo(drumR, m4(-0.46, 1.06, -1.68)));
    for (const sx of [-1, 1]) {
      trimParts.push(
        prepGeo(
          makeTube(
            [
              [sx * 1.18, 0.58,  2.22],
              [sx * 1.18, 0.58, -2.32],
              [sx * 0.96, 1.54, -0.68],
              [sx * 0.96, 1.54,  0.65]
            ],
            0.068
          )
        )
      );
    }
    headlightParts.push(prepGeo(new THREE.BoxGeometry(0.58, 0.20, 0.10), m4( 0.78, 0.68, 2.70)));
    headlightParts.push(prepGeo(new THREE.BoxGeometry(0.58, 0.20, 0.10), m4(-0.78, 0.68, 2.70)));
    headlightParts.push(prepGeo(new THREE.BoxGeometry(1.4, 0.14, 0.14), m4(0, 1.62, 0.64)));
    brakeParts.push(prepGeo(new THREE.BoxGeometry(2.08, 0.18, 0.10), m4(0, 0.64, -2.66)));
    for (const sx of [-1, 1]) {
      const cone = new THREE.CylinderGeometry(0.24, 2.5, 16.5, 10, 1, true);
      cone.rotateX(-Math.PI * 0.5);
      beamParts.push(prepGeo(cone, m4(sx * 0.78, 0.66, 10.8, 0.06, 0, 0)));
    }
  } else {
    // --- WAVE-3 BOSS: JUGGERNAUT RIG (6-WHEEL TWIN-PLOW WAR HAULER) ---
    bodyParts.push(
      prepGeo(
        extrudeSideProfile(
          [
            [-4.15, 0.22],
            [ 3.85, 0.18],
            [ 4.02, 1.32], // Colossal armored engine nose
            [ 1.65, 1.45],
            [ 1.25, 2.42], // Towering war-cab
            [-0.55, 2.42],
            [-0.95, 1.92], // Armored rear reactor deck
            [-3.95, 1.88],
            [-4.20, 0.92]
          ],
          2.64,
          0.13
        )
      )
    );
    // Colossal Twin Hydraulic Ramming Plow Blades jutting forward!
    for (const sx of [-1, 1]) {
      trimParts.push(
        prepGeo(
          extrudePlanProfile(
            [
              [sx * 0.12, 3.72],
              [sx * 1.72, 3.52],
              [sx * 1.62, 4.35],
              [sx * 0.35, 4.92]
            ],
            1.15,
            0.07
          ),
          m4(0, 0.62, 0)
        )
      );
      // Towering dual vertical smokestack exhaust pipes behind the cab
      const stack = new THREE.CylinderGeometry(0.18, 0.24, 3.1, 10);
      trimParts.push(prepGeo(stack, m4(sx * 1.42, 2.25, -0.68)));
      // Heavy exo-cage ram rails down both flanks
      trimParts.push(
        prepGeo(
          makeTube(
            [
              [sx * 1.56, 0.88,  3.55],
              [sx * 1.58, 0.88, -3.85],
              [sx * 1.38, 2.48, -0.42],
              [sx * 1.38, 2.48,  1.15]
            ],
            0.095
          )
        )
      );
    }
    // Blazing twin-tier roof searchlight bar + glowing reactor grille & rear furnace vents!
    headlightParts.push(prepGeo(new THREE.BoxGeometry(0.75, 0.28, 0.14), m4( 0.96, 1.06, 4.18)));
    headlightParts.push(prepGeo(new THREE.BoxGeometry(0.75, 0.28, 0.14), m4(-0.96, 1.06, 4.18)));
    headlightParts.push(prepGeo(new THREE.BoxGeometry(2.15, 0.22, 0.18), m4(0, 2.66, 1.24)));
    headlightParts.push(prepGeo(new THREE.BoxGeometry(1.18, 0.56, 0.12), m4(0, 0.72, 4.17))); // Glowing radiator core
    // Glowing orange reactor side vents & rear tail furnace
    brakeParts.push(prepGeo(new THREE.BoxGeometry(2.48, 0.28, 0.14), m4(0, 1.12, -4.35)));
    brakeParts.push(prepGeo(new THREE.BoxGeometry(0.14, 0.42, 2.45), m4( 1.44, 1.48, -2.35)));
    brakeParts.push(prepGeo(new THREE.BoxGeometry(0.14, 0.42, 2.45), m4(-1.44, 1.48, -2.35)));

    for (const sx of [-1, 1]) {
      const cone = new THREE.CylinderGeometry(0.36, 3.8, 24.0, 12, 1, true);
      cone.rotateX(-Math.PI * 0.5);
      beamParts.push(prepGeo(cone, m4(sx * 0.96, 1.1, 15.8, 0.06, 0, 0)));
    }
  }

  // --- Vehicle Materials ---
  const baseBodyCol = new THREE.Color(spec.bodyColor);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: baseBodyCol.clone(),
    roughness: 0.24,
    metalness: 0.62,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.55,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.trimColor,
    roughness: 0.34,
    metalness: 0.86,
    envMapIntensity: 1.45
  });
  const headlightMat = new THREE.MeshBasicMaterial({
    color: spec.headlightColor.clone()
  });
  const brakeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.9, 0.16, 0.12)
  });

  const bodyMesh = new THREE.Mesh(mergeGeometries(bodyParts, false), bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassisRig.add(bodyMesh);

  const trimMesh = new THREE.Mesh(mergeGeometries(trimParts, false), trimMat);
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  chassisRig.add(trimMesh);

  const headlightMesh = new THREE.Mesh(mergeGeometries(headlightParts, false), headlightMat);
  chassisRig.add(headlightMesh);

  const brakeMesh = new THREE.Mesh(mergeGeometries(brakeParts, false), brakeMat);
  chassisRig.add(brakeMesh);

  const beamMat = getHeadlightBeamMaterial().clone();
  beamMat.uniforms.uColor.value.copy(spec.beamColor);
  beamMat.uniforms.uOpacity.value = type === 'juggernaut' ? 0.18 : 0.14;
  const beamMesh = new THREE.Mesh(mergeGeometries(beamParts, false), beamMat);
  beamMesh.renderOrder = 5;
  chassisRig.add(beamMesh);

  for (const arr of [bodyParts, trimParts, headlightParts, brakeParts, beamParts]) {
    for (const g of arr) g.dispose();
  }

  // --- Player-Specific Recoiling Hood Flak Autocannons & Twin Nitro Exhaust Flames ---
  const flakBarrels = [];
  const muzzleFlashes = [];
  const nitroFlames = [];
  if (type === 'player') {
    const barrelGeo = createFlakBarrelGeo();
    const flashGeo = new THREE.ConeGeometry(0.14, 0.58, 7, 1, true);
    flashGeo.rotateX(Math.PI * 0.5);
    flashGeo.translate(0, 0, 0.28);
    const flashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.25, 0.30),
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    for (const sx of [-1, 1]) {
      const barrel = new THREE.Mesh(barrelGeo, trimMat);
      barrel.position.set(sx * 0.66, 0.74, 0.92);
      chassisRig.add(barrel);
      flakBarrels.push(barrel);

      const flash = new THREE.Mesh(flashGeo, flashMat);
      flash.position.set(sx * 0.66, 0.74, 2.18);
      flash.visible = false;
      chassisRig.add(flash);
      muzzleFlashes.push(flash);

      const flame = createNitroFlameMesh();
      flame.position.set(sx * 0.62, 0.22, -2.42);
      chassisRig.add(flame);
      nitroFlames.push(flame);
    }
  } else if (type === 'juggernaut') {
    for (const sx of [-1, 1]) {
      const flame = createNitroFlameMesh();
      flame.position.set(sx * 1.42, 3.85, -0.68);
      flame.rotation.x = Math.PI * 0.5; // Shoots straight up from smokestacks!
      flame.scale.set(1.3, 1.3, 1.2);
      chassisRig.add(flame);
      nitroFlames.push(flame);
    }
  }

  // --- Instanced Deep-Dish Combat Wheels (1 Draw Call per Vehicle!) ---
  const wheelAssets = getSharedWheelAssets();
  const wheelInst = new THREE.InstancedMesh(wheelAssets.geo, wheelAssets.mat, spec.wheels.length);
  wheelInst.castShadow = true;
  wheelInst.frustumCulled = false;
  root.add(wheelInst);

  const _wDummy = new THREE.Object3D();
  _wDummy.rotation.order = 'YXZ';

  function updateWheels(spinAngle, steerAngle, bounceOffset = 0) {
    for (let i = 0; i < spec.wheels.length; i++) {
      const w = spec.wheels[i];
      _wDummy.position.set(w.x, w.y + bounceOffset * 0.22, w.z);
      const sideFlip = w.x < 0 ? Math.PI : 0;
      const steer = w.front ? steerAngle : 0;
      // Rotate wheel: flip right-side hub outward, steer around Y, spin around axle X
      _wDummy.rotation.set(w.x < 0 ? -spinAngle : spinAngle, steer + sideFlip, 0);
      _wDummy.scale.setScalar(w.scale);
      _wDummy.updateMatrix();
      wheelInst.setMatrixAt(i, _wDummy.matrix);
    }
    wheelInst.instanceMatrix.needsUpdate = true;
  }
  updateWheels(0, 0, 0);

  let damageRatio = 0;
  let wrecked = false;

  function setVisualState({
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
  }) {
    chassisRig.rotation.x = pitch;
    chassisRig.rotation.z = roll;
    chassisRig.position.y = spec.rideHeight + heave;

    updateWheels(spinAngle, steerAngle, heave);

    // Working HDR crimson brake streaks (blazing bright under braking/drifting -> vivid puddle reflection!)
    if (isWrecked) {
      brakeMat.color.setRGB(0.25, 0.04, 0.02);
      headlightMat.color.setRGB(0.15, 0.12, 0.08);
      beamMesh.visible = false;
    } else {
      const bBoost = braking ? 2.65 : 1.38;
      brakeMat.color.setRGB(bBoost, braking ? 0.18 : 0.10, braking ? 0.09 : 0.06);
      headlightMat.color.copy(spec.headlightColor);
      // Keep beams clean & unobstructed in hood cam
      beamMesh.visible = true;
      beamMat.uniforms.uOpacity.value = hoodCamMode ? 0.05 : (type === 'juggernaut' ? 0.15 : 0.11);
    }

    // Nitro flames (crisp controlled HDR jet core without rear glare washout)
    for (let i = 0; i < nitroFlames.length; i++) {
      const fl = nitroFlames[i];
      if (!isWrecked && nitro > 0.05) {
        fl.visible = true;
        const jitter = 0.85 + 0.30 * Math.sin(timeSec * 58.0 + i * 2.1);
        const s = (0.50 + nitro * 0.72) * jitter;
        fl.scale.set(0.72 + nitro * 0.32, 0.72 + nitro * 0.32, s);
        fl.material.color.setRGB(1.95 + nitro * 1.15, 1.05 + nitro * 0.58, 0.32 + nitro * 0.95);
      } else {
        fl.visible = false;
      }
    }

    // Player hood flak barrels & muzzle flashes
    if (flakBarrels.length === 2) {
      flakBarrels[0].position.z = 0.92 - barrelRecoilL * 0.24;
      flakBarrels[1].position.z = 0.92 - barrelRecoilR * 0.24;
      muzzleFlashes[0].visible = muzzleFlashL > 0.01;
      muzzleFlashes[1].visible = muzzleFlashR > 0.01;
      const hoodScale = hoodCamMode ? 0.58 : 1.0;
      if (muzzleFlashL > 0.01) {
        muzzleFlashes[0].scale.setScalar((0.55 + muzzleFlashL * 0.65) * hoodScale);
        muzzleFlashes[0].rotation.z = timeSec * 41.0;
      }
      if (muzzleFlashR > 0.01) {
        muzzleFlashes[1].scale.setScalar((0.55 + muzzleFlashR * 0.65) * hoodScale);
        muzzleFlashes[1].rotation.z = -timeSec * 41.0;
      }
    }

    // Damage scorching + burning wreck fire glow
    damageRatio = damage;
    wrecked = isWrecked;
    if (isWrecked) {
      bodyMat.color.copy(baseBodyCol).multiplyScalar(0.24);
      const firePulse = 0.75 + 0.35 * Math.sin(timeSec * 19.0 + root.position.x);
      bodyMat.emissive.setRGB(1.9 * firePulse, 0.55 * firePulse, 0.08);
      bodyMat.emissiveIntensity = 1.0;
    } else {
      bodyMat.color.copy(baseBodyCol).multiplyScalar(1.0 - damageRatio * 0.38);
      if (damageRatio > 0.65) {
        const sparkEm = (damageRatio - 0.65) * 1.8 * (0.6 + 0.4 * Math.sin(timeSec * 16.0));
        bodyMat.emissive.setRGB(sparkEm * 1.4, sparkEm * 0.38, sparkEm * 0.06);
        bodyMat.emissiveIntensity = 1.0;
      } else {
        bodyMat.emissiveIntensity = 0.0;
      }
    }
  }

  function dispose() {
    bodyMesh.geometry.dispose();
    trimMesh.geometry.dispose();
    headlightMesh.geometry.dispose();
    brakeMesh.geometry.dispose();
    beamMesh.geometry.dispose();
    bodyMat.dispose();
    trimMat.dispose();
    headlightMat.dispose();
    brakeMat.dispose();
    beamMat.dispose();
    for (const b of flakBarrels) b.geometry.dispose();
    for (const f of muzzleFlashes) {
      f.geometry.dispose();
      f.material.dispose();
    }
    for (const fl of nitroFlames) {
      fl.geometry.dispose();
      fl.material.dispose();
    }
  }

  return {
    type,
    spec,
    root,
    chassisRig,
    wheelInst,
    beamMesh,
    setVisualState,
    dispose
  };
}
