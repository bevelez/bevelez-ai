// REDLINE UNDERGROUND — Cassette No. 17
// Procedural Zero-Blender Widebody JDM Tuner Coupes (Beveled ExtrudeGeometry Fastback Body,
// Flared Fenders, Vented Carbon Hood, GT Rear Wing, LatheGeometry Deep-Dish Rims & Brakes,
// TubeGeometry Roll Cage & Titanium Exhaust, Animated N2O Plasma Flames, Live Neon Underglow),
// Civilian Night-Cruising Traffic Cars, Wet Drift Tire Smoke & Spark Trail VFX.

import * as THREE from 'three';

export const UNDERGLOW_PRESETS = [
  { name: 'CYAN',    hex: '#00eaff', color: new THREE.Color(0.04, 0.92, 1.25), intensity: 1.05 },
  { name: 'MAGENTA', hex: '#ff2498', color: new THREE.Color(1.22, 0.12, 0.68), intensity: 1.05 },
  { name: 'EMERALD', hex: '#14ff8c', color: new THREE.Color(0.08, 1.18, 0.56), intensity: 1.02 },
  { name: 'AMBER',   hex: '#ff8e1c', color: new THREE.Color(1.24, 0.52, 0.08), intensity: 1.05 },
  { name: 'ICE',     hex: '#d8f4ff', color: new THREE.Color(0.88, 1.02, 1.18), intensity: 0.96 },
  { name: 'OFF',     hex: '#3b4658', color: new THREE.Color(0.0,  0.0,  0.0),  intensity: 0.0  }
];

export const RACER_SPECS = [
  {
    id: 'player',
    name: 'YOU // SHADOW',
    paintColor: 0x42249c, // Rich Iridescent Midnight Violet Pearl
    accentColor: 0x00e5ff,
    caliperColor: 0x00e5ff,
    rimColor: 0xe6effa,
    underglowIdx: 0,
    isPlayer: true
  },
  {
    id: 'rival-1',
    name: 'KAZE // COBALT',
    paintColor: 0x0b3ea8, // Midnight Cobalt Metallic
    accentColor: 0x38d0ff,
    caliperColor: 0xffb020,
    rimColor: 0xe6edf6,
    underglowIdx: 0,
    isPlayer: false
  },
  {
    id: 'rival-2',
    name: 'VENOM // EMERALD',
    paintColor: 0x086848, // Emerald Pearl
    accentColor: 0x1aff8c,
    caliperColor: 0xff2848,
    rimColor: 0xd8c698, // Forged bronze-gold rims
    underglowIdx: 2,
    isPlayer: false
  },
  {
    id: 'rival-3',
    name: 'ROUGE // CARBON',
    paintColor: 0x9e0f24, // Crimson Carbon Metallic
    accentColor: 0xff3b5c,
    caliperColor: 0xffd026,
    rimColor: 0x9aa4b4, // Gunmetal forged rims
    underglowIdx: 1,
    isPlayer: false
  }
];

