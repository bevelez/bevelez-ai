// Tape No. 08: Aether Broadside (1889) — Zero-Blender Hyper-Real Storm Atmosphere,
// Volumetric 64³ Worley-Perlin Cloud-Sea, Analytical Nishita Sky, Dynamic Lightning-Coupled
// PMREM IBL, Procedural PBR Ship Materials (onBeforeCompile), Volumetric Broadside Smoke
// & Action-Cam Rain Optics Post-FX Pass.

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function makeRng(seed = 18890404) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ============================================================================
// 1. STARTUP-BAKED 64³ TILEABLE WORLEY-PERLIN Data3DTexture (< 25ms CPU)
// ============================================================================

function buildTileablePerlinGrid(cells, seed) {
  const rng = makeRng(seed);
  const total = cells * cells * cells;
  const g = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    g[i] = rng();
  }
  return g;
}

function buildWorleyPoints(cells, seed) {
  const rng = makeRng(seed);
  const count = cells * cells * cells;
  const pts = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pts[i * 3] = 0.08 + rng() * 0.84;
    pts[i * 3 + 1] = 0.08 + rng() * 0.84;
    pts[i * 3 + 2] = 0.08 + rng() * 0.84;
  }
  return pts;
}

function bakeWorleyField3D(res, cells, seed) {
  const pts = buildWorleyPoints(cells, seed);
  const out = new Float32Array(res * res * res);
  const inv = 1.0 / res;
  const mask = cells - 1;
  const c2 = cells * cells;

  let ptr = 0;
  for (let z = 0; z < res; z++) {
    const fz = z * inv * cells;
    const cz = fz | 0;
    const lz = fz - cz;
    for (let y = 0; y < res; y++) {
      const fy = y * inv * cells;
      const cy = fy | 0;
      const ly = fy - cy;
      for (let x = 0; x < res; x++) {
        const fx = x * inv * cells;
        const cx = fx | 0;
        const lx = fx - cx;
        let minD2 = 9.0;

        for (let dz = -1; dz <= 1; dz++) {
          const zOff = ((cz + dz) & mask) * c2;
          for (let dy = -1; dy <= 1; dy++) {
            const yOff = zOff + ((cy + dy) & mask) * cells;
            for (let dx = -1; dx <= 1; dx++) {
              const idx = (yOff + ((cx + dx) & mask)) * 3;
              const px = dx + pts[idx] - lx;
              const py = dy + pts[idx + 1] - ly;
              const pz = dz + pts[idx + 2] - lz;
              const d2 = px * px + py * py + pz * pz;
              if (d2 < minD2) minD2 = d2;
            }
          }
        }
        out[ptr++] = 1.0 - (minD2 >= 1.0 ? 1.0 : Math.sqrt(minD2));
      }
    }
  }
  return out;
}

