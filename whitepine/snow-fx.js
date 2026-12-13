import * as THREE from 'three';
import {
  getSnowHeight,
  getTrailCenterX,
  getTrailHalfWidth,
  getCreekInfo,
} from './terrain.js';

function hash11(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// -----------------------------------------------------------------------------
// Layer A: 2,800 GPU-Wrapped Crisp Tumbling 3D Snowflakes
// -----------------------------------------------------------------------------

function createFallingSnowflakes(count = 2800) {
  const boxSize = new THREE.Vector3(74, 32, 74);
  const seeds = new Float32Array(count * 3);
  const meta = new Float32Array(count * 3); // x=size, y=fallSpeed, z=phase

  for (let i = 0; i < count; i++) {
    seeds[i * 3] = Math.random() * boxSize.x;
    seeds[i * 3 + 1] = Math.random() * boxSize.y;
    seeds[i * 3 + 2] = Math.random() * boxSize.z;

    meta[i * 3] = 0.65 + Math.random() * 1.15;
    meta[i * 3 + 1] = 2.1 + Math.random() * 2.4;
    meta[i * 3 + 2] = Math.random() * Math.PI * 2.0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 3));

  const uniforms = {
    uTime: { value: 0 },
    uCamPos: { value: new THREE.Vector3() },
    uBoxSize: { value: boxSize },
    uWindVec: { value: new THREE.Vector3(3.2, -2.6, 1.8) },
    uSnowIntensity: { value: 0.65 },
    uAmbientColor: { value: new THREE.Color(0xc8d8ee) },
    uSunColor: { value: new THREE.Color(0xffbd8e) },
    uHeadlightPos: { value: new THREE.Vector3() },
    uHeadlightDir: { value: new THREE.Vector3(0, 0, -1) },
    uHeadlightStrength: { value: 1.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 1.25 : 1.5) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aMeta;
      uniform float uTime;
      uniform vec3 uCamPos;
      uniform vec3 uBoxSize;
      uniform vec3 uWindVec;
      uniform float uSnowIntensity;
      uniform vec3 uHeadlightPos;
      uniform vec3 uHeadlightDir;
      uniform float uHeadlightStrength;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vHeadlightLit;
      varying float vPhase;

      void main() {
        float sz = aMeta.x;
        float fallSpd = aMeta.y;
        float phase = aMeta.z;

        // Continuous drifting & fluttering snow motion
        vec3 drift = vec3(
          uWindVec.x * uTime * (0.75 + 0.35 * sz) + sin(uTime * 1.6 + phase) * 1.35,
          (uWindVec.y - fallSpd) * uTime,
          uWindVec.z * uTime * (0.75 + 0.35 * sz) + cos(uTime * 1.4 + phase * 1.3) * 1.35
        );

        vec3 rel = mod(position + drift - uCamPos + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
        vec3 worldPos = uCamPos + rel;

        // Soft fade near outer volume edges so flakes never pop into existence
        vec3 edgeDist = (uBoxSize * 0.5) - abs(rel);
        float edgeFade = smoothstep(0.0, 6.0, min(edgeDist.x, min(edgeDist.y * 1.5, edgeDist.z)));

        // Evaluate dual LED headlight beam scatter on each tumbling snowflake
        vec3 toFlake = worldPos - uHeadlightPos;
        float distL = length(toFlake);
        vec3 dirL = toFlake / max(distL, 0.001);
        float beamCone = smoothstep(0.75, 0.96, dot(dirL, normalize(uHeadlightDir)));
        float beamAtten = exp(-distL * 0.045) * smoothstep(42.0, 22.0, distL);
        vHeadlightLit = beamCone * beamAtten * uHeadlightStrength;

        // Scale visibility density smoothly with weather intensity
        float keepMask = smoothstep(0.0, 0.12, uSnowIntensity - fract(phase * 3.17) * 0.55);

        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        float camDist = max(1.2, -mvPos.z);
        gl_PointSize = clamp((34.0 * sz * uPixelRatio) / camDist, 1.8, 16.0);

        float nearFade = smoothstep(0.8, 2.8, camDist);
        vAlpha = edgeFade * nearFade * keepMask * (0.58 + 0.32 * uSnowIntensity);
        vPhase = phase + uTime * 2.1;

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAmbientColor;
      uniform vec3 uSunColor;

      varying float vAlpha;
      varying float vHeadlightLit;
      varying float vPhase;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float r = length(uv);
        if (r > 0.5) discard;

        // Subtle 6-point hexagonal crystal shimmer inside soft radial snowflake
        float a = atan(uv.y, uv.x) + vPhase;
        float star = 0.86 + 0.14 * cos(a * 6.0);
        float softDisc = smoothstep(0.5, 0.12, r / star);

        vec3 baseCol = mix(uAmbientColor * 0.88, uSunColor * 0.92, 0.25);
        // Warm ivory LED scatter when catching snowmobile headlamps (controlled cleanly for crisp bloom!)
        vec3 col = baseCol + vec3(1.0, 0.89, 0.70) * vHeadlightLit * 0.98;

        gl_FragColor = vec4(col, softDisc * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { mesh: points, uniforms };
}

// -----------------------------------------------------------------------------
// Layer B: 2,400 GPU-Wrapped Wind-Slanted Blizzard Snow Streaks (Velocity-Aligned)
// -----------------------------------------------------------------------------

function createBlizzardSnowStreaks(count = 2400) {
  const boxSize = new THREE.Vector3(62, 26, 62);

  // Base unit quad (-0.5..0.5)
  const baseGeo = new THREE.PlaneGeometry(1, 1);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseGeo.index;
  instGeo.attributes.position = baseGeo.attributes.position;
  instGeo.attributes.uv = baseGeo.attributes.uv;
  baseGeo.dispose();

  const seeds = new Float32Array(count * 3);
  const meta = new Float32Array(count * 3); // x=scale, y=speedMul, z=rand
  for (let i = 0; i < count; i++) {
    seeds[i * 3] = Math.random() * boxSize.x;
    seeds[i * 3 + 1] = Math.random() * boxSize.y;
    seeds[i * 3 + 2] = Math.random() * boxSize.z;

    meta[i * 3] = 0.7 + Math.random() * 0.9;
    meta[i * 3 + 1] = 0.8 + Math.random() * 0.65;
    meta[i * 3 + 2] = Math.random();
  }

  instGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 3));
  instGeo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 3));
  instGeo.instanceCount = count;

  const uniforms = {
    uTime: { value: 0 },
    uCamPos: { value: new THREE.Vector3() },
    uBoxSize: { value: boxSize },
    uWindVel: { value: new THREE.Vector3(6.5, -5.2, 4.0) },
    uApparentVel: { value: new THREE.Vector3(6.5, -5.2, 18.0) },
    uSnowIntensity: { value: 0.65 },
    uStreakColor: { value: new THREE.Color(0xcfdff2) },
    uHeadlightPos: { value: new THREE.Vector3() },
    uHeadlightDir: { value: new THREE.Vector3(0, 0, -1) },
    uHeadlightStrength: { value: 1.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      attribute vec3 aMeta;

      uniform float uTime;
      uniform vec3 uCamPos;
      uniform vec3 uBoxSize;
      uniform vec3 uWindVel;
      uniform vec3 uApparentVel;
      uniform float uSnowIntensity;
      uniform vec3 uHeadlightPos;
      uniform vec3 uHeadlightDir;
      uniform float uHeadlightStrength;

      varying vec2 vUv;
      varying float vAlpha;
      varying float vHeadLit;

      void main() {
        vUv = uv;
        float sc = aMeta.x;
        float spdMul = aMeta.y;
        float rnd = aMeta.z;

        vec3 drift = uWindVel * (uTime * spdMul);
        vec3 rel = mod(aSeed + drift - uCamPos + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
        vec3 centerW = uCamPos + rel;

        // Orient stretched snow ribbon along apparent wind + sled relative velocity
        vec3 velDir = normalize(uApparentVel + vec3(0.0001));
        float velMag = length(uApparentVel);
        vec3 toCam = normalize(uCamPos - centerW + vec3(0.0001));
        vec3 sideAxis = normalize(cross(velDir, toCam));
        if (length(sideAxis) < 0.01) sideAxis = vec3(1.0, 0.0, 0.0);

        float width = 0.028 * sc * (0.85 + 0.55 * uSnowIntensity);
        float streakLen = clamp(0.18 + velMag * 0.022, 0.22, 1.35) * sc;

        vec3 worldPos = centerW + sideAxis * (position.x * width) + velDir * (position.y * streakLen);

        vec3 edgeDist = (uBoxSize * 0.5) - abs(rel);
        float edgeFade = smoothstep(0.0, 5.5, min(edgeDist.x, min(edgeDist.y * 1.6, edgeDist.z)));

        vec3 toLight = centerW - uHeadlightPos;
        float lDist = length(toLight);
        vec3 lDir = toLight / max(lDist, 0.001);
        float cone = smoothstep(0.72, 0.95, dot(lDir, normalize(uHeadlightDir)));
        float atten = exp(-lDist * 0.048) * smoothstep(38.0, 18.0, lDist);
        vHeadLit = cone * atten * uHeadlightStrength;

        float densityGate = smoothstep(0.0, 0.2, uSnowIntensity * 1.15 - rnd * 0.85);
        float camDist = length(uCamPos - centerW);
        float nearFade = smoothstep(1.1, 3.2, camDist);

        vAlpha = edgeFade * nearFade * densityGate * (0.28 + 0.42 * uSnowIntensity);
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uStreakColor;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vHeadLit;

      void main() {
        if (vAlpha < 0.01) discard;
        // Soft tapered elliptical blizzard streak
        vec2 c = (vUv - 0.5) * 2.0;
        float shape = max(0.0, 1.0 - c.x * c.x) * max(0.0, 1.0 - c.y * c.y);
        float alpha = shape * shape * vAlpha;
        if (alpha < 0.01) discard;

        vec3 col = uStreakColor * 0.85 + vec3(1.0, 0.90, 0.72) * vHeadLit * 1.05;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(instGeo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// -----------------------------------------------------------------------------
// Ground-Skimming Wind Spindrift Snow Veils Blowing Across Exposed Powder Crests
// -----------------------------------------------------------------------------

class WindSpindriftSystem {
  constructor(scene, count = 190) {
    this.count = count;
    const baseGeo = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseGeo.index;
    geo.attributes.position = baseGeo.attributes.position;
    geo.attributes.uv = baseGeo.attributes.uv;
    baseGeo.dispose();

    this.offsets = new Float32Array(count * 3);
    this.scales = new Float32Array(count * 2);
    this.phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this.offsets[i * 3] = (Math.random() - 0.5) * 86;
      this.offsets[i * 3 + 1] = 0;
      this.offsets[i * 3 + 2] = (Math.random() - 0.5) * 92;
      this.scales[i * 2] = 4.2 + Math.random() * 5.8;
      this.scales[i * 2 + 1] = 0.85 + Math.random() * 0.95;
      this.phases[i] = Math.random() * Math.PI * 2.0;
    }

    this.posAttr = new THREE.InstancedBufferAttribute(this.offsets, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aWorldPos', this.posAttr);
    geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(this.scales, 2));
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(this.phases, 1));
    geo.instanceCount = count;

    this.uniforms = {
      uTime: { value: 0 },
      uWindStrength: { value: 0.45 },
      uTopColor: { value: new THREE.Color(0xe6dfd9) },
      uBotColor: { value: new THREE.Color(0x6d87ad) },
      uCamPos: { value: new THREE.Vector3() },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aWorldPos;
        attribute vec2 aScale;
        attribute float aPhase;

        uniform float uTime;
        uniform vec3 uCamPos;
        uniform float uWindStrength;

        varying vec2 vUv;
        varying float vAlpha;
        varying float vPhase;

        void main() {
          vUv = uv;
          vPhase = aPhase;

          // Yaw-cylindrical ground-hugging billboard so spindrift skims flat above snow crests
          vec3 toCam = uCamPos - aWorldPos;
          toCam.y = 0.0;
          vec3 fwd = normalize(toCam + vec3(0.0001, 0.0, 0.0001));
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));

          vec3 worldPos = aWorldPos
            + right * (position.x * aScale.x)
            + vec3(0.0, (position.y + 0.5) * aScale.y, 0.0);

          float d = length(uCamPos - aWorldPos);
          float distFade = smoothstep(3.5, 11.0, d) * (1.0 - smoothstep(42.0, 74.0, d));
          vAlpha = distFade * (0.14 + 0.24 * uWindStrength);

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uTopColor;
        uniform vec3 uBotColor;

        varying vec2 vUv;
        varying float vAlpha;
        varying float vPhase;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 19.19);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          if (vAlpha < 0.008) discard;
          vec2 flowUv = vec2(vUv.x * 2.4 - uTime * 1.15 + vPhase, vUv.y * 1.6);
          float wisp = noise2(flowUv) * 0.65 + noise2(flowUv * 2.3 + vec2(3.1, 1.4)) * 0.35;
          float radialX = sin(vUv.x * 3.14159);
          float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          float a = smoothstep(0.32, 0.82, wisp) * radialX * verticalFade * vAlpha;
          if (a < 0.006) discard;

          vec3 col = mix(uBotColor, uTopColor, vUv.y * 0.8 + 0.2);
          gl_FragColor = vec4(col, a);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(dt, elapsed, sledX, sledZ, camPos, windStrength, sunColor, hemiSky) {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uWindStrength.value = windStrength;
    this.uniforms.uCamPos.value.copy(camPos);
    this.uniforms.uTopColor.value
      .copy(sunColor)
      .lerp(new THREE.Color(0xdce6f4), 0.62);
    this.uniforms.uBotColor.value
      .copy(hemiSky)
      .lerp(new THREE.Color(0x5d79a0), 0.5);

    const driftX = (3.4 + windStrength * 7.8) * dt;
    const driftZ = (1.6 + windStrength * 3.5) * dt;
    const centerZ = sledZ - 26.0;
    const halfX = 44.0;
    const halfZ = 48.0;

    for (let i = 0; i < this.count; i++) {
      let x = this.offsets[i * 3] + driftX;
      let z = this.offsets[i * 3 + 2] + driftZ;

      if (x - sledX > halfX) x -= halfX * 2.0;
      else if (x - sledX < -halfX) x += halfX * 2.0;

      if (z - centerZ > halfZ) z -= halfZ * 2.0;
      else if (z - centerZ < -halfZ) z += halfZ * 2.0;

      const y = getSnowHeight(x, z) + 0.04;
      this.offsets[i * 3] = x;
      this.offsets[i * 3 + 1] = y;
      this.offsets[i * 3 + 2] = z;
    }
    this.posAttr.needsUpdate = true;
  }
}

// -----------------------------------------------------------------------------
// Billowing Powder Roostertail Spray + Ski Edge Spray + Creek Ice Shards + Tree Snow Dump
// High-capacity 1,100-particle volumetric top-lit cloud pool
// -----------------------------------------------------------------------------

class PowderPlumePool {
  constructor(scene, capacity = 1100) {
    this.capacity = capacity;
    this.cursor = 0;

    // CPU particle state
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.age = new Float32Array(capacity);
    this.maxAge = new Float32Array(capacity);
    this.baseSize = new Float32Array(capacity);
    this.growRate = new Float32Array(capacity);
    this.kind = new Float32Array(capacity); // 0=powder cloud, 1=ice shard, 2=orange flare smoke/ember

    // Packed GPU instance attributes
    this.instPosSize = new Float32Array(capacity * 4); // xyz + worldSize
    this.instState = new Float32Array(capacity * 4); // x=alpha, y=rot, z=kind, w=lifeNorm

    for (let i = 0; i < capacity; i++) {
      this.age[i] = 999;
      this.maxAge[i] = 1;
      this.instPosSize[i * 4 + 3] = 0;
    }

    const baseGeo = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseGeo.index;
    geo.attributes.position = baseGeo.attributes.position;
    geo.attributes.uv = baseGeo.attributes.uv;
    baseGeo.dispose();

    this.posSizeAttr = new THREE.InstancedBufferAttribute(this.instPosSize, 4);
    this.posSizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.stateAttr = new THREE.InstancedBufferAttribute(this.instState, 4);
    this.stateAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('aPosSize', this.posSizeAttr);
    geo.setAttribute('aState', this.stateAttr);
    geo.instanceCount = capacity;

    this.uniforms = {
      uTopColor: { value: new THREE.Color(0xe6dcd6) },
      uShadowColor: { value: new THREE.Color(0x5f7da6) },
      uIceColor: { value: new THREE.Color(0x9ce2ff) },
      uFlareColor: { value: new THREE.Color(0xff7828) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aPosSize;
        attribute vec4 aState;

        varying vec2 vUv;
        varying float vAlpha;
        varying float vKind;
        varying float vLife;

        void main() {
          vUv = uv;
          vAlpha = aState.x;
          vKind = aState.z;
          vLife = aState.w;

          float size = aPosSize.w;
          if (size <= 0.001 || vAlpha <= 0.005) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float ang = aState.y;
          float ca = cos(ang);
          float sa = sin(ang);
          vec2 rotPos = vec2(
            position.x * ca - position.y * sa,
            position.x * sa + position.y * ca
          ) * size;

          vec4 mvCenter = modelViewMatrix * vec4(aPosSize.xyz, 1.0);
          float camDist = max(0.01, -mvCenter.z);
          // Soft camera-proximity fade so roostertails billow richly behind sled without fogging the chase lens!
          vAlpha *= smoothstep(1.6, 4.4, camDist);
          mvCenter.xy += rotPos;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uShadowColor;
        uniform vec3 uIceColor;
        uniform vec3 uFlareColor;

        varying vec2 vUv;
        varying float vAlpha;
        varying float vKind;
        varying float vLife;

        void main() {
          vec2 c = vUv - 0.5;
          float r = length(c);
          if (r > 0.5) discard;

          if (vKind > 1.5) {
            // Sizzling orange timberline flare smoke/ember puff
            float puff = smoothstep(0.5, 0.06, r);
            vec3 col = mix(uFlareColor * 1.45, vec3(0.45, 0.35, 0.34), smoothstep(0.0, 0.55, vLife));
            gl_FragColor = vec4(col, puff * puff * vAlpha);
            return;
          }

          if (vKind > 0.5) {
            // Glistening crystalline frozen-creek ice shard fleck
            float shard = smoothstep(0.42, 0.08, abs(c.x) * 1.4 + abs(c.y) * 0.85);
            gl_FragColor = vec4(uIceColor * 1.02, shard * vAlpha);
            return;
          }

          // Sculptural top-lit billowing snow-powder cloud puff (calibrated cleanly below bloom!)
          float billow = 0.88 + 0.12 * sin(atan(c.y, c.x) * 5.0 + vLife * 3.0);
          float soft = smoothstep(0.5, 0.08, r / billow);
          float density = soft * soft;

          // Subtle top-warm / bottom-cool-blue volumetric shading so powder looks thick & real
          float topShade = clamp(vUv.y * 0.85 + 0.15, 0.0, 1.0);
          vec3 powderCol = mix(uShadowColor, uTopColor, topShade);

          gl_FragColor = vec4(powderCol, density * vAlpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  spawn(x, y, z, vx, vy, vz, size, growRate, life, kind = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;

    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;

    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;

    this.age[i] = 0;
    this.maxAge[i] = life;
    this.baseSize[i] = size;
    this.growRate[i] = growRate;
    this.kind[i] = kind;

    this.instState[i * 4 + 1] = Math.random() * Math.PI * 2.0;
    this.instState[i * 4 + 2] = kind;
  }

  reset() {
    for (let i = 0; i < this.capacity; i++) {
      this.age[i] = 999;
      this.instPosSize[i * 4 + 3] = 0;
      this.instState[i * 4] = 0;
    }
    this.posSizeAttr.needsUpdate = true;
    this.stateAttr.needsUpdate = true;
  }

  update(dt, windX, windZ, sunColor, hemiSky) {
    // Keep top powder brightness crisp (~0.88 max linear) so plumes NEVER bloom into white haze!
    this.uniforms.uTopColor.value
      .copy(sunColor)
      .lerp(new THREE.Color(0xdce6f2), 0.65)
      .multiplyScalar(0.92);
    this.uniforms.uShadowColor.value
      .copy(hemiSky)
      .lerp(new THREE.Color(0x4a6994), 0.55);

    const drag = Math.exp(-dt * 2.15);

    for (let i = 0; i < this.capacity; i++) {
      const a = this.age[i];
      const maxA = this.maxAge[i];
      if (a >= maxA) {
        this.instPosSize[i * 4 + 3] = 0;
        this.instState[i * 4] = 0;
        continue;
      }

      const nextAge = a + dt;
      this.age[i] = nextAge;
      const t = nextAge / maxA;
      const k = this.kind[i];

      const grav = k === 1 ? -16.5 : k === 2 ? 1.8 : -6.2;
      this.vel[i * 3] = this.vel[i * 3] * drag + windX * dt * 0.45;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * (k === 1 ? 0.99 : drag) + grav * dt;
      this.vel[i * 3 + 2] = this.vel[i * 3 + 2] * drag + windZ * dt * 0.45;

      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;

      const size = this.baseSize[i] + this.growRate[i] * t;
      const fadeIn = Math.min(1.0, t * 7.0);
      const fadeOut = Math.pow(Math.max(0.0, 1.0 - t), 1.35);
      const baseOpacity = k === 1 ? 0.88 : k === 2 ? 0.66 : 0.58;

      this.instPosSize[i * 4] = this.pos[i * 3];
      this.instPosSize[i * 4 + 1] = this.pos[i * 3 + 1];
      this.instPosSize[i * 4 + 2] = this.pos[i * 3 + 2];
      this.instPosSize[i * 4 + 3] = size;

      this.instState[i * 4] = fadeIn * fadeOut * baseOpacity;
      this.instState[i * 4 + 1] += (k === 1 ? 5.2 : 0.75) * dt;
      this.instState[i * 4 + 2] = k;
      this.instState[i * 4 + 3] = t;
    }

    this.posSizeAttr.needsUpdate = true;
    this.stateAttr.needsUpdate = true;
  }
}

// -----------------------------------------------------------------------------
// Dual Soft-Fresnel Volumetric LED Headlight Beams (Slicing Through Falling Snow)
// -----------------------------------------------------------------------------

function createVolumetricHeadlightBeams(sledChassis) {
  const beamLen = 28.0;
  const coneGeo = new THREE.CylinderGeometry(0.11, 4.4, beamLen, 24, 1, true);
  // Orient cylinder so apex is at z=0 and expands along -Z forward
  coneGeo.translate(0, -beamLen * 0.5, 0);
  coneGeo.rotateX(Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.55 },
    uBeamColor: { value: new THREE.Color(0xffe4b8) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uBeamColor;

      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 19.19);
        return fract(p.x * p.y);
      }

      void main() {
        // vUv.y = 1 near headlamp apex, 0 at far cone tip
        float axial = 1.0 - vUv.y;
        float axialFade = smoothstep(0.0, 0.09, axial) * pow(max(0.0, 1.0 - axial), 2.1);

        // Soft grazing-angle Fresnel fade removes all hard cone silhouette edges
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewPos);
        float edgeSoft = pow(abs(dot(N, V)), 2.15);

        // Subtle drifting snow-shaft turbulence inside volumetric beam
        float shaft = 0.84 + 0.16 * sin(vUv.x * 18.0 + uTime * 3.4 - axial * 7.0);

        float alpha = axialFade * edgeSoft * shaft * uIntensity * 0.24;
        if (alpha < 0.002) discard;

        gl_FragColor = vec4(uBeamColor * alpha, 1.0);
      }
    `,
  });

  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(coneGeo, mat);
    beam.position.set(side * 0.165, 0.77, -1.24);
    beam.rotation.x = -0.09; // Slightly pitched down onto wind-rippled powder corridor
    beam.rotation.y = side * -0.045;
    beam.renderOrder = 6;
    group.add(beam);
  }
  sledChassis.add(group);
  return { group, uniforms };
}

// -----------------------------------------------------------------------------
// Backcountry Timberline Flare Gates (Infinite Streaming Orange Magnesium Flares)
// -----------------------------------------------------------------------------

export class TimberlineFlareGateSystem {
  constructor(scene, plumePool) {
    this.scene = scene;
    this.plumePool = plumePool;
    this.gateSpacing = 104.0;
    this.gateHalfWidth = 5.4;
    this.numActive = 6;
    this.gates = [];
    this._nextGateIdx = 1;

    // Shared geometries & materials for crisp glowing timberline flare stakes
    const stakeGeo = new THREE.CylinderGeometry(0.07, 0.085, 3.8, 8);
    stakeGeo.translate(0, 1.8, 0);
    const collarGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.38, 10);
    const flareTipGeo = new THREE.SphereGeometry(0.22, 12, 10);
    const bannerGeo = new THREE.PlaneGeometry(0.88, 0.42);

    const stakeMat = new THREE.MeshStandardMaterial({
      color: 0x222933,
      roughness: 0.7,
      metalness: 0.35,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xff6218,
      emissive: new THREE.Color(0xff4e12),
      emissiveIntensity: 0.65,
      roughness: 0.4,
    });
    this.flareCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: new THREE.Color(0xff6b1a),
      emissiveIntensity: 3.9, // Crisp HDR bloom beacon slicing through whiteout blizzards!
      roughness: 0.1,
    });

    for (let i = 0; i < this.numActive; i++) {
      const grp = new THREE.Group();

      for (const side of [-1, 1]) {
        const postGrp = new THREE.Group();
        postGrp.position.x = side * this.gateHalfWidth;

        const stake = new THREE.Mesh(stakeGeo, stakeMat);
        stake.castShadow = true;
        postGrp.add(stake);

        const collar = new THREE.Mesh(collarGeo, stripeMat);
        collar.position.y = 3.15;
        postGrp.add(collar);

        const banner = new THREE.Mesh(bannerGeo, stripeMat);
        banner.position.set(side * -0.46, 3.05, 0);
        banner.material.side = THREE.DoubleSide;
        postGrp.add(banner);

        const tip = new THREE.Mesh(flareTipGeo, this.flareCoreMat);
        tip.position.y = 3.76;
        postGrp.add(tip);

        grp.add(postGrp);
      }

      // Single warm orange point light per closest 2 gates to paint snow & falling flakes with fiery alpenglow!
      let light = null;
      if (i < 2) {
        light = new THREE.PointLight(0xff681a, 14.0, 26.0, 1.6);
        light.position.set(0, 3.5, 0);
        grp.add(light);
      }

      scene.add(grp);
      this.gates.push({
        group: grp,
        light,
        index: 0,
        x: 0,
        y: 0,
        z: 0,
        cleared: false,
        missed: false,
        sparkAccum: 0,
      });
    }

    this.reset(0);
  }

  _placeGate(gate, gateIdx) {
    gate.index = gateIdx;
    gate.cleared = false;
    gate.missed = false;

    const z = -92.0 - (gateIdx - 1) * this.gateSpacing;
    const centerX = getTrailCenterX(z);
    const halfW = getTrailHalfWidth(z);
    const sway = Math.sin(gateIdx * 1.95 + 0.6) * Math.min(5.2, halfW * 0.34);
    const x = centerX + sway;

    // Position left and right posts accurately on local snow slope
    const yCenter = getSnowHeight(x, z);
    gate.x = x;
    gate.y = yCenter;
    gate.z = z;
    gate.group.position.set(x, yCenter, z);

    const leftY = getSnowHeight(x - this.gateHalfWidth, z) - yCenter;
    const rightY = getSnowHeight(x + this.gateHalfWidth, z) - yCenter;
    gate.group.children[0].position.y = leftY;
    gate.group.children[1].position.y = rightY;
  }

  reset(sledZ = 0) {
    this._nextGateIdx = 1;
    const startIdx = Math.max(1, Math.floor((-sledZ - 55.0) / this.gateSpacing) + 1);
    for (let i = 0; i < this.numActive; i++) {
      this._placeGate(this.gates[i], startIdx + i);
      this._nextGateIdx = startIdx + i + 1;
    }
  }

  getNextGateAhead(sledZ) {
    let best = null;
    let bestDist = Infinity;
    for (const g of this.gates) {
      if (!g.cleared && g.z < sledZ + 2.0) {
        const d = sledZ - g.z;
        if (d < bestDist) {
          bestDist = d;
          best = g;
        }
      }
    }
    return best;
  }

  update(dt, elapsed, sledX, sledZ) {
    let gateClearedEvent = null;

    // Flickering magnesium flare pulse
    const flicker =
      3.7 + Math.sin(elapsed * 26.0) * 0.45 + Math.cos(elapsed * 41.0) * 0.25;
    this.flareCoreMat.emissiveIntensity = flicker;

    for (const g of this.gates) {
      if (g.light) {
        g.light.intensity = 12.5 + Math.sin(elapsed * 24.0 + g.index) * 2.5;
      }

      // Check clean passage between twin timberline flare stakes
      if (!g.cleared && !g.missed && sledZ <= g.z + 1.2 && sledZ >= g.z - 6.0) {
        const dx = Math.abs(sledX - g.x);
        if (dx <= this.gateHalfWidth + 1.25) {
          g.cleared = true;
          gateClearedEvent = {
            index: g.index,
            x: g.x,
            y: g.y,
            z: g.z,
            precision: Math.max(0, 1.0 - dx / (this.gateHalfWidth + 1.25)),
          };
          // Celebratory flare ember burst on split!
          for (const side of [-1, 1]) {
            const fx = g.x + side * this.gateHalfWidth;
            const fy = g.y + 3.8;
            for (let k = 0; k < 10; k++) {
              this.plumePool.spawn(
                fx,
                fy,
                g.z,
                (Math.random() - 0.5) * 6.5,
                2.5 + Math.random() * 5.0,
                (Math.random() - 0.5) * 6.5,
                0.55 + Math.random() * 0.45,
                1.2,
                0.65 + Math.random() * 0.4,
                2
              );
            }
          }
        }
      }

      // Emit rising wispy orange flare smoke/embers when within camera range
      const dist = Math.abs(sledZ - g.z);
      if (dist < 115) {
        g.sparkAccum += dt * 16.0;
        while (g.sparkAccum >= 1.0) {
          g.sparkAccum -= 1.0;
          const side = Math.random() > 0.5 ? 1 : -1;
          const postY = g.y + g.group.children[side > 0 ? 1 : 0].position.y + 3.85;
          this.plumePool.spawn(
            g.x + side * this.gateHalfWidth + (Math.random() - 0.5) * 0.25,
            postY,
            g.z + (Math.random() - 0.5) * 0.25,
            1.6 + Math.random() * 2.2,
            1.8 + Math.random() * 1.4,
            0.5 + (Math.random() - 0.5) * 1.2,
            0.42 + Math.random() * 0.35,
            1.4,
            0.75 + Math.random() * 0.45,
            2
          );
        }
      }

      // Recycle gate cleanly once far behind sled
      if (g.z > sledZ + 28.0) {
        this._placeGate(g, this._nextGateIdx++);
      }
    }

    return gateClearedEvent;
  }
}

// -----------------------------------------------------------------------------
// Unified Alpine Snow, Spindrift, Roostertail, Beams & Flare Gate FX Coordinator
// -----------------------------------------------------------------------------

export class AlpineSnowFXSystem {
  constructor(scene, sled) {
    this.scene = scene;

    // 1) Multi-layer 3D falling snow (2,800 flakes + 2,400 blizzard streaks)
    this.flakes = createFallingSnowflakes(2800);
    scene.add(this.flakes.mesh);

    this.streaks = createBlizzardSnowStreaks(2400);
    scene.add(this.streaks.mesh);

    // 2) Ground-skimming wind spindrift
    this.spindrift = new WindSpindriftSystem(scene, 190);

    // 3) Billowing powder roostertails, ski spray, ice shards & tree snow dumps
    this.plumes = new PowderPlumePool(scene, 1100);

    // 4) Dual soft-Fresnel volumetric LED headlight cones
    this.headlightBeams = createVolumetricHeadlightBeams(sled.chassis);

    // 5) Backcountry timberline flare gates
    this.flareGates = new TimberlineFlareGateSystem(scene, this.plumes);

    this._roosterAccum = 0;
    this._skiAccum = 0;
  }

  reset(sledZ = 0) {
    this.plumes.reset();
    this.flareGates.reset(sledZ);
  }

  /**
   * Triggers a cascading burst of snow clumps tumbling off pine boughs on a Tree-Slalom Near-Miss!
   */
  triggerTreeSnowDump(x, y, z, treeHeight) {
    const count = 32;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2.0;
      const rad = 0.7 + Math.random() * (treeHeight * 0.22);
      const py = y + (Math.random() - 0.35) * (treeHeight * 0.45);
      this.plumes.spawn(
        x + Math.cos(ang) * rad,
        py,
        z + Math.sin(ang) * rad,
        Math.cos(ang) * (1.2 + Math.random() * 2.8) + 1.5,
        -0.5 + Math.random() * 2.2,
        Math.sin(ang) * (1.2 + Math.random() * 2.8),
        0.75 + Math.random() * 0.85,
        1.65,
        1.05 + Math.random() * 0.65,
        0
      );
    }
  }

  /**
   * Massive billowing radial powder pillow burst on mogul jump touchdown!
   */
  triggerLandingBurst(x, y, z, impactSpeed, iceFactor) {
    const isIce = iceFactor > 0.45;
    const count = Math.min(48, Math.round(18 + impactSpeed * 2.4));
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2.0 + Math.random() * 0.3;
      const spd = 3.5 + Math.random() * (4.5 + impactSpeed * 0.45);
      this.plumes.spawn(
        x + Math.cos(ang) * 0.7,
        y + 0.22,
        z + Math.sin(ang) * 0.7,
        Math.cos(ang) * spd,
        2.2 + Math.random() * 4.4,
        Math.sin(ang) * spd,
        isIce ? 0.28 + Math.random() * 0.25 : 0.85 + Math.random() * 0.9,
        isIce ? 0.2 : 2.35,
        isIce ? 0.55 + Math.random() * 0.3 : 0.85 + Math.random() * 0.55,
        isIce ? 1 : 0
      );
    }
  }

  update(dt, elapsed, camera, sledState, anchors, weatherState) {
    const windStr = weatherState.windStrength;
    const snowInt = weatherState.snowIntensity;
    const windX = 2.6 + windStr * 8.4;
    const windZ = 1.4 + windStr * 4.2;

    // 1) Update Layer A Tumbling Snowflakes
    const fu = this.flakes.uniforms;
    fu.uTime.value = elapsed;
    fu.uCamPos.value.copy(camera.position);
    fu.uWindVec.value.set(windX, -2.4 - snowInt * 2.2, windZ);
    fu.uSnowIntensity.value = snowInt;
    fu.uAmbientColor.value.copy(weatherState.hemiSky).lerp(new THREE.Color(0xdce8f8), 0.72);
    fu.uSunColor.value.copy(weatherState.sunColor);
    fu.uHeadlightPos.value.copy(anchors.headlightPos);
    fu.uHeadlightDir.value.copy(anchors.headlightDir);
    fu.uHeadlightStrength.value = 0.9 + weatherState.headlightBeamAlpha * 0.65;

    // 2) Update Layer B Velocity-Slanted Blizzard Snow Streaks
    const su = this.streaks.uniforms;
    su.uTime.value = elapsed;
    su.uCamPos.value.copy(camera.position);
    su.uWindVel.value.set(windX * 1.45, -4.4 - snowInt * 3.6, windZ * 1.45);
    // Relative apparent velocity past camera: wind minus sled forward velocity
    const sledVx = -Math.sin(sledState.heading) * sledState.speed;
    const sledVz = -Math.cos(sledState.heading) * sledState.speed;
    su.uApparentVel.value.set(
      windX * 1.45 - sledVx * 0.65,
      -4.4 - snowInt * 3.6,
      windZ * 1.45 - sledVz * 0.65
    );
    su.uSnowIntensity.value = snowInt;
    su.uStreakColor.value.copy(weatherState.hemiSky).lerp(new THREE.Color(0xe0ebf8), 0.78);
    su.uHeadlightPos.value.copy(anchors.headlightPos);
    su.uHeadlightDir.value.copy(anchors.headlightDir);
    su.uHeadlightStrength.value = 0.9 + weatherState.headlightBeamAlpha * 0.75;

    // 3) Update Ground-Skimming Wind Spindrift
    this.spindrift.update(
      dt,
      elapsed,
      sledState.x,
      sledState.z,
      camera.position,
      windStr,
      weatherState.sunColor,
      weatherState.hemiSky
    );

    // 4) Update Dual Volumetric Headlight Cones
    this.headlightBeams.uniforms.uTime.value = elapsed;
    this.headlightBeams.uniforms.uIntensity.value = weatherState.headlightBeamAlpha;

    // 5) Continuous Billowing Rear Track Powder Roostertail & Carving Ski-Edge Spray!
    if (sledState.grounded && sledState.speed > 4.0) {
      const fwdX = -Math.sin(sledState.heading);
      const fwdZ = -Math.cos(sledState.heading);
      const rightX = Math.cos(sledState.heading);
      const rightZ = -Math.sin(sledState.heading);

      const speedNorm = Math.min(1.4, sledState.speed / 34.0);
      const driftBoost = 1.0 + sledState.driftFactor * 1.65;
      const turboBoost = sledState.turboActive ? 1.55 : 1.0;
      const onIce = sledState.iceFactor > 0.42;

      // Rear Track Roostertail Fountain
      const roosterRate = (42 + speedNorm * 85) * driftBoost * turboBoost;
      this._roosterAccum += dt * roosterRate;
      while (this._roosterAccum >= 1.0) {
        this._roosterAccum -= 1.0;
        const backSpeed = (5.5 + sledState.speed * 0.34) * turboBoost;
        const spreadX = (Math.random() - 0.5) * (1.8 + sledState.driftFactor * 3.8);
        const sideKick = -sledState.steerAngle * (3.5 + sledState.driftFactor * 5.2);
        const upSpeed = (2.8 + speedNorm * 4.4) * (sledState.turboActive ? 1.25 : 1.0);

        this.plumes.spawn(
          anchors.rearTrackPos.x + (Math.random() - 0.5) * 0.44,
          anchors.rearTrackPos.y + Math.random() * 0.2,
          anchors.rearTrackPos.z + (Math.random() - 0.5) * 0.44,
          -fwdX * backSpeed + rightX * (sideKick + spreadX),
          upSpeed + Math.random() * 1.9,
          -fwdZ * backSpeed + rightZ * (sideKick + spreadX),
          onIce ? 0.22 + Math.random() * 0.18 : 0.58 + Math.random() * 0.58 + sledState.driftFactor * 0.35,
          onIce ? 0.18 : 2.1 + speedNorm * 1.25,
          onIce ? 0.42 + Math.random() * 0.25 : 0.68 + Math.random() * 0.48,
          onIce ? 1 : 0
        );
      }

      // Carving Twin Ski-Edge Lateral Powder Spray Sheets
      const carveMag = Math.abs(sledState.steerAngle) + sledState.driftFactor * 0.85;
      if (carveMag > 0.18) {
        this._skiAccum += dt * (28 + carveMag * 75) * speedNorm;
        while (this._skiAccum >= 1.0) {
          this._skiAccum -= 1.0;
          const carveSide = sledState.steerAngle >= 0 ? 1 : -1;
          const skiPos = Math.random() > 0.35
            ? (carveSide > 0 ? anchors.rightSkiPos : anchors.leftSkiPos)
            : (carveSide > 0 ? anchors.leftSkiPos : anchors.rightSkiPos);

          const outSpeed = (3.4 + carveMag * 6.2) * speedNorm;
          this.plumes.spawn(
            skiPos.x + (Math.random() - 0.5) * 0.22,
            skiPos.y + 0.08,
            skiPos.z + (Math.random() - 0.5) * 0.32,
            rightX * carveSide * outSpeed - fwdX * 1.5,
            2.1 + carveMag * 2.8 + Math.random() * 1.2,
            rightZ * carveSide * outSpeed - fwdZ * 1.5,
            onIce ? 0.2 + Math.random() * 0.18 : 0.52 + Math.random() * 0.52,
            onIce ? 0.15 : 1.95,
            onIce ? 0.38 + Math.random() * 0.2 : 0.62 + Math.random() * 0.4,
            onIce ? 1 : 0
          );
        }
      }
    }

    // 6) Update Plume Pool + Timberline Flare Gates
    this.plumes.update(dt, windX * 0.6, windZ * 0.6, weatherState.sunColor, weatherState.hemiSky);
    const gateCleared = this.flareGates.update(dt, elapsed, sledState.x, sledState.z);

    return { gateCleared };
  }
}
