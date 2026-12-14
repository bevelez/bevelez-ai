// Mountain View 3D — Zero-Blender Hyper-Real Atmosphere, Optical Bay Water,
// Wet-Asphalt Cyberpunk Road Specular, GPU-Instanced Highway Traffic Ribbons & Bike God-Rays.

import { loadTextureQueued } from './engine/afterlight/net-queue.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// 1. ANALYTICAL NISHITA HORIZON COLOR (CPU match for aerial perspective fog)
// ---------------------------------------------------------------------------
export function computeNishitaHorizonColor(sunDir, nightMix, rainMix, outColor) {
  const sunElev = clamp(sunDir.y, -0.35, 1.0);
  const golden = smoothstep(0.42, 0.04, sunElev) * smoothstep(-0.18, 0.02, sunElev);
  const dayClear = smoothstep(-0.04, 0.25, sunElev);

  // Rich California coastal aerial perspective haze (blends distant ridges & valley floor smoothly into sky!)
  let r = lerp(0.05, 0.44, dayClear);
  let g = lerp(0.08, 0.56, dayClear);
  let b = lerp(0.16, 0.74, dayClear);

  // Luminous golden-lavender California coastal sunset horizon mist (matches Nishita peach-lavender horizon!)
  r = lerp(r, 0.66, golden * 0.80);
  g = lerp(g, 0.54, golden * 0.80);
  b = lerp(b, 0.56, golden * 0.76);

  // Night override (explicit night phase toggle or deep night)
  const nightR = 0.068;
  const nightG = 0.105;
  const nightB = 0.21;
  r = lerp(r, nightR, nightMix);
  g = lerp(g, nightG, nightMix);
  b = lerp(b, nightB, nightMix);

  // Coastal storm / night-rain dampening (moody slate-blue mist)
  const rainR = lerp(0.42, 0.055, nightMix);
  const rainG = lerp(0.47, 0.078, nightMix);
  const rainB = lerp(0.54, 0.135, nightMix);
  r = lerp(r, rainR, rainMix * 0.72);
  g = lerp(g, rainG, rainMix * 0.72);
  b = lerp(b, rainB, rainMix * 0.72);

  outColor.setRGB(r, g, b);
  return outColor;
}

// Shared GLSL Nishita + Mie sky evaluation snippet (used by Sky Dome, PMREM Dome & Water Reflection)
const NISHITA_GLSL_COMMON = /* glsl */ `
vec3 mvEvalNishitaSky(vec3 dir, vec3 sunDir, vec3 moonDir, float nightMix, float rainMix) {
  vec3 rd = normalize(dir);
  vec3 sDir = normalize(sunDir);
  vec3 mDir = normalize(moonDir);

  float y = max(rd.y, 0.002);
  float sunY = sDir.y;

  // Analytical optical depth (Kasten-Young airmass for Rayleigh + Mie scattering)
  float zenith = clamp(y, 0.035, 1.0);
  float zenDeg = degrees(acos(zenith));
  float optR = 1.0 / (zenith + 0.15 * pow(max(0.5, 93.885 - zenDeg), -1.253));
  optR = clamp(optR, 1.0, 14.0);

  // Sun airmass attenuation (produces natural California sunset/golden hour without LUTs)
  float sunElevClamped = clamp(sunY, -0.15, 1.0);
  float sunAir = 1.0 / max(0.08, sunElevClamped + 0.18);
  vec3 betaR = vec3(0.055, 0.128, 0.305);
  vec3 betaM = vec3(0.038, 0.042, 0.050);

  vec3 sunTrans = exp(-(betaR * 1.18 + betaM * 0.9) * min(sunAir, 9.5));
  vec3 viewExtinct = exp(-betaR * (optR - 1.0) * 0.18);
  float dayVis = smoothstep(-0.14, 0.16, sunY);
  float golden = smoothstep(0.46, 0.05, sunY) * smoothstep(-0.16, 0.03, sunY);

  float mu = dot(rd, sDir);
  float phaseR = 0.75 * (1.0 + mu * mu);
  float gMie = mix(0.74, 0.60, rainMix);
  float g2 = gMie * gMie;
  float phaseM = clamp((1.0 - g2) / pow(max(0.14, 1.0 + g2 - 2.0 * gMie * mu), 1.5) * 0.18, 0.0, 1.35);

  // Deep dramatic California Coastal Sunset / Golden-Hour Twilight sky gradient (deep cobalt zenith -> royal plum -> burning amber horizon!)
  vec3 zenithCol = mix(vec3(0.025, 0.12, 0.48), vec3(0.012, 0.032, 0.18), golden * 0.98);
  vec3 midSkyCol = mix(vec3(0.12, 0.30, 0.64), vec3(0.13, 0.085, 0.27), golden * 0.96);
  vec3 horizonCol = mix(vec3(0.38, 0.54, 0.76), vec3(0.96, 0.36, 0.09), golden * 0.98);
  float hPow = pow(1.0 - clamp(y, 0.0, 1.0), 6.4);
  float midPow = pow(1.0 - clamp(y, 0.0, 1.0), 2.5);

  vec3 daySky = mix(zenithCol * (0.86 + 0.14 * viewExtinct), midSkyCol, midPow);
  daySky = mix(daySky, horizonCol, hPow) * (0.78 + 0.22 * phaseR);
  // Saturated crimson-tangerine solar aureole tightly focused around sun azimuth (preserves rich twilight cobalt!)
  float azTight = pow(max(mu, 0.0), 4.0);
  vec3 sunScatter = mix(vec3(1.0, 0.78, 0.46), vec3(1.0, 0.34, 0.08), golden) * phaseM * (0.14 + 0.44 * azTight);
  daySky += sunScatter * (1.0 - rainMix * 0.72);

  // Crisp solar disc + tight burning-amber corona (never washes out surrounding clouds!)
  float sunDisc = smoothstep(0.99945, 0.99988, mu) * (1.0 - rainMix * 0.88);
  float sunCorona = pow(max(mu, 0.0), 52.0) * 0.42 * (1.0 - rainMix * 0.72);
  daySky += mix(vec3(1.0, 0.92, 0.78), vec3(1.0, 0.46, 0.12), golden) * (sunDisc * 3.6 + sunCorona) * dayVis;

  // Overcast coastal storm cloud tint during rain
  vec3 dayRainSky = mix(vec3(0.28, 0.34, 0.42), vec3(0.52, 0.57, 0.64), hPow);
  daySky = mix(daySky, dayRainSky, rainMix * 0.66);

  // Nocturnal Silicon Valley sky: deep indigo zenith + subtle coastal/urban glow + silver moon
  vec3 nightZenith = vec3(0.018, 0.028, 0.068);
  vec3 nightHorizon = mix(vec3(0.095, 0.135, 0.24), vec3(0.14, 0.12, 0.22), rainMix * 0.55);
  vec3 nightSky = mix(nightZenith, nightHorizon, pow(1.0 - clamp(y, 0.0, 1.0), 2.35));

  // Subtle warm urban amber/cyan marine-layer bounce near horizon at night
  float urbanGlow = exp(-max(y, 0.0) * 9.5);
  nightSky += mix(vec3(0.16, 0.12, 0.08), vec3(0.05, 0.15, 0.22), rainMix) * urbanGlow * (0.52 + 0.45 * rainMix);

  float muM = max(dot(rd, mDir), 0.0);
  float moonDisc = smoothstep(0.9995, 0.99985, muM) * (1.0 - rainMix * 0.75);
  float moonHalo = pow(muM, 26.0) * 0.24 * (1.0 - rainMix * 0.5);
  nightSky += vec3(0.76, 0.86, 1.0) * (moonDisc * 2.4 + moonHalo);

  // Below horizon ground bounce for clean reflections
  vec3 col = mix(daySky, nightSky, clamp(nightMix, 0.0, 1.0));
  if (rd.y < 0.0) {
    vec3 groundBounce = mix(
      mix(vec3(0.56, 0.55, 0.52), vec3(0.68, 0.46, 0.34), golden * 0.55),
      vec3(0.04, 0.05, 0.08),
      nightMix
    );
    col = mix(col, groundBounce, smoothstep(0.0, -0.18, rd.y));
  }
  return col;
}
`;

