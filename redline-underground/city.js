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

  // Vivid Tokyo Shutoko / Shinjuku midnight reflection strips baked into PMREM cubemap
  // so clearcoat JDM paint & tinted windows mirror sweeping neon kanban signs & overhead sodium bars!
  const rng = mulberry32(4217);
  const neonColors = [
    new THREE.Color(0.36, 1.85, 2.95), // crisp Tokyo cyan
    new THREE.Color(2.95, 1.52, 0.42), // warm sodium amber
    new THREE.Color(2.25, 2.45, 2.85), // bright xenon LED white
    new THREE.Color(2.65, 0.28, 0.62), // Shinjuku crimson-magenta
    new THREE.Color(0.85, 1.48, 2.55), // cool electric sapphire
  ];

  // Dense overhead highway light bars & gantry ribbons sweeping along car hoods & roofs!
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2;
    const radius = 24;
    const y = 9 + (i % 4) * 4.8;
    const col = neonColors[i % neonColors.length];
    const mat = new THREE.MeshBasicMaterial({ color: col });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.65), mat);
    panel.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  }

  // Luminous overcast city-glow cloud softbox overhead so clearcoat roofs show rich tonal depth!
  const zenithRibbon = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.12, 1.65), side: THREE.DoubleSide })
  );
  zenithRibbon.rotation.x = Math.PI * 0.5;
  zenithRibbon.position.set(0, 26, 0);
  envScene.add(zenithRibbon);

  // Dense vertical Shinjuku kanban reflection columns sweeping across doors & widebody fenders!
  for (let i = 0; i < 64; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 28;
    const h = 4 + rng() * 16;
    const w = 0.75 + rng() * 2.4;
    const col = neonColors[Math.floor(rng() * neonColors.length)].clone().multiplyScalar(0.95);
    const mat = new THREE.MeshBasicMaterial({ color: col });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    strip.position.set(Math.cos(angle) * radius, 1.5 + rng() * 11, Math.sin(angle) * radius);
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
        float az = atan(dir.x, abs(dir.z) < 1e-5 && abs(dir.x) < 1e-5 ? 1e-5 : -dir.z);

        // Rich Tokyo overcast midnight sky dome (NEVER a pitch-black void!)
        vec3 zenith = vec3(0.022, 0.036, 0.088);
        vec3 midSky = vec3(0.068, 0.088, 0.175);
        vec3 cityGlow = mix(vec3(0.24, 0.14, 0.16), vec3(0.14, 0.16, 0.28), 0.5 + 0.5 * sin(az * 2.0 + 0.8));
        vec3 col = mix(cityGlow, midSky, smoothstep(0.0, 0.30, max(h, 0.0)));
        col = mix(col, zenith, smoothstep(0.24, 0.88, max(h, 0.0)));

        if (uHasSkyTex > 0.5) {
          float el = asin(clamp(dir.y, -1.0, 1.0));
          float u = 0.5 + az / 2.25 + uTime * 0.0022;
          float v = clamp(el / 0.88 + 0.025, 0.008, 0.992);
          vec3 texCol = texture2D(uSkyTex, vec2(u, v)).rgb;
          float zenithFade = smoothstep(0.66, 1.05, el);
          if (zenithFade > 0.001) {
            vec3 zCol = texture2D(uSkyTex, vec2(0.5 + uTime * 0.0022, 0.985)).rgb;
            texCol = mix(texCol, zCol, zenithFade);
          }
          col = mix(col, texCol * vec3(0.85, 0.92, 1.18) + col * 0.42, 0.55);
        }

        // Low stormy Tokyo rain-cloud ceiling under-lit warm sodium-amber & Shinjuku magenta by city light pollution!
        if (h > -0.02) {
          vec2 cloudUv = dir.xz / (max(h, 0.02) + 0.22) * 1.45 + vec2(uTime * 0.012, -uTime * 0.008);
          float c1 = fbm(cloudUv);
          float c2 = fbm(cloudUv * 2.25 + vec2(c1 * 1.4, -c1 * 1.1));
          float cloudDen = smoothstep(0.26, 0.82, c1 * 0.62 + c2 * 0.38);
          float ceilMask = smoothstep(-0.01, 0.14, h) * smoothstep(0.95, 0.16, h);
          vec3 cloudDark = vec3(0.028, 0.042, 0.082);
          vec3 cityUnderAmber = vec3(0.38, 0.17, 0.11);
          vec3 cityUnderMagenta = vec3(0.26, 0.11, 0.28);
          vec3 underCol = mix(cityUnderAmber, cityUnderMagenta, 0.5 + 0.5 * sin(az * 3.0 + c1 * 4.0));
          float bellyLit = smoothstep(0.30, 0.78, 1.0 - c2) * smoothstep(0.55, 0.04, h);
          vec3 cloudCol = mix(cloudDark, underCol, bellyLit * 0.85);
          col = mix(col, cloudCol, cloudDen * ceilMask * 0.84);
        }

        // Luminous warm-indigo horizon city-glow band separating distant skyline tiers!
        float horGlow = exp(-abs(max(h, 0.0) - 0.04) * 6.5);
        vec3 neonHaze = mix(vec3(0.26, 0.15, 0.16), vec3(0.11, 0.18, 0.34), 0.5 + 0.5 * cos(az * 2.0 - 0.4));
        col += neonHaze * horGlow * 0.58;

        // Seamless atmospheric blend into exponential scene height fog
        float hor = smoothstep(0.14, -0.03, h);
        col = mix(col, uFogColor * vec3(1.25, 1.18, 1.42) + vec3(0.045, 0.026, 0.038), hor);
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

        // World-scale architectural curtain-wall UV in meters
        float faceW = abs(vLocalNormal.x) > 0.5 ? vInfo.z : vInfo.x;
        float uMeters = abs(vLocalNormal.x) > 0.5
          ? (vLocalPos.z + 0.5) * vInfo.z
          : (vLocalPos.x + 0.5) * vInfo.x;
        float vMeters = vLocalPos.y * vInfo.y;

        // Architectural tangent basis on facade wall (strictly NaN-safe even on horizontal roof faces!)
        vec3 wallUp = vec3(0.0, 1.0, 0.0);
        vec3 rawWR = cross(wallUp, N0);
        vec3 wallRight = dot(rawWR, rawWR) > 1e-5 ? normalize(rawWR) : vec3(1.0, 0.0, 0.0);

        // 3 Distinct Tokyo Architectural Archetypes (0: Sleek Glass Curtain Wall, 1: Ceramic Tile w/ Balcony Ledges, 2: Brutalist Ribbed Concrete!)
        float archStyle = fract(tintSeed * 11.3);
        float matArchetype = floor(fract(tintSeed * 5.73) * 3.0); // 0, 1, or 2
        float floorH = matArchetype < 0.5
          ? (3.65 + fract(tintSeed * 7.3) * 0.95)
          : (matArchetype < 1.5 ? (3.10 + fract(tintSeed * 7.3) * 0.55) : (4.10 + fract(tintSeed * 7.3) * 0.85));
        float bayW = matArchetype < 0.5
          ? (2.65 + fract(tintSeed * 13.7) * 0.75)
          : (matArchetype < 1.5 ? (1.95 + fract(tintSeed * 13.7) * 0.45) : (1.55 + fract(tintSeed * 13.7) * 0.50));
        vec2 cell = vec2(floor(uMeters / bayW), floor(vMeters / floorH));
        vec2 f = vec2(fract(uMeters / bayW), fract(vMeters / floorH));

        // Corner piers (wider on brutalist concrete, sleek on glass curtain walls) & mechanical louver bands
        float pierW = matArchetype > 1.5 ? 1.85 : (matArchetype > 0.5 ? 1.25 : 0.55);
        float cornerPier = step(uMeters, pierW) + step(faceW - pierW, uMeters);
        float isMechFloor = step(0.88, fract((cell.y + floor(tintSeed * 7.0)) / 9.0)) * step(18.0, vMeters);

        // Varied window proportions & balcony slab shadows per architectural archetype!
        float mullW = matArchetype < 0.5 ? 0.055 : (matArchetype < 1.5 ? 0.105 : 0.185);
        float spandBot = matArchetype < 0.5 ? 0.14 : (matArchetype < 1.5 ? 0.30 : 0.24);
        float spandTop = matArchetype < 0.5 ? 0.94 : (matArchetype < 1.5 ? 0.88 : 0.86);
        float inGlassX = smoothstep(mullW, mullW + 0.028, f.x) * smoothstep(1.0 - mullW, 1.0 - mullW - 0.028, f.x);
        float inGlassY = smoothstep(spandBot, spandBot + 0.032, f.y) * smoothstep(spandTop, spandTop - 0.032, f.y);
        float midMull = 1.0 - smoothstep(0.026, 0.008, abs(f.x - 0.5)) * step(0.30, archStyle);
        float pane = inGlassX * inGlassY * midMull * (1.0 - isRoof) * (1.0 - clamp(cornerPier, 0.0, 1.0)) * (1.0 - isMechFloor);

        // Deep recessed balcony / sunshade slab shadow on Type 1 tile towers & vertical concrete fins on Type 2!
        float balconyLedge = step(0.5, matArchetype) * step(matArchetype, 1.5) * smoothstep(0.22, 0.04, f.y) * (1.0 - isRoof);
        float sillBevel = smoothstep(spandBot + 0.07, spandBot, f.y) * inGlassX * (1.0 - isRoof);
        float soffitAO = smoothstep(spandTop - 0.12, spandTop, f.y) * inGlassX * (1.0 - isRoof);
        float louverSlats = isMechFloor * (0.45 + 0.55 * sin(vMeters * 14.0));

        // Distinct cladding material per archetype (0: dark cobalt-steel glass wall, 1: warm Tokyo ceramic tile, 2: cool fluted concrete!)
        vec2 cladUv = vec2(uMeters * 0.18, vMeters * 0.18);
        vec3 cladTex = texture(uBrickMap, cladUv).rgb;
        float cladLum = rlLuma(cladTex);
        float tileGrid = smoothstep(0.04, 0.10, fract(uMeters * 2.2)) * smoothstep(0.04, 0.10, fract(vMeters * 3.4));
        float concreteFlute = 0.78 + 0.22 * sin(uMeters * 6.5);
        float rainStreak = 0.55 + 0.45 * sin(uMeters * 1.15 + floor(uMeters * 0.4) * 4.3);
        float wallWetness = clamp(smoothstep(30.0, 2.0, vMeters) * rainStreak, 0.16, 0.92);

        vec3 glassFrameCol = vec3(0.016, 0.024, 0.038);
        vec3 tileCladCol = vec3(0.068, 0.062, 0.058) * (0.72 + 0.34 * tileGrid) * (0.75 + 0.42 * cladLum);
        vec3 concreteCladCol = vec3(0.044, 0.049, 0.060) * concreteFlute * (0.70 + 0.50 * cladLum);
        vec3 facadeClad = matArchetype < 0.5 ? glassFrameCol : (matArchetype < 1.5 ? tileCladCol : concreteCladCol);
        facadeClad *= mix(1.0, 0.62, wallWetness * 0.55);
        facadeClad *= (1.0 - balconyLedge * 0.42);
        facadeClad = mix(facadeClad, vec3(0.014, 0.018, 0.026), louverSlats * 0.65);

        // Perturb cladding normal subtly on spandrel/concrete joints (keep glass panes razor-flat!)
        vec2 cladSobel = sampleSobelGrad(uBrickMap, cladUv, 1.0 / 512.0);
        float bumpS = (1.0 - pane) * 1.65;
        vec3 N = normalize(N0 - wallRight * cladSobel.x * bumpS - wallUp * cladSobel.y * bumpS);

        // --- TRUE 3D PARALLAX INTERIOR-MAPPING ROOMS INSIDE WINDOWS (Zero Flat Yellow Stickers!) ---
        vec3 interiorCol = vec3(0.0);
        if (pane > 0.02 && vMeters > 5.5 && vMeters < vInfo.y - 2.6) {
          // Group 2-3 window bays into realistic office suites with 34-48% random occupancy
          float suiteId = floor(cell.x * 0.42 + hash21(vec2(cell.y, tintSeed * 41.0)) * 2.0);
          float suiteRand = hash21(vec2(suiteId, cell.y) + vec2(tintSeed * 53.0, tintSeed * 29.0));
          float bayRand = hash21(cell + vec2(tintSeed * 19.0, 7.1));
          float isLit = step(0.54, suiteRand) * step(0.18, bayRand);

          // Window-local UV in [0..1]
          vec2 wUv = vec2(
            clamp((f.x - mullW) / max(1.0 - 2.0 * mullW, 0.1), 0.001, 0.999),
            clamp((f.y - spandBot) / max(spandTop - spandBot, 0.1), 0.001, 0.999)
          );

          // Ray-box intersection inside 3D office room (strictly zero-divide safe on Metal WebGL2!)
          vec3 rayIn = vec3(dot(-V, wallRight), dot(-V, wallUp), max(dot(-V, -N0), 0.16));
          vec3 safeRay = vec3(
            abs(rayIn.x) < 1e-3 ? (rayIn.x >= 0.0 ? 1e-3 : -1e-3) : rayIn.x,
            abs(rayIn.y) < 1e-3 ? (rayIn.y >= 0.0 ? 1e-3 : -1e-3) : rayIn.y,
            rayIn.z
          );
          vec3 rPos = vec3(wUv.x, wUv.y, 0.0);
          vec3 invD = 1.0 / safeRay;
          vec3 tMax = vec3(
            rayIn.x > 0.0 ? (1.0 - rPos.x) * invD.x : -rPos.x * invD.x,
            rayIn.y > 0.0 ? (1.0 - rPos.y) * invD.y : -rPos.y * invD.y,
            1.55 * invD.z
          );
          float tHit = min(min(tMax.x, tMax.y), tMax.z);
          vec3 hitP = rPos + rayIn * tHit;

          // Determine room color temperature: warm 2700K tungsten vs crisp 5000K Tokyo office fluorescent
          float tempPick = hash21(vec2(suiteId * 2.1, cell.y * 1.7) + tintSeed * 17.0);
          vec3 roomLight = tempPick < 0.48
            ? vec3(1.18, 0.76, 0.38)    // warm 2700K residential / izakaya / warm office
            : (tempPick < 0.84
              ? vec3(0.68, 0.88, 1.14)  // cool 5000K corporate fluorescent
              : vec3(0.42, 0.84, 1.18)); // cyan monitor / studio light

          // Shade 3D ceiling light troffers, back wall shelves/blinds, desks, and side walls!
          float hitBack = step(tMax.z - 0.01, tHit);
          float hitCeil = step(tMax.y - 0.01, tHit) * step(0.0, rayIn.y);
          float hitFloor = step(tMax.y - 0.01, tHit) * step(rayIn.y, 0.0);
          float depthShade = exp(-hitP.z * 0.72);

          // Ceiling fluorescent light panels inside the room!
          float ceilFixture = hitCeil * smoothstep(0.18, 0.28, fract(hitP.x * 2.0)) * smoothstep(0.82, 0.72, fract(hitP.x * 2.0))
            * smoothstep(0.15, 0.30, fract(hitP.z * 1.4)) * smoothstep(0.85, 0.70, fract(hitP.z * 1.4));
          // Back wall subtle bookshelf / office partition silhouette
          float backFurniture = hitBack * (0.58 + 0.42 * smoothstep(0.24, 0.56, hitP.y));
          float sideWall = (1.0 - hitBack) * (1.0 - hitCeil) * (1.0 - hitFloor) * (0.48 + 0.34 * hitP.y);
          float floorDark = hitFloor * 0.28;

          float roomShade = (ceilFixture * 2.15 + hitCeil * 0.65 + backFurniture * 0.82 + sideWall + floorDark) * depthShade;

          // Randomized horizontal venetian blinds pulled down to varied heights per window!
          float blindDrop = 0.25 + hash21(cell + vec2(3.7, 11.9)) * 0.62;
          float inBlind = step(blindDrop, wUv.y) * step(0.32, hash21(cell + 19.3));
          float blindSlats = 0.32 + 0.24 * sin(wUv.y * 56.0);
          float blindMask = mix(1.0, blindSlats, inBlind);

          // Lit rooms glow with realistic 3D parallax; unlit rooms show dark faint interior depth
          float bright = (0.34 + 0.58 * suiteRand) * isLit;
          interiorCol = roomLight * roomShade * blindMask * bright + vec3(0.012, 0.018, 0.032) * (1.0 - isLit);
          interiorCol *= (1.0 - soffitAO * 0.48);
        }

        // Recessed Street-Level Tokyo Retail Shopfronts, Dark Mullions, Shelving Silhouettes & Awning Band (ZERO flat pastel cards!)
        float localElev = vWorldPos.y - vBldgTrack.z;
        float inRetailBand = (1.0 - isRoof) * smoothstep(0.15, 0.65, localElev) * smoothstep(4.6, 3.9, localElev);
        float awningBand = (1.0 - isRoof) * smoothstep(4.1, 4.55, localElev) * smoothstep(5.4, 4.85, localElev);
        float shopPhase = fract(uMeters * 0.26);
        float subMull = 1.0 - smoothstep(0.035, 0.012, abs(fract(shopPhase * 3.0) - 0.5));
        float transomBar = 1.0 - smoothstep(0.22, 0.08, abs(localElev - 3.15));
        float shopDoor = smoothstep(0.09, 0.14, shopPhase) * smoothstep(0.91, 0.86, shopPhase) * subMull * transomBar;
        float shopSeed = hash21(vec2(floor(uMeters * 0.26), tintSeed * 31.0));
        float shopLit = step(0.46, shopSeed);
        // Interior shop counter & shelf depth gradient so windows read as real shadowed interiors, not solid color stickers!
        float counterSil = smoothstep(0.85, 1.45, localElev);
        float shelfBand = 0.52 + 0.48 * smoothstep(0.22, 0.78, fract(localElev * 1.15));
        float signHeader = smoothstep(3.15, 3.45, localElev) * smoothstep(4.25, 3.85, localElev);
        vec3 shopCol = shopSeed < 0.68
          ? vec3(0.72, 0.46, 0.20)      // moody warm timber izakaya / ramen interior
          : (shopSeed < 0.88
            ? vec3(0.32, 0.52, 0.66)    // cool slate-blue late-night konbini glass
            : vec3(0.56, 0.18, 0.30));  // muted Shinjuku bar awning glow
        vec3 shopInterior = shopCol * (0.28 + 0.52 * counterSil * shelfBand) + shopCol * signHeader * 0.35;
        vec3 awningStripe = mix(vec3(0.08, 0.025, 0.035), vec3(0.02, 0.06, 0.10), step(0.5, fract(uMeters * 0.85)));
        vec3 litEmission = interiorCol * pane * (1.0 - inRetailBand)
          + shopInterior * inRetailBand * shopDoor * shopLit * 0.42
          + awningStripe * awningBand * 0.24;

        // Subtle architectural crown beacon strips on tall towers (clean anti-aliased)
        float crownTrim = (1.0 - isRoof) * smoothstep(vInfo.y - 1.45, vInfo.y - 0.55, vMeters) * smoothstep(vInfo.y, vInfo.y - 0.32, vMeters) * step(68.0, vInfo.y);
        vec3 crownCol = tintSeed < 0.45 ? vec3(0.28, 0.72, 1.16) : (tintSeed < 0.78 ? vec3(1.12, 0.58, 0.22) : vec3(1.08, 0.22, 0.46));
        litEmission += crownCol * crownTrim * 0.38;

        // C++ 3-Bounce Modular 3D L1 SH Volumetric Neon Bounce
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
          vec3 shIrrad = mix(vec3(rlLuma(shIrradRaw)), shIrradRaw, 0.52);
          float heightFalloff = smoothstep(34.0, 2.0, max(vWorldPos.y - vBldgTrack.z, 0.0));
          giBounce = shIrrad * streetProx * (0.20 + 0.80 * heightFalloff);
        }

        // Glass curtain-wall sky/neon Fresnel reflection + moody moonlight on concrete spandrels
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndv, 0.0001), 3.2);
        float moon = max(dot(N, normalize(vec3(0.35, 0.75, -0.45))), 0.0);
        vec3 skyGlaze = mix(vec3(0.055, 0.072, 0.135), vec3(0.15, 0.11, 0.18), smoothstep(10.0, 80.0, vMeters));
        vec3 glassDark = vec3(0.012, 0.018, 0.032);
        vec3 wallBase = mix(facadeClad, glassDark, pane);
        wallBase *= (1.0 - sillBevel * 0.45);

        vec3 col = wallBase * (0.46 + moon * 0.72)
          + (wallBase / 3.14159265) * giBounce * mix(0.45, 0.85, 1.0 - pane)
          + skyGlaze * fresnel * (0.45 + pane * 1.45);
        col += litEmission;

        // Exponential Neon-Tinted Atmospheric Height Fog (separates foreground, mid & far skyline layers!)
        float dist = length(cameraPosition - vWorldPos);
        float bFogD = dist * uFogDensity * 1.08;
        float baseFog = 1.0 - exp(-bFogD * bFogD);
        float heightMist = exp(-max(vWorldPos.y + 2.0, 0.0) * 0.022) * smoothstep(22.0, 175.0, dist) * 0.58;
        float fogF = clamp(baseFog + heightMist * (1.0 - baseFog), 0.0, 0.96);
        vec3 mistLow = uFogColor * vec3(1.42, 1.18, 1.38) + vec3(0.052, 0.028, 0.042);
        vec3 mistHigh = uFogColor * vec3(0.88, 0.98, 1.28);
        vec3 mistCol = mix(mistLow, mistHigh, smoothstep(8.0, 95.0, max(vWorldPos.y, 0.0)));
        col = mix(col, mistCol, fogF);
        bvec3 badC = bvec3(isnan(col.r) || isinf(col.r), isnan(col.g) || isinf(col.g), isnan(col.b) || isinf(col.b));
        col = vec3(badC.x ? 0.0 : clamp(col.r, 0.0, 24.0), badC.y ? 0.0 : clamp(col.g, 0.0, 24.0), badC.z ? 0.0 : clamp(col.b, 0.0, 24.0));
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

  // --- Architectural Massing: Stepped Podium Bases, Rooftop Parapet Ledges, Multi-Tier Setbacks, Spires & Beacons ---
  const midTallTowers = placements.filter((p) => p.h > 42);
  const tallTowers = placements.filter((p) => p.h > 78);

  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x162033,
    roughness: 0.42,
    metalness: 0.68,
    envMapIntensity: 1.35
  });
  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0x1a2232,
    roughness: 0.56,
    metalness: 0.42,
    envMapIntensity: 1.15
  });
  const awningMat = new THREE.MeshStandardMaterial({
    color: 0x2a1420,
    roughness: 0.68,
    metalness: 0.18
  });

  // Wide commercial podium bases + 3D projecting street-level shopfront awnings + rooftop parapet cornices!
  const podiumGeo = new THREE.BoxGeometry(1, 1, 1);
  podiumGeo.translate(0, 0.5, 0);
  const podiumInst = new THREE.InstancedMesh(podiumGeo, podiumMat, Math.max(1, placements.length));
  const parapetInst = new THREE.InstancedMesh(podiumGeo, crownMat, Math.max(1, placements.length));
  const awningInst = new THREE.InstancedMesh(podiumGeo, awningMat, Math.max(1, placements.length));
  let podIdx = 0;
  let parIdx = 0;
  let awnIdx = 0;
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    // Compact dark architectural granite plinth base on every 2nd building (never swallows shopfronts or clips kanban!)
    if (i % 2 === 0 && p.h > 26) {
      const podH = 2.8 + p.styleSeed * 1.8;
      dummy.position.set(p.x, -4.0, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(p.w * 1.045, podH + 4.0, p.d * 1.045);
      dummy.updateMatrix();
      podiumInst.setMatrixAt(podIdx++, dummy.matrix);
    }
    // Crisp overhanging parapet cornice rim around every roofline
    dummy.position.set(p.x, p.h - 0.6, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.w * 1.045, 1.35, p.d * 1.045);
    dummy.updateMatrix();
    parapetInst.setMatrixAt(parIdx++, dummy.matrix);

    // Projecting 3D shopfront awning canopy wrapping lower street-level retail bays!
    if (i % 3 !== 2) {
      dummy.position.set(p.x, 4.6, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(p.w * 1.14, 0.52, p.d * 1.14);
      dummy.updateMatrix();
      awningInst.setMatrixAt(awnIdx++, dummy.matrix);
    }
  }
  podiumInst.count = podIdx;
  parapetInst.count = parIdx;
  awningInst.count = awnIdx;
  podiumInst.instanceMatrix.needsUpdate = true;
  parapetInst.instanceMatrix.needsUpdate = true;
  awningInst.instanceMatrix.needsUpdate = true;
  podiumInst.frustumCulled = false;
  parapetInst.frustumCulled = false;
  awningInst.frustumCulled = false;

  const crownGeo = new THREE.BoxGeometry(1, 1, 1);
  crownGeo.translate(0, 0.5, 0);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, Math.max(1, midTallTowers.length * 2));
  let crownIdx = 0;
  for (let i = 0; i < midTallTowers.length; i++) {
    const p = midTallTowers[i];
    const setbackH = 5.5 + (p.styleSeed * 11.0);
    dummy.position.set(p.x, p.h - 0.2, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.w * 0.64, setbackH, p.d * 0.64);
    dummy.updateMatrix();
    crownInst.setMatrixAt(crownIdx++, dummy.matrix);

    // Secondary mechanical penthouse / upper crown tier
    if (p.h > 72) {
      dummy.position.set(p.x, p.h + setbackH - 0.4, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(p.w * 0.34, 4.2 + p.styleSeed * 6.5, p.d * 0.34);
      dummy.updateMatrix();
      crownInst.setMatrixAt(crownIdx++, dummy.matrix);
    }
  }
  crownInst.count = crownIdx;
  crownInst.instanceMatrix.needsUpdate = true;
  crownInst.frustumCulled = false;

  // Slender Tokyo radio spires rising from tallest skyscrapers
  const spireGeo = new THREE.CylinderGeometry(0.14, 0.48, 1.0, 6);
  spireGeo.translate(0, 0.5, 0);
  const spireInst = new THREE.InstancedMesh(spireGeo, crownMat, Math.max(1, tallTowers.length));
  const beaconGeo = new THREE.SphereGeometry(0.68, 8, 8);
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 0.14, 0.18) });
  const beacons = new THREE.InstancedMesh(beaconGeo, beaconMat, Math.max(1, tallTowers.length));
  tallTowers.forEach((p, idx) => {
    const crownTop = p.h + 5.5 + p.styleSeed * 11.0 + 4.2 + p.styleSeed * 6.5;
    const spireH = 14.0 + p.styleSeed * 24.0;
    dummy.position.set(p.x, crownTop - 1.0, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(1, spireH, 1);
    dummy.updateMatrix();
    spireInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, crownTop + spireH - 0.6, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    beacons.setMatrixAt(idx, dummy.matrix);
  });
  spireInst.instanceMatrix.needsUpdate = true;
  spireInst.frustumCulled = false;
  spireInst.visible = tallTowers.length > 0;
  beacons.instanceMatrix.needsUpdate = true;
  beacons.visible = tallTowers.length > 0;

  // Cylindrical galvanized rooftop water tanks, HVAC chiller banks & Ian Hubert-style rooftop antenna masts!
  const tankGeo = new THREE.CylinderGeometry(1.45, 1.45, 3.6, 10);
  tankGeo.translate(0, 1.8, 0);
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x2a3548, roughness: 0.46, metalness: 0.72 });
  const tankInst = new THREE.InstancedMesh(tankGeo, tankMat, Math.max(1, placements.length));
  const hvacGeo = new THREE.BoxGeometry(3.2, 2.1, 2.4);
  hvacGeo.translate(0, 1.05, 0);
  const hvacInst = new THREE.InstancedMesh(hvacGeo, crownMat, Math.max(1, placements.length * 2));
  const mastGeo = new THREE.CylinderGeometry(0.08, 0.18, 9.5, 6);
  mastGeo.translate(0, 4.75, 0);
  const mastInst = new THREE.InstancedMesh(mastGeo, tankMat, Math.max(1, placements.length));
  const dishGeo = new THREE.CylinderGeometry(0.75, 0.22, 0.36, 10);
  dishGeo.rotateX(Math.PI * 0.42);
  const dishInst = new THREE.InstancedMesh(dishGeo, tankMat, Math.max(1, placements.length));
  const roofStripGeo = new THREE.BoxGeometry(1.0, 0.28, 1.0);
  const roofStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.22, 0.34, 0.46) });
  const roofStripInst = new THREE.InstancedMesh(roofStripGeo, roofStripMat, Math.max(1, placements.length));
  let tankIdx = 0;
  let hvacIdx = 0;
  let mastIdx = 0;
  let dishIdx = 0;
  let stripIdx = 0;
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const cosR = Math.cos(p.rotY);
    const sinR = Math.sin(p.rotY);
    const ox = (p.styleSeed - 0.5) * p.w * 0.48;
    const oz = (Math.sin(i * 4.1) * 0.5) * p.d * 0.48;
    const wx = p.x + cosR * ox - sinR * oz;
    const wz = p.z + sinR * ox + cosR * oz;
    if (i % 2 === 0) {
      dummy.position.set(wx, p.h - 0.1, wz);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(0.85 + p.styleSeed * 0.55, 0.9 + p.styleSeed * 0.5, 0.85 + p.styleSeed * 0.55);
      dummy.updateMatrix();
      tankInst.setMatrixAt(tankIdx++, dummy.matrix);
    }
    dummy.position.set(p.x - cosR * ox * 0.8, p.h - 0.1, p.z - sinR * ox * 0.8);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(0.8 + p.styleSeed * 0.9, 0.85 + p.styleSeed * 0.7, 0.8 + p.styleSeed * 0.8);
    dummy.updateMatrix();
    hvacInst.setMatrixAt(hvacIdx++, dummy.matrix);

    // Rooftop microwave antenna masts & dish arrays breaking up blocky rectangular silhouettes!
    if (i % 2 === 1) {
      const mx = p.x + cosR * (p.w * 0.28) - sinR * (p.d * 0.24);
      const mz = p.z + sinR * (p.w * 0.28) + cosR * (p.d * 0.24);
      dummy.position.set(mx, p.h - 0.2, mz);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 0.75 + p.styleSeed * 1.1, 1);
      dummy.updateMatrix();
      mastInst.setMatrixAt(mastIdx++, dummy.matrix);

      dummy.position.set(mx, p.h + (4.2 + p.styleSeed * 3.8), mz);
      dummy.rotation.set(0, p.rotY + i * 0.9, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dishInst.setMatrixAt(dishIdx++, dummy.matrix);
    }
    // Subtle rooftop architectural neon edge accent strip on selective mid-rise commercial towers
    if (i % 4 === 0 && p.h > 36 && p.h < 95) {
      dummy.position.set(p.x, p.h + 0.55, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(p.w * 1.055, 1.0, p.d * 1.055);
      dummy.updateMatrix();
      roofStripInst.setMatrixAt(stripIdx++, dummy.matrix);
    }
  }
  tankInst.count = tankIdx;
  hvacInst.count = hvacIdx;
  mastInst.count = mastIdx;
  dishInst.count = dishIdx;
  roofStripInst.count = stripIdx;
  [tankInst, hvacInst, mastInst, dishInst, roofStripInst].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
  });

  // Dark city ground plane far below streets so no abyss is ever visible off the overpass
  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshBasicMaterial({ color: 0x050812 })
  );
  groundPlane.rotation.x = -Math.PI * 0.5;
  groundPlane.position.y = -4.2;

  const group = new THREE.Group();
  group.add(groundPlane, inst, podiumInst, parapetInst, awningInst, crownInst, tankInst, hvacInst, mastInst, dishInst, roofStripInst, spireInst, beacons);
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
    // Wide tuner billboard (strict maxWidth so titles NEVER clip at border!)
    ctx.fillStyle = accentHex;
    ctx.fillRect(28, 28, 18, c.height - 56);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 54px "Chakra Petch", sans-serif';
    ctx.fillStyle = '#eef8ff';
    ctx.fillText(title, 66, c.height * 0.42, c.width - 102);
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(sub, 68, c.height * 0.74, c.width - 104);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildNeonBillboards(track) {
  const group = new THREE.Group();
  const rng = mulberry32(9917);

  // Precompute all streetlamp pole XZ positions so NO billboard/kanban EVER intersects a lamp pole!
  const lampPolesXZ = [];
  const lampInterval = 34.0;
  const lampSteps = Math.floor(track.totalLength / lampInterval);
  for (let k = 0; k < lampSteps; k++) {
    const s = track.sampleAtDist((k + 0.5) * lampInterval);
    if (s.isTunnel) continue;
    for (const side of [-1, 1]) {
      const lat = side * (track.halfWidth + 1.55);
      lampPolesXZ.push([s.pos.x + s.right.x * lat, s.pos.z + s.right.z * lat]);
    }
  }
  function isClearOfPoles(x, z, minClear = 5.6) {
    const min2 = minClear * minClear;
    for (let i = 0; i < lampPolesXZ.length; i++) {
      const dx = x - lampPolesXZ[i][0];
      const dz = z - lampPolesXZ[i][1];
      if (dx * dx + dz * dz < min2) return false;
    }
    return true;
  }

  // Rich Shinjuku / Shutoko Tokyo vertical kanban sign library (mixed neon hues!)
  const verticalSpecs = [
    ['湾岸疾風', 'WANGAN 04', '#46d4ff', '#040a16'],
    ['紅線爆音', 'REDLINE',   '#ff3562', '#14050c'],
    ['夜光加速', 'N2O LAB',   '#ff9e32', '#140b04'],
    ['東京峠道', 'APEX GT',   '#78c8ff', '#050c18'],
    ['電光石火', 'TURBO X',   '#ffaa42', '#130b04'],
    ['新宿珈琲', '24H CAFE',  '#3be8a4', '#04120e'],
    ['銀座深夜', 'GINZA C1',  '#ff4ea8', '#140610'],
    ['首都高速', 'SHUTOKO',   '#f0f6ff', '#0a101a'],
  ];
  const wideSpecs = [
    ['NITROUS LAB', 'STAGE III // TWIN TURBO', '#46d4ff', '#040a16'],
    ['APEX TUNING', 'FORGED JDM // BAYVIEW',   '#ff3562', '#14050c'],
    ['MIDNIGHT 04', 'UNDERGROUND CIRCUIT',     '#ff9e32', '#140b04'],
    ['SHINJUKU 24H', 'TOKYO EXPRESSWAY CLUB',  '#3be8a4', '#04120e'],
    ['WANGAN WORKS', 'CARBON AERO // C1 LOOP', '#ff4ea8', '#140610'],
  ];

  const vMats = verticalSpecs.map(([t, s, a, b]) =>
    new THREE.MeshBasicMaterial({
      map: createBillboardTexture(t, s, a, b, true),
      color: new THREE.Color(1.06, 1.08, 1.14), // vivid luminous Tokyo kanban (FrontSide -> ZERO mirrored back-text!)
      side: THREE.FrontSide
    })
  );
  const wMats = wideSpecs.map(([t, s, a, b]) =>
    new THREE.MeshBasicMaterial({
      map: createBillboardTexture(t, s, a, b, false),
      color: new THREE.Color(1.04, 1.06, 1.12),
      side: THREE.FrontSide
    })
  );

  const vGeo = new THREE.PlaneGeometry(3.32, 9.48);
  const vBoxGeo = new THREE.BoxGeometry(3.64, 9.84, 0.66);
  const vSmallGeo = new THREE.PlaneGeometry(2.04, 6.28);
  const vSmallBoxGeo = new THREE.BoxGeometry(2.32, 6.62, 0.58);
  const wGeo = new THREE.PlaneGeometry(11.4, 4.66);
  const wBoxGeo = new THREE.BoxGeometry(11.86, 5.06, 0.72);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x101622,
    roughness: 0.42,
    metalness: 0.82,
    envMapIntensity: 1.45
  });
  const trussSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1d2636,
    roughness: 0.46,
    metalness: 0.84,
    envMapIntensity: 1.35
  });
  // Emissive 3D neon perimeter frame trim materials matching each sign's accent hue!
  const vNeonTrimMats = verticalSpecs.map(([, , a]) => {
    const col = new THREE.Color(a).multiplyScalar(1.38);
    return new THREE.MeshBasicMaterial({ color: col });
  });
  const wNeonTrimMats = wideSpecs.map(([, , a]) => {
    const col = new THREE.Color(a).multiplyScalar(1.35);
    return new THREE.MeshBasicMaterial({ color: col });
  });

  // Shared 3D steel bezel, cantilever truss arm, diagonal brace & grounded vertical pylon geometries (ZERO floating cards!)
  const unitBarGeo = new THREE.BoxGeometry(1, 1, 1);
  const postCylGeo = new THREE.CylinderGeometry(0.19, 0.23, 1.0, 8);
  postCylGeo.translate(0, 0.5, 0);

  // Helper to attach recessed 3D depth bezel frame + emissive neon perimeter tubes + steel cantilever truss bracket!
  function buildArchitecturalSignAssembly(sg, boxW, boxH, boxD, faceGeo, faceMat, trimMat, anchorH, isWide = false) {
    // 1) Deep recessed dark-steel housing body
    const housing = new THREE.Mesh(isWide ? wBoxGeo : (boxW < 2.8 ? vSmallBoxGeo : vBoxGeo), frameMat);
    housing.position.z = -boxD * 0.5;
    sg.add(housing);

    // 2) Recessed glowing sign face tucked slightly INSIDE the projecting 3D steel frame bezel!
    const sign = new THREE.Mesh(faceGeo, faceMat);
    sign.position.set(0, 0, 0.015);
    sg.add(sign);

    // 3) 4 Projecting 3D perimeter steel hood bezels + crisp glowing 3D neon frame trim tubes
    const lipDepth = 0.22;
    const lipThick = 0.14;
    const topLip = new THREE.Mesh(unitBarGeo, frameMat);
    topLip.scale.set(boxW + 0.06, lipThick, lipDepth);
    topLip.position.set(0, boxH * 0.5 - lipThick * 0.35, lipDepth * 0.45);
    const botLip = new THREE.Mesh(unitBarGeo, frameMat);
    botLip.scale.set(boxW + 0.06, lipThick, lipDepth);
    botLip.position.set(0, -boxH * 0.5 + lipThick * 0.35, lipDepth * 0.45);
    const leftLip = new THREE.Mesh(unitBarGeo, frameMat);
    leftLip.scale.set(lipThick, boxH, lipDepth);
    leftLip.position.set(-boxW * 0.5 + lipThick * 0.35, 0, lipDepth * 0.45);
    const rightLip = new THREE.Mesh(unitBarGeo, frameMat);
    rightLip.scale.set(lipThick, boxH, lipDepth);
    rightLip.position.set(boxW * 0.5 - lipThick * 0.35, 0, lipDepth * 0.45);
    sg.add(topLip, botLip, leftLip, rightLip);

    // Glowing 3D neon frame edge tubes nestled directly along the recessed bezel rim
    const tubeT = 0.065;
    const neonTop = new THREE.Mesh(unitBarGeo, trimMat);
    neonTop.scale.set(boxW - 0.12, tubeT, tubeT);
    neonTop.position.set(0, boxH * 0.5 - 0.11, 0.08);
    const neonBot = new THREE.Mesh(unitBarGeo, trimMat);
    neonBot.scale.set(boxW - 0.12, tubeT, tubeT);
    neonBot.position.set(0, -boxH * 0.5 + 0.11, 0.08);
    const neonL = new THREE.Mesh(unitBarGeo, trimMat);
    neonL.scale.set(tubeT, boxH - 0.12, tubeT);
    neonL.position.set(-boxW * 0.5 + 0.11, 0, 0.08);
    const neonR = new THREE.Mesh(unitBarGeo, trimMat);
    neonR.scale.set(tubeT, boxH - 0.12, tubeT);
    neonR.position.set(boxW * 0.5 - 0.11, 0, 0.08);
    sg.add(neonTop, neonBot, neonL, neonR);

    // 4) Rear 3D Dark-Steel Mounting Truss Brackets (twin cantilever arms + diagonal X-brace struts anchoring into facade!)
    const armLen = isWide ? 7.4 : 6.2;
    const armOffsetsY = isWide ? [-1.55, 1.55] : [-boxH * 0.32, boxH * 0.32];
    const armOffsetsX = isWide ? [-4.2, 4.2] : [0];
    for (const ax of armOffsetsX) {
      for (const ay of armOffsetsY) {
        const arm = new THREE.Mesh(unitBarGeo, trussSteelMat);
        arm.scale.set(0.18, 0.18, armLen);
        arm.position.set(ax, ay, -boxD - armLen * 0.5 + 0.08);
        sg.add(arm);
      }
      // Diagonal structural truss brace stiffening the cantilever mount
      const brace = new THREE.Mesh(unitBarGeo, trussSteelMat);
      const braceSpan = Math.hypot(armLen * 0.72, Math.abs(armOffsetsY[1] - armOffsetsY[0]));
      brace.scale.set(0.12, 0.12, braceSpan);
      brace.position.set(ax, 0, -boxD - armLen * 0.38);
      brace.rotation.x = Math.atan2(armOffsetsY[1] - armOffsetsY[0], armLen * 0.72);
      sg.add(brace);
    }

    // 5) Grounded Rear Vertical Dark-Steel Mast Spine descending cleanly below street level (guarantees ZERO floating signs!)
    if (anchorH > 0) {
      const mastX = isWide ? [-4.2, 4.2] : [0];
      for (const mx of mastX) {
        const spine = new THREE.Mesh(postCylGeo, trussSteelMat);
        spine.scale.set(1.0, anchorH + boxH * 0.45, 1.0);
        spine.position.set(mx, -anchorH, -boxD - 0.45);
        sg.add(spine);
      }
    }
  }

  const N = track.samples.length;
  // A. Stacked Shinjuku/Shutoko 3D Truss-Mounted Vertical Neon Kanban Columns lining both sides of the circuit!
  for (let i = 6; i < N; i += 10) {
    const s = track.samples[i];
    if (s.isTunnel) continue;
    if (Math.abs(s.pos.z - (-58)) < 18 && s.pos.x < -210) continue;

    for (const side of [-1, 1]) {
      if (rng() < 0.24) continue;
      // Place cleanly along building corridor edge (well outside lamp pole row!)
      const lat = side * (track.halfWidth + 8.8 + rng() * 5.0);
      const sx = s.pos.x + s.right.x * lat;
      const sz = s.pos.z + s.right.z * lat;
      if (!isClearOfPoles(sx, sz, 5.8)) continue;

      const stackCount = (s.zone === 'downtown' || s.zone === 'chinatown') ? (2 + Math.floor(rng() * 2)) : 1;
      const faceDir = new THREE.Vector3()
        .copy(s.right)
        .multiplyScalar(-side * 0.78)
        .addScaledVector(s.tangent, -0.62)
        .normalize();

      for (let tier = 0; tier < stackCount; tier++) {
        const useCompact = tier > 0 || rng() < 0.45;
        const h = Math.max(s.pos.y, 0) + 7.4 + tier * 7.9 + rng() * 2.2;
        const sg = new THREE.Group();
        sg.position.set(sx, h, sz);
        sg.lookAt(sg.position.clone().add(faceDir));

        const specIdx = Math.floor(rng() * vMats.length);
        buildArchitecturalSignAssembly(
          sg,
          useCompact ? 2.32 : 3.64,
          useCompact ? 6.62 : 9.84,
          useCompact ? 0.58 : 0.66,
          useCompact ? vSmallGeo : vGeo,
          vMats[specIdx],
          vNeonTrimMats[specIdx],
          tier === 0 ? (h + 4.0) : 0, // bottom tier carries continuous grounded steel support pylon all the way up!
          false
        );
        group.add(sg);
      }
    }
  }

  // B. Wide Upper-Story Steel-Truss Mounted Tuner & Pachinko LED Billboards!
  for (let i = 14; i < N; i += 22) {
    const s = track.samples[i];
    if (s.isTunnel) continue;
    if (Math.abs(s.pos.z - (-58)) < 20 && s.pos.x < -210) continue;

    const side = i % 44 === 14 ? 1 : -1;
    const lat = side * (track.halfWidth + 11.4 + rng() * 5.4);
    const sx = s.pos.x + s.right.x * lat;
    const sz = s.pos.z + s.right.z * lat;
    if (!isClearOfPoles(sx, sz, 6.2)) continue;

    const height = Math.max(s.pos.y, 0) + 28.5 + rng() * 7.5;
    const signGroup = new THREE.Group();
    signGroup.position.set(sx, height, sz);
    const faceDir = new THREE.Vector3()
      .copy(s.right)
      .multiplyScalar(-side * 0.80)
      .addScaledVector(s.tangent, -0.60)
      .normalize();
    signGroup.lookAt(signGroup.position.clone().add(faceDir));

    const wIdx = Math.floor(rng() * wMats.length);
    buildArchitecturalSignAssembly(
      signGroup,
      11.86,
      5.06,
      0.72,
      wGeo,
      wMats[wIdx],
      wNeonTrimMats[wIdx],
      height + 4.0,
      true
    );
    group.add(signGroup);
  }

  return group;
}

