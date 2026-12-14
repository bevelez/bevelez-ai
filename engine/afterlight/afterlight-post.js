// afterlight-post.js — True HalfFloat (RGBA16F) HDR Cinema Post-Processing Pipeline for Three.js r170
// Features:
//   - Full-scene RGBA16F HDR target with WebGL2 4x MSAA (and exact hardware DepthTexture when DoF is active)
//   - Airtight HDR NaN/Inf Firewall (`clamp(max(c, 0.0), 0.0, 24.0)`) on EVERY pass so bloom/DoF never produce black boxes
//   - Restrained 5-mip separable Gaussian bloom + subtle optical lens dirt tint
//   - Photographic Exposure EV + optional stall-free GPU 1x1 auto-exposure eye adaptation
//   - Cinematic Circular Bokeh Depth-of-Field (rotated Vogel-disk CoC in linear HDR + foreground edge bleed + specular bokeh)
//   - Selectable AgX / AgX Punchy (Blender 4.5 creamy highlight roll-off) & ACES Filmic tone mapping
//   - Cool-shadow/warm-highlight split tone + 4 film stocks (Natural/Portra/CineStill/Tri-X) + atmosphere grade controls
//   - Clamped Unsharp Mask + optional subtle radial optical CA + 35mm luminance-weighted grain + optical vignette

import * as THREE from 'three';
import { getSavedQualityTier } from './minimal-hud.js';

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Airtight WebGL2 / Metal HDR NaN & Inf Firewall:
// - NaN / negative / -Inf -> 0.0 (never poisons bloom/DoF/blur into black boxes)
// - +Inf -> 24.0 (extreme specular glint remains luminous instead of punching a black hole)
// - Finite values -> clamp(max(c, 0.0), 0.0, 24.0)
const HDR_FIREWALL_GLSL = /* glsl */ `
  float alSafeHDRChan(float x) {
    if (x >= 0.0 && x <= 65000.0) return clamp(max(x, 0.0), 0.0, 24.0);
    if (x > 65000.0) return 24.0;
    return 0.0;
  }
  vec3 alSanitizeHDR(vec3 c) {
    vec3 safe = vec3(alSafeHDRChan(c.r), alSafeHDRChan(c.g), alSafeHDRChan(c.b));
    return clamp(max(safe, vec3(0.0)), vec3(0.0), vec3(24.0));
  }
`;

