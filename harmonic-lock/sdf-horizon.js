// Tape No. 09: Harmonic Lock — Horological Vitrine & Synesthetic Shader Module
// 1. Airtight HDR NaN/Inf Firewall (`clamp(max(c, 0.0), 0.0, 24.0)`) across every pass
// 2. Smooth Beveled Horological Obsidian & Champagne-Brass SDF Horizon + Volumetric Radial Light Shafts
// 3. Luxury Museum-Vitrine Dynamic Procedural PMREM IBL (warm 3200K champagne + cool sapphire softboxes)
// 4. Thin-Film Iridescent Titanium/Brass Fresnel & Refractive Crystal Wing Shaders
// 5. NaN-Safe Screen-Space Octet Detonation Shockwave & Clarity Passes

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function finiteOr(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export const HL_HDR_FIREWALL_GLSL = /* glsl */ `
  float hlSafeChan(float x) {
    if (x >= 0.0 && x <= 65000.0) return clamp(max(x, 0.0), 0.0, 24.0);
    if (x > 65000.0) return 24.0;
    return 0.0;
  }
  vec3 hlSanitizeHDR(vec3 c) {
    vec3 s = vec3(hlSafeChan(c.r), hlSafeChan(c.g), hlSafeChan(c.b));
    return clamp(max(s, vec3(0.0)), vec3(0.0), vec3(24.0));
  }
`;

// ---------------------------------------------------------------------------
// 1. SHARED IRIDESCENCE & ATMOSPHERE UNIFORM STATE
// ---------------------------------------------------------------------------
export function createSharedShaderUniforms(THREE) {
  const ColorCls = THREE.Color;
  return {
    uIridescenceTime: { value: 0 },
    uBeatPulse: { value: 0 },
    uOverdrive: { value: 0 },
    uWarmth: { value: 0.72 },
    uAreaPrimary: { value: new ColorCls(0xe6be72) },
    uAreaSecondary: { value: new ColorCls(0x1b3b6f) },
    uAreaAccent: { value: new ColorCls(0x7beeff) },
    uGoldTint: { value: new ColorCls(0xf2cb7c) },
  };
}

// ---------------------------------------------------------------------------
// 2. THIN-FILM IRIDESCENT CHROME / BRUSHED TITANIUM / CHAMPAGNE BRASS
// ---------------------------------------------------------------------------
let thinFilmCacheSeq = 0;

export function applyThinFilmIridescence(material, sharedUniforms, options = {}) {
  if (!material || typeof material !== 'object') return material;
  const {
    strength = 0.95,
    fresnelPower = 2.8,
    filmThickness = 2.25,
    phaseOffset = 0.0,
    scanFreq = 10.0,
    scanAmp = 0.12,
    warmBias = 0.38,
    cacheKey = `hl-thinfilm-v3-${++thinFilmCacheSeq}`,
  } = options;

  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uIridescenceTime = sharedUniforms.uIridescenceTime;
    shader.uniforms.uBeatPulse = sharedUniforms.uBeatPulse;
    shader.uniforms.uOverdrive = sharedUniforms.uOverdrive;
    shader.uniforms.uAreaPrimary = sharedUniforms.uAreaPrimary;
    shader.uniforms.uAreaSecondary = sharedUniforms.uAreaSecondary;
    shader.uniforms.uAreaAccent = sharedUniforms.uAreaAccent;
    shader.uniforms.uGoldTint = sharedUniforms.uGoldTint;
    shader.uniforms.uTfStrength = { value: strength };
    shader.uniforms.uTfPower = { value: fresnelPower };
    shader.uniforms.uTfThickness = { value: filmThickness };
    shader.uniforms.uTfPhase = { value: phaseOffset };
    shader.uniforms.uTfScanFreq = { value: scanFreq };
    shader.uniforms.uTfScanAmp = { value: scanAmp };
    shader.uniforms.uTfWarmBias = { value: warmBias };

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
        uniform vec3 uGoldTint;
        uniform float uTfStrength;
        uniform float uTfPower;
        uniform float uTfThickness;
        uniform float uTfPhase;
        uniform float uTfScanFreq;
        uniform float uTfScanAmp;
        uniform float uTfWarmBias;
        varying vec3 vHlLocalPos;

        vec3 hlThinFilmPalette(float t) {
          return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 hlV = normalize(vViewPosition + vec3(0.0, 0.0, 1e-5));
          vec3 hlN = normalize(normal + vec3(0.0, 1e-5, 0.0));
          float hlNdotV = clamp(abs(dot(hlN, hlV)), 0.0, 1.0);
          float hlFresnel = pow(1.0 - hlNdotV, uTfPower);
          float hlShift = uTfThickness * (1.0 - hlNdotV) + uTfPhase + uIridescenceTime * 0.16 + vHlLocalPos.z * 0.11;
          vec3 hlSpectrum = hlThinFilmPalette(hlShift);
          vec3 hlHarmonicTint = mix(uAreaPrimary, uGoldTint, uTfWarmBias);
          vec3 hlIrid = mix(hlHarmonicTint, hlSpectrum * 0.85 + hlHarmonicTint * 0.35, 0.44);

          // Micro-machined horological chamfer sheen pulsing softly at 124 BPM
          float hlLattice = 0.5 + 0.5 * sin(vHlLocalPos.z * uTfScanFreq - uIridescenceTime * 4.2 + vHlLocalPos.x * 5.0);
          float hlRimBoost = (0.76 + 0.44 * uBeatPulse + 0.65 * uOverdrive) * (1.0 + uTfScanAmp * hlLattice);

          // Anisotropic brushed-titanium / Swiss-brass specular gleam
          vec3 hlAnisoT = normalize(abs(hlN.y) < 0.92 ? cross(hlN, vec3(0.0, 1.0, 0.0)) : cross(hlN, vec3(1.0, 0.0, 0.0)));
          vec3 hlLightDir = normalize(vec3(0.42, 0.72, 0.55));
          vec3 hlHalf = normalize(hlLightDir + hlV);
          float hlTdotH = dot(hlAnisoT, hlHalf);
          float hlSinTH = sqrt(max(0.0, 1.0 - hlTdotH * hlTdotH));
          float hlNdotH = max(dot(hlN, hlHalf), 0.0);
          float hlAnisoSpec = pow(hlNdotH, 52.0) * pow(hlSinTH, 7.0) * smoothstep(0.0, 0.45, dot(hlN, hlLightDir));

          vec3 addRad = hlIrid * hlFresnel * uTfStrength * hlRimBoost * 0.52;
          addRad += mix(uGoldTint, uAreaAccent, 0.42) * hlAnisoSpec * (0.44 + 0.22 * uBeatPulse);
          totalEmissiveRadiance = clamp(max(totalEmissiveRadiance + addRad, vec3(0.0)), vec3(0.0), vec3(14.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb + hlIrid * 0.26, hlFresnel * 0.42);
        }`
      );
  };
  material.needsUpdate = true;
  return material;
}

// ---------------------------------------------------------------------------
// 3. REFRACTIVE CRYSTAL ENERGY WING & GLASS ARC SHADER
// ---------------------------------------------------------------------------
export function createIridescentWingMaterial({
  THREE,
  sharedUniforms,
  primaryHex = 0x7beeff,
  secondaryHex = 0xf2cb7c,
  opacity = 0.48,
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
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uBeatPulse;
      uniform float uOverdrive;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uOpacity;

      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      varying vec2 vUv;

      vec3 prism(float t) {
        return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
      }

      void main() {
        vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 1e-5));
        vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 1e-5));
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.35);

        // Delicate refractive crystal caustic veins (never flat whiteout)
        float caustic = sin(vLocalPos.y * 10.5 - uTime * 5.2 + vLocalPos.x * 7.5)
                      * cos(vLocalPos.z * 9.0 + uTime * 3.1 - vLocalPos.y * 4.0);
        float vein = smoothstep(0.58, 0.96, caustic);
        float tip = clamp(vUv.y, 0.0, 1.0);

        vec3 irid = prism(2.1 * (1.0 - ndotv) + uTime * 0.24 + tip * 0.55);
        vec3 glassCore = mix(uPrimary * 0.38, uSecondary * 0.62, tip * 0.65);
        vec3 rimGlow = mix(uSecondary, irid, 0.55) * (0.9 + 0.55 * uBeatPulse + 0.55 * uOverdrive);

        vec3 col = glassCore + rimGlow * (0.35 + 1.25 * fresnel) + mix(vec3(1.0, 0.94, 0.80), uPrimary, 0.35) * vein * 0.65;
        col = clamp(max(col, vec3(0.0)), vec3(0.0), vec3(6.0));

        float alpha = clamp(uOpacity * (0.22 + 0.95 * fresnel + 0.28 * vein), 0.06, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide ?? 2,
    blending: THREE.AdditiveBlending ?? 2,
    depthWrite: false,
  });

  Object.defineProperty(mat, 'opacity', {
    get() {
      return mat.uniforms.uOpacity.value;
    },
    set(v) {
      mat.uniforms.uOpacity.value = clamp(finiteOr(v, 0.48), 0, 1);
    },
    configurable: true,
  });

  return mat;
}

// ---------------------------------------------------------------------------
// 4. LUXURY MUSEUM-VITRINE DYNAMIC PROCEDURAL PMREM IBL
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
    uPrimary: { value: new THREE.Color(0xe6be72) },
    uSecondary: { value: new THREE.Color(0x1b3b6f) },
    uAccent: { value: new THREE.Color(0x7beeff) },
    uGold: { value: new THREE.Color(0xffdca0) },
    uWarmth: { value: 0.72 },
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
      precision highp float;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uAccent;
      uniform vec3 uGold;
      uniform float uWarmth;
      uniform float uEnergy;
      uniform float uPhase;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float elev = d.y;
        float az = atan(d.z, d.x);

        // Deep luxury vitrine obsidian-indigo studio chamber
        vec3 col = mix(uSecondary * 0.09, vec3(0.03, 0.045, 0.085), 0.5 + 0.5 * elev);

        // Warm 3200K gallery champagne-gold key softbox (upper starboard-front)
        float warmBox = pow(max(dot(d, normalize(vec3(0.55, 0.68, 0.48))), 0.0), 10.0);
        col += mix(uGold, vec3(1.0, 0.92, 0.76), 0.5) * warmBox * (2.6 + 1.1 * uWarmth) * uEnergy;

        // Cool museum skylight sapphire fill strip (upper port)
        float coolBox = pow(max(dot(d, normalize(vec3(-0.68, 0.52, 0.52))), 0.0), 12.0);
        col += mix(uAccent, vec3(0.75, 0.92, 1.0), 0.45) * coolBox * (2.15 * uEnergy);

        // Crisp equatorial champagne & cyan architectural horizon reflection band
        float horizonBand = exp(-abs(elev) * 11.0);
        col += mix(uPrimary, uGold, 0.42 * uWarmth) * horizonBand * (1.05 * uEnergy);

        // Sharp brushed-metal studio strip-light ribs for clearcoat & brass reflections
        float ribWave = pow(max(0.0, cos(az * 6.0 + uPhase)), 36.0);
        float ribMask = smoothstep(-0.25, 0.82, elev) * (1.0 - smoothstep(0.84, 0.99, elev));
        col += mix(uGold, uPrimary, 0.45) * ribWave * ribMask * (2.1 * uEnergy);

        // Overhead zenith gallery oculus light
        float zenithKey = smoothstep(0.80, 0.97, elev);
        col += mix(vec3(0.98, 0.94, 0.86), uAccent, 0.30) * zenithKey * (1.85 * uEnergy);

        // Warm subtle under-deck bounce so ventral chamfers never turn muddy black
        float floorBounce = smoothstep(-0.35, -0.88, elev);
        col += mix(uSecondary, uGold * 0.55, uWarmth * 0.5) * floorBounce * (0.55 * uEnergy);

        col = clamp(max(col, vec3(0.0)), vec3(0.0), vec3(12.0));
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
  let lastWarmKey = -1;

  function bakeNow(elapsed) {
    try {
      const nextRt = pmremGen.fromScene(envScene, 0.032);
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
    update({ areaIndex = 0, primaryHex, secondaryHex, accentHex, warmth = 0.72, overdrive = 0, elapsed = 0 }) {
      const odOn = overdrive > 0.05;
      const warmQ = Math.round(warmth * 20);
      if (areaIndex !== lastArea || odOn !== lastOverdriveOn || warmQ !== lastWarmKey) {
        lastArea = areaIndex;
        lastOverdriveOn = odOn;
        lastWarmKey = warmQ;
        dirty = true;
      }
      if (dirty && elapsed - lastBakeTime >= 0.45) {
        envUniforms.uPrimary.value.setHex(primaryHex ?? 0xe6be72);
        envUniforms.uSecondary.value.setHex(secondaryHex ?? 0x1b3b6f);
        envUniforms.uAccent.value.setHex(accentHex ?? 0x7beeff);
        envUniforms.uWarmth.value = clamp(finiteOr(warmth, 0.72), 0, 1);
        envUniforms.uEnergy.value = 1.0 + clamp(overdrive, 0, 1) * 0.55;
        envUniforms.uPhase.value = areaIndex * 0.85;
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
// 5. SMOOTH BEVELED HOROLOGICAL OBSIDIAN & GOLD SDF CHAMBER + VOLUMETRIC SHAFTS
//    Zero jagged boxes — smooth-beveled fluted vaults + golden radial crepuscular shafts!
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
    uWarmth: { value: 0.72 },
    uAreaWeights: { value: new THREE.Vector4(1, 0, 0, 0) },
    uPrimary: { value: new THREE.Color(0xe6be72) },
    uSecondary: { value: new THREE.Color(0x1b3b6f) },
    uAccent: { value: new THREE.Color(0x7beeff) },
    uGold: { value: new THREE.Color(0xf2cb7c) },
    uFogColor: { value: new THREE.Color(0x060b16) },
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
      uniform float uWarmth;
      uniform vec4 uAreaWeights;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uAccent;
      uniform vec3 uGold;
      uniform vec3 uFogColor;
      uniform vec3 uRight;
      uniform vec3 uUp;
      uniform vec3 uForward;
      uniform vec2 uLateralOffset;

      varying vec3 vWorldDir;

      ${HL_HDR_FIREWALL_GLSL}

      mat2 rot2(float a) {
        float c = cos(a), s = sin(a);
        return mat2(c, -s, s, c);
      }

      float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-4), 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }

      float sdRoundBox(vec3 p, vec3 b, float r) {
        vec3 q = abs(p) - b;
        return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
      }

      float sdTorusXY(vec3 p, float R, float r) {
        vec2 q = vec2(length(p.xy) - R, p.z);
        return length(q) - r;
      }

      vec3 thinFilm(float t) {
        return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
      }

      // Sculpted Horological Observatory Vault SDF (beveled smooth rings & fluted ribs — zero jagged blocks!)
      vec2 mapHorizon(vec3 p) {
        float w0 = uAreaWeights.x;
        float w1 = uAreaWeights.y;
        float w2 = uAreaWeights.z;
        float w3 = uAreaWeights.w;

        float twistRate = w2 * 0.015 + w3 * 0.009 + w1 * 0.004;
        vec3 q = p;
        q.xy = rot2(q.z * twistRate) * q.xy;

        float r = length(q.xy);
        float ang = atan(q.y, q.x);

        float cellZ = mix(30.0, 24.0, w1 + w3 * 0.5);
        float zId = floor(q.z / cellZ);
        float zRep = mod(q.z, cellZ) - cellZ * 0.5;

        // Open architectural flight bore so central showcase & combat sightline stay dramatic & clean
        float boreRadius = 29.0 + 2.4 * sin(q.z * 0.055) - 1.1 * uBeatPulse;
        float dBore = boreRadius - r;

        // Shared smooth fluted cylindrical horological vault shell (subtle architectural grooves!)
        float flute = 1.15 * cos(ang * 16.0) * (0.65 + 0.35 * sin(q.z * 0.12));
        float vaultWall = abs(r - (42.5 + flute)) - 2.2;

        // Smooth beveled horological meridian arch rings spaced every cellZ
        float ringR = 35.5 + 2.5 * cos(ang * (w1 > 0.3 ? 6.0 : 8.0));
        float mainRing = sdTorusXY(vec3(q.xy, zRep), ringR, 2.35);

        // Beveled radial balance-bridge buttresses (8-fold symmetry)
        float sector = 0.78539816;
        float aFold = mod(ang + sector * 0.5, sector) - sector * 0.5;
        vec3 pf = vec3(cos(aFold) * r, abs(sin(aFold) * r), zRep);
        float buttress = sdRoundBox(pf - vec3(38.0, 0.0, 0.0), vec3(5.2, 1.65, 2.2), 0.75);

        float dArch = smin(mainRing, buttress, 1.8);
        dArch = smin(dArch, vaultWall, 2.4);

        float brassTag = smoothstep(2.9, 0.6, abs(mainRing)) * 0.85;

        // Area 1: Extra cathedral rose ribs
        if (w1 > 0.05) {
          float roseR = 33.5 + 3.4 * cos(ang * 4.0 + uTime * 0.25);
          float roseRing = sdTorusXY(vec3(q.xy, zRep), roseR, 1.6);
          dArch = smin(dArch, roseRing + (1.0 - w1) * 14.0, 1.4);
          brassTag = max(brassTag, w1 * smoothstep(2.2, 0.2, abs(roseRing)));
        }

        // Area 2: Smooth curved gyroid resonator wall in deep background
        if (w2 > 0.05) {
          vec3 gp = q * 0.11;
          float gyr = abs(dot(sin(gp), cos(gp.zxy))) / 0.11 - 1.6;
          float gShell = max(abs(r - 40.0) - 4.0, gyr);
          dArch = smin(dArch, gShell + (1.0 - w2) * 14.0, 1.8);
          brassTag = max(brassTag, w2 * smoothstep(2.0, 0.2, abs(gyr)));
        }

        // Area 3: Rotating cosmic orrery gimbal halos in deep distance
        if (w3 > 0.05) {
          float spin = uTime * 0.18 * (mod(zId, 2.0) * 2.0 - 1.0);
          vec3 p3 = vec3(rot2(spin) * q.xy, zRep);
          float gimbal = sdTorusXY(p3, 33.0 + 3.0 * sin(zId * 1.4), 1.45);
          dArch = smin(dArch, gimbal + (1.0 - w3) * 14.0, 1.4);
          brassTag = max(brassTag, w3 * smoothstep(1.9, 0.2, abs(gimbal)));
        }

        float dFinal = max(dArch, dBore);
        return vec2(dFinal, clamp(brassTag, 0.0, 1.0));
      }

      vec3 calcNormal(vec3 p) {
        const vec2 e = vec2(0.16, -0.16);
        return normalize(
          e.xyy * mapHorizon(p + e.xyy).x +
          e.yyx * mapHorizon(p + e.yyx).x +
          e.yxy * mapHorizon(p + e.yxy).x +
          e.xxx * mapHorizon(p + e.xxx).x
        );
      }

      void main() {
        vec3 rdWorld = normalize(vWorldDir);
        vec3 rd = normalize(vec3(
          dot(rdWorld, uRight),
          dot(rdWorld, uUp),
          dot(rdWorld, uForward)
        ));

        vec3 ro = vec3(uLateralOffset.x * 0.22, uLateralOffset.y * 0.22, uCorridorDist * 0.65);

        float fwdAlign = clamp(rd.z, 0.0, 1.0);
        float polarAng = atan(rd.y, rd.x);
        float radialSin = length(rd.xy);

        // Deep near-black nocturnal obsidian-navy observatory void (high-contrast chiaroscuro — ZERO muddy sepia wash!)
        vec3 deepVoid = vec3(0.004, 0.009, 0.024);
        vec3 zenithCol = mix(deepVoid, uFogColor * 0.30, 0.45);
        vec3 horizonCol = mix(vec3(0.009, 0.018, 0.044), mix(uSecondary * 0.16, uGold * 0.045, uWarmth * 0.35), pow(fwdAlign, 2.2));
        vec3 bg = mix(zenithCol, horizonCol, smoothstep(-0.2, 0.90, rd.z));

        // Pinpoint distant observatory practical starlight & warm champagne glints across the deep navy void!
        vec2 starCell = floor(vec2(polarAng * 18.0, rd.z * 32.0));
        vec2 starUv = fract(vec2(polarAng * 18.0, rd.z * 32.0)) - 0.5;
        float sHash = fract(sin(dot(starCell, vec2(127.1, 311.7))) * 43758.5453);
        float sHash2 = fract(sin(dot(starCell + 19.3, vec2(269.5, 183.3))) * 43758.5453);
        vec2 starOff = (vec2(sHash, sHash2) - 0.5) * 0.62;
        float starDot = smoothstep(0.065, 0.010, length(starUv - starOff)) * step(0.84, sHash);
        float starTwinkle = 0.65 + 0.35 * sin(uTime * 2.4 + sHash2 * 24.0);
        vec3 starCol = mix(vec3(1.0, 0.84, 0.56), vec3(0.56, 0.88, 1.0), step(0.55, sHash2));
        bg += starCol * starDot * starTwinkle * 0.58 * smoothstep(-0.2, 0.65, rd.z);

        // Gossamer volumetric golden & sapphire crepuscular rays strictly anchored near the deep vanishing core
        float shaft1 = pow(0.5 + 0.5 * sin(polarAng * 6.0 + uTime * 0.22), 10.0);
        float shaft2 = pow(0.5 + 0.5 * sin(polarAng * 12.0 - uTime * 0.34 + 1.1), 14.0);
        float shaft3 = pow(0.5 + 0.5 * cos(polarAng * 4.0 + uTime * 0.14), 8.0);
        float flow = 0.72 + 0.28 * sin(radialSin * 20.0 - uCorridorDist * 0.14 - uTime * 2.8);

        float coneMask = pow(fwdAlign, 3.0) * smoothstep(0.05, 0.24, radialSin) * smoothstep(0.75, 0.20, radialSin);
        float beatBoost = 0.72 + 0.38 * uBeatPulse + 0.55 * uOverdrive + 0.35 * uAreaSurge;

        vec3 warmShaftTint = mix(uPrimary, uGold, 0.48 * uWarmth);
        vec3 shaftCol =
          warmShaftTint * (shaft1 * 0.36 + shaft3 * 0.16) +
          uAccent * (shaft2 * 0.32) +
          uSecondary * (shaft3 * 0.16);
        bg += shaftCol * coneMask * flow * (0.095 * beatBoost);

        // Crisp luminous vanishing-point sapphire-gold astrolabe jewel halo (deep contrast, never sepia haze!)
        float coreHalo = pow(fwdAlign, 22.0);
        float astrolabeRing = exp(-pow((radialSin - (0.148 + 0.010 * uBeatPulse)) / 0.009, 2.0)) * fwdAlign;
        vec3 coreTint = mix(mix(uAccent, warmShaftTint, 0.45), vec3(1.0, 0.32, 0.52), uAreaWeights.w * 0.72 + uBossIntensity * 0.40);
        bg += coreTint * coreHalo * (0.16 + 0.10 * uBeatPulse + 0.14 * uOverdrive);
        bg += mix(uGold, coreTint, uAreaWeights.w) * astrolabeRing * (0.15 + 0.20 * uAreaWeights.w + 0.10 * uBeatPulse);

        // Smooth sphere-trace horological vault (42 steps + bisection refinement -> razor-smooth silhouettes!)
        float t = 18.0;
        float hit = 0.0;
        float hitBrass = 0.0;
        float rimAccum = 0.0;

        for (int i = 0; i < 42; i++) {
          vec3 p = ro + rd * t;
          vec2 res = mapHorizon(p);
          float d = res.x;
          rimAccum += exp(-abs(d) * 0.52) * 0.0085;
          if (d < 0.055 * (1.0 + t * 0.008)) {
            hit = 1.0;
            hitBrass = res.y;
            // Single refinement step eliminates staircase banding on grazing bevels
            t += d * 0.5;
            break;
          }
          t += max(d * 0.76, 0.48);
          if (t > 210.0) break;
        }

        vec3 col = bg;

        if (hit > 0.5) {
          vec3 hitPos = ro + rd * t;
          vec3 N = calcNormal(hitPos);
          vec3 V = -rd;
          vec3 L1 = normalize(vec3(0.45, 0.68, 0.58));  // Warm gallery key
          vec3 L2 = normalize(vec3(-0.62, -0.25, 0.74)); // Cool sapphire fill

          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 3.0);
          float diff1 = max(dot(N, L1), 0.0);
          float diff2 = max(dot(N, L2), 0.0);
          vec3 H1 = normalize(L1 + V);
          float spec1 = pow(max(dot(N, H1), 0.0), 40.0);

          // Pitch-deep nocturnal honed obsidian-navy observatory vault + subtle antique gold rim catchlights (ZERO sepia wash!)
          vec3 obsidianBase = vec3(0.004, 0.008, 0.020);
          vec3 brassBase = mix(vec3(0.055, 0.042, 0.022), uGold * 0.12, 0.40);
          vec3 surfaceBase = mix(obsidianBase, brassBase, hitBrass * (0.24 + 0.18 * uWarmth));

          // Whisper-thin precision meridian inlay lines (no bright muddy wavy grid wallpaper!)
          float zGroove = smoothstep(0.985, 0.999, abs(sin(hitPos.z * 0.42)));
          float angTick = smoothstep(0.985, 0.999, abs(sin(atan(hitPos.y, hitPos.x) * 16.0)));
          float inlay = max(zGroove * 0.28, angTick * 0.18) * (0.25 + 0.75 * hitBrass);

          vec3 irid = thinFilm(1.8 * (1.0 - ndotv) + hitPos.z * 0.012 + uTime * 0.08);
          vec3 litCol = surfaceBase * (0.06 + 0.42 * diff1) + uSecondary * 0.06 * diff2;
          litCol += mix(uGold, uAccent, 0.40) * spec1 * (0.22 + 0.36 * hitBrass);
          litCol += mix(uSecondary * 0.55 + warmShaftTint * 0.35, irid * 0.5, 0.35) * fresnel * (0.14 + 0.10 * uBeatPulse);
          litCol += mix(uGold, uAccent, 0.38) * inlay * (0.12 + 0.12 * uBeatPulse);

          float fogFactor = 1.0 - exp(-max(0.0, t - 20.0) * 0.024);
          col = mix(litCol, bg, clamp(fogFactor, 0.0, 1.0));
        }

        vec3 scatterTint = mix(warmShaftTint, uAccent, 0.42);
        col += scatterTint * min(rimAccum, 0.24) * (0.045 + 0.055 * uBeatPulse + 0.08 * uOverdrive);

        // Soft filmic compression + strict HDR NaN/Inf firewall
        col = hlSanitizeHDR(col);
        col = col / (vec3(1.0) + col * 0.45);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(720, 32, 20), mat);
  dome.name = 'HarmonicSdfHorizonDome';
  dome.userData.skipWireframe = true;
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
      primaryHex = 0xe6be72,
      secondaryHex = 0x1b3b6f,
      accentHex = 0x7beeff,
      fogHex = 0x060b16,
      warmth = 0.72,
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
      uniforms.uWarmth.value = clamp(finiteOr(warmth, 0.72), 0, 1);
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
// 6. MERGED OCTET DETONATION SHOCKWAVE + CHROMATIC ABERRATION (NaN-SAFE)
// ---------------------------------------------------------------------------
export function createOctetShockwaveShader(THREE) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uTime: { value: 0 },
      uBeatPulse: { value: 0 },
      uOverdrive: { value: 0 },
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

      ${HL_HDR_FIREWALL_GLSL}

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

        float ripple = sin(diff * 46.0) * 0.35 + (diff / max(0.02, width));
        vec2 dir = dist > 0.0005 ? (deltaAspect / dist) : vec2(0.0);
        vec2 dirUv = vec2(dir.x / aspect, dir.y);

        uvOffset += dirUv * envelope * ripple * strength * 0.028;
        chromaVec += dirUv * envelope * strength * 0.012;

        float thinRing = exp(-(diff * diff) / max(0.00018, (width * 0.28) * (width * 0.28)));
        crestGlow += tint * thinRing * strength * 0.56;
      }

      void main() {
        float aspect = max(0.5, uResolution.x / max(1.0, uResolution.y));
        vec2 uvOffset = vec2(0.0);
        vec2 chromaVec = vec2(0.0);
        vec3 crestGlow = vec3(0.0);

        evalShockwave(vUv, aspect, uWave0, uWaveCol0, uvOffset, chromaVec, crestGlow);
        evalShockwave(vUv, aspect, uWave1, uWaveCol1, uvOffset, chromaVec, crestGlow);
        evalShockwave(vUv, aspect, uWave2, uWaveCol2, uvOffset, chromaVec, crestGlow);

        vec2 fromCenter = vUv - 0.5;
        float edgeDist = dot(fromCenter, fromCenter);
        vec2 radialChroma = fromCenter * edgeDist * (0.003 * uBeatPulse + 0.012 * uOverdrive);
        vec2 totalChroma = chromaVec + radialChroma;

        vec2 baseUv = clamp(vUv + uvOffset, vec2(0.001), vec2(0.999));

        vec3 col;
        if (dot(totalChroma, totalChroma) > 1e-8) {
          vec2 uvR = clamp(baseUv + totalChroma, vec2(0.001), vec2(0.999));
          vec2 uvB = clamp(baseUv - totalChroma, vec2(0.001), vec2(0.999));
          col.r = hlSafeChan(texture2D(tDiffuse, uvR).r);
          col.g = hlSafeChan(texture2D(tDiffuse, baseUv).g);
          col.b = hlSafeChan(texture2D(tDiffuse, uvB).b);
        } else {
          col = hlSanitizeHDR(texture2D(tDiffuse, baseUv).rgb);
        }

        col = hlSanitizeHDR(col + crestGlow);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };
}

// ---------------------------------------------------------------------------
// 7. AFTERLIGHT CLAMPED UNSHARP MASK CLARITY PASS (NaN-SAFE)
// ---------------------------------------------------------------------------
export function createAfterlightClarityShader(THREE) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uSharpness: { value: 0.78 },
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

      ${HL_HDR_FIREWALL_GLSL}

      void main() {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec3 c = clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv).rgb), 0.0, 1.0);
        if (uSharpness > 0.001) {
          vec3 blur =
            c * 0.25 +
            (clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv + vec2( px.x,  0.0)).rgb), 0.0, 1.0) +
             clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv + vec2(-px.x,  0.0)).rgb), 0.0, 1.0) +
             clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv + vec2( 0.0,  px.y)).rgb), 0.0, 1.0) +
             clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv + vec2( 0.0, -px.y)).rgb), 0.0, 1.0)) * 0.125 +
            (clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv + vec2( px.x,  px.y)).rgb), 0.0, 1.0) +
             clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv + vec2(-px.x,  px.y)).rgb), 0.0, 1.0) +
             clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv + vec2( px.x, -px.y)).rgb), 0.0, 1.0) +
             clamp(hlSanitizeHDR(texture2D(tDiffuse, vUv + vec2(-px.x, -px.y)).rgb), 0.0, 1.0)) * 0.0625;
          vec3 detail = (c - blur) * uSharpness;
          c = clamp(c + clamp(detail, -0.16 * c, 0.22 * c), 0.0, 1.0);
        }
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  };
}
