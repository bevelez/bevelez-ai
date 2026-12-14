// caldera-1200/crawler.js
// Blender 4.5 6x6 Articulated Volcanic Expedition Rover (`caldera_rover.glb`)
// Replaces procedural boxy chassis/wheels with Cycles-verified 10.7K-tri GLB featuring
// 6 axle-centered wheel nodes (`Wheel_0..5`) with speed-synced rolling spin, independent
// Voronoi terrain suspension articulation, Ackermann + rear counter-steer, weathered rust-steel
// & brushed-titanium PBR maps (`flipY = false`), roof Cryo-Foam jet cannon & headlight cones!

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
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

// 6-Wheel Layout (Z+ is vehicle forward! X+ is vehicle left, X- is right in local space)
// Matches caldera_rover.glb Wheel_0..5 (rotated PI around Y, scaled 1.14x) 1-to-1!
export const WHEEL_LAYOUT = [
  { name: 'FL', x: 1.55, z: 1.96, steer: 1.0 },
  { name: 'FR', x: -1.55, z: 1.96, steer: 1.0 },
  { name: 'ML', x: 1.55, z: 0.02, steer: 0.0 },
  { name: 'MR', x: -1.55, z: 0.02, steer: 0.0 },
  { name: 'RL', x: 1.55, z: -1.91, steer: -0.32 },
  { name: 'RR', x: -1.55, z: -1.91, steer: -0.32 },
];

