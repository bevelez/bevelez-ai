// roads/wet-road-shader.js — Photoreal Wet-Asphalt FBM Puddle, Rain-Ripple,
// Half-Res Planar Reflection & Subsea Caustics Shader System for Night Drive

export const ROAD_WETNESS_PROFILES = {
  0: {
    // OUTRUN PALMS: glossy neon-rain puddles
    wetness: 0.60,
    rainIntensity: 0.78,
    oilSheen: 0.0,
    reflectionStrength: 0.92,
    causticsStrength: 0.0
  },
  1: {
    // MAKO REACTOR 01: industrial Sector 1 wet rain causeway
    wetness: 0.66,
    rainIntensity: 0.85,
    oilSheen: 0.08,
    reflectionStrength: 0.88,
    causticsStrength: 0.0
  },
  2: {
    // MIDGAR EXPRESSWAY: rain-slicked expressway tarmac
    wetness: 0.64,
    rainIntensity: 0.80,
    oilSheen: 0.05,
    reflectionStrength: 0.88,
    causticsStrength: 0.0
  },
  3: {
    // THE DRIVE (LA Dusk Viaduct): post-rain gleaming sodium-gold & sunset puddles
    wetness: 0.68,
    rainIntensity: 0.42,
    oilSheen: 0.14,
    reflectionStrength: 0.96,
    causticsStrength: 0.0
  },
  4: {
    // WINDMILL SUNSET (Mojave Pass): sun-baked desert tarmac with golden mirage & oil-sheen
    wetness: 0.28,
    rainIntensity: 0.0,
    oilSheen: 0.78,
    reflectionStrength: 0.64,
    causticsStrength: 0.0
  },
  5: {
    // AMBIENT TUNNEL (Subsea Megatunnel): glossy wet tarmac + Voronoi underwater caustics
    wetness: 0.78,
    rainIntensity: 0.22,
    oilSheen: 0.0,
    reflectionStrength: 1.0,
    causticsStrength: 0.88
  }
};

// Shared GLSL dual-layer Voronoi caustics used by wet asphalt & DeLorean hood in Road 6
export const VORONOI_CAUSTICS_GLSL = /* glsl */ `
  vec2 ndHash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float ndVoronoiEdge(vec2 p, float t) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = ndHash22(n + g);
        o = 0.5 + 0.42 * sin(t + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    float edge = sqrt(d2) - sqrt(d1);
    return smoothstep(0.24, 0.0, edge);
  }

  float ndDualCaustics(vec2 xz, float t) {
    float c1 = ndVoronoiEdge(xz * 0.34 + vec2(t * 0.18, -t * 0.14), t * 1.35);
    float c2 = ndVoronoiEdge(xz * 0.52 - vec2(t * 0.12, t * 0.21) + vec2(4.7, 2.3), t * 1.72 + 1.5);
    return pow(clamp(c1 * 0.65 + c2 * 0.65, 0.0, 1.35), 1.45);
  }
`;

const ROAD_NOISE_AND_FX_GLSL = /* glsl */ `
  uniform sampler2D uReflectionMap;
  uniform float uTime;
  uniform float uScrollZ;
  uniform float uCausticScroll;
  uniform float uWetness;
  uniform float uRainIntensity;
  uniform float uOilSheen;
  uniform float uReflectionStrength;
  uniform float uCausticsStrength;
  uniform float uBoostBlend;
  uniform float uAudioBass;
  uniform vec3 uCarPos;
  uniform vec3 uCausticColor;

  varying vec3 vRoadWorldPos;
  varying vec4 vReflectClip;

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

  float wrFbmP(vec2 p, float basePeriodZ) {
    float v = 0.0;
    float a = 0.52;
    float per = basePeriodZ;
    for (int i = 0; i < 4; i++) {
      v += a * wrNoiseP(p, per);
      p = p * 2.0 + vec2(13.7, 0.0);
      per *= 2.0;
      a *= 0.48;
    }
    return v;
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

  // Animated concentric raindrop ripple normal derivatives in XZ
  vec2 wrRainRippleLayer(vec2 p, float t, float periodZ, float speedMul) {
    vec2 cell = floor(p);
    vec2 local = fract(p) - 0.5;
    float h1 = wrHash12P(cell + vec2(3.1, 7.4), periodZ);
    float h2 = wrHash12P(cell + vec2(19.7, 2.9), periodZ);
    vec2 center = (vec2(h1, h2) - 0.5) * 0.48;
    vec2 dVec = local - center;
    float dist = length(dVec);

    float phase = fract(t * speedMul + h1 * 1.73 + h2 * 2.41);
    float radius = phase * 0.48;
    float ringDist = dist - radius;
    float envelope = exp(-ringDist * ringDist * 135.0) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
    float waveSlope = cos(ringDist * 48.0) * envelope;
    vec2 dir = dVec / max(dist, 0.001);
    return dir * waveSlope;
  }

  vec2 wrRainRipples(vec2 roadPos, float t) {
    vec2 r1 = wrRainRippleLayer(roadPos * 1.25, t, 160.0, 1.15);
    vec2 r2 = wrRainRippleLayer(roadPos * 2.0 + vec2(5.3, 11.0), t, 256.0, 1.48);
    return (r1 * 0.65 + r2 * 0.45);
  }

  // Iridescent thin-film oil sheen palette for sun-baked Mojave / damp urban asphalt
  vec3 wrOilFilmPalette(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.00, 0.33, 0.67)));
  }

  ${VORONOI_CAUSTICS_GLSL}
`;

