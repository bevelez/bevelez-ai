// Mountain View 3D — Zero-Blender Hyper-Real Atmosphere, Optical Bay Water,
// Wet-Asphalt Cyberpunk Road Specular, GPU-Instanced Highway Traffic Ribbons & Bike God-Rays.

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

  // Midday California bay haze -> golden-hour peach/amber -> twilight indigo -> night
  let r = lerp(0.11, 0.78, dayClear);
  let g = lerp(0.14, 0.85, dayClear);
  let b = lerp(0.24, 0.94, dayClear);

  // Warm golden-hour Mie scatter along horizon
  r = lerp(r, 0.96, golden * 0.68);
  g = lerp(g, 0.68, golden * 0.62);
  b = lerp(b, 0.48, golden * 0.58);

  // Night override (explicit night phase toggle or deep night)
  const nightR = 0.075;
  const nightG = 0.105;
  const nightB = 0.19;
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
  float gMie = mix(0.76, 0.62, rainMix);
  float g2 = gMie * gMie;
  float phaseM = (1.0 - g2) / pow(max(0.08, 1.0 + g2 - 2.0 * gMie * mu), 1.5) * 0.24;

  // Base zenith-to-horizon Rayleigh sky gradient + Mie forward aureole
  vec3 zenithCol = mix(vec3(0.08, 0.32, 0.82), vec3(0.07, 0.20, 0.48), golden * 0.55);
  vec3 horizonCol = mix(vec3(0.56, 0.74, 0.92), vec3(0.98, 0.62, 0.34), golden * 0.82);
  float hPow = pow(1.0 - clamp(y, 0.0, 1.0), 3.6);

  vec3 daySky = mix(zenithCol * (0.85 + 0.15 * viewExtinct), horizonCol, hPow) * (0.72 + 0.28 * phaseR);
  // Warm golden-hour Rayleigh/Mie scatter belt around sun azimuth
  vec3 sunScatter = (sunTrans * vec3(1.0, 0.88, 0.72) + vec3(0.24, 0.11, 0.03) * golden) * phaseM * (0.36 + 0.78 * golden);
  daySky += sunScatter * (1.0 - rainMix * 0.65);

  // Crisp solar disc + tight corona (attenuated by rain overcast)
  float sunDisc = smoothstep(0.99935, 0.99985, mu) * (1.0 - rainMix * 0.85);
  float sunCorona = pow(max(mu, 0.0), 48.0) * 0.42 * (1.0 - rainMix * 0.7);
  daySky += mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.64, 0.32), golden) * (sunDisc * 4.5 + sunCorona) * dayVis;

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
    const texLoader = new THREE.TextureLoader();
    texLoader.load(
      './assets/temple-v2/tex/golden_cathedral_sky.webp',
      (tex) => {
        if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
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
      undefined,
      () => { /* graceful fallback to analytical Nishita */ }
    );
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

      void main() {
        vec3 rd = normalize(vDir);
        vec3 col = mvEvalNishitaSky(rd, uSunDir, uMoonDir, uNight, uRain);

        // Enrich Silicon Valley daylight-to-golden-hour sky with 2K golden_cathedral_sky equirectangular panorama
        if (uHasGoldenSky > 0.5 && rd.y > -0.05) {
          float sunAz = atan(uSunDir.x, -uSunDir.z);
          float viewAz = atan(rd.x, -rd.z) - sunAz;
          vec2 eqUv = vec2(fract(viewAz / 6.2831853 + 0.5), clamp(asin(clamp(rd.y, -1.0, 1.0)) / 3.14159265 + 0.5, 0.01, 0.99));
          vec3 panoCol = texture2D(uGoldenSkyTex, eqUv).rgb;
          float goldenAmt = smoothstep(0.55, 0.08, uSunDir.y) * (1.0 - uNight);
          float panoBlend = (1.0 - uNight) * (1.0 - uRain * 0.78) * smoothstep(-0.04, 0.09, rd.y) * mix(0.22, 0.46, goldenAmt);
          col = mix(col, panoCol * mix(1.06, 1.18, goldenAmt), panoBlend);
        }

        // Layered Volumetric SF Bay Coastal Clouds & Fog Ribbons
        if (rd.y > 0.015) {
          float planeT = 1.0 / (rd.y + 0.075);
          vec2 wind = vec2(uTime * 0.011, -uTime * 0.006);
          vec2 uv1 = rd.xz * planeT * 0.34 + wind;
          vec2 uv2 = rd.xz * planeT * 0.72 - wind * 1.45;

          float c1 = fbmClouds(uv1);
          float c2 = fbmClouds(uv2 + vec2(c1 * 0.45, -c1 * 0.3));
          float coverage = mix(0.49, 0.30, uRain);
          float density = smoothstep(coverage, coverage + 0.34, c1 * 0.68 + c2 * 0.42);

          // Fade smoothly toward horizon so aerial perspective remains seamless
          float horizonFade = smoothstep(0.015, 0.16, rd.y) * smoothstep(2.6, 0.12, length(rd.xz) / max(0.18, rd.y + 0.25));
          density *= clamp(horizonFade, 0.0, 1.0);

          // Directional lighting + Beer-Lambert silver lining toward Sun / Moon
          vec3 lightDir = normalize(mix(uSunDir, uMoonDir, uNight));
          float sunDot = max(dot(rd, lightDir), 0.0);
          float silverLining = pow(sunDot, 7.0) * (1.0 - density * 0.45);
          float edgeLit = fbmClouds(uv1 + lightDir.xz * 0.11);
          float selfShadow = clamp(1.0 - (edgeLit - c1) * 2.1, 0.35, 1.0);

          float golden = smoothstep(0.45, 0.05, uSunDir.y) * (1.0 - uNight);
          vec3 cloudBrightDay = mix(vec3(1.0, 0.99, 0.97), vec3(1.0, 0.78, 0.56), golden * 0.85);
          vec3 cloudDarkDay = mix(vec3(0.62, 0.70, 0.82), vec3(0.55, 0.38, 0.44), golden * 0.75);
          cloudBrightDay = mix(cloudBrightDay, vec3(0.48, 0.53, 0.60), uRain * 0.68);
          cloudDarkDay = mix(cloudDarkDay, vec3(0.24, 0.28, 0.35), uRain * 0.72);

          vec3 cloudBrightNight = mix(vec3(0.20, 0.26, 0.38), vec3(0.16, 0.20, 0.32), uRain);
          vec3 cloudDarkNight = mix(vec3(0.06, 0.08, 0.14), vec3(0.05, 0.07, 0.12), uRain);

          vec3 cBright = mix(cloudBrightDay, cloudBrightNight, uNight);
          vec3 cDark = mix(cloudDarkDay, cloudDarkNight, uNight);

          vec3 cloudCol = mix(cDark, cBright, selfShadow);
          vec3 silverCol = mix(
            mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.68, 0.38), golden),
            vec3(0.52, 0.66, 0.88),
            uNight
          );
          cloudCol += silverCol * silverLining * (0.58 * (1.0 - uRain * 0.55));

          col = mix(col, cloudCol, density * mix(0.76, 0.90, uRain));
        }

        // Soft SF Bay coastal marine-mist ribbon clinging to the horizon
        float mistBand = exp(-abs(rd.y - 0.015) * 18.0);
        float mistWave = 0.55 + 0.45 * sin(atan(rd.z, rd.x) * 5.0 + uTime * 0.08);
        vec3 mistCol = mix(
          mix(vec3(0.84, 0.90, 0.96), vec3(0.98, 0.76, 0.58), smoothstep(0.42, 0.06, uSunDir.y) * 0.7),
          mix(vec3(0.10, 0.14, 0.24), vec3(0.08, 0.16, 0.26), uRain),
          uNight
        );
        col = mix(col, mistCol, mistBand * mistWave * mix(0.32, 0.56, uRain));

        gl_FragColor = vec4(col, 1.0);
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
    polygonOffsetFactor: -0.15,
    polygonOffsetUnits: -9,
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

        // Attenuate high-frequency wave aliasing smoothly at extreme map distances
        float distAtten = 1.0 / (1.0 + camDist * 0.00028);
        float windBoost = 1.0 + uRain * 0.48;
        vec3 wave = evalGerstnerWaves(p, t, windBoost);
        vec2 slope = wave.xy * (0.95 * distAtten);

        if (uRain > 0.02) {
          slope += rainRippleNormal(p, t) * uRain * distAtten * 1.35;
        }

        vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 L = normalize(mix(uSunDir, uMoonDir, uNight));

        // Schlick Fresnel (F0 = 0.02 for optical water)
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 4.6);

        // Beer-Lambert shallow turquoise -> deep SF Bay sapphire-indigo extinction
        float depthCurve = smoothstep(0.02, 0.75, shoreDist);
        vec3 shallowCol = mix(uShallow * vec3(0.72, 0.92, 0.96), vec3(0.16, 0.52, 0.58), (1.0 - uNight) * 0.48);
        vec3 deepCol = mix(uDeep * vec3(0.55, 0.76, 0.95), vec3(0.05, 0.14, 0.28), 0.35 + 0.45 * uNight);
        vec3 waterBody = mix(shallowCol, deepCol, depthCurve);

        // Subsurface sunlit emerald crest scattering
        float sss = pow(clamp(dot(V, -L + N * 0.4), 0.0, 1.0), 3.2) * max(0.0, wave.z + 0.35);
        vec3 sssCol = mix(vec3(0.08, 0.56, 0.52), vec3(0.04, 0.14, 0.22), uNight);
        waterBody += sssCol * sss * (0.55 * (1.0 - uRain * 0.45));

        // Analytical Nishita Sky reflection along R = reflect(-V, N)
        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.02);
        vec3 skyRefl = mvEvalNishitaSky(R, uSunDir, uMoonDir, uNight, uRain);

        vec3 col = mix(waterBody, skyRefl, clamp(fresnel * 0.9 + 0.12, 0.0, 0.94));

        // Dual-lobe sunlit specular glitter (tight sun sparkle + wide golden shimmer)
        vec3 H = normalize(L + V);
        float ndoth = max(dot(N, H), 0.0);
        float golden = smoothstep(0.46, 0.05, uSunDir.y) * (1.0 - uNight);
        vec3 glintCol = mix(
          mix(vec3(1.0, 0.96, 0.88), vec3(1.0, 0.74, 0.42), golden),
          vec3(0.68, 0.82, 1.0),
          uNight
        );
        float specTight = pow(ndoth, 240.0) * 2.8;
        float specBroad = pow(ndoth, 28.0) * 0.34;
        col += glintCol * (specTight + specBroad) * mix(1.0, 0.45, uNight) * (1.0 - uRain * 0.5);

        // Organic animated shoreline contact foam along Shoreline Lake & SF Bay edges (fades smoothly at far overview)
        float foamNoise = wnoise(p * 0.18 + vec2(t * 0.35, -t * 0.28)) * 0.65
                        + wnoise(p * 0.48 - vec2(t * 0.42, t * 0.31)) * 0.35;
        float lapWave = 0.025 * sin(t * 2.2 + p.x * 0.08 + p.y * 0.06);
        float shoreEdge = 1.0 - smoothstep(0.01, 0.16 + lapWave, shoreDist);
        float foamDistFade = smoothstep(4200.0, 1200.0, camDist);
        float foamMask = smoothstep(0.34, 0.76, shoreEdge * (0.62 + 0.76 * foamNoise)) * foamDistFade;
        vec3 foamCol = mix(
          mix(vec3(0.95, 0.98, 1.0), vec3(1.0, 0.88, 0.76), golden * 0.55),
          vec3(0.08, 0.12, 0.20),
          uNight
        );
        col = mix(col, foamCol, clamp(foamMask * mix(0.75, 0.38, uNight), 0.0, 0.82));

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
        varying vec3 vRoadWPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vRoadWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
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
        ${asphaltPBR ? `
        uniform sampler2D tAsphaltAlbedo;
        uniform sampler2D tAsphaltNormal;
        uniform sampler2D tAsphaltRough;
        uniform sampler2D tAsphaltPuddle;
        uniform float uHasAsphaltPBR;` : ''}
        varying vec3 vRoadWPos;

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
        // Crisp automatic damp street sheen at night + full mirror puddles in Rain mode
        float mvWet = clamp(max(uRain, uNight * 0.34), 0.0, 1.0);
        float mvPuddleN = rFbm(vRoadWPos.xz * 0.036);
        float mvPbrRough = 0.86;
        ${asphaltPBR ? `
        vec2 roadPbrUv = vRoadWPos.xz * 0.095;
        if (uHasAsphaltPBR > 0.5) {
          vec3 asphTex = texture2D(tAsphaltAlbedo, roadPbrUv).rgb;
          float asphLuma = dot(asphTex, vec3(0.299, 0.587, 0.114));
          float pudMaskTex = texture2D(tAsphaltPuddle, vRoadWPos.xz * 0.042).r;
          mvPuddleN = mix(mvPuddleN, pudMaskTex, 0.52);
          mvPbrRough = texture2D(tAsphaltRough, roadPbrUv).g;
          // Crisp California charcoal asphalt PBR with mineral aggregate grit + subtle tier tint
          float gritMod = mix(0.78, 1.22, clamp(asphLuma * 2.35, 0.0, 1.0));
          vec3 darkAsph = asphTex * mix(1.18, 0.86, uNight) * mix(vec3(1.0), diffuseColor.rgb * 1.45, 0.24);
          float closeAsphaltBlend = pbrFade * mix(0.68, 0.76, uNight);
          diffuseColor.rgb = mix(diffuseColor.rgb * gritMod, darkAsph, closeAsphaltBlend);
        } else {
          float mvGrain = rNoise(vRoadWPos.xz * 0.75);
          diffuseColor.rgb *= 0.96 + 0.08 * mvGrain;
        }` : `
        float mvGrain = rNoise(vRoadWPos.xz * 0.75);
        diffuseColor.rgb *= 0.96 + 0.08 * mvGrain;`}
        float mvPuddle = smoothstep(0.68 - mvWet * 0.44, 0.90 - mvWet * 0.32, mvPuddleN);
        // Porous wet-asphalt darkening (dramatically richer contrast in puddles)
        diffuseColor.rgb *= mix(1.0, mix(0.64, 0.36, mvPuddle), mvWet);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, clamp(mvPbrRough * 0.92, 0.35, 0.95), pbrFade * 0.85);
        roughnessFactor = mix(roughnessFactor, mix(0.28, 0.035, mvPuddle), mvWet);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.34 * mvPuddle, mvWet);`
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
          vec2 rip = rRainRipples(vRoadWPos.xz, uTime) * mvPuddle * uRain * ripAtten * 0.28;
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
          float rFres = pow(1.0 - max(dot(rN, rV), 0.0), 3.4);
          // Photoreal wet-asphalt streetlight & subtle cyan-amber sky sheen in glossy rain puddles
          float lampPool = smoothstep(0.56, 0.92, rNoise(vRoadWPos.xz * 0.042));
          float fineGlint = smoothstep(0.62, 0.95, rNoise(vRoadWPos.xz * 0.24 + vec2(uTime * 0.08, -uTime * 0.06)));
          vec3 sodiumPool = vec3(1.0, 0.72, 0.38) * lampPool * 0.34;
          vec3 wetSkySheen = mix(vec3(0.14, 0.24, 0.42), vec3(0.18, 0.48, 0.72), uRain) * (0.32 + 0.48 * fineGlint);
          vec3 reflCol = wetSkySheen + sodiumPool * (0.7 + 0.5 * uRain);
          totalEmissiveRadiance += reflCol * mvPuddle * mvWet * uNight * uNeonBoost * (0.10 + 0.72 * rFres);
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
        // Slanted coastal breeze raindrop streak
        float streakLen = mix(3.2, 6.4, clamp(uBoxScale.y / 180.0, 0.0, 1.0));
        local += vec3(-0.18, 1.0, 0.08) * (aSeed.z * streakLen);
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
        vec3 col = mix(vec3(0.76, 0.84, 0.94), vec3(0.54, 0.74, 0.98), uNight);
        float alpha = (1.0 - vEnd) * uRain * mix(0.22, 0.34, uNight);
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
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        if (uRideMix <= 0.005) {
          gl_FragColor = vec4(base, 1.0);
          return;
        }

        // 16-tap radial crepuscular light-shaft march toward sun screen UV
        vec2 delta = (uSunScreen - vUv) * (0.78 / 16.0);
        float jitter = ignNoise(gl_FragCoord.xy + fract(uTime) * 19.0);
        vec2 sampleUv = vUv + delta * jitter;

        float decay = 0.91;
        float weight = 1.0;
        vec3 shafts = vec3(0.0);

        for (int i = 0; i < 16; i++) {
          vec2 clamped = clamp(sampleUv, vec2(0.001), vec2(0.999));
          vec3 s = texture2D(tDiffuse, clamped).rgb;
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          // Isolate bright sunlit sky gaps peeking through Stevens Creek canopy & arches
          float skyMask = smoothstep(0.56, 1.15, lum);
          shafts += s * skyMask * weight;
          sampleUv += delta;
          weight *= decay;
        }
        shafts /= 16.0;

        // Distance-from-sun solar bloom + warm golden-hour rim haze along horizon/edges
        vec2 sunDiff = vUv - uSunScreen;
        float sunDist = length(sunDiff * vec2(1.45, 1.0));
        float flare = exp(-sunDist * 3.1) * 0.20 + exp(-sunDist * 9.0) * 0.22;

        vec3 warmGold = mix(vec3(1.0, 0.86, 0.56), vec3(1.0, 0.66, 0.30), uGolden);
        vec3 nightCool = vec3(0.45, 0.62, 0.95);
        vec3 rayTint = mix(warmGold, nightCool, uNight);

        float rayStrength = uRideMix * uSunVisible * mix(0.72, 0.22, uNight) * (1.0 - uRain * 0.55);
        vec3 col = base + shafts * rayTint * rayStrength * 1.18;
        col += rayTint * flare * uRideMix * uSunVisible * (1.0 - uNight * 0.65) * (1.0 - uRain * 0.65);

        // Warm golden-hour atmospheric rim haze across upper Stevens Creek canopy & horizon
        float upperRim = smoothstep(0.16, 0.92, vUv.y) * (0.28 + 0.72 * pow(length(vUv - 0.5) * 1.35, 1.5));
        col += warmGold * upperRim * uRideMix * (1.0 - uNight) * (1.0 - uRain * 0.72) * (0.045 + 0.045 * uGolden);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };
}

// ---------------------------------------------------------------------------
// 8. AFTERLIGHT CLAMPED UNSHARP MASK CLARITY PASS (Post-ACESFilmic sRGB)
// ---------------------------------------------------------------------------
export function createAfterlightClarityShader(THREE) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uSharpness: { value: 0.86 },
      uVignette: { value: 0.14 },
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

        if (uVignette > 0.001) {
          vec2 d = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
          float vig = clamp(1.0 - dot(d, d) * (0.36 * uVignette), 0.72, 1.0);
          c *= vig * vig;
        }

        gl_FragColor = vec4(c, 1.0);
      }
    `,
  };
}