// ---------------------------------------------------------------------------
// 2. NISHITA SKY DOME + VOLUMETRIC BAY CLOUDS + THROTTLED DYNAMIC PMREM IBL
// ---------------------------------------------------------------------------
export function createNishitaSkySystem({ THREE, scene, renderer }) {
  // 1x1 neutral fallback texture so shader uniforms are always WebGL-complete
  const neutralSkyTex = new THREE.DataTexture(new Uint8Array([180, 165, 145, 255]), 1, 1, THREE.RGBAFormat);
  neutralSkyTex.needsUpdate = true;

  const skyUniforms = {
    uSunDir: { value: new THREE.Vector3(0.35, 0.65, 0.67).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.62, 0.67, 0.41).normalize() },
    uNight: { value: 0.0 },
    uRain: { value: 0.0 },
    uTime: { value: 0.0 },
    uGoldenSkyTex: { value: neutralSkyTex },
    uHasGoldenSky: { value: 0.0 },
  };

  let goldenSkyLoaded = false;
  if (typeof THREE.TextureLoader === 'function') {
    loadTextureQueued('./assets/temple-v2/tex/golden_cathedral_sky.webp', {
      srgb: true,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      onLoad: (tex) => {
        skyUniforms.uGoldenSkyTex.value = tex;
        skyUniforms.uHasGoldenSky.value = 1.0;
        if (pmremMat?.uniforms) {
          pmremMat.uniforms.uGoldenSkyTex.value = tex;
          pmremMat.uniforms.uHasGoldenSky.value = 1.0;
        }
        goldenSkyLoaded = true;
        // Force immediate PMREM refresh on next update
        lastBakeTime = -999;
      },
    });
  }

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform float uNight;
      uniform float uRain;
      uniform float uTime;
      uniform sampler2D uGoldenSkyTex;
      uniform float uHasGoldenSky;
      varying vec3 vDir;

      ${NISHITA_GLSL_COMMON}

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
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

      float fbmClouds(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 5; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.04 + vec2(13.1, 7.7);
          a *= 0.5;
        }
        return v;
      }

      float phaseHG(float mu, float g) {
        float g2 = g * g;
        return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.08, 1.0 + g2 - 2.0 * g * mu), 1.5));
      }

      void main() {
        vec3 rd = normalize(vDir);
        vec3 col = mvEvalNishitaSky(rd, uSunDir, uMoonDir, uNight, uRain);

        // Keep procedural California twilight sky pure & high-contrast (minimal pano accent so clouds pop!)
        if (uHasGoldenSky > 0.5 && rd.y > 0.02) {
          float sunAz = atan(uSunDir.x, -uSunDir.z);
          float viewAz = atan(rd.x, -rd.z) - sunAz;
          vec2 eqUv = vec2(fract(viewAz / 6.2831853 + 0.5), clamp(asin(clamp(rd.y, -1.0, 1.0)) / 3.14159265 + 0.5, 0.01, 0.99));
          vec3 panoCol = texture2D(uGoldenSkyTex, eqUv).rgb;
          float goldenAmt = smoothstep(0.55, 0.08, uSunDir.y) * (1.0 - uNight);
          float panoBlend = (1.0 - uNight) * (1.0 - uRain * 0.85) * smoothstep(0.02, 0.18, rd.y) * mix(0.08, 0.06, goldenAmt);
          col = mix(col, panoCol * 0.78, panoBlend);
        }

        // Dramatic Sculpted SF Bay Coastal Cumulus & Sunset Lenticular Cloud Banks
        // High-contrast dark slate-indigo undersides + blazing burnt-amber/coral backlit silver linings!
        if (rd.y > 0.012) {
          float planeT = 1.0 / (rd.y + 0.12);
          vec2 wind = vec2(uTime * 0.006, -uTime * 0.003);
          vec2 uv1 = rd.xz * planeT * 0.34 + wind;
          vec2 uv2 = rd.xz * planeT * 0.78 - wind * 1.25;

          float c1 = fbmClouds(uv1);
          float c2 = fbmClouds(uv2 + vec2(c1 * 0.62, -c1 * 0.44));
          float billow = c1 * 0.62 + c2 * 0.46;
          float coverage = mix(0.44, 0.28, uRain);
          float density = smoothstep(coverage, coverage + 0.24, billow);

          // Sweeping coastal stratus & sunlit high cirrus ribbons right above the Santa Cruz ridges
          vec2 uvStr = rd.xz * (1.0 / (rd.y + 0.15)) * vec2(0.28, 0.72) + wind * 0.45;
          float stratus = smoothstep(0.46, 0.76, fbmClouds(uvStr)) * smoothstep(0.32, 0.05, rd.y) * 0.78;
          density = clamp(max(density, stratus), 0.0, 1.0);

          // Visible right down to the Santa Cruz mountain horizon
          float horizonFade = smoothstep(0.012, 0.058, rd.y);
          density *= horizonFade;

          // Strong directional sunset rim lighting vs deep moody slate-violet cloud bellies
          vec3 lightDir = normalize(mix(uSunDir, uMoonDir, uNight));
          float muCloud = dot(rd, lightDir);
          float hgFwd = phaseHG(muCloud, 0.72) * 0.62 + phaseHG(muCloud, 0.25) * 0.38;
          float rimMask = smoothstep(0.95, 0.25, density) * smoothstep(0.05, 0.45, density);
          float silverLining = clamp(hgFwd * 0.85, 0.0, 1.65) * (0.35 + 0.95 * rimMask);
          float edgeLit = fbmClouds(uv1 + lightDir.xz * 0.11);
          float selfShadow = clamp(0.48 - (edgeLit - c1) * 3.4, 0.08, 1.0);

          float golden = smoothstep(0.46, 0.04, uSunDir.y) * (1.0 - uNight);
          vec3 cloudBrightDay = mix(vec3(0.92, 0.90, 0.88), vec3(1.0, 0.54, 0.18), golden * 0.98);
          vec3 cloudDarkDay = mix(vec3(0.24, 0.32, 0.48), vec3(0.085, 0.075, 0.175), golden * 0.96);
          cloudBrightDay = mix(cloudBrightDay, vec3(0.36, 0.42, 0.50), uRain * 0.74);
          cloudDarkDay = mix(cloudDarkDay, vec3(0.11, 0.14, 0.21), uRain * 0.78);

          vec3 cloudBrightNight = mix(vec3(0.16, 0.24, 0.42), vec3(0.11, 0.16, 0.28), uRain);
          vec3 cloudDarkNight = mix(vec3(0.025, 0.038, 0.095), vec3(0.02, 0.032, 0.078), uRain);

          vec3 cBright = mix(cloudBrightDay, cloudBrightNight, uNight);
          vec3 cDark = mix(cloudDarkDay, cloudDarkNight, uNight);

          vec3 cloudCol = mix(cDark, cBright, pow(selfShadow, 1.35));
          vec3 silverCol = mix(
            mix(vec3(1.0, 0.90, 0.74), vec3(1.0, 0.48, 0.12), golden),
            vec3(0.48, 0.68, 1.0),
            uNight
          );
          cloudCol += silverCol * silverLining * (0.95 * (1.0 - uRain * 0.58));

          col = mix(col, cloudCol, density * mix(0.92, 0.96, uRain));
        }

        // Tight coastal valley-floor horizon glow (stays strictly at rd.y < 0.03 so clouds stay crisp!)
        float mistBand = exp(-abs(rd.y - 0.008) * 32.0);
        float mistWave = 0.60 + 0.40 * sin(atan(rd.z, rd.x) * 5.0 + uTime * 0.08);
        vec3 mistCol = mix(
          mix(vec3(0.54, 0.60, 0.72), vec3(0.82, 0.38, 0.18), smoothstep(0.44, 0.05, uSunDir.y) * 0.88),
          mix(vec3(0.08, 0.12, 0.22), vec3(0.06, 0.12, 0.22), uRain),
          uNight
        );
        col = mix(col, mistCol, mistBand * mistWave * mix(0.24, 0.44, uRain));

        gl_FragColor = vec4(clamp(max(col, vec3(0.0)), vec3(0.0), vec3(18.0)), 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(32000, 48, 28), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -20;
  scene.add(skyMesh);

  // Lightweight SF Bay coastal ground-mist veil floating gently over Shoreline & North Bay
  const mistUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uRain: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.35, 0.65, 0.67).normalize() },
    uColor: { value: new THREE.Color('#dfe8f3') },
  };
  const bayMistMat = new THREE.ShaderMaterial({
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uNight;
      uniform float uRain;
      uniform vec3 uSunDir;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vWPos;

      float h21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 19.19);
        return fract(p.x * p.y);
      }
      float vn(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      void main() {
        vec2 p = vWPos.xz * 0.00075 + vec2(uTime * 0.008, -uTime * 0.004);
        float n = vn(p) * 0.6 + vn(p * 2.1 + 4.3) * 0.4;
        float radial = 1.0 - smoothstep(0.15, 0.5, length(vUv - 0.5));
        float camFade = smoothstep(140.0, 700.0, length(cameraPosition - vWPos));
        float alpha = smoothstep(0.36, 0.85, n) * radial * camFade * mix(0.16, 0.34, uRain);
        float golden = smoothstep(0.45, 0.06, uSunDir.y) * (1.0 - uNight);
        vec3 col = mix(uColor, vec3(1.0, 0.82, 0.62), golden * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const bayMistMesh = new THREE.Mesh(new THREE.PlaneGeometry(7600, 4200), bayMistMat);
  bayMistMesh.rotation.x = -Math.PI / 2;
  // Positioned over North Bay / Shoreline Lake / Moffett wetlands (north = -z)
  bayMistMesh.position.set(1100, 26, -3450);
  bayMistMesh.renderOrder = 4;
  scene.add(bayMistMesh);

  // Dynamic Procedural PMREM IBL generator (re-baked throttled on sun/phase/rain shifts)
  let pmremGen = null;
  let pmremScene = null;
  let pmremMat = null;
  let envRT = null;
  let lastBakeTime = -999;
  let lastBakeNight = -1;
  let lastBakeRain = -1;
  const lastBakeSun = new THREE.Vector3();

  if (renderer?.capabilities && typeof THREE.PMREMGenerator === 'function') {
    pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader?.();
    pmremScene = new THREE.Scene();
    pmremMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: skyUniforms.uSunDir.value.clone() },
        uMoonDir: { value: skyUniforms.uMoonDir.value.clone() },
        uNight: { value: 0.0 },
        uRain: { value: 0.0 },
        uGoldenSkyTex: { value: skyUniforms.uGoldenSkyTex.value },
        uHasGoldenSky: { value: skyUniforms.uHasGoldenSky.value },
      },
      side: THREE.BackSide,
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
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;
        uniform float uNight;
        uniform float uRain;
        uniform sampler2D uGoldenSkyTex;
        uniform float uHasGoldenSky;
        varying vec3 vDir;
        ${NISHITA_GLSL_COMMON}
        void main() {
          vec3 rd = normalize(vDir);
          vec3 col = mvEvalNishitaSky(rd, uSunDir, uMoonDir, uNight, uRain);
          if (uHasGoldenSky > 0.5 && rd.y > -0.05) {
            float sunAz = atan(uSunDir.x, -uSunDir.z);
            float viewAz = atan(rd.x, -rd.z) - sunAz;
            vec2 eqUv = vec2(fract(viewAz / 6.2831853 + 0.5), clamp(asin(clamp(rd.y, -1.0, 1.0)) / 3.14159265 + 0.5, 0.01, 0.99));
            vec3 panoCol = texture2D(uGoldenSkyTex, eqUv).rgb;
            float goldenAmt = smoothstep(0.55, 0.08, uSunDir.y) * (1.0 - uNight);
            float panoBlend = (1.0 - uNight) * (1.0 - uRain * 0.72) * smoothstep(-0.04, 0.10, rd.y) * mix(0.32, 0.58, goldenAmt);
            col = mix(col, panoCol * 1.15, panoBlend);
          }
          // Add subtle warm-city neon horizon band at night so glass & wet streets shimmer richly
          float h = exp(-abs(rd.y) * 8.0);
          col += mix(vec3(0.45, 0.30, 0.14), vec3(0.18, 0.42, 0.62), uRain) * h * uNight * (0.45 + 0.55 * uRain);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const pmremDome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), pmremMat);
    pmremScene.add(pmremDome);
  }

  function bakePmrem(sunDir, moonDir, nightMix, rainMix, elapsed) {
    if (!pmremGen || !pmremScene || !pmremMat) return;
    pmremMat.uniforms.uSunDir.value.copy(sunDir);
    pmremMat.uniforms.uMoonDir.value.copy(moonDir);
    pmremMat.uniforms.uNight.value = nightMix;
    pmremMat.uniforms.uRain.value = rainMix;
    const nextRt = pmremGen.fromScene(pmremScene, 0.04);
    scene.environment = nextRt.texture;
    if (envRT) envRT.dispose();
    envRT = nextRt;
    lastBakeTime = elapsed;
    lastBakeNight = nightMix;
    lastBakeRain = rainMix;
    lastBakeSun.copy(sunDir);
  }

  const tmpFogColor = new THREE.Color();

  return {
    mesh: skyMesh,
    mistMesh: bayMistMesh,
    uniforms: skyUniforms,
    update({ camera, sunDir, moonDir, nightMix, rainMix, elapsed, forceBake = false }) {
      skyMesh.position.copy(camera.position);
      skyUniforms.uSunDir.value.copy(sunDir);
      skyUniforms.uMoonDir.value.copy(moonDir);
      skyUniforms.uNight.value = nightMix;
      skyUniforms.uRain.value = rainMix;
      skyUniforms.uTime.value = elapsed;

      computeNishitaHorizonColor(sunDir, nightMix, rainMix, tmpFogColor);
      mistUniforms.uTime.value = elapsed;
      mistUniforms.uNight.value = nightMix;
      mistUniforms.uRain.value = rainMix;
      mistUniforms.uSunDir.value.copy(sunDir);
      mistUniforms.uColor.value.copy(tmpFogColor);

      const sunChanged = lastBakeSun.lengthSq() < 0.1 || lastBakeSun.dot(sunDir) < 0.9994;
      const stateChanged =
        Math.abs(nightMix - lastBakeNight) > 0.035 ||
        Math.abs(rainMix - lastBakeRain) > 0.04 ||
        sunChanged;

      if (forceBake || (goldenSkyLoaded && lastBakeTime < -100) || (stateChanged && elapsed - lastBakeTime >= 0.28)) {
        bakePmrem(sunDir, moonDir, nightMix, rainMix, elapsed);
      }

      return tmpFogColor;
    },
    get environmentRT() {
      return envRT;
    },
  };
}

