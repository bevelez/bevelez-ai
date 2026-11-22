// REDLINE UNDERGROUND — Cassette No. 17
// Rain-Soaked Midnight Downtown Cityscape: Dynamic Neon PMREM Cubemap, Nocturnal Sky Dome,
// Custom GLSL Lit-Window Skyscrapers, Procedural Vertical Neon Kanji/Cyber-Billboards,
// Overpass Pylons, Overhead Animated Monorail, Streetlamps w/ Subtle Mist Halos & GPU Rain Streaks.

import * as THREE from 'three';

const FOG_COLOR = new THREE.Color(0x060a16);
const FOG_DENSITY = 0.00245;

// Deterministic PRNG for consistent city layout
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- 1. Dynamic PMREM Neon City Environment Cubemap ---
function buildNeonPMREM(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x050914);

  // Midnight overcast urban sky gradient dome
  const domeGeo = new THREE.SphereGeometry(48, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -1.0, 1.0);
        vec3 zenith = vec3(0.02, 0.04, 0.11);
        vec3 horizon = vec3(0.11, 0.16, 0.30);
        vec3 ground = vec3(0.03, 0.05, 0.09);
        vec3 col = h >= 0.0
          ? mix(horizon, zenith, pow(h, 0.55))
          : mix(horizon * 0.7, ground, pow(-h, 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Crisp glowing neon city light strips & overhead highway lamps baked into reflection cubemap
  const rng = mulberry32(4217);
  const neonColors = [
    new THREE.Color(0.20, 1.65, 2.20), // electric cyan
    new THREE.Color(2.10, 0.32, 1.25), // hot magenta
    new THREE.Color(2.20, 1.12, 0.24), // sodium amber
    new THREE.Color(1.45, 1.75, 2.15), // cool crisp white
    new THREE.Color(0.35, 1.95, 1.15), // neon emerald
  ];

  // Overhead rhythmic streetlamp bands so car roofs & hoods get gorgeous racing light streaks!
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = 28;
    const y = 10 + (i % 3) * 6;
    const col = neonColors[i % neonColors.length];
    const mat = new THREE.MeshBasicMaterial({ color: col });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.4), mat);
    panel.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  }

  // Vertical skyline neon reflection pillars around horizon
  for (let i = 0; i < 36; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 32;
    const h = 5 + rng() * 14;
    const w = 0.8 + rng() * 2.2;
    const col = neonColors[Math.floor(rng() * neonColors.length)].clone().multiplyScalar(0.85);
    const mat = new THREE.MeshBasicMaterial({ color: col });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    strip.position.set(Math.cos(angle) * radius, 2 + rng() * 10, Math.sin(angle) * radius);
    strip.lookAt(0, strip.position.y, 0);
    envScene.add(strip);
  }

  // Subtle wet tarmac reflection bounce from below
  const floorStrip = new THREE.Mesh(
    new THREE.CircleGeometry(30, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.06, 0.14, 0.24) })
  );
  floorStrip.rotation.x = -Math.PI * 0.5;
  floorStrip.position.y = -12;
  envScene.add(floorStrip);

  const envRT = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();
  domeGeo.dispose();
  domeMat.dispose();
  return envRT.texture;
}

// --- 2. Nocturnal Rain-Lit Sky Dome ---
function buildNightSkyDome() {
  const geo = new THREE.SphereGeometry(920, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: FOG_COLOR }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uFogColor;
      varying vec3 vDir;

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
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 zenith = vec3(0.012, 0.020, 0.052);
        vec3 midSky = vec3(0.036, 0.058, 0.125);
        vec3 cityGlow = vec3(0.11, 0.10, 0.21);

        vec3 col = mix(cityGlow, midSky, smoothstep(0.0, 0.26, max(h, 0.0)));
        col = mix(col, zenith, smoothstep(0.22, 0.85, max(h, 0.0)));

        // Drifting storm-rain cloud deck underlit by downtown cyan/magenta/amber light pollution
        if (h > 0.01) {
          vec2 cloudUv = vDir.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.014, -uTime * 0.009);
          float c = fbm(cloudUv);
          float cloudMask = smoothstep(0.38, 0.78, c) * smoothstep(0.01, 0.14, h) * smoothstep(0.95, 0.22, h);
          float az = atan(vDir.z, vDir.x);
          vec3 underLit = mix(vec3(0.06, 0.14, 0.25), vec3(0.18, 0.07, 0.19), 0.5 + 0.5 * sin(az * 2.0 + 0.6));
          col += underLit * cloudMask * 0.58;
        }

        // Subtle horizon mist blending seamlessly into scene fog
        float hor = smoothstep(0.14, -0.02, h);
        col = mix(col, uFogColor * 1.15, hor);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, material: mat };
}

