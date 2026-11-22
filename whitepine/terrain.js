import * as THREE from 'three';

// -----------------------------------------------------------------------------
// Shared Exact Alpine Valley Terrain Math (1:1 parity with GLSL vertex shader)
// -----------------------------------------------------------------------------

export const CREEK_SPACING = 215.0;
export const CREEK_OFFSET = -155.0;
export const MOGUL_SPACING = 68.0;

export const TRACK_TEX_SIZE = 256;
export const TRACK_WORLD_SPAN = 54.0; // 256 / 54 => ~0.21m/texel, crisply resolves twin skis + central track

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0.0, Math.min(1.0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3.0 - 2.0 * t);
}

export function getTrailCenterX(z) {
  return (
    Math.sin(z * 0.0082) * 32.0 +
    Math.sin(z * 0.0036 + 1.25) * 24.0 +
    Math.cos(z * 0.0165 - 0.45) * 8.5
  );
}

export function getTrailSlopeX(z) {
  return (
    Math.cos(z * 0.0082) * (32.0 * 0.0082) +
    Math.cos(z * 0.0036 + 1.25) * (24.0 * 0.0036) -
    Math.sin(z * 0.0165 - 0.45) * (8.5 * 0.0165)
  );
}

export function getTrailHalfWidth(z) {
  return 16.0 + 4.0 * Math.sin(z * 0.0115 + 0.7) + 2.0 * Math.cos(z * 0.023);
}

export function getBaseSlopeY(z) {
  return z * 0.128 + Math.sin(z * 0.0065) * 3.8 + Math.cos(z * 0.014) * 1.35;
}

export function getCreekInfo(x, z) {
  const u = (z - CREEK_OFFSET) / CREEK_SPACING;
  const idx = Math.min(0.0, Math.floor(u + 0.5));
  const creekZ =
    CREEK_OFFSET +
    idx * CREEK_SPACING +
    Math.sin(x * 0.032 + idx * 1.9) * 10.5 +
    Math.cos(x * 0.015 - idx) * 5.5;

  const dist = Math.abs(z - creekZ);
  const halfIce = 7.4 + 1.6 * Math.sin(x * 0.045 + idx);
  const iceMask = 1.0 - smoothstep(halfIce - 1.5, halfIce + 0.5, dist);
  const bankCarve = 1.0 - smoothstep(halfIce - 0.4, halfIce + 8.0, dist);
  const centerY = getBaseSlopeY(CREEK_OFFSET + idx * CREEK_SPACING) - 1.15;

  return {
    idx,
    creekZ,
    dist,
    halfIce,
    iceMask,
    bankCarve,
    iceY: centerY,
  };
}

export function getMogulHeight(x, z, bankCarve) {
  if (bankCarve > 0.92) return 0.0;
  const mIdx = Math.min(0.0, Math.floor((z + 58.0) / MOGUL_SPACING + 0.5));
  const mz = -58.0 + mIdx * MOGUL_SPACING;
  const mx =
    getTrailCenterX(mz) +
    Math.sin(mIdx * 2.37 + 0.5) * (getTrailHalfWidth(mz) * 0.34);

  const rx = (x - mx) / 6.8;
  const rz = z - mz;

  if (Math.abs(rx) > 1.35 || rz > 10.5 || rz < -7.5) return 0.0;

  const lat = Math.max(0.0, 1.0 - rx * rx);
  const latShape = lat * lat;

  // Asymmetric downhill kicker: smooth approach from +Z, crisp lip at rz=-1.6, quick landing drop to -Z
  const rampUp = smoothstep(9.8, -1.6, rz);
  const dropOff = 1.0 - smoothstep(-1.6, -6.2, rz);
  const profile = rampUp * dropOff;

  return 2.35 * latShape * profile * (1.0 - bankCarve);
}

export function getSnowHeight(x, z) {
  const centerX = getTrailCenterX(z);
  const halfW = getTrailHalfWidth(z);
  const dx = x - centerX;
  const absDx = Math.abs(dx);

  const baseY = getBaseSlopeY(z);
  const creek = getCreekInfo(x, z);

  // Graceful snowbank ski-bowl walls framing the forest corridor
  const edge = Math.max(0.0, absDx - halfW);
  const bankBase = Math.pow(edge, 1.24) * 0.145;
  const bankDrift =
    edge > 0.0
      ? Math.sin(x * 0.062 + z * 0.048) * Math.min(edge * 0.11, 2.2)
      : 0.0;

  // Natural alpine powder undulations & sastrugi rollers
  const rollers =
    (Math.sin(x * 0.095 + z * 0.075) * 0.4 +
      Math.cos(x * 0.16 - z * 0.12) * 0.26 +
      Math.sin(x * 0.27 + z * 0.23) * 0.13) *
    (1.0 - creek.bankCarve * 0.85);

  // Subtle concave bowl inside the main powder chute
  const bowl = Math.min(absDx / halfW, 1.0);
  const bowlLift = bowl * bowl * 0.72;

  const mogul = getMogulHeight(x, z, creek.bankCarve);

  const snowY = baseY + bankBase + bankDrift + rollers + bowlLift + mogul;

  // Blend smoothly into flat frozen alpine creek trough inside the valley floor
  const creekFade = 1.0 - smoothstep(halfW - 1.0, halfW + 9.0, absDx);
  const effectiveCarve = creek.bankCarve * creekFade;
  return snowY * (1.0 - effectiveCarve) + creek.iceY * effectiveCarve;
}

export function getTerrainInfo(x, z) {
  const eps = 0.65;
  const y = getSnowHeight(x, z);
  const yL = getSnowHeight(x - eps, z);
  const yR = getSnowHeight(x + eps, z);
  const yB = getSnowHeight(x, z - eps);
  const yF = getSnowHeight(x, z + eps);

  let nx = yL - yR;
  let ny = 2.0 * eps;
  let nz = yB - yF;
  const invLen = 1.0 / Math.hypot(nx, ny, nz);
  nx *= invLen;
  ny *= invLen;
  nz *= invLen;

  const centerX = getTrailCenterX(z);
  const halfW = getTrailHalfWidth(z);
  const dx = x - centerX;
  const creek = getCreekInfo(x, z);
  const creekFade = 1.0 - smoothstep(halfW - 1.0, halfW + 9.0, Math.abs(dx));
  const mogulH = getMogulHeight(x, z, creek.bankCarve);

  return {
    y,
    normal: { x: nx, y: ny, z: nz },
    trailCenterX: centerX,
    trailHalfWidth: halfW,
    offsetFromCenter: dx,
    iceFactor: creek.iceMask * creekFade,
    bankCarve: creek.bankCarve * creekFade,
    mogulHeight: mogulH,
  };
}

// -----------------------------------------------------------------------------
// Weather Presets (ALPENGLOW -> HEAVY SQUALL -> WHITEOUT)
// -----------------------------------------------------------------------------