// 1. Bright-pass prefilter with HDR NaN/Inf firewall, soft knee & firefly clamp
const BLOOM_PREFILTER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}

  void main() {
    vec3 col = alSanitizeHDR(texture2D(tInput, vUv).rgb);
    float br = max(col.r, max(col.g, col.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = (soft * soft) / max(4.0 * uKnee, 1e-4);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
    gl_FragColor = vec4(alSanitizeHDR(col * max(contrib, 0.0)), 1.0);
  }
`;

// 2. Separable 9-tap Gaussian blur (used across 5 mip levels) with NaN/Inf firewall
const SEPARABLE_BLUR_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2 uDirection; // (1/w, 0) or (0, 1/h)
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}

  void main() {
    vec3 sum = alSanitizeHDR(texture2D(tInput, vUv).rgb) * 0.22702703;
    sum += alSanitizeHDR(texture2D(tInput, vUv + uDirection * 1.38461538).rgb) * 0.31621622;
    sum += alSanitizeHDR(texture2D(tInput, vUv - uDirection * 1.38461538).rgb) * 0.31621622;
    sum += alSanitizeHDR(texture2D(tInput, vUv + uDirection * 3.23076923).rgb) * 0.07027027;
    sum += alSanitizeHDR(texture2D(tInput, vUv - uDirection * 3.23076923).rgb) * 0.07027027;
    gl_FragColor = vec4(alSanitizeHDR(sum), 1.0);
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
  ${HDR_FIREWALL_GLSL}

  void main() {
    vec3 b0 = alSanitizeHDR(texture2D(tMip0, vUv).rgb) * 0.14;
    vec3 b1 = alSanitizeHDR(texture2D(tMip1, vUv).rgb) * 0.20;
    vec3 b2 = alSanitizeHDR(texture2D(tMip2, vUv).rgb) * 0.24;
    vec3 b3 = alSanitizeHDR(texture2D(tMip3, vUv).rgb) * 0.23;
    vec3 b4 = alSanitizeHDR(texture2D(tMip4, vUv).rgb) * 0.19;
    gl_FragColor = vec4(alSanitizeHDR(b0 + b1 + b2 + b3 + b4), 1.0);
  }
`;

// 4a. Smooth 4-tap bilinear box downsample for anti-aliased luminance pyramid (zero flicker/pumping!)
const LUM_DOWNSAMPLE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2 uTexelSize;
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}

  void main() {
    vec2 o = uTexelSize * 1.25;
    vec3 c =
      alSanitizeHDR(texture2D(tInput, clamp(vUv + vec2(-o.x, -o.y), vec2(0.002), vec2(0.998))).rgb) +
      alSanitizeHDR(texture2D(tInput, clamp(vUv + vec2( o.x, -o.y), vec2(0.002), vec2(0.998))).rgb) +
      alSanitizeHDR(texture2D(tInput, clamp(vUv + vec2(-o.x,  o.y), vec2(0.002), vec2(0.998))).rgb) +
      alSanitizeHDR(texture2D(tInput, clamp(vUv + vec2( o.x,  o.y), vec2(0.002), vec2(0.998))).rgb);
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
  ${HDR_FIREWALL_GLSL}

  void main() {
    float logSum = 0.0;
    float wSum = 0.0;
    for (int y = 0; y < 5; y++) {
      for (int x = 0; x < 5; x++) {
        vec2 uv = (vec2(float(x), float(y)) + 0.5) / 5.0;
        vec2 dc = uv - 0.5;
        float w = exp(-dot(dc, dc) * 3.2);
        vec3 c = alSanitizeHDR(texture2D(tScene, uv).rgb);
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        logSum += log2(clamp(lum, 0.025, 6.0)) * w;
        wSum += w;
      }
    }
    float avgLum = exp2(logSum / max(wSum, 1e-4));
    // Narrow smooth clamp [0.82, 1.22] prevents brightness pumping on camera motion
    float targetExp = clamp(uKeyValue / max(avgLum, 0.04), 0.82, 1.22);
    float rawPrev = texture2D(tPrevExp, vec2(0.5)).r;
    float prevExp = (rawPrev >= 0.2 && rawPrev <= 4.0) ? rawPrev : targetExp;
    float safeSpeed = clamp(uSpeed, 0.1, 1.2);
    float alpha = (uReset > 0.5 || rawPrev <= 0.001) ? 1.0 : (1.0 - exp(-uDelta * safeSpeed));
    float adapted = mix(prevExp, targetExp, clamp(alpha, 0.0, 1.0));
    gl_FragColor = vec4(adapted, avgLum, 0.0, 1.0);
  }
`;

// 5. Film-Grade Zero-Noise 5-Pass Separated Near/Far Circular Bokeh Depth-of-Field
//    Architecture (Jimenez / UE5 Circle-DoF + CoC-Adaptive Flood-Fill):
//      Pass 5A (Half-Res): Karis-stabilized 2x2 prefilter + signed physical thin-lens CoC
//      Pass 5B (Quarter-Res H+V): Separable max+Gaussian near-field CoC dilation (smooth foreground bleed)
//      Pass 5C (Half-Res Far + Near): Deterministic 4-ring 61-tap (3-ring 37-tap mobile) concentric circular gather
//      Pass 5D (Half-Res Flood-Fill): CoC-adaptive 13-tap isotropic circular fill eliminates 100% of halftone ring dots!
//      Pass 5E (Full-Res Composite): 9-tap 3x3 tent upsample + razor-sharp full-res focus composite + CoC blur mask

const DOF_COC_HELPER_GLSL = /* glsl */ `
  float dofLinearDepth(float d, float nearZ, float farZ) {
    float z = clamp(d, 0.0, 0.999999) * 2.0 - 1.0;
    return (2.0 * nearZ * farZ) / max(farZ + nearZ - z * (farZ - nearZ), 1e-5);
  }
  // Signed CoC in full-res pixels: negative = near (foreground), positive = far (background)
  float dofSignedCoC(float dist, float focusDist, float focalLengthMm, float aperture, float resY, float maxCoC) {
    float f = focalLengthMm * 0.001;
    float focus = max(focusDist, f + 0.15);
    float signedMeters = (dist - focus) / max(dist, 0.08) * (f * f) / max(aperture * (focus - f), 1e-4);
    float cocPx = (signedMeters / 0.024) * resY;
    return clamp(cocPx, -maxCoC, maxCoC);
  }
  float dofEncodeCoC(float c, float maxCoC) {
    return clamp(c / max(maxCoC, 1.0), -1.0, 1.0) * 0.5 + 0.5;
  }
  float dofDecodeCoC(float a, float maxCoC) {
    return (a * 2.0 - 1.0) * maxCoC;
  }
`;

const DOF_PREFILTER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform vec2  uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;
  uniform float uFocalLengthMm;
  uniform float uAperture;
  uniform float uMaxCoC;
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}
  ${DOF_COC_HELPER_GLSL}

  void main() {
    vec2 hPx = 0.5 / max(uResolution, vec2(1.0));
    vec2 uv0 = clamp(vUv + vec2(-hPx.x, -hPx.y), vec2(0.001), vec2(0.999));
    vec2 uv1 = clamp(vUv + vec2( hPx.x, -hPx.y), vec2(0.001), vec2(0.999));
    vec2 uv2 = clamp(vUv + vec2(-hPx.x,  hPx.y), vec2(0.001), vec2(0.999));
    vec2 uv3 = clamp(vUv + vec2( hPx.x,  hPx.y), vec2(0.001), vec2(0.999));

    vec3 col0 = alSanitizeHDR(texture2D(tScene, uv0).rgb);
    vec3 col1 = alSanitizeHDR(texture2D(tScene, uv1).rgb);
    vec3 col2 = alSanitizeHDR(texture2D(tScene, uv2).rgb);
    vec3 col3 = alSanitizeHDR(texture2D(tScene, uv3).rgb);

    float c0 = dofSignedCoC(dofLinearDepth(texture2D(tDepth, uv0).r, uNear, uFar), uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);
    float c1 = dofSignedCoC(dofLinearDepth(texture2D(tDepth, uv1).r, uNear, uFar), uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);
    float c2 = dofSignedCoC(dofLinearDepth(texture2D(tDepth, uv2).r, uNear, uFar), uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);
    float c3 = dofSignedCoC(dofLinearDepth(texture2D(tDepth, uv3).r, uNear, uFar), uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);

    float cMin = min(min(c0, c1), min(c2, c3));
    float outCoC;
    vec3 outCol;
    if (cMin < -0.5) {
      // Preserve foreground CoC & weight color toward foreground pixels so near-field never darkens on borders
      outCoC = cMin;
      float w0 = 1.0 / (1.0 + max(0.0, c0 - cMin) * 1.5);
      float w1 = 1.0 / (1.0 + max(0.0, c1 - cMin) * 1.5);
      float w2 = 1.0 / (1.0 + max(0.0, c2 - cMin) * 1.5);
      float w3 = 1.0 / (1.0 + max(0.0, c3 - cMin) * 1.5);
      outCol = (col0 * w0 + col1 * w1 + col2 * w2 + col3 * w3) / max(w0 + w1 + w2 + w3, 1e-4);
    } else {
      // Far/in-focus: gentle Karis stability weight suppresses sub-pixel shimmer while keeping bokeh orbs luminous
      outCoC = (c0 + c1 + c2 + c3) * 0.25;
      float w0 = 1.0 / (1.0 + max(col0.r, max(col0.g, col0.b)) * 0.06);
      float w1 = 1.0 / (1.0 + max(col1.r, max(col1.g, col1.b)) * 0.06);
      float w2 = 1.0 / (1.0 + max(col2.r, max(col2.g, col2.b)) * 0.06);
      float w3 = 1.0 / (1.0 + max(col3.r, max(col3.g, col3.b)) * 0.06);
      outCol = (col0 * w0 + col1 * w1 + col2 * w2 + col3 * w3) / max(w0 + w1 + w2 + w3, 1e-4);
    }

    gl_FragColor = vec4(alSanitizeHDR(outCol), dofEncodeCoC(outCoC, uMaxCoC));
  }
`;

const DOF_NEAR_DILATE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2  uDirection; // step per tap in UV space
  uniform float uMaxCoC;
  uniform float uFirstPass; // 1.0 = decode signed CoC from tHalf.a, 0.0 = read dilated .rg
  varying vec2 vUv;

  void main() {
    float maxNear = 0.0;
    float blurSum = 0.0;
    float wSum = 0.0;
    for (int k = -4; k <= 4; k++) {
      float fk = float(k);
      vec2 suv = clamp(vUv + uDirection * fk, vec2(0.001), vec2(0.999));
      vec4 s = texture2D(tInput, suv);
      float nVal = (uFirstPass > 0.5)
        ? clamp(max(-((s.a * 2.0 - 1.0) * uMaxCoC), 0.0) / max(uMaxCoC, 1.0), 0.0, 1.0)
        : s.r;
      float falloff = 1.0 - abs(fk) * 0.14;
      maxNear = max(maxNear, nVal * falloff);
      float gw = exp(-(fk * fk) * 0.18);
      blurSum += ((uFirstPass > 0.5) ? nVal : s.g) * gw;
      wSum += gw;
    }
    gl_FragColor = vec4(clamp(maxNear, 0.0, 1.0), clamp(blurSum / max(wSum, 1e-4), 0.0, 1.0), 0.0, 1.0);
  }
`;

// Deterministic 4-ring (61-tap desktop) or 3-ring (37-tap mobile) concentric circular bokeh gather — ZERO IGN stipple!
function makeDofFarGatherFrag(rings = 4) {
  const numRings = rings >= 4 ? 4 : 3;
  const maxJ = numRings * 6;
  return /* glsl */ `
  precision highp float;
  uniform sampler2D tHalf;
  uniform vec2  uResolution;
  uniform float uMaxCoC;
  uniform float uBokehHighlight;
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}
  ${DOF_COC_HELPER_GLSL}

  void main() {
    vec4 center = texture2D(tHalf, vUv);
    float centerCoC = dofDecodeCoC(center.a, uMaxCoC);
    vec3 centerCol = alSanitizeHDR(center.rgb);

    if (centerCoC <= 0.35) {
      gl_FragColor = vec4(centerCol, 0.0);
      return;
    }

    vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
    vec3 acc = centerCol;
    float wSum = 1.0;

    for (int rIdx = 1; rIdx <= ${numRings}; rIdx++) {
      float ringFrac = float(rIdx) / ${numRings}.0;
      int segs = rIdx * 6;
      float stepAng = 6.2831853 / float(segs);
      float phaseOff = float(rIdx) * 0.3926991;
      float sampleR = ringFrac * centerCoC;
      // Gentle cat's-eye / soft optical rim roll-off so bokeh discs feel lens-real
      float rimSoft = mix(1.0, 0.88, ringFrac * ringFrac);
      for (int j = 0; j < ${maxJ}; j++) {
        if (j >= segs) break;
        float ang = float(j) * stepAng + phaseOff;
        vec2 off = vec2(cos(ang), sin(ang)) * sampleR * invRes;
        vec2 suv = clamp(vUv + off, vec2(0.001), vec2(0.999));
        vec4 s = texture2D(tHalf, suv);
        float sCoC = dofDecodeCoC(s.a, uMaxCoC);
        if (sCoC > 0.10) {
          vec3 sCol = alSanitizeHDR(s.rgb);
          // Strict foreground-over-background rejection prevents ghostly edges around sharp subjects
          float bgAccept = smoothstep(0.10, 1.35, sCoC) * smoothstep(centerCoC * 0.28, centerCoC * 0.85 + 0.45, sCoC + 0.55);
          float discCov = smoothstep(sampleR - 1.35, sampleR + 0.95, sCoC + 0.65);
          float luma = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
          float lumBoost = 1.0 + smoothstep(0.85, 5.5, luma) * (uBokehHighlight * 1.15);
          float w = bgAccept * discCov * lumBoost * rimSoft;
          acc += sCol * w;
          wSum += w;
        }
      }
    }

    gl_FragColor = vec4(alSanitizeHDR(acc / max(wSum, 1e-4)), clamp(centerCoC / max(uMaxCoC, 1.0), 0.0, 1.0));
  }
`;
}

function makeDofNearGatherFrag(rings = 4) {
  const numRings = rings >= 4 ? 4 : 3;
  const maxJ = numRings * 6;
  const totalTaps = numRings === 4 ? 61.0 : 37.0;
  return /* glsl */ `
  precision highp float;
  uniform sampler2D tHalf;
  uniform sampler2D tNearDilate;
  uniform vec2  uResolution;
  uniform float uMaxCoC;
  uniform float uBokehHighlight;
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}
  ${DOF_COC_HELPER_GLSL}

  void main() {
    vec2 dil = texture2D(tNearDilate, vUv).rg;
    float dilatedNear = max(dil.r, dil.g) * uMaxCoC;
    if (dilatedNear <= 0.35) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
      return;
    }

    vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
    vec4 center = texture2D(tHalf, vUv);
    float cNear = max(-dofDecodeCoC(center.a, uMaxCoC), 0.0);
    vec3 acc = vec3(0.0);
    float wSum = 0.0;
    float covSum = 0.0;

    if (cNear > 0.20) {
      vec3 cCol = alSanitizeHDR(center.rgb);
      float w0 = smoothstep(0.20, 1.2, cNear);
      acc += cCol * w0;
      wSum += w0;
      covSum += w0;
    }

    for (int rIdx = 1; rIdx <= ${numRings}; rIdx++) {
      float ringFrac = float(rIdx) / ${numRings}.0;
      int segs = rIdx * 6;
      float stepAng = 6.2831853 / float(segs);
      float phaseOff = float(rIdx) * 0.3926991;
      float sampleR = ringFrac * dilatedNear;
      float rimSoft = mix(1.0, 0.86, ringFrac * ringFrac);
      for (int j = 0; j < ${maxJ}; j++) {
        if (j >= segs) break;
        float ang = float(j) * stepAng + phaseOff;
        vec2 off = vec2(cos(ang), sin(ang)) * sampleR * invRes;
        vec2 suv = clamp(vUv + off, vec2(0.001), vec2(0.999));
        vec4 s = texture2D(tHalf, suv);
        float sNear = max(-dofDecodeCoC(s.a, uMaxCoC), 0.0);
        if (sNear > 0.25) {
          float reach = smoothstep(sampleR - 1.35, sampleR + 0.85, sNear + 0.45);
          if (reach > 0.001) {
            vec3 sCol = alSanitizeHDR(s.rgb);
            float luma = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
            float lumBoost = 1.0 + smoothstep(0.85, 5.5, luma) * (uBokehHighlight * 0.90);
            acc += sCol * (reach * lumBoost * rimSoft);
            wSum += reach * lumBoost * rimSoft;
            covSum += reach;
          }
        }
      }
    }

    if (wSum <= 1e-4) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
      return;
    }
    vec3 nearCol = alSanitizeHDR(acc / wSum);
    float nearAlpha = clamp((covSum / ${totalTaps.toFixed(1)}) * 2.15 * smoothstep(0.35, 2.4, dilatedNear), 0.0, 1.0);
    gl_FragColor = vec4(nearCol, nearAlpha);
  }