// Shared procedural carbon-fiber weave texture (generated once)
let _carbonTex = null;
function getCarbonTexture() {
  if (_carbonTex) return _carbonTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14171f';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = diag ? '#222836' : '#10131a';
      ctx.fillRect(x, y, 7, 4);
      ctx.fillStyle = diag ? '#171c26' : '#262d3d';
      ctx.fillRect(x, y + 4, 7, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  _carbonTex = tex;
  return tex;
}

// Shared LatheGeometry deep-dish forged wheel parts
let _wheelGeos = null;
function getSharedWheelGeometries() {
  if (_wheelGeos) return _wheelGeos;

  // Tire outer profile via LatheGeometry (axis Y, then rotated to X)
  const tirePts = [
    new THREE.Vector2(0.245, -0.155),
    new THREE.Vector2(0.325, -0.155),
    new THREE.Vector2(0.362, -0.130),
    new THREE.Vector2(0.368, -0.060),
    new THREE.Vector2(0.368,  0.060),
    new THREE.Vector2(0.362,  0.130),
    new THREE.Vector2(0.325,  0.155),
    new THREE.Vector2(0.245,  0.155),
    new THREE.Vector2(0.245, -0.155)
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 24);
  tireGeo.rotateZ(Math.PI * 0.5);

  // Deep-dish stepped alloy rim lip & concave barrel via LatheGeometry
  const dishPts = [
    new THREE.Vector2(0.065, -0.095),
    new THREE.Vector2(0.225, -0.095),
    new THREE.Vector2(0.248, -0.020),
    new THREE.Vector2(0.258,  0.095),
    new THREE.Vector2(0.268,  0.140),
    new THREE.Vector2(0.244,  0.148),
    new THREE.Vector2(0.232,  0.100),
    new THREE.Vector2(0.205, -0.035),
    new THREE.Vector2(0.065, -0.045)
  ];
  const dishGeo = new THREE.LatheGeometry(dishPts, 24);
  dishGeo.rotateZ(Math.PI * 0.5);

  const rotorGeo = new THREE.CylinderGeometry(0.215, 0.215, 0.036, 18);
  rotorGeo.rotateZ(Math.PI * 0.5);

  const spokeGeo = new THREE.BoxGeometry(0.032, 0.215, 0.042);
  const hubGeo = new THREE.CylinderGeometry(0.068, 0.072, 0.055, 12);
  hubGeo.rotateZ(Math.PI * 0.5);

  const caliperGeo = new THREE.BoxGeometry(0.065, 0.145, 0.088);

  _wheelGeos = { tireGeo, dishGeo, rotorGeo, spokeGeo, hubGeo, caliperGeo };
  return _wheelGeos;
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
        // vUv.y: 0.0 at exhaust nozzle base -> 1.0 at sharp trailing tip
        float along = vUv.y;
        float flicker = 0.82 + 0.18 * sin(uTime * 68.0 + along * 24.0);
        float diamonds = 0.72 + 0.28 * sin(along * 26.0 - uTime * 55.0);
        float edge = smoothstep(0.0, 0.12, along) * smoothstep(1.0, 0.15, along);

        // N2O electric blue-white core vs amber-violet backfire pop
        vec3 n2oCore = mix(vec3(0.95, 1.35, 1.65), vec3(0.10, 0.62, 1.55), smoothstep(0.08, 0.65, along));
        vec3 popCore = mix(vec3(1.55, 1.15, 0.45), vec3(1.45, 0.36, 0.12), smoothstep(0.1, 0.72, along));
        float mixPop = clamp(uBackfire / max(uIntensity + uBackfire, 0.001), 0.0, 1.0);
        vec3 col = mix(n2oCore, popCore, mixPop * 0.75) * diamonds;

        float total = clamp(uIntensity + uBackfire * 1.15, 0.0, 1.35);
        float alpha = edge * flicker * total * 0.92;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// --- Build Procedural Widebody JDM Tuner Coupe ---
export function createWidebodyTunerCar(spec = RACER_SPECS[0]) {
  const root = new THREE.Group(); // World transform root (wheels at y=0, forward = -Z)
  const chassis = new THREE.Group(); // Dynamic body roll / pitch / squat suspension group
  root.add(chassis);

  const carbonTex = getCarbonTexture();

  // Clearcoat Metallic JDM Paint catching dynamic Neon PMREM cubemap!
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.paintColor,
    metalness: 0.72,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.85
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b202b,
    map: carbonTex,
    roughness: 0.34,
    metalness: 0.38,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.15
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e15,
    roughness: 0.62,
    metalness: 0.35
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060a14,
    roughness: 0.05,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.65
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: spec.rimColor,
    roughness: 0.14,
    metalness: 0.94,
    envMapIntensity: 1.45
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x8ea2c8,
    roughness: 0.22,
    metalness: 0.92
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x101318,
    roughness: 0.82,
    metalness: 0.06
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: spec.caliperColor,
    roughness: 0.28,
    metalness: 0.55
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x8e98a8,
    roughness: 0.32,
    metalness: 0.86,
    emissive: new THREE.Color(0x000000)
  });

  // 1. Sculpted Main Fastback Lower Body via Beveled ExtrudeGeometry
  // Drawn in 2D (x = along car Z from -2.26 front to +2.24 rear, y = height)
  // After extruding along local +Z (which becomes car width X after rotationY(-PI/2))
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.22, 0.23); // front chin
  bodyShape.lineTo(-2.24, 0.44); // front bumper vertical lip
  bodyShape.lineTo(-2.06, 0.66); // sharp nose crest
  bodyShape.lineTo(-1.26, 0.78); // low muscular hood line
  bodyShape.lineTo(-0.82, 0.84); // cowl base
  bodyShape.lineTo( 1.28, 0.88); // rear haunch beltline
  bodyShape.lineTo( 2.12, 0.84); // trunk lip
  bodyShape.lineTo( 2.24, 0.68); // tail upper fascia
  bodyShape.lineTo( 2.20, 0.28); // rear bumper lower edge
  bodyShape.lineTo( 1.65, 0.20); // rear overhang bottom
  bodyShape.lineTo(-1.68, 0.20); // side rocker flat floor
  bodyShape.closePath();

  const bodyExtrude = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.78,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.085,
    bevelSegments: 3
  });
  bodyExtrude.translate(0, 0, -0.89); // center depth
  bodyExtrude.rotateY(-Math.PI * 0.5); // map 2D x -> +Z? Wait: rotateY(-PI/2) maps (x,y,z) -> (-z, y, x) so x=-2.22 -> z=-2.22 (front)!
  const mainBody = new THREE.Mesh(bodyExtrude, paintMat);
  chassis.add(mainBody);

  // 2. Swept Coupe Fastback Greenhouse Cabin (narrower, beveled, glossy dark tinted glass + painted roof cap)
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-0.88, 0.80); // windshield base
  cabinShape.lineTo(-0.24, 1.24); // A-pillar roof peak
  cabinShape.lineTo( 0.62, 1.23); // low coupe roof
  cabinShape.lineTo( 1.56, 0.86); // fastback rear glass sweep
  cabinShape.lineTo( 1.56, 0.78);
  cabinShape.lineTo(-0.88, 0.76);
  cabinShape.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.32,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.055,
    bevelSegments: 3
  });
  cabinGeo.translate(0, 0, -0.66);
  cabinGeo.rotateY(-Math.PI * 0.5);
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  chassis.add(cabinMesh);

  // Painted roof skin panel over cabin crown
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.055, 0.94), paintMat);
  roofCap.position.set(0, 1.265, 0.18);
  chassis.add(roofCap);

  // Interior TubeGeometry Metallic Roll Cage visible through tinted rear/side glass!
  const hoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, 0.76, 0.42),
    new THREE.Vector3(-0.52, 1.17, 0.44),
    new THREE.Vector3( 0.52, 1.17, 0.44),
    new THREE.Vector3( 0.56, 0.76, 0.42)
  ]);
  const rollBarMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.25,
    metalness: 0.78
  });
  chassis.add(new THREE.Mesh(new THREE.TubeGeometry(hoopCurve, 16, 0.026, 6, false), rollBarMat));
  // Rear diagonal cross-strut
  const diagCurve = new THREE.LineCurve3(
    new THREE.Vector3(-0.48, 1.14, 0.44),
    new THREE.Vector3( 0.48, 0.84, 1.12)
  );
  chassis.add(new THREE.Mesh(new THREE.TubeGeometry(diagCurve, 4, 0.022, 6, false), rollBarMat));

  // 3. Flared Widebody Overfender Arches (4 muscular widebody blisters!)
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.56, 0.22);
  archShape.quadraticCurveTo(-0.50, 0.78, 0.0, 0.81);
  archShape.quadraticCurveTo( 0.50, 0.78, 0.56, 0.22);
  archShape.lineTo( 0.40, 0.22);
  archShape.quadraticCurveTo( 0.38, 0.64, 0.0, 0.66);
  archShape.quadraticCurveTo(-0.38, 0.64, -0.40, 0.22);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2
  });
  archGeo.translate(0, 0, -0.075);
  archGeo.rotateY(-Math.PI * 0.5);

  const wellGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.34, 16);
  wellGeo.rotateZ(Math.PI * 0.5);

  const wheelPositions = [
    { x: -0.94, z: -1.36, front: true, side: -1 },
    { x:  0.94, z: -1.36, front: true, side:  1 },
    { x: -0.96, z:  1.34, front: false, side: -1 },
    { x:  0.96, z:  1.34, front: false, side:  1 }
  ];

  wheelPositions.forEach((wp) => {
    const flare = new THREE.Mesh(archGeo, paintMat);
    flare.position.set(wp.side * 0.96, 0.0, wp.z);
    if (!wp.front) flare.scale.set(1.22, 1.06, 1.10); // extra-wide rear haunches!
    chassis.add(flare);

    const well = new THREE.Mesh(wellGeo, darkTrimMat);
    well.position.set(wp.side * 0.82, 0.37, wp.z);
    chassis.add(well);
  });

  // 4. Vented Carbon-Fiber Hood + Front Aero Splitter + Side Skirts + Rear Diffuser
  const hoodPanel = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.045, 1.24), carbonMat);
  hoodPanel.position.set(0, 0.80, -1.44);
  hoodPanel.rotation.x = 0.088;
  chassis.add(hoodPanel);

  // Twin aggressive recessed hood heat-extractor vents
  for (const s of [-1, 1]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.36), darkTrimMat);
    vent.position.set(s * 0.31, 0.82, -1.38);
    vent.rotation.x = 0.095;
    chassis.add(vent);
  }

  // Front Carbon Aero Splitter + Twin Bumper Canards + Visible Front-Mount Intercooler!
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.055, 0.48), carbonMat);
  splitter.position.set(0, 0.19, -2.14);
  chassis.add(splitter);

  const grilleOpening = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.25, 0.14), darkTrimMat);
  grilleOpening.position.set(0, 0.34, -2.23);
  chassis.add(grilleOpening);

  const intercooler = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.19, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x9aa8bc, roughness: 0.28, metalness: 0.88 })
  );
  intercooler.position.set(0, 0.33, -2.20);
  chassis.add(intercooler);

  // Side Skirts + Front Bumper Aero Canards
  for (const s of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 1.72), carbonMat);
    skirt.position.set(s * 1.02, 0.21, -0.01);
    chassis.add(skirt);

    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.28), carbonMat);
    canard.position.set(s * 1.00, 0.34, -2.06);
    canard.rotation.z = s * 0.24;
    chassis.add(canard);

    // Aerodynamic wing mirrors
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), paintMat);
    mirror.position.set(s * 0.92, 0.93, -0.62);
    chassis.add(mirror);
  }

  // Rear Multi-Fin Carbon Diffuser
  const diffuserBase = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.18, 0.32), carbonMat);
  diffuserBase.position.set(0, 0.26, 2.18);
  chassis.add(diffuserBase);
  for (let f = -2; f <= 2; f++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.17, 0.28), darkTrimMat);
    fin.position.set(f * 0.24, 0.23, 2.24);
    chassis.add(fin);
  }

  // 5. Aggressive High-Downforce GT Rear Wing (Swept Struts + Carbon Airfoil + Endplates)
  const wingGroup = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.055, 0.34), carbonMat);
  blade.position.set(0, 1.24, 2.08);
  blade.rotation.x = 0.12;
  wingGroup.add(blade);

  const strutGeo = new THREE.BoxGeometry(0.045, 0.38, 0.18);
  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(strutGeo, darkTrimMat);
    strut.position.set(s * 0.56, 1.04, 1.98);
    strut.rotation.x = 0.28;
    wingGroup.add(strut);

    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.44), paintMat);
    endplate.position.set(s * 0.99, 1.24, 2.08);
    wingGroup.add(endplate);
  }
  chassis.add(wingGroup);

  // 6. Dual Heat-Blued Titanium Exhaust Tips (TubeGeometry) + Animated N2O Plasma Flames!
  const flameMat = createFlameMaterial();
  const flameCones = [];
  const tipRingMat = new THREE.MeshStandardMaterial({
    color: 0x3878ff,
    roughness: 0.18,
    metalness: 0.94
  });

  for (const s of [-1, 1]) {
    const pipeCurve = new THREE.LineCurve3(
      new THREE.Vector3(s * 0.56, 0.26, 1.92),
      new THREE.Vector3(s * 0.58, 0.27, 2.34)
    );
    chassis.add(new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 6, 0.068, 12, false), titaniumMat));

    // Blued exhaust outer ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.012, 8, 14), tipRingMat);
    ring.position.set(s * 0.58, 0.27, 2.34);
    chassis.add(ring);

    // Dual layered N2O plasma jet cone extending backward along +Z
    const coneGeo = new THREE.ConeGeometry(0.11, 1.05, 10, 1, true);
    coneGeo.rotateX(Math.PI * 0.5); // tip points to +Z, base at -Z
    coneGeo.translate(0, 0, 0.52);
    const flame = new THREE.Mesh(coneGeo, flameMat);
    flame.position.set(s * 0.58, 0.27, 2.32);
    flame.visible = false;
    chassis.add(flame);
    flameCones.push(flame);
  }

  // 7. Crisp HID Projector Headlights & Iconic JDM LED Taillight Signature
  const headLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.22, 1.32, 1.48) });
  const drlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.15, 1.42) });
  const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.28, 0.08, 0.12) });

  for (const s of [-1, 1]) {
    // Recessed dark headlight bezel
    const hBezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.26), darkTrimMat);
    hBezel.position.set(s * 0.67, 0.59, -2.14);
    hBezel.rotation.y = s * -0.18;
    chassis.add(hBezel);

    // Twin projector lenses
    const proj = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.04), headLightMat);
    proj.position.set(s * 0.67, 0.59, -2.26);
    proj.rotation.y = s * -0.18;
    chassis.add(proj);

    // Sharp angular LED DRL brow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.04), drlMat);
    brow.position.set(s * 0.67, 0.65, -2.25);
    brow.rotation.y = s * -0.18;
    chassis.add(brow);

    // Rear smoked tail housing
    const tBezel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.10), darkTrimMat);
    tBezel.position.set(s * 0.63, 0.69, 2.25);
    chassis.add(tBezel);

    // Iconic JDM Skyline-style quad afterburner LED taillight rings + glowing blade accents!
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.024, 10, 18), tailMat);
    ring1.position.set(s * 0.49, 0.69, 2.31);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.024, 10, 18), tailMat);
    ring2.position.set(s * 0.75, 0.69, 2.31);
    const tailSlash = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.036, 0.04), tailMat);
    tailSlash.position.set(s * 0.62, 0.77, 2.31);
    chassis.add(ring1, ring2, tailSlash);
  }

  // Sleek full-width center LED rear accent blade & high-mount brake strip
  const tailBridge = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.042, 0.045), tailMat);
  tailBridge.position.set(0, 0.77, 2.305);
  chassis.add(tailBridge);

  const highBrake = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.034, 0.04), tailMat);
  highBrake.position.set(0, 1.15, 0.94);
  chassis.add(highBrake);

  // Subtle illuminated rear license plate ("RDLN-17" glow strip)
  const plateGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.78, 0.96) })
  );
  plateGlow.position.set(0, 0.48, 2.26);
  chassis.add(plateGlow);

  // 8. Live Customizable Neon Underglow Chassis Tubes + Subtle Local PointLight (player)
  const underglowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) });
  const ugLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 2.35), underglowMat);
  ugLeft.position.set(-0.92, 0.17, 0.0);
  const ugRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 2.35), underglowMat);
  ugRight.position.set(0.92, 0.17, 0.0);
  const ugFront = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.04, 0.06), underglowMat);
  ugFront.position.set(0, 0.17, -1.96);
  const ugRear = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.04, 0.06), underglowMat);
  ugRear.position.set(0, 0.17, 1.98);
  chassis.add(ugLeft, ugRight, ugFront, ugRear);

  let underglowLight = null;
  if (spec.isPlayer) {
    underglowLight = new THREE.PointLight(0x00eaff, 1.8, 12, 1.7);
    underglowLight.position.set(0, 0.42, 0.1);
    root.add(underglowLight);
  }

  let currentGlowIdx = spec.underglowIdx ?? 0;
  const activeGlowColor = new THREE.Color();
  let activeGlowIntensity = 1.0;

  function setUnderglowIndex(idx) {
    currentGlowIdx = ((idx % UNDERGLOW_PRESETS.length) + UNDERGLOW_PRESETS.length) % UNDERGLOW_PRESETS.length;
    const preset = UNDERGLOW_PRESETS[currentGlowIdx];
    activeGlowColor.copy(preset.color);
    activeGlowIntensity = preset.intensity;
    underglowMat.color.copy(preset.color).multiplyScalar(preset.intensity > 0 ? 1.18 : 0.0);
    ugLeft.visible = ugRight.visible = ugFront.visible = ugRear.visible = preset.intensity > 0;
    if (underglowLight) {
      underglowLight.color.set(preset.hex);
      underglowLight.intensity = preset.intensity > 0 ? 1.9 : 0.0;
    }
    return preset;
  }
  setUnderglowIndex(currentGlowIdx);

  // 9. Articulating 4-Wheel Assembly (LatheGeometry Deep-Dish Rims + Steerable Fronts + Calipers)
  const wGeos = getSharedWheelGeometries();
  const frontPivots = [];
  const spinWheels = [];

  wheelPositions.forEach((wp) => {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, 0.368, wp.z);
    root.add(pivot);
    if (wp.front) frontPivots.push(pivot);

    // Non-rotating brake caliper mounted on upright
    const caliper = new THREE.Mesh(wGeos.caliperGeo, caliperMat);
    caliper.position.set(-wp.side * 0.02, 0.02, wp.front ? 0.14 : -0.14);
    pivot.add(caliper);

    // Rotating wheel group
    const wheelSpin = new THREE.Group();
    pivot.add(wheelSpin);
    spinWheels.push(wheelSpin);

    const tire = new THREE.Mesh(wGeos.tireGeo, tireMat);
    wheelSpin.add(tire);

    const dish = new THREE.Mesh(wGeos.dishGeo, chromeMat);
    if (wp.side < 0) dish.rotation.y = Math.PI; // orient deep-dish outward on both sides!
    wheelSpin.add(dish);

    const rotor = new THREE.Mesh(wGeos.rotorGeo, rotorMat);
    rotor.position.x = -wp.side * 0.025;
    wheelSpin.add(rotor);

    const hub = new THREE.Mesh(wGeos.hubGeo, chromeMat);
    hub.position.x = wp.side * 0.02;
    wheelSpin.add(hub);

    // 6-spoke forged star face
    for (let k = 0; k < 3; k++) {
      const sp = new THREE.Mesh(wGeos.spokeGeo, chromeMat);
      sp.position.x = wp.side * 0.02;
      sp.rotation.x = (k / 3) * Math.PI;
      wheelSpin.add(sp);
    }
  });

  // --- Per-Frame Visual Animation ---
  let wheelAngle = 0;
  function updateVisuals(dt, time, state) {
    // state: { speed, steerAngle, brake, nitro, backfire, roll, pitch }
    const speed = state.speed || 0;
    wheelAngle -= (speed * dt) / 0.368;
    for (let i = 0; i < spinWheels.length; i++) {
      spinWheels[i].rotation.x = wheelAngle;
    }
    const steer = THREE.MathUtils.clamp(state.steerAngle || 0, -0.52, 0.52);
    for (let i = 0; i < frontPivots.length; i++) {
      frontPivots[i].rotation.y = steer;
    }

    // Dynamic chassis roll, acceleration squat & braking dive
    chassis.rotation.z = THREE.MathUtils.lerp(chassis.rotation.z, state.roll || 0, Math.min(1, dt * 11));
    chassis.rotation.x = THREE.MathUtils.lerp(chassis.rotation.x, state.pitch || 0, Math.min(1, dt * 11));

    // Braking intensifies LED taillights + warm brake rotor glow
    const brk = state.brake ? 1.0 : 0.0;
    tailMat.color.setRGB(1.42 + brk * 0.65, 0.08 + brk * 0.06, 0.14 + brk * 0.05);
    rotorMat.emissive.setRGB(brk * 0.75 * Math.min(1, speed / 32), brk * 0.18, 0.0);

    // N2O plasma flame cones & upshift backfire pops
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
        const len = 0.55 + nitro * 1.48 + backfire * 0.85 + Math.sin(time * 52 + i * 2.1) * 0.16;
        const rad = 0.85 + nitro * 0.52 + backfire * 0.38;
        f.scale.set(rad, rad, len);
      }
    }
  }

  return {
    root,
    chassis,
    spec,
    getUnderglowData: () => ({
      color: activeGlowColor,
      intensity: activeGlowIntensity,
      preset: UNDERGLOW_PRESETS[currentGlowIdx]
    }),
    cycleUnderglow: () => setUnderglowIndex(currentGlowIdx + 1),
    setUnderglowIndex,
    updateVisuals
  };
}