export const WEATHER_PRESETS = [
  {
    id: 'alpenglow',
    label: 'ALPENGLOW',
    sunDir: new THREE.Vector3(-0.62, 0.21, -0.75).normalize(),
    sunColor: new THREE.Color(0xffb580),
    sunIntensity: 2.05,
    hemiSky: new THREE.Color(0x6d9be0),
    hemiGround: new THREE.Color(0x284268),
    hemiIntensity: 0.72,
    fogColor: new THREE.Color(0x8899b8),
    fogDensity: 0.0046,
    skyZenith: new THREE.Color(0x16315e),
    skyMid: new THREE.Color(0x4b6a9a),
    skyHorizon: new THREE.Color(0xe8a586),
    sunGlowColor: new THREE.Color(0xffcaa0),
    cloudCover: 0.24,
    snowIntensity: 0.48,
    windStrength: 0.42,
    headlightBeamAlpha: 0.46,
    exposure: 1.04,
  },
  {
    id: 'squall',
    label: 'HEAVY SQUALL',
    sunDir: new THREE.Vector3(-0.52, 0.16, -0.84).normalize(),
    sunColor: new THREE.Color(0xb6c7df),
    sunIntensity: 1.12,
    hemiSky: new THREE.Color(0x526b92),
    hemiGround: new THREE.Color(0x1b2b42),
    hemiIntensity: 0.85,
    fogColor: new THREE.Color(0x4a5e7c),
    fogDensity: 0.0096,
    skyZenith: new THREE.Color(0x132036),
    skyMid: new THREE.Color(0x2f4361),
    skyHorizon: new THREE.Color(0x6e7e99),
    sunGlowColor: new THREE.Color(0xcfa895),
    cloudCover: 0.72,
    snowIntensity: 0.82,
    windStrength: 0.85,
    headlightBeamAlpha: 0.82,
    exposure: 1.0,
  },
  {
    id: 'whiteout',
    label: 'WHITEOUT',
    sunDir: new THREE.Vector3(-0.35, 0.28, -0.89).normalize(),
    sunColor: new THREE.Color(0x9fb5cf),
    sunIntensity: 0.78,
    hemiSky: new THREE.Color(0x6c82a0),
    hemiGround: new THREE.Color(0x293a52),
    hemiIntensity: 0.94,
    fogColor: new THREE.Color(0x687b94),
    fogDensity: 0.0168,
    skyZenith: new THREE.Color(0x26354a),
    skyMid: new THREE.Color(0x4a5e78),
    skyHorizon: new THREE.Color(0x7e91ab),
    sunGlowColor: new THREE.Color(0xb4c7de),
    cloudCover: 0.96,
    snowIntensity: 1.0,
    windStrength: 1.25,
    headlightBeamAlpha: 1.05,
    exposure: 0.96,
  },
];

// -----------------------------------------------------------------------------
// World-Scrolling 256x256 Deformable Snow Track Trench DataTexture
// R = trench depth, G = displaced side berm, B = central track cleat ribs, A = ice scratch / disturb
// -----------------------------------------------------------------------------

