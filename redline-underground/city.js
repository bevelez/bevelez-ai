// REDLINE UNDERGROUND — Cassette No. 17
// Rain-Soaked Midnight Downtown Cityscape: Dynamic Neon PMREM Cubemap, Nocturnal Sky Dome,
// Custom GLSL Lit-Window Skyscrapers, Procedural Vertical Neon Kanji/Cyber-Billboards,
// Overpass Pylons, Overhead Animated Monorail, Streetlamps w/ Subtle Mist Halos & GPU Rain Streaks.

import * as THREE from 'three';
import {
  GLSL_REDLINE_SH_MODULAR,
  GLSL_SOBEL_HELPER,
} from './gi-runtime.js';

const FOG_COLOR = new THREE.Color(0x0a1426);
const FOG_DENSITY = 0.0042;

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

// --- 1. Dynamic PMREM Midnight Sky + Neon City Environment Cubemap ---
function buildNeonPMREM(renderer, skyTex = null) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x050914);

  // Midnight overcast urban sky gradient dome (samples real `underground_neon_sky.webp` when loaded!)
  const domeGeo = new THREE.SphereGeometry(48, 32, 20);
  const fallbackTex = new THREE.DataTexture(new Uint8Array([16, 26, 52, 255]), 1, 1);
  fallbackTex.colorSpace = THREE.SRGBColorSpace;
  fallbackTex.needsUpdate = true;

  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uSkyTex: { value: skyTex || fallbackTex },
      uUseSkyTex: { value: skyTex ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSkyTex;
      uniform float uUseSkyTex;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -1.0, 1.0);
        vec3 zenith = vec3(0.025, 0.048, 0.125);
        vec3 horizon = vec3(0.12, 0.17, 0.32);
        vec3 ground = vec3(0.03, 0.05, 0.10);
        vec3 col = h >= 0.0
          ? mix(horizon, zenith, pow(max(h, 0.0001), 0.55))
          : mix(horizon * 0.72, ground, pow(max(-h, 0.0001), 0.45));

        if (uUseSkyTex > 0.5) {
          float az = atan(vDir.x, abs(vDir.z) < 1e-5 && abs(vDir.x) < 1e-5 ? 1e-5 : -vDir.z);
          float el = asin(clamp(vDir.y, -1.0, 1.0));
          float u = 0.5 + az / 2.25;
          float v = clamp(el / 0.88 + 0.025, 0.008, 0.992);
          vec3 texCol = texture2D(uSkyTex, vec2(u, v)).rgb;
          float zFade = smoothstep(0.68, 1.05, el);
          if (zFade > 0.001) {
            texCol = mix(texCol, texture2D(uSkyTex, vec2(0.5, 0.985)).rgb, zFade);
          }
          // Expand atmospheric cloud sky dynamically so clearcoat paint reflects luminous midnight clouds!
          vec3 skyHdr = texCol * 2.15 + max(texCol - vec3(0.22), vec3(0.0)) * 0.85;
          if (h >= 0.0) {
            col = mix(col * 0.35 + skyHdr, skyHdr, 0.85);
          } else {
            vec3 horizTex = texture2D(uSkyTex, vec2(u, 0.02)).rgb * 1.35;
            col = mix(horizTex * 0.65, ground, clamp(-h * 3.5, 0.0, 1.0));
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Cohesive Tokyo Wangan midnight reflection strips baked into PMREM cubemap
  // (warm sodium amber, cool sapphire, crisp silver-white, subtle crimson — zero garish neon green/pink!)
  const rng = mulberry32(4217);
  const neonColors = [
    new THREE.Color(0.32, 1.38, 2.25), // cool sapphire moonlight
    new THREE.Color(2.25, 1.24, 0.36), // warm sodium amber
    new THREE.Color(1.75, 1.98, 2.35), // crisp xenon silver-white
    new THREE.Color(1.92, 0.24, 0.38), // deep automotive crimson
    new THREE.Color(0.65, 1.18, 1.95), // misty twilight slate-blue
  ];

  // Overhead rhythmic highway light ribbons so car roofs & sculpted hoods catch razor-crisp cinema speculars!
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2;
    const radius = 26;
    const y = 11 + (i % 3) * 5.5;
    const col = neonColors[i % neonColors.length];
    const mat = new THREE.MeshBasicMaterial({ color: col });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.25), mat);
    panel.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  }

  // Crisp overhead zenith cool-moonlight softbox so clearcoat roofs & rear wings always gleam cleanly!
  const zenithRibbon = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 9),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 1.22, 1.78), side: THREE.DoubleSide })
  );
  zenithRibbon.rotation.x = Math.PI * 0.5;
  zenithRibbon.position.set(0, 26, 0);
  envScene.add(zenithRibbon);

  // Vertical skyline reflection bands around horizon
  for (let i = 0; i < 36; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 32;
    const h = 5 + rng() * 14;
    const w = 0.8 + rng() * 2.0;
    const col = neonColors[Math.floor(rng() * neonColors.length)].clone().multiplyScalar(0.75);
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
  fallbackTex.dispose();
  return envRT;
}

// --- 2. Brooding Rainy Midnight Metropolis Cloud Sky Dome (`underground_neon_sky.webp`) ---
function buildNightSkyDome(v2Assets = null) {
  const geo = new THREE.SphereGeometry(920, 40, 24);
  const fallbackTex = new THREE.DataTexture(new Uint8Array([14, 22, 44, 255]), 1, 1);
  fallbackTex.colorSpace = THREE.SRGBColorSpace;
  fallbackTex.needsUpdate = true;

  const uHasSkyTex = { value: v2Assets?.sky?.getTexture?.() ? 1.0 : 0.0 };
  if (v2Assets?.sky?.onReady) {
    v2Assets.sky.onReady(() => {
      uHasSkyTex.value = 1.0;
    });
  }

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: FOG_COLOR },
      uSkyTex: v2Assets?.sky?.uniform ?? { value: fallbackTex },
      uHasSkyTex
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
      uniform sampler2D uSkyTex;
      uniform float uHasSkyTex;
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
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, -0.2, 1.0);
        vec3 col;

        if (uHasSkyTex > 0.5) {
          float az = atan(dir.x, abs(dir.z) < 1e-5 && abs(dir.x) < 1e-5 ? 1e-5 : -dir.z);
          float el = asin(clamp(dir.y, -1.0, 1.0));
          // Seamless 360-deg mirrored panoramic wrap + gentle slow atmospheric storm drift
          float u = 0.5 + az / 2.25 + uTime * 0.0022;
          float v = clamp(el / 0.88 + 0.025, 0.008, 0.992);
          col = texture2D(uSkyTex, vec2(u, v)).rgb;

          // Smooth zenith blend prevents any azimuth pole pinch directly overhead
          float zenithFade = smoothstep(0.66, 1.05, el);
          if (zenithFade > 0.001) {
            vec3 zCol = texture2D(uSkyTex, vec2(0.5 + uTime * 0.0022, 0.985)).rgb;
            col = mix(col, zCol, zenithFade);
          }

          // Moody cohesive midnight rain-twilight sky with luminous sapphire-slate horizon haze
          float skyLum = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(vec3(skyLum), col, 0.55) * vec3(0.72, 0.92, 1.24);
          col += max(col - vec3(0.22), vec3(0.0)) * 0.24;
          float horizonBand = exp(-abs(max(h, 0.0) - 0.05) * 7.2);
          vec3 urbanHaze = mix(vec3(0.055, 0.115, 0.215), vec3(0.11, 0.13, 0.22), 0.5 + 0.5 * sin(az * 2.0 + 0.6));
          col += urbanHaze * horizonBand * 0.42;
        } else {
          vec3 zenith = vec3(0.014, 0.025, 0.058);
          vec3 midSky = vec3(0.042, 0.072, 0.145);
          vec3 cityGlow = vec3(0.085, 0.140, 0.235);
          col = mix(cityGlow, midSky, smoothstep(0.0, 0.28, max(h, 0.0)));
          col = mix(col, zenith, smoothstep(0.22, 0.85, max(h, 0.0)));
          if (h > 0.01) {
            vec2 cloudUv = dir.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.014, -uTime * 0.009);
            float c = fbm(cloudUv);
            float cloudMask = smoothstep(0.38, 0.78, c) * smoothstep(0.01, 0.14, h) * smoothstep(0.95, 0.22, h);
            float az = atan(dir.z, dir.x);
            vec3 underLit = mix(vec3(0.055, 0.125, 0.225), vec3(0.12, 0.11, 0.20), 0.5 + 0.5 * sin(az * 2.0 + 0.6));
            col += underLit * cloudMask * 0.54;
          }
        }

        // Seamless luminous twilight mist transition into exponential scene fog
        float hor = smoothstep(0.16, -0.02, h);
        col = mix(col, uFogColor * vec3(1.18, 1.28, 1.48), hor);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, material: mat };
}