// --- 3. Procedural Zero-Blender Skyscrapers (Custom GLSL Lit-Window Facades) ---
function buildCitySkyscrapers(track) {
  const rng = mulberry32(88017);
  const placements = [];

  function tryPlace(x, z, w, d, h, rotY, styleSeed) {
    const radius = Math.hypot(w, d) * 0.5;
    const minDist = track.minDistanceToTrackXZ(x, z);
    // Guarantee generous clearance from road edges & barriers
    if (minDist < track.halfWidth + radius + 6.5) return false;
    // Check overlap with existing placed towers
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const minSep = (radius + p.radius) * 0.86;
      if (dx * dx + dz * dz < minSep * minSep) return false;
    }
    placements.push({ x, z, w, d, h, rotY, radius, styleSeed });
    return true;
  }

  // A. Street-lining buildings along both sides of circuit (non-tunnel sections + ground blocks)
  const N = track.samples.length;
  for (let i = 0; i < N; i += 8) {
    const s = track.samples[i];
    if (s.isTunnel && s.u > 0.77 && s.u < 0.89) continue; // keep tunnel buried/clean
    for (const side of [-1, 1]) {
      const w = 16 + rng() * 20;
      const d = 16 + rng() * 20;
      const lateral = side * (track.halfWidth + 14 + Math.max(w, d) * 0.5 + rng() * 14);
      const bx = s.pos.x + s.right.x * lateral;
      const bz = s.pos.z + s.right.z * lateral;
      const baseH = s.zone === 'downtown' || s.zone === 'chinatown' ? 42 : 28;
      const h = baseH + rng() * (s.zone === 'downtown' ? 88 : 54);
      const rotY = Math.atan2(s.tangent.x, s.tangent.z);
      tryPlace(bx, bz, w, d, h, rotY, rng());
    }
  }

  // B. Towering Downtown Core inside the circuit loop!
  for (let attempt = 0; attempt < 260; attempt++) {
    const bx = (rng() - 0.5) * 440;
    const bz = (rng() - 0.5) * 440;
    const distCenter = Math.hypot(bx, bz);
    const w = 18 + rng() * 26;
    const d = 18 + rng() * 26;
    const h = (distCenter < 130 ? 75 : 44) + rng() * (distCenter < 130 ? 115 : 65);
    const rotY = Math.floor(rng() * 4) * (Math.PI * 0.5) + (rng() - 0.5) * 0.15;
    tryPlace(bx, bz, w, d, h, rotY, rng());
  }

  // C. Outer Metropolitan Skyline Ring so vistas feel endless
  for (let i = 0; i < 110; i++) {
    const ang = (i / 110) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const dist = 390 + rng() * 220;
    const bx = Math.cos(ang) * dist;
    const bz = Math.sin(ang) * dist;
    const w = 24 + rng() * 34;
    const d = 24 + rng() * 34;
    const h = 50 + rng() * 130;
    tryPlace(bx, bz, w, d, h, rng() * Math.PI, rng());
  }

  // Base unit box shifted so y in [0, 1]
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  boxGeo.translate(0, 0.5, 0);

  const count = placements.length;
  const seedAttr = new Float32Array(count * 4);

  const bldgMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: FOG_COLOR },
      uFogDensity: { value: FOG_DENSITY }
    },
    vertexShader: /* glsl */ `
      attribute vec4 aBldgInfo; // x=width, y=height, z=depth, w=seed
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vLocalNormal;
      varying vec4 vInfo;

      void main() {
        vLocalPos = position;
        vLocalNormal = normal;
        vInfo = aBldgInfo;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        mat3 nMat = mat3(modelMatrix * instanceMatrix);
        vWorldNormal = normalize(nMat * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vLocalNormal;
      varying vec4 vInfo;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float isRoof = step(0.7, abs(vLocalNormal.y));

        // Base dark wet architectural glass curtain-wall tone
        float tintSeed = vInfo.w;
        vec3 wallBase = mix(vec3(0.016, 0.022, 0.038), vec3(0.028, 0.032, 0.048), tintSeed);

        // World-scale architectural curtain-wall UV in meters
        float uMeters = abs(vLocalNormal.x) > 0.5
          ? (vLocalPos.z + 0.5) * vInfo.z
          : (vLocalPos.x + 0.5) * vInfo.x;
        float vMeters = vLocalPos.y * vInfo.y;

        // Fine high-rise architectural proportions: ~3.2m floor-to-floor, slim 1.55m glass bays
        float floorH = 3.1 + fract(tintSeed * 7.3) * 0.55;
        float bayW = 1.45 + fract(tintSeed * 13.7) * 0.55;
        vec2 cell = vec2(floor(uMeters / bayW), floor(vMeters / floorH));
        vec2 f = vec2(fract(uMeters / bayW), fract(vMeters / floorH));

        // Sleek horizontal glass ribbon windows + dark structural floor spandrels & slim vertical mullions
        float mullionX = smoothstep(0.05, 0.11, f.x) * smoothstep(0.95, 0.89, f.x);
        float spandrelY = smoothstep(0.24, 0.30, f.y) * smoothstep(0.86, 0.80, f.y);
        float pane = mullionX * spandrelY * (1.0 - isRoof);

        // Office suites span 2-4 contiguous bays so lighting looks genuinely architectural!
        float suiteId = floor(cell.x * 0.35 + hash21(vec2(cell.y, tintSeed * 41.0)) * 3.0);
        float floorRand = hash21(vec2(cell.y, floor(tintSeed * 97.0)));
        float suiteRand = hash21(vec2(suiteId, cell.y) + vec2(tintSeed * 53.0, tintSeed * 29.0));
        float fineRand = hash21(cell + vec2(tintSeed * 19.0, 7.1));
        float litThresh = mix(0.76, 0.54, step(0.72, floorRand));
        float isLit = step(litThresh, suiteRand) * step(0.18, fineRand) * pane;

        // Suppress lights at extreme bottom/top parapet & mechanical floors
        float mechFloor = 1.0 - step(0.92, fract(cell.y / 14.0));
        isLit *= step(5.0, vMeters) * step(vMeters, vInfo.y - 2.8) * mechFloor;

        // Realistic nocturnal architectural interior color temperatures (no pastel noise!)
        float tempPick = hash21(vec2(suiteId * 1.7, cell.y * 1.3) + tintSeed * 19.0);
        vec3 winCol = tempPick < 0.52
          ? vec3(0.98, 0.76, 0.46)   // warm amber-tungsten office
          : (tempPick < 0.92
            ? vec3(0.62, 0.84, 1.04) // crisp cool daylight-fluorescent
            : vec3(0.32, 0.88, 1.05)); // cool architectural cyan server/studio room

        // Interior room depth gradient (brighter ceiling, darker desk sill + subtle vertical blinds)
        float blindGrad = (0.45 + 0.55 * smoothstep(0.24, 0.84, f.y)) * (0.85 + 0.15 * sin(f.x * 18.0));
        vec3 litEmission = winCol * isLit * blindGrad * (0.38 + 0.42 * suiteRand);

        // Ground-floor glowing urban retail storefront strip
        float groundShop = (1.0 - isRoof) * smoothstep(4.8, 4.1, vMeters) * smoothstep(0.6, 1.1, vMeters);
        float shopBay = smoothstep(0.06, 0.12, fract(uMeters * 0.24)) * smoothstep(0.94, 0.88, fract(uMeters * 0.24));
        vec3 shopCol = tintSeed < 0.48 ? vec3(0.10, 0.62, 0.88) : vec3(0.88, 0.42, 0.12);
        litEmission += shopCol * groundShop * shopBay * 0.34;

        // Crisp slender rooftop neon crown trim on tall towers (strictly calibrated ~1.05 HDR)
        float crownTrim = (1.0 - isRoof) * smoothstep(vInfo.y - 0.95, vInfo.y - 0.22, vMeters) * step(64.0, vInfo.y);
        vec3 crownCol = tintSeed < 0.36
          ? vec3(0.10, 0.96, 1.24)
          : (tintSeed < 0.70 ? vec3(1.18, 0.18, 0.68) : vec3(1.18, 0.58, 0.12));
        litEmission += crownCol * crownTrim * 0.82;

        // Dark reflective glass curtain-wall sheen catching sky & neon rim reflections
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        float moon = max(dot(N, normalize(vec3(0.35, 0.75, -0.45))), 0.0);
        vec3 glassRefl = mix(vec3(0.02, 0.04, 0.09), vec3(0.06, 0.11, 0.22), pane);
        vec3 col = wallBase * (0.60 + moon * 0.75) + glassRefl * fresnel * (0.65 + pane * 1.15);
        col += litEmission;

        // Exponential distance fog
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const inst = new THREE.InstancedMesh(boxGeo, bldgMat, count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const p = placements[i];
    dummy.position.set(p.x, -4.0, p.z); // anchored below street grade so hills/ramps never show gaps
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.w, p.h + 4.0, p.d);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    seedAttr[i * 4 + 0] = p.w;
    seedAttr[i * 4 + 1] = p.h + 4.0;
    seedAttr[i * 4 + 2] = p.d;
    seedAttr[i * 4 + 3] = p.styleSeed;
  }
  inst.instanceMatrix.needsUpdate = true;
  boxGeo.setAttribute('aBldgInfo', new THREE.InstancedBufferAttribute(seedAttr, 4));
  inst.frustumCulled = false;

  // --- Rooftop Blinking Red Aviation Beacons on the Tallest Towers ---
  const tallTowers = placements.filter((p) => p.h > 80);
  const beaconGeo = new THREE.SphereGeometry(0.65, 8, 8);
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.35, 0.14, 0.16) });
  const beacons = new THREE.InstancedMesh(beaconGeo, beaconMat, Math.max(1, tallTowers.length));
  tallTowers.forEach((p, idx) => {
    dummy.position.set(p.x, p.h + 1.2, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    beacons.setMatrixAt(idx, dummy.matrix);
  });
  beacons.instanceMatrix.needsUpdate = true;
  beacons.visible = tallTowers.length > 0;

  // Dark city ground plane far below streets so no abyss is ever visible off the overpass
  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshBasicMaterial({ color: 0x050812 })
  );
  groundPlane.rotation.x = -Math.PI * 0.5;
  groundPlane.position.y = -4.2;

  const group = new THREE.Group();
  group.add(groundPlane, inst, beacons);
  return { group, placements, bldgMat, beaconMat };
}

// --- 4. Procedural Vertical Neon Kanji & Street-Tuner Billboards ---
function createBillboardTexture(title, sub, accentHex, bgHex, vertical = true) {
  const c = document.createElement('canvas');
  c.width = vertical ? 256 : 512;
  c.height = vertical ? 640 : 224;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle cyber scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < c.height; y += 8) {
    ctx.fillRect(0, y, c.width, 2);
  }

  // Crisp glowing outer frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, c.width - 24, c.height - 24);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.strokeRect(26, 26, c.width - 52, c.height - 52);

  if (vertical) {
    // Vertical Kanji / bold characters stacked cleanly
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accentHex;
    ctx.font = '700 88px "Space Grotesk", sans-serif';
    const chars = Array.from(title);
    const step = (c.height - 210) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, c.width * 0.5, 115 + idx * step);
    });

    // Bottom horizontal sub-tag plate
    ctx.fillStyle = accentHex;
    ctx.fillRect(34, c.height - 96, c.width - 68, 54);
    ctx.fillStyle = '#060a14';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText(sub, c.width * 0.5, c.height - 69);
  } else {
    // Wide tuner billboard
    ctx.fillStyle = accentHex;
    ctx.fillRect(28, 28, 18, c.height - 56);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 66px "Chakra Petch", sans-serif';
    ctx.fillStyle = '#eef8ff';
    ctx.fillText(title, 66, c.height * 0.42);
    ctx.font = '700 30px "JetBrains Mono", monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(sub, 68, c.height * 0.74);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildNeonBillboards(track) {
  const group = new THREE.Group();
  const rng = mulberry32(9917);

  const verticalSpecs = [
    ['湾岸疾風', 'WANGAN 04', '#00e5ff', '#07111e'],
    ['紅線爆音', 'REDLINE', '#ff2a8a', '#160713'],
    ['夜光加速', 'N2O LAB', '#ff9e2c', '#180e06'],
    ['東京峠道', 'APEX GT', '#1aff9c', '#061610'],
    ['電光石火', 'TURBO X', '#48a8ff', '#07101f']
  ];
  const wideSpecs = [
    ['NITROUS LAB', 'STAGE III // TWIN TURBO', '#00e5ff', '#06101c'],
    ['APEX TUNING', 'FORGED JDM // BAYVIEW', '#ff2a8a', '#150712'],
    ['MIDNIGHT 04', 'UNDERGROUND CIRCUIT', '#ff9c32', '#170d06'],
    ['VELOCITY CO', 'CARBON AERO WORKS', '#26ffa8', '#06150f']
  ];

  const vMats = verticalSpecs.map(([t, s, a, b]) =>
    new THREE.MeshBasicMaterial({
      map: createBillboardTexture(t, s, a, b, true),
      color: new THREE.Color(1.06, 1.06, 1.10), // strictly calibrated so neon stays crisp & readable
      side: THREE.DoubleSide
    })
  );
  const wMats = wideSpecs.map(([t, s, a, b]) =>
    new THREE.MeshBasicMaterial({
      map: createBillboardTexture(t, s, a, b, false),
      color: new THREE.Color(1.06, 1.06, 1.10),
      side: THREE.DoubleSide
    })
  );

  const vGeo = new THREE.PlaneGeometry(5.2, 13.5);
  const wGeo = new THREE.PlaneGeometry(14.5, 6.2);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x101624, roughness: 0.5, metalness: 0.7 });

  const N = track.samples.length;
  for (let i = 10; i < N; i += 16) {
    const s = track.samples[i];
    if (s.isTunnel) continue;

    const side = i % 32 === 10 ? 1 : -1;
    const isVert = rng() > 0.38;
    const lat = side * (track.halfWidth + 5.8 + rng() * 6.5);
    const height = Math.max(s.pos.y, 0) + (isVert ? 10.5 + rng() * 14 : 11.5 + rng() * 10);

    const sign = new THREE.Mesh(
      isVert ? vGeo : wGeo,
      isVert ? vMats[Math.floor(rng() * vMats.length)] : wMats[Math.floor(rng() * wMats.length)]
    );
    sign.position.set(
      s.pos.x + s.right.x * lat,
      height,
      s.pos.z + s.right.z * lat
    );
    // Angle slightly toward oncoming drivers for maximum legibility
    const faceDir = new THREE.Vector3()
      .copy(s.right)
      .multiplyScalar(-side * 0.82)
      .addScaledVector(s.tangent, -0.57)
      .normalize();
    sign.lookAt(sign.position.clone().add(faceDir));

    // Support pole anchoring ground-adjacent signs
    if (height < 22 && !s.isOverpass) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.45, height, 0.45), frameMat);
      pole.position.set(sign.position.x, height * 0.5 - 2, sign.position.z);
      group.add(pole);
    }
    group.add(sign);
  }

  return group;
}

// --- 5. Elevated Overpass Concrete Pylons & Cross-City Animated Monorail ---
function buildOverpassAndMonorail(track) {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x1c2434,
    roughness: 0.78,
    metalness: 0.18
  });

  // Twin concrete support piers under elevated highway sections
  const N = track.samples.length;
  const pierGeo = new THREE.BoxGeometry(2.1, 1, 2.4);
  pierGeo.translate(0, -0.5, 0);
  const capGeo = new THREE.BoxGeometry(track.halfWidth * 1.9, 1.4, 2.6);

  const pierMatrices = [];
  const capMatrices = [];
  const dummy = new THREE.Object3D();
  const negTan = new THREE.Vector3();
  const basis = new THREE.Matrix4();

  for (let i = 0; i < N; i += 10) {
    const s = track.samples[i];
    if (s.pos.y < 3.6) continue;
    const h = s.pos.y + 4.5;
    negTan.copy(s.tangent).negate();
    basis.makeBasis(s.right, new THREE.Vector3(0, 1, 0), negTan);

    // Crossbeam cap beneath deck
    dummy.position.set(s.pos.x, s.pos.y - 1.75, s.pos.z);
    dummy.quaternion.setFromRotationMatrix(basis);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    capMatrices.push(dummy.matrix.clone());

    // Twin piers left & right
    for (const side of [-1, 1]) {
      const lat = side * (track.halfWidth * 0.65);
      dummy.position.set(s.pos.x + s.right.x * lat, s.pos.y - 1.9, s.pos.z + s.right.z * lat);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      pierMatrices.push(dummy.matrix.clone());
    }
  }

  if (pierMatrices.length > 0) {
    const pierInst = new THREE.InstancedMesh(pierGeo, concreteMat, pierMatrices.length);
    pierMatrices.forEach((m, i) => pierInst.setMatrixAt(i, m));
    pierInst.instanceMatrix.needsUpdate = true;

    const capInst = new THREE.InstancedMesh(capGeo, concreteMat, capMatrices.length);
    capMatrices.forEach((m, i) => capInst.setMatrixAt(i, m));
    capInst.instanceMatrix.needsUpdate = true;

    group.add(pierInst, capInst);
  }

  // --- Elevated City Monorail Viaduct Crossing High Above Downtown Straight ---
  const monoY = 29.5;
  const monoZ = -58;
  const monoLen = 680;
  const viaductBeam = new THREE.Mesh(new THREE.BoxGeometry(monoLen, 2.0, 4.2), concreteMat);
  viaductBeam.position.set(0, monoY, monoZ);
  group.add(viaductBeam);

  // Sleek slender glowing cyan under-rail guide strip
  const monoGuide = new THREE.Mesh(
    new THREE.BoxGeometry(monoLen, 0.14, 4.32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.14, 0.86, 1.18) })
  );
  monoGuide.position.set(0, monoY - 0.98, monoZ);
  group.add(monoGuide);

  // Sleek Night Monorail Train gliding periodically across the downtown boulevard!
  const trainGroup = new THREE.Group();
  const carBodyMat = new THREE.MeshStandardMaterial({
    color: 0x161f30,
    roughness: 0.28,
    metalness: 0.72
  });
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 1.12, 1.28) });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.32, 1.45) });

  for (let c = 0; c < 4; c++) {
    const xOff = (c - 1.5) * 14.8;
    const car = new THREE.Mesh(new THREE.BoxGeometry(13.8, 3.2, 3.3), carBodyMat);
    car.position.set(xOff, 2.7, 0);
    trainGroup.add(car);

    const win = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.05, 3.38), winMat);
    win.position.set(xOff, 3.05, 0);
    trainGroup.add(win);
  }
  const noseLight = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, 2.2), headMat);
  noseLight.position.set(29.2, 2.2, 0);
  trainGroup.add(noseLight);

  trainGroup.position.set(-200, monoY, monoZ);
  group.add(trainGroup);

  function update(time) {
    // Glide smoothly from x=-340 to +340
    const cycle = (time * 38) % 720;
    trainGroup.position.x = -360 + cycle;
  }

  return { group, update };
}

// --- 6. Streetlamps with Subtle Volumetric Rain-Mist Halos ---
function buildStreetlamps(track) {
  const group = new THREE.Group();
  const N = track.samples.length;

  // Place streetlamps every ~34m matching the wet asphalt puddle lamp rhythm!
  const lampInterval = 34.0;
  const countSteps = Math.floor(track.totalLength / lampInterval);
  const placements = [];

  for (let k = 0; k < countSteps; k++) {
    const dist = (k + 0.5) * lampInterval;
    const s = track.sampleAtDist(dist);
    if (s.isTunnel) continue;

    // Pair on both sides along straight/downtown, alternating on tight curves
    const sides = s.zone === 'downtown' ? [-1, 1] : [k % 2 === 0 ? -1 : 1];
    for (const side of sides) {
      const isAmber = (k + (side > 0 ? 1 : 0)) % 2 === 0;
      placements.push({
        pos: s.pos.clone(),
        right: s.right.clone(),
        up: s.up.clone(),
        tangent: s.tangent.clone(),
        side,
        isAmber
      });
    }
  }

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x1a2232,
    roughness: 0.45,
    metalness: 0.75
  });

  // Vertical pole + inward cantilever arm
  const poleGeo = new THREE.CylinderGeometry(0.14, 0.22, 9.6, 6);
  poleGeo.translate(0, 4.8, 0);
  const armGeo = new THREE.BoxGeometry(3.4, 0.16, 0.18);
  const bulbGeo = new THREE.BoxGeometry(1.15, 0.14, 0.42);
  // Subtle translucent rain-mist volumetric light cone beneath each lamp
  const coneGeo = new THREE.ConeGeometry(4.4, 9.2, 12, 1, true);
  coneGeo.translate(0, -4.6, 0);

  const count = placements.length;
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, count);
  const armInst = new THREE.InstancedMesh(armGeo, poleMat, count);
  const bulbAmberInst = new THREE.InstancedMesh(
    bulbGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.36, 0.78, 0.26) }),
    count
  );
  const bulbCyanInst = new THREE.InstancedMesh(
    bulbGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 1.12, 1.42) }),
    count
  );

  // Strictly subtle mist cone material with smooth Fresnel edge falloff (ZERO hard triangle edges!)
  const makeHaloMat = (r, g, b) => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(r, g, b) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vDist;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        vec4 mv = viewMatrix * wp;
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vDist;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float edgeSoft = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.4);
        float vertFade = pow(vUv.y, 2.1) * smoothstep(1.0, 0.82, vUv.y);
        float distFade = smoothstep(210.0, 42.0, vDist) * smoothstep(5.0, 16.0, vDist);
        float a = edgeSoft * vertFade * distFade * 0.085;
        gl_FragColor = vec4(uColor, a);
      }
    `
  });

  const haloAmber = new THREE.InstancedMesh(coneGeo, makeHaloMat(1.0, 0.56, 0.18), count);
  const haloCyan = new THREE.InstancedMesh(coneGeo, makeHaloMat(0.18, 0.76, 1.0), count);

  const dummy = new THREE.Object3D();
  const negTan = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  let amberIdx = 0;
  let cyanIdx = 0;

  for (let i = 0; i < count; i++) {
    const p = placements[i];
    negTan.copy(p.tangent).negate();
    basis.makeBasis(p.right, new THREE.Vector3(0, 1, 0), negTan);

    const poleLat = p.side * (track.halfWidth + 1.45);
    const px = p.pos.x + p.right.x * poleLat;
    const py = p.pos.y;
    const pz = p.pos.z + p.right.z * poleLat;

    dummy.position.set(px, py, pz);
    dummy.quaternion.setFromRotationMatrix(basis);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    const armLat = poleLat - p.side * 1.55;
    dummy.position.set(p.pos.x + p.right.x * armLat, py + 9.5, p.pos.z + p.right.z * armLat);
    dummy.updateMatrix();
    armInst.setMatrixAt(i, dummy.matrix);

    const bulbLat = poleLat - p.side * 2.95;
    dummy.position.set(p.pos.x + p.right.x * bulbLat, py + 9.38, p.pos.z + p.right.z * bulbLat);
    dummy.updateMatrix();

    if (p.isAmber) {
      bulbAmberInst.setMatrixAt(amberIdx, dummy.matrix);
      haloAmber.setMatrixAt(amberIdx, dummy.matrix);
      amberIdx++;
    } else {
      bulbCyanInst.setMatrixAt(cyanIdx, dummy.matrix);
      haloCyan.setMatrixAt(cyanIdx, dummy.matrix);
      cyanIdx++;
    }
  }

  poleInst.instanceMatrix.needsUpdate = true;
  armInst.instanceMatrix.needsUpdate = true;
  bulbAmberInst.count = amberIdx;
  haloAmber.count = amberIdx;
  bulbCyanInst.count = cyanIdx;
  haloCyan.count = cyanIdx;
  bulbAmberInst.instanceMatrix.needsUpdate = true;
  haloAmber.instanceMatrix.needsUpdate = true;
  bulbCyanInst.instanceMatrix.needsUpdate = true;
  haloCyan.instanceMatrix.needsUpdate = true;

  poleInst.frustumCulled = false;
  armInst.frustumCulled = false;
  bulbAmberInst.frustumCulled = false;
  bulbCyanInst.frustumCulled = false;
  haloAmber.frustumCulled = false;
  haloCyan.frustumCulled = false;

  group.add(poleInst, armInst, bulbAmberInst, bulbCyanInst, haloAmber, haloCyan);
  return group;
}

