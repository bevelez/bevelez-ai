// PACIFIC COAST VIADUCT · US 1 SUNSET DRIVE — Golden-Hour California Coastal Viaduct Environment
// Features:
// - Rayleigh/Mie California Sunset Sky Dome + Live High-Contrast Sunset/Azure PMREM IBL
// - Animated Sunset Pacific Ocean (y = -14m) with turquoise subsurface wave glow & golden specular sun glitter path
// - Monumental LA Concrete Viaduct Ribbon Arches & Overpass Piers + volumetric golden-hour sun shafts
// - Sunlit Malibu/Big Sur rocky coastal bluffs, interior canyon ridge & distant Pacific sea stacks
// - Swaying California Fan Palms & warm amber sodium highway streetlamps
// - 10 Glowing Time-Attack / Drift Checkpoint Arch Gates (pure racing & scenic coastal cruising!)

import * as THREE from 'three';
import { OCEAN_Y, ROAD_HALF_WIDTH } from './viaduct-geo.js';

export const ATMOSPHERE_PRESETS = [
  {
    id: 'pacific-sunset',
    label: 'Pacific Sunset',
    sunDir: new THREE.Vector3(-0.78, 0.135, -0.61).normalize(),
    sunColor: new THREE.Color(3.45, 1.38, 0.42),
    skyZenith: new THREE.Color(0.055, 0.145, 0.34),
    skyMid: new THREE.Color(0.24, 0.27, 0.44),
    skyHorizon: new THREE.Color(1.42, 0.56, 0.22),
    skyCool: new THREE.Color(0.24, 0.46, 0.78),
    oceanDeep: new THREE.Color(0.022, 0.082, 0.165),
    oceanCrest: new THREE.Color(0.06, 0.34, 0.38),
    keyLightHex: 0xffa84c,
    keyLightIntensity: 4.8,
    rimLightHex: 0x4f84d6,
    rimLightIntensity: 1.55,
    hemiSkyHex: 0x4e7ab8,
    hemiGroundHex: 0x261a14,
    hemiIntensity: 0.42,
    fogHex: 0x2a1f2d,
    fogDensity: 0.0021,
    wetness: 0.54,
    postExposureEV: 0.12,
    postWarmth: 0.14,
    wireAccent: 0xffa642,
    wireSecondary: 0x58c8ff
  },
  {
    id: 'malibu-blue-hour',
    label: 'Malibu Blue Hour',
    sunDir: new THREE.Vector3(-0.82, 0.065, -0.56).normalize(),
    sunColor: new THREE.Color(2.40, 0.84, 0.48),
    skyZenith: new THREE.Color(0.025, 0.065, 0.19),
    skyMid: new THREE.Color(0.11, 0.15, 0.34),
    skyHorizon: new THREE.Color(0.88, 0.34, 0.30),
    skyCool: new THREE.Color(0.18, 0.38, 0.72),
    oceanDeep: new THREE.Color(0.014, 0.048, 0.125),
    oceanCrest: new THREE.Color(0.05, 0.24, 0.34),
    keyLightHex: 0xff8c58,
    keyLightIntensity: 3.1,
    rimLightHex: 0x5c8ef0,
    rimLightIntensity: 1.85,
    hemiSkyHex: 0x355898,
    hemiGroundHex: 0x16141e,
    hemiIntensity: 0.38,
    fogHex: 0x14182a,
    fogDensity: 0.0025,
    wetness: 0.68,
    postExposureEV: 0.20,
    postWarmth: -0.06,
    wireAccent: 0x64bfff,
    wireSecondary: 0xff8a4c
  },
  {
    id: 'santa-ana-gold',
    label: 'Santa Ana Gold',
    sunDir: new THREE.Vector3(-0.72, 0.205, -0.66).normalize(),
    sunColor: new THREE.Color(3.65, 1.72, 0.58),
    skyZenith: new THREE.Color(0.095, 0.22, 0.44),
    skyMid: new THREE.Color(0.42, 0.36, 0.44),
    skyHorizon: new THREE.Color(1.55, 0.78, 0.32),
    skyCool: new THREE.Color(0.32, 0.52, 0.76),
    oceanDeep: new THREE.Color(0.030, 0.105, 0.185),
    oceanCrest: new THREE.Color(0.08, 0.40, 0.42),
    keyLightHex: 0xffbe62,
    keyLightIntensity: 5.2,
    rimLightHex: 0x6296de,
    rimLightIntensity: 1.35,
    hemiSkyHex: 0x6c90c2,
    hemiGroundHex: 0x342416,
    hemiIntensity: 0.48,
    fogHex: 0x3a2a24,
    fogDensity: 0.0019,
    wetness: 0.42,
    postExposureEV: 0.06,
    postWarmth: 0.22,
    wireAccent: 0xffc65c,
    wireSecondary: 0x66dcff
  }
];

