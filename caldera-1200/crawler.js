// caldera-1200/crawler.js
// Zero-Blender Procedural 6x6 Articulated Volcanic Expedition Crawler (< 30 draw calls)
// Beveled ExtrudeGeometry armored cabin, LatheGeometry 6 deeply treaded beadlock wheels,
// individually articulating wishbone suspension & coil-overs, TubeGeometry exo-rack,
// pressurized Cryo-Foam turret cannon + custom GLSL jet, glowing rear thermal vents,
// and synchronized 6-wheel Voronoi terrain physics coupled to VolcanicTerrainSystem.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Normalizes geometry attributes (non-indexed, position + normal only) so mergeGeometries never fails
function prepGeo(geo, transformMatrix = null) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (transformMatrix) g.applyMatrix4(transformMatrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  // Strip extra attributes (uv, tangent, etc.) so all merged parts match cleanly
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function safeMerge(list) {
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged;
}

function makeTransform(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

// Builds a chamfered horizontal-profile ExtrudeGeometry centered on X (side silhouette extruded along width)
function makeSideExtrude(pts, width, bevelSize = 0.08, bevelThickness = 0.08) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  // Shape is in (Z, Y) -> rotate so shape X maps to +Z (forward) and extrusion depth centers on X
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  return geo;
}

// Pressurized Cryo-Foam Jet Stream Shader (tapered turbulent blue-white liquid nitrogen spray!)
const CRYO_JET_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
uniform float uTime;

void main() {
  vUv = uv;
  vec3 pos = position;
  // High-pressure radial flutter along jet length
  float flutter = sin(uv.y * 28.0 - uTime * 42.0) * 0.065 * uv.y;
  float flutter2 = cos(uv.y * 19.0 - uTime * 31.0 + pos.x * 5.0) * 0.055 * uv.y;
  pos.x += flutter;
  pos.z += flutter2;

  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CRYO_JET_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
uniform float uTime;
uniform float uIntensity;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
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
  float scroll = noise(vec2(vUv.x * 7.0, vUv.y * 9.0 - uTime * 22.0));
  float mist = noise(vec2(vUv.x * 14.0 + 3.1, vUv.y * 16.0 - uTime * 34.0));
  float edge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.75);
  float tipFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
  float alpha = (0.28 + 0.58 * (scroll * 0.6 + mist * 0.4)) * edge * tipFade * uIntensity;

  vec3 coreCol = mix(vec3(0.16, 0.85, 1.45), vec3(0.85, 1.55, 1.95), scroll * (1.0 - vUv.y * 0.45));
  gl_FragColor = vec4(coreCol, clamp(alpha * 0.68, 0.0, 0.60));
}
`;

// Volumetric Headlight Shaft Shader
const BEAM_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  float edge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.6);
  float fade = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - vUv.y, 1.85);
  vec3 col = vec3(1.15, 1.35, 1.65) * edge * fade * 0.24;
  gl_FragColor = vec4(col, edge * fade * 0.22);
}
`;

const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// 6-Wheel Layout (Z+ is vehicle forward! X+ is vehicle left, X- is right in local space)
export const WHEEL_LAYOUT = [
  { name: 'FL', x: 1.54, z: 1.92, steer: 1.0 },
  { name: 'FR', x: -1.54, z: 1.92, steer: 1.0 },
  { name: 'ML', x: 1.54, z: 0.02, steer: 0.0 },
  { name: 'MR', x: -1.54, z: 0.02, steer: 0.0 },
  { name: 'RL', x: 1.54, z: -1.86, steer: -0.32 },
  { name: 'RR', x: -1.54, z: -1.86, steer: -0.32 },
];

export const WHEEL_RADIUS = 0.72;
export const REST_SUSPENSION_Y = 0.72;

export class ExpeditionCrawler {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.chassis = new THREE.Group();
    this.root.add(this.chassis);
    this.scene.add(this.root);

    // Kinematic & 6x6 Physics State
    this.position = new THREE.Vector3(0, 1.4, 68);
    this.velocity = new THREE.Vector3();
    this.heading = Math.PI; // Facing -Z (north toward caldera center & rim)
    this.speed = 0.0;
    this.steerAngle = 0.0;
    this.wheelSpin = 0.0;
    this.pitch = 0.0;
    this.roll = 0.0;
    this.chassisHeave = 0.0;
    this.diffLock = false;

    // Thermal & Cryo State
    this.hullHeat = 0.0; // 0..100% thermal damage
    this.underCrustTempC = 420; // Displayed °C beneath tires
    this.plateDanger = 0.0; // 0..1 sinking/fracturing alert
    this.cryoTank = 1.0; // 0..1 pressurized liquid-N2 reserve
    this.cryoFiring = false;
    this.cryoImpactPos = new THREE.Vector3();
    this.cryoImpactActive = 0.0;
    this.lavaQuenchedArea = 0;
    this.peakTempC = 420;
    this.coresLoaded = 0;
    this.shakeImpulse = 0.0;

    // Per-wheel dynamic state
    this.wheelStates = WHEEL_LAYOUT.map((w) => ({
      ...w,
      worldPos: new THREE.Vector3(),
      suspY: 0.0,
      groundY: 0.0,
      heat: 0.0,
      onLava: false,
      onCryo: false,
      collapse: 0.0,
    }));

