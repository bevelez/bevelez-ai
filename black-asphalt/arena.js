// BLACK ASPHALT: WRECKAGE — Nocturnal Brutalist Viaduct Megastructure, Dynamic Rain-City PMREM IBL,
// Volumetric Sodium-Vapor Floodlight Shafts, GPU Rain Streaks, Separate Pooled Destructible Pillars
// & Jersey Barriers, and Pre-Allocated Instanced Debris / HDR Spark / Spray / Core Pools.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_HALF, ARENA_CHAMFER } from './asphalt.js';

// --- Geometry Normalization Helper (Guarantees mergeGeometries Never Returns Null) ---
function prepGeo(geo, matrix = null) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  if (!g.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.25;
      uvs[i * 2 + 1] = pos.getY(i) * 0.25 + pos.getZ(i) * 0.25;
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

function makeMat4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

// --- Beveled Concrete & Architectural Profile Builders ---
function createBeveledBeamGeo(width, height, length, bevel = 0.12) {
  const hw = Math.max(0.05, width * 0.5 - bevel);
  const hh = Math.max(0.05, height * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, length - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 2
  });
  geo.center();
  return geo;
}

function createBlastWallSegmentGeo(segLen) {
  // Authentic brutalist battered retaining wall + upper cantilevered ledge
  const shape = new THREE.Shape();
  shape.moveTo(-1.35, 0.0);
  shape.lineTo(1.1, 0.0);
  shape.lineTo(0.82, 0.65);
  shape.lineTo(0.45, 1.35);
  shape.lineTo(0.68, 4.65);
  shape.lineTo(1.25, 5.15);
  shape.lineTo(1.25, 6.2);
  shape.lineTo(-1.35, 6.2);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: segLen,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2
  });
  geo.translate(0, 0, -segLen * 0.5);
  return geo;
}

function createJerseyBarrierGeo() {
  // Classic sloped brutalist concrete Jersey barrier profile
  const shape = new THREE.Shape();
  shape.moveTo(-0.44, 0.0);
  shape.lineTo(0.44, 0.0);
  shape.lineTo(0.42, 0.16);
  shape.lineTo(0.24, 0.42);
  shape.lineTo(0.15, 1.16);
  shape.lineTo(-0.15, 1.16);
  shape.lineTo(-0.24, 0.42);
  shape.lineTo(-0.42, 0.16);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 4.1,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2
  });
  geo.translate(0, 0.05, -2.05);
  return geo;
}

function createOctaPillarGeo(height = 14.5) {
  // Fluted chamfered octagonal concrete support column with flared capital & plinth via LatheGeometry
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(1.92, 0.0),
    new THREE.Vector2(1.92, 0.48),
    new THREE.Vector2(1.56, 0.92),
    new THREE.Vector2(1.42, 1.4),
    new THREE.Vector2(1.36, height - 2.3),
    new THREE.Vector2(1.62, height - 1.55),
    new THREE.Vector2(2.25, height - 0.55),
    new THREE.Vector2(2.25, height),
    new THREE.Vector2(0.01, height)
  ];
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.rotateY(Math.PI / 8);
  return geo;
}

function createConcreteSlabGeo() {
  // Irregular beveled fractured concrete chunk for tumbling pillar destruction
  const shape = new THREE.Shape();
  shape.moveTo(-0.72, -0.45);
  shape.lineTo(0.18, -0.58);
  shape.lineTo(0.76, -0.18);
  shape.lineTo(0.58, 0.48);
  shape.lineTo(-0.22, 0.62);
  shape.lineTo(-0.82, 0.16);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 1
  });
  geo.center();
  return geo;
}

function createArmorShardGeo() {
  // Sheared beveled gunmetal armor plate shard
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.22);
  shape.lineTo(0.45, -0.32);
  shape.lineTo(0.62, 0.14);
  shape.lineTo(-0.24, 0.34);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 1
  });
  geo.center();
  return geo;
}

function createOverchargeCoreGeo() {
  // Beveled hexagonal plasma-amber scrap core
  const shape = new THREE.Shape();
  const r = 0.62;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.10,
    bevelSegments: 2
  });
  geo.center();
  return geo;
}