function createSoftHaloTex(r, g, b) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g2 = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g2.addColorStop(0.0, `rgba(${r},${g},${b},0.95)`);
  g2.addColorStop(0.35, `rgba(${r},${g},${b},0.42)`);
  g2.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSkyAndPMREM(renderer, scene, initialPreset) {
  const skyUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: initialPreset.sunDir.clone() },
    uSunCol: { value: initialPreset.sunColor.clone() },
    uZenithCol: { value: initialPreset.skyZenith.clone() },
    uMidCol: { value: initialPreset.skyMid.clone() },
    uHorizonCol: { value: initialPreset.skyHorizon.clone() }
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uZenithCol;
      uniform vec3 uMidCol;
      uniform vec3 uHorizonCol;
      varying vec3 vDir;

      float sHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float sNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
          mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * sNoise(p);
          p = p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 sunD = normalize(uSunDir);
        float y = d.y;
        float h = clamp(y, 0.0, 1.0);

        vec3 sky = mix(uHorizonCol, uMidCol, smoothstep(0.0, 0.22, h));
        sky = mix(sky, uZenithCol, smoothstep(0.18, 0.62, h));

        // Blazing coastal California horizon belt peaking around the setting sun over the Pacific
        float sunDot = max(dot(d, sunD), 0.0);
        float sunAz = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sunD.x, 0.0, sunD.z))), 0.0), 2.4);
        float horizGlow = exp(-abs(y) * 9.5);
        sky += uSunCol * horizGlow * (0.20 + 0.85 * sunAz);

        // Henyey-Greenstein golden solar aureole & crisp California sunset sun disc
        float mieWide = pow(sunDot, 5.0) * 0.52;
        float mieTight = pow(sunDot, 36.0) * 1.45;
        float sunDisc = smoothstep(0.9978, 0.9992, sunDot) * 5.2;
        sky += uSunCol * (mieWide + mieTight + sunDisc) * smoothstep(-0.02, 0.04, y);

        // Sweeping backlit marine-layer sunset cloud bands glowing coral-amber along edges!
        if (y > 0.025) {
          vec2 cuv = d.xz / (y + 0.16) * 0.85 + vec2(uTime * 0.004, -uTime * 0.002);
          float c1 = fbm(cuv * vec2(1.4, 0.75));
          float c2 = fbm(cuv * 2.6 + vec2(c1 * 1.4, 0.5));
          float density = smoothstep(0.46, 0.78, c1 * 0.65 + c2 * 0.35);
          float hFade = smoothstep(0.025, 0.14, y) * smoothstep(0.75, 0.18, y);
          vec3 cloudDark = mix(uZenithCol * 0.85, uMidCol * 0.58, 0.5);
          vec3 cloudLit = uSunCol * (0.65 + 0.95 * pow(sunDot, 3.0)) + uHorizonCol * 0.45;
          vec3 cCol = mix(cloudDark, cloudLit, clamp(0.28 + pow(sunDot, 2.2) * 0.85 + (1.0 - density) * 0.38, 0.0, 1.0));
          sky = mix(sky, cCol, density * hFade * 0.76);
        }

        // Below-horizon mirror reflection tint for seamless distant ocean join
        if (y < 0.0) {
          vec3 lowerCol = mix(uHorizonCol * 0.42 + uSunCol * 0.24 * sunAz, uZenithCol * 0.25, clamp(-y * 5.0, 0.0, 1.0));
          sky = mix(sky, lowerCol, smoothstep(0.0, -0.05, y));
        }

        gl_FragColor = vec4(clamp(sky, vec3(0.0), vec3(14.0)), 1.0);
      }
    `
  });

  const skyGeo = new THREE.SphereGeometry(420, 40, 24);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  skyDome.userData.skipWireframe = true;
  scene.add(skyDome);

  let currentEnvRT = null;
  function bakePMREM(preset) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();

    const envMat = skyMat.clone();
    envMat.uniforms = {
      uTime: { value: 0 },
      uSunDir: { value: preset.sunDir.clone() },
      uSunCol: { value: preset.sunColor.clone() },
      uZenithCol: { value: preset.skyZenith.clone() },
      uMidCol: { value: preset.skyMid.clone() },
      uHorizonCol: { value: preset.skyHorizon.clone() }
    };
    const envSphere = new THREE.Mesh(new THREE.SphereGeometry(60, 28, 16), envMat);
    envScene.add(envSphere);

    // High-contrast golden sunset reflection ribbon + cool Pacific sky zenith strip for razor-sharp GT clearcoat!
    const warmCard = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 7),
      new THREE.MeshBasicMaterial({ color: preset.sunColor.clone().multiplyScalar(1.55), side: THREE.DoubleSide })
    );
    warmCard.position.copy(preset.sunDir).multiplyScalar(32);
    warmCard.position.y = Math.max(4.5, warmCard.position.y);
    warmCard.lookAt(0, 1, 0);
    envScene.add(warmCard);

    const coolCard = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 9),
      new THREE.MeshBasicMaterial({ color: preset.skyCool.clone().multiplyScalar(1.35), side: THREE.DoubleSide })
    );
    coolCard.position.set(22, 18, 22);
    coolCard.lookAt(0, 1, 0);
    envScene.add(coolCard);

    const rt = pmrem.fromScene(envScene, 0.025);
    scene.environment = rt.texture;
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = rt;

    envSphere.geometry.dispose();
    envMat.dispose();
    warmCard.geometry.dispose();
    warmCard.material.dispose();
    coolCard.geometry.dispose();
    coolCard.material.dispose();
    pmrem.dispose();
  }

  bakePMREM(initialPreset);

  return {
    skyDome,
    skyUniforms,
    rebuildPMREM: bakePMREM,
    dispose() {
      skyGeo.dispose();
      skyMat.dispose();
      if (currentEnvRT) currentEnvRT.dispose();
    }
  };
}

// --- Animated Sunset Pacific Ocean (Turquoise Backlit Wave Crests + Golden Specular Sun Glitter Path) ---
function createSunsetPacificOcean(scene, initialPreset) {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: initialPreset.sunDir.clone() },
    uSunCol: { value: initialPreset.sunColor.clone() },
    uDeepCol: { value: initialPreset.oceanDeep.clone() },
    uCrestCol: { value: initialPreset.oceanCrest.clone() },
    uHorizonCol: { value: initialPreset.skyHorizon.clone() },
    uSkyZenith: { value: initialPreset.skyZenith.clone() },
    uFogColor: { value: new THREE.Color(initialPreset.fogHex) },
    uFogDensity: { value: initialPreset.fogDensity }
  };

  const oceanMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uDeepCol;
      uniform vec3 uCrestCol;
      uniform vec3 uHorizonCol;
      uniform vec3 uSkyZenith;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;

      float wHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 41.3);
        return fract(p.x * p.y);
      }
      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
          mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float t = uTime;
        float camDist = length(cameraPosition - vWorldPos);
        // Smooth distance attenuation prevents any far-horizon moire / periodic wave striping!
        float detailFade = clamp(1.0 - smoothstep(65.0, 260.0, camDist), 0.06, 1.0);
        float swellFade = clamp(1.0 - smoothstep(140.0, 420.0, camDist), 0.10, 1.0);

        // Domain-warped organic multi-angle Pacific swells (zero regular grid stripes!)
        vec2 warp = vec2(wNoise(xz * 0.028 + vec2(t * 0.08, 0.0)), wNoise(xz * 0.028 + vec2(4.2, -t * 0.06))) * 6.5;
        vec2 pA = (xz + warp) * 0.085;
        vec2 pB = (xz * mat2(0.82, -0.57, 0.57, 0.82) - warp * 0.5) * 0.17;
        float hA0 = wNoise(pA + vec2(t * 0.22, -t * 0.14));
        float hAx = wNoise(pA + vec2(0.08 + t * 0.22, -t * 0.14));
        float hAz = wNoise(pA + vec2(t * 0.22, 0.08 - t * 0.14));
        float hB0 = wNoise(pB + vec2(-t * 0.30, t * 0.20));
        float hBx = wNoise(pB + vec2(0.08 - t * 0.30, t * 0.20));
        float hBz = wNoise(pB + vec2(-t * 0.30, 0.08 + t * 0.20));
        vec2 g = (vec2(hA0 - hAx, hA0 - hAz) * 0.52 + vec2(hB0 - hBx, hB0 - hBz) * 0.34) * swellFade;

        // Fine sparkling capillary ripples near shoreline & cliffs
        float f0 = wNoise(xz * 0.72 + vec2(-t * 0.52, t * 0.38));
        float fx = wNoise((xz + vec2(0.14, 0.0)) * 0.72 + vec2(-t * 0.52, t * 0.38));
        float fz = wNoise((xz + vec2(0.0, 0.14)) * 0.72 + vec2(-t * 0.52, t * 0.38));
        g += vec2(f0 - fx, f0 - fz) * 0.32 * detailFade;

        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float ndv = max(dot(N, V), 0.001);

        // Schlick Fresnel sky reflection over deep Pacific swells
        float fresnel = 0.032 + 0.968 * pow(1.0 - ndv, 4.4);
        vec3 R = reflect(-V, N);
        float rSun = max(dot(R, L), 0.0);
        vec3 skyRefl = mix(uHorizonCol * 0.88, uSkyZenith * 1.15, smoothstep(0.0, 0.42, max(R.y, 0.0)));
        skyRefl += uSunCol * pow(rSun, 7.0) * 0.52;

        // Backlit turquoise-emerald subsurface scattering through wave crests facing the setting sun!
        float crestHeight = clamp(hA0 * 0.65 + hB0 * 0.35, 0.0, 1.0);
        float backLit = pow(max(dot(V, -L + N * 0.55), 0.0), 3.0);
        vec3 sss = uCrestCol * (0.22 + 0.85 * crestHeight) * (0.30 + 1.25 * backLit);

        vec3 waterCol = mix(uDeepCol + sss, skyRefl, clamp(fresnel * 0.88, 0.10, 0.92));

        // Blazing golden-orange anisotropic Pacific sun glitter path shimmering to the horizon!
        vec3 H = normalize(L + V);
        float ndh = max(dot(N, H), 0.0);
        float specBroad = pow(ndh, 38.0) * 0.45;
        float specSparkle = pow(ndh, 340.0) * (3.6 * detailFade + 1.2);
        waterCol += uSunCol * (specBroad + specSparkle);

        // Soft organic coastal surf foam band along rocky coastal cliff edge
        float distFromCenter = length(xz - vec2(12.0, -4.0));
        float surfNoise = wNoise(xz * 0.12 + vec2(t * 0.18, -t * 0.12));
        float surfBand = exp(-pow((distFromCenter - 84.0 + surfNoise * 8.0) * 0.09, 2.0));
        float surfLine = smoothstep(0.50, 0.88, wNoise(xz * 0.26 - vec2(t * 0.25, 0.0))) * surfBand;
        waterCol = mix(waterCol, vec3(0.92, 0.85, 0.78), clamp(surfLine * 0.42, 0.0, 0.45));

        // Horizon atmospheric haze blending seamlessly into California sunset sky
        float fogF = 1.0 - exp(-pow(camDist * uFogDensity * 0.85, 2.0));
        waterCol = mix(waterCol, mix(uFogColor, uHorizonCol * 0.68, 0.42), clamp(fogF, 0.0, 0.96));

        gl_FragColor = vec4(clamp(waterCol, vec3(0.0), vec3(14.0)), 1.0);
      }
    `
  });

  const oceanGeo = new THREE.PlaneGeometry(920, 920, 1, 1);
  oceanGeo.rotateX(-Math.PI * 0.5);
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(-40, OCEAN_Y, -30);
  oceanMesh.userData.skipWireframe = true;
  scene.add(oceanMesh);

  return { oceanMesh, uniforms };
}