// --- 7. GPU-Wrapped Falling Midnight Rain Streaks ---
function buildMidnightRain() {
  const DROP_COUNT = 2200;
  const rng = mulberry32(314159);

  // Single vertical rain streak quad
  const baseGeo = new THREE.PlaneGeometry(0.032, 1.0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseGeo.index;
  geo.attributes.position = baseGeo.attributes.position;
  geo.attributes.uv = baseGeo.attributes.uv;

  const offsets = new Float32Array(DROP_COUNT * 3);
  const speeds = new Float32Array(DROP_COUNT);
  const BOX_XZ = 72;
  const BOX_Y = 34;

  for (let i = 0; i < DROP_COUNT; i++) {
    offsets[i * 3 + 0] = rng() * BOX_XZ;
    offsets[i * 3 + 1] = rng() * BOX_Y;
    offsets[i * 3 + 2] = rng() * BOX_XZ;
    speeds[i] = 24 + rng() * 14;
  }

  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
  geo.instanceCount = DROP_COUNT;

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uVelocity: { value: new THREE.Vector3() },
      uBoxSize: { value: new THREE.Vector3(BOX_XZ, BOX_Y, BOX_XZ) },
      uOpacity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute float aSpeed;
      uniform float uTime;
      uniform vec3 uCenter;
      uniform vec3 uVelocity;
      uniform vec3 uBoxSize;

      varying vec2 vUv;
      varying float vAlpha;

      void main() {
        vUv = uv;
        // Wrap seamlessly around camera box
        vec3 p = aOffset;
        p.y -= uTime * aSpeed;
        vec3 rel = mod(p - uCenter + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
        vec3 worldCenter = uCenter + rel;

        // Relative rain velocity vector (gravity + car speed streak!)
        vec3 streakVec = vec3(0.0, -aSpeed, 0.0) - uVelocity * 0.38;
        float streakLen = clamp(length(streakVec) * 0.036, 0.85, 2.75);
        vec3 streakDir = normalize(streakVec);

        // Billboard perpendicular to camera view and streak direction
        vec3 toCam = normalize(cameraPosition - worldCenter);
        vec3 side = normalize(cross(toCam, streakDir));

        vec3 worldPos = worldCenter + side * position.x + streakDir * (position.y * streakLen);
        float dist = length(worldCenter - cameraPosition);
        vAlpha = smoothstep(38.0, 8.0, dist) * smoothstep(1.2, 4.2, dist);

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        float taper = sin(vUv.y * 3.14159) * (1.0 - abs(vUv.x - 0.5) * 2.0);
        float a = taper * vAlpha * uOpacity * 0.32;
        vec3 col = vec3(0.55, 0.78, 1.0);
        gl_FragColor = vec4(col, a);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  function update(time, camPos, carVel, inTunnel) {
    mat.uniforms.uTime.value = time;
    mat.uniforms.uCenter.value.copy(camPos);
    mat.uniforms.uVelocity.value.copy(carVel);
    // Smoothly fade rain out inside covered Sub-Harbor Tunnel
    const targetOp = inTunnel ? 0.0 : 1.0;
    mat.uniforms.uOpacity.value += (targetOp - mat.uniforms.uOpacity.value) * 0.14;
  }

  return { mesh, update };
}

export function createMidnightCity(renderer, scene, track) {
  scene.background = FOG_COLOR.clone();
  scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), FOG_DENSITY);

  // Bake dynamic neon city PMREM cubemap for photoreal glossy car paint reflections!
  const envMap = buildNeonPMREM(renderer);
  scene.environment = envMap;

  // Scene Lighting (calibrated for moody nocturnal contrast + bright specular rim highlights)
  const hemiLight = new THREE.HemisphereLight(0x3a5fa8, 0x0b1222, 0.95);
  scene.add(hemiLight);

  const moonDir = new THREE.DirectionalLight(0x88b4ff, 1.35);
  moonDir.position.set(140, 220, -110);
  scene.add(moonDir);

  // Subtle magenta/cyan secondary nocturnal urban bounce light
  const cityBounce = new THREE.DirectionalLight(0xff4da6, 0.45);
  cityBounce.position.set(-160, 75, 130);
  scene.add(cityBounce);

  const sky = buildNightSkyDome();
  const skyline = buildCitySkyscrapers(track);
  const billboards = buildNeonBillboards(track);
  const overpass = buildOverpassAndMonorail(track);
  const lamps = buildStreetlamps(track);
  const rain = buildMidnightRain();

  scene.add(sky.mesh);
  scene.add(skyline.group);
  scene.add(billboards);
  scene.add(overpass.group);
  scene.add(lamps);
  scene.add(rain.mesh);

  function update(time, cameraPos, carVel, inTunnel) {
    sky.mesh.position.copy(cameraPos);
    sky.material.uniforms.uTime.value = time;
    skyline.bldgMat.uniforms.uTime.value = time;

    // Rhythmic blinking aviation beacons on tallest skyscrapers
    const blink = Math.sin(time * 2.6) > 0.35 ? 1.35 : 0.18;
    skyline.beaconMat.color.setRGB(blink, blink * 0.1, blink * 0.12);

    overpass.update(time);
    rain.update(time, cameraPos, carVel, inTunnel);
  }

  return {
    envMap,
    fogColor: FOG_COLOR,
    fogDensity: FOG_DENSITY,
    update
  };
}
