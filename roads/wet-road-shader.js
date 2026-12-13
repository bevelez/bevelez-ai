// roads/wet-road-shader.js — WESTLINE-Inspired Spatially-Varying Wet/Dry PBR Asphalt
// Features:
//   - High-res la_asphalt_albedo / -n / -r PBR maps + organic la_asphalt_puddle_mask.webp
//   - Gritty matte dry asphalt organically transitioning via damp porous rings into shallow rain puddles
//   - Normal flattening & subtle micro-ripples strictly inside standing puddles (ZERO plastic mirror road!)
//   - Physical Schlick Fresnel planar reflections strictly confined to puddles & damp grazing angles
//   - Branching tar-crack repairs, worn shoulder striping, grounded DeLorean AO & C++ 3-bounce GI

export const ROAD_WETNESS_PROFILES = {
  0: {
    // OUTRUN PALMS: coastal twilight asphalt — dry gritty matte crown w/ organic mist puddles
    wetness: 0.62,
    puddleCoverage: 0.56,
    rainIntensity: 0.20,
    oilSheen: 0.0,
    reflectionStrength: 0.52,
    planarReflectionStrength: 0.52,
    causticsStrength: 0.0,
    minRoughness: 0.66,
    maxRoughness: 0.88,
    tarCracks: 0.36,
    stripeWear: 0.34
  },
  1: {
    // MAKO REACTOR 01: rain-damp industrial tarmac w/ organic wheel-track & gutter puddles
    wetness: 0.58,
    puddleCoverage: 0.50,
    rainIntensity: 0.24,
    oilSheen: 0.0,
    reflectionStrength: 0.44,
    planarReflectionStrength: 0.44,
    causticsStrength: 0.0,
    minRoughness: 0.64,
    maxRoughness: 0.88,
    tarCracks: 0.48,
    stripeWear: 0.48
  },
  2: {
    // SHINRA / MIDGAR EXPRESSWAY: gritty dark tarmac w/ localized rain puddles
    wetness: 0.56,
    puddleCoverage: 0.46,
    rainIntensity: 0.18,
    oilSheen: 0.0,
    reflectionStrength: 0.42,
    planarReflectionStrength: 0.42,
    causticsStrength: 0.0,
    minRoughness: 0.66,
    maxRoughness: 0.88,
    tarCracks: 0.44,
    stripeWear: 0.45
  },
  3: {
    // THE DRIVE (LA Dusk Sixth St. Viaduct): post-rain WESTLINE asphalt — gritty dry aggregate + soft puddle reflections
    wetness: 0.58,
    puddleCoverage: 0.50,
    rainIntensity: 0.12,
    oilSheen: 0.0,
    reflectionStrength: 0.48,
    planarReflectionStrength: 0.48,
    causticsStrength: 0.0,
    minRoughness: 0.68,
    maxRoughness: 0.90,
    tarCracks: 0.50,
    stripeWear: 0.46
  },
  4: {
    // WINDMILL SUNSET (Mojave Pass): strictly dry sun-baked matte desert asphalt (ZERO puddles / ZERO mirror)
    wetness: 0.0,
    puddleCoverage: 0.0,
    rainIntensity: 0.0,
    oilSheen: 0.0,
    reflectionStrength: 0.0,
    planarReflectionStrength: 0.0,
    causticsStrength: 0.0,
    minRoughness: 0.72,
    maxRoughness: 0.92,
    tarCracks: 0.48,
    stripeWear: 0.66
  },
  5: {
    // AMBIENT TUNNEL (Subsea Megatunnel): gritty matte tunnel tarmac w/ organic seepage puddles, ZERO caustics
    wetness: 0.54,
    puddleCoverage: 0.44,
    rainIntensity: 0.0,
    oilSheen: 0.0,
    reflectionStrength: 0.42,
    planarReflectionStrength: 0.42,
    causticsStrength: 0.0,
    minRoughness: 0.64,
    maxRoughness: 0.88,
    tarCracks: 0.34,
    stripeWear: 0.34
  }
};