export function bakeCloudNoise3D(THREE, size = 64) {
  if (!THREE || typeof THREE.Data3DTexture !== 'function') {
    return null;
  }

  const inv = 1.0 / size;
  const data = new Uint8Array(size * size * size * 4);

  // Power-of-2 tileable grids: evaluate low/mid Worley at 32³ (4x–8x Nyquist) then
  // trilinearly fuse with full 64³ multi-octave Perlin for < 15ms startup init!
  const pGrid4 = buildTileablePerlinGrid(4, 18891);
  const pGrid8 = buildTileablePerlinGrid(8, 18892);
  const pGrid16 = buildTileablePerlinGrid(16, 18893);
  const wRes = 32;
  const wField4 = bakeWorleyField3D(wRes, 4, 18894);
  const wField8 = bakeWorleyField3D(wRes, 8, 18895);

  const makeAxis = (cells) => {
    const i0 = new Int32Array(size);
    const i1 = new Int32Array(size);
    const smooth = new Float32Array(size);
    const lin = new Float32Array(size);
    const mask = cells - 1;
    for (let i = 0; i < size; i++) {
      const f = i * inv * cells;
      const c = f | 0;
      const t = f - c;
      i0[i] = c & mask;
      i1[i] = (c + 1) & mask;
      lin[i] = t;
      smooth[i] = t * t * (3.0 - 2.0 * t);
    }
    return { i0, i1, smooth, lin };
  };

  const ax4 = makeAxis(4);
  const ax8 = makeAxis(8);
  const ax16 = makeAxis(16);
  const axW = makeAxis(wRes);

  let ptr = 0;
  for (let z = 0; z < size; z++) {
    const z40 = ax4.i0[z] * 16;
    const z41 = ax4.i1[z] * 16;
    const sz4 = ax4.smooth[z];
    const z80 = ax8.i0[z] * 64;
    const z81 = ax8.i1[z] * 64;
    const sz8 = ax8.smooth[z];
    const z160 = ax16.i0[z] * 256;
    const z161 = ax16.i1[z] * 256;
    const sz16 = ax16.smooth[z];
    const zw0 = axW.i0[z] * 1024;
    const zw1 = axW.i1[z] * 1024;
    const lzw = axW.lin[z];

    for (let y = 0; y < size; y++) {
      const y40 = ax4.i0[y] * 4;
      const y41 = ax4.i1[y] * 4;
      const sy4 = ax4.smooth[y];
      const y80 = ax8.i0[y] * 8;
      const y81 = ax8.i1[y] * 8;
      const sy8 = ax8.smooth[y];
      const y160 = ax16.i0[y] * 16;
      const y161 = ax16.i1[y] * 16;
      const sy16 = ax16.smooth[y];
      const yw0 = axW.i0[y] * 32;
      const yw1 = axW.i1[y] * 32;
      const lyw = axW.lin[y];

      for (let x = 0; x < size; x++) {
        // 3D trilinear value noise octaves (4, 8, 16)
        const x40 = ax4.i0[x];
        const x41 = ax4.i1[x];
        const sx4 = ax4.smooth[x];
        const a4 = pGrid4[z40 + y40 + x40] + (pGrid4[z40 + y40 + x41] - pGrid4[z40 + y40 + x40]) * sx4;
        const b4 = pGrid4[z40 + y41 + x40] + (pGrid4[z40 + y41 + x41] - pGrid4[z40 + y41 + x40]) * sx4;
        const c4 = pGrid4[z41 + y40 + x40] + (pGrid4[z41 + y40 + x41] - pGrid4[z41 + y40 + x40]) * sx4;
        const d4 = pGrid4[z41 + y41 + x40] + (pGrid4[z41 + y41 + x41] - pGrid4[z41 + y41 + x40]) * sx4;
        const p4 = (a4 + (b4 - a4) * sy4) + ((c4 + (d4 - c4) * sy4) - (a4 + (b4 - a4) * sy4)) * sz4;

        const x80 = ax8.i0[x];
        const x81 = ax8.i1[x];
        const sx8 = ax8.smooth[x];
        const a8 = pGrid8[z80 + y80 + x80] + (pGrid8[z80 + y80 + x81] - pGrid8[z80 + y80 + x80]) * sx8;
        const b8 = pGrid8[z80 + y81 + x80] + (pGrid8[z80 + y81 + x81] - pGrid8[z80 + y81 + x80]) * sx8;
        const c8 = pGrid8[z81 + y80 + x80] + (pGrid8[z81 + y80 + x81] - pGrid8[z81 + y80 + x80]) * sx8;
        const d8 = pGrid8[z81 + y81 + x80] + (pGrid8[z81 + y81 + x81] - pGrid8[z81 + y81 + x80]) * sx8;
        const p8 = (a8 + (b8 - a8) * sy8) + ((c8 + (d8 - c8) * sy8) - (a8 + (b8 - a8) * sy8)) * sz8;

        const x160 = ax16.i0[x];
        const x161 = ax16.i1[x];
        const sx16 = ax16.smooth[x];
        const a16 = pGrid16[z160 + y160 + x160] + (pGrid16[z160 + y160 + x161] - pGrid16[z160 + y160 + x160]) * sx16;
        const b16 = pGrid16[z160 + y161 + x160] + (pGrid16[z160 + y161 + x161] - pGrid16[z160 + y161 + x160]) * sx16;
        const c16 = pGrid16[z161 + y160 + x160] + (pGrid16[z161 + y160 + x161] - pGrid16[z161 + y160 + x160]) * sx16;
        const d16 = pGrid16[z161 + y161 + x160] + (pGrid16[z161 + y161 + x161] - pGrid16[z161 + y161 + x160]) * sx16;
        const p16 = (a16 + (b16 - a16) * sy16) + ((c16 + (d16 - c16) * sy16) - (a16 + (b16 - a16) * sy16)) * sz16;

        // Trilinearly upsample Worley4 & Worley8 from 32³
        const xw0 = axW.i0[x];
        const xw1 = axW.i1[x];
        const lxw = axW.lin[x];
        const i000 = zw0 + yw0 + xw0;
        const i100 = zw0 + yw0 + xw1;
        const i010 = zw0 + yw1 + xw0;
        const i110 = zw0 + yw1 + xw1;
        const i001 = zw1 + yw0 + xw0;
        const i101 = zw1 + yw0 + xw1;
        const i011 = zw1 + yw1 + xw0;
        const i111 = zw1 + yw1 + xw1;

        const wa0 = wField4[i000] + (wField4[i100] - wField4[i000]) * lxw;
        const wb0 = wField4[i010] + (wField4[i110] - wField4[i010]) * lxw;
        const wc0 = wField4[i001] + (wField4[i101] - wField4[i001]) * lxw;
        const wd0 = wField4[i011] + (wField4[i111] - wField4[i011]) * lxw;
        const w4 = (wa0 + (wb0 - wa0) * lyw) + ((wc0 + (wd0 - wc0) * lyw) - (wa0 + (wb0 - wa0) * lyw)) * lzw;

        const wa8 = wField8[i000] + (wField8[i100] - wField8[i000]) * lxw;
        const wb8 = wField8[i010] + (wField8[i110] - wField8[i010]) * lxw;
        const wc8 = wField8[i001] + (wField8[i101] - wField8[i001]) * lxw;
        const wd8 = wField8[i011] + (wField8[i111] - wField8[i011]) * lxw;
        const w8 = (wa8 + (wb8 - wa8) * lyw) + ((wc8 + (wd8 - wc8) * lyw) - (wa8 + (wb8 - wa8) * lyw)) * lzw;

        const perlinFbm = p4 * 0.57 + p8 * 0.29 + p16 * 0.14;

        // Classic Horizon Zero Dawn / Nubis Perlin-Worley cauliflower billow density
        const pwBase = clamp(perlinFbm * 0.58 + w4 * 0.42 + (w8 - 0.45) * 0.16, 0.0, 1.0);
        const billowMed = clamp(w4 * 0.45 + w8 * 0.55, 0.0, 1.0);
        const wispDetail = clamp(w8 * 0.62 + p16 * 0.38, 0.0, 1.0);
        const curlVal = clamp(p8 * 0.65 + p16 * 0.35, 0.0, 1.0);

        data[ptr++] = (pwBase * 255) | 0;
        data[ptr++] = (billowMed * 255) | 0;
        data[ptr++] = (wispDetail * 255) | 0;
        data[ptr++] = (curlVal * 255) | 0;
      }
    }
  }

  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 2. ANALYTICAL NISHITA RAYLEIGH + MIE STORM SKY SHADER (MAIN + PMREM)
// ============================================================================

const SKY_VERT_GLSL3 = /* glsl */ `
out vec3 vWorldDir;
out vec3 vWorldPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG_GLSL3 = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec3 vWorldDir;
in vec3 vWorldPos;

uniform sampler3D uCloudNoise;
uniform sampler2D uStormSkyTex;
uniform float uStormSkyReady;
uniform vec3 uSunDir;
uniform float uTime;
uniform vec2 uWindOffset;
uniform vec3 uLightningDir;
uniform float uLightningIntensity;
uniform float uIncludeUpperClouds;

out vec4 fragColor;

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.5663706 * pow(max(0.001, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
}

// Analytical Nishita single-scattering Rayleigh + Mie storm atmosphere
vec3 evalNishitaStormSky(vec3 dir, vec3 sunDir) {
  float mu = dot(dir, sunDir);
  float elev = max(dir.y, -0.02);

  // Optical air mass curve (Kasten-Young inspired)
  float oneMinusElev = max(0.0001, 1.0 - clamp(elev, 0.0, 1.0));
  float horizonFactor = pow(oneMinusElev, 3.8);
  float airMassR = 1.0 / (max(elev, 0.0) + 0.16);
  float airMassM = 1.0 / (max(elev, 0.0) + 0.08);

  // Rayleigh & Mie scattering coefficients tuned for moody 1889 golden-hour tempest
  vec3 betaR = vec3(5.8e-3, 13.5e-3, 33.1e-3) * 14.0;
  vec3 betaM = vec3(0.024, 0.017, 0.012) * 7.2;

  vec3 tau = betaR * airMassR * 0.44 + betaM * airMassM * 0.36;
  vec3 transmittance = exp(-tau);

  float phaseR = 0.0596831 * (1.0 + mu * mu);
  float phaseM = mix(hgPhase(mu, 0.82), hgPhase(mu, 0.44), 0.35);

  // Controlled golden-copper sunset radiance (keeps sky richly graded below bloom threshold)
  vec3 sunRadiance = vec3(4.6, 2.25, 0.95);
  vec3 scatterR = betaR * phaseR * (1.0 - transmittance) * 0.72;
  vec3 scatterM = betaM * phaseM * exp(-betaR * airMassR * 0.22) * 0.92;
  vec3 sky = (scatterR + scatterM) * sunRadiance;

  // Deep midnight-indigo tempest zenith -> moody storm slate -> molten copper horizon slit
  vec3 zenithStorm = vec3(0.018, 0.032, 0.070);
  vec3 horizonTempest = vec3(0.085, 0.125, 0.205);
  vec3 sunsetRim = vec3(0.76, 0.33, 0.11);

  float sunAzim = pow(max(0.0001, clamp(mu * 0.5 + 0.5, 0.0, 1.0)), 2.6);
  vec3 baseGradient = mix(zenithStorm, horizonTempest, pow(oneMinusElev, 1.7));
  baseGradient += sunsetRim * horizonFactor * sunAzim * 0.78;

  sky = sky * 0.48 + baseGradient * 0.96;

  // Tight glowing solar disc peeking through storm clouds (only disc triggers selective bloom!)
  float muPos = max(0.0001, clamp(mu, 0.0, 1.0));
  float sunDisc = smoothstep(0.9972, 0.9995, mu);
  float sunHalo = pow(muPos, 18.0) * 0.36 + pow(muPos, 96.0) * 0.95;
  sky += vec3(1.15, 0.58, 0.24) * sunHalo * (0.45 + 0.55 * horizonFactor);
  sky += vec3(2.8, 1.75, 0.92) * sunDisc;

  // Below horizon: deep storm-cloud bounce matching cloud-sea horizon cleanly
  if (dir.y < 0.0) {
    float downT = clamp(-dir.y * 3.0, 0.0, 1.0);
    vec3 cloudBounce = mix(
      horizonTempest + sunsetRim * sunAzim * 0.55,
      vec3(0.018, 0.030, 0.058),
      downT
    );
    sky = mix(sky, cloudBounce, smoothstep(0.0, 0.16, -dir.y));
  }

  // Localized electric-blue lightning scatter centered around bolt azimuth (never white-out!)
  float lightDot = max(0.0001, clamp(dot(dir, uLightningDir) * 0.5 + 0.5, 0.0, 1.0));
  float boltScatter = pow(lightDot, 5.5) * 0.78 + 0.16;
  sky += vec3(0.20, 0.38, 0.78) * uLightningIntensity * boltScatter * (0.55 + 0.45 * horizonFactor);

  // Photographic North Atlantic storm twilight backdrop (seam-free C-infinity wrap aligned to sun azimuth!)
  if (uStormSkyReady > 0.5 && dir.y > -0.05) {
    float sunAz = atan(sunDir.x, -sunDir.z);
    float dirAz = atan(dir.x, -dir.z);
    float relAz = mod(dirAz - sunAz + 3.14159265, 6.2831853) - 3.14159265;
    float uSym = 0.5 + 0.48 * sin(relAz);
    float antiSun = 1.0 - smoothstep(-0.35, 0.55, dot(dir, sunDir));
    float skyV = clamp(0.06 + pow(clamp(max(dir.y, 0.0) / 0.62, 0.0, 1.0), 0.72) * 0.92 + antiSun * 0.16, 0.05, 0.99);
    vec3 photoLin = texture(uStormSkyTex, vec2(uSym, skyV)).rgb;
    vec3 gradedPhoto = photoLin * vec3(1.16, 1.03, 0.96) * 1.18;
    gradedPhoto += vec3(0.20, 0.38, 0.76) * uLightningIntensity * boltScatter * 0.65;
    float photoBlend = smoothstep(-0.04, 0.06, dir.y) * 0.80;
    sky = mix(sky, gradedPhoto, photoBlend);
  }

  return sky;
}

float sampleUpperCloud(vec3 p) {
  vec3 uvw = p * 0.00145 + vec3(uWindOffset.x * 0.00055, uTime * 0.0025, uWindOffset.y * 0.00055);
  vec4 n = texture(uCloudNoise, uvw);
  vec4 d = texture(uCloudNoise, uvw * 2.35 + vec3(0.21, -uTime * 0.006, 0.17));
  float dens = n.r * 0.72 + n.g * 0.28 - (1.0 - d.b) * 0.28;
  return clamp((dens - 0.34) * 2.45, 0.0, 1.0);
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sunDir = normalize(uSunDir);
  vec3 skyCol = evalNishitaStormSky(dir, sunDir);

  // Volumetric storm cloud canopy overhead (raymarched through 64³ Data3DTexture)
  if (uIncludeUpperClouds > 0.5 && dir.y > 0.02) {
    float hMin = 190.0;
    float hMax = 450.0;
    float invY = 1.0 / max(dir.y, 0.07);
    float t0 = min(hMin * invY, 2400.0);
    float t1 = min(hMax * invY, 3200.0);

    const int STEPS = 12;
    float dt = (t1 - t0) / float(STEPS);
    float hashJitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float t = t0 + dt * hashJitter;

    float transmittance = 1.0;
    vec3 cloudLight = vec3(0.0);
    float cosTheta = dot(dir, sunDir);
    float phase = mix(hgPhase(cosTheta, 0.74), hgPhase(cosTheta, -0.25), 0.35);
    float lightAz = pow(max(0.0001, clamp(dot(dir, uLightningDir) * 0.5 + 0.5, 0.0, 1.0)), 6.0);

    for (int i = 0; i < STEPS; i++) {
      vec3 pos = dir * t;
      float hFrac = clamp((pos.y - hMin) / (hMax - hMin), 0.0, 1.0);
      float heightEnv = smoothstep(0.0, 0.24, hFrac) * smoothstep(1.0, 0.55, hFrac);
      float dens = sampleUpperCloud(pos) * heightEnv;

      if (dens > 0.01) {
        // 1-tap directional sun occlusion + Beer-Powder silver lining
        float sunDens = sampleUpperCloud(pos + sunDir * 58.0);
        float odSun = (dens * 0.72 + sunDens * 1.25) * 1.85;
        float beer = exp(-odSun);
        float powder = 1.0 - exp(-odSun * 2.2);
        float scatter = beer * (0.42 + 0.85 * powder);

        vec3 sunLit = vec3(1.18, 0.56, 0.24) * scatter * (0.38 + 1.55 * phase);
        vec3 ambLit = mix(vec3(0.032, 0.048, 0.090), vec3(0.14, 0.185, 0.275), hFrac);
        // Localized lightning under-illumination inside thunderhead bellies
        vec3 lightningLit = vec3(0.28, 0.52, 1.08) * uLightningIntensity * (0.14 + 0.95 * lightAz) * (1.0 - hFrac * 0.55);

        vec3 stepCol = ambLit + sunLit + lightningLit;
        float stepAlpha = 1.0 - exp(-dens * dt * 0.0095);
        cloudLight += transmittance * stepCol * stepAlpha;
        transmittance *= (1.0 - stepAlpha);
        if (transmittance < 0.04) break;
      }
      t += dt;
    }

    // Fade upper ceiling smoothly into horizon haze (keep photographic storm clouds crisp underneath!)
    float horizonFade = smoothstep(0.02, 0.20, dir.y);
    skyCol = mix(skyCol, cloudLight + skyCol * transmittance, horizonFade * (uStormSkyReady > 0.5 ? 0.52 : 0.94));
  }

  fragColor = vec4(skyCol, 1.0);
}
`;

// ============================================================================
// 3. VOLUMETRIC BILLOWING STORM CLOUD-SEA FLOOR SHADER (64³ Data3DTexture)
// ============================================================================

const CLOUD_SEA_VERT_GLSL3 = /* glsl */ `
out vec3 vWorldPos;
out vec2 vUv;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CLOUD_SEA_FRAG_GLSL3 = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec3 vWorldPos;
in vec2 vUv;

uniform sampler3D uCloudNoise;
uniform sampler2D uStormSkyTex;
uniform float uStormSkyReady;
uniform vec3 uSunDir;
uniform float uTime;
uniform vec2 uWindOffset;
uniform vec3 uLightningPos;
uniform float uLightningIntensity;
uniform vec3 uPlayerPos;
uniform float uBoilerGlow;
uniform vec3 uHorizonColor;
uniform vec3 uSunHorizonColor;

out vec4 fragColor;

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.5663706 * pow(max(0.001, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
}

// Interleaved gradient noise for flicker-free raymarch jitter
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// Evaluates volumetric billowing storm cloud-sea density in slab y in [-35.0, -12.5]
float sampleCloudSeaDensity(vec3 p, float hNorm) {
  vec2 drift = uWindOffset;
  vec3 macroUvw = vec3(
    (p.x + drift.x) * 0.0036,
    hNorm * 0.62 + uTime * 0.006,
    (p.z + drift.y) * 0.0036
  );
  vec4 nMacro = texture(uCloudNoise, macroUvw);

  // Domain-warped curling Worley-Perlin cumulus domes
  vec3 detailUvw = vec3(
    (p.x + drift.x * 1.38) * 0.0105 + (nMacro.a - 0.5) * 0.28,
    hNorm * 1.25 - uTime * 0.012,
    (p.z + drift.y * 1.38) * 0.0105 + (nMacro.g - 0.5) * 0.28
  );
  vec4 nDetail = texture(uCloudNoise, detailUvw);

  // High-contrast cumulus dome silhouette (deep storm valleys vs towering billowing crests!)
  float domeSignal = nMacro.r * 0.66 + nMacro.g * 0.34;
  float crestHeight = 0.16 + 0.82 * smoothstep(0.24, 0.84, domeSignal);
  float topFade = 1.0 - smoothstep(crestHeight - 0.30, crestHeight, hNorm);
  float bottomFloor = smoothstep(0.0, 0.12, hNorm);

  float eroded = domeSignal - (1.0 - nDetail.b) * (0.24 + 0.24 * hNorm);
  float d = clamp((eroded - 0.18) * 2.65, 0.0, 1.0);
  // Dense unbroken storm-trough cloud floor below hNorm < 0.20
  float deepBase = smoothstep(0.24, 0.05, hNorm) * 0.94;
  return max(d * topFade * bottomFloor, deepBase);
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rayVec = vWorldPos - ro;
  float distToTop = length(rayVec);
  vec3 rd = rayVec / max(distToTop, 0.0001);

  float slabTop = -12.5;
  float slabBottom = -35.0;
  float slabThick = slabTop - slabBottom;

  // Tight bounded ray travel eliminates shallow-angle horizontal slicing completely!
  float downSlope = max(-rd.y, 0.155);
  float maxRayLen = min(slabThick / downSlope, 112.0);

  // Adaptive step count: 18 steps nearby, 12 steps near distant horizon for silky 60fps
  float distFactor = clamp((distToTop - 150.0) / 680.0, 0.0, 1.0);
  int steps = int(mix(18.0, 12.0, distFactor));
  float stepLen = maxRayLen / float(steps);
  float jitter = ign(gl_FragCoord.xy);

  vec3 sunDir = normalize(uSunDir);
  float cosTheta = dot(rd, sunDir);
  float phase = mix(hgPhase(cosTheta, 0.76), hgPhase(cosTheta, -0.28), 0.36);

  float transmittance = 1.0;
  vec3 accumLight = vec3(0.0);
  float t = stepLen * jitter;

  for (int i = 0; i < 18; i++) {
    if (i >= steps) break;
    vec3 p = vWorldPos + rd * t;
    float hNorm = clamp((p.y - slabBottom) / slabThick, 0.0, 1.0);
    float dens = sampleCloudSeaDensity(p, hNorm);

    if (dens > 0.008) {
      // 2-tap sun optical depth for dramatic self-shadowing & golden-copper silver-lining
      vec3 pSun1 = p + sunDir * 7.5;
      vec3 pSun2 = p + sunDir * 19.0;
      float dSun1 = sampleCloudSeaDensity(pSun1, clamp((pSun1.y - slabBottom) / slabThick, 0.0, 1.0));
      float dSun2 = sampleCloudSeaDensity(pSun2, clamp((pSun2.y - slabBottom) / slabThick, 0.0, 1.0));
      float odSun = (dens * 0.55 + dSun1 * 1.05 + dSun2 * 1.25) * 1.95;

      // Beer-Lambert extinction + Powder-Sugar forward-crest luminance
      float beer = exp(-odSun);
      float powder = 1.0 - exp(-odSun * 2.4);
      float sunEnergy = beer * (0.36 + 0.92 * powder);

      // Richly graded sunset copper-gold crest lighting + deep slate-indigo tempest troughs
      vec3 sunColor = vec3(1.22, 0.62, 0.28);
      vec3 litSun = sunColor * sunEnergy * (0.36 + 1.52 * phase) * (0.38 + 0.72 * hNorm);

      vec3 troughAmbient = vec3(0.022, 0.038, 0.076);
      vec3 crestAmbient = vec3(0.165, 0.215, 0.315);
      vec3 litAmbient = mix(troughAmbient, crestAmbient, pow(max(0.0001, hNorm), 1.45)) * (0.62 + 0.38 * beer);

      // Localized storm lightning under-illumination glowing up from deep cloud valleys!
      vec3 toBolt = p - uLightningPos;
      float boltDist = length(toBolt);
      float boltAtten = 1.0 / (1.0 + boltDist * boltDist * 0.000012);
      float underScatter = (1.1 - hNorm * 0.65) * (0.38 + 0.62 * (1.0 - dens * 0.45));
      vec3 litLightning = vec3(0.24, 0.54, 1.12) * uLightningIntensity * (0.07 + 1.25 * boltAtten) * underScatter;

      // Subtle emerald Scotch aether-boiler & levitation sponson down-glow beneath player ship!
      vec2 shipDx = p.xz - uPlayerPos.xz;
      float shipDy = max(0.0, uPlayerPos.y - p.y);
      float shipDist2 = dot(shipDx, shipDx) + shipDy * shipDy;
      float aetherAtten = exp(-shipDist2 * 0.0018) * uBoilerGlow * smoothstep(0.32, 0.95, hNorm);
      vec3 litAether = vec3(0.16, 0.88, 0.66) * aetherAtten * 0.72;

      vec3 stepRadiance = litAmbient + litSun + litLightning + litAether;
      float sigma = dens * stepLen * 0.115;
      float stepAlpha = 1.0 - exp(-sigma);

      accumLight += transmittance * stepRadiance * stepAlpha;
      transmittance *= (1.0 - stepAlpha);
      if (transmittance < 0.025) break;
    }

    t += stepLen;
    if (p.y < slabBottom) break;
  }

  // Deep abyssal storm-base backdrop for any residual transmittance
  vec3 abyssBase = vec3(0.016, 0.028, 0.056) + vec3(0.10, 0.20, 0.44) * uLightningIntensity * 0.22;
  vec3 col = accumLight + abyssBase * transmittance;

  // Seamless horizon aerial-perspective blend matching Nishita sky dome horizon EXACTLY
  vec3 horizVec = vec3(rd.x, 0.0, rd.z);
  vec3 horizDir = length(horizVec) > 0.0001 ? normalize(horizVec) : vec3(0.0, 0.0, -1.0);
  vec3 sunHorizVec = vec3(sunDir.x, 0.0, sunDir.z);
  vec3 sunHorizDir = length(sunHorizVec) > 0.0001 ? normalize(sunHorizVec) : vec3(-0.6, 0.0, -0.8);
  float muH = dot(horizDir, sunHorizDir);
  float sunAzim = pow(max(0.0001, clamp(muH * 0.5 + 0.5, 0.0, 1.0)), 2.6);
  float muPosH = max(0.0001, clamp(muH, 0.0, 1.0));

  vec3 horizonTarget = uHorizonColor + uSunHorizonColor * sunAzim * 0.78;
  horizonTarget += vec3(1.05, 0.52, 0.20) * (pow(muPosH, 18.0) * 0.34);
  horizonTarget += vec3(0.20, 0.38, 0.78) * uLightningIntensity * 0.26;

  float radialDist = length(vWorldPos.xz - ro.xz);
  float haze = 1.0 - exp(-pow(max(0.0001, radialDist * 0.00175), 1.85));
  col = mix(col, horizonTarget, clamp(haze, 0.0, 1.0));

  // Soft circular outer feather so disk edge disappears invisibly into horizon
  float edgeFade = 1.0 - smoothstep(820.0, 1120.0, radialDist);
  fragColor = vec4(col, edgeFade);
}
`;

// ============================================================================
// 4. VOLUMETRIC DRIFTING STRATUM CLOUD-WISP SHADER (Replaces flat Icosahedrons)
// ============================================================================

const WISP_VERT_GLSL3 = /* glsl */ `
out vec2 vUv;
out vec3 vWorldPos;
out float vSeed;

uniform float uSeed;

void main() {
  vUv = uv;
  vSeed = uSeed;
  // Camera-facing soft billboard oriented in view space with horizontal stretch
  vec4 worldCenter = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 scaleVec = vec3(
    length(modelMatrix[0].xyz),
    length(modelMatrix[1].xyz),
    length(modelMatrix[2].xyz)
  );
  vec3 wp = worldCenter.xyz + camRight * position.x * scaleVec.x + camUp * position.y * scaleVec.y;
  vWorldPos = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const WISP_FRAG_GLSL3 = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec2 vUv;
in vec3 vWorldPos;
in float vSeed;

uniform sampler3D uCloudNoise;
uniform sampler2D uStormSkyTex;
uniform float uStormSkyReady;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uOpacity;
uniform float uLightningIntensity;
uniform vec3 uTint;

out vec4 fragColor;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 >= 1.0) discard;

  vec3 uvw = vec3(vUv * 1.15 + vec2(vSeed * 0.37, vSeed * 0.19), uTime * 0.018 + vSeed);
  vec4 n = texture(uCloudNoise, uvw);
  float radial = pow(max(0.0001, 1.0 - r2), 1.55);
  float shape = smoothstep(0.18, 0.78, n.r * 0.7 + n.g * 0.3) * radial;
  float alpha = shape * uOpacity;
  if (alpha < 0.006) discard;

  // Soft vertical shading + backlit golden rim + lightning glow
  float topLit = clamp(vUv.y * 0.85 + 0.15, 0.0, 1.0);
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  float backLight = pow(max(0.0001, clamp(dot(viewDir, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0)), 3.0);

  vec3 darkBase = uTint * 0.38;
  vec3 litTop = uTint * 0.92 + vec3(0.68, 0.42, 0.22) * backLight * 0.75;
  vec3 col = mix(darkBase, litTop, topLit * (0.65 + 0.35 * n.b));
  col += vec3(0.38, 0.65, 1.25) * uLightningIntensity * (0.45 + 0.55 * n.g);

  // Distance fog soften so wisps never pop abruptly
  float dist = length(vWorldPos - cameraPosition);
  float distFade = smoothstep(22.0, 58.0, dist) * (1.0 - smoothstep(380.0, 590.0, dist));

  fragColor = vec4(col, alpha * distFade);
}
`;

// ============================================================================
// 5. BRANCHING HDR JAGGED LIGHTNING BOLT SHADER
// ============================================================================

const LIGHTNING_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const LIGHTNING_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform float uIntensity;
uniform float uProgress;

void main() {
  // vUv.x across ribbon width [0..1], vUv.y along bolt from top (0) to cloud-sea impact (1)
  float across = abs(vUv.x * 2.0 - 1.0);
  float core = exp(-across * across * 24.0);
  float corona = pow(max(0.0001, 1.0 - across), 2.4);
  float tipReveal = smoothstep(uProgress + 0.08, uProgress - 0.12, vUv.y);
  float verticalFade = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.86, vUv.y);

  // HDR values > 1.0 feed selective UnrealBloomPass for electric atmospheric bloom!
  vec3 coreCol = vec3(3.8, 4.5, 6.2) * core;
  vec3 glowCol = vec3(0.55, 0.88, 2.2) * corona * 0.95;
  float alpha = clamp((core + corona * 0.65) * uIntensity * tipReveal * verticalFade, 0.0, 1.0);
  if (alpha < 0.005) discard;
  gl_FragColor = vec4((coreCol + glowCol) * uIntensity, alpha);
}
`;

// ============================================================================
// 6. VOLUMETRIC BROADSIDE MUZZLE FLASH & WIND-DRIFTING GUNSMOKE SHADERS
// ============================================================================

const SMOKE_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec4 worldCenter = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float scaleX = length(modelMatrix[0].xyz);
  float scaleY = length(modelMatrix[1].xyz);
  vec3 wp = worldCenter.xyz + camRight * position.x * scaleX + camUp * position.y * scaleY;
  vWorldPos = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const SMOKE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vWorldPos;

uniform float uAge;
uniform float uOpacity;
uniform float uSeed;
uniform float uMode; // 0.0 = billowing cannon smoke, 1.0 = incandescent HDR muzzle flash
uniform vec3 uColor;
uniform vec3 uEmberColor;
uniform vec3 uSunDir;
uniform float uLightningIntensity;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = p * 2.04 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;

  // Swirl UVs organically as the smoke ages
  float ang = uSeed * 6.2831 + uAge * 0.85 * (mod(uSeed * 10.0, 2.0) > 1.0 ? 1.0 : -1.0);
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 rp = mat2(ca, -sa, sa, ca) * p;
  float n = fbm(rp * 2.6 + vec2(uSeed * 7.3, -uAge * 1.4));

  if (uMode > 0.5) {
    // Incandescent HDR cannon muzzle blast with turbulent flame tongues
    float flame = smoothstep(0.95, 0.05, r + (n - 0.5) * 0.45);
    float hotCore = exp(-r * r * 6.5) * (1.0 - uAge * 0.65);
    vec3 col = mix(uEmberColor * 1.6, vec3(3.4, 3.1, 2.6), clamp(hotCore * 1.25, 0.0, 1.0));
    float alpha = clamp(flame * uOpacity, 0.0, 1.0);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
    return;
  }

  // Volumetric billowing gunsmoke puff with directional sunset rim + cooling muzzle ember inside
  float radial = smoothstep(1.0, 0.18, r + (n - 0.5) * 0.36);
  float alpha = radial * smoothstep(0.24, 0.82, n + 0.18 * (1.0 - r)) * uOpacity;
  if (alpha < 0.008) discard;

  // Approximate puff normal on hemisphere for volumetric shading
  float nz = sqrt(max(0.05, 1.0 - r * r));
  vec3 pseudoN = normalize(vec3(p.x, p.y, nz));
  float sunLit = clamp(dot(pseudoN, normalize(vec3(-0.6, 0.55, 0.55))) * 0.5 + 0.5, 0.0, 1.0);

  vec3 shadowCol = uColor * 0.42;
  vec3 lightCol = uColor * 1.05 + vec3(0.45, 0.24, 0.10) * sunLit;
  vec3 smokeCol = mix(shadowCol, lightCol, sunLit * (0.55 + 0.45 * n));

  // Brief incandescent gunpowder glow inside freshly fired smoke plume
  float emberFlash = exp(-uAge * 6.5) * smoothstep(0.68, 0.0, r) * (0.5 + 0.5 * n);
  smokeCol += uEmberColor * emberFlash * 2.1;

  // Lightning flash reflection on drifting battle smoke
  smokeCol += vec3(0.25, 0.45, 0.85) * uLightningIntensity * 0.55;

  gl_FragColor = vec4(smokeCol, alpha);
}
`;

