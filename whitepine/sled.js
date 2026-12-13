import * as THREE from 'three';

// -----------------------------------------------------------------------------
// Diegetic Glowing Amber Cockpit Tachometer CanvasTexture (Helmet FPV Cam)
// -----------------------------------------------------------------------------

class CockpitDashDisplay {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 128;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw(0, 0.5, 0, false);
  }

  draw(speedKmh, rpmNorm, boostNorm, drifting) {
    const ctx = this.ctx;
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle recessed bezel border
    ctx.strokeStyle = 'rgba(255, 168, 72, 0.38)';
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
        ctx.fillStyle = 'rgba(255, 178, 92, 0.14)';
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
// Sculpted Blender 4.5 Mountain Snowmobile (`sport_snowmobile.glb`)
// Forward axis: -Z | Base: Y=0 | Articulated nodes: Handlebar_Steer, Ski_L, Ski_R
// -----------------------------------------------------------------------------

const SLED_SCALE = 1.16;

export class MountainSled {
  constructor(scene, assets = null) {
    this.root = new THREE.Group();
    this.chassis = new THREE.Group();
    this.root.add(this.chassis);

    // Calibrated Automotive / Motorsport PBR Materials for sport_snowmobile.glb
    this.materials = {
      sled_cowl_paint: new THREE.MeshPhysicalMaterial({
        name: 'sled_cowl_paint',
        color: new THREE.Color(0xc21e14), // Crisp Alpine Crimson clearcoat
        roughness: 0.19,
        metalness: 0.40,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
        envMapIntensity: 1.45,
      }),
      sled_black_plastic: new THREE.MeshPhysicalMaterial({
        name: 'sled_black_plastic',
        color: new THREE.Color(0x161a22),
        roughness: 0.40,
        metalness: 0.16,
        clearcoat: 0.28,
        clearcoatRoughness: 0.34,
        envMapIntensity: 0.90,
      }),
      sled_metal: new THREE.MeshStandardMaterial({
        name: 'sled_metal',
        color: new THREE.Color(0xc4ceda),
        roughness: 0.22,
        metalness: 0.92,
        envMapIntensity: 1.40,
      }),
      sled_seat: new THREE.MeshStandardMaterial({
        name: 'sled_seat',
        color: new THREE.Color(0x1a1e26),
        roughness: 0.76,
        metalness: 0.04,
        envMapIntensity: 0.42,
      }),
      sled_spring_accent: new THREE.MeshPhysicalMaterial({
        name: 'sled_spring_accent',
        color: new THREE.Color(0xff5e14), // Anodized alpine Fox/Ohlins orange springs
        roughness: 0.22,
        metalness: 0.36,
        clearcoat: 0.82,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.15,
      }),
      sled_windshield: new THREE.MeshPhysicalMaterial({
        name: 'sled_windshield',
        color: new THREE.Color(0x0b1524),
        roughness: 0.05,
        metalness: 0.10,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: 0.64,
        depthWrite: false,
        envMapIntensity: 1.55,
      }),
      sled_track_rubber: new THREE.MeshStandardMaterial({
        name: 'sled_track_rubber',
        color: new THREE.Color(0x15181e),
        roughness: 0.88,
        metalness: 0.04,
        envMapIntensity: 0.35,
      }),
      // Warm LED headlamp crystal cutting through sapphire twilight & falling snow
      headlight_glow: new THREE.MeshStandardMaterial({
        name: 'headlight_glow',
        color: new THREE.Color(0xfff6e8),
        emissive: new THREE.Color(0xffe0aa),
        emissiveIntensity: 3.6,
        roughness: 0.08,
        metalness: 0.0,
      }),
      // Ruby LED rear tail & brake bar (spikes cleanly on carve / brake)
      taillight_glow: new THREE.MeshStandardMaterial({
        name: 'taillight_glow',
        color: new THREE.Color(0xff2a1a),
        emissive: new THREE.Color(0xff1e10),
        emissiveIntensity: 2.5,
        roughness: 0.12,
        metalness: 0.0,
      }),
    };

    this.headlightMat = this.materials.headlight_glow;
    this.brakeLightMat = this.materials.taillight_glow;

    // Articulated Blender node handles (populated once sport_snowmobile.glb loads)
    this.modelRoot = null;
    this.handlebarNode = null;
    this.skiLeftNode = null;
    this.skiRightNode = null;
    this._skiLeftBaseY = 0.115;
    this._skiRightBaseY = 0.115;
    this._glbLoaded = false;

    // Live Diegetic Amber Cockpit Tachometer mounted flush over the instrument pod (visible in Helmet FPV!)
    this.dashDisplay = new CockpitDashDisplay();
    const dashBezelMat = this.materials.sled_black_plastic;
    const dashGroup = new THREE.Group();
    dashGroup.position.set(0, 0.888 * SLED_SCALE, -0.506 * SLED_SCALE);
    dashGroup.rotation.x = -0.44;

    const dashBacking = new THREE.Mesh(
      new THREE.BoxGeometry(0.214, 0.092, 0.014),
      dashBezelMat
    );
    dashBacking.position.set(0, 0, -0.007);
    dashGroup.add(dashBacking);

    const dashScreenMat = new THREE.MeshStandardMaterial({
      map: this.dashDisplay.texture,
      emissive: new THREE.Color(0xffaa44),
      emissiveMap: this.dashDisplay.texture,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.04,
    });
    const dashScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.208, 0.088),
      dashScreenMat
    );
    dashScreen.position.set(0, 0, 0.005);
    dashGroup.add(dashScreen);
    this.dashGroup = dashGroup;
    this.chassis.add(dashGroup);

    // Warm LED SpotLight mounted to nose for dynamic near-field pine trunk & glittering snow illumination
    this.spotLight = new THREE.SpotLight(
      0xffe6be,
      26.0,
      62.0,
      Math.PI * 0.25,
      0.60,
      1.32
    );
    this.spotLight.position.set(0, 0.82, -1.24);
    this.spotTarget = new THREE.Object3D();
    this.spotTarget.position.set(0, -1.35, -24.0);
    this.chassis.add(this.spotLight);
    this.chassis.add(this.spotTarget);
    this.spotLight.target = this.spotTarget;

    // Reusable world anchor vectors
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

    // Bind Blender 4.5 sport_snowmobile.glb as soon as ready
    if (assets?.models?.snowmobile) {
      assets.models.snowmobile.then((gltf) => {
        if (gltf?.scene) this._attachSnowmobileGLB(gltf.scene);
      });
    }
  }

  _attachSnowmobileGLB(gltfScene) {
    const model = gltfScene.clone(true);
    model.scale.setScalar(SLED_SCALE);

    // Rebind every primitive onto our tuned clearcoat & alpine metal PBR materials
    model.traverse((child) => {
      if (!child.isMesh) return;
      const matName = (child.material?.name || '').trim();
      const targetMat = this.materials[matName];
      if (targetMat) {
        child.material = targetMat;
      }
      const isGlass = matName === 'sled_windshield';
      child.castShadow = !isGlass;
      child.receiveShadow = true;
    });

    // Locate real Blender-pivoted steering nodes
    this.handlebarNode = model.getObjectByName('Handlebar_Steer') || null;
    this.skiLeftNode = model.getObjectByName('Ski_L') || null;
    this.skiRightNode = model.getObjectByName('Ski_R') || null;

    if (this.skiLeftNode) this._skiLeftBaseY = this.skiLeftNode.position.y;
    if (this.skiRightNode) this._skiRightBaseY = this.skiRightNode.position.y;

    this.modelRoot = model;
    this.chassis.add(model);
    this._glbLoaded = true;
  }

  isLoaded() {
    return this._glbLoaded;
  }

  setFirstPersonMode(enabled) {
    this._fpvMode = enabled;
  }

  updateVisuals(state, dt, elapsed) {
    // Root world transform (forward = -Z matches sport_snowmobile.glb cleanly)
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = state.heading;
    this.root.rotation.x = state.pitch;
    this.root.rotation.z = state.roll;

    // Chassis squat under turbo surge & coil-over suspension jounce on landings
    const targetSquat = state.turboActive ? 0.075 : 0.0;
    const bumpBounce = state.suspensionCompression || 0;
    this.chassis.position.y = -bumpBounce * 0.14;
    this.chassis.rotation.x = THREE.MathUtils.lerp(
      this.chassis.rotation.x,
      targetSquat + (state.grounded ? 0 : 0.11),
      Math.min(1, dt * 10)
    );

    // Real articulated steering on Handlebar_Steer, Ski_L, Ski_R matching carve input!
    // Positive steerAngle = left turn -> positive +Y rotation turns local -Z forward toward -X (left).
    const steerAng = state.steerAngle * 0.46;
    if (this.handlebarNode) {
      this.handlebarNode.rotation.y = steerAng;
    }

    const skiEdgeBank = -state.steerAngle * 0.28;
    const skiPitch = state.grounded ? 0.01 : 0.20;
    const skiJounce = bumpBounce * 0.075;

    if (this.skiLeftNode) {
      this.skiLeftNode.rotation.order = 'YXZ';
      this.skiLeftNode.rotation.y = steerAng;
      this.skiLeftNode.rotation.z = skiEdgeBank;
      this.skiLeftNode.rotation.x = skiPitch;
      this.skiLeftNode.position.y = this._skiLeftBaseY + skiJounce;
    }
    if (this.skiRightNode) {
      this.skiRightNode.rotation.order = 'YXZ';
      this.skiRightNode.rotation.y = steerAng;
      this.skiRightNode.rotation.z = skiEdgeBank;
      this.skiRightNode.rotation.x = skiPitch;
      this.skiRightNode.position.y = this._skiRightBaseY + skiJounce;
    }

    // Crimson rear LED brake bar spikes bright when braking or carving hard
    const brakeGlow = state.braking || state.driftFactor > 0.35 ? 4.4 : 2.4;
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
    // Headlight origin & forward beam direction (aligned with sport_snowmobile.glb headlamps)
    this._headlightWorldPos
      .set(0, 0.77, -1.24)
      .applyMatrix4(this.chassis.matrixWorld);
    this._headlightWorldDir
      .set(0, -0.09, -1.0)
      .transformDirection(this.chassis.matrixWorld)
      .normalize();

    // Particle spawn points for roostertail & twin ski carving spray
    this._rearTrackWorldPos
      .set(0, 0.22, 1.44)
      .applyMatrix4(this.chassis.matrixWorld);
    this._leftSkiWorldPos
      .set(-0.57, 0.08, -1.00)
      .applyMatrix4(this.chassis.matrixWorld);
    this._rightSkiWorldPos
      .set(0.57, 0.08, -1.00)
      .applyMatrix4(this.chassis.matrixWorld);

    // Helmet/Windshield FPV Cam anchors (framed cleanly over Handlebars, Amber Dash & Windshield)
    this._fpvEyeWorldPos
      .set(0, 1.46, 0.18)
      .applyMatrix4(this.chassis.matrixWorld);
    this._fpvLookWorldPos
      .set(0, 1.12, -16.0)
      .applyMatrix4(this.chassis.matrixWorld);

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