/**
 * Enhances the main Night Drive highway MeshStandardMaterial with:
 * - Procedural scrolling FBM puddle mask + worn tire tracks + porous aggregate micro-roughness
 * - Animated multi-layer concentric raindrop ripple normals inside puddles
 * - Real 0.5x half-resolution planar reflection pass with oblique near-plane clipping
 * - Roughness-coupled vertical wet-road specular reflection stretching
 * - Mojave sun-baked oil-sheen iridescence & Subsea Tunnel dual-layer Voronoi caustics
 */
export function createWetAsphaltRoadSystem({
  THREE,
  renderer,
  scene,
  camera,
  roadMesh,
  roadMat,
  getViewportSize
}) {
  const uniforms = {
    uReflectionMap: { value: null },
    uReflectionMatrix: { value: new THREE.Matrix4() },
    uTime: { value: 0 },
    uScrollZ: { value: 0 },
    uCausticScroll: { value: 0 },
    uWetness: { value: 0.60 },
    uRainIntensity: { value: 0.78 },
    uOilSheen: { value: 0.0 },
    uReflectionStrength: { value: 0.92 },
    uCausticsStrength: { value: 0.0 },
    uBoostBlend: { value: 0.0 },
    uAudioBass: { value: 0.0 },
    uCarPos: { value: new THREE.Vector3(0, 0.42, 6.5) },
    uCausticColor: { value: new THREE.Color('#2ef2ff') }
  };

  // Compute clamped half-res reflection RT dimensions (<= 960x540 for locked 60fps on 4K/Retina)
  function computeReflectionSize() {
    const vp = getViewportSize();
    const dpr = Math.min(renderer.getPixelRatio(), 1.5);
    const rw = Math.min(960, Math.max(128, Math.round(vp.width * dpr * 0.5)));
    const rh = Math.min(540, Math.max(128, Math.round(vp.height * dpr * 0.5)));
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

  // Virtual mirror camera + pre-allocated scratch math objects (zero GC per frame!)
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

  // Inject photoreal wet-asphalt GLSL cleanly into roadMat (preserving MeshStandardMaterial API!)
  roadMat.envMapIntensity = 0.22;
  roadMat.customProgramCacheKey = () => 'night-drive-wet-asphalt-v2';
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

        // Asphalt aggregate micro-grain (porous granite texture)
        float wrGrainCoarse = wrNoiseP(wrRoadPos * vec2(4.0, 2.0), 256.0);
        float wrGrainFine = wrNoiseP(wrRoadPos * vec2(16.0, 8.0), 1024.0);
        float wrAggregate = wrGrainCoarse * 0.55 + wrGrainFine * 0.45;

        // Longitudinal worn tire-track ruts across the 4 highway lanes (x = +-4.5, +-1.5)
        float wrLaneMod = abs(fract((vRoadWorldPos.x + 6.0) / 3.0) - 0.5) * 2.0;
        float wrTireTrack = smoothstep(0.62, 0.14, abs(wrLaneMod - 0.42)) * smoothstep(8.7, 6.2, abs(vRoadWorldPos.x));

        // Smooth domain-warped FBM puddle mask (wide silky rain sheets pooling naturally in tire tracks)
        vec2 wrPuddleCoord = vec2(wrRoadPos.x * 0.075, wrRoadPos.y * 0.03125);
        float wrWarp = wrNoiseP(wrPuddleCoord * 2.0 + vec2(4.2, 0.0), 8.0);
        float wrPuddleRaw = wrFbmSmoothP(wrPuddleCoord + vec2(wrWarp * 0.38, 0.0), 4.0);
        wrPuddleRaw += wrTireTrack * 0.16 - smoothstep(7.4, 9.2, abs(vRoadWorldPos.x)) * 0.10;

        float wrThreshold = 1.0 - clamp(uWetness, 0.0, 0.96);
        float wrPuddleMask = smoothstep(wrThreshold - 0.12, wrThreshold + 0.28, wrPuddleRaw);
        float wrDampMask = smoothstep(wrThreshold - 0.34, wrThreshold + 0.10, wrPuddleRaw);

        // Darken porous wet & damp asphalt into deep velvety obsidian tarmac
        float wrPorousDarken = mix(0.76, 0.20, wrDampMask);
        diffuseColor.rgb *= wrPorousDarken * (0.84 + 0.30 * wrAggregate);
        // Subtle worn rubber-polished sheen along dry tire tracks
        diffuseColor.rgb += vec3(0.008, 0.008, 0.012) * wrTireTrack * (1.0 - wrDampMask);

        // Soft contact shadow directly underneath the DeLorean chassis
        vec2 wrCarDelta = (vRoadWorldPos.xz - uCarPos.xz) / vec2(1.32, 2.55);
        float wrCarShadow = 1.0 - 0.72 * exp(-dot(wrCarDelta, wrCarDelta) * 1.45);
        diffuseColor.rgb *= wrCarShadow;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // Dry porous tarmac (high roughness) -> damp asphalt -> mirror puddle (roughness 0.032)
        float wrDryRough = clamp(mix(0.62, 0.88, wrAggregate) - wrTireTrack * 0.14, 0.35, 0.92);
        float wrDampRough = mix(wrDryRough, max(0.18, roughnessFactor * 0.65), wrDampMask);
        roughnessFactor = mix(wrDampRough, 0.032, wrPuddleMask);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Dry aggregate micro-normal + animated concentric raindrop ripple normals inside puddles
        float wrRippleFade = smoothstep(105.0, 14.0, wrCamDist);
        vec2 wrGrainGrad = vec2(
          wrNoiseP((wrRoadPos + vec2(0.06, 0.0)) * vec2(12.0, 6.0), 768.0) - wrGrainFine,
          wrNoiseP((wrRoadPos + vec2(0.0, 0.06)) * vec2(12.0, 6.0), 768.0) - wrGrainFine
        ) * (1.0 - wrPuddleMask) * 0.24 * wrRippleFade;

        vec2 wrRipples = vec2(0.0);
        if (uRainIntensity > 0.01 && wrPuddleMask > 0.02 && wrRippleFade > 0.01) {
          wrRipples = wrRainRipples(wrRoadPos, uTime) * uRainIntensity * wrPuddleMask * wrRippleFade * 0.125;
        }
        vec2 wrPerturbXZ = wrGrainGrad + wrRipples;
        vec3 wrWorldNormal = normalize(vec3(wrPerturbXZ.x, 1.0, wrPerturbXZ.y));
        normal = normalize((viewMatrix * vec4(wrWorldNormal, 0.0)).xyz);`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        // Half-res real planar reflection with roughness-coupled vertical wet-road streaks
        vec3 wrViewDirW = normalize(cameraPosition - vRoadWorldPos);
        float wrNdotV = max(dot(wrWorldNormal, wrViewDirW), 0.0);
        float wrFresnel = mix(0.04, 0.92, pow(1.0 - wrNdotV, 3.6));

        vec2 wrReflUv = vReflectClip.xy / max(vReflectClip.w, 0.0001);
        float wrDistort = mix(0.012, 0.036, wrPuddleMask);
        vec2 wrBaseUv = wrReflUv + wrPerturbXZ * wrDistort;

        // Vertical-biased multi-tap reflection blur: crisp mirror in puddles, stretched neon streaks on damp tarmac
        float wrSpreadV = mix(0.0016, 0.024, roughnessFactor * roughnessFactor);
        float wrSpreadH = wrSpreadV * 0.25;
        vec3 wrRefl = texture2D(uReflectionMap, clamp(wrBaseUv, vec2(0.002), vec2(0.998))).rgb * 0.40;
        wrRefl += texture2D(uReflectionMap, clamp(wrBaseUv + vec2(0.0, wrSpreadV), vec2(0.002), vec2(0.998))).rgb * 0.20;
        wrRefl += texture2D(uReflectionMap, clamp(wrBaseUv - vec2(0.0, wrSpreadV), vec2(0.002), vec2(0.998))).rgb * 0.20;
        wrRefl += texture2D(uReflectionMap, clamp(wrBaseUv + vec2(wrSpreadH, wrSpreadV * 0.5), vec2(0.002), vec2(0.998))).rgb * 0.10;
        wrRefl += texture2D(uReflectionMap, clamp(wrBaseUv - vec2(wrSpreadH, wrSpreadV * 0.5), vec2(0.002), vec2(0.998))).rgb * 0.10;

        // Keep dark obsidian asphalt contrast high so neon lights & taillights pop cleanly without washing out the highway
        wrRefl = min(wrRefl, vec3(2.25));
        float wrReflLuma = dot(wrRefl, vec3(0.299, 0.587, 0.114));
        // Subtle S-curve contrast: deep blacks stay obsidian, emissive neon & taillights stay vivid!
        wrRefl *= smoothstep(0.04, 0.48, wrReflLuma) * 0.52 + 0.28;

        // Dampen over-bright direct directional glare on dark wet tarmac so planar reflection leads cleanly
        outgoingLight *= mix(0.56, 0.28, wrDampMask);

        // Puddle mirror reflectivity + damp grazing sheen, masked cleanly beneath car shadow
        float wrReflVis = mix(0.20 + wrTireTrack * 0.18, 0.86, wrPuddleMask) * mix(0.40, 1.0, wrDampMask);
        float wrReflWeight = clamp(wrFresnel * wrReflVis * uReflectionStrength, 0.0, 0.84);
        wrReflWeight *= mix(0.45, 1.0, wrCarShadow);

        // Blend planar reflection into outgoing HDR radiance before fog
        outgoingLight = mix(outgoingLight, outgoingLight * 0.40 + wrRefl * 0.82, wrReflWeight);

        // Mojave sun-baked iridescent oil-sheen / heat-mirage shimmer along tire tracks
        if (uOilSheen > 0.01) {
          float wrOilNoise = wrFbmP(wrRoadPos * vec2(0.42, 0.15625) + vec2(7.3, 0.0), 20.0);
          float wrOilPatch = smoothstep(0.52, 0.78, wrOilNoise) * (0.45 + 0.55 * wrTireTrack);
          vec3 wrIridescent = wrOilFilmPalette(wrOilNoise * 2.4 + wrNdotV * 2.1 + uTime * 0.04);
          outgoingLight += wrIridescent * wrOilPatch * wrFresnel * uOilSheen * 0.20;
        }

        // Subsea Tunnel dual-layer Voronoi underwater caustics shimmering across wet tarmac
        if (uCausticsStrength > 0.01) {
          float wrCaustic = ndDualCaustics(vec2(vRoadWorldPos.x, vRoadWorldPos.z - uCausticScroll), uTime * 1.05);
          float wrCorridorFade = smoothstep(9.2, 5.2, abs(vRoadWorldPos.x)) * smoothstep(145.0, 12.0, wrCamDist);
          float wrCausticBoost = (0.55 + 0.45 * wrPuddleMask) * (1.0 + uAudioBass * 0.35 + uBoostBlend * 0.25);
          outgoingLight += uCausticColor * wrCaustic * uCausticsStrength * wrCorridorFade * wrCausticBoost * 0.26 * wrCarShadow;
        }

        #include <opaque_fragment>`
      );
  };
  roadMat.needsUpdate = true;

  let scrollAccumZ = 0;
  let causticScrollZ = 0;
  let activeProfile = ROAD_WETNESS_PROFILES[0];

  function applyRoadMode(modeIdx) {
    activeProfile = ROAD_WETNESS_PROFILES[modeIdx] || ROAD_WETNESS_PROFILES[0];
    uniforms.uWetness.value = activeProfile.wetness;
    uniforms.uRainIntensity.value = activeProfile.rainIntensity;
    uniforms.uOilSheen.value = activeProfile.oilSheen;
    uniforms.uReflectionStrength.value = activeProfile.reflectionStrength;
    uniforms.uCausticsStrength.value = activeProfile.causticsStrength;
  }

  function resize() {
    const { rw, rh } = computeReflectionSize();
    reflectionRT.setSize(rw, rh);
  }

  function update({ dt, elapsed, baseSpeed, boostBlend, metrics, carGroup, excludeMeshes }) {
    scrollAccumZ = (scrollAccumZ + baseSpeed * dt) % 128.0;
    causticScrollZ += baseSpeed * 0.35 * dt;
    uniforms.uTime.value = elapsed;
    uniforms.uScrollZ.value = scrollAccumZ;
    uniforms.uCausticScroll.value = causticScrollZ;
    uniforms.uBoostBlend.value = boostBlend || 0;
    uniforms.uAudioBass.value = metrics?.bass || 0;
    if (carGroup) {
      uniforms.uCarPos.value.copy(carGroup.position);
    }

    // --- Half-Res Planar Reflection Render Pass ---
    camera.updateMatrixWorld();
    camera.getWorldPosition(camWorldPos);
    camera.getWorldQuaternion(camWorldQuat);

    // Only render planar reflection when camera is above the road surface
    if (camWorldPos.y <= 0.05) return;

    camForward.set(0, 0, -1).applyQuaternion(camWorldQuat);
    lookTarget.copy(camWorldPos).addScaledVector(camForward, 60.0);

    // Mirror camera position & look target across y = 0 (standard right-handed virtualCam)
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

    // Build projective reflection UV matrix BEFORE oblique near-plane clip
    uniforms.uReflectionMatrix.value
      .copy(biasMatrix)
      .multiply(virtualCam.projectionMatrix)
      .multiply(virtualCam.matrixWorldInverse);

    // Oblique near-plane clipping (Lengyel 2005) at y = +0.005 so nothing below y = 0 occludes the mirror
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

    // Hide road surface itself (and any optional flat overlays) during reflection pass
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
    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(scene, virtualCam);
    renderer.setRenderTarget(prevTarget);

    roadMesh.visible = prevRoadVis;
    if (excludeMeshes && excludeMeshes.length) {
      for (let i = 0; i < excludeMeshes.length; i++) {
        if (excludeMeshes[i]) excludeMeshes[i].visible = savedVis[i];
      }
    }
  }

  function dispose() {
    reflectionRT.dispose();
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
 * Injects world-space dual-layer Voronoi underwater caustics cleanly onto any
 * PBR car material (BTTF DeLorean GLB & fallback body) when driving in Subsea Tunnel (Road 6).
 */
export function attachCarCausticsShader(material, sharedUniforms) {
  if (!material || !material.isMeshStandardMaterial || material.userData?.hasCausticsHook) return;
  material.userData = material.userData || {};
  material.userData.hasCausticsHook = true;
  const prevOnBeforeCompile = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'night-drive-car-caustics-v1';

  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevOnBeforeCompile === 'function') {
      prevOnBeforeCompile(shader, renderer);
    }
    shader.uniforms.uCarCaustics = sharedUniforms.uCarCaustics;
    shader.uniforms.uCarCausticTime = sharedUniforms.uCarCausticTime;
    shader.uniforms.uCarCausticScroll = sharedUniforms.uCarCausticScroll;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCarWPos;
        varying vec3 vCarWNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vCarWPos = (modelMatrix * vec4( transformed, 1.0 )).xyz;
        vCarWNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uCarCaustics;
        uniform float uCarCausticTime;
        uniform float uCarCausticScroll;
        varying vec3 vCarWPos;
        varying vec3 vCarWNorm;
        ${VORONOI_CAUSTICS_GLSL}`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        if (uCarCaustics > 0.005) {
          float cUp = smoothstep(0.08, 0.72, vCarWNorm.y);
          float cSide = (1.0 - abs(vCarWNorm.y)) * 0.35;
          float cMask = clamp(cUp + cSide, 0.0, 1.0);
          float cVal = ndDualCaustics(vec2(vCarWPos.x * 1.45, vCarWPos.z * 1.45 - uCarCausticScroll * 0.55), uCarCausticTime * 1.35);
          outgoingLight += vec3(0.18, 0.92, 1.0) * cVal * cMask * uCarCaustics * 0.62;
        }
        #include <opaque_fragment>`
      );
  };
  material.needsUpdate = true;
}
