// Zero-Blender Procedural SAR-12 Storm Hydrofoil, GPU-Instanced Sea-Spray System,
// SOS Rescue Flare Buoy & Corrugated Steel Drifting Shipping Containers.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';

// -----------------------------------------------------------------------------
// Nano Banana Weathered Marine Steel & Riveted Naval Plating (with Instant Fallbacks)
// -----------------------------------------------------------------------------

const MARINE_TEX_PATHS = {
  steel: './assets/beaufort-12/tex/rusted_steel.jpg',
  brass: './assets/beaufort-12/tex/ship_riveted_brass.jpg'
};

function makeMarineFallbackTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  if (kind === 'steel') {
    ctx.fillStyle = '#5c707f';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#384652';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 62, 62);
    ctx.strokeRect(65, 1, 62, 126);
    ctx.strokeRect(1, 65, 62, 62);
    ctx.fillStyle = '#7e3f23';
    ctx.fillRect(18, 22, 26, 20);
    ctx.fillRect(76, 68, 32, 24);
    ctx.fillStyle = '#404e5a';
    for (let i = 8; i < 124; i += 10) {
      ctx.fillRect(i, 6, 3, 3);
      ctx.fillRect(i, 69, 3, 3);
    }
  } else {
    ctx.fillStyle = '#8b7a58';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#4c412d';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 62, 62);
    ctx.strokeRect(65, 65, 62, 62);
    ctx.fillStyle = '#605239';
    for (let i = 8; i < 124; i += 10) {
      ctx.fillRect(i, 6, 3, 3);
      ctx.fillRect(6, i, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let _marineTexCache = null;

function getMarinePBRResources() {
  if (_marineTexCache) return _marineTexCache;

  const sharedUniforms = {
    uSteelTex: { value: makeMarineFallbackTexture('steel') },
    uBrassTex: { value: makeMarineFallbackTexture('brass') },
    uSteelTexel: { value: 1.0 / 128.0 },
    uBrassTexel: { value: 1.0 / 128.0 },
    uMarineTime: { value: 0.0 },
    uMarineStorm: { value: 0.76 }
  };

  loadTextureQueued(MARINE_TEX_PATHS.steel, {
    srgb: true,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 4,
    onLoad: (tex) => {
      sharedUniforms.uSteelTex.value = tex;
      const w = tex.image && tex.image.width ? tex.image.width : 512;
      sharedUniforms.uSteelTexel.value = 1.0 / Math.max(w, 128);
    }
  });

  loadTextureQueued(MARINE_TEX_PATHS.brass, {
    srgb: true,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 4,
    onLoad: (tex) => {
      sharedUniforms.uBrassTex.value = tex;
      const w = tex.image && tex.image.width ? tex.image.width : 512;
      sharedUniforms.uBrassTexel.value = 1.0 / Math.max(w, 128);
    }
  });

  _marineTexCache = sharedUniforms;
  return sharedUniforms;
}

/**
 * Enriches a MeshPhysicalMaterial with object-space triplanar Nano Banana riveted steel/brass plating,
 * GLSL Sobel micro-normals, weathered metal/rust roughness separation & animated salt-spray clearcoat streaks.
 */
function attachMarineSteelPBRShader(material, {
  mode = 0, // 0=hull, 1=rescueOrange, 2=titaniumAlloy, 3=darkMetal, 4=containerBody, 5=containerFrame
  useBrass = false,
  plateScale = 0.42,
  bumpScale = 1.15,
  cacheKey
}) {
  const res = getMarinePBRResources();

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPlateTex = useBrass ? res.uBrassTex : res.uSteelTex;
    shader.uniforms.uPlateTexel = useBrass ? res.uBrassTexel : res.uSteelTexel;
    shader.uniforms.uMarineTime = res.uMarineTime;
    shader.uniforms.uMarineStorm = res.uMarineStorm;
    shader.uniforms.uPlateScale = { value: plateScale };
    shader.uniforms.uBumpScale = { value: bumpScale };
    shader.uniforms.uMarineMode = { value: mode };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vMarineLocalPos;
        varying vec3 vMarineLocalNormal;
        varying vec3 vMarineAxisX;
        varying vec3 vMarineAxisY;
        varying vec3 vMarineAxisZ;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vMarineLocalPos = position;
        vMarineLocalNormal = normalize(objectNormal);
        vMarineAxisX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
        vMarineAxisY = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
        vMarineAxisZ = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D uPlateTex;
        uniform float uPlateTexel;
        uniform float uMarineTime;
        uniform float uMarineStorm;
        uniform float uPlateScale;
        uniform float uBumpScale;
        uniform float uMarineMode;

        varying vec3 vMarineLocalPos;
        varying vec3 vMarineLocalNormal;
        varying vec3 vMarineAxisX;
        varying vec3 vMarineAxisY;
        varying vec3 vMarineAxisZ;

        vec3 mpObjToView(vec3 v) {
          return vMarineAxisX * v.x + vMarineAxisY * v.y + vMarineAxisZ * v.z;
        }

        float mpLuma(vec3 c) {
          return dot(c, vec3(0.299, 0.587, 0.114));
        }

        float mpHash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.12);
          return fract(p.x * p.y);
        }

        float mpNoise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mpHash21(i), mpHash21(i + vec2(1.0, 0.0)), u.x),
            mix(mpHash21(i + vec2(0.0, 1.0)), mpHash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        // 3x3 Sobel luminance gradient on a single triplanar projection
        vec2 mpSobelGrad(vec2 uv, float ts) {
          float tl = mpLuma(texture2D(uPlateTex, uv + vec2(-ts,  ts)).rgb);
          float tc = mpLuma(texture2D(uPlateTex, uv + vec2(0.0,  ts)).rgb);
          float tr = mpLuma(texture2D(uPlateTex, uv + vec2( ts,  ts)).rgb);
          float ml = mpLuma(texture2D(uPlateTex, uv + vec2(-ts, 0.0)).rgb);
          float mr = mpLuma(texture2D(uPlateTex, uv + vec2( ts, 0.0)).rgb);
          float bl = mpLuma(texture2D(uPlateTex, uv + vec2(-ts, -ts)).rgb);
          float bc = mpLuma(texture2D(uPlateTex, uv + vec2(0.0, -ts)).rgb);
          float br = mpLuma(texture2D(uPlateTex, uv + vec2( ts, -ts)).rgb);
          float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
          float gy = (tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br);
          return vec2(gx, gy);
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 mpTriW = pow(abs(normalize(vMarineLocalNormal)), vec3(4.0));
        mpTriW /= max(mpTriW.x + mpTriW.y + mpTriW.z, 1e-5);

        vec2 mpUvX = vMarineLocalPos.zy * uPlateScale;
        vec2 mpUvY = vMarineLocalPos.xz * uPlateScale;
        vec2 mpUvZ = vMarineLocalPos.xy * uPlateScale;

        vec3 mpTex =
          texture2D(uPlateTex, mpUvX).rgb * mpTriW.x +
          texture2D(uPlateTex, mpUvY).rgb * mpTriW.y +
          texture2D(uPlateTex, mpUvZ).rgb * mpTriW.z;

        float mpLum = mpLuma(mpTex);
        // Rust / oxidized corrosion detector on rusted_steel.jpg
        float mpRustMask = smoothstep(0.045, 0.19, mpTex.r - mpTex.b);
        float mpSeamDark = 1.0 - smoothstep(0.08, 0.26, mpLum);

        // Animated salt-spray wet clearcoat rivulet streaks streaming down/aft along marine surfaces!
        float mpFlowDir = (uMarineMode < 3.5) ? 1.0 : 0.0; // craft streams aft+down; containers stream vertically down
        vec2 mpStreakUv = vec2(
          (vMarineLocalPos.z * 0.9 + vMarineLocalPos.x * 1.1) * 2.6,
          vMarineLocalPos.y * 0.85 + uMarineTime * (0.42 + uMarineStorm * 0.55) - vMarineLocalPos.z * 0.35 * mpFlowDir
        );
        float mpRiv1 = mpNoise2(mpStreakUv * vec2(2.4, 0.55));
        float mpRiv2 = mpNoise2(mpStreakUv * vec2(5.2, 1.15) + vec2(4.1, 7.3));
        float mpWetStreak = smoothstep(0.42, 0.82, mpRiv1 * 0.65 + mpRiv2 * 0.35) * (0.62 + 0.38 * uMarineStorm);
        // Subtle waterline splash saturation & salt crust near lower hull / container sides
        float mpWaterline = 1.0 - smoothstep(-0.35, 0.45, vMarineLocalPos.y);
        float mpSaltEdge = smoothstep(0.55, 0.88, mpRiv2) * mpWaterline * (1.0 - mpWetStreak) * 0.38;

        if (uMarineMode < 0.5) {
          // Mode 0: SAR-12 Deep-V Armored Charcoal-Navy Steel Hull & Bridge Roof
          float plateTone = clamp(0.62 + mpLum * 1.18, 0.32, 1.38);
          vec3 steelHull = diffuseColor.rgb * plateTone;
          vec3 waterRust = vec3(0.24, 0.10, 0.05) * (0.75 + 0.5 * mpLum);
          float hullWear = mpRustMask * (0.22 + 0.42 * mpWaterline);
          diffuseColor.rgb = mix(steelHull, waterRust, hullWear);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.52, 0.58), mpSaltEdge * 0.45);
          diffuseColor.rgb *= mix(1.0, 0.80, mpWetStreak * 0.45);
        } else if (uMarineMode < 1.5) {
          // Mode 1: SAR-12 High-Visibility Coast Guard Rescue Orange Sponsons & Cabin
          float plateTone = clamp(0.72 + mpLum * 0.85, 0.48, 1.24);
          vec3 chippedPaint = vec3(0.18, 0.12, 0.09);
          float chipMask = mpRustMask * 0.32 + mpSeamDark * 0.24;
          diffuseColor.rgb = mix(diffuseColor.rgb * plateTone, chippedPaint, clamp(chipMask, 0.0, 0.42));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.68, 0.72), mpSaltEdge * 0.28);
          diffuseColor.rgb *= mix(1.0, 0.86, mpWetStreak * 0.35);
        } else if (uMarineMode < 2.5) {
          // Mode 2: Brushed & Riveted Titanium-Bronze Hydrofoil Wings, Waterjet Nacelles & Roll Cage
          float hammered = clamp(0.66 + mpLum * 0.92, 0.42, 1.28);
          vec3 alloyTint = mix(vec3(mpLum), mpTex, 0.26); // subtle marine bronze sheen on brushed titanium
          diffuseColor.rgb = diffuseColor.rgb * mix(vec3(hammered), alloyTint * 1.65, 0.45);
          diffuseColor.rgb *= mix(1.0, 0.88, mpWetStreak * 0.32);
        } else if (uMarineMode < 3.5) {
          // Mode 3: Gunmetal Riveted Marine Struts, Turrets & Cockpit Frame
          float plateTone = clamp(0.64 + mpLum * 1.05, 0.38, 1.32);
          diffuseColor.rgb *= plateTone;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.11, 0.06), mpRustMask * 0.28);
          diffuseColor.rgb *= mix(1.0, 0.84, mpWetStreak * 0.38);
        } else if (uMarineMode < 4.5) {
          // Mode 4: Corrugated Steel Drifting Shipping Containers (Weathered Enamel + Exposed Rust Patches!)
          float plateTone = clamp(0.58 + mpLum * 1.22, 0.34, 1.35);
          vec3 cargoEnamel = diffuseColor.rgb * plateTone;
          vec3 rustPatch = mix(vec3(0.28, 0.10, 0.04), mpTex * vec3(1.18, 0.86, 0.72), 0.55);
          float rustWeight = clamp(mpRustMask * 0.95 + mpWaterline * 0.22 * mpRiv1, 0.0, 0.84);
          diffuseColor.rgb = mix(cargoEnamel, rustPatch, rustWeight);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.60, 0.64), mpSaltEdge * 0.55);
          diffuseColor.rgb *= mix(1.0, 0.76, mpWetStreak * 0.48);
        } else {
          // Mode 5: Heavy Riveted Maritime Corner Castings & Container End-Frames
          float plateTone = clamp(0.55 + mpLum * 1.15, 0.30, 1.30);
          vec3 weatheredBronzeIron = mix(diffuseColor.rgb * plateTone, mpTex * 0.42, 0.45);
          diffuseColor.rgb = weatheredBronzeIron * mix(1.0, 0.80, mpWetStreak * 0.40);
        }
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        {
          // Weathered metal roughness: corroded rust & salt crust stay rough; drenched salt-spray streaks gleam!
          float rustRough = (uMarineMode > 3.5 && uMarineMode < 4.5) ? 0.86 : 0.68;
          float baseR = mix(roughnessFactor, rustRough, clamp(mpRustMask * 0.85 + mpSaltEdge * 0.65, 0.0, 0.92));
          baseR += mpSeamDark * 0.16;
          // Streaming wet salt-spray drops roughness crisply along water rivulets
          roughnessFactor = clamp(mix(baseR, max(0.08, roughnessFactor * 0.52), mpWetStreak * 0.72), 0.06, 0.96);
        }
        `
      )
      .replace(
        '#include <metalnessmap_fragment>',
        /* glsl */ `
        #include <metalnessmap_fragment>
        {
          // Oxidized rust patches lose metallic sheen while riveted steel plates stay physically metallic
          float rustDeMetal = (uMarineMode > 3.5 && uMarineMode < 4.5) ? 0.88 : 0.55;
          metalnessFactor = clamp(mix(metalnessFactor, 0.07, clamp(mpRustMask * rustDeMetal + mpSaltEdge * 0.5, 0.0, 0.92)), 0.04, 0.96);
        }
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        {
          // Object-space triplanar 3x3 Sobel micro-normals (rivets, plate welds & peeling rust relief!)
          vec3 objBump = vec3(0.0);
          float ts = uPlateTexel;
          if (mpTriW.x > 0.05) {
            vec2 g = mpSobelGrad(mpUvX, ts);
            objBump += vec3(0.0, -g.y, -g.x) * mpTriW.x;
          }
          if (mpTriW.y > 0.05) {
            vec2 g = mpSobelGrad(mpUvY, ts);
            objBump += vec3(-g.x, 0.0, -g.y) * mpTriW.y;
          }
          if (mpTriW.z > 0.05) {
            vec2 g = mpSobelGrad(mpUvZ, ts);
            objBump += vec3(-g.x, -g.y, 0.0) * mpTriW.z;
          }
          // Project bump strictly tangent to local geometric normal -> transform to view space cleanly
          vec3 locN = normalize(vMarineLocalNormal);
          objBump -= locN * dot(objBump, locN);
          float rustBoost = 1.0 + mpRustMask * 0.55;
          vec3 viewBump = mpObjToView(objBump * uBumpScale * rustBoost);
          normal = normalize(normal + viewBump);
        }
        `
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        /* glsl */ `
        #include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
        {
          // Subtle streaming salt-spray water-rivulet perturbation on wet clearcoat reflection layer!
          float r0 = mpNoise2(mpStreakUv * vec2(3.8, 0.85));
          float rx = mpNoise2((mpStreakUv + vec2(0.08, 0.0)) * vec2(3.8, 0.85));
          float ry = mpNoise2((mpStreakUv + vec2(0.0, 0.08)) * vec2(3.8, 0.85));
          vec3 coatRipple = mpObjToView(vec3((r0 - rx) * 0.26, (r0 - ry) * 0.14, (r0 - rx) * 0.18));
          clearcoatNormal = normalize(clearcoatNormal + coatRipple * mpWetStreak);
        }
        #endif
        `
      )
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
        {
          // Salt-spray wet clearcoat streaks gleam razor-sharp; dry rust patches suppress clearcoat
          float wetBoost = clamp(mpWetStreak * 0.85 + mpWaterline * 0.35, 0.0, 1.0);
          float dryRust = clamp(mpRustMask * (uMarineMode > 3.5 ? 0.72 : 0.38), 0.0, 0.85);
          material.clearcoat = clamp(mix(material.clearcoat * (1.0 - dryRust), 1.0, wetBoost), 0.12, 1.0);
          material.clearcoatRoughness = clamp(mix(material.clearcoatRoughness + dryRust * 0.24, 0.055, wetBoost), 0.0525, 0.48);
        }
        #endif
        `
      );
  };
  material.customProgramCacheKey = () => cacheKey;
}