const ROAD_NOISE_AND_FX_GLSL = /* glsl */ `
  uniform sampler2D uReflectionMap;
  uniform sampler2D uAsphaltMap;
  uniform sampler2D uAsphaltNormalMap;
  uniform sampler2D uAsphaltRoughMap;
  uniform sampler2D uPuddleMaskMap;
  uniform sampler2D uGiIrradiance;
  uniform sampler2D uGiDirection;
  uniform float uHasAsphaltMap;
  uniform float uHasPbrMaps;
  uniform float uGiRoadIntensity;
  uniform float uGiTileLength;
  uniform float uGiScrollZ;
  uniform float uTime;
  uniform float uScrollZ;
  uniform float uWetness;
  uniform float uPuddleCoverage;
  uniform float uRainIntensity;
  uniform float uReflectionStrength;
  uniform float uMinRoughness;
  uniform float uMaxRoughness;
  uniform float uTarCracks;
  uniform float uStripeWear;
  uniform float uBoostBlend;
  uniform float uAudioBass;
  uniform vec3 uCarPos;
  uniform vec3 uStripeColor;

  varying vec3 vRoadWorldPos;
  varying vec4 vReflectClip;

  float wrTexLuma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  // Periodic hash in Z (period = 128.0) so endless scrolling never loses precision or pops
  float wrHash12P(vec2 p, float periodZ) {
    vec2 q = vec2(p.x, mod(p.y, periodZ));
    vec3 p3 = fract(vec3(q.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float wrNoiseP(vec2 p, float periodZ) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = wrHash12P(i, periodZ);
    float b = wrHash12P(i + vec2(1.0, 0.0), periodZ);
    float c = wrHash12P(i + vec2(0.0, 1.0), periodZ);
    float d = wrHash12P(i + vec2(1.0, 1.0), periodZ);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float wrFbmSmoothP(vec2 p, float basePeriodZ) {
    float v = 0.0;
    float a = 0.56;
    float per = basePeriodZ;
    for (int i = 0; i < 3; i++) {
      v += a * wrNoiseP(p, per);
      p = p * 2.0 + vec2(11.3, 0.0);
      per *= 2.0;
      a *= 0.44;
    }
    return v;
  }

  // Delicate concentric raindrop micro-ripples strictly inside standing puddles
  vec2 wrRainRippleLayer(vec2 p, float t, float periodZ, float speedMul) {
    vec2 cell = floor(p);
    vec2 local = fract(p) - 0.5;
    float h1 = wrHash12P(cell + vec2(3.1, 7.4), periodZ);
    float h2 = wrHash12P(cell + vec2(19.7, 2.9), periodZ);
    vec2 center = (vec2(h1, h2) - 0.5) * 0.46;
    vec2 dVec = local - center;
    float dist = length(dVec);

    float phase = fract(t * speedMul + h1 * 1.73 + h2 * 2.41);
    float radius = phase * 0.42;
    float ringDist = dist - radius;
    float envelope = exp(-ringDist * ringDist * 175.0) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
    float waveSlope = cos(ringDist * 44.0) * envelope;
    vec2 dir = dVec / max(dist, 0.001);
    return dir * waveSlope;
  }
`;