// --- 3. Procedural Zero-Blender Skyscrapers (GLSL3 Lit-Window + Nano Banana Wet Brick PBR + C++ SH GI) ---
function buildCitySkyscrapers(track, giRuntime) {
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
  const trackAttr = new Float32Array(count * 4); // x=dist, y=signedLat, z=roadY, w=streetProx
  const basisAttr = new Float32Array(count * 4); // x=right.x, y=right.z, z=tan.x, w=tan.z
  const centerAttr = new Float32Array(count * 2); // x=bldgCenter.x, y=bldgCenter.z

  const giU = giRuntime?.uniforms ?? {};

  const bldgMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: FOG_COLOR },
      uFogDensity: { value: FOG_DENSITY },
      uBrickMap: giU.uBrickMap ?? { value: null },
      uGiSh0: giU.uGiSh0 ?? { value: null },
      uGiShX: giU.uGiShX ?? { value: null },
      uGiShY: giU.uGiShY ?? { value: null },
      uGiShZ: giU.uGiShZ ?? { value: null },
      uGiProbeMin: giU.uGiProbeMin ?? { value: new THREE.Vector3(-20, -13, 0) },
      uGiProbeMax: giU.uGiProbeMax ?? { value: new THREE.Vector3(20, 15, 68) },
      uGiIntensity: giU.uGiIntensity ?? { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      in vec4 aBldgInfo;   // x=width, y=height, z=depth, w=seed
      in vec4 aBldgTrack;  // x=sDist, y=signedLat, z=roadY, w=streetProx
      in vec4 aBldgBasis;  // x=right.x, y=right.z, z=tan.x, w=tan.z
      in vec2 aBldgCenter; // xz center of building footprint

      out vec3 vWorldPos;
      out vec3 vWorldNormal;
      out vec3 vLocalPos;
      out vec3 vLocalNormal;
      out vec4 vInfo;
      out vec4 vBldgTrack;
      out vec4 vBldgBasis;
      out vec2 vBldgCenter;

      void main() {
        vLocalPos = position;
        vLocalNormal = normal;
        vInfo = aBldgInfo;
        vBldgTrack = aBldgTrack;
        vBldgBasis = aBldgBasis;
        vBldgCenter = aBldgCenter;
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
      uniform sampler2D uBrickMap;

      ${GLSL_REDLINE_SH_MODULAR}
      ${GLSL_SOBEL_HELPER}

      in vec3 vWorldPos;
      in vec3 vWorldNormal;
      in vec3 vLocalPos;
      in vec3 vLocalNormal;
      in vec4 vInfo;
      in vec4 vBldgTrack;
      in vec4 vBldgBasis;
      in vec2 vBldgCenter;

      out vec4 fragColor;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N0 = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float isRoof = step(0.7, abs(vLocalNormal.y));

        float tintSeed = vInfo.w;

        // World-scale architectural curtain-wall & masonry UV in meters
        float uMeters = abs(vLocalNormal.x) > 0.5
          ? (vLocalPos.z + 0.5) * vInfo.z
          : (vLocalPos.x + 0.5) * vInfo.x;
        float vMeters = vLocalPos.y * vInfo.y;

        // --- Nano Banana Weathered Wet Underground Brick PBR + GLSL Sobel Micro-Normals ---
        vec2 brickUv = vec2(uMeters * 0.24, vMeters * 0.24);
        vec3 brickTex = texture(uBrickMap, brickUv).rgb;
        vec2 brickSobel = sampleSobelGrad(uBrickMap, brickUv, 1.0 / 512.0);
        float brickLum = rlLuma(brickTex);

        // Lower urban brick podium (0..18m) + masonry warehouses (42% of mid-rise blocks) + spandrel piers!
        float isBrickTower = step(0.56, tintSeed) * step(vInfo.y, 78.0);
        float podiumMask = smoothstep(21.0, 11.5, vMeters);
        float brickZone = clamp(max(podiumMask, isBrickTower * 0.88), 0.0, 1.0) * (1.0 - isRoof);

        // Fine high-rise architectural proportions with per-tower curtain-wall variety (zero repetitive grid!)
        float archStyle = fract(tintSeed * 11.3);
        float floorH = 3.25 + fract(tintSeed * 7.3) * 0.75;
        float bayW = (archStyle < 0.38 ? 1.85 : (archStyle < 0.74 ? 2.65 : 1.35)) + fract(tintSeed * 13.7) * 0.45;
        vec2 cell = vec2(floor(uMeters / bayW), floor(vMeters / floorH));
        vec2 f = vec2(fract(uMeters / bayW), fract(vMeters / floorH));

        // Sleek dark architectural glass ribbons + deep vertical fins & structural concrete spandrels
        float mullionW = archStyle < 0.45 ? 0.10 : 0.16;
        float mullionX = smoothstep(mullionW, mullionW + 0.05, f.x) * smoothstep(1.0 - mullionW, 1.0 - mullionW - 0.05, f.x);
        float spandrelY = smoothstep(0.28, 0.34, f.y) * smoothstep(0.84, 0.78, f.y);
        float pane = mullionX * spandrelY * (1.0 - isRoof);
        // Brick/concrete covers structural piers/spandrels AND heavy lower-street podiums
        float brickMask = clamp((1.0 - pane) * (0.52 + 0.48 * brickZone) + brickZone * (1.0 - pane * 0.74), 0.0, 1.0) * (1.0 - isRoof);

        // Perturb facade normal with Sobel brick relief (strong on wet masonry, flat on sleek glass panes)
        vec3 wallUp = vec3(0.0, 1.0, 0.0);
        vec3 wallRight = normalize(cross(wallUp, N0 + vec3(0.0, 0.0, 1e-4)));
        float bumpStrength = brickMask * 3.4;
        vec3 N = normalize(N0 - wallRight * brickSobel.x * bumpStrength - wallUp * brickSobel.y * bumpStrength);

        // Rain-dampened dark wet streaks near lower street splash zone!
        float rainStreak = 0.5 + 0.5 * sin(uMeters * 1.4 + floor(uMeters * 0.5) * 3.7);
        float wallWetness = clamp(smoothstep(28.0, 3.0, vMeters) * (0.55 + 0.45 * rainStreak), 0.15, 0.94);

        vec3 glassBase = mix(vec3(0.012, 0.018, 0.034), vec3(0.020, 0.028, 0.046), tintSeed);
        vec3 brickAlbedo = brickTex * mix(vec3(0.24, 0.26, 0.34), vec3(0.14, 0.17, 0.24), wallWetness * 0.65);
        vec3 wallBase = mix(glassBase, brickAlbedo, brickMask);

        // Sparse, architectural late-night Tokyo office bands (eliminates noisy bright yellow/cyan checkerboards!)
        float suiteId = floor(cell.x * 0.22 + hash21(vec2(cell.y, tintSeed * 41.0)) * 3.0);
        float floorRand = hash21(vec2(cell.y, floor(tintSeed * 97.0)));
        float suiteRand = hash21(vec2(suiteId, cell.y) + vec2(tintSeed * 53.0, tintSeed * 29.0));
        float fineRand = hash21(cell + vec2(tintSeed * 19.0, 7.1));
        float towerDark = step(0.16, fract(tintSeed * 5.7)); // some monolith glass towers stay sleek & quiet at 2 AM
        float litThresh = mix(0.87, 0.72, step(0.80, floorRand));
        float isLit = step(litThresh, suiteRand) * step(0.26, fineRand) * pane * towerDark;

        float mechFloor = 1.0 - step(0.86, fract(cell.y / 11.0));
        isLit *= step(7.0, vMeters) * step(vMeters, vInfo.y - 3.6) * mechFloor;

        float tempPick = hash21(vec2(suiteId * 1.7, cell.y * 1.3) + tintSeed * 19.0);
        vec3 winCol = tempPick < 0.48
          ? vec3(0.95, 0.68, 0.36)   // restrained warm tungsten office glow
          : (tempPick < 0.88
            ? vec3(0.56, 0.78, 0.98) // cool midnight architectural daylight
            : vec3(0.38, 0.76, 1.02));

        float blindGrad = (0.38 + 0.62 * smoothstep(0.28, 0.82, f.y)) * (0.88 + 0.12 * sin(f.x * 16.0));
        vec3 litEmission = winCol * isLit * blindGrad * (0.20 + 0.28 * suiteRand);

        // Restrained ground-floor architectural recessed lobby glass (replaces loud bright orange base stripe!)
        float groundShop = (1.0 - isRoof) * smoothstep(4.6, 3.8, vMeters) * smoothstep(0.6, 1.2, vMeters);
        float shopBay = smoothstep(0.12, 0.18, fract(uMeters * 0.22)) * smoothstep(0.88, 0.82, fract(uMeters * 0.22));
        float shopLit = step(0.45, hash21(vec2(floor(uMeters * 0.22), tintSeed * 31.0)));
        vec3 shopCol = tintSeed < 0.55 ? vec3(0.22, 0.54, 0.86) : vec3(0.82, 0.48, 0.20);
        litEmission += shopCol * groundShop * shopBay * shopLit * 0.15;

        // Subtle architectural penthouse crown accent strictly on tallest landmarks
        float crownTrim = (1.0 - isRoof) * smoothstep(vInfo.y - 0.85, vInfo.y - 0.20, vMeters) * step(82.0, vInfo.y);
        vec3 crownCol = tintSeed < 0.45
          ? vec3(0.28, 0.72, 1.08)
          : (tintSeed < 0.80 ? vec3(1.04, 0.56, 0.18) : vec3(0.82, 0.90, 1.02));
        litEmission += crownCol * crownTrim * 0.42;

        // --- C++ 3-Bounce Modular 3D L1 SH Volumetric Neon Bounce (Restrained & Cohesive!) ---
        float streetProx = vBldgTrack.w;
        vec3 giBounce = vec3(0.0);
        if (streetProx > 0.02 && isRoof < 0.5) {
          float sampleLat = sign(vBldgTrack.y) * min(abs(vBldgTrack.y), 17.6);
          float relH = clamp(vWorldPos.y - vBldgTrack.z, 0.4, 13.5);
          float alongS = vBldgTrack.x + dot(vWorldPos.xz - vBldgCenter, vBldgBasis.zw);
          vec3 canonN = normalize(vec3(
            N.x * vBldgBasis.x + N.z * vBldgBasis.y,
            N.y,
            N.x * vBldgBasis.z + N.z * vBldgBasis.w
          ));
          vec3 shIrradRaw = sampleRedlineSH(sampleLat, relH, alongS, 0.0, canonN);
          vec3 shIrrad = mix(vec3(rlLuma(shIrradRaw)), shIrradRaw, 0.46);
          float heightFalloff = smoothstep(32.0, 2.0, max(vWorldPos.y - vBldgTrack.z, 0.0));
          giBounce = shIrrad * streetProx * (0.20 + 0.80 * heightFalloff);
        }

        // Direct moonlight + subtle rain-wet architectural glass & masonry reflections
        float fresnel = pow(max(1.0 - clamp(dot(N, V), 0.0, 1.0), 0.0001), 3.4);
        float moon = max(dot(N, normalize(vec3(0.35, 0.75, -0.45))), 0.0);
        vec3 glassRefl = mix(vec3(0.024, 0.048, 0.095), vec3(0.065, 0.125, 0.225), pane);
        float wetBrickSpec = fresnel * wallWetness * brickMask * (0.35 + 0.65 * smoothstep(0.04, 0.14, brickLum));

        vec3 col = wallBase * (0.42 + moon * 0.65)
          + (wallBase / 3.14159265) * giBounce * mix(0.45, 0.85, brickMask)
          + giBounce * wetBrickSpec * 0.055
          + glassRefl * fresnel * (0.65 + pane * 1.25);
        col += litEmission;

        // Cohesive Luminous Midnight-Mist Depth Fog + Street-Level Atmospheric Rain Haze!
        // Distant towers dissolve gracefully into misty twilight blue-slate (zero flat cardboard walls!)
        float dist = length(cameraPosition - vWorldPos);
        float baseFog = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        float heightMist = exp(-max(vWorldPos.y + 2.0, 0.0) * 0.024) * smoothstep(24.0, 190.0, dist) * 0.48;
        float fogF = clamp(baseFog + heightMist * (1.0 - baseFog), 0.0, 1.0);
        // Mist glows subtly brighter near the hazy metropolitan horizon, darker near upper zenith
        vec3 mistCol = mix(
          uFogColor * vec3(1.12, 1.24, 1.44),
          uFogColor * vec3(0.76, 0.88, 1.08),
          smoothstep(10.0, 120.0, max(vWorldPos.y, 0.0))
        );
        col = mix(col, mistCol, fogF);

        fragColor = vec4(col, 1.0);
      }
    `
  });

  const inst = new THREE.InstancedMesh(boxGeo, bldgMat, count);
  const dummy = new THREE.Object3D();
  const trackSamples = track.samples;
  const tLen = trackSamples.length;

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

    // Project building center onto nearest circuit track sample for modular C++ SH probe lookup
    let bestS = trackSamples[0];
    let bestD2 = Infinity;
    for (let k = 0; k < tLen; k += 2) {
      const s = trackSamples[k];
      const dx = p.x - s.pos.x;
      const dz = p.z - s.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestS = s;
      }
    }
    const dx = p.x - bestS.pos.x;
    const dz = p.z - bestS.pos.z;
    const signedLat = dx * bestS.right.x + dz * bestS.right.z;
    const dEdge = Math.max(0, Math.sqrt(bestD2) - p.radius);
    const streetProx = THREE.MathUtils.clamp(1.0 - (dEdge - 14.0) / 80.0, 0.0, 1.0);

    trackAttr[i * 4 + 0] = bestS.dist;
    trackAttr[i * 4 + 1] = signedLat >= 0 ? Math.max(signedLat, 14.0) : Math.min(signedLat, -14.0);
    trackAttr[i * 4 + 2] = bestS.pos.y;
    trackAttr[i * 4 + 3] = streetProx;

    basisAttr[i * 4 + 0] = bestS.right.x;
    basisAttr[i * 4 + 1] = bestS.right.z;
    basisAttr[i * 4 + 2] = bestS.tangent.x;
    basisAttr[i * 4 + 3] = bestS.tangent.z;

    centerAttr[i * 2 + 0] = p.x;
    centerAttr[i * 2 + 1] = p.z;
  }
  inst.instanceMatrix.needsUpdate = true;
  boxGeo.setAttribute('aBldgInfo', new THREE.InstancedBufferAttribute(seedAttr, 4));
  boxGeo.setAttribute('aBldgTrack', new THREE.InstancedBufferAttribute(trackAttr, 4));
  boxGeo.setAttribute('aBldgBasis', new THREE.InstancedBufferAttribute(basisAttr, 4));
  boxGeo.setAttribute('aBldgCenter', new THREE.InstancedBufferAttribute(centerAttr, 2));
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
    ['湾岸疾風', 'WANGAN 04', '#4ec4ff', '#050a14'],
    ['紅線爆音', 'REDLINE',   '#e63856', '#10060c'],
    ['夜光加速', 'N2O LAB',   '#f09a38', '#120b05'],
    ['東京峠道', 'APEX GT',   '#88c8ff', '#060c16'],
    ['電光石火', 'TURBO X',   '#f2a648', '#110b06']
  ];
  const wideSpecs = [
    ['NITROUS LAB', 'STAGE III // TWIN TURBO', '#4ec4ff', '#050a14'],
    ['APEX TUNING', 'FORGED JDM // BAYVIEW',   '#e63856', '#10060c'],
    ['MIDNIGHT 04', 'UNDERGROUND CIRCUIT',     '#f09a38', '#120b05'],
    ['VELOCITY CO', 'CARBON AERO WORKS',       '#88c8ff', '#060c16']
  ];

  const vMats = verticalSpecs.map(([t, s, a, b]) =>
    new THREE.MeshBasicMaterial({
      map: createBillboardTexture(t, s, a, b, true),
      color: new THREE.Color(0.80, 0.84, 0.92), // cohesive rainy cinema restraint (no screaming neon stickers!)
      side: THREE.DoubleSide
    })
  );
  const wMats = wideSpecs.map(([t, s, a, b]) =>
    new THREE.MeshBasicMaterial({
      map: createBillboardTexture(t, s, a, b, false),
      color: new THREE.Color(0.80, 0.84, 0.92),
      side: THREE.DoubleSide
    })
  );

  const vGeo = new THREE.PlaneGeometry(4.4, 11.4);
  const wGeo = new THREE.PlaneGeometry(12.2, 5.2);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0d121d, roughness: 0.48, metalness: 0.76 });

  const N = track.samples.length;
  for (let i = 10; i < N; i += 20) {
    const s = track.samples[i];
    if (s.isTunnel) continue;
    // Keep clean architectural clearance around the Downtown Monorail Viaduct & its piers (z = -58)
    if (Math.abs(s.pos.z - (-58)) < 18 && s.pos.x < -210) continue;

    const side = i % 40 === 10 ? 1 : -1;
    const isVert = rng() > 0.35;
    const lat = side * (track.halfWidth + 7.2 + rng() * 6.5);
    const height = Math.max(s.pos.y, 0) + (isVert ? 12.0 + rng() * 14 : 13.0 + rng() * 10);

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

// --- 5. Elevated Overpass Sculpted Concrete Pylons (`street_overpass_pillar.glb`), Animated Monorail & Volumetric Shafts ---
function buildOverpassAndMonorail(track, giRuntime, v2Assets = null) {
  const group = new THREE.Group();
  const concreteRoad = v2Assets?.concreteRoad;
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x525d70,
    map: concreteRoad?.map || giRuntime?.uniforms?.uBrickMap?.value || null,
    normalMap: concreteRoad?.normalMap || null,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: concreteRoad?.roughnessMap || null,
    roughness: 0.78,
    metalness: 0.14
  });

  // Collect sculpted `street_overpass_pillar.glb` (9.68m X x 9.10m Y x 2.84m Z, base Y=0) transforms!
  const N = track.samples.length;
  const pillarMatrices = [];
  const dummy = new THREE.Object3D();
  const negTan = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const upWorld = new THREE.Vector3(0, 1, 0);

  // A. Twin sculpted overpass support piers beneath the elevated Skyway Overpass deck (y >= 3.6m)
  for (let i = 0; i < N; i += 12) {
    const s = track.samples[i];
    if (s.pos.y < 3.6) continue;
    const baseY = -4.2;
    const topY = s.pos.y - 1.48;
    const h = Math.max(4.5, topY - baseY);
    const scaleY = h / 9.10;
    negTan.copy(s.tangent).negate();
    basis.makeBasis(s.right, upWorld, negTan);

    for (const side of [-1, 1]) {
      const lat = side * 5.8; // twin 9.68m piers side-by-side cleanly span the 23m deck without stretching steel pipes!
      dummy.position.set(s.pos.x + s.right.x * lat, baseY, s.pos.z + s.right.z * lat);
      dummy.quaternion.setFromRotationMatrix(basis);
      dummy.scale.set(1.06, scaleY, 1.05);
      dummy.updateMatrix();
      pillarMatrices.push(dummy.matrix.clone());
    }
  }

  // B. Monumental sculpted brutalist piers supporting the Downtown Monorail Viaduct (`monoY = 29.5, monoZ = -58`)
  // Single clean sculpted hammerhead pier (`street_overpass_pillar.glb`) seated atop a tall weathered concrete plinth
  // strictly OUTSIDE the 23m downtown boulevard (`x = -265`) — zero double-hammerhead silhouette, zero road/billboard clip!
  const monoY = 29.5;
  const monoZ = -58;
  const monoPierXs = [-265 - 19.8, -265 + 19.8, -265 - 56, -265 + 56, -265 + 96, -265 + 148];
  const plinthTopY = 17.4;
  const plinthH = plinthTopY - (-4.2);
  const headScaleY = (monoY - 0.85 - plinthTopY) / 9.10;
  const plinthGeo = new THREE.BoxGeometry(2.6, plinthH, 3.2);
  for (let i = 0; i < monoPierXs.length; i++) {
    const px = monoPierXs[i];
    if (track.minDistanceToTrackXZ(px, monoZ) < track.halfWidth + 5.0) continue;
    // Lower weathered concrete pier shaft plinth
    const plinth = new THREE.Mesh(plinthGeo, concreteMat);
    plinth.position.set(px, -4.2 + plinthH * 0.5, monoZ);
    group.add(plinth);
    // Upper sculpted Blender 4.5 overpass hammerhead cradling the monorail viaduct beam cleanly!
    dummy.position.set(px, plinthTopY, monoZ);
    dummy.rotation.set(0, Math.PI * 0.5, 0);
    dummy.scale.set(0.86, headScaleY, 1.08);
    dummy.updateMatrix();
    pillarMatrices.push(dummy.matrix.clone());
  }

  // C. Roadside flanking elevated highway ramp piers along Chinatown & Dockside industrial corridor
  for (let i = 20; i < N; i += 44) {
    const s = track.samples[i];
    if (s.isTunnel || s.isOverpass) continue;
    const side = (i % 88 === 20) ? 1 : -1;
    const lat = side * (track.halfWidth + 10.5);
    const px = s.pos.x + s.right.x * lat;
    const pz = s.pos.z + s.right.z * lat;
    if (track.minDistanceToTrackXZ(px, pz) < track.halfWidth + 6.5) continue;
    negTan.copy(s.tangent).negate();
    basis.makeBasis(s.right, upWorld, negTan);
    dummy.position.set(px, s.pos.y - 0.6, pz);
    dummy.quaternion.setFromRotationMatrix(basis);
    dummy.scale.set(0.92, 1.15, 0.95);
    dummy.updateMatrix();
    pillarMatrices.push(dummy.matrix.clone());
  }

  // Mount instanced `street_overpass_pillar.glb` (2 draw calls total: concrete_urban + steel_pipe!)
  if (v2Assets?.models?.pillarPromise && pillarMatrices.length > 0) {
    const pillarConcreteMat = new THREE.MeshStandardMaterial({
      color: 0x687282,
      map: v2Assets.concreteGLB.map,
      normalMap: v2Assets.concreteGLB.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: v2Assets.concreteGLB.roughnessMap,
      roughness: 0.80,
      metalness: 0.12
    });
    const pillarPipeMat = new THREE.MeshStandardMaterial({
      color: 0x8a96a8,
      map: v2Assets.rustSteelGLB.map,
      normalMap: v2Assets.rustSteelGLB.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: v2Assets.rustSteelGLB.roughnessMap,
      roughness: 0.52,
      metalness: 0.78
    });

    v2Assets.models.pillarPromise.then((gltf) => {
      if (!gltf) return;
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((child) => {
        if (!child.isMesh) return;
        const mName = child.material?.name || '';
        const mat = mName === 'steel_pipe' ? pillarPipeMat : pillarConcreteMat;
        const inst = new THREE.InstancedMesh(child.geometry, mat, pillarMatrices.length);
        for (let k = 0; k < pillarMatrices.length; k++) {
          inst.setMatrixAt(k, pillarMatrices[k]);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.frustumCulled = false;
        group.add(inst);
      });
    });
  }

  // --- Dramatic Diagonal Volumetric Light Shafts Pouring Beneath Overpasses & Monorail Viaduct ---
  const makeOverpassShaftMat = (r, g, b, opacity = 0.19) => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(r, g, b) },
      uOpacity: { value: opacity }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vDist;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        vec4 mv = viewMatrix * wp;
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vDist;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      float hash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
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
        // Silky feathered edges + strong top-source pouring diagonally down into rain mist
        float xSoft = smoothstep(0.0, 0.30, vUv.x) * smoothstep(1.0, 0.70, vUv.x);
        float ySoft = pow(clamp(vUv.y, 0.0001, 1.0), 1.45) * smoothstep(1.0, 0.88, vUv.y);
        float viewFade = pow(max(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0001), 0.65);
        // Subtle animated rain-mist streaks falling down through the volumetric beam
        float rayRibs = 0.66 + 0.34 * vnoise(vec2(vUv.x * 11.0, vUv.y * 3.0 + uTime * 0.9));
        float rainFine = 0.78 + 0.22 * vnoise(vec2(vUv.x * 26.0 + 3.1, vUv.y * 9.0 + uTime * 2.4));
        float distFade = smoothstep(340.0, 54.0, vDist) * smoothstep(12.0, 30.0, vDist);
        float a = xSoft * ySoft * viewFade * rayRibs * rainFine * distFade * uOpacity;
        if (a < 0.002) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `
  });

  const shaftMatCyan  = makeOverpassShaftMat(0.24, 0.68, 1.15, 0.17);
  const shaftMatAmber = makeOverpassShaftMat(1.14, 0.64, 0.22, 0.16);
  const shaftMatPink  = makeOverpassShaftMat(0.38, 0.72, 1.12, 0.13);

  // A. Hero Diagonal Volumetric Shafts pouring beneath the Downtown Monorail Viaduct (visible Frame-0!)
  const monoShaftSpecs = [
    { x: -273.0, z: monoZ + 1.5, w: 9.5,  h: 32.0, rotZ: -0.30, rotX: 0.14, mat: shaftMatCyan },
    { x: -265.0, z: monoZ + 2.5, w: 12.0, h: 33.0, rotZ: -0.26, rotX: 0.16, mat: shaftMatAmber },
    { x: -257.0, z: monoZ + 1.0, w: 9.5,  h: 32.0, rotZ: -0.32, rotX: 0.12, mat: shaftMatCyan },
    { x: -242.0, z: monoZ + 0.5, w: 10.5, h: 31.0, rotZ: -0.28, rotX: 0.14, mat: shaftMatPink },
    { x: -288.0, z: monoZ + 0.5, w: 10.5, h: 31.0, rotZ: -0.28, rotX: 0.14, mat: shaftMatAmber },
  ];
  for (const sh of monoShaftSpecs) {
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(sh.w, sh.h), sh.mat);
    p1.position.set(sh.x, monoY * 0.50, sh.z);
    p1.rotation.set(sh.rotX, 0.0, sh.rotZ);
    p1.renderOrder = 3;
    group.add(p1);

    // Crossed plane at 55 deg so beams look richly volumetric as you drive underneath!
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(sh.w * 0.85, sh.h), sh.mat);
    p2.position.set(sh.x, monoY * 0.50, sh.z);
    p2.rotation.set(sh.rotX, 0.92, sh.rotZ);
    p2.renderOrder = 3;
    group.add(p2);
  }

  // B. Dramatic Diagonal Volumetric Shafts beneath Elevated Skyway Overpass Deck & Pylons!
  let overpassIdx = 0;
  for (let i = 0; i < N; i += 24) {
    const s = track.samples[i];
    if (s.pos.y < 5.0 || s.isTunnel) continue;
    const shMat = overpassIdx % 3 === 0 ? shaftMatCyan : (overpassIdx % 3 === 1 ? shaftMatAmber : shaftMatPink);
    overpassIdx++;

    const shH = s.pos.y + 5.5;
    const shaftGroup = new THREE.Group();
    negTan.copy(s.tangent).negate();
    basis.makeBasis(s.right, new THREE.Vector3(0, 1, 0), negTan);
    shaftGroup.position.set(s.pos.x, s.pos.y * 0.5 - 1.4, s.pos.z);
    shaftGroup.quaternion.setFromRotationMatrix(basis);

    const beamA = new THREE.Mesh(new THREE.PlaneGeometry(14.5, shH * 1.18), shMat);
    beamA.rotation.set(0.16, 0.0, -0.34);
    beamA.renderOrder = 3;
    shaftGroup.add(beamA);

    const beamB = new THREE.Mesh(new THREE.PlaneGeometry(12.5, shH * 1.18), shMat);
    beamB.rotation.set(0.16, 0.88, -0.34);
    beamB.renderOrder = 3;
    shaftGroup.add(beamB);

    group.add(shaftGroup);
  }

  // --- Elevated City Monorail Viaduct Crossing High Above Downtown Straight ---
  const monoLen = 680;
  const viaductBeam = new THREE.Mesh(new THREE.BoxGeometry(monoLen, 2.0, 4.2), concreteMat);
  viaductBeam.position.set(0, monoY, monoZ);
  group.add(viaductBeam);

  // Sleek restrained architectural steel-blue under-rail accent strip (zero flat arcade neon bar!)
  const monoGuide = new THREE.Mesh(
    new THREE.BoxGeometry(monoLen, 0.12, 4.30),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.20, 0.44, 0.72) })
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
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.58, 0.76, 0.92) });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.08, 1.15, 1.28) });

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
    shaftMatCyan.uniforms.uTime.value = time;
    shaftMatAmber.uniforms.uTime.value = time;
    shaftMatPink.uniforms.uTime.value = time;
  }

  return { group, update };
}