/**
 * Builds a closed lofted wave-piercing deep-V marine hull geometry from parametric cross-sections.
 * Local coordinates: -Z = bow (forward), +Z = stern (aft), +Y = up.
 */
function buildDeepVHullGeometry() {
  // Parametric hull stations from sharp axe-bow (-5.6m) to wide planing transom (+4.6m)
  const stations = [
    { z: -5.60, halfBeam: 0.04, keelY: -0.10, chineY: 0.35, deckY: 1.05, chineW: 0.02 },
    { z: -4.90, halfBeam: 0.44, keelY: -0.34, chineY: 0.16, deckY: 0.98, chineW: 0.24 },
    { z: -3.90, halfBeam: 0.96, keelY: -0.52, chineY: 0.04, deckY: 0.92, chineW: 0.66 },
    { z: -2.60, halfBeam: 1.42, keelY: -0.60, chineY: -0.02, deckY: 0.86, chineW: 1.12 },
    { z: -1.10, halfBeam: 1.66, keelY: -0.62, chineY: -0.05, deckY: 0.80, chineW: 1.42 },
    { z:  0.60, halfBeam: 1.72, keelY: -0.60, chineY: -0.06, deckY: 0.74, chineW: 1.50 },
    { z:  2.40, halfBeam: 1.68, keelY: -0.54, chineY: -0.05, deckY: 0.68, chineW: 1.48 },
    { z:  3.80, halfBeam: 1.58, keelY: -0.46, chineY: -0.02, deckY: 0.64, chineW: 1.40 },
    { z:  4.65, halfBeam: 1.46, keelY: -0.38, chineY: 0.02, deckY: 0.60, chineW: 1.30 }
  ];

  // Cross-section ring: 9 points around perimeter (port deck -> port gunwale -> port chine -> keel -> stbd chine -> stbd gunwale -> stbd deck -> center deck -> loop)
  const ringPts = (s) => [
    [0, s.deckY + 0.06, s.z],                         // 0: centerline crown deck
    [-s.halfBeam * 0.92, s.deckY, s.z],               // 1: port deck edge
    [-s.halfBeam, s.deckY - 0.14, s.z],               // 2: port flared gunwale
    [-s.chineW, s.chineY, s.z],                       // 3: port hard chine
    [0, s.keelY, s.z],                                // 4: deep-V keel
    [s.chineW, s.chineY, s.z],                        // 5: starboard hard chine
    [s.halfBeam, s.deckY - 0.14, s.z],                // 6: starboard flared gunwale
    [s.halfBeam * 0.92, s.deckY, s.z],                // 7: starboard deck edge
    [0, s.deckY + 0.06, s.z]                          // 8: close loop at centerline
  ];

  const cols = 9;
  const rows = stations.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < rows; r++) {
    const pts = ringPts(stations[r]);
    const v = r / (rows - 1);
    for (let c = 0; c < cols; c++) {
      positions.push(pts[c][0], pts[c][1], pts[c][2]);
      uvs.push(c / (cols - 1), v);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = (r + 1) * cols + c;
      const d = (r + 1) * cols + (c + 1);
      const e = r * cols + (c + 1);
      indices.push(a, e, b);
      indices.push(e, d, b);
    }
  }

  // Cap stern transom cleanly
  const sternBase = (rows - 1) * cols;
  const sternCenterIdx = positions.length / 3;
  const last = stations[rows - 1];
  positions.push(0, (last.deckY + last.keelY) * 0.5, last.z);
  uvs.push(0.5, 1.0);
  for (let c = 0; c < cols - 1; c++) {
    indices.push(sternCenterIdx, sternBase + c, sternBase + c + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds chamfered airfoil hydrofoil blade geometry via ExtrudeGeometry.
 */
function buildAirfoilGeometry(chord, thickness, span) {
  const shape = new THREE.Shape();
  shape.moveTo(-chord * 0.5, 0);
  shape.quadraticCurveTo(-chord * 0.25, thickness * 0.65, chord * 0.5, 0);
  shape.quadraticCurveTo(-chord * 0.25, -thickness * 0.42, -chord * 0.5, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 10
  });
  // Center along Z then rotate so chord runs along Z and span along X
  geo.translate(0, 0, -span * 0.5);
  geo.rotateY(Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted LatheGeometry waterjet turbine housing nacelle.
 */
function buildWaterjetNacelleGeometry() {
  const pts = [
    new THREE.Vector2(0.01, -0.75),
    new THREE.Vector2(0.32, -0.68),
    new THREE.Vector2(0.38, -0.25),
    new THREE.Vector2(0.35, 0.22),
    new THREE.Vector2(0.24, 0.65),
    new THREE.Vector2(0.20, 0.85),
    new THREE.Vector2(0.15, 0.85),
    new THREE.Vector2(0.14, 0.48)
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.rotateX(Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates the procedural zero-Blender SAR-12 Storm Hydrofoil craft.
 */
export function createHydrofoil() {
  const root = new THREE.Group();
  root.name = 'sar12-hydrofoil';

  // --- Shared Wet Marine Clearcoat PBR Materials (Nano Banana Riveted Steel + Sobel Micro-Normals + Salt-Spray Streaks) ---
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2531,
    metalness: 0.56,
    roughness: 0.20,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.50
  });
  attachMarineSteelPBRShader(hullMat, {
    mode: 0,
    useBrass: false,
    plateScale: 0.46,
    bumpScale: 1.42,
    cacheKey: 'beaufort-hull-steel-sobel-v1'
  });

  const rescueOrangeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe84218,
    metalness: 0.24,
    roughness: 0.20,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.38
  });
  attachMarineSteelPBRShader(rescueOrangeMat, {
    mode: 1,
    useBrass: false,
    plateScale: 0.52,
    bumpScale: 1.12,
    cacheKey: 'beaufort-orange-steel-sobel-v1'
  });

  const whiteChevronMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf0f5,
    metalness: 0.12,
    roughness: 0.20,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25
  });

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x90a3b5,
    metalness: 0.86,
    roughness: 0.22,
    clearcoat: 0.62,
    clearcoatRoughness: 0.10,
    envMapIntensity: 1.65
  });
  attachMarineSteelPBRShader(titaniumMat, {
    mode: 2,
    useBrass: true,
    plateScale: 0.56,
    bumpScale: 0.95,
    cacheKey: 'beaufort-titanium-riveted-sobel-v1'
  });

  const darkMetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x242c37,
    metalness: 0.72,
    roughness: 0.28,
    clearcoat: 0.68,
    clearcoatRoughness: 0.13,
    envMapIntensity: 1.35
  });
  attachMarineSteelPBRShader(darkMetalMat, {
    mode: 3,
    useBrass: false,
    plateScale: 0.58,
    bumpScale: 1.05,
    cacheKey: 'beaufort-darkmetal-steel-sobel-v1'
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x07131e,
    metalness: 0.15,
    roughness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.35
  });

  // 1. Procedural Fallback Exterior (shown instantaneously on frame 0 until hydrofoil_trimaran.glb decodes)
  const fallbackExterior = new THREE.Group();
  fallbackExterior.name = 'sar12-procedural-fallback';
  root.add(fallbackExterior);

  // Deep-V Lofted Hull
  const hullMesh = new THREE.Mesh(buildDeepVHullGeometry(), hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  fallbackExterior.add(hullMesh);

  // 2. Beveled Side Rescue Sponsons / Fender Collars (ExtrudeGeometry)
  const sponsonShape = new THREE.Shape();
  sponsonShape.moveTo(-4.2, 0.20);
  sponsonShape.lineTo(4.4, 0.12);
  sponsonShape.lineTo(4.55, 0.44);
  sponsonShape.lineTo(-3.6, 0.62);
  sponsonShape.closePath();

  const sponsonGeo = new THREE.ExtrudeGeometry(sponsonShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2
  });
  sponsonGeo.translate(0, 0, -0.12);
  sponsonGeo.rotateY(-Math.PI * 0.5);
  // Port & Starboard beveled rescue orange rub-rails
  const portSponson = new THREE.Mesh(sponsonGeo, rescueOrangeMat);
  portSponson.position.set(-1.62, 0.22, 0.05);
  fallbackExterior.add(portSponson);

  const stbdSponson = new THREE.Mesh(sponsonGeo, rescueOrangeMat);
  stbdSponson.position.set(1.62, 0.22, 0.05);
  fallbackExterior.add(stbdSponson);

  // High-visibility white Coast Guard diagonal racing slash on forward flanks
  const stripeShape = new THREE.Shape();
  stripeShape.moveTo(0, 0);
  stripeShape.lineTo(0.42, 0);
  stripeShape.lineTo(0.82, 0.62);
  stripeShape.lineTo(0.40, 0.62);
  stripeShape.closePath();
  const stripeGeo = new THREE.ExtrudeGeometry(stripeShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1
  });
  stripeGeo.rotateY(Math.PI * 0.5);
  for (const side of [-1, 1]) {
    const s1 = new THREE.Mesh(stripeGeo, whiteChevronMat);
    s1.position.set(side * 1.48 - (side > 0 ? 0.04 : 0.02), 0.18, -2.05);
    s1.rotation.y = side * -0.15;
    fallbackExterior.add(s1);
  }

  // 3. Streamlined Armored SAR Bridge Superstructure (ExtrudeGeometry with bevel)
  const cabinProfile = new THREE.Shape();
  cabinProfile.moveTo(-2.35, 0.0);
  cabinProfile.lineTo(2.15, 0.0);
  cabinProfile.lineTo(2.40, 0.58);
  cabinProfile.lineTo(1.65, 1.38);
  cabinProfile.lineTo(-0.55, 1.44);
  cabinProfile.lineTo(-1.35, 1.02);
  cabinProfile.lineTo(-2.35, 0.42);
  cabinProfile.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(cabinProfile, {
    depth: 2.08,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    bevelSegments: 3
  });
  cabinGeo.translate(0, 0, -1.04);
  cabinGeo.rotateY(-Math.PI * 0.5);
  cabinGeo.computeVertexNormals();

  const cabinExterior = new THREE.Group();
  const cabinMesh = new THREE.Mesh(cabinGeo, rescueOrangeMat);
  cabinMesh.position.set(0, 0.72, 0.20);
  cabinMesh.castShadow = true;
  cabinExterior.add(cabinMesh);

  // Dark upper bridge roof cowl
  const roofProfile = new THREE.Shape();
  roofProfile.moveTo(-0.95, 0);
  roofProfile.lineTo(1.55, 0);
  roofProfile.lineTo(1.42, 0.22);
  roofProfile.lineTo(-0.78, 0.24);
  roofProfile.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofProfile, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2
  });
  roofGeo.translate(0, 0, -0.86);
  roofGeo.rotateY(-Math.PI * 0.5);
  const roofMesh = new THREE.Mesh(roofGeo, hullMat);
  roofMesh.position.set(0, 2.06, 0.35);
  cabinExterior.add(roofMesh);

  // Panoramic Tinted Windshield Visor (hidden cleanly when in Cockpit Cam so lens stays crisp)
  const visorProfile = new THREE.Shape();
  visorProfile.moveTo(-1.82, 0.34);
  visorProfile.lineTo(-0.52, 1.24);
  visorProfile.lineTo(1.25, 1.22);
  visorProfile.lineTo(1.48, 0.46);
  visorProfile.closePath();
  const visorGeo = new THREE.ExtrudeGeometry(visorProfile, {
    depth: 2.22,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2
  });
  visorGeo.translate(0, 0, -1.11);
  visorGeo.rotateY(-Math.PI * 0.5);
  const visorMesh = new THREE.Mesh(visorGeo, glassMat);
  visorMesh.position.set(0, 0.74, 0.22);
  cabinExterior.add(visorMesh);
  fallbackExterior.add(cabinExterior);

  // 4. Cockpit Interior Framing (visible ONLY in Cockpit Cam for immersive VIPER-11 framing!)
  const cockpitInterior = new THREE.Group();
  cockpitInterior.visible = false;

  // Curved A-pillar windshield frame struts (TubeGeometry)
  const pillarCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 1.12, -1.35),
    new THREE.Vector3(-0.84, 1.56, -0.82),
    new THREE.Vector3(-0.72, 1.98, -0.35)
  ]);
  const pillarCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.92, 1.12, -1.35),
    new THREE.Vector3(0.84, 1.56, -0.82),
    new THREE.Vector3(0.72, 1.98, -0.35)
  ]);
  const topBrowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 1.96, -0.38),
    new THREE.Vector3(0, 2.04, -0.52),
    new THREE.Vector3(0.78, 1.96, -0.38)
  ]);
  const dashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.96, 1.14, -1.28),
    new THREE.Vector3(0, 1.20, -1.42),
    new THREE.Vector3(0.96, 1.14, -1.28)
  ]);

  cockpitInterior.add(new THREE.Mesh(new THREE.TubeGeometry(pillarCurveL, 12, 0.055, 8, false), darkMetalMat));
  cockpitInterior.add(new THREE.Mesh(new THREE.TubeGeometry(pillarCurveR, 12, 0.055, 8, false), darkMetalMat));
  cockpitInterior.add(new THREE.Mesh(new THREE.TubeGeometry(topBrowCurve, 14, 0.06, 8, false), darkMetalMat));
  cockpitInterior.add(new THREE.Mesh(new THREE.TubeGeometry(dashCurve, 14, 0.085, 8, false), darkMetalMat));

  // Illuminated Cyan/Teal Marine Telemetry Dash Bar (diegetic glow)
  const dashGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.85, 1.65) });
  const dashBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.56, 4, 8), dashGlowMat);
  dashBar.rotation.z = Math.PI * 0.5;
  dashBar.position.set(0, 1.25, -1.32);
  cockpitInterior.add(dashBar);

  // Storm-Teal & Carbon Bow Prodder Nose visible through bottom of cockpit window
  const cockpitTealMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d9ca6,
    metalness: 0.25,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.55
  });
  const bowNoseVis = new THREE.Mesh(
    new THREE.ExtrudeGeometry(
      new THREE.Shape([
        new THREE.Vector2(-0.56, 0),
        new THREE.Vector2(0.56, 0),
        new THREE.Vector2(0.14, 3.2),
        new THREE.Vector2(-0.14, 3.2)
      ]),
      { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }
    ).rotateX(-Math.PI * 0.5),
    cockpitTealMat
  );
  bowNoseVis.position.set(0, 0.88, -1.85);
  cockpitInterior.add(bowNoseVis);
  root.add(cockpitInterior);

  // 5. Submerged Swept Hydrofoil Struts & Lifting Wings (procedural fallback)
  const foilGroup = new THREE.Group();
  const mainFoilWing = new THREE.Mesh(buildAirfoilGeometry(0.68, 0.14, 5.1), titaniumMat);
  mainFoilWing.position.set(0, -1.78, -0.45);
  foilGroup.add(mainFoilWing);

  // Turned-up foil winglets
  const wingletGeo = buildAirfoilGeometry(0.46, 0.09, 0.65);
  for (const side of [-1, 1]) {
    const wl = new THREE.Mesh(wingletGeo, rescueOrangeMat);
    wl.position.set(side * 2.55, -1.52, -0.42);
    wl.rotation.z = side * 1.18;
    foilGroup.add(wl);
  }

  // Twin vertical piercing foil struts connecting hull chine to main wing
  const strutGeo = buildAirfoilGeometry(0.54, 0.11, 1.72);
  strutGeo.rotateZ(Math.PI * 0.5);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(strutGeo, darkMetalMat);
    strut.position.set(side * 1.15, -1.02, -0.45);
    strut.rotation.z = side * -0.18;
    foilGroup.add(strut);
  }

  // Aft rudder strut + T-stabilizer hydrofoil
  const aftStrut = new THREE.Mesh(buildAirfoilGeometry(0.46, 0.10, 1.55).rotateZ(Math.PI * 0.5), darkMetalMat);
  aftStrut.position.set(0, -1.04, 4.15);
  foilGroup.add(aftStrut);

  const aftFoil = new THREE.Mesh(buildAirfoilGeometry(0.46, 0.10, 2.35), titaniumMat);
  aftFoil.position.set(0, -1.72, 4.22);
  foilGroup.add(aftFoil);
  fallbackExterior.add(foilGroup);

  // 6. Twin Waterjet Nacelles (LatheGeometry) + Glowing HDR Turbine Cores (fallback)
  const nacelleGeo = buildWaterjetNacelleGeometry();
  const jetCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.35, 1.35, 2.2) // HDR ramps sharply on Surge Boost
  });
  const jetCoreGeo = new THREE.RingGeometry(0.05, 0.17, 16);
  const jetCores = [];

  for (const side of [-1, 1]) {
    const nac = new THREE.Mesh(nacelleGeo, titaniumMat);
    nac.position.set(side * 0.68, 0.04, 4.62);
    fallbackExterior.add(nac);

    const core = new THREE.Mesh(jetCoreGeo, jetCoreMat);
    core.position.set(side * 0.68, 0.04, 5.48);
    fallbackExterior.add(core);
    jetCores.push(core);
  }

  // 7. Tubular SAR Rescue Roll-Cage, Radar Mast & Antennas (fallback)
  const cageCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.38, 0.72, 2.25),
    new THREE.Vector3(-1.25, 2.35, 1.85),
    new THREE.Vector3(-0.62, 2.72, 1.52),
    new THREE.Vector3(0.62, 2.72, 1.52),
    new THREE.Vector3(1.25, 2.35, 1.85),
    new THREE.Vector3(1.38, 0.72, 2.25)
  ]);
  const rollCage = new THREE.Mesh(new THREE.TubeGeometry(cageCurve, 28, 0.068, 10, false), titaniumMat);
  fallbackExterior.add(rollCage);

  for (const side of [-1, 1]) {
    const brace = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.74, 2.20, 0.45),
      new THREE.Vector3(side * 0.88, 2.58, 1.10),
      new THREE.Vector3(side * 0.72, 2.70, 1.52)
    ]);
    fallbackExterior.add(new THREE.Mesh(new THREE.TubeGeometry(brace, 12, 0.045, 8, false), titaniumMat));
  }

  // Spinning Open-Array X-Band Marine Radar Scanner (fallback)
  const radarGroup = new THREE.Group();
  radarGroup.position.set(0, 2.86, 1.50);
  const radarPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.24, 12), darkMetalMat);
  radarGroup.add(radarPedestal);
  const radarBar = new THREE.Mesh(buildAirfoilGeometry(0.16, 0.09, 1.48), whiteChevronMat);
  radarBar.position.y = 0.15;
  radarGroup.add(radarBar);
  fallbackExterior.add(radarGroup);

  for (const side of [-1, 1]) {
    const antCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.92, 2.46, 1.72),
      new THREE.Vector3(side * 0.96, 3.35, 1.85),
      new THREE.Vector3(side * 1.02, 4.15, 2.12)
    ]);
    fallbackExterior.add(new THREE.Mesh(new THREE.TubeGeometry(antCurve, 10, 0.016, 6, false), darkMetalMat));
  }

  // 8. Emissive HDR Navigation Strobes & Volumetric Searchlight Beams
  const strobeGeo = new THREE.SphereGeometry(0.085, 10, 10);
  const portLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.22, 0.16) });
  const stbdLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 2.5, 0.72) });
  const mastStrobeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.85, 0.85) });

  const portStrobe = new THREE.Mesh(strobeGeo, portLightMat);
  portStrobe.position.set(-1.32, 2.14, 0.92);
  fallbackExterior.add(portStrobe);

  const stbdStrobe = new THREE.Mesh(strobeGeo, stbdLightMat);
  stbdStrobe.position.set(1.32, 2.14, 0.92);
  fallbackExterior.add(stbdStrobe);

  const mastStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), mastStrobeMat);
  mastStrobe.position.set(0, 3.16, 1.50);
  fallbackExterior.add(mastStrobe);

  // Searchlight Turret Pods + Soft Volumetric Additive Light Cones
  const searchlightMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uIntensity: { value: 0.72 },
      uColor: { value: new THREE.Color(0.76, 0.90, 1.0) }
    },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      out vec3 vNormalV;
      out vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      uniform vec3 uColor;
      in vec2 vUv;
      in vec3 vNormalV;
      in vec3 vViewDir;
      out vec4 fragColor;
      void main() {
        // vUv.y = 1 near lamp apex, 0 at far cone end
        float axialFade = pow(vUv.y, 1.75) * (1.0 - smoothstep(0.90, 1.0, vUv.y));
        float edgeSoft = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.6);
        float alpha = axialFade * edgeSoft * 0.15 * uIntensity;
        fragColor = vec4(uColor * (0.92 + uIntensity * 0.28), alpha);
      }
    `
  });

  const coneGeo = new THREE.CylinderGeometry(0.14, 5.4, 58, 20, 1, true);
  coneGeo.translate(0, -29, 0);
  coneGeo.rotateX(Math.PI * 0.5); // Apex at origin, opens along -Z

  const searchCones = new THREE.Group();
  const lampLensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.8, 3.2) });
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.34, 12).rotateX(Math.PI * 0.5), darkMetalMat);
    pod.position.set(side * 0.58, 2.34, -0.32);
    fallbackExterior.add(pod);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), lampLensMat);
    lens.position.set(side * 0.58, 2.34, -0.50);
    lens.rotation.y = Math.PI;
    fallbackExterior.add(lens);

    const cone = new THREE.Mesh(coneGeo, searchlightMat);
    cone.position.set(side * 0.58, 2.34, -0.50);
    cone.rotation.x = -0.09; // Tilted gently down onto oncoming swells
    searchCones.add(cone);
  }
  root.add(searchCones);

  // ---------------------------------------------------------------------------
  // 9. Museum-Grade Blender 4.5 Hydrofoil Trimaran Hero Vessel (.glb, 6.2K tris, -Z forward)
  //    Replaces procedural SAR-12 hull/foils/cabin seamlessly upon load while keeping
  //    waterline, foil clearance, nav strobes, searchlights, boost glow & cockpit cam 1:1!
  // ---------------------------------------------------------------------------
  const glbExterior = new THREE.Group();
  glbExterior.name = 'hydrofoil-trimaran-glb';
  glbExterior.visible = false;
  root.add(glbExterior);

  // Navigation strobes, masthead rescue beacon & boost hydro-thruster accents aligned to trimaran geometry
  const trimPortStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), portLightMat);
  trimPortStrobe.position.set(-3.04, 0.25, -0.95);
  glbExterior.add(trimPortStrobe);

  const trimStbdStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), stbdLightMat);
  trimStbdStrobe.position.set(3.04, 0.25, -0.95);
  glbExterior.add(trimStbdStrobe);

  const trimMastStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), mastStrobeMat);
  trimMastStrobe.position.set(0.08, 10.02, -0.45);
  glbExterior.add(trimMastStrobe);

  // Twin crossbeam forward LED searchlight lenses matching the volumetric cones (NO floating stern dots!)
  for (const side of [-1, 1]) {
    const tLens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), lampLensMat);
    tLens.position.set(side * 0.82, 0.56, -1.78);
    tLens.rotation.y = Math.PI;
    glbExterior.add(tLens);
  }

  // Dynamic Warm 2700K Cabin Lantern + Upper Sail Wash + Red Distress-Flare Bounce PointLights (@BeyondTheBoxCN)
  const trimCabinLight = new THREE.PointLight(0xffa442, 4.2, 16.0, 1.5);
  trimCabinLight.position.set(0, 1.45, 0.25);
  root.add(trimCabinLight);

  // Secondary warm amber mast/sail spill illuminating the lower wet carbon crossbeam & wing-sail curve
  const trimSailGlowLight = new THREE.PointLight(0xff8e36, 3.4, 15.0, 1.6);
  trimSailGlowLight.position.set(0.35, 3.65, -0.35);
  root.add(trimSailGlowLight);

  // Dynamic red distress-flare bounce light illuminating wet carbon hull, wing-sail & bow crests!
  const flareBounceLight = new THREE.PointLight(0xff3824, 5.2, 26.0, 1.45);
  flareBounceLight.position.set(2.4, 3.2, -3.6);
  root.add(flareBounceLight);

  // Practical masthead strobe bounce casting sharp periodic crimson/amber pulse across the upper wing-sail
  const mastBounceLight = new THREE.PointLight(0xff4a2a, 2.2, 16.0, 1.6);
  mastBounceLight.position.set(0.15, 9.6, -0.45);
  root.add(mastBounceLight);

  let glbLoaded = false;
  let isCockpitMode = false;
  let activeGlbModel = null;

  const gltfLoader = new GLTFLoader();

  function applyHydrofoilMaterials(model, isV3 = false) {
    model.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;

      const upgradeMat = (srcMat) => {
        const name = (srcMat?.name || '').toLowerCase();
        // Preserve Blender 4.5 craft-v3 embedded WebP PBR maps + COLOR_0 BVH vertex AO!
        const baseMaps = isV3 ? {
          map: srcMat?.map || null,
          normalMap: srcMat?.normalMap || null,
          roughnessMap: srcMat?.roughnessMap || null,
          metalnessMap: srcMat?.metalnessMap || null,
          vertexColors: Boolean(child.geometry?.attributes?.color),
        } : {};

        if (name.includes('rescue') || name.includes('orange')) {
          return new THREE.MeshPhysicalMaterial({
            name: srcMat.name,
            ...baseMaps,
            color: baseMaps.map ? 0xffffff : 0xe8481c,
            metalness: 0.16,
            roughness: 0.22,
            clearcoat: 1.0,
            clearcoatRoughness: 0.045,
            envMapIntensity: 1.75
          });
        }
        if (name.includes('hull_accent_teal') || name.includes('teal') || name.includes('accent')) {
          return new THREE.MeshPhysicalMaterial({
            name: srcMat.name,
            ...baseMaps,
            color: baseMaps.map ? 0xffffff : 0x16cbb8,
            metalness: 0.28,
            roughness: 0.16,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            emissive: new THREE.Color(0x043438),
            emissiveIntensity: 0.28,
            envMapIntensity: 1.85
          });
        }
        if (name.includes('foil_carbon') || name.includes('foil')) {
          return new THREE.MeshPhysicalMaterial({
            name: srcMat.name,
            ...baseMaps,
            color: baseMaps.map ? 0xd8e2ec : 0x101720,
            metalness: 0.62,
            roughness: 0.18,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            envMapIntensity: 2.05
          });
        }
        if (name.includes('wing_sail') || name.includes('sail')) {
          return new THREE.MeshPhysicalMaterial({
            name: srcMat.name,
            ...baseMaps,
            color: baseMaps.map ? 0xffffff : 0xdbe6ee,
            metalness: 0.06,
            roughness: 0.30,
            sheen: 0.65,
            sheenRoughness: 0.35,
            sheenColor: new THREE.Color(0x88f2dc),
            clearcoat: 0.42,
            clearcoatRoughness: 0.14,
            envMapIntensity: 1.48
          });
        }
        if (name.includes('glass') || name.includes('canopy') || name.includes('viewport')) {
          return new THREE.MeshPhysicalMaterial({
            name: srcMat.name,
            color: 0x0c1e2c,
            metalness: 0.18,
            roughness: 0.04,
            clearcoat: 1.0,
            clearcoatRoughness: 0.02,
            transparent: true,
            opacity: 0.56,
            envMapIntensity: 2.5
          });
        }
        if (name.includes('helm_glow') || name.includes('cockpit_interior') || name.includes('console') || name.includes('glow')) {
          return new THREE.MeshStandardMaterial({
            name: srcMat.name,
            color: 0x1a2c38,
            emissive: new THREE.Color(0x3be8c4),
            emissiveIntensity: 2.1,
            roughness: 0.30,
            metalness: 0.25
          });
        }
        if (name.includes('cockpit_trim') || name.includes('trim')) {
          return new THREE.MeshPhysicalMaterial({
            name: srcMat.name,
            ...baseMaps,
            color: baseMaps.map ? 0xffffff : 0x263140,
            metalness: 0.72,
            roughness: 0.24,
            clearcoat: 0.72,
            clearcoatRoughness: 0.09,
            envMapIntensity: 1.75
          });
        }
        // Default: hull_carbon (wet rain-beaded racing carbon weave)
        const m = new THREE.MeshPhysicalMaterial({
          name: srcMat?.name || 'hull_carbon',
          ...baseMaps,
          color: baseMaps.map ? 0xdde6ee : 0x121a24,
          metalness: 0.42,
          roughness: 0.22,
          clearcoat: 1.0,
          clearcoatRoughness: 0.045,
          envMapIntensity: 1.95
        });
        if (!isV3) {
          attachMarineSteelPBRShader(m, { mode: 0, plateScale: 0.78, bumpScale: 0.52, cacheKey: 'b12_v2_hull' });
        }
        return m;
      };

      if (Array.isArray(child.material)) {
        child.material = child.material.map(upgradeMat);
      } else {
        child.material = upgradeMat(child.material);
      }
    });
  }

  function mountHeroGLB(url, isV3 = false) {
    return loadGLBQueued(gltfLoader, url)
      .then((gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const targetLen = 13.0;
        const rawLen = Math.max(size.z, 1.0);
        const scale = isV3 ? (targetLen / rawLen) : 0.80;
        model.scale.setScalar(scale);
        if (isV3) {
          // Align T-foil tips at y=-1.06m underwater while carbon hulls & arched crossbeams fly cleanly above swells!
          model.position.set(0, -1.06 - box.min.y * scale, 0.20);
        } else {
          model.position.set(0, -1.58, 0.35);
        }

        applyHydrofoilMaterials(model, isV3);

        if (activeGlbModel) {
          glbExterior.remove(activeGlbModel);
        }
        activeGlbModel = model;
        glbExterior.add(model);

        // Dynamic 3D Translucent Foil-Strut Spray Fans (Port/Stbd T-foils + Center Rudder cavitation sheets!)
        if (!glbExterior.userData.foilSprayFans) {
          const makeFanGeo = (len, height, flareX) => {
            const g = new THREE.PlaneGeometry(len, height, 10, 6);
            const p = g.attributes.position;
            for (let i = 0; i < p.count; i++) {
              const u = (p.getX(i) / len) + 0.5; // 0 = strut leading edge, 1 = trailing spray fan
              const v = (p.getY(i) / height) + 0.5; // 0 = waterline base, 1 = upper arched crest
              // Sweep aft (+Z) and flare gently outward as spray climbs off the foil strut
              const z = u * len;
              const y = v * height * (0.35 + 0.85 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.65));
              const x = flareX * (u * u * 0.95 + v * 0.38);
              p.setXYZ(i, x, y, z);
            }
            g.computeVertexNormals();
            return g;
          };
          const fanMat = new THREE.ShaderMaterial({
            glslVersion: THREE.GLSL3,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: {
              uTime: { value: 0 },
              uSpeed: { value: 1.0 },
              uSkyColor: { value: new THREE.Color(0.76, 0.88, 0.94) }
            },
            vertexShader: /* glsl */ `
              out vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: /* glsl */ `
              uniform float uTime;
              uniform float uSpeed;
              uniform vec3 uSkyColor;
              in vec2 vUv;
              out vec4 fragColor;
              float fHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.12); return fract(p.x * p.y); }
              float fNoise(vec2 p) {
                vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y);
              }
              void main() {
                // High-speed aft-streaming spray streaks erupting off slicing carbon T-foil struts!
                vec2 q = vec2(vUv.x * 4.2 - uTime * 7.8, vUv.y * 9.5 - uTime * 2.2);
                float n1 = fNoise(q);
                float n2 = fNoise(q * 2.4 + vec2(-uTime * 4.5, n1 * 1.2));
                float streaks = smoothstep(0.26, 0.78, n1 * 0.58 + n2 * 0.42);
                float envX = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.38, 0.98, vUv.x));
                float envY = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.45, 0.98, vUv.y));
                // Intense frothy base collar right at the slicing foil root
                float rootCore = (1.0 - smoothstep(0.0, 0.32, vUv.x)) * (1.0 - smoothstep(0.0, 0.48, vUv.y)) * 0.55;
                float alpha = clamp((envX * envY * streaks * 0.72 + rootCore * envX) * uSpeed, 0.0, 0.72);
                if (alpha < 0.015) discard;
                vec3 col = mix(vec3(0.74, 0.88, 0.92), vec3(0.96, 0.98, 1.0), clamp(streaks + rootCore, 0.0, 1.0)) * uSkyColor;
                fragColor = vec4(col, alpha);
              }
            `
          });
          const fanGroup = new THREE.Group();
          fanGroup.userData.skipWireframe = true;
          const portFan = new THREE.Mesh(makeFanGeo(4.8, 1.65, -0.78), fanMat);
          portFan.position.set(-3.18, -0.82, -0.45);
          portFan.userData.skipWireframe = true;
          const stbdFan = new THREE.Mesh(makeFanGeo(4.8, 1.65, 0.78), fanMat);
          stbdFan.position.set(3.18, -0.82, -0.45);
          stbdFan.userData.skipWireframe = true;
          const rudderFanL = new THREE.Mesh(makeFanGeo(4.2, 1.45, -0.42), fanMat);
          rudderFanL.position.set(0, -0.88, 4.35);
          rudderFanL.userData.skipWireframe = true;
          const rudderFanR = new THREE.Mesh(makeFanGeo(4.2, 1.45, 0.42), fanMat);
          rudderFanR.position.set(0, -0.88, 4.35);
          rudderFanR.userData.skipWireframe = true;
          fanGroup.add(portFan, stbdFan, rudderFanL, rudderFanR);
          glbExterior.add(fanGroup);
          glbExterior.userData.foilSprayFans = { group: fanGroup, mat: fanMat };
        }

        glbLoaded = true;
        fallbackExterior.visible = false;
        glbExterior.visible = !isCockpitMode;

        searchCones.children.forEach((cone, idx) => {
          const side = idx === 0 ? -1 : 1;
          cone.position.set(side * 0.82, 0.56, -1.78);
        });
      })
      .catch(() => {
        if (isV3) mountHeroGLB('./assets/wave3-v2/models/hydrofoil_trimaran.glb', false);
      });
  }

  mountHeroGLB('./assets/craft-v3/beaufort_hydrofoil_v3.glb', true);

  function setCockpitMode(isCockpit) {
    isCockpitMode = Boolean(isCockpit);
    if (glbLoaded) {
      glbExterior.visible = !isCockpitMode;
      fallbackExterior.visible = false;
    } else {
      cabinExterior.visible = !isCockpitMode;
      fallbackExterior.visible = true;
    }
    cockpitInterior.visible = isCockpitMode;
    // Slightly dim additive searchlight cones inside cockpit so vision stays crisp
    searchlightMat.uniforms.uIntensity.value = isCockpitMode ? 0.42 : 0.78;
  }

  function updateVisuals(dt, time, boostFactor, stormIntensity, inWater = true, speedNorm = 0.8) {
    // Animate salt-spray clearcoat rivulets across SAR-12 hull & drifting containers
    const res = getMarinePBRResources();
    res.uMarineTime.value = time;
    res.uMarineStorm.value = stormIntensity;

    // Animate 3D foil-strut spray curtains cleanly when T-foils slice the swells
    const fans = glbExterior.userData.foilSprayFans;
    if (fans) {
      fans.mat.uniforms.uTime.value = time;
      const targetSpd = inWater ? THREE.MathUtils.clamp(speedNorm + boostFactor * 0.35, 0.25, 1.15) : 0.0;
      fans.mat.uniforms.uSpeed.value += (targetSpd - fans.mat.uniforms.uSpeed.value) * Math.min(1, dt * 8.0);
      fans.group.visible = fans.mat.uniforms.uSpeed.value > 0.04;
    }

    // Spin open-array marine radar scanner
    radarGroup.rotation.y += dt * 3.8;

    // Coast-Guard double-flash rescue mast strobe + real upper-sail bounce light
    const strobeCycle = time % 1.4;
    const pulse = (strobeCycle < 0.09 || (strobeCycle > 0.22 && strobeCycle < 0.31)) ? 1.0 : 0.14;
    mastStrobeMat.color.setRGB(2.0 * pulse, 1.55 * pulse, 0.72 * pulse);
    mastBounceLight.intensity = 0.65 + pulse * 5.8;

    // Warm 2700K cabin lantern subtle shipboard electrical warmth flicker
    const cabinFlicker = 0.92 + 0.08 * Math.sin(time * 7.3) * Math.cos(time * 3.9);
    trimCabinLight.intensity = (3.8 + stormIntensity * 1.8) * cabinFlicker;
    trimSailGlowLight.intensity = (2.8 + stormIntensity * 1.4) * cabinFlicker;

    // Waterjet turbine glow intensifies crisply during Surge Boost without over-blooming
    const glow = 0.65 + boostFactor * 1.55;
    jetCoreMat.color.setRGB(
      THREE.MathUtils.lerp(0.22, 0.95, boostFactor) * glow,
      THREE.MathUtils.lerp(0.95, 1.45, boostFactor) * glow,
      THREE.MathUtils.lerp(1.65, 2.25, boostFactor) * glow
    );

    // Searchlight cone brightness strengthens in darker storms
    const baseBeam = cockpitInterior.visible ? 0.38 : 0.75;
    searchlightMat.uniforms.uIntensity.value = baseBeam * (0.65 + stormIntensity * 0.65);
  }

  const _localFlareDir = new THREE.Vector3();
  const _invBoatQuat = new THREE.Quaternion();
  function updateFlareBounce(worldFlarePos, distToFlare, time, stormIntensity = 0.8) {
    if (!worldFlarePos) return;
    _localFlareDir.subVectors(worldFlarePos, root.position);
    _invBoatQuat.copy(root.quaternion).invert();
    _localFlareDir.applyQuaternion(_invBoatQuat);
    const len = Math.max(0.01, _localFlareDir.length());
    _localFlareDir.divideScalar(len);
    // Position the dynamic red distress-flare bounce light on the flare-facing side of the trimaran
    flareBounceLight.position.set(
      THREE.MathUtils.clamp(_localFlareDir.x * 5.2, -5.0, 5.0),
      2.6 + THREE.MathUtils.clamp(_localFlareDir.y * 3.8, -0.5, 4.5),
      THREE.MathUtils.clamp(_localFlareDir.z * 5.6, -5.8, 3.8)
    );
    const flicker = 0.78 + 0.22 * Math.sin(time * 21.0) * Math.cos(time * 11.3);
    // Strong proximity surge when closing in on the flare + ambient red storm-flare sky-bounce on wet carbon
    const prox = Math.max(0.28, 1.0 - THREE.MathUtils.smoothstep(distToFlare, 18, 290));
    flareBounceLight.intensity = (4.2 + prox * 14.5) * (0.75 + stormIntensity * 0.35) * flicker;
  }

  return {
    root,
    setCockpitMode,
    updateVisuals,
    updateFlareBounce,
    swapHeroGLB: (url) => mountHeroGLB(url, true)
  };
}

