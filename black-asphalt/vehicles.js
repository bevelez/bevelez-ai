// PACIFIC COAST VIADUCT · US 1 SUNSET DRIVE — Sculpted Brand-Free Grand-Tourer Sport Coupe ("Solis GT")
// 100% Brand-Free sleek low-slung mid-engine / wedge grand tourer with:
// - Liquid clearcoat sunset finishes (Pearl Silver, Sunset Amber, Pacific Cobalt)
// - Wide planted sculpted fastback bodywork, integrated fender shoulders & recessed carbon aero intakes
// - Wrap-around tinted polycarbonate greenhouse canopy & active carbon rear aero lip
// - Blazing full-width HDR crimson LED tail lightbar, twin swept LED headlamps & crimson drift ribbons
// - Deep-dish 10-spoke concave machined-alloy wheels with ventilated rotors & painted calipers

import * as THREE from 'three';

export const GT_FINISHES = [
  {
    key: 'pearl-silver',
    label: 'Pearl Silver',
    bodyHex: 0xd0d7e0,
    caliperHex: 0xe64820,
    clearcoat: 1.0,
    metalness: 0.90,
    roughness: 0.13
  },
  {
    key: 'sunset-amber',
    label: 'Sunset Amber',
    bodyHex: 0xc84e14,
    caliperHex: 0xf4c44e,
    clearcoat: 1.0,
    metalness: 0.86,
    roughness: 0.14
  },
  {
    key: 'pacific-cobalt',
    label: 'Pacific Cobalt',
    bodyHex: 0x154278,
    caliperHex: 0xf2a832,
    clearcoat: 1.0,
    metalness: 0.88,
    roughness: 0.13
  }
];

function createWheelAssembly(wheelRadius, tireWidth, isFront, materials) {
  const wheelRoot = new THREE.Group();
  const spinGroup = new THREE.Group();
  wheelRoot.add(spinGroup);

  // Sculpted low-profile radial tire
  const tireShape = new THREE.Shape();
  const rOut = wheelRadius;
  const rIn = wheelRadius * 0.68;
  const hw = tireWidth * 0.5;
  const bev = 0.032;
  tireShape.moveTo(rIn, -hw + 0.015);
  tireShape.lineTo(rOut - bev, -hw);
  tireShape.lineTo(rOut, -hw + bev);
  tireShape.lineTo(rOut, hw - bev);
  tireShape.lineTo(rOut - bev, hw);
  tireShape.lineTo(rIn, hw - 0.015);
  tireShape.closePath();

  const tireGeo = new THREE.LatheGeometry(
    tireShape.getPoints(16).map((p) => new THREE.Vector2(p.x, p.y)),
    32
  );
  tireGeo.rotateZ(Math.PI * 0.5);
  const tireMesh = new THREE.Mesh(tireGeo, materials.tireMat);
  tireMesh.castShadow = true;
  spinGroup.add(tireMesh);

  // Deep-dish machined-alloy outer lip
  const rimBarrelGeo = new THREE.CylinderGeometry(rIn * 1.04, rIn * 1.04, tireWidth * 0.86, 28, 1, true);
  rimBarrelGeo.rotateZ(Math.PI * 0.5);
  spinGroup.add(new THREE.Mesh(rimBarrelGeo, materials.alloyMat));

  // Matte inner wheel barrel
  const innerBarrelGeo = new THREE.CylinderGeometry(rIn * 0.93, rIn * 0.93, tireWidth * 0.72, 24);
  innerBarrelGeo.rotateZ(Math.PI * 0.5);
  spinGroup.add(new THREE.Mesh(innerBarrelGeo, materials.darkTrimMat));

  // 10-Spoke forged concave split-Y spokes
  const spokeLen = rIn * 0.88;
  const spokeGeo = new THREE.BoxGeometry(0.020, spokeLen, 0.024);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, materials.alloyMat);
    const radMid = rIn * 0.50;
    spoke.position.set(
      hw * 0.48 - (radMid / rIn) * 0.03,
      Math.cos(ang) * radMid,
      Math.sin(ang) * radMid
    );
    spoke.rotation.x = ang;
    spoke.rotation.z = -0.18;
    spinGroup.add(spoke);
  }

  // Anodized gold center-lock hub
  const hubGeo = new THREE.CylinderGeometry(0.062, 0.072, 0.055, 16);
  hubGeo.rotateZ(Math.PI * 0.5);
  const hub = new THREE.Mesh(hubGeo, materials.centerLockMat);
  hub.position.x = hw * 0.44;
  spinGroup.add(hub);

  // Drilled steel brake rotor
  const rotorGeo = new THREE.CylinderGeometry(rIn * 0.74, rIn * 0.74, 0.024, 24);
  rotorGeo.rotateZ(Math.PI * 0.5);
  const rotor = new THREE.Mesh(rotorGeo, materials.rotorMat);
  rotor.position.x = hw * 0.14;
  spinGroup.add(rotor);

  // Fixed painted multi-piston brake caliper
  const caliperGeo = new THREE.BoxGeometry(0.068, rIn * 0.42, 0.11);
  const caliper = new THREE.Mesh(caliperGeo, materials.caliperMat);
  caliper.position.set(hw * 0.16, 0.02, isFront ? -rIn * 0.48 : rIn * 0.48);
  wheelRoot.add(caliper);

  return { wheelRoot, spinGroup };
}