// ============================================================================
// 7. 3D WIND-SLANTED STORM RAIN CURTAIN (1 Draw Call, Hidden in CAD Mode)
// ============================================================================

const RAIN_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute float aSpeed;
attribute float aPhase;

uniform float uTime;
uniform vec3 uCameraPos;
uniform vec3 uWindDir;
uniform float uWindKnots;

varying float vAlpha;
varying vec2 vUv;

void main() {
  vUv = uv;
  float boxSpan = 130.0;
  float heightSpan = 75.0;

  // Continuously wrap rain streaks around camera in a seamless infinite storm curtain
  float fall = uTime * (28.0 + aSpeed * 18.0);
  vec3 drift = uWindDir * (uTime * uWindKnots * 0.72);
  vec3 rel = aOffset + drift - vec3(0.0, fall, 0.0);
  rel.x = mod(rel.x - uCameraPos.x + boxSpan * 0.5, boxSpan) - boxSpan * 0.5;
  rel.z = mod(rel.z - uCameraPos.z + boxSpan * 0.5, boxSpan) - boxSpan * 0.5;
  rel.y = mod(rel.y - uCameraPos.y + heightSpan * 0.5, heightSpan) - heightSpan * 0.5;
  vec3 worldCenter = uCameraPos + rel;

  // Align streak along velocity vector (falling + wind slant)
  vec3 velDir = normalize(uWindDir * (uWindKnots * 0.42) + vec3(0.0, -34.0, 0.0));
  vec3 toCamVec = uCameraPos - worldCenter;
  vec3 toCam = length(toCamVec) > 0.001 ? normalize(toCamVec) : vec3(0.0, 0.0, 1.0);
  vec3 sideRaw = cross(velDir, toCam);
  vec3 side = length(sideRaw) > 0.001 ? normalize(sideRaw) : vec3(1.0, 0.0, 0.0);

  float streakLen = 1.65 + aSpeed * 1.45;
  float streakWidth = 0.038;
  vec3 wp = worldCenter + side * position.x * streakWidth + velDir * position.y * streakLen;

  float dist = length(rel);
  vAlpha = smoothstep(4.0, 12.0, dist) * (1.0 - smoothstep(42.0, 64.0, dist)) * (0.22 + 0.16 * aPhase);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const RAIN_FRAG = /* glsl */ `
precision highp float;
varying float vAlpha;
varying vec2 vUv;

uniform float uLightningIntensity;

void main() {
  float edgeX = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float edgeY = sin(vUv.y * 3.14159265);
  float a = edgeX * edgeY * vAlpha * (0.85 + uLightningIntensity * 0.85);
  if (a < 0.005) discard;
  vec3 col = mix(vec3(0.58, 0.70, 0.86), vec3(0.88, 0.95, 1.0), uLightningIntensity * 0.75);
  gl_FragColor = vec4(col, a);
}
`;

// ============================================================================
// 8. NANO BANANA PBR + LOCAL SHIP-SPACE C++ L1 SH GI MATERIALS (onBeforeCompile)
// ============================================================================

const SHIP_DECK_UV_BOUNDS = Object.freeze({
  minX: -4.2,
  maxX: 4.2,
  minZ: -13.2,
  maxZ: 13.2,
  uMin: 0.04,
  uSpan: 0.44,
  vMin: 0.04,
  vSpan: 0.92,
});

function makeDummy2DTexture(THREE, rgba = [128, 128, 128, 255], halfFloat = false) {
  if (!THREE || typeof THREE.DataTexture !== 'function') return null;
  const data = halfFloat ? new Uint16Array([0, 0, 0, 0x3c00]) : new Uint8Array(rgba);
  const tex = new THREE.DataTexture(
    data,
    1,
    1,
    THREE.RGBAFormat,
    halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType
  );
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

function makeDummy3DTexture(THREE) {
  if (!THREE || typeof THREE.Data3DTexture !== 'function') return null;
  const tex = new THREE.Data3DTexture(new Uint16Array([0, 0, 0, 0x3c00]), 1, 1, 1);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.HalfFloatType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralPbrUniforms(THREE = null, renderer = null, loadTextureQueued = null) {
  const dummyOak = makeDummy2DTexture(THREE, [120, 88, 60, 255], false);
  const dummyBrass = makeDummy2DTexture(THREE, [170, 140, 84, 255], false);
  const dummyIrr = makeDummy2DTexture(THREE, [0, 0, 0, 255], true);
  const dummyDir = makeDummy2DTexture(THREE, [128, 255, 128, 255], false);
  const dummySh0 = makeDummy3DTexture(THREE);
  const dummyShX = makeDummy3DTexture(THREE);
  const dummyShY = makeDummy3DTexture(THREE);
  const dummyShZ = makeDummy3DTexture(THREE);

  const uniforms = {
    uTime: { value: 0 },
    uWetness: { value: 0.80 },
    uLightningIntensity: { value: 0 },
    // Nano Banana PBR tileable textures (512x512 JPEG with seamless procedural fallback)
    uOakMap: { value: dummyOak },
    uOakMapReady: { value: 0.0 },
    uBrassMap: { value: dummyBrass },
    uBrassMapReady: { value: 0.0 },
    // Local ship-space C++ 3-bounce L1 SH volumetric probe grid (16x10x24) + deck irradiance
    uGiIrradiance: { value: dummyIrr },
    uGiDirection: { value: dummyDir },
    uGiSh0: { value: dummySh0 },
    uGiShX: { value: dummyShX },
    uGiShY: { value: dummyShY },
    uGiShZ: { value: dummyShZ },
    uGiProbeMin: { value: THREE?.Vector3 ? new THREE.Vector3(-7.6, -4.0, -16.0) : { x: -7.6, y: -4.0, z: -16.0 } },
    uGiProbeMax: { value: THREE?.Vector3 ? new THREE.Vector3(7.6, 22.0, 16.0) : { x: 7.6, y: 22.0, z: 16.0 } },
    uGiIntensity: { value: 1.0 },
    uShipGiReady: { value: 0.0 },
    uShipInvMatrix: { value: THREE?.Matrix4 ? new THREE.Matrix4() : null },
    uBoilerPulse: { value: 1.0 },
  };

  // Async Nano Banana texture hydration via 503-proof queue (zero-block boot, automatic procedural fallback if offline)
  if (THREE && typeof THREE.TextureLoader === 'function' && typeof Image !== 'undefined') {
    const loader = typeof loadTextureQueued === 'function' ? null : new THREE.TextureLoader();
    const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);

    const loadTileTex = (url, mapUniform, readyUniform) => {
      try {
        if (typeof loadTextureQueued === 'function') {
          loadTextureQueued(url, {
            srgb: true,
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.RepeatWrapping,
            anisotropy: maxAniso,
            onLoad: (tex) => {
              mapUniform.value = tex;
              readyUniform.value = 1.0;
            },
            onError: () => {
              readyUniform.value = 0.0;
            },
          });
          return;
        }
        loader.load(
          url,
          (tex) => {
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            if ('colorSpace' in tex && THREE.SRGBColorSpace !== undefined) {
              tex.colorSpace = THREE.SRGBColorSpace;
            }
            tex.anisotropy = maxAniso;
            tex.needsUpdate = true;
            mapUniform.value = tex;
            readyUniform.value = 1.0;
          },
          undefined,
          () => {
            // Keep procedural fallback cleanly if texture cannot be fetched
            readyUniform.value = 0.0;
          }
        );
      } catch (_) {
        readyUniform.value = 0.0;
      }
    };

    loadTileTex('./assets/classics-v2/tex/airship_mahogany_planks.webp', uniforms.uOakMap, uniforms.uOakMapReady);
    loadTileTex('./assets/classics-v2/tex/airship_brass_riveted.webp', uniforms.uBrassMap, uniforms.uBrassMapReady);
  }

  return uniforms;
}

/**
 * Enhances a Three.js MeshStandardMaterial with Nano Banana oiled oak & riveted brass
 * triplanar PBR + 3x3 Sobel micro-normals + rain-wet sheen + optional local ship-space
 * C++ 3-bounce L1 SH volumetric probe + deck irradiance GI (cleanly 0.0 in CAD mode).
 */
export function enhanceShipMaterial(mat, kind, sharedUniforms, opts = {}) {
  if (!mat || typeof mat.onBeforeCompile !== 'function') return mat;
  if (mat.userData?.proceduralPbrApplied) return mat;

  const kindCode =
    kind === 'weathered_oak' ? 1 :
    kind === 'riveted_brass' ? 2 :
    kind === 'armored_iron' ? 3 :
    kind === 'canvas_sail' ? 4 :
    kind === 'storm_basalt' ? 5 : 0;

  if (kindCode === 0) return mat;

  const enableShipGI = Boolean(opts.enableShipGI && sharedUniforms?.uGiSh0?.value);
  const toneMode =
    opts.tone === 'oakDeck' ? 1 :
    opts.tone === 'mahogany' ? 2 :
    opts.tone === 'mahoganyDark' ? 3 :
    opts.tone === 'brassBright' ? 4 :
    opts.tone === 'bronze' ? 5 : 0;

  mat.userData = mat.userData || {};
  mat.userData.proceduralPbrApplied = true;
  mat.userData.proceduralPbrKind = kind;
  mat.userData.enableShipGI = enableShipGI;

  if ('envMapIntensity' in mat) {
    mat.envMapIntensity = kindCode === 2 ? 1.55 : (kindCode === 3 ? 1.35 : 1.12);
  }

  mat.customProgramCacheKey = () => `aether_pbr_gi_v2_${kind}_t${toneMode}_gi${enableShipGI ? 1 : 0}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPbrTime = sharedUniforms.uTime;
    shader.uniforms.uPbrWetness = sharedUniforms.uWetness;
    shader.uniforms.uPbrLightning = sharedUniforms.uLightningIntensity;

    if (kindCode === 1) {
      shader.uniforms.uOakMap = sharedUniforms.uOakMap;
      shader.uniforms.uOakMapReady = sharedUniforms.uOakMapReady;
    } else if (kindCode === 2) {
      shader.uniforms.uBrassMap = sharedUniforms.uBrassMap;
      shader.uniforms.uBrassMapReady = sharedUniforms.uBrassMapReady;
    }

    if (enableShipGI) {
      shader.uniforms.uShipInvMatrix = sharedUniforms.uShipInvMatrix;
      shader.uniforms.uGiIrradiance = sharedUniforms.uGiIrradiance;
      shader.uniforms.uGiDirection = sharedUniforms.uGiDirection;
      shader.uniforms.uGiSh0 = sharedUniforms.uGiSh0;
      shader.uniforms.uGiShX = sharedUniforms.uGiShX;
      shader.uniforms.uGiShY = sharedUniforms.uGiShY;
      shader.uniforms.uGiShZ = sharedUniforms.uGiShZ;
      shader.uniforms.uGiProbeMin = sharedUniforms.uGiProbeMin;
      shader.uniforms.uGiProbeMax = sharedUniforms.uGiProbeMax;
      shader.uniforms.uGiIntensity = sharedUniforms.uGiIntensity;
      shader.uniforms.uShipGiReady = sharedUniforms.uShipGiReady;
      shader.uniforms.uBoilerPulse = sharedUniforms.uBoilerPulse;
    }

    const vertShipGiDecls = enableShipGI ? `
uniform mat4 uShipInvMatrix;
varying vec3 vShipLocalPos;
varying vec3 vShipLocalNormal;
` : '';

    const vertShipGiBody = enableShipGI ? `
vec4 pbrWorldPos = modelMatrix * vec4(transformed, 1.0);
vShipLocalPos = (uShipInvMatrix * pbrWorldPos).xyz;
vShipLocalNormal = normalize(mat3(uShipInvMatrix) * vPbrWorldNormal + vec3(0.0, 1e-6, 0.0));
` : '';

    // Vertex: pass object-space coords, view-space tangent axes (for Sobel normals), and ship-space GI coords
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPbrObjPos;
varying vec3 vPbrObjNormal;
varying vec3 vPbrWorldNormal;
varying vec3 vPbrViewAxisX;
varying vec3 vPbrViewAxisY;
varying vec3 vPbrViewAxisZ;
${vertShipGiDecls}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vPbrObjPos = position;
vPbrObjNormal = normalize(normal + vec3(0.0, 1e-6, 0.0));
vPbrWorldNormal = normalize(mat3(modelMatrix) * normal + vec3(0.0, 1e-6, 0.0));
{
  mat3 pbrMv3 = mat3(modelViewMatrix);
  vPbrViewAxisX = pbrMv3[0];
  vPbrViewAxisY = pbrMv3[1];
  vPbrViewAxisZ = pbrMv3[2];
}
${vertShipGiBody}`
      );

    const fragTexUniforms =
      kindCode === 1
        ? `uniform sampler2D uOakMap;\nuniform float uOakMapReady;\n`
        : (kindCode === 2
          ? `uniform sampler2D uBrassMap;\nuniform float uBrassMapReady;\n`
          : '');

    const fragShipGiDecls = enableShipGI ? `
varying vec3 vShipLocalPos;
varying vec3 vShipLocalNormal;
uniform sampler2D uGiIrradiance;
uniform sampler2D uGiDirection;
uniform highp sampler3D uGiSh0;
uniform highp sampler3D uGiShX;
uniform highp sampler3D uGiShY;
uniform highp sampler3D uGiShZ;
uniform vec3 uGiProbeMin;
uniform vec3 uGiProbeMax;
uniform float uGiIntensity;
uniform float uShipGiReady;
uniform float uBoilerPulse;

vec3 sampleAetherShipSH(vec3 shipPos, vec3 shipN) {
  vec3 span = max(uGiProbeMax - uGiProbeMin, vec3(1e-4));
  vec3 uvw = clamp((shipPos - uGiProbeMin) / span, 0.0, 1.0);
  vec3 c0 = texture(uGiSh0, uvw).rgb;
  vec3 cx = texture(uGiShX, uvw).rgb;
  vec3 cy = texture(uGiShY, uvw).rgb;
  vec3 cz = texture(uGiShZ, uvw).rgb;
  vec3 n = normalize(shipN);
  vec3 linSH = c0 + cx * n.x + cy * n.y + cz * n.z;
  return max(linSH, c0 * 0.08);
}

vec3 sampleAetherDeckLightmap(vec2 uv2, vec3 geomN, vec3 bumpN, out float bakedAO) {
  vec3 irrad = texture(uGiIrradiance, uv2).rgb;
  vec4 dirSample = texture(uGiDirection, uv2);
  bakedAO = dirSample.a;
  vec3 domDir = dirSample.rgb * 2.0 - 1.0;
  float lenD = length(domDir);
  domDir = lenD > 1e-4 ? (domDir / lenD) : geomN;
  float hlBump = dot(bumpN, domDir) * 0.5 + 0.5;
  float hlGeom = max(dot(geomN, domDir) * 0.5 + 0.5, 0.25);
  float dirMod = clamp(hlBump / hlGeom, 0.50, 1.50);
  return max(irrad * dirMod, vec3(0.0));
}
` : '';

    // Fragment: Nano Banana triplanar + 3x3 Sobel micro-normals + procedural fallback + ship-space C++ GI
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPbrObjPos;
varying vec3 vPbrObjNormal;
varying vec3 vPbrWorldNormal;
varying vec3 vPbrViewAxisX;
varying vec3 vPbrViewAxisY;
varying vec3 vPbrViewAxisZ;
uniform float uPbrTime;
uniform float uPbrWetness;
uniform float uPbrLightning;
${fragTexUniforms}
${fragShipGiDecls}

float pbrHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float pbrNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(pbrHash(i), pbrHash(i + vec2(1.0, 0.0)), f.x),
    mix(pbrHash(i + vec2(0.0, 1.0)), pbrHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float pbrFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * pbrNoise(p);
    p = p * 2.03 + vec2(11.3, 27.9);
    a *= 0.5;
  }
  return v;
}

float pbrTriplanarNoise(vec3 pos, vec3 n, float scale) {
  vec3 w = abs(n);
  w = w * w * w;
  w /= max(w.x + w.y + w.z, 0.0001);
  float nx = pbrFbm(pos.zy * scale);
  float ny = pbrFbm(pos.xz * scale);
  float nz = pbrFbm(pos.xy * scale);
  return nx * w.x + ny * w.y + nz * w.z;
}

float pbrLuma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

#if ${kindCode} == 1 || ${kindCode} == 2
// 3x3 Sobel micro-normal gradient on a tileable 512x512 Nano Banana PBR map
vec2 pbrSobelGrad(sampler2D texMap, vec2 uv) {
  const float e = 1.0 / 512.0;
  float tl = pbrLuma(texture2D(texMap, uv + vec2(-e,  e)).rgb);
  float tc = pbrLuma(texture2D(texMap, uv + vec2( 0., e)).rgb);
  float tr = pbrLuma(texture2D(texMap, uv + vec2( e,  e)).rgb);
  float ml = pbrLuma(texture2D(texMap, uv + vec2(-e,  0.)).rgb);
  float mr = pbrLuma(texture2D(texMap, uv + vec2( e,  0.)).rgb);
  float bl = pbrLuma(texture2D(texMap, uv + vec2(-e, -e)).rgb);
  float bc = pbrLuma(texture2D(texMap, uv + vec2( 0.,-e)).rgb);
  float br = pbrLuma(texture2D(texMap, uv + vec2( e, -e)).rgb);
  float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
  float gy = (tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br);
  return vec2(gx, gy);
}
#endif

struct AetherPbrEval {
  vec3 albedoRgb;
  float roughDelta;
  float bumpH;
  vec3 objSobelGrad;
  float sobelStrength;
  float wetPool;
};

AetherPbrEval evalAetherSurfacePbr(vec3 baseDiffuse, vec3 pos, vec3 objN, vec3 worldN) {
  AetherPbrEval res;
  res.albedoRgb = baseDiffuse;
  res.roughDelta = 0.0;
  res.bumpH = 0.0;
  res.objSobelGrad = vec3(0.0);
  res.sobelStrength = 0.0;

  float rainUp = smoothstep(0.12, 0.85, worldN.y);
  float rainShimmer = pbrNoise(pos.xz * 2.4 + vec2(0.0, uPbrTime * 0.42));
  float rainRipple = pbrNoise(pos.xz * 6.5 + vec2(uPbrTime * 0.55, -uPbrTime * 0.72));
  float wetPool = smoothstep(0.26, 0.72, rainShimmer * 0.72 + rainRipple * 0.28) * rainUp * uPbrWetness;
  // Flanking spray dampness along hull sides
  float sprayWet = (1.0 - rainUp) * smoothstep(0.35, 0.82, pbrNoise(vec2(pos.z * 0.65, pos.y * 1.4 - uPbrTime * 0.35))) * uPbrWetness * 0.42;
  float totalWet = clamp(wetPool + sprayWet, 0.0, 1.0);
  res.wetPool = totalWet;

  #if ${kindCode} == 1
    // OILED MARITIME OAK & MAHOGANY PLANKING (Nano Banana ship_oak_planks.jpg + Procedural Fallback)
    vec3 w = abs(objN);
    vec3 tw = w * w * w;
    tw /= max(tw.x + tw.y + tw.z, 0.0001);

    if (uOakMapReady > 0.5) {
      // Orient planks fore-to-aft along local Z on deck & hull flanks, athwartships on transoms
      vec2 uvY = vec2(pos.z * 0.23, pos.x * 0.29);
      vec2 uvX = vec2(pos.z * 0.21, pos.y * 0.29);
      vec2 uvZ = vec2(pos.x * 0.28, pos.y * 0.29);

      vec3 cX = texture2D(uOakMap, uvX).rgb;
      vec3 cY = texture2D(uOakMap, uvY).rgb;
      vec3 cZ = texture2D(uOakMap, uvZ).rgb;
      vec3 oakTex = cX * tw.x + cY * tw.y + cZ * tw.z;

      // Dominant-axis 3x3 Sobel micro-normal gradient for razor-crisp caulking & treenail rivets
      vec2 g = vec2(0.0);
      vec3 objGrad = vec3(0.0);
      if (w.y >= w.x && w.y >= w.z) {
        g = pbrSobelGrad(uOakMap, uvY);
        objGrad = vec3(g.y, 0.0, g.x);
      } else if (w.x >= w.z) {
        g = pbrSobelGrad(uOakMap, uvX);
        objGrad = vec3(0.0, g.y, g.x);
      } else {
        g = pbrSobelGrad(uOakMap, uvZ);
        objGrad = vec3(g.x, g.y, 0.0);
      }

      float lum = pbrLuma(oakTex);
      float seamMask = smoothstep(0.025, 0.095, lum); // dark caulking grooves stay matte & recessed

      // Preserve distinct Admiralty oak deck vs oiled crimson-mahogany hull palette without double-darkening
      #if ${toneMode} == 1
        vec3 tinted = oakTex * vec3(1.78, 1.48, 1.10) + baseDiffuse * 0.10;
      #elif ${toneMode} == 2
        vec3 tinted = oakTex * vec3(1.48, 0.86, 0.64) + baseDiffuse * 0.22;
      #elif ${toneMode} == 3
        vec3 tinted = oakTex * vec3(0.94, 0.56, 0.42) + baseDiffuse * 0.16;
      #else
        vec3 tinted = oakTex * vec3(1.55, 1.26, 0.98);
      #endif

      // Wet rain-oiled wood darkens slightly and gleams with crisp low-roughness sheen on raised fibers
      res.albedoRgb = tinted * mix(1.0, 0.80, totalWet);
      res.roughDelta = mix(0.26, (0.14 - lum) * 0.68 - totalWet * 0.46, seamMask);
      res.bumpH = lum * 1.4;
      res.objSobelGrad = objGrad;
      res.sobelStrength = 1.90 * mix(1.0, 0.75, wetPool);
    } else {
      vec2 uvPlank = (w.y > 0.55) ? vec2(pos.z, pos.x) : ((w.x > 0.55) ? vec2(pos.z, pos.y) : vec2(pos.x, pos.y));
      float plankRow = floor(uvPlank.y * 3.2);
      float plankFracY = fract(uvPlank.y * 3.2);
      float buttOffset = pbrHash(vec2(plankRow, 7.1)) * 4.0;
      float buttFracX = fract((uvPlank.x + buttOffset) * 0.24);
      float seamY = smoothstep(0.0, 0.065, plankFracY) * smoothstep(1.0, 0.935, plankFracY);
      float seamX = smoothstep(0.0, 0.025, buttFracX) * smoothstep(1.0, 0.975, buttFracX);
      float seam = seamY * seamX;
      float grainWarp = pbrNoise(vec2(uvPlank.x * 0.7, uvPlank.y * 2.4 + plankRow * 3.1));
      float grain = pbrFbm(vec2(uvPlank.x * 1.4, uvPlank.y * 14.0 + grainWarp * 2.8));
      float plankTint = 0.86 + 0.26 * pbrHash(vec2(plankRow, floor((uvPlank.x + buttOffset) * 0.24)));
      float albedoMul = mix(0.42, plankTint * (0.85 + 0.28 * grain), seam) * mix(1.0, 0.82, totalWet);
      res.albedoRgb = baseDiffuse * albedoMul;
      res.roughDelta = mix(0.24, (0.5 - grain) * 0.14 - totalWet * 0.48, seam);
      res.bumpH = seam * (0.45 + 0.45 * grain);
    }

  #elif ${kindCode} == 2
    // RIVETED HAMMERED ADMIRALTY BRASS & BRONZE (Nano Banana ship_riveted_brass.jpg + Procedural Fallback)
    vec3 w = abs(objN);
    vec3 tw = w * w * w;
    tw /= max(tw.x + tw.y + tw.z, 0.0001);

    if (uBrassMapReady > 0.5) {
      vec2 uvY = pos.xz * 0.36;
      vec2 uvX = pos.zy * 0.36;
      vec2 uvZ = pos.xy * 0.36;

      vec3 cX = texture2D(uBrassMap, uvX).rgb;
      vec3 cY = texture2D(uBrassMap, uvY).rgb;
      vec3 cZ = texture2D(uBrassMap, uvZ).rgb;
      vec3 brassTex = cX * tw.x + cY * tw.y + cZ * tw.z;

      vec2 g = vec2(0.0);
      vec3 objGrad = vec3(0.0);
      if (w.y >= w.x && w.y >= w.z) {
        g = pbrSobelGrad(uBrassMap, uvY);
        objGrad = vec3(g.x, 0.0, g.y);
      } else if (w.x >= w.z) {
        g = pbrSobelGrad(uBrassMap, uvX);
        objGrad = vec3(0.0, g.y, g.x);
      } else {
        g = pbrSobelGrad(uBrassMap, uvZ);
        objGrad = vec3(g.x, g.y, 0.0);
      }

      float lum = pbrLuma(brassTex);
      // Detect subtle verdigris oxidation in seams/rivet pockets from green-blue hue ratio
      float patina = clamp((brassTex.g - brassTex.r * 0.86) * 4.8 + smoothstep(0.18, 0.06, lum) * 0.55, 0.0, 1.0);

      #if ${toneMode} == 4
        vec3 tinted = mix(brassTex * vec3(2.45, 2.15, 1.48), baseDiffuse * (0.65 + lum * 1.45), 0.42);
      #elif ${toneMode} == 5
        vec3 tinted = mix(brassTex * vec3(1.55, 1.25, 0.82), baseDiffuse * (0.62 + lum * 1.35), 0.35);
      #else
        vec3 tinted = mix(brassTex * vec3(2.15, 1.78, 1.15), baseDiffuse * (0.65 + lum * 1.42), 0.38);
      #endif

      res.albedoRgb = tinted * mix(1.0, 0.90, totalWet * 0.5);
      res.roughDelta = patina * 0.34 - smoothstep(0.24, 0.46, lum) * 0.14 - totalWet * 0.18;
      res.bumpH = lum * 1.25;
      res.objSobelGrad = objGrad;
      res.sobelStrength = 2.25;
    } else {
      vec2 uvPanel = (w.y > 0.55) ? pos.xz : ((w.x > 0.55) ? pos.zy : pos.xy);
      vec2 cell = fract(uvPanel * 1.45);
      float seam = smoothstep(0.0, 0.04, cell.x) * smoothstep(1.0, 0.96, cell.x)
                 * smoothstep(0.0, 0.04, cell.y) * smoothstep(1.0, 0.96, cell.y);
      vec2 rGrid = fract(uvPanel * 7.25) - 0.5;
      float nearBorder = step(min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y)), 0.16);
      float rivet = nearBorder * smoothstep(0.28, 0.08, length(rGrid));
      float brushed = pbrTriplanarNoise(pos, objN, 4.5);
      float patina = smoothstep(0.56, 0.84, pbrTriplanarNoise(pos + vec3(3.1), objN, 1.6)) * (1.0 - seam * 0.45);
      float albedoMul = mix(0.62, 0.92 + 0.22 * brushed, seam) + rivet * 0.18 - patina * 0.16;
      res.albedoRgb = baseDiffuse * albedoMul;
      res.roughDelta = (1.0 - seam) * 0.25 + patina * 0.22 - rivet * 0.12 - totalWet * 0.14;
      res.bumpH = seam * 0.35 + rivet * 0.65 + brushed * 0.15;
    }

  #elif ${kindCode} == 3
    // RIVETED KRUPP-IRON ARMOR PLATING
    vec3 w = abs(objN);
    vec2 uvPanel = (w.y > 0.55) ? pos.xz : ((w.x > 0.55) ? pos.zy : pos.xy);
    vec2 cell = fract(uvPanel * 0.85);
    float seam = smoothstep(0.0, 0.035, cell.x) * smoothstep(1.0, 0.965, cell.x)
               * smoothstep(0.0, 0.035, cell.y) * smoothstep(1.0, 0.965, cell.y);
    vec2 rGrid = fract(uvPanel * 5.1) - 0.5;
    float nearBorder = step(min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y)), 0.14);
    float rivet = nearBorder * smoothstep(0.26, 0.07, length(rGrid));
    float hammer = pbrTriplanarNoise(pos, objN, 3.2);
    float albedoMul = mix(0.55, 0.84 + 0.28 * hammer, seam) + rivet * 0.14;
    res.albedoRgb = baseDiffuse * albedoMul;
    res.roughDelta = (1.0 - seam) * 0.22 + (0.5 - hammer) * 0.16 - totalWet * 0.28;
    res.bumpH = seam * 0.38 + rivet * 0.55 + hammer * 0.22;

  #elif ${kindCode} == 4
    // WOVEN MARITIME SAIL CANVAS WITH VERTICAL PANEL SEAMS
    float panelStitch = smoothstep(0.0, 0.04, fract(pos.x * 0.72)) * smoothstep(1.0, 0.96, fract(pos.x * 0.72));
    float weaveX = sin(pos.x * 26.0) * 0.5 + 0.5;
    float weaveY = sin(pos.y * 26.0) * 0.5 + 0.5;
    float weave = (weaveX * 0.5 + weaveY * 0.5);
    float weather = pbrFbm(pos.xy * 0.85);
    float albedoMul = mix(0.80, 0.90 + 0.16 * weather, panelStitch) * (0.95 + 0.07 * weave);
    res.albedoRgb = baseDiffuse * albedoMul;
    res.roughDelta = (0.5 - weather) * 0.08 - uPbrWetness * 0.08;
    res.bumpH = panelStitch * 0.4 + weave * 0.22 + weather * 0.18;

  #else
    // WET COLUMNAR VOLCANIC SKY-BASALT WITH MINERAL STRATA
    float strata = pbrFbm(vec2(pos.y * 0.42, (pos.x + pos.z) * 0.14));
    float colRidges = sin(atan(pos.z, pos.x) * 10.0 + strata * 2.2) * 0.5 + 0.5;
    float crack = smoothstep(0.20, 0.58, pbrTriplanarNoise(pos, objN, 0.42));
    float albedoMul = (0.78 + 0.44 * strata + 0.18 * colRidges) * mix(0.62, 1.06, crack);
    res.albedoRgb = baseDiffuse * albedoMul;
    res.roughDelta = (0.48 - strata) * 0.22 - totalWet * 0.44;
    res.bumpH = strata * 0.50 + crack * 0.45 + colRidges * 0.30;
  #endif

  return res;
}
`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
AetherPbrEval aetherPbr = evalAetherSurfacePbr(diffuseColor.rgb, vPbrObjPos, normalize(vPbrObjNormal), normalize(vPbrWorldNormal));
diffuseColor.rgb = aetherPbr.albedoRgb;
`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + aetherPbr.roughDelta, 0.08, 0.96);
`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  if (aetherPbr.sobelStrength > 0.001) {
    vec3 objG = aetherPbr.objSobelGrad;
    vec3 viewGrad = vPbrViewAxisX * objG.x + vPbrViewAxisY * objG.y + vPbrViewAxisZ * objG.z;
    viewGrad -= normal * dot(viewGrad, normal);
    float faceSign = gl_FrontFacing ? 1.0 : -1.0;
    normal = normalize(normal - faceSign * viewGrad * aetherPbr.sobelStrength);
  } else {
    vec3 dPdx = dFdx(-vViewPosition);
    vec3 dPdy = dFdy(-vViewPosition);
    float dHdx = dFdx(aetherPbr.bumpH);
    float dHdy = dFdy(aetherPbr.bumpH);
    vec3 r1 = cross(dPdy, normal);
    vec3 r2 = cross(normal, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-6) {
      float bScale = ${kindCode === 4 ? '0.16' : (kindCode === 5 ? '0.45' : '0.32')};
      vec3 surfGrad = sign(det) * (dHdx * r1 + dHdy * r2);
      normal = normalize(abs(det) * normal - bScale * surfGrad);
    }
  }
}
`
      );

    if (enableShipGI) {
      const b = SHIP_DECK_UV_BOUNDS;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
if (uGiIntensity > 0.001 && uShipGiReady > 0.5) {
  vec3 giPos = vShipLocalPos;
  vec3 geomShipN = normalize(vShipLocalNormal);
  // Subtle micro-normal perturbation in ship space so brass rivets & oak seams catch directional emerald/sunset GI
  vec3 bumpShipN = normalize(geomShipN - aetherPbr.objSobelGrad * (aetherPbr.sobelStrength * 0.22));
  if (!gl_FrontFacing) {
    geomShipN = -geomShipN;
    bumpShipN = -bumpShipN;
  }

  // Tight ship-space bounds mask (1.0 on H.M.A.S. Flying Dutchman, smoothly 0.0 outside)
  vec3 bMinFade = smoothstep(uGiProbeMin - vec3(1.2), uGiProbeMin + vec3(0.4), giPos);
  vec3 bMaxFade = 1.0 - smoothstep(uGiProbeMax - vec3(0.4), uGiProbeMax + vec3(1.2), giPos);
  float inShip = bMinFade.x * bMinFade.y * bMinFade.z * bMaxFade.x * bMaxFade.y * bMaxFade.z;
  float giMix = clamp(uGiIntensity * inShip, 0.0, 1.0);

  if (giMix > 0.001) {
    vec3 shIrrad = sampleAetherShipSH(giPos, bumpShipN);
    vec3 giIrrad = shIrrad;
    float deckAO = 1.0;
    float deckWeight = 0.0;

    // High-resolution 512x512 baked deck irradiance & contact AO on exposed horizontal oak decks
    if (geomShipN.y > 0.42 && giPos.y > 0.55 && giPos.y < 4.35 && abs(giPos.x) < 4.15 && abs(giPos.z) < 13.0) {
      vec2 dUv = vec2(
        ${b.uMin.toFixed(4)} + clamp((giPos.x - (${b.minX.toFixed(2)})) / ${(b.maxX - b.minX).toFixed(2)}, 0.0, 1.0) * ${b.uSpan.toFixed(4)},
        ${b.vMin.toFixed(4)} + clamp((giPos.z - (${b.minZ.toFixed(2)})) / ${(b.maxZ - b.minZ).toFixed(2)}, 0.0, 1.0) * ${b.vSpan.toFixed(4)}
      );
      float lmAO = 1.0;
      vec3 lmIrrad = sampleAetherDeckLightmap(dUv, geomShipN, bumpShipN, lmAO);
      float lmEnergy = dot(lmIrrad, vec3(0.3333));
      // Blend deck lightmap wherever texel is covered (avoids dark seams at open boiler bay edge)
      deckWeight = smoothstep(0.42, 0.78, geomShipN.y) * smoothstep(0.02, 0.14, lmEnergy);
      giIrrad = mix(shIrrad, lmIrrad, deckWeight * 0.68);
      deckAO = mix(1.0, lmAO, deckWeight);
    }

    // Soft HDR knee so intense boiler-adjacent emerald irradiance never clips or blooms harshly
    giIrrad = giIrrad / (vec3(1.0) + giIrrad * 0.085);

    // Breathe emerald bounce gently in sync with live 15.5-bar / 19.5-bar Scotch boiler pulse!
    float emeraldRatio = clamp((giIrrad.g - giIrrad.r * 0.78) / max(giIrrad.g, 0.08), 0.0, 1.0);
    float boilerScale = mix(1.0, uBoilerPulse, emeraldRatio * 0.65);
    giIrrad *= boilerScale;

    // Replace flat hemisphere ambient on the ship with directional 3-bounce C++ GI + contact AO
    irradiance = mix(irradiance, irradiance * 0.24 + giIrrad * 1.12, giMix);
    float aoSpec = mix(0.42, 1.0, deckAO);
    iblIrradiance *= mix(1.0, 0.56 * aoSpec, giMix);
    radiance *= mix(1.0, mix(1.0, aoSpec, 0.62), giMix);
  }
}
`
      );
    }
  };

  mat.needsUpdate = true;
  return mat;
}

// ============================================================================
// 9. AGX FILMIC AUTO-EXPOSURE, VOLUMETRIC SUN-BREAK SHAFTS & STORM OPTICS PASS
//    (Operates on Linear HDR post-Bloom! Exact neutral Linear->sRGB in CAD mode!)
// ============================================================================

export const StormOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uIntensity: { value: 1.0 }, // 1.0 in 3D Gunnery Helm -> cleanly dissolves to 0.0 in CAD X-Ray
    uAspect: { value: 16 / 9 },
    uTexelSize: { value: { x: 1 / 1440, y: 1 / 900 } },
    uWindX: { value: 0.25 },
    uLightning: { value: 0.0 },
    uRecoil: { value: 0.0 },
    uExposure: { value: 1.06 }, // Smooth eye-adaptation linear exposure
    uSunScreenPos: { value: { x: 0.22, y: 0.68 } },
    uSunVisibility: { value: 0.65 },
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
    uniform float uTime;
    uniform float uIntensity;
    uniform float uAspect;
    uniform vec2 uTexelSize;
    uniform float uWindX;
    uniform float uLightning;
    uniform float uRecoil;
    uniform float uExposure;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisibility;

    varying vec2 vUv;

    // Exact IEC 61966-2-1 Linear -> sRGB transfer
    vec3 linearToSRGBExact(vec3 c) {
      c = max(c, vec3(0.0));
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    // Crisp ACES Filmic Tone Mapping + Storm Admiralty Clarity -> exact sRGB
    vec3 acesFilmicStormGrade(vec3 hdrLinear) {
      vec3 x = max(hdrLinear, vec3(0.0));
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      vec3 mapped = clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      // Preserve warm riveted brass, deep varnished mahogany & vivid emerald boiler glow
      float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
      mapped = clamp(mix(vec3(luma), mapped, 1.08), 0.0, 1.0);
      return linearToSRGBExact(mapped);
    }

    vec2 hash22(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.xx + p3.yz) * p3.zy);
    }

    float ignDither(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }

    // Sliding glass raindrop + trailing micro-beads returning vec3(offsetX, offsetY, dropMask)
    vec3 rainLayer(vec2 uv, float t, float scale) {
      vec2 grid = vec2(scale * uAspect, scale * 0.58);
      vec2 st = uv * grid;
      float colId = floor(st.x);
      vec2 colHash = hash22(vec2(colId, scale));

      float fall = t * (0.38 + colHash.x * 0.36) + colHash.y * 19.0;
      st.y += fall;

      vec2 cellId = floor(st);
      vec2 f = fract(st) - 0.5;
      vec2 rnd = hash22(cellId + scale * 13.7);

      float xPos = (rnd.x - 0.5) * 0.55 + sin(t * 1.4 + rnd.y * 6.28) * 0.08;
      float yPhase = fract(t * (0.28 + rnd.y * 0.24) + rnd.x);
      float yPos = -0.35 + 0.70 * pow(max(0.0001, yPhase), 0.65);

      vec2 d = f - vec2(xPos, yPos);
      d.y *= 1.65;
      float dropDist = length(d);
      float dropRadius = 0.095 + 0.065 * rnd.y;
      float dropMask = smoothstep(dropRadius, dropRadius * 0.28, dropDist);

      vec2 trailD = vec2(f.x - xPos, fract(f.y * 4.0) - 0.5);
      trailD.y *= 0.65;
      float aboveDrop = smoothstep(yPos - 0.04, yPos + 0.14, f.y);
      float trailMask = smoothstep(0.068, 0.02, length(trailD)) * aboveDrop * (1.0 - dropMask) * 0.55;

      vec2 refractDir = d * dropMask * 2.4 + trailD * trailMask * 0.9;
      return vec3(refractDir, max(dropMask, trailMask));
    }

    // Subtle Volumetric Sun-Break Crepuscular Shafts piercing the storm cloud canopy
    vec3 evalVolumetricSunShafts(vec2 uv, float jitter) {
      if (uSunVisibility <= 0.005) return vec3(0.0);

      // Anchor shaft origin gently near upper-sky sun projection so off-edge sun breaks still cast diagonal rays
      vec2 clampedSun = vec2(clamp(uSunScreenPos.x, -0.35, 1.35), clamp(uSunScreenPos.y, 0.38, 1.22));
      vec2 toSunAspect = (clampedSun - uv) * vec2(uAspect, 1.0);
      float distSun = length(toSunAspect);
      vec2 deltaUv = clampedSun - uv;
      float deltaLen = length(deltaUv);
      vec2 dirStep = (deltaLen > 1e-4 ? (deltaUv / deltaLen) : vec2(0.0)) * min(deltaLen, 0.56) / 14.0;

      // Sculpted angular storm-cloud break rays (slowly drifting with wind)
      float ang = atan(toSunAspect.y, toSunAspect.x);
      float windDrift = uTime * 0.065 + uWindX * 0.32;
      float rayBroad = 0.5 + 0.5 * sin(ang * 7.5 + windDrift);
      float rayMed   = 0.5 + 0.5 * sin(ang * 15.0 - windDrift * 1.35 + 1.1);
      float rayFine  = 0.5 + 0.5 * sin(ang * 27.0 + windDrift * 0.85 + 2.4);
      float cloudBreakMask = pow(clamp(rayBroad * 0.55 + rayMed * 0.30 + rayFine * 0.15, 0.0, 1.0), 1.65);

      vec2 curUv = uv + dirStep * jitter;
      float illum = 0.0;
      float weight = 1.0;

      for (int i = 0; i < 14; i++) {
        curUv += dirStep;
        vec2 sUv = clamp(curUv, vec2(0.002), vec2(0.998));
        float inFrame = step(0.0, curUv.x) * step(curUv.x, 1.0) * step(0.0, curUv.y) * step(curUv.y, 1.0);
        vec3 s = texture2D(tDiffuse, sUv).rgb;
        float luma = dot(s, vec3(0.299, 0.587, 0.114));
        // Detect bright golden Nishita sunset breaks in upper sky / horizon gap (exclude green boiler pixels)
        float skyBreak = smoothstep(0.28, 1.15, luma) * smoothstep(0.18, 0.68, sUv.y);
        float warmth = smoothstep(0.72, 1.28, s.r / max(s.g, 0.08));
        // Keep gentle continuity when ray origin is slightly above top viewport edge
        float offEdgeSky = (1.0 - inFrame) * smoothstep(0.95, 1.25, curUv.y) * 0.42;
        illum += (skyBreak * warmth * inFrame + offEdgeSky) * weight;
        weight *= 0.91;
      }

      illum = (illum / 14.0) * (0.28 + 0.95 * cloudBreakMask);
      float verticalFade = smoothstep(0.06, 0.52, uv.y);
      float radialEnv = exp(-distSun * 0.92) * smoothstep(1.95, 0.08, distSun);
      // Warm copper-gold sunset crepuscular beams — subtle, crisp, zero haze or washout
      vec3 shaftColor = mix(vec3(1.24, 0.64, 0.24), vec3(0.84, 0.90, 1.08), uLightning * 0.25);
      return shaftColor * illum * radialEnv * (0.45 + 0.55 * verticalFade) * uSunVisibility * 0.46;
    }

    void main() {
      vec3 rawLinear = texture2D(tDiffuse, vUv).rgb;
      vec3 cadSrgb = linearToSRGBExact(rawLinear);

      // Exact razor-sharp neutral output when in Isometric X-Ray CAD Damage Control mode!
      if (uIntensity <= 0.001) {
        gl_FragColor = vec4(cadSrgb, 1.0);
        return;
      }

      vec2 centered = (vUv - 0.5) * vec2(uAspect, 1.0);
      float rNorm = length(centered);
      float jitter = ignDither(gl_FragCoord.xy);

      // Keep center gunnery sightlines ultra-clear; concentrate glass rain optics on outer frame
      float edgeRainMask = smoothstep(0.24, 0.82, rNorm);
      vec2 rainUv = vUv + vec2((vUv.y - 0.5) * uWindX * 0.16, 0.0);
      vec3 r1 = rainLayer(rainUv, uTime, 9.5);
      vec3 r2 = rainLayer(rainUv * 1.35 + vec2(0.37, 0.19), uTime * 1.18 + 3.1, 15.0);

      vec2 dropOffset = (r1.xy * 0.68 + r2.xy * 0.42) * edgeRainMask * uIntensity;
      float dropMask = clamp((r1.z * 0.75 + r2.z * 0.5) * edgeRainMask, 0.0, 1.0) * uIntensity;

      vec2 sampleUv = clamp(vUv + dropOffset * 0.022, vec2(0.001), vec2(0.999));

      // Subtle broadside-recoil & lightning peripheral chromatic split (in linear HDR)
      float chromaAmt = (0.00045 + uRecoil * 0.0020 + uLightning * 0.0010) * smoothstep(0.35, 1.0, rNorm) * uIntensity;
      vec2 radialDir = normalize(vUv - 0.5 + vec2(1e-5));
      float cr = texture2D(tDiffuse, clamp(sampleUv + radialDir * chromaAmt, vec2(0.001), vec2(0.999))).r;
      float cg = texture2D(tDiffuse, sampleUv).g;
      float cb = texture2D(tDiffuse, clamp(sampleUv - radialDir * chromaAmt, vec2(0.001), vec2(0.999))).b;
      vec3 hdrCol = max(vec3(cr, cg, cb), vec3(0.0));

      // Clamped unsharp clarity sharpening for brass rivets, mahogany planks & rigging cables (zero halos!)
      {
        vec2 dx = vec2(uTexelSize.x, 0.0);
        vec2 dy = vec2(0.0, uTexelSize.y);
        vec3 blur4 = (
          texture2D(tDiffuse, clamp(sampleUv + dx, vec2(0.001), vec2(0.999))).rgb +
          texture2D(tDiffuse, clamp(sampleUv - dx, vec2(0.001), vec2(0.999))).rgb +
          texture2D(tDiffuse, clamp(sampleUv + dy, vec2(0.001), vec2(0.999))).rgb +
          texture2D(tDiffuse, clamp(sampleUv - dy, vec2(0.001), vec2(0.999))).rgb
        ) * 0.25;
        vec3 detail = hdrCol - blur4;
        vec3 delta = clamp(detail * 0.62 * uIntensity, -hdrCol * 0.14, hdrCol * 0.18 + vec3(0.02));
        hdrCol = max(hdrCol + delta, vec3(0.0));
      }

      // Add volumetric sun-break crepuscular shafts in linear HDR BEFORE ACES Filmic tone mapping
      hdrCol += evalVolumetricSunShafts(sampleUv, jitter) * uIntensity;

      // Delicate backlit raindrop catchlight in linear HDR
      float crescent = clamp(-dropOffset.y * 5.0, 0.0, 1.0) * dropMask;
      hdrCol += mix(vec3(0.55, 0.72, 0.96), vec3(1.15, 0.80, 0.48), 0.45) * crescent * (0.20 + uLightning * 0.18);

      // Apply smooth eye-adaptation auto-exposure + gentle HDR soft-knee against lightning blowout
      hdrCol *= uExposure;
      float hdrLuma = dot(hdrCol, vec3(0.2126, 0.7152, 0.0722));
      if (hdrLuma > 3.2) {
        float softLuma = 3.2 + log2(1.0 + (hdrLuma - 3.2)) * 1.15;
        hdrCol *= softLuma / hdrLuma;
      }

      // ACES Filmic Tone Mapping + Crisp Storm Grade -> exact sRGB
      vec3 acesSrgb = acesFilmicStormGrade(hdrCol);

      // Atmospheric 1889 admiralty glass vignette
      float vig = 1.0 - smoothstep(0.50, 1.24, rNorm) * (0.30 * uIntensity);
      acesSrgb *= vig;

      // 1-LSB film dither to eliminate any sunset sky gradient banding
      float dither = (jitter - 0.5) / 255.0;
      acesSrgb = clamp(acesSrgb + dither * uIntensity, 0.0, 1.0);

      vec3 finalCol = mix(cadSrgb, acesSrgb, uIntensity);
      gl_FragColor = vec4(finalCol, 1.0);
    }
  `,
};