export class SnowTrackBuffer {
  constructor() {
    this.size = TRACK_TEX_SIZE;
    this.worldSpan = TRACK_WORLD_SPAN;
    this.data = new Uint8Array(this.size * this.size * 4);
    this.texture = new THREE.DataTexture(
      this.data,
      this.size,
      this.size,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;

    this.center = new THREE.Vector2(0, 0);
    this._lastCellX = 0;
    this._lastCellZ = 0;
    this._initialized = false;
    this._ribPhase = 0;
    this._dirty = false;
  }

  reset(x, z) {
    this.data.fill(0);
    this.center.set(x, z);
    const cellScale = this.size / this.worldSpan;
    this._lastCellX = Math.floor(x * cellScale);
    this._lastCellZ = Math.floor(z * cellScale);
    this._initialized = true;
    this._ribPhase = 0;
    this.texture.needsUpdate = true;
  }

  _clearRow(tz) {
    const row = ((tz % this.size) + this.size) % this.size;
    const start = row * this.size * 4;
    this.data.fill(0, start, start + this.size * 4);
  }

  _clearCol(tx) {
    const col = ((tx % this.size) + this.size) % this.size;
    const stride = this.size * 4;
    for (let y = 0; y < this.size; y++) {
      const idx = y * stride + col * 4;
      this.data[idx] = 0;
      this.data[idx + 1] = 0;
      this.data[idx + 2] = 0;
      this.data[idx + 3] = 0;
    }
  }

  _stampCircle(wx, wz, radius, depth, berm, rib, iceScratch) {
    const scale = this.size / this.worldSpan;
    const cx = wx * scale;
    const cz = wz * scale;
    const rTex = Math.ceil((radius + 0.55) * scale);
    const invR = 1.0 / radius;
    const size = this.size;
    const data = this.data;

    for (let oz = -rTex; oz <= rTex; oz++) {
      const tz = (((Math.floor(cz) + oz) % size) + size) % size;
      const wzSample = (Math.floor(cz) + oz + 0.5) / scale;
      const dz = wzSample - wz;

      for (let ox = -rTex; ox <= rTex; ox++) {
        const tx = (((Math.floor(cx) + ox) % size) + size) % size;
        const wxSample = (Math.floor(cx) + ox + 0.5) / scale;
        const dx = wxSample - wx;

        const d = Math.hypot(dx, dz);
        const normD = d * invR;
        if (normD > 1.85) continue;

        const idx = (tz * size + tx) * 4;

        // Trench compression core
        if (normD < 1.0) {
          const core = (1.0 - normD * normD);
          const dVal = Math.min(255, Math.round(core * depth * 255));
          if (dVal > data[idx]) data[idx] = dVal;

          if (rib > 0.0) {
            const rVal = Math.min(255, Math.round(core * rib * 255));
            if (rVal > data[idx + 2]) data[idx + 2] = rVal;
          }

          if (iceScratch > 0.0) {
            const aVal = Math.min(255, Math.round(core * iceScratch * 255));
            if (aVal > data[idx + 3]) data[idx + 3] = aVal;
          }
        }

        // Raised displaced powder berm hugging the trench shoulders
        if (berm > 0.0 && normD > 0.72 && normD < 1.82) {
          const bDist = (normD - 1.24) / 0.55;
          const bShape = Math.max(0.0, 1.0 - bDist * bDist);
          const bVal = Math.min(255, Math.round(bShape * berm * 255));
          if (bVal > data[idx + 1]) data[idx + 1] = bVal;
        }
      }
    }
    this._dirty = true;
  }

  updateAndStamp(sledState, dt) {
    const { x, z, heading, speed, grounded, driftFactor, iceFactor } = sledState;
    const scale = this.size / this.worldSpan;

    if (!this._initialized) {
      this.reset(x, z);
    }

    const curCellX = Math.floor(x * scale);
    const curCellZ = Math.floor(z * scale);
    const halfCells = this.size >> 1;

    // Clear newly scrolled leading-edge rows/cols so old tracks NEVER wrap in front of sled
    if (curCellX !== this._lastCellX) {
      const step = Math.sign(curCellX - this._lastCellX);
      const count = Math.min(this.size, Math.abs(curCellX - this._lastCellX));
      for (let i = 1; i <= count; i++) {
        this._clearCol(this._lastCellX + i * step + step * (halfCells - 2));
      }
      this._lastCellX = curCellX;
      this._dirty = true;
    }

    if (curCellZ !== this._lastCellZ) {
      const step = Math.sign(curCellZ - this._lastCellZ);
      const count = Math.min(this.size, Math.abs(curCellZ - this._lastCellZ));
      for (let i = 1; i <= count; i++) {
        this._clearRow(this._lastCellZ + i * step + step * (halfCells - 2));
      }
      this._lastCellZ = curCellZ;
      this._dirty = true;
    }

    this.center.set(x, z);

    if (grounded && speed > 0.8) {
      const fwdX = -Math.sin(heading);
      const fwdZ = -Math.cos(heading);
      const rightX = Math.cos(heading);
      const rightZ = -Math.sin(heading);

      // Sub-step along sled travel so high speed leaves continuous trenches with zero gaps
      const distStep = Math.max(0.28, speed * dt);
      const subSteps = Math.min(7, Math.max(1, Math.ceil(distStep / 0.34)));

      const snowWeight = Math.max(0.0, 1.0 - iceFactor * 0.92);
      const iceWeight = iceFactor;
      const carveBoost = 1.0 + driftFactor * 0.45;

      for (let s = 0; s < subSteps; s++) {
        const backOff = (s / subSteps) * distStep;
        const bx = x - fwdX * backOff;
        const bz = z - fwdZ * backOff;

        this._ribPhase += distStep / subSteps;
        const ribPulse = 0.5 + 0.5 * Math.sin(this._ribPhase * 11.5);

        // Twin front ski grooves (+1.32m forward, +/-0.64m lateral)
        const skiFwd = 1.28;
        const skiLat = 0.64;
        const lsx = bx + fwdX * skiFwd - rightX * skiLat;
        const lsz = bz + fwdZ * skiFwd - rightZ * skiLat;
        const rsx = bx + fwdX * skiFwd + rightX * skiLat;
        const rsz = bz + fwdZ * skiFwd + rightZ * skiLat;

        this._stampCircle(
          lsx,
          lsz,
          0.32,
          0.62 * snowWeight * carveBoost,
          0.55 * snowWeight * carveBoost,
          0.0,
          0.95 * iceWeight
        );
        this._stampCircle(
          rsx,
          rsz,
          0.32,
          0.62 * snowWeight * carveBoost,
          0.55 * snowWeight * carveBoost,
          0.0,
          0.95 * iceWeight
        );

        // Central deep-lug snowmobile track trench (-0.82m aft)
        const tx = bx - fwdX * 0.85;
        const tz = bz - fwdZ * 0.85;
        this._stampCircle(
          tx,
          tz,
          0.48,
          0.94 * snowWeight * carveBoost,
          0.85 * snowWeight * carveBoost,
          ribPulse * snowWeight,
          0.65 * iceWeight
        );
      }
    }

    if (this._dirty) {
      this.texture.needsUpdate = true;
      this._dirty = false;
    }
  }
}

// -----------------------------------------------------------------------------
// Analytical Nishita Rayleigh+Mie Alpine Sky Dome + Storm Clouds
// -----------------------------------------------------------------------------

function createAlpineSkyDome(initialPreset) {
  const skyGeo = new THREE.SphereGeometry(1450, 48, 28);
  const skyUniforms = {
    uSunDir: { value: initialPreset.sunDir.clone() },
    uZenithColor: { value: initialPreset.skyZenith.clone() },
    uMidColor: { value: initialPreset.skyMid.clone() },
    uHorizonColor: { value: initialPreset.skyHorizon.clone() },
    uSunGlowColor: { value: initialPreset.sunGlowColor.clone() },
    uCloudCover: { value: initialPreset.cloudCover },
    uTime: { value: 0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunGlowColor;
      uniform float uCloudCover;
      uniform float uTime;

      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.12);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2D(p);
          p = rot * p * 2.04 + vec2(7.3, 13.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float y = clamp(dir.y, -0.15, 1.0);
        float h = clamp(dir.y, 0.0, 1.0);

        // Nishita-inspired Rayleigh optical depth gradient
        float rayleighCurve = pow(1.0 - h, 2.35);
        vec3 sky = mix(uZenithColor, uMidColor, smoothstep(0.55, 0.06, h));
        sky = mix(sky, uHorizonColor, pow(1.0 - h, 4.2));

        // Mie forward-scatter solar aureole + subtle crisp sun disk
        vec3 sunD = normalize(uSunDir);
        float cosTheta = max(dot(dir, sunD), 0.0);
        float g = 0.78;
        float miePhase = (1.0 - g * g) / pow(max(0.02, 1.0 + g * g - 2.0 * g * cosTheta), 1.5);
        float horizonBand = exp(-abs(dir.y - sunD.y) * 5.2);

        float cloudAtten = 1.0 - uCloudCover * 0.78;
        vec3 mieGlow = uSunGlowColor * (miePhase * 0.055 + pow(cosTheta, 9.0) * 0.42) * cloudAtten * (0.65 + 0.55 * horizonBand);
        sky += mieGlow;

        // Crisp sun disc (kept moderate in HDR so it blooms delicately without washing the sky)
        float sunDisc = smoothstep(0.9986, 0.9996, cosTheta) * cloudAtten * smoothstep(-0.02, 0.06, dir.y);
        sky += uSunGlowColor * sunDisc * 1.45;

        // Opposite-horizon alpenglow Belt of Venus rose-pink band
        float antiSun = max(dot(dir, normalize(vec3(-sunD.x, 0.1, -sunD.z))), 0.0);
        sky += vec3(0.42, 0.24, 0.34) * pow(antiSun, 2.4) * exp(-abs(h - 0.08) * 10.0) * (1.0 - uCloudCover * 0.85) * 0.45;

        // High-altitude alpine storm clouds
        if (dir.y > 0.01) {
          vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.012, uTime * 0.008);
          float c1 = fbm(cloudUV);
          float c2 = fbm(cloudUV * 2.1 - vec2(uTime * 0.02, 0.0));
          float cloudDensity = smoothstep(0.68 - uCloudCover * 0.52, 0.94 - uCloudCover * 0.34, c1 * 0.72 + c2 * 0.28);
          float horizonFade = smoothstep(0.01, 0.22, dir.y);

          // Sunlit warm cloud undersides vs cool storm tops
          vec3 cloudDark = mix(uZenithColor * 0.82, uMidColor * 0.95, 0.55);
          vec3 cloudLit = mix(uHorizonColor * 1.08, uSunGlowColor * 1.04, pow(cosTheta, 2.0));
          vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.2, 0.85, c2) * (1.0 - uCloudCover * 0.45));
          sky = mix(sky, cloudCol, cloudDensity * horizonFade * (0.45 + 0.5 * uCloudCover));
        }

        // Below-horizon alpine shadow blend
        if (y < 0.0) {
          sky = mix(sky, uMidColor * 0.48, smoothstep(0.0, -0.14, y));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms: skyUniforms };
}