// --- 5B. Industrial Dockside & Trackside 40ft Shipping Containers (`shipping_container.glb`) ---
function buildTracksideShippingContainers(track, v2Assets = null) {
  const group = new THREE.Group();
  if (!v2Assets?.models?.containerPromise) return group;

  const rng = mulberry32(51742);
  const N = track.samples.length;
  const instances = []; // { matrix, color }
  const dummy = new THREE.Object3D();
  const upWorld = new THREE.Vector3(0, 1, 0);
  const negTan = new THREE.Vector3();
  const basis = new THREE.Matrix4();

  // Authentic weathered maritime freight container colorways
  const freightPalette = [
    new THREE.Color(0x88242a), // Maritime Crimson
    new THREE.Color(0x1f4570), // Harbor Cobalt
    new THREE.Color(0x1d5b5e), // Dockyard Teal
    new THREE.Color(0xa66a22), // Industrial Ochre
    new THREE.Color(0x414e60), // Steel Slate
    new THREE.Color(0x7c3622), // Weathered Oxide
    new THREE.Color(0x22543e), // Evergreen Cargo
  ];

  function canPlaceContainer(cx, cz, dirX, dirZ) {
    // Check center and both 6.1m ends strictly clear of the 23m road & barriers!
    const minCenter = track.halfWidth + 4.4;
    const minEnd = track.halfWidth + 3.6;
    if (track.minDistanceToTrackXZ(cx, cz) < minCenter) return false;
    if (track.minDistanceToTrackXZ(cx + dirX * 6.0, cz + dirZ * 6.0) < minEnd) return false;
    if (track.minDistanceToTrackXZ(cx - dirX * 6.0, cz - dirZ * 6.0) < minEnd) return false;
    return true;
  }

  for (let i = 4; i < N; i += 9) {
    const s = track.samples[i];
    if (s.isTunnel || s.isOverpass || s.pos.y > 2.2) continue;

    // Dense authentic harbor stacks around Dockside S-chicane & Drift Hairpin (u in 0.45..0.73),
    // plus selective trackside industrial loading bays along Downtown straight & Chinatown!
    const isDockyard = s.u >= 0.45 && s.u <= 0.73;
    const isDowntownBay = (s.u >= 0.01 && s.u <= 0.14) || (s.u >= 0.93 && s.u <= 0.99);
    if (!isDockyard && !isDowntownBay) continue;
    if (!isDockyard && (i % 18 !== 4)) continue;

    const sides = isDockyard ? [-1, 1] : [i % 36 === 4 ? -1 : 1];
    for (const side of sides) {
      const lat = side * (track.halfWidth + 5.2 + rng() * (isDockyard ? 5.5 : 2.2));
      const cx = s.pos.x + s.right.x * lat;
      const cz = s.pos.z + s.right.z * lat;
      const yawJitter = (rng() - 0.5) * 0.18;

      negTan.copy(s.tangent).negate();
      basis.makeBasis(s.right, upWorld, negTan);
      dummy.quaternion.setFromRotationMatrix(basis);
      dummy.rotateY(yawJitter);

      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(dummy.quaternion);
      if (!canPlaceContainer(cx, cz, fwd.x, fwd.z)) continue;

      const stackH = isDockyard ? (rng() > 0.35 ? 2 : 1) : (rng() > 0.55 ? 2 : 1);
      for (let tier = 0; tier < stackH; tier++) {
        dummy.position.set(cx, Math.max(s.pos.y - 0.15, -0.4) + tier * 2.59, cz);
        dummy.scale.set(1, 1, 1);
        if (tier > 0) dummy.rotateY((rng() - 0.5) * 0.08);
        dummy.updateMatrix();
        const col = freightPalette[Math.floor(rng() * freightPalette.length)].clone();
        col.multiplyScalar(0.82 + rng() * 0.28);
        instances.push({ matrix: dummy.matrix.clone(), color: col });
      }
    }
  }

  if (instances.length === 0) return group;

  const paintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: v2Assets.containerWearGLB.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: v2Assets.containerWearGLB.roughnessMap,
    roughness: 0.62,
    metalness: 0.42,
    envMapIntensity: 1.08
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x626c7c,
    map: v2Assets.rustSteelGLB.map,
    normalMap: v2Assets.rustSteelGLB.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: v2Assets.rustSteelGLB.roughnessMap,
    roughness: 0.56,
    metalness: 0.78
  });

  v2Assets.models.containerPromise.then((gltf) => {
    if (!gltf) return;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((child) => {
      if (!child.isMesh) return;
      const mName = child.material?.name || '';
      const isPaint = mName === 'container_paint';
      const inst = new THREE.InstancedMesh(child.geometry, isPaint ? paintMat : steelMat, instances.length);
      for (let k = 0; k < instances.length; k++) {
        inst.setMatrixAt(k, instances[k].matrix);
        if (isPaint) inst.setColorAt(k, instances[k].color);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false;
      group.add(inst);
    });
  });

  return group;
}