// --- 5. Elevated Overpass Sculpted Concrete Pylons (`street_overpass_pillar.glb`), Animated Monorail & Volumetric Shafts ---
function buildOverpassAndMonorail(track, giRuntime, v2Assets = null) {
  const group = new THREE.Group();
  const concreteRoad = v2Assets?.concreteRoad;
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x3a4354,
    map: concreteRoad?.map || giRuntime?.uniforms?.uBrickMap?.value || null,
    normalMap: concreteRoad?.normalMap || null,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: concreteRoad?.roughnessMap || null,
    roughness: 0.82,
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
      color: 0x3b4454,
      map: v2Assets.concreteGLB.map,
      normalMap: v2Assets.concreteGLB.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: v2Assets.concreteGLB.roughnessMap,
      roughness: 0.84,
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

  // --- Elevated Tokyo Shutoko Steel Truss Monorail Viaduct Crossing High Above Downtown Straight ---
  const monoLen = 680;
  const darkTrussMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    map: v2Assets?.rustSteelGLB?.map || null,
    normalMap: v2Assets?.rustSteelGLB?.normalMap || null,
    roughnessMap: v2Assets?.rustSteelGLB?.roughnessMap || null,
    roughness: 0.42,
    metalness: 0.84,
    envMapIntensity: 1.65
  });
  const viaductBeam = new THREE.Mesh(new THREE.BoxGeometry(monoLen, 1.55, 4.4), concreteMat);
  viaductBeam.position.set(0, monoY + 0.15, monoZ);
  group.add(viaductBeam);

  // Riveted lower dark-steel I-beam box chords & recessed underside structural cross-ribs (NO flat cyan plank!)
  const chordGeo = new THREE.BoxGeometry(monoLen, 0.36, 0.38);
  const chordFront = new THREE.Mesh(chordGeo, darkTrussMat);
  chordFront.position.set(0, monoY - 1.45, monoZ + 2.15);
  const chordBack = new THREE.Mesh(chordGeo, darkTrussMat);
  chordBack.position.set(0, monoY - 1.45, monoZ - 2.15);
  const topRailF = new THREE.Mesh(new THREE.BoxGeometry(monoLen, 0.24, 0.24), darkTrussMat);
  topRailF.position.set(0, monoY + 1.45, monoZ + 2.28);
  const topRailB = new THREE.Mesh(new THREE.BoxGeometry(monoLen, 0.24, 0.24), darkTrussMat);
  topRailB.position.set(0, monoY + 1.45, monoZ - 2.28);
  group.add(chordFront, chordBack, topRailF, topRailB);

  // Instanced Warren-truss diagonal steel web struts & underside cross-girders spanning Downtown view!
  const baySpan = 4.6;
  const trussStart = -340;
  const trussEnd = -140;
  const trussBays = Math.floor((trussEnd - trussStart) / baySpan);
  const diagLen = Math.hypot(baySpan * 0.5, 2.35);
  const diagAngle = Math.atan2(2.35, baySpan * 0.5);
  const diagGeo = new THREE.BoxGeometry(diagLen, 0.20, 0.22);
  const ribCrossGeo = new THREE.BoxGeometry(0.28, 0.42, 4.6);
  const diagInst = new THREE.InstancedMesh(diagGeo, darkTrussMat, trussBays * 4);
  const ribCrossInst = new THREE.InstancedMesh(ribCrossGeo, darkTrussMat, trussBays + 1);
  let dIdx = 0;
  for (let b = 0; b < trussBays; b++) {
    const bx = trussStart + (b + 0.5) * baySpan;
    for (const zSide of [-2.15, 2.15]) {
      dummy.position.set(bx - baySpan * 0.25, monoY - 0.55, monoZ + zSide);
      dummy.rotation.set(0, 0, diagAngle);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      diagInst.setMatrixAt(dIdx++, dummy.matrix);

      dummy.position.set(bx + baySpan * 0.25, monoY - 0.55, monoZ + zSide);
      dummy.rotation.set(0, 0, -diagAngle);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      diagInst.setMatrixAt(dIdx++, dummy.matrix);
    }
    dummy.position.set(trussStart + b * baySpan, monoY - 1.15, monoZ);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ribCrossInst.setMatrixAt(b, dummy.matrix);
  }
  dummy.position.set(trussEnd, monoY - 1.15, monoZ);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  ribCrossInst.setMatrixAt(trussBays, dummy.matrix);
  diagInst.instanceMatrix.needsUpdate = true;
  ribCrossInst.instanceMatrix.needsUpdate = true;
  diagInst.frustumCulled = false;
  ribCrossInst.frustumCulled = false;
  group.add(diagInst, ribCrossInst);

  // Subtle recessed architectural edge-bezel light strip strictly along front face (10cm thin, warm sodium/sapphire!)
  const monoGuide = new THREE.Mesh(
    new THREE.BoxGeometry(monoLen, 0.10, 0.14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.74, 1.18) })
  );
  monoGuide.position.set(0, monoY - 1.56, monoZ + 2.26);
  group.add(monoGuide);

  // Authentic Tokyo Shutoko Expressway Overhead Steel Truss Route Sign Gantries along Downtown Straight!
  const buildShutokoGantry = (trackDist, jpLine, enLine, routeCode, accentColor) => {
    const s = track.sampleAtDist(trackDist);
    const gg = new THREE.Group();
    negTan.copy(s.tangent).negate();
    basis.makeBasis(s.right, upWorld, negTan);
    gg.position.copy(s.pos);
    gg.quaternion.setFromRotationMatrix(basis);

    const gSpan = track.halfWidth * 2 + 4.4;
    const gH = 10.6;
    const legGeo = new THREE.BoxGeometry(0.55, gH + 1.0, 0.55);
    for (const sx of [-1, 1]) {
      for (const sz of [-0.65, 0.65]) {
        const leg = new THREE.Mesh(legGeo, darkTrussMat);
        leg.position.set(sx * gSpan * 0.5, (gH + 1.0) * 0.5, sz);
        gg.add(leg);
      }
    }
    // Upper & lower truss chord tubes
    const barGeo = new THREE.BoxGeometry(gSpan + 1.0, 0.34, 0.34);
    for (const sy of [gH - 0.85, gH + 0.85]) {
      for (const sz of [-0.65, 0.65]) {
        const bar = new THREE.Mesh(barGeo, darkTrussMat);
        bar.position.set(0, sy, sz);
        gg.add(bar);
      }
    }
    // Cross-bracing lattice struts across overhead span
    const strutGeo = new THREE.BoxGeometry(2.45, 0.14, 0.14);
    const numBays = 10;
    for (let k = 0; k < numBays; k++) {
      const bx = -gSpan * 0.45 + (k + 0.5) * (gSpan * 0.90 / numBays);
      const strut = new THREE.Mesh(strutGeo, darkTrussMat);
      strut.position.set(bx, gH, 0.65);
      strut.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.72;
      gg.add(strut);
    }

    // Backlit authentic Japanese Tokyo Wangan highway sign board (deep emerald/cobalt with glowing Kanji & exit arrows!)
    const sc = document.createElement('canvas');
    sc.width = 768;
    sc.height = 256;
    const sctx = sc.getContext('2d');
    sctx.fillStyle = '#072a20';
    sctx.fillRect(0, 0, 768, 256);
    sctx.strokeStyle = '#d4f2e8';
    sctx.lineWidth = 8;
    sctx.strokeRect(10, 10, 748, 236);
    // Route badge box
    sctx.fillStyle = accentColor;
    sctx.fillRect(32, 34, 118, 92);
    sctx.fillStyle = '#050912';
    sctx.font = '700 54px "Chakra Petch", sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(routeCode, 91, 82);
    // Kanji + English route lettering
    sctx.textAlign = 'left';
    sctx.fillStyle = '#e8f6ff';
    sctx.font = '700 62px "Space Grotesk", sans-serif';
    sctx.fillText(jpLine, 174, 82);
    sctx.fillStyle = '#9dd4e8';
    sctx.font = '600 32px "JetBrains Mono", monospace';
    sctx.fillText(enLine, 176, 154);
    // Downward lane arrows
    sctx.fillStyle = '#ffffff';
    sctx.font = '700 38px "JetBrains Mono", monospace';
    sctx.fillText('↓   ↓   ↓   BAYSHORE EXPRESSWAY', 42, 214);

    const signTex = new THREE.CanvasTexture(sc);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = 4;
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(9.6, 3.2),
      new THREE.MeshBasicMaterial({ map: signTex, color: new THREE.Color(0.95, 0.98, 1.04), side: THREE.FrontSide })
    );
    signBoard.position.set(-4.2, gH - 0.1, 0.90);
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(9.78, 3.38, 0.24), darkTrussMat);
    signBack.position.set(-4.2, gH - 0.1, 0.74);
    gg.add(signBack, signBoard);

    // Secondary amber LED variable-message speed board on right lane
    const mc = document.createElement('canvas');
    mc.width = 512;
    mc.height = 160;
    const mctx = mc.getContext('2d');
    mctx.fillStyle = '#080b10';
    mctx.fillRect(0, 0, 512, 160);
    mctx.strokeStyle = '#ff9838';
    mctx.lineWidth = 6;
    mctx.strokeRect(8, 8, 496, 144);
    mctx.fillStyle = '#ff9c38';
    mctx.font = '700 44px "JetBrains Mono", monospace';
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    mctx.fillText('WET SURFACE · C1', 256, 60);
    mctx.fillStyle = '#5ee0ff';
    mctx.font = '700 30px "JetBrains Mono", monospace';
    mctx.fillText('RAIN ALERT // 160 KM/H', 256, 118);
    const msgTex = new THREE.CanvasTexture(mc);
    msgTex.colorSpace = THREE.SRGBColorSpace;
    const msgBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 2.1),
      new THREE.MeshBasicMaterial({ map: msgTex, color: new THREE.Color(1.02, 0.96, 0.92), side: THREE.FrontSide })
    );
    msgBoard.position.set(6.4, gH - 0.1, 0.90);
    const msgBack = new THREE.Mesh(new THREE.BoxGeometry(6.98, 2.28, 0.24), darkTrussMat);
    msgBack.position.set(6.4, gH - 0.1, 0.74);
    gg.add(msgBack, msgBoard);

    group.add(gg);
  };
  buildShutokoGantry(track.startDist + 76, '湾岸線 · 銀座', 'WANGAN LINE · GINZA 1.8km', 'B1', '#38d8ff');
  buildShutokoGantry(track.startDist + 235, '都心環状 · 渋谷', 'SHUTO C1 · SHIBUYA EXIT', 'C1', '#ffa438');
  buildShutokoGantry(track.startDist + 415, '新宿出口 · 霞ヶ関', 'CHINATOWN SWEEP · SHINJUKU', 'S4', '#3be8a4');
  buildShutokoGantry(track.startDist + 620, '埠頭ランプ · 港', 'BAYSIDE OVERPASS · HARBOR', 'W4', '#ff3b6b');
  buildShutokoGantry(track.startDist + 1090, '大黒埠頭 · 羽田', 'DAIKOKU PIER · DOCKSIDE', 'B5', '#38d8ff');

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

