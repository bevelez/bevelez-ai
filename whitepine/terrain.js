import * as THREE from 'three';
import { makeSolidFallback } from './v2-assets.js';

// -----------------------------------------------------------------------------
// Shared Exact Alpine Valley Terrain Math (1:1 parity with GLSL vertex shader)
// -----------------------------------------------------------------------------

export const CREEK_SPACING = 215.0;
export const CREEK_OFFSET = -155.0;
export const MOGUL_SPACING = 68.0;

export const TRACK_TEX_SIZE = 512;
export const TRACK_WORLD_SPAN = 44.0; // 512 / 44 => ~0.086m/texel, razor-sharp twin skis + central paddle cleats!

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

  // Graceful snowbank ski-bowl walls + chunky wind-sculpted snowbank berms framing the groomed corridor (zero flat seams!)
  const edge = Math.max(0.0, absDx - halfW);
  const bankBase = Math.pow(edge, 1.24) * 0.145;
  const bankDrift =
    edge > 0.0
      ? Math.sin(x * 0.062 + z * 0.048) * Math.min(edge * 0.11, 2.2)
      : 0.0;

  const bermDelta = (absDx - (halfW + 0.55)) / 3.15;
  const bermEnv = Math.exp(-bermDelta * bermDelta);
  const bermChunk =
    0.66 +
    0.26 * Math.sin(z * 0.19 + (dx >= 0 ? 1.45 : -0.85)) * Math.cos(x * 0.23 - z * 0.11) +
    0.18 * Math.sin(z * 0.43 + x * 0.29);
  const snowBerm = bermEnv * Math.max(0.24, bermChunk) * 1.22 * (1.0 - creek.bankCarve * 0.92);

  // Natural alpine powder undulations & sastrugi rollers
  const rollers =
    (Math.sin(x * 0.095 + z * 0.075) * 0.36 +
      Math.cos(x * 0.16 - z * 0.12) * 0.22 +
      Math.sin(x * 0.27 + z * 0.23) * 0.10) *
    (1.0 - creek.bankCarve * 0.85);

  // Subtle concave bowl inside the main powder chute
  const bowl = Math.min(absDx / halfW, 1.0);
  const bowlLift = bowl * bowl * 0.68;

  const mogul = getMogulHeight(x, z, creek.bankCarve);

  const snowY = baseY + bankBase + bankDrift + snowBerm + rollers + bowlLift + mogul;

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
    sunDir: new THREE.Vector3(-0.36, 0.155, -0.920).normalize(),
    sunColor: new THREE.Color(0xffb26b),
    sunIntensity: 2.95,
    hemiSky: new THREE.Color(0x5e8ee0),
    hemiGround: new THREE.Color(0x1b3158),
    hemiIntensity: 0.58,
    fogColor: new THREE.Color(0x889ec4),
    fogDensity: 0.0037,
    skyZenith: new THREE.Color(0x0f2754),
    skyMid: new THREE.Color(0x40649d),
    skyHorizon: new THREE.Color(0xf4a472),
    sunGlowColor: new THREE.Color(0xffd08c),
    cloudCover: 0.22,
    snowIntensity: 0.44,
    windStrength: 0.42,
    headlightBeamAlpha: 0.56,
    exposure: 1.07,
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

  reset(x, z, heading = 0) {
    this.data.fill(0);
    this.center.set(x, z);
    const cellScale = this.size / this.worldSpan;
    this._lastCellX = Math.floor(x * cellScale);
    this._lastCellZ = Math.floor(z * cellScale);
    this._initialized = true;
    this._ribPhase = 0;
    // Pre-stamp 18m of curved carved approach tracks behind the sled so frame 1 already shows deep powder trenches!
    this._preStampApproach(x, z, heading);
    this.texture.needsUpdate = true;
  }

  _preStampApproach(x, z, heading) {
    const step = 0.24;
    const steps = 76;
    for (let i = steps; i >= 0; i--) {
      const dist = i * step;
      const sampleZ = z + Math.cos(heading) * dist;
      const sway = Math.sin(dist * 0.24) * 0.85 * Math.min(1.0, dist / 6.0);
      const sampleX = x + Math.sin(heading) * dist + Math.cos(heading) * sway;
      const fwdX = -Math.sin(heading);
      const fwdZ = -Math.cos(heading);
      const rightX = Math.cos(heading);
      const rightZ = -Math.sin(heading);
      this._ribPhase += step;
      const ribPulse = Math.pow(0.5 + 0.5 * Math.sin(this._ribPhase * 15.5), 1.5);

      const skiLat = 0.62;
      this._stampGroove(sampleX - rightX * skiLat, sampleZ - rightZ * skiLat, 0.20, 0.88, 0.72, 0.0, 0.0);
      this._stampGroove(sampleX + rightX * skiLat, sampleZ + rightZ * skiLat, 0.20, 0.88, 0.72, 0.0, 0.0);
      this._stampGroove(sampleX - fwdX * 0.75, sampleZ - fwdZ * 0.75, 0.34, 1.0, 0.90, ribPulse, 0.0);
    }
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

  _stampGroove(wx, wz, radius, depth, berm, rib, iceScratch) {
    const scale = this.size / this.worldSpan;
    const cx = wx * scale;
    const cz = wz * scale;
    const rTex = Math.ceil((radius * 1.92 + 0.22) * scale);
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
        if (normD > 1.88) continue;

        const idx = (tz * size + tx) * 4;

        // Sharp carved trench compression core — actively clears prior white berm inside trench!
        if (normD < 1.0) {
          const core = Math.pow(1.0 - normD * normD, 0.72);
          const dVal = Math.min(255, Math.round(core * depth * 255));
          if (dVal > data[idx]) data[idx] = dVal;

          // Carve down any pre-existing snow berm where ski or paddle track slices through
          const maxBermHere = Math.round((1.0 - core) * 70);
          if (data[idx + 1] > maxBermHere) data[idx + 1] = maxBermHere;

          if (rib > 0.0) {
            const rVal = Math.min(255, Math.round(core * rib * 255));
            if (rVal > data[idx + 2]) data[idx + 2] = rVal;
          }

          if (iceScratch > 0.0) {
            const aVal = Math.min(255, Math.round(core * iceScratch * 255));
            if (aVal > data[idx + 3]) data[idx + 3] = aVal;
          }
        }

        // Raised displaced powder berm strictly outside trench shoulder (never overwriting deeper grooves!)
        if (berm > 0.0 && normD > 0.92 && normD < 1.86 && data[idx] < 95) {
          const bDist = (normD - 1.34) / 0.50;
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

      // Sub-step along sled travel so high speed leaves razor-continuous trenches + distinct paddle cleats
      const distStep = Math.max(0.20, speed * dt);
      const subSteps = Math.min(10, Math.max(1, Math.ceil(distStep / 0.22)));

      const snowWeight = Math.max(0.0, 1.0 - iceFactor * 0.92);
      const iceWeight = iceFactor;
      const carveBoost = 1.0 + driftFactor * 0.42;

      for (let s = 0; s < subSteps; s++) {
        const backOff = (s / subSteps) * distStep;
        const bx = x - fwdX * backOff;
        const bz = z - fwdZ * backOff;

        this._ribPhase += distStep / subSteps;
        const ribPulse = Math.pow(0.5 + 0.5 * Math.sin(this._ribPhase * 15.5), 1.55);

        // Twin crisp narrow front ski grooves aligned directly under sculpted skis (cleanly outside central track!)
        const skiFwd = 1.14;
        const skiLat = 0.63;
        const lsx = bx + fwdX * skiFwd - rightX * skiLat;
        const lsz = bz + fwdZ * skiFwd - rightZ * skiLat;
        const rsx = bx + fwdX * skiFwd + rightX * skiLat;
        const rsz = bz + fwdZ * skiFwd + rightZ * skiLat;

        this._stampGroove(
          lsx,
          lsz,
          0.20,
          0.90 * snowWeight * carveBoost,
          0.74 * snowWeight * carveBoost,
          0.0,
          0.95 * iceWeight
        );
        this._stampGroove(
          rsx,
          rsz,
          0.20,
          0.90 * snowWeight * carveBoost,
          0.74 * snowWeight * carveBoost,
          0.0,
          0.95 * iceWeight
        );

        // Central deep-lug 2.75" mountain paddle-track trench (-0.82m aft)
        const tx = bx - fwdX * 0.82;
        const tz = bz - fwdZ * 0.82;
        this._stampGroove(
          tx,
          tz,
          0.35,
          1.0 * snowWeight * carveBoost,
          0.88 * snowWeight * carveBoost,
          ribPulse * snowWeight,
          0.70 * iceWeight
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
// Photorealistic Alpine Twilight Sky Dome (alpine_twilight_sky.webp) +
// Analytical Nishita Rayleigh+Mie Storm Blending & PMREM IBL Source
// -----------------------------------------------------------------------------

function createAlpineSkyDome(initialPreset, fallbackSkyTex) {
  const skyGeo = new THREE.SphereGeometry(1450, 48, 28);
  const skyUniforms = {
    uSkyTex: { value: fallbackSkyTex },
    uHasSkyTex: { value: 0.0 },
    uSkyExposure: { value: 1.06 },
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
      uniform sampler2D uSkyTex;
      uniform float uHasSkyTex;
      uniform float uSkyExposure;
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

      vec3 sampleTwilightPanorama(vec3 dir) {
        // Rotate azimuth gently so the golden-rose cloud heart aligns with our forward-left valley sun,
        // then map [-PI..+PI] -> [-0.5..+1.5] so MirroredRepeatWrapping is 100% C-continuous across +/-PI (zero seam!)
        float cosR = 0.94, sinR = 0.3412;
        float rx = dir.x * cosR + (-dir.z) * sinR;
        float rz = -dir.x * sinR + (-dir.z) * cosR;
        float az = atan(rx, rz);
        float el = asin(clamp(dir.y, -1.0, 1.0));
        float u = az / 3.14159265 + 0.5;
        float v = clamp(el / 0.86 + 0.04, 0.008, 0.992);
        vec3 texCol = texture2D(uSkyTex, vec2(u, v)).rgb;

        // Smooth zenith pole blend prevents any azimuth pinching straight overhead
        float zenithFade = smoothstep(0.68, 1.06, el);
        if (zenithFade > 0.001) {
          vec3 zenithCol = texture2D(uSkyTex, vec2(0.5, 0.985)).rgb;
          texCol = mix(texCol, zenithCol, zenithFade);
        }

        // Convert photographic rose-gold twilight cleanly into calibrated HDR for ACES & PMREM IBL
        texCol *= uSkyExposure;
        texCol += max(texCol - vec3(0.45), vec3(0.0)) * 0.42;

        if (dir.y < 0.0) {
          vec3 horiz = texture2D(uSkyTex, vec2(u, 0.02)).rgb * uSkyExposure;
          texCol = mix(horiz * 0.58, uZenithColor * 0.34, clamp(-dir.y * 4.2, 0.0, 1.0));
        }
        return texCol;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float y = clamp(dir.y, -0.15, 1.0);
        float h = clamp(dir.y, 0.0, 1.0);

        // Analytical Nishita-inspired Rayleigh gradient (used as fallback & storm overcast layer)
        vec3 procSky = mix(uZenithColor, uMidColor, smoothstep(0.55, 0.06, h));
        procSky = mix(procSky, uHorizonColor, pow(1.0 - h, 4.2));

        vec3 sunD = normalize(uSunDir);
        float cosTheta = max(dot(dir, sunD), 0.0);
        float g = 0.78;
        float miePhase = (1.0 - g * g) / pow(max(0.02, 1.0 + g * g - 2.0 * g * cosTheta), 1.5);
        float horizonBand = exp(-abs(dir.y - sunD.y) * 5.2);
        float cloudAtten = 1.0 - uCloudCover * 0.78;

        vec3 sky = procSky;
        if (uHasSkyTex > 0.5) {
          vec3 photoSky = sampleTwilightPanorama(dir);
          // Full photographic rose-gold & sapphire twilight in Alpenglow; smoothly veils into storm overcast in Squall/Whiteout
          float stormVeil = smoothstep(0.32, 0.95, uCloudCover);
          sky = mix(photoSky, mix(photoSky * 0.52, procSky, 0.72), stormVeil);
          // Delicate golden Mie solar aureole harmonizing with the photographed alpenglow clouds
          sky += uSunGlowColor * (miePhase * 0.026 + pow(cosTheta, 12.0) * 0.24) * cloudAtten * (0.6 + 0.4 * horizonBand);
        } else {
          vec3 mieGlow = uSunGlowColor * (miePhase * 0.055 + pow(cosTheta, 9.0) * 0.42) * cloudAtten * (0.65 + 0.55 * horizonBand);
          sky += mieGlow;
          float antiSun = max(dot(dir, normalize(vec3(-sunD.x, 0.1, -sunD.z))), 0.0);
          sky += vec3(0.42, 0.24, 0.34) * pow(antiSun, 2.4) * exp(-abs(h - 0.08) * 10.0) * (1.0 - uCloudCover * 0.85) * 0.45;
        }

        // Blazing low golden-hour ridge sun + subtle anisotropic apricot-gold solar corona!
        float sunDisc = smoothstep(0.9978, 0.9995, cosTheta) * cloudAtten * smoothstep(-0.02, 0.05, dir.y);
        float sunCorona = pow(cosTheta, 44.0) * 0.58 + pow(cosTheta, 160.0) * 0.95;
        // Subtle horizontal atmospheric sun-pillar & ridge glow ribbon
        vec3 sunRight = normalize(cross(vec3(0.0, 1.0, 0.0), sunD));
        vec3 sunUp = cross(sunD, sunRight);
        float sdx = dot(dir - sunD, sunRight);
        float sdy = dot(dir - sunD, sunUp);
        float anamorphicBar = exp(-abs(sdy) * 52.0) * exp(-abs(sdx) * 4.2) * smoothstep(0.65, 0.98, cosTheta);
        float starRays = exp(-abs(sdx + sdy * 1.45) * 42.0) * exp(-length(vec2(sdx, sdy)) * 7.5)
                       + exp(-abs(sdx - sdy * 1.45) * 42.0) * exp(-length(vec2(sdx, sdy)) * 7.5);
        sky += uSunGlowColor * (sunDisc * 2.25 + sunCorona * cloudAtten * 0.65);
        sky += mix(uSunGlowColor, vec3(1.0, 0.84, 0.62), 0.4) * (anamorphicBar * 0.55 + starRays * 0.28) * cloudAtten * smoothstep(-0.02, 0.06, dir.y);

        // Animated alpine storm clouds (subtle wisps in Alpenglow, dramatic surging deck in Squall/Whiteout)
        if (dir.y > 0.01) {
          vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.012, uTime * 0.008);
          float c1 = fbm(cloudUV);
          float c2 = fbm(cloudUV * 2.1 - vec2(uTime * 0.02, 0.0));
          float cloudDensity = smoothstep(0.68 - uCloudCover * 0.52, 0.94 - uCloudCover * 0.34, c1 * 0.72 + c2 * 0.28);
          float horizonFade = smoothstep(0.01, 0.22, dir.y);
          float cloudOpacity = uHasSkyTex > 0.5
            ? smoothstep(0.28, 0.88, uCloudCover) * 0.82
            : (0.45 + 0.5 * uCloudCover);

          vec3 cloudDark = mix(uZenithColor * 0.82, uMidColor * 0.95, 0.55);
          vec3 cloudLit = mix(uHorizonColor * 1.08, uSunGlowColor * 1.04, pow(cosTheta, 2.0));
          vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.2, 0.85, c2) * (1.0 - uCloudCover * 0.45));
          sky = mix(sky, cloudCol, cloudDensity * horizonFade * cloudOpacity);
        }

        if (y < 0.0 && uHasSkyTex <= 0.5) {
          sky = mix(sky, uMidColor * 0.48, smoothstep(0.0, -0.14, y));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.skipWireframe = true;
  return { mesh, uniforms: skyUniforms };
}

// -----------------------------------------------------------------------------
// Distant Towering Jagged Snow-Capped Alpine Mountain Ring
// -----------------------------------------------------------------------------

function createAlpineMountainRing(initialPreset) {
  const segs = 480;
  const rings = 24;
  const innerR = 410;
  const outerR = 1120;

  const positions = [];
  const uvs = [];
  const indices = [];

  function ridgeNoise(a, layer) {
    // Broad sweeping Teton / Dolomite alpine massifs (wide sculptural pyramidal shoulders — ZERO sawtooth teeth!)
    const r1 = 1.0 - Math.abs(Math.sin(a * 2.5 + layer * 1.7));
    const r2 = 1.0 - Math.abs(Math.sin(a * 5.0 - layer * 2.1 + 0.7));
    const r3 = 1.0 - Math.abs(Math.sin(a * 9.5 + layer * 1.1 + 1.4));
    const r4 = 1.0 - Math.abs(Math.sin(a * 19.0 - layer * 2.9 + 0.4));
    const r5 = 1.0 - Math.abs(Math.sin(a * 37.0 + layer * 4.3));
    return (
      Math.pow(r1, 1.35) * 0.46 +
      Math.pow(r2, 1.45) * 0.28 +
      Math.pow(r3, 1.55) * 0.14 +
      Math.pow(r4, 1.55) * 0.08 +
      Math.pow(r5, 1.50) * 0.04
    );
  }

  for (let r = 0; r <= rings; r++) {
    const rt = r / rings;
    const radius = innerR + (outerR - innerR) * rt;
    // Broad pyramidal foothills + majestic distant glacial massif (natural alpine aspect ratio!)
    const foothillEnv = Math.exp(-Math.pow((rt - 0.30) / 0.22, 2.0));
    const summitEnv = Math.exp(-Math.pow((rt - 0.68) / 0.26, 2.0));
    const edgeTaper = Math.sin(rt * Math.PI);

    for (let s = 0; s <= segs; s++) {
      const st = s / segs;
      const angle = st * Math.PI * 2.0;

      // Towering framed glacial massif down the forward (-Z) valley corridor
      const forwardBoost = 1.0 + 0.42 * Math.pow(Math.max(0.0, -Math.cos(angle)), 1.5);
      const warpA = angle + Math.sin(angle * 4.0 + rt * 3.0) * 0.035;
      const nFoot = ridgeNoise(warpA * 1.08 + 0.9, 1.2);
      const nPeak = ridgeNoise(warpA, 2.6);
      const nSub = ridgeNoise(warpA * 1.35 - rt * 1.6, 4.1);

      const footH = (nFoot * 0.78 + nSub * 0.22) * 124.0 * foothillEnv * forwardBoost;
      const peakH = (nPeak * 0.76 + nSub * 0.24) * 242.0 * summitEnv * forwardBoost;
      const h = Math.max(footH, peakH) * Math.pow(edgeTaper, 0.48) - 34.0;

      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      positions.push(x, h, z);
      uvs.push(st * 18.0, rt);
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
    uShadowColor: { value: new THREE.Color(0x233d68) },
    uFogAmount: { value: 0.36 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vLocalPos;
      varying float vDist;
      varying vec2 vMtnUv;
      void main() {
        vLocalPos = position;
        vMtnUv = uv;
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
      varying vec2 vMtnUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 19.19);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbmRock(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.08 + vec2(5.2, 1.3);
          a *= 0.5;
        }
        return v;
      }

      float ridgedRock(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        float w = 1.0;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
          n = n * n * w;
          w = clamp(n * 1.8, 0.18, 1.0);
          v += a * n;
          p = rot * p * 2.12 + vec2(3.9, 7.1);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 sunD = normalize(uSunDir);

        // 3-tap finite-difference ridged-FBM granite crag relief (sharp Teton / Matterhorn facets, zero smooth cones!)
        float az = atan(vLocalPos.z, vLocalPos.x);
        vec2 strataUv = vec2(az * 42.0, vLocalPos.y * 0.042);
        float epsA = 0.095;
        float epsY = 0.095;
        float hC = ridgedRock(strataUv) * 0.68 + fbmRock(strataUv * 2.6 + vec2(4.2, -1.8)) * 0.32;
        float hA = ridgedRock(strataUv + vec2(epsA, 0.0)) * 0.68 + fbmRock((strataUv + vec2(epsA, 0.0)) * 2.6 + vec2(4.2, -1.8)) * 0.32;
        float hY = ridgedRock(strataUv + vec2(0.0, epsY)) * 0.68 + fbmRock((strataUv + vec2(0.0, epsY)) * 2.6 + vec2(4.2, -1.8)) * 0.32;

        vec3 tangA = normalize(vec3(cos(az), 0.0, -sin(az)));
        vec3 bitangY = normalize(cross(N, tangA));
        vec3 rockN = normalize(N + tangA * ((hC - hA) * 5.8) + bitangY * ((hC - hY) * 4.4));

        float f1 = fbmRock(strataUv * 0.85);
        float f2 = ridgedRock(vec2(az * 78.0 + f1 * 2.4, vLocalPos.y * 0.085));

        // Bold slope-based dark craggy granite cliffs vs snow-dusted ledges & sunlit glacial arêtes!
        float slopeSteep = smoothstep(0.76, 0.26, rockN.y + (hC - 0.50) * 0.22);
        float strataShelf = smoothstep(0.54, 0.86, sin(vLocalPos.y * 0.24 + f1 * 3.8) * 0.5 + 0.5) * smoothstep(0.18, 0.58, rockN.y);
        float couloir = smoothstep(0.42, 0.78, f2) * smoothstep(0.12, 0.56, rockN.y);
        float upperSnow = smoothstep(42.0, 128.0, vLocalPos.y) * smoothstep(0.28, 0.72, f1);
        float ridgeCornice = smoothstep(0.52, 0.84, hC) * smoothstep(52.0, 136.0, vLocalPos.y);
        float snowWeight = clamp((1.0 - slopeSteep) * 0.82 + strataShelf * 0.36 + couloir * 0.34 + upperSnow * 0.30 + ridgeCornice * 0.28, 0.04, 0.96);

        // Deep craggy dark alpine granite rock faces (bold dark charcoal-indigo relief!) vs crisp winter snow ledges
        vec3 graniteDark = vec3(0.028, 0.042, 0.076);
        vec3 graniteMid  = vec3(0.105, 0.132, 0.184);
        vec3 graniteCrag = mix(graniteDark, graniteMid, smoothstep(0.18, 0.82, hC));
        // Subtle icy frost dusting in rock crevices
        graniteCrag = mix(graniteCrag, vec3(0.24, 0.31, 0.44), smoothstep(0.62, 0.92, f2) * 0.28);
        vec3 snowAlb = mix(vec3(0.74, 0.84, 0.96), vec3(0.99, 0.98, 1.00), smoothstep(0.22, 0.78, f1));
        vec3 albedo = mix(graniteCrag, snowAlb, snowWeight);

        float ndl = max(dot(rockN, sunD), 0.0);
        // Blazing apricot-gold ridge alpenglow on sunlit snow crests vs deep cool indigo-azure shadow troughs!
        float highPeak = smoothstep(10.0, 118.0, vLocalPos.y);
        vec3 alpenglowSun = mix(uSunColor, vec3(1.36, 0.86, 0.56), highPeak * 0.62);
        vec3 direct = alpenglowSun * (0.42 + 1.12 * highPeak) * ndl * 1.28;
        vec3 alpineBlueShadow = mix(uShadowColor, vec3(0.16, 0.30, 0.58), 0.56);
        vec3 ambient = mix(alpineBlueShadow * 0.38, alpineBlueShadow * 0.86, rockN.y * 0.5 + 0.5);

        vec3 col = albedo * (ambient + direct);

        // Layered soft golden-blue valley mist bands resting in the lower alpine canyons!
        float sunAzMatch = clamp(dot(normalize(vec3(vLocalPos.x, 0.0, vLocalPos.z)), normalize(vec3(sunD.x, 0.0, sunD.z))) * 0.5 + 0.5, 0.0, 1.0);
        float mistBandLow = smoothstep(42.0, -16.0, vLocalPos.y + (f1 - 0.5) * 18.0);
        float mistBandMid = exp(-pow((vLocalPos.y - 26.0 + (f1 - 0.5) * 14.0) / 17.0, 2.0)) * 0.55;
        float cloudWisp = smoothstep(0.26, 0.78, fbmRock(vec2(az * 16.0, vLocalPos.y * 0.028 + 2.7)));
        vec3 mistBlue = mix(uFogColor * 0.95, vec3(0.46, 0.64, 0.92), 0.50);
        vec3 mistGold = mix(uHorizonColor * 1.08, vec3(1.02, 0.78, 0.58), 0.48);
        vec3 mistCol = mix(mistBlue, mistGold, pow(sunAzMatch, 1.35) * (1.0 - uFogAmount * 0.45));

        // Bold craggy mountain contrast: keep jagged dark granite rock peaks razor-crisp above the lower golden-blue valley mist!
        float aerial = clamp((vDist - 420.0) / 1180.0, 0.0, 1.0);
        float peakClear = smoothstep(38.0, 132.0, vLocalPos.y);
        float mist = clamp(mix(0.10, 0.04, peakClear) + aerial * (0.24 + uFogAmount * 0.34) * (1.0 - peakClear * 0.38) + (mistBandLow * 0.56 + mistBandMid * 0.42) * (0.55 + 0.45 * cloudWisp), 0.0, 0.84);
        col = mix(col, mistCol, mist);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// -----------------------------------------------------------------------------
// Layered Soft Golden-Blue Alpine Valley Mist Bands (Lower Canyon Parallax Depth)
// -----------------------------------------------------------------------------

function createValleyMistBands(initialPreset) {
  const group = new THREE.Group();
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: initialPreset.sunDir.clone() },
    uSunColor: { value: initialPreset.sunColor.clone() },
    uHorizonColor: { value: initialPreset.skyHorizon.clone() },
    uFogColor: { value: initialPreset.fogColor.clone() },
    uMistOpacity: { value: 0.42 },
  };

  const makeBandMat = (seed, heightBias, opacityMul) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      fog: false,
      uniforms: {
        uTime: uniforms.uTime,
        uSunDir: uniforms.uSunDir,
        uSunColor: uniforms.uSunColor,
        uHorizonColor: uniforms.uHorizonColor,
        uFogColor: uniforms.uFogColor,
        uMistOpacity: uniforms.uMistOpacity,
        uSeed: { value: seed },
        uOpacityMul: { value: opacityMul },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vLocalDir;
        void main() {
          vUv = uv;
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uFogColor;
        uniform float uMistOpacity;
        uniform float uSeed;
        uniform float uOpacityMul;

        varying vec2 vUv;
        varying vec3 vLocalDir;

        float mHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 23.41);
          return fract(p.x * p.y);
        }
        float mNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mHash(i), mHash(i + vec2(1.0, 0.0)), u.x),
            mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float mFbm(vec2 p) {
          float v = 0.0;
          float a = 0.55;
          for (int i = 0; i < 3; i++) {
            v += a * mNoise(p);
            p = p * 2.06 + vec2(4.7, 2.3);
            a *= 0.48;
          }
          return v;
        }

        void main() {
          // Soft horizontal ribbon density undulating organically around the alpine valley
          float az = vUv.x * 6.2831853;
          vec2 nUv = vec2(sin(az) * 2.6 + cos(az) * 1.4 + uTime * 0.014 + uSeed, vUv.y * 2.4 + uSeed * 1.7);
          float wisp = mFbm(nUv);
          float wisp2 = mFbm(nUv * 2.1 - vec2(uTime * 0.022, 0.0));
          float cloud = smoothstep(0.24, 0.86, wisp * 0.65 + wisp2 * 0.35);

          // Ultra-soft top & bottom ribbon feathering so zero hard cylinder seams ever show
          float vProfile = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.24, vUv.y);
          float alpha = cloud * vProfile * uMistOpacity * uOpacityMul;
          if (alpha < 0.004) discard;

          // Golden apricot sun-side forward scatter vs cool misty indigo-azure valley shadow
          vec3 dirXZ = normalize(vec3(vLocalDir.x, 0.0, vLocalDir.z) + vec3(1e-4));
          vec3 sunXZ = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + vec3(1e-4));
          float sunSide = clamp(dot(dirXZ, sunXZ) * 0.5 + 0.5, 0.0, 1.0);
          vec3 coolMist = mix(uFogColor * 0.88, vec3(0.36, 0.54, 0.86), 0.52);
          vec3 warmMist = mix(uHorizonColor * 1.08, uSunColor * 1.12, 0.46);
          vec3 col = mix(coolMist, warmMist, pow(sunSide, 1.25));
          // Slightly warmer sunlit upper mist rim
          col = mix(col, warmMist * 1.08, vUv.y * 0.32 * sunSide);

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

  const tiers = [
    { r: 235, h: 46, y: -14, seed: 1.3, op: 0.55 },
    { r: 350, h: 68, y: -6,  seed: 5.7, op: 0.72 },
    { r: 470, h: 92, y: 12,  seed: 11.2, op: 0.65 },
  ];
  for (const t of tiers) {
    const cylGeo = new THREE.CylinderGeometry(t.r, t.r, t.h, 64, 1, true);
    const mesh = new THREE.Mesh(cylGeo, makeBandMat(t.seed, t.y, t.op));
    mesh.position.y = t.y;
    mesh.frustumCulled = false;
    mesh.renderOrder = -2;
    mesh.userData.skipWireframe = true;
    group.add(mesh);
  }
  return { group, uniforms };
}

// -----------------------------------------------------------------------------
// Rolling Deformable Snow & Frozen Creek Terrain Surface (MeshStandardMaterial + onBeforeCompile)
// -----------------------------------------------------------------------------

function createSnowTerrainMesh(trackBuffer, initialPreset, snowFallbacks) {
  const width = 224;
  const depth = 248;
  const segX = 128;
  const segZ = 140;

  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uGridOrigin: { value: new THREE.Vector2(0, 0) },
    uTrackTex: { value: trackBuffer.texture },
    uTrackCenter: { value: trackBuffer.center },
    uTrackSpan: { value: TRACK_WORLD_SPAN },
    uSnowAlbedoTex: { value: snowFallbacks.albedo },
    uSnowNormalTex: { value: snowFallbacks.normal },
    uSnowRoughTex: { value: snowFallbacks.rough },
    uHasSnowTex: { value: 0.0 },
    uSunDir: { value: initialPreset.sunDir.clone() },
    uSunColor: { value: initialPreset.sunColor.clone() },
    uHorizonColor: { value: initialPreset.skyHorizon.clone() },
    uHeadlightPos: { value: new THREE.Vector3(0, 2, 0) },
    uHeadlightDir: { value: new THREE.Vector3(0, -0.1, -1) },
    uHeadlightStrength: { value: 1.0 },
    uBrakeLightPos: { value: new THREE.Vector3(0, 1, 2) },
    uBrakeLightIntensity: { value: 0.0 },
    uSledPos: { value: new THREE.Vector3(0, 0, 0) },
    uSledFwd: { value: new THREE.Vector2(0, -1) },
    uSledRight: { value: new THREE.Vector2(1, 0) },
    uTime: { value: 0 },
  };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.64,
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
        varying float vTrailLat;
        varying float vTrailHalfW;
        varying vec2 vTrailRightXZ;

        float wpTrailCenterX(float z) {
          return sin(z * 0.0082) * 32.0 + sin(z * 0.0036 + 1.25) * 24.0 + cos(z * 0.0165 - 0.45) * 8.5;
        }

        float wpTrailSlopeX(float z) {
          return cos(z * 0.0082) * (32.0 * 0.0082) + cos(z * 0.0036 + 1.25) * (24.0 * 0.0036) - sin(z * 0.0165 - 0.45) * (8.5 * 0.0165);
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
          float dx = x - centerX;
          float absDx = abs(dx);
          float baseY = wpBaseSlopeY(z);
          creekOut = wpCreekInfo(x, z);
          float bankCarve = creekOut.y;

          float edge = max(0.0, absDx - halfW);
          float bankBase = edge > 0.0001 ? pow(edge, 1.24) * 0.145 : 0.0;
          float bankDrift = edge > 0.0 ? sin(x * 0.062 + z * 0.048) * min(edge * 0.11, 2.2) : 0.0;

          // Chunky displaced wind-sculpted snowbank berms lining both edges of the groomed run (1:1 parity with JS!)
          float bermDelta = (absDx - (halfW + 0.55)) / 3.15;
          float bermEnv = exp(-bermDelta * bermDelta);
          float bermPhase = dx >= 0.0 ? 1.45 : -0.85;
          float bermChunk = 0.66 + 0.26 * sin(z * 0.19 + bermPhase) * cos(x * 0.23 - z * 0.11)
                            + 0.18 * sin(z * 0.43 + x * 0.29);
          float snowBerm = bermEnv * max(0.24, bermChunk) * 1.22 * (1.0 - bankCarve * 0.92);

          float rollers = (sin(x * 0.095 + z * 0.075) * 0.36 +
                           cos(x * 0.16 - z * 0.12) * 0.22 +
                           sin(x * 0.27 + z * 0.23) * 0.10) * (1.0 - bankCarve * 0.85);

          float bowl = min(absDx / halfW, 1.0);
          float bowlLift = bowl * bowl * 0.68;
          float mogul = wpMogulHeight(x, z, bankCarve);

          float snowY = baseY + bankBase + bankDrift + snowBerm + rollers + bowlLift + mogul;
          float creekFade = 1.0 - smoothstep(halfW - 1.0, halfW + 9.0, absDx);
          creekOut.x *= creekFade;
          creekOut.y *= creekFade;
          return mix(snowY, creekOut.z, creekOut.y);
        }

        float wpFullHeight(float x, float z, out vec3 creekOut, out vec4 trkOut) {
          float h = wpSnowHeightRaw(x, z, creekOut);
          trkOut = wpSampleTrack(vec2(x, z));
          float snowWeight = 1.0 - creekOut.x;
          float bermPure = trkOut.g * (1.0 - smoothstep(0.06, 0.34, trkOut.r));
          float trenchDisp = (-trkOut.r * 0.44 + bermPure * 0.24 - trkOut.b * 0.09) * snowWeight;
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
        float wpCx = wpTrailCenterX(wpPosXZ.y);
        float wpHw = wpTrailHalfW(wpPosXZ.y);
        vTrailLat = wpPosXZ.x - wpCx;
        vTrailHalfW = wpHw;
        float wpSlp = wpTrailSlopeX(wpPosXZ.y);
        // Trail forward is downhill (-Z) with dx/dz = wpSlp -> tangent = (-wpSlp, -1), right = (1, -wpSlp)
        vTrailRightXZ = normalize(vec2(1.0, -wpSlp));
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
        uniform sampler2D uSnowAlbedoTex;
        uniform sampler2D uSnowNormalTex;
        uniform sampler2D uSnowRoughTex;
        uniform float uHasSnowTex;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uHeadlightPos;
        uniform vec3 uHeadlightDir;
        uniform float uHeadlightStrength;
        uniform vec3 uBrakeLightPos;
        uniform float uBrakeLightIntensity;
        uniform vec3 uSledPos;
        uniform vec2 uSledFwd;
        uniform vec2 uSledRight;
        uniform float uTime;

        varying vec3 vWorldPos;
        varying vec4 vTrackData;
        varying float vIceMask;
        varying float vBankCarve;
        varying vec3 vWorldNormalOut;
        varying float vTrailLat;
        varying float vTrailHalfW;
        varying vec2 vTrailRightXZ;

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

        // Wind-rippled alpine_snow_packed.webp PBR albedo blended at two non-repeating world scales
        vec2 wpSnowUv1 = vWorldPos.xz * 0.145;
        vec2 wpSnowUv2 = mat2(0.80, -0.60, 0.60, 0.80) * (vWorldPos.xz * 0.048);
        float windDriftTex = wpNoise2D(vWorldPos.xz * vec2(0.18, 0.08)) * 0.5 +
                             wpNoise2D(vWorldPos.xz * vec2(0.65, 0.35)) * 0.5;
        vec3 freshSnow = mix(vec3(0.68, 0.75, 0.86), vec3(0.79, 0.84, 0.90), windDriftTex);
        if (uHasSnowTex > 0.5) {
          vec3 sAlb1 = texture2D(uSnowAlbedoTex, wpSnowUv1).rgb;
          vec3 sAlb2 = texture2D(uSnowAlbedoTex, wpSnowUv2).rgb;
          vec3 pbrSnow = mix(sAlb1, sAlb2, 0.36);
          // Keep snow calibrated cleanly below bloom so wind-ripples & blue shadows stay sculptural!
          freshSnow = pbrSnow * mix(vec3(0.76, 0.81, 0.88), vec3(0.86, 0.89, 0.94), windDriftTex);
        }

        // Directional Groomed Snowcat Corduroy Striations along the Trail Corridor!
        // Glints warm golden crests in low ridge sunlight & cool indigo micro-grooves in oblique shadow!
        float absTrailLat = abs(vTrailLat);
        float wpDistCam = length(cameraPosition - vWorldPos);
        float cordDistFade = 1.0 - smoothstep(26.0, 96.0, wpDistCam);
        float wpCorduroyMask = (1.0 - smoothstep(vTrailHalfW * 0.68, vTrailHalfW * 0.94, absTrailLat))
          * wpSnow * (1.0 - smoothstep(0.05, 0.34, wpTrk.r)) * cordDistFade;
        float cordPhase = vTrailLat * 24.0 + sin(vWorldPos.z * 0.045) * 0.85;
        float cordRidge = 0.5 + 0.5 * sin(cordPhase);
        float cordFine = 0.5 + 0.5 * sin(cordPhase * 2.0 + 0.6);
        float groomerSeam = smoothstep(0.06, 0.0, abs(fract(vTrailLat / 4.4) - 0.5));
        // Subtle cool-indigo groove darkening vs crisp sunlit crest lift on corduroy striations
        vec3 cordCrest = freshSnow * vec3(1.07, 1.03, 0.99);
        vec3 cordGroove = freshSnow * vec3(0.76, 0.83, 0.98);
        freshSnow = mix(freshSnow, mix(cordGroove, cordCrest, cordRidge * 0.72 + cordFine * 0.28), wpCorduroyMask * 0.52);
        freshSnow = mix(freshSnow, freshSnow * vec3(0.84, 0.88, 0.96), groomerSeam * wpCorduroyMask * 0.28);

        // Sculpted Chunky Snowbank Berm Shoulder Accent + Grounded Treeline Understory Shadow AO
        float bermBand = exp(-pow((absTrailLat - (vTrailHalfW + 0.55)) / 3.4, 2.0)) * wpSnow;
        float bermCrust = wpNoise2D(vWorldPos.xz * 1.35) * 0.6 + wpNoise2D(vWorldPos.xz * 4.2) * 0.4;
        freshSnow = mix(freshSnow, freshSnow * mix(vec3(0.86, 0.91, 1.02), vec3(1.06, 1.02, 0.98), bermCrust), bermBand * 0.42);
        float forestCanopyAO = smoothstep(vTrailHalfW + 1.2, vTrailHalfW + 12.0, absTrailLat) * wpSnow;
        float canopyDapple = 0.62 + 0.38 * wpNoise2D(vWorldPos.xz * 0.22);
        freshSnow *= mix(vec3(1.0), vec3(0.62, 0.74, 0.96) * canopyDapple, forestCanopyAO * 0.52);

        // Crisp carved dual ski ruts + deep shadowed paddle-track trench + sunlit outer snow berms (ZERO white wash over trough!)
        float bermMask = wpTrk.g * (1.0 - smoothstep(0.06, 0.30, wpTrk.r));
        float trenchDepth = smoothstep(0.06, 0.72, wpTrk.r);
        float cleatRib = wpTrk.b * smoothstep(0.18, 0.65, wpTrk.r);
        vec3 troughCol = vec3(0.085, 0.185, 0.42);
        vec3 cleatShadowCol = vec3(0.05, 0.12, 0.30);
        vec3 snowCol = mix(freshSnow, troughCol, trenchDepth * 0.86);
        snowCol = mix(snowCol, cleatShadowCol, cleatRib * 0.52);
        // Sunlit raised outer powder berms strictly flanking the grooves
        snowCol = mix(snowCol, vec3(0.95, 0.94, 0.96), bermMask * 0.58);

        // Tight twin-ski + rear-track sapphire contact AO shadow directly under the snowmobile (grounds skis cleanly!)
        vec2 relSled = vWorldPos.xz - uSledPos.xz;
        float locF = dot(relSled, uSledFwd);
        float locR = dot(relSled, uSledRight);
        float sledAirFade = 1.0 - smoothstep(0.15, 1.35, max(0.0, uSledPos.y - vWorldPos.y));
        float chassisEll = length(vec2(locR / 0.82, (locF + 0.12) / 1.55));
        float skiSide = abs(locR) - 0.54;
        float skiFront = locF - 1.04;
        float skiEll = (skiSide * skiSide) / 0.065 + (skiFront * skiFront) / 0.42;
        float trackEll = (locR * locR) / 0.18 + ((locF + 0.85) * (locF + 0.85)) / 0.58;
        float sledAO = (0.48 * exp(-chassisEll * chassisEll * 1.8) + 0.62 * exp(-min(skiEll, trackEll) * 2.2)) * sledAirFade;
        snowCol = mix(snowCol, vec3(0.09, 0.18, 0.38), clamp(sledAO, 0.0, 0.78));

        // Frozen alpine creek: glossy dark midnight blue-black ice with organic domain-warped parallax hairline fractures
        // Strictly gated on wpIce > 0.005 so pure snow pixels skip 2x 3x3 Voronoi fracture loops (massive 60 FPS win!)
        if (wpIce > 0.005) {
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
        } else {
          diffuseColor.rgb = snowCol;
        }
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float wpIceRough = smoothstep(0.04, 0.72, vIceMask);
        float wpPackedR = 0.72;
        if (uHasSnowTex > 0.5) {
          float r1 = texture2D(uSnowRoughTex, vWorldPos.xz * 0.145).r;
          float r2 = texture2D(uSnowRoughTex, mat2(0.80, -0.60, 0.60, 0.80) * (vWorldPos.xz * 0.048)).r;
          wpPackedR = mix(0.40, 0.84, mix(r1, r2, 0.35));
        }
        float wpSnowRough = mix(wpPackedR, 0.48, wpSampleTrackFrag(vWorldPos.xz).r);
        // Groomed corduroy crests are slightly glazed/sheeny (0.44), troughs stay frosty matte (0.78)
        float wpCordR = (1.0 - smoothstep(vTrailHalfW * 0.68, vTrailHalfW * 0.94, abs(vTrailLat))) * (1.0 - wpIceRough);
        float wpCordWaveR = 0.5 + 0.5 * sin(vTrailLat * 24.0 + sin(vWorldPos.z * 0.045) * 0.85);
        wpSnowRough = mix(wpSnowRough, mix(0.76, 0.42, wpCordWaveR), wpCordR * 0.48);
        roughnessFactor = mix(wpSnowRough, 0.070, wpIceRough);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        {
          // Wind-rippled alpine_snow_packed-n.webp micro-normals + razor-crisp carved snowmobile trench & paddle cleat normals!
          float trkStep = 0.11;
          vec4 trkR = wpSampleTrackFrag(vWorldPos.xz + vec2(trkStep, 0.0));
          vec4 trkL = wpSampleTrackFrag(vWorldPos.xz - vec2(trkStep, 0.0));
          vec4 trkF = wpSampleTrackFrag(vWorldPos.xz + vec2(0.0, trkStep));
          vec4 trkB = wpSampleTrackFrag(vWorldPos.xz - vec2(0.0, trkStep));

          float hR = -trkR.r * 0.52 + trkR.g * (1.0 - trkR.r) * 0.30 - trkR.b * 0.24;
          float hL = -trkL.r * 0.52 + trkL.g * (1.0 - trkL.r) * 0.30 - trkL.b * 0.24;
          float hF = -trkF.r * 0.52 + trkF.g * (1.0 - trkF.r) * 0.30 - trkF.b * 0.24;
          float hB = -trkB.r * 0.52 + trkB.g * (1.0 - trkB.r) * 0.30 - trkB.b * 0.24;

          float snowMaskN = 1.0 - smoothstep(0.04, 0.72, vIceMask);
          vec3 pbrBumpW = vec3(0.0);
          if (uHasSnowTex > 0.5) {
            vec2 sUv1 = vWorldPos.xz * 0.145;
            vec2 sUv2 = mat2(0.80, -0.60, 0.60, 0.80) * (vWorldPos.xz * 0.048);
            vec3 n1 = texture2D(uSnowNormalTex, sUv1).xyz * 2.0 - 1.0;
            vec3 n2 = texture2D(uSnowNormalTex, sUv2).xyz * 2.0 - 1.0;
            // Rotate secondary macro normal back to world XZ
            vec2 n2Rot = vec2(n2.x * 0.80 + n2.y * 0.60, -n2.x * 0.60 + n2.y * 0.80);
            vec2 rippleXY = n1.xy * 0.68 + n2Rot * 0.34;
            vec3 Nw = normalize(vWorldNormalOut);
            vec3 Tw = normalize(cross(vec3(0.0, 0.0, 1.0), Nw));
            vec3 Bw = normalize(cross(Nw, Tw));
            pbrBumpW = (Tw * rippleXY.x + Bw * (-rippleXY.y)) * 0.72;
          } else {
            float epsN = 0.26;
            float n0 = wpNoise2D(vWorldPos.xz * vec2(0.85, 0.42)) + 0.45 * wpNoise2D(vWorldPos.xz * 2.4);
            float nx = wpNoise2D((vWorldPos.xz + vec2(epsN, 0.0)) * vec2(0.85, 0.42)) + 0.45 * wpNoise2D((vWorldPos.xz + vec2(epsN, 0.0)) * 2.4);
            float nz = wpNoise2D((vWorldPos.xz + vec2(0.0, epsN)) * vec2(0.85, 0.42)) + 0.45 * wpNoise2D((vWorldPos.xz + vec2(0.0, epsN)) * 2.4);
            pbrBumpW = vec3((n0 - nx) * 0.18, 0.0, (n0 - nz) * 0.18);
          }

          // Directional groomed corduroy micro-normal striations perpendicular to the trail tangent!
          float cordDistN = 1.0 - smoothstep(22.0, 88.0, length(cameraPosition - vWorldPos));
          float cordMaskN = (1.0 - smoothstep(vTrailHalfW * 0.68, vTrailHalfW * 0.94, abs(vTrailLat)))
            * snowMaskN * (1.0 - smoothstep(0.05, 0.34, wpSampleTrackFrag(vWorldPos.xz).r)) * cordDistN;
          float cordArgN = vTrailLat * 24.0 + sin(vWorldPos.z * 0.045) * 0.85;
          float cordSlopeN = cos(cordArgN) * 0.52 + cos(cordArgN * 2.0 + 0.6) * 0.24;
          vec3 corduroyBumpW = vec3(vTrailRightXZ.x, 0.0, vTrailRightXZ.y) * (cordSlopeN * 0.62 * cordMaskN);

          vec3 worldBump = (pbrBumpW + corduroyBumpW + vec3((hL - hR) * 4.25, 0.0, (hB - hF) * 4.25)) * snowMaskN;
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

          // 1) Crisp Alpine Snow Micro-Sparkle Diamond Specular Glints (dual-layer pinpoint crystals!)
          float distCam = length(cameraPosition - vWorldPos);
          float glintFade = (1.0 - smoothstep(8.0, 56.0, distCam)) * snowM;
          if (glintFade > 0.01) {
            vec3 sunD = normalize(uSunDir);
            vec3 Hsun = normalize(sunD + Vw);
            vec3 toLight = uHeadlightPos - vWorldPos;
            float lDist = length(toLight);
            vec3 Lh = toLight / max(lDist, 0.001);
            float spot = smoothstep(0.75, 0.96, dot(-Lh, normalize(uHeadlightDir)));
            float atten = 1.0 / (1.0 + lDist * lDist * 0.0022);
            vec3 Hled = normalize(Lh + Vw);

            // Fine foreground crystal sparkle (glittering alpenglow diamonds & LED snow facets!)
            vec2 gScaled = vWorldPos.xz * 30.0;
            vec2 gCell = floor(gScaled);
            vec2 gFrac = fract(gScaled);
            vec2 rnd = wpHash22(gCell);
            float pin = smoothstep(0.28, 0.035, length(gFrac - (0.2 + rnd * 0.6)));
            if (pin > 0.01) {
              vec3 crystalN = normalize(Nw + vec3((rnd.x - 0.5) * 1.45, 0.0, (rnd.y - 0.5) * 1.45));
              float sunGlint = pow(max(dot(crystalN, Hsun), 0.0), 56.0) * pin * step(0.62, wpHash21(gCell + 11.7));
              float ledGlint = pow(max(dot(crystalN, Hled), 0.0), 42.0) * pin * spot * atten * step(0.56, wpHash21(gCell + 29.3));
              totalEmissiveRadiance += mix(uSunColor, vec3(1.0, 0.97, 0.94), 0.48) * sunGlint * 2.45 * glintFade;
              totalEmissiveRadiance += vec3(1.0, 0.92, 0.76) * ledGlint * 2.35 * uHeadlightStrength * glintFade;
            }

            // Mid-field frost facet twinkle
            vec2 gScaled2 = vWorldPos.xz * 15.5 + vec2(4.7, 9.2);
            vec2 gCell2 = floor(gScaled2);
            vec2 gFrac2 = fract(gScaled2);
            vec2 rnd2 = wpHash22(gCell2 + 73.1);
            float pin2 = smoothstep(0.24, 0.03, length(gFrac2 - (0.22 + rnd2 * 0.56)));
            if (pin2 > 0.01) {
              vec3 crystalN2 = normalize(Nw + vec3((rnd2.x - 0.5) * 1.25, 0.0, (rnd2.y - 0.5) * 1.25));
              float sunGlint2 = pow(max(dot(crystalN2, Hsun), 0.0), 72.0) * pin2 * step(0.72, wpHash21(gCell2 + 41.3));
              totalEmissiveRadiance += vec3(1.0, 0.95, 0.90) * sunGlint2 * 1.85 * glintFade;
            }
          }

          // 1b) Directional Golden-Hour Groomed Corduroy Crest Specular Glint + Warm Ridge Rim!
          {
            float cordGMask = (1.0 - smoothstep(vTrailHalfW * 0.68, vTrailHalfW * 0.94, abs(vTrailLat)))
              * snowM * (1.0 - smoothstep(18.0, 92.0, distCam));
            if (cordGMask > 0.01) {
              vec3 sunD2 = normalize(uSunDir);
              vec3 Hsun2 = normalize(sunD2 + Vw);
              float cArg = vTrailLat * 24.0 + sin(vWorldPos.z * 0.045) * 0.85;
              float cSlope = cos(cArg) * 0.55;
              vec3 cordNW = normalize(Nw + vec3(vTrailRightXZ.x, 0.0, vTrailRightXZ.y) * (cSlope * 0.58));
              float cordSpec = pow(max(dot(cordNW, Hsun2), 0.0), 32.0);
              float cordCrestMask = smoothstep(0.15, 0.92, 0.5 + 0.5 * sin(cArg));
              totalEmissiveRadiance += mix(uSunColor, vec3(1.0, 0.86, 0.64), 0.45) * cordSpec * cordCrestMask * cordGMask * 0.42;
            }
          }

          // 2) Warm LED Headlight Forward Snow Throw (illuminates wind-rippled powder & carved grooves!)
          {
            vec3 toHead = vWorldPos - uHeadlightPos;
            float hd = length(toHead);
            if (hd < 74.0) {
              vec3 hDir = toHead / max(hd, 0.001);
              float cosA = dot(hDir, normalize(uHeadlightDir));
              float cone = smoothstep(0.74, 0.955, cosA);
              float falloff = exp(-hd * 0.034) * smoothstep(74.0, 42.0, hd);
              float wrapNdl = max(0.25, dot(Nw, -hDir) * 0.5 + 0.5);
              vec4 trkH = wpSampleTrackFrag(vWorldPos.xz);
              float troughCatch = 1.0 + trkH.g * 0.28 - trkH.r * 0.22;
              totalEmissiveRadiance += vec3(0.96, 0.80, 0.56) * cone * falloff * wrapNdl * troughCatch * 0.52 * uHeadlightStrength;
            }
          }

          // 2b) Dynamic Crimson Brake-Tail Bounce Glow on Snow Trenches Behind the Snowmobile!
          if (uBrakeLightIntensity > 0.01) {
            vec3 toBrake = vWorldPos - uBrakeLightPos;
            float bd = length(toBrake);
            float maxR = mix(7.2, 12.8, clamp(uBrakeLightIntensity, 0.0, 1.0));
            if (bd < maxR) {
              float bFalloff = exp(-bd * 0.46) * smoothstep(maxR, 2.6, bd);
              vec4 trkB = wpSampleTrackFrag(vWorldPos.xz);
              float bermCatch = 0.65 + trkB.g * 0.52 + trkB.r * 0.24;
              totalEmissiveRadiance += vec3(1.15, 0.09, 0.07) * bFalloff * bermCatch * uBrakeLightIntensity * 0.38;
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
          // Bold chiaroscuro dual-temperature contrast: deep cool indigo-azure alpine shadow troughs vs warm apricot-gold sunlit snow crests!
          float snowM = 1.0 - smoothstep(0.04, 0.72, vIceMask);
          float litLum = dot(reflectedLight.directDiffuse, vec3(0.3, 0.59, 0.11));
          float shadowMask = (1.0 - smoothstep(0.02, 0.30, litLum)) * snowM;
          reflectedLight.indirectDiffuse = mix(
            reflectedLight.indirectDiffuse,
            reflectedLight.indirectDiffuse * vec3(0.64, 0.82, 1.24) + vec3(0.018, 0.048, 0.115),
            shadowMask * 0.78
          );
          // Warm apricot-gold rim catch on sunlit snow peaks & corduroy lips
          float litMask = smoothstep(0.18, 0.62, litLum) * snowM;
          reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(1.08, 0.99, 0.90), litMask * 0.55);
        }
        `
      );
  };

  mat.customProgramCacheKey = () => 'whitepine-snow-terrain-v2';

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
  constructor(scene, renderer, assets = null) {
    this.scene = scene;
    this.renderer = renderer;

    this.currentPresetIdx = 0;
    this.targetPresetIdx = 0;
    this.weatherLerp = 1.0;
    this.activeState = this._clonePreset(WEATHER_PRESETS[0]);

    // Track deformation DataTexture
    this.trackBuffer = new SnowTrackBuffer();

    // 1x1 WebGL2-safe placeholders replaced cleanly once WebP textures finish decoding
    const skyPlaceholder = makeSolidFallback([86, 112, 152, 255], true);
    const snowFallbacks = {
      albedo: makeSolidFallback([224, 232, 242, 255], true),
      normal: makeSolidFallback([128, 128, 255, 255], false),
      rough: makeSolidFallback([186, 186, 186, 255], false),
    };

    // Fog
    this.fog = new THREE.FogExp2(
      this.activeState.fogColor.getHex(),
      this.activeState.fogDensity
    );
    scene.fog = this.fog;

    // Sky Dome (Photorealistic alpine_twilight_sky.webp + weather blending)
    this.sky = createAlpineSkyDome(this.activeState, skyPlaceholder);
    scene.add(this.sky.mesh);

    // Distant Jagged Alpine Mountain Ring + Layered Soft Golden-Blue Valley Mist Bands
    this.mountains = createAlpineMountainRing(this.activeState);
    scene.add(this.mountains.mesh);

    this.valleyMist = createValleyMistBands(this.activeState);
    scene.add(this.valleyMist.group);

    // Snow + Frozen Creek Deformable Terrain (alpine_snow_packed.webp + -n + -r)
    this.terrain = createSnowTerrainMesh(this.trackBuffer, this.activeState, snowFallbacks);
    scene.add(this.terrain.mesh);

    // Lighting: Crisp Sled-Tracking Alpenglow Directional Sun (1024^2 Balanced / 2048^2 Ultra PCFSoftShadowMap) + Alpine Blue Sky Hemisphere
    this.sunLight = new THREE.DirectionalLight(
      this.activeState.sunColor.getHex(),
      this.activeState.sunIntensity
    );
    const shadowRes = 1024;
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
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

    // Procedural PMREM Generator driven by the real alpine_twilight_sky.webp Sky Dome!
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileCubemapShader();
    this._envScene = new THREE.Scene();
    this._envSky = createAlpineSkyDome(this.activeState, skyPlaceholder);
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

    // Bind WebP alpine snow maps & photoreal twilight sky + refresh PMREM IBL once decoded!
    if (assets?.textures?.snowTerrain?.ready) {
      assets.textures.snowTerrain.ready.then(([alb, nrm, rgh]) => {
        if (!alb || !nrm || !rgh) return;
        const tu = this.terrain.uniforms;
        tu.uSnowAlbedoTex.value = alb;
        tu.uSnowNormalTex.value = nrm;
        tu.uSnowRoughTex.value = rgh;
        tu.uHasSnowTex.value = 1.0;
      });
    }
    if (assets?.textures?.sky?.ready) {
      assets.textures.sky.ready.then((skyTex) => {
        if (!skyTex) return;
        this.sky.uniforms.uSkyTex.value = skyTex;
        this.sky.uniforms.uHasSkyTex.value = 1.0;
        this._envSky.uniforms.uSkyTex.value = skyTex;
        this._envSky.uniforms.uHasSkyTex.value = 1.0;
        this.rebuildIBL();
      });
    }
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

    if (this.valleyMist) {
      const vm = this.valleyMist.uniforms;
      vm.uSunDir.value.copy(s.sunDir);
      vm.uSunColor.value.copy(s.sunColor);
      vm.uHorizonColor.value.copy(s.skyHorizon);
      vm.uFogColor.value.copy(s.fogColor);
      vm.uMistOpacity.value = THREE.MathUtils.lerp(0.46, 0.18, s.cloudCover);
    }

    const tu = this.terrain.uniforms;
    tu.uSunDir.value.copy(s.sunDir);
    tu.uSunColor.value.copy(s.sunColor);
    tu.uHorizonColor.value.copy(s.skyHorizon);
  }

  setQualityTier(tier) {
    const res = tier === 'ultra' ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== res) {
      this.sunLight.shadow.mapSize.set(res, res);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  resetTracks(x, z, heading = 0) {
    this.trackBuffer.reset(x, z, heading);
  }

  update(dt, elapsed, sledState, headlightPos, headlightDir, brakePos = null, brakeIntensity = 0) {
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
    if (this.valleyMist) {
      this.valleyMist.uniforms.uTime.value = elapsed;
    }

    // Stamp deformable snow tracks & update toroidal DataTexture
    this.trackBuffer.updateAndStamp(sledState, dt);

    // Snap terrain mesh cleanly to grid increments around sled (ahead bias along -Z)
    const snapX = Math.round(sledState.x / this.terrain.cellX) * this.terrain.cellX;
    const snapZ =
      Math.round((sledState.z - 52.0) / this.terrain.cellZ) * this.terrain.cellZ;
    this.terrain.mesh.position.set(snapX, 0, snapZ);
    this.terrain.uniforms.uGridOrigin.value.set(snapX, snapZ);

    // Update sled headlight projection & contact AO uniforms on terrain
    this.terrain.uniforms.uHeadlightPos.value.copy(headlightPos);
    this.terrain.uniforms.uHeadlightDir.value.copy(headlightDir);
    this.terrain.uniforms.uHeadlightStrength.value =
      0.85 + this.activeState.headlightBeamAlpha * 0.65;
    if (brakePos) {
      this.terrain.uniforms.uBrakeLightPos.value.copy(brakePos);
    }
    this.terrain.uniforms.uBrakeLightIntensity.value = brakeIntensity;
    this.terrain.uniforms.uSledPos.value.set(sledState.x, sledState.y, sledState.z);
    this.terrain.uniforms.uSledFwd.value.set(-Math.sin(sledState.heading), -Math.cos(sledState.heading));
    this.terrain.uniforms.uSledRight.value.set(Math.cos(sledState.heading), -Math.sin(sledState.heading));

    // Follow sky dome & distant mountain peaks seamlessly with sled
    this.sky.mesh.position.set(sledState.x, sledState.y, sledState.z);
    this.mountains.mesh.position.set(
      sledState.x,
      sledState.y - 18.0,
      sledState.z - 40.0
    );
    if (this.valleyMist) {
      this.valleyMist.group.position.set(
        sledState.x,
        sledState.y - 14.0,
        sledState.z - 40.0
      );
    }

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