// -----------------------------------------------------------------------------
// Distant Towering Jagged Snow-Capped Alpine Mountain Ring
// -----------------------------------------------------------------------------

function createAlpineMountainRing(initialPreset) {
  const segs = 220;
  const rings = 10;
  const innerR = 460;
  const outerR = 980;

  const positions = [];
  const uvs = [];
  const indices = [];

  function ridgeNoise(a, layer) {
    const s1 = Math.abs(Math.sin(a * 3.0 + layer * 1.7));
    const s2 = Math.abs(Math.sin(a * 7.0 - layer * 2.3 + 0.6));
    const s3 = Math.abs(Math.sin(a * 15.0 + layer * 0.9 + 1.4));
    const s4 = Math.abs(Math.sin(a * 31.0 - layer * 3.1));
    return (
      (1.0 - s1) * 0.46 +
      (1.0 - s2) * 0.28 +
      (1.0 - s3) * 0.16 +
      (1.0 - s4) * 0.1
    );
  }

  for (let r = 0; r <= rings; r++) {
    const rt = r / rings;
    const radius = innerR + (outerR - innerR) * rt;
    // Envelope peaks sharply around rt=0.58 and tapers into the valley floor & horizon
    const env = Math.sin(rt * Math.PI);
    const peakEnvelope = Math.pow(env, 0.85);

    for (let s = 0; s <= segs; s++) {
      const st = s / segs;
      const angle = st * Math.PI * 2.0;

      // Extra dramatic peaks framing the forward (-Z) alpine vista
      const forwardBoost = 1.0 + 0.38 * Math.pow(Math.max(0.0, -Math.cos(angle)), 1.6);
      const n1 = ridgeNoise(angle, 1.0);
      const n2 = ridgeNoise(angle * 1.35 + rt * 1.6, 2.4);
      const h =
        (n1 * 0.68 + n2 * 0.32) *
        245.0 *
        peakEnvelope *
        forwardBoost -
        36.0;

      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      positions.push(x, h, z);
      uvs.push(st * 12.0, rt);
    }
  }

  const rowLen = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * rowLen + s;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const uniforms = {
    uSunDir: { value: initialPreset.sunDir.clone() },
    uSunColor: { value: initialPreset.sunColor.clone() },
    uFogColor: { value: initialPreset.fogColor.clone() },
    uHorizonColor: { value: initialPreset.skyHorizon.clone() },
    uShadowColor: { value: new THREE.Color(0x28436b) },
    uFogAmount: { value: 0.38 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vLocalPos;
      varying float vDist;
      void main() {
        vLocalPos = position;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uShadowColor;
      uniform float uFogAmount;

      varying vec3 vNormalW;
      varying vec3 vLocalPos;
      varying float vDist;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 19.19);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 sunD = normalize(uSunDir);

        // Steep cliff faces show dark alpine granite; gentle ridges & high peaks carry thick snow
        float rockMask = smoothstep(0.68, 0.36, N.y);
        float altSnow = smoothstep(10.0, 95.0, vLocalPos.y);
        float snowWeight = clamp(mix(1.0 - rockMask, 1.0, altSnow * 0.42), 0.0, 1.0);

        vec3 granite = vec3(0.11, 0.14, 0.19);
        vec3 snowAlb = vec3(0.76, 0.82, 0.90);
        vec3 albedo = mix(granite, snowAlb, snowWeight);

        float ndl = max(dot(N, sunD), 0.0);
        // Alpenglow hits upper snow-capped horns with warm rose-gold while lower shadow walls stay cool blue
        float ridgeSun = ndl * smoothstep(-10.0, 70.0, vLocalPos.y);
        vec3 direct = uSunColor * (0.28 + 0.72 * ridgeSun) * ndl * 0.82;
        vec3 ambient = mix(uShadowColor * 0.55, uShadowColor * 0.92, N.y * 0.5 + 0.5);

        vec3 col = albedo * (ambient + direct);

        // Aerial perspective atmospheric mist
        float aerial = clamp((vDist - 360.0) / 720.0, 0.0, 1.0);
        float mist = clamp(aerial * (0.45 + uFogAmount * 0.55) + smoothstep(35.0, -32.0, vLocalPos.y) * 0.65, 0.0, 0.96);
        vec3 fogTint = mix(uFogColor, uHorizonColor, 0.38);
        col = mix(col, fogTint, mist);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// -----------------------------------------------------------------------------
// Rolling Deformable Snow & Frozen Creek Terrain Surface (MeshStandardMaterial + onBeforeCompile)
// -----------------------------------------------------------------------------

function createSnowTerrainMesh(trackBuffer, initialPreset) {
  const width = 224;
  const depth = 248;
  const segX = 160;
  const segZ = 176;

  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uGridOrigin: { value: new THREE.Vector2(0, 0) },
    uTrackTex: { value: trackBuffer.texture },
    uTrackCenter: { value: trackBuffer.center },
    uTrackSpan: { value: TRACK_WORLD_SPAN },
    uSunDir: { value: initialPreset.sunDir.clone() },
    uSunColor: { value: initialPreset.sunColor.clone() },
    uHorizonColor: { value: initialPreset.skyHorizon.clone() },
    uHeadlightPos: { value: new THREE.Vector3(0, 2, 0) },
    uHeadlightDir: { value: new THREE.Vector3(0, -0.1, -1) },
    uHeadlightStrength: { value: 1.0 },
    uTime: { value: 0 },
  };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xd9e4f2,
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.55,
  });

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec2 uGridOrigin;
        uniform sampler2D uTrackTex;
        uniform vec2 uTrackCenter;
        uniform float uTrackSpan;

        varying vec3 vWorldPos;
        varying vec4 vTrackData;
        varying float vIceMask;
        varying float vBankCarve;
        varying vec3 vWorldNormalOut;

        float wpTrailCenterX(float z) {
          return sin(z * 0.0082) * 32.0 + sin(z * 0.0036 + 1.25) * 24.0 + cos(z * 0.0165 - 0.45) * 8.5;
        }

        float wpTrailHalfW(float z) {
          return 16.0 + 4.0 * sin(z * 0.0115 + 0.7) + 2.0 * cos(z * 0.023);
        }

        float wpBaseSlopeY(float z) {
          return z * 0.128 + sin(z * 0.0065) * 3.8 + cos(z * 0.014) * 1.35;
        }

        vec3 wpCreekInfo(float x, float z) {
          float u = (z - ${CREEK_OFFSET.toFixed(1)}) / ${CREEK_SPACING.toFixed(1)};
          float idx = min(0.0, floor(u + 0.5));
          float creekZ = ${CREEK_OFFSET.toFixed(1)} + idx * ${CREEK_SPACING.toFixed(1)}
            + sin(x * 0.032 + idx * 1.9) * 10.5
            + cos(x * 0.015 - idx) * 5.5;
          float dist = abs(z - creekZ);
          float halfIce = 7.4 + 1.6 * sin(x * 0.045 + idx);
          float iceMask = 1.0 - smoothstep(halfIce - 1.5, halfIce + 0.5, dist);
          float bankCarve = 1.0 - smoothstep(halfIce - 0.4, halfIce + 8.0, dist);
          float iceY = wpBaseSlopeY(${CREEK_OFFSET.toFixed(1)} + idx * ${CREEK_SPACING.toFixed(1)}) - 1.15;
          return vec3(iceMask, bankCarve, iceY);
        }

        float wpMogulHeight(float x, float z, float bankCarve) {
          if (bankCarve > 0.92) return 0.0;
          float mIdx = min(0.0, floor((z + 58.0) / ${MOGUL_SPACING.toFixed(1)} + 0.5));
          float mz = -58.0 + mIdx * ${MOGUL_SPACING.toFixed(1)};
          float mx = wpTrailCenterX(mz) + sin(mIdx * 2.37 + 0.5) * (wpTrailHalfW(mz) * 0.34);
          float rx = (x - mx) / 6.8;
          float rz = z - mz;
          if (abs(rx) > 1.35 || rz > 10.5 || rz < -7.5) return 0.0;
          float lat = max(0.0, 1.0 - rx * rx);
          float latShape = lat * lat;
          float rampUp = smoothstep(9.8, -1.6, rz);
          float dropOff = 1.0 - smoothstep(-1.6, -6.2, rz);
          return 2.35 * latShape * rampUp * dropOff * (1.0 - bankCarve);
        }

        vec4 wpSampleTrack(vec2 wxz) {
          vec2 d = abs(wxz - uTrackCenter);
          float halfSpan = uTrackSpan * 0.46;
          float fade = (1.0 - smoothstep(halfSpan - 5.0, halfSpan, d.x)) *
                       (1.0 - smoothstep(halfSpan - 5.0, halfSpan, d.y));
          if (fade <= 0.001) return vec4(0.0);
          vec2 uv = fract(wxz / uTrackSpan);
          return texture2D(uTrackTex, uv) * fade;
        }

        float wpSnowHeightRaw(float x, float z, out vec3 creekOut) {
          float centerX = wpTrailCenterX(z);
          float halfW = wpTrailHalfW(z);
          float absDx = abs(x - centerX);
          float baseY = wpBaseSlopeY(z);
          creekOut = wpCreekInfo(x, z);
          float bankCarve = creekOut.y;

          float edge = max(0.0, absDx - halfW);
          float bankBase = pow(edge, 1.24) * 0.145;
          float bankDrift = edge > 0.0 ? sin(x * 0.062 + z * 0.048) * min(edge * 0.11, 2.2) : 0.0;

          float rollers = (sin(x * 0.095 + z * 0.075) * 0.40 +
                           cos(x * 0.16 - z * 0.12) * 0.26 +
                           sin(x * 0.27 + z * 0.23) * 0.13) * (1.0 - bankCarve * 0.85);

          float bowl = min(absDx / halfW, 1.0);
          float bowlLift = bowl * bowl * 0.72;
          float mogul = wpMogulHeight(x, z, bankCarve);

          float snowY = baseY + bankBase + bankDrift + rollers + bowlLift + mogul;
          float creekFade = 1.0 - smoothstep(halfW - 1.0, halfW + 9.0, absDx);
          creekOut.x *= creekFade;
          creekOut.y *= creekFade;
          return mix(snowY, creekOut.z, creekOut.y);
        }

        float wpFullHeight(float x, float z, out vec3 creekOut, out vec4 trkOut) {
          float h = wpSnowHeightRaw(x, z, creekOut);
          trkOut = wpSampleTrack(vec2(x, z));
          float snowWeight = 1.0 - creekOut.x;
          float trenchDisp = (-trkOut.r * 0.28 + trkOut.g * 0.15 - trkOut.b * 0.055) * snowWeight;
          return h + trenchDisp;
        }
        `
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        vec2 wpPosXZ = position.xz + uGridOrigin;
        vec3 wpCreekC;
        vec4 wpTrkC;
        float wpH = wpFullHeight(wpPosXZ.x, wpPosXZ.y, wpCreekC, wpTrkC);

        vec3 wpTmpC;
        vec4 wpTmpT;
        float wpEps = 0.65;
        float wpHL = wpFullHeight(wpPosXZ.x - wpEps, wpPosXZ.y, wpTmpC, wpTmpT);
        float wpHR = wpFullHeight(wpPosXZ.x + wpEps, wpPosXZ.y, wpTmpC, wpTmpT);
        float wpHB = wpFullHeight(wpPosXZ.x, wpPosXZ.y - wpEps, wpTmpC, wpTmpT);
        float wpHF = wpFullHeight(wpPosXZ.x, wpPosXZ.y + wpEps, wpTmpC, wpTmpT);

        vec3 objectNormal = normalize(vec3(wpHL - wpHR, 2.0 * wpEps, wpHB - wpHF));
        vWorldNormalOut = objectNormal;
        vTrackData = wpTrkC;
        vIceMask = wpCreekC.x;
        vBankCarve = wpCreekC.y;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        vec3 transformed = vec3(position.x, wpH, position.z);
        vWorldPos = vec3(wpPosXZ.x, wpH, wpPosXZ.y);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D uTrackTex;
        uniform vec2 uTrackCenter;
        uniform float uTrackSpan;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uHeadlightPos;
        uniform vec3 uHeadlightDir;
        uniform float uHeadlightStrength;
        uniform float uTime;

        varying vec3 vWorldPos;
        varying vec4 vTrackData;
        varying float vIceMask;
        varying float vBankCarve;
        varying vec3 vWorldNormalOut;

        float wpHash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.12);
          return fract(p.x * p.y);
        }

        vec2 wpHash22(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.xx + p3.yz) * p3.zy);
        }

        float wpNoise2D(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wpHash21(i), wpHash21(i + vec2(1.0, 0.0)), u.x),
            mix(wpHash21(i + vec2(0.0, 1.0)), wpHash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        // Voronoi edge distance for realistic subsurface frozen-creek ice fractures
        float wpIceCrackEdge(vec2 p) {
          vec2 n = floor(p);
          vec2 f = fract(p);
          float md = 8.0;
          vec2 mr = vec2(0.0);
          vec2 mg = vec2(0.0);
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 o = wpHash22(n + g);
              vec2 r = g + o - f;
              float d = dot(r, r);
              if (d < md) {
                md = d;
                mr = r;
                mg = g;
              }
            }
          }
          md = 8.0;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 g = mg + vec2(float(i), float(j));
              vec2 o = wpHash22(n + g);
              vec2 r = g + o - f;
              if (dot(mr - r, mr - r) > 0.0001) {
                md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
              }
            }
          }
          return md;
        }

        vec4 wpSampleTrackFrag(vec2 wxz) {
          vec2 d = abs(wxz - uTrackCenter);
          float halfSpan = uTrackSpan * 0.46;
          float fade = (1.0 - smoothstep(halfSpan - 5.0, halfSpan, d.x)) *
                       (1.0 - smoothstep(halfSpan - 5.0, halfSpan, d.y));
          if (fade <= 0.001) return vec4(0.0);
          vec2 uv = fract(wxz / uTrackSpan);
          return texture2D(uTrackTex, uv) * fade;
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec4 wpTrk = wpSampleTrackFrag(vWorldPos.xz);
        float wpIce = smoothstep(0.04, 0.72, vIceMask);
        float wpSnow = 1.0 - wpIce;

        // Snow albedo carefully calibrated below HDR bloom threshold so sunlit snow stays crisp, NEVER milky
        float windDriftTex = wpNoise2D(vWorldPos.xz * vec2(0.18, 0.08)) * 0.5 +
                             wpNoise2D(vWorldPos.xz * vec2(0.65, 0.35)) * 0.5;
        vec3 freshSnow = mix(vec3(0.68, 0.75, 0.86), vec3(0.79, 0.84, 0.90), windDriftTex);

        // Ambient-shadowed track trench trough + crisp horizontal paddle rib bands + bright displaced snow berm
        float trenchShade = clamp(wpTrk.r * 0.92 + wpTrk.b * 0.34, 0.0, 1.0);
        vec3 troughCol = vec3(0.24, 0.39, 0.64);
        vec3 snowCol = mix(freshSnow, troughCol, trenchShade * 0.84);
        snowCol = mix(snowCol, vec3(0.86, 0.90, 0.95), wpTrk.g * 0.48);

        // Frozen alpine creek: glossy dark midnight blue-black ice with organic domain-warped parallax hairline fractures
        vec3 wpViewDirW = normalize(cameraPosition - vWorldPos);
        vec2 iceParallax1 = wpViewDirW.xz / max(0.35, abs(wpViewDirW.y)) * 0.18;
        vec2 iceParallax2 = wpViewDirW.xz / max(0.35, abs(wpViewDirW.y)) * 0.48;

        vec2 iceP = vWorldPos.xz * 0.32;
        vec2 crackWarp = vec2(
          wpNoise2D(iceP * 1.9 + vec2(2.3, 5.1)) - 0.5,
          wpNoise2D(iceP * 1.9 + vec2(8.7, 1.4)) - 0.5
        ) * 0.72 + vec2(
          wpNoise2D(iceP * 4.7) - 0.5,
          wpNoise2D(iceP * 4.7 + vec2(4.2, 7.9)) - 0.5
        ) * 0.24;

        float crackTop = 1.0 - smoothstep(0.004, 0.022, wpIceCrackEdge(iceP + crackWarp + iceParallax1));
        float crackDeep = 1.0 - smoothstep(0.008, 0.048, wpIceCrackEdge(iceP * 0.68 + crackWarp * 0.8 + iceParallax2 + vec2(3.7, -2.1)));
        float frostEdge = smoothstep(0.92, 0.18, vIceMask) * (0.45 + 0.55 * wpNoise2D(vWorldPos.xz * 0.95));

        vec3 glacialBase = mix(vec3(0.018, 0.055, 0.105), vec3(0.048, 0.125, 0.195), wpNoise2D(vWorldPos.xz * 0.18));
        glacialBase += vec3(0.11, 0.31, 0.42) * crackDeep * 0.52;
        glacialBase += vec3(0.62, 0.78, 0.90) * crackTop * 0.62;
        glacialBase = mix(glacialBase, vec3(0.66, 0.77, 0.88), clamp(frostEdge * 0.82 + wpTrk.a * 0.72, 0.0, 0.90));

        diffuseColor.rgb = mix(snowCol, glacialBase, wpIce);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float wpIceRough = smoothstep(0.04, 0.72, vIceMask);
        float wpSnowRough = mix(0.76, 0.52, wpSampleTrackFrag(vWorldPos.xz).r);
        roughnessFactor = mix(wpSnowRough, 0.075, wpIceRough);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        {
          // Micro-sastrugi wind-carved snow normals + crisp track-trench gradient normal
          float epsN = 0.26;
          float n0 = wpNoise2D(vWorldPos.xz * vec2(0.85, 0.42)) + 0.45 * wpNoise2D(vWorldPos.xz * 2.4);
          float nx = wpNoise2D((vWorldPos.xz + vec2(epsN, 0.0)) * vec2(0.85, 0.42)) + 0.45 * wpNoise2D((vWorldPos.xz + vec2(epsN, 0.0)) * 2.4);
          float nz = wpNoise2D((vWorldPos.xz + vec2(0.0, epsN)) * vec2(0.85, 0.42)) + 0.45 * wpNoise2D((vWorldPos.xz + vec2(0.0, epsN)) * 2.4);

          vec4 trkR = wpSampleTrackFrag(vWorldPos.xz + vec2(0.22, 0.0));
          vec4 trkL = wpSampleTrackFrag(vWorldPos.xz - vec2(0.22, 0.0));
          vec4 trkF = wpSampleTrackFrag(vWorldPos.xz + vec2(0.0, 0.22));
          vec4 trkB = wpSampleTrackFrag(vWorldPos.xz - vec2(0.0, 0.22));

          float hR = -trkR.r * 0.42 + trkR.g * 0.24 - trkR.b * 0.14;
          float hL = -trkL.r * 0.42 + trkL.g * 0.24 - trkL.b * 0.14;
          float hF = -trkF.r * 0.42 + trkF.g * 0.24 - trkF.b * 0.14;
          float hB = -trkB.r * 0.42 + trkB.g * 0.24 - trkB.b * 0.14;

          float snowMaskN = 1.0 - smoothstep(0.04, 0.72, vIceMask);
          vec3 worldBump = vec3(
            ((n0 - nx) * 0.18 + (hL - hR) * 1.45) * snowMaskN,
            0.0,
            ((n0 - nz) * 0.18 + (hB - hF) * 1.45) * snowMaskN
          );
          vec3 viewBump = (viewMatrix * vec4(worldBump, 0.0)).xyz;
          normal = normalize(normal + viewBump);
        }
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        {
          vec3 Vw = normalize(cameraPosition - vWorldPos);
          vec3 Nw = normalize(vWorldNormalOut);
          float iceM = smoothstep(0.04, 0.72, vIceMask);
          float snowM = 1.0 - iceM;

          // 1) Sparkling Snow Crystal Micro-Glints (sub-cell diamond pinpoints — zero grid squares!)
          float distCam = length(cameraPosition - vWorldPos);
          float glintFade = (1.0 - smoothstep(10.0, 52.0, distCam)) * snowM;
          if (glintFade > 0.01) {
            vec2 gScaled = vWorldPos.xz * 26.0;
            vec2 gCell = floor(gScaled);
            vec2 gFrac = fract(gScaled);
            vec2 rnd = wpHash22(gCell);
            float pin = smoothstep(0.28, 0.04, length(gFrac - (0.2 + rnd * 0.6)));
            if (pin > 0.01) {
              vec3 crystalN = normalize(Nw + vec3((rnd.x - 0.5) * 1.25, 0.0, (rnd.y - 0.5) * 1.25));

              // Sun micro-glint
              vec3 Hsun = normalize(normalize(uSunDir) + Vw);
              float sunGlint = pow(max(dot(crystalN, Hsun), 0.0), 72.0) * pin;
              sunGlint *= step(0.76, wpHash21(gCell + 11.7));

              // Headlight micro-glint
              vec3 toLight = uHeadlightPos - vWorldPos;
              float lDist = length(toLight);
              vec3 Lh = toLight / max(lDist, 0.001);
              float spot = smoothstep(0.76, 0.96, dot(-Lh, normalize(uHeadlightDir)));
              float atten = 1.0 / (1.0 + lDist * lDist * 0.0024);
              vec3 Hled = normalize(Lh + Vw);
              float ledGlint = pow(max(dot(crystalN, Hled), 0.0), 48.0) * pin * spot * atten * step(0.68, wpHash21(gCell + 29.3));

              totalEmissiveRadiance += uSunColor * sunGlint * 1.45 * glintFade;
              totalEmissiveRadiance += vec3(0.84, 0.94, 1.0) * ledGlint * 1.75 * uHeadlightStrength * glintFade;
            }
          }

          // 2) Dual LED Headlight Forward Snow Throw (illuminates powder & track grooves dramatically)
          {
            vec3 toHead = vWorldPos - uHeadlightPos;
            float hd = length(toHead);
            if (hd < 72.0) {
              vec3 hDir = toHead / max(hd, 0.001);
              float cosA = dot(hDir, normalize(uHeadlightDir));
              float cone = smoothstep(0.74, 0.955, cosA);
              float falloff = exp(-hd * 0.036) * smoothstep(72.0, 42.0, hd);
              float wrapNdl = max(0.25, dot(Nw, -hDir) * 0.5 + 0.5);
              vec4 trkH = wpSampleTrackFrag(vWorldPos.xz);
              float troughCatch = 1.0 + trkH.g * 0.25 - trkH.r * 0.22;
              totalEmissiveRadiance += vec3(0.56, 0.72, 0.92) * cone * falloff * wrapNdl * troughCatch * 0.42 * uHeadlightStrength;
            }
          }

          // 3) Schlick Fresnel Sky & Alpenglow Reflection on Frozen Creek Black-Blue Ice
          if (iceM > 0.01) {
            float ndv = clamp(dot(Nw, Vw), 0.0, 1.0);
            float fresnel = 0.04 + 0.96 * pow(1.0 - ndv, 4.2);
            vec3 reflDir = reflect(-Vw, Nw);
            float sunSpec = pow(max(dot(reflDir, normalize(uSunDir)), 0.0), 54.0);
            vec3 skyRefl = mix(vec3(0.18, 0.30, 0.48), uHorizonColor * 0.92, smoothstep(0.45, -0.05, reflDir.y));
            totalEmissiveRadiance += (skyRefl * fresnel * 0.72 + uSunColor * sunSpec * 0.85) * iceM;
          }
        }
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        {
          // Authentic cool alpine blue sky shadows across golden-lit powder
          float snowM = 1.0 - smoothstep(0.04, 0.72, vIceMask);
          float litLum = dot(reflectedLight.directDiffuse, vec3(0.3, 0.59, 0.11));
          float shadowMask = (1.0 - smoothstep(0.02, 0.26, litLum)) * snowM;
          reflectedLight.indirectDiffuse = mix(
            reflectedLight.indirectDiffuse,
            reflectedLight.indirectDiffuse * vec3(0.76, 0.90, 1.18) + vec3(0.02, 0.048, 0.095),
            shadowMask * 0.65
          );
        }
        `
      );
  };

  mat.customProgramCacheKey = () => 'whitepine-snow-terrain-v1';

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;

  return { mesh, uniforms, cellX: width / segX, cellZ: depth / segZ };
}