const ROVER_GLB_SCALE = 1.14;
export const WHEEL_RADIUS = 0.565 * ROVER_GLB_SCALE; // 0.644m true wheel radius on scaled GLB
export const REST_SUSPENSION_Y = WHEEL_RADIUS;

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
    this.pitchVel = 0.0;
    this.rollVel = 0.0;
    this.heaveVel = 0.0;
    this.lateralSlip = 0.0;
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
    this._isCabView = false;

    // Per-wheel dynamic state
    this.wheelStates = WHEEL_LAYOUT.map((w) => ({
      ...w,
      worldPos: new THREE.Vector3(),
      suspY: 0.0,
      suspVel: 0.0,
      groundY: 0.0,
      heat: 0.0,
      onLava: false,
      onCryo: false,
      collapse: 0.0,
    }));

    // Rigged GLB wheel nodes populated on load (`Wheel_0..5`)
    this.glbWheels = [];
    this.roverGlassMeshes = [];
    this.matLightbar = null;
    this.loadedTextures = [];

    // Scratch vectors (zero GC during physics loop!)
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._tmpA = new THREE.Vector3();
    this._tmpSample = {};
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this._buildMaterials();
    this._loadRoverGLB();
    this._buildCoreCanisters();
    this._buildCryoTurret();
    this._buildHeadlightBeams();
    this._syncVisualTransform();
  }

  _buildMaterials() {
    this.matSteel = new THREE.MeshStandardMaterial({
      color: 0x5d6673,
      metalness: 0.86,
      roughness: 0.28,
    });
    this.matCryoGlow = new THREE.MeshStandardMaterial({
      color: 0x14384a,
      emissive: new THREE.Color(0.35, 1.75, 2.55),
      emissiveIntensity: 1.0,
      roughness: 0.18,
    });
  }

  _loadRoverGLB() {
    // Rotate GLB 180 deg around Y so GLB forward (-Z) aligns with crawler chassis forward (+Z)!
    this.roverGroup = new THREE.Group();
    this.roverGroup.rotation.y = Math.PI;
    this.roverGroup.scale.setScalar(ROVER_GLB_SCALE);
    this.chassis.add(this.roverGroup);

    const loadGLBTex = (url, isColor = false, repeat = 2.0) => {
      const tex = loadTextureQueued(url, {
        srgb: isColor,
        flipY: false, // Mandatory for Blender GLB UVs
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: 8,
      });
      tex.repeat.set(repeat, repeat);
      this.loadedTextures.push(tex);
      return tex;
    };

    const loader = new GLTFLoader();
    loadGLBQueued(loader, './assets/craft-v3/caldera_crawler_v4.glb')
      .catch(() => loadGLBQueued(loader, './assets/craft-v3/caldera_crawler_v3.glb'))
      .then((gltf) => {
        const model = gltf.scene;

        // Calibrate Blender 4.5 craft-v4 45.7K-tri Armored 6x6 Volcanic Crawler PBR & crisp 5-way material separation!
        // Procedural 256x256 vulcanized rubber micro-grain + molded sidewall tread relief so tires read tactile at 1:1 Macro Wheel!
        const rubberCanvas = document.createElement('canvas');
        rubberCanvas.width = 256;
        rubberCanvas.height = 256;
        const rCtx = rubberCanvas.getContext('2d');
        const rImg = rCtx.createImageData(256, 256);
        for (let y = 0; y < 256; y++) {
          for (let x = 0; x < 256; x++) {
            const idx = (y * 256 + x) * 4;
            const n1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
            const grain = (n1 - Math.floor(n1));
            const rib = Math.sin((x / 256) * Math.PI * 24.0) * 0.5 + 0.5;
            const ring = Math.sin((y / 256) * Math.PI * 10.0) * 0.5 + 0.5;
            const v = Math.max(0, Math.min(255, Math.round((grain * 0.58 + rib * 0.24 + ring * 0.18) * 255)));
            rImg.data[idx] = v;
            rImg.data[idx + 1] = v;
            rImg.data[idx + 2] = v;
            rImg.data[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);
        const rubberBumpTex = new THREE.CanvasTexture(rubberCanvas);
        rubberBumpTex.wrapS = THREE.RepeatWrapping;
        rubberBumpTex.wrapT = THREE.RepeatWrapping;
        rubberBumpTex.repeat.set(8, 8);
        rubberBumpTex.anisotropy = 4;
        this.loadedTextures.push(rubberBumpTex);

        const rubberRoughCanvas = document.createElement('canvas');
        rubberRoughCanvas.width = 256;
        rubberRoughCanvas.height = 256;
        const rrCtx = rubberRoughCanvas.getContext('2d');
        const rrImg = rrCtx.createImageData(256, 256);
        for (let i = 0; i < rImg.data.length; i += 4) {
          const rVal = Math.max(185, Math.min(252, Math.round(188 + (rImg.data[i] / 255) * 64)));
          rrImg.data[i] = rVal;
          rrImg.data[i + 1] = rVal;
          rrImg.data[i + 2] = rVal;
          rrImg.data[i + 3] = 255;
        }
        rrCtx.putImageData(rrImg, 0, 0);
        const rubberRoughTex = new THREE.CanvasTexture(rubberRoughCanvas);
        rubberRoughTex.wrapS = THREE.RepeatWrapping;
        rubberRoughTex.wrapT = THREE.RepeatWrapping;
        rubberRoughTex.repeat.set(8, 8);
        rubberRoughTex.anisotropy = 4;
        this.loadedTextures.push(rubberRoughTex);

        const hubGunmetalMat = new THREE.MeshStandardMaterial({
          name: 'crawler_hub_gunmetal',
          color: 0x8696ac,
          metalness: 0.74,
          roughness: 0.26,
          envMapIntensity: 2.45,
        });
        const smokedGlassMat = new THREE.MeshPhysicalMaterial({
          name: 'crawler_ballistic_glass',
          color: 0x1a3450,
          emissive: new THREE.Color(0x0c2038),
          emissiveIntensity: 0.36,
          metalness: 0.32,
          roughness: 0.03,
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
          envMapIntensity: 3.6,
        });
        model.traverse((child) => {
          if (!child.isMesh || !child.material) return;
          child.castShadow = true;
          child.receiveShadow = true;
          const isWheelPart = (child.name && child.name.startsWith('Wheel')) || (child.parent && child.parent.name && child.parent.name.startsWith('Wheel'));

          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (let i = 0; i < mats.length; i++) {
            const mat = mats[i];
            const name = mat.name || '';
            if (name === 'crawler_armor_ochre') {
              if (isWheelPart) {
                if (Array.isArray(child.material)) child.material[i] = hubGunmetalMat;
                else child.material = hubGunmetalMat;
                continue;
              }
              // Brushed weathered titanium-ochre expedition armor (clearly distinct from matte-black tires & cool steel!)
              mat.color.setHex(0xa4784c);
              mat.metalness = 0.42;
              mat.roughness = 0.42;
              mat.envMapIntensity = 1.65;
            } else if (name === 'crawler_gunmetal') {
              // Crisp brushed cool titanium-gunmetal wheel arches, exo-cage, front winch bumper & double-wishbone A-arms!
              mat.color.setHex(0x76869c);
              mat.metalness = 0.56;
              mat.roughness = 0.34;
              mat.envMapIntensity = 2.15;
            } else if (name === 'crawler_rubber_tread') {
              // Deep matte soot-black vulcanized rubber w/ molded micro-grain bump + roughness breakup (sharp contrast vs gunmetal!)
              mat.color.setHex(0x0b0c0f);
              mat.metalness = 0.02;
              mat.roughness = 0.94;
              mat.envMapIntensity = 0.28;
              if (child.geometry && child.geometry.attributes && child.geometry.attributes.uv && !mat.bumpMap) {
                mat.bumpMap = rubberBumpTex;
                mat.bumpScale = 0.075;
                if (!mat.roughnessMap) mat.roughnessMap = rubberRoughTex;
              }
            } else if (name === 'crawler_ballistic_glass') {
              // Real recessed smoked mirror ballistic glass revealing dim amber cockpit HUD & crew headrests inside!
              if (Array.isArray(child.material)) child.material[i] = smokedGlassMat;
              else child.material = smokedGlassMat;
              child.castShadow = false;
              this.roverGlassMeshes.push(child);
              continue;
            } else if (name === 'crawler_dash_amber') {
              mat.color.setHex(0xffa438);
              mat.emissive = new THREE.Color(1.45, 0.68, 0.14);
              mat.emissiveIntensity = 1.25;
              mat.roughness = 0.16;
            } else if (name === 'crawler_thermal_glow') {
              // Deep recessed industrial radiator core & subtle ember tail-grille
              mat.color.setHex(0x280d06);
              mat.emissive = new THREE.Color(0.88, 0.18, 0.025);
              mat.emissiveIntensity = 0.44;
              mat.metalness = 0.56;
              mat.roughness = 0.42;
            } else if (name === 'crawler_led_headlamp') {
              mat.color.setHex(0xfff4da);
              mat.emissive = new THREE.Color(1.75, 1.48, 1.02);
              mat.emissiveIntensity = 1.25;
              mat.roughness = 0.08;
              this.matLightbar = mat;
            } else if (name === 'crawler_shock_red') {
              // Vivid anodized copper-crimson helical coil-over shock springs gleaming crisply behind every 6x6 wheel!
              mat.color.setHex(0xf6441a);
              mat.emissive = new THREE.Color(0x3a0802);
              mat.emissiveIntensity = 0.52;
              mat.metalness = 0.64;
              mat.roughness = 0.22;
              mat.envMapIntensity = 2.0;
            }
            mat.needsUpdate = true;
          }
        });

        // Wrap each axle-centered wheel node `Wheel_0..5` in a steering & suspension knuckle pivot
        // so all 6 deep-tread wheels spin cleanly on X, steer on Y, and articulate vertically over Voronoi slabs!
        this.glbWheels = new Array(6).fill(null);
        for (let i = 0; i < 6; i++) {
          const wheelObj = model.getObjectByName(`Wheel_${i}`);
          if (!wheelObj || !wheelObj.parent) continue;
          const parent = wheelObj.parent;
          const knuckle = new THREE.Group();
          knuckle.name = `WheelKnuckle_${i}`;
          knuckle.position.copy(wheelObj.position);
          const baseY = wheelObj.position.y;
          wheelObj.position.set(0, 0, 0);
          parent.add(knuckle);
          knuckle.add(wheelObj);
          this.glbWheels[i] = { knuckle, wheel: wheelObj, baseY };
        }

        this.roverGroup.add(model);

        if (this._isCabView) {
          for (const gm of this.roverGlassMeshes) gm.visible = false;
        }
        this._syncVisualTransform(0.016);
      })
      .catch((err) => {
        console.error('[Caldera 1200] Failed to load caldera_crawler_v3.glb:', err);
      });

    // Dual-temperature chiaroscuro crawler lighting: 2 blazing dynamic flickering 1200°C magma underglow PointLights
    // + 1 crisp cool volcanic-night twilight key (lean 3-light rig -> locked 60 FPS on Metal WebGL2!)
    this.magmaUnderBelly = new THREE.PointLight(0xff6414, 18.5, 17.5, 1.42);
    this.magmaUnderBelly.position.set(0, 0.28, -0.35);
    this.chassis.add(this.magmaUnderBelly);

    this.magmaUnderFront = new THREE.PointLight(0xff781e, 14.0, 14.5, 1.42);
    this.magmaUnderFront.position.set(0, 0.36, 2.05);
    this.chassis.add(this.magmaUnderFront);

    this.magmaUnderRear = null;

    const roverCoolKey = new THREE.PointLight(0x98ccff, 6.2, 16.0, 1.25);
    roverCoolKey.position.set(-2.4, 2.25, 2.15);
    this.chassis.add(roverCoolKey);
  }

  _buildCoreCanisters() {
    // 3 Rear Seismic Core Containment Canisters on the rover's aft equipment deck
    // (light up bright cyan-emerald as seismic cores are collected!)
    this.coreCanisters = [];
    const canGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.52, 12);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x162028,
        emissive: new THREE.Color(0.25, 2.4, 1.9),
        emissiveIntensity: 0.04,
        metalness: 0.35,
        roughness: 0.22,
      });
      const mesh = new THREE.Mesh(canGeo, mat);
      mesh.position.set((i - 1) * 0.36, 2.02, -2.55);
      mesh.rotation.x = 0.22;
      this.chassis.add(mesh);
      this.coreCanisters.push(mesh);
    }
  }

  _buildCryoTurret() {
    // Sleek recessed front-bumper Cryo-Foam twin emitter nozzles + liquid-N2 jet stream
    // Mounted cleanly under the front bumper lip so the sculpted orange hood & roof mast stay 100% spotless!
    this.turretPivot = new THREE.Group();
    this.turretPivot.position.set(0, 1.12, 2.74);
    this.chassis.add(this.turretPivot);

    const nozzleGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.46, 10);
    nozzleGeo.rotateX(Math.PI * 0.5);
    for (const side of [-0.14, 0.14]) {
      const barrel = new THREE.Mesh(nozzleGeo, this.matSteel);
      barrel.position.set(side, 0.0, 0.16);
      barrel.castShadow = true;
      this.turretPivot.add(barrel);
    }

    // Subtle cryo nozzle pressure ring (glows cyan when firing Cryo-Foam)
    const ringGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 18);
    this.cryoRingMesh = new THREE.Mesh(ringGeo, this.matCryoGlow);
    this.cryoRingMesh.position.set(0, 0.0, 0.32);
    this.turretPivot.add(this.cryoRingMesh);

    // High-velocity Pressurized Cryo-Foam Stream Mesh (tapered liquid-N2 jet stretching muzzle -> ground!)
    const jetGeo = new THREE.CylinderGeometry(0.12, 0.85, 1.0, 14, 16, true);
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
    this.cryoJetMesh.position.set(0, 0.0, 0.42);
    this.cryoJetMesh.visible = false;
    this.cryoJetMesh.frustumCulled = false;
    this.turretPivot.add(this.cryoJetMesh);
  }

  _buildHeadlightBeams() {
    const beamGeo = new THREE.ConeGeometry(2.5, 16.0, 14, 1, true);
    beamGeo.translate(0, -8.0, 0);
    beamGeo.rotateX(-Math.PI * 0.5);
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    // Positioned cleanly on the GLB's front bumper headlights (x = +-0.56*1.14, y = 1.15*1.14, z = 2.59*1.14)
    for (const side of [-0.64, 0.64]) {
      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.position.set(side, 1.31, 2.98);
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
    this.pitchVel = 0;
    this.rollVel = 0;
    this.heaveVel = 0;
    this.lateralSlip = 0;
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
      ws.suspVel = 0;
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
    for (const gm of this.roverGlassMeshes) {
      gm.visible = !this._isCabView;
    }
  }

  // Computes Driver Cab Camera position cleanly over the armored hood & front bumper with crisp caldera sightline!
  getCabCameraPose(outPos, outLook) {
    this.chassis.updateMatrixWorld(true);
    outPos.set(0, 2.38, 2.02).applyMatrix4(this.chassis.matrixWorld);
    outLook.set(0, 1.38, 24.0).applyMatrix4(this.chassis.matrixWorld);
  }

  // Fixed-step 6x6 crawler + terrain coupling update
  update(dt, input, terrain, audio = null, isAttract = false) {
    const safeDt = Math.min(dt, 0.05);
    const throttle = clamp(input.throttle || 0, -1, 1);
    const steerInput = clamp(input.steer || 0, -1, 1);
    this.diffLock = Boolean(input.diffLock);
    const wantCryo = Boolean(input.fireCryo);

    // 1. Progressive Speed-Sensitive 6x6 Steering (nimble low-speed crawl -> planted high-speed stability)
    const speedNorm = clamp(Math.abs(this.speed) / 18.0, 0, 1);
    const shapedSteer = Math.sign(steerInput) * Math.pow(Math.abs(steerInput), 1.22);
    const maxSteer = 0.58 - speedNorm * 0.27; // 0.58 rad slow -> 0.31 rad fast
    const targetSteer = shapedSteer * maxSteer;
    const steerRate = Math.abs(targetSteer) > Math.abs(this.steerAngle)
      ? (6.4 - speedNorm * 1.8)
      : (9.2 - speedNorm * 1.4);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1.0, safeDt * steerRate);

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

    const forwardSlope = (frontY - rearY) / 3.87;
    const lateralSlope = (leftY - rightY) / 3.10;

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
      this.speed *= Math.max(0, 1.0 - safeDt * 3.2);
      if (Math.abs(this.speed) < 0.08) this.speed = 0;
    }

    const slopeDrag = forwardSlope * (this.diffLock ? 4.2 : 11.5);
    this.speed -= slopeDrag * safeDt;

    if (lavaWheelCount > 0 && !isAttract) {
      const lavaFrac = lavaWheelCount / 6;
      const dragRate = this.diffLock ? 1.15 : 3.2;
      this.speed *= Math.max(0.25, 1.0 - lavaFrac * dragRate * safeDt);
    }
    this.speed = clamp(this.speed, -maxRevSpeed, maxFwdSpeed);

    // 6x6 Ackermann + rear-axle counter-steer turning with realistic volcanic-dust lateral slip & counter-steer recovery
    const turnSpeedFactor = clamp(Math.abs(this.speed) / 3.0, 0.24, 1.0);
    const steerDir = this.speed >= -0.2 ? 1.0 : -1.0;
    const gripFactor = this.diffLock ? 1.15 : (lavaWheelCount > 0 ? 0.68 : 0.94);
    const yawRate = this.steerAngle * 2.18 * turnSpeedFactor * steerDir * gripFactor;
    this.heading += yawRate * safeDt;

    // Lateral slip-angle buildup proportional to cornering load on loose basalt slag (smooth counter-steer recovery)
    const desiredSlip = clamp(-yawRate * clamp(Math.abs(this.speed) / 14.0, 0, 1) * (this.diffLock ? 0.14 : 0.26), -0.26, 0.26);
    this.lateralSlip += (desiredSlip - this.lateralSlip) * Math.min(1.0, safeDt * 5.2);

    // Advance position along heading + subtle lateral slip vector & softly deflect along outer caldera walls
    const travelAng = this.heading + this.lateralSlip;
    const nextX = this.position.x + Math.sin(travelAng) * this.speed * safeDt;
    const nextZ = this.position.z + Math.cos(travelAng) * this.speed * safeDt;
    const nextSample = terrain.sampleTerrain(nextX, nextZ, this._tmpSample);
    const nextR = Math.sqrt(nextX * nextX + nextZ * nextZ);

    const blockedWall = nextSample.height > 22.0 && !(Math.abs(nextX) < 20.0 && nextZ < -64.0);
    if (!blockedWall && nextR < 126.0) {
      this.position.x = nextX;
      this.position.z = nextZ;
    } else {
      // Soft radial wall deflection rather than hard reverse-pinning
      const radLen = Math.max(0.001, nextR);
      const nx = -nextX / radLen;
      const nz = -nextZ / radLen;
      this.position.x += nx * 0.35;
      this.position.z += nz * 0.35;
      this.speed *= 0.58;
      this.lateralSlip *= 0.4;
      this.shakeImpulse = Math.max(this.shakeImpulse, 0.38);
    }

    // Second-order heavy spring-damper suspension for vertical chassis heave, pitch & roll over lava crust ridges!
    const targetY = avgGroundY;
    const heaveErr = targetY - this.position.y;
    this.heaveVel += (heaveErr * 84.0 - this.heaveVel * 13.5) * safeDt;
    this.position.y += this.heaveVel * safeDt;
    // Clamp max compression so chassis never clips through sudden Voronoi ledges
    if (this.position.y < targetY - 0.36) {
      this.position.y = targetY - 0.36;
      this.heaveVel = Math.max(0, this.heaveVel);
    }

    const brakeDive = (throttle < -0.05 && this.speed > 1.0) ? 0.068 : 0.0;
    const accelSquat = (throttle > 0.05) ? -throttle * (this.diffLock ? 0.065 : 0.048) : 0.0;
    const targetPitch = -Math.atan(forwardSlope) + accelSquat + brakeDive;
    const cornerRoll = this.steerAngle * clamp(this.speed / 13.5, -1, 1) * 0.135;
    const targetRoll = Math.atan(lateralSlope) + cornerRoll;

    this.pitchVel += ((targetPitch - this.pitch) * 52.0 - this.pitchVel * 10.2) * safeDt;
    this.rollVel += ((targetRoll - this.roll) * 48.0 - this.rollVel * 9.8) * safeDt;
    this.pitch = clamp(this.pitch + this.pitchVel * safeDt, -0.52, 0.52);
    this.roll = clamp(this.roll + this.rollVel * safeDt, -0.48, 0.48);

    // Dynamic flickering 1200°C orange-gold magma underglow PointLights reacting to crust temperature & Cryo-Foam!
    const t = terrain.time || 0;
    const heatNorm = clamp((this.underCrustTempC - 280) / 880, 0.25, 1.35);
    const eruptBoost = 1.0 + (terrain.eruptionPulse || 0) * 0.75;
    const glacierAtten = 1.0 - (terrain.glacierMode || 0) * 0.78;
    const f1 = 0.80 + 0.16 * Math.sin(t * 14.3) + 0.10 * Math.cos(t * 23.1);
    const f2 = 0.82 + 0.14 * Math.cos(t * 11.7 + 1.8) + 0.09 * Math.sin(t * 19.4);
    const f3 = 0.78 + 0.18 * Math.sin(t * 16.9 + 3.4);
    if (this.magmaUnderBelly) {
      this.magmaUnderBelly.intensity = (16.0 + heatNorm * 13.5 + lavaWheelCount * 2.8) * f1 * eruptBoost * glacierAtten;
    }
    if (this.magmaUnderRear) {
      this.magmaUnderRear.intensity = (8.2 + heatNorm * 8.0 + lavaWheelCount * 1.8) * f3 * eruptBoost * glacierAtten;
    }
    if (this.magmaUnderFront) {
      const cryoMix = clamp(this.cryoImpactActive * 0.95, 0, 1);
      this.magmaUnderFront.color.setRGB(
        1.0 * (1.0 - cryoMix) + 0.22 * cryoMix,
        0.44 * (1.0 - cryoMix) + 0.84 * cryoMix,
        0.09 * (1.0 - cryoMix) + 1.0 * cryoMix
      );
      const baseFront = (11.5 + heatNorm * 9.0) * f2 * eruptBoost * glacierAtten;
      this.magmaUnderFront.intensity = baseFront * (1.0 - cryoMix * 0.45) + cryoMix * 16.5;
    }

    // Spin Wheel_0..5 proportionally to exact ground travel distance
    this.wheelSpin += (this.speed / WHEEL_RADIUS) * safeDt;

    // 4. Stamp 6-Wheel Tire Ruts + Superheating Weight into Living Terrain Grid!
    const prevDanger = this.plateDanger;
    for (let i = 0; i < 6; i++) {
      const ws = this.wheelStates[i];
      if (!isAttract) {
        terrain.stampWheel(ws.worldPos.x, ws.worldPos.z, speedRatio, safeDt);
      } else if (i >= 4) {
        terrain.stampHeat(ws.worldPos.x, ws.worldPos.z, 2.4, 0.28 * safeDt, 0.04 * safeDt);
      }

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
      if (lavaWheelCount >= 2 || maxCollapse > 0.72) {
        const dmgRate = (lavaWheelCount * 4.4 + (maxCollapse > 0.72 ? 8.5 : 0)) * (this.diffLock ? 0.8 : 1.0);
        this.hullHeat = clamp(this.hullHeat + dmgRate * safeDt, 0, 100);
        this.shakeImpulse = Math.max(this.shakeImpulse, 0.28);
      } else {
        const coolRate = cryoWheelCount >= 2 ? 12.0 : 4.2;
        this.hullHeat = clamp(this.hullHeat - coolRate * safeDt, 0, 100);
      }

      if (this.plateDanger > 0.38 && prevDanger <= 0.38 && audio) {
        audio.playBasaltCrack(0.9);
      }
    }

    // 6. Pressurized Cryo-Foam Turret Cannon (Flash-freezes lava channels for 6s!)
    const canFire = wantCryo && this.cryoTank > 0.04;
    this.cryoFiring = canFire;
    if (canFire) {
      this.cryoTank = Math.max(0, this.cryoTank - safeDt * 0.32);
      const aimDist = 11.5 + clamp(this.speed, 0, 16) * 0.42;
      const aimAng = this.heading + this.steerAngle * 0.45;
      const impX = this.position.x + Math.sin(aimAng) * aimDist;
      const impZ = this.position.z + Math.cos(aimAng) * aimDist;
      const impY = terrain.sampleTerrain(impX, impZ, this._tmpSample).height;
      this.cryoImpactPos.set(impX, impY, impZ);
      this.cryoImpactActive = Math.min(1.0, this.cryoImpactActive + safeDt * 9.0);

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

      this.turretPivot.rotation.y += (this.steerAngle * 0.45 - this.turretPivot.rotation.y) * Math.min(1.0, safeDt * 12.0);
      const muzzleWorld = this._tmpA.set(0, 0.12, 0.62).applyMatrix4(this.turretPivot.matrixWorld);
      const jetLen = clamp(muzzleWorld.distanceTo(this.cryoImpactPos), 4.0, 22.0);
      this.cryoJetMesh.visible = true;
      this.cryoJetMesh.scale.set(1, 1, jetLen);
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

    // Update animated cryo jet shader & LED lightbar emissive response
    this.cryoJetUniforms.uTime.value = terrain.time;
    this.cryoJetUniforms.uIntensity.value = this.cryoImpactActive * (this._isCabView ? 0.42 : 0.92);
    this.cryoJetMesh.position.set(0, 0.0, this._isCabView ? 1.15 : 0.42);
    this.matCryoGlow.emissiveIntensity = 0.08 + this.cryoImpactActive * 1.45;

    if (this.matLightbar) {
      this.matLightbar.emissiveIntensity = 0.88 + (this.diffLock ? 0.35 : 0.0) + Math.abs(throttle) * 0.16;
    }

    this.shakeImpulse = Math.max(0, this.shakeImpulse - safeDt * 2.2);

    // 7. Push crawler world position & headlights + cryo flash into terrain shader
    terrain.terrainUniforms.uRigPos.value.copy(this.position);
    terrain.terrainUniforms.uRigFwd.value.copy(this._fwd);
    terrain.terrainUniforms.uCryoImpactPos.value.copy(this.cryoImpactPos);
    terrain.terrainUniforms.uCryoImpactStrength.value = this.cryoImpactActive;

    // 8. Sync visual chassis + 6 independently articulating GLB wheel nodes (`Wheel_0..5`)!
    this._syncVisualTransform(safeDt);

    if (audio) {
      audio.updateRigAudio(Math.abs(this.speed), Math.abs(throttle), this.diffLock, this.cryoFiring, this.plateDanger);
    }
  }

  _syncVisualTransform(dt = 0.016) {
    this.root.position.copy(this.position);
    this._euler.set(this.pitch, this.heading, this.roll, 'YXZ');
    this.chassis.quaternion.setFromEuler(this._euler);

    for (let i = 0; i < 6; i++) {
      const ws = this.wheelStates[i];
      const relGround = ws.groundY - this.position.y;
      const desiredSusp = clamp(relGround, -0.36, 0.40);
      // Articulated wheel coil-over spring-damper over uneven lava crust ridges
      ws.suspVel += ((desiredSusp - ws.suspY) * 140.0 - ws.suspVel * 17.5) * dt;
      ws.suspY = clamp(ws.suspY + ws.suspVel * dt, -0.38, 0.42);

      const glbW = this.glbWheels[i];
      if (glbW) {
        glbW.knuckle.position.y = glbW.baseY + ws.suspY / ROVER_GLB_SCALE;
        glbW.knuckle.rotation.y = this.steerAngle * ws.steer;
        // GLB forward is -Z -> negative X rotation rolls wheel top toward -Z (vehicle forward!)
        glbW.wheel.rotation.x = -this.wheelSpin;
      }
    }
  }
}
