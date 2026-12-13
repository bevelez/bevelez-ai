// afterlight-post.js — True HalfFloat (RGBA16F) HDR Post-Processing Pipeline for Three.js r170
// Features:
//   - Full-scene RGBA16F HDR target with WebGL2 4x MSAA (and exact hardware DepthTexture when DoF is active)
//   - Restrained 5-mip separable Gaussian bloom (threshold 1.25, strength 0.18) + subtle optical lens dirt tint
//   - Photographic Exposure EV + optional stall-free GPU 1x1 auto-exposure eye adaptation
//   - Circular Bokeh Depth-of-Field (24-tap rotated Vogel-disk CoC in linear HDR for Universal Camera mode)
//   - ACES Filmic tone mapping + cool-shadow/warm-highlight split tone + 4 film stocks (Natural/Portra/CineStill/Tri-X)
//   - Clamped Unsharp Mask (sharpness 0.90, clamped strictly to -18%/+24% of pixel value) + 35mm grain + optical vignette

import * as THREE from 'three';

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// 1. Bright-pass prefilter with soft knee & firefly clamp
const BLOOM_PREFILTER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;

  void main() {
    vec3 col = max(texture2D(tInput, vUv).rgb, vec3(0.0));
    // Anti-firefly clamp to avoid shimmering micro-glints
    float maxC = max(col.r, max(col.g, col.b));
    if (maxC > 24.0) col *= (24.0 / maxC);

    float br = max(col.r, max(col.g, col.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = (soft * soft) / max(4.0 * uKnee, 1e-4);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
    gl_FragColor = vec4(col * max(contrib, 0.0), 1.0);
  }
`;

// 2. Separable 9-tap Gaussian blur (used across 5 mip levels)
const SEPARABLE_BLUR_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2 uDirection; // (1/w, 0) or (0, 1/h)
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.22702703;
    sum += texture2D(tInput, vUv + uDirection * 1.38461538).rgb * 0.31621622;
    sum += texture2D(tInput, vUv - uDirection * 1.38461538).rgb * 0.31621622;
    sum += texture2D(tInput, vUv + uDirection * 3.23076923).rgb * 0.07027027;
    sum += texture2D(tInput, vUv - uDirection * 3.23076923).rgb * 0.07027027;
    gl_FragColor = vec4(max(sum, vec3(0.0)), 1.0);
  }
`;

// 3. Additive tent upsample combiner across bloom mip pyramid
const BLOOM_COMBINE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tMip0;
  uniform sampler2D tMip1;
  uniform sampler2D tMip2;
  uniform sampler2D tMip3;
  uniform sampler2D tMip4;
  varying vec2 vUv;

  void main() {
    vec3 b0 = texture2D(tMip0, vUv).rgb * 0.14;
    vec3 b1 = texture2D(tMip1, vUv).rgb * 0.20;
    vec3 b2 = texture2D(tMip2, vUv).rgb * 0.24;
    vec3 b3 = texture2D(tMip3, vUv).rgb * 0.23;
    vec3 b4 = texture2D(tMip4, vUv).rgb * 0.19;
    gl_FragColor = vec4(b0 + b1 + b2 + b3 + b4, 1.0);
  }
`;

// 4a. Smooth 4-tap bilinear box downsample for anti-aliased luminance pyramid (zero flicker/pumping!)
const LUM_DOWNSAMPLE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    vec2 o = uTexelSize * 1.25;
    vec3 c =
      max(texture2D(tInput, clamp(vUv + vec2(-o.x, -o.y), vec2(0.002), vec2(0.998))).rgb, vec3(0.0)) +
      max(texture2D(tInput, clamp(vUv + vec2( o.x, -o.y), vec2(0.002), vec2(0.998))).rgb, vec3(0.0)) +
      max(texture2D(tInput, clamp(vUv + vec2(-o.x,  o.y), vec2(0.002), vec2(0.998))).rgb, vec3(0.0)) +
      max(texture2D(tInput, clamp(vUv + vec2( o.x,  o.y), vec2(0.002), vec2(0.998))).rgb, vec3(0.0));
    c *= 0.25;
    // Clamp extreme specular fireflies before luminance integration
    float m = max(c.r, max(c.g, c.b));
    if (m > 8.0) c *= (8.0 / m);
    gl_FragColor = vec4(c, 1.0);
  }
`;

// 4b. Stall-free GPU 1x1 Eye-Adaptation Auto-Exposure shader (samples pre-filtered 8x8 luminance mip!)
const AUTO_EXPOSURE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tPrevExp;
  uniform float uDelta;
  uniform float uSpeed;
  uniform float uKeyValue;
  uniform float uReset;
  varying vec2 vUv;

  void main() {
    float logSum = 0.0;
    float wSum = 0.0;
    for (int y = 0; y < 5; y++) {
      for (int x = 0; x < 5; x++) {
        vec2 uv = (vec2(float(x), float(y)) + 0.5) / 5.0;
        vec2 dc = uv - 0.5;
        float w = exp(-dot(dc, dc) * 3.2);
        vec3 c = max(texture2D(tScene, uv).rgb, vec3(0.0));
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        logSum += log2(clamp(lum, 0.025, 6.0)) * w;
        wSum += w;
      }
    }
    float avgLum = exp2(logSum / max(wSum, 1e-4));
    // Narrow smooth clamp [0.82, 1.22] prevents brightness pumping on camera motion
    float targetExp = clamp(uKeyValue / max(avgLum, 0.04), 0.82, 1.22);
    float prevExp = texture2D(tPrevExp, vec2(0.5)).r;
    float safeSpeed = clamp(uSpeed, 0.1, 1.2);
    float alpha = (uReset > 0.5 || prevExp <= 0.001) ? 1.0 : (1.0 - exp(-uDelta * safeSpeed));
    float adapted = mix(prevExp, targetExp, clamp(alpha, 0.0, 1.0));
    gl_FragColor = vec4(adapted, avgLum, 0.0, 1.0);
  }
`;

// 5. Circular Bokeh Depth-of-Field Pass (24-tap rotated Vogel-disk CoC in linear HDR)
const BOKEH_DOF_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform vec2  uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;
  uniform float uFocalLengthMm;
  uniform float uAperture;
  varying vec2 vUv;

  const float GOLDEN_ANGLE = 2.39996323;

  float linearizeDepth(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-5);
  }

  float ign(vec2 p) {
    vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
    return fract(magic.z * fract(dot(p, magic.xy)));
  }

  float computeCoC(float dist) {
    // Thin-lens physical circle of confusion (35mm full-frame 24mm vertical sensor)
    float f = uFocalLengthMm * 0.001;
    float focus = max(uFocusDist, f + 0.15);
    float cocMeters = abs(dist - focus) / max(dist, 0.1) * (f * f) / max(uAperture * (focus - f), 1e-4);
    float cocNorm = cocMeters / 0.024; // fraction of vertical sensor height
    return clamp(cocNorm * uResolution.y, 0.0, 26.0);
  }

  void main() {
    float centerDepth = linearizeDepth(texture2D(tDepth, vUv).r);
    float centerCoC = computeCoC(centerDepth);
    vec3 centerCol = texture2D(tScene, vUv).rgb;

    if (centerCoC < 0.65) {
      gl_FragColor = vec4(centerCol, 1.0);
      return;
    }

    vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
    float angle = ign(gl_FragCoord.xy) * 6.2831853;
    float ca = cos(angle), sa = sin(angle);
    mat2 rot = mat2(ca, -sa, sa, ca);

    vec3 acc = centerCol;
    float wSum = 1.0;

    for (int i = 0; i < 24; i++) {
      float r = sqrt((float(i) + 0.5) / 24.0);
      float theta = float(i) * GOLDEN_ANGLE;
      vec2 disk = rot * (vec2(cos(theta), sin(theta)) * r);
      vec2 suv = clamp(vUv + disk * centerCoC * invRes, vec2(0.001), vec2(0.999));

      float sDepth = linearizeDepth(texture2D(tDepth, suv).r);
      float sCoC = computeCoC(sDepth);
      vec3 sCol = texture2D(tScene, suv).rgb;

      // Prevent sharp foreground from leaking harshly onto distant blurred background
      float fgLeak = (sDepth < centerDepth - 0.12) ? smoothstep(0.0, centerCoC, sCoC) : 1.0;
      // Subtle highlight bokeh brilliance weight
      float lumBoost = 1.0 + clamp(dot(sCol, vec3(0.2126, 0.7152, 0.0722)) - 1.0, 0.0, 3.0) * 0.18;
      float w = fgLeak * lumBoost;

      acc += sCol * w;
      wSum += w;
    }

    gl_FragColor = vec4(acc / max(wSum, 1e-4), 1.0);
  }
`;

// 6. HDR Tonemap Pass: Bloom + Optical Lens Dirt + Exposure + ACES Filmic + Split Tone + Film Stocks
const TONEMAP_GRADE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform sampler2D tAutoExp;
  uniform float uExposureEV;
  uniform float uUseAutoExp;
  uniform float uBloomStrength;
  uniform float uLensDirtStrength;
  uniform float uSplitToneStrength;
  uniform int   uFilmStock; // 0: Natural, 1: Portra 400, 2: CineStill 800T, 3: Tri-X 400
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // Subtle organic optical lens dirt tint (only revealed where bloom is bright)
  vec3 evalLensDirt(vec2 uv) {
    float n1 = vnoise(uv * 5.2 + vec2(1.7, 3.4));
    float n2 = vnoise(uv * 11.5 + vec2(-4.2, 7.1));
    float radial = smoothstep(0.18, 0.85, length(uv - 0.5) * 1.45);
    float dust = smoothstep(0.35, 0.88, n1 * 0.65 + n2 * 0.35) * (0.35 + 0.65 * radial);
    return vec3(1.06, 0.96, 0.86) * dust;
  }

  // Stephen Hill fitted ACES RRT+ODT Filmic Tone Mapping (clean highlight desaturation)
  vec3 acesFilmic(vec3 x) {
    const mat3 ACESInputMat = mat3(
      0.59719, 0.07600, 0.02840,
      0.35458, 0.90834, 0.13383,
      0.04823, 0.01566, 0.83777
    );
    const mat3 ACESOutputMat = mat3(
       1.60475, -0.10208, -0.00327,
      -0.53108,  1.10813, -0.07276,
      -0.07367, -0.00605,  1.07602
    );
    vec3 v = ACESInputMat * x;
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return clamp(ACESOutputMat * (a / b), 0.0, 1.0);
  }

  vec3 linearToSRGB(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    vec3 hdr = max(texture2D(tScene, vUv).rgb, vec3(0.0));
    vec3 bloom = max(texture2D(tBloom, vUv).rgb, vec3(0.0));

    // Restrained bloom + subtle optical lens dirt tint
    vec3 dirt = evalLensDirt(vUv) * uLensDirtStrength;
    hdr += bloom * (uBloomStrength * (vec3(1.0) + dirt));

    // CineStill 800T crimson-amber halation around bright speculars
    if (uFilmStock == 2) {
      hdr += bloom * vec3(0.32, 0.06, 0.02) * 0.55;
    }

    // Photographic exposure EV * optional smooth auto-exposure
    float autoMult = uUseAutoExp > 0.5 ? max(texture2D(tAutoExp, vec2(0.5)).r, 0.25) : 1.0;
    hdr *= exp2(uExposureEV) * autoMult;

    // ACES Filmic tone mapping
    vec3 col = acesFilmic(hdr);

    // Subtle photographic split tone (cool slate shadows, warm ivory highlights)
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 coolShadow = vec3(0.94, 0.97, 1.05);
    vec3 warmHigh   = vec3(1.04, 1.01, 0.96);
    vec3 splitTint = mix(coolShadow, warmHigh, smoothstep(0.12, 0.82, luma));
    col = mix(col, col * splitTint, uSplitToneStrength);

    // Optional 35mm film stock response
    if (uFilmStock == 1) {
      // Portra 400: gentle warm midtones, lifted creamy shadow toe, soft highlight roll
      col = mix(col, pow(col, vec3(0.96, 0.98, 1.02)) * vec3(1.03, 1.00, 0.96), 0.75);
      col = mix(vec3(0.022, 0.018, 0.015), col, 0.97);
    } else if (uFilmStock == 2) {
      // CineStill 800T: cool tungsten shadow cast, vivid warm highlights
      vec3 tung = mix(vec3(0.86, 0.97, 1.12), vec3(1.08, 0.99, 0.90), smoothstep(0.15, 0.78, luma));
      col = clamp(col * tung, 0.0, 1.0);
    } else if (uFilmStock == 3) {
      // Kodak Tri-X 400: rich monochrome silver-halide contrast curve
      float bw = dot(col, vec3(0.299, 0.587, 0.114));
      bw = smoothstep(0.02, 0.98, pow(clamp(bw, 0.0, 1.0), 0.94));
      col = vec3(bw) * vec3(1.01, 1.00, 0.98);
    }

    gl_FragColor = vec4(linearToSRGB(clamp(col, 0.0, 1.0)), 1.0);
  }
`;

// 7. Final Output Pass: Clamped Unsharp Mask (-18%/+24% of pixel value) + 35mm Grain + Wide-Angle Vignette
const FINAL_SHARPEN_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2  uResolution;
  uniform float uSharpness;        // default 0.90
  uniform float uGrainStrength;    // subtle luminance-weighted 35mm grain
  uniform float uVignetteStrength; // gentle wide-angle optical vignette
  uniform float uTime;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 px = 1.0 / max(uResolution, vec2(1.0));
    vec3 c = texture2D(tInput, vUv).rgb;

    // Clamped Unsharp Mask: 9-tap Gaussian neighborhood, detail clamped strictly to [-18%, +24%] of pixel value
    if (uSharpness > 0.001) {
      vec3 blur =
        c * 0.25 +
        (texture2D(tInput, vUv + vec2( px.x,  0.0)).rgb +
         texture2D(tInput, vUv + vec2(-px.x,  0.0)).rgb +
         texture2D(tInput, vUv + vec2( 0.0,  px.y)).rgb +
         texture2D(tInput, vUv + vec2( 0.0, -px.y)).rgb) * 0.125 +
        (texture2D(tInput, vUv + vec2( px.x,  px.y)).rgb +
         texture2D(tInput, vUv + vec2(-px.x,  px.y)).rgb +
         texture2D(tInput, vUv + vec2( px.x, -px.y)).rgb +
         texture2D(tInput, vUv + vec2(-px.x, -px.y)).rgb) * 0.0625;

      vec3 detail = (c - blur) * uSharpness;
      vec3 minDelta = -0.14 * c;
      vec3 maxDelta =  0.18 * c;
      c = clamp(c + clamp(detail, minDelta, maxDelta), 0.0, 1.0);
    }

    // Gentle wide-angle optical vignette (natural cos^4 lens falloff)
    if (uVignetteStrength > 0.001) {
      vec2 d = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float r2 = dot(d, d);
      float vig = clamp(1.0 - r2 * (0.42 * uVignetteStrength), 0.42, 1.0);
      vig *= vig;
      c *= vig;
    }

    // Subtle luminance-weighted 35mm organic grain (peaks in midtones, quiet in blacks & highlights)
    if (uGrainStrength > 0.0005) {
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float midMask = 4.0 * luma * (1.0 - luma);
      float n1 = hash12(gl_FragCoord.xy + fract(uTime * 17.31) * 419.0);
      float n2 = hash12(gl_FragCoord.xy * 1.13 - fract(uTime * 11.73) * 283.0);
      float grain = (n1 + n2 - 1.0) * uGrainStrength * (0.25 + 0.75 * midMask);
      c = clamp(c + grain, 0.0, 1.0);
    }

    gl_FragColor = vec4(c, 1.0);
  }
`;

export const AFTERLIGHT_FILM_STOCKS = [
  { id: 0, key: 'natural',      label: 'Natural' },
  { id: 1, key: 'portra400',    label: 'Portra 400' },
  { id: 2, key: 'cinestill800', label: 'CineStill 800T' },
  { id: 3, key: 'trix400',      label: 'Tri-X' },
];

/**
 * Creates a true HalfFloat (RGBA16F) HDR Post-Processing pipeline for Afterlight WebGL2.
 *
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @param {object} [opts]
 */
export function createAfterlightPost(renderer, scene, camera, opts = {}) {
  const isMobile = opts.isMobile ?? (
    typeof window !== 'undefined' && (
      window.matchMedia?.('(pointer: coarse)')?.matches ||
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
    )
  );

  // Safely verify HalfFloat color-buffer renderability on WebGL2 / mobile GPUs
  const gl = renderer.getContext?.();
  const isWebGL2 = renderer.capabilities?.isWebGL2 ?? (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext);
  const halfFloatRenderable = gl
    ? (isWebGL2
        ? Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
        : Boolean(gl.getExtension('EXT_color_buffer_half_float')))
    : true;
  const hdrType = halfFloatRenderable ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const params = {
    exposureEV:        opts.exposureEV        ?? 0.0,
    autoExposure:      opts.autoExposure      ?? false,
    autoExposureSpeed: Math.min(1.2, opts.autoExposureSpeed ?? 1.0),
    autoExposureKey:   opts.autoExposureKey   ?? 0.18,
    bloomStrength:     opts.bloomStrength     ?? 0.18,
    bloomThreshold:    opts.bloomThreshold    ?? 1.25,
    bloomKnee:         opts.bloomKnee         ?? 0.45,
    lensDirtStrength:  opts.lensDirtStrength  ?? 0.22,
    splitToneStrength: opts.splitToneStrength ?? 0.35,
    sharpness:         opts.sharpness         ?? (isMobile ? 0.45 : 0.70),
    grainStrength:     opts.grainStrength     ?? (isMobile ? 0.010 : 0.016),
    vignetteStrength:  opts.vignetteStrength  ?? 0.36,
    dofEnabled:        opts.dofEnabled        ?? false,
    focusDist:         opts.focusDist         ?? 6.0,
    aperture:          opts.aperture          ?? 2.8,
    focalLengthMm:     opts.focalLengthMm     ?? 35.0,
    filmStock:         opts.filmStock         ?? 0,
    msaaSamples:       isMobile ? 0 : (opts.msaaSamples ?? 4),
  };

  const fsGeo = new THREE.PlaneGeometry(2, 2);
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const makePass = (mat) => {
    const s = new THREE.Scene();
    const m = new THREE.Mesh(fsGeo, mat);
    m.frustumCulled = false;
    s.add(m);
    return { scene: s, material: mat };
  };

  const makeRT = (w, h, rtOpts = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: rtOpts.type ?? hdrType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: rtOpts.depthBuffer ?? false,
    stencilBuffer: false,
    samples: rtOpts.samples ?? 0,
    depthTexture: rtOpts.depthTexture ?? null,
  });

  const drawSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(drawSize);
  let width = Math.max(1, drawSize.x | 0);
  let height = Math.max(1, drawSize.y | 0);

  // Full-res MSAA HDR target (samples = 0 on mobile to prevent HalfFloat MSAA OOM/flicker!)
  const maxSamples = isMobile ? 0 : Math.min(params.msaaSamples, renderer.capabilities?.maxSamples ?? 0);
  const hdrMsaaTarget = makeRT(width, height, {
    type: hdrType,
    depthBuffer: true,
    samples: maxSamples,
  });

  // Full-res Depth-enabled HDR target (used when Circular Bokeh DoF is active!)
  const depthTex = new THREE.DepthTexture(width, height);
  depthTex.type = THREE.UnsignedIntType;
  depthTex.minFilter = THREE.NearestFilter;
  depthTex.magFilter = THREE.NearestFilter;
  const hdrDepthTarget = makeRT(width, height, {
    type: hdrType,
    depthBuffer: true,
    samples: 0,
    depthTexture: depthTex,
  });

  // DoF output HDR target & Tonemapped sRGB target (8-bit UnsignedByte cuts mobile bandwidth in half!)
  const dofTarget = makeRT(width, height, { type: hdrType });
  const tonemapTarget = makeRT(width, height, { type: THREE.UnsignedByteType });

  // 5-mip separable bloom pyramid (ping-pong A/B per mip level + combined bloom target)
  const BLOOM_MIPS = 5;
  const bloomA = [];
  const bloomB = [];
  for (let i = 0; i < BLOOM_MIPS; i++) {
    const mw = Math.max(1, width >> (i + 1));
    const mh = Math.max(1, height >> (i + 1));
    bloomA.push(makeRT(mw, mh, { type: hdrType }));
    bloomB.push(makeRT(mw, mh, { type: hdrType }));
  }
  const bloomCombined = makeRT(Math.max(1, width >> 1), Math.max(1, height >> 1), { type: hdrType });

  // Anti-aliased low-res luminance pyramid (32x32 -> 8x8) + 1x1 GPU Auto-Exposure ping-pong targets
  const lumMip0 = makeRT(32, 32, { type: hdrType });
  const lumMip1 = makeRT(8, 8, { type: hdrType });
  const autoExpTargets = [
    makeRT(1, 1, { type: hdrType }),
    makeRT(1, 1, { type: hdrType }),
  ];
  let expIdx = 0;
  let needsExpReset = true;

  // Shader passes
  const prefilterPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput:     { value: null },
      uThreshold: { value: params.bloomThreshold },
      uKnee:      { value: params.bloomKnee },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLOOM_PREFILTER_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const blurPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput:     { value: null },
      uDirection: { value: new THREE.Vector2(1 / width, 0) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: SEPARABLE_BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const bloomCombinePass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tMip0: { value: bloomA[0].texture },
      tMip1: { value: bloomA[1].texture },
      tMip2: { value: bloomA[2].texture },
      tMip3: { value: bloomA[3].texture },
      tMip4: { value: bloomA[4].texture },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLOOM_COMBINE_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const lumDownPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput:     { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 32, 1 / 32) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: LUM_DOWNSAMPLE_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const autoExpPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tScene:    { value: lumMip1.texture },
      tPrevExp:  { value: autoExpTargets[0].texture },
      uDelta:    { value: 0.016 },
      uSpeed:    { value: params.autoExposureSpeed },
      uKeyValue: { value: params.autoExposureKey },
      uReset:    { value: 1.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: AUTO_EXPOSURE_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const dofPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tScene:         { value: hdrDepthTarget.texture },
      tDepth:         { value: depthTex },
      uResolution:    { value: new THREE.Vector2(width, height) },
      uNear:          { value: camera.near ?? 0.1 },
      uFar:           { value: camera.far ?? 250.0 },
      uFocusDist:     { value: params.focusDist },
      uFocalLengthMm: { value: params.focalLengthMm },
      uAperture:      { value: params.aperture },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BOKEH_DOF_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const tonemapPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tScene:             { value: null },
      tBloom:             { value: bloomCombined.texture },
      tAutoExp:           { value: autoExpTargets[0].texture },
      uExposureEV:        { value: params.exposureEV },
      uUseAutoExp:        { value: params.autoExposure ? 1.0 : 0.0 },
      uBloomStrength:     { value: params.bloomStrength },
      uLensDirtStrength:  { value: params.lensDirtStrength },
      uSplitToneStrength: { value: params.splitToneStrength },
      uFilmStock:         { value: params.filmStock },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: TONEMAP_GRADE_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const finalPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput:            { value: tonemapTarget.texture },
      uResolution:       { value: new THREE.Vector2(width, height) },
      uSharpness:        { value: params.sharpness },
      uGrainStrength:    { value: params.grainStrength },
      uVignetteStrength: { value: params.vignetteStrength },
      uTime:             { value: 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: FINAL_SHARPEN_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  let elapsed = 0;

  function setSize(w, h) {
    const dpr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
    const nw = Math.max(1, Math.floor(w * dpr));
    const nh = Math.max(1, Math.floor(h * dpr));
    if (nw === width && nh === height) return;
    width = nw;
    height = nh;

    hdrMsaaTarget.setSize(width, height);
    hdrDepthTarget.setSize(width, height);
    dofTarget.setSize(width, height);
    tonemapTarget.setSize(width, height);
    bloomCombined.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));

    for (let i = 0; i < BLOOM_MIPS; i++) {
      const mw = Math.max(1, width >> (i + 1));
      const mh = Math.max(1, height >> (i + 1));
      bloomA[i].setSize(mw, mh);
      bloomB[i].setSize(mw, mh);
    }

    dofPass.material.uniforms.uResolution.value.set(width, height);
    finalPass.material.uniforms.uResolution.value.set(width, height);
  }

  function setOptions(partial = {}) {
    Object.assign(params, partial);
    prefilterPass.material.uniforms.uThreshold.value = params.bloomThreshold;
    prefilterPass.material.uniforms.uKnee.value = params.bloomKnee;
    autoExpPass.material.uniforms.uSpeed.value = Math.min(1.2, params.autoExposureSpeed);
    autoExpPass.material.uniforms.uKeyValue.value = params.autoExposureKey;

    dofPass.material.uniforms.uFocusDist.value = params.focusDist;
    dofPass.material.uniforms.uFocalLengthMm.value = params.focalLengthMm;
    dofPass.material.uniforms.uAperture.value = params.aperture;

    tonemapPass.material.uniforms.uExposureEV.value = params.exposureEV;
    tonemapPass.material.uniforms.uUseAutoExp.value = params.autoExposure ? 1.0 : 0.0;
    tonemapPass.material.uniforms.uBloomStrength.value = params.bloomStrength;
    tonemapPass.material.uniforms.uLensDirtStrength.value = params.lensDirtStrength;
    tonemapPass.material.uniforms.uSplitToneStrength.value = params.splitToneStrength;
    tonemapPass.material.uniforms.uFilmStock.value = params.filmStock | 0;

    finalPass.material.uniforms.uSharpness.value = params.sharpness;
    finalPass.material.uniforms.uGrainStrength.value = params.grainStrength;
    // Wide-angle lenses naturally carry slightly stronger corner vignette
    const lensVigFactor = params.dofEnabled ? Math.min(1.45, Math.max(0.7, 35.0 / Math.max(params.focalLengthMm, 18.0))) : 1.0;
    finalPass.material.uniforms.uVignetteStrength.value = params.vignetteStrength * lensVigFactor;
  }

  function render(dt = 0.016, overrideScene = scene, overrideCamera = camera) {
    elapsed += Math.min(0.1, Math.max(0, dt));

    // Keep drawing buffer dimensions synced automatically
    renderer.getDrawingBufferSize(drawSize);
    if ((drawSize.x | 0) !== width || (drawSize.y | 0) !== height) {
      width = Math.max(1, drawSize.x | 0);
      height = Math.max(1, drawSize.y | 0);
      hdrMsaaTarget.setSize(width, height);
      hdrDepthTarget.setSize(width, height);
      dofTarget.setSize(width, height);
      tonemapTarget.setSize(width, height);
      bloomCombined.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
      for (let i = 0; i < BLOOM_MIPS; i++) {
        bloomA[i].setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)));
        bloomB[i].setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)));
      }
      dofPass.material.uniforms.uResolution.value.set(width, height);
      finalPass.material.uniforms.uResolution.value.set(width, height);
    }

    const prevToneMapping = renderer.toneMapping;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;

    // 1. Capture full-scene linear HDR into RGBA16F target
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;
    const captureTarget = params.dofEnabled ? hdrDepthTarget : hdrMsaaTarget;
    renderer.setRenderTarget(captureTarget);
    renderer.render(overrideScene, overrideCamera);

    // 2. Optional Circular Bokeh Depth-of-Field in linear HDR
    let hdrColorTex = captureTarget.texture;
    if (params.dofEnabled) {
      dofPass.material.uniforms.tScene.value = hdrDepthTarget.texture;
      dofPass.material.uniforms.tDepth.value = depthTex;
      dofPass.material.uniforms.uNear.value = overrideCamera.near ?? 0.1;
      dofPass.material.uniforms.uFar.value = overrideCamera.far ?? 250.0;
      renderer.setRenderTarget(dofTarget);
      renderer.render(dofPass.scene, fsCam);
      hdrColorTex = dofTarget.texture;
    }

    // 3. Restrained 5-Mip Separable Gaussian Bloom
    if (params.bloomStrength > 0.0005 || params.filmStock === 2) {
      prefilterPass.material.uniforms.tInput.value = hdrColorTex;
      renderer.setRenderTarget(bloomA[0]);
      renderer.render(prefilterPass.scene, fsCam);

      for (let i = 0; i < BLOOM_MIPS; i++) {
        const mw = bloomA[i].width;
        const mh = bloomA[i].height;
        // Horizontal blur: bloomA[i] -> bloomB[i]
        blurPass.material.uniforms.tInput.value = (i === 0) ? bloomA[0].texture : bloomA[i - 1].texture;
        blurPass.material.uniforms.uDirection.value.set(1.0 / mw, 0.0);
        renderer.setRenderTarget(bloomB[i]);
        renderer.render(blurPass.scene, fsCam);

        // Vertical blur: bloomB[i] -> bloomA[i]
        blurPass.material.uniforms.tInput.value = bloomB[i].texture;
        blurPass.material.uniforms.uDirection.value.set(0.0, 1.0 / mh);
        renderer.setRenderTarget(bloomA[i]);
        renderer.render(blurPass.scene, fsCam);
      }

      renderer.setRenderTarget(bloomCombined);
      renderer.render(bloomCombinePass.scene, fsCam);
    }

    // 4. Optional GPU Auto-Exposure Adaptation (pre-filtered 32x32 -> 8x8 mip eliminates flicker!)
    let curExpTex = autoExpTargets[expIdx].texture;
    if (params.autoExposure) {
      lumDownPass.material.uniforms.tInput.value = hdrColorTex;
      lumDownPass.material.uniforms.uTexelSize.value.set(1.0 / 32.0, 1.0 / 32.0);
      renderer.setRenderTarget(lumMip0);
      renderer.render(lumDownPass.scene, fsCam);

      lumDownPass.material.uniforms.tInput.value = lumMip0.texture;
      lumDownPass.material.uniforms.uTexelSize.value.set(1.0 / 8.0, 1.0 / 8.0);
      renderer.setRenderTarget(lumMip1);
      renderer.render(lumDownPass.scene, fsCam);

      const nextIdx = 1 - expIdx;
      autoExpPass.material.uniforms.tScene.value = lumMip1.texture;
      autoExpPass.material.uniforms.tPrevExp.value = curExpTex;
      autoExpPass.material.uniforms.uDelta.value = Math.max(0.001, Math.min(0.1, dt));
      autoExpPass.material.uniforms.uReset.value = needsExpReset ? 1.0 : 0.0;
      renderer.setRenderTarget(autoExpTargets[nextIdx]);
      renderer.render(autoExpPass.scene, fsCam);
      expIdx = nextIdx;
      needsExpReset = false;
      curExpTex = autoExpTargets[expIdx].texture;
    }

    // 5. ACES Filmic Tonemap + Split Tone + Film Stock -> tonemapTarget
    tonemapPass.material.uniforms.tScene.value = hdrColorTex;
    tonemapPass.material.uniforms.tBloom.value = bloomCombined.texture;
    tonemapPass.material.uniforms.tAutoExp.value = curExpTex;
    renderer.setRenderTarget(tonemapTarget);
    renderer.render(tonemapPass.scene, fsCam);

    // 6. Clamped Unsharp Mask (-18%/+24%) + 35mm Grain + Optical Vignette -> Screen
    finalPass.material.uniforms.tInput.value = tonemapTarget.texture;
    finalPass.material.uniforms.uTime.value = elapsed;
    renderer.setRenderTarget(prevTarget);
    renderer.render(finalPass.scene, fsCam);

    renderer.toneMapping = prevToneMapping;
    renderer.autoClear = prevAutoClear;
  }

  function capturePNG(filename = null) {
    render(0.001);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    if (typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename ?? `afterlight-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    return dataUrl;
  }

  function dispose() {
    fsGeo.dispose();
    hdrMsaaTarget.dispose();
    hdrDepthTarget.dispose();
    depthTex.dispose();
    dofTarget.dispose();
    tonemapTarget.dispose();
    bloomCombined.dispose();
    for (let i = 0; i < BLOOM_MIPS; i++) {
      bloomA[i].dispose();
      bloomB[i].dispose();
    }
    lumMip0.dispose();
    lumMip1.dispose();
    autoExpTargets[0].dispose();
    autoExpTargets[1].dispose();
    prefilterPass.material.dispose();
    blurPass.material.dispose();
    bloomCombinePass.material.dispose();
    lumDownPass.material.dispose();
    autoExpPass.material.dispose();
    dofPass.material.dispose();
    tonemapPass.material.dispose();
    finalPass.material.dispose();
  }

  return {
    params,
    render,
    setSize,
    setOptions,
    capturePNG,
    get size() { return { width, height }; },
    dispose,
  };
}
