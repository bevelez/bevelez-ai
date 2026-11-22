import * as THREE from 'three';

// -----------------------------------------------------------------------------
// Procedural Track Paddle Texture (Scrolling Deep-Lug Snowmobile Track)
// -----------------------------------------------------------------------------

function createTrackLugTexture() {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lugBand = Math.sin(v * Math.PI * 16.0);
    const isLug = lugBand > 0.25 ? 1 : 0;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const u = x / w;
      // Track drive windows on left/right + thick rubber cleat bars
      const isWindow = (u > 0.22 && u < 0.34) || (u > 0.66 && u < 0.78);
      const val = isWindow && !isLug ? 14 : isLug ? 62 : 30;
      // Subtle frosted snow packed between cleats
      const snowDust = !isLug && !isWindow && ((x * 7 + y * 13) % 19 === 0) ? 95 : 0;
      data[idx] = Math.min(255, val + snowDust);
      data[idx + 1] = Math.min(255, val + snowDust + (snowDust > 0 ? 10 : 0));
      data[idx + 2] = Math.min(255, val + snowDust + (snowDust > 0 ? 22 : 0));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// -----------------------------------------------------------------------------
// Diegetic Glowing Amber Cockpit Tachometer CanvasTexture
// -----------------------------------------------------------------------------

class CockpitDashDisplay {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 128;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this._lastUpdate = -1;
    this.draw(0, 0.5, 0, false);
  }

  draw(speedKmh, rpmNorm, boostNorm, drifting) {
    const ctx = this.ctx;
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle recessed bezel border
    ctx.strokeStyle = 'rgba(255, 168, 72, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 120);

    // Swept LED RPM bar segments along top
    const segs = 16;
    const activeSegs = Math.round(Math.min(1, Math.max(0, rpmNorm)) * segs);
    for (let i = 0; i < segs; i++) {
      const sx = 16 + i * 14;
      const sy = 16 + Math.pow((i - 7.5) / 8, 2) * 8;
      const sh = 18;
      if (i < activeSegs) {
        ctx.fillStyle = i >= 13 ? '#ff3a22' : i >= 10 ? '#ff8b28' : '#ffc252';
      } else {
        ctx.fillStyle = 'rgba(255, 178, 92, 0.12)';
      }
      ctx.fillRect(sx, sy, 10, sh);
    }

    // Center crisp amber digital speedometer
    ctx.fillStyle = '#ffcb74';
    ctx.font = '700 48px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.round(speedKmh)).padStart(3, '0'), 128, 74);

    ctx.fillStyle = 'rgba(255, 198, 120, 0.72)';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('KM/H', 128, 106);

    // Left Boost Gauge vertical bar
    ctx.fillStyle = 'rgba(84, 210, 255, 0.16)';
    ctx.fillRect(16, 48, 14, 62);
    const bH = Math.round(Math.min(1, Math.max(0, boostNorm)) * 62);
    ctx.fillStyle = '#5ee0ff';
    ctx.fillRect(16, 48 + (62 - bH), 14, bH);

    // Right Carve / Drift status pill
    ctx.fillStyle = drifting ? '#ff6422' : 'rgba(255, 168, 72, 0.15)';
    ctx.fillRect(212, 54, 28, 18);
    ctx.fillStyle = drifting ? '#ffffff' : 'rgba(255, 196, 120, 0.45)';
    ctx.font = '700 10px monospace';
    ctx.fillText('CRV', 226, 64);

    // Whitepine micro tag
    ctx.fillStyle = 'rgba(255, 184, 110, 0.52)';
    ctx.font = '600 9px monospace';
    ctx.fillText('TURBO', 226, 94);

    this.texture.needsUpdate = true;
  }
}

// -----------------------------------------------------------------------------
// Procedural Zero-Blender Geometry Builders
// -----------------------------------------------------------------------------