/**
 * GPU-Instanced Feathered Sea-Spray Curtain, Fine Wind-Whipped Droplets & Translucent Mist System.
 * Replaces solid round puffs with multi-octave fBM wispy spindrift lace & sparkling sunlit spray beads!
 */
export function createSpraySystem(maxParticles = 680) {
  const geo = new THREE.PlaneGeometry(1.0, 1.0);
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(0.84, 0.94, 0.96) },
      uSunColor: { value: new THREE.Color(1.0, 0.82, 0.58) },
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      out float vCamFade;
      out float vSeed;
      out float vHeight;

      void main() {
        vUv = uv;
        vec3 instWorldPos = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float scX = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
        float scY = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));

        vec4 mvCenter = viewMatrix * vec4(instWorldPos, 1.0);
        float camDist = -mvCenter.z;
        vCamFade = smoothstep(3.2, 8.5, camDist) * (1.0 - smoothstep(55.0, 170.0, camDist));
        vSeed = fract(sin(dot(vec2(float(gl_InstanceID), 17.31), vec2(12.9898, 78.233))) * 43758.5453);
        vHeight = clamp(instWorldPos.y * 0.25 + 0.35, 0.0, 1.0);

        float ang = vSeed * 6.28318;
        float ca = cos(ang);
        float sa = sin(ang);
        vec2 rotPos = vec2(position.x * ca - position.y * sa, position.x * sa + position.y * ca);

        mvCenter.xy += vec2(rotPos.x * scX, rotPos.y * scY);
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uSunColor;
      uniform float uTime;
      in vec2 vUv;
      in float vCamFade;
      in float vSeed;
      in float vHeight;
      out vec4 fragColor;

      float spHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.53);
        return fract(p.x * p.y);
      }

      float spNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(spHash(i), spHash(i + vec2(1.0, 0.0)), u.x),
          mix(spHash(i + vec2(0.0, 1.0)), spHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Anisotropic wind-sheared spindrift plume & foil cavitation mist (ZERO round polka-dot clusters!)
        vec2 p = vUv * 2.0 - 1.0;
        vec2 ep = vec2(p.x * 0.78, p.y * 1.28);
        float r2 = dot(ep, ep);
        if (r2 > 0.98) discard;

        vec2 q = vec2(p.x * 1.85, p.y * 3.85) + vec2(vSeed * 19.7 + uTime * 0.45, vSeed * 31.3 - uTime * 0.18);
        float n1 = spNoise(q);
        float n2 = spNoise(q * 2.25 + vec2(n1 * 1.35, -n1 * 0.85));
        float n3 = spNoise(q * 4.80 - vec2(uTime * 0.42, n2 * 1.40));
        float wisp = smoothstep(0.28, 0.86, n1 * 0.48 + n2 * 0.36 + n3 * 0.16);

        float softMask = pow(max(0.0, 1.0 - r2), 2.45);
        float alpha = clamp(softMask * wisp * 0.21 * vCamFade, 0.0, 0.38);
        if (alpha < 0.006) discard;

        // Cold silver-white sea mist with subtle backlit sunlit rim
        vec3 mistTint = mix(uColor * vec3(0.84, 0.94, 0.98), uSunColor * 0.88 + uColor * 0.58, clamp(vHeight * 0.52, 0.0, 1.0));
        fragColor = vec4(clamp(mistTint, vec3(0.0), vec3(2.2)), alpha);
      }
    `
  });

  const mesh = new THREE.InstancedMesh(geo, mat, maxParticles);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const px = new Float32Array(maxParticles);
  const py = new Float32Array(maxParticles);
  const pz = new Float32Array(maxParticles);
  const vx = new Float32Array(maxParticles);
  const vy = new Float32Array(maxParticles);
  const vz = new Float32Array(maxParticles);
  const age = new Float32Array(maxParticles);
  const life = new Float32Array(maxParticles);
  const baseScale = new Float32Array(maxParticles);

  age.fill(999);
  life.fill(1);

  const dummy = new THREE.Object3D();
  dummy.scale.set(0, 0, 0);
  dummy.updateMatrix();
  for (let i = 0; i < maxParticles; i++) {
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  let cursor = 0;

  function spawn(x, y, z, svx, svy, svz, maxLife, scale) {
    const i = cursor;
    cursor = (cursor + 1) % maxParticles;
    px[i] = x;
    py[i] = y;
    pz[i] = z;
    vx[i] = svx;
    vy[i] = svy;
    vz[i] = svz;
    age[i] = 0;
    life[i] = maxLife;
    baseScale[i] = scale;
  }

  function emitRoosterTail(sternPos, forward, right, speedNorm, boost) {
    const count = boost > 0.2 ? 5 : 3;
    for (let k = 0; k < count; k++) {
      const side = (k % 2 === 0 ? -1.15 : 1.15) + (Math.random() - 0.5) * 0.55;
      const sx = sternPos.x + right.x * side;
      const sy = sternPos.y - 0.15 + (Math.random() - 0.3) * 0.25;
      const sz = sternPos.z + right.z * side;
      const eject = 6.5 + speedNorm * 11.5 + boost * 12.0;
      spawn(
        sx, sy, sz,
        -forward.x * eject + right.x * side * 1.4 + (Math.random() - 0.5) * 2.8,
        1.6 + Math.random() * 2.8 + boost * 2.2,
        -forward.z * eject + right.z * side * 1.4 + (Math.random() - 0.5) * 2.8,
        0.44 + Math.random() * 0.42,
        0.55 + Math.random() * 0.72 + boost * 0.45
      );
    }
  }

  function emitBowSpray(bowPos, forward, right, speedNorm, intensity) {
    const count = Math.min(6, Math.ceil(1 + intensity * 3));
    for (let k = 0; k < count; k++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const spread = 1.45 + Math.random() * 0.85;
      spawn(
        bowPos.x + right.x * side * spread,
        bowPos.y + 0.08,
        bowPos.z + right.z * side * spread,
        right.x * side * (4.8 + speedNorm * 6.8) + forward.x * (speedNorm * 3.0) + (Math.random() - 0.5) * 2.4,
        2.5 + Math.random() * 4.4 * intensity,
        right.z * side * (4.8 + speedNorm * 6.8) + forward.z * (speedNorm * 3.0) + (Math.random() - 0.5) * 2.4,
        0.48 + Math.random() * 0.48,
        0.65 + Math.random() * 0.92
      );
    }
  }

  function emitLandingBurst(centerPos, impactStrength) {
    const count = Math.min(54, Math.floor(20 + impactStrength * 28));
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2 + Math.random() * 0.35;
      const spd = (5.0 + Math.random() * 11.5) * (0.65 + impactStrength * 0.65);
      spawn(
        centerPos.x + Math.cos(ang) * (1.2 + Math.random() * 1.8),
        centerPos.y + 0.25,
        centerPos.z + Math.sin(ang) * (1.2 + Math.random() * 1.8),
        Math.cos(ang) * spd,
        4.2 + Math.random() * 7.8 * impactStrength,
        Math.sin(ang) * spd,
        0.62 + Math.random() * 0.66,
        0.95 + Math.random() * 1.25
      );
    }
  }

  function update(dt, skyState) {
    const flash = skyState.lightningFlash ?? 0;
    const h = skyState.skyHorizon;
    const scCol = skyState.sunColor;
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uColor.value.setRGB(
      Math.min(1.6, 0.42 + h.r * 0.72 + flash * 1.0),
      Math.min(1.8, 0.52 + h.g * 0.78 + flash * 1.15),
      Math.min(2.0, 0.58 + h.b * 0.80 + flash * 1.32)
    );
    if (scCol) {
      mat.uniforms.uSunColor.value.setRGB(
        Math.min(2.0, 0.55 + scCol.r * 0.85 + flash * 0.9),
        Math.min(2.0, 0.55 + scCol.g * 0.82 + flash * 1.0),
        Math.min(2.0, 0.55 + scCol.b * 0.78 + flash * 1.2)
      );
    }

    const drag = Math.exp(-dt * 2.05);
    const windX = 8.2 * (skyState.stormIntensity ?? 0.7);
    const windZ = 5.0 * (skyState.stormIntensity ?? 0.7);

    for (let i = 0; i < maxParticles; i++) {
      if (age[i] >= life[i]) {
        dummy.position.set(0, -500, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      age[i] += dt;
      const t = age[i] / life[i];
      if (t >= 1.0) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      vx[i] = vx[i] * drag + windX * dt * 0.48;
      vz[i] = vz[i] * drag + windZ * dt * 0.48;
      vy[i] -= 14.5 * dt;

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;

      const env = Math.sin(t * Math.PI);
      const scW = baseScale[i] * (0.95 + t * 2.35) * env;
      const scH = baseScale[i] * (0.36 + t * 0.82) * env;
      dummy.position.set(px[i], py[i], pz[i]);
      dummy.scale.set(scW, scH, scW);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return {
    mesh,
    emitRoosterTail,
    emitBowSpray,
    emitLandingBurst,
    update,
    dispose
  };
}

/**
 * Sculpted Maritime Lattice Spar Beacon (Weathered Steel Float Drum + Striped Spar Mast +
 * 4-Legged Open Steel Lattice Tower + Octahedral Radar Reflector Crown + Pulsing Nautical Strobe).
 */
let _sharedBeaconMats = null;
function getBeaconMaterials() {
  if (_sharedBeaconMats) return _sharedBeaconMats;
  const steelDark = new THREE.MeshPhysicalMaterial({
    color: 0x1a222b,
    metalness: 0.74,
    roughness: 0.42,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.45
  });
  const hullRed = new THREE.MeshPhysicalMaterial({
    color: 0xb62a1c,
    metalness: 0.36,
    roughness: 0.36,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.55
  });
  const stripeWhite = new THREE.MeshPhysicalMaterial({
    color: 0xdce4ec,
    metalness: 0.18,
    roughness: 0.34,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.45
  });
  const hazardAmber = new THREE.MeshPhysicalMaterial({
    color: 0xd68918,
    metalness: 0.34,
    roughness: 0.38,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.5
  });
  const radarAlum = new THREE.MeshPhysicalMaterial({
    color: 0x9aa8b6,
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
    envMapIntensity: 1.85
  });
  const rubberFender = new THREE.MeshStandardMaterial({
    color: 0x14181e,
    roughness: 0.84,
    metalness: 0.08
  });
  const glassDome = new THREE.MeshPhysicalMaterial({
    color: 0xffe4cc,
    metalness: 0.05,
    roughness: 0.08,
    transparent: true,
    opacity: 0.48,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04
  });
  _sharedBeaconMats = { steelDark, hullRed, stripeWhite, hazardAmber, radarAlum, rubberFender, glassDome };
  return _sharedBeaconMats;
}

function buildMaritimeLatticeBeacon({ isRescue = false, seed = 0, addPointLight = false } = {}) {
  const mats = getBeaconMaterials();
  const group = new THREE.Group();
  const primaryMat = isRescue ? mats.hullRed : (seed % 2 === 0 ? mats.hullRed : mats.hazardAmber);
  const accentMat = mats.stripeWhite;

  // 1. Heavy steel cylindrical float drum with submerged ballast skirt & beveled top deck
  const drumPts = [
    new THREE.Vector2(0.01, -1.65),
    new THREE.Vector2(0.68, -1.45),
    new THREE.Vector2(0.95, -0.78),
    new THREE.Vector2(1.42, -0.32),
    new THREE.Vector2(1.48, 0.16),
    new THREE.Vector2(1.36, 0.48),
    new THREE.Vector2(1.16, 0.56),
    new THREE.Vector2(0.01, 0.58)
  ];
  const drumGeo = new THREE.LatheGeometry(drumPts, 16);
  const drumMesh = new THREE.Mesh(drumGeo, primaryMat);
  drumMesh.castShadow = true;
  drumMesh.receiveShadow = true;
  group.add(drumMesh);

  // Dark waterline antifouling collar & heavy black marine rubber fender ring
  const fender = new THREE.Mesh(
    new THREE.TorusGeometry(1.47, 0.14, 10, 20).rotateX(Math.PI * 0.5),
    mats.rubberFender
  );
  fender.position.y = 0.04;
  group.add(fender);

  // High-visibility painted stripe ring around upper float skirt
  const skirtBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.36, 1.44, 0.24, 16, 1, true),
    accentMat
  );
  skirtBand.position.y = 0.34;
  group.add(skirtBand);

  // 2. Open 4-Legged Tapered Steel Lattice Tower (3.4m tall, industrial cross-bracing)
  const towerH = isRescue ? 3.85 : 3.25;
  const baseR = 0.92;
  const topR = 0.34;
  const legGeo = new THREE.CylinderGeometry(0.042, 0.056, towerH * 1.04, 6);
  const strutMat = mats.steelDark;

  const legPositions = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) * 0.5 + Math.PI * 0.25;
    const x0 = Math.cos(a) * baseR;
    const z0 = Math.sin(a) * baseR;
    const x1 = Math.cos(a) * topR;
    const z1 = Math.sin(a) * topR;
    legPositions.push({ x0, z0, x1, z1 });

    const p0 = new THREE.Vector3(x0, 0.52, z0);
    const p1 = new THREE.Vector3(x1, 0.52 + towerH, z1);
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const leg = new THREE.Mesh(legGeo, i % 2 === 0 ? primaryMat : strutMat);
    leg.position.copy(mid);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    group.add(leg);
  }

  // Horizontal lattice rings + diagonal X cross-bracing across 3 tiers
  const tiers = [0.0, 0.34, 0.68, 1.0];
  const barGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.0, 5);
  const addBar = (aVec, bVec, mat) => {
    const d = new THREE.Vector3().subVectors(bVec, aVec);
    const len = d.length();
    if (len < 0.01) return;
    const m = new THREE.Mesh(barGeo, mat);
    m.position.addVectors(aVec, bVec).multiplyScalar(0.5);
    m.scale.set(1, len, 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    group.add(m);
  };

  for (let t = 0; t < tiers.length - 1; t++) {
    const fA = tiers[t];
    const fB = tiers[t + 1];
    const yA = 0.52 + fA * towerH;
    const yB = 0.52 + fB * towerH;
    for (let i = 0; i < 4; i++) {
      const l1 = legPositions[i];
      const l2 = legPositions[(i + 1) % 4];
      const vA1 = new THREE.Vector3(THREE.MathUtils.lerp(l1.x0, l1.x1, fA), yA, THREE.MathUtils.lerp(l1.z0, l1.z1, fA));
      const vA2 = new THREE.Vector3(THREE.MathUtils.lerp(l2.x0, l2.x1, fA), yA, THREE.MathUtils.lerp(l2.z0, l2.z1, fA));
      const vB1 = new THREE.Vector3(THREE.MathUtils.lerp(l1.x0, l1.x1, fB), yB, THREE.MathUtils.lerp(l1.z0, l1.z1, fB));
      const vB2 = new THREE.Vector3(THREE.MathUtils.lerp(l2.x0, l2.x1, fB), yB, THREE.MathUtils.lerp(l2.z0, l2.z1, fB));
      // Horizontal perimeter rail at tier top
      addBar(vB1, vB2, strutMat);
      // Alternating diagonal X brace
      addBar(vA1, vB2, strutMat);
      if (t < 2) addBar(vA2, vB1, strutMat);
    }
  }

  // 3. Striped Center Spar Mast rising through lattice core
  const stripeCount = 5;
  const segH = (towerH + 0.55) / stripeCount;
  for (let s = 0; s < stripeCount; s++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115 - s * 0.008, 0.125 - s * 0.008, segH + 0.01, 10),
      s % 2 === 0 ? primaryMat : accentMat
    );
    seg.position.y = 0.62 + (s + 0.5) * segH;
    group.add(seg);
  }

  // 4. Upper Service Platform Gallery & Safety Rail Ring
  const deckY = 0.52 + towerH;
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.44, 0.09, 12), mats.steelDark);
  platform.position.y = deckY;
  group.add(platform);

  const railRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.022, 6, 16).rotateX(Math.PI * 0.5),
    accentMat
  );
  railRing.position.y = deckY + 0.36;
  group.add(railRing);

  // 5. Octahedral Metallic Radar Reflector Crown (3 intersecting perpendicular aluminum plates)
  const radarY = deckY + 0.72;
  const radarPlateGeo = new THREE.PlaneGeometry(0.56, 0.56);
  const pXY = new THREE.Mesh(radarPlateGeo, mats.radarAlum);
  pXY.position.y = radarY;
  pXY.rotation.z = Math.PI * 0.25;
  const pZY = new THREE.Mesh(radarPlateGeo, mats.radarAlum);
  pZY.position.y = radarY;
  pZY.rotation.y = Math.PI * 0.5;
  pZY.rotation.x = Math.PI * 0.25;
  const pXZ = new THREE.Mesh(radarPlateGeo, mats.radarAlum);
  pXZ.position.y = radarY;
  pXZ.rotation.x = Math.PI * 0.5;
  pXZ.rotation.z = Math.PI * 0.25;
  group.add(pXY, pZY, pXZ);

  // 6. Nautical Fresnel Strobe Lantern Housing at Mast Apex
  const strobeY = deckY + 1.24;
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 12), mats.steelDark);
  lanternBase.position.y = strobeY - 0.11;
  group.add(lanternBase);

  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.12, 12), mats.steelDark);
  lanternCap.position.y = strobeY + 0.20;
  group.add(lanternCap);

  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 12), mats.glassDome);
  lanternGlass.position.y = strobeY + 0.04;
  group.add(lanternGlass);

  const isRedStrobe = isRescue || (seed % 2 === 0);
  const strobeMat = new THREE.MeshBasicMaterial({
    color: isRedStrobe ? new THREE.Color(4.5, 0.75, 0.35) : new THREE.Color(4.8, 2.6, 0.45)
  });
  const strobeCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), strobeMat);
  strobeCore.position.y = strobeY + 0.04;
  group.add(strobeCore);

  // Soft additive nautical strobe halo billboard
  const haloMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: isRedStrobe ? new THREE.Color(1.0, 0.22, 0.12) : new THREE.Color(1.0, 0.62, 0.14) },
      uPulse: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy * 2.15;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uPulse;
      in vec2 vUv;
      out vec4 fragColor;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 6.5) * 1.35 + exp(-r2 * 2.4) * 0.32;
        fragColor = vec4(uColor * g * uPulse, 1.0);
      }
    `
  });
  const strobeHalo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloMat);
  strobeHalo.position.y = strobeY + 0.04;
  strobeHalo.userData.skipWireframe = true;
  group.add(strobeHalo);

  let strobeLight = null;
  if (addPointLight) {
    strobeLight = new THREE.PointLight(isRedStrobe ? 0xff3b24 : 0xffaa2b, 5.0, 22.0, 1.6);
    strobeLight.position.y = strobeY + 0.12;
    group.add(strobeLight);
  }

  group.userData.isLifeRaft = true;
  group.userData.isBeacon = true;
  group.userData.strobeMat = strobeMat;
  group.userData.strobeHaloMat = haloMat;
  group.userData.strobeLight = strobeLight;
  group.userData.isRedStrobe = isRedStrobe;
  group.userData.strobePhase = seed * 1.17;
  return group;
}