// ---------------------------------------------------------------------------
// 3. SHORELINE DISTANCE FIELD TEXTURE + OPTICAL GERSTNER BAY WATER SHADER
// ---------------------------------------------------------------------------
function buildShorelineDistanceTexture(THREE, bounds, waterPolys) {
  const S = 512;
  const x0 = bounds[0] - 200;
  const y0 = bounds[1] - 200;
  const x1 = bounds[2] + 200;
  const y1 = bounds[3] + 200;
  const gw = Math.max(1, x1 - x0);
  const gh = Math.max(1, y1 - y0);

  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#fff';

  const toPxX = (mx) => ((mx - x0) / gw) * S;
  const toPxY = (my) => ((y1 - my) / gh) * S;

  for (const poly of waterPolys) {
    if (!poly.p || poly.p.length < 6) continue;
    ctx.beginPath();
    for (let i = 0; i < poly.p.length; i += 2) {
      const px = toPxX(poly.p[i] / 10);
      const py = toPxY(poly.p[i + 1] / 10);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  const img = ctx.getImageData(0, 0, S, S).data;
  const dist = new Float32Array(S * S);
  const INF = 1e6;

  // Initialize: 0 outside water (shoreline), INF inside water
  for (let i = 0; i < S * S; i++) {
    dist[i] = img[i * 4] > 128 ? INF : 0;
  }

  // Exact 2-pass Chamfer distance transform (< 6ms on 512x512!)
  const D1 = 1.0;
  const D2 = 1.41421356;
  for (let y = 1; y < S - 1; y++) {
    const row = y * S;
    const prev = (y - 1) * S;
    for (let x = 1; x < S - 1; x++) {
      let d = dist[row + x];
      if (d === 0) continue;
      d = Math.min(d, dist[row + x - 1] + D1);
      d = Math.min(d, dist[prev + x] + D1);
      d = Math.min(d, dist[prev + x - 1] + D2);
      d = Math.min(d, dist[prev + x + 1] + D2);
      dist[row + x] = d;
    }
  }
  for (let y = S - 2; y >= 1; y--) {
    const row = y * S;
    const next = (y + 1) * S;
    for (let x = S - 2; x >= 1; x--) {
      let d = dist[row + x];
      if (d === 0) continue;
      d = Math.min(d, dist[row + x + 1] + D1);
      d = Math.min(d, dist[next + x] + D1);
      d = Math.min(d, dist[next + x - 1] + D2);
      d = Math.min(d, dist[next + x + 1] + D2);
      dist[row + x] = d;
    }
  }

  // Normalize: ~7 pixels (~120m) = 1.0 deep water
  const rgba = new Uint8Array(S * S * 4);
  const maxPxDist = 8.5;
  for (let i = 0; i < S * S; i++) {
    const v = Math.round(clamp(dist[i] / maxPxDist, 0, 1) * 255);
    rgba[i * 4] = v;
    rgba[i * 4 + 1] = v;
    rgba[i * 4 + 2] = v;
    rgba[i * 4 + 3] = 255;
  }

  const tex = new THREE.DataTexture(rgba, S, S, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.needsUpdate = true;

  return {
    texture: tex,
    boundsVec4: new THREE.Vector4(x0, y0, 1 / gw, 1 / gh),
  };
}

export function createGerstnerWaterMaterial({ THREE, bounds, waterPolys, dayDeep, dayShallow, nightDeep, nightShallow }) {
  const shoreField = buildShorelineDistanceTexture(THREE, bounds, waterPolys);

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uRain: { value: 0 },
      uDeep: { value: new THREE.Color(dayDeep) },
      uShallow: { value: new THREE.Color(dayShallow) },
      uSunDir: { value: new THREE.Vector3(0.35, 0.65, 0.67).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.62, 0.67, 0.41).normalize() },
      uShoreTex: { value: shoreField.texture },
      uShoreBounds: { value: shoreField.boundsVec4 },
    },
  ]);

  const mat = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -0.25,
    polygonOffsetUnits: -10,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      #include <fog_pars_fragment>

      uniform float uTime;
      uniform float uNight;
      uniform float uRain;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform sampler2D uShoreTex;
      uniform vec4 uShoreBounds;

      varying vec3 vWPos;

      ${NISHITA_GLSL_COMMON}

      float whash(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float wnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(whash(i), whash(i + vec2(1.0, 0.0)), u.x),
          mix(whash(i + vec2(0.0, 1.0)), whash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      // Multi-octave directional Gerstner wave height + analytical slope gradient
      vec3 evalGerstnerWaves(vec2 p, float t, float windBoost) {
        vec2 grad = vec2(0.0);
        float h = 0.0;

        // 6 directional Bay-wind Gerstner wave trains (macro swells + medium chop + fine ripples)
        vec2 dirs[6];
        dirs[0] = vec2(0.86, 0.51);
        dirs[1] = vec2(0.42, -0.91);
        dirs[2] = vec2(-0.78, 0.62);
        dirs[3] = vec2(0.95, -0.31);
        dirs[4] = vec2(-0.34, -0.94);
        dirs[5] = vec2(0.66, 0.75);

        float freqs[6];
        freqs[0] = 0.032;
        freqs[1] = 0.064;
        freqs[2] = 0.135;
        freqs[3] = 0.27;
        freqs[4] = 0.54;
        freqs[5] = 1.15;

        float amps[6];
        amps[0] = 0.72 * windBoost;
        amps[1] = 0.46 * windBoost;
        amps[2] = 0.28 * windBoost;
        amps[3] = 0.16 * windBoost;
        amps[4] = 0.095 * windBoost;
        amps[5] = 0.052 * windBoost;

        float speeds[6];
        speeds[0] = 0.95;
        speeds[1] = 1.25;
        speeds[2] = 1.65;
        speeds[3] = 2.15;
        speeds[4] = 2.75;
        speeds[5] = 3.4;

        for (int i = 0; i < 6; i++) {
          float ph = dot(p, dirs[i]) * freqs[i] + t * speeds[i] + float(i) * 1.7;
          float s = sin(ph);
          float c = cos(ph);
          // Trochoidal crest sharpening
          float crest = amps[i] * (s + 0.30 * sin(2.0 * ph));
          h += crest;
          float dPh = amps[i] * freqs[i] * (c + 0.60 * cos(2.0 * ph));
          grad += dirs[i] * dPh;
        }

        // Fine capillary FBM ripple shimmer
        float cap1 = wnoise(p * 0.24 + vec2(t * 0.55, -t * 0.42));
        float cap2 = wnoise(p * 0.68 - vec2(t * 0.85, t * 0.65));
        grad += vec2(cap1 - 0.5, cap2 - 0.5) * (0.18 * windBoost);

        return vec3(grad.x, grad.y, h);
      }

      // Concentric raindrop ripple normal perturbation on water surface
      vec2 rainRippleNormal(vec2 p, float t) {
        vec2 cell = floor(p * 0.32);
        vec2 f = fract(p * 0.32) - 0.5;
        float h = whash(cell);
        float age = fract(t * 1.45 + h);
        vec2 center = (vec2(whash(cell + 17.3), whash(cell + 41.9)) - 0.5) * 0.45;
        vec2 d = f - center;
        float dist = length(d);
        float radius = age * 0.48;
        float ring = exp(-pow((dist - radius) * 16.0, 2.0)) * (1.0 - age);
        float slope = cos((dist - radius) * 44.0) * ring;
        return dist > 0.001 ? (d / dist) * slope * 0.24 : vec2(0.0);
      }

      void main() {
        vec2 p = vWPos.xz;
        float t = uTime;
        float camDist = length(cameraPosition - vWPos);

        // Sample baked shoreline distance field (0 = exact bank, 1 = deep Bay)
        vec2 shoreUv = vec2(
          (vWPos.x - uShoreBounds.x) * uShoreBounds.z,
          1.0 - ((-vWPos.z) - uShoreBounds.y) * uShoreBounds.w
        );
        float shoreDist = texture2D(uShoreTex, clamp(shoreUv, vec2(0.002), vec2(0.998))).r;

        // Attenuate high-frequency wave aliasing smoothly at grazing angles & extreme map distances (ZERO moire!)
        vec3 V0 = normalize(cameraPosition - vWPos);
        float grazeAtten = smoothstep(0.03, 0.26, max(V0.y, 0.0));
        float distAtten = (1.0 / (1.0 + camDist * 0.00055)) * (0.28 + 0.72 * grazeAtten);
        float windBoost = (0.72 + 0.28 * grazeAtten) * (1.0 + uRain * 0.45);
        vec3 wave = evalGerstnerWaves(p, t, windBoost);
        vec2 slope = wave.xy * (0.72 * distAtten);

        if (uRain > 0.02) {
          slope += rainRippleNormal(p, t) * uRain * distAtten * 1.35;
        }

        vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 L = normalize(mix(uSunDir, uMoonDir, uNight));

        // Schlick Fresnel (F0 = 0.02 for optical water)
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 4.6);

        // Beer-Lambert jewel-tone twilight coastal water (rich dark indigo-sapphire mirror, ZERO flat bright cyan!)
        float depthCurve = smoothstep(0.02, 0.65, shoreDist);
        vec3 shallowCol = mix(uShallow * vec3(0.22, 0.42, 0.50), vec3(0.016, 0.058, 0.098), (1.0 - uNight) * 0.78);
        vec3 deepCol = mix(uDeep * vec3(0.14, 0.28, 0.46), vec3(0.006, 0.024, 0.072), 0.65 + 0.30 * uNight);
        vec3 waterBody = mix(shallowCol, deepCol, depthCurve);
        // Darkened damp soil/reed shoreline bank AO rim right at the water's edge (grounds pond recessed in earth bank!)
        float bankAO = mix(0.26, 1.0, smoothstep(0.0, 0.18, shoreDist));
        waterBody *= bankAO;

        // Subsurface sunlit emerald crest scattering (subtle in golden hour)
        float sss = pow(clamp(dot(V, -L + N * 0.4), 0.0, 1.0), 3.6) * max(0.0, wave.z + 0.35);
        vec3 sssCol = mix(vec3(0.02, 0.18, 0.22), vec3(0.02, 0.08, 0.16), uNight);
        waterBody += sssCol * sss * (0.20 * (1.0 - uRain * 0.45));

        // Smooth silky Golden-Hour Twilight Sky Mirror Reflection (eliminates chunky white cloud blotches on lagoons!)
        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.06);
        vec3 rawRefl = min(mvEvalNishitaSky(R, uSunDir, uMoonDir, uNight, uRain), vec3(0.88));
        vec3 calmTwilight = mix(vec3(0.14, 0.20, 0.34), vec3(0.46, 0.28, 0.22), smoothstep(0.32, 0.06, R.y) * (1.0 - uNight));
        vec3 skyRefl = mix(calmTwilight, rawRefl, 0.52) * 0.56;

        vec3 col = mix(waterBody, skyRefl * bankAO, clamp(fresnel * 0.62 + 0.08, 0.0, 0.68));

        // Razor-tight golden sunset water glitter + subtle amber reflection ribbon (never washes ponds out white!)
        vec3 H = normalize(L + V);
        float ndoth = max(dot(N, H), 0.0);
        float golden = smoothstep(0.46, 0.05, uSunDir.y) * (1.0 - uNight);
        vec3 glintCol = mix(
          mix(vec3(1.0, 0.90, 0.76), vec3(1.0, 0.52, 0.16), golden),
          vec3(0.62, 0.78, 1.0),
          uNight
        );
        float specTight = pow(ndoth, 360.0) * 2.4;
        float specBroad = pow(ndoth, 58.0) * 0.12;
        col += glintCol * (specTight + specBroad) * mix(1.0, 0.48, uNight) * (1.0 - uRain * 0.5);

        // Calm Silicon Valley lagoons & bayfront have serene glassy dark reflections (zero cartoon white foam ovals!)
        float foamNoise = wnoise(p * 0.22 + vec2(t * 0.35, -t * 0.28)) * 0.65
                        + wnoise(p * 0.58 - vec2(t * 0.42, t * 0.31)) * 0.35;
        float shoreEdge = (1.0 - smoothstep(0.06, 0.16, shoreDist)) * smoothstep(0.035, 0.085, shoreDist);
        float foamMask = smoothstep(0.58, 0.90, shoreEdge * foamNoise) * smoothstep(1800.0, 450.0, camDist);
        vec3 foamCol = mix(vec3(0.18, 0.24, 0.30), vec3(0.05, 0.08, 0.14), uNight);
        col = mix(col, foamCol, clamp(foamMask * 0.18, 0.0, 0.18));

        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `,
  });

  // Expose day/night color references so phase interpolation updates uDeep / uShallow seamlessly
  mat.userData.dayDeep = new THREE.Color(dayDeep);
  mat.userData.nightDeep = new THREE.Color(nightDeep);
  mat.userData.dayShallow = new THREE.Color(dayShallow);
  mat.userData.nightShallow = new THREE.Color(nightShallow);

  return mat;
}

// ---------------------------------------------------------------------------
// 4. WET-ASPHALT PBR (2K WebP la_asphalt_albedo / -n / -r / puddle_mask) ROAD SHADER
// ---------------------------------------------------------------------------
export function applyWetRoadShader(mat, sharedRoadUniforms, { tier = 're', cacheKey = 'mv-wet-road-pbr', asphaltPBR = null } = {}) {
  if (!mat) return mat;
  const isArterial = tier === 'mw' || tier === 'mwl' || tier === 'tr' || tier === 'trl' || tier === 'pr' || tier === 'prl';
  const neonBoost = isArterial ? 1.0 : tier === 'se' || tier === 'te' ? 0.68 : 0.38;

  mat.envMapIntensity = isArterial ? 2.15 : 1.45;
  mat.customProgramCacheKey = () => `${cacheKey}-${isArterial ? 'art' : 'loc'}-${asphaltPBR ? 'pbr' : 'proc'}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRain = sharedRoadUniforms.uRain;
    shader.uniforms.uNight = sharedRoadUniforms.uNight;
    shader.uniforms.uTime = sharedRoadUniforms.uTime;
    shader.uniforms.uSunDir = sharedRoadUniforms.uSunDir;
    shader.uniforms.uNeonBoost = { value: neonBoost };
    const roadTierId = (tier === 'mw' || tier === 'mwl' || tier === 'tr' || tier === 'trl' || tier === 'pr' || tier === 'prl') ? 2.0 : (tier === 'se' || tier === 'sel' || tier === 'te' || tier === 'tel') ? 1.0 : 0.0;
    shader.uniforms.uRoadTier = { value: roadTierId };
    if (asphaltPBR) {
      shader.uniforms.tAsphaltAlbedo = asphaltPBR.albedoUniform;
      shader.uniforms.tAsphaltNormal = asphaltPBR.normalUniform;
      shader.uniforms.tAsphaltRough = asphaltPBR.roughUniform;
      shader.uniforms.tAsphaltPuddle = asphaltPBR.puddleUniform;
      shader.uniforms.uHasAsphaltPBR = asphaltPBR.readyUniform;
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRoadWPos;
        varying vec2 vRoadUv;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vRoadWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vRoadUv = uv;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uRain;
        uniform float uNight;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform float uNeonBoost;
        uniform float uRoadTier;
        ${asphaltPBR ? `
        uniform sampler2D tAsphaltAlbedo;
        uniform sampler2D tAsphaltNormal;
        uniform sampler2D tAsphaltRough;
        uniform sampler2D tAsphaltPuddle;
        uniform float uHasAsphaltPBR;` : ''}
        varying vec3 vRoadWPos;
        varying vec2 vRoadUv;

        float rHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float rNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(rHash(i), rHash(i + vec2(1.0, 0.0)), u.x),
            mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float rFbm(vec2 p) {
          return rNoise(p) * 0.56 + rNoise(p * 2.13 + vec2(11.3, 5.7)) * 0.30 + rNoise(p * 4.5 + vec2(3.1, 19.2)) * 0.14;
        }
        vec2 rRainRipples(vec2 p, float t) {
          vec2 cell = floor(p * 0.45);
          vec2 f = fract(p * 0.45) - 0.5;
          float rnd = rHash(cell);
          float age = fract(t * 1.7 + rnd);
          vec2 ctr = (vec2(rHash(cell + 7.1), rHash(cell + 29.3)) - 0.5) * 0.4;
          vec2 d = f - ctr;
          float dist = length(d);
          float rad = age * 0.44;
          float env = exp(-pow((dist - rad) * 18.0, 2.0)) * (1.0 - age);
          float w = cos((dist - rad) * 48.0) * env;
          return dist > 0.001 ? (d / dist) * w : vec2(0.0);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float roadCamD = length(cameraPosition - vRoadWPos);
        float pbrFade = 1.0 - smoothstep(450.0, 2400.0, roadCamD);
        // Crisp continuous rain-slicked obsidian asphalt (NEVER grey/black blotchy camouflage!)
        float mvWet = clamp(max(uRain, uNight * 0.38), 0.0, 1.0);
        float mvPuddleN = rFbm(vRoadWPos.xz * 0.024) * 0.7 + rNoise(vRoadWPos.xz * 0.085) * 0.3;
        float mvPbrRough = 0.86;
        ${asphaltPBR ? `
        vec2 roadPbrUv = vRoadWPos.xz * 0.095;
        if (uHasAsphaltPBR > 0.5) {
          vec3 asphTex = texture2D(tAsphaltAlbedo, roadPbrUv).rgb;
          float asphLuma = dot(asphTex, vec3(0.299, 0.587, 0.114));
          float pudMaskTex = texture2D(tAsphaltPuddle, vRoadWPos.xz * 0.028).r;
          mvPuddleN = mix(mvPuddleN, pudMaskTex, 0.42);
          mvPbrRough = texture2D(tAsphaltRough, roadPbrUv).g;
          // Crisp California charcoal asphalt PBR with mineral aggregate grit + subtle tier tint
          float gritMod = mix(0.80, 1.18, clamp(asphLuma * 2.35, 0.0, 1.0));
          vec3 darkAsph = asphTex * mix(1.05, 0.62, uNight) * mix(vec3(1.0), diffuseColor.rgb * 1.35, 0.22);
          float closeAsphaltBlend = pbrFade * mix(0.68, 0.78, uNight);
          diffuseColor.rgb = mix(diffuseColor.rgb * gritMod, darkAsph, closeAsphaltBlend);
        } else {
          float mvGrain = rNoise(vRoadWPos.xz * 0.75);
          diffuseColor.rgb *= 0.96 + 0.08 * mvGrain;
        }` : `
        float mvGrain = rNoise(vRoadWPos.xz * 0.75);
        diffuseColor.rgb *= 0.96 + 0.08 * mvGrain;`}
        float mvPuddle = smoothstep(0.54 - mvWet * 0.16, 0.66 - mvWet * 0.12, mvPuddleN);
        // Uniform rain-soaked dark obsidian tarmac with subtly glossier mirror pools (zero camo contrast!)
        diffuseColor.rgb *= mix(1.0, mix(0.42, 0.22, mvPuddle), mvWet);

        // Crisp California urban asphalt markings: concrete sidewalk curbs, double-yellow arterials, dashed lanes & zebra crosswalks!
        float ru = clamp(vRoadUv.x, 0.0, 1.0);
        float rv = vRoadUv.y;
        float markFade = 1.0 - smoothstep(260.0, 1350.0, roadCamD);
        // Subtle darker asphalt tire-wear tracks along each travel lane
        float tireTrack = exp(-pow((abs(ru - 0.5) - 0.24) * 14.0, 2.0));
        diffuseColor.rgb *= 1.0 - 0.12 * tireTrack * markFade;
        // Raised pale concrete sidewalk curbs framing both road edges
        float curbMask = smoothstep(0.085, 0.045, ru) + smoothstep(0.915, 0.955, ru);
        vec3 curbCol = mix(vec3(0.44, 0.45, 0.46), vec3(0.18, 0.20, 0.25), uNight);
        diffuseColor.rgb = mix(diffuseColor.rgb, curbCol, clamp(curbMask, 0.0, 1.0) * 0.85 * markFade);
        // Double-yellow centerlines on primary/secondary/tertiary arterials (Castro St, Shoreline Blvd)
        float distC = abs(ru - 0.5);
        float dblYellow = step(0.5, uRoadTier) * (smoothstep(0.022, 0.014, abs(distC - 0.019))) * step(0.10, ru) * step(ru, 0.90);
        // Dashed white lane dividers on multi-lane highways & arterials + subtle residential centerline dashes
        float dashOn = step(0.45, fract(rv / 11.0));
        float laneDash = step(1.5, uRoadTier) * smoothstep(0.016, 0.008, abs(distC - 0.22)) * dashOn;
        float resDash = (1.0 - step(0.5, uRoadTier)) * smoothstep(0.018, 0.010, distC) * step(0.62, fract(rv / 9.5)) * 0.55;
        // Crisp white zebra crosswalk stripes near periodic block intervals on arterial & Downtown streets
        float xwalkZone = step(0.5, uRoadTier) * step(0.945, fract(rv / 120.0)) * step(0.12, ru) * step(ru, 0.88);
        float xwalkBar = step(0.42, fract(ru * 14.0)) * xwalkZone;
        vec3 yellowPaint = mix(vec3(0.84, 0.66, 0.18), vec3(0.58, 0.45, 0.16), uNight);
        vec3 whitePaint = mix(vec3(0.84, 0.86, 0.88), vec3(0.52, 0.56, 0.64), uNight);
        diffuseColor.rgb = mix(diffuseColor.rgb, yellowPaint, clamp(dblYellow, 0.0, 1.0) * 0.82 * markFade);
        diffuseColor.rgb = mix(diffuseColor.rgb, whitePaint, clamp(laneDash * 0.78 + resDash + xwalkBar * 0.75, 0.0, 1.0) * markFade);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, clamp(mvPbrRough * 0.90, 0.35, 0.95), pbrFade * 0.85);
        roughnessFactor = mix(roughnessFactor, mix(0.18, 0.032, mvPuddle), mvWet);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, mix(0.12, 0.28, mvPuddle), mvWet);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${asphaltPBR ? `
        if (uHasAsphaltPBR > 0.5 && pbrFade > 0.01) {
          vec3 nMap = texture2D(tAsphaltNormal, vRoadWPos.xz * 0.095).xyz * 2.0 - 1.0;
          float nStr = pbrFade * (1.0 - mvPuddle * mvWet * 0.88) * 0.42;
          vec3 worldPerturb = vec3(nMap.x * nStr, 0.0, nMap.y * nStr);
          normal = normalize(normal + mat3(viewMatrix) * worldPerturb);
        }` : ''}
        if (uRain > 0.02 && mvPuddle > 0.05) {
          float ripAtten = 1.0 / (1.0 + roadCamD * 0.0018);
          vec2 rip = rRainRipples(vRoadWPos.xz, uTime) * mvPuddle * uRain * ripAtten * 0.24;
          vec3 ripView = mat3(viewMatrix) * vec3(rip.x, 0.0, rip.y);
          normal = normalize(normal + ripView);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (mvWet > 0.05 && uNight > 0.05) {
          vec3 rV = normalize(vViewPosition);
          vec3 rN = normalize(normal);
          // Grazing Fresnel reflection strictly along wet black tarmac (sleek dark mirror, zero bright grey patches!)
          float rFres = pow(1.0 - max(dot(rN, rV), 0.0), 4.0);
          float lampPool = smoothstep(0.62, 0.94, rNoise(vRoadWPos.xz * 0.038));
          vec3 sodiumPool = vec3(1.0, 0.64, 0.24) * lampPool * (0.28 + 0.34 * uRain);
          vec3 wetSkySheen = mix(vec3(0.05, 0.09, 0.18), vec3(0.06, 0.14, 0.26), uRain);
          vec3 reflCol = wetSkySheen + sodiumPool;
          totalEmissiveRadiance += reflCol * mix(0.35, 1.0, mvPuddle) * mvWet * uNight * uNeonBoost * (0.04 + 0.72 * rFres);
        }`
      );
  };
  mat.needsUpdate = true;
  return mat;
}

// ---------------------------------------------------------------------------
// 5. GPU-INSTANCED FLOWING HIGHWAY TRAFFIC RIBBONS (US-101, CA-85, El Camino)
// ---------------------------------------------------------------------------
export function createTrafficRibbonSystem({ THREE, group, roads, low = false }) {
  const ROAD_Y = {
    mw: 0.14 + 12 * 0.045 + 0.75,
    mwl: 0.14 + 11 * 0.045 + 0.72,
    tr: 0.14 + 10 * 0.045 + 0.70,
    trl: 0.14 + 9 * 0.045 + 0.68,
    pr: 0.14 + 8 * 0.045 + 0.65,
  };
  const LANE_CFG = {
    mw: { offset: 3.3, speed: 34, streakLen: 32.0, width: 4.4, weight: 3.8 },
    mwl: { offset: 2.1, speed: 22, streakLen: 20.0, width: 3.0, weight: 1.1 },
    tr: { offset: 2.8, speed: 24, streakLen: 24.0, width: 3.6, weight: 2.6 },
    trl: { offset: 1.9, speed: 16, streakLen: 16.0, width: 2.6, weight: 0.8 },
    pr: { offset: 2.2, speed: 17, streakLen: 18.0, width: 2.8, weight: 1.6 },
  };

  // Extract continuous multi-point paths from US-101 / CA-85 (mw) & El Camino / Expressways (tr, pr)
  const paths = [];
  let totalWeight = 0;

  for (const r of roads) {
    const cfg = LANE_CFG[r.c];
    if (!cfg || !r.p || r.p.length < 4) continue;
    const pts = [];
    const cum = [0];
    let len = 0;
    for (let i = 0; i < r.p.length; i += 2) {
      const x = r.p[i] / 10;
      const z = -r.p[i + 1] / 10;
      if (pts.length > 0) {
        const prev = pts[pts.length - 1];
        const segLen = Math.hypot(x - prev.x, z - prev.z);
        if (segLen < 0.5) continue;
        len += segLen;
        cum.push(len);
      }
      pts.push({ x, z });
    }
    if (pts.length < 2 || len < 38) continue;
    const w = len * cfg.weight;
    paths.push({
      c: r.c,
      pts,
      cum,
      len,
      y: ROAD_Y[r.c] ?? 0.65,
      cfg,
      cumWeightStart: totalWeight,
      cumWeightEnd: totalWeight + w,
    });
    totalWeight += w;
  }

  if (!paths.length || totalWeight <= 0) {
    return { mesh: null, count: 0, update() {} };
  }

  // Deterministic PRNG
  let seed = 10185082;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const count = low ? 480 : 1240;
  const cars = [];

  const headlightWarm = new THREE.Color('#fff1d0');
  const headlightCool = new THREE.Color('#d8eeff');
  const taillightRed = new THREE.Color('#ff1c42');
  const taillightAmber = new THREE.Color('#ff8e24');

  const colorArr = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    // Weighted pick of a road path
    const targetW = rnd() * totalWeight;
    let lo = 0;
    let hi = paths.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (paths[mid].cumWeightEnd < targetW) lo = mid + 1;
      else hi = mid;
    }
    const path = paths[lo];
    const dir = rnd() < 0.5 ? 1 : -1;
    const isTail = dir < 0 ? (rnd() < 0.68) : (rnd() < 0.38); // balanced ruby taillights + white headlights in both views
    const laneJitter = (rnd() - 0.5) * 1.1;
    const spd = path.cfg.speed * (0.78 + rnd() * 0.44);
    const s0 = rnd() * path.len;
    const streakLen = path.cfg.streakLen * (0.75 + rnd() * 0.65);

    cars.push({
      path,
      dir,
      s: s0,
      speed: spd,
      laneOffset: dir * path.cfg.offset + laneJitter,
      streakLen,
      width: path.cfg.width,
    });

    const col = isTail
      ? (rnd() < 0.18 ? taillightAmber : taillightRed)
      : (rnd() < 0.45 ? headlightCool : headlightWarm);
    colorArr[i * 3] = col.r;
    colorArr[i * 3 + 1] = col.g;
    colorArr[i * 3 + 2] = col.b;
  }

  // Elongated sleek streak ribbon geometry (horizontal ribbon + slightly tilted cross-fin for oblique visibility)
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colorArr, 3));

  const uniforms = {
    uNight: { value: 0 },
    uRain: { value: 0 },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2.0,
    polygonOffsetUnits: -140,
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        vUv = uv;
        vColor = aColor;
        vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uNight;
      uniform float uRain;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vColor;

      void main() {
        // Tapered longitudinal light-trail profile: bright head at u=0.85, smooth glowing wake behind
        float along = vUv.x;
        float across = abs(vUv.y - 0.5) * 2.0;

        float headGlow = exp(-pow((along - 0.84) * 6.5, 2.0));
        float tailFade = smoothstep(0.0, 0.84, along) * smoothstep(1.0, 0.82, along);
        // Crisp core + wet-asphalt smeared reflection halo
        float core = exp(-pow(across * 3.1, 2.0));
        float twin = exp(-pow((across - 0.36) * 5.6, 2.0)) * 0.78;
        float wetHalo = exp(-pow(across * 1.45, 2.0)) * (0.28 + 0.55 * uRain);
        float shape = (core * 1.05 + twin + wetHalo) * (tailFade * 0.72 + headGlow * 1.55);

        // Subtle daytime presence; electric HDR crimson/amber/white rivers at night & in Night-Rain
        float vis = mix(mix(0.14, 0.55, uRain), mix(1.85, 2.75, uRain), uNight);
        vec3 col = vColor * (1.25 + 1.35 * headGlow) * vis;
        float alpha = clamp(shape * mix(0.32, 0.98, max(uNight, uRain * 0.65)), 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  group.add(mesh);

  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  function samplePath(path, dist, out) {
    const cum = path.cum;
    const pts = path.pts;
    let lo = 0;
    let hi = cum.length - 2;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid + 1] < dist) lo = mid + 1;
      else hi = mid;
    }
    const d0 = cum[lo];
    const d1 = cum[lo + 1];
    const segLen = Math.max(0.001, d1 - d0);
    const f = clamp((dist - d0) / segLen, 0, 1);
    const a = pts[lo];
    const b = pts[lo + 1];
    const dx = (b.x - a.x) / segLen;
    const dz = (b.z - a.z) / segLen;
    out.x = a.x + (b.x - a.x) * f;
    out.z = a.z + (b.z - a.z) * f;
    out.dx = dx;
    out.dz = dz;
  }

  const sOut = { x: 0, z: 0, dx: 1, dz: 0 };

  return {
    mesh,
    count,
    update(dt, elapsed, nightMix, rainMix, reduceMotion = false) {
      uniforms.uNight.value = nightMix;
      uniforms.uRain.value = rainMix;
      uniforms.uTime.value = elapsed;

      const stepDt = reduceMotion ? 0 : dt;
      const wetWiden = 1.0 + rainMix * 0.45;
      const nightStretch = 0.72 + nightMix * 0.65 + rainMix * 0.25;

      for (let i = 0; i < count; i++) {
        const c = cars[i];
        c.s += c.dir * c.speed * stepDt;
        if (c.s > c.path.len) c.s -= c.path.len;
        else if (c.s < 0) c.s += c.path.len;

        samplePath(c.path, c.s, sOut);
        // Right-hand perpendicular vector
        const nx = -sOut.dz;
        const nz = sOut.dx;
        const px = sOut.x + nx * c.laneOffset;
        const pz = sOut.z + nz * c.laneOffset;
        const vx = sOut.dx * c.dir;
        const vz = sOut.dz * c.dir;

        pos.set(px, c.path.y, pz);
        quat.setFromAxisAngle(up, Math.atan2(-vz, vx));
        scl.set(c.streakLen * nightStretch, 1, c.width * wetWiden);
        mat4.compose(pos, quat, scl);
        mesh.setMatrixAt(i, mat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------
// 6. GPU-ANIMATED RAINFALL CURTAIN (Active when Night-Rain Toggle is ON)
// ---------------------------------------------------------------------------
export function createRainCurtainSystem({ THREE, scene, low = false }) {
  const dropCount = low ? 650 : 1700;
  const positions = new Float32Array(dropCount * 2 * 3);
  const seeds = new Float32Array(dropCount * 2 * 3);

  let s = 44019;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < dropCount; i++) {
    const ox = (rnd() - 0.5) * 2.0;
    const oy = rnd();
    const oz = (rnd() - 0.5) * 2.0;
    const phase = rnd();
    const spd = 0.8 + rnd() * 0.5;
    const b = i * 6;
    // Top & bottom endpoint of each rain streak
    positions[b] = ox; positions[b + 1] = oy; positions[b + 2] = oz;
    positions[b + 3] = ox; positions[b + 4] = oy; positions[b + 5] = oz;
    seeds[b] = phase; seeds[b + 1] = spd; seeds[b + 2] = 0.0;     // head
    seeds[b + 3] = phase; seeds[b + 4] = spd; seeds[b + 5] = 1.0; // tail
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const uniforms = {
    uTime: { value: 0 },
    uRain: { value: 0 },
    uNight: { value: 0 },
    uOrigin: { value: new THREE.Vector3() },
    uBoxScale: { value: new THREE.Vector3(240, 140, 240) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uOrigin;
      uniform vec3 uBoxScale;
      varying float vEnd;
      void main() {
        vEnd = aSeed.z;
        float yNorm = fract(position.y - uTime * (0.48 * aSeed.y) + aSeed.x);
        vec3 local = vec3(
          position.x * uBoxScale.x,
          (yNorm - 0.32) * uBoxScale.y,
          position.z * uBoxScale.z
        );
        // Delicate gossamer coastal raindrop streaks (never rigid white vertical rods!)
        float streakLen = mix(1.0, 2.2, clamp(uBoxScale.y / 180.0, 0.0, 1.0));
        local += vec3(-0.24, 1.0, 0.10) * (aSeed.z * streakLen);
        vec3 worldP = uOrigin + local;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldP, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uRain;
      uniform float uNight;
      varying float vEnd;
      void main() {
        vec3 col = mix(vec3(0.76, 0.84, 0.94), vec3(0.48, 0.66, 0.92), uNight);
        float alpha = (1.0 - vEnd) * uRain * mix(0.14, 0.20, uNight);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.visible = false;
  lines.renderOrder = 8;
  scene.add(lines);

  const forward = new THREE.Vector3();

  return {
    lines,
    update(camera, elapsed, rainMix, nightMix, riding = false) {
      lines.visible = rainMix > 0.015;
      if (!lines.visible) return;
      uniforms.uTime.value = elapsed;
      uniforms.uRain.value = rainMix;
      uniforms.uNight.value = nightMix;

      camera.getWorldDirection(forward);
      const span = riding ? 42 : clamp(camera.position.y * 0.75, 110, 680);
      uniforms.uBoxScale.value.set(span, span * 0.62, span);
      uniforms.uOrigin.value.copy(camera.position).addScaledVector(forward, span * 0.42);
    },
  };
}

// ---------------------------------------------------------------------------
// 7. BIKE TO WORK GOLDEN-HOUR GOD-RAYS & WARM RIM HAZE POST-PASS
// ---------------------------------------------------------------------------
export function createRideGodRaysShader(THREE) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uSunScreen: { value: new THREE.Vector2(0.5, 0.72) },
      uSunVisible: { value: 0.0 },
      uRideMix: { value: 0.0 },
      uNight: { value: 0.0 },
      uRain: { value: 0.0 },
      uGolden: { value: 0.65 },
      uTime: { value: 0.0 },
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
      uniform vec2 uSunScreen;
      uniform float uSunVisible;
      uniform float uRideMix;
      uniform float uNight;
      uniform float uRain;
      uniform float uGolden;
      uniform float uTime;
      varying vec2 vUv;

      float ignNoise(vec2 p) {
        return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
      }

      void main() {
        vec3 base = clamp(max(texture2D(tDiffuse, vUv).rgb, vec3(0.0)), vec3(0.0), vec3(24.0));
        if (uRideMix <= 0.005) {
          gl_FragColor = vec4(base, 1.0);
          return;
        }

        // 18-tap radial crepuscular light-shaft march toward sun screen UV (active in BOTH Golden Hour & Ride!)
        vec2 delta = (uSunScreen - vUv) * (0.82 / 18.0);
        float jitter = ignNoise(gl_FragCoord.xy + fract(uTime) * 19.0);
        vec2 sampleUv = vUv + delta * jitter;

        float decay = 0.915;
        float weight = 1.0;
        vec3 shafts = vec3(0.0);

        for (int i = 0; i < 18; i++) {
          vec2 clamped = clamp(sampleUv, vec2(0.001), vec2(0.999));
          vec3 s = clamp(max(texture2D(tDiffuse, clamped).rgb, vec3(0.0)), vec3(0.0), vec3(12.0));
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          float skyMask = smoothstep(0.74, 1.48, lum);
          shafts += s * skyMask * weight;
          sampleUv += delta;
          weight *= decay;
        }
        shafts /= 18.0;

        // Tight solar flare + restrained crepuscular sunbeam shafts (ZERO sky washout!)
        vec2 sunDiff = vUv - uSunScreen;
        float sunDist = length(sunDiff * vec2(1.45, 1.0));
        float flare = exp(-sunDist * 4.2) * 0.16 + exp(-sunDist * 11.5) * 0.20;

        vec3 warmGold = mix(vec3(1.0, 0.80, 0.44), vec3(1.0, 0.52, 0.16), uGolden);
        vec3 nightCool = vec3(0.45, 0.65, 0.98);
        vec3 rayTint = mix(warmGold, nightCool, uNight);

        float rayStrength = uRideMix * uSunVisible * mix(0.68, 0.20, uNight) * (1.0 - uRain * 0.62);
        vec3 col = base + shafts * rayTint * rayStrength * 0.95;
        col += rayTint * flare * uRideMix * uSunVisible * (1.0 - uNight * 0.72) * (1.0 - uRain * 0.68);

        gl_FragColor = vec4(clamp(max(col, vec3(0.0)), vec3(0.0), vec3(24.0)), 1.0);
      }
    `,
  };
}