function createCoilOverShockGeometry() {
  // LatheGeometry profile combining shock reservoir, machined coil rings & damper rod
  const pts = [
    new THREE.Vector2(0.014, 0.0),
    new THREE.Vector2(0.016, 0.12),
    new THREE.Vector2(0.036, 0.13),
    new THREE.Vector2(0.022, 0.15),
    new THREE.Vector2(0.044, 0.18),
    new THREE.Vector2(0.024, 0.21),
    new THREE.Vector2(0.044, 0.24),
    new THREE.Vector2(0.024, 0.27),
    new THREE.Vector2(0.044, 0.30),
    new THREE.Vector2(0.024, 0.33),
    new THREE.Vector2(0.044, 0.36),
    new THREE.Vector2(0.024, 0.39),
    new THREE.Vector2(0.044, 0.42),
    new THREE.Vector2(0.034, 0.45),
    new THREE.Vector2(0.034, 0.56),
    new THREE.Vector2(0.018, 0.58),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  return geo;
}

function createDriveSprocketGeometry() {
  // LatheGeometry ribbed performance snowmobile track bogie / sprocket wheel
  const pts = [
    new THREE.Vector2(0.03, -0.055),
    new THREE.Vector2(0.115, -0.055),
    new THREE.Vector2(0.135, -0.035),
    new THREE.Vector2(0.125, -0.015),
    new THREE.Vector2(0.142, 0.0),
    new THREE.Vector2(0.125, 0.015),
    new THREE.Vector2(0.135, 0.035),
    new THREE.Vector2(0.115, 0.055),
    new THREE.Vector2(0.03, 0.055),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

function createMountainSkiGeometry() {
  // Side profile of a curved deep-powder mountain ski (oriented along -Z forward)
  const shape = new THREE.Shape();
  shape.moveTo(-0.56, 0.03);
  shape.lineTo(0.32, 0.025);
  shape.quadraticCurveTo(0.56, 0.035, 0.68, 0.22);
  shape.lineTo(0.62, 0.245);
  shape.quadraticCurveTo(0.49, 0.09, 0.30, 0.075);
  shape.lineTo(-0.54, 0.072);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.19,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  // Center extrusion width & rotate so +X profile runs along -Z forward
  geo.translate(0, 0, -0.095);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function createAerodynamicCowlingGeometry() {
  // Aggressive sloped stealth snowmobile hood side silhouette (extruded laterally)
  const shape = new THREE.Shape();
  shape.moveTo(-0.34, 0.42); // Rear dash join
  shape.lineTo(0.42, 0.42);  // Lower bellypan forward
  shape.lineTo(0.76, 0.56);  // Sharp nose under-beak
  shape.lineTo(0.70, 0.72);  // LED headlamp brow
  shape.lineTo(0.18, 0.90);  // Hood ridge crest
  shape.lineTo(-0.26, 0.94); // Cockpit cowl edge
  shape.lineTo(-0.38, 0.66); // Knee bolster cut
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.54,
    bevelEnabled: true,
    bevelThickness: 0.085,
    bevelSize: 0.065,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.27);
  geo.rotateY(Math.PI / 2);
  // Subtle forward nose taper on vertices
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i); // forward is negative Z
    const y = pos.getY(i);
    const noseFactor = THREE.MathUtils.clamp((-z - 0.1) / 0.85, 0, 1);
    const taper = 1.0 - noseFactor * 0.46;
    const crownTaper = 1.0 - THREE.MathUtils.clamp((y - 0.72) / 0.3, 0, 1) * 0.24;
    pos.setX(i, pos.getX(i) * taper * crownTaper);
  }
  geo.computeVertexNormals();
  return geo;
}

function createTunnelGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-1.36, 0.54);
  shape.lineTo(0.28, 0.48);
  shape.lineTo(0.28, 0.68);
  shape.lineTo(-0.35, 0.68);
  shape.lineTo(-1.32, 0.63);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.23);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function createSculptedSeatGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.92, 0.64);
  shape.lineTo(-0.08, 0.64);
  shape.quadraticCurveTo(0.10, 0.86, -0.06, 0.94); // Fuel tank knee rise
  shape.quadraticCurveTo(-0.36, 0.84, -0.68, 0.89); // Rider saddle dip
  shape.quadraticCurveTo(-0.88, 0.88, -0.94, 0.72);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.30,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.15);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function createTrackBeltGeometry() {
  // Rounded stadium/pill loop wrapping front & rear sprockets
  const shape = new THREE.Shape();
  const r = 0.165;
  shape.absarc(-0.98, 0.18, r, Math.PI * 0.5, Math.PI * 1.5, false);
  shape.absarc(0.32, 0.22, r * 1.08, -Math.PI * 0.5, Math.PI * 0.5, false);
  shape.closePath();

  // Inner cutout hole for hollow real snowmobile track silhouette
  const hole = new THREE.Path();
  hole.absarc(-0.98, 0.18, r - 0.045, Math.PI * 0.5, Math.PI * 1.5, false);
  hole.absarc(0.32, 0.22, r * 1.08 - 0.045, -Math.PI * 0.5, Math.PI * 0.5, false);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelEnabled: false,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.21);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function createWindshieldGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.27, 0.0);
  shape.lineTo(0.27, 0.0);
  shape.quadraticCurveTo(0.24, 0.22, 0.16, 0.34);
  shape.quadraticCurveTo(0.0, 0.39, -0.16, 0.34);
  shape.quadraticCurveTo(-0.24, 0.22, -0.27, 0.0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  // Curve the windshield subtly around the cockpit
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z + x * x * 1.15);
  }
  geo.computeVertexNormals();
  return geo;
}

