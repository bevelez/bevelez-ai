// Tape No. 09: Harmonic Lock — Zero-Blender Hyper-Real Shader Overhaul Module
// 1. Hybrid SDF Crystalline/Brutalist Fractal Horizon + Volumetric Radial Warp Light Shafts (<= 40 steps)
// 2. Dynamic Procedural Synesthetic Prism PMREM IBL (THREE.PMREMGenerator)
// 3. Thin-Film Iridescent Glass/Chrome Fresnel Shaders (onBeforeCompile + Crystal Wing ShaderMaterial)
// 4. Merged Screen-Space Octet Detonation Shockwave + Chromatic Aberration ShaderPass

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function finiteOr(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

// ---------------------------------------------------------------------------
// 1. SHARED IRIDESCENCE UNIFORM STATE
// ---------------------------------------------------------------------------
export function createSharedShaderUniforms(THREE) {
  const ColorCls = THREE.Color;
  return {
    uIridescenceTime: { value: 0 },
    uBeatPulse: { value: 0 },
    uOverdrive: { value: 0 },
    uAreaPrimary: { value: new ColorCls(0x00f0ff) },
    uAreaSecondary: { value: new ColorCls(0x1d4ed8) },
    uAreaAccent: { value: new ColorCls(0x8ef9ff) },
  };
}

// ---------------------------------------------------------------------------
// 2. THIN-FILM IRIDESCENT CHROME / CRYSTAL GLASS (onBeforeCompile)
// ---------------------------------------------------------------------------
let thinFilmCacheSeq = 0;

export function applyThinFilmIridescence(material, sharedUniforms, options = {}) {
  if (!material || typeof material !== 'object') return material;
  const {
    strength = 1.15,
    fresnelPower = 2.6,
    filmThickness = 2.35,
    phaseOffset = 0.0,
    scanFreq = 10.0,
    scanAmp = 0.14,
    cacheKey = `hl-thinfilm-${++thinFilmCacheSeq}`,
  } = options;

  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uIridescenceTime = sharedUniforms.uIridescenceTime;
    shader.uniforms.uBeatPulse = sharedUniforms.uBeatPulse;
    shader.uniforms.uOverdrive = sharedUniforms.uOverdrive;
    shader.uniforms.uAreaPrimary = sharedUniforms.uAreaPrimary;
    shader.uniforms.uAreaSecondary = sharedUniforms.uAreaSecondary;
    shader.uniforms.uAreaAccent = sharedUniforms.uAreaAccent;
    shader.uniforms.uTfStrength = { value: strength };
    shader.uniforms.uTfPower = { value: fresnelPower };
    shader.uniforms.uTfThickness = { value: filmThickness };
    shader.uniforms.uTfPhase = { value: phaseOffset };
    shader.uniforms.uTfScanFreq = { value: scanFreq };
    shader.uniforms.uTfScanAmp = { value: scanAmp };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vHlLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHlLocalPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uIridescenceTime;
        uniform float uBeatPulse;
        uniform float uOverdrive;
        uniform vec3 uAreaPrimary;
        uniform vec3 uAreaSecondary;
        uniform vec3 uAreaAccent;
        uniform float uTfStrength;
        uniform float uTfPower;
        uniform float uTfThickness;
        uniform float uTfPhase;
        uniform float uTfScanFreq;
        uniform float uTfScanAmp;
        varying vec3 vHlLocalPos;

        vec3 hlThinFilmPalette(float t) {
          return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 hlV = normalize(vViewPosition);
          vec3 hlN = normalize(normal);
          float hlNdotV = clamp(abs(dot(hlN, hlV)), 0.0, 1.0);
          float hlFresnel = pow(1.0 - hlNdotV, uTfPower);
          float hlShift = uTfThickness * (1.0 - hlNdotV) + uTfPhase + uIridescenceTime * 0.22 + vHlLocalPos.z * 0.14;
          vec3 hlSpectrum = hlThinFilmPalette(hlShift);
          vec3 hlHarmonicTint = mix(uAreaPrimary, uAreaAccent, 0.45 + 0.35 * sin(uIridescenceTime * 1.8 + vHlLocalPos.y * 2.0));
          vec3 hlIrid = mix(hlSpectrum, hlHarmonicTint * (0.65 + 0.75 * hlSpectrum), 0.38);

          // Crisp harmonic micro-lattice edge sheen pulsing at 124 BPM
          float hlLattice = 0.5 + 0.5 * sin(vHlLocalPos.z * uTfScanFreq - uIridescenceTime * 5.2 + vHlLocalPos.x * 6.0);
          float hlRimBoost = (0.85 + 0.62 * uBeatPulse + 0.85 * uOverdrive) * (1.0 + uTfScanAmp * hlLattice);

          // Tight anisotropic brushed-titanium specular glint along bevels & ridges
          vec3 hlAnisoT = normalize(abs(hlN.y) < 0.92 ? cross(hlN, vec3(0.0, 1.0, 0.0)) : cross(hlN, vec3(1.0, 0.0, 0.0)));
          vec3 hlLightDir = normalize(vec3(0.35, 0.68, 0.64));
          vec3 hlHalf = normalize(hlLightDir + hlV);
          float hlTdotH = dot(hlAnisoT, hlHalf);
          float hlSinTH = sqrt(max(0.0, 1.0 - hlTdotH * hlTdotH));
          float hlNdotH = max(dot(hlN, hlHalf), 0.0);
          float hlAnisoSpec = pow(hlNdotH, 42.0) * pow(hlSinTH, 8.0) * smoothstep(0.0, 0.45, dot(hlN, hlLightDir));

          totalEmissiveRadiance += hlIrid * hlFresnel * uTfStrength * hlRimBoost * 0.72;
          totalEmissiveRadiance += mix(uAreaPrimary, hlSpectrum, 0.55) * hlAnisoSpec * (0.48 + 0.25 * uBeatPulse);
          // Subtle specular-chromatic edge gleam on grazing facets
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb + hlIrid * 0.36, hlFresnel * 0.52);
        }`
      );
  };
  material.needsUpdate = true;
  return material;
}

// ---------------------------------------------------------------------------
// 3. IRIDESCENT CRYSTAL ENERGY WING MATERIAL (Stage 3 Seraph & SERAPH-IX)
// ---------------------------------------------------------------------------
export function createIridescentWingMaterial({
  THREE,
  sharedUniforms,
  primaryHex = 0x7df9ff,
  secondaryHex = 0xffd166,
  opacity = 0.55,
}) {
  if (typeof THREE.ShaderMaterial !== 'function') {
    return new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide ?? 2,
      blending: THREE.AdditiveBlending ?? 2,
      depthWrite: false,
    });
  }

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uIridescenceTime,
      uBeatPulse: sharedUniforms.uBeatPulse,
      uOverdrive: sharedUniforms.uOverdrive,
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBeatPulse;
      uniform float uOverdrive;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uOpacity;

      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;

      vec3 prism(float t) {
        return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
      }

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewPos);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 1.9);

        float vein = smoothstep(0.68, 0.98, sin(vLocalPos.y * 12.0 - uTime * 8.5 + abs(vLocalPos.x) * 8.0));
        float tip = clamp(vLocalPos.y * 0.45 + 0.35, 0.0, 1.0);

        vec3 irid = prism(1.8 * (1.0 - ndotv) + uTime * 0.35 + tip * 0.6);
        vec3 baseCol = mix(uPrimary, uSecondary, tip * 0.65 + 0.35 * sin(uTime * 2.2));
        vec3 col = mix(baseCol, irid * 1.45, 0.42 + 0.42 * fresnel);
        col += vec3(1.0, 0.97, 0.92) * vein * (0.45 + 0.55 * uBeatPulse);
        col *= 0.85 + 0.75 * fresnel + 0.45 * uBeatPulse + 0.65 * uOverdrive;

        float alpha = clamp(uOpacity * (0.38 + 0.88 * fresnel + 0.32 * vein), 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide ?? 2,
    blending: THREE.AdditiveBlending ?? 2,
    depthWrite: false,
  });

  // Expose an opacity property shim so existing code (`craftSeraphWingMat.opacity = ...`) works seamlessly!
  Object.defineProperty(mat, 'opacity', {
    get() {
      return mat.uniforms.uOpacity.value;
    },
    set(v) {
      mat.uniforms.uOpacity.value = clamp(finiteOr(v, 0.5), 0, 1);
    },
    configurable: true,
  });

  return mat;
}

// ---------------------------------------------------------------------------
// 4. DYNAMIC PROCEDURAL SYNESTHETIC PRISM PMREM IBL
// ---------------------------------------------------------------------------
export function createSynestheticPmrem({ THREE, scene, renderer }) {
  const noop = {
    update() {},
    markDirty() {},
    dispose() {},
  };

  if (
    !renderer ||
    !renderer.capabilities ||
    typeof THREE.PMREMGenerator !== 'function' ||
    typeof THREE.ShaderMaterial !== 'function' ||
    typeof THREE.Scene !== 'function'
  ) {
    return noop;
  }

  let pmremGen = null;
  try {
    pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader?.();
  } catch (_) {
    return noop;
  }

  const envScene = new THREE.Scene();
  const envUniforms = {
    uPrimary: { value: new THREE.Color(0x00f0ff) },
    uSecondary: { value: new THREE.Color(0x1d4ed8) },
    uAccent: { value: new THREE.Color(0x8ef9ff) },
    uEnergy: { value: 1.0 },
    uPhase: { value: 0.0 },
  };

  const envMat = new THREE.ShaderMaterial({
    uniforms: envUniforms,
    side: THREE.BackSide ?? 1,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uAccent;
      uniform float uEnergy;
      uniform float uPhase;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float elev = d.y;
        float az = atan(d.z, d.x);

        // Deep synesthetic obsidian void base
        vec3 col = mix(uSecondary * 0.05, uPrimary * 0.04, 0.5 + 0.5 * elev);

        // Equatorial luminous architectural horizon band
        float horizonBand = exp(-abs(elev) * 14.0);
        col += mix(uPrimary, uAccent, 0.35) * horizonBand * (0.95 * uEnergy);

        // Razor-sharp studio neon-prism strip-light ribs for crisp obsidian-chrome reflections
        float ribWave = pow(max(0.0, cos(az * 6.0 + uPhase)), 48.0);
        float ribMask = smoothstep(-0.35, 0.85, elev) * (1.0 - smoothstep(0.82, 0.99, elev));
        col += mix(uPrimary, vec3(0.92, 0.98, 1.0), 0.45) * ribWave * ribMask * (2.3 * uEnergy);

        // Secondary diagonal prism softbox arcs (gives dark titanium wings crisp 3D sheen!)
        float diagArc = pow(max(0.0, cos(az * 3.0 - elev * 7.5 - uPhase * 0.6)), 46.0);
        col += mix(uSecondary, uAccent, 0.55) * diagArc * (1.9 * uEnergy);

        // Overhead zenith key ring + under-deck bounce strip
        float zenithKey = smoothstep(0.84, 0.98, elev);
        col += mix(uAccent, vec3(0.90, 0.96, 1.0), 0.5) * zenithKey * (1.15 * uEnergy);

        float floorStrip = smoothstep(-0.45, -0.82, elev) * (0.4 + 0.6 * pow(max(0.0, cos(az * 4.0)), 8.0));
        col += uSecondary * floorStrip * (0.65 * uEnergy);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const envSphere = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 18), envMat);
  envScene.add(envSphere);

  let currentRt = null;
  let lastBakeTime = -999;
  let dirty = true;
  let lastArea = -1;
  let lastOverdriveOn = false;

  function bakeNow(elapsed) {
    try {
      const nextRt = pmremGen.fromScene(envScene, 0.035);
      if (scene) {
        scene.environment = nextRt.texture;
      }
      if (currentRt && typeof currentRt.dispose === 'function') {
        currentRt.dispose();
      }
      currentRt = nextRt;
      lastBakeTime = elapsed;
      dirty = false;
    } catch (_) {
      dirty = false;
    }
  }

  bakeNow(0);

  return {
    markDirty() {
      dirty = true;
    },
    update({ areaIndex = 0, primaryHex, secondaryHex, accentHex, overdrive = 0, elapsed = 0 }) {
      const odOn = overdrive > 0.05;
      if (areaIndex !== lastArea || odOn !== lastOverdriveOn) {
        lastArea = areaIndex;
        lastOverdriveOn = odOn;
        dirty = true;
      }
      // Re-bake at most every 0.55s when dirty or transitioning so frame time stays locked 60fps
      if (dirty && elapsed - lastBakeTime >= 0.55) {
        envUniforms.uPrimary.value.setHex(primaryHex ?? 0x00f0ff);
        envUniforms.uSecondary.value.setHex(secondaryHex ?? 0x1d4ed8);
        envUniforms.uAccent.value.setHex(accentHex ?? 0x8ef9ff);
        envUniforms.uEnergy.value = 1.0 + clamp(overdrive, 0, 1) * 0.65;
        envUniforms.uPhase.value = areaIndex * 0.9;
        bakeNow(elapsed);
      }
    },
    dispose() {
      currentRt?.dispose?.();
      envSphere.geometry?.dispose?.();
      envMat.dispose?.();
      pmremGen?.dispose?.();
    },
  };
}

// ---------------------------------------------------------------------------
// 5. HYBRID SDF CRYSTALLINE / BRUTALIST FRACTAL HORIZON + VOLUMETRIC WARP SHAFTS
//    (<= 40 sphere-trace steps on THREE.BackSide shell, morphing across 4 Areas)
// ---------------------------------------------------------------------------
export function createSdfHorizonSystem({ THREE, scene }) {
  const noop = {
    mesh: null,
    update() {},
    dispose() {},
  };

  if (typeof THREE.ShaderMaterial !== 'function' || typeof THREE.SphereGeometry !== 'function') {
    return noop;
  }

  const uniforms = {
    uTime: { value: 0 },
    uCorridorDist: { value: 0 },
    uBeatPulse: { value: 0 },
    uOverdrive: { value: 0 },
    uAreaSurge: { value: 0 },
    uBossIntensity: { value: 0 },
    uAreaWeights: { value: new THREE.Vector4(1, 0, 0, 0) },
    uPrimary: { value: new THREE.Color(0x00f0ff) },
    uSecondary: { value: new THREE.Color(0x1d4ed8) },
    uAccent: { value: new THREE.Color(0x8ef9ff) },
    uFogColor: { value: new THREE.Color(0x030714) },
    uRight: { value: new THREE.Vector3(1, 0, 0) },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
    uForward: { value: new THREE.Vector3(0, 0, -1) },
    uLateralOffset: { value: new THREE.Vector2(0, 0) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide ?? 1,
    depthWrite: false,
    depthTest: true,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        // Sphere follows camera.position, so local position IS the exact world ray direction!
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform float uTime;
      uniform float uCorridorDist;
      uniform float uBeatPulse;
      uniform float uOverdrive;
      uniform float uAreaSurge;
      uniform float uBossIntensity;
      uniform vec4 uAreaWeights;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uAccent;
      uniform vec3 uFogColor;
      uniform vec3 uRight;
      uniform vec3 uUp;
      uniform vec3 uForward;
      uniform vec2 uLateralOffset;

      varying vec3 vWorldDir;

      mat2 rot2(float a) {
        float c = cos(a), s = sin(a);
        return mat2(c, -s, s, c);
      }

      float sdBox(vec3 p, vec3 b) {
        vec3 q = abs(p) - b;
        return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
      }

      float sdOctahedron(vec3 p, float s) {
        p = abs(p);
        return (p.x + p.y + p.z - s) * 0.57735027;
      }

      vec3 thinFilm(float t) {
        return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
      }

      // 4-Area Morphing Architectural Megastructure SDF
      // Keeps a guaranteed open flight bore around r < 22 so gameplay corridor stays razor-readable
      vec2 mapHorizon(vec3 p) {
        float w0 = uAreaWeights.x; // Phosphor Lattice (Brutalist Octagonal Monoliths)
        float w1 = uAreaWeights.y; // Fourier Cathedral (Gothic Harmonic Ribbed Arches)
        float w2 = uAreaWeights.z; // Subspace Conduit (Helical Hex + Gyroid Crystal)
        float w3 = uAreaWeights.w; // Singularity Core (Orbital Octahedral Shards)

        // Subtle helical twist in Area 2 & gravitational warp in Area 3
        float twistRate = w2 * 0.018 + w3 * 0.011;
        vec3 q = p;
        q.xy = rot2(q.z * twistRate) * q.xy;

        float r = length(q.xy);
        float ang = atan(q.y, q.x);

        // Longitudinal modular bay spacing (smoothly morphs per Area)
        float cellZ = mix(28.0, 22.0, w1 + w3 * 0.5);
        float zId = floor(q.z / cellZ);
        float zRep = mod(q.z, cellZ) - cellZ * 0.5;

        // Clear central spline bore (never blocks central sightline)
        float boreRadius = 24.5 + 2.2 * sin(q.z * 0.065) * (w1 + w2) - 1.5 * uBeatPulse;
        float dBore = boreRadius - r;

        float dArch = 1e5;
        float glowTag = 0.0;

        // --- AREA 0: PHOSPHOR LATTICE (Brutalist KIFS Octagonal Coffered Vault) ---
        if (w0 > 0.01) {
          vec3 p0 = vec3(q.xy, zRep);
          // 8-fold polar mirror fold
          float sector = 0.78539816; // pi / 4
          float a0 = mod(ang + sector * 0.5, sector) - sector * 0.5;
          vec3 pf = vec3(cos(a0) * r, abs(sin(a0) * r), abs(p0.z));
          // Colossal brutalist arch rib + stepped crystalline buttress
          float rib = sdBox(pf - vec3(33.0, 0.0, 0.0), vec3(7.5, 4.2, 2.8));
          // Stepped brutalist monolith monoliths between ribs
          vec3 pb = pf - vec3(44.0, 6.5, 8.0);
          pb.xy = rot2(0.32) * pb.xy;
          float coffer = sdBox(pb, vec3(9.0, 5.2, 5.5));
          float d0 = min(rib, coffer);
          dArch = min(dArch, d0 + (1.0 - w0) * 18.0);
          glowTag += w0 * smoothstep(2.6, 0.4, abs(zRep));
        }

        // --- AREA 1: FOURIER CATHEDRAL (Parametric Harmonic Vault + Spires) ---
        if (w1 > 0.01) {
          float harmR = 30.5 + 4.8 * cos(4.0 * ang) + 2.2 * cos(8.0 * ang + uTime * 0.5);
          float shell = abs(r - harmR) - 2.6;
          float archRib = max(shell, abs(zRep) - 2.1);
          // Flying cathedral buttress fins
          float sect6 = 1.04719755; // pi / 3
          float a1 = mod(ang + sect6 * 0.5, sect6) - sect6 * 0.5;
          vec3 pf1 = vec3(cos(a1) * r, abs(sin(a1) * r), zRep);
          float spire = sdOctahedron(pf1 - vec3(38.0, 3.0, 0.0), 9.5);
          float d1 = min(archRib, spire);
          dArch = min(dArch, d1 + (1.0 - w1) * 18.0);
          glowTag += w1 * smoothstep(2.4, 0.2, abs(abs(r - harmR) - 2.2));
        }

        // --- AREA 2: SUBSPACE CONDUIT (Hexagonal Baffles + Analytic Gyroid Crystal) ---
        if (w2 > 0.01) {
          float sectHex = 1.04719755;
          float a2 = mod(ang + sectHex * 0.5, sectHex) - sectHex * 0.5;
          vec3 pf2 = vec3(cos(a2) * r, abs(sin(a2) * r), zRep);
          float hexBaffle = sdBox(pf2 - vec3(31.5, 0.0, 0.0), vec3(6.2, 7.5, 1.8));
          // Pure analytic trigonometric gyroid crystal shell (zero noise textures!)
          vec3 gp = q * 0.135;
          float gyr = abs(dot(sin(gp), cos(gp.zxy))) / 0.135 - 1.35;
          float outerTube = abs(r - 36.0) - 5.5;
          float gyroidWall = max(outerTube, gyr);
          float d2 = min(hexBaffle, gyroidWall);
          dArch = min(dArch, d2 + (1.0 - w2) * 18.0);
          glowTag += w2 * smoothstep(1.9, 0.15, abs(gyr));
        }

        // --- AREA 3: SINGULARITY CORE (Orbiting Crystalline Octahedra + Fractal Rings) ---
        if (w3 > 0.01) {
          float sect8 = 0.78539816;
          float spin = uTime * 0.22 * (mod(zId, 2.0) * 2.0 - 1.0);
          float a3 = mod(ang + spin + sect8 * 0.5, sect8) - sect8 * 0.5;
          vec3 pf3 = vec3(cos(a3) * r, sin(a3) * r, zRep);
          vec3 shardP = pf3 - vec3(33.5 + 3.5 * sin(zId * 1.7), 0.0, 0.0);
          shardP.xz = rot2(0.55 + uTime * 0.25) * shardP.xz;
          float shard = sdOctahedron(shardP, 8.6);
          float ring = max(abs(r - 39.0) - 1.4, abs(zRep) - 1.2);
          float d3 = min(shard, ring);
          dArch = min(dArch, d3 + (1.0 - w3) * 18.0);
          glowTag += w3 * smoothstep(2.0, 0.2, abs(ring));
        }

        // Carve clean open flight bore through all SDF architecture
        float dFinal = max(dArch, dBore);
        return vec2(dFinal, clamp(glowTag, 0.0, 1.0));
      }

      // Fast 4-tap tetrahedron normal (invoked ONLY on ray hit)
      vec3 calcNormal(vec3 p) {
        const vec2 e = vec2(0.12, -0.12);
        return normalize(
          e.xyy * mapHorizon(p + e.xyy).x +
          e.yyx * mapHorizon(p + e.yyx).x +
          e.yxy * mapHorizon(p + e.yxy).x +
          e.xxx * mapHorizon(p + e.xxx).x
        );
      }

      void main() {
        vec3 rdWorld = normalize(vWorldDir);
        // Project world ray into live corridor-aligned basis (+Z = corridor forward)
        vec3 rd = normalize(vec3(
          dot(rdWorld, uRight),
          dot(rdWorld, uUp),
          dot(rdWorld, uForward)
        ));

        vec3 ro = vec3(uLateralOffset.x * 0.28, uLateralOffset.y * 0.28, uCorridorDist * 0.72);

        // --- 1. Deep Obsidian-Cosmic Horizon Base + Crisp Volumetric Radial Warp Light Shafts ---
        float fwdAlign = clamp(rd.z, 0.0, 1.0);
        float polarAng = atan(rd.y, rd.x);
        float radialSin = length(rd.xy);

        vec3 bg = uFogColor * (0.36 + 0.34 * pow(fwdAlign, 2.2));

        // Crisp angular crepuscular warp beams streaming from the vanishing point (keep center sightline dark!)
        float shaft1 = pow(0.5 + 0.5 * sin(polarAng * 8.0 + uTime * 0.42 + uAreaWeights.z * 3.0), 10.0);
        float shaft2 = pow(0.5 + 0.5 * sin(polarAng * 14.0 - uTime * 0.68 + 1.4), 14.0);
        float shaft3 = pow(0.5 + 0.5 * cos(polarAng * 5.0 + uTime * 0.25), 8.0);
        float warpFlow = 0.62 + 0.38 * sin(radialSin * 32.0 - uCorridorDist * 0.24 - uTime * 5.4);

        // Donut radial mask keeps central reticle/boss zone crisp & dark while flaring volumetric shafts outward!
        float coneMask = pow(fwdAlign, 2.4) * smoothstep(0.085, 0.30, radialSin) * smoothstep(0.92, 0.22, radialSin);
        float beatBoost = 0.65 + 0.55 * uBeatPulse + 0.72 * uOverdrive + 0.48 * uAreaSurge;

        vec3 shaftCol =
          uPrimary * (shaft1 * 0.38 + shaft3 * 0.18) +
          uAccent * (shaft2 * 0.28) +
          uSecondary * (shaft3 * 0.24);
        bg += shaftCol * coneMask * warpFlow * (0.24 * beatBoost);

        // Subtle distant horizon vanishing-point glow + crisp Einstein ring (strictly below whiteout bloom!)
        float coreHalo = pow(fwdAlign, 22.0);
        float einsteinRing = exp(-pow((radialSin - (0.14 + 0.015 * uBeatPulse)) / 0.014, 2.0)) * fwdAlign;
        vec3 coreTint = mix(uPrimary, vec3(1.0, 0.26, 0.48), uAreaWeights.w * 0.78 + uBossIntensity * 0.45);
        bg += coreTint * coreHalo * (0.16 + 0.14 * uBeatPulse + 0.18 * uOverdrive);
        bg += mix(uPrimary, coreTint, uAreaWeights.w) * einsteinRing * (0.12 + 0.28 * uAreaWeights.w + 0.16 * uBeatPulse);

        // --- 2. Sphere-Trace Hybrid SDF Crystalline / Brutalist Megastructure (<= 40 steps) ---
        float t = 14.0;
        float hit = 0.0;
        float hitGlow = 0.0;
        float edgeGlowAccum = 0.0;

        for (int i = 0; i < 40; i++) {
          vec3 p = ro + rd * t;
          vec2 res = mapHorizon(p);
          float d = res.x;
          // Subtle volumetric rim scatter hugging architectural silhouettes without whiteout
          edgeGlowAccum += exp(-abs(d) * 0.68) * 0.010;
          if (d < 0.045 * (1.0 + t * 0.012)) {
            hit = 1.0;
            hitGlow = res.y;
            break;
          }
          t += max(d * 0.86, 0.55);
          if (t > 215.0) break;
        }

        vec3 col = bg;

        if (hit > 0.5) {
          vec3 hitPos = ro + rd * t;
          vec3 N = calcNormal(hitPos);
          vec3 V = -rd;
          vec3 L = normalize(vec3(0.32, 0.62, 0.72));

          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 3.2);
          float diff = max(dot(N, L), 0.0);
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 48.0);

          // Deep sculpted obsidian brutalist concrete / dark crystalline metal base
          vec3 surfaceBase = mix(uFogColor * 0.85, uSecondary * 0.12, 0.35);
          vec3 irid = thinFilm(2.1 * (1.0 - ndotv) + hitPos.z * 0.016 + uTime * 0.12);

          // Razor-fine recessed phosphor architectural seams pulsing on the 124 BPM beat
          float zGrid = smoothstep(0.93, 0.996, abs(sin(hitPos.z * 0.48)));
          float angleGrid = smoothstep(0.95, 0.998, abs(sin(atan(hitPos.y, hitPos.x) * 8.0)));
          float circuitGlow = max(zGrid * 0.65, angleGrid * 0.45) * (0.35 + 0.65 * hitGlow);

          vec3 litCol = surfaceBase * (0.24 + 0.62 * diff);
          litCol += mix(uPrimary, irid, 0.58) * fresnel * (0.52 + 0.32 * uBeatPulse + 0.38 * uOverdrive);
          litCol += mix(uAccent, vec3(1.0), 0.45) * spec * 0.42;
          litCol += mix(uPrimary, uAccent, hitGlow) * circuitGlow * (0.44 + 0.46 * uBeatPulse);

          // Smooth aerial perspective depth fade into deep corridor horizon
          float fogFactor = 1.0 - exp(-max(0.0, t - 20.0) * 0.0145);
          col = mix(litCol, bg, clamp(fogFactor, 0.0, 1.0));
        }

        // Refined volumetric silhouette scatter (capped strictly below bloom blowout)
        vec3 scatterTint = mix(uPrimary, uSecondary, 0.45);
        col += scatterTint * min(edgeGlowAccum, 0.42) * (0.16 + 0.18 * uBeatPulse + 0.24 * uOverdrive);

        // Soft luminance compression on backdrop only so player craft, reticle & SERAPH-IX always pop!
        col = col / (vec3(1.0) + col * 0.65);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(720, 32, 20), mat);
  dome.name = 'HarmonicSdfHorizonDome';
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  if (scene && typeof scene.add === 'function') {
    scene.add(dome);
  }

  return {
    mesh: dome,
    uniforms,
    update({
      camera,
      corridorDist = 0,
      right,
      up,
      forward,
      lateralX = 0,
      lateralY = 0,
      areaWeights,
      primaryHex = 0x00f0ff,
      secondaryHex = 0x1d4ed8,
      accentHex = 0x8ef9ff,
      fogHex = 0x030714,
      elapsed = 0,
      beatPulse = 0,
      overdrive = 0,
      areaSurge = 0,
      bossIntensity = 0,
    }) {
      if (camera?.position && dome.position) {
        dome.position.copy(camera.position);
      }
      uniforms.uTime.value = finiteOr(elapsed, 0);
      uniforms.uCorridorDist.value = finiteOr(corridorDist, 0);
      uniforms.uBeatPulse.value = clamp(finiteOr(beatPulse, 0), 0, 1.5);
      uniforms.uOverdrive.value = clamp(finiteOr(overdrive, 0), 0, 1.5);
      uniforms.uAreaSurge.value = clamp(finiteOr(areaSurge, 0), 0, 1.5);
      uniforms.uBossIntensity.value = clamp(finiteOr(bossIntensity, 0), 0, 1.5);
      if (areaWeights && areaWeights.length >= 4) {
        uniforms.uAreaWeights.value.set(
          finiteOr(areaWeights[0], 1),
          finiteOr(areaWeights[1], 0),
          finiteOr(areaWeights[2], 0),
          finiteOr(areaWeights[3], 0)
        );
      }
      uniforms.uPrimary.value.setHex(primaryHex);
      uniforms.uSecondary.value.setHex(secondaryHex);
      uniforms.uAccent.value.setHex(accentHex);
      uniforms.uFogColor.value.setHex(fogHex);
      if (right) uniforms.uRight.value.copy(right);
      if (up) uniforms.uUp.value.copy(up);
      if (forward) uniforms.uForward.value.copy(forward);
      uniforms.uLateralOffset.value.set(finiteOr(lateralX, 0), finiteOr(lateralY, 0));
    },
    dispose() {
      dome.geometry?.dispose?.();
      mat.dispose?.();
    },
  };
}

// ---------------------------------------------------------------------------
// 6. MERGED OCTET DETONATION SHOCKWAVE + CHROMATIC ABERRATION POST-PASS
// ---------------------------------------------------------------------------
export function createOctetShockwaveShader(THREE) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uTime: { value: 0 },
      uBeatPulse: { value: 0 },
      uOverdrive: { value: 0 },
      // Each wave: xy = screen UV origin (0..1), z = current radius, w = intensity (0..1)
      uWave0: { value: new THREE.Vector4(0.5, 0.5, 0.0, 0.0) },
      uWave1: { value: new THREE.Vector4(0.5, 0.5, 0.0, 0.0) },
      uWave2: { value: new THREE.Vector4(0.5, 0.5, 0.0, 0.0) },
      uWaveCol0: { value: new THREE.Color(0xffd166) },
      uWaveCol1: { value: new THREE.Color(0x00f0ff) },
      uWaveCol2: { value: new THREE.Color(0xff2a85) },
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

      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform float uBeatPulse;
      uniform float uOverdrive;
      uniform vec4 uWave0;
      uniform vec4 uWave1;
      uniform vec4 uWave2;
      uniform vec3 uWaveCol0;
      uniform vec3 uWaveCol1;
      uniform vec3 uWaveCol2;

      varying vec2 vUv;

      void evalShockwave(
        vec2 uv,
        float aspect,
        vec4 wave,
        vec3 tint,
        inout vec2 uvOffset,
        inout vec2 chromaVec,
        inout vec3 crestGlow
      ) {
        if (wave.w <= 0.001) return;
        vec2 delta = uv - wave.xy;
        vec2 deltaAspect = vec2(delta.x * aspect, delta.y);
        float dist = length(deltaAspect);
        float radius = wave.z;
        float strength = wave.w;

        float width = 0.055 + radius * 0.095;
        float diff = dist - radius;
        float envelope = exp(-(diff * diff) / max(0.0004, width * width));

        // Crisp refractive double-crest lens distortion
        float ripple = sin(diff * 46.0) * 0.35 + (diff / max(0.02, width));
        vec2 dir = dist > 0.0005 ? (deltaAspect / dist) : vec2(0.0);
        vec2 dirUv = vec2(dir.x / aspect, dir.y);

        uvOffset += dirUv * envelope * ripple * strength * 0.032;
        chromaVec += dirUv * envelope * strength * 0.016;

        // Sharp spectral shockwave crest gleam (linear HDR -> feeds OutputPass cleanly)
        float thinRing = exp(-(diff * diff) / max(0.00018, (width * 0.28) * (width * 0.28)));
        crestGlow += tint * thinRing * strength * 0.62;
      }

      void main() {
        float aspect = max(0.5, uResolution.x / max(1.0, uResolution.y));
        vec2 uvOffset = vec2(0.0);
        vec2 chromaVec = vec2(0.0);
        vec3 crestGlow = vec3(0.0);

        evalShockwave(vUv, aspect, uWave0, uWaveCol0, uvOffset, chromaVec, crestGlow);
        evalShockwave(vUv, aspect, uWave1, uWaveCol1, uvOffset, chromaVec, crestGlow);
        evalShockwave(vUv, aspect, uWave2, uWaveCol2, uvOffset, chromaVec, crestGlow);

        // Subtle peripheral chromatic dispersion synced to 124 BPM beat + Overdrive surge
        vec2 fromCenter = vUv - 0.5;
        float edgeDist = dot(fromCenter, fromCenter);
        vec2 radialChroma = fromCenter * edgeDist * (0.0045 * uBeatPulse + 0.016 * uOverdrive);
        vec2 totalChroma = chromaVec + radialChroma;

        vec2 baseUv = clamp(vUv + uvOffset, vec2(0.001), vec2(0.999));

        vec3 col;
        if (dot(totalChroma, totalChroma) > 1e-8) {
          vec2 uvR = clamp(baseUv + totalChroma, vec2(0.001), vec2(0.999));
          vec2 uvB = clamp(baseUv - totalChroma, vec2(0.001), vec2(0.999));
          col.r = texture2D(tDiffuse, uvR).r;
          col.g = texture2D(tDiffuse, baseUv).g;
          col.b = texture2D(tDiffuse, uvB).b;
        } else {
          col = texture2D(tDiffuse, baseUv).rgb;
        }

        col += crestGlow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };
}

// ---------------------------------------------------------------------------
// 7. AFTERLIGHT CLAMPED UNSHARP MASK CLARITY PASS (Post-ACESFilmic sRGB)
// ---------------------------------------------------------------------------
export function createAfterlightClarityShader(THREE) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uSharpness: { value: 0.90 },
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
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uSharpness;
      varying vec2 vUv;

      void main() {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        if (uSharpness > 0.001) {
          vec3 blur =
            c * 0.25 +
            (texture2D(tDiffuse, vUv + vec2( px.x,  0.0)).rgb +
             texture2D(tDiffuse, vUv + vec2(-px.x,  0.0)).rgb +
             texture2D(tDiffuse, vUv + vec2( 0.0,  px.y)).rgb +
             texture2D(tDiffuse, vUv + vec2( 0.0, -px.y)).rgb) * 0.125 +
            (texture2D(tDiffuse, vUv + vec2( px.x,  px.y)).rgb +
             texture2D(tDiffuse, vUv + vec2(-px.x,  px.y)).rgb +
             texture2D(tDiffuse, vUv + vec2( px.x, -px.y)).rgb +
             texture2D(tDiffuse, vUv + vec2(-px.x, -px.y)).rgb) * 0.0625;
          vec3 detail = (c - blur) * uSharpness;
          c = clamp(c + clamp(detail, -0.18 * c, 0.24 * c), 0.0, 1.0);
        }
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  };
}
