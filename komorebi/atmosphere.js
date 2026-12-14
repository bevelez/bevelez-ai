// KOMOREBI v2 — Kyoto Golden-Hour Sky Dome, PMREM IBL, 4096^2 Real-Time Sun & Lantern Lights,
// Diagonal Volumetric Skylight Sunbeams, Curling Onsen Hot-Spring Steam, Dust Motes & Drifting Leaves.

import * as THREE from 'three';
import { LAYOUT, SUN_CONFIG } from './config.js';

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createKomorebiAtmosphere(renderer, scene, materials, archData, opts = {}) {
  const isMobile = opts.isMobile ?? (typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  ));
  const sunDir = new THREE.Vector3(...SUN_CONFIG.sunDir).normalize();

  // =========================================================================
  // 1. Kyoto Golden-Autumn Panoramic Sky Dome + PMREM Specular IBL
  // =========================================================================
  const skyGeo = new THREE.SphereGeometry(135, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      tSky:        { value: materials.skyTexture },
      uSunDir:     { value: sunDir },
      uSkyTint:    { value: new THREE.Vector3(1.0, 1.0, 1.0) },
      uSunGain:    { value: 1.0 },
      uMoonAmount: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSky;
      uniform vec3 uSunDir;
      uniform vec3 uSkyTint;
      uniform float uSunGain;
      uniform float uMoonAmount;
      varying vec3 vDir;

      float starHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 d = normalize(vDir);
        // Align kyoto_autumn_sky.webp's golden sun glow (~u=0.405) seamlessly with uSunDir azimuth!
        float sunAz = atan(uSunDir.z, uSunDir.x);
        float az = atan(d.z, d.x) - sunAz;
        float u = fract(az / 6.2831853 + 0.405);
        float elev = asin(clamp(d.y, -1.0, 1.0));
        float v = clamp(elev / (1.5707963 * 0.92), 0.0, 1.0);
        vec3 texCol = texture2D(tSky, vec2(u, mix(0.04, 0.99, v))).rgb;

        // Physical atmospheric HDR lift + warm sun corona disk matching sunDir
        float sunDot = max(dot(d, uSunDir), 0.0);
        vec3 sunCorona = (vec3(2.8, 1.75, 0.85) * pow(sunDot, 22.0) * 0.55
                        + vec3(6.5, 4.4, 2.2) * pow(sunDot, 280.0)) * uSunGain;

        // Luminous Kyoto Moonlit Onsen sky: deep indigo zenith + silver full moon + crisp starfield!
        vec3 moonDir = normalize(vec3(0.28, 0.46, 0.84));
        float mDot = max(dot(d, moonDir), 0.0);
        vec3 nightSky = mix(vec3(0.07, 0.12, 0.24), vec3(0.015, 0.032, 0.085), pow(clamp(d.y, 0.0, 1.0), 0.55));
        float moonDisk = smoothstep(0.9986, 0.9993, mDot);
        vec3 moonGlow = vec3(0.55, 0.74, 1.15) * pow(mDot, 24.0) * 0.58
                      + vec3(1.15, 1.38, 1.85) * pow(mDot, 160.0) * 0.65
                      + vec3(3.4, 3.8, 4.4) * moonDisk;
        vec2 starGrid = floor(vec2(atan(d.z, d.x) * 44.0, asin(clamp(d.y, 0.0, 1.0)) * 44.0));
        float sh = starHash(starGrid);
        float star = smoothstep(0.991, 0.999, sh) * smoothstep(0.12, 0.52, d.y);
        nightSky += moonGlow + vec3(0.75, 0.86, 1.10) * star * 1.1;

        vec3 dayHdr = texCol * mix(1.55, 1.15, v) * uSkyTint + sunCorona;
        vec3 skyHdr = mix(dayHdr, nightSky + texCol * vec3(0.08, 0.12, 0.24), uMoonAmount);

        // Deep muted misty Kyoto mountain silhouette tint below horizon
        vec3 belowDay = mix(vec3(0.24, 0.20, 0.17), vec3(0.08, 0.07, 0.06), smoothstep(0.0, -0.35, d.y)) * uSkyTint;
        vec3 belowNight = vec3(0.025, 0.038, 0.065);
        vec3 belowCol = mix(belowDay, belowNight, uMoonAmount);
        vec3 col = mix(belowCol, skyHdr, smoothstep(-0.04, 0.03, d.y));

        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'KyotoAutumnSkyDome';
  skyDome.frustumCulled = false;
  skyDome.userData.skipWireframe = true;
  scene.add(skyDome);

  // Subtle warm golden-hour distance fog tying distant sanctuary walls into mountain haze
  scene.fog = new THREE.FogExp2(0x3a2c22, 0.0085);

  // Build crisp PMREM environment map from the procedural golden-autumn sky so wet stone, bronze,
  // copper hoops, and lacquered vermilion reflect realistic Kyoto sky + warm ground!
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  const envSkyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSunDir: { value: sunDir } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying vec3 vD;
      void main() {
        vec3 d = normalize(vD);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 sky = mix(vec3(1.15, 0.78, 0.48), vec3(0.24, 0.44, 0.88), pow(h, 0.52));
        sky += vec3(3.2, 2.0, 1.0) * pow(max(dot(d, uSunDir), 0.0), 18.0);
        vec3 ground = mix(vec3(0.22, 0.16, 0.12), vec3(0.08, 0.07, 0.06), clamp(-d.y * 2.0, 0.0, 1.0));
        gl_FragColor = vec4(mix(ground, sky, smoothstep(-0.06, 0.06, d.y)), 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), envSkyMat));
  const envRT = pmrem.fromScene(envScene, 0.035);
  scene.environment = envRT.texture;
  pmrem.dispose();

  // =========================================================================
  // 2. Real-Time 4096^2 Directional Sun + Soft Hemisphere + Flickering Lantern Lights
  // =========================================================================
  const isUltra = opts.quality === 'ultra';
  const sunLight = new THREE.DirectionalLight(0xffcf94, 5.4);
  sunLight.position.copy(sunDir).multiplyScalar(28.0).add(new THREE.Vector3(0, 0, 3.0));
  sunLight.target.position.set(0, 0.5, 3.0);
  sunLight.castShadow = true;
  const shadowRes = isMobile ? 1024 : (isUltra ? 4096 : 2048);
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.left = -15.5;
  sunLight.shadow.camera.right = 15.5;
  sunLight.shadow.camera.top = 15.5;
  sunLight.shadow.camera.bottom = -15.5;
  sunLight.shadow.camera.near = 4.0;
  sunLight.shadow.camera.far = 54.0;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.045;
  sunLight.shadow.radius = 2.0;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle hemisphere fill (used for non-GI fallback & Direct-Only side of the G split wipe!)
  const hemiLight = new THREE.HemisphereLight(0x88aae0, 0x3b2c1e, 0.55);
  scene.add(hemiLight);

  const lanternPointLights = [];
  function attachLanternLights(lanternSpecs = []) {
    for (let i = 0; i < lanternSpecs.length; i++) {
      const sp = lanternSpecs[i];
      const baseIntensity = sp.isChochin ? 3.5 : 3.8;
      const dist = sp.isChochin ? 8.5 : 7.6;
      const pt = new THREE.PointLight(sp.isChochin ? 0xffa348 : 0xff973a, baseIntensity, dist, 1.85);
      pt.position.set(sp.x, sp.y, sp.z);
      pt.castShadow = false;
      scene.add(pt);
      lanternPointLights.push({
        light: pt,
        baseX: sp.x,
        baseIntensity,
        isChochin: Boolean(sp.isChochin),
        phase: i * 2.13 + 0.7,
      });
    }
    // Warm dynamic onsen-lamp / paper-lantern bounce onto wet engawa cedar deck & Torii 0 stone base (2 dedicated bounce PointLights!)
    const dynamicBounces = [
      { x: 5.25, y: 1.28, z: -2.15, color: 0xffa84c, intensity: 3.4, dist: 8.0, phase: 4.1, sway: false }, // Wet engawa cedar veranda & shoji warm glow!
      { x: 0.00, y: 0.92, z:  7.65, color: 0xff913a, intensity: 3.2, dist: 7.2, phase: 7.3, sway: false }, // Torii 0 granite Kamebara base & koi pond lantern bounce!
    ];
    for (let j = 0; j < dynamicBounces.length; j++) {
      const b = dynamicBounces[j];
      const pt = new THREE.PointLight(b.color, b.intensity, b.dist, 1.85);
      pt.position.set(b.x, b.y, b.z);
      pt.castShadow = false;
      scene.add(pt);
      lanternPointLights.push({
        light: pt,
        baseX: b.x,
        baseIntensity: b.intensity,
        isChochin: b.sway,
        phase: b.phase,
      });
    }
  }

  // =========================================================================
  // 3. Dramatic Diagonal Volumetric Golden Sunbeams (Skylights + Vermilion Torii Gates!)
  // =========================================================================
  const shaftsGroup = new THREE.Group();
  shaftsGroup.name = 'VolumetricSunbeams';
  scene.add(shaftsGroup);

  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 1.0 },
      uColor: { value: new THREE.Vector3(1.35, 0.88, 0.44) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;

      float sHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float sNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
          mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Ultra-soft grazing fade ensures zero visible geometric plane edges from any angle!
        float edgeView = pow(abs(dot(normalize(vNormalW), V)), 1.55);
        float sideFade = sin(vUv.x * 3.14159265);
        sideFade = pow(clamp(sideFade, 0.0, 1.0), 1.70);
        float lenFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.14, vUv.y);

        // Subtle rafter-slit & maple-bough ray striations + drifting humid air turbulence
        float slits = 0.62 + 0.38 * sin(vUv.x * 22.0 + 0.8 * sin(vUv.x * 7.0));
        float dust = 0.72 + 0.44 * sNoise(vec2(vUv.x * 3.8 + uTime * 0.04, vUv.y * 2.6 - uTime * 0.09));
        float floorFade = smoothstep(0.06, 0.85, vWorldPos.y);
        float camFade = smoothstep(1.2, 3.6, length(cameraPosition - vWorldPos));

        float alpha = edgeView * sideFade * lenFade * slits * dust * floorFade * camFade * 0.155 * uStrength;
        vec3 beamCol = uColor * mix(0.88, 1.24, vUv.y);
        gl_FragColor = vec4(beamCol * alpha, alpha);
      }
    `,
  });

  // Orient volumetric beam curtains cleanly along -sunDir from open roof skylight bays AND Torii procession!
  const beamDir = sunDir.clone().negate();
  const beamQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), beamDir);
  const beamLen = 9.4;

  for (const bay of archData.skylightBays) {
    const angles = [0, 0.58, -0.58];
    for (let ai = 0; ai < angles.length; ai++) {
      const geo = new THREE.PlaneGeometry(bay.width * 0.98, beamLen, 1, 1);
      geo.translate(0, -beamLen * 0.5, 0);
      const m = new THREE.Mesh(geo, shaftMat);
      m.position.set(bay.cx, bay.cy, bay.cz);
      m.quaternion.copy(beamQuat);
      m.rotateY(angles[ai]);
      m.renderOrder = 4;
      m.userData.skipWireframe = true;
      shaftsGroup.add(m);
    }
  }

  // Soft radial volumetric golden sunbeam cones cutting cleanly through the 3 Vermilion Torii Gates & maple boughs!
  // Uses smooth open-ended Fresnel cones so golden god-rays read unmistakably from EVERY angle (Onsen Hall AND Koi Pond)!
  const toriiConeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: shaftMat.uniforms.uTime,
      uStrength: { value: 1.85 },
      uColor: shaftMat.uniforms.uColor,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Smooth radial Fresnel dissolve -> silky cylindrical light shafts with ZERO hard cone edges!
        float fres = pow(abs(dot(normalize(vNormalW), V)), 2.10);
        float lenFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        float rays = 0.65 + 0.35 * sin(vUv.x * 37.699 + uTime * 0.14);
        float floorFade = smoothstep(0.05, 0.85, vWorldPos.y);
        float camFade = smoothstep(1.4, 3.6, length(cameraPosition - vWorldPos));
        float alpha = fres * lenFade * rays * floorFade * camFade * 0.265 * uStrength;
        vec3 col = uColor * mix(0.85, 1.25, vUv.y);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });
  const toriiShafts = [
    { cx:  1.45, cy: 6.20, cz:  7.85, rTop: 0.72, rBot: 2.15, len: 11.4 }, // Piercing right through Torii 1 over koi pond!
    { cx:  2.45, cy: 6.30, cz: 10.65, rTop: 0.68, rBot: 2.05, len: 11.0 }, // Slicing between Torii 1 & Torii 2!
    { cx:  2.15, cy: 6.20, cz: 14.05, rTop: 0.64, rBot: 1.95, len: 10.6 }, // Slicing through Torii 2 onto shrine approach!
    { cx: -0.95, cy: 5.75, cz:  6.45, rTop: 0.62, rBot: 1.85, len: 10.4 }, // Dappled crimson maple shaft across koi pond!
  ];
  const toriiShaftMat = toriiConeMat;
  for (const ts of toriiShafts) {
    const geo = new THREE.CylinderGeometry(ts.rTop, ts.rBot, ts.len, 24, 1, true);
    geo.translate(0, -ts.len * 0.5, 0);
    const m = new THREE.Mesh(geo, toriiConeMat);
    m.position.set(ts.cx, ts.cy, ts.cz);
    m.quaternion.copy(beamQuat);
    m.renderOrder = 4;
    m.userData.skipWireframe = true;
    shaftsGroup.add(m);
  }

  // =========================================================================
  // 4. Delicate Backlit Curling Hot-Spring Steam Wisps Hugging the Onsen Water
  // =========================================================================
  const STEAM_COUNT = isMobile ? 28 : 36;
  const rngSteam = mulberry32(909);
  const steamBaseGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const steamGeo = new THREE.InstancedBufferGeometry();
  steamGeo.index = steamBaseGeo.index;
  steamGeo.attributes.position = steamBaseGeo.attributes.position;
  steamGeo.attributes.uv = steamBaseGeo.attributes.uv;

  const steamOrigin = new Float32Array(STEAM_COUNT * 3);
  const steamMeta = new Float32Array(STEAM_COUNT * 4); // [phase, speed, scale, seed]
  const steamAspect = new Float32Array(STEAM_COUNT);   // >1 = delicate curling ribbon, <1 = low gliding mist
  const { pool } = LAYOUT;
  for (let i = 0; i < STEAM_COUNT; i++) {
    const isRibbon = i < Math.floor(STEAM_COUNT * 0.72);
    const isSouthMacroBelt = i >= Math.floor(STEAM_COUNT * 0.76); // Dedicated lantern-backlit ribbons curling right beside the Hinoki bucket & stool!
    const uX = isSouthMacroBelt ? (0.08 + rngSteam() * 0.58) : (0.14 + rngSteam() * 0.76);
    const uZ = isSouthMacroBelt ? (0.74 + rngSteam() * 0.24) : (0.22 + rngSteam() * 0.74);
    steamOrigin[i * 3 + 0] = pool.minX + uX * (pool.maxX - pool.minX);
    steamOrigin[i * 3 + 1] = 0.04 + rngSteam() * 0.08;
    steamOrigin[i * 3 + 2] = pool.minZ + uZ * (pool.maxZ - pool.minZ);
    steamMeta[i * 4 + 0] = rngSteam();
    steamMeta[i * 4 + 1] = isRibbon ? (0.068 + rngSteam() * 0.036) : (0.042 + rngSteam() * 0.024);
    steamMeta[i * 4 + 2] = isSouthMacroBelt ? (0.52 + rngSteam() * 0.34) : (isRibbon ? (0.58 + rngSteam() * 0.42) : (0.95 + rngSteam() * 0.65));
    steamMeta[i * 4 + 3] = rngSteam() * 16.0;
    steamAspect[i] = (isRibbon || isSouthMacroBelt) ? (1.45 + rngSteam() * 0.45) : (0.52 + rngSteam() * 0.18);
  }
  steamGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(steamOrigin, 3));
  steamGeo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(steamMeta, 4));
  steamGeo.setAttribute('aAspect', new THREE.InstancedBufferAttribute(steamAspect, 1));

  const steamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime:      { value: 0 },
      uSunDir:    { value: sunDir },
      uColorTop:  { value: new THREE.Vector3(1.52, 1.16, 0.78) },
      uColorBase: { value: new THREE.Vector3(0.76, 0.78, 0.84) },
      uBoost:     { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOrigin;
      attribute vec4 aMeta;
      attribute float aAspect;
      uniform float uTime;
      varying vec2 vUv;
      varying float vLife;
      varying float vSeed;
      varying float vHeight;
      varying float vAspect;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        float life = fract(aMeta.x + uTime * aMeta.y);
        vLife = life;
        vSeed = aMeta.w;
        vAspect = aAspect;

        // Low, graceful buoyant thermal rise hugging the emerald onsen water surface!
        vec3 wp = aOrigin;
        float riseH = aAspect > 1.0 ? 1.12 : 0.36;
        wp.y += life * riseH;
        wp.x += sin(uTime * 0.50 + aMeta.w + life * 3.6) * (0.14 + life * 0.28);
        wp.z += cos(uTime * 0.42 + aMeta.w * 1.3 + life * 2.9) * (0.12 + life * 0.24);
        vHeight = wp.y;
        vWorldPos = wp;

        float sx = aMeta.z * (0.52 + life * 0.62);
        float sy = sx * aAspect;
        vec4 mvCenter = modelViewMatrix * vec4(wp, 1.0);
        mvCenter.x += position.x * sx;
        mvCenter.y += position.y * sy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uColorTop;
      uniform vec3 uColorBase;
      uniform float uBoost;
      varying vec2 vUv;
      varying float vLife;
      varying float vSeed;
      varying float vHeight;
      varying float vAspect;
      varying vec3 vWorldPos;

      float stHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float stNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(stHash(i), stHash(i + vec2(1.0, 0.0)), f.x),
          mix(stHash(i + vec2(0.0, 1.0)), stHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float stFbm(vec2 p) {
        return stNoise(p) * 0.62 + stNoise(p * 2.2 + vec2(4.2, 1.7)) * 0.38;
      }

      void main() {
        float curlX = sin(vUv.y * 5.6 - uTime * 1.1 + vSeed) * 0.15 * (vAspect > 1.0 ? 1.0 : 0.30);
        vec2 uvWarped = vec2(vUv.x + curlX, vUv.y);
        vec2 dc = uvWarped - 0.5;
        float r2 = dot(dc, dc);
        if (r2 > 0.25) discard;

        float radial = pow(clamp(1.0 - r2 * 4.0, 0.0, 1.0), 1.95);
        // Smooth quad-boundary feather prevents curled sprites from ever clipping a hard vertical quad edge!
        float edgeFeather = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        radial *= edgeFeather;
        vec2 nUv = vec2(uvWarped.x * (vAspect > 1.0 ? 4.2 : 2.8), uvWarped.y * 2.4 - uTime * 0.26);
        float warp = stFbm(nUv + vec2(vSeed, vSeed * 0.7));
        float filament = stFbm(nUv * 1.75 + vec2(warp * 1.3, -uTime * 0.18));
        float ribbonCore = smoothstep(0.36, 0.84, filament * 0.72 + warp * 0.34);

        float fade = smoothstep(0.0, 0.18, vLife) * smoothstep(1.0, 0.26, vLife);
        float camDist = length(cameraPosition - vWorldPos);
        // Keep lens clear while letting macro Hinoki & Onsen Steam shots frame glowing rising steam ribbons!
        float nearFade = smoothstep(0.95, 2.25, camDist);

        vec3 V = normalize(vWorldPos - cameraPosition);
        float fwdScatter = pow(max(dot(V, normalize(uSunDir)), 0.0), 3.0);
        float sunBeamZone = smoothstep(-5.4, -0.8, vWorldPos.z) * smoothstep(0.10, 0.95, vHeight);

        float density = (vAspect > 1.0 ? 0.125 : 0.075) * uBoost;
        float alpha = radial * ribbonCore * fade * nearFade * density;
        if (alpha < 0.002) discard;

        vec3 col = mix(uColorBase, uColorTop, clamp(vHeight * 0.85 + filament * 0.35 + fwdScatter * 0.45, 0.0, 1.0));
        col += uColorTop * (0.48 * sunBeamZone + 0.52 * fwdScatter) * ribbonCore;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.21));
      }
    `,
  });
  const steamMesh = new THREE.Mesh(steamGeo, steamMat);
  steamMesh.name = 'OnsenHotSpringSteam';
  steamMesh.frustumCulled = false;
  steamMesh.renderOrder = 3;
  steamMesh.userData.skipWireframe = true;
  scene.add(steamMesh);

  // =========================================================================
  // 5. Sunlit Drifting Golden Dust / Pollen Motes inside Bathhouse & Torii Sunbeams
  // =========================================================================
  const MOTE_COUNT = 740;
  const rngMote = mulberry32(4242);
  const motePos = new Float32Array(MOTE_COUNT * 3);
  const moteSeed = new Float32Array(MOTE_COUNT * 3);
  for (let i = 0; i < MOTE_COUNT; i++) {
    motePos[i * 3 + 0] = -7.6 + rngMote() * 14.8;
    motePos[i * 3 + 1] = 0.45 + rngMote() * 5.2;
    motePos[i * 3 + 2] = -7.2 + rngMote() * 18.0;
    moteSeed[i * 3 + 0] = rngMote() * 6.2831;
    moteSeed[i * 3 + 1] = 0.6 + rngMote() * 1.1;
    moteSeed[i * 3 + 2] = 0.5 + rngMote() * 0.9;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 3));

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.28 * aSeed.y + aSeed.x) * 0.35;
        p.y += cos(uTime * 0.22 * aSeed.y + aSeed.x * 1.7) * 0.24;
        p.z += sin(uTime * 0.24 * aSeed.y - aSeed.x * 0.8) * 0.32;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.6);
        gl_PointSize = clamp((16.0 * aSeed.z * uPixelRatio) / dist, 1.2, 6.5);
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.4 * aSeed.y + aSeed.x * 3.0);
        vAlpha = twinkle * smoothstep(24.0, 4.0, dist) * smoothstep(0.5, 1.8, dist) * 0.42;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        vec2 dc = gl_PointCoord - 0.5;
        float d2 = dot(dc, dc);
        if (d2 > 0.25) discard;
        float soft = pow(1.0 - d2 * 4.0, 2.0);
        gl_FragColor = vec4(vec3(1.45, 1.08, 0.58) * soft * vAlpha, soft * vAlpha);
      }
    `,
  });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  dustMotes.name = 'SunlitDustMotes';
  dustMotes.renderOrder = 5;
  scene.add(dustMotes);

  // =========================================================================
  // 6. Gently Drifting Falling Crimson & Amber Maple Leaves Catching Golden Sunbeams
  // =========================================================================
  const DRIFT_COUNT = 165;
  const rngLeaf = mulberry32(7711);
  const driftGeo = new THREE.PlaneGeometry(0.18, 0.18);
  // Map drifting leaf to bright crimson/vermilion sprig cell (col 1, row 0)
  const dUv = driftGeo.attributes.uv;
  for (let i = 0; i < dUv.count; i++) {
    dUv.setXY(i, (1 + 0.04 + dUv.getX(i) * 0.92) / 3.0, (0.04 + (1.0 - dUv.getY(i)) * 0.92) / 2.0);
  }
  const driftInst = new THREE.InstancedMesh(driftGeo, materials.extras.fallenLeaves, DRIFT_COUNT);
  driftInst.name = 'DriftingMapleLeaves';
  driftInst.frustumCulled = false;
  driftInst.userData.skipWireframe = true;

  const driftData = [];
  const dummy = new THREE.Object3D();
  const leafPalette = [
    new THREE.Color(0xff4a1e),
    new THREE.Color(0xe62912),
    new THREE.Color(0xff7e24),
    new THREE.Color(0xf2a428),
  ];
  for (let i = 0; i < DRIFT_COUNT; i++) {
    const zone = i % 4;
    const cx = zone === 0 ? -4.8 : zone === 1 ? 4.8 : zone === 2 ? -2.8 : 0.2;
    const cz = zone === 0 ? 4.8 : zone === 1 ? 7.8 : zone === 2 ? 12.2 : 8.4;
    driftData.push({
      x0: cx + (rngLeaf() - 0.5) * 8.8,
      z0: cz + (rngLeaf() - 0.5) * 8.2,
      yMax: 4.8 + rngLeaf() * 2.1,
      speed: 0.24 + rngLeaf() * 0.24,
      phase: rngLeaf() * 10.0,
      scale: 0.62 + rngLeaf() * 0.62,
    });
    driftInst.setColorAt(i, leafPalette[i % leafPalette.length]);
  }
  if (driftInst.instanceColor) driftInst.instanceColor.needsUpdate = true;
  scene.add(driftInst);

  let lanternIntensityScale = 1.0;

  function setLightShafts(on) {
    shaftsGroup.visible = Boolean(on);
  }

  function applyAtmospherePreset(preset) {
    if (!preset) return;
    sunLight.color.setHex(preset.sunColor);
    sunLight.intensity = preset.sunIntensity;
    hemiLight.color.setHex(preset.hemiSky);
    hemiLight.groundColor.setHex(preset.hemiGround);
    hemiLight.intensity = preset.hemiIntensity;
    if (scene.fog) {
      scene.fog.color.setHex(preset.fogColor);
      scene.fog.density = preset.fogDensity;
    }
    skyMat.uniforms.uSkyTint.value.set(...preset.skyTint);
    skyMat.uniforms.uSunGain.value = preset.skySunGain;
    skyMat.uniforms.uMoonAmount.value = preset.moonAmount;

    shaftMat.uniforms.uStrength.value = preset.shaftStrength;
    toriiShaftMat.uniforms.uStrength.value = preset.shaftStrength * 0.86;
    shaftMat.uniforms.uColor.value.set(...preset.shaftColor);

    steamMat.uniforms.uColorTop.value.set(...preset.steamColorTop);
    steamMat.uniforms.uColorBase.value.set(...preset.steamColorBase);
    steamMat.uniforms.uBoost.value = preset.steamBoost;

    lanternIntensityScale = preset.lanternScale ?? 1.0;

    // Modulate glowing shoji screens & chochin/stone lantern emissives cleanly for Moonlit Onsen drama!
    if (materials.glb?.shoji_paper) {
      materials.glb.shoji_paper.emissive.setHex(preset.shojiColor ?? 0xffcf82);
      materials.glb.shoji_paper.emissiveIntensity = preset.shojiEmissive ?? 1.05;
    }
    if (materials.glb?.washi_paper) {
      materials.glb.washi_paper.emissiveIntensity = 2.55 * (0.75 + 0.45 * lanternIntensityScale);
    }
    if (materials.glb?.lantern_flame_core) {
      materials.glb.lantern_flame_core.emissiveIntensity = 5.5 * (0.75 + 0.45 * lanternIntensityScale);
    }
  }

  function update(time) {
    shaftMat.uniforms.uTime.value = time;
    steamMat.uniforms.uTime.value = time;
    moteMat.uniforms.uTime.value = time;

    // Gentle organic candle flicker on paper chochins, stone lanterns & wet engawa / torii bounce lights!
    for (let i = 0; i < lanternPointLights.length; i++) {
      const lp = lanternPointLights[i];
      const f = 1.0
        + Math.sin(time * 4.3 + lp.phase) * 0.085
        + Math.sin(time * 9.7 + lp.phase * 1.9) * 0.048;
      lp.light.intensity = lp.baseIntensity * lanternIntensityScale * f;
      if (lp.isChochin && lp.baseX !== undefined) {
        lp.light.position.x = lp.baseX + Math.sin(time * 1.2 + lp.phase) * 0.04;
      }
    }

    // Spiralling autumn maple leaves drifting gently down
    for (let i = 0; i < DRIFT_COUNT; i++) {
      const d = driftData[i];
      const cyc = (time * d.speed * 0.16 + d.phase) % 1.0;
      const y = d.yMax * (1.0 - cyc) + 0.08;
      const sway = time * 1.15 + d.phase * 3.0;
      dummy.position.set(
        d.x0 + Math.sin(sway) * 0.85 + cyc * 1.4,
        y,
        d.z0 + Math.cos(sway * 0.82) * 0.75 - cyc * 0.8
      );
      dummy.rotation.set(
        Math.sin(sway * 1.6) * 0.85,
        sway * 0.9,
        Math.cos(sway * 1.3) * 0.75
      );
      dummy.scale.setScalar(d.scale);
      dummy.updateMatrix();
      driftInst.setMatrixAt(i, dummy.matrix);
    }
    driftInst.instanceMatrix.needsUpdate = true;
  }

  return {
    skyDome,
    sunLight,
    hemiLight,
    shaftsGroup,
    steamMesh,
    dustMotes,
    driftInst,
    attachLanternLights,
    setLightShafts,
    applyAtmospherePreset,
    update,
  };
}