// -----------------------------------------------------------------------------
// Complete Procedural Mountain Snowmobile + Leaning Backcountry Rider
// -----------------------------------------------------------------------------

export class MountainSled {
  constructor(scene) {
    this.root = new THREE.Group();
    this.chassis = new THREE.Group();
    this.root.add(this.chassis);

    // Shared PBR Materials
    const cowlingWhiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9e1ea,
      roughness: 0.26,
      metalness: 0.14,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x161a21,
      roughness: 0.48,
      metalness: 0.38,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: 0x8e9aa8,
      roughness: 0.32,
      metalness: 0.82,
    });
    const accentOrangeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4531c,
      roughness: 0.28,
      metalness: 0.22,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    });
    const seatMat = new THREE.MeshStandardMaterial({
      color: 0x191d24,
      roughness: 0.84,
      metalness: 0.05,
    });
    const windshieldMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b131e,
      roughness: 0.07,
      metalness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    });

    // 1) Aluminum Tunnel + Running Boards
    const tunnelMesh = new THREE.Mesh(createTunnelGeometry(), aluminumMat);
    tunnelMesh.castShadow = true;
    tunnelMesh.receiveShadow = true;
    this.chassis.add(tunnelMesh);

    const boardGeo = new THREE.BoxGeometry(0.14, 0.03, 1.38);
    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(boardGeo, carbonMat);
      board.position.set(side * 0.31, 0.50, 0.46);
      board.castShadow = true;
      this.chassis.add(board);

      // Serrated aluminum grip strip along running board edge
      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.038, 1.32),
        aluminumMat
      );
      grip.position.set(side * 0.37, 0.51, 0.46);
      this.chassis.add(grip);
    }

    // 2) Aerodynamic Beveled Cowling + Alpine Accent Panels
    const hoodMesh = new THREE.Mesh(createAerodynamicCowlingGeometry(), cowlingWhiteMat);
    hoodMesh.position.set(0, 0.06, -0.52);
    hoodMesh.castShadow = true;
    hoodMesh.receiveShadow = true;
    this.chassis.add(hoodMesh);

    // Side carbon cheek fairings & alpine burnt-orange speed stripes
    const cheekGeo = new THREE.BoxGeometry(0.12, 0.28, 0.76);
    const stripeGeo = new THREE.BoxGeometry(0.05, 0.08, 0.86);
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, carbonMat);
      cheek.position.set(side * 0.29, 0.64, -0.66);
      cheek.rotation.y = side * -0.22;
      cheek.rotation.z = side * 0.14;
      cheek.castShadow = true;
      this.chassis.add(cheek);

      const stripe = new THREE.Mesh(stripeGeo, accentOrangeMat);
      stripe.position.set(side * 0.30, 0.78, -0.68);
      stripe.rotation.y = side * -0.24;
      stripe.rotation.x = 0.16;
      this.chassis.add(stripe);
    }

    // Nose ski-guard bumper hoop (TubeGeometry)
    const frontBumperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.52, -0.96),
      new THREE.Vector3(-0.30, 0.56, -1.32),
      new THREE.Vector3(0.0, 0.60, -1.42),
      new THREE.Vector3(0.30, 0.56, -1.32),
      new THREE.Vector3(0.34, 0.52, -0.96),
    ]);
    const frontBumper = new THREE.Mesh(
      new THREE.TubeGeometry(frontBumperCurve, 20, 0.022, 8, false),
      accentOrangeMat
    );
    frontBumper.castShadow = true;
    this.chassis.add(frontBumper);

    // Rear grab bumper & backcountry cargo rack (TubeGeometry)
    const rearRackCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, 0.62, 0.72),
      new THREE.Vector3(-0.24, 0.66, 1.38),
      new THREE.Vector3(0.0, 0.66, 1.46),
      new THREE.Vector3(0.24, 0.66, 1.38),
      new THREE.Vector3(0.24, 0.62, 0.72),
    ]);
    const rearRack = new THREE.Mesh(
      new THREE.TubeGeometry(rearRackCurve, 22, 0.02, 8, false),
      carbonMat
    );
    rearRack.castShadow = true;
    this.chassis.add(rearRack);

    // Rear rubber snow-flap
    const flapMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.44, 0.03),
      carbonMat
    );
    flapMesh.position.set(0, 0.38, 1.40);
    flapMesh.rotation.x = 0.28;
    flapMesh.castShadow = true;
    this.chassis.add(flapMesh);

    // 3) Sculpted Mountain Saddle Seat
    const seatMesh = new THREE.Mesh(createSculptedSeatGeometry(), seatMat);
    seatMesh.position.set(0, 0.02, 0.04);
    seatMesh.castShadow = true;
    seatMesh.receiveShadow = true;
    this.chassis.add(seatMesh);

    // Orange alpine saddle side piping
    for (const side of [-1, 1]) {
      const piping = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.055, 0.72),
        accentOrangeMat
      );
      piping.position.set(side * 0.18, 0.74, 0.44);
      this.chassis.add(piping);
    }

    // 4) Dark Tinted Swept Windshield
    const windshield = new THREE.Mesh(createWindshieldGeometry(), windshieldMat);
    windshield.position.set(0, 0.95, -0.82);
    windshield.rotation.x = -0.46;
    this.chassis.add(windshield);

    // 5) Glowing Amber Cockpit Tachometer & Digital Speedo Gauge (prominent in FPV Cam!)
    this.dashDisplay = new CockpitDashDisplay();
    const dashBezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.30, 0.155, 0.055),
      carbonMat
    );
    dashBezel.position.set(0, 1.155, -0.66);
    dashBezel.rotation.x = -0.32;
    this.chassis.add(dashBezel);

    const dashScreenMat = new THREE.MeshStandardMaterial({
      map: this.dashDisplay.texture,
      emissive: new THREE.Color(0xffaa44),
      emissiveMap: this.dashDisplay.texture,
      emissiveIntensity: 1.85,
      roughness: 0.2,
      metalness: 0.05,
    });
    const dashScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.265, 0.13),
      dashScreenMat
    );
    dashScreen.position.set(0, 1.162, -0.631);
    dashScreen.rotation.x = -0.32;
    this.chassis.add(dashScreen);

    // 6) Dual Crisp HDR LED Headlamps + Crimson Rear LED Brake Bar
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xdcf2ff),
      emissiveIntensity: 3.4, // Exceeds 1.08 selective bloom threshold cleanly!
      roughness: 0.1,
    });
    const ledHousingGeo = new THREE.BoxGeometry(0.18, 0.068, 0.045);
    this.headlightAnchors = [];
    for (const side of [-1, 1]) {
      const housing = new THREE.Mesh(
        new THREE.BoxGeometry(0.21, 0.095, 0.07),
        carbonMat
      );
      housing.position.set(side * 0.18, 0.77, -1.24);
      housing.rotation.y = side * -0.22;
      this.chassis.add(housing);

      const lens = new THREE.Mesh(ledHousingGeo, this.headlightMat);
      lens.position.set(side * 0.18, 0.77, -1.265);
      lens.rotation.y = side * -0.22;
      this.chassis.add(lens);
      this.headlightAnchors.push(lens);
    }

    // Crimson rear LED brake bar (brightens sharply when carving / braking!)
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0xff2818,
      emissive: new THREE.Color(0xff1e12),
      emissiveIntensity: 2.4,
      roughness: 0.15,
    });
    const brakeBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.052, 0.04),
      this.brakeLightMat
    );
    brakeBar.position.set(0, 0.67, 1.35);
    this.chassis.add(brakeBar);

    // 7) Steering Handlebars, Riser, Handguards & Mountain Grab Strap
    this.handlebarPivot = new THREE.Group();
    this.handlebarPivot.position.set(0, 0.92, -0.44);
    this.chassis.add(this.handlebarPivot);

    const riser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.032, 0.24, 10),
      aluminumMat
    );
    riser.position.set(0, 0.08, -0.02);
    riser.rotation.x = 0.26;
    this.handlebarPivot.add(riser);

    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.39, 0.19, 0.05),
      new THREE.Vector3(-0.22, 0.22, 0.0),
      new THREE.Vector3(0.0, 0.20, -0.02),
      new THREE.Vector3(0.22, 0.22, 0.0),
      new THREE.Vector3(0.39, 0.19, 0.05),
    ]);
    const barMesh = new THREE.Mesh(
      new THREE.TubeGeometry(barCurve, 24, 0.018, 8, false),
      carbonMat
    );
    this.handlebarPivot.add(barMesh);

    // Mountain grab strap arch (low profile so glowing amber cockpit tach stays 100% unobstructed in FPV!)
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, 0.205, -0.01),
      new THREE.Vector3(0.0, 0.258, -0.005),
      new THREE.Vector3(0.11, 0.205, -0.01),
    ]);
    const strapMesh = new THREE.Mesh(
      new THREE.TubeGeometry(strapCurve, 12, 0.011, 6, false),
      accentOrangeMat
    );
    this.handlebarPivot.add(strapMesh);

    // Sculpted Curved Handguards, Rubber Grips & Brake Lever
    const guardShape = new THREE.Shape();
    guardShape.moveTo(-0.075, -0.028);
    guardShape.quadraticCurveTo(0.0, -0.042, 0.075, -0.02);
    guardShape.quadraticCurveTo(0.088, 0.018, 0.055, 0.042);
    guardShape.quadraticCurveTo(0.0, 0.052, -0.068, 0.032);
    guardShape.closePath();
    const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });

    for (const side of [-1, 1]) {
      const guard = new THREE.Mesh(guardGeo, carbonMat);
      guard.position.set(side * 0.30, 0.215, -0.042);
      guard.rotation.y = side * -0.28;
      guard.rotation.x = -0.18;
      this.handlebarPivot.add(guard);

      const guardTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.016, 0.022),
        accentOrangeMat
      );
      guardTrim.position.set(side * 0.30, 0.252, -0.036);
      guardTrim.rotation.y = side * -0.28;
      this.handlebarPivot.add(guardTrim);

      // Heated handlebar rubber grip
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.023, 0.023, 0.13, 10),
        seatMat
      );
      grip.rotation.z = Math.PI / 2;
      grip.rotation.y = side * -0.26;
      grip.position.set(side * 0.32, 0.20, 0.025);
      this.handlebarPivot.add(grip);
    }

    // 8) Articulated Front A-Arms, Lathe Coil-Over Shocks & Twin Powder Skis
    this.skiPivots = [];
    this.shockMeshes = [];
    const skiGeo = createMountainSkiGeometry();
    const shockGeo = createCoilOverShockGeometry();
    const skiLoopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.16, -0.54),
      new THREE.Vector3(0, 0.28, -0.68),
      new THREE.Vector3(0, 0.21, -0.73),
      new THREE.Vector3(0, 0.08, -0.58),
    ]);
    const skiLoopGeo = new THREE.TubeGeometry(skiLoopCurve, 14, 0.015, 6, false);

    for (const side of [-1, 1]) {
      // Upper & lower A-arm struts
      for (const armY of [0.30, 0.44]) {
        const strut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.016, 0.46, 8),
          carbonMat
        );
        strut.position.set(side * 0.43, armY, -1.04);
        strut.rotation.z = Math.PI / 2 + side * 0.18;
        strut.castShadow = true;
        this.chassis.add(strut);
      }

      // LatheGeometry coil-over shock angled from upper frame to lower spindle
      const shock = new THREE.Mesh(shockGeo, accentOrangeMat);
      shock.position.set(side * 0.55, 0.24, -1.04);
      shock.rotation.z = side * 0.42;
      shock.castShadow = true;
      this.chassis.add(shock);
      this.shockMeshes.push(shock);

      // Spindle upright
      const spindle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.03, 0.34, 8),
        aluminumMat
      );
      spindle.position.set(side * 0.64, 0.28, -1.06);
      this.chassis.add(spindle);

      // Articulated Mountain Ski Pivot (steers + edge-banks!)
      const skiPivot = new THREE.Group();
      skiPivot.position.set(side * 0.64, 0.02, -1.10);
      this.chassis.add(skiPivot);

      const skiMesh = new THREE.Mesh(skiGeo, carbonMat);
      skiMesh.castShadow = true;
      skiMesh.receiveShadow = true;
      skiPivot.add(skiMesh);

      const skiLoop = new THREE.Mesh(skiLoopGeo, accentOrangeMat);
      skiPivot.add(skiLoop);

      this.skiPivots.push(skiPivot);
    }

    // 9) Articulated Rear Track Skid, Lathe Drive Sprockets & Scrolling Deep-Lug Track
    this.trackGroup = new THREE.Group();
    this.trackGroup.position.set(0, 0.02, 0.22);
    this.chassis.add(this.trackGroup);

    this.trackTex = createTrackLugTexture();
    const trackMat = new THREE.MeshStandardMaterial({
      map: this.trackTex,
      roughness: 0.9,
      metalness: 0.05,
    });
    const trackBelt = new THREE.Mesh(createTrackBeltGeometry(), trackMat);
    trackBelt.castShadow = true;
    trackBelt.receiveShadow = true;
    this.trackGroup.add(trackBelt);

    // LatheGeometry drive sprockets & bogie wheels inside the track
    const sprocketGeo = createDriveSprocketGeometry();
    this.sprockets = [];
    const wheelConfigs = [
      { z: -0.32, y: 0.22, s: 1.05 },
      { z: 0.98, y: 0.18, s: 0.96 },
      { z: 0.34, y: 0.15, s: 0.72 },
    ];
    for (const wc of wheelConfigs) {
      for (const side of [-1, 1]) {
        const wMesh = new THREE.Mesh(sprocketGeo, aluminumMat);
        wMesh.position.set(side * 0.13, wc.y, wc.z);
        wMesh.scale.setScalar(wc.s);
        this.trackGroup.add(wMesh);
        this.sprockets.push(wMesh);
      }
    }

    // Rear skid suspension rails
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.075, 1.24),
        accentOrangeMat
      );
      rail.position.set(side * 0.16, 0.15, 0.34);
      this.trackGroup.add(rail);
    }

    // 10) Leaning Backcountry Rider Silhouette (Winter Shell, Helmet & Reflective Goggles)
    this.riderPivot = new THREE.Group();
    this.riderPivot.position.set(0, 0.86, 0.26);
    this.chassis.add(this.riderPivot);

    const jacketMat = new THREE.MeshStandardMaterial({
      color: 0x1b2938,
      roughness: 0.78,
      metalness: 0.06,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: 0x12161c,
      roughness: 0.86,
      metalness: 0.04,
    });
    const helmetMat = new THREE.MeshPhysicalMaterial({
      color: 0x181c22,
      roughness: 0.18,
      metalness: 0.25,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const goggleMat = new THREE.MeshPhysicalMaterial({
      color: 0xff8428,
      emissive: new THREE.Color(0x3a1c08),
      emissiveIntensity: 0.4,
      roughness: 0.05,
      metalness: 0.88,
      clearcoat: 1.0,
    });

    // Lower legs & boots planted on running boards
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.088, 0.28, 6, 10),
        pantsMat
      );
      thigh.position.set(side * 0.21, -0.08, -0.04);
      thigh.rotation.x = 0.82;
      thigh.rotation.z = side * -0.18;
      thigh.castShadow = true;
      this.riderPivot.add(thigh);

      const shin = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.078, 0.28, 6, 10),
        pantsMat
      );
      shin.position.set(side * 0.28, -0.26, -0.10);
      shin.rotation.x = -0.25;
      shin.castShadow = true;
      this.riderPivot.add(shin);
    }

    // Articulated upper body (hidden cleanly in FPV Cam so visor never clips!)
    this.riderUpper = new THREE.Group();
    this.riderPivot.add(this.riderUpper);

    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.175, 0.34, 6, 12),
      jacketMat
    );
    torso.position.set(0, 0.26, -0.08);
    torso.rotation.x = 0.34;
    torso.scale.set(1.12, 1.0, 0.82);
    torso.castShadow = true;
    this.riderUpper.add(torso);

    // Burnt-orange alpine expedition shoulder yoke + backpack
    const yoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.39, 0.14, 0.24),
      accentOrangeMat
    );
    yoke.position.set(0, 0.42, -0.13);
    yoke.rotation.x = 0.34;
    yoke.castShadow = true;
    this.riderUpper.add(yoke);

    const avyPack = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.34, 0.12),
      carbonMat
    );
    avyPack.position.set(0, 0.30, 0.08);
    avyPack.rotation.x = 0.34;
    avyPack.castShadow = true;
    this.riderUpper.add(avyPack);

    // Helmet + peak visor + reflective amber-iridium snow goggles
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 16, 14),
      helmetMat
    );
    helmet.position.set(0, 0.63, -0.19);
    helmet.scale.set(0.95, 1.02, 1.12);
    helmet.castShadow = true;
    this.riderUpper.add(helmet);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.022, 0.14),
      accentOrangeMat
    );
    visor.position.set(0, 0.72, -0.32);
    visor.rotation.x = 0.28;
    this.riderUpper.add(visor);

    const goggles = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.075, 0.06),
      goggleMat
    );
    goggles.position.set(0, 0.63, -0.31);
    this.riderUpper.add(goggles);

    // Arms reaching smoothly to grips
    for (const side of [-1, 1]) {
      const upperArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.062, 0.24, 6, 8),
        jacketMat
      );
      upperArm.position.set(side * 0.26, 0.36, -0.26);
      upperArm.rotation.x = 1.05;
      upperArm.rotation.z = side * -0.22;
      upperArm.castShadow = true;
      this.riderUpper.add(upperArm);

      const forearm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.052, 0.24, 6, 8),
        carbonMat
      );
      forearm.position.set(side * 0.31, 0.25, -0.49);
      forearm.rotation.x = 1.48;
      forearm.rotation.z = side * -0.12;
      this.riderUpper.add(forearm);
    }

    // Real-time SpotLight mounted to nose for dynamic near-field pine trunk & snow rock illumination
    this.spotLight = new THREE.SpotLight(0xd9f0ff, 22.0, 56.0, Math.PI * 0.24, 0.58, 1.35);
    this.spotLight.position.set(0, 0.88, -1.25);
    this.spotTarget = new THREE.Object3D();
    this.spotTarget.position.set(0, -1.4, -22.0);
    this.chassis.add(this.spotLight);
    this.chassis.add(this.spotTarget);
    this.spotLight.target = this.spotTarget;

    // Reusable world vectors
    this._headlightWorldPos = new THREE.Vector3();
    this._headlightWorldDir = new THREE.Vector3();
    this._rearTrackWorldPos = new THREE.Vector3();
    this._leftSkiWorldPos = new THREE.Vector3();
    this._rightSkiWorldPos = new THREE.Vector3();
    this._fpvEyeWorldPos = new THREE.Vector3();
    this._fpvLookWorldPos = new THREE.Vector3();

    this._dashTimer = 0;
    this._fpvMode = false;

    scene.add(this.root);
  }

  setFirstPersonMode(enabled) {
    this._fpvMode = enabled;
    this.riderUpper.visible = !enabled;
  }

  updateVisuals(state, dt, elapsed) {
    // Root world transform
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = state.heading;
    this.root.rotation.x = state.pitch;
    this.root.rotation.z = state.roll;

    // Chassis squat under turbo surge & suspension jounce on landings
    const targetSquat = state.turboActive ? 0.08 : 0.0;
    const bumpBounce = state.suspensionCompression || 0;
    this.chassis.position.y = -bumpBounce * 0.16;
    this.chassis.rotation.x = THREE.MathUtils.lerp(
      this.chassis.rotation.x,
      targetSquat + (state.grounded ? 0 : 0.12),
      Math.min(1, dt * 10)
    );

    // Steering handlebars & articulated front powder skis
    const steerAng = state.steerAngle * 0.46;
    this.handlebarPivot.rotation.y = steerAng;

    for (let i = 0; i < 2; i++) {
      const pivot = this.skiPivots[i];
      pivot.rotation.y = steerAng;
      // Edge-bank twin skis aggressively into deep powder turns!
      pivot.rotation.z = -state.steerAngle * 0.34;
      // Ski tip pitches up gracefully during mogul jumps
      pivot.rotation.x = state.grounded ? 0.02 : 0.22;
      pivot.position.y = 0.02 + bumpBounce * 0.12;
    }

    // Dynamic rear track pitch & scrolling lugs + spinning sprockets
    const trackSpeed = Math.max(0.5, state.speed * (state.turboActive ? 1.35 : 1.0));
    this.trackTex.offset.y -= trackSpeed * dt * 0.55;
    for (const sp of this.sprockets) {
      sp.rotation.x -= trackSpeed * dt * 2.4;
    }
    this.trackGroup.rotation.x = state.grounded ? -bumpBounce * 0.08 : -0.14;

    // Leaning backcountry rider counter-leaning into carves & tucking on turbo!
    const riderLeanZ = state.steerAngle * 0.38;
    const riderTuckX = state.turboActive ? 0.24 : state.grounded ? 0.04 : -0.14;
    this.riderPivot.rotation.z = THREE.MathUtils.lerp(
      this.riderPivot.rotation.z,
      riderLeanZ,
      Math.min(1, dt * 9)
    );
    this.riderUpper.rotation.x = THREE.MathUtils.lerp(
      this.riderUpper.rotation.x,
      riderTuckX + Math.sin(elapsed * 16) * (state.grounded ? 0.012 : 0.0),
      Math.min(1, dt * 8)
    );
    this.riderPivot.position.x = THREE.MathUtils.lerp(
      this.riderPivot.position.x,
      -state.steerAngle * 0.14,
      Math.min(1, dt * 8)
    );

    // Crimson rear brake bar spikes bright when braking or carving hard
    const brakeGlow = state.braking || state.driftFactor > 0.35 ? 4.2 : 2.3;
    this.brakeLightMat.emissiveIntensity = THREE.MathUtils.lerp(
      this.brakeLightMat.emissiveIntensity,
      brakeGlow,
      Math.min(1, dt * 12)
    );

    // Refresh diegetic amber cockpit dash at ~20Hz
    this._dashTimer += dt;
    if (this._dashTimer > 0.05) {
      this._dashTimer = 0;
      const kmh = state.speed * 3.6;
      const rpm = Math.min(1, state.speed / 44.0 + (state.turboActive ? 0.25 : 0));
      this.dashDisplay.draw(kmh, rpm, state.boost, state.driftFactor > 0.25);
    }

    this.root.updateMatrixWorld(true);
  }

  getWorldAnchors() {
    // Headlight origin & forward beam direction
    this._headlightWorldPos.set(0, 0.80, -1.28).applyMatrix4(this.chassis.matrixWorld);
    this._headlightWorldDir
      .set(0, -0.09, -1.0)
      .transformDirection(this.chassis.matrixWorld)
      .normalize();

    // Particle spawn points for roostertail & twin ski carving spray
    this._rearTrackWorldPos.set(0, 0.22, 1.24).applyMatrix4(this.chassis.matrixWorld);
    this._leftSkiWorldPos.set(-0.68, 0.08, -1.02).applyMatrix4(this.chassis.matrixWorld);
    this._rightSkiWorldPos.set(0.68, 0.08, -1.02).applyMatrix4(this.chassis.matrixWorld);

    // Helmet/Windshield FPV Cam anchors (framed cleanly over handlebars, glowing amber tach & windshield!)
    this._fpvEyeWorldPos.set(0, 1.43, 0.14).applyMatrix4(this.chassis.matrixWorld);
    this._fpvLookWorldPos.set(0, 1.15, -16.0).applyMatrix4(this.chassis.matrixWorld);

    return {
      headlightPos: this._headlightWorldPos,
      headlightDir: this._headlightWorldDir,
      rearTrackPos: this._rearTrackWorldPos,
      leftSkiPos: this._leftSkiWorldPos,
      rightSkiPos: this._rightSkiWorldPos,
      fpvEyePos: this._fpvEyeWorldPos,
      fpvLookPos: this._fpvLookWorldPos,
    };
  }
}