// ---------------------------------------------------------------------------
// 7B. LAYERED SANTA CRUZ MOUNTAINS & CALIFORNIA COASTAL-FOOTHILL SILHOUETTE
// ---------------------------------------------------------------------------
export function createSantaCruzMountains({ THREE, scene }) {
  const group = new THREE.Group();
  group.name = 'santa_cruz_mountains_range';

  const sharedUniforms = {
    uSunDir: { value: new THREE.Vector3(-0.88, 0.18, 0.44).normalize() },
    uNight: { value: 0.0 },
    uRain: { value: 0.0 },
    uFogColor: { value: new THREE.Color('#e8b896') },
    uTime: { value: 0.0 },
  };

  // Geographic mountain ridge bands encircling Mountain View:
  //   - West / Southwest (azimuth ~190°..315°): Black Mountain, Monte Bello Ridge, Loma Prieta (Santa Cruz Mtns)
  //   - East / Southeast (azimuth ~55°..155°): Distant Diablo Range / Mission Peak foothills
  //   - North (azimuth ~330°..35°): Low Marin / SF Bay opening (kept near sea level!)
  // 4 Layered Redwood-Forested Santa Cruz Mountains & Los Altos Foothills with true Rayleigh aerial-perspective haze!
  const LAYERS = [
    {
      name: 'foothills_inner',
      radius: 3950,
      width: 2400,
      maxHeight: 285,
      hazeMix: 0.28,
      baseDay: '#183022',
      crestDay: '#274432',
      baseNight: '#070d19',
      crestNight: '#101a2d',
      seed: 1.9,
    },
    {
      name: 'monte_bello_ridge',
      radius: 7100,
      width: 3100,
      maxHeight: 540,
      hazeMix: 0.54,
      baseDay: '#223836',
      crestDay: '#354b4d',
      baseNight: '#070d1a',
      crestNight: '#101a2e',
      seed: 4.7,
    },
    {
      name: 'santa_cruz_main',
      radius: 11200,
      width: 3800,
      maxHeight: 860,
      hazeMix: 0.69,
      baseDay: '#2d3f4d',
      crestDay: '#455064',
      baseNight: '#060b16',
      crestNight: '#0e1628',
      seed: 8.3,
    },
    {
      name: 'coastal_peaks_far',
      radius: 15800,
      width: 4400,
      maxHeight: 1120,
      hazeMix: 0.82,
      baseDay: '#3c495e',
      crestDay: '#5a5c72',
      baseNight: '#050912',
      crestNight: '#0b1222',
      seed: 13.1,
    },
  ];

  // Authentic rolling Santa Cruz Mountains coastal massif & forested canyon-spur profile (ZERO sharp volcanic clay cones!)
  function ridgeNoise(angle, seed) {
    // Broad rolling coastal range shoulders (Black Mountain, Monte Bello, Loma Prieta)
    const massif = 0.50 + 0.30 * Math.sin(angle * 4.0 + seed * 1.3) + 0.20 * Math.cos(angle * 7.0 - seed * 2.1);
    let h = 0;
    let amp = 0.34;
    let freq = 6.0;
    let weight = 1.0;
    for (let oct = 0; oct < 6; oct++) {
      const s = Math.sin(angle * freq + seed * (1.7 + oct * 1.37)) * 0.58
              + Math.cos(angle * (freq * 1.618) - seed * (2.9 + oct * 0.83)) * 0.42;
      const ridge = 1.0 - Math.abs(s);
      const crest = Math.pow(ridge, 1.38) * weight;
      h += crest * amp;
      weight = clamp(crest * 1.35, 0.32, 1.0);
      freq *= 1.88;
      amp *= 0.52;
    }
    return clamp(massif * 0.52 + h * 0.62, 0.0, 1.25);
  }

  // Geographic directional envelope: tall Santa Cruz Mountains to W/SW/S, moderate East Bay hills, open SF Bay to N!
  function bayAzimuthMask(azDeg) {
    // Normalize 0..360 (0=N, 90=E, 180=S, 270=W)
    const a = ((azDeg % 360) + 360) % 360;
    // Santa Cruz Range centered around SW-W (235°), spanning 165°..320°
    const scDelta = Math.min(Math.abs(a - 240), 360 - Math.abs(a - 240));
    const santaCruz = Math.exp(-(scDelta * scDelta) / (68 * 68));
    // Diablo Range / Mission Peak centered around E-SE (105°)
    const diabloDelta = Math.min(Math.abs(a - 102), 360 - Math.abs(a - 102));
    const diablo = Math.exp(-(diabloDelta * diabloDelta) / (46 * 46)) * 0.62;
    // Slight Peninsula hills NW (315°)
    const penDelta = Math.min(Math.abs(a - 308), 360 - Math.abs(a - 308));
    const peninsula = Math.exp(-(penDelta * penDelta) / (28 * 28)) * 0.42;
    // Keep North SF Bay opening (340°..45°) cleanly low
    return Math.min(1.0, Math.max(santaCruz, diablo, peninsula));
  }

  LAYERS.forEach((L) => {
    const segs = 720;
    const rings = 14; // high-res craggy forested ridges, canyons & steep coastal spurs
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const theta = u * Math.PI * 2.0; // 0 = -Z (North), +PI/2 = +X (East), PI = +Z (South), 3PI/2 = -X (West)
      const azDeg = u * 360.0;
      const geoMask = bayAzimuthMask(azDeg);
      const n1 = ridgeNoise(theta, L.seed);
      const n2 = ridgeNoise(theta * 1.72 + 0.85, L.seed + 5.7);
      const nFine = 1.0 - Math.abs(Math.sin(theta * 64.0 + L.seed * 3.3));
      const peakH = L.maxHeight * geoMask * (0.28 + 0.78 * (n1 * 0.56 + n2 * 0.34 + nFine * 0.10));

      const sinT = Math.sin(theta);
      const cosT = -Math.cos(theta); // North = -Z

      for (let r = 0; r < rings; r++) {
        const v = r / (rings - 1);
        const rad = L.radius + (v - 0.30) * L.width;
        let profile = 0;
        if (v < 0.48) {
          const k = v / 0.48;
          profile = Math.pow(k, 1.38) * (1.75 - 0.75 * k);
        } else {
          const k = (v - 0.48) / 0.52;
          profile = 1.0 - k * k;
        }
        // Sharp sculpted coastal canyon spurs, rock buttresses & forested gullies (ZERO smooth rolling dunes!)
        const spurA = (1.0 - Math.abs(Math.sin(theta * 34.0 + v * 5.2 + L.seed * 1.9))) * 0.22;
        const spurB = (1.0 - Math.abs(Math.cos(theta * 78.0 - v * 8.4 + L.seed * 3.7))) * 0.14;
        const canyonMod = 0.72 + (spurA + spurB) * Math.sin(v * Math.PI);
        const y = r === 0 || r === rings - 1 ? -40.0 : Math.max(-10.0, peakH * profile * canyonMod);
        positions.push(sinT * rad, y, cosT * rad);
        uvs.push(u * 24.0, profile);
      }
    }

    for (let i = 0; i < segs; i++) {
      for (let r = 0; r < rings - 1; r++) {
        const a = i * rings + r;
        const b = (i + 1) * rings + r;
        const c = (i + 1) * rings + r + 1;
        const d = i * rings + r + 1;
        indices.push(a, d, b, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: sharedUniforms.uSunDir,
        uNight: sharedUniforms.uNight,
        uRain: sharedUniforms.uRain,
        uFogColor: sharedUniforms.uFogColor,
        uBaseDay: { value: new THREE.Color(L.baseDay) },
        uCrestDay: { value: new THREE.Color(L.crestDay) },
        uBaseNight: { value: new THREE.Color(L.baseNight) },
        uCrestNight: { value: new THREE.Color(L.crestNight) },
        uHazeMix: { value: L.hazeMix },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWPos;
        varying vec3 vWNorm;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWPos = wp.xyz;
          vWNorm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uSunDir;
        uniform float uNight;
        uniform float uRain;
        uniform vec3 uFogColor;
        uniform vec3 uBaseDay;
        uniform vec3 uCrestDay;
        uniform vec3 uBaseNight;
        uniform vec3 uCrestNight;
        uniform float uHazeMix;
        varying vec3 vWPos;
        varying vec3 vWNorm;
        varying vec2 vUv;

        float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float mn(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(mh(i), mh(i + vec2(1.0, 0.0)), u.x), mix(mh(i + vec2(0.0, 1.0)), mh(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float mRidgeFbm(vec2 p) {
          float v = 0.0, a = 0.5;
          mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            float n = 1.0 - abs(mn(p) * 2.0 - 1.0);
            v += n * n * a;
            p = r * p * 2.15 + vec2(4.7, 9.2);
            a *= 0.48;
          }
          return v;
        }

        void main() {
          vec3 N0 = normalize(vWNorm);
          vec3 L = normalize(uSunDir);
          vec3 V = normalize(cameraPosition - vWPos);

          // Analytic multi-scale redwood forest canopy + craggy rock-ravine normal relief (ZERO glossy smooth dunes!)
          float eps = 38.0;
          float h0 = mRidgeFbm(vWPos.xz * 0.0028) * 1.4 + mRidgeFbm(vWPos.xz * 0.0074) * 0.75;
          float hx = mRidgeFbm((vWPos.xz + vec2(eps, 0.0)) * 0.0028) * 1.4 + mRidgeFbm((vWPos.xz + vec2(eps, 0.0)) * 0.0074) * 0.75;
          float hz = mRidgeFbm((vWPos.xz + vec2(0.0, eps)) * 0.0028) * 1.4 + mRidgeFbm((vWPos.xz + vec2(0.0, eps)) * 0.0074) * 0.75;
          float hTrees = mn(vWPos.xz * 0.014) * 0.62 + mn(vWPos.xz * 0.038) * 0.38;
          vec3 N = normalize(N0 + vec3((h0 - hx) * 2.2, 0.0, (h0 - hz) * 2.2));

          float elevT = clamp(vUv.y, 0.0, 1.0);
          float golden = smoothstep(0.46, 0.04, L.y) * (1.0 - uNight);
          float steepSlope = 1.0 - clamp(N.y, 0.0, 1.0);

          // Deep matte redwood-forested California Santa Cruz slopes + oak chaparral & slate gullies (ZERO plastic brown clay!)
          float treeLine = smoothstep(0.14, 0.62, hTrees) * smoothstep(0.98, 0.05, elevT);
          vec3 redwoodPine = vec3(0.065, 0.135, 0.095);
          vec3 oakChaparral = vec3(0.115, 0.175, 0.118);
          vec3 coolSlate = vec3(0.135, 0.165, 0.205);
          vec3 dayCol = mix(uBaseDay, uCrestDay, smoothstep(0.16, 0.88, elevT) * (0.48 + 0.52 * h0 * 0.5));
          dayCol = mix(dayCol, oakChaparral, (1.0 - steepSlope) * 0.36 * (1.0 - elevT * 0.5));
          dayCol = mix(dayCol, coolSlate, smoothstep(0.28, 0.62, steepSlope) * 0.45);
          dayCol = mix(dayCol, redwoodPine, treeLine * 0.62);
          vec3 nightCol = mix(uBaseNight, uCrestNight, elevT * (0.65 + 0.35 * h0 * 0.5));
          vec3 albedo = mix(dayCol, nightCol, uNight);

          // Soft matte atmospheric chaparral shading (ZERO plastic clay highlight — cool misty shadows + gentle grazing sun!)
          float ndl = smoothstep(0.0, 0.85, max(dot(N, L), 0.0));
          vec3 sunTint = mix(vec3(0.92, 0.88, 0.80), vec3(0.95, 0.68, 0.44), golden);
          vec3 shadowFill = mix(vec3(0.38, 0.48, 0.64), vec3(0.28, 0.32, 0.48), golden);
          vec3 litDay = albedo * (shadowFill * 0.92 + sunTint * ndl * 0.46);

          // Soft golden-peach atmospheric Mie scattering wrapping around sun-facing ridge silhouettes
          vec3 viewDir = normalize(vWPos - cameraPosition);
          float sunForward = pow(clamp(dot(viewDir, L), 0.0, 1.0), 2.8);
          float crestRim = smoothstep(0.58, 1.0, elevT) * sunForward * golden * (1.0 - uRain * 0.7);
          litDay += vec3(0.96, 0.68, 0.42) * crestRim * 0.24;

          vec3 litNight = albedo * (0.48 + 0.48 * elevT) + vec3(0.14, 0.10, 0.07) * smoothstep(0.42, 0.0, elevT) * 0.24;
          vec3 col = mix(litDay, litNight, uNight);

          // True Rayleigh golden-lavender aerial perspective matching the Nishita horizon sky cleanly across all 4 ridge layers!
          vec3 coolRayleigh = mix(vec3(0.50, 0.62, 0.78), vec3(0.54, 0.52, 0.66), golden * 0.85);
          vec3 warmHorizonMist = mix(vec3(0.76, 0.76, 0.78), vec3(0.90, 0.72, 0.58), golden * 0.92);
          vec3 dayHaze = mix(coolRayleigh, warmHorizonMist, clamp(0.36 + 0.58 * sunForward, 0.0, 1.0));
          dayHaze = mix(dayHaze, vec3(0.54, 0.59, 0.66), uRain * 0.68);
          vec3 valleyHaze = mix(dayHaze, uFogColor, uNight);

          // Valley-floor mist softens the base-to-foothill transition while preserving layered depth between ridges!
          float baseMist = smoothstep(0.58, 0.0, elevT) * 0.34;
          float finalHaze = clamp(uHazeMix + baseMist * (1.0 - uHazeMix * 0.55) + uRain * 0.22, 0.0, 0.88);
          col = mix(col, valleyHaze, finalHaze);

          gl_FragColor = vec4(clamp(max(col, vec3(0.0)), vec3(0.0), vec3(12.0)), 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = L.name;
    mesh.frustumCulled = false;
    mesh.renderOrder = -8;
    group.add(mesh);
  });

  scene.add(group);
  return {
    group,
    update(sunDir, nightMix, rainMix, fogColor, elapsed) {
      sharedUniforms.uSunDir.value.copy(sunDir);
      sharedUniforms.uNight.value = nightMix;
      sharedUniforms.uRain.value = rainMix;
      sharedUniforms.uFogColor.value.copy(fogColor);
      sharedUniforms.uTime.value = elapsed;
    },
  };
}

// ---------------------------------------------------------------------------
// 8. AFTERLIGHT CLAMPED UNSHARP MASK + CINEMA SPLIT-TONE + 35MM FILM GRAIN
// ---------------------------------------------------------------------------
export function createAfterlightClarityShader(THREE) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uSharpness: { value: 0.84 },
      uVignette: { value: 0.22 },
      uWarmth: { value: 0.16 },
      uTime: { value: 0.0 },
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
      uniform float uVignette;
      uniform float uWarmth;
      uniform float uTime;
      varying vec2 vUv;

      float filmHash(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
      }

      void main() {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec3 c = clamp(max(texture2D(tDiffuse, vUv).rgb, vec3(0.0)), vec3(0.0), vec3(1.0));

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

        // Subtle California cinema split-tone (warm golden highlights vs cool coastal shadows)
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec3 warmHi = vec3(1.04, 0.99, 0.92);
        vec3 coolSh = vec3(0.95, 0.98, 1.04);
        vec3 grade = mix(coolSh, warmHi, smoothstep(0.18, 0.82, lum));
        c = mix(c, c * grade, abs(uWarmth) * 0.65);

        // Micro 35mm cinema grain (anti-banding on sunset gradients!)
        float grain = (filmHash(gl_FragCoord.xy + fract(uTime * 11.7) * 97.0) - 0.5) * 0.014;
        c = clamp(c + grain, 0.0, 1.0);

        if (uVignette > 0.001) {
          vec2 d = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
          float vig = clamp(1.0 - dot(d, d) * (0.38 * uVignette), 0.68, 1.0);
          c *= vig * vig;
        }

        gl_FragColor = vec4(c, 1.0);
      }
    `,
  };
}
