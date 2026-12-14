// PACIFIC COAST VIADUCT · US 1 SUNSET DRIVE — Damp Coastal Tarmac & Planar Reflection Engine
// Renders the 20m-wide US 1 coastal highway ribbon at y = 0.0 with California double-yellow centerline,
// crisp white lane markings, damp coastal sea-mist puddles, dynamic headlamp/taillight reflections,
// adaptive Balanced/Ultra planar reflection cadence, and drift tire mark decals.

import * as THREE from 'three';

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

export function createCoastalAsphalt(renderer, scene, track, v2Assets = null, options = {}) {
  let qualityTier = options.qualityTier === 'ultra' ? 'ultra' : 'balanced';
  let frameCounter = 0;
  let forceNextRender = true;

  function getReflSize() {
    const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const dprCap = qualityTier === 'ultra' ? (isCoarse ? 1.75 : 2.0) : (isCoarse ? 1.25 : 1.5);
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const scale = qualityTier === 'ultra' ? (isCoarse ? 0.48 : 0.62) : 0.40;
    return {
      w: Math.max(256, Math.floor(window.innerWidth * dpr * scale)),
      h: Math.max(256, Math.floor(window.innerHeight * dpr * scale))
    };
  }

  const initSize = getReflSize();
  const reflectionRT = new THREE.WebGLRenderTarget(initSize.w, initSize.h, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false
  });

  const virtualCam = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const _camPos = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _lookTarget = new THREE.Vector3();

  const aSlots = v2Assets?.textures?.asphalt;
  const fallbackWhite = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat);
  fallbackWhite.needsUpdate = true;

  const uniforms = {
    tReflection: { value: reflectionRT.texture },
    uTextureMatrix: { value: textureMatrix },
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.78, 0.13, -0.61).normalize() },
    uSunColor: { value: new THREE.Color(2.6, 1.15, 0.42) },
    uSkyCool: { value: new THREE.Color(0.24, 0.44, 0.72) },
    uFogColor: { value: new THREE.Color(0x2c2432) },
    uFogDensity: { value: 0.0022 },
    uWetness: { value: 0.52 },
    uCarPos: { value: new THREE.Vector3(0, 0, 0) },
    uCarFwd: { value: new THREE.Vector3(0, 0, -1) },
    uBrakeBoost: { value: 1.0 },
    uAsphaltMap: aSlots ? aSlots.albedo.uniform : { value: fallbackWhite },
    uAsphaltNormal: aSlots ? aSlots.normal.uniform : { value: fallbackWhite },
    uAsphaltRough: aSlots ? aSlots.rough.uniform : { value: fallbackWhite },
    uPuddleMask: aSlots ? aSlots.puddle.uniform : { value: fallbackWhite },
    uHasPbr: aSlots ? aSlots.albedo.loadedFlag : { value: 0.0 }
  };

  const roadMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform mat4 uTextureMatrix;
      varying vec4 vProjUv;
      varying vec3 vWorldPos;
      varying vec2 vRoadUv;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vRoadUv = uv;
        vProjUv = uTextureMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tReflection;
      uniform mat4 uTextureMatrix;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyCool;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uWetness;
      uniform vec3 uCarPos;
      uniform vec3 uCarFwd;
      uniform float uBrakeBoost;
      uniform sampler2D uAsphaltMap;
      uniform sampler2D uAsphaltNormal;
      uniform sampler2D uAsphaltRough;
      uniform sampler2D uPuddleMask;
      uniform float uHasPbr;

      varying vec4 vProjUv;
      varying vec3 vWorldPos;
      varying vec2 vRoadUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.17);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 wxz = vWorldPos.xz;
        float lat = vRoadUv.x;   // -1.0 (ocean side) .. +1.0 (inland viaduct side)
        float distS = vRoadUv.y; // meters along track

        // Multi-scale anti-tiled damp California coastal asphalt PBR
        vec2 uvA = wxz * 0.16;
        vec2 uvB = wxz * 0.44 + vec2(3.1, 7.4);
        vec3 baseCol = vec3(0.068, 0.072, 0.082);
        vec2 microGrad = vec2(0.0);
        float rough = 0.62;
        float puddleRaw = noise2(wxz * 0.085) * 0.65 + noise2(wxz * 0.24) * 0.35;

        if (uHasPbr > 0.5) {
          vec3 albA = texture2D(uAsphaltMap, uvA).rgb;
          vec3 albB = texture2D(uAsphaltMap, uvB).rgb;
          baseCol = mix(albA, albB, 0.36) * 0.34 + vec3(0.022, 0.024, 0.029);

          vec3 nA = texture2D(uAsphaltNormal, uvA).xyz * 2.0 - 1.0;
          vec3 nB = texture2D(uAsphaltNormal, uvB).xyz * 2.0 - 1.0;
          microGrad = (nA.xy * 0.65 + nB.xy * 0.35) * 0.18;

          rough = mix(texture2D(uAsphaltRough, uvA).r, texture2D(uAsphaltRough, uvB).r, 0.4) * 0.78 + 0.14;
          puddleRaw = mix(puddleRaw, texture2D(uPuddleMask, wxz * 0.055).r, 0.55);
        }

        // Subtle tire-track wear polish in center of each lane
        float trackWear = exp(-pow((abs(lat) - 0.46) * 5.2, 2.0));
        baseCol *= (1.0 - trackWear * 0.12);
        rough *= (1.0 - trackWear * 0.18);

        // Coastal sea-mist damp patches & golden-hour reflection puddles (kept subtle & realistic!)
        float puddleThresh = mix(0.68, 0.44, uWetness);
        float puddle = smoothstep(puddleThresh, puddleThresh + 0.18, puddleRaw) * (1.0 - smoothstep(0.86, 0.99, abs(lat)));
        // Subtle expansion-joint transverse seams every 18 meters across the concrete viaduct
        float joint = smoothstep(0.08, 0.0, abs(fract(distS / 18.0) - 0.5) * 18.0);
        baseCol *= (1.0 - joint * 0.24);

        // Authentic California US 1 Highway Markings (double-yellow centerline + dashed white lane lines + white shoulders)
        float absLat = abs(lat);
        float dblYellow = smoothstep(0.011, 0.004, abs(absLat - 0.026));
        float dashCycle = step(0.42, fract(distS * 0.085));
        float laneDash = smoothstep(0.008, 0.003, abs(absLat - 0.48)) * dashCycle;
        float edgeWhite = smoothstep(0.013, 0.005, abs(absLat - 0.90));

        float wearNoise = 0.72 + 0.28 * noise2(wxz * 1.4);
        vec3 yellowPaint = vec3(0.76, 0.52, 0.10);
        vec3 whitePaint = vec3(0.74, 0.74, 0.72);
        baseCol = mix(baseCol, yellowPaint, dblYellow * 0.78 * wearNoise);
        baseCol = mix(baseCol, whitePaint, max(laneDash * 0.68, edgeWhite * 0.74) * wearNoise);

        // Darken wet tarmac where puddles pool & flatten micro-normal into mirror sheen
        baseCol *= mix(1.0, 0.56, puddle);
        vec2 Nxz = microGrad * (1.0 - puddle * 0.92);
        vec3 N = normalize(vec3(-Nxz.x, 1.0, -Nxz.y));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float ndv = max(dot(N, V), 0.0);

        // Dual-temperature sunset key + cool Pacific sky fill
        float ndl = max(dot(N, L), 0.0);
        vec3 diffuse = baseCol * (uSkyCool * 0.42 + uSunColor * ndl * 0.46);

        // Broad low-angle sunset golden specular ribbon across damp highway + crisp puddle sheen
        vec3 H = normalize(L + V);
        float ndh = max(dot(N, H), 0.0);
        float specPow = mix(34.0, 240.0, puddle);
        float sunSpec = pow(ndh, specPow) * mix(0.24, 1.45, puddle) * smoothstep(0.0, 0.16, L.y);
        vec3 color = diffuse + uSunColor * sunSpec * 0.55;

        // Hero coupe dynamic headlight & crimson tail lightbar tarmac specular spill
        vec2 toCar = wxz - uCarPos.xz;
        float alongCar = dot(toCar, uCarFwd.xz);
        float sideCar = length(toCar - uCarFwd.xz * alongCar);
        float rearGlow = exp(-pow((alongCar + 3.4) * 0.42, 2.0)) * exp(-sideCar * sideCar * 0.34);
        float frontGlow = exp(-pow((alongCar - 7.5) * 0.16, 2.0)) * exp(-sideCar * sideCar * 0.14) * smoothstep(1.5, 4.0, alongCar);
        color += vec3(1.15, 0.14, 0.08) * rearGlow * (0.38 + 0.55 * puddle) * uBrakeBoost;
        color += vec3(0.95, 0.88, 0.72) * frontGlow * (0.20 + 0.32 * puddle);

        // Planar mirror reflection sampled with gentle wet-tarmac blur
        vec2 projUv = vProjUv.xy / max(vProjUv.w, 0.0001);
        vec2 reflUv = clamp(projUv + N.xz * mix(0.024, 0.008, puddle), vec2(0.004), vec2(0.996));
        float spread = mix(0.0055, 0.0014, puddle);
        vec3 reflCol = texture2D(tReflection, reflUv).rgb * 0.50
                     + texture2D(tReflection, clamp(reflUv + vec2(spread, 0.0), vec2(0.003), vec2(0.997))).rgb * 0.125
                     + texture2D(tReflection, clamp(reflUv - vec2(spread, 0.0), vec2(0.003), vec2(0.997))).rgb * 0.125
                     + texture2D(tReflection, clamp(reflUv + vec2(0.0, spread * 1.6), vec2(0.003), vec2(0.997))).rgb * 0.125
                     + texture2D(tReflection, clamp(reflUv - vec2(0.0, spread * 1.6), vec2(0.003), vec2(0.997))).rgb * 0.125;
        reflCol = clamp(max(reflCol, vec3(0.0)), vec3(0.0), vec3(12.0));

        float fresnel = 0.03 + 0.97 * pow(1.0 - ndv, 4.4);
        float dampW = (0.10 + 0.24 * uWetness) * fresnel;
        float puddleW = puddle * (0.24 + 0.68 * fresnel);
        float reflW = clamp(max(dampW, puddleW), 0.0, 0.82);

        // Subtle parapet curb contact AO along edges
        float edgeAO = mix(0.62, 1.0, smoothstep(1.0, 0.88, absLat));
        color = mix(color, reflCol * 0.92, reflW) * edgeAO;

        // Atmospheric sunset haze matching scene.fog
        float camDist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
        color = mix(color, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(clamp(color, vec3(0.0), vec3(14.0)), 1.0);
      }
    `
  });

  const roadGeo = track.buildRoadDeckGeometry();
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.position.y = 0.0;
  roadMesh.receiveShadow = true;
  roadMesh.name = 'us1_coastal_road_deck';
  scene.add(roadMesh);

  // Subtle Drift Tire Marks Ring Buffer (InstancedMesh seated cleanly at y = 0.012)
  const MAX_SKIDS = 280;
  const skidGeo = new THREE.PlaneGeometry(0.32, 1.45);
  skidGeo.rotateX(-Math.PI * 0.5);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x0a0b0e,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKIDS);
  skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  skidMesh.frustumCulled = false;
  skidMesh.userData.skipWireframe = true;
  const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const _skidMat4 = new THREE.Matrix4();
  const _skidPos = new THREE.Vector3();
  const _skidQuat = new THREE.Quaternion();
  const _skidEuler = new THREE.Euler();
  const _skidScale = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < MAX_SKIDS; i++) skidMesh.setMatrixAt(i, _zeroMat);
  skidMesh.instanceMatrix.needsUpdate = true;
  scene.add(skidMesh);

  let skidCursor = 0;
  function stampTireMark(x, z, yaw, length = 1.4) {
    _skidPos.set(x, 0.014, z);
    _skidEuler.set(0, yaw, 0);
    _skidQuat.setFromEuler(_skidEuler);
    _skidScale.set(1.0, 1.0, Math.max(0.6, length / 1.45));
    _skidMat4.compose(_skidPos, _skidQuat, _skidScale);
    skidMesh.setMatrixAt(skidCursor, _skidMat4);
    skidMesh.instanceMatrix.needsUpdate = true;
    skidCursor = (skidCursor + 1) % MAX_SKIDS;
  }

  function clearTireMarks() {
    for (let i = 0; i < MAX_SKIDS; i++) skidMesh.setMatrixAt(i, _zeroMat);
    skidMesh.instanceMatrix.needsUpdate = true;
    skidCursor = 0;
  }

  function syncAtmosphere(preset) {
    uniforms.uSunDir.value.copy(preset.sunDir);
    uniforms.uSunColor.value.copy(preset.sunColor);
    uniforms.uSkyCool.value.copy(preset.skyCool);
    uniforms.uFogColor.value.setHex(preset.fogHex);
    uniforms.uFogDensity.value = preset.fogDensity;
    uniforms.uWetness.value = preset.wetness;
    forceNextRender = true;
  }

  function setQuality(tier) {
    qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
    resize();
  }

  function resize() {
    const sz = getReflSize();
    reflectionRT.setSize(sz.w, sz.h);
    forceNextRender = true;
  }

  function updateCarLight(x, z, yaw, braking = false) {
    uniforms.uCarPos.value.set(x, 0, z);
    uniforms.uCarFwd.value.set(Math.sin(yaw), 0, Math.cos(yaw));
    uniforms.uBrakeBoost.value = braking ? 1.55 : 1.0;
  }

  function renderReflection(mainCamera, elapsed, extraHideList = []) {
    uniforms.uTime.value = elapsed;
    const cadence = qualityTier === 'ultra' ? 1 : 2;
    const shouldRender = forceNextRender || (frameCounter % cadence === 0);
    frameCounter++;
    if (!shouldRender) return;
    forceNextRender = false;

    mainCamera.updateMatrixWorld();
    _camPos.setFromMatrixPosition(mainCamera.matrixWorld);
    _camUp.setFromMatrixColumn(mainCamera.matrixWorld, 1).normalize();
    _camFwd.setFromMatrixColumn(mainCamera.matrixWorld, 2).multiplyScalar(-1).normalize();

    const camY = Math.max(0.15, _camPos.y);
    virtualCam.position.set(_camPos.x, -camY, _camPos.z);
    virtualCam.up.set(_camUp.x, -_camUp.y, _camUp.z);
    _lookTarget.set(
      _camPos.x + _camFwd.x * 12.0,
      -camY - _camFwd.y * 12.0,
      _camPos.z + _camFwd.z * 12.0
    );
    virtualCam.lookAt(_lookTarget);
    virtualCam.fov = mainCamera.fov;
    virtualCam.aspect = mainCamera.aspect;
    virtualCam.near = mainCamera.near;
    virtualCam.far = mainCamera.far;
    virtualCam.updateProjectionMatrix();
    virtualCam.updateMatrixWorld();

    textureMatrix.copy(BIAS_MATRIX);
    textureMatrix.multiply(virtualCam.projectionMatrix);
    textureMatrix.multiply(virtualCam.matrixWorldInverse);

    roadMesh.visible = false;
    skidMesh.visible = false;
    const prevVis = [];
    for (let i = 0; i < extraHideList.length; i++) {
      prevVis.push(extraHideList[i].visible);
      extraHideList[i].visible = false;
    }

    const prevAutoShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(scene, virtualCam);
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.autoUpdate = prevAutoShadow;

    roadMesh.visible = true;
    skidMesh.visible = true;
    for (let i = 0; i < extraHideList.length; i++) {
      extraHideList[i].visible = prevVis[i];
    }
  }

  return {
    roadMesh,
    skidMesh,
    syncAtmosphere,
    setQuality,
    resize,
    updateCarLight,
    stampTireMark,
    clearTireMarks,
    renderReflection,
    dispose() {
      reflectionRT.dispose();
      roadGeo.dispose();
      roadMat.dispose();
      skidGeo.dispose();
      skidMat.dispose();
      fallbackWhite.dispose();
    }
  };
}