/**
 * Procedural SOS Distress Rescue Lattice Spar Beacon + Parachute Magnesium Flare + Smoke + Winch-Lock Ring.
 */
export function createFlareBuoy() {
  const root = new THREE.Group();
  root.name = 'sos-flare-buoy';

  // Sculpted Coast Guard SAR Lattice Navigation Spar Beacon (replaces chunky red dome!)
  const sparBeacon = buildMaritimeLatticeBeacon({ isRescue: true, seed: 0, addPointLight: true });
  root.add(sparBeacon);

  // Photoreal Coast Guard Parachute Magnesium SOS Flare (ZERO arcade laser beam or dotted spiral!)
  const chuteRig = new THREE.Group();
  chuteRig.position.set(0, 26.0, 0);
  root.add(chuteRig);

  // Translucent billowing ripstop-nylon parachute canopy lit crimson from below by the flare
  const canopyGeo = new THREE.SphereGeometry(2.6, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffede4,
    emissive: new THREE.Color(0x9a1e18),
    emissiveIntensity: 0.72,
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.90
  });
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.y = 4.6;
  chuteRig.add(canopy);

  // 8 taut shroud lines suspending the burning magnesium canister
  const shroudVerts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    shroudVerts.push(Math.cos(a) * 2.45, 4.65, Math.sin(a) * 2.45, 0, 0.2, 0);
  }
  const shroudGeo = new THREE.BufferGeometry();
  shroudGeo.setAttribute('position', new THREE.Float32BufferAttribute(shroudVerts, 3));
  const shroudLines = new THREE.LineSegments(
    shroudGeo,
    new THREE.LineBasicMaterial({ color: 0xffe4dc, transparent: true, opacity: 0.52 })
  );
  chuteRig.add(shroudLines);

  // Blazing flickering white-hot crimson magnesium star core + soft halo sprite
  const flareCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(8.5, 2.2, 1.6)
  });
  const flareCore = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 14), flareCoreMat);
  flareCore.position.y = 0.0;
  chuteRig.add(flareCore);

  const flareGlowMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy * 11.5;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      in vec2 vUv;
      out vec4 fragColor;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float flick = 0.85 + 0.15 * sin(uTime * 27.0) * cos(uTime * 13.7);
        float core = exp(-r * r * 14.0) * 1.8 + exp(-r * r * 3.8) * 0.42;
        vec3 col = mix(vec3(1.6, 0.22, 0.18), vec3(2.8, 1.4, 1.2), exp(-r * r * 20.0));
        fragColor = vec4(col * core * flick, 1.0);
      }
    `
  });
  const flareHalo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flareGlowMat);
  flareHalo.userData.skipWireframe = true;
  chuteRig.add(flareHalo);

  // Subtle surface winch-lock ring (only visible when player approaches within 65m to rescue!)
  const ringMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uVis: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      out vec2 vLocal;
      void main() {
        vLocal = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uVis;
      in vec2 vLocal;
      out vec4 fragColor;
      void main() {
        if (uVis < 0.01) discard;
        float r = length(vLocal);
        float ang = (atan(vLocal.y, vLocal.x) + 3.14159265) / 6.2831853;
        float ringBand = smoothstep(16.2, 17.4, r) * (1.0 - smoothstep(17.9, 19.0, r));
        vec3 idleCol = vec3(1.6, 0.32, 0.24);
        vec3 lockCol = vec3(0.24, 2.4, 1.75);
        float lockedArc = step(ang, uProgress);
        vec3 col = mix(idleCol, lockCol, lockedArc * step(0.01, uProgress));
        fragColor = vec4(col, ringBand * 0.55 * uVis);
      }
    `
  });
  const ringGeo = new THREE.RingGeometry(15.5, 19.4, 64);
  ringGeo.rotateX(-Math.PI * 0.5);
  const winchRing = new THREE.Mesh(ringGeo, ringMat);
  winchRing.position.y = 0.55;
  winchRing.userData.skipWireframe = true;
  root.add(winchRing);

  // Billowing Pink-Crimson Internally-Lit Volumetric Flare Smoke Trail (68 soft fBM smoke puffs drifting downwind!)
  const sparkCount = 68;
  const smokeGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const smokeMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      out float vAge;
      out float vSeed;
      void main() {
        vUv = uv;
        vec3 instPos = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float sc = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
        vAge = clamp(length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2])) / max(sc, 0.01) - 1.0, 0.0, 1.0);
        vSeed = fract(sin(float(gl_InstanceID) * 91.73) * 43758.5453);
        vec4 mv = viewMatrix * vec4(instPos, 1.0);
        mv.xy += position.xy * sc;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      in vec2 vUv;
      in float vAge;
      in float vSeed;
      out vec4 fragColor;
      float flHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.12); return fract(p.x * p.y); }
      float flNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(flHash(i), flHash(i + vec2(1.0, 0.0)), f.x), mix(flHash(i + vec2(0.0, 1.0)), flHash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 > 0.98) discard;
        vec2 q = p * 2.2 + vec2(vSeed * 15.1 + uTime * 0.22, vSeed * 27.3 - uTime * 0.14);
        float n = flNoise(q) * 0.62 + flNoise(q * 2.3 + vec2(1.4, -0.9)) * 0.38;
        float cloud = smoothstep(0.24, 0.84, n) * pow(max(0.0, 1.0 - r2), 1.85);
        float fade = smoothstep(0.0, 0.07, vAge) * (1.0 - smoothstep(0.28, 0.88, vAge));
        float alpha = cloud * fade * 0.44;
        if (alpha < 0.008) discard;
        // Incandescent coral glow strictly near flare core -> soft translucent charcoal-slate storm smoke downwind (ZERO straight red laser line!)
        vec3 nearCol = vec3(1.85, 0.46, 0.40);
        vec3 farCol = vec3(0.30, 0.34, 0.40);
        vec3 col = mix(nearCol, farCol, smoothstep(0.0, 0.22, vAge));
        fragColor = vec4(col, alpha);
      }
    `
  });
  const sparks = new THREE.InstancedMesh(smokeGeo, smokeMat, sparkCount);
  sparks.frustumCulled = false;
  sparks.userData.skipWireframe = true;
  root.add(sparks);

  const sDummy = new THREE.Object3D();

  // Dynamic point light on buoy & flare illuminating nearby swells
  const pointLight = new THREE.PointLight(0xff4238, 22, 62, 1.6);
  pointLight.position.y = 8.0;
  root.add(pointLight);

  function update(time, winchProgress, stormIntensity, distToBoat = 200) {
    const flicker = 0.84 + 0.16 * Math.sin(time * 25.0) * Math.cos(time * 13.7);
    flareCoreMat.color.setRGB(8.2 * flicker, 2.2 * flicker, 1.6 * flicker);
    pointLight.intensity = 28 * flicker;
    flareGlowMat.uniforms.uTime.value = time;
    smokeMat.uniforms.uTime.value = time;

    // Pulse SAR spar beacon's nautical apex strobe cleanly (double-flash Coast Guard rhythm)
    if (sparBeacon.userData.strobeHaloMat) {
      const cyc = (time + 0.4) % 1.8;
      const p = (cyc < 0.12 || (cyc > 0.26 && cyc < 0.38)) ? 1.0 : 0.12;
      sparBeacon.userData.strobeHaloMat.uniforms.uPulse.value = p;
      sparBeacon.userData.strobeMat.color.setRGB(5.2 * p, 0.82 * p, 0.36 * p);
      if (sparBeacon.userData.strobeLight) {
        sparBeacon.userData.strobeLight.intensity = 1.2 + p * 8.5;
      }
    }

    // Gentle parachute pendulum sway & slow altitude drift cycle
    const chuteCycle = ((time * 0.032) % 1.0);
    const chuteY = 34.0 - chuteCycle * 14.0;
    const sway = Math.sin(time * 1.15) * 0.12;
    chuteRig.position.set(Math.sin(time * 0.7) * 1.8, chuteY, Math.cos(time * 0.55) * 1.2);
    chuteRig.rotation.z = sway;

    ringMat.uniforms.uTime.value = time;
    ringMat.uniforms.uProgress.value = winchProgress;
    ringMat.uniforms.uVis.value = THREE.MathUtils.clamp((68 - distToBoat) / 36, 0, 1);

    // Animate organically curling, rising storm smoke billowing downwind from flare (ZERO straight horizontal red line!)
    const windDrift = 9.5 + stormIntensity * 10.5;
    for (let i = 0; i < sparkCount; i++) {
      const phase = ((time * 0.22 + i / sparkCount) % 1.0);
      const curl = Math.pow(phase, 0.78);
      const sx = chuteRig.position.x + curl * windDrift * 0.76 + Math.sin(i * 1.9 + time * 1.1 + phase * 4.5) * (0.8 + phase * 5.8);
      const sy = chuteRig.position.y + Math.pow(phase, 0.72) * 14.5 + Math.cos(i * 2.3 + time * 0.85 + phase * 3.8) * (0.6 + phase * 3.6);
      const sz = chuteRig.position.z + curl * windDrift * 0.52 + Math.cos(i * 1.5 - time * 1.0 + phase * 4.0) * (0.8 + phase * 5.2);
      const sc = 2.6 + phase * 14.5;
      sDummy.position.set(sx, sy, sz);
      // Encode phase cleanly in scaleY ratio (sc * (1 + phase)) for fragment color/fade!
      sDummy.scale.set(sc, sc * (1.0 + phase), sc);
      sDummy.updateMatrix();
      sparks.setMatrixAt(i, sDummy.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  }

  return {
    root,
    update,
    getFlareIntensity: (time) => 1.8 + 0.35 * Math.sin(time * 21.0)
  };
}

/**
 * Procedural Corrugated Steel Drifting Shipping Container Hazard (Zero plain boxes!).
 * Extruded ribbed steel profile + corner castings + wet clearcoat marine enamel.
 */
let _sharedContainerGeo = null;
let _sharedCornerGeo = null;

function getContainerGeometries() {
  if (_sharedContainerGeo) return { body: _sharedContainerGeo, frame: _sharedCornerGeo };

  // Corrugated steel cross-section profile (width 2.6m, height 2.75m) with side ribs
  const w = 1.32;
  const h = 1.36;
  const shape = new THREE.Shape();
  shape.moveTo(-w, -h);
  shape.lineTo(w, -h);
  // Right corrugated wall ribs
  for (let i = 0; i < 6; i++) {
    const y0 = -h + (i / 6) * (2 * h);
    const y1 = y0 + (0.5 / 6) * (2 * h);
    shape.lineTo(w + 0.08, y0 + 0.06);
    shape.lineTo(w + 0.08, y1);
    shape.lineTo(w, y1 + 0.06);
  }
  shape.lineTo(w, h);
  // Top slight crowned roof ribs
  shape.lineTo(w * 0.5, h + 0.06);
  shape.lineTo(-w * 0.5, h + 0.06);
  shape.lineTo(-w, h);
  // Left corrugated wall ribs
  for (let i = 5; i >= 0; i--) {
    const y0 = -h + (i / 6) * (2 * h);
    const y1 = y0 + (0.5 / 6) * (2 * h);
    shape.lineTo(-w - 0.08, y1 + 0.06);
    shape.lineTo(-w - 0.08, y0 + 0.06);
    shape.lineTo(-w, y0);
  }
  shape.closePath();

  const body = new THREE.ExtrudeGeometry(shape, {
    depth: 8.6,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 2
  });
  body.translate(0, 0, -4.3);
  body.computeVertexNormals();

  // Heavy outer steel end-frame collars (chamfered)
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-1.46, -1.48);
  frameShape.lineTo(1.46, -1.48);
  frameShape.lineTo(1.46, 1.48);
  frameShape.lineTo(-1.46, 1.48);
  frameShape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-1.18, -1.20);
  hole.lineTo(-1.18, 1.20);
  hole.lineTo(1.18, 1.20);
  hole.lineTo(1.18, -1.20);
  hole.closePath();
  frameShape.holes.push(hole);

  const frame = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2
  });
  frame.translate(0, 0, -0.17);
  frame.computeVertexNormals();

  _sharedContainerGeo = body;
  _sharedCornerGeo = frame;
  return { body, frame };
}

const CONTAINER_PALETTE = [
  0x84261a, // Weathered maritime red-rust
  0x1d435b, // Storm slate cargo blue
  0x9a6d1d, // Industrial ochre yellow
  0x1d4f49, // Deep North-Sea teal
  0x4c2824  // Oxidized iron hull brown
];

let _sharedContainerPaintMats = null;
let _sharedContainerFrameMat = null;

function getContainerMaterials(colorIndex) {
  if (!_sharedContainerPaintMats) {
    _sharedContainerPaintMats = CONTAINER_PALETTE.map((hex, idx) => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: hex,
        metalness: 0.52,
        roughness: 0.34,
        clearcoat: 0.92,
        clearcoatRoughness: 0.11,
        envMapIntensity: 1.52
      });
      attachMarineSteelPBRShader(mat, {
        mode: 4,
        useBrass: false,
        plateScale: 0.38,
        bumpScale: 1.48,
        cacheKey: `beaufort-container-steel-sobel-v1-${idx}`
      });
      return mat;
    });

    _sharedContainerFrameMat = new THREE.MeshPhysicalMaterial({
      color: 0x2a313a,
      metalness: 0.78,
      roughness: 0.36,
      clearcoat: 0.74,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.45
    });
    attachMarineSteelPBRShader(_sharedContainerFrameMat, {
      mode: 5,
      useBrass: true,
      plateScale: 0.52,
      bumpScale: 1.18,
      cacheKey: 'beaufort-container-frame-rivet-v1'
    });
  }
  return {
    paintMat: _sharedContainerPaintMats[colorIndex % _sharedContainerPaintMats.length],
    frameMat: _sharedContainerFrameMat
  };
}

export function createShippingContainer(colorIndex = 0) {
  // Alternate 1-in-3 floating markers as sculpted maritime lattice spar beacons with radar reflector crowns & pulsing strobes!
  if (colorIndex % 3 === 0) {
    return buildMaritimeLatticeBeacon({ isRescue: false, seed: colorIndex, addPointLight: false });
  }

  const group = new THREE.Group();

  const { body, frame } = getContainerGeometries();
  const { paintMat, frameMat } = getContainerMaterials(colorIndex);

  const bodyMesh = new THREE.Mesh(body, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  const frontFrame = new THREE.Mesh(frame, frameMat);
  frontFrame.position.z = -4.25;
  group.add(frontFrame);

  const backFrame = new THREE.Mesh(frame, frameMat);
  backFrame.position.z = 4.25;
  group.add(backFrame);

  // Corrugated vertical steel side ribs + rear locking bars (reads crisply up close!)
  const ribGeo = new THREE.BoxGeometry(0.08, 2.38, 0.14);
  for (let rz = -3.6; rz <= 3.6; rz += 0.6) {
    for (const sx of [-1.40, 1.40]) {
      const rib = new THREE.Mesh(ribGeo, paintMat);
      rib.position.set(sx, 0, rz);
      group.add(rib);
    }
  }

  // Maritime amber hazard reflector strips on top corners
  const hazardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.75, 0.12) });
  const stripGeo = new THREE.PlaneGeometry(0.45, 0.14);
  for (const sz of [-4.48, 4.48]) {
    const strip = new THREE.Mesh(stripGeo, hazardMat);
    strip.position.set(0, 1.34, sz);
    if (sz < 0) strip.rotation.y = Math.PI;
    group.add(strip);
  }

  return group;
}
