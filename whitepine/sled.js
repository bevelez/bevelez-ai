import * as THREE from 'three';

// -----------------------------------------------------------------------------
// Procedural Woven Gore-Tex Ripstop & Alpine Fabric Micro-Normal Map (512x512)
// -----------------------------------------------------------------------------
function makeAlpineFabricNormalTex() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Fine cross-hatch Gore-Tex ripstop weave + soft organic jacket drape fold undulation
      const ripX = Math.sin(x * Math.PI * 0.5) * 0.25 + ((x % 16 === 0) ? 0.55 : 0.0);
      const ripY = Math.sin(y * Math.PI * 0.5) * 0.25 + ((y % 16 === 0) ? 0.55 : 0.0);
      const foldX = Math.cos(x * 0.049 + Math.sin(y * 0.035) * 1.4) * 0.42;
      const foldY = Math.sin(y * 0.074 + Math.cos(x * 0.042) * 1.1) * 0.48;
      const nx = Math.max(-1, Math.min(1, (ripX * 0.35 + foldX * 0.65) * 0.55));
      const ny = Math.max(-1, Math.min(1, (ripY * 0.35 + foldY * 0.65) * 0.55));
      const nz = Math.sqrt(Math.max(0.05, 1.0 - nx * nx - ny * ny));
      const o = (y * size + x) * 4;
      d[o] = Math.round((nx * 0.5 + 0.5) * 255);
      d[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.needsUpdate = true;
  return tex;
}