// --- Sculpted California Fan Palm Builder (Curved Trunk + Arching Frond Crown) ---
function createCaliforniaPalmTree(trunkMat, frondMat, height = 13.5, curveLean = 1.4, leanAngle = 0) {
  const group = new THREE.Group();
  const segs = 7;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const bend = Math.sin(t * Math.PI * 0.62) * curveLean;
    pts.push(new THREE.Vector3(Math.cos(leanAngle) * bend, t * height, Math.sin(leanAngle) * bend));
  }
  const trunkCurve = new THREE.CatmullRomCurve3(pts);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 10, 0.23, 7, false);
  // Subtle natural trunk taper toward top crown
  const posAttr = trunkGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const t = THREE.MathUtils.clamp(y / height, 0, 1);
    const center = trunkCurve.getPoint(t);
    const taper = THREE.MathUtils.lerp(1.18, 0.58, t);
    posAttr.setXYZ(
      i,
      center.x + (posAttr.getX(i) - center.x) * taper,
      y,
      center.z + (posAttr.getZ(i) - center.z) * taper
    );
  }
  trunkGeo.computeVertexNormals();
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.castShadow = false;
  group.add(trunkMesh);

  const topPt = pts[pts.length - 1];
  const crown = new THREE.Group();
  crown.position.copy(topPt);
  group.add(crown);

  const frondCount = 11;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.18;
    const droop = 0.25 + (i % 3) * 0.22;
    const len = 3.2 + (i % 3) * 0.55;
    const fShape = new THREE.Shape();
    fShape.moveTo(0, 0);
    fShape.quadraticCurveTo(len * 0.45, 0.42, len, 0);
    fShape.quadraticCurveTo(len * 0.45, -0.42, 0, 0);
    const fGeo = new THREE.ShapeGeometry(fShape, 5);
    // Arch downward smoothly along frond length
    const fp = fGeo.attributes.position;
    for (let k = 0; k < fp.count; k++) {
      const fx = fp.getX(k);
      const fy = fp.getY(k);
      const u = fx / len;
      const archY = Math.sin(u * Math.PI * 0.78) * 0.85 - u * u * (1.25 + droop);
      fp.setXYZ(k, fx, archY, fy);
    }
    fGeo.computeVertexNormals();
    const frond = new THREE.Mesh(fGeo, frondMat);
    frond.rotation.y = ang;
    crown.add(frond);
  }
  return { group, crown };
}