function createGlowDecalTexture(r, g, b, innerAlpha = 0.65) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},${innerAlpha})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${innerAlpha * 0.36})`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the brand-free sculpted Solis GT grand-tourer sport coupe.
 * Forward direction is +Z, wheels rest cleanly on y = 0.000.
 */
export function createGrandTourerCoupe(finishKey = 'pearl-silver') {
  const initialFinish = GT_FINISHES.find((f) => f.key === finishKey) || GT_FINISHES[0];
  const root = new THREE.Group();
  root.name = 'solis_gt_coupe';

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: initialFinish.bodyHex,
    metalness: initialFinish.metalness,
    roughness: initialFinish.roughness,
    clearcoat: initialFinish.clearcoat,
    clearcoatRoughness: 0.035,
    reflectivity: 1.0,
    envMapIntensity: 2.25
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x151820,
    metalness: 0.28,
    roughness: 0.32,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.35
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d16,
    metalness: 0.15,
    roughness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.90,
    envMapIntensity: 2.6
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0e1118,
    metalness: 0.45,
    roughness: 0.50,
    envMapIntensity: 0.85
  });

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd8,
    metalness: 0.96,
    roughness: 0.16,
    envMapIntensity: 1.9
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    metalness: 0.04,
    roughness: 0.86,
    envMapIntensity: 0.5
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.95,
    roughness: 0.15,
    envMapIntensity: 2.15
  });

  const centerLockMat = new THREE.MeshStandardMaterial({
    color: 0xd99622,
    metalness: 0.92,
    roughness: 0.22
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x8e96a0,
    metalness: 0.88,
    roughness: 0.32
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: initialFinish.caliperHex,
    metalness: 0.48,
    roughness: 0.26
  });

  const headLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.4, 4.6, 5.0) });
  const drlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.8, 3.0, 2.0) });
  const tailLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.2, 0.34, 0.22) });
  const tailCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(8.5, 1.05, 0.42) });

  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(5.2, 2.4, 0.65),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const wheelMats = { tireMat, alloyMat, darkTrimMat, centerLockMat, rotorMat, caliperMat };

  // --- 1. Razor-Sleek Low-Slung Widebody Lower Beltline Chassis (Full 1.98m Wide Planted Stance!) ---
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(-2.22, 0.28);  // Rear diffuser lip
  lowerShape.lineTo( 2.24, 0.21);  // Low front aero splitter chin
  lowerShape.lineTo( 2.38, 0.36);  // Sharp wedge nose tip
  lowerShape.quadraticCurveTo(2.22, 0.62, 1.56, 0.69); // Low sculpted front hood
  lowerShape.lineTo( 0.88, 0.74);  // Base of raked windshield
  lowerShape.lineTo(-0.56, 0.83);  // Rising muscular mid-engine haunch line
  lowerShape.quadraticCurveTo(-1.48, 0.86, -2.18, 0.78); // Sleek flat supercar rear deck
  lowerShape.lineTo(-2.28, 0.68);  // Crisp Kammback rear spoiler lip
  lowerShape.lineTo(-2.24, 0.28);
  lowerShape.closePath();

  const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.06,
    bevelSegments: 5,
    curveSegments: 24
  });
  lowerGeo.translate(0, 0, -0.86);
  lowerGeo.rotateY(-Math.PI * 0.5);
  lowerGeo.computeVertexNormals();
  const lowerBody = new THREE.Mesh(lowerGeo, bodyPaintMat);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  bodyPivot.add(lowerBody);

  // --- 2. Tapered Sleek Fastback Upper Spine & Buttresses (Sculpted narrower greenhouse silhouette!) ---
  const upperShape = new THREE.Shape();
  upperShape.moveTo(-2.08, 0.76);
  upperShape.lineTo( 1.04, 0.71);
  upperShape.quadraticCurveTo(0.32, 1.13, -0.34, 1.11); // Low 1.12m exotic teardrop roofline
  upperShape.quadraticCurveTo(-1.18, 1.07, -2.08, 0.76); // Flying fastback buttress sweep
  upperShape.closePath();

  const upperGeo = new THREE.ExtrudeGeometry(upperShape, {
    depth: 1.10,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.045,
    bevelSegments: 5,
    curveSegments: 24
  });
  upperGeo.translate(0, 0, -0.55);
  upperGeo.rotateY(-Math.PI * 0.5);
  upperGeo.computeVertexNormals();
  const upperSpine = new THREE.Mesh(upperGeo, bodyPaintMat);
  upperSpine.castShadow = true;
  upperSpine.receiveShadow = true;
  bodyPivot.add(upperSpine);

  // --- 3. Wrap-Around Tinted Polycarbonate Windshield & Side Cabin Glass ---
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.12, 0.80);
  cabinShape.lineTo( 1.08, 0.72);
  cabinShape.quadraticCurveTo(0.34, 1.14, -0.30, 1.12);
  cabinShape.quadraticCurveTo(-0.78, 1.08, -1.12, 0.80);
  cabinShape.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.16,
    bevelEnabled: true,
    bevelThickness: 0.13,
    bevelSize: 0.035,
    bevelSegments: 4,
    curveSegments: 20
  });
  cabinGeo.translate(0, 0, -0.58);
  cabinGeo.rotateY(-Math.PI * 0.5);
  cabinGeo.computeVertexNormals();
  const cabinGlass = new THREE.Mesh(cabinGeo, glassMat);
  cabinGlass.position.y = 0.015;
  cabinGlass.castShadow = true;
  bodyPivot.add(cabinGlass);

  // Subtle dark interior silhouette inside cockpit
  const cockpitCore = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.28, 1.18), darkTrimMat);
  cockpitCore.position.set(0, 0.80, 0.02);
  bodyPivot.add(cockpitCore);

  // Sculpted Recessed Side Air Intake Channels & Carbon Side Blades (zero awkward protruding spheres!)
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 0.78), carbonMat);
    intake.position.set(side * 0.96, 0.50, -0.34);
    intake.rotation.y = side * 0.07;
    bodyPivot.add(intake);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.16), bodyPaintMat);
    blade.position.set(side * 1.00, 0.52, -0.62);
    blade.rotation.y = side * 0.12;
    bodyPivot.add(blade);

    // Sleek wing-stalk side mirrors
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.055), carbonMat);
    stalk.position.set(side * 0.88, 0.80, 0.56);
    stalk.rotation.z = side * 0.20;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.068, 0.14), bodyPaintMat);
    housing.position.set(side * 0.98, 0.84, 0.54);
    bodyPivot.add(stalk, housing);
  }

  // --- 4. Carbon-Fiber Aero Splitter, Side Skirts, Recessed Louver Deck & Diffuser ---
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.055, 0.52), carbonMat);
  splitter.position.set(0, 0.20, 2.18);
  bodyPivot.add(splitter);

  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.18, 0.14), darkTrimMat);
  frontGrille.position.set(0, 0.33, 2.34);
  bodyPivot.add(frontGrille);

  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 2.22), carbonMat);
    skirt.position.set(side * 0.95, 0.22, 0.02);
    bodyPivot.add(skirt);
  }

  // Recessed Matte Obsidian Rear Fascia Panel (high contrast framing for the blazing crimson LED lightbar!)
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.38, 0.12), darkTrimMat);
  rearFascia.position.set(0, 0.56, -2.26);
  bodyPivot.add(rearFascia);

  // Sculpted carbon rear diffuser + aero vertical strakes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 0.32), carbonMat);
  diffuser.position.set(0, 0.26, -2.20);
  bodyPivot.add(diffuser);
  for (const fx of [-0.66, -0.34, 0.0, 0.34, 0.66]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.19, 0.34), carbonMat);
    fin.position.set(fx, 0.25, -2.25);
    bodyPivot.add(fin);
  }

  // Dark slatted mid-engine cooling louvers along fastback spine
  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.96 - i * 0.04, 0.024, 0.12), darkTrimMat);
    louver.position.set(0, 0.99 - i * 0.048, -1.04 - i * 0.22);
    louver.rotation.x = 0.24;
    bodyPivot.add(louver);
  }

  // Active Carbon Swan-Neck Rear Aero Lip Spoiler
  const activeWingGroup = new THREE.Group();
  activeWingGroup.position.set(0, 0.83, -2.14);
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.038, 0.25), carbonMat);
  wingBlade.position.set(0, 0.065, -0.05);
  wingBlade.castShadow = true;
  activeWingGroup.add(wingBlade);
  for (const sx of [-0.52, 0.52]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.12), darkTrimMat);
    pylon.position.set(sx, 0.015, -0.02);
    activeWingGroup.add(pylon);
  }
  bodyPivot.add(activeWingGroup);

  // Quad Brushed-Titanium Exhaust Barrels + Golden Overdrive Heat Plume
  const exhaustGlows = [];
  for (const ex of [-0.48, -0.32, 0.32, 0.48]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.20, 14, 1, true), exhaustMat);
    pipe.rotation.x = Math.PI * 0.5;
    pipe.position.set(ex, 0.31, -2.32);
    bodyPivot.add(pipe);
  }
  for (const ex of [-0.40, 0.40]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.62, 12, 1, true), boostGlowMat);
    flame.rotation.x = -Math.PI * 0.5;
    flame.position.set(ex, 0.31, -2.62);
    flame.userData.skipWireframe = true;
    bodyPivot.add(flame);
    exhaustGlows.push(flame);
  }

  // --- 5. UNMISTAKABLE BLAZING FULL-WIDTH HDR CRIMSON LED TAIL LIGHTBAR ---
  const tailBarOuter = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.075, 0.06), tailLightMat);
  tailBarOuter.position.set(0, 0.67, -2.31);
  bodyPivot.add(tailBarOuter);

  const tailBarCore = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.028, 0.068), tailCoreMat);
  tailBarCore.position.set(0, 0.67, -2.32);
  bodyPivot.add(tailBarCore);

  // Signature twin corner brake pods flanking the rear fascia
  for (const side of [-1, 1]) {
    const cornerTail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.095, 0.065), tailLightMat);
    cornerTail.position.set(side * 0.72, 0.61, -2.30);
    cornerTail.rotation.z = side * -0.16;
    bodyPivot.add(cornerTail);
  }

  // Twin swept LED headlights + golden amber DRLs
  for (const side of [-1, 1]) {
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.26), darkTrimMat);
    hlHousing.position.set(side * 0.70, 0.55, 2.12);
    hlHousing.rotation.y = side * -0.24;
    hlHousing.rotation.x = 0.20;
    bodyPivot.add(hlHousing);

    const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.048, 0.06), headLightMat);
    hlLens.position.set(side * 0.70, 0.55, 2.25);
    hlLens.rotation.y = side * -0.24;
    bodyPivot.add(hlLens);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.05), drlMat);
    drl.position.set(side * 0.71, 0.505, 2.26);
    drl.rotation.y = side * -0.24;
    bodyPivot.add(drl);
  }

  // Ground contact AO shadow + warm headlight & crimson taillight tarmac bounce decals
  const contactShadowTex = createGlowDecalTexture(0, 0, 0, 0.88);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.65, 5.25),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.86, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI * 0.5;
  contactShadow.position.set(0, 0.016, 0.0);
  contactShadow.userData.skipWireframe = true;
  root.add(contactShadow);

  const tailGlowTex = createGlowDecalTexture(255, 34, 24, 0.68);
  const tailRoadGlowMat = new THREE.MeshBasicMaterial({
    map: tailGlowTex,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const tailRoadGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.2), tailRoadGlowMat);
  tailRoadGlow.rotation.x = -Math.PI * 0.5;
  tailRoadGlow.position.set(0, 0.024, -3.55);
  tailRoadGlow.userData.skipWireframe = true;
  root.add(tailRoadGlow);

  const headGlowTex = createGlowDecalTexture(255, 232, 192, 0.52);
  const headRoadGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 10.0),
    new THREE.MeshBasicMaterial({
      map: headGlowTex,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  headRoadGlow.rotation.x = -Math.PI * 0.5;
  headRoadGlow.position.set(0, 0.022, 6.4);
  headRoadGlow.userData.skipWireframe = true;
  root.add(headRoadGlow);

  const rearBounceLight = new THREE.PointLight(0xff3420, 3.8, 10.5, 1.75);
  rearBounceLight.position.set(0, 0.74, -2.85);
  bodyPivot.add(rearBounceLight);

  // --- 6. Four Deep-Dish 10-Spoke Concave Alloy Wheels (Seated Precisely on y = 0.000!) ---
  const wheelRadiusFront = 0.355;
  const wheelRadiusRear = 0.375;
  const wheelConfigs = [
    { name: 'FL', x:  0.94, y: wheelRadiusFront, z:  1.38, r: wheelRadiusFront, w: 0.28, front: true,  left: true },
    { name: 'FR', x: -0.94, y: wheelRadiusFront, z:  1.38, r: wheelRadiusFront, w: 0.28, front: true,  left: false },
    { name: 'RL', x:  0.97, y: wheelRadiusRear,  z: -1.30, r: wheelRadiusRear,  w: 0.33, front: false, left: true },
    { name: 'RR', x: -0.97, y: wheelRadiusRear,  z: -1.30, r: wheelRadiusRear,  w: 0.33, front: false, left: false }
  ];

  const wellGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.38, 16);
  wellGeo.rotateZ(Math.PI * 0.5);
  const wheels = [];
  for (const wc of wheelConfigs) {
    const well = new THREE.Mesh(wellGeo, darkTrimMat);
    well.position.set(wc.x * 0.90, wc.y + 0.02, wc.z);
    bodyPivot.add(well);

    const { wheelRoot, spinGroup } = createWheelAssembly(wc.r, wc.w, wc.front, wheelMats);
    wheelRoot.position.set(wc.x, wc.y, wc.z);
    if (!wc.left) wheelRoot.scale.x = -1;
    root.add(wheelRoot);
    wheels.push({ ...wc, root: wheelRoot, spin: spinGroup });
  }

  // --- 7. Dynamic Crimson LED Taillight Drift Ribbons ---
  const TRAIL_SEGS = 28;
  function createTaillightRibbon() {
    const pos = new Float32Array(TRAIL_SEGS * 2 * 3);
    const uvs = new Float32Array(TRAIL_SEGS * 2 * 2);
    const idx = [];
    for (let i = 0; i < TRAIL_SEGS; i++) {
      const t = i / (TRAIL_SEGS - 1);
      uvs[i * 4 + 0] = t;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = t;
      uvs[i * 4 + 3] = 1;
      if (i < TRAIL_SEGS - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uOpacity: { value: 0.0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float along = pow(1.0 - vUv.x, 1.85);
          float across = sin(vUv.y * 3.14159265);
          vec3 col = mix(vec3(3.0, 0.14, 0.08), vec3(4.5, 0.72, 0.24), across * along);
          gl_FragColor = vec4(col, along * across * uOpacity);
        }
      `
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.userData.skipWireframe = true;
    return { mesh, geo, mat, history: Array.from({ length: TRAIL_SEGS }, () => new THREE.Vector3()) };
  }

  const ribbonL = createTaillightRibbon();
  const ribbonR = createTaillightRibbon();
  const ribbonGroup = new THREE.Group();
  ribbonGroup.add(ribbonL.mesh, ribbonR.mesh);
  let ribbonSeeded = false;
  let wheelSpinAngle = 0;

  const _wPosL = new THREE.Vector3();
  const _wPosR = new THREE.Vector3();

  function setFinish(nextKey) {
    const f = GT_FINISHES.find((item) => item.key === nextKey) || GT_FINISHES[0];
    bodyPaintMat.color.setHex(f.bodyHex);
    bodyPaintMat.metalness = f.metalness;
    bodyPaintMat.roughness = f.roughness;
    bodyPaintMat.clearcoat = f.clearcoat;
    caliperMat.color.setHex(f.caliperHex);
    return f;
  }

  function resetRibbons() {
    ribbonSeeded = false;
    ribbonL.mat.uniforms.uOpacity.value = 0;
    ribbonR.mat.uniforms.uOpacity.value = 0;
  }

  function updateVisuals(dt, state) {
    const {
      x = 0,
      z = 0,
      yaw = 0,
      speed = 0,
      steerAngle = 0,
      pitch = 0,
      roll = 0,
      heave = 0,
      braking = false,
      boosting = false,
      driftIntensity = 0
    } = state;

    root.position.set(x, 0, z);
    root.rotation.set(0, yaw, 0);

    bodyPivot.position.y = heave;
    bodyPivot.rotation.x = pitch;
    bodyPivot.rotation.z = roll;

    const targetWing = braking ? 0.34 : THREE.MathUtils.clamp((speed - 22) / 36, 0, 1) * 0.16;
    activeWingGroup.rotation.x += (targetWing - activeWingGroup.rotation.x) * Math.min(1, dt * 8.0);

    wheelSpinAngle += (speed / wheelRadiusFront) * dt;
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      w.spin.rotation.x = wheelSpinAngle * (wheelRadiusFront / w.r);
      if (w.front) w.root.rotation.y = steerAngle;
    }

    const brakeBoost = braking ? 1.55 : 1.0;
    tailLightMat.color.setRGB(6.2 * brakeBoost, 0.34 * brakeBoost, 0.22 * brakeBoost);
    tailRoadGlowMat.opacity = braking ? 0.96 : 0.72;
    rearBounceLight.intensity = boosting ? 7.8 : (braking ? 6.2 : 3.8);
    rearBounceLight.color.setHex(boosting ? 0xff7b28 : 0xff3220);

    const bAlpha = boosting ? (0.72 + Math.sin(performance.now() * 0.045) * 0.16) : 0.0;
    boostGlowMat.opacity += (bAlpha - boostGlowMat.opacity) * Math.min(1, dt * 14);
    const fStretch = 0.7 + boostGlowMat.opacity * 1.15;
    for (let i = 0; i < exhaustGlows.length; i++) {
      exhaustGlows[i].visible = boostGlowMat.opacity > 0.02;
      exhaustGlows[i].scale.set(1, fStretch, 1);
    }

    root.updateMatrixWorld(true);
    _wPosL.set( 0.76, 0.67 + heave, -2.33).applyMatrix4(root.matrixWorld);
    _wPosR.set(-0.76, 0.67 + heave, -2.33).applyMatrix4(root.matrixWorld);

    const ribbons = [
      { r: ribbonL, pt: _wPosL },
      { r: ribbonR, pt: _wPosR }
    ];
    for (const { r, pt } of ribbons) {
      if (!ribbonSeeded) {
        for (let i = 0; i < TRAIL_SEGS; i++) r.history[i].copy(pt);
      } else {
        for (let i = TRAIL_SEGS - 1; i > 0; i--) r.history[i].copy(r.history[i - 1]);
        r.history[0].copy(pt);
      }
      const arr = r.geo.attributes.position.array;
      const halfH = 0.036 + driftIntensity * 0.022;
      for (let i = 0; i < TRAIL_SEGS; i++) {
        const p = r.history[i];
        arr[i * 6 + 0] = p.x;
        arr[i * 6 + 1] = p.y - halfH;
        arr[i * 6 + 2] = p.z;
        arr[i * 6 + 3] = p.x;
        arr[i * 6 + 4] = p.y + halfH;
        arr[i * 6 + 5] = p.z;
      }
      r.geo.attributes.position.needsUpdate = true;
      const targetOp = THREE.MathUtils.clamp((speed - 14) / 28, 0, 1) * (0.28 + driftIntensity * 0.45 + (braking ? 0.25 : 0));
      r.mat.uniforms.uOpacity.value += (targetOp - r.mat.uniforms.uOpacity.value) * Math.min(1, dt * 8);
    }
    ribbonSeeded = true;
  }

  return {
    root,
    ribbonGroup,
    setFinish,
    resetRibbons,
    updateVisuals
  };
}