// ============================================================================
// 10. COMPLETE STORM ATMOSPHERE CONTROLLER (Sky + Cloud-Sea + Lightning + PMREM + Rain)
// ============================================================================

function buildBranchingLightningGeometry(THREE, seed = 1889) {
  const rng = makeRng(seed);
  const positions = [];
  const uvs = [];
  const indices = [];

  function addPolylineRibbon(points, baseWidth, tipWidth) {
    const baseVertex = positions.length / 3;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const v = i / Math.max(1, n - 1);
      const w = lerp(baseWidth, tipWidth, v);
      const p = points[i];
      positions.push(p.x - w, p.y, p.z, p.x + w, p.y, p.z);
      uvs.push(0, v, 1, v);
      if (i < n - 1) {
        const k = baseVertex + i * 2;
        indices.push(k, k + 1, k + 3, k, k + 3, k + 2);
      }
    }
  }

  // Main jagged thunderbolt channel plunging from storm canopy (+210m) straight into cloud-sea (-20m)
  const mainPts = [];
  const segs = 18;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const y = lerp(215, -20, u);
    if (i > 0 && i < segs) {
      cx += (rng() - 0.5) * 38;
      cz += (rng() - 0.5) * 14;
    }
    mainPts.push({ x: cx, y, z: cz });
  }
  addPolylineRibbon(mainPts, 6.4, 2.2);

  // 6 dramatic jagged sub-branches forking outward across the storm sky
  const forkStarts = [3, 5, 8, 10, 12, 14];
  for (let f = 0; f < forkStarts.length; f++) {
    const startIdx = forkStarts[f];
    const origin = mainPts[startIdx];
    const sideDir = (f % 2 === 0 ? 1 : -1) * (0.75 + rng() * 0.6);
    const branchPts = [{ x: origin.x, y: origin.y, z: origin.z }];
    let bx = origin.x;
    let by = origin.y;
    let bz = origin.z;
    const bSteps = 5 + Math.floor(rng() * 4);
    for (let s = 1; s <= bSteps; s++) {
      bx += sideDir * (16 + rng() * 18) + (rng() - 0.5) * 12;
      by -= 15 + rng() * 13;
      bz += (rng() - 0.5) * 10;
      branchPts.push({ x: bx, y: by, z: bz });
    }
    addPolylineRibbon(branchPts, 3.1, 0.5);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geom.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));
  return geom;
}

