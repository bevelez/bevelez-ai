// keyworlds/keyboard-stage.js — Sunlit Architectural Stone Cyclorama, Sculpted 3D Mechanical Keyboard & Retro Mini-CRT Desk Companion

import * as THREE from 'three';

const KEY_ROWS = [
  ['1','2','3','4','5','6','7','8','9','0'],
  ['Q','W','E','R','T','Y','U','I','O','P'],
  ['A','S','D','F','G','H','J','K','L'],
  ['Z','X','C','V','B','N','M'],
  ['SPACE']
];

function createStoneTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ece5d8';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle travertine / limestone architectural grain (warm ivory + pale taupe speckles)
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 1 + Math.random() * 5;
    const h = 1 + Math.random() * 1.5;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(175, 162, 142, 0.08)' : 'rgba(255, 252, 245, 0.14)';
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function createContactAOTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 28, 128, 128, 124);
  g.addColorStop(0, 'rgba(38, 30, 22, 0.42)');
  g.addColorStop(0.65, 'rgba(38, 30, 22, 0.18)');
  g.addColorStop(1, 'rgba(38, 30, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function createKeycapLegendTexture(label, isDark = false) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isDark ? '#2a2c32' : '#f3efe6';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle sculpted concave PBT dish shading
  const g = ctx.createRadialGradient(64, 58, 10, 64, 64, 68);
  g.addColorStop(0, isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.55)');
  g.addColorStop(0.75, 'rgba(0,0,0,0)');
  g.addColorStop(1, isDark ? 'rgba(0,0,0,0.34)' : 'rgba(130, 118, 98, 0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = isDark ? '#ece8df' : '#262421';
  ctx.font = label === 'SPACE' ? '600 22px "JetBrains Mono", monospace' : '600 54px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label === 'SPACE' ? '━━━━' : label, 64, 65);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class KeyboardStage {
  constructor(scene, pixelPalScreen) {
    this.scene = scene;
    this.pixelPalScreen = pixelPalScreen;
    this.keys = new Map(); // 'A' -> keyObj
    this.clickableMeshes = [];
    this.shockwaves = [];
    this.accentColor = new THREE.Color('#e0533c');
    this.targetCycloColor = new THREE.Color('#efe8db');
    this.curCycloColor = new THREE.Color('#efe8db');

    this._buildLighting();
    this._buildCyclorama();
    this._buildKeyboard();
    this._buildRetroCRT();
  }

  _buildLighting() {
    // Dual-temperature studio lighting: low warm golden directional key vs cool sky fill
    this.hemiLight = new THREE.HemisphereLight(0xd9e8ff, 0x9c8b76, 0.42);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.keyLight.position.set(7.5, 13.5, 8.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 34;
    const d = 11.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    // Cool studio rim light carving silhouettes on aluminum bezel & chunky 3D letters
    this.rimLight = new THREE.DirectionalLight(0x9ecbff, 0.88);
    this.rimLight.position.set(-8.5, 7.0, -7.5);
    this.scene.add(this.rimLight);

    // Dynamic VFX bounce light above keyboard (pulses with keystrokes & word SLAMs!)
    this.bounceLight = new THREE.PointLight(0xff7852, 0.0, 12, 1.8);
    this.bounceLight.position.set(0, 2.2, 1.8);
    this.scene.add(this.bounceLight);

    // Live colored glow emitted by the Retro Mini-CRT Pixel Pal onto the travertine desk!
    this.crtBounceLight = new THREE.PointLight(0x68f0df, 0.95, 6.2, 2.0);
    this.crtBounceLight.position.set(-5.0, 1.55, -0.2);
    this.scene.add(this.crtBounceLight);
  }

  _buildCyclorama() {
    const stoneTex = createStoneTexture();
    // Seamless curved studio cyclorama extending high upward so tall portrait phones NEVER see a wall seam!
    const segZ = 44;
    const width = 76;
    const geo = new THREE.BufferGeometry();
    const verts = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segZ; i++) {
      const t = i / segZ;
      let z, y;
      if (t < 0.42) {
        // Flat sunlit desk surface from z = +16 back to z = -5.4
        const f = t / 0.42;
        z = 16.0 - f * 21.4;
        y = 0.0;
      } else if (t < 0.72) {
        // Smooth studio cove sweep upward
        const ang = ((t - 0.42) / 0.30) * (Math.PI * 0.5);
        const R = 7.6;
        z = -5.4 - Math.sin(ang) * R;
        y = R - Math.cos(ang) * R;
      } else {
        // Tall vertical upper cyclorama studio wall (y = 7.6 -> 32.0)
        const f = (t - 0.72) / 0.28;
        z = -13.0;
        y = 7.6 + f * 24.4;
      }
      verts.push(-width / 2, y, z, width / 2, y, z);
      uvs.push(0, t * 5, 6, t * 5);
    }
    for (let i = 0; i < segZ; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.cycloMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: this.curCycloColor,
      roughness: 0.88,
      metalness: 0.02
    });
    const cyclo = new THREE.Mesh(geo, this.cycloMat);
    cyclo.receiveShadow = true;
    this.scene.add(cyclo);

    // Subtle architectural desk mat under keyboard & CRT (matte charcoal wool felt)
    const matGeo = new THREE.BoxGeometry(15.6, 0.035, 6.9);
    const matMat = new THREE.MeshStandardMaterial({
      color: 0x26262a,
      roughness: 0.94,
      metalness: 0.04
    });
    const deskMat = new THREE.Mesh(matGeo, matMat);
    deskMat.position.set(-0.6, 0.018, 1.35);
    deskMat.receiveShadow = true;
    this.scene.add(deskMat);

    // Warm thin brass inlay trim along top edge of desk mat
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(15.62, 0.038, 0.045),
      new THREE.MeshStandardMaterial({ color: 0xc8a464, roughness: 0.28, metalness: 0.82 })
    );
    trim.position.set(-0.6, 0.02, -2.08);
    this.scene.add(trim);
  }

  _buildKeyboard() {
    this.kbGroup = new THREE.Group();
    this.kbGroup.position.set(0.75, 0.30, 2.25);
    this.kbGroup.rotation.x = 0.14; // Ergonomic 8-degree typing angle facing player
    this.scene.add(this.kbGroup);

    // Grounded Contact AO directly under keyboard chassis
    const aoTex = createContactAOTexture();
    const kbAO = new THREE.Mesh(
      new THREE.PlaneGeometry(11.4, 5.4),
      new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, opacity: 0.85 })
    );
    kbAO.rotation.x = -Math.PI / 2;
    kbAO.position.set(0.75, 0.042, 2.25);
    this.scene.add(kbAO);

    // Heavy anodized CNC aluminum keyboard frame
    const chassisGeo = new THREE.BoxGeometry(10.15, 0.42, 4.45);
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x22242b,
      roughness: 0.28,
      metalness: 0.78
    });
    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    chassis.position.set(0, -0.05, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.kbGroup.add(chassis);

    // Recessed matte obsidian switch plate inside frame
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(9.68, 0.06, 3.98),
      new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.65, metalness: 0.45 })
    );
    plate.position.set(0, 0.16, 0);
    plate.receiveShadow = true;
    this.kbGroup.add(plate);

    // Brushed warm brass accent strip along top rim of keyboard (tactile luxury detail!)
    const brassBar = new THREE.Mesh(
      new THREE.BoxGeometry(9.8, 0.06, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.24, metalness: 0.88 })
    );
    brassBar.position.set(0, 0.175, -2.08);
    this.kbGroup.add(brassBar);

    // Build all 37 physical sculpted tapered PBT keycaps with generous spacebar clearance!
    const keyPitch = 0.90;
    const rowOffsetsZ = [-1.52, -0.70, 0.12, 0.94, 1.72];
    const rowOffsetsX = [0, 0.18, 0.42, 0.72, 0];

    KEY_ROWS.forEach((row, rIdx) => {
      const z = rowOffsetsZ[rIdx];
      const rowStartX = -((row.length - 1) * keyPitch) / 2 + (rIdx === 4 ? 0 : rowOffsetsX[rIdx] - 0.28);

      row.forEach((label, cIdx) => {
        const isSpace = label === 'SPACE';
        const isNumber = rIdx === 0;
        const kw = isSpace ? 4.55 : 0.76;
        const kd = isSpace ? 0.56 : 0.68;
        const kh = 0.27;
        const x = isSpace ? 0 : rowStartX + cIdx * keyPitch;

        const keyRoot = new THREE.Group();
        keyRoot.position.set(x, 0.28, z);
        this.kbGroup.add(keyRoot);

        // Keycap top legend texture + side PBT shader materials
        const legendTex = createKeycapLegendTexture(label, isNumber || isSpace);
        const sideMat = new THREE.MeshStandardMaterial({
          color: isNumber || isSpace ? 0x2a2c32 : 0xe3ddd1,
          roughness: 0.78,
          metalness: 0.05,
          emissive: new THREE.Color(0x000000),
          emissiveIntensity: 0
        });
        const topMat = new THREE.MeshStandardMaterial({
          map: legendTex,
          color: 0xffffff,
          roughness: 0.68,
          metalness: 0.04,
          emissive: new THREE.Color(0x000000),
          emissiveIntensity: 0
        });

        // Subtle sculpted skirt + clean top legend slab so every keycap reads like true Cherry-profile PBT!
        const skirtGeo = new THREE.BoxGeometry(kw, kh * 0.62, kd);
        const capMesh = new THREE.Mesh(skirtGeo, sideMat);
        capMesh.position.y = -kh * 0.18;
        capMesh.castShadow = true;
        capMesh.receiveShadow = true;
        capMesh.userData = { keyLabel: label === 'SPACE' ? ' ' : label };
        keyRoot.add(capMesh);

        const crownGeo = new THREE.BoxGeometry(kw * 0.88, kh * 0.44, kd * 0.88);
        const crownMesh = new THREE.Mesh(crownGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
        crownMesh.position.y = kh * 0.26;
        crownMesh.castShadow = true;
        crownMesh.receiveShadow = true;
        crownMesh.userData = { keyLabel: label === 'SPACE' ? ' ' : label };
        keyRoot.add(crownMesh);
        this.clickableMeshes.push(capMesh, crownMesh);

        // Glowing LED under-collar (lights up vividly when this is the next target key!)
        const ledMat = new THREE.MeshBasicMaterial({
          color: this.accentColor.clone(),
          transparent: true,
          opacity: 0.0,
          depthWrite: false
        });
        const ledMesh = new THREE.Mesh(new THREE.PlaneGeometry(kw + 0.14, kd + 0.14), ledMat);
        ledMesh.rotation.x = -Math.PI / 2;
        ledMesh.position.y = -0.105;
        keyRoot.add(ledMesh);

        const normKey = label === 'SPACE' ? ' ' : label;
        this.keys.set(normKey, {
          root: keyRoot,
          mesh: capMesh,
          sideMat,
          topMat,
          ledMat,
          baseY: 0.28,
          posY: 0.28,
          velY: 0,
          pressedGlow: 0,
          isTarget: false,
          worldPos: new THREE.Vector3()
        });
      });
    });
  }

  _buildRetroCRT() {
    // Sculpted tactile retro Mini-CRT Desk Companion Monitor perched neatly on the left of the desk!
    // Houses our strictly 2D 16-bit Pixel Pal sprite (THREE.NearestFilter — ZERO voxels!)
    this.crtGroup = new THREE.Group();
    this.crtGroup.position.set(-5.05, 0.04, 0.55);
    this.crtGroup.rotation.y = 0.38; // Angled lovingly toward the player
    this.crtGroup.scale.setScalar(0.88);
    this.scene.add(this.crtGroup);

    // Contact AO under CRT stand
    const aoTex = createContactAOTexture();
    const crtAO = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 3.3),
      new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, opacity: 0.82 })
    );
    crtAO.rotation.x = -Math.PI / 2;
    crtAO.position.set(0, 0.012, 0);
    this.crtGroup.add(crtAO);

    const creamMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd0,
      roughness: 0.62,
      metalness: 0.06
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x262830,
      roughness: 0.54,
      metalness: 0.22
    });

    // Swivel plinth base
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 1.75), darkTrimMat);
    base.position.set(0, 0.09, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    this.crtGroup.add(base);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.28, 16), darkTrimMat);
    neck.position.set(0, 0.28, -0.05);
    this.crtGroup.add(neck);

    // Main retro CRT chassis body (stepped back tube shell like a classic Sony PVM!)
    const frontShell = new THREE.Mesh(new THREE.BoxGeometry(2.86, 2.28, 1.28), creamMat);
    frontShell.position.set(0, 1.54, 0.02);
    frontShell.castShadow = true;
    frontShell.receiveShadow = true;
    this.crtGroup.add(frontShell);

    const rearTube = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.74, 0.92), creamMat);
    rearTube.position.set(0, 1.52, -0.96);
    rearTube.castShadow = true;
    this.crtGroup.add(rearTube);

    // Dark recessed screen bezel
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.44, 1.84, 0.10), darkTrimMat);
    bezel.position.set(0, 1.60, 0.635);
    this.crtGroup.add(bezel);

    // Strictly 2D 16-bit Pixel Pal Display Plane (NearestFilter CanvasTexture — crisp pixels!)
    const screenMat = new THREE.MeshBasicMaterial({
      map: this.pixelPalScreen.texture,
      toneMapped: false
    });
    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 1.62), screenMat);
    screenMesh.position.set(0, 1.60, 0.692);
    this.crtGroup.add(screenMesh);

    // Subtle glossy curved CRT glass highlight layer over the pixel screen
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.0,
      transparent: true,
      opacity: 0.10,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    });
    const glassMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.20, 1.64), glassMat);
    glassMesh.position.set(0, 1.60, 0.702);
    this.crtGroup.add(glassMesh);

    // Tactile CRT control buttons & glowing emerald power LED on bottom chin
    this.crtLedMat = new THREE.MeshBasicMaterial({ color: 0x4dffbe });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.05), this.crtLedMat);
    led.position.set(0.95, 0.56, 0.66);
    this.crtGroup.add(led);

    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), darkTrimMat);
      btn.position.set(-0.92 + i * 0.28, 0.56, 0.66);
      this.crtGroup.add(btn);
    }

    // Little decorative 16-bit cartridge propped beside CRT
    this.cartMat = new THREE.MeshStandardMaterial({
      color: 0xd98a1e,
      roughness: 0.42,
      metalness: 0.14
    });
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 0.14), this.cartMat);
    cart.position.set(-1.72, 0.42, 0.25);
    cart.rotation.set(-0.18, 0.22, -0.12);
    cart.castShadow = true;
    this.crtGroup.add(cart);
  }

  setRealmStyle(realm) {
    this.accentColor.set(realm.accentHex);
    this.targetCycloColor.setHex(realm.cycloramaTint);
    this.bounceLight.color.setHex(realm.bounceColor);
    this.crtBounceLight.color.setHex(realm.bounceColor);
    this.crtLedMat.color.set(realm.accentGlow);
    this.cartMat.color.set(realm.accentHex);
    for (const k of this.keys.values()) {
      k.ledMat.color.copy(this.accentColor);
    }
  }

  setTargetKey(char) {
    const norm = char ? char.toUpperCase() : null;
    for (const [k, obj] of this.keys.entries()) {
      obj.isTarget = norm !== null && k === norm;
    }
  }

  pressKey(char, isCorrect = true) {
    const norm = char === ' ' ? ' ' : char.toUpperCase();
    const keyObj = this.keys.get(norm);
    if (!keyObj) return;

    keyObj.posY = keyObj.baseY - 0.115;
    keyObj.velY = -0.35;
    keyObj.pressedGlow = 1.0;

    // Spawn expanding translucent elliptical shockwave ring across the 3D keycaps!
    keyObj.root.getWorldPosition(keyObj.worldPos);
    const ringGeo = new THREE.RingGeometry(0.32, 0.46, 32);
    const ringColor = isCorrect ? this.accentColor.clone() : new THREE.Color('#ff3d47');
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2 + 0.14;
    ring.position.copy(keyObj.worldPos).add(new THREE.Vector3(0, 0.16, 0));
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, mat: ringMat, age: 0, maxAge: 0.42 });

    // Pulse colored dynamic bounce light right above the pressed key!
    this.bounceLight.position.set(keyObj.worldPos.x, keyObj.worldPos.y + 1.4, keyObj.worldPos.z);
    this.bounceLight.color.copy(ringColor);
    this.bounceLight.intensity = isCorrect ? 2.6 : 3.2;
  }

  triggerSlamBounce(worldPos) {
    this.bounceLight.position.set(worldPos.x, Math.max(1.8, worldPos.y + 0.6), worldPos.z + 1.0);
    this.bounceLight.color.copy(this.accentColor);
    this.bounceLight.intensity = 5.4;
  }

  update(dt, clock) {
    // Smooth cyclorama color blend between realms
    this.curCycloColor.lerp(this.targetCycloColor, Math.min(1, dt * 3.5));
    this.cycloMat.color.copy(this.curCycloColor);

    // Smooth decay of VFX bounce light
    this.bounceLight.intensity = Math.max(0, this.bounceLight.intensity - dt * 11.5);
    this.crtBounceLight.intensity = 0.85 + Math.sin(clock * 4.5) * 0.12;

    // Over-damped mechanical keycap spring physics (zeta = 1.08 — tactile snap, zero ringing!)
    const stiffness = 260;
    const damping = 34;
    const pulse = 0.55 + 0.45 * Math.sin(clock * 7.2);

    for (const keyObj of this.keys.values()) {
      const disp = keyObj.posY - keyObj.baseY;
      const accel = -stiffness * disp - damping * keyObj.velY;
      keyObj.velY += accel * dt;
      keyObj.posY += keyObj.velY * dt;
      keyObj.root.position.y = keyObj.posY;

      keyObj.pressedGlow = Math.max(0, keyObj.pressedGlow - dt * 4.2);

      if (keyObj.isTarget) {
        const g = 0.58 + pulse * 0.36;
        keyObj.ledMat.opacity = g;
        keyObj.topMat.emissive.copy(this.accentColor);
        keyObj.topMat.emissiveIntensity = 0.45 + pulse * 0.35;
        keyObj.sideMat.emissive.copy(this.accentColor);
        keyObj.sideMat.emissiveIntensity = 0.38 + pulse * 0.30;
      } else if (keyObj.pressedGlow > 0.01) {
        keyObj.ledMat.opacity = keyObj.pressedGlow * 0.85;
        keyObj.topMat.emissive.copy(this.accentColor);
        keyObj.topMat.emissiveIntensity = keyObj.pressedGlow * 0.65;
        keyObj.sideMat.emissive.copy(this.accentColor);
        keyObj.sideMat.emissiveIntensity = keyObj.pressedGlow * 0.45;
      } else {
        keyObj.ledMat.opacity = 0;
        keyObj.topMat.emissiveIntensity = 0;
        keyObj.sideMat.emissiveIntensity = 0;
      }
    }

    // Update expanding shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const p = sw.age / sw.maxAge;
      if (p >= 1) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const sc = 1.0 + p * 4.2;
        sw.mesh.scale.set(sc * 1.15, sc * 0.85, 1);
        sw.mat.opacity = (1 - p) * (1 - p) * 0.72;
      }
    }
  }
}