// -----------------------------------------------------------------------------
// Master Alpine Environment Manager (Sky, PMREM IBL, Mountains, Terrain, Shadows)
// -----------------------------------------------------------------------------

export class AlpineTerrainSystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;

    this.currentPresetIdx = 0;
    this.targetPresetIdx = 0;
    this.weatherLerp = 1.0;
    this.activeState = this._clonePreset(WEATHER_PRESETS[0]);

    // Track deformation DataTexture
    this.trackBuffer = new SnowTrackBuffer();

    // Fog
    this.fog = new THREE.FogExp2(
      this.activeState.fogColor.getHex(),
      this.activeState.fogDensity
    );
    scene.fog = this.fog;

    // Sky Dome
    this.sky = createAlpineSkyDome(this.activeState);
    scene.add(this.sky.mesh);

    // Distant Jagged Alpine Mountain Ring
    this.mountains = createAlpineMountainRing(this.activeState);
    scene.add(this.mountains.mesh);

    // Snow + Frozen Creek Deformable Terrain
    this.terrain = createSnowTerrainMesh(this.trackBuffer, this.activeState);
    scene.add(this.terrain.mesh);

    // Lighting: Crisp Sled-Tracking Alpenglow Directional Sun (2048^2 PCFSoftShadowMap) + Alpine Blue Sky Hemisphere
    this.sunLight = new THREE.DirectionalLight(
      this.activeState.sunColor.getHex(),
      this.activeState.sunIntensity
    );
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 230;
    const shadowBound = 68;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.00055;
    this.sunLight.shadow.normalBias = 0.04;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(
      this.activeState.hemiSky.getHex(),
      this.activeState.hemiGround.getHex(),
      this.activeState.hemiIntensity
    );
    scene.add(this.hemiLight);

    // Procedural PMREM Generator for dynamic alpine IBL
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileCubemapShader();
    this._envScene = new THREE.Scene();
    this._envSky = createAlpineSkyDome(this.activeState);
    this._envSky.mesh.scale.setScalar(0.1);
    this._envScene.add(this._envSky.mesh);
    this._cubeRT = new THREE.WebGLCubeRenderTarget(128, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this._cubeCam = new THREE.CubeCamera(0.5, 400, this._cubeRT);
    this._envScene.add(this._cubeCam);
    this._pmremRT = null;
    this._lastEnvWeather = -1;

    this.rebuildIBL();
  }

  _clonePreset(p) {
    return {
      id: p.id,
      label: p.label,
      sunDir: p.sunDir.clone(),
      sunColor: p.sunColor.clone(),
      sunIntensity: p.sunIntensity,
      hemiSky: p.hemiSky.clone(),
      hemiGround: p.hemiGround.clone(),
      hemiIntensity: p.hemiIntensity,
      fogColor: p.fogColor.clone(),
      fogDensity: p.fogDensity,
      skyZenith: p.skyZenith.clone(),
      skyMid: p.skyMid.clone(),
      skyHorizon: p.skyHorizon.clone(),
      sunGlowColor: p.sunGlowColor.clone(),
      cloudCover: p.cloudCover,
      snowIntensity: p.snowIntensity,
      windStrength: p.windStrength,
      headlightBeamAlpha: p.headlightBeamAlpha,
      exposure: p.exposure,
    };
  }

  setWeather(index, instant = false) {
    const clamped = ((index % WEATHER_PRESETS.length) + WEATHER_PRESETS.length) % WEATHER_PRESETS.length;
    this.targetPresetIdx = clamped;
    if (instant) {
      this.currentPresetIdx = clamped;
      this.activeState = this._clonePreset(WEATHER_PRESETS[clamped]);
      this.weatherLerp = 1.0;
      this._applyAtmosphereUniforms();
      this.rebuildIBL();
    } else {
      this.weatherLerp = 0.0;
      this._fromState = this._clonePreset(this.activeState);
    }
    return WEATHER_PRESETS[clamped];
  }

  rebuildIBL() {
    const u = this._envSky.uniforms;
    u.uSunDir.value.copy(this.activeState.sunDir);
    u.uZenithColor.value.copy(this.activeState.skyZenith);
    u.uMidColor.value.copy(this.activeState.skyMid);
    u.uHorizonColor.value.copy(this.activeState.skyHorizon);
    u.uSunGlowColor.value.copy(this.activeState.sunGlowColor);
    u.uCloudCover.value = this.activeState.cloudCover;

    const prevTarget = this.renderer.getRenderTarget();
    this._cubeCam.update(this.renderer, this._envScene);
    const nextPMREM = this.pmrem.fromCubemap(this._cubeRT.texture);
    this.renderer.setRenderTarget(prevTarget);

    if (this._pmremRT) this._pmremRT.dispose();
    this._pmremRT = nextPMREM;
    this.scene.environment = this._pmremRT.texture;
    this._lastEnvWeather = this.targetPresetIdx;
  }

  _applyAtmosphereUniforms() {
    const s = this.activeState;

    this.fog.color.copy(s.fogColor);
    this.fog.density = s.fogDensity;

    this.sunLight.color.copy(s.sunColor);
    this.sunLight.intensity = s.sunIntensity;

    this.hemiLight.color.copy(s.hemiSky);
    this.hemiLight.groundColor.copy(s.hemiGround);
    this.hemiLight.intensity = s.hemiIntensity;

    const su = this.sky.uniforms;
    su.uSunDir.value.copy(s.sunDir);
    su.uZenithColor.value.copy(s.skyZenith);
    su.uMidColor.value.copy(s.skyMid);
    su.uHorizonColor.value.copy(s.skyHorizon);
    su.uSunGlowColor.value.copy(s.sunGlowColor);
    su.uCloudCover.value = s.cloudCover;

    const mu = this.mountains.uniforms;
    mu.uSunDir.value.copy(s.sunDir);
    mu.uSunColor.value.copy(s.sunColor);
    mu.uFogColor.value.copy(s.fogColor);
    mu.uHorizonColor.value.copy(s.skyHorizon);
    mu.uFogAmount.value = Math.min(1.0, s.fogDensity * 52.0);

    const tu = this.terrain.uniforms;
    tu.uSunDir.value.copy(s.sunDir);
    tu.uSunColor.value.copy(s.sunColor);
    tu.uHorizonColor.value.copy(s.skyHorizon);
  }

  resetTracks(x, z) {
    this.trackBuffer.reset(x, z);
  }

  update(dt, elapsed, sledState, headlightPos, headlightDir) {
    // Smooth weather interpolation
    if (this.weatherLerp < 1.0 && this._fromState) {
      this.weatherLerp = Math.min(1.0, this.weatherLerp + dt * 0.55);
      const t = this.weatherLerp * this.weatherLerp * (3.0 - 2.0 * this.weatherLerp);
      const a = this._fromState;
      const b = WEATHER_PRESETS[this.targetPresetIdx];
      const s = this.activeState;

      s.id = b.id;
      s.label = b.label;
      s.sunDir.lerpVectors(a.sunDir, b.sunDir, t).normalize();
      s.sunColor.lerpColors(a.sunColor, b.sunColor, t);
      s.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
      s.hemiSky.lerpColors(a.hemiSky, b.hemiSky, t);
      s.hemiGround.lerpColors(a.hemiGround, b.hemiGround, t);
      s.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);
      s.fogColor.lerpColors(a.fogColor, b.fogColor, t);
      s.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);
      s.skyZenith.lerpColors(a.skyZenith, b.skyZenith, t);
      s.skyMid.lerpColors(a.skyMid, b.skyMid, t);
      s.skyHorizon.lerpColors(a.skyHorizon, b.skyHorizon, t);
      s.sunGlowColor.lerpColors(a.sunGlowColor, b.sunGlowColor, t);
      s.cloudCover = THREE.MathUtils.lerp(a.cloudCover, b.cloudCover, t);
      s.snowIntensity = THREE.MathUtils.lerp(a.snowIntensity, b.snowIntensity, t);
      s.windStrength = THREE.MathUtils.lerp(a.windStrength, b.windStrength, t);
      s.headlightBeamAlpha = THREE.MathUtils.lerp(a.headlightBeamAlpha, b.headlightBeamAlpha, t);
      s.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t);

      this._applyAtmosphereUniforms();

      if (this.weatherLerp >= 1.0) {
        this.currentPresetIdx = this.targetPresetIdx;
        if (this._lastEnvWeather !== this.targetPresetIdx) {
          this.rebuildIBL();
        }
      }
    }

    this.sky.uniforms.uTime.value = elapsed;
    this.terrain.uniforms.uTime.value = elapsed;

    // Stamp deformable snow tracks & update toroidal DataTexture
    this.trackBuffer.updateAndStamp(sledState, dt);

    // Snap terrain mesh cleanly to grid increments around sled (ahead bias along -Z)
    const snapX = Math.round(sledState.x / this.terrain.cellX) * this.terrain.cellX;
    const snapZ =
      Math.round((sledState.z - 52.0) / this.terrain.cellZ) * this.terrain.cellZ;
    this.terrain.mesh.position.set(snapX, 0, snapZ);
    this.terrain.uniforms.uGridOrigin.value.set(snapX, snapZ);

    // Update sled headlight projection uniforms on terrain
    this.terrain.uniforms.uHeadlightPos.value.copy(headlightPos);
    this.terrain.uniforms.uHeadlightDir.value.copy(headlightDir);
    this.terrain.uniforms.uHeadlightStrength.value =
      0.85 + this.activeState.headlightBeamAlpha * 0.65;

    // Follow sky dome & distant mountain peaks seamlessly with sled
    this.sky.mesh.position.set(sledState.x, sledState.y, sledState.z);
    this.mountains.mesh.position.set(
      sledState.x,
      sledState.y - 18.0,
      sledState.z - 40.0
    );

    // Sled-tracking shadow frustum (texel-snapped to eliminate shadow shimmer!)
    const sunDir = this.activeState.sunDir;
    const targetX = sledState.x;
    const targetY = sledState.y;
    const targetZ = sledState.z - 22.0;
    this.sunLight.target.position.set(targetX, targetY, targetZ);
    this.sunLight.position.set(
      targetX + sunDir.x * 110.0,
      targetY + sunDir.y * 110.0,
      targetZ + sunDir.z * 110.0
    );
    this.sunLight.target.updateMatrixWorld();
  }
}