// --- 6. Sketchfab Curved Highway Street Light Poles (`street_light_pole.glb`) + Volumetric Rain-Mist Cones ---
function buildStreetlamps(track, v2Assets = null) {
  const group = new THREE.Group();

  // Place streetlamps every 34m matching the exact wet-asphalt specular lamp rhythm!
  const lampInterval = 34.0;
  const countSteps = Math.floor(track.totalLength / lampInterval);
  const placements = [];

  for (let k = 0; k < countSteps; k++) {
    const dist = (k + 0.5) * lampInterval;
    const s = track.sampleAtDist(dist);
    if (s.isTunnel) continue;

    // Pair on both shoulders across the circuit so rhythmic volumetric cones frame every straight & curve!
    const sides = [-1, 1];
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

  // Exact vertex-verified calibration of `street_light_pole.glb` (marcosnegrao, CC BY 4.0):
  // Native height = 9.89m (Y=[0.434, 10.324]), base center = (-0.055, 0.434, -0.158),
  // curved arm extends toward +Z with luminaire underside centered at (+0.108, 10.140, +4.814).
  const POLE_SCALE = 0.925; // -> 9.15m realistic highway street light height
  const POLE_BASE_SHIFT = new THREE.Vector3(0.055, -0.4335, 0.158);
  const HEAD_LOCAL = new THREE.Vector3(
    (0.108 + POLE_BASE_SHIFT.x) * POLE_SCALE,
    (10.140 + POLE_BASE_SHIFT.y) * POLE_SCALE,
    (4.814 + POLE_BASE_SHIFT.z) * POLE_SCALE
  );

  // Flush cobra-head LED/sodium luminaire emitter lens oriented along the curved arm (+Z)
  const bulbGeo = new THREE.BoxGeometry(0.30, 0.075, 0.66);
  // Wide atmospheric volumetric rain-mist light cone originating cleanly right under the luminaire head!
  const coneGeo = new THREE.ConeGeometry(5.5, 9.4, 20, 1, true);
  coneGeo.translate(0, -4.7, 0);

  // Soft crossed radial mist-glow halo directly around each overhead lamp head
  const haloQuadGeo = new THREE.PlaneGeometry(4.0, 4.0);
  const haloQuadCrossGeo = new THREE.PlaneGeometry(4.0, 4.0);
  haloQuadCrossGeo.rotateY(Math.PI * 0.5);

  const count = placements.length;
  const bulbAmberInst = new THREE.InstancedMesh(
    bulbGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.48, 0.84, 0.30) }),
    count
  );
  const bulbCyanInst = new THREE.InstancedMesh(
    bulbGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.94, 1.48) }),
    count
  );

  // Rich feathered volumetric rain-mist light cone shader (zero hard edges, animated falling rain shimmer!)
  const coneMats = [];
  const makeHaloMat = (r, g, b, opacity = 0.22) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(r, g, b) },
        uOpacity: { value: opacity }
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
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vDist;
        varying vec3 vNormalW;
        varying vec3 vViewDir;

        float h21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float n2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
            mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          // Ultra-silky feathered Fresnel rolloff (ZERO sharp geometric cone edges!)
          float edgeSoft = pow(max(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0001), 2.35);
          float vertFade = pow(max(vUv.y, 0.0001), 1.95) * smoothstep(1.0, 0.80, vUv.y);
          float rainMist = 0.80 + 0.20 * n2(vec2(vUv.x * 16.0, vUv.y * 5.0 + uTime * 1.9));
          float distFade = smoothstep(280.0, 36.0, vDist) * smoothstep(10.0, 26.0, vDist);
          float a = edgeSoft * vertFade * rainMist * distFade * uOpacity;
          if (a < 0.002) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `
    });
    coneMats.push(mat);
    return mat;
  };

  // Soft radial atmospheric mist halo around each lamp head
  const makeOrbMat = (r, g, b) => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(r, g, b) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vUv = uv;
        vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vec2 d = (vUv - 0.5) * 2.0;
        float r2 = dot(d, d);
        if (r2 > 1.0) discard;
        float glow = exp(-r2 * 5.2) * (1.0 - r2);
        float distFade = smoothstep(320.0, 32.0, vDist) * smoothstep(9.0, 22.0, vDist);
        gl_FragColor = vec4(uColor, glow * distFade * 0.26);
      }
    `
  });

  const haloAmber = new THREE.InstancedMesh(coneGeo, makeHaloMat(1.12, 0.64, 0.22, 0.21), count);
  const haloCyan = new THREE.InstancedMesh(coneGeo, makeHaloMat(0.28, 0.72, 1.18, 0.19), count);
  const orbAmberA = new THREE.InstancedMesh(haloQuadGeo, makeOrbMat(1.18, 0.68, 0.26), count);
  const orbAmberB = new THREE.InstancedMesh(haloQuadCrossGeo, orbAmberA.material, count);
  const orbCyanA = new THREE.InstancedMesh(haloQuadGeo, makeOrbMat(0.32, 0.78, 1.22), count);
  const orbCyanB = new THREE.InstancedMesh(haloQuadCrossGeo, orbCyanA.material, count);

  const poleMatrices = [];
  const dummy = new THREE.Object3D();
  const upWorld = new THREE.Vector3(0, 1, 0);
  const localZ = new THREE.Vector3();
  const localX = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const headWorld = new THREE.Vector3();
  let amberIdx = 0;
  let cyanIdx = 0;

  for (let i = 0; i < count; i++) {
    const p = placements[i];

    // Right-handed vertical basis with +Z pointing STRICTLY INWARD over the wet roadway!
    localZ.set(-p.side * p.right.x, 0, -p.side * p.right.z).normalize();
    localX.crossVectors(upWorld, localZ).normalize();
    basis.makeBasis(localX, upWorld, localZ);

    const poleLat = p.side * (track.halfWidth + 1.55);
    const px = p.pos.x + p.right.x * poleLat;
    const py = p.pos.y - 0.14; // firmly seated into roadside curb even on banked turns
    const pz = p.pos.z + p.right.z * poleLat;

    dummy.position.set(px, py, pz);
    dummy.quaternion.setFromRotationMatrix(basis);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleMatrices.push(dummy.matrix.clone());

    // Exact world coordinates directly underneath the Sketchfab luminaire head!
    headWorld.copy(HEAD_LOCAL).applyMatrix4(dummy.matrix);

    // Bulb emitter plate sits flush inside luminaire underside, oriented along the curved arm
    dummy.position.set(headWorld.x, headWorld.y - 0.02, headWorld.z);
    dummy.updateMatrix();
    const bulbMat4 = dummy.matrix.clone();

    // Volumetric cone apex & soft mist orb originate cleanly right under the luminaire lens
    dummy.position.set(headWorld.x, headWorld.y - 0.05, headWorld.z);
    dummy.updateMatrix();

    if (p.isAmber) {
      bulbAmberInst.setMatrixAt(amberIdx, bulbMat4);
      haloAmber.setMatrixAt(amberIdx, dummy.matrix);
      orbAmberA.setMatrixAt(amberIdx, dummy.matrix);
      orbAmberB.setMatrixAt(amberIdx, dummy.matrix);
      amberIdx++;
    } else {
      bulbCyanInst.setMatrixAt(cyanIdx, bulbMat4);
      haloCyan.setMatrixAt(cyanIdx, dummy.matrix);
      orbCyanA.setMatrixAt(cyanIdx, dummy.matrix);
      orbCyanB.setMatrixAt(cyanIdx, dummy.matrix);
      cyanIdx++;
    }
  }

  // Mount instanced Sketchfab `street_light_pole.glb` (1 single draw call for the entire circuit!)
  if (v2Assets?.models?.streetLightPromise && poleMatrices.length > 0) {
    const poleSteelMat = new THREE.MeshStandardMaterial({
      color: 0x3a4860,
      roughness: 0.30,
      metalness: 0.82,
      envMapIntensity: 2.10
    });
    v2Assets.models.streetLightPromise.then((gltf) => {
      if (!gltf) return;
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((child) => {
        if (!child.isMesh) return;
        const geom = child.geometry.clone();
        geom.applyMatrix4(child.matrixWorld);
        geom.translate(POLE_BASE_SHIFT.x, POLE_BASE_SHIFT.y, POLE_BASE_SHIFT.z);
        geom.scale(POLE_SCALE, POLE_SCALE, POLE_SCALE);
        geom.computeBoundingBox();
        geom.computeBoundingSphere();

        const poleInst = new THREE.InstancedMesh(geom, poleSteelMat, poleMatrices.length);
        for (let k = 0; k < poleMatrices.length; k++) {
          poleInst.setMatrixAt(k, poleMatrices[k]);
        }
        poleInst.instanceMatrix.needsUpdate = true;
        poleInst.frustumCulled = false;
        group.add(poleInst);
      });
    });
  }

  bulbAmberInst.count = amberIdx;
  haloAmber.count = amberIdx;
  orbAmberA.count = amberIdx;
  orbAmberB.count = amberIdx;
  bulbCyanInst.count = cyanIdx;
  haloCyan.count = cyanIdx;
  orbCyanA.count = cyanIdx;
  orbCyanB.count = cyanIdx;
  [bulbAmberInst, haloAmber, orbAmberA, orbAmberB, bulbCyanInst, haloCyan, orbCyanA, orbCyanB].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
  });
  haloAmber.renderOrder = 3;
  haloCyan.renderOrder = 3;
  orbAmberA.renderOrder = 3;
  orbAmberB.renderOrder = 3;
  orbCyanA.renderOrder = 3;
  orbCyanB.renderOrder = 3;

  group.add(bulbAmberInst, bulbCyanInst, haloAmber, haloCyan, orbAmberA, orbAmberB, orbCyanA, orbCyanB);
  return {
    group,
    update(time) {
      for (let i = 0; i < coneMats.length; i++) coneMats[i].uniforms.uTime.value = time;
    }
  };
}

