// roads/sky-pmrem.js — Analytical Nishita Rayleigh+Mie Physical Sky,
// Layered Volumetric Sunset Clouds, and Dynamic Procedural PMREM IBL per Road World

const SKY_DOME_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SKY_DOME_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uUseNishita;
  uniform float uUseSkyTex;
  uniform float uSkyTexExposure;
  uniform sampler2D uSkyTex;
  uniform vec3 uSunDir;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uHorizonGlow;
  uniform float uCloudCoverage;
  uniform float uCloudSpeed;
  uniform vec3 uCloudLitColor;
  uniform vec3 uCloudShadowColor;
  uniform float uTurbidity;
  uniform float uAudioBass;
  uniform float uAirglowIntensity;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float cloudFbm(vec2 p) {
    float val = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      val += amp * vnoise(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  // Analytical Nishita-inspired Rayleigh + Mie single-scattering sky
  vec3 computeNishitaSky(vec3 dir, vec3 sunDir) {
    float y = clamp(dir.y, -0.08, 1.0);
    float elev = max(y, 0.008);

    // Kasten-Young optical airmass approximation
    float zenithAngle = acos(clamp(elev, 0.0, 1.0));
    float airmass = 1.0 / (elev + 0.15 * pow(max(0.05, 93.885 - degrees(zenithAngle)), -1.253));
    airmass = min(airmass, 26.0);

    // Sun airmass for sunset extinction tint
    float sunElev = max(sunDir.y, 0.02);
    float sunZenith = acos(clamp(sunElev, 0.0, 1.0));
    float sunAirmass = 1.0 / (sunElev + 0.15 * pow(max(0.05, 93.885 - degrees(sunZenith)), -1.253));
    sunAirmass = min(sunAirmass, 24.0);

    // Physical Rayleigh + Mie + Ozone extinction coefficients
    vec3 betaR = vec3(0.0058, 0.0135, 0.0331) * 18.0;
    vec3 betaM = vec3(0.021) * uTurbidity;
    vec3 betaO = vec3(0.0034, 0.0048, 0.0006) * 8.5;

    vec3 tauView = (betaR + betaM * 0.55 + betaO) * airmass * 0.42;
    vec3 tauSun = (betaR + betaM * 0.72 + betaO) * sunAirmass * 0.34;
    vec3 transmittance = exp(-tauView);
    vec3 sunTransmittance = exp(-tauSun);

    float cosTheta = dot(dir, sunDir);
    float phaseR = 0.0596831 * (1.0 + cosTheta * cosTheta);
    float g = 0.76;
    float g2 = g * g;
    float phaseM = 0.0795775 * ((1.0 - g2) / pow(max(0.001, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));

    vec3 inScatterR = betaR * phaseR * (1.0 - transmittance) / max(betaR + betaM, vec3(0.0001));
    vec3 inScatterM = betaM * phaseM * (1.0 - exp(-betaM * airmass * 0.5)) * 0.42;

    // Combine physical scattering with rich golden-hour twilight artistic grading
    vec3 sunIrradiance = mix(vec3(1.0, 0.58, 0.28), vec3(1.0, 0.88, 0.68), clamp(sunElev * 3.2, 0.0, 1.0));
    vec3 physicalCol = (inScatterR * 1.9 + inScatterM * 1.45) * sunIrradiance * (0.45 + 0.95 * sunTransmittance);

    // Art-directed twilight zenith & horizon anchoring so palette matches LA Dusk / Mojave seamlessly
    float hFactor = smoothstep(0.0, 0.52, max(y, 0.0));
    float zFactor = smoothstep(0.24, 0.92, max(y, 0.0));
    vec3 baseGrad = mix(uSkyHorizon, uSkyMid, hFactor);
    baseGrad = mix(baseGrad, uSkyTop, zFactor);

    // Blend analytical Rayleigh/Mie glow over rich twilight depth
    vec3 col = mix(baseGrad * 0.78, baseGrad * 0.42 + physicalCol * 0.95, 0.68);

    // Solar aureole & horizon forward Mie bloom
    float sunDot = max(cosTheta, 0.0);
    float mieHalo = pow(sunDot, 7.0) * 0.55 + pow(sunDot, 42.0) * 0.75 + pow(sunDot, 220.0) * 0.95;
    float horizonBand = exp(-abs(y - 0.04) * 9.5);
    col += uHorizonGlow * mieHalo * (0.55 + 0.65 * horizonBand) * (1.0 + uAudioBass * 0.14);
    col += uHorizonGlow * horizonBand * 0.22;

    // Below-horizon earth bounce for clean reflection continuity
    if (y < 0.0) {
      float sub = clamp(-y * 4.0, 0.0, 1.0);
      col = mix(uSkyHorizon * 0.55, uSkyTop * 0.22, sub);
    }
    return col;
  }

  // Layered procedural volumetric sunset clouds (2 altitude shells + Beer-Powder lighting)
  vec4 evaluateVolumetricClouds(vec3 dir, vec3 sunDir) {
    if (dir.y < 0.015 || uCloudCoverage < 0.01) {
      return vec4(0.0);
    }

    // Perspective projection onto gently curved atmospheric cloud dome
    float domeInv = 1.0 / (dir.y + 0.115);
    vec2 uvBase = dir.xz * domeInv;

    // Layer 1: High backlit wispy sunset cirrus & stratus deck
    vec2 drift1 = vec2(uTime * uCloudSpeed * 0.018, -uTime * uCloudSpeed * 0.042);
    vec2 p1 = uvBase * vec2(0.55, 0.42) + drift1;
    float warp1 = cloudFbm(p1 * 0.7 + vec2(3.2, -1.8));
    float d1 = cloudFbm(p1 + vec2(warp1 * 0.65, -warp1 * 0.35));
    float cov1 = smoothstep(1.0 - uCloudCoverage * 0.82, 1.0 - uCloudCoverage * 0.18, d1);

    // Directional sun-march sample for volumetric thickness & silver-lining rim
    vec2 sunStep1 = normalize(sunDir.xz + vec2(0.0001)) * 0.16;
    float d1Sun = cloudFbm(p1 + sunStep1 + vec2(warp1 * 0.65, -warp1 * 0.35));
    float opticalDepth1 = max(0.0, d1Sun - d1) * 3.8 + cov1 * 0.65;
    float beer1 = exp(-opticalDepth1 * 1.65);
    float powder1 = 1.0 - exp(-cov1 * 3.2);

    // Layer 2: Lower dramatic sunlit cumulus shelf hugging horizon behind skyline/windmills
    vec2 drift2 = vec2(-uTime * uCloudSpeed * 0.011, -uTime * uCloudSpeed * 0.068);
    vec2 p2 = uvBase * vec2(0.85, 0.62) + drift2 + vec2(11.4, -7.2);
    float d2 = cloudFbm(p2);
    float cov2 = smoothstep(1.0 - uCloudCoverage * 0.70, 1.0 - uCloudCoverage * 0.12, d2);
    // Concentrate lower shelf in golden horizon band (y in 0.03..0.38)
    float lowerBand = smoothstep(0.015, 0.09, dir.y) * (1.0 - smoothstep(0.22, 0.56, dir.y));
    cov2 *= lowerBand;

    float d2Sun = cloudFbm(p2 + sunStep1 * 1.35);
    float beer2 = exp(-max(0.0, d2Sun - d2) * 4.4 - cov2 * 0.85);

    // Henyey-Greenstein forward scattering silver-lining around sun
    float cosTheta = max(dot(dir, sunDir), 0.0);
    float hgForward = 0.25 + 1.65 * pow(cosTheta, 5.0) + 1.15 * pow(cosTheta, 24.0);

    vec3 lit1 = mix(uCloudShadowColor, uCloudLitColor, clamp(beer1 * (0.55 + 0.55 * powder1), 0.0, 1.0));
    lit1 += uHorizonGlow * hgForward * beer1 * (0.28 + 0.22 * (1.0 - cov1));

    vec3 lit2 = mix(uCloudShadowColor * 0.72, uCloudLitColor * 1.12, clamp(beer2 * 1.15, 0.0, 1.0));
    lit2 += uHorizonGlow * hgForward * beer2 * 0.42;

    // Horizon atmospheric aerial fade so clouds melt cleanly into haze at y -> 0
    float horizonFade = smoothstep(0.015, 0.13, dir.y) * (1.0 - smoothstep(0.68, 0.96, dir.y) * 0.45);
    float alpha1 = cov1 * 0.72 * horizonFade;
    float alpha2 = cov2 * 0.78 * horizonFade;

    // Composite lower cumulus over upper cirrus
    vec3 cloudCol = mix(lit1, lit2, alpha2);
    float totalAlpha = clamp(alpha1 + alpha2 * (1.0 - alpha1), 0.0, 0.92);
    return vec4(cloudCol, totalAlpha);
  }

  // Photorealistic panoramic cloud sky dome sampling (zero zenith pinch, zero rear seam)
  vec3 samplePhotorealSkyDome(vec3 dir) {
    float az = atan(dir.x, -dir.z);
    float el = asin(clamp(dir.y, -1.0, 1.0));
    // Forward 128-deg wedge spans [0..1] cleanly; MirroredRepeatWrapping handles behind-camera seamlessly
    float u = 0.5 + az / 2.25;
    float v = clamp(el / 0.88 + 0.025, 0.008, 0.992);
    vec3 col = texture2D(uSkyTex, vec2(u, v)).rgb;

    // Smooth zenith blend near top pole to prevent any horizontal azimuth pinch
    float zenithFade = smoothstep(0.68, 1.05, el);
    if (zenithFade > 0.001) {
      vec3 zenithCol = texture2D(uSkyTex, vec2(0.5, 0.985)).rgb;
      col = mix(col, zenithCol, zenithFade);
    }

    // Gentle HDR highlight expansion so sunset clouds drive luminous AgX rolloff & stainless-steel PMREM IBL
    col *= uSkyTexExposure;
    col += max(col - vec3(0.42), vec3(0.0)) * 0.45 * (1.0 + uAudioBass * 0.08);

    // Subtle below-horizon earth bounce for clean reflection continuity
    if (dir.y < 0.0) {
      vec3 horiz = texture2D(uSkyTex, vec2(u, 0.02)).rgb * uSkyTexExposure;
      float sub = clamp(-dir.y * 3.8, 0.0, 1.0);
      col = mix(horiz * 0.58, uSkyTop * 0.22, sub);
    }
    return col;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunDir = normalize(uSunDir);
    vec3 col;

    if (uUseSkyTex > 0.5) {
      col = samplePhotorealSkyDome(dir);
    } else if (uUseNishita > 0.5) {
      col = computeNishitaSky(dir, sunDir);
      vec4 clouds = evaluateVolumetricClouds(dir, sunDir);
      col = mix(col, clouds.rgb, clouds.a);
    } else {
      // Rich spherical atmospheric night / cyber sky for Outrun, Reactor, Midgar & Tunnel
      float y = clamp(dir.y, -0.2, 1.0);
      float tMid = smoothstep(-0.02, 0.26, y);
      float tTop = smoothstep(0.18, 0.85, y);
      col = mix(uSkyHorizon, uSkyMid, tMid);
      col = mix(col, uSkyTop, tTop);

      // Subtle animated horizon airglow / neon smog scattering along -Z highway axis
      float fwdMask = pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), vec3(0.0, 0.0, -1.0)), 0.0), 2.4);
      float band = exp(-abs(y - 0.04) * 11.0);
      float shimmer = 0.92 + 0.08 * sin(uTime * 0.85 + dir.x * 4.5);
      col += uHorizonGlow * band * (0.28 + 0.42 * fwdMask) * uAirglowIntensity * shimmer * (1.0 + uAudioBass * 0.16);

      // Subtle high-altitude nocturnal cloud wisps catching neon horizon bounce
      if (uCloudCoverage > 0.01 && y > 0.02) {
        vec4 clouds = evaluateVolumetricClouds(dir, sunDir);
        col = mix(col, clouds.rgb, clouds.a * 0.42);
      }

      if (y < 0.0) {
        col = mix(uSkyHorizon * 0.45, uSkyTop * 0.2, clamp(-y * 4.5, 0.0, 1.0));
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Per-road sky & PMREM IBL profiles tailored to each of the 6 Night Drive worlds
export const ROAD_SKY_PROFILES = {
  0: {
    // OUTRUN PALMS: cinematic California coastal twilight sky + warm sunset horizon glow
    useNishita: false,
    sunDir: [0.0, 0.11, -1.0],
    horizonGlow: '#ff7d56',
    cloudCoverage: 0.34,
    cloudSpeed: 0.48,
    cloudLitColor: '#ff9672',
    cloudShadowColor: '#190b34',
    turbidity: 2.4,
    airglowIntensity: 0.92,
    envIntensity: 0.94,
    iblStrips: [
      { color: '#ff8a52', intensity: 3.1, pos: [0, 8, -28], scale: [34, 9, 1], rotX: 0 },
      { color: '#ff5292', intensity: 2.3, pos: [-16, 12, -4], scale: [2.2, 2.2, 46], rotX: 0 },
      { color: '#38d8ff', intensity: 2.4, pos: [16, 12, -4], scale: [2.2, 2.2, 46], rotX: 0 },
      { color: '#9c5cff', intensity: 1.7, pos: [0, 22, 0], scale: [18, 1.4, 42], rotX: 0 }
    ]
  },
  1: {
    // MAKO REACTOR 01: brooding emerald mako-core haze + sodium catwalk strips
    useNishita: false,
    sunDir: [0.0, 0.16, -1.0],
    horizonGlow: '#26f5b0',
    cloudCoverage: 0.34,
    cloudSpeed: 0.35,
    cloudLitColor: '#36d9a8',
    cloudShadowColor: '#051412',
    turbidity: 2.8,
    airglowIntensity: 1.05,
    envIntensity: 0.88,
    iblStrips: [
      { color: '#33ffbb', intensity: 3.4, pos: [0, 10, -28], scale: [28, 12, 1], rotX: 0 },
      { color: '#ffaa33', intensity: 2.3, pos: [-15, 11, -2], scale: [1.8, 1.8, 44], rotX: 0 },
      { color: '#22ffaa', intensity: 2.2, pos: [15, 11, -2], scale: [1.8, 1.8, 44], rotX: 0 },
      { color: '#66ffd8', intensity: 1.6, pos: [0, 21, -2], scale: [12, 1.2, 38], rotX: 0 }
    ]
  },
  2: {
    // SHINRA / MIDGAR EXPRESSWAY: industrial mako-teal skyline + warm sodium highway lamps
    useNishita: false,
    sunDir: [0.0, 0.15, -1.0],
    horizonGlow: '#20e8aa',
    cloudCoverage: 0.32,
    cloudSpeed: 0.4,
    cloudLitColor: '#48e6c2',
    cloudShadowColor: '#07171c',
    turbidity: 2.6,
    airglowIntensity: 1.0,
    envIntensity: 0.88,
    iblStrips: [
      { color: '#66ffdd', intensity: 3.0, pos: [0, 12, -28], scale: [30, 12, 1], rotX: 0 },
      { color: '#ff9e38', intensity: 2.5, pos: [-14, 10, 0], scale: [1.6, 1.6, 46], rotX: 0 },
      { color: '#ff9e38', intensity: 2.5, pos: [14, 10, 0], scale: [1.6, 1.6, 46], rotX: 0 },
      { color: '#00d698', intensity: 1.7, pos: [0, 20, -4], scale: [14, 1.2, 40], rotX: 0 }
    ]
  },
  3: {
    // THE DRIVE (LA Dusk Viaduct): Nishita physical scattering + coral-gold volumetric clouds + sodium-gold viaduct strips
    useNishita: true,
    sunDir: [0.0, 0.115, -1.0],
    horizonGlow: '#ff7e52',
    cloudCoverage: 0.62,
    cloudSpeed: 0.72,
    cloudLitColor: '#ffc478',
    cloudShadowColor: '#361238',
    turbidity: 3.6,
    airglowIntensity: 1.0,
    envIntensity: 0.94,
    iblStrips: [
      { color: '#ff8a52', intensity: 3.6, pos: [0, 8, -28], scale: [38, 12, 1], rotX: 0 },
      { color: '#ffb84d', intensity: 2.7, pos: [-13, 12, -2], scale: [2.4, 1.4, 48], rotX: 0 },
      { color: '#ffb84d', intensity: 2.7, pos: [13, 12, -2], scale: [2.4, 1.4, 48], rotX: 0 },
      { color: '#ff4884', intensity: 1.9, pos: [0, 20, 4], scale: [24, 1.2, 34], rotX: 0 }
    ]
  },
  4: {
    // WINDMILL SUNSET (Mojave Pass): Nishita blazing golden-hour scattering + dramatic fiery Mojave sunset clouds
    useNishita: true,
    sunDir: [0.0, 0.105, -1.0],
    horizonGlow: '#ff942e',
    cloudCoverage: 0.66,
    cloudSpeed: 0.92,
    cloudLitColor: '#ffda78',
    cloudShadowColor: '#4a1414',
    turbidity: 4.2,
    airglowIntensity: 1.0,
    envIntensity: 0.96,
    iblStrips: [
      { color: '#ffaa38', intensity: 3.9, pos: [0, 8, -28], scale: [40, 14, 1], rotX: 0 },
      { color: '#ff7028', intensity: 2.2, pos: [-18, 10, -4], scale: [2.2, 3.0, 44], rotX: 0 },
      { color: '#ffca52', intensity: 2.2, pos: [18, 10, -4], scale: [2.2, 3.0, 44], rotX: 0 },
      { color: '#ff5228', intensity: 1.7, pos: [0, 21, -2], scale: [26, 1.4, 36], rotX: 0 }
    ]
  },
  5: {
    // AMBIENT TUNNEL (Subsea Megatunnel): cyan + warm amber bore arch reflections & caustic bounce
    useNishita: false,
    sunDir: [0.0, 0.25, -1.0],
    horizonGlow: '#00d8ff',
    cloudCoverage: 0.0,
    cloudSpeed: 0.2,
    cloudLitColor: '#00e5ff',
    cloudShadowColor: '#020916',
    turbidity: 1.5,
    airglowIntensity: 1.15,
    envIntensity: 0.90,
    iblStrips: [
      { color: '#00c8e8', intensity: 3.4, pos: [0, 14, -26], scale: [22, 10, 1], rotX: 0 },
      { color: '#00c4e8', intensity: 2.8, pos: [-11, 10, 0], scale: [1.6, 1.6, 52], rotX: 0 },
      { color: '#ff9e24', intensity: 3.1, pos: [11, 10, 0], scale: [1.6, 1.6, 52], rotX: 0 },
      { color: '#58c8e8', intensity: 2.0, pos: [0, 16, 0], scale: [6.0, 1.2, 52], rotX: 0 }
    ]
  }
};

function createSkyUniforms(THREE, fallbackTex) {
  return {
    uTime: { value: 0 },
    uUseNishita: { value: 0 },
    uUseSkyTex: { value: 0 },
    uSkyTexExposure: { value: 1.32 },
    uSkyTex: { value: fallbackTex },
    uSunDir: { value: new THREE.Vector3(0, 0.12, -1).normalize() },
    uSkyTop: { value: new THREE.Color('#12062c') },
    uSkyMid: { value: new THREE.Color('#2a0c44') },
    uSkyHorizon: { value: new THREE.Color('#4a1568') },
    uHorizonGlow: { value: new THREE.Color('#ff5299') },
    uCloudCoverage: { value: 0.25 },
    uCloudSpeed: { value: 0.5 },
    uCloudLitColor: { value: new THREE.Color('#ffc478') },
    uCloudShadowColor: { value: new THREE.Color('#280a36') },
    uTurbidity: { value: 3.0 },
    uAudioBass: { value: 0 },
    uAirglowIntensity: { value: 1.0 }
  };
}

function applyProfileToUniforms(THREE, uniforms, mode, profile) {
  uniforms.uUseNishita.value = profile.useNishita ? 1.0 : 0.0;
  uniforms.uSunDir.value.set(profile.sunDir[0], profile.sunDir[1], profile.sunDir[2]).normalize();
  uniforms.uSkyTop.value.set(mode.skyTopHex || '#12062c');
  uniforms.uSkyMid.value.set(mode.skyMidHex || mode.skyTopHex || '#2a0c44');
  uniforms.uSkyHorizon.value.set(mode.skyHorizonHex || '#4a1568');
  uniforms.uHorizonGlow.value.set(profile.horizonGlow || mode.horizonLightHex || '#ff7744');
  uniforms.uCloudCoverage.value = profile.cloudCoverage ?? 0.3;
  uniforms.uCloudSpeed.value = profile.cloudSpeed ?? 0.6;
  uniforms.uCloudLitColor.value.set(profile.cloudLitColor || '#ffc478');
  uniforms.uCloudShadowColor.value.set(profile.cloudShadowColor || '#260b34');
  uniforms.uTurbidity.value = profile.turbidity ?? 3.2;
  uniforms.uAirglowIntensity.value = profile.airglowIntensity ?? 1.0;
}

/**
 * Creates:
 * 1) Full 3D Spherical Sky Dome (Nishita Rayleigh+Mie + Volumetric Clouds on Roads 4-5, rich atmospheric dome on Roads 1-3 & 6)
 * 2) Dynamic Procedural PMREMGenerator IBL bound to scene.environment, re-baked per road world & subtly shimmer-updated
 */
export function createSkyAndPMREMSystem({ THREE, renderer, scene }) {
  const fallbackSkyTex = new THREE.DataTexture(new Uint8Array([24, 16, 48, 255]), 1, 1);
  fallbackSkyTex.colorSpace = THREE.SRGBColorSpace;
  fallbackSkyTex.needsUpdate = true;

  // Photorealistic sky texture overrides per road mode (Mode 3: la_dusk_sky.webp, Mode 4: mojave_sunset_sky.webp)
  const modeSkyTextures = new Map();

  // 1. Main Scene 3D Sky Dome (gives planar reflection camera true inverted horizon & clouds!)
  const skyUniforms = createSkyUniforms(THREE, fallbackSkyTex);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_DOME_VERTEX,
    fragmentShader: SKY_DOME_FRAGMENT,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 28), skyMat);
  skyDome.name = 'ProceduralSkyDome';
  skyDome.renderOrder = -20;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // 2. Lightweight Dedicated Environment Scene for Dynamic PMREM IBL Baking
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileCubemapShader();

  const envScene = new THREE.Scene();
  const envSkyUniforms = createSkyUniforms(THREE, fallbackSkyTex);
  const envSkyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_DOME_VERTEX,
    fragmentShader: SKY_DOME_FRAGMENT,
    uniforms: envSkyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const envSkyDome = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), envSkyMat);
  envScene.add(envSkyDome);

  // Ground bounce plane inside PMREM scene so underside metallic reflections look grounded
  const envGroundMat = new THREE.MeshBasicMaterial({ color: 0x0a0614, side: THREE.DoubleSide });
  const envGround = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), envGroundMat);
  envGround.rotation.x = -Math.PI / 2;
  envGround.position.y = -6;
  envScene.add(envGround);

  // 4 reusable HDR light-strip cards inside envScene (create iconic highway streaks on the DeLorean!)
  const stripGeo = new THREE.BoxGeometry(1, 1, 1);
  const envStrips = Array.from({ length: 4 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1) });
    const mesh = new THREE.Mesh(stripGeo, mat);
    envScene.add(mesh);
    return { mesh, mat, baseColor: new THREE.Color(1, 1, 1), baseIntensity: 3.0, baseZ: 0 };
  });

  // Moving overhead shimmer bar for subtle live neon / sunset / tunnel sheen on brushed steel
  const shimmerBarMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 2) });
  const shimmerBar = new THREE.Mesh(new THREE.BoxGeometry(24, 0.8, 3.2), shimmerBarMat);
  shimmerBar.position.set(0, 14, -8);
  envScene.add(shimmerBar);

  let currentEnvRT = null;
  let activeProfile = ROAD_SKY_PROFILES[0];
  let activeModeIdx = 0;
  let pmremRebakeTimer = 0;
  let lastRebakeTime = 0;

  function bakePMREM(elapsed = 0, bass = 0) {
    envSkyUniforms.uTime.value = elapsed;
    envSkyUniforms.uAudioBass.value = bass;

    // Subtle animated neon/tunnel/sunset reflection movement across the stainless-steel DeLorean
    const phase = elapsed * (activeModeIdx === 5 ? 2.4 : 0.9);
    shimmerBar.position.z = Math.sin(phase) * 16.0;
    shimmerBar.position.x = Math.cos(phase * 0.65) * 5.0;
    const pulse = 1.0 + 0.16 * Math.sin(elapsed * 1.8) + bass * 0.25;
    shimmerBarMat.color.set(activeProfile.horizonGlow || '#ff8855').multiplyScalar(2.6 * pulse);

    for (let i = 0; i < envStrips.length; i++) {
      const st = envStrips[i];
      const wave = 0.92 + 0.12 * Math.sin(elapsed * 1.4 + i * 1.57) + bass * 0.15;
      st.mat.color.copy(st.baseColor).multiplyScalar(st.baseIntensity * wave);
    }

    const nextRT = pmremGenerator.fromScene(envScene, 0.035);
    scene.environment = nextRT.texture;
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = activeProfile.envIntensity ?? 1.25;
    }
    if (currentEnvRT) {
      currentEnvRT.dispose();
    }
    currentEnvRT = nextRT;
    lastRebakeTime = elapsed;
  }

  function syncSkyTextureForMode(modeIdx) {
    const tex = modeSkyTextures.get(modeIdx);
    const hasImage = Boolean(tex && tex.image && tex.image.width > 1);
    const exposure = modeIdx === 4 ? 1.38 : 1.32;
    skyUniforms.uSkyTex.value = hasImage ? tex : fallbackSkyTex;
    skyUniforms.uUseSkyTex.value = hasImage ? 1.0 : 0.0;
    skyUniforms.uSkyTexExposure.value = exposure;
    envSkyUniforms.uSkyTex.value = hasImage ? tex : fallbackSkyTex;
    envSkyUniforms.uUseSkyTex.value = hasImage ? 1.0 : 0.0;
    envSkyUniforms.uSkyTexExposure.value = exposure;
  }

  function setSkyTexture(modeIdx, tex) {
    if (!tex) return;
    modeSkyTextures.set(modeIdx, tex);
    if (activeModeIdx === modeIdx) {
      syncSkyTextureForMode(modeIdx);
      bakePMREM(skyUniforms.uTime.value, 0);
    }
  }

  function applyRoadMode(modeIdx, mode) {
    activeModeIdx = modeIdx;
    const profile = ROAD_SKY_PROFILES[modeIdx] || ROAD_SKY_PROFILES[0];
    activeProfile = profile;

    applyProfileToUniforms(THREE, skyUniforms, mode, profile);
    applyProfileToUniforms(THREE, envSkyUniforms, mode, profile);
    syncSkyTextureForMode(modeIdx);

    // Ground bounce tint
    envGroundMat.color.set(mode.roadColorHex || '#0a0814').multiplyScalar(1.35);

    // Configure HDR light strips for this world
    const stripCfgs = profile.iblStrips || [];
    for (let i = 0; i < envStrips.length; i++) {
      const st = envStrips[i];
      const cfg = stripCfgs[i];
      if (cfg) {
        st.mesh.visible = true;
        st.mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
        st.mesh.scale.set(cfg.scale[0], cfg.scale[1], cfg.scale[2]);
        st.mesh.rotation.set(cfg.rotX || 0, 0, 0);
        st.baseColor.set(cfg.color);
        st.baseIntensity = cfg.intensity;
        st.mat.color.copy(st.baseColor).multiplyScalar(st.baseIntensity);
      } else {
        st.mesh.visible = false;
      }
    }

    // Immediate crisp PMREM IBL bake on road switch!
    bakePMREM(skyUniforms.uTime.value, 0);
    pmremRebakeTimer = 0;
  }

  function update({ dt, elapsed, camera, metrics }) {
    const bass = metrics?.bass || 0;
    skyUniforms.uTime.value = elapsed;
    skyUniforms.uAudioBass.value = bass;

    // Keep spherical sky dome centered on camera so horizon never shifts parallax
    if (camera) {
      skyDome.position.set(camera.position.x, 0, camera.position.z);
    }

    // Throttled live PMREM shimmer re-bake (gentle cadence to avoid frame hitches while preserving live steel sheen)
    pmremRebakeTimer += dt;
    const interval = activeModeIdx === 5 ? 2.4 : 3.6;
    if (pmremRebakeTimer >= interval && elapsed - lastRebakeTime >= interval * 0.9) {
      pmremRebakeTimer = 0;
      bakePMREM(elapsed, bass);
    }
  }

  function dispose() {
    if (currentEnvRT) {
      currentEnvRT.dispose();
      currentEnvRT = null;
    }
    fallbackSkyTex.dispose();
    pmremGenerator.dispose();
    skyDome.geometry.dispose();
    skyMat.dispose();
    envSkyDome.geometry.dispose();
    envSkyMat.dispose();
    envGround.geometry.dispose();
    envGroundMat.dispose();
    stripGeo.dispose();
  }

  return {
    skyDome,
    skyUniforms,
    setSkyTexture,
    applyRoadMode,
    bakePMREM,
    update,
    dispose,
    getProfile: () => activeProfile
  };
}