`;
}

// Pass 5D: CoC-Adaptive 13-Tap Circular Flood-Fill Pass (Jimenez / UE5)
// Smoothly fuses sparse concentric ring taps into 100% solid, velvety, dot-free optical bokeh discs!
const DOF_FLOOD_FILL_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2  uHalfRes;
  uniform float uMaxCoC;
  uniform float uNumRings;
  uniform float uIsNear;
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}

  void main() {
    vec4 c = texture2D(tInput, vUv);
    if (c.a <= 0.004) {
      gl_FragColor = c;
      return;
    }

    // Ring spacing in half-res texels = (0.5 * c.a * uMaxCoC) / uNumRings.
    // Filtering at ~0.78x ring spacing completely bridges pinpoint glint dots without softening sharp edges!
    float halfCoC = (c.a * uMaxCoC) * 0.5;
    float fillR = clamp((halfCoC / max(uNumRings, 2.0)) * 0.85, 0.65, 3.2);
    vec2 stepUv = fillR / max(uHalfRes, vec2(1.0));

    vec3 accCol = alSanitizeHDR(c.rgb) * 0.22;
    float accA = c.a * 0.22;
    float wSum = 0.22;

    // Inner ring (4 diagonal taps at 0.55 * fillR)
    vec2 dIn = stepUv * 0.55;
    for (int i = 0; i < 4; i++) {
      float sx = (i == 0 || i == 2) ? -1.0 : 1.0;
      float sy = (i < 2) ? -1.0 : 1.0;
      vec4 s = texture2D(tInput, clamp(vUv + vec2(sx, sy) * dIn, vec2(0.001), vec2(0.999)));
      float gate = (uIsNear > 0.5)
        ? smoothstep(0.002, 0.04, s.a)
        : (smoothstep(0.004, 0.05, s.a) * exp(-abs(s.a - c.a) * 4.5));
      float w = 0.11 * gate;
      accCol += alSanitizeHDR(s.rgb) * w;
      accA += s.a * 0.11;
      wSum += w;
    }

    // Outer ring (8 octagonal circular taps at 1.0 * fillR)
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.78539816;
      vec2 off = vec2(cos(ang), sin(ang)) * stepUv;
      vec4 s = texture2D(tInput, clamp(vUv + off, vec2(0.001), vec2(0.999)));
      float gate = (uIsNear > 0.5)
        ? smoothstep(0.002, 0.04, s.a)
        : (smoothstep(0.004, 0.05, s.a) * exp(-abs(s.a - c.a) * 4.5));
      float w = 0.0425 * gate;
      accCol += alSanitizeHDR(s.rgb) * w;
      accA += s.a * 0.0425;
      wSum += w;
    }

    vec3 outRgb = alSanitizeHDR(accCol / max(wSum, 1e-4));
    float outA = (uIsNear > 0.5) ? clamp(accA, 0.0, 1.0) : c.a;
    gl_FragColor = vec4(outRgb, outA);
  }
`;

// Pass 5D: Full-Res 3x3 Tent Reconstruction + Razor-Sharp Focus Plane Composite + CoC Blur Mask
const DOF_COMPOSITE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tFar;
  uniform sampler2D tNear;
  uniform vec2  uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;
  uniform float uFocalLengthMm;
  uniform float uAperture;
  uniform float uMaxCoC;
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}
  ${DOF_COC_HELPER_GLSL}

  // 9-tap 3x3 Tent reconstruction filter bridges concentric rings into a 100% continuous smooth disc
  vec4 sampleTent(sampler2D tex, vec2 uv, vec2 halfTexel) {
    vec4 s = texture2D(tex, uv) * 0.25;
    s += texture2D(tex, clamp(uv + vec2( halfTexel.x,  0.0), vec2(0.001), vec2(0.999))) * 0.125;
    s += texture2D(tex, clamp(uv + vec2(-halfTexel.x,  0.0), vec2(0.001), vec2(0.999))) * 0.125;
    s += texture2D(tex, clamp(uv + vec2( 0.0,  halfTexel.y), vec2(0.001), vec2(0.999))) * 0.125;
    s += texture2D(tex, clamp(uv + vec2( 0.0, -halfTexel.y), vec2(0.001), vec2(0.999))) * 0.125;
    s += texture2D(tex, clamp(uv + vec2( halfTexel.x,  halfTexel.y), vec2(0.001), vec2(0.999))) * 0.0625;
    s += texture2D(tex, clamp(uv + vec2(-halfTexel.x,  halfTexel.y), vec2(0.001), vec2(0.999))) * 0.0625;
    s += texture2D(tex, clamp(uv + vec2( halfTexel.x, -halfTexel.y), vec2(0.001), vec2(0.999))) * 0.0625;
    s += texture2D(tex, clamp(uv + vec2(-halfTexel.x, -halfTexel.y), vec2(0.001), vec2(0.999))) * 0.0625;
    return s;
  }

  void main() {
    vec3 sharpCol = alSanitizeHDR(texture2D(tScene, vUv).rgb);
    float depth = dofLinearDepth(texture2D(tDepth, vUv).r, uNear, uFar);
    float signedCoC = dofSignedCoC(depth, uFocusDist, uFocalLengthMm, uAperture, uResolution.y, uMaxCoC);

    // 1.0 half-res texel = 2.0 full-res pixels
    vec2 halfTexel = 2.0 / max(uResolution, vec2(2.0));
    vec4 farSample = sampleTent(tFar, vUv, halfTexel);
    vec4 nearSample = sampleTent(tNear, vUv, halfTexel);

    // Smooth transition from tack-sharp full-res focal plane into creamy far bokeh
    float farBlend = smoothstep(0.45, 2.8, max(signedCoC, 0.0)) * smoothstep(0.005, 0.06, farSample.a);
    vec3 col = mix(sharpCol, alSanitizeHDR(farSample.rgb), farBlend);

    // Smooth optical foreground bokeh over-blend (zero hard silhouette edge!)
    float nearValid = smoothstep(0.004, 0.04, nearSample.a);
    float nearBlend = clamp(max(nearSample.a, smoothstep(0.55, 2.6, max(-signedCoC, 0.0)) * nearValid), 0.0, 1.0) * nearValid;
    col = mix(col, alSanitizeHDR(nearSample.rgb), nearBlend);

    // Store CoC blur mask in alpha so final unsharp mask only sharpens in-focus areas!
    float blurMask = clamp(max(farBlend, nearBlend), 0.0, 1.0);
    gl_FragColor = vec4(alSanitizeHDR(col), blurMask);
  }