// --- 7. GPU-Wrapped Falling Midnight Rain Streaks ---
function buildMidnightRain() {
  const DROP_COUNT = 2200;
  const rng = mulberry32(314159);

  // Single fine vertical midnight drizzle streak quad
  const baseGeo = new THREE.PlaneGeometry(0.022, 1.0);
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
        float a = taper * vAlpha * uOpacity * 0.24;
        vec3 col = vec3(0.62, 0.80, 1.0);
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

export function createMidnightCity(renderer, scene, track, giRuntime = null, v2Assets = null) {
  scene.background = FOG_COLOR.clone();
  scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), FOG_DENSITY);

  // Bake initial Frame-0 PMREM cubemap, then upgrade seamlessly to real `underground_neon_sky.webp` PMREM IBL!
  let envRT = buildNeonPMREM(renderer, v2Assets?.sky?.getTexture?.() || null);
  scene.environment = envRT.texture;

  if (v2Assets?.sky?.onReady) {
    v2Assets.sky.onReady((skyTex) => {
      const nextRT = buildNeonPMREM(renderer, skyTex);
      scene.environment = nextRT.texture;
      if (envRT) envRT.dispose();
      envRT = nextRT;
    });
  }

  // Scene Lighting (Tokyo Wangan / Meridian Drive midnight cinema: cool moonlight + warm sodium rim + sapphire sky)
  const hemiLight = new THREE.HemisphereLight(0x527cc0, 0x0c1424, 1.15);
  scene.add(hemiLight);

  const moonDir = new THREE.DirectionalLight(0xa4ccff, 1.85);
  moonDir.position.set(140, 220, -110);
  scene.add(moonDir);

  // Subtle warm sodium streetlamp rim-bounce & cool sapphire skyline rim (replaces harsh hot-pink fill!)
  const cityBounce = new THREE.DirectionalLight(0xffa44d, 0.62);
  cityBounce.position.set(-160, 75, 130);
  scene.add(cityBounce);

  const cyanRim = new THREE.DirectionalLight(0x3cb4ff, 0.58);
  cyanRim.position.set(110, 62, 145);
  scene.add(cyanRim);

  const sky = buildNightSkyDome(v2Assets);
  const skyline = buildCitySkyscrapers(track, giRuntime);
  const billboards = buildNeonBillboards(track);
  const overpass = buildOverpassAndMonorail(track, giRuntime, v2Assets);
  const containers = buildTracksideShippingContainers(track, v2Assets);
  const lamps = buildStreetlamps(track, v2Assets);
  const rain = buildMidnightRain();

  scene.add(sky.mesh);
  scene.add(skyline.group);
  scene.add(billboards);
  scene.add(overpass.group);
  scene.add(containers);
  scene.add(lamps.group);
  scene.add(rain.mesh);

  function update(time, cameraPos, carVel, inTunnel) {
    sky.mesh.position.copy(cameraPos);
    sky.material.uniforms.uTime.value = time;
    skyline.bldgMat.uniforms.uTime.value = time;

    // Rhythmic blinking aviation beacons on tallest skyscrapers
    const blink = Math.sin(time * 2.6) > 0.35 ? 1.35 : 0.18;
    skyline.beaconMat.color.setRGB(blink, blink * 0.1, blink * 0.12);

    overpass.update(time);
    lamps.update(time);
    rain.update(time, cameraPos, carVel, inTunnel);
  }

  return {
    get envMap() { return envRT.texture; },
    fogColor: FOG_COLOR,
    fogDensity: FOG_DENSITY,
    update
  };
}