export function createStormAtmosphere({ THREE, scene, renderer, parentGroup, loadTextureQueued = null } = {}) {
  const isWebGL2 = Boolean(renderer?.capabilities?.isWebGL2);
  const canUseShaders = Boolean(
    THREE &&
    typeof THREE.ShaderMaterial === 'function' &&
    typeof THREE.GLSL3 !== 'undefined' &&
    (isWebGL2 || !renderer)
  );

  // Sun low on NW horizon breaking golden-copper through storm clouds (matches sunLight)
  const sunDir = new THREE.Vector3(-190, 56, -240).normalize();
  const lightningDir = new THREE.Vector3(0.65, 0.32, -0.68).normalize();
  const lightningPos = new THREE.Vector3(460, 45, -480);
  const windOffset = new THREE.Vector2(0, 0);
  const playerPos = new THREE.Vector3(0, 2, 110);
  const horizonColor = new THREE.Color(0x162034);
  const sunHorizonColor = new THREE.Color(0xc2541c);

  const cloudNoise3D = canUseShaders ? bakeCloudNoise3D(THREE, 64) : null;

  const skyDomeGroup = new THREE.Group();
  skyDomeGroup.name = 'NishitaStormSkyDome';

  const cloudSeaGroup = new THREE.Group();
  cloudSeaGroup.name = 'VolumetricCloudSea';

  const rainCurtainGroup = new THREE.Group();
  rainCurtainGroup.name = 'StormRainCurtain';

  if (parentGroup) {
    parentGroup.add(skyDomeGroup, cloudSeaGroup, rainCurtainGroup);
  }

  // --- A. ANALYTICAL NISHITA STORM SKY DOME + PHOTOGRAPHIC STORM SKY PANORAMA ---
  const dummyStormSkyTex = makeDummy2DTexture(THREE, [28, 40, 62, 255], false);
  const skyUniforms = {
    uCloudNoise: { value: cloudNoise3D },
    uStormSkyTex: { value: dummyStormSkyTex },
    uStormSkyReady: { value: 0.0 },
    uSunDir: { value: sunDir.clone() },
    uTime: { value: 0 },
    uWindOffset: { value: windOffset },
    uLightningDir: { value: lightningDir },
    uLightningIntensity: { value: 0 },
    uIncludeUpperClouds: { value: 1.0 },
  };

  let skyMesh = null;
  if (canUseShaders && cloudNoise3D) {
    const skyGeom = new THREE.SphereGeometry(1280, 40, 24);
    const skyMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SKY_VERT_GLSL3,
      fragmentShader: SKY_FRAG_GLSL3,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    skyMesh = new THREE.Mesh(skyGeom, skyMat);
    skyMesh.renderOrder = -20;
    skyMesh.frustumCulled = false;
    skyMesh.raycast = () => {};
    skyDomeGroup.add(skyMesh);
  } else {
    // Graceful fallback for minimal mock THREE environments
    const fallbackSky = new THREE.Mesh(
      new THREE.SphereGeometry(1180, 20, 12),
      new THREE.MeshBasicMaterial({ color: 0x162238, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    fallbackSky.raycast = () => {};
    skyDomeGroup.add(fallbackSky);
  }

  // --- B. BRANCHING HDR LIGHTNING BOLT VARIANTS ---
  const lightningBoltGroup = new THREE.Group();
  lightningBoltGroup.name = 'StormLightningBolts';
  skyDomeGroup.add(lightningBoltGroup);

  const lightningUniforms = {
    uIntensity: { value: 0 },
    uProgress: { value: 1 },
  };

  const lightningBoltMat = typeof THREE.ShaderMaterial === 'function'
    ? new THREE.ShaderMaterial({
      vertexShader: LIGHTNING_VERT,
      fragmentShader: LIGHTNING_FRAG,
      uniforms: lightningUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    : new THREE.MeshBasicMaterial({
      color: 0xd8eeff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });

  const boltVariants = [];
  for (let v = 0; v < 4; v++) {
    const boltGeom = buildBranchingLightningGeometry(THREE, 18890 + v * 733);
    const boltMesh = new THREE.Mesh(boltGeom, lightningBoltMat);
    boltMesh.visible = v === 0;
    boltMesh.raycast = () => {};
    boltMesh.renderOrder = -5;
    lightningBoltGroup.add(boltMesh);
    boltVariants.push(boltMesh);
  }
  lightningBoltGroup.position.copy(lightningPos);

  // --- C. VOLUMETRIC BILLOWING STORM CLOUD-SEA FLOOR ---
  const cloudSeaUniforms = {
    uCloudNoise: { value: cloudNoise3D },
    uSunDir: { value: sunDir.clone() },
    uTime: { value: 0 },
    uWindOffset: { value: windOffset },
    uLightningPos: { value: lightningPos },
    uLightningIntensity: { value: 0 },
    uPlayerPos: { value: playerPos },
    uBoilerGlow: { value: 1.0 },
    uHorizonColor: { value: horizonColor },
    uSunHorizonColor: { value: sunHorizonColor },
  };

  let cloudSeaMesh = null;
  if (canUseShaders && cloudNoise3D) {
    // High-coverage disk centered beneath the player at y = -13.0m (cloud-sea ceiling)
    const diskGeom = new THREE.CircleGeometry(1180, 64);
    diskGeom.rotateX(-Math.PI * 0.5);
    const cloudSeaMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: CLOUD_SEA_VERT_GLSL3,
      fragmentShader: CLOUD_SEA_FRAG_GLSL3,
      uniforms: cloudSeaUniforms,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    cloudSeaMesh = new THREE.Mesh(diskGeom, cloudSeaMat);
    cloudSeaMesh.position.set(0, -12.5, 0);
    cloudSeaMesh.renderOrder = -10;
    cloudSeaMesh.frustumCulled = false;
    cloudSeaMesh.raycast = () => {};
    cloudSeaGroup.add(cloudSeaMesh);
  } else {
    const fallbackPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x1b2940, roughness: 0.92 })
    );
    fallbackPlane.rotation.x = -Math.PI * 0.5;
    fallbackPlane.position.y = -22;
    fallbackPlane.raycast = () => {};
    cloudSeaGroup.add(fallbackPlane);
  }

  // --- D. SOFT VOLUMETRIC DRIFTING STRATUM CLOUD WISPS ---
  const cloudWisps = [];
  if (canUseShaders && cloudNoise3D) {
    const rng = makeRng(188911);
    const wispGeom = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
    const strataDefs = [
      { y: -11.5, count: 14, tint: new THREE.Color(0x3a4d6d), opacity: 0.42, scaleMin: 18, scaleMax: 34, speedMul: 0.58 },
      { y: -2.2, count: 10, tint: new THREE.Color(0x526787), opacity: 0.24, scaleMin: 14, scaleMax: 26, speedMul: 0.85 },
      { y: 9.5, count: 8, tint: new THREE.Color(0x7689a6), opacity: 0.17, scaleMin: 14, scaleMax: 24, speedMul: 1.12 },
    ];
    for (const st of strataDefs) {
      for (let i = 0; i < st.count; i++) {
        const seedVal = rng() * 10.0;
        const wispMat = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: WISP_VERT_GLSL3,
          fragmentShader: WISP_FRAG_GLSL3,
          uniforms: {
            uCloudNoise: { value: cloudNoise3D },
            uSunDir: { value: sunDir },
            uTime: cloudSeaUniforms.uTime,
            uOpacity: { value: st.opacity },
            uLightningIntensity: cloudSeaUniforms.uLightningIntensity,
            uTint: { value: st.tint },
            uSeed: { value: seedVal },
          },
          transparent: true,
          depthWrite: false,
          fog: false,
        });
        const m = new THREE.Mesh(wispGeom, wispMat);
        const angle = rng() * Math.PI * 2;
        const dist = 75 + rng() * 390;
        const s = lerp(st.scaleMin, st.scaleMax, rng());
        const by = st.y + (rng() - 0.5) * 2.4;
        m.position.set(Math.cos(angle) * dist, by, Math.sin(angle) * dist);
        m.scale.set(s * 1.45, s * 0.48, 1);
        m.renderOrder = -4;
        m.raycast = () => {};
        cloudSeaGroup.add(m);
        cloudWisps.push({
          mesh: m,
          baseY: by,
          speedMul: st.speedMul,
          bobPhase: rng() * Math.PI * 2,
        });
      }
    }
  }

  // --- E. 3D WIND-SLANTED STORM RAIN CURTAIN (1 Draw Call) ---
  const rainUniforms = {
    uTime: { value: 0 },
    uCameraPos: { value: new THREE.Vector3(0, 26, 162) },
    uWindDir: { value: new THREE.Vector3(-0.65, 0, -0.75) },
    uWindKnots: { value: 18.5 },
    uLightningIntensity: { value: 0 },
  };
  if (typeof THREE.InstancedBufferGeometry === 'function' && typeof THREE.ShaderMaterial === 'function') {
    const rainCount = 820;
    const baseQuad = new THREE.PlaneGeometry(1, 1);
    const instGeom = new THREE.InstancedBufferGeometry();
    instGeom.index = baseQuad.index;
    instGeom.attributes.position = baseQuad.attributes.position;
    instGeom.attributes.uv = baseQuad.attributes.uv;

    const offsets = new Float32Array(rainCount * 3);
    const speeds = new Float32Array(rainCount);
    const phases = new Float32Array(rainCount);
    const rng = makeRng(188977);
    for (let i = 0; i < rainCount; i++) {
      offsets[i * 3] = (rng() - 0.5) * 130;
      offsets[i * 3 + 1] = (rng() - 0.5) * 75;
      offsets[i * 3 + 2] = (rng() - 0.5) * 130;
      speeds[i] = rng();
      phases[i] = rng();
    }
    instGeom.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    instGeom.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
    instGeom.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    instGeom.instanceCount = rainCount;

    const rainMat = new THREE.ShaderMaterial({
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      uniforms: rainUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const rainMesh = new THREE.Mesh(instGeom, rainMat);
    rainMesh.frustumCulled = false;
    rainMesh.raycast = () => {};
    rainCurtainGroup.add(rainMesh);
  }

  // --- F. DYNAMIC PROCEDURAL PMREM IBL (Coupled to Storm Sky & Lightning Flashes) ---
  let pmremGenerator = null;
  let pmremScene = null;
  let pmremSkyUniforms = null;
  let ambientEnvRT = null;
  let lightningEnvRT = null;
  let lastLightningBakeTime = -10;
  let currentEnvMode = 'ambient';
  let activeIn3d = true;

  function initPmrem() {
    if (!renderer || !scene || typeof THREE.PMREMGenerator !== 'function' || !canUseShaders || !cloudNoise3D) {
      return;
    }
    try {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      pmremGenerator.compileCubemapShader?.();

      pmremScene = new THREE.Scene();
      pmremSkyUniforms = {
        uCloudNoise: { value: cloudNoise3D },
        uStormSkyTex: { value: dummyStormSkyTex },
        uStormSkyReady: { value: 0.0 },
        uSunDir: { value: sunDir.clone() },
        uTime: { value: 0 },
        uWindOffset: { value: new THREE.Vector2(0, 0) },
        uLightningDir: { value: lightningDir.clone() },
        uLightningIntensity: { value: 0 },
        uIncludeUpperClouds: { value: 0.0 }, // fast pure-Nishita + storm panorama for < 1.5ms bakes
      };

      const pmremSkyMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SKY_VERT_GLSL3,
        fragmentShader: SKY_FRAG_GLSL3,
        uniforms: pmremSkyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
      });
      const pmremSkySphere = new THREE.Mesh(new THREE.SphereGeometry(24, 24, 14), pmremSkyMat);
      pmremScene.add(pmremSkySphere);

      // Bake ambient golden-sunset tempest cubemap
      ambientEnvRT = pmremGenerator.fromScene(pmremScene, 0.035);
      // Pre-bake initial lightning-flash cubemap so the very first flash has zero hitch
      pmremSkyUniforms.uLightningIntensity.value = 1.05;
      lightningEnvRT = pmremGenerator.fromScene(pmremScene, 0.035);
      pmremSkyUniforms.uLightningIntensity.value = 0.0;

      if (activeIn3d) {
        scene.environment = ambientEnvRT.texture;
        if ('environmentIntensity' in scene) {
          scene.environmentIntensity = 1.08;
        }
      }
    } catch (_) {
      pmremGenerator = null;
    }
  }

  initPmrem();

  // Async photographic North Atlantic storm sky panorama hydration via 503-proof queue + immediate PMREM rebake
  if (THREE && typeof Image !== 'undefined' && canUseShaders) {
    const applyStormSkyTex = (tex) => {
      try {
        skyUniforms.uStormSkyTex.value = tex;
        skyUniforms.uStormSkyReady.value = 1.0;

        if (pmremGenerator && pmremScene && pmremSkyUniforms) {
          pmremSkyUniforms.uStormSkyTex.value = tex;
          pmremSkyUniforms.uStormSkyReady.value = 1.0;
          pmremSkyUniforms.uLightningIntensity.value = 0.0;
          const nextAmb = pmremGenerator.fromScene(pmremScene, 0.035);
          pmremSkyUniforms.uLightningIntensity.value = 1.05;
          const nextLight = pmremGenerator.fromScene(pmremScene, 0.035);
          pmremSkyUniforms.uLightningIntensity.value = 0.0;

          if (ambientEnvRT) ambientEnvRT.dispose?.();
          if (lightningEnvRT && lightningEnvRT !== ambientEnvRT) lightningEnvRT.dispose?.();
          ambientEnvRT = nextAmb;
          lightningEnvRT = nextLight;

          if (activeIn3d && scene) {
            scene.environment = (currentEnvMode === 'lightning' ? lightningEnvRT : ambientEnvRT).texture;
          }
        }
      } catch (_) {}
    };
    if (typeof loadTextureQueued === 'function') {
      loadTextureQueued('./assets/classics-v2/tex/storm_ocean_sky.webp', {
        srgb: true,
        flipY: true,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        anisotropy: Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4),
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        onLoad: applyStormSkyTex,
      });
    } else {
      const stormImg = new Image();
      stormImg.crossOrigin = 'anonymous';
      stormImg.onload = () => {
        try {
          const tex = new THREE.Texture(stormImg);
          if ('colorSpace' in tex && THREE.SRGBColorSpace !== undefined) {
            tex.colorSpace = THREE.SRGBColorSpace;
          }
          tex.flipY = true;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
          tex.generateMipmaps = true;
          tex.needsUpdate = true;
          applyStormSkyTex(tex);
        } catch (_) {}
      };
      stormImg.src = './assets/classics-v2/tex/storm_ocean_sky.webp';
    }
  }

  function rebakeLightningPmrem(elapsedTime) {
    if (!pmremGenerator || !pmremScene || !pmremSkyUniforms) return;
    if (elapsedTime - lastLightningBakeTime < 1.6) return;
    lastLightningBakeTime = elapsedTime;
    try {
      pmremSkyUniforms.uLightningDir.value.copy(lightningDir);
      pmremSkyUniforms.uLightningIntensity.value = 1.05;
      const nextRT = pmremGenerator.fromScene(pmremScene, 0.035);
      if (lightningEnvRT && lightningEnvRT !== ambientEnvRT) {
        lightningEnvRT.dispose?.();
      }
      lightningEnvRT = nextRT;
    } catch (_) {
      // Keep existing pre-baked lightningEnvRT
    }
  }

  // --- G. LIGHTNING STATE MACHINE ---
  let lightningTimer = 3.2;
  let lightningFlash = 0;
  let lightningProgress = 1;
  let activeBoltIdx = 0;
  let lastLightningOutput = 0;

  function setMode3d(is3d) {
    activeIn3d = Boolean(is3d);
    skyDomeGroup.visible = activeIn3d;
    cloudSeaGroup.visible = activeIn3d;
    rainCurtainGroup.visible = activeIn3d;

    if (scene) {
      if (activeIn3d && ambientEnvRT) {
        scene.environment = (currentEnvMode === 'lightning' && lightningEnvRT)
          ? lightningEnvRT.texture
          : ambientEnvRT.texture;
        if ('environmentIntensity' in scene) {
          scene.environmentIntensity = 1.25;
        }
      } else {
        scene.environment = null;
      }
    }
  }

  function update({
    dt = 1 / 60,
    elapsed = 0,
    playerX = 0,
    playerY = 2,
    playerZ = 110,
    windFwdX = -0.65,
    windFwdZ = -0.75,
    windKnots = 18.5,
    overcharged = false,
    cameraPos = null,
  } = {}) {
    if (!activeIn3d) {
      lastLightningOutput = 0;
      return { lightningIntensity: 0, lightningPos };
    }

    // Scroll volumetric cloud-sea with live storm wind
    const driftSpeed = windKnots * 0.62 * dt;
    windOffset.x -= windFwdX * driftSpeed;
    windOffset.y -= windFwdZ * driftSpeed;

    skyUniforms.uTime.value = elapsed;
    cloudSeaUniforms.uTime.value = elapsed;
    rainUniforms.uTime.value = elapsed;
    rainUniforms.uWindDir.value.set(windFwdX, 0, windFwdZ);
    rainUniforms.uWindKnots.value = windKnots;

    playerPos.set(playerX, playerY, playerZ);
    cloudSeaUniforms.uBoilerGlow.value = overcharged ? 1.85 : 1.05;

    // Keep sky dome & volumetric cloud-sea disk centered around player so horizon never ends
    skyDomeGroup.position.set(playerX, 0, playerZ);
    if (cloudSeaMesh) {
      cloudSeaMesh.position.set(playerX, -12.5, playerZ);
    }

    if (cameraPos) {
      rainUniforms.uCameraPos.value.copy(cameraPos);
    } else {
      rainUniforms.uCameraPos.value.set(playerX, playerY + 18, playerZ + 40);
    }

    // Drift volumetric stratum wisps
    const wispStep = windKnots * 0.44 * dt;
    for (let i = 0; i < cloudWisps.length; i++) {
      const cw = cloudWisps[i];
      cw.mesh.position.x += windFwdX * wispStep * cw.speedMul;
      cw.mesh.position.z += windFwdZ * wispStep * cw.speedMul;
      cw.mesh.position.y = cw.baseY + Math.sin(elapsed * 0.72 + cw.bobPhase) * 0.6;
      if (cw.mesh.position.x - playerX > 480) cw.mesh.position.x -= 960;
      if (cw.mesh.position.x - playerX < -480) cw.mesh.position.x += 960;
      if (cw.mesh.position.z - playerZ > 480) cw.mesh.position.z -= 960;
      if (cw.mesh.position.z - playerZ < -480) cw.mesh.position.z += 960;
    }

    // Branching Storm Lightning Cycle + Dynamic PMREM IBL Coupling
    lightningTimer -= dt;
    if (lightningTimer <= 0) {
      lightningFlash = 1.0;
      lightningProgress = 0.55;
      lightningTimer = 4.6 + (Math.sin(elapsed * 2.91 + 0.7) * 0.5 + 0.5) * 4.4;

      // Bias bolts toward the dramatic northern/flanking storm-wall arc so players regularly witness forks!
      const boltAngle = -Math.PI * 0.5 + Math.sin(elapsed * 1.13 + 0.4) * 0.75;
      const boltDist = 470;
      const bx = Math.cos(boltAngle) * boltDist;
      const bz = Math.sin(boltAngle) * boltDist;

      lightningBoltGroup.position.set(bx, 0, bz);
      lightningBoltGroup.rotation.y = Math.atan2(-bx, -bz);
      lightningPos.set(playerX + bx, 20, playerZ + bz);
      lightningDir.set(bx, 155, bz).normalize();

      activeBoltIdx = (activeBoltIdx + 1) % boltVariants.length;
      for (let i = 0; i < boltVariants.length; i++) {
        boltVariants[i].visible = i === activeBoltIdx;
      }

      // Re-bake directional lightning PMREM cubemap cleanly once on bolt onset!
      rebakeLightningPmrem(elapsed);
    }

    let flicker = 0;
    if (lightningFlash > 0) {
      lightningFlash = Math.max(0, lightningFlash - dt * 2.7);
      lightningProgress = Math.min(1.0, lightningProgress + dt * 24.0);
      // Realistic stepped double-restrike flicker profile
      if (lightningFlash > 0.78) {
        flicker = 1.0;
      } else if (lightningFlash > 0.62) {
        flicker = 0.28;
      } else if (lightningFlash > 0.44) {
        flicker = 0.92;
      } else {
        flicker = lightningFlash / 0.44;
      }
    }

    lastLightningOutput = flicker;
    skyUniforms.uLightningIntensity.value = flicker;
    cloudSeaUniforms.uLightningIntensity.value = flicker;
    rainUniforms.uLightningIntensity.value = flicker;
    lightningUniforms.uIntensity.value = flicker;
    lightningUniforms.uProgress.value = lightningProgress;
    if ('opacity' in lightningBoltMat) {
      lightningBoltMat.opacity = flicker * 0.95;
    }

    // Pulse & switch PMREM environment map during lightning flashes so all brass & wet decks flare!
    if (scene && ambientEnvRT) {
      if (flicker > 0.08 && lightningEnvRT) {
        if (currentEnvMode !== 'lightning') {
          scene.environment = lightningEnvRT.texture;
          currentEnvMode = 'lightning';
        }
        if ('environmentIntensity' in scene) {
          scene.environmentIntensity = 1.08 + flicker * 0.88;
        }
      } else {
        if (currentEnvMode !== 'ambient') {
          scene.environment = ambientEnvRT.texture;
          currentEnvMode = 'ambient';
        }
        if ('environmentIntensity' in scene) {
          scene.environmentIntensity = 1.08;
        }
      }
    }

    return {
      lightningIntensity: flicker,
      lightningPos,
      lightningDir,
    };
  }

  // Helper to spawn soft volumetric cloud-surf collars around basalt sky-spires where they pierce y = -12.5m
  const rockCollarGroup = new THREE.Group();
  rockCollarGroup.name = 'SkyRockCloudCollars';
  cloudSeaGroup.add(rockCollarGroup);

  function setRockMistCollars(obstacles = []) {
    while (rockCollarGroup.children.length > 0) {
      rockCollarGroup.remove(rockCollarGroup.children[0]);
    }
    if (!canUseShaders || !cloudNoise3D || !Array.isArray(obstacles)) return;
    const collarGeom = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
    const collarTint = new THREE.Color(0x55647c);
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const ox = Number.isFinite(o?.x) ? o.x : 0;
      const oz = Number.isFinite(o?.z) ? o.z : 0;
      const rad = Math.max(8, Number.isFinite(o?.radius) ? o.radius : 22);
      for (let c = 0; c < 3; c++) {
        const ang = (c / 3) * Math.PI * 2 + i * 0.9;
        const mat = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: WISP_VERT_GLSL3,
          fragmentShader: WISP_FRAG_GLSL3,
          uniforms: {
            uCloudNoise: { value: cloudNoise3D },
            uSunDir: { value: sunDir },
            uTime: cloudSeaUniforms.uTime,
            uOpacity: { value: 0.62 },
            uLightningIntensity: cloudSeaUniforms.uLightningIntensity,
            uTint: { value: collarTint },
            uSeed: { value: i * 1.7 + c * 3.1 },
          },
          transparent: true,
          depthWrite: false,
          fog: false,
        });
        const m = new THREE.Mesh(collarGeom, mat);
        m.position.set(ox + Math.cos(ang) * rad * 0.58, -11.4 + (c % 2) * 1.3, oz + Math.sin(ang) * rad * 0.58);
        m.scale.set(rad * 1.35, rad * 0.42, 1);
        m.renderOrder = -3;
        m.raycast = () => {};
        rockCollarGroup.add(m);
      }
    }
  }

  return {
    skyDomeGroup,
    cloudSeaGroup,
    rainCurtainGroup,
    sunDir,
    cloudNoise3D,
    setRockMistCollars,
    setMode3d,
    update,
    getLightningIntensity: () => lastLightningOutput,
  };
}