// --- 5C. Colossal Distant Glowing Tokyo Transmission Megastructure / Horizon Focal Silhouette ---
function buildTokyoFocalTower() {
  const group = new THREE.Group();
  // Anchored majestically down the wet Downtown Boulevard horizon sightline (135m clear beyond Chinatown loop!)
  group.position.set(-218, -4.0, -435);

  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0d1526,
    roughness: 0.44,
    metalness: 0.82,
    envMapIntensity: 1.4,
    fog: false
  });
  const crimsonRibMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.38, 0.16, 0.34),
    fog: false
  });
  const cyanRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.28, 1.12, 1.56),
    fog: false
  });
  const warmDeckMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.34, 0.78, 0.30),
    fog: false
  });
  const beaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.2, 0.16, 0.24),
    fog: false
  });

  // 1) Four Colossal Splayed Quad-Lattice Steel Legs rising 0..178m (Tokyo Tower / Skytree iconic taper!)
  const legSegs = 6;
  const deck1Y = 178;
  const deck2Y = 282;
  const spireTopY = 415;

  function radiusAtY(y) {
    if (y <= deck1Y) {
      const t = y / deck1Y;
      return THREE.MathUtils.lerp(42.0, 12.5, Math.pow(t, 0.72));
    }
    if (y <= deck2Y) {
      const t = (y - deck1Y) / (deck2Y - deck1Y);
      return THREE.MathUtils.lerp(12.5, 6.4, t);
    }
    const t = Math.min(1, (y - deck2Y) / (spireTopY - deck2Y));
    return THREE.MathUtils.lerp(5.2, 0.45, Math.pow(t, 0.85));
  }

  const barGeo = new THREE.BoxGeometry(1, 1, 1);
  const addStrut = (pA, pB, thick, mat) => {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = dir.length();
    const m = new THREE.Mesh(barGeo, mat);
    m.scale.set(thick, len, thick);
    m.position.copy(pA).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    group.add(m);
  };

  // Build lower quad-truss legs + horizontal ring frames + X-bracing diagonals + glowing vertical structural spine strips!
  const tierYs = [0, 32, 66, 102, 138, deck1Y, 212, 248, deck2Y];
  for (let t = 0; t < tierYs.length - 1; t++) {
    const y0 = tierYs[t];
    const y1 = tierYs[t + 1];
    const r0 = radiusAtY(y0);
    const r1 = radiusAtY(y1);
    const thick = y0 < deck1Y ? 2.15 : 1.35;

    for (let c = 0; c < 4; c++) {
      const a0 = (c / 4) * Math.PI * 2 + Math.PI * 0.25;
      const a1 = ((c + 1) / 4) * Math.PI * 2 + Math.PI * 0.25;
      const p00 = new THREE.Vector3(Math.cos(a0) * r0, y0, Math.sin(a0) * r0);
      const p10 = new THREE.Vector3(Math.cos(a0) * r1, y1, Math.sin(a0) * r1);
      const p01 = new THREE.Vector3(Math.cos(a1) * r0, y0, Math.sin(a1) * r0);
      const p11 = new THREE.Vector3(Math.cos(a1) * r1, y1, Math.sin(a1) * r1);

      // Corner mega-leg
      addStrut(p00, p10, thick, steelDarkMat);
      // Glowing crimson architectural accent edge rib hugging outer face of every corner leg!
      const glowOffset0 = new THREE.Vector3(Math.cos(a0) * 1.1, 0, Math.sin(a0) * 1.1);
      addStrut(p00.clone().add(glowOffset0), p10.clone().add(glowOffset0), 0.52, t % 2 === 0 ? crimsonRibMat : cyanRingMat);
      // Horizontal perimeter girdle & diagonal X-lattice steel web
      addStrut(p10, p11, thick * 0.72, steelDarkMat);
      addStrut(p00, p11, thick * 0.45, steelDarkMat);
      addStrut(p01, p10, thick * 0.45, steelDarkMat);
    }
  }

  // 2) Lower Panoramic Observation Deck (y = 178m) — octagonal illuminated Tokyo Skytree/Tower gallery!
  const deck1Body = new THREE.Mesh(new THREE.CylinderGeometry(19.5, 16.5, 13.5, 8), steelDarkMat);
  deck1Body.position.y = deck1Y;
  const deck1Win = new THREE.Mesh(new THREE.CylinderGeometry(20.1, 19.6, 5.2, 8), warmDeckMat);
  deck1Win.position.y = deck1Y + 0.5;
  const deck1RingTop = new THREE.Mesh(new THREE.TorusGeometry(20.4, 0.65, 8, 24), cyanRingMat);
  deck1RingTop.rotation.x = Math.PI * 0.5;
  deck1RingTop.position.y = deck1Y + 6.8;
  const deck1RingBot = new THREE.Mesh(new THREE.TorusGeometry(17.4, 0.55, 8, 24), crimsonRibMat);
  deck1RingBot.rotation.x = Math.PI * 0.5;
  deck1RingBot.position.y = deck1Y - 6.6;
  group.add(deck1Body, deck1Win, deck1RingTop, deck1RingBot);

  // 3) Upper Sky-Deck Capsule (y = 282m) — sleek circular midnight observation ring!
  const deck2Body = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 9.8, 11.0, 12), steelDarkMat);
  deck2Body.position.y = deck2Y;
  const deck2Win = new THREE.Mesh(new THREE.CylinderGeometry(12.0, 11.8, 3.8, 12), cyanRingMat);
  deck2Win.position.y = deck2Y + 0.2;
  const deck2Ring = new THREE.Mesh(new THREE.TorusGeometry(12.4, 0.52, 8, 24), crimsonRibMat);
  deck2Ring.rotation.x = Math.PI * 0.5;
  deck2Ring.position.y = deck2Y + 5.6;
  group.add(deck2Body, deck2Win, deck2Ring);

  // 4) Central Core Shaft + Towering Illuminated Broadcast Needle Spire (282..418m)
  const coreShaft = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.2, deck2Y, 8), steelDarkMat);
  coreShaft.position.y = deck2Y * 0.5;
  const spireH = spireTopY - deck2Y;
  const spireShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 4.4, spireH, 8), steelDarkMat);
  spireShaft.position.y = deck2Y + spireH * 0.5;
  // Banded glowing crimson/white broadcast mast collars climbing the needle spire
  for (let b = 0; b < 5; b++) {
    const by = deck2Y + 22 + b * 24;
    const br = radiusAtY(by) + 0.55;
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(br, 0.42, 6, 16),
      b % 2 === 0 ? crimsonRibMat : cyanRingMat
    );
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = by;
    group.add(collar);
  }
  const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 10), beaconMat);
  topBeacon.position.y = spireTopY + 1.8;
  group.add(coreShaft, spireShaft, topBeacon);

  // Subtle upward atmospheric sky-beacon aura cone crowning the megastructure into stormy rain clouds!
  const skyBeaconMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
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
      varying vec2 vUv;
      void main() {
        float pulse = 0.78 + 0.22 * sin(uTime * 1.4);
        float yFade = smoothstep(0.0, 0.14, vUv.y) * pow(max(1.0 - vUv.y, 0.001), 1.8);
        vec3 col = mix(vec3(0.32, 0.78, 1.35), vec3(1.18, 0.24, 0.46), vUv.y);
        gl_FragColor = vec4(col, yFade * pulse * 0.14);
      }
    `,
  });
  const skyCone = new THREE.Mesh(new THREE.CylinderGeometry(28, 3.2, 160, 18, 1, true), skyBeaconMat);
  skyCone.position.y = spireTopY + 76;
  skyCone.userData.skipWireframe = true;
  group.add(skyCone);

  function update(time) {
    skyBeaconMat.uniforms.uTime.value = time;
    const pulse = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(time * 3.1));
    beaconMat.color.setRGB(2.4 * pulse, 0.18 * pulse, 0.28 * pulse);
  }

  return { group, update };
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
          // Soft atmospheric mist cone (steep Fresnel + ground depth-feather + rain-mist modulation -> ZERO triangle silhouettes!)
          float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
          float edgeS = smoothstep(0.22, 0.96, ndv);
          float edgeSoft = edgeS > 1e-4 ? pow(edgeS, 3.65) : 0.0;
          float groundSoft = smoothstep(0.0, 0.28, vUv.y);
          float vertFade = pow(max(vUv.y, 0.0001), 2.35) * smoothstep(1.0, 0.68, vUv.y) * groundSoft;
          float rainMist = 0.62 + 0.38 * n2(vec2(vUv.x * 18.0, vUv.y * 6.0 + uTime * 2.4));
          float distFade = smoothstep(240.0, 38.0, vDist) * smoothstep(10.0, 26.0, vDist);
          float a = edgeSoft * vertFade * rainMist * distFade * uOpacity * 0.56;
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

// --- 7. Dense Depth-Layered Lit Tokyo Rain Streaks (strictly zero inside Sub-Harbor Tunnel!) ---
function buildMidnightRain() {
  const DROP_COUNT = 5200;
  const rng = mulberry32(314159);

  // Shorter crisp raindrop streak quad
  const baseGeo = new THREE.PlaneGeometry(0.017, 1.0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseGeo.index;
  geo.attributes.position = baseGeo.attributes.position;
  geo.attributes.uv = baseGeo.attributes.uv;

  const offsets = new Float32Array(DROP_COUNT * 3);
  const speeds = new Float32Array(DROP_COUNT);
  const BOX_XZ = 58;
  const BOX_Y = 26;

  for (let i = 0; i < DROP_COUNT; i++) {
    offsets[i * 3 + 0] = rng() * BOX_XZ;
    offsets[i * 3 + 1] = rng() * BOX_Y;
    offsets[i * 3 + 2] = rng() * BOX_XZ;
    speeds[i] = 22 + rng() * 14;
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
      varying vec3 vColor;

      void main() {
        vUv = uv;
        vec3 p = aOffset;
        p.y -= uTime * aSpeed;
        vec3 rel = mod(p - uCenter + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
        vec3 worldCenter = uCenter + rel;

        // Shorter, denser cinema rain streaks angled subtly by forward velocity
        vec3 streakVec = vec3(0.0, -aSpeed, 0.0) - uVelocity * 0.24;
        float streakLen = clamp(length(streakVec) * 0.022, 0.36, 1.25);
        vec3 streakDir = normalize(streakVec);

        vec3 toCam = normalize(cameraPosition - worldCenter);
        vec3 rawSide = cross(toCam, streakDir);
        vec3 side = dot(rawSide, rawSide) > 1e-5 ? normalize(rawSide) : vec3(1.0, 0.0, 0.0);

        vec3 worldPos = worldCenter + side * position.x + streakDir * (position.y * streakLen);
        float dist = length(worldCenter - cameraPosition);
        // Depth-layered rain density + lit brighter inside streetlamp & headlight corridors!
        float depthLayer = smoothstep(34.0, 5.5, dist) * smoothstep(1.2, 3.6, dist);
        float lampPulse = 0.5 + 0.5 * sin(worldCenter.z * 0.185 + worldCenter.x * 0.07);
        float lampBoost = smoothstep(0.45, 0.98, lampPulse) * smoothstep(14.0, 2.0, worldCenter.y);
        vec3 baseCol = vec3(0.55, 0.72, 0.95);
        vec3 lampTint = mix(vec3(0.50, 0.88, 1.25), vec3(1.25, 0.82, 0.42), step(0.5, fract(worldCenter.z * 0.029)));
        vColor = mix(baseCol, lampTint, lampBoost * 0.72);
        vAlpha = depthLayer * (0.68 + lampBoost * 0.85);

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        if (uOpacity <= 0.005) discard;
        float taper = sin(vUv.y * 3.14159) * (1.0 - abs(vUv.x - 0.5) * 2.0);
        float a = taper * vAlpha * uOpacity * 0.28;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vColor, a);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.skipWireframe = true;

  function update(time, camPos, carVel, tunnelBlend) {
    mat.uniforms.uTime.value = time;
    mat.uniforms.uCenter.value.copy(camPos);
    mat.uniforms.uVelocity.value.copy(carVel);
    // Kill rain cleanly & immediately inside the enclosed Sub-Harbor Tunnel!
    const tAmt = typeof tunnelBlend === 'number' ? tunnelBlend : (tunnelBlend ? 1.0 : 0.0);
    const op = Math.max(0.0, 1.0 - tAmt * 2.4);
    mat.uniforms.uOpacity.value = op;
    mesh.visible = op > 0.005;
  }

  return { mesh, update };
}

export const REDLINE_ATMOSPHERES = [
  {
    name: 'MIDNIGHT RAIN',
    fogHex: 0x0a1426,
    fogDensity: 0.0040,
    hemiSky: 0x5682c8,
    hemiGnd: 0x0c1424,
    moonHex: 0xa8d0ff,
    moonInt: 1.95,
    bounceHex: 0xffa44d,
    bounceInt: 0.68,
    rimHex: 0x3cb4ff,
    rimInt: 0.64,
  },
  {
    name: 'TOKYO NEON FOG',
    fogHex: 0x120d26,
    fogDensity: 0.0048,
    hemiSky: 0x6a5cd4,
    hemiGnd: 0x160a1e,
    moonHex: 0x8ad8ff,
    moonInt: 1.75,
    bounceHex: 0xff3b7a,
    bounceInt: 0.92,
    rimHex: 0x24e5ff,
    rimInt: 0.95,
  },
  {
    name: 'AFTER-HOURS DUSK',
    fogHex: 0x181326,
    fogDensity: 0.0036,
    hemiSky: 0x8f6ba8,
    hemiGnd: 0x1b121c,
    moonHex: 0xffc68a,
    moonInt: 2.10,
    bounceHex: 0xff7b38,
    bounceInt: 0.95,
    rimHex: 0x5aa6ff,
    rimInt: 0.62,
  }
];

export function createMidnightCity(renderer, scene, track, giRuntime = null, v2Assets = null) {
  const activeFogColor = FOG_COLOR.clone();
  scene.background = activeFogColor.clone();
  scene.fog = new THREE.FogExp2(activeFogColor.getHex(), FOG_DENSITY);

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
  const hemiLight = new THREE.HemisphereLight(0x5682c8, 0x0c1424, 1.20);
  scene.add(hemiLight);

  const moonDir = new THREE.DirectionalLight(0xa8d0ff, 1.95);
  moonDir.position.set(140, 220, -110);
  scene.add(moonDir);

  // Subtle warm sodium streetlamp rim-bounce & cool sapphire skyline rim
  const cityBounce = new THREE.DirectionalLight(0xffa44d, 0.68);
  cityBounce.position.set(-160, 75, 130);
  scene.add(cityBounce);

  const cyanRim = new THREE.DirectionalLight(0x3cb4ff, 0.64);
  cyanRim.position.set(110, 62, 145);
  scene.add(cyanRim);

  const sky = buildNightSkyDome(v2Assets);
  const skyline = buildCitySkyscrapers(track, giRuntime);
  const billboards = buildNeonBillboards(track);
  const overpass = buildOverpassAndMonorail(track, giRuntime, v2Assets);
  const focalTower = buildTokyoFocalTower();
  const containers = buildTracksideShippingContainers(track, v2Assets);
  const lamps = buildStreetlamps(track, v2Assets);
  const rain = buildMidnightRain();

  scene.add(sky.mesh);
  scene.add(skyline.group);
  scene.add(billboards);
  scene.add(overpass.group);
  scene.add(focalTower.group);
  scene.add(containers);
  scene.add(lamps.group);
  scene.add(rain.mesh);

  let currentAtmosIdx = 0;
  function setAtmosphere(idx, roadMat = null) {
    currentAtmosIdx = ((idx % REDLINE_ATMOSPHERES.length) + REDLINE_ATMOSPHERES.length) % REDLINE_ATMOSPHERES.length;
    const p = REDLINE_ATMOSPHERES[currentAtmosIdx];
    activeFogColor.setHex(p.fogHex);
    scene.background.copy(activeFogColor);
    scene.fog.color.copy(activeFogColor);
    scene.fog.density = p.fogDensity;
    sky.material.uniforms.uFogColor.value.copy(activeFogColor);
    skyline.bldgMat.uniforms.uFogColor.value.copy(activeFogColor);
    skyline.bldgMat.uniforms.uFogDensity.value = p.fogDensity;
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGnd);
    moonDir.color.setHex(p.moonHex);
    moonDir.intensity = p.moonInt;
    cityBounce.color.setHex(p.bounceHex);
    cityBounce.intensity = p.bounceInt;
    cyanRim.color.setHex(p.rimHex);
    cyanRim.intensity = p.rimInt;
    if (roadMat?.uniforms?.uFogColor) {
      roadMat.uniforms.uFogColor.value.copy(activeFogColor);
      roadMat.uniforms.uFogDensity.value = p.fogDensity * 0.92;
    }
    return p;
  }

  function update(time, cameraPos, carVel, tunnelBlend) {
    sky.mesh.position.copy(cameraPos);
    sky.material.uniforms.uTime.value = time;
    skyline.bldgMat.uniforms.uTime.value = time;

    // Rhythmic blinking aviation beacons on tallest skyscrapers
    const blink = Math.sin(time * 2.6) > 0.35 ? 1.65 : 0.18;
    skyline.beaconMat.color.setRGB(blink, blink * 0.1, blink * 0.12);

    overpass.update(time);
    focalTower.update(time);
    lamps.update(time);
    rain.update(time, cameraPos, carVel, tunnelBlend);
  }

  return {
    get envMap() { return envRT.texture; },
    rainMesh: rain.mesh,
    fogColor: activeFogColor,
    fogDensity: FOG_DENSITY,
    setAtmosphere,
    getAtmosphereIndex: () => currentAtmosIdx,
    update
  };
}