// --- Lightweight Procedural Civilian Night-Cruising Traffic Car ---
export function createTrafficCar(colorHex = 0x323d52) {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.62,
    roughness: 0.28,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.1
  });
  const cabinMat = new THREE.MeshPhysicalMaterial({
    color: 0x090e1a,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x12151c, roughness: 0.8 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8d97a8, roughness: 0.3, metalness: 0.8 });

  // Lower body
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.56, 4.35), bodyMat);
  lower.position.y = 0.54;
  root.add(lower);

  // Upper cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.52, 2.25), cabinMat);
  cabin.position.set(0, 1.04, 0.14);
  root.add(cabin);

  // Warm halogen headlights (-Z) & crimson taillights (+Z)
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.24, 1.12, 0.85) });
  const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.22, 0.10, 0.12) });
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.06), headMat);
    hl.position.set(s * 0.62, 0.60, -2.18);
    root.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), tailMat);
    tl.position.set(s * 0.60, 0.62, 2.18);
    root.add(tl);
  }

  // 4 simple spinning wheels
  const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
  wGeo.rotateZ(Math.PI * 0.5);
  const rGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.25, 10);
  rGeo.rotateZ(Math.PI * 0.5);

  const wheels = [];
  [
    [-0.90, -1.32], [0.90, -1.32],
    [-0.90,  1.32], [0.90,  1.32]
  ].forEach(([wx, wz]) => {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.34, wz);
    wg.add(new THREE.Mesh(wGeo, wheelMat), new THREE.Mesh(rGeo, rimMat));
    root.add(wg);
    wheels.push(wg);
  });

  function update(dt, speed) {
    const dAng = -(speed * dt) / 0.34;
    for (let i = 0; i < wheels.length; i++) wheels[i].rotation.x += dAng;
  }

  return { root, update };
}

// --- Particle VFX: Wet Drift Tire Smoke Plumes & Metallic Guardrail / Exhaust Sparks ---
export function createCarEffects(scene) {
  // 1. Wet Tire Drift Smoke & Rain Spray (Point-sprite radial soft puffs)
  const SMOKE_MAX = 260;
  const smokePos = new Float32Array(SMOKE_MAX * 3);
  const smokeLife = new Float32Array(SMOKE_MAX); // 0..1 remaining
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
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) }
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
  const sparkPos = new Float32Array(SPARK_MAX * 6); // line segment pairs (head + tail)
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
    // Slight underglow tint caught by wet drift vapor!
    const r = tintColor ? 0.46 + tintColor.r * 0.24 : 0.56;
    const g = tintColor ? 0.52 + tintColor.g * 0.24 : 0.64;
    const b = tintColor ? 0.62 + tintColor.b * 0.24 : 0.78;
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
    // Update smoke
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

    // Update spark line streaks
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