// ============================================================================
// 11. VOLUMETRIC BROADSIDE CANNON-SMOKE & MUZZLE-FLASH POOL FACTORY
// ============================================================================

export function createBroadsidePlumePool({ THREE, parentGroup, sunDir } = {}) {
  const pool = [];
  const MAX_PLUMES = 72;
  const canUseShader = Boolean(THREE && typeof THREE.ShaderMaterial === 'function');
  const quadGeom = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
  const sharedSunDir = sunDir ? sunDir.clone() : new THREE.Vector3(-0.6, 0.25, -0.75).normalize();
  const rng = makeRng(188955);

  const plumeGroup = new THREE.Group();
  plumeGroup.name = 'VolumetricBroadsidePlumes';
  if (parentGroup) parentGroup.add(plumeGroup);

  for (let i = 0; i < MAX_PLUMES; i++) {
    let mat;
    let uniforms = null;
    if (canUseShader) {
      uniforms = {
        uAge: { value: 0 },
        uOpacity: { value: 0 },
        uSeed: { value: rng() },
        uMode: { value: 0 },
        uColor: { value: new THREE.Color(0xc5cbd6) },
        uEmberColor: { value: new THREE.Color(0xffa038) },
        uSunDir: { value: sharedSunDir },
        uLightningIntensity: { value: 0 },
      };
      mat = new THREE.ShaderMaterial({
        vertexShader: SMOKE_VERT,
        fragmentShader: SMOKE_FRAG,
        uniforms,
        transparent: true,
        depthWrite: false,
        fog: false,
      });
    } else {
      mat = new THREE.MeshBasicMaterial({
        color: 0xc5cbd6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
    }

    const mesh = new THREE.Mesh(quadGeom, mat);
    mesh.visible = false;
    mesh.raycast = () => {};
    plumeGroup.add(mesh);

    pool.push({
      mesh,
      mat,
      uniforms,
      active: false,
      isFlash: false,
      age: 0,
      life: 1.0,
      vx: 0,
      vy: 0,
      vz: 0,
      drag: 1.8,
      windFactor: 0.45,
      startScale: 1.0,
      endScale: 4.5,
      startOpacity: 0.75,
    });
  }

  let cursor = 0;

  function spawnPlume({
    x, y, z,
    vx = 0, vy = 0, vz = 0,
    isFlash = false,
    color = 0xc2c9d4,
    emberColor = 0xffa838,
    life = 1.6,
    startScale = 1.1,
    endScale = 5.4,
    startOpacity = 0.72,
    drag = 2.0,
    windFactor = 0.55,
  }) {
    let chosen = null;
    for (let a = 0; a < MAX_PLUMES; a++) {
      const idx = (cursor + a) % MAX_PLUMES;
      if (!pool[idx].active) {
        chosen = pool[idx];
        cursor = (idx + 1) % MAX_PLUMES;
        break;
      }
    }
    if (!chosen) {
      chosen = pool[cursor];
      cursor = (cursor + 1) % MAX_PLUMES;
    }

    chosen.active = true;
    chosen.isFlash = Boolean(isFlash);
    chosen.age = 0;
    chosen.life = Math.max(0.08, life);
    chosen.vx = vx;
    chosen.vy = vy;
    chosen.vz = vz;
    chosen.drag = drag;
    chosen.windFactor = windFactor;
    chosen.startScale = startScale;
    chosen.endScale = endScale;
    chosen.startOpacity = startOpacity;

    chosen.mesh.position.set(x, y, z);
    chosen.mesh.scale.setScalar(startScale);
    chosen.mesh.visible = true;
    chosen.mesh.renderOrder = isFlash ? 8 : 5;

    if (chosen.uniforms) {
      chosen.uniforms.uAge.value = 0;
      chosen.uniforms.uOpacity.value = startOpacity;
      chosen.uniforms.uMode.value = isFlash ? 1.0 : 0.0;
      chosen.uniforms.uColor.value.setHex(color);
      chosen.uniforms.uEmberColor.value.setHex(emberColor);
      chosen.mat.blending = isFlash ? THREE.AdditiveBlending : THREE.NormalBlending;
    } else if (chosen.mat.color) {
      chosen.mat.color.setHex(isFlash ? emberColor : color);
      chosen.mat.opacity = startOpacity;
    }
  }

  function update({ dt = 1 / 60, windFwdX = 0, windFwdZ = 0, windKnots = 18.5, lightningIntensity = 0, isCad = false } = {}) {
    const windVelX = windFwdX * windKnots * 0.52;
    const windVelZ = windFwdZ * windKnots * 0.52;

    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const u = clamp(p.age / p.life, 0, 1);
      const damp = Math.exp(-p.drag * dt);
      p.vx = lerp(p.vx * damp, windVelX * p.windFactor, clamp(dt * 1.4, 0, 1));
      p.vz = lerp(p.vz * damp, windVelZ * p.windFactor, clamp(dt * 1.4, 0, 1));
      p.vy *= damp;

      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;

      const grow = 1.0 - Math.pow(1.0 - u, 2.2);
      const sc = lerp(p.startScale, p.endScale, grow);
      p.mesh.scale.setScalar(sc);

      const fade = p.isFlash
        ? Math.pow(1.0 - u, 1.8)
        : Math.sin(Math.min(1.0, u * 5.0) * Math.PI * 0.5) * Math.pow(1.0 - u, 1.55);
      const alpha = clamp(p.startOpacity * fade * (isCad ? 0.35 : 1.0), 0, 1);

      if (p.uniforms) {
        p.uniforms.uAge.value = u;
        p.uniforms.uOpacity.value = alpha;
        p.uniforms.uLightningIntensity.value = lightningIntensity;
      } else {
        p.mat.opacity = alpha;
      }
    }
  }

  return {
    group: plumeGroup,
    spawnPlume,
    update,
  };
}