`;

// 6. HDR Tonemap Pass: NaN Firewall + Bloom + Lens Dirt + Exposure + AgX / AgX Punchy / ACES + Split Tone + Film Stocks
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
  uniform int   uFilmStock;    // 0: Natural, 1: Portra 400, 2: CineStill 800T, 3: Tri-X 400
  uniform int   uToneMapping;  // 0: ACES Filmic, 1: AgX Base, 2: AgX Punchy
  uniform float uGradeSaturation;
  uniform float uGradeWarmth;
  uniform float uShadowLift;
  uniform float uDofActive;
  uniform float uDirectOutput;
  uniform vec2  uResolution;
  uniform float uVignetteStrength;
  uniform float uGrainStrength;
  uniform float uTime;
  varying vec2 vUv;
  ${HDR_FIREWALL_GLSL}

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

  // Stephen Hill fitted ACES RRT+ODT Filmic Tone Mapping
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

  // Blender 4.x / Troy Sobotka AgX Tone Mapping (zero hue skew, creamy white highlight roll-off)
  vec3 agxDefaultContrastApprox(vec3 x) {
    vec3 x2 = x * x;
    vec3 x4 = x2 * x2;
    return + 15.5     * x4 * x2
           - 40.14    * x4 * x
           + 31.96    * x4
           - 6.868    * x2 * x
           + 0.4298   * x2
           + 0.1191   * x
           - 0.00232;
  }

  vec3 agxTonemap(vec3 color, bool punchy) {
    const mat3 AGX_INSET_MATRIX = mat3(
      0.856627153315983,  0.137318972929847,  0.11189821299995,
      0.0951212405381588, 0.761241990602591,  0.0767994186031903,
      0.0482516061458583, 0.101439036467562,  0.811302368396859
    );
    const mat3 AGX_OUTSET_MATRIX = mat3(
      1.1271005818144368,   -0.1413297634984383,  -0.14132976349843826,
     -0.11060664309660323,   1.157823702216272,   -0.11060664309660294,
     -0.016493938717834573, -0.016493938717834257, 1.2519364065950405
    );
    const float minEv = -12.47393;
    const float maxEv = 4.026069;

    vec3 v = max(AGX_INSET_MATRIX * color, vec3(1e-6));
    v = clamp(log2(v), minEv, maxEv);
    v = (v - minEv) / (maxEv - minEv);
    v = clamp(agxDefaultContrastApprox(v), 0.0, 1.0);
    v = clamp(AGX_OUTSET_MATRIX * v, 0.0, 1.0);
    if (punchy) {
      v = pow(max(v, vec3(0.0)), vec3(1.16));
      float luma = dot(v, vec3(0.2126, 0.7152, 0.0722));
      v = clamp(vec3(luma) + 1.18 * (v - vec3(luma)), 0.0, 1.0);
    }
    // Convert AgX display-encoded (~2.2) curve cleanly back to linear before downstream film/sRGB stage
    return pow(clamp(v, 0.0, 1.0), vec3(2.2));
  }

  vec3 linearToSRGB(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    vec4 sceneSample = texture2D(tScene, vUv);
    vec3 hdr = alSanitizeHDR(sceneSample.rgb);
    float blurMask = uDofActive > 0.5 ? clamp(sceneSample.a, 0.0, 1.0) : 0.0;
    vec3 bloom = alSanitizeHDR(texture2D(tBloom, vUv).rgb);

    // Restrained bloom + subtle optical lens dirt tint
    vec3 dirt = evalLensDirt(vUv) * uLensDirtStrength;
    hdr += bloom * (uBloomStrength * (vec3(1.0) + dirt));

    // CineStill 800T crimson-amber halation around bright speculars
    if (uFilmStock == 2) {
      hdr += bloom * vec3(0.32, 0.06, 0.02) * 0.55;
    }

    // Photographic exposure EV * optional smooth auto-exposure
    float rawAuto = texture2D(tAutoExp, vec2(0.5)).r;
    float safeAuto = (rawAuto >= 0.25 && rawAuto <= 4.0) ? rawAuto : 1.0;
    float autoMult = uUseAutoExp > 0.5 ? safeAuto : 1.0;
    hdr = alSanitizeHDR(hdr * exp2(uExposureEV) * autoMult);

    // Selected Filmic Tone Mapping (ACES Filmic | AgX Base | AgX Punchy)
    vec3 col;
    if (uToneMapping == 1) {
      col = agxTonemap(hdr, false);
    } else if (uToneMapping == 2) {
      col = agxTonemap(hdr, true);
    } else {
      col = acesFilmic(hdr);
    }

    // Subtle photographic split tone (cool slate shadows, warm ivory highlights)
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 coolShadow = vec3(0.94, 0.97, 1.05);
    vec3 warmHigh   = vec3(1.04, 1.01, 0.96);
    vec3 splitTint = mix(coolShadow, warmHigh, smoothstep(0.12, 0.82, luma));
    col = mix(col, col * splitTint, uSplitToneStrength);

    // Optional cinema atmosphere warmth, saturation & filmic shadow toe lift
    if (abs(uGradeWarmth) > 0.001) {
      vec3 wTint = uGradeWarmth > 0.0
        ? mix(vec3(1.0), vec3(1.07, 1.01, 0.91), uGradeWarmth)
        : mix(vec3(1.0), vec3(0.91, 0.98, 1.09), -uGradeWarmth);
      col *= wTint;
    }
    if (abs(uGradeSaturation - 1.0) > 0.001) {
      float gl = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(gl), col, uGradeSaturation);
    }
    if (uShadowLift > 0.0005) {
      col = mix(vec3(uShadowLift * 0.92, uShadowLift * 0.96, uShadowLift * 1.08), col, 1.0 - uShadowLift);
    }

    // Optional 35mm film stock response
    if (uFilmStock == 1) {
      // Portra 400: gentle warm midtones, lifted creamy shadow toe, soft highlight roll
      col = mix(col, pow(max(col, vec3(0.0)), vec3(0.96, 0.98, 1.02)) * vec3(1.03, 1.00, 0.96), 0.75);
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

    vec3 srgb = linearToSRGB(clamp(col, 0.0, 1.0));
    if (uDirectOutput > 0.5) {
      if (uVignetteStrength > 0.001) {
        vec2 d = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
        float r2 = dot(d, d);
        float vig = clamp(1.0 - r2 * (0.42 * uVignetteStrength), 0.42, 1.0);
        vig *= vig;
        srgb *= vig;
      }
      if (uGrainStrength > 0.0005) {
        float lumS = dot(srgb, vec3(0.2126, 0.7152, 0.0722));
        float midMask = 4.0 * lumS * (1.0 - lumS);
        float frame24 = floor(uTime * 24.0) * 0.0416667;
        float n1 = hash12(gl_FragCoord.xy + fract(frame24 * 17.31) * 419.0);
        float grain = (n1 - 0.5) * 1.45 * uGrainStrength * (0.25 + 0.75 * midMask);
        srgb = clamp(srgb + grain, 0.0, 1.0);
      }
      gl_FragColor = vec4(srgb, 1.0);
    } else {
      gl_FragColor = vec4(srgb, blurMask);
    }
  }
`;

