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
      tSky:    { value: materials.skyTexture },
      uSunDir: { value: sunDir },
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
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        // Align kyoto_autumn_sky.webp's golden sun glow (~u=0.405) seamlessly with uSunDir azimuth!
        float sunAz = atan(uSunDir.z, uSunDir.x);
        float az = atan(d.z, d.x) - sunAz;
        float u = fract(az / 6.2831853 + 0.405);
        // Map upper hemisphere smoothly onto full panoramic sky image (with soft horizon mirror below 0)
        float elev = asin(clamp(d.y, -1.0, 1.0));
        float v = clamp(elev / (1.5707963 * 0.92), 0.0, 1.0);
        vec3 texCol = texture2D(tSky, vec2(u, mix(0.04, 0.99, v))).rgb;

        // Subtle physical atmospheric HDR lift + warm sun corona disk matching sunDir
        float sunDot = max(dot(d, uSunDir), 0.0);
        vec3 sunCorona = vec3(2.8, 1.75, 0.85) * pow(sunDot, 22.0) * 0.55
                       + vec3(6.5, 4.4, 2.2) * pow(sunDot, 280.0);

        // Deep muted misty Kyoto mountain silhouette tint below horizon
        vec3 belowCol = mix(vec3(0.24, 0.20, 0.17), vec3(0.08, 0.07, 0.06), smoothstep(0.0, -0.35, d.y));
        vec3 skyHdr = texCol * mix(1.55, 1.15, v) + sunCorona;
        vec3 col = mix(belowCol, skyHdr, smoothstep(-0.04, 0.03, d.y));

        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'KyotoAutumnSkyDome';
  skyDome.frustumCulled = false;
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
  const sunLight = new THREE.DirectionalLight(0xffcf94, 5.4);
  sunLight.position.copy(sunDir).multiplyScalar(28.0).add(new THREE.Vector3(0, 0, 3.0));
  sunLight.target.position.set(0, 0.5, 3.0);
  sunLight.castShadow = true;
  const shadowRes = isMobile ? 2048 : 4096;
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
      const baseIntensity = sp.isChochin ? 2.8 : 3.2;
      const dist = sp.isChochin ? 6.5 : 6.0;
      const pt = new THREE.PointLight(0xff9d42, baseIntensity, dist, 2.0);
      pt.position.set(sp.x, sp.y, sp.z);
      pt.castShadow = false;
      scene.add(pt);
      lanternPointLights.push({
        light: pt,
        baseIntensity,
        phase: i * 2.13 + 0.7,
      });
    }
  }

  // =========================================================================
  // 3. Dramatic Diagonal Volumetric Golden Sunbeam Shafts through Skylight Bays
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
        float edgeView = pow(abs(dot(normalize(vNormalW), V)), 1.45);
        // Soft lateral feathering across beam width & vertical attenuation from skylight to floor
        float sideFade = sin(vUv.x * 3.14159265);
        sideFade = pow(clamp(sideFade, 0.0, 1.0), 1.65);
        float lenFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.16, vUv.y);

        // Subtle rafter-slit streaks + drifting warm humid bathhouse air turbulence
        float slits = 0.68 + 0.32 * sin(vUv.x * 18.8495);
        float dust = 0.72 + 0.42 * sNoise(vec2(vUv.x * 3.8 + uTime * 0.04, vUv.y * 2.6 - uTime * 0.09));
        float floorFade = smoothstep(0.08, 0.85, vWorldPos.y);

        float alpha = edgeView * sideFade * lenFade * slits * dust * floorFade * 0.105 * uStrength;
        vec3 gold = mix(vec3(1.18, 0.74, 0.34), vec3(1.52, 1.04, 0.56), vUv.y);
        gl_FragColor = vec4(gold * alpha, alpha);
      }
    `,
  });

  // Orient volumetric beam curtains cleanly along -sunDir from each open roof skylight bay!
  const beamDir = sunDir.clone().negate();
  const upVec = new THREE.Vector3(0, 1, 0);
  const beamQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), beamDir);
  const beamLen = 9.2;

  for (const bay of archData.skylightBays) {
    // 3 crossed layered planes per skylight bay for rich volumetric depth from every camera angle!
    const angles = [0, 0.58, -0.58];
    for (let ai = 0; ai < angles.length; ai++) {
      const geo = new THREE.PlaneGeometry(bay.width * 0.96, beamLen, 1, 1);
      // Shift top edge (v=1) to origin so beam extends downward along -Y -> rotated into beamDir!
      geo.translate(0, -beamLen * 0.5, 0);
      const m = new THREE.Mesh(geo, shaftMat);
      m.position.set(bay.cx, bay.cy, bay.cz);
      m.quaternion.copy(beamQuat);
      m.rotateY(angles[ai]);
      m.renderOrder = 4;
      shaftsGroup.add(m);
    }
  }
  void upVec;

  // =========================================================================
  // 4. Curling Volumetric Hot-Spring Steam Wisps Rising from Onsen Pool
  // =========================================================================
  const STEAM_COUNT = 56;
  const rngSteam = mulberry32(909);
  const steamBaseGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const steamGeo = new THREE.InstancedBufferGeometry();
  steamGeo.index = steamBaseGeo.index;
  steamGeo.attributes.position = steamBaseGeo.attributes.position;
  steamGeo.attributes.uv = steamBaseGeo.attributes.uv;

  const steamOrigin = new Float32Array(STEAM_COUNT * 3);
  const steamMeta = new Float32Array(STEAM_COUNT * 4); // [phase, speed, scale, seed]
  const { pool } = LAYOUT;
  for (let i = 0; i < STEAM_COUNT; i++) {
    steamOrigin[i * 3 + 0] = pool.minX + 0.55 + rngSteam() * (pool.maxX - pool.minX - 1.1);
    steamOrigin[i * 3 + 1] = 0.08 + rngSteam() * 0.12;
    steamOrigin[i * 3 + 2] = pool.minZ + 0.55 + rngSteam() * (pool.maxZ - pool.minZ - 1.1);
    steamMeta[i * 4 + 0] = rngSteam();
    steamMeta[i * 4 + 1] = 0.065 + rngSteam() * 0.045;
    steamMeta[i * 4 + 2] = 1.45 + rngSteam() * 1.45;
    steamMeta[i * 4 + 3] = rngSteam() * 10.0;
  }
  steamGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(steamOrigin, 3));
  steamGeo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(steamMeta, 4));

  const steamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOrigin;
      attribute vec4 aMeta;
      uniform float uTime;
      varying vec2 vUv;
      varying float vLife;
      varying float vSeed;
      varying float vHeight;

      void main() {
        vUv = uv;
        float life = fract(aMeta.x + uTime * aMeta.y);
        vLife = life;
        vSeed = aMeta.w;

        // Gentle buoyant thermal rise + warm indoor curl drift
        vec3 wp = aOrigin;
        wp.y += life * 2.55;
        wp.x += sin(uTime * 0.42 + aMeta.w + life * 3.2) * (0.28 + life * 0.45);
        wp.z += cos(uTime * 0.36 + aMeta.w * 1.3 + life * 2.6) * (0.22 + life * 0.38);
        vHeight = wp.y;

        float sz = aMeta.z * (0.58 + life * 0.95);
        // Camera-aligned soft billboard in view space
        vec4 mvCenter = modelViewMatrix * vec4(wp, 1.0);
        mvCenter.xy += position.xy * sz;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vLife;
      varying float vSeed;
      varying float vHeight;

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
        return stNoise(p) * 0.55 + stNoise(p * 2.1 + vec2(4.2, 1.7)) * 0.30 + stNoise(p * 4.3) * 0.15;
      }

      void main() {
        vec2 dc = vUv - 0.5;
        float r2 = dot(dc, dc);
        if (r2 > 0.25) discard;
        float radial = pow(clamp(1.0 - r2 * 4.0, 0.0, 1.0), 1.85);
        float wisp = stFbm(vUv * 2.8 + vec2(vSeed, -uTime * 0.16));
        float fade = smoothstep(0.0, 0.20, vLife) * smoothstep(1.0, 0.28, vLife);
        float alpha = radial * smoothstep(0.28, 0.85, wisp) * fade * 0.135;
        // Warm golden sunlit top, cool misty bathhouse shadow base
        vec3 col = mix(vec3(0.68, 0.72, 0.78), vec3(1.18, 0.94, 0.68), clamp(vHeight * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const steamMesh = new THREE.Mesh(steamGeo, steamMat);
  steamMesh.name = 'OnsenHotSpringSteam';
  steamMesh.frustumCulled = false;
  steamMesh.renderOrder = 3;
  scene.add(steamMesh);

  // =========================================================================
  // 5. Sunlit Drifting Golden Dust / Pollen Motes inside Bathhouse Sunbeams
  // =========================================================================
  const MOTE_COUNT = 520;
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
  // 6. Gently Drifting Falling Crimson Maple Leaves across Courtyard
  // =========================================================================
  const DRIFT_COUNT = 72;
  const rngLeaf = mulberry32(7711);
  const driftGeo = new THREE.PlaneGeometry(0.16, 0.16);
  // Map drifting leaf to bright crimson/vermilion sprig cell (col 1, row 0)
  const dUv = driftGeo.attributes.uv;
  for (let i = 0; i < dUv.count; i++) {
    dUv.setXY(i, (1 + 0.04 + dUv.getX(i) * 0.92) / 3.0, (0.04 + (1.0 - dUv.getY(i)) * 0.92) / 2.0);
  }
  const driftInst = new THREE.InstancedMesh(driftGeo, materials.extras.fallenLeaves, DRIFT_COUNT);
  driftInst.name = 'DriftingMapleLeaves';
  driftInst.frustumCulled = false;

  const driftData = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < DRIFT_COUNT; i++) {
    const treePick = i % 3;
    const cx = treePick === 0 ? -5.0 : treePick === 1 ? 5.2 : -3.4;
    const cz = treePick === 0 ? 5.0 : treePick === 1 ? 8.0 : 12.6;
    driftData.push({
      x0: cx + (rngLeaf() - 0.5) * 8.5,
      z0: cz + (rngLeaf() - 0.5) * 7.5,
      yMax: 4.8 + rngLeaf() * 1.8,
      speed: 0.26 + rngLeaf() * 0.22,
      phase: rngLeaf() * 10.0,
      scale: 0.65 + rngLeaf() * 0.55,
    });
  }
  scene.add(driftInst);

  function setLightShafts(on) {
    shaftsGroup.visible = Boolean(on);
  }

  function update(time) {
    shaftMat.uniforms.uTime.value = time;
    steamMat.uniforms.uTime.value = time;
    moteMat.uniforms.uTime.value = time;

    // Gentle organic candle flicker on stone & chochin lanterns
    for (let i = 0; i < lanternPointLights.length; i++) {
      const lp = lanternPointLights[i];
      const f = 1.0
        + Math.sin(time * 4.3 + lp.phase) * 0.06
        + Math.sin(time * 9.7 + lp.phase * 1.9) * 0.035;
      lp.light.intensity = lp.baseIntensity * f;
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
    update,
  };
}