/**
 * Builds the complete Golden-Hour California LA Viaduct & Pacific Coast Highway US 1 world!
 */
export function createCoastalViaductWorld(renderer, scene, track, v2Assets = null) {
  let activePresetIdx = 0;
  let activePreset = ATMOSPHERE_PRESETS[0];

  scene.fog = new THREE.FogExp2(activePreset.fogHex, activePreset.fogDensity);
  const sky = buildSkyAndPMREM(renderer, scene, activePreset);
  const ocean = createSunsetPacificOcean(scene, activePreset);

  // --- Dual-Temperature Chiaroscuro California Sunset Lighting ---
  const hemiLight = new THREE.HemisphereLight(
    activePreset.hemiSkyHex,
    activePreset.hemiGroundHex,
    activePreset.hemiIntensity
  );
  scene.add(hemiLight);

  const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const shadowRes = isCoarse ? 1024 : 2048;
  const keyLight = new THREE.DirectionalLight(activePreset.keyLightHex, activePreset.keyLightIntensity);
  keyLight.position.copy(activePreset.sunDir).multiplyScalar(135);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.camera.near = 20;
  keyLight.shadow.camera.far = 310;
  const sSpan = 128;
  keyLight.shadow.camera.left = -sSpan;
  keyLight.shadow.camera.right = sSpan;
  keyLight.shadow.camera.top = sSpan;
  keyLight.shadow.camera.bottom = -sSpan;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.05;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Cool Pacific azure opposite rim light for rich warm-vs-cool contrast on concrete viaduct arches & GT clearcoat!
  const rimLight = new THREE.DirectionalLight(activePreset.rimLightHex, activePreset.rimLightIntensity);
  rimLight.position.set(80, 48, 72);
  scene.add(rimLight);

  // --- Architectural Concrete, Cliff & Foliage Materials ---
  const cTex = v2Assets?.textures?.concrete;
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xc2b8aa,
    map: cTex?.map || null,
    normalMap: cTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: cTex?.roughnessMap || null,
    roughness: 0.82,
    metalness: 0.04,
    envMapIntensity: 0.85
  });

  const archConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xd4c8b8,
    map: cTex?.map || null,
    normalMap: cTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: cTex?.roughnessMap || null,
    roughness: 0.76,
    metalness: 0.05,
    envMapIntensity: 0.95
  });

  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0x5c4c42,
    normalMap: cTex?.normalMap || null,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.45
  });

  const cliffFoliageMat = new THREE.MeshStandardMaterial({
    color: 0x2c3c28,
    roughness: 0.90,
    metalness: 0.02
  });

  const lampSteelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4450,
    roughness: 0.42,
    metalness: 0.86,
    envMapIntensity: 1.35
  });

  const sodiumLampMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(4.0, 2.2, 0.72)
  });

  const palmTrunkMat = new THREE.MeshStandardMaterial({
    color: 0x4b3c30,
    roughness: 0.90,
    metalness: 0.02
  });

  const palmFrondMat = new THREE.MeshStandardMaterial({
    color: 0x243b24,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide
  });

  // --- 1. Continuous Elevated Coastal Viaduct Parapets & Underside Box Girder ---
  const { leftParapet, rightParapet, underDeck } = track.buildViaductDeckStructureGeometry();
  const leftParapetMesh = new THREE.Mesh(leftParapet, concreteMat);
  leftParapetMesh.castShadow = true;
  leftParapetMesh.receiveShadow = true;
  const rightParapetMesh = new THREE.Mesh(rightParapet, concreteMat);
  rightParapetMesh.castShadow = true;
  rightParapetMesh.receiveShadow = true;
  const underDeckMesh = new THREE.Mesh(underDeck, concreteMat);
  scene.add(leftParapetMesh, rightParapetMesh, underDeckMesh);

  // --- 2. Monumental LA Concrete Viaduct Ribbon Arches & Deep Coastal Piers ---
  // Spans dramatically over the coastal highway & plunges piers -16m down into the rocky ocean cove!
  const viaductGroup = new THREE.Group();
  viaductGroup.name = 'la_concrete_viaduct_arches';

  const pierGeo = new THREE.BoxGeometry(2.6, 16.0, 3.2);
  const capGeo = new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 2.4, 1.6, 3.6);
  const pierCount = 26;
  for (let i = 0; i < pierCount; i++) {
    const f = track.sampleAtS((i / pierCount) * track.totalLength);
    const pierUnit = new THREE.Group();
    pierUnit.position.copy(f.pos);
    pierUnit.rotation.y = f.yaw;

    // Crossbeam cap underneath highway deck
    const cap = new THREE.Mesh(capGeo, concreteMat);
    cap.position.set(0, -2.9, 0);
    pierUnit.add(cap);

    // Twin tapered concrete support columns plunging down into coastal rocks / ocean floor
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(pierGeo, concreteMat);
      col.position.set(side * (ROAD_HALF_WIDTH - 2.6), -10.8, 0);
      pierUnit.add(col);
    }
    viaductGroup.add(pierUnit);
  }

  // Iconic LA Sixth-Street / Arroyo Seco Sweeping Twin Concrete Ribbon Arches straddling the highway!
  const archSpanPositions = [
    0.04, 0.14, 0.24,  // Pacific Cliff Straight (dramatic golden sunset framing!)
    0.48, 0.56, 0.64,  // LA Concrete Viaduct Inland Section
    0.76, 0.88         // South Viaduct Return
  ];
  const archSpanHalfW = ROAD_HALF_WIDTH + 1.15;
  const archHeight = 14.8;
  const archCurvePts = [];
  for (let k = 0; k <= 16; k++) {
    const u = k / 16;
    const x = THREE.MathUtils.lerp(-archSpanHalfW, archSpanHalfW, u);
    const y = Math.sin(u * Math.PI) * archHeight + 0.4;
    archCurvePts.push(new THREE.Vector3(x, y, 0));
  }
  const archRibbonCurve = new THREE.CatmullRomCurve3(archCurvePts);
  const archTubeGeo = new THREE.TubeGeometry(archRibbonCurve, 24, 0.72, 8, false);
  // Subtle square-ribbed architectural concrete profile
  archTubeGeo.scale(1.0, 1.0, 1.35);

  const cableMat = new THREE.MeshStandardMaterial({ color: 0xbac2cc, metalness: 0.85, roughness: 0.28 });
  const suspenderGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.0, 6);

  // Subtle volumetric golden sunset shafts slanting under key viaduct arches
  const shaftUniforms = {
    uColor: { value: activePreset.sunColor.clone() },
    uOpacity: { value: 0.16 }
  };
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: shaftUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewD;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewD = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewD;
      void main() {
        float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewD))), 1.7);
        float lenFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float a = edge * lenFade * uOpacity;
        gl_FragColor = vec4(uColor * a, a);
      }
    `
  });
  const shaftGeo = new THREE.CylinderGeometry(2.2, 7.5, 28, 16, 1, true);

  for (const frac of archSpanPositions) {
    const f = track.sampleAtS(frac * track.totalLength);
    const archGroup = new THREE.Group();
    archGroup.position.copy(f.pos);
    archGroup.rotation.y = f.yaw;

    // Twin splayed sculptural concrete ribbon arches (iconic LA Sixth-Street Viaduct silhouette!)
    for (const tilt of [-0.14, 0.14]) {
      const rib = new THREE.Mesh(archTubeGeo, archConcreteMat);
      rib.rotation.x = tilt;
      rib.position.z = tilt * 12.0;
      rib.castShadow = true;
      rib.receiveShadow = true;
      archGroup.add(rib);
    }

    // Graceful cantilevered outer tie-rods strictly outside the 20m roadway (ZERO center-road vertical poles!)
    for (const side of [-1, 1]) {
      const haunch = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4.4, 5.2), archConcreteMat);
      haunch.position.set(side * (archSpanHalfW + 0.2), -0.6, 0);
      archGroup.add(haunch);

      const uAttach = side < 0 ? 0.14 : 0.86;
      const pt = archRibbonCurve.getPoint(uAttach);
      const h = pt.y - 0.8;
      const rod = new THREE.Mesh(suspenderGeo, cableMat);
      rod.scale.y = h;
      rod.position.set(side * (ROAD_HALF_WIDTH + 0.68), h * 0.5 + 0.7, 0);
      rod.rotation.z = side * 0.18;
      archGroup.add(rod);
    }

    // Golden-hour volumetric light beam slicing diagonally through the arch onto the coastal road!
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(-4.0, 8.5, 0);
    shaft.rotation.z = -0.68;
    shaft.userData.skipWireframe = true;
    archGroup.add(shaft);

    viaductGroup.add(archGroup);
  }
  scene.add(viaductGroup);

  // --- 3. Sculpted California Coastal Bluffs, Interior Canyon Island & Distant Big Sur Headlands ---
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'california_coastal_bluffs';

  // Interior Coastal Canyon Bluff Island (fills the center of the loop cleanly with warm sunset sandstone ridges!)
  const islandGeo = new THREE.CylinderGeometry(34, 56, 26, 24, 5);
  const ip = islandGeo.attributes.position;
  for (let i = 0; i < ip.count; i++) {
    const x = ip.getX(i);
    const y = ip.getY(i);
    const z = ip.getZ(i);
    const ang = Math.atan2(z, x);
    const ridge = Math.sin(ang * 3.0 + 0.5) * 4.2 + Math.cos(ang * 5.0 - 1.2) * 2.4;
    const radScale = 1.0 + 0.14 * Math.sin(ang * 2.0 + 0.8);
    const topDome = y > 0 ? Math.max(0, 1.0 - Math.hypot(x, z) / 48.0) * 14.0 : 0;
    ip.setXYZ(i, x * radScale, y + topDome + (y > -10 ? ridge * 0.65 : 0), z * (1.28 * radScale));
  }
  islandGeo.computeVertexNormals();
  const islandMesh = new THREE.Mesh(islandGeo, cliffMat);
  islandMesh.position.set(4, -3.5, -8);
  islandMesh.receiveShadow = true;
  terrainGroup.add(islandMesh);

  // Coastal sage chaparral crest cap on top of the canyon bluff
  const capGeoBluff = new THREE.SphereGeometry(28, 18, 10);
  capGeoBluff.scale(1.15, 0.34, 1.48);
  const bluffCap = new THREE.Mesh(capGeoBluff, cliffFoliageMat);
  bluffCap.position.set(4, 14.5, -8);
  terrainGroup.add(bluffCap);

  // Sculpted Inland California Santa Monica Coastal Mountain Range (multi-ridge natural terrain, ZERO sharp pyramids!)
  const rangeGeo = new THREE.PlaneGeometry(360, 460, 48, 56);
  rangeGeo.rotateX(-Math.PI * 0.5);
  const rp = rangeGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const rx = rp.getX(i);
    const rz = rp.getZ(i);
    // Rise organically eastward (rx > -90) into layered Santa Monica sunset canyon ridgelines
    const slope = THREE.MathUtils.smoothstep(rx, -115, 95);
    const edgeFade = 1.0 - THREE.MathUtils.smoothstep(Math.abs(rz), 130, 224);
    const ridge1 = Math.sin(rz * 0.022 + rx * 0.015) * 14.0 + Math.cos(rz * 0.048 - rx * 0.026) * 8.0;
    const ridge2 = Math.sin(rx * 0.065 + rz * 0.042) * 4.5 + Math.cos(rx * 0.11 - rz * 0.085) * 2.4;
    const canyon = Math.abs(Math.sin(rz * 0.028 + 0.8)) * 11.0;
    const elev = Math.max(0, (slope * (38.0 + canyon) + ridge1 * slope + ridge2 * slope) * edgeFade);
    rp.setY(i, OCEAN_Y - 5.5 + elev);
  }
  rangeGeo.computeVertexNormals();
  const rangeMesh = new THREE.Mesh(rangeGeo, cliffMat);
  rangeMesh.position.set(228, 0, 12);
  terrainGroup.add(rangeMesh);

  // Craggy Big Sur / Malibu Stratified Basalt Sea Headlands & Low Jagged Reef Outcrops (zero smooth eggs!)
  const headlandSpecs = [
    { x: -168, z: -48, rx: 34, h: 19, rz: 22, rot: 0.4 },
    { x: -195, z: -135, rx: 46, h: 27, rz: 30, rot: -0.3 },
    { x: -152, z:  64, rx: 28, h: 14, rz: 19, rot: 0.9 },
    { x:  -72, z: -225, rx: 58, h: 31, rz: 32, rot: 0.2 },
    { x:   48, z: -230, rx: 52, h: 26, rz: 28, rot: -0.5 }
  ];
  for (const st of headlandSpecs) {
    const sGeo = new THREE.CylinderGeometry(st.rx * 0.42, st.rx, st.h, 14, 5);
    const sp = sGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const vx = sp.getX(i);
      const vy = sp.getY(i);
      const vz = sp.getZ(i);
      const ang = Math.atan2(vz, vx);
      // Craggy stepped coastal volcanic cliff strata + jagged ridgeline
      const strata = Math.sin(vy * 0.65) * 1.4;
      const crag = Math.sin(ang * 3.0 + st.rot * 4.0) * 0.24 + Math.cos(ang * 5.0 - vy * 0.2) * 0.16;
      const topRidge = vy > st.h * 0.2 ? Math.sin(vx * 0.12 + vz * 0.09) * 3.6 : 0;
      sp.setXYZ(
        i,
        vx * (1.0 + crag) + strata,
        vy + topRidge,
        vz * (st.rz / st.rx) * (1.0 - crag * 0.6)
      );
    }
    sGeo.computeVertexNormals();
    const sMesh = new THREE.Mesh(sGeo, cliffMat);
    sMesh.position.set(st.x, OCEAN_Y + st.h * 0.36, st.z);
    sMesh.rotation.y = st.rot;
    terrainGroup.add(sMesh);
  }
  scene.add(terrainGroup);

  // --- 4. Silhouetted Swaying California Fan Palms (Grounded solidly on sculpted concrete pier columns!) ---
  const palmCrowns = [];
  const palmGroup = new THREE.Group();
  const planterGeo = new THREE.CylinderGeometry(1.32, 1.48, 1.2, 10);
  const planterPierGeo = new THREE.CylinderGeometry(0.92, 1.25, 16.0, 8);
  const palmTotal = 26;
  for (let i = 0; i < palmTotal; i++) {
    const f = track.sampleAtS(((i + 0.35) / palmTotal) * track.totalLength);
    // Grounded cleanly on concrete pier planters along the inland viaduct shoulder (ocean view stays 100% open!)
    const offset = ROAD_HALF_WIDTH + 2.15 + (i % 3) * 0.75;
    const px = f.pos.x + f.right.x * offset;
    const pz = f.pos.z + f.right.z * offset;
    const h = 12.2 + (i % 4) * 2.4;
    const palm = createCaliforniaPalmTree(palmTrunkMat, palmFrondMat, h, 1.35 + (i % 3) * 0.5, f.yaw - 1.2);
    palm.group.position.set(px, -0.35, pz);
    const planter = new THREE.Mesh(planterGeo, concreteMat);
    planter.position.set(px, -0.85, pz);
    const stemPier = new THREE.Mesh(planterPierGeo, concreteMat);
    stemPier.position.set(px, -9.2, pz);
    palmGroup.add(planter, stemPier, palm.group);
    palmCrowns.push({ crown: palm.crown, phase: i * 1.17 });
  }
  scene.add(palmGroup);

  // Slender California Highway Amber Sodium Streetlamps along viaduct parapets
  const lampGroup = new THREE.Group();
  const lampHaloTex = createSoftHaloTex(255, 184, 92);
  const lampHaloMat = new THREE.SpriteMaterial({
    map: lampHaloTex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 8.2, 8);
  const armGeo = new THREE.BoxGeometry(2.4, 0.10, 0.12);
  const headGeo = new THREE.BoxGeometry(0.68, 0.12, 0.28);

  const lampCount = 24;
  for (let i = 0; i < lampCount; i++) {
    const f = track.sampleAtS(((i + 0.5) / lampCount) * track.totalLength);
    const side = i % 2 === 0 ? 1 : -1;
    const unit = new THREE.Group();
    unit.position.set(
      f.pos.x + f.right.x * side * (ROAD_HALF_WIDTH + 0.65),
      0.85,
      f.pos.z + f.right.z * side * (ROAD_HALF_WIDTH + 0.65)
    );
    unit.rotation.y = f.yaw;

    const pole = new THREE.Mesh(poleGeo, lampSteelMat);
    pole.position.y = 4.1;
    const arm = new THREE.Mesh(armGeo, lampSteelMat);
    arm.position.set(-side * 1.15, 8.15, 0);
    const head = new THREE.Mesh(headGeo, sodiumLampMat);
    head.position.set(-side * 2.15, 8.05, 0);
    const halo = new THREE.Sprite(lampHaloMat);
    halo.position.set(-side * 2.15, 7.95, 0);
    halo.scale.set(4.2, 4.2, 1.0);
    halo.userData.skipWireframe = true;

    unit.add(pole, arm, head, halo);
    lampGroup.add(unit);
  }
  scene.add(lampGroup);

  // --- 5. Glowing Time-Attack / Drift Checkpoint Gates (10 Sleek Coastal Light Arches) ---
  const gateMeshes = [];
  const gateGroup = new THREE.Group();
  const gatePylonGeo = new THREE.BoxGeometry(0.32, 6.2, 0.42);
  const gateHeaderGeo = new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 0.4, 0.22, 0.36);

  for (let i = 0; i < track.gates.length; i++) {
    const g = track.gates[i];
    const gObj = new THREE.Group();
    gObj.position.copy(g.pos);
    gObj.rotation.y = g.yaw;

    const glowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.55, 0.48),
      transparent: true,
      opacity: 0.42
    });
    const pylonL = new THREE.Mesh(gatePylonGeo, lampSteelMat);
    pylonL.position.set(-ROAD_HALF_WIDTH - 0.1, 3.1, 0);
    const pylonR = new THREE.Mesh(gatePylonGeo, lampSteelMat);
    pylonR.position.set( ROAD_HALF_WIDTH + 0.1, 3.1, 0);

    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.8, 0.18), glowMat);
    stripL.position.set(-ROAD_HALF_WIDTH + 0.08, 3.1, 0);
    const stripR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.8, 0.18), glowMat);
    stripR.position.set( ROAD_HALF_WIDTH - 0.08, 3.1, 0);

    const topBar = new THREE.Mesh(gateHeaderGeo, glowMat);
    topBar.position.set(0, 6.25, 0);

    gObj.add(pylonL, pylonR, stripL, stripR, topBar);
    gateGroup.add(gObj);
    gateMeshes.push({ group: gObj, glowMat });
  }
  scene.add(gateGroup);

  // --- 6. Subtle Coastal Drift Smoke Puff Pool (InstancedMesh, zero GC allocation!) ---
  const MAX_PUFFS = 72;
  const puffGeo = new THREE.IcosahedronGeometry(0.45, 1);
  const puffMat = new THREE.MeshBasicMaterial({
    color: 0xe6ddd4,
    transparent: true,
    opacity: 0.28,
    depthWrite: false
  });
  const puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
  puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  puffMesh.frustumCulled = false;
  puffMesh.userData.skipWireframe = true;
  const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX_PUFFS; i++) puffMesh.setMatrixAt(i, _zeroMat);
  puffMesh.instanceMatrix.needsUpdate = true;
  scene.add(puffMesh);

  function setAtmosphere(idx) {
    activePresetIdx = ((idx % ATMOSPHERE_PRESETS.length) + ATMOSPHERE_PRESETS.length) % ATMOSPHERE_PRESETS.length;
    activePreset = ATMOSPHERE_PRESETS[activePresetIdx];

    sky.skyUniforms.uSunDir.value.copy(activePreset.sunDir);
    sky.skyUniforms.uSunCol.value.copy(activePreset.sunColor);
    sky.skyUniforms.uZenithCol.value.copy(activePreset.skyZenith);
    sky.skyUniforms.uMidCol.value.copy(activePreset.skyMid);
    sky.skyUniforms.uHorizonCol.value.copy(activePreset.skyHorizon);
    sky.rebuildPMREM(activePreset);

    ocean.uniforms.uSunDir.value.copy(activePreset.sunDir);
    ocean.uniforms.uSunCol.value.copy(activePreset.sunColor);
    ocean.uniforms.uDeepCol.value.copy(activePreset.oceanDeep);
    ocean.uniforms.uCrestCol.value.copy(activePreset.oceanCrest);
    ocean.uniforms.uHorizonCol.value.copy(activePreset.skyHorizon);
    ocean.uniforms.uSkyZenith.value.copy(activePreset.skyZenith);
    ocean.uniforms.uFogColor.value.setHex(activePreset.fogHex);
    ocean.uniforms.uFogDensity.value = activePreset.fogDensity;

    keyLight.color.setHex(activePreset.keyLightHex);
    keyLight.intensity = activePreset.keyLightIntensity;
    keyLight.position.copy(activePreset.sunDir).multiplyScalar(135);
    rimLight.color.setHex(activePreset.rimLightHex);
    rimLight.intensity = activePreset.rimLightIntensity;
    hemiLight.color.setHex(activePreset.hemiSkyHex);
    hemiLight.groundColor.setHex(activePreset.hemiGroundHex);
    hemiLight.intensity = activePreset.hemiIntensity;
    scene.fog.color.setHex(activePreset.fogHex);
    scene.fog.density = activePreset.fogDensity;

    shaftUniforms.uColor.value.copy(activePreset.sunColor);
    shaftUniforms.uOpacity.value = activePreset.id === 'malibu-blue-hour' ? 0.11 : 0.17;
    lampHaloMat.opacity = activePreset.id === 'malibu-blue-hour' ? 0.92 : 0.68;
    renderer.shadowMap.needsUpdate = true;

    return activePreset;
  }

  function update(elapsed, activeGateIdx = 0, isDriving = false) {
    sky.skyUniforms.uTime.value = elapsed;
    ocean.uniforms.uTime.value = elapsed;

    // Gentle coastal ocean breeze swaying California palm fronds
    for (let i = 0; i < palmCrowns.length; i++) {
      const pc = palmCrowns[i];
      pc.crown.rotation.z = Math.sin(elapsed * 1.15 + pc.phase) * 0.055;
      pc.crown.rotation.x = Math.cos(elapsed * 0.85 + pc.phase) * 0.035;
    }

    // Highlight active next time-attack checkpoint gate in crisp glowing sunset gold/cyan!
    for (let i = 0; i < gateMeshes.length; i++) {
      const gm = gateMeshes[i];
      const isNext = isDriving && i === activeGateIdx;
      const pulse = 0.85 + 0.15 * Math.sin(elapsed * 5.2);
      if (isNext) {
        gm.glowMat.color.setRGB(1.4 * pulse, 3.2 * pulse, 3.4 * pulse);
        gm.glowMat.opacity = 0.92;
      } else {
        gm.glowMat.color.setRGB(2.6, 1.45, 0.42);
        gm.glowMat.opacity = isDriving ? 0.34 : 0.24;
      }
    }
  }

  return {
    getAtmosphere: () => activePreset,
    getAtmosphereIndex: () => activePresetIdx,
    setAtmosphere,
    update,
    puffMesh,
    MAX_PUFFS,
    oceanMesh: ocean.oceanMesh,
    dispose() {
      sky.dispose();
      ocean.oceanMesh.geometry.dispose();
      ocean.oceanMesh.material.dispose();
      lampHaloTex.dispose();
    }
  };
}