export function createWetAsphaltRoadSystem({
  THREE,
  renderer,
  scene,
  camera,
  roadMesh,
  roadMat,
  getViewportSize,
  asphaltTexUniform = null,
  v2AsphaltTextures = null,
  giUniforms = null
}) {
  const fallbackAsphalt = new THREE.DataTexture(new Uint8Array([84, 86, 92, 255]), 1, 1);
  fallbackAsphalt.needsUpdate = true;
  const fallbackNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  fallbackNormal.needsUpdate = true;
  const fallbackRough = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
  fallbackRough.needsUpdate = true;
  const fallbackPuddle = new THREE.DataTexture(new Uint8Array([40, 40, 40, 255]), 1, 1);
  fallbackPuddle.needsUpdate = true;
  const fallbackGiIrr = new THREE.DataTexture(new Uint16Array([0, 0, 0, 0x3c00]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  fallbackGiIrr.needsUpdate = true;
  const fallbackGiDir = new THREE.DataTexture(new Uint8Array([128, 255, 128, 255]), 1, 1);
  fallbackGiDir.needsUpdate = true;

  const hasV2 = Boolean(v2AsphaltTextures?.albedo);

  const uniforms = {
    uReflectionMap: { value: null },
    uReflectionMatrix: { value: new THREE.Matrix4() },
    uAsphaltMap: hasV2 ? { value: v2AsphaltTextures.albedo } : (asphaltTexUniform || { value: fallbackAsphalt }),
    uAsphaltNormalMap: { value: v2AsphaltTextures?.normal || fallbackNormal },
    uAsphaltRoughMap: { value: v2AsphaltTextures?.rough || fallbackRough },
    uPuddleMaskMap: { value: v2AsphaltTextures?.puddle || fallbackPuddle },
    uHasAsphaltMap: { value: (hasV2 || asphaltTexUniform) ? 1.0 : 0.0 },
    uHasPbrMaps: { value: hasV2 ? 1.0 : 0.0 },
    uGiIrradiance: giUniforms?.uGiIrradiance || { value: fallbackGiIrr },
    uGiDirection: giUniforms?.uGiDirection || { value: fallbackGiDir },
    uGiRoadIntensity: giUniforms?.uGiRoadIntensity || { value: 0.0 },
    uGiTileLength: giUniforms?.uGiTileLength || { value: 16.0 },
    uGiScrollZ: giUniforms?.uGiScrollZ || { value: 0.0 },
    uTime: { value: 0 },
    uScrollZ: { value: 0 },
    uWetness: { value: 0.72 },
    uPuddleCoverage: { value: 0.62 },
    uRainIntensity: { value: 0.22 },
    uReflectionStrength: { value: 0.58 },
    uMinRoughness: { value: 0.64 },
    uMaxRoughness: { value: 0.88 },
    uTarCracks: { value: 0.46 },
    uStripeWear: { value: 0.34 },
    uBoostBlend: { value: 0.0 },
    uAudioBass: { value: 0.0 },
    uCarPos: { value: new THREE.Vector3(0, 0.39, 6.5) },
    uStripeColor: { value: new THREE.Color('#c8a862') }
  };

  function computeReflectionSize() {
    const vp = getViewportSize();
    const isNarrow = vp.width <= 768;
    const dpr = Math.min(renderer.getPixelRatio(), 1.25);
    const rw = Math.min(isNarrow ? 256 : 360, Math.max(144, Math.round(vp.width * dpr * 0.25)));
    const rh = Math.min(isNarrow ? 160 : 204, Math.max(96, Math.round(vp.height * dpr * 0.25)));
    return { rw, rh };
  }

  const initSz = computeReflectionSize();
  const reflectionRT = new THREE.WebGLRenderTarget(initSz.rw, initSz.rh, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false
  });
  reflectionRT.texture.generateMipmaps = false;
  uniforms.uReflectionMap.value = reflectionRT.texture;

  // Virtual mirror camera + pre-allocated scratch math objects (zero GC per frame)
  const virtualCam = new THREE.PerspectiveCamera();
  const biasMatrix = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0
  );
  const camWorldPos = new THREE.Vector3();
  const camWorldQuat = new THREE.Quaternion();
  const camForward = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const reflectedTarget = new THREE.Vector3();
  const clipPlaneObj = new THREE.Plane();
  const clipPlaneVec = new THREE.Vector4();
  const qVec = new THREE.Vector4();
  const worldUp = new THREE.Vector3(0, 1, 0);

  // Restrained IBL on matte dry stone; standing puddles add planar Fresnel reflection cleanly
  roadMat.envMapIntensity = 0.22;
  roadMat.customProgramCacheKey = () => 'night-drive-westline-pbr-puddle-asphalt-v5';
  roadMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uReflectionMatrix;
        varying vec3 vRoadWorldPos;
        varying vec4 vReflectClip;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wrWorldPos = modelMatrix * vec4( transformed, 1.0 );
        vRoadWorldPos = wrWorldPos.xyz;
        vReflectClip = uReflectionMatrix * wrWorldPos;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${ROAD_NOISE_AND_FX_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Scrolling world coordinates seamlessly periodic in Z (period = 128m)
        vec2 wrRoadPos = vec2(vRoadWorldPos.x, mod(vRoadWorldPos.z - uScrollZ, 128.0));
        float wrCamDist = length(cameraPosition - vRoadWorldPos);

        // Multi-scale high-res photographic asphalt albedo (exact Z-periodic repeats: 128 * 0.15625 = 20, 128 * 0.34375 = 44)
        vec2 wrAsphaltUvMacro = wrRoadPos * vec2(0.15625, 0.15625);
        vec2 wrAsphaltUvFine  = wrRoadPos * vec2(0.34375, 0.34375) + vec2(0.37, 0.19);
        vec3 wrNbMacro = texture2D(uAsphaltMap, wrAsphaltUvMacro).rgb;
        vec3 wrNbFine  = texture2D(uAsphaltMap, wrAsphaltUvFine).rgb;
        vec3 wrNbSample = mix(wrNbMacro, wrNbFine, 0.38);
        float wrNbLum = wrTexLuma(wrNbSample);

        // High-res PBR roughness map sample (blended across macro + fine scales)
        float wrRoughMapMacro = texture2D(uAsphaltRoughMap, wrAsphaltUvMacro).r;
        float wrRoughMapFine  = texture2D(uAsphaltRoughMap, wrAsphaltUvFine).r;
        float wrRoughMapVal   = mix(wrRoughMapMacro, wrRoughMapFine, 0.40);

        float wrGrainCoarse = wrNoiseP(wrRoadPos * vec2(3.5, 1.75), 224.0);
        float wrGrainFine = wrNoiseP(wrRoadPos * vec2(16.0, 8.0), 1024.0);
        float wrAggregate = mix(
          wrGrainCoarse * 0.55 + wrGrainFine * 0.45,
          clamp(wrNbLum * 2.1, 0.0, 1.0) * 0.80 + wrGrainFine * 0.20,
          uHasAsphaltMap
        );

        // Twin longitudinal tire-track ruts & subtle centerline oil patina across 4 lanes
        float wrInLane = fract((vRoadWorldPos.x + 6.0) / 3.0) - 0.5;
        float wrRoadMask = smoothstep(8.7, 7.2, abs(vRoadWorldPos.x));
        float wrTireTrack = smoothstep(0.25, 0.06, abs(abs(wrInLane) - 0.24)) * wrRoadMask;
        float wrOilCenter = smoothstep(0.16, 0.02, abs(wrInLane)) * wrRoadMask;

        // Branching bituminous tar crack repairs ("tar snakes") — crisp fine dark seams
        vec2 wrCrackCoord = vec2(wrRoadPos.x * 0.24, wrRoadPos.y * 0.09375);
        float wrCrackWarp = wrNoiseP(wrCrackCoord * 2.5 + vec2(3.1, 0.0), 30.0);
        float wrCrackField1 = wrFbmSmoothP(wrCrackCoord + vec2(wrCrackWarp * 0.42, 0.0), 12.0);
        float wrCrackField2 = wrFbmSmoothP(wrCrackCoord * 1.45 + vec2(-wrCrackWarp * 0.35 + 7.4, 0.0), 17.4);
        float wrCrackLine1 = smoothstep(0.015, 0.003, abs(wrCrackField1 - 0.51));
        float wrCrackLine2 = smoothstep(0.012, 0.0025, abs(wrCrackField2 - 0.49));
        float wrCrackRegion = smoothstep(0.42, 0.72, wrNoiseP(wrRoadPos * vec2(0.08, 0.03125), 4.0));
        float wrTarCrackMask = clamp((wrCrackLine1 * 0.85 + wrCrackLine2 * 0.55) * wrCrackRegion * uTarCracks, 0.0, 1.0);

        // WESTLINE-style organic puddle mask from la_asphalt_puddle_mask.webp!
        // Elongated naturally along the highway lanes + broken up by gravel micro-height so edges never look like stickers!
        vec2 wrPuddleWarp = vec2(
          wrNoiseP(wrRoadPos * vec2(0.09, 0.03125) + vec2(1.7, 0.0), 4.0) - 0.5,
          wrNoiseP(wrRoadPos * vec2(0.09, 0.03125) + vec2(9.3, 0.0), 4.0) - 0.5
        ) * 0.14;
        vec2 wrPuddleUv1 = wrRoadPos * vec2(0.088, 0.0234375) + wrPuddleWarp;
        vec2 wrPuddleUv2 = wrRoadPos * vec2(0.056, 0.015625) + vec2(0.37, 0.51) - wrPuddleWarp * 0.65;
        float wrPuddleTex1 = texture2D(uPuddleMaskMap, wrPuddleUv1).r;
        float wrPuddleTex2 = texture2D(uPuddleMaskMap, wrPuddleUv2).r;
        float wrMacroDryBreak = wrNoiseP(wrRoadPos * vec2(0.045, 0.015625) + vec2(5.2, 0.0), 2.0);
        // Micro-grit porosity perturbation feathers puddle rims naturally around stone aggregate
        float wrGritBreak = (wrAggregate - 0.5) * 0.24;

        // Slight preference for puddles pooling in tire ruts & curb gutters while road crowns stay matte & dry
        float wrCurbGutter = smoothstep(5.6, 8.5, abs(vRoadWorldPos.x));
        float wrPuddleField = mix(wrPuddleTex1, wrPuddleTex2, 0.34);
        wrPuddleField += wrCurbGutter * 0.14 + wrTireTrack * 0.12 - (1.0 - wrMacroDryBreak) * 0.26 + wrGritBreak;
        wrPuddleField = clamp(wrPuddleField, 0.0, 1.0);

        // Soft organic feathering from dry gritty stone -> damp porous meniscus -> smooth shallow rainwater pool
        float wrDampMask = smoothstep(0.18, 0.66, wrPuddleField) * clamp(uWetness, 0.0, 1.0);
        float wrStandingWater = smoothstep(0.48, 0.90, wrPuddleField) * clamp(uPuddleCoverage, 0.0, 1.0);

        // Subtle dusty shoulder grit along outer edges on dry roads
        float wrShoulderDust = smoothstep(7.2, 8.95, abs(vRoadWorldPos.x)) * (0.55 + 0.45 * wrGrainCoarse);

        // Base matte weathered asphalt coloration showcasing high-res la_asphalt_albedo grit
        vec3 wrAsphaltTint = mix(vec3(0.75), wrNbSample * 2.55, uHasAsphaltMap * 0.86);
        float wrPatchTone = 0.86 + 0.28 * wrNoiseP(wrRoadPos * vec2(0.12, 0.0625), 8.0);
        diffuseColor.rgb *= wrAsphaltTint * wrPatchTone * (0.80 + 0.36 * wrAggregate);
        // Subtle darker rubber tire-track wear & centerline oil drip patina
        diffuseColor.rgb *= mix(1.0, 0.84, wrTireTrack * 0.50 + wrOilCenter * 0.26);
        // Dark matte-satin bituminous tar crack repair lines
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.30 + vec3(0.012, 0.012, 0.014), wrTarCrackMask * 0.86);
        // Wet-stone porous darkening in damp ring & slightly deeper absorption beneath standing puddles
        diffuseColor.rgb *= mix(1.0, 0.60, wrDampMask);
        diffuseColor.rgb *= mix(1.0, 0.78, wrStandingWater);
        // Warm sandstone shoulder dust along curb edges on strictly dry Mojave roads
        diffuseColor.rgb += vec3(0.048, 0.036, 0.026) * wrShoulderDust * (1.0 - clamp(uWetness * 2.0, 0.0, 1.0));

        // Worn painted shoulder edge stripe patina (aggregate grit chips cleanly through paint!)
        float wrEdgeStripe = smoothstep(0.11, 0.04, abs(abs(vRoadWorldPos.x) - 8.22));
        float wrPaintChip = smoothstep(0.28, 0.68, wrAggregate + (1.0 - uStripeWear) * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, uStripeColor * (0.48 + 0.34 * wrAggregate), wrEdgeStripe * wrPaintChip * 0.58);

        // Soft grounded ambient occlusion directly underneath the DeLorean chassis (complements real directional shadow + contact AO)
        vec2 wrCarDelta = (vRoadWorldPos.xz - uCarPos.xz) / vec2(1.25, 2.45);
        float wrCarShadow = 1.0 - 0.68 * exp(-dot(wrCarDelta, wrCarDelta) * 1.65);
        diffuseColor.rgb *= wrCarShadow;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // True spatially-varying WESTLINE roughness:
        // Dry matte stone stays 0.64-0.92; damp meniscus drops to ~0.44; standing rain puddles smooth to 0.08-0.14!
        float wrBaseRoughSample = mix(wrAggregate, wrRoughMapVal, uHasPbrMaps);
        float wrDryRough = clamp(mix(uMinRoughness, uMaxRoughness, wrBaseRoughSample) - wrTireTrack * 0.06, 0.58, 0.94);
        wrDryRough = mix(wrDryRough, 0.48, wrTarCrackMask * 0.70);
        float wrDampRough = mix(wrDryRough, 0.44, wrDampMask * 0.78);
        roughnessFactor = mix(wrDampRough, 0.09, wrStandingWater);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Real la_asphalt_albedo-n.webp tangent-space normal map blended across 2 scales,
        // smoothly flattened to glassy horizontal water inside standing puddles!
        float wrDetailFade = smoothstep(135.0, 14.0, wrCamDist);
        vec2 wrPbrGrad = vec2(0.0);
        if (uHasPbrMaps > 0.5 && wrDetailFade > 0.01) {
          vec3 n1 = texture2D(uAsphaltNormalMap, wrAsphaltUvMacro).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uAsphaltNormalMap, wrAsphaltUvFine).xyz * 2.0 - 1.0;
          vec2 nXY = (n1.xy * 0.78 + n2.xy * 0.52);
          // Flat XZ highway plane: tangent +X -> world +X, bitangent +Y -> world -Z
          wrPbrGrad = vec2(nXY.x, -nXY.y) * 0.85 * wrDetailFade;
        }
        vec2 wrGrainGrad = vec2(
          wrNoiseP((wrRoadPos + vec2(0.05, 0.0)) * vec2(14.0, 7.0), 896.0) - wrGrainFine,
          wrNoiseP((wrRoadPos + vec2(0.0, 0.05)) * vec2(14.0, 7.0), 896.0) - wrGrainFine
        ) * 0.16 * wrDetailFade;

        // Flatten rough stone aggregate micro-normals smoothly where standing rainwater pools!
        vec2 wrStonePerturb = (wrPbrGrad + wrGrainGrad) * (1.0 - wrStandingWater * 0.94) * (1.0 - wrDampMask * 0.18);

        // Delicate raindrop concentric ripples strictly inside standing rain puddles
        vec2 wrRipples = vec2(0.0);
        if (uRainIntensity > 0.02 && wrStandingWater > 0.12 && wrDetailFade > 0.01) {
          vec2 rA = wrRainRippleLayer(wrRoadPos * 1.45, uTime, 185.6, 1.15);
          vec2 rB = wrRainRippleLayer(wrRoadPos * 2.15 + vec2(5.7, 2.3), uTime + 0.43, 275.2, 1.38);
          wrRipples = (rA * 0.65 + rB * 0.45) * uRainIntensity * wrStandingWater * wrDetailFade * 0.052;
        }
        vec2 wrPerturbXZ = wrStonePerturb + wrRipples;
        vec3 wrWorldNormal = normalize(vec3(wrPerturbXZ.x, 1.0, wrPerturbXZ.y));
        normal = normalize((viewMatrix * vec4(wrWorldNormal, 0.0)).xyz);`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        // WESTLINE-style spatially-varying puddle & damp-ring planar reflections (ZERO dry-road plastic mirror!)
        if (uReflectionStrength > 0.005 && (wrDampMask > 0.02 || wrStandingWater > 0.02)) {
          vec3 wrViewDirW = normalize(cameraPosition - vRoadWorldPos);
          float wrNdotV = max(dot(wrWorldNormal, wrViewDirW), 0.0);
          // Physical Schlick water Fresnel (F0 = 0.02)
          float wrFresnel = 0.02 + 0.98 * pow(1.0 - wrNdotV, 4.6);

          vec2 wrReflUv = vReflectClip.xy / max(vReflectClip.w, 0.0001);
          vec2 wrBaseUv = wrReflUv + wrPerturbXZ * mix(0.028, 0.012, wrStandingWater);

          // Crisp soft-blurred reflections inside standing puddles; broadly diffused sheen on damp stone margins
          float wrSpreadV = mix(0.026, 0.0045, wrStandingWater);
          float wrSpreadH = wrSpreadV * 0.42;
          vec3 wrRefl = texture2D(uReflectionMap, clamp(wrBaseUv, vec2(0.002), vec2(0.998))).rgb * 0.38;
          wrRefl += texture2D(uReflectionMap, clamp(wrBaseUv + vec2(0.0, wrSpreadV), vec2(0.002), vec2(0.998))).rgb * 0.22;
          wrRefl += texture2D(uReflectionMap, clamp(wrBaseUv - vec2(0.0, wrSpreadV), vec2(0.002), vec2(0.998))).rgb * 0.22;
          wrRefl += texture2D(uReflectionMap, clamp(wrBaseUv + vec2(wrSpreadH, wrSpreadV * 0.6), vec2(0.002), vec2(0.998))).rgb * 0.09;
          wrRefl += texture2D(uReflectionMap, clamp(wrBaseUv - vec2(wrSpreadH, wrSpreadV * 0.6), vec2(0.002), vec2(0.998))).rgb * 0.09;

          // Keep HDR reflection luminance restrained and physically grounded
          wrRefl = min(wrRefl, vec3(1.55));

          // Dry asphalt gets 0 reflection; damp ring gets subtle grazing sheen; standing puddles obey true Fresnel
          // (dark rich wet tarmac at steep foreground angles, luminous streaks down the horizon!)
          float wrDampRefl = wrDampMask * wrFresnel * 0.18;
          float wrPuddleRefl = wrStandingWater * (0.05 + 0.95 * wrFresnel) * 0.88;
          float wrReflWeight = clamp(max(wrDampRefl, wrPuddleRefl) * uReflectionStrength, 0.0, 0.56);
          wrReflWeight *= mix(0.10, 1.0, wrCarShadow);
          outgoingLight += wrRefl * wrReflWeight;
        }

        // Real C++20 3-Bounce Modular Repeating-Tile Indirect GI Lightmap & Contact AO
        if (uGiRoadIntensity > 0.005) {
          float wrTileL = max(uGiTileLength, 1.0);
          float wrU = mix(0.04545, 0.95455, clamp(vRoadWorldPos.x / 18.0 + 0.5, 0.0, 1.0));
          float wrV = mix(0.04545, 0.95455, fract((vRoadWorldPos.z - uGiScrollZ) / wrTileL + 0.5));
          vec2 wrGiUv = vec2(wrU, wrV);
          vec3 wrGiIrr = min(texture2D(uGiIrradiance, wrGiUv).rgb, vec3(4.2));
          vec4 wrGiDir = texture2D(uGiDirection, wrGiUv);
          vec3 wrDomDir = normalize(wrGiDir.rgb * 2.0 - 1.0 + vec3(0.0, 0.001, 0.0));
          float wrDirMod = clamp((dot(wrWorldNormal, wrDomDir) * 0.5 + 0.5) / max(wrDomDir.y * 0.5 + 0.5, 0.25), 0.55, 1.45);
          float wrGiDistFade = smoothstep(200.0, 16.0, wrCamDist);
          vec3 wrGiAlbedo = max(diffuseColor.rgb, vec3(0.055));
          outgoingLight += (wrGiAlbedo / 3.14159265) * wrGiIrr * wrDirMod * uGiRoadIntensity * wrGiDistFade * wrCarShadow * mix(0.58, 1.0, wrGiDir.a);
        }

        #include <opaque_fragment>`
      );
  };
  roadMat.needsUpdate = true;

  let scrollAccumZ = 0;
  let reflFrameCounter = 0;
  let forceNextReflection = true;
  let activeProfile = ROAD_WETNESS_PROFILES[0];
  const STRIPE_COLORS = ['#c48864', '#569c88', '#a6a89c', '#cfa668', '#d2ab58', '#8baec0'];

  function applyRoadMode(modeIdx) {
    activeProfile = ROAD_WETNESS_PROFILES[modeIdx] || ROAD_WETNESS_PROFILES[0];
    forceNextReflection = true;
    uniforms.uWetness.value = activeProfile.wetness;
    uniforms.uPuddleCoverage.value = activeProfile.puddleCoverage ?? 0.0;
    uniforms.uRainIntensity.value = activeProfile.rainIntensity;
    uniforms.uReflectionStrength.value = activeProfile.reflectionStrength;
    uniforms.uMinRoughness.value = activeProfile.minRoughness ?? 0.64;
    uniforms.uMaxRoughness.value = activeProfile.maxRoughness ?? 0.88;
    uniforms.uTarCracks.value = activeProfile.tarCracks ?? 0.5;
    uniforms.uStripeWear.value = activeProfile.stripeWear ?? 0.4;
    uniforms.uStripeColor.value.set(STRIPE_COLORS[modeIdx] || '#c8a862');
  }

  function resize() {
    const { rw, rh } = computeReflectionSize();
    reflectionRT.setSize(rw, rh);
  }

  function update({ dt, elapsed, baseSpeed, boostBlend, metrics, carGroup, excludeMeshes }) {
    scrollAccumZ = (scrollAccumZ + baseSpeed * dt) % 128.0;
    uniforms.uTime.value = elapsed;
    uniforms.uScrollZ.value = scrollAccumZ;
    uniforms.uBoostBlend.value = boostBlend || 0;
    uniforms.uAudioBass.value = metrics?.bass || 0;
    if (carGroup) {
      uniforms.uCarPos.value.copy(carGroup.position);
    }

    // Skip planar reflection pass entirely on strictly dry matte roads (Mojave!) for extra FPS headroom
    if (uniforms.uReflectionStrength.value <= 0.005) return;

    camera.updateMatrixWorld();
    camera.getWorldPosition(camWorldPos);
    camera.getWorldQuaternion(camWorldQuat);
    if (camWorldPos.y <= 0.05) return;

    camForward.set(0, 0, -1).applyQuaternion(camWorldQuat);
    lookTarget.copy(camWorldPos).addScaledVector(camForward, 60.0);

    virtualCam.fov = camera.fov;
    virtualCam.aspect = camera.aspect;
    virtualCam.near = camera.near;
    virtualCam.far = camera.far;
    virtualCam.position.set(camWorldPos.x, -camWorldPos.y, camWorldPos.z);
    reflectedTarget.set(lookTarget.x, -lookTarget.y, lookTarget.z);
    virtualCam.up.copy(worldUp);
    virtualCam.lookAt(reflectedTarget);
    virtualCam.updateMatrixWorld();
    virtualCam.updateProjectionMatrix();

    // Always update projection matrix every frame so puddles never strobe/jitter during lateral steering!
    uniforms.uReflectionMatrix.value
      .copy(biasMatrix)
      .multiply(virtualCam.projectionMatrix)
      .multiply(virtualCam.matrixWorldInverse);

    // On mobile viewports update reflection RT every 2nd frame; on desktop render smoothly every frame (zero 30Hz strobe!)
    reflFrameCounter++;
    const isMobileVp = getViewportSize().width <= 768;
    if (!forceNextReflection && isMobileVp && (reflFrameCounter % 2 !== 0)) return;
    forceNextReflection = false;

    // Oblique near-plane clipping (Lengyel 2005) at y = +0.005
    clipPlaneObj.set(worldUp, -0.005);
    clipPlaneObj.applyMatrix4(virtualCam.matrixWorldInverse);
    clipPlaneVec.set(
      clipPlaneObj.normal.x,
      clipPlaneObj.normal.y,
      clipPlaneObj.normal.z,
      clipPlaneObj.constant
    );

    const e = virtualCam.projectionMatrix.elements;
    qVec.x = (Math.sign(clipPlaneVec.x) + e[8]) / e[0];
    qVec.y = (Math.sign(clipPlaneVec.y) + e[9]) / e[5];
    qVec.z = -1.0;
    qVec.w = (1.0 + e[10]) / e[14];
    const dotCQ = clipPlaneVec.dot(qVec);
    if (dotCQ > 0.0001) {
      const scale = 2.0 / dotCQ;
      e[2] = clipPlaneVec.x * scale;
      e[6] = clipPlaneVec.y * scale;
      e[10] = clipPlaneVec.z * scale + 1.0;
      e[14] = clipPlaneVec.w * scale;
    }

    const prevRoadVis = roadMesh.visible;
    roadMesh.visible = false;
    const savedVis = [];
    if (excludeMeshes && excludeMeshes.length) {
      for (let i = 0; i < excludeMeshes.length; i++) {
        const m = excludeMeshes[i];
        savedVis.push(m ? m.visible : false);
        if (m) m.visible = false;
      }
    }

    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    // Pause directional shadow-map re-render during the small inverted planar reflection pass!
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(scene, virtualCam);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadowAuto;

    roadMesh.visible = prevRoadVis;
    if (excludeMeshes && excludeMeshes.length) {
      for (let i = 0; i < excludeMeshes.length; i++) {
        if (excludeMeshes[i]) excludeMeshes[i].visible = savedVis[i];
      }
    }
  }

  function dispose() {
    reflectionRT.dispose();
    fallbackAsphalt.dispose();
    fallbackNormal.dispose();
    fallbackRough.dispose();
    fallbackPuddle.dispose();
    fallbackGiIrr.dispose();
    fallbackGiDir.dispose();
  }

  return {
    uniforms,
    reflectionRT,
    applyRoadMode,
    resize,
    update,
    dispose,
    getProfile: () => activeProfile
  };
}

/**
 * Intentionally disabled no-op export: Voronoi caustics are completely removed from the
 * DeLorean hood/body to keep brushed stainless steel photoreal and clean across all 6 roads.
 */
export function attachCarCausticsShader() {
  // No-op: caustics removed per matte-first photorealism pass
}