    // Scratch vectors (zero GC during physics loop!)
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._zAxis = new THREE.Vector3(0, 0, 1);
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._tmpSample = {};
    this._quat = new THREE.Quaternion();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this._buildMaterials();
    this._buildChassisAndCab();
    this._buildCryoTurret();
    this._buildWheelsAndSuspension();
    this._buildHeadlightBeams();
    this._syncVisualTransform();
  }

  _buildMaterials() {
    // Charcoal-titanium armored plating (catches orange underside PMREM glow!)
    this.matArmor = new THREE.MeshStandardMaterial({
      color: 0x1e232b,
      metalness: 0.62,
      roughness: 0.34,
    });
    // Volcanic expedition safety-orange accent armor
    this.matAccent = new THREE.MeshPhysicalMaterial({
      color: 0xd94518,
      metalness: 0.28,
      roughness: 0.28,
      clearcoat: 0.72,
      clearcoatRoughness: 0.22,
    });
    // Brushed titanium exo-rack, suspension wishbones & beadlock rings
    this.matSteel = new THREE.MeshStandardMaterial({
      color: 0x626b78,
      metalness: 0.86,
      roughness: 0.26,
    });
    // Heavy vulcanized off-road tire rubber
    this.matRubber = new THREE.MeshStandardMaterial({
      color: 0x141518,
      metalness: 0.08,
      roughness: 0.82,
    });
    // Tinted panoramic armored windshield glass
    this.matGlass = new THREE.MeshPhysicalMaterial({
      color: 0x0b1a28,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.82,
    });
    // Cool-white 6500K LED roof lightbar & headlights (crisp selective HDR without white blowout)
    this.matHeadlight = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(1.55, 1.72, 1.98),
      emissiveIntensity: 1.0,
      roughness: 0.1,
    });
    // Glowing rear thermal vents (pulses with throttle & diff-lock heat without blowing out louver detail)
    this.matRearVent = new THREE.MeshStandardMaterial({
      color: 0x1a0603,
      emissive: new THREE.Color(1.65, 0.38, 0.06),
      emissiveIntensity: 0.68,
      roughness: 0.35,
    });
    // Crimson rear brake/taillight strips
    this.matTaillight = new THREE.MeshStandardMaterial({
      color: 0x3a0404,
      emissive: new THREE.Color(1.85, 0.12, 0.05),
      emissiveIntensity: 0.90,
      roughness: 0.22,
    });
    // Pressurized Cryo-Foam turret cyan pressure indicator
    this.matCryoGlow = new THREE.MeshStandardMaterial({
      color: 0x14384a,
      emissive: new THREE.Color(0.35, 1.75, 2.55),
      emissiveIntensity: 1.0,
      roughness: 0.18,
    });
    // Cockpit warm-teal dash glow (visible through windshield + Cab Cam!)
    this.matDashGlow = new THREE.MeshStandardMaterial({
      color: 0x0b161c,
      emissive: new THREE.Color(0.32, 1.45, 1.75),
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
  }

  _buildChassisAndCab() {
    const armorParts = [];
    const accentParts = [];
    const steelParts = [];
    const glassParts = [];
    const headParts = [];
    const ventParts = [];
    const tailParts = [];

    // 1. Lower Armored Skid-Plate Tub (angled front rock-crawler approach & rear departure)
    const tubPts = [
      [-2.75, 0.78],
      [-2.35, 0.42],
      [2.45, 0.42],
      [2.95, 0.85],
      [2.88, 1.28],
      [-2.72, 1.28],
    ];
    armorParts.push(prepGeo(makeSideExtrude(tubPts, 2.02, 0.08, 0.08)));

    // 2. Main Faceted Armored Expedition Cabin (raked forward windshield + sloped armored rear spine)
    const cabPts = [
      [-2.58, 1.22],
      [2.56, 1.22],
      [2.72, 1.48],
      [1.92, 1.68],
      [1.15, 2.42],
      [-0.78, 2.46],
      [-1.18, 2.02],
      [-2.56, 1.88],
    ];
    armorParts.push(prepGeo(makeSideExtrude(cabPts, 1.88, 0.09, 0.09)));

    // 3. Safety-Orange Expedition Side Armor Fairings + Hood Cowling + Wheel Arch Flares
    const hoodPts = [
      [1.35, 1.56],
      [2.68, 1.38],
      [2.78, 1.24],
      [1.55, 1.24],
    ];
    accentParts.push(prepGeo(makeSideExtrude(hoodPts, 1.52, 0.05, 0.05)));

    // Side armored door stripes + rear expedition quarter panels
    for (const side of [-1, 1]) {
      const sidePanel = makeSideExtrude(
        [
          [-2.42, 1.34],
          [1.62, 1.34],
          [1.48, 1.66],
          [-2.36, 1.68],
        ],
        0.12,
        0.03,
        0.03
      );
      accentParts.push(prepGeo(sidePanel, makeTransform(side * 0.99, 0, 0)));

      // 3 chamfered wheel-arch mudguard brows per side
      for (const zPos of [1.92, 0.02, -1.86]) {
        const brow = makeSideExtrude(
          [
            [-0.76, 0.0],
            [-0.52, 0.28],
            [0.52, 0.28],
            [0.76, 0.0],
            [0.64, -0.08],
            [-0.64, -0.08],
          ],
          0.46,
          0.03,
          0.03
        );
        armorParts.push(prepGeo(brow, makeTransform(side * 1.32, 1.38, zPos)));
      }
    }

    // 4. Front Heavy Rock-Bumper Bullbar & Tow Hooks (TubeGeometry + Extrude)
    const bullPts = [
      new THREE.Vector3(-1.12, 0.84, 2.75),
      new THREE.Vector3(-1.12, 1.28, 3.08),
      new THREE.Vector3(-0.62, 1.48, 3.16),
      new THREE.Vector3(0.62, 1.48, 3.16),
      new THREE.Vector3(1.12, 1.28, 3.08),
      new THREE.Vector3(1.12, 0.84, 2.75),
    ];
    steelParts.push(prepGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bullPts), 24, 0.075, 8, false)));

    // 5. External Titanium Roll-Cage / Exo-Rack wrapping cabin & rear deck (TubeGeometry)
    for (const side of [-1, 1]) {
      const railPts = [
        new THREE.Vector3(side * 1.02, 1.28, 1.98),
        new THREE.Vector3(side * 0.98, 2.48, 1.12),
        new THREE.Vector3(side * 0.96, 2.58, -0.78),
        new THREE.Vector3(side * 0.98, 2.12, -1.35),
        new THREE.Vector3(side * 1.02, 1.96, -2.52),
        new THREE.Vector3(side * 1.02, 1.26, -2.62),
      ];
      steelParts.push(prepGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 28, 0.055, 7, false)));
    }
    // Crossbars along roof rack
    for (const cz of [0.95, 0.05, -0.72, -1.75, -2.42]) {
      const cy = cz > -1.0 ? 2.55 : 2.02;
      const bar = new THREE.CylinderGeometry(0.045, 0.045, 1.96, 7);
      steelParts.push(prepGeo(bar, makeTransform(0, cy, cz, 0, 0, Math.PI * 0.5)));
    }

    // Rear pressurized Cryo reserve tanks (LatheGeometry) mounted horizontally on rear flanks
    const tankProfile = [
      new THREE.Vector2(0.01, -0.58),
      new THREE.Vector2(0.22, -0.52),
      new THREE.Vector2(0.24, -0.38),
      new THREE.Vector2(0.24, 0.38),
      new THREE.Vector2(0.20, 0.52),
      new THREE.Vector2(0.08, 0.62),
      new THREE.Vector2(0.01, 0.62),
    ];
    for (const side of [-1, 1]) {
      const tankGeo = new THREE.LatheGeometry(tankProfile, 14);
      steelParts.push(prepGeo(tankGeo, makeTransform(side * 0.86, 1.88, -1.86, Math.PI * 0.5, 0, 0)));
    }

    // 6. Panoramic Raked Armored Windshield + Side Cabin Glass
    const windGeo = makeSideExtrude(
      [
        [1.14, 2.38],
        [1.86, 1.68],
        [1.76, 1.64],
        [1.06, 2.32],
      ],
      1.66,
      0.02,
      0.02
    );
    glassParts.push(prepGeo(windGeo));

    for (const side of [-1, 1]) {
      const sideWin = makeSideExtrude(
        [
          [-0.65, 1.82],
          [1.02, 1.82],
          [0.92, 2.32],
          [-0.55, 2.32],
        ],
        0.04,
        0.01,
        0.01
      );
      glassParts.push(prepGeo(sideWin, makeTransform(side * 0.99, 0, 0)));
    }

    // 7. Roof LED Lightbar + Dual Front Headlight Lenses
    const roofBar = makeSideExtrude(
      [
        [1.04, 2.52],
        [1.24, 2.52],
        [1.22, 2.66],
        [1.02, 2.66],
      ],
      1.48,
      0.02,
      0.02
    );
    headParts.push(prepGeo(roofBar));

    for (const side of [-1, 1]) {
      const lamp = new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12);
      headParts.push(prepGeo(lamp, makeTransform(side * 0.72, 1.38, 2.86, Math.PI * 0.5, 0, 0)));
    }

    // 8. Glowing Rear Thermal Exhaust Louvers & Crimson Tail Light Strips
    for (let i = 0; i < 4; i++) {
      const slat = makeSideExtrude(
        [
          [-2.78, 1.32 + i * 0.13],
          [-2.62, 1.36 + i * 0.13],
          [-2.62, 1.43 + i * 0.13],
          [-2.78, 1.39 + i * 0.13],
        ],
        1.16,
        0.01,
        0.01
      );
      ventParts.push(prepGeo(slat));
    }
    for (const side of [-1, 1]) {
      const tail = makeSideExtrude(
        [
          [-2.82, 1.34],
          [-2.72, 1.34],
          [-2.72, 1.72],
          [-2.82, 1.72],
        ],
        0.16,
        0.01,
        0.01
      );
      tailParts.push(prepGeo(tail, makeTransform(side * 0.82, 0, 0)));
    }

    // Assemble merged meshes (only 7 draw calls for the entire detailed hull!)
    const addMerged = (parts, mat, cast = true) => {
      const m = new THREE.Mesh(safeMerge(parts), mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      this.chassis.add(m);
      return m;
    };

    addMerged(armorParts, this.matArmor);
    addMerged(accentParts, this.matAccent);
    addMerged(steelParts, this.matSteel);
    this.glassMesh = addMerged(glassParts, this.matGlass, false);
    addMerged(headParts, this.matHeadlight, false);
    this.rearVentMesh = addMerged(ventParts, this.matRearVent, false);
    addMerged(tailParts, this.matTaillight, false);

    // Illuminated Interior Cockpit Console (visible through glass & inside Cab Cam!)
    const dash = new THREE.Mesh(
      prepGeo(
        makeSideExtrude(
          [
            [0.92, 1.72],
            [1.46, 1.66],
            [1.42, 1.84],
            [0.98, 1.86],
          ],
          1.42,
          0.02,
          0.02
        )
      ),
      this.matDashGlow
    );
    this.chassis.add(dash);

    // 3 Rear Seismic Core Containment Canisters (light up bright cyan-emerald as cores are collected!)
    this.coreCanisters = [];
    const canGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.68, 12);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x162028,
        emissive: new THREE.Color(0.25, 2.8, 2.1),
        emissiveIntensity: 0.04,
        metalness: 0.3,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(canGeo, mat);
      mesh.position.set((i - 1) * 0.44, 1.98, -1.92);
      mesh.rotation.x = 0.25;
      this.chassis.add(mesh);
      this.coreCanisters.push(mesh);
    }
  }

  _buildCryoTurret() {
    this.turretPivot = new THREE.Group();
    this.turretPivot.position.set(0, 2.58, -0.15);
    this.chassis.add(this.turretPivot);

    const turretSteel = [];
    // Pedestal ring + housing
    const baseLathe = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.46, 0),
        new THREE.Vector2(0.42, 0.18),
        new THREE.Vector2(0.32, 0.34),
        new THREE.Vector2(0.01, 0.34),
      ],
      14
    );
    turretSteel.push(prepGeo(baseLathe));

    // Twin insulated cryo cannon barrels (LatheGeometry pointed +Z)
    const barrelProfile = [
      new THREE.Vector2(0.01, -0.35),
      new THREE.Vector2(0.11, -0.32),
      new THREE.Vector2(0.11, 0.68),
      new THREE.Vector2(0.14, 0.72),
      new THREE.Vector2(0.14, 0.92),
      new THREE.Vector2(0.09, 1.18),
      new THREE.Vector2(0.05, 1.18),
    ];
    for (const side of [-0.15, 0.15]) {
      const bGeo = new THREE.LatheGeometry(barrelProfile, 12);
      turretSteel.push(prepGeo(bGeo, makeTransform(side, 0.36, 0.42, Math.PI * 0.5, 0, 0)));
    }
    const turretMesh = new THREE.Mesh(safeMerge(turretSteel), this.matSteel);
    turretMesh.castShadow = true;
    this.turretPivot.add(turretMesh);

    // Glowing cyan cryo-pressure collar ring on turret
    const ringGeo = new THREE.TorusGeometry(0.28, 0.045, 8, 20);
    ringGeo.rotateX(Math.PI * 0.5);
    this.cryoRingMesh = new THREE.Mesh(ringGeo, this.matCryoGlow);
    this.cryoRingMesh.position.set(0, 0.24, 0);
    this.turretPivot.add(this.cryoRingMesh);

    // High-velocity Pressurized Cryo-Foam Stream Mesh (sleek tapered liquid-N2 jet stretching muzzle -> ground!)
    const jetGeo = new THREE.CylinderGeometry(0.12, 0.85, 1.0, 14, 16, true);
    // Align so origin (y=0) is at muzzle and extends along +Z (0 -> +1)
    jetGeo.translate(0, 0.5, 0);
    jetGeo.rotateX(Math.PI * 0.5);

    this.cryoJetUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
    };
    const jetMat = new THREE.ShaderMaterial({
      uniforms: this.cryoJetUniforms,
      vertexShader: CRYO_JET_VERT,
      fragmentShader: CRYO_JET_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.cryoJetMesh = new THREE.Mesh(jetGeo, jetMat);
    this.cryoJetMesh.position.set(0, 0.36, 1.55);
    this.cryoJetMesh.visible = false;
    this.cryoJetMesh.frustumCulled = false;
    this.turretPivot.add(this.cryoJetMesh);
  }

  _buildWheelsAndSuspension() {
    // 1. Build ONE shared deeply treaded tire + rim geometry pair (LatheGeometry + merged chevron lugs!)
    const R = WHEEL_RADIUS;
    const W = 0.62;
    const tireProfile = [
      new THREE.Vector2(0.36, -W * 0.48),
      new THREE.Vector2(0.56, -W * 0.50),
      new THREE.Vector2(R - 0.04, -W * 0.42),
      new THREE.Vector2(R, -W * 0.28),
      new THREE.Vector2(R, W * 0.28),
      new THREE.Vector2(R - 0.04, W * 0.42),
      new THREE.Vector2(0.56, W * 0.50),
      new THREE.Vector2(0.36, W * 0.48),
    ];
    const tireLathe = new THREE.LatheGeometry(tireProfile, 24);
    tireLathe.rotateZ(Math.PI * 0.5);

    const rubberParts = [prepGeo(tireLathe)];
    // 16 deep angled chevron off-road tread lugs around tire circumference!
    const lugCount = 16;
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      const lug = new THREE.BoxGeometry(W * 0.46, 0.085, 0.14);
      // Left & right staggered chevron blocks
      const m1 = new THREE.Matrix4()
        .makeRotationX(a)
        .multiply(makeTransform(-W * 0.18, R - 0.01, 0, 0, 0.38, 0));
      const m2 = new THREE.Matrix4()
        .makeRotationX(a + Math.PI / lugCount)
        .multiply(makeTransform(W * 0.18, R - 0.01, 0, 0, -0.38, 0));
      rubberParts.push(prepGeo(lug, m1));
      rubberParts.push(prepGeo(lug, m2));
      lug.dispose();
    }
    const sharedTireGeo = safeMerge(rubberParts);

    // Deep-dish beadlock wheel hub + 8 lug bolts (LatheGeometry + Cylinder bolts)
    const rimProfile = [
      new THREE.Vector2(0.01, -W * 0.34),
      new THREE.Vector2(0.39, -W * 0.34),
      new THREE.Vector2(0.41, -W * 0.22),
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.41, W * 0.28),
      new THREE.Vector2(0.38, W * 0.36),
      new THREE.Vector2(0.24, W * 0.22),
      new THREE.Vector2(0.14, W * 0.38),
      new THREE.Vector2(0.01, W * 0.38),
    ];
    const rimLathe = new THREE.LatheGeometry(rimProfile, 18);
    rimLathe.rotateZ(Math.PI * 0.5);
    const rimParts = [prepGeo(rimLathe)];
    const boltGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.08, 6);
    boltGeo.rotateZ(Math.PI * 0.5);
    for (let b = 0; b < 8; b++) {
      const ba = (b / 8) * Math.PI * 2;
      rimParts.push(prepGeo(boltGeo, makeTransform(W * 0.32, Math.cos(ba) * 0.29, Math.sin(ba) * 0.29)));
      rimParts.push(prepGeo(boltGeo, makeTransform(-W * 0.32, Math.cos(ba) * 0.29, Math.sin(ba) * 0.29)));
    }
    boltGeo.dispose();
    const sharedRimGeo = safeMerge(rimParts);

    // Wishbone suspension arm & hydraulic coil-over strut geometries
    const armGeo = new THREE.CylinderGeometry(0.065, 0.075, 1.0, 8);
    armGeo.rotateX(Math.PI * 0.5); // Aligned along +Z so lookAt() aims cleanly from mount to hub!
    const strutGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.0, 8);
    strutGeo.rotateX(Math.PI * 0.5);

    this.wheelNodes = [];
    for (let i = 0; i < WHEEL_LAYOUT.length; i++) {
      const spec = WHEEL_LAYOUT[i];
      const side = Math.sign(spec.x);

      // Steering knuckle + vertical suspension hub pivot
      const knuckle = new THREE.Group();
      knuckle.position.set(spec.x, REST_SUSPENSION_Y, spec.z);
      this.chassis.add(knuckle);

      const spinGroup = new THREE.Group();
      knuckle.add(spinGroup);

      const tireMesh = new THREE.Mesh(sharedTireGeo, this.matRubber);
      tireMesh.castShadow = true;
      spinGroup.add(tireMesh);

      const rimMesh = new THREE.Mesh(sharedRimGeo, this.matSteel);
      spinGroup.add(rimMesh);

      // Lower articulating wishbone arm (chassis lower frame -> wheel hub)
      const armMount = new THREE.Vector3(side * 0.72, 0.66, spec.z);
      const armMesh = new THREE.Mesh(armGeo, this.matSteel);
      this.chassis.add(armMesh);

      // Upper hydraulic shock strut (fender arch -> wheel hub)
      const shockMount = new THREE.Vector3(side * 0.96, 1.38, spec.z);
      const shockMesh = new THREE.Mesh(strutGeo, this.matAccent);
      this.chassis.add(shockMesh);

      this.wheelNodes.push({
        knuckle,
        spinGroup,
        armMesh,
        shockMesh,
        armMount,
        shockMount,
        hubLocal: new THREE.Vector3(spec.x, REST_SUSPENSION_Y, spec.z),
      });
    }
  }

  _buildHeadlightBeams() {
    const beamGeo = new THREE.ConeGeometry(2.6, 16.5, 14, 1, true);
    beamGeo.translate(0, -8.25, 0);
    beamGeo.rotateX(-Math.PI * 0.5);
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (const side of [-0.72, 0.72]) {
      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.position.set(side, 1.36, 2.95);
      cone.rotation.x = 0.14;
      this.chassis.add(cone);
    }
  }

  setCoresLoaded(count) {
    this.coresLoaded = count;
    for (let i = 0; i < 3; i++) {
      this.coreCanisters[i].material.emissiveIntensity = i < count ? 1.85 : 0.04;
    }
  }

  reset(x, z, heading = Math.PI, terrain = null) {
    const y = terrain ? terrain.sampleTerrain(x, z).height + 0.1 : 1.0;
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.heading = heading;
    this.speed = 0;
    this.steerAngle = 0;
    this.pitch = 0;
    this.roll = 0;
    this.chassisHeave = 0;
    this.hullHeat = 0;
    this.underCrustTempC = 420;
    this.plateDanger = 0;
    this.cryoTank = 1.0;
    this.cryoFiring = false;
    this.cryoImpactActive = 0;
    this.lavaQuenchedArea = 0;
    this.peakTempC = 420;
    this.shakeImpulse = 0;
    this.setCoresLoaded(0);
    for (const ws of this.wheelStates) {
      ws.suspY = 0;
      ws.groundY = y;
      ws.heat = 0;
      ws.onLava = false;
      ws.onCryo = false;
      ws.collapse = 0;
    }
    this._syncVisualTransform();
  }

  // Returns forward unit vector in world XZ
  getForward(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.heading), 0, Math.cos(this.heading)).normalize();
  }

  // Toggle clean cockpit visibility in Driver Cab Cam so windshield & near cryo glare stay razor-clear
  setCabView(isCab) {
    this._isCabView = Boolean(isCab);
    if (this.glassMesh) this.glassMesh.visible = !isCab;
  }

  // Computes Driver Cab Camera position cleanly over the armored hood & bullbar with crisp caldera sightline!
  getCabCameraPose(outPos, outLook) {
    this.chassis.updateMatrixWorld(true);
    outPos.set(0, 2.28, 1.82).applyMatrix4(this.chassis.matrixWorld);
    outLook.set(0, 1.38, 24.0).applyMatrix4(this.chassis.matrixWorld);
  }

  // Fixed-step 6x6 crawler + terrain coupling update
  update(dt, input, terrain, audio = null, isAttract = false) {
    const safeDt = Math.min(dt, 0.05);
    const throttle = clamp(input.throttle || 0, -1, 1);
    const steerInput = clamp(input.steer || 0, -1, 1);
    this.diffLock = Boolean(input.diffLock);
    const wantCryo = Boolean(input.fireCryo);

    // 1. Steering (crisp responsive turn-in with heavy rig feel)
    const maxSteer = 0.54;
    const targetSteer = steerInput * maxSteer;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1.0, safeDt * 8.5);

    // 2. Sample terrain beneath all 6 wheel contact patches
    const sinH = Math.sin(this.heading);
    const cosH = Math.cos(this.heading);
    this._fwd.set(sinH, 0, cosH);
    this._right.set(cosH, 0, -sinH);

    let avgGroundY = 0;
    let frontY = 0;
    let rearY = 0;
    let leftY = 0;
    let rightY = 0;
    let maxWheelHeat = 0;
    let maxCollapse = 0;
    let lavaWheelCount = 0;
    let cryoWheelCount = 0;

    for (let i = 0; i < 6; i++) {
      const ws = this.wheelStates[i];
      const wx = this.position.x + this._right.x * ws.x + this._fwd.x * ws.z;
      const wz = this.position.z + this._right.z * ws.x + this._fwd.z * ws.z;
      const s = terrain.sampleTerrain(wx, wz, this._tmpSample);
      ws.worldPos.set(wx, s.height, wz);
      ws.groundY = s.height;
      ws.heat = s.heat;
      ws.onLava = s.onMolten;
      ws.onCryo = s.cryo > 0.25;
      ws.collapse = s.collapse;

      avgGroundY += s.height;
      if (ws.z > 0.5) frontY += s.height * 0.5;
      if (ws.z < -0.5) rearY += s.height * 0.5;
      if (ws.x > 0) leftY += s.height / 3;
      else rightY += s.height / 3;

      if (s.heat > maxWheelHeat) maxWheelHeat = s.heat;
      if (s.collapse > maxCollapse) maxCollapse = s.collapse;
      if (s.onMolten) lavaWheelCount++;
      if (s.cryo > 0.25) cryoWheelCount++;
    }
    avgGroundY /= 6;

    // Slope calculation along forward heading (so climbing caldera rim feels genuinely weighty!)
    const forwardSlope = (frontY - rearY) / 3.78;
    const lateralSlope = (leftY - rightY) / 3.08;

    // 3. Longitudinal 6x6 Drive Dynamics
    const speedRatio = clamp(Math.abs(this.speed) / 14.0, 0, 1);
    const maxFwdSpeed = this.diffLock ? 22.5 : 16.5;
    const maxRevSpeed = 9.0;
    const accel = this.diffLock ? 24.0 : 15.5;

    if (throttle > 0.02) {
      this.speed += throttle * accel * safeDt;
    } else if (throttle < -0.02) {
      this.speed += throttle * (this.speed > 1.0 ? 28.0 : 13.5) * safeDt;
    } else {
      // Heavy engine braking + volcanic basalt rolling resistance
      this.speed *= Math.max(0, 1.0 - safeDt * 3.2);
      if (Math.abs(this.speed) < 0.08) this.speed = 0;
    }

    // Slope gravity drag (Diff-Lock overcomes steep caldera rim walls effortlessly!)
    const slopeDrag = forwardSlope * (this.diffLock ? 4.2 : 11.5);
    this.speed -= slopeDrag * safeDt;

    // Molten lava viscous drag (sinking in lava slows you dramatically unless Diff-Lock or Cryo!)
    if (lavaWheelCount > 0 && !isAttract) {
      const lavaFrac = lavaWheelCount / 6;
      const dragRate = this.diffLock ? 1.15 : 3.2;
      this.speed *= Math.max(0.25, 1.0 - lavaFrac * dragRate * safeDt);
    }
    this.speed = clamp(this.speed, -maxRevSpeed, maxFwdSpeed);

    // 6x6 Ackermann + rear-axle counter-steer turning
    const turnSpeedFactor = clamp(Math.abs(this.speed) / 3.2, 0.22, 1.0);
    const steerDir = this.speed >= -0.2 ? 1.0 : -1.0;
    const yawRate = this.steerAngle * 2.15 * turnSpeedFactor * steerDir;
    this.heading += yawRate * safeDt;

    // Advance position & softly contain inside outer caldera walls (r < 126m, or north ramp z > -126m)
    const nextX = this.position.x + Math.sin(this.heading) * this.speed * safeDt;
    const nextZ = this.position.z + Math.cos(this.heading) * this.speed * safeDt;
    const nextSample = terrain.sampleTerrain(nextX, nextZ, this._tmpSample);
    const nextR = Math.sqrt(nextX * nextX + nextZ * nextZ);

    // Block climbing sheer crater cliffs (> 23m high outside the northern extraction pad)
    const blockedWall = nextSample.height > 22.0 && !(Math.abs(nextX) < 20.0 && nextZ < -64.0);
    if (!blockedWall && nextR < 126.0) {
      this.position.x = nextX;
      this.position.z = nextZ;
    } else {
      this.speed *= -0.25;
      this.shakeImpulse = Math.max(this.shakeImpulse, 0.45);
    }

    // Vertical spring-damper height tracking across the 6 wheel contact heights
    const targetY = avgGroundY;
    this.position.y += (targetY - this.position.y) * Math.min(1.0, safeDt * 11.0);

    // Target chassis pitch & roll + acceleration squat/dive
    const targetPitch = -Math.atan(forwardSlope) - throttle * 0.045;
    const targetRoll = Math.atan(lateralSlope) + this.steerAngle * clamp(this.speed / 16, -1, 1) * 0.09;
    this.pitch += (targetPitch - this.pitch) * Math.min(1.0, safeDt * 8.0);
    this.roll += (targetRoll - this.roll) * Math.min(1.0, safeDt * 8.0);

    // Spin wheels proportionally to linear ground distance
    this.wheelSpin += (this.speed / WHEEL_RADIUS) * safeDt;

    // 4. Stamp 6-Wheel Tire Ruts + Superheating Weight into Living Terrain Grid!
    const prevDanger = this.plateDanger;
    for (let i = 0; i < 6; i++) {
      const ws = this.wheelStates[i];
      if (!isAttract) {
        terrain.stampWheel(ws.worldPos.x, ws.worldPos.z, speedRatio, safeDt);
      } else {
        // In attract cam, gently warm fissures behind the rolling rear tires for Frame-0 drama!
        if (i >= 4) {
          terrain.stampHeat(ws.worldPos.x, ws.worldPos.z, 2.4, 0.28 * safeDt, 0.04 * safeDt);
        }
      }

      // Kick up glowing volcanic embers or icy obsidian shards from rolling tires!
      if (Math.abs(this.speed) > 1.8 && Math.random() < (0.28 + speedRatio * 0.45)) {
        const kickSign = this.speed >= 0 ? -1 : 1;
        terrain.spawnSpark(
          ws.worldPos.x + (Math.random() - 0.5) * 0.4,
          ws.groundY + 0.15,
          ws.worldPos.z + (Math.random() - 0.5) * 0.4,
          this._fwd.x * kickSign * (1.8 + Math.random() * 2.4) + (Math.random() - 0.5) * 1.4,
          1.4 + Math.random() * 2.6,
          this._fwd.z * kickSign * (1.8 + Math.random() * 2.4) + (Math.random() - 0.5) * 1.4,
          ws.onCryo
        );
      }
    }

    // 5. Thermal Telemetry & Plate Collapse Danger
    const rawTemp = 340 + maxWheelHeat * 780 + (lavaWheelCount > 0 ? 180 : 0) - cryoWheelCount * 65;
    this.underCrustTempC += (clamp(rawTemp, 80, 1280) - this.underCrustTempC) * Math.min(1.0, safeDt * 5.0);
    if (this.underCrustTempC > this.peakTempC) this.peakTempC = this.underCrustTempC;
    this.plateDanger = clamp(Math.max(maxCollapse, lavaWheelCount / 6), 0, 1);

    if (!isAttract) {
      // Taking thermal hull damage if sinking into un-quenched lava or collapsed white-hot pit
      if (lavaWheelCount >= 2 || maxCollapse > 0.72) {
        const dmgRate = (lavaWheelCount * 4.4 + (maxCollapse > 0.72 ? 8.5 : 0)) * (this.diffLock ? 0.8 : 1.0);
        this.hullHeat = clamp(this.hullHeat + dmgRate * safeDt, 0, 100);
        this.shakeImpulse = Math.max(this.shakeImpulse, 0.28);
      } else {
        // Chassis thermal radiators vent slowly on cool basalt or frozen obsidian
        const coolRate = cryoWheelCount >= 2 ? 12.0 : 4.2;
        this.hullHeat = clamp(this.hullHeat - coolRate * safeDt, 0, 100);
      }

      // Trigger basalt cracking pop audio when crossing fracture threshold
      if (this.plateDanger > 0.38 && prevDanger <= 0.38 && audio) {
        audio.playBasaltCrack(0.9);
      }
    }

    // 6. Pressurized Cryo-Foam Turret Cannon (Flash-freezes lava channels for 6s!)
    const canFire = wantCryo && this.cryoTank > 0.04;
    this.cryoFiring = canFire;
    if (canFire) {
      this.cryoTank = Math.max(0, this.cryoTank - safeDt * 0.32);
      // Aim jet 11–18m ahead of crawler along heading + slight steer lead
      const aimDist = 11.5 + clamp(this.speed, 0, 16) * 0.42;
      const aimAng = this.heading + this.steerAngle * 0.45;
      const impX = this.position.x + Math.sin(aimAng) * aimDist;
      const impZ = this.position.z + Math.cos(aimAng) * aimDist;
      const impY = terrain.sampleTerrain(impX, impZ, this._tmpSample).height;
      this.cryoImpactPos.set(impX, impY, impZ);
      this.cryoImpactActive = Math.min(1.0, this.cryoImpactActive + safeDt * 9.0);

      // Stamp wide contiguous Cryo-Foam bridge along near + mid + impact footprint!
      let q = 0;
      q += terrain.stampCryo(impX, impZ, 6.2, 1.0);
      q += terrain.stampCryo(
        this.position.x + Math.sin(aimAng) * (aimDist * 0.62),
        this.position.z + Math.cos(aimAng) * (aimDist * 0.62),
        4.6,
        0.85
      );
      if (q > 0) {
        this.lavaQuenchedArea += q * 0.18;
        if (audio && Math.random() < 0.35) audio.playGlassQuench();
      }

      // Spawn swirling pressurized cryo mist & frozen crystals at impact zone!
      for (let p = 0; p < 3; p++) {
        terrain.spawnSpark(
          impX + (Math.random() - 0.5) * 3.8,
          impY + 0.35 + Math.random() * 0.4,
          impZ + (Math.random() - 0.5) * 3.8,
          (Math.random() - 0.5) * 4.2,
          2.2 + Math.random() * 3.6,
          (Math.random() - 0.5) * 4.2,
          true
        );
      }

      // Aim turret & scale cryo jet mesh directly from muzzle to impact point
      this.turretPivot.rotation.y += (this.steerAngle * 0.45 - this.turretPivot.rotation.y) * Math.min(1.0, safeDt * 12.0);
      const muzzleWorld = this._tmpA.set(0, 0.36, 1.55).applyMatrix4(this.turretPivot.matrixWorld);
      const jetLen = clamp(muzzleWorld.distanceTo(this.cryoImpactPos), 4.0, 22.0);
      this.cryoJetMesh.visible = true;
      this.cryoJetMesh.scale.set(1, 1, jetLen);
      // Tilt jet gently downward onto the lava surface
      const dy = this.cryoImpactPos.y - muzzleWorld.y;
      this.cryoJetMesh.rotation.x = Math.atan2(-dy, Math.max(2.0, jetLen));
    } else {
      this.cryoTank = Math.min(1.0, this.cryoTank + safeDt * 0.28);
      this.cryoImpactActive = Math.max(0.0, this.cryoImpactActive - safeDt * 5.0);
      this.turretPivot.rotation.y += (this.steerAngle * 0.25 - this.turretPivot.rotation.y) * Math.min(1.0, safeDt * 6.0);
      if (this.cryoImpactActive < 0.02) {
        this.cryoJetMesh.visible = false;
      }
    }

    // Update animated cryo jet shader & pressure ring emissive glow (keep crisp translucency in Cab Cam!)
    this.cryoJetUniforms.uTime.value = terrain.time;
    this.cryoJetUniforms.uIntensity.value = this.cryoImpactActive * (this._isCabView ? 0.42 : 0.92);
    this.cryoJetMesh.position.set(0, 0.36, this._isCabView ? 2.45 : 1.55);
    this.matCryoGlow.emissiveIntensity = 0.25 + this.cryoTank * 1.15 + this.cryoImpactActive * 0.9;

    // Rear thermal vents glow blazing bright under Diff-Lock torque or high hull heat
    this.matRearVent.emissiveIntensity = 0.45 + Math.abs(throttle) * 0.6 + (this.diffLock ? 1.1 : 0) + (this.hullHeat / 100) * 1.3;

    // Decay camera micro-shake
    this.shakeImpulse = Math.max(0, this.shakeImpulse - safeDt * 2.2);

    // 7. Push crawler world position & headlights + cryo flash into terrain shader
    terrain.terrainUniforms.uRigPos.value.copy(this.position);
    terrain.terrainUniforms.uRigFwd.value.copy(this._fwd);
    terrain.terrainUniforms.uCryoImpactPos.value.copy(this.cryoImpactPos);
    terrain.terrainUniforms.uCryoImpactStrength.value = this.cryoImpactActive;

    // 8. Sync visual chassis + 6 independently articulating wheel hubs & suspension arms!
    this._syncVisualTransform(safeDt);

    // Update Web Audio engine rumble & cryo hiss
    if (audio) {
      audio.updateRigAudio(Math.abs(this.speed), Math.abs(throttle), this.diffLock, this.cryoFiring, this.plateDanger);
    }
  }

  _syncVisualTransform(dt = 0.016) {
    this.root.position.copy(this.position);
    this._euler.set(this.pitch, this.heading, this.roll, 'YXZ');
    this.chassis.quaternion.setFromEuler(this._euler);

    // Articulate each of the 6 wheels independently to hug the exact Voronoi terrain underneath!
    for (let i = 0; i < 6; i++) {
      const ws = this.wheelStates[i];
      const node = this.wheelNodes[i];

      // Convert ground contact difference into local suspension compression/droop (-0.42m .. +0.46m)
      const relGround = ws.groundY - this.position.y;
      const desiredSusp = clamp(relGround, -0.42, 0.46);
      ws.suspY += (desiredSusp - ws.suspY) * Math.min(1.0, dt * 16.0);

      const hubY = REST_SUSPENSION_Y + ws.suspY;
      node.knuckle.position.set(ws.x, hubY, ws.z);
      node.knuckle.rotation.y = this.steerAngle * ws.steer;
      node.spinGroup.rotation.x = this.wheelSpin;

      // Dynamically position & stretch lower wishbone arm & hydraulic coil-over strut in local chassis space
      node.hubLocal.set(ws.x * 0.86, hubY, ws.z);
      this._aimLocalCylinder(node.armMesh, node.armMount, node.hubLocal);
      this._aimLocalCylinder(node.shockMesh, node.shockMount, node.hubLocal);
    }
  }

  _aimLocalCylinder(mesh, startLocal, endLocal) {
    const dir = this._tmpA.copy(endLocal).sub(startLocal);
    const len = Math.max(0.05, dir.length());
    mesh.position.copy(startLocal).add(endLocal).multiplyScalar(0.5);
    mesh.scale.set(1, 1, len);
    dir.divideScalar(len);
    // Cylinder was pre-rotated along +Z, so align local +Z with dir
    this._quat.setFromUnitVectors(this._zAxis, dir);
    mesh.quaternion.copy(this._quat);
  }
}