// Fast 2mm vertex weld + smooth normal computation for sculpted outerwear & clearcoat cowl
function smoothMeshNormals(geo) {
  const pos = geo.attributes.position;
  if (!pos) return;
  const n = pos.count;
  const idx = geo.index ? geo.index.array : null;
  const triCount = idx ? idx.length / 3 : n / 3;
  const map = new Map();
  const vKey = new Int32Array(n);
  const acc = [];
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 400)},${Math.round(pos.getY(i) * 400)},${Math.round(pos.getZ(i) * 400)}`;
    let g = map.get(k);
    if (g === undefined) {
      g = acc.length / 3;
      map.set(k, g);
      acc.push(0, 0, 0);
    }
    vKey[i] = g;
  }
  for (let t = 0; t < triCount; t++) {
    const a = idx ? idx[t * 3] : t * 3;
    const b = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const c = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a);
    const bx = pos.getX(b), by = pos.getY(b), bz = pos.getZ(b);
    const cx = pos.getX(c), cy = pos.getY(c), cz = pos.getZ(c);
    const ex1 = bx - ax, ey1 = by - ay, ez1 = bz - az;
    const ex2 = cx - ax, ey2 = cy - ay, ez2 = cz - az;
    const nx = ey1 * ez2 - ez1 * ey2;
    const ny = ez1 * ex2 - ex1 * ez2;
    const nz = ex1 * ey2 - ey1 * ex2;
    for (const v of [a, b, c]) {
      const g = vKey[v] * 3;
      acc[g] += nx; acc[g + 1] += ny; acc[g + 2] += nz;
    }
  }
  const nArr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const g = vKey[i] * 3;
    const l = Math.hypot(acc[g], acc[g + 1], acc[g + 2]) || 1;
    nArr[i * 3] = acc[g] / l;
    nArr[i * 3 + 1] = acc[g + 1] / l;
    nArr[i * 3 + 2] = acc[g + 2] / l;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nArr, 3));
}

// -----------------------------------------------------------------------------
// High-Res 512x256 Polaris Matryx TFT Dual-Dial Motorsport Cockpit Display (Helmet FPV!)
// -----------------------------------------------------------------------------

class CockpitDashDisplay {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.draw(86, 0.68, 0.78, false);
  }

  draw(speedKmh, rpmNorm, boostNorm, drifting) {
    const ctx = this.ctx;
    const W = 512, H = 256;

    // Deep anti-glare OLED obsidian gradient background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070b12');
    bg.addColorStop(1, '#04070c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle technical telemetry gridlines
    ctx.strokeStyle = 'rgba(110, 175, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 32; x < W; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, H - 12); ctx.stroke();
    }
    for (let y = 32; y < H; y += 32) {
      ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(W - 12, y); ctx.stroke();
    }

    // Outer metallic-amber instrument frame
    ctx.strokeStyle = 'rgba(255, 176, 86, 0.48)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    // Top alpine compass & elevation telemetry strip
    ctx.fillStyle = 'rgba(255, 184, 108, 0.72)';
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('WHITEPINE 850 TURBO', 24, 30);
    ctx.fillStyle = '#70e2ff';
    ctx.textAlign = 'right';
    ctx.fillText('ALT 2,840M · -11°C', W - 24, 30);

    // Left Circular Analog/LED Swept RPM Tachometer Arc
    const cxL = 136, cyL = 152, radL = 78;
    const startA = Math.PI * 0.78;
    const sweepA = Math.PI * 1.44;
    const ticks = 22;
    const activeTicks = Math.round(Math.min(1, Math.max(0.08, rpmNorm)) * ticks);
    for (let i = 0; i <= ticks; i++) {
      const f = i / ticks;
      const a = startA + f * sweepA;
      const rIn = i % 4 === 0 ? radL - 18 : radL - 12;
      const rOut = radL;
      ctx.beginPath();
      ctx.moveTo(cxL + Math.cos(a) * rIn, cyL + Math.sin(a) * rIn);
      ctx.lineTo(cxL + Math.cos(a) * rOut, cyL + Math.sin(a) * rOut);
      ctx.lineWidth = i % 4 === 0 ? 5 : 3;
      if (i <= activeTicks) {
        ctx.strokeStyle = f > 0.80 ? '#ff381c' : f > 0.62 ? '#ff8b24' : '#ffd068';
      } else {
        ctx.strokeStyle = 'rgba(255, 196, 128, 0.16)';
      }
      ctx.stroke();
    }
    // Tachometer needle glow
    const needleA = startA + Math.min(1, Math.max(0.05, rpmNorm)) * sweepA;
    ctx.beginPath();
    ctx.moveTo(cxL, cyL);
    ctx.lineTo(cxL + Math.cos(needleA) * (radL - 20), cyL + Math.sin(needleA) * (radL - 20));
    ctx.strokeStyle = '#ff5424';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffe0a8';
    ctx.beginPath(); ctx.arc(cxL, cyL, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 206, 138, 0.76)';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RPM ×1000', cxL, cyL + 46);

    // Center Digital Speedometer Readout
    ctx.fillStyle = '#ffd584';
    ctx.font = '700 84px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(speedKmh)).padStart(3, '0'), 286, 132);
    ctx.fillStyle = 'rgba(255, 206, 136, 0.78)';
    ctx.font = '700 19px "JetBrains Mono", monospace';
    ctx.fillText('KM/H', 286, 184);

    // Carve / Mode pill under speedo
    ctx.fillStyle = drifting ? '#ff5c1c' : 'rgba(92, 212, 255, 0.18)';
    ctx.fillRect(230, 202, 112, 28);
    ctx.fillStyle = drifting ? '#ffffff' : '#8ae4ff';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(drifting ? 'DEEP CARVE' : 'POWDER 4X', 286, 217);

    // Right Turbo Boost Vertical Segmented Bar + PSI readout
    ctx.fillStyle = 'rgba(96, 218, 255, 0.78)';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BOOST', 442, 74);
    const bSegs = 10;
    const bActive = Math.round(Math.min(1, Math.max(0, boostNorm)) * bSegs);
    for (let i = 0; i < bSegs; i++) {
      const y = 204 - i * 12;
      ctx.fillStyle = i < bActive ? (i >= 8 ? '#ff7c24' : '#5ae0ff') : 'rgba(94, 214, 255, 0.15)';
      ctx.fillRect(418, y, 48, 8);
    }
    ctx.fillStyle = '#7ce6ff';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(`${(boostNorm * 14.5).toFixed(1)} PSI`, 442, 226);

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
        color: new THREE.Color(0x09111d),
        roughness: 0.04,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        envMapIntensity: 1.75,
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

    // Procedural woven Gore-Tex ripstop normal map for crisp 1:1 rider apparel & FPV gloves
    this.fabricNormalTex = makeAlpineFabricNormalTex();

    // Articulated Blender node handles (populated once snowmobile GLB loads)
    this.modelRoot = null;
    this.handlebarNode = null;
    this.skiLeftNode = null;
    this.skiRightNode = null;
    this.riderNode = null;
    this.fpvGlovesGroup = null;
    this._riderBasePos = new THREE.Vector3();
    this._riderBaseRot = new THREE.Euler();
    this._skiLeftBaseY = 0.115;
    this._skiRightBaseY = 0.115;
    this._glbLoaded = false;

    // High-Res 512x256 Dual-Dial TFT Motorsport Cockpit Display Texture (bound directly to Blender's raised 7" TFT pod `snowmobile_dash_cyan`!)
    this.dashDisplay = new CockpitDashDisplay();

    // Warm LED SpotLight + near-field Headlamp Bounce PointLight + Dynamic Crimson Brake-Tail PointLight!
    this.spotLight = new THREE.SpotLight(
      0xffe4b6,
      28.0,
      66.0,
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

    // Warm forward snow-powder headlamp bounce PointLight illuminating snow crests, safety nets & pine trunks ahead
    this.headlampBounceLight = new THREE.PointLight(0xffdca0, 7.2, 22.0, 1.65);
    this.headlampBounceLight.position.set(0, 0.68, -2.55);
    this.chassis.add(this.headlampBounceLight);

    // Dynamic crimson brake-tail PointLight casting red glow onto snow grooves & kicking roostertail plume behind!
    this.brakeTailLight = new THREE.PointLight(0xff1e16, 2.8, 15.5, 1.55);
    this.brakeTailLight.position.set(0, 0.56, 1.95);
    this.chassis.add(this.brakeTailLight);
    this._brakeGlowNorm = 0.35;

    // Reusable world anchor vectors
    this._headlightWorldPos = new THREE.Vector3();
    this._headlightWorldDir = new THREE.Vector3();
    this._brakeLightWorldPos = new THREE.Vector3();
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

    // Calibrate Blender 4.5 craft-v3 `alpine_snowmobile_v3.glb` (6,984 tris, embedded WebP PBR + COLOR_0 BVH AO)
    // Preserve embedded maps/normalMaps/roughnessMaps/vertexColors while elevating automotive clearcoat & HDR LEDs!
    model.traverse((child) => {
      if (!child.isMesh) return;
      const srcMat = child.material;
      const matName = (srcMat?.name || '').trim();
      let mat = srcMat;

      if (this.materials[matName]) {
        // Legacy fallback materials if sport_snowmobile.glb is ever loaded
        mat = this.materials[matName];
      } else if (matName === 'snowmobile_crimson_cowl') {
        mat = new THREE.MeshPhysicalMaterial({
          name: matName,
          map: srcMat.map || null,
          normalMap: srcMat.normalMap || null,
          roughnessMap: srcMat.roughnessMap || null,
          color: new THREE.Color(0xd82018),
          roughness: 0.20,
          metalness: 0.36,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          envMapIntensity: 1.55,
          vertexColors: !!child.geometry?.attributes?.color,
        });
      } else if (matName === 'snowmobile_carbon') {
        mat = new THREE.MeshPhysicalMaterial({
          name: matName,
          map: srcMat.map || null,
          normalMap: srcMat.normalMap || null,
          roughnessMap: srcMat.roughnessMap || null,
          color: new THREE.Color(0x282e38),
          roughness: 0.36,
          metalness: 0.24,
          clearcoat: 0.55,
          clearcoatRoughness: 0.22,
          envMapIntensity: 1.15,
          vertexColors: !!child.geometry?.attributes?.color,
        });
      } else if (matName === 'snowmobile_aluminum') {
        mat = new THREE.MeshStandardMaterial({
          name: matName,
          map: srcMat.map || null,
          normalMap: srcMat.normalMap || null,
          roughnessMap: srcMat.roughnessMap || null,
          color: new THREE.Color(0xcfd8e4),
          roughness: 0.22,
          metalness: 0.90,
          envMapIntensity: 1.50,
          vertexColors: !!child.geometry?.attributes?.color,
        });
      } else if (matName === 'snowmobile_gold_shock') {
        mat = new THREE.MeshPhysicalMaterial({
          name: matName,
          color: new THREE.Color(0xffaa24),
          roughness: 0.18,
          metalness: 0.86,
          clearcoat: 0.85,
          clearcoatRoughness: 0.10,
          envMapIntensity: 1.65,
        });
      } else if (matName === 'snowmobile_rubber_track') {
        mat = new THREE.MeshStandardMaterial({
          name: matName,
          map: srcMat.map || null,
          normalMap: srcMat.normalMap || null,
          color: new THREE.Color(0x161920),
          roughness: 0.88,
          metalness: 0.05,
          envMapIntensity: 0.40,
        });
      } else if (matName === 'snowmobile_windshield') {
        mat = this.materials.sled_windshield;
      } else if (matName === 'snowmobile_led_headlamp') {
        mat = this.materials.headlight_glow;
      } else if (matName === 'snowmobile_led_taillight') {
        mat = this.materials.taillight_glow;
      } else if (matName === 'snowmobile_dash_cyan') {
        // Remap planar screen UVs cleanly from geometry bounds so our 512x256 Dual-Dial TFT cluster fills Blender's raised 7" pod edge-to-edge!
        if (child.geometry?.attributes?.position) {
          child.geometry.computeBoundingBox();
          const bb = child.geometry.boundingBox;
          const pos = child.geometry.attributes.position;
          const spanX = Math.max(0.001, bb.max.x - bb.min.x);
          const spanY = Math.max(0.001, bb.max.y - bb.min.y);
          const uvs = new Float32Array(pos.count * 2);
          for (let i = 0; i < pos.count; i++) {
            uvs[i * 2] = THREE.MathUtils.clamp((pos.getX(i) - bb.min.x) / spanX, 0, 1);
            uvs[i * 2 + 1] = THREE.MathUtils.clamp((pos.getY(i) - bb.min.y) / spanY, 0, 1);
          }
          child.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        }
        mat = new THREE.MeshStandardMaterial({
          name: matName,
          color: new THREE.Color(0xffffff),
          map: this.dashDisplay.texture,
          emissive: new THREE.Color(0xffd088),
          emissiveMap: this.dashDisplay.texture,
          emissiveIntensity: 1.55,
          roughness: 0.10,
          metalness: 0.06,
        });
      } else if (matName.includes('goggle') || matName.includes('visor')) {
        // Mirrored amber-gold alpine ski goggles
        mat = new THREE.MeshPhysicalMaterial({
          name: matName,
          map: srcMat.map || null,
          normalMap: srcMat.normalMap || null,
          color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffa028),
          roughness: 0.06,
          metalness: 0.92,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          envMapIntensity: 1.85,
          vertexColors: !!child.geometry?.attributes?.color,
        });
      } else if (matName.includes('helmet')) {
        // Matte-satin carbon motocross snow helmet
        mat = new THREE.MeshPhysicalMaterial({
          name: matName,
          map: srcMat.map || null,
          normalMap: srcMat.normalMap || null,
          roughnessMap: srcMat.roughnessMap || null,
          color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0x1f242e),
          roughness: 0.26,
          metalness: 0.25,
          clearcoat: 0.88,
          clearcoatRoughness: 0.10,
          envMapIntensity: 1.45,
          vertexColors: !!child.geometry?.attributes?.color,
        });
      } else if (matName.includes('reflector') || matName.includes('chevron')) {
        mat = new THREE.MeshStandardMaterial({
          name: matName,
          map: srcMat.map || null,
          color: new THREE.Color(0xff421c),
          emissive: new THREE.Color(0xb81e06),
          emissiveIntensity: 0.92,
          roughness: 0.22,
          metalness: 0.24,
        });
      } else if (matName.includes('rotopax')) {
        mat = new THREE.MeshPhysicalMaterial({
          name: matName,
          map: srcMat.map || null,
          normalMap: srcMat.normalMap || null,
          color: new THREE.Color(0xc21e14),
          roughness: 0.42,
          metalness: 0.06,
          clearcoat: 0.35,
          clearcoatRoughness: 0.32,
          envMapIntensity: 1.05,
        });
      } else if (matName.includes('rider_') || matName.includes('seat') || matName.includes('mudflap') || matName.includes('flap') || matName.includes('bag') || matName.includes('fuel')) {
        // Preserve Blender 4.5 embedded 512px woven Gore-Tex ripstop normal/roughness maps (fallback to procedural weave if absent)!
        if (srcMat && srcMat.isMeshStandardMaterial) {
          mat = srcMat.clone();
          if (matName.includes('rider_')) {
            if (!mat.normalMap) {
              mat.normalMap = this.fabricNormalTex;
              mat.normalScale = new THREE.Vector2(0.75, 0.75);
            } else {
              mat.normalScale = new THREE.Vector2(1.15, 1.15);
            }
            mat.roughness = Math.max(0.70, mat.roughness || 0.78);
            mat.envMapIntensity = 0.58;
          } else {
            mat.envMapIntensity = 0.72;
          }
        }
      }

      child.material = mat;
      const isGlass = matName === 'sled_windshield' || matName === 'snowmobile_windshield';
      child.castShadow = !isGlass;
      child.receiveShadow = true;
    });

    // Locate real Blender-pivoted steering & articulated backcountry rider nodes
    this.handlebarNode = model.getObjectByName('Handlebar_Steer') || null;
    this.skiLeftNode = model.getObjectByName('Ski_L') || null;
    this.skiRightNode = model.getObjectByName('Ski_R') || null;
    this.riderNode = model.getObjectByName('Rider_Root') || model.getObjectByName('Rider_Body') || model.getObjectByName('Rider') || null;
    if (this.riderNode) {
      this._riderBasePos.copy(this.riderNode.position);
      this._riderBaseRot.copy(this.riderNode.rotation);
      this.riderNode.visible = !this._fpvMode;
    }

    // Add FPV-only sculpted insulated backcountry snow-gloves gripping Blender's knurled handlebar grips when Rider_Root hides!
    if (this.handlebarNode) {
      const gloveMat = new THREE.MeshStandardMaterial({
        color: 0x1e2430,
        roughness: 0.78,
        metalness: 0.05,
        normalMap: this.fabricNormalTex,
        normalScale: new THREE.Vector2(0.95, 0.95),
      });
      const orangeTrimMat = new THREE.MeshStandardMaterial({
        color: 0xe64e18,
        roughness: 0.45,
        metalness: 0.12,
      });

      const fpvGloves = new THREE.Group();
      for (const side of [-1, 1]) {
        const hand = new THREE.Group();
        hand.position.set(side * 0.305, 0.172, 0.062);
        hand.rotation.y = side * -0.18;
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), gloveMat);
        palm.scale.set(1.12, 0.80, 1.02);
        hand.add(palm);
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.13, 14), gloveMat);
        cuff.rotation.x = Math.PI * 0.48;
        cuff.position.set(side * 0.014, -0.018, 0.092);
        hand.add(cuff);
        const knuckleBand = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.016, 0.032), orangeTrimMat);
        knuckleBand.position.set(0, 0.034, -0.010);
        hand.add(knuckleBand);
        fpvGloves.add(hand);
      }
      fpvGloves.visible = this._fpvMode;
      this.fpvGlovesGroup = fpvGloves;
      this.handlebarNode.add(fpvGloves);
    }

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
    if (this.riderNode) {
      this.riderNode.visible = !enabled;
    }
    if (this.fpvGlovesGroup) {
      this.fpvGlovesGroup.visible = enabled;
    }
  }

  updateVisuals(state, dt, elapsed) {
    // Root world transform (forward = -Z matches alpine_snowmobile_v3.glb cleanly, visual ski-clearance prevents buried skis!)
    const visY = state.grounded ? Math.max(state.y, state.skiClearY ?? state.y) + 0.05 : state.y;
    this.root.position.set(state.x, visY, state.z);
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

    // Real articulated steering on Handlebar_Steer, Ski_L, Ski_R matching carve input + counter-steer drift slip!
    // Positive steerAngle = left turn -> positive +Y rotation turns local -Z forward toward -X (left).
    const slipAng = state.carveSlip || 0;
    const steerAng = THREE.MathUtils.clamp(state.steerAngle * 0.44 - slipAng * 0.42, -0.52, 0.52);
    if (this.handlebarNode) {
      this.handlebarNode.rotation.y = steerAng;
    }

    const skiEdgeBank = -(state.steerAngle * 0.12 + slipAng * 0.14);
    const skiPitch = state.grounded ? 0.01 : 0.18;
    const skiJounce = bumpBounce * 0.055;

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

    // Articulated backcountry rider leans organically into powder carves & absorbs terrain bumps!
    if (this.riderNode && this.riderNode.visible) {
      const leanRoll = state.steerAngle * (0.20 + state.driftFactor * 0.14);
      const leanYaw = state.steerAngle * 0.12;
      const crouchPitch = (state.turboActive ? -0.10 : 0.0) + (state.braking ? 0.08 : 0.0) - bumpBounce * 0.06;
      const riderBob = Math.sin(elapsed * 9.5) * 0.008 * Math.min(1, state.speed / 24.0) - bumpBounce * 0.05;
      this.riderNode.rotation.z = THREE.MathUtils.lerp(this.riderNode.rotation.z, this._riderBaseRot.z + leanRoll, Math.min(1, dt * 8.5));
      this.riderNode.rotation.y = THREE.MathUtils.lerp(this.riderNode.rotation.y, this._riderBaseRot.y + leanYaw, Math.min(1, dt * 8.5));
      this.riderNode.rotation.x = THREE.MathUtils.lerp(this.riderNode.rotation.x, this._riderBaseRot.x + crouchPitch, Math.min(1, dt * 7.5));
      this.riderNode.position.y = this._riderBasePos.y + riderBob;
    }

    // Crimson rear LED brake bar + real dynamic crimson PointLight: restrained taillight glow when cruising, bold ruby spike when braking or hard carving!
    const hardBrake = state.braking ? 1.0 : 0.0;
    const carveGlow = Math.min(0.45, Math.max(0, state.driftFactor - 0.18) * 0.55 + Math.abs(state.carveSlip || 0) * 0.85);
    const targetBrakeNorm = THREE.MathUtils.clamp(0.16 + Math.max(hardBrake * 0.84, carveGlow), 0.16, 1.0);
    this._brakeGlowNorm = THREE.MathUtils.lerp(this._brakeGlowNorm, targetBrakeNorm, Math.min(1, dt * 12));

    const brakeGlow = 2.0 + this._brakeGlowNorm * 3.8;
    this.brakeLightMat.emissiveIntensity = THREE.MathUtils.lerp(
      this.brakeLightMat.emissiveIntensity,
      brakeGlow,
      Math.min(1, dt * 12)
    );
    if (this.brakeTailLight) {
      this.brakeTailLight.intensity = 1.4 + this._brakeGlowNorm * 8.6;
    }
    if (this.headlampBounceLight) {
      this.headlampBounceLight.intensity = state.turboActive ? 9.8 : 7.2;
    }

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
    this._brakeLightWorldPos
      .set(0, 0.56, 1.95)
      .applyMatrix4(this.chassis.matrixWorld);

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

    // Helmet/Windshield FPV Cam anchors (framed cleanly over gloved handlebars, raised 7" TFT dual-dial cluster & silky clearcoat hood!)
    this._fpvEyeWorldPos
      .set(0, 1.56, 0.18)
      .applyMatrix4(this.chassis.matrixWorld);
    this._fpvLookWorldPos
      .set(0, 1.22, -16.0)
      .applyMatrix4(this.chassis.matrixWorld);

    return {
      headlightPos: this._headlightWorldPos,
      headlightDir: this._headlightWorldDir,
      brakeLightPos: this._brakeLightWorldPos,
      brakeLightIntensity: this._brakeGlowNorm,
      rearTrackPos: this._rearTrackWorldPos,
      leftSkiPos: this._leftSkiWorldPos,
      rightSkiPos: this._rightSkiWorldPos,
      fpvEyePos: this._fpvEyeWorldPos,
      fpvLookPos: this._fpvLookWorldPos,
    };
  }
}