// --- Triplanar Weathered Brutalist Concrete Material (Shared by Static Arena & Destructibles) ---
function createBrutalistConcreteMaterial(sharedUniforms) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    roughness: 0.78,
    metalness: 0.08,
    envMapIntensity: 1.05
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = sharedUniforms.uWetness;
    shader.uniforms.uLightning = sharedUniforms.uLightning;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vArenaWPos;
        varying vec3 vArenaWNorm;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 arenaWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          arenaWp = instanceMatrix * arenaWp;
        #endif
        arenaWp = modelMatrix * arenaWp;
        vArenaWPos = arenaWp.xyz;
        mat3 arenaNMat = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          arenaNMat = arenaNMat * mat3(instanceMatrix);
        #endif
        vArenaWNorm = normalize(arenaNMat * objectNormal);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uWetness;
        uniform float uLightning;
        varying vec3 vArenaWPos;
        varying vec3 vArenaWNorm;

        float cHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.12);
          return fract(p.x * p.y);
        }
        float cNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x),
            mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float cTriplanar(vec3 p, vec3 n, float scale) {
          vec3 w = pow(abs(n), vec3(4.0));
          w /= max(w.x + w.y + w.z, 0.0001);
          return cNoise(p.yz * scale) * w.x + cNoise(p.xz * scale) * w.y + cNoise(p.xy * scale) * w.z;
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 wn = normalize(vArenaWNorm);
        float nCoarse = cTriplanar(vArenaWPos, wn, 0.42);
        float nFine = cTriplanar(vArenaWPos, wn, 2.65);

        // Brutalist poured-concrete horizontal formwork lift lines & recessed expansion joints
        float liftSeam = smoothstep(0.04, 0.0, abs(fract(vArenaWPos.y * 0.45) - 0.5));
        float vertSeam = smoothstep(0.025, 0.0, abs(fract((vArenaWPos.x + vArenaWPos.z) * 0.125) - 0.5));
        float tieRod = smoothstep(0.11, 0.04, length(fract(vec2(vArenaWPos.x + vArenaWPos.z, vArenaWPos.y) * 0.5) - 0.5));

        // Vertical rain-grime water streaks running down concrete faces
        float streak = cNoise(vec2((vArenaWPos.x + vArenaWPos.z) * 1.45, vArenaWPos.y * 0.14));
        float wetLower = (1.0 - smoothstep(0.15, 2.85 + uWetness * 1.4, vArenaWPos.y));

        float concreteShade = mix(0.68, 1.24, nCoarse * 0.65 + nFine * 0.35);
        concreteShade *= (1.0 - liftSeam * 0.32 - vertSeam * 0.28 - tieRod * 0.25);
        concreteShade *= mix(1.0, 0.72, smoothstep(0.45, 0.85, streak) * (0.45 + 0.55 * uWetness));
        // Darken splashed concrete near flooded deck
        concreteShade *= mix(1.0, 0.48, wetLower);

        diffuseColor.rgb *= concreteShade;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float wetZoneR = 1.0 - smoothstep(0.1, 3.0 + uWetness * 1.6, vArenaWPos.y);
        float rainSheen = cTriplanar(vArenaWPos, normalize(vArenaWNorm), 0.75);
        roughnessFactor = mix(roughnessFactor, 0.16, clamp(wetZoneR * 0.88 + uWetness * 0.38 * rainSheen, 0.0, 0.92));
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        // Warm overhead sodium-vapor underside/rim bounce & viaduct mood glow
        vec2 nearLamp = (clamp(floor((vArenaWPos.xz + 48.0) / 32.0 + 0.5), vec2(0.0), vec2(3.0)) - vec2(1.5)) * 32.0;
        float lampD = length(vArenaWPos - vec3(nearLamp.x, 14.5, nearLamp.y));
        float sodiumBounce = exp(-lampD * 0.075) * (0.35 + 0.65 * max(0.0, -vArenaWNorm.y + 0.35));
        totalEmissiveRadiance += vec3(0.42, 0.20, 0.06) * sodiumBounce * 0.48;
        // Subtle storm lightning sky wash on upper concrete edges
        totalEmissiveRadiance += vec3(0.24, 0.34, 0.55) * uLightning * smoothstep(3.0, 16.0, vArenaWPos.y) * 0.45;
        `
      );
  };

  return mat;
}

// --- Dynamic Rain-City Nocturnal Sky Dome & PMREM IBL ---
function buildRainCitySkyAndPMREM(renderer, scene, sharedUniforms) {
  const skyGeo = new THREE.SphereGeometry(280, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uLightning: sharedUniforms.uLightning,
      uWetness: sharedUniforms.uWetness
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLightning;
      uniform float uWetness;
      varying vec3 vDir;

      float sHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 41.2);
        return fract(p.x * p.y);
      }
      float sNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
          mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Deep stormy nocturnal overcast gradient
        vec3 zenith = vec3(0.015, 0.025, 0.048);
        vec3 midSky = vec3(0.045, 0.068, 0.112);
        vec3 horizon = vec3(0.12, 0.088, 0.068);
        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.34, h));
        col = mix(col, zenith, smoothstep(0.28, 0.88, h));

        // Sodium-vapor urban horizon mist glow
        float sodiumBand = exp(-pow((d.y - 0.045) * 9.5, 2.0));
        float cityMod = 0.65 + 0.35 * sin(atan(d.z, d.x) * 4.0 + 0.8);
        col += vec3(0.55, 0.25, 0.08) * sodiumBand * cityMod * 0.52;

        // Animated storm cloud deck overhead
        vec2 cuv = d.xz / max(d.y + 0.22, 0.22) * 1.45 + vec2(uTime * 0.024, -uTime * 0.015);
        float c1 = sNoise(cuv);
        float c2 = sNoise(cuv * 2.3 + vec2(4.1, -2.7));
        float cloud = smoothstep(0.32, 0.82, c1 * 0.65 + c2 * 0.35);
        col += vec3(0.055, 0.075, 0.115) * cloud * smoothstep(0.04, 0.45, h);

        // Distant storm lightning illuminating thunderhead underside
        float flashCloud = pow(cloud, 1.8) * smoothstep(0.08, 0.65, h);
        col += vec3(0.85, 1.05, 1.55) * uLightning * (0.35 + 1.45 * flashCloud);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // Build rich nocturnal rain-city PMREM studio scene so chrome & wet armor gleam vividly
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const envSkyGeo = new THREE.SphereGeometry(60, 24, 16);
  const envSkyMat = skyMat.clone();
  envSkyMat.uniforms = {
    uTime: { value: 0 },
    uLightning: { value: 0.15 },
    uWetness: { value: 0.7 }
  };
  envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));

  // Overhead HDR sodium-vapor light strips + cool rain-sky cyan rim panels + red tailglow accent
  const cardGeo = new THREE.PlaneGeometry(14, 3.2);
  const sodiumCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.0, 0.65), side: THREE.DoubleSide });
  const coolCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 1.45, 2.35), side: THREE.DoubleSide });
  const redCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.15), side: THREE.DoubleSide });

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const card = new THREE.Mesh(cardGeo, i % 2 === 0 ? sodiumCardMat : coolCardMat);
    card.position.set(Math.cos(a) * 26, 16, Math.sin(a) * 26);
    card.lookAt(0, 0, 0);
    envScene.add(card);
  }
  const lowRedCard = new THREE.Mesh(new THREE.PlaneGeometry(24, 2.5), redCardMat);
  lowRedCard.position.set(0, 3.5, -30);
  lowRedCard.lookAt(0, 2, 0);
  envScene.add(lowRedCard);

  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;

  // Clean up temporary PMREM builder assets
  envSkyGeo.dispose();
  envSkyMat.dispose();
  cardGeo.dispose();
  sodiumCardMat.dispose();
  coolCardMat.dispose();
  redCardMat.dispose();
  lowRedCard.geometry.dispose();
  pmrem.dispose();

  return { skyDome, envRT };
}

// --- Destructible Pillar & Jersey Barrier Layout ---
export function getInitialDestructiblesLayout() {
  const pillars = [
    // Inner tactical ring (prime Nitro-Ram pillar-crush zones!)
    { x: -24, z: -24, radius: 1.78, height: 14.5 },
    { x:  24, z: -24, radius: 1.78, height: 14.5 },
    { x: -24, z:  24, radius: 1.78, height: 14.5 },
    { x:  24, z:  24, radius: 1.78, height: 14.5 },
    // Outer drift-apex pillars flanking deep puddles
    { x:   0, z: -48, radius: 1.78, height: 14.5 },
    { x:   0, z:  48, radius: 1.78, height: 14.5 },
    { x: -48, z:   0, radius: 1.78, height: 14.5 },
    { x:  48, z:   0, radius: 1.78, height: 14.5 },
    { x: -44, z: -44, radius: 1.78, height: 14.5 },
    { x:  44, z: -44, radius: 1.78, height: 14.5 },
    { x: -44, z:  44, radius: 1.78, height: 14.5 },
    { x:  44, z:  44, radius: 1.78, height: 14.5 }
  ];

  // 16 Concrete Jersey Barriers framing chicanes & dry-to-wet lane transitions
  const barriers = [
    { x: -12, z: -36, yaw: 0.0 },
    { x:  12, z: -36, yaw: 0.0 },
    { x: -12, z:  36, yaw: 0.0 },
    { x:  12, z:  36, yaw: 0.0 },
    { x: -36, z: -12, yaw: Math.PI * 0.5 },
    { x: -36, z:  12, yaw: Math.PI * 0.5 },
    { x:  36, z: -12, yaw: Math.PI * 0.5 },
    { x:  36, z:  12, yaw: Math.PI * 0.5 },
    // Diagonal chicane clusters near corners
    { x: -34, z: -34, yaw:  Math.PI * 0.25 },
    { x:  34, z: -34, yaw: -Math.PI * 0.25 },
    { x: -34, z:  34, yaw: -Math.PI * 0.25 },
    { x:  34, z:  34, yaw:  Math.PI * 0.25 },
    { x: -55, z: -22, yaw: Math.PI * 0.5 },
    { x:  55, z:  22, yaw: Math.PI * 0.5 },
    { x: -22, z:  55, yaw: 0.0 },
    { x:  22, z: -55, yaw: 0.0 }
  ];

  return { pillars, barriers };
}

/**
 * Builds the entire nocturnal brutalist viaduct arena, PMREM sky, lights, volumetric sodium shafts,
 * GPU rain streaks, separate pooled destructible pillars & Jersey barriers, and VFX rigid-body pools.
 */
export function createBrutalistArena(renderer, scene) {
  const sharedUniforms = {
    uTime: { value: 0.0 },
    uWetness: { value: 0.48 },
    uLightning: { value: 0.0 }
  };

  scene.fog = new THREE.FogExp2(0x070b13, 0.0086);
  const { skyDome, envRT } = buildRainCitySkyAndPMREM(renderer, scene, sharedUniforms);

  // --- Lighting Rig (Tightly Budgeted for Locked 60fps) ---
  const hemiLight = new THREE.HemisphereLight(0x5273a0, 0x2c1b10, 0.85);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xa6c4ee, 1.55);
  moonLight.position.set(-34, 58, -40);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 12;
  moonLight.shadow.camera.far = 160;
  const sSpan = 62;
  moonLight.shadow.camera.left = -sSpan;
  moonLight.shadow.camera.right = sSpan;
  moonLight.shadow.camera.top = sSpan;
  moonLight.shadow.camera.bottom = -sSpan;
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.04;
  scene.add(moonLight);
  scene.add(moonLight.target);

  // 2 Pooled Dynamic Combat PointLights (Explosion/Nitro Flare + Sodium Accent)
  const combatLightA = new THREE.PointLight(0xff7a22, 0, 42, 1.6);
  combatLightA.position.set(0, -20, 0);
  scene.add(combatLightA);

  const combatLightB = new THREE.PointLight(0xff2a1a, 0, 26, 1.7);
  combatLightB.position.set(0, -20, 0);
  scene.add(combatLightB);

  // --- Materials ---
  const concreteMat = createBrutalistConcreteMaterial(sharedUniforms);
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x242a32,
    roughness: 0.34,
    metalness: 0.84,
    envMapIntensity: 1.35
  });
  const sodiumEmissiveMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.1, 1.15, 0.38)
  });
  const hazardCollarMat = new THREE.MeshStandardMaterial({
    color: 0xd48e1a,
    roughness: 0.45,
    metalness: 0.25,
    emissive: new THREE.Color(0x3a1c04),
    emissiveIntensity: 0.6
  });

  // --- Static Brutalist Viaduct Megastructure (Merged Geometries -> 4 Static Draw Calls!) ---
  const concreteParts = [];
  const steelParts = [];
  const emissiveParts = [];
  const coneParts = [];
  const skylineParts = [];

  // 1. Octagonal Chamfered Perimeter Blast Walls + Buttress Piers + Drainage Culvert Hoods
  // 8 walls forming |x| <= 74, |z| <= 74, |x| + |z| <= 118
  const cDist = ARENA_CHAMFER - ARENA_HALF; // 44 -> straight wall span from -44 to +44 (length 88)
  const diagSpan = (ARENA_HALF - cDist) * Math.SQRT2; // 30 * sqrt2 ~= 42.43
  const diagCenter = (ARENA_HALF + cDist) * 0.5; // 59

  const wallSpecs = [
    // Cardinal walls (inward normal faces arena center)
    { x: 0, z: -ARENA_HALF, rotY: -Math.PI * 0.5, len: cDist * 2 + 2.2 },
    { x: 0, z:  ARENA_HALF, rotY:  Math.PI * 0.5, len: cDist * 2 + 2.2 },
    { x: -ARENA_HALF, z: 0, rotY: 0.0,            len: cDist * 2 + 2.2 },
    { x:  ARENA_HALF, z: 0, rotY: Math.PI,        len: cDist * 2 + 2.2 },
    // 45-degree chamfer blast walls
    { x: -diagCenter, z: -diagCenter, rotY: -Math.PI * 0.25, len: diagSpan + 2.4 },
    { x:  diagCenter, z: -diagCenter, rotY: -Math.PI * 0.75, len: diagSpan + 2.4 },
    { x:  diagCenter, z:  diagCenter, rotY:  Math.PI * 0.75, len: diagSpan + 2.4 },
    { x: -diagCenter, z:  diagCenter, rotY:  Math.PI * 0.25, len: diagSpan + 2.4 }
  ];

  for (const ws of wallSpecs) {
    // Main beveled concrete blast wall
    concreteParts.push(
      prepGeo(createBlastWallSegmentGeo(ws.len), makeMat4(ws.x, 0, ws.z, 0, ws.rotY, 0))
    );

    // Upper elevated concrete highway parapet overhang along top of wall
    concreteParts.push(
      prepGeo(
        createBeveledBeamGeo(3.6, 1.9, ws.len + 1.0, 0.16),
        makeMat4(ws.x, 10.6, ws.z, 0, ws.rotY, 0)
      )
    );

    // Heavy buttress piers & culvert steel grates spaced along wall
    const count = Math.max(3, Math.floor(ws.len / 14.5));
    const dirX = -Math.sin(ws.rotY);
    const dirZ = -Math.cos(ws.rotY);
    const inX = Math.cos(ws.rotY);
    const inZ = -Math.sin(ws.rotY);

    for (let i = 0; i <= count; i++) {
      const t = (i / count - 0.5) * (ws.len - 6.0);
      const bx = ws.x + dirX * t + inX * 0.55;
      const bz = ws.z + dirZ * t + inZ * 0.55;

      // Towering tapered buttress column supporting the elevated overpass deck
      concreteParts.push(
        prepGeo(
          createBeveledBeamGeo(2.3, 14.8, 2.2, 0.15),
          makeMat4(bx, 7.4, bz, 0, ws.rotY, 0)
        )
      );

      // Steel drainage culvert grate bay between buttresses
      if (i < count) {
        const tm = ((i + 0.5) / count - 0.5) * (ws.len - 6.0);
        const gx = ws.x + dirX * tm + inX * 1.18;
        const gz = ws.z + dirZ * tm + inZ * 1.18;
        steelParts.push(
          prepGeo(
            new THREE.BoxGeometry(0.18, 0.95, 3.8),
            makeMat4(gx, 0.52, gz, 0, ws.rotY, 0)
          )
        );
        // Subtle glowing amber tunnel/culvert beacon strip at mid-wall height
        if (i % 2 === 0) {
          emissiveParts.push(
            prepGeo(
              new THREE.BoxGeometry(0.16, 0.22, 2.6),
              makeMat4(ws.x + dirX * tm + inX * 0.96, 4.35, ws.z + dirZ * tm + inZ * 0.96, 0, ws.rotY, 0)
            )
          );
        }
      }
    }
  }

  // 2. Monumental Overhead Brutalist Viaduct Overpass Arches & Cantilevered Ceiling Ribs
  const archZs = [-48, -16, 16, 48];
  for (const az of archZs) {
    const spanX = az === -48 || az === 48 ? 132 : 148;
    // Main elevated viaduct box-girder deck spanning high overhead
    concreteParts.push(
      prepGeo(
        createBeveledBeamGeo(spanX, 2.8, 5.2, 0.22),
        makeMat4(0, 16.4, az)
      )
    );
    // Underside coffered concrete stiffening ribs
    concreteParts.push(
      prepGeo(
        createBeveledBeamGeo(spanX - 8, 1.35, 1.2, 0.12),
        makeMat4(0, 14.5, az - 1.7)
      )
    );
    concreteParts.push(
      prepGeo(
        createBeveledBeamGeo(spanX - 8, 1.35, 1.2, 0.12),
        makeMat4(0, 14.5, az + 1.7)
      )
    );
    // Angled brutalist arch haunches springing from left/right perimeter walls
    const haunchX = spanX * 0.5 - 8.5;
    concreteParts.push(
      prepGeo(
        createBeveledBeamGeo(16.0, 2.4, 4.4, 0.18),
        makeMat4(-haunchX, 11.4, az, 0, 0, 0.52)
      )
    );
    concreteParts.push(
      prepGeo(
        createBeveledBeamGeo(16.0, 2.4, 4.4, 0.18),
        makeMat4(haunchX, 11.4, az, 0, 0, -0.52)
      )
    );
  }

  // Longitudinal cross-viaduct concrete ribs framing the sky oculus
  const ribXs = [-48, -16, 16, 48];
  for (const rx of ribXs) {
    const spanZ = rx === -48 || rx === 48 ? 132 : 148;
    concreteParts.push(
      prepGeo(
        createBeveledBeamGeo(3.6, 2.3, spanZ, 0.18),
        makeMat4(rx, 17.6, 0)
      )
    );
    // Steel utility conduit trusses slung beneath longitudinal girders
    steelParts.push(
      prepGeo(
        new THREE.BoxGeometry(0.45, 0.55, spanZ - 14),
        makeMat4(rx, 15.85, 0)
      )
    );
  }

  // 3. 16 Overhead Sodium-Vapor Floodlights + Volumetric Cone Light Shafts (Aligned with Asphalt Shader Grid!)
  const lampCoords = [-48, -16, 16, 48];
  const lampPositions = [];
  for (const lx of lampCoords) {
    for (const lz of lampCoords) {
      if (Math.abs(lx) + Math.abs(lz) > 106) continue;
      lampPositions.push({ x: lx, z: lz });

      // Cantilevered steel floodlight fixture housing
      steelParts.push(
        prepGeo(new THREE.BoxGeometry(3.2, 0.55, 1.4), makeMat4(lx, 15.1, lz))
      );
      steelParts.push(
        prepGeo(new THREE.BoxGeometry(0.32, 1.4, 0.32), makeMat4(lx, 15.9, lz))
      );
      // Blazing HDR sodium-vapor diffuser lens
      emissiveParts.push(
        prepGeo(new THREE.BoxGeometry(2.75, 0.16, 0.96), makeMat4(lx, 14.78, lz))
      );

      // Volumetric additive rain-haze floodlight shaft cone (open-ended cylinder tapered top->bottom)
      const coneGeo = new THREE.CylinderGeometry(1.4, 11.2, 14.4, 14, 1, true);
      coneParts.push(prepGeo(coneGeo, makeMat4(lx, 7.55, lz)));
    }
  }

  // 4. Distant Nocturnal Brutalist Megacity Skyline & Viaduct Approaches Outside the Arena
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2 + 0.08;
    const dist = 104 + ((i * 37) % 52);
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    const bw = 11 + ((i * 19) % 18);
    const bd = 11 + ((i * 23) % 16);
    const bh = 32 + ((i * 41) % 68);
    skylineParts.push(
      prepGeo(new THREE.BoxGeometry(bw, bh, bd), makeMat4(tx, bh * 0.5 - 2.0, tz, 0, ang, 0))
    );
    // Occasional distant amber warning beacon atop brutalist megatowers
    if (i % 3 === 0) {
      emissiveParts.push(
        prepGeo(
          new THREE.BoxGeometry(bw * 0.45, 0.75, 0.75),
          makeMat4(tx - Math.cos(ang) * (bd * 0.52), bh * 0.78, tz - Math.sin(ang) * (bd * 0.52), 0, ang, 0)
        )
      );
    }
  }

  // Merge all static arena meshes into ultra-lean single draw calls
  const staticConcreteMesh = new THREE.Mesh(mergeGeometries(concreteParts, false), concreteMat);
  staticConcreteMesh.castShadow = true;
  staticConcreteMesh.receiveShadow = true;
  scene.add(staticConcreteMesh);

  const staticSteelMesh = new THREE.Mesh(mergeGeometries(steelParts, false), steelMat);
  staticSteelMesh.castShadow = false;
  staticSteelMesh.receiveShadow = true;
  scene.add(staticSteelMesh);

  const staticEmissiveMesh = new THREE.Mesh(mergeGeometries(emissiveParts, false), sodiumEmissiveMat);
  scene.add(staticEmissiveMesh);

  const skylineMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.88,
    metalness: 0.15
  });
  const skylineMesh = new THREE.Mesh(mergeGeometries(skylineParts, false), skylineMat);
  scene.add(skylineMesh);

  // Volumetric Sodium-Vapor Floodlight Shaft Material
  const volShaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWetness: sharedUniforms.uWetness
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWetness;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Soft cylindrical edge falloff so cones never look hard-edged
        float edge = pow(abs(dot(normalize(vWorldNormal), V)), 1.75);
        // Bright near sodium lamp (vUv.y = 1), fading softly toward wet floor (vUv.y = 0)
        float vert = pow(vUv.y, 1.45) * smoothstep(0.0, 0.14, vUv.y);
        // Subtle moving rain-mist shimmer inside shaft
        float mist = 0.82 + 0.18 * sin(vWorldPos.y * 0.85 + uTime * 3.8 + vWorldPos.x * 0.35);
        // Distance fade to keep horizon clean
        float distFade = smoothstep(135.0, 18.0, length(cameraPosition - vWorldPos));
        float alpha = edge * vert * mist * distFade * (0.048 + 0.032 * uWetness);
        vec3 col = mix(vec3(0.92, 0.44, 0.12), vec3(1.12, 0.66, 0.26), vUv.y);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `
  });
  const volShaftMesh = new THREE.Mesh(mergeGeometries(coneParts, false), volShaftMat);
  volShaftMesh.renderOrder = 4;
  scene.add(volShaftMesh);

  // Dispose temporary source arrays
  for (const arr of [concreteParts, steelParts, emissiveParts, coneParts, skylineParts]) {
    for (const g of arr) g.dispose();
  }

  // --- SEPARATE POOLED DESTRUCTIBLE SUPPORT PILLARS & JERSEY BARRIERS ---
  const layout = getInitialDestructiblesLayout();
  const pillarGeo = createOctaPillarGeo(14.5);
  const pillarMesh = new THREE.InstancedMesh(pillarGeo, concreteMat, layout.pillars.length);
  pillarMesh.castShadow = true;
  pillarMesh.receiveShadow = true;
  pillarMesh.frustumCulled = false;
  scene.add(pillarMesh);

  // Tactical amber-hazard warning band wrapping each destructible support pillar (visually tells player: RAMMABLE!)
  const collarGeo = new THREE.CylinderGeometry(1.50, 1.50, 0.52, 8);
  collarGeo.rotateY(Math.PI / 8);
  const collarMesh = new THREE.InstancedMesh(collarGeo, hazardCollarMat, layout.pillars.length);
  collarMesh.frustumCulled = false;
  scene.add(collarMesh);

  const barrierGeo = createJerseyBarrierGeo();
  const barrierMesh = new THREE.InstancedMesh(barrierGeo, concreteMat, layout.barriers.length);
  barrierMesh.castShadow = true;
  barrierMesh.receiveShadow = true;
  barrierMesh.frustumCulled = false;
  scene.add(barrierMesh);

  // --- PRE-ALLOCATED POOLED COMBAT DEBRIS, HDR SPARKS, SPRAY/FIRE, TRACERS & CORES ---
  const MAX_SLABS = 84;
  const slabGeo = createConcreteSlabGeo();
  const slabMesh = new THREE.InstancedMesh(slabGeo, concreteMat, MAX_SLABS);
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;
  slabMesh.frustumCulled = false;
  scene.add(slabMesh);

  const MAX_SHARDS = 64;
  const shardGeo = createArmorShardGeo();
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.85,
    envMapIntensity: 1.4
  });
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, MAX_SHARDS);
  shardMesh.castShadow = false;
  shardMesh.frustumCulled = false;
  scene.add(shardMesh);

  const MAX_SPARKS = 240;
  const sparkGeo = new THREE.BoxGeometry(0.048, 0.048, 0.82);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 6;
  scene.add(sparkMesh);

  // Soft volumetric radial puffs (billboarded in physics/render update) for Fire, Wreck Smoke & Hydroplane Spray
  const MAX_PUFFS = 120;
  const puffGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const puffMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0);
        #endif
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        vec2 d = vUv * 2.0 - 1.0;
        float r2 = dot(d, d);
        if (r2 > 1.0) discard;
        float soft = pow(1.0 - r2, 1.85);
        // Detect bright fire/nitro vs smoke/spray via luminance
        float lum = max(vColor.r, max(vColor.g, vColor.b));
        float alpha = soft * (lum > 1.2 ? 0.56 : 0.24);
        gl_FragColor = vec4(vColor, alpha);
      }
    `
  });
  const puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
  puffMesh.frustumCulled = false;
  puffMesh.renderOrder = 5;
  scene.add(puffMesh);

  // HDR Flak Autocannon Tracer Bolts
  const MAX_TRACERS = 48;
  const tracerGeo = new THREE.BoxGeometry(0.11, 0.11, 2.4);
  const tracerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.8, 1.35, 0.36),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false
  });
  const tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, MAX_TRACERS);
  tracerMesh.frustumCulled = false;
  tracerMesh.renderOrder = 7;
  scene.add(tracerMesh);

  // Glowing Overcharge Scrap Cores (dropped by wrecked rivals)
  const MAX_CORES = 12;
  const coreGeo = createOverchargeCoreGeo();
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.2, 1.25, 0.25)
  });
  const coreMesh = new THREE.InstancedMesh(coreGeo, coreMat, MAX_CORES);
  coreMesh.frustumCulled = false;
  scene.add(coreMesh);

  // Zero-out initial pool instances cleanly
  const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const _whiteCol = new THREE.Color(1, 1, 1);
  for (const [mesh, count, hasColor] of [
    [slabMesh, MAX_SLABS, false],
    [shardMesh, MAX_SHARDS, true],
    [sparkMesh, MAX_SPARKS, true],
    [puffMesh, MAX_PUFFS, true],
    [tracerMesh, MAX_TRACERS, false],
    [coreMesh, MAX_CORES, false]
  ]) {
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, _zeroMat);
      if (hasColor) mesh.setColorAt(i, _whiteCol);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (hasColor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // --- GPU-ANIMATED SLANTED STORM RAIN STREAKS (1 Draw Call, Zero CPU Loop!) ---
  const RAIN_COUNT = 2200;
  const rainBase = new Float32Array(RAIN_COUNT * 6); // 2 vertices per streak
  const rainSeeds = new Float32Array(RAIN_COUNT * 2);
  const rainEnds = new Float32Array(RAIN_COUNT * 2); // 0 = top, 1 = bottom
  for (let i = 0; i < RAIN_COUNT; i++) {
    const rx = Math.random() * 68.0;
    const ry = Math.random() * 28.0;
    const rz = Math.random() * 68.0;
    const seed = Math.random();
    rainBase[i * 6 + 0] = rx;
    rainBase[i * 6 + 1] = ry;
    rainBase[i * 6 + 2] = rz;
    rainBase[i * 6 + 3] = rx;
    rainBase[i * 6 + 4] = ry;
    rainBase[i * 6 + 5] = rz;
    rainSeeds[i * 2 + 0] = seed;
    rainSeeds[i * 2 + 1] = seed;
    rainEnds[i * 2 + 0] = 0.0;
    rainEnds[i * 2 + 1] = 1.0;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainBase, 3));
  rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rainSeeds, 1));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rainEnds, 1));

  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWetness: sharedUniforms.uWetness,
      uLightning: sharedUniforms.uLightning,
      uCamPos: { value: new THREE.Vector3() }
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aEnd;
      uniform float uTime;
      uniform float uWetness;
      uniform vec3 uCamPos;
      varying float vAlpha;
      varying float vSodium;

      void main() {
        float boxXZ = 68.0;
        float boxY = 28.0;
        float fallSpeed = (24.0 + aSeed * 12.0) * (0.85 + 0.35 * uWetness);
        vec3 p = position;
        p.y -= uTime * fallSpeed;
        p.x += uTime * (2.8 + uWetness * 3.5);

        // Wrap seamlessly around camera cube
        vec3 rel = mod(p - uCamPos + vec3(boxXZ * 0.5, 4.0, boxXZ * 0.5), vec3(boxXZ, boxY, boxXZ))
                 - vec3(boxXZ * 0.5, 4.0, boxXZ * 0.5);
        vec3 wp = uCamPos + rel;
        wp.y = max(0.05, wp.y);

        // Stretch raindrop along wind-slanted fall vector
        float streakLen = (0.75 + aSeed * 0.65) * (0.75 + 0.55 * uWetness);
        wp += vec3(-0.14 * uWetness, -1.0, 0.06) * streakLen * aEnd;

        // Hide extra drops at lower wetness for smooth storm escalation
        float activeDrop = step(aSeed, 0.32 + uWetness * 0.68);
        float dist = length(wp - uCamPos);
        float fade = smoothstep(38.0, 6.0, dist) * smoothstep(1.2, 4.2, dist);
        vAlpha = activeDrop * fade * mix(0.28, 0.04, aEnd) * (0.55 + 0.65 * uWetness);

        // Catch overhead sodium-vapor glow when passing near viaduct lamp pools
        vec2 lampC = (clamp(floor((wp.xz + 48.0) / 32.0 + 0.5), vec2(0.0), vec2(3.0)) - vec2(1.5)) * 32.0;
        vSodium = exp(-length(wp.xz - lampC) * 0.095);

        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightning;
      varying float vAlpha;
      varying float vSodium;
      void main() {
        if (vAlpha <= 0.002) discard;
        vec3 baseRain = mix(vec3(0.42, 0.54, 0.72), vec3(1.25, 0.76, 0.34), vSodium * 0.85);
        baseRain += vec3(0.75, 0.9, 1.2) * uLightning;
        gl_FragColor = vec4(baseRain, vAlpha);
      }
    `
  });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 8;
  scene.add(rainMesh);

  let lightningFlash = 0.0;
  let nextAutoLightning = 9.0;

  function pulseLightning(strength = 1.0) {
    lightningFlash = Math.max(lightningFlash, strength);
  }

  function update(dt, timeSec, wetness, camPos, playerPos) {
    sharedUniforms.uTime.value = timeSec;
    sharedUniforms.uWetness.value = wetness;

    // Storm lightning decay & sporadic high-wetness storm flickers
    lightningFlash = Math.max(0.0, lightningFlash - dt * 2.85);
    if (wetness > 0.65 && timeSec > nextAutoLightning) {
      nextAutoLightning = timeSec + 8.5 + Math.random() * 9.5;
      lightningFlash = Math.max(lightningFlash, 0.68 + Math.random() * 0.32);
    }
    sharedUniforms.uLightning.value = lightningFlash;
    moonLight.intensity = 1.55 + lightningFlash * 2.4;

    // Track directional shadow frustum cleanly around player
    if (playerPos) {
      moonLight.position.set(playerPos.x - 32, 58, playerPos.z - 38);
      moonLight.target.position.set(playerPos.x, 0, playerPos.z);
      moonLight.target.updateMatrixWorld();
    }

    if (camPos) {
      rainMat.uniforms.uCamPos.value.copy(camPos);
      skyDome.position.set(camPos.x, 0, camPos.z);
    }
  }

  function dispose() {
    envRT.dispose();
    skyDome.geometry.dispose();
    skyDome.material.dispose();
    staticConcreteMesh.geometry.dispose();
    staticSteelMesh.geometry.dispose();
    staticEmissiveMesh.geometry.dispose();
    skylineMesh.geometry.dispose();
    skylineMat.dispose();
    volShaftMesh.geometry.dispose();
    volShaftMat.dispose();
    pillarGeo.dispose();
    collarGeo.dispose();
    barrierGeo.dispose();
    slabGeo.dispose();
    shardGeo.dispose();
    sparkGeo.dispose();
    puffGeo.dispose();
    tracerGeo.dispose();
    coreGeo.dispose();
    rainGeo.dispose();
    rainMat.dispose();
    concreteMat.dispose();
    steelMat.dispose();
    sodiumEmissiveMat.dispose();
    hazardCollarMat.dispose();
    shardMat.dispose();
    sparkMat.dispose();
    puffMat.dispose();
    tracerMat.dispose();
    coreMat.dispose();
  }

  return {
    sharedUniforms,
    lampPositions,
    layout,
    pillarMesh,
    collarMesh,
    barrierMesh,
    pools: {
      slabMesh, MAX_SLABS,
      shardMesh, MAX_SHARDS,
      sparkMesh, MAX_SPARKS,
      puffMesh, MAX_PUFFS,
      tracerMesh, MAX_TRACERS,
      coreMesh, MAX_CORES
    },
    rainMesh,
    volShaftMesh,
    combatLightA,
    combatLightB,
    pulseLightning,
    getLightning: () => lightningFlash,
    update,
    dispose
  };
}