// 7. Final Output Pass: Clamped Unsharp Mask + Optional Optical CA + 35mm Grain + Wide-Angle Vignette
const FINAL_SHARPEN_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2  uResolution;
  uniform float uSharpness;            // default 0.70 desktop / 0.45 mobile
  uniform float uGrainStrength;        // subtle luminance-weighted 35mm grain
  uniform float uVignetteStrength;     // gentle wide-angle optical vignette
  uniform float uChromaticAberration;  // optional edge optical CA (default 0.0)
  uniform float uTime;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 safeSRGB(vec3 c) {
    return vec3(
      (c.r >= 0.0 && c.r <= 1.0) ? c.r : ((c.r > 1.0) ? 1.0 : 0.0),
      (c.g >= 0.0 && c.g <= 1.0) ? c.g : ((c.g > 1.0) ? 1.0 : 0.0),
      (c.b >= 0.0 && c.b <= 1.0) ? c.b : ((c.b > 1.0) ? 1.0 : 0.0)
    );
  }

  void main() {
    vec2 px = 1.0 / max(uResolution, vec2(1.0));
    vec4 inSample = texture2D(tInput, vUv);
    vec3 c = safeSRGB(inSample.rgb);
    float blurMask = clamp(inSample.a, 0.0, 1.0);

    // Optional subtle radial optical chromatic aberration (strongest toward frame corners)
    if (uChromaticAberration > 0.00005) {
      vec2 dc = vUv - 0.5;
      float r2 = dot(dc, dc);
      vec2 shift = dc * (uChromaticAberration * (0.35 + 1.8 * r2));
      float rCh = texture2D(tInput, clamp(vUv + shift, vec2(0.001), vec2(0.999))).r;
      float bCh = texture2D(tInput, clamp(vUv - shift, vec2(0.001), vec2(0.999))).b;
      c = safeSRGB(vec3(rCh, c.g, bCh));
    }

    // CoC-aware Clamped Unsharp Mask: razor-sharp on in-focus subject, zero noise amplification on creamy Bokeh!
    float effSharpness = uSharpness * (1.0 - smoothstep(0.06, 0.48, blurMask));
    if (effSharpness > 0.001) {
      vec3 blur =
        c * 0.25 +
        (safeSRGB(texture2D(tInput, vUv + vec2( px.x,  0.0)).rgb) +
         safeSRGB(texture2D(tInput, vUv + vec2(-px.x,  0.0)).rgb) +
         safeSRGB(texture2D(tInput, vUv + vec2( 0.0,  px.y)).rgb) +
         safeSRGB(texture2D(tInput, vUv + vec2( 0.0, -px.y)).rgb)) * 0.125 +
        (safeSRGB(texture2D(tInput, vUv + vec2( px.x,  px.y)).rgb) +
         safeSRGB(texture2D(tInput, vUv + vec2(-px.x,  px.y)).rgb) +
         safeSRGB(texture2D(tInput, vUv + vec2( px.x, -px.y)).rgb) +
         safeSRGB(texture2D(tInput, vUv + vec2(-px.x, -px.y)).rgb)) * 0.0625;

      vec3 detail = (c - blur) * effSharpness;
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

    // Subtle luminance-weighted 35mm organic grain at true 24fps cinema cadence (peaks in midtones)
    if (uGrainStrength > 0.0005) {
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float midMask = 4.0 * luma * (1.0 - luma);
      float frame24 = floor(uTime * 24.0) * 0.0416667;
      float n1 = hash12(gl_FragCoord.xy + fract(frame24 * 17.31) * 419.0);
      float n2 = hash12(gl_FragCoord.xy * 1.13 - fract(frame24 * 11.73) * 283.0);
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

export const AFTERLIGHT_TONEMAPPERS = [
  { id: 0, key: 'aces',       label: 'ACES Filmic' },
  { id: 1, key: 'agx',        label: 'AgX' },
  { id: 2, key: 'agx-punchy', label: 'AgX Punchy' },
];

export const CINEMA_POST_PRESETS = {
  museum: {
    toneMapping: 'agx-punchy',
    bloomStrength: 0.16,
    bloomThreshold: 1.15,
    splitToneStrength: 0.32,
    vignetteStrength: 0.34,
    grainStrength: 0.014,
    chromaticAberration: 0.0008,
    gradeSaturation: 1.03,
    gradeWarmth: 0.05,
    shadowLift: 0.006,
  },
  sanctuary: {
    toneMapping: 'agx-punchy',
    bloomStrength: 0.22,
    bloomThreshold: 1.08,
    lensDirtStrength: 0.24,
    splitToneStrength: 0.38,
    vignetteStrength: 0.36,
    grainStrength: 0.015,
    chromaticAberration: 0.0009,
    gradeSaturation: 1.04,
    gradeWarmth: 0.12,
    shadowLift: 0.008,
  },
  goldenHour: {
    toneMapping: 'agx-punchy',
    bloomStrength: 0.25,
    bloomThreshold: 1.02,
    lensDirtStrength: 0.28,
    splitToneStrength: 0.44,
    vignetteStrength: 0.38,
    grainStrength: 0.014,
    chromaticAberration: 0.001,
    gradeSaturation: 1.06,
    gradeWarmth: 0.26,
    shadowLift: 0.008,
  },
  nocturne: {
    toneMapping: 'agx',
    bloomStrength: 0.24,
    bloomThreshold: 0.98,
    lensDirtStrength: 0.20,
    splitToneStrength: 0.42,
    vignetteStrength: 0.42,
    grainStrength: 0.018,
    chromaticAberration: 0.0011,
    gradeSaturation: 1.04,
    gradeWarmth: -0.18,
    shadowLift: 0.010,
  },
  velocity: {
    toneMapping: 'agx-punchy',
    bloomStrength: 0.28,
    bloomThreshold: 1.05,
    lensDirtStrength: 0.26,
    splitToneStrength: 0.36,
    vignetteStrength: 0.40,
    grainStrength: 0.013,
    chromaticAberration: 0.0016,
    gradeSaturation: 1.08,
    gradeWarmth: -0.05,
    shadowLift: 0.006,
  },
  abyssal: {
    toneMapping: 'agx',
    bloomStrength: 0.26,
    bloomThreshold: 0.95,
    lensDirtStrength: 0.18,
    splitToneStrength: 0.30,
    vignetteStrength: 0.48,
    grainStrength: 0.016,
    chromaticAberration: 0.0014,
    gradeSaturation: 1.05,
    gradeWarmth: -0.28,
    shadowLift: 0.006,
  },
  volcanic: {
    toneMapping: 'agx-punchy',
    bloomStrength: 0.32,
    bloomThreshold: 0.92,
    lensDirtStrength: 0.28,
    splitToneStrength: 0.35,
    vignetteStrength: 0.44,
    grainStrength: 0.016,
    chromaticAberration: 0.0014,
    gradeSaturation: 1.08,
    gradeWarmth: 0.22,
    shadowLift: 0.005,
  },
  alpine: {
    toneMapping: 'agx',
    bloomStrength: 0.18,
    bloomThreshold: 1.18,
    lensDirtStrength: 0.16,
    splitToneStrength: 0.34,
    vignetteStrength: 0.30,
    grainStrength: 0.012,
    chromaticAberration: 0.0008,
    gradeSaturation: 1.04,
    gradeWarmth: -0.08,
    shadowLift: 0.006,
  },
};

function resolveToneMappingId(val) {
  if (typeof val === 'number') return Math.max(0, Math.min(2, val | 0));
  if (val === 'agx') return 1;
  if (val === 'agx-punchy' || val === 'agxPunchy') return 2;
  return 0;
}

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

  const presetDefaults = (opts.preset && CINEMA_POST_PRESETS[opts.preset]) ? CINEMA_POST_PRESETS[opts.preset] : {};
  const mergedOpts = { ...presetDefaults, ...opts };

  let qualityTier = (mergedOpts.quality === 'ultra' || mergedOpts.quality === 'balanced')
    ? mergedOpts.quality
    : getSavedQualityTier();

  const resolveMsaaForQuality = (tier, explicitMsaa = undefined) => {
    if (isMobile) {
      if (mergedOpts.mobileMsaaSamples !== undefined) return mergedOpts.mobileMsaaSamples;
      return (tier === 'ultra' && isWebGL2 && halfFloatRenderable) ? 2 : 0;
    }
    if (tier === 'ultra') {
      return explicitMsaa !== undefined ? explicitMsaa : 4;
    }
    // Balanced 60 FPS desktop default: 2x MSAA (never burn 4x MSAA bandwidth unless Ultra is active!)
    return explicitMsaa !== undefined ? Math.min(2, explicitMsaa) : 2;
  };

  const initialMsaa = resolveMsaaForQuality(qualityTier, mergedOpts.msaaSamples);

  const params = {
    exposureEV:          mergedOpts.exposureEV          ?? 0.0,
    autoExposure:        mergedOpts.autoExposure        ?? false,
    autoExposureSpeed:   Math.min(1.2, mergedOpts.autoExposureSpeed ?? 1.0),
    autoExposureKey:     mergedOpts.autoExposureKey     ?? 0.18,
    bloomStrength:       mergedOpts.bloomStrength       ?? 0.18,
    bloomThreshold:      mergedOpts.bloomThreshold      ?? 1.25,
    bloomKnee:           mergedOpts.bloomKnee           ?? 0.45,
    lensDirtStrength:    mergedOpts.lensDirtStrength    ?? 0.22,
    splitToneStrength:   mergedOpts.splitToneStrength   ?? 0.35,
    sharpness:           mergedOpts.sharpness           ?? (isMobile ? 0.45 : 0.70),
    grainStrength:       mergedOpts.grainStrength       ?? (isMobile ? 0.010 : 0.016),
    vignetteStrength:    mergedOpts.vignetteStrength    ?? 0.36,
    chromaticAberration: mergedOpts.chromaticAberration ?? 0.0,
    dofEnabled:          mergedOpts.dofEnabled          ?? false,
    focusDist:           mergedOpts.focusDist           ?? 6.0,
    aperture:            mergedOpts.aperture            ?? 2.8,
    focalLengthMm:       mergedOpts.focalLengthMm       ?? 35.0,
    dofMaxCoC:           mergedOpts.dofMaxCoC           ?? (isMobile ? 18.0 : 26.0),
    dofBokehHighlight:   mergedOpts.dofBokehHighlight   ?? 0.24,
    filmStock:           mergedOpts.filmStock           ?? 0,
    toneMapping:         resolveToneMappingId(mergedOpts.toneMapping ?? 'aces'),
    gradeSaturation:     mergedOpts.gradeSaturation     ?? 1.0,
    gradeWarmth:         mergedOpts.gradeWarmth         ?? 0.0,
    shadowLift:          mergedOpts.shadowLift          ?? 0.0,
    msaaSamples:         initialMsaa,
    quality:             qualityTier,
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

  // Full-res MSAA HDR target (2x MSAA Balanced desktop, 4x MSAA Ultra; leak-free live re-allocation via setMsaaSamples!)
  const hwMaxSamples = isWebGL2 ? (renderer.capabilities?.maxSamples ?? 0) : 0;
  let currentSamples = Math.min(Math.max(0, params.msaaSamples | 0), hwMaxSamples);
  params.msaaSamples = currentSamples;
  let hdrMsaaTarget = makeRT(width, height, {
    type: hdrType,
    depthBuffer: true,
    samples: currentSamples,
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

  // Separated Near/Far Bokeh DoF targets (half-res gather + flood-fill + quarter-res near dilate + full-res composite)
  const halfW = Math.max(1, width >> 1);
  const halfH = Math.max(1, height >> 1);
  const qtrW = Math.max(1, width >> 2);
  const qtrH = Math.max(1, height >> 2);
  const dofHalfTarget = makeRT(halfW, halfH, { type: hdrType });
  const dofNearDilateA = makeRT(qtrW, qtrH, { type: hdrType });
  const dofNearDilateB = makeRT(qtrW, qtrH, { type: hdrType });
  const dofFarTarget = makeRT(halfW, halfH, { type: hdrType });
  const dofFarFilled = makeRT(halfW, halfH, { type: hdrType });
  const dofNearTarget = makeRT(halfW, halfH, { type: hdrType });
  const dofNearFilled = makeRT(halfW, halfH, { type: hdrType });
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

  const dofRings = mergedOpts.dofRings ?? (isMobile ? 3 : 4);
  const dofPrefilterPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tScene:         { value: hdrDepthTarget.texture },
      tDepth:         { value: depthTex },
      uResolution:    { value: new THREE.Vector2(width, height) },
      uNear:          { value: camera.near ?? 0.1 },
      uFar:           { value: camera.far ?? 250.0 },
      uFocusDist:     { value: params.focusDist },
      uFocalLengthMm: { value: params.focalLengthMm },
      uAperture:      { value: params.aperture },
      uMaxCoC:        { value: params.dofMaxCoC },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: DOF_PREFILTER_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const dofNearDilatePass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput:     { value: dofHalfTarget.texture },
      uDirection: { value: new THREE.Vector2(1 / width, 0) },
      uMaxCoC:    { value: params.dofMaxCoC },
      uFirstPass: { value: 1.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: DOF_NEAR_DILATE_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const dofFarPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tHalf:           { value: dofHalfTarget.texture },
      uResolution:     { value: new THREE.Vector2(width, height) },
      uMaxCoC:         { value: params.dofMaxCoC },
      uBokehHighlight: { value: params.dofBokehHighlight },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: makeDofFarGatherFrag(dofRings),
    depthTest: false,
    depthWrite: false,
  }));

  const dofNearPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tHalf:           { value: dofHalfTarget.texture },
      tNearDilate:     { value: dofNearDilateB.texture },
      uResolution:     { value: new THREE.Vector2(width, height) },
      uMaxCoC:         { value: params.dofMaxCoC },
      uBokehHighlight: { value: params.dofBokehHighlight },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: makeDofNearGatherFrag(dofRings),
    depthTest: false,
    depthWrite: false,
  }));

  const dofFloodFillPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput:    { value: dofFarTarget.texture },
      uHalfRes:  { value: new THREE.Vector2(halfW, halfH) },
      uMaxCoC:   { value: params.dofMaxCoC },
      uNumRings: { value: dofRings },
      uIsNear:   { value: 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: DOF_FLOOD_FILL_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const dofCompositePass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tScene:         { value: hdrDepthTarget.texture },
      tDepth:         { value: depthTex },
      tFar:           { value: dofFarFilled.texture },
      tNear:          { value: dofNearFilled.texture },
      uResolution:    { value: new THREE.Vector2(width, height) },
      uNear:          { value: camera.near ?? 0.1 },
      uFar:           { value: camera.far ?? 250.0 },
      uFocusDist:     { value: params.focusDist },
      uFocalLengthMm: { value: params.focalLengthMm },
      uAperture:      { value: params.aperture },
      uMaxCoC:        { value: params.dofMaxCoC },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: DOF_COMPOSITE_FRAG,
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
      uToneMapping:       { value: params.toneMapping },
      uGradeSaturation:   { value: params.gradeSaturation },
      uGradeWarmth:       { value: params.gradeWarmth },
      uShadowLift:        { value: params.shadowLift },
      uDofActive:         { value: params.dofEnabled ? 1.0 : 0.0 },
      uDirectOutput:      { value: 0.0 },
      uResolution:        { value: new THREE.Vector2(width, height) },
      uVignetteStrength:  { value: params.vignetteStrength },
      uGrainStrength:     { value: params.grainStrength },
      uTime:              { value: 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: TONEMAP_GRADE_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  const finalPass = makePass(new THREE.ShaderMaterial({
    uniforms: {
      tInput:               { value: tonemapTarget.texture },
      uResolution:          { value: new THREE.Vector2(width, height) },
      uSharpness:           { value: params.sharpness },
      uGrainStrength:       { value: params.grainStrength },
      uVignetteStrength:    { value: params.vignetteStrength },
      uChromaticAberration: { value: params.chromaticAberration },
      uTime:                { value: 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: FINAL_SHARPEN_FRAG,
    depthTest: false,
    depthWrite: false,
  }));

  let elapsed = 0;

  function resizeAllTargets(nw, nh) {
    width = nw;
    height = nh;
    const hw = Math.max(1, width >> 1);
    const hh = Math.max(1, height >> 1);
    const qw = Math.max(1, width >> 2);
    const qh = Math.max(1, height >> 2);

    hdrMsaaTarget.setSize(width, height);
    hdrDepthTarget.setSize(width, height);
    dofHalfTarget.setSize(hw, hh);
    dofNearDilateA.setSize(qw, qh);
    dofNearDilateB.setSize(qw, qh);
    dofFarTarget.setSize(hw, hh);
    dofFarFilled.setSize(hw, hh);
    dofNearTarget.setSize(hw, hh);
    dofNearFilled.setSize(hw, hh);
    dofTarget.setSize(width, height);
    tonemapTarget.setSize(width, height);
    bloomCombined.setSize(hw, hh);

    for (let i = 0; i < BLOOM_MIPS; i++) {
      const mw = Math.max(1, width >> (i + 1));
      const mh = Math.max(1, height >> (i + 1));
      bloomA[i].setSize(mw, mh);
      bloomB[i].setSize(mw, mh);
    }

    dofPrefilterPass.material.uniforms.uResolution.value.set(width, height);
    dofFarPass.material.uniforms.uResolution.value.set(width, height);
    dofNearPass.material.uniforms.uResolution.value.set(width, height);
    dofFloodFillPass.material.uniforms.uHalfRes.value.set(hw, hh);
    dofCompositePass.material.uniforms.uResolution.value.set(width, height);
    tonemapPass.material.uniforms.uResolution.value.set(width, height);
    finalPass.material.uniforms.uResolution.value.set(width, height);
  }

  function setSize(w, h) {
    const dpr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
    const nw = Math.max(1, Math.floor(w * dpr));
    const nh = Math.max(1, Math.floor(h * dpr));
    if (nw === width && nh === height) return;
    resizeAllTargets(nw, nh);
  }

  // Live leak-free MSAA sample switch (disposes old multisample FBO before creating new one!)
  function setMsaaSamples(nextSamples) {
    const clamped = isWebGL2 ? Math.min(Math.max(0, nextSamples | 0), hwMaxSamples) : 0;
    if (clamped === currentSamples) return currentSamples;
    const oldTarget = hdrMsaaTarget;
    currentSamples = clamped;
    params.msaaSamples = clamped;
    hdrMsaaTarget = makeRT(width, height, {
      type: hdrType,
      depthBuffer: true,
      samples: currentSamples,
    });
    oldTarget.dispose();
    return currentSamples;
  }

  // Live Quality Tier switch ('balanced' -> 2x MSAA desktop / 0x mobile; 'ultra' -> 4x MSAA desktop / 2x mobile)
  function setQuality(tier = 'balanced') {
    const nextTier = tier === 'ultra' ? 'ultra' : 'balanced';
    qualityTier = nextTier;
    params.quality = nextTier;
    const targetMsaa = resolveMsaaForQuality(nextTier);
    setMsaaSamples(targetMsaa);
    // Sync drawing buffer dimensions in case caller updated renderer pixelRatio right before/after
    renderer.getDrawingBufferSize(drawSize);
    const nw = Math.max(1, drawSize.x | 0);
    const nh = Math.max(1, drawSize.y | 0);
    if (nw !== width || nh !== height) {
      resizeAllTargets(nw, nh);
    }
    return { quality: qualityTier, msaaSamples: currentSamples, width, height };
  }

  function syncDofUniforms() {
    dofPrefilterPass.material.uniforms.uFocusDist.value = params.focusDist;
    dofPrefilterPass.material.uniforms.uFocalLengthMm.value = params.focalLengthMm;
    dofPrefilterPass.material.uniforms.uAperture.value = params.aperture;
    dofPrefilterPass.material.uniforms.uMaxCoC.value = params.dofMaxCoC;

    dofNearDilatePass.material.uniforms.uMaxCoC.value = params.dofMaxCoC;

    dofFarPass.material.uniforms.uMaxCoC.value = params.dofMaxCoC;
    dofFarPass.material.uniforms.uBokehHighlight.value = params.dofBokehHighlight;

    dofNearPass.material.uniforms.uMaxCoC.value = params.dofMaxCoC;
    dofNearPass.material.uniforms.uBokehHighlight.value = params.dofBokehHighlight;

    dofFloodFillPass.material.uniforms.uMaxCoC.value = params.dofMaxCoC;

    dofCompositePass.material.uniforms.uFocusDist.value = params.focusDist;
    dofCompositePass.material.uniforms.uFocalLengthMm.value = params.focalLengthMm;
    dofCompositePass.material.uniforms.uAperture.value = params.aperture;
    dofCompositePass.material.uniforms.uMaxCoC.value = params.dofMaxCoC;
  }

  function setOptions(partial = {}) {
    if (partial.toneMapping !== undefined) {
      partial = { ...partial, toneMapping: resolveToneMappingId(partial.toneMapping) };
    }
    Object.assign(params, partial);
    prefilterPass.material.uniforms.uThreshold.value = params.bloomThreshold;
    prefilterPass.material.uniforms.uKnee.value = params.bloomKnee;
    autoExpPass.material.uniforms.uSpeed.value = Math.min(1.2, params.autoExposureSpeed);
    autoExpPass.material.uniforms.uKeyValue.value = params.autoExposureKey;

    syncDofUniforms();

    tonemapPass.material.uniforms.uExposureEV.value = params.exposureEV;
    tonemapPass.material.uniforms.uUseAutoExp.value = params.autoExposure ? 1.0 : 0.0;
    tonemapPass.material.uniforms.uBloomStrength.value = params.bloomStrength;
    tonemapPass.material.uniforms.uLensDirtStrength.value = params.lensDirtStrength;
    tonemapPass.material.uniforms.uSplitToneStrength.value = params.splitToneStrength;
    tonemapPass.material.uniforms.uFilmStock.value = params.filmStock | 0;
    tonemapPass.material.uniforms.uToneMapping.value = resolveToneMappingId(params.toneMapping);
    tonemapPass.material.uniforms.uGradeSaturation.value = params.gradeSaturation;
    tonemapPass.material.uniforms.uGradeWarmth.value = params.gradeWarmth;
    tonemapPass.material.uniforms.uShadowLift.value = params.shadowLift;
    tonemapPass.material.uniforms.uDofActive.value = params.dofEnabled ? 1.0 : 0.0;

    finalPass.material.uniforms.uSharpness.value = params.sharpness;
    finalPass.material.uniforms.uGrainStrength.value = params.grainStrength;
    finalPass.material.uniforms.uChromaticAberration.value = params.chromaticAberration;
    // Wide-angle lenses naturally carry slightly stronger corner vignette
    const lensVigFactor = params.dofEnabled ? Math.min(1.45, Math.max(0.7, 35.0 / Math.max(params.focalLengthMm, 18.0))) : 1.0;
    finalPass.material.uniforms.uVignetteStrength.value = params.vignetteStrength * lensVigFactor;
    tonemapPass.material.uniforms.uVignetteStrength.value = params.vignetteStrength * lensVigFactor;
    tonemapPass.material.uniforms.uGrainStrength.value = params.grainStrength;
  }

  function applyPreset(presetName, overrides = {}) {
    const p = CINEMA_POST_PRESETS[presetName];
    if (!p) return false;
    setOptions({ ...p, ...overrides });
    return true;
  }

  function setFocusTarget(targetDist, dt = 0.016, speed = 6.5) {
    const safeTarget = Math.max(0.25, Number(targetDist) || params.focusDist);
    const alpha = 1.0 - Math.exp(-Math.max(0.001, dt) * speed);
    params.focusDist += (safeTarget - params.focusDist) * alpha;
    dofPrefilterPass.material.uniforms.uFocusDist.value = params.focusDist;
    dofCompositePass.material.uniforms.uFocusDist.value = params.focusDist;
    return params.focusDist;
  }

  function render(dt = 0.016, overrideScene = scene, overrideCamera = camera) {
    elapsed += Math.min(0.1, Math.max(0, dt));

    // Keep drawing buffer dimensions synced automatically
    renderer.getDrawingBufferSize(drawSize);
    if ((drawSize.x | 0) !== width || (drawSize.y | 0) !== height) {
      resizeAllTargets(Math.max(1, drawSize.x | 0), Math.max(1, drawSize.y | 0));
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

    // 2. Optional Zero-Noise 4-Pass Separated Near/Far Circular Bokeh DoF in linear HDR
    let hdrColorTex = captureTarget.texture;
    if (params.dofEnabled) {
      const camNear = overrideCamera.near ?? 0.1;
      const camFar = overrideCamera.far ?? 250.0;

      // 2A. Half-res Karis-stabilized prefilter + signed CoC
      dofPrefilterPass.material.uniforms.tScene.value = hdrDepthTarget.texture;
      dofPrefilterPass.material.uniforms.tDepth.value = depthTex;
      dofPrefilterPass.material.uniforms.uNear.value = camNear;
      dofPrefilterPass.material.uniforms.uFar.value = camFar;
      renderer.setRenderTarget(dofHalfTarget);
      renderer.render(dofPrefilterPass.scene, fsCam);

      // 2B. Separable quarter-res near-field CoC dilation (H -> V)
      const dilateStepPx = Math.max(1.0, params.dofMaxCoC * 0.28);
      dofNearDilatePass.material.uniforms.tInput.value = dofHalfTarget.texture;
      dofNearDilatePass.material.uniforms.uDirection.value.set(dilateStepPx / width, 0.0);
      dofNearDilatePass.material.uniforms.uFirstPass.value = 1.0;
      renderer.setRenderTarget(dofNearDilateA);
      renderer.render(dofNearDilatePass.scene, fsCam);

      dofNearDilatePass.material.uniforms.tInput.value = dofNearDilateA.texture;
      dofNearDilatePass.material.uniforms.uDirection.value.set(0.0, dilateStepPx / height);
      dofNearDilatePass.material.uniforms.uFirstPass.value = 0.0;
      renderer.setRenderTarget(dofNearDilateB);
      renderer.render(dofNearDilatePass.scene, fsCam);

      // 2C. Deterministic 4-ring circular Far-field + Near-field gathers (ZERO IGN stipple!)
      dofFarPass.material.uniforms.tHalf.value = dofHalfTarget.texture;
      renderer.setRenderTarget(dofFarTarget);
      renderer.render(dofFarPass.scene, fsCam);

      dofNearPass.material.uniforms.tHalf.value = dofHalfTarget.texture;
      dofNearPass.material.uniforms.tNearDilate.value = dofNearDilateB.texture;
      renderer.setRenderTarget(dofNearTarget);
      renderer.render(dofNearPass.scene, fsCam);

      // 2D. CoC-adaptive circular flood-fill pass eliminates 100% of halftone ring dots inside bright bokeh discs!
      dofFloodFillPass.material.uniforms.tInput.value = dofFarTarget.texture;
      dofFloodFillPass.material.uniforms.uIsNear.value = 0.0;
      renderer.setRenderTarget(dofFarFilled);
      renderer.render(dofFloodFillPass.scene, fsCam);

      dofFloodFillPass.material.uniforms.tInput.value = dofNearTarget.texture;
      dofFloodFillPass.material.uniforms.uIsNear.value = 1.0;
      renderer.setRenderTarget(dofNearFilled);
      renderer.render(dofFloodFillPass.scene, fsCam);

      // 2E. Full-res 3x3 tent reconstruction + tack-sharp focal plane composite
      dofCompositePass.material.uniforms.tScene.value = hdrDepthTarget.texture;
      dofCompositePass.material.uniforms.tDepth.value = depthTex;
      dofCompositePass.material.uniforms.tFar.value = dofFarFilled.texture;
      dofCompositePass.material.uniforms.tNear.value = dofNearFilled.texture;
      dofCompositePass.material.uniforms.uNear.value = camNear;
      dofCompositePass.material.uniforms.uFar.value = camFar;
      renderer.setRenderTarget(dofTarget);
      renderer.render(dofCompositePass.scene, fsCam);
      hdrColorTex = dofTarget.texture;
    }

    // 3. Restrained Separable Gaussian Bloom (Quarter-Res 4-Mip in Balanced 60 FPS; Full Half-Res 5-Mip in Ultra!)
    let activeBloomTex = bloomCombined.texture;
    if (params.bloomStrength > 0.0005 || params.filmStock === 2) {
      if (qualityTier === 'ultra') {
        prefilterPass.material.uniforms.tInput.value = hdrColorTex;
        renderer.setRenderTarget(bloomA[0]);
        renderer.render(prefilterPass.scene, fsCam);

        for (let i = 0; i < BLOOM_MIPS; i++) {
          const mw = bloomA[i].width;
          const mh = bloomA[i].height;
          blurPass.material.uniforms.tInput.value = (i === 0) ? bloomA[0].texture : bloomA[i - 1].texture;
          blurPass.material.uniforms.uDirection.value.set(1.0 / mw, 0.0);
          renderer.setRenderTarget(bloomB[i]);
          renderer.render(blurPass.scene, fsCam);

          blurPass.material.uniforms.tInput.value = bloomB[i].texture;
          blurPass.material.uniforms.uDirection.value.set(0.0, 1.0 / mh);
          renderer.setRenderTarget(bloomA[i]);
          renderer.render(blurPass.scene, fsCam);
        }

        bloomCombinePass.material.uniforms.tMip0.value = bloomA[0].texture;
        bloomCombinePass.material.uniforms.tMip1.value = bloomA[1].texture;
        bloomCombinePass.material.uniforms.tMip2.value = bloomA[2].texture;
        bloomCombinePass.material.uniforms.tMip3.value = bloomA[3].texture;
        bloomCombinePass.material.uniforms.tMip4.value = bloomA[4].texture;
        renderer.setRenderTarget(bloomCombined);
        renderer.render(bloomCombinePass.scene, fsCam);
        activeBloomTex = bloomCombined.texture;
      } else {
        // Balanced 60 FPS: start directly at quarter-res mip 1 -> 80% less bloom pixel fill, identical dreamy glow!
        prefilterPass.material.uniforms.tInput.value = hdrColorTex;
        renderer.setRenderTarget(bloomA[1]);
        renderer.render(prefilterPass.scene, fsCam);

        for (let i = 1; i < BLOOM_MIPS; i++) {
          const mw = bloomA[i].width;
          const mh = bloomA[i].height;
          blurPass.material.uniforms.tInput.value = (i === 1) ? bloomA[1].texture : bloomA[i - 1].texture;
          blurPass.material.uniforms.uDirection.value.set(1.0 / mw, 0.0);
          renderer.setRenderTarget(bloomB[i]);
          renderer.render(blurPass.scene, fsCam);

          blurPass.material.uniforms.tInput.value = bloomB[i].texture;
          blurPass.material.uniforms.uDirection.value.set(0.0, 1.0 / mh);
          renderer.setRenderTarget(bloomA[i]);
          renderer.render(blurPass.scene, fsCam);
        }

        // Combine all 4 quarter..1/32 mips into quarter-res bloomB[1] (zero extra FBO allocation!)
        bloomCombinePass.material.uniforms.tMip0.value = bloomA[1].texture;
        bloomCombinePass.material.uniforms.tMip1.value = bloomA[1].texture;
        bloomCombinePass.material.uniforms.tMip2.value = bloomA[2].texture;
        bloomCombinePass.material.uniforms.tMip3.value = bloomA[3].texture;
        bloomCombinePass.material.uniforms.tMip4.value = bloomA[4].texture;
        renderer.setRenderTarget(bloomB[1]);
        renderer.render(bloomCombinePass.scene, fsCam);
        activeBloomTex = bloomB[1].texture;
      }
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

    // 5. Filmic Tonemap (AgX / AgX Punchy / ACES) + Split Tone + Film Stock
    // In Balanced non-DoF mode, fuse Vignette + 24fps Grain directly to screen (saves full-res FBO + 9-tap read pass!)
    const useDirectBalanced = (qualityTier !== 'ultra' && !params.dofEnabled);
    tonemapPass.material.uniforms.tScene.value = hdrColorTex;
    tonemapPass.material.uniforms.tBloom.value = activeBloomTex;
    tonemapPass.material.uniforms.tAutoExp.value = curExpTex;
    tonemapPass.material.uniforms.uDofActive.value = params.dofEnabled ? 1.0 : 0.0;
    tonemapPass.material.uniforms.uDirectOutput.value = useDirectBalanced ? 1.0 : 0.0;
    tonemapPass.material.uniforms.uTime.value = elapsed;

    if (useDirectBalanced) {
      renderer.setRenderTarget(prevTarget);
      renderer.render(tonemapPass.scene, fsCam);
    } else {
      renderer.setRenderTarget(tonemapTarget);
      renderer.render(tonemapPass.scene, fsCam);

      // 6. Clamped Unsharp Mask (-18%/+24%) + 35mm Grain + Optical Vignette -> Screen
      finalPass.material.uniforms.tInput.value = tonemapTarget.texture;
      finalPass.material.uniforms.uTime.value = elapsed;
      renderer.setRenderTarget(prevTarget);
      renderer.render(finalPass.scene, fsCam);
    }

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
    dofHalfTarget.dispose();
    dofNearDilateA.dispose();
    dofNearDilateB.dispose();
    dofFarTarget.dispose();
    dofFarFilled.dispose();
    dofNearTarget.dispose();
    dofNearFilled.dispose();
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
    dofPrefilterPass.material.dispose();
    dofNearDilatePass.material.dispose();
    dofFarPass.material.dispose();
    dofNearPass.material.dispose();
    dofFloodFillPass.material.dispose();
    dofCompositePass.material.dispose();
    tonemapPass.material.dispose();
    finalPass.material.dispose();
  }

  return {
    params,
    render,
    setSize,
    setMsaaSamples,
    setQuality,
    getQuality: () => qualityTier,
    setOptions,
    applyPreset,
    setFocusTarget,
    capturePNG,
    get size() { return { width, height }; },
    dispose,
  };
}
