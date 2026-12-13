// film-camera.js — Zero-Dependency Simulated 35mm Leica Film Camera Mode for Three.js r170
// Drop-in optical Depth-of-Field bokeh (Vogel-disk CoC), physical Aperture/Shutter/ISO EV reciprocity,
// 5 authentic 35mm film stocks (Portra 400, CineStill 800T w/ crimson halation, Velvia 50, Ilford HP5,
// Kodachrome 64), silver-halide grain, click-to-autofocus, focus peaking, mechanical SLR shutter audio,
// and instant HUD-free PNG Contact Sheet + Lightbox.
//
// Zero GPU overhead when inactive (`pass.enabled = false`).

import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const FOCAL_LENGTHS = [24, 35, 50, 85];
export const APERTURES     = [1.4, 2.0, 2.8, 4.0, 5.6, 8.0, 11.0, 16.0];
export const SHUTTERS      = [30, 60, 125, 250, 500, 1000, 2000, 4000]; // denominators: 1/N sec
export const ISOS          = [100, 400, 800, 3200];

export const FILM_STOCKS = [
  { id: 0, key: 'portra400',   label: 'PORTRA 400',     short: 'PORTRA',  tag: 'Warm Golden · Soft Toe' },
  { id: 1, key: 'cinestill800',label: 'CINESTILL 800T', short: '800T',    tag: 'Tungsten · Red Halation' },
  { id: 2, key: 'velvia50',    label: 'VELVIA 50',      short: 'VELVIA',  tag: 'Vivid Emerald & Gold Slide' },
  { id: 3, key: 'ilfordhp5',   label: 'ILFORD HP5',     short: 'HP5 B&W', tag: 'Monochrome Silver Contrast' },
  { id: 4, key: 'kodachrome64',label: 'KODACHROME 64',  short: 'KODA 64', tag: 'Archival Deep Red & Ochre' },
];

// Baseline balanced exposure: f/4.0 · 1/125s · ISO 400 = 0.0 EV
export function computeEVOffset(fStop, shutterDenom, iso) {
  const apertureEV = Math.log2((4.0 * 4.0) / Math.max(fStop * fStop, 0.25));
  const shutterEV  = Math.log2(125.0 / Math.max(shutterDenom, 1.0));
  const isoEV      = Math.log2(Math.max(iso, 25.0) / 400.0);
  return apertureEV + shutterEV + isoEV;
}

// Pick nearest shutter speed denominator that keeps EV closest to 0 for Aperture-Priority [A]
export function solveAutoShutter(fStop, iso) {
  const targetDenom = 125.0 * (4.0 * 4.0) / (fStop * fStop) * (iso / 400.0);
  let best = SHUTTERS[0];
  let bestDiff = Infinity;
  for (let i = 0; i < SHUTTERS.length; i++) {
    const diff = Math.abs(Math.log2(SHUTTERS[i]) - Math.log2(Math.max(1, targetDenom)));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = SHUTTERS[i];
    }
  }
  return best;
}

// ============================================================================
// Optical DoF Bokeh + 5-Stock 35mm Film Shader
// ============================================================================
const FilmCameraShader = {
  name: 'FilmCameraShader',
  uniforms: {
    tDiffuse:       { value: null },
    uDepthTex:      { value: null },
    uHasDepth:      { value: 0.0 },
    uEnabled:       { value: 0.0 },
    uInputLinear:   { value: 0.0 },
    uResolution:    { value: new THREE.Vector2(1280, 720) },
    uCameraNear:    { value: 0.1 },
    uCameraFar:     { value: 250.0 },
    uFocalLengthMm: { value: 50.0 },
    uFStop:         { value: 4.0 },
    uFocusDist:     { value: 6.0 },
    uEvOffset:      { value: 0.0 },
    uIso:           { value: 400.0 },
    uStock:         { value: 0 },
    uFocusPeaking:  { value: 0.0 },
    uTime:          { value: 0.0 },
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
    uniform sampler2D uDepthTex;
    uniform float uHasDepth;
    uniform float uEnabled;
    uniform float uInputLinear;
    uniform vec2  uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uFocalLengthMm;
    uniform float uFStop;
    uniform float uFocusDist;
    uniform float uEvOffset;
    uniform float uIso;
    uniform int   uStock;
    uniform float uFocusPeaking;
    uniform float uTime;

    varying vec2 vUv;

    const float PI = 3.14159265359;
    const float GOLDEN_ANGLE = 2.39996322973;

    float luma(vec3 c) {
      return dot(c, vec3(0.2126, 0.7152, 0.0722));
    }

    vec3 toLinear(vec3 c) {
      return uInputLinear > 0.5 ? max(c, vec3(0.0)) : pow(max(c, vec3(0.0)), vec3(2.2));
    }

    vec3 toDisplay(vec3 c) {
      return uInputLinear > 0.5 ? max(c, vec3(0.0)) : pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
    }

    // Interleaved Gradient Noise (Jimenez 2014) for alias-free rotated Vogel bokeh
    float ign(vec2 fragCoord) {
      vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
      return fract(magic.z * fract(dot(fragCoord, magic.xy)));
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float readLinearDepth(vec2 uv) {
      float z = texture2D(uDepthTex, clamp(uv, vec2(0.001), vec2(0.999))).x;
      float ndc = z * 2.0 - 1.0;
      return (2.0 * uCameraNear * uCameraFar) / max(uCameraFar + uCameraNear - ndc * (uCameraFar - uCameraNear), 1e-4);
    }

    // Physical 35mm full-frame (24mm sensor height) thin-lens signed Circle of Confusion (in UV-Y radius units)
    // Negative = foreground (closer than focusDist), Positive = background (farther than focusDist)
    float computeSignedCoC(float depth) {
      float f = uFocalLengthMm * 0.001; // meters
      float focusD = max(uFocusDist, f + 0.15);
      float d = max(depth, uCameraNear);
      float signedMeters = (d - focusD) * (f * f) / max(d * (focusD - f) * uFStop, 1e-5);
      // 24mm vertical sensor height -> radius in UV-Y (diameter / 2 / 0.024), gentle 1.35x optical presence
      float cocRadius = (signedMeters / 0.024) * 0.68;
      return clamp(cocRadius, -0.026, 0.026);
    }

    // Subtle soft-knee filmic highlight shoulder so manual +EV feels like analog film overexposure
    vec3 applyFilmicEV(vec3 lin, float ev) {
      float gain = exp2(clamp(ev, -3.5, 3.5));
      vec3 c = lin * gain;
      // Preserve midtones while rolling off hot highlights gracefully (analog latitude)
      vec3 shoulder = c / (1.0 + max(c - 0.65, vec3(0.0)) * 0.62);
      return mix(c, shoulder, smoothstep(0.55, 1.35, max(c.r, max(c.g, c.b))));
    }

    vec3 saturateColor(vec3 c, float sat) {
      float y = luma(c);
      return max(vec3(0.0), mix(vec3(y), c, sat));
    }

    vec3 applyFilmStock(vec3 lin, vec2 uv, vec2 aspectInv) {
      vec3 c = lin;

      if (uStock == 0) {
        // PORTRA 400: warm creamy highlights, gentle shadow toe lift, pastel skin/wood tones
        c = c * vec3(1.045, 1.005, 0.945);
        c = max(c, vec3(0.0)) + vec3(0.011, 0.009, 0.008) * (1.0 - smoothstep(0.0, 0.35, luma(c)));
        // Gentle warm midtone highlight creaminess
        float m = luma(c);
        c = mix(c, c * vec3(1.03, 0.995, 0.95), smoothstep(0.25, 0.85, m));
        c = saturateColor(c, 0.95);
        // Subtle gentle S-curve
        c = pow(max(c, vec3(0.0)), vec3(0.97));
      } else if (uStock == 1) {
        // CINESTILL 800T: tungsten cool shadows + subtle remjet-free crimson highlight halation
        vec3 halation = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          float ang = float(i) * (PI * 0.25) + 0.35;
          vec2 dir = vec2(cos(ang), sin(ang)) * aspectInv;
          vec3 s1 = toLinear(texture2D(tDiffuse, clamp(uv + dir * 0.0085, vec2(0.001), vec2(0.999))).rgb);
          vec3 s2 = toLinear(texture2D(tDiffuse, clamp(uv + dir * 0.0190, vec2(0.001), vec2(0.999))).rgb);
          float b1 = smoothstep(0.68, 1.25, max(s1.r, max(s1.g, s1.b)));
          float b2 = smoothstep(0.75, 1.35, max(s2.r, max(s2.g, s2.b)));
          halation += (s1 * b1 * 0.65 + s2 * b2 * 0.35);
        }
        halation *= (1.0 / 8.0);
        // Cool tungsten shadow balance, punchy highlights
        float lum = luma(c);
        vec3 shadowTint = vec3(0.86, 0.99, 1.13);
        vec3 hiTint     = vec3(1.05, 0.99, 0.96);
        c *= mix(shadowTint, hiTint, smoothstep(0.08, 0.72, lum));
        c = saturateColor(c, 1.08);
        // Authentic red-orange halation bloom around bright sources (scales with manual EV)
        float evGain = exp2(clamp(uEvOffset, -2.5, 2.5));
        c += halation * evGain * vec3(0.55, 0.11, 0.025);
        // Slight contrast punch
        c = pow(max(c, vec3(0.0)), vec3(1.04));
      } else if (uStock == 2) {
        // VELVIA 50: vivid slide film — deep shadows, lush emerald & warm gold saturation
        c = pow(max(c, vec3(0.0)), vec3(1.08));
        c = saturateColor(c, 1.28);
        // Push emerald greens & warm highlights while keeping rich deep cyan-indigo shadows
        float lum = luma(c);
        c *= mix(vec3(0.94, 0.98, 1.06), vec3(1.05, 1.03, 0.96), smoothstep(0.10, 0.75, lum));
        c.g = mix(c.g, c.g * 1.04, smoothstep(0.05, 0.5, c.g - c.r));
      } else if (uStock == 3) {
        // ILFORD HP5 400: classic panchromatic B&W silver gelatin contrast
        // Slightly red-weighted panchromatic response for sculptural stone & dramatic skies
        float mono = dot(c, vec3(0.34, 0.54, 0.12));
        // Expressive filmic S-curve with velvety toe & luminous silver highlights
        mono = clamp(mono, 0.0, 2.5);
        float sCurve = mono * mono * (3.0 - 2.0 * clamp(mono, 0.0, 1.0));
        mono = mix(mono, sCurve, 0.38);
        mono = mono * 1.04 + 0.008 * (1.0 - smoothstep(0.0, 0.25, mono));
        // Subtle warm silver-paper selenium tone
        c = vec3(mono) * vec3(1.012, 1.000, 0.982);
      } else {
        // KODACHROME 64: iconic archival deep reds, golden warmth, rich cyan-blue shadows
        float lum = luma(c);
        c *= mix(vec3(0.92, 0.98, 1.04), vec3(1.08, 1.01, 0.90), smoothstep(0.12, 0.72, lum));
        // Boost deep vermilion/crimson reds and archival golden yellows
        float redMask = smoothstep(0.0, 0.35, c.r - max(c.g, c.b));
        c.r *= 1.0 + 0.14 * redMask;
        c.b *= 1.0 - 0.08 * redMask;
        c = saturateColor(c, 1.12);
        c = pow(max(c, vec3(0.0)), vec3(1.05));
      }

      return max(c, vec3(0.0));
    }

    void main() {
      vec4 baseTex = texture2D(tDiffuse, vUv);
      if (uEnabled < 0.5) {
        gl_FragColor = baseTex;
        return;
      }

      float aspect = uResolution.x / max(uResolution.y, 1.0);
      vec2 aspectInv = vec2(1.0 / aspect, 1.0);

      vec3 accumLinear = toLinear(baseTex.rgb);
      float centerDepth = uCameraFar;
      float centerCoC = 0.0;

      if (uHasDepth > 0.5) {
        centerDepth = readLinearDepth(vUv);
        centerCoC = computeSignedCoC(centerDepth);

        // Quick 4-tap near-field probe so defocused foreground edges bleed smoothly over sharp backgrounds
        float nearProbeCoC = centerCoC;
        float probeR = min(0.014, 0.006 * (50.0 / max(uFocalLengthMm, 24.0)) * (4.0 / max(uFStop, 1.4)) + 0.004);
        nearProbeCoC = min(nearProbeCoC, computeSignedCoC(readLinearDepth(vUv + vec2( probeR, 0.0) * aspectInv)));
        nearProbeCoC = min(nearProbeCoC, computeSignedCoC(readLinearDepth(vUv + vec2(-probeR, 0.0) * aspectInv)));
        nearProbeCoC = min(nearProbeCoC, computeSignedCoC(readLinearDepth(vUv + vec2(0.0,  probeR) * aspectInv)));
        nearProbeCoC = min(nearProbeCoC, computeSignedCoC(readLinearDepth(vUv + vec2(0.0, -probeR) * aspectInv)));

        float gatherRadius = max(abs(centerCoC), abs(min(0.0, nearProbeCoC)));

        // Skip bokeh gather completely when CoC is sub-pixel (stopped down f/11-f/16 or in-focus plane)
        if (gatherRadius > 0.0012) {
          float rot = ign(gl_FragCoord.xy) * 2.0 * PI;
          vec3 sumCol = accumLinear * 0.5;
          float sumW = 0.5;
          float highlightBoost = smoothstep(0.003, 0.015, gatherRadius) * 1.65;

          const int TAPS = 24;
          for (int i = 0; i < TAPS; i++) {
            float fi = float(i) + 0.5;
            float rNorm = sqrt(fi / float(TAPS));
            float r = rNorm * gatherRadius;
            float theta = fi * GOLDEN_ANGLE + rot;
            vec2 offset = vec2(cos(theta), sin(theta)) * r * aspectInv;
            vec2 sUv = clamp(vUv + offset, vec2(0.001), vec2(0.999));

            float sDepth = readLinearDepth(sUv);
            float sCoC = computeSignedCoC(sDepth);

            // Near/far depth-bleed protection:
            // - Foreground sample (closer than center) bleeds if its own CoC covers the center pixel
            // - Background sample contributes only if center pixel itself is defocused at this radius
            float w = 0.0;
            if (sDepth < centerDepth - 0.05) {
              w = smoothstep(r * 0.72, r * 1.15 + 0.0008, abs(sCoC));
            } else {
              float centerAllows = smoothstep(r * 0.72, r * 1.15 + 0.0008, abs(centerCoC));
              float sampleBlurry = smoothstep(0.0005, 0.0045, abs(sCoC) + abs(centerCoC));
              w = centerAllows * sampleBlurry;
            }

            if (w > 0.001) {
              vec3 sLin = toLinear(texture2D(tDiffuse, sUv).rgb);
              // Luminous optical bokeh highlight weighting
              float bokehLuma = 1.0 + highlightBoost * smoothstep(0.65, 1.35, luma(sLin));
              float fw = w * bokehLuma;
              sumCol += sLin * fw;
              sumW += fw;
            }
          }
          accumLinear = sumCol / max(sumW, 1e-4);
        }
      }

      // Physical manual EV exposure offset (f/4, 1/125s, ISO 400 = 0 EV)
      vec3 graded = applyFilmicEV(accumLinear, uEvOffset);

      // 5 authentic 35mm film stock emulations (+ CineStill crimson halation)
      graded = applyFilmStock(graded, vUv, aspectInv);

      // Optical lens vignette (cos^4 falloff, subtly stronger wide open at f/1.4)
      vec2 centered = (vUv - 0.5) * vec2(aspect / 1.5, 1.0);
      float r2 = dot(centered, centered);
      float wideOpen = clamp((4.0 - uFStop) / 2.6, 0.0, 1.0);
      float vigStrength = mix(0.28, 0.52, wideOpen);
      float vignette = clamp(1.0 - r2 * vigStrength, 0.52, 1.0);
      graded *= vignette;

      // Convert back to display space
      vec3 outCol = toDisplay(graded);

      // Organic ISO-scaled 35mm silver-halide film grain (midtone-weighted, quieter in specular highs)
      float isoNorm = clamp(log2(max(uIso, 50.0) / 100.0) / 5.0, 0.0, 1.0); // 0 at ISO 100 -> 1 at ISO 3200
      float grainAmp = mix(0.012, 0.095, isoNorm * isoNorm * 0.65 + isoNorm * 0.35);
      // Velvia 50 is ultra-fine grain; HP5 has classic crisp tactile grain
      if (uStock == 2) grainAmp *= 0.65;
      if (uStock == 3) grainAmp *= 1.18;

      vec2 grainCoord = floor(gl_FragCoord.xy * mix(1.0, 0.72, isoNorm));
      float tSeed = fract(uTime * 17.31);
      float gLuma = (hash12(grainCoord + tSeed * 131.7) + hash12(grainCoord * 1.17 - tSeed * 89.3) - 1.0);
      float midMask = 1.0 - smoothstep(0.65, 1.0, luma(outCol)) * 0.65;
      if (uStock == 3) {
        outCol += vec3(gLuma * grainAmp * midMask);
      } else {
        float gR = hash12(grainCoord + vec2(17.1, 3.7) + tSeed * 71.3) - 0.5;
        float gB = hash12(grainCoord + vec2(5.3, 41.9) - tSeed * 53.1) - 0.5;
        vec3 chromaGrain = vec3(gR, 0.0, gB) * (grainAmp * 0.35);
        outCol += (vec3(gLuma * grainAmp) + chromaGrain) * midMask;
      }

      // Optional Leica-style Focus Peaking overlay on exact focal plane (auto-off during capture!)
      if (uFocusPeaking > 0.5 && uHasDepth > 0.5) {
        float inFocus = 1.0 - smoothstep(0.0004, 0.0022, abs(centerCoC));
        if (inFocus > 0.01) {
          vec2 px = 1.0 / max(uResolution, vec2(1.0));
          float lL = luma(texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb);
          float lR = luma(texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb);
          float lD = luma(texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb);
          float lU = luma(texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb);
          float edge = length(vec2(lR - lL, lU - lD));
          float peak = smoothstep(0.055, 0.16, edge) * inFocus;
          outCol = mix(outCol, vec3(1.0, 0.25, 0.16), peak * 0.85);
        }
      }

      gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), baseTex.a);
    }
  `,
};

export function createFilmCameraPass(options = {}) {
  const pass = new ShaderPass(FilmCameraShader);
  pass.enabled = false;
  pass.uniforms.uInputLinear.value = options.inputIsLinear ? 1.0 : 0.0;
  if (options.depthTexture) {
    pass.uniforms.uDepthTex.value = options.depthTexture;
    pass.uniforms.uHasDepth.value = 1.0;
  }
  return pass;
}

// ============================================================================
// Synthesized Tactile Mechanical SLR Shutter & Mirror-Slap Audio (Web Audio)
// ============================================================================
let _shutterAudioCtx = null;

function playMechanicalShutterSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_shutterAudioCtx) _shutterAudioCtx = new AudioCtx();
    const ctx = _shutterAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;

    // 1. Resonant mirror-slap low-mid mechanical thump
    const mirrorOsc = ctx.createOscillator();
    const mirrorGain = ctx.createGain();
    mirrorOsc.type = 'triangle';
    mirrorOsc.frequency.setValueAtTime(145, now);
    mirrorOsc.frequency.exponentialRampToValueAtTime(48, now + 0.042);
    mirrorGain.gain.setValueAtTime(0.001, now);
    mirrorGain.gain.linearRampToValueAtTime(0.28, now + 0.003);
    mirrorGain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
    mirrorOsc.connect(mirrorGain).connect(ctx.destination);
    mirrorOsc.start(now);
    mirrorOsc.stop(now + 0.056);

    // Helper for metallic focal-plane curtain transient bursts
    const curtainBurst = (delaySec, centerHz, q, peak, dur) => {
      const len = Math.max(128, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-i / (len * 0.24));
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = centerHz;
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(peak, now + delaySec);
      g.gain.exponentialRampToValueAtTime(0.001, now + delaySec + dur);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now + delaySec);
    };

    // 2. First curtain crisp metallic click
    curtainBurst(0.002, 3400, 1.8, 0.42, 0.024);
    // 3. Second curtain snap (18ms later)
    curtainBurst(0.020, 2650, 2.2, 0.34, 0.028);
    // 4. Mirror return damped clack
    curtainBurst(0.046, 980, 1.4, 0.16, 0.032);
  } catch (_) {
    // AudioContext blocked or unavailable — fail silently
  }
}

// ============================================================================
// Scoped Leica / Rangefinder Viewfinder Styles
// ============================================================================
const FILM_CAM_CSS = /* css */ `
.gfc-pill {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 420;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 13px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(10, 11, 14, 0.66);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: rgba(246, 244, 238, 0.94);
  font: 600 11px/1 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease, opacity 0.2s ease;
  user-select: none;
}
.gfc-pill:hover {
  border-color: rgba(226, 62, 46, 0.85);
  background: rgba(16, 17, 21, 0.84);
  transform: translateY(-1px);
}
.gfc-pill-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e23e2e;
  box-shadow: 0 0 8px rgba(226, 62, 46, 0.75);
}
.gfc-pill.gfc-active {
  border-color: rgba(226, 62, 46, 0.95);
  background: rgba(28, 12, 11, 0.86);
}
.gfc-pill.gfc-hidden {
  opacity: 0;
  pointer-events: none;
}

.gfc-vf {
  position: fixed;
  inset: 0;
  z-index: 410;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.18s ease;
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  color: rgba(246, 244, 238, 0.94);
  user-select: none;
}
.gfc-vf.gfc-open {
  opacity: 1;
}

/* Rule-of-thirds optical hairlines & Leica framelines */
.gfc-framelines {
  position: absolute;
  inset: 22px 26px 134px 26px;
  pointer-events: none;
}
.gfc-corner {
  position: absolute;
  width: 22px;
  height: 22px;
  border-color: rgba(255, 250, 240, 0.62);
  border-style: solid;
  border-width: 0;
}
.gfc-tl { top: 0; left: 0; border-top-width: 1.5px; border-left-width: 1.5px; }
.gfc-tr { top: 0; right: 0; border-top-width: 1.5px; border-right-width: 1.5px; }
.gfc-bl { bottom: 0; left: 0; border-bottom-width: 1.5px; border-left-width: 1.5px; }
.gfc-br { bottom: 0; right: 0; border-bottom-width: 1.5px; border-right-width: 1.5px; }

.gfc-grid-h1, .gfc-grid-h2, .gfc-grid-v1, .gfc-grid-v2 {
  position: absolute;
  background: rgba(255, 252, 245, 0.10);
}
.gfc-grid-h1 { left: 0; right: 0; top: 33.333%; height: 1px; }
.gfc-grid-h2 { left: 0; right: 0; top: 66.666%; height: 1px; }
.gfc-grid-v1 { top: 0; bottom: 0; left: 33.333%; width: 1px; }
.gfc-grid-v2 { top: 0; bottom: 0; left: 66.666%; width: 1px; }

/* Center rangefinder split-prism ring */
.gfc-prism {
  position: fixed;
  left: 50%;
  top: 50%;
  width: 44px;
  height: 44px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  border: 1px solid rgba(255, 250, 240, 0.42);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.28);
  pointer-events: none;
}
.gfc-prism::before, .gfc-prism::after {
  content: '';
  position: absolute;
  background: rgba(255, 250, 240, 0.52);
}
.gfc-prism::before { left: 6px; right: 6px; top: 50%; height: 1px; }
.gfc-prism::after  { top: 14px; bottom: 14px; left: 50%; width: 1px; }

/* Click-to-Autofocus animated reticle */
.gfc-af-box {
  position: fixed;
  width: 48px;
  height: 48px;
  margin-left: -24px;
  margin-top: -24px;
  border: 1.5px solid #4ef09a;
  box-shadow: 0 0 12px rgba(78, 240, 154, 0.45);
  pointer-events: none;
  opacity: 0;
  transform: scale(1.35);
  transition: opacity 0.25s ease, transform 0.18s cubic-bezier(0.2, 0.9, 0.3, 1);
}
.gfc-af-box.gfc-af-show {
  opacity: 1;
  transform: scale(1.0);
}
.gfc-af-tag {
  position: absolute;
  left: 50%;
  top: calc(100% + 5px);
  transform: translateX(-50%);
  white-space: nowrap;
  padding: 2px 6px;
  border-radius: 3px;
  background: rgba(8, 10, 12, 0.82);
  color: #4ef09a;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
}

/* Top Leica status strip */
.gfc-topbar {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(9, 10, 13, 0.68);
  border: 1px solid rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  pointer-events: auto;
  font-size: 10.5px;
  letter-spacing: 0.1em;
  white-space: nowrap;
}
.gfc-leica-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #e23e2e;
  box-shadow: 0 0 10px rgba(226, 62, 46, 0.8);
}
.gfc-top-hint {
  color: rgba(235, 232, 224, 0.62);
  font-size: 10px;
}
.gfc-exit-btn {
  margin-left: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
  color: #f6f4ee;
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}
.gfc-exit-btn:hover { background: rgba(226, 62, 46, 0.35); border-color: rgba(226, 62, 46, 0.85); }

/* Bottom Leica Rangefinder Control Dock */
.gfc-dock {
  position: fixed;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  width: min(980px, calc(100vw - 28px));
  padding: 10px 14px 11px;
  border-radius: 14px;
  background: rgba(9, 10, 13, 0.80);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
}

.gfc-telemetry-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  padding-bottom: 7px;
}
.gfc-readout {
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.09em;
  color: #ffcf7d;
  text-shadow: 0 0 10px rgba(255, 196, 104, 0.32);
}
.gfc-meter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  color: rgba(246, 244, 238, 0.72);
}
.gfc-meter-bar {
  position: relative;
  width: 96px;
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}
.gfc-meter-center {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(255, 255, 255, 0.55);
}
.gfc-meter-needle {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 8px;
  margin-left: -4px;
  border-radius: 999px;
  background: #4ef09a;
  transition: left 0.12s ease, background 0.12s ease;
}

.gfc-controls-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.gfc-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.gfc-label {
  font-size: 9.5px;
  color: rgba(235, 232, 224, 0.54);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  margin-right: 2px;
}
.gfc-btn {
  padding: 4px 7px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(246, 244, 238, 0.84);
  font: 500 10.5px/1 'JetBrains Mono', ui-monospace, monospace;
  cursor: pointer;
  transition: all 0.12s ease;
}
.gfc-btn:hover {
  border-color: rgba(255, 255, 255, 0.36);
  background: rgba(255, 255, 255, 0.12);
}
.gfc-btn.gfc-sel {
  border-color: rgba(255, 207, 125, 0.85);
  background: rgba(255, 196, 104, 0.18);
  color: #ffe2ad;
}
.gfc-btn.gfc-red.gfc-sel {
  border-color: rgba(226, 62, 46, 0.9);
  background: rgba(226, 62, 46, 0.25);
  color: #ffb8b0;
}

.gfc-select {
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(16, 18, 22, 0.92);
  color: #f6f4ee;
  font: 600 10.5px/1 'JetBrains Mono', ui-monospace, monospace;
  cursor: pointer;
}

.gfc-focus-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 160px;
  min-width: 150px;
}
.gfc-slider {
  flex: 1;
  accent-color: #e23e2e;
  height: 4px;
  cursor: pointer;
}

.gfc-shutter-wrap {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.gfc-shutter-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.85);
  background: radial-gradient(circle at 35% 30%, #f05040, #b82217);
  box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.45), 0 4px 14px rgba(226, 62, 46, 0.45);
  cursor: pointer;
  transition: transform 0.08s ease;
}
.gfc-shutter-btn:hover { transform: scale(1.06); }
.gfc-shutter-btn:active { transform: scale(0.92); }

/* 90ms mechanical black shutter blink */
.gfc-blink {
  position: fixed;
  inset: 0;
  z-index: 460;
  background: #000;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.045s ease;
}
.gfc-blink.gfc-flash { opacity: 0.96; }

/* Collapsible 35mm Contact Sheet Filmstrip */
.gfc-roll {
  position: fixed;
  left: 50%;
  bottom: 122px;
  transform: translateX(-50%);
  width: min(980px, calc(100vw - 28px));
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(8, 8, 10, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(14px);
  pointer-events: auto;
  display: none;
  gap: 10px;
  overflow-x: auto;
  align-items: center;
}
.gfc-roll.gfc-roll-open { display: flex; }
.gfc-thumb {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 4px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #0d0e11;
  cursor: pointer;
  transition: border-color 0.12s ease, transform 0.12s ease;
}
.gfc-thumb:hover { border-color: #ffcf7d; transform: translateY(-2px); }
.gfc-thumb img {
  width: 112px;
  height: 66px;
  object-fit: cover;
  border-radius: 3px;
  display: block;
}
.gfc-thumb-cap {
  font-size: 9px;
  color: rgba(255, 207, 125, 0.85);
  letter-spacing: 0.06em;
  display: flex;
  justify-content: space-between;
}

/* Lightbox Modal */
.gfc-lightbox {
  position: fixed;
  inset: 0;
  z-index: 480;
  background: rgba(5, 6, 8, 0.92);
  backdrop-filter: blur(16px);
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  gap: 14px;
  pointer-events: auto;
}
.gfc-lightbox.gfc-lb-open { display: flex; }
.gfc-lightbox img {
  max-width: min(92vw, 1240px);
  max-height: 76vh;
  border-radius: 6px;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.75);
  border: 1px solid rgba(255, 255, 255, 0.16);
}
.gfc-lb-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: rgba(246, 244, 238, 0.88);
}
.gfc-lb-dl {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 207, 125, 0.8);
  background: rgba(255, 196, 104, 0.18);
  color: #ffe2ad;
  font: 600 11px/1 'JetBrains Mono', ui-monospace, monospace;
  text-decoration: none;
  cursor: pointer;
}
.gfc-lb-dl:hover { background: rgba(255, 196, 104, 0.34); }
`;

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('gi-film-cam-styles')) return;
  const style = document.createElement('style');
  style.id = 'gi-film-cam-styles';
  style.textContent = FILM_CAM_CSS;
  document.head.appendChild(style);
}

// ============================================================================
// Film Camera Controller (Viewfinder HUD + Click-to-AF + Contact Sheet)
// ============================================================================
export function createFilmCameraController({
  renderer,
  scene,
  camera,
  composer = null,
  pass = null,
  depthTexture = null,
  worldName = 'SCENE',
  defaultFocus = 6.0,
  inputIsLinear = false,
  onToggle = null,
  getCleanCapture = null,
  mountEl = null,
  pillPosition = 'bottom-right',
} = {}) {
  injectStyles();

  const filmPass = pass ?? createFilmCameraPass({ depthTexture, inputIsLinear });
  if (composer && !pass) {
    composer.addPass(filmPass);
  }
  if (depthTexture) {
    filmPass.uniforms.uDepthTex.value = depthTexture;
    filmPass.uniforms.uHasDepth.value = 1.0;
  }

  const state = {
    active: false,
    focalLength: 50,
    fStop: 4.0,
    shutterDenom: 125,
    autoShutter: false,
    iso: 400,
    focusDist: Math.max(0.8, Math.min(60, defaultFocus)),
    stockIdx: 0,
    focusPeaking: false,
    exifFrame: true,
    rollOpen: false,
    savedFov: camera ? camera.fov : 55,
    shots: [],
    lightboxIdx: -1,
  };

  const root = mountEl ?? document.body;
  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();
  const sizeVec = new THREE.Vector2();

  // ---- DOM Construction ----
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'gfc-pill';
  pill.title = 'Toggle Simulated 35mm Film Camera Mode (P)';
  pill.innerHTML = `<span class="gfc-pill-dot"></span><span>FILM CAM [P]</span>`;
  if (pillPosition === 'top-right') {
    pill.style.bottom = 'auto';
    pill.style.top = '18px';
    pill.style.right = '18px';
  } else if (pillPosition === 'bottom-left') {
    pill.style.right = 'auto';
    pill.style.left = '18px';
    pill.style.bottom = '18px';
  }

  const vf = document.createElement('div');
  vf.className = 'gfc-vf';
  vf.innerHTML = `
    <div class="gfc-framelines">
      <div class="gfc-corner gfc-tl"></div>
      <div class="gfc-corner gfc-tr"></div>
      <div class="gfc-corner gfc-bl"></div>
      <div class="gfc-corner gfc-br"></div>
      <div class="gfc-grid-h1"></div>
      <div class="gfc-grid-h2"></div>
      <div class="gfc-grid-v1"></div>
      <div class="gfc-grid-v2"></div>
    </div>
    <div class="gfc-prism"></div>
    <div class="gfc-af-box"><span class="gfc-af-tag">AF 6.0m</span></div>
    <div class="gfc-topbar">
      <span class="gfc-leica-dot"></span>
      <span>35MM RANGEFINDER · ${String(worldName).toUpperCase()}</span>
      <span class="gfc-top-hint">CLICK TO FOCUS · [ / ] PULL · SPACE SHUTTER</span>
      <button type="button" class="gfc-exit-btn" data-gfc="exit">EXIT [P]</button>
    </div>
    <div class="gfc-roll" data-gfc="roll"></div>
    <div class="gfc-dock" data-gfc="dock">
      <div class="gfc-telemetry-row">
        <span class="gfc-readout" data-gfc="readout">50mm · f/4.0 · 1/125s · ISO 400 · 6.0m · PORTRA 400</span>
        <div class="gfc-meter">
          <span>-3</span>
          <div class="gfc-meter-bar">
            <div class="gfc-meter-center"></div>
            <div class="gfc-meter-needle" data-gfc="needle"></div>
          </div>
          <span>+3</span>
          <span data-gfc="evtext">0.0 EV</span>
        </div>
      </div>
      <div class="gfc-controls-row">
        <div class="gfc-group" data-gfc="lens-grp"><span class="gfc-label">LENS</span></div>
        <div class="gfc-group">
          <span class="gfc-label">APERTURE</span>
          <select class="gfc-select" data-gfc="aperture"></select>
        </div>
        <div class="gfc-group">
          <span class="gfc-label">SHUTTER</span>
          <select class="gfc-select" data-gfc="shutter"></select>
          <button type="button" class="gfc-btn" data-gfc="auto-shutter" title="Aperture-Priority Auto Shutter (locks 0 EV)">A</button>
        </div>
        <div class="gfc-group">
          <span class="gfc-label">ISO</span>
          <select class="gfc-select" data-gfc="iso"></select>
        </div>
        <div class="gfc-group">
          <span class="gfc-label">STOCK</span>
          <select class="gfc-select" data-gfc="stock"></select>
        </div>
      </div>
      <div class="gfc-controls-row">
        <div class="gfc-focus-wrap">
          <span class="gfc-label">FOCUS</span>
          <input type="range" class="gfc-slider" data-gfc="focus" min="0" max="1000" value="470" />
          <span class="gfc-label" data-gfc="focus-val" style="min-width:38px;color:#ffe2ad;">6.0m</span>
        </div>
        <div class="gfc-group">
          <button type="button" class="gfc-btn gfc-red" data-gfc="peak" title="Toggle Focal Plane Edge Peaking">PEAK</button>
          <button type="button" class="gfc-btn gfc-sel" data-gfc="exif" title="Stamp 35mm EXIF Border on Captured PNG">EXIF</button>
          <button type="button" class="gfc-btn" data-gfc="roll-btn" title="Open 35mm Contact Sheet">ROLL (0)</button>
        </div>
        <div class="gfc-shutter-wrap">
          <button type="button" class="gfc-shutter-btn" data-gfc="shutter-btn" title="Fire Shutter & Capture Clean PNG [Space]"></button>
        </div>
      </div>
    </div>
  `;

  const blinkEl = document.createElement('div');
  blinkEl.className = 'gfc-blink';

  const lightbox = document.createElement('div');
  lightbox.className = 'gfc-lightbox';
  lightbox.innerHTML = `
    <img data-gfc="lb-img" alt="35mm Film Capture" />
    <div class="gfc-lb-bar">
      <span data-gfc="lb-meta"></span>
      <a class="gfc-lb-dl" data-gfc="lb-dl" download="capture.png">DOWNLOAD PNG</a>
      <button type="button" class="gfc-btn" data-gfc="lb-prev">&lt; PREV</button>
      <button type="button" class="gfc-btn" data-gfc="lb-next">NEXT &gt;</button>
      <button type="button" class="gfc-btn gfc-red" data-gfc="lb-close">CLOSE [ESC]</button>
    </div>
  `;

  root.appendChild(pill);
  root.appendChild(vf);
  root.appendChild(blinkEl);
  root.appendChild(lightbox);

  // Query refs
  const $ = (sel) => vf.querySelector(`[data-gfc="${sel}"]`);
  const readoutEl    = $('readout');
  const needleEl     = $('needle');
  const evTextEl     = $('evtext');
  const lensGrp      = $('lens-grp');
  const apertureSel  = $('aperture');
  const shutterSel   = $('shutter');
  const autoShutBtn  = $('auto-shutter');
  const isoSel       = $('iso');
  const stockSel     = $('stock');
  const focusSlider  = $('focus');
  const focusValEl   = $('focus-val');
  const peakBtn      = $('peak');
  const exifBtn      = $('exif');
  const rollBtn      = $('roll-btn');
  const rollEl       = $('roll');
  const shutterBtn   = $('shutter-btn');
  const exitBtn      = $('exit');
  const afBox        = vf.querySelector('.gfc-af-box');
  const afTag        = vf.querySelector('.gfc-af-tag');

  const lbImg   = lightbox.querySelector('[data-gfc="lb-img"]');
  const lbMeta  = lightbox.querySelector('[data-gfc="lb-meta"]');
  const lbDl    = lightbox.querySelector('[data-gfc="lb-dl"]');
  const lbPrev  = lightbox.querySelector('[data-gfc="lb-prev"]');
  const lbNext  = lightbox.querySelector('[data-gfc="lb-next"]');
  const lbClose = lightbox.querySelector('[data-gfc="lb-close"]');

  // Populate controls
  const lensBtns = new Map();
  for (const mm of FOCAL_LENGTHS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gfc-btn';
    b.textContent = `${mm}mm`;
    b.addEventListener('click', () => {
      state.focalLength = mm;
      applyCameraOptics();
      syncUI();
    });
    lensGrp.appendChild(b);
    lensBtns.set(mm, b);
  }

  for (const f of APERTURES) {
    const opt = document.createElement('option');
    opt.value = String(f);
    opt.textContent = `f/${f % 1 === 0 ? f.toFixed(0) : f.toFixed(1)}`;
    apertureSel.appendChild(opt);
  }
  for (const s of SHUTTERS) {
    const opt = document.createElement('option');
    opt.value = String(s);
    opt.textContent = `1/${s}s`;
    shutterSel.appendChild(opt);
  }
  for (const iso of ISOS) {
    const opt = document.createElement('option');
    opt.value = String(iso);
    opt.textContent = String(iso);
    isoSel.appendChild(opt);
  }
  for (const st of FILM_STOCKS) {
    const opt = document.createElement('option');
    opt.value = String(st.id);
    opt.textContent = st.label;
    stockSel.appendChild(opt);
  }

  // Logarithmic focus slider mapping [0..1000] <-> [0.8m..60m]
  const MIN_FOCUS = 0.8;
  const MAX_FOCUS = 60.0;
  const LOG_SPAN = Math.log(MAX_FOCUS / MIN_FOCUS);
  const focusToSlider = (d) => Math.round((Math.log(Math.max(MIN_FOCUS, Math.min(MAX_FOCUS, d)) / MIN_FOCUS) / LOG_SPAN) * 1000);
  const sliderToFocus = (v) => MIN_FOCUS * Math.exp((v / 1000) * LOG_SPAN);

  function applyCameraOptics() {
    if (camera && state.active) {
      camera.filmGauge = 35;
      camera.setFocalLength(state.focalLength);
      camera.updateProjectionMatrix();
    }
    if (state.autoShutter) {
      state.shutterDenom = solveAutoShutter(state.fStop, state.iso);
    }
    const ev = computeEVOffset(state.fStop, state.shutterDenom, state.iso);
    const u = filmPass.uniforms;
    u.uFocalLengthMm.value = state.focalLength;
    u.uFStop.value         = state.fStop;
    u.uFocusDist.value     = state.focusDist;
    u.uEvOffset.value      = ev;
    u.uIso.value           = state.iso;
    u.uStock.value         = state.stockIdx;
    u.uFocusPeaking.value  = state.focusPeaking ? 1.0 : 0.0;
    if (camera) {
      u.uCameraNear.value = camera.near;
      u.uCameraFar.value  = camera.far;
    }
    if (renderer) {
      renderer.getDrawingBufferSize(sizeVec);
      u.uResolution.value.set(Math.max(1, sizeVec.x), Math.max(1, sizeVec.y));
    }
  }

  function formatFStop(f) {
    return `f/${f % 1 === 0 ? f.toFixed(0) : f.toFixed(1)}`;
  }

  function formatFocus(d) {
    return d >= 10 ? `${d.toFixed(1)}m` : `${d.toFixed(2)}m`;
  }

  function syncUI() {
    const stock = FILM_STOCKS[state.stockIdx] ?? FILM_STOCKS[0];
    const ev = computeEVOffset(state.fStop, state.shutterDenom, state.iso);
    readoutEl.textContent = `${state.focalLength}mm · ${formatFStop(state.fStop)} · 1/${state.shutterDenom}s · ISO ${state.iso} · ${formatFocus(state.focusDist)} · ${stock.label}`;

    const evClamped = Math.max(-3, Math.min(3, ev));
    needleEl.style.left = `${((evClamped + 3) / 6) * 100}%`;
    needleEl.style.background = Math.abs(ev) <= 0.6 ? '#4ef09a' : (Math.abs(ev) <= 1.6 ? '#ffcf7d' : '#ff5b4a');
    evTextEl.textContent = `${ev >= 0 ? '+' : ''}${ev.toFixed(1)} EV`;

    for (const [mm, btn] of lensBtns.entries()) {
      btn.classList.toggle('gfc-sel', mm === state.focalLength);
    }
    apertureSel.value = String(state.fStop);
    shutterSel.value  = String(state.shutterDenom);
    isoSel.value      = String(state.iso);
    stockSel.value    = String(state.stockIdx);
    autoShutBtn.classList.toggle('gfc-sel', state.autoShutter);
    focusSlider.value = String(focusToSlider(state.focusDist));
    focusValEl.textContent = formatFocus(state.focusDist);
    peakBtn.classList.toggle('gfc-sel', state.focusPeaking);
    exifBtn.classList.toggle('gfc-sel', state.exifFrame);
    rollBtn.textContent = `ROLL (${state.shots.length})`;
    rollBtn.classList.toggle('gfc-sel', state.rollOpen);
    rollEl.classList.toggle('gfc-roll-open', state.rollOpen && state.shots.length > 0);
  }

  function setActive(nextActive) {
    const target = Boolean(nextActive);
    if (target === state.active) return;
    state.active = target;

    if (target) {
      if (camera) state.savedFov = camera.fov;
      // Release pointer lock cleanly so viewfinder clicks autofocus & dials work immediately
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        try { document.exitPointerLock(); } catch (_) {}
      }
      filmPass.enabled = true;
      filmPass.uniforms.uEnabled.value = 1.0;
      applyCameraOptics();
      vf.classList.add('gfc-open');
      pill.classList.add('gfc-active');
    } else {
      closeLightbox();
      filmPass.enabled = false;
      filmPass.uniforms.uEnabled.value = 0.0;
      if (camera) {
        camera.fov = state.savedFov;
        camera.updateProjectionMatrix();
      }
      vf.classList.remove('gfc-open');
      pill.classList.remove('gfc-active');
    }

    syncUI();
    if (typeof onToggle === 'function') {
      try { onToggle(state.active); } catch (_) {}
    }
  }

  // ---- Click-to-Autofocus ----
  let afTimer = null;
  let pointerDownPos = null;

  function showAFIndicator(x, y, dist) {
    afBox.style.left = `${x}px`;
    afBox.style.top = `${y}px`;
    afTag.textContent = `AF ${formatFocus(dist)}`;
    afBox.classList.add('gfc-af-show');
    if (afTimer) clearTimeout(afTimer);
    afTimer = setTimeout(() => afBox.classList.remove('gfc-af-show'), 1100);
  }

  function tryAutofocusAt(clientX, clientY) {
    if (!camera || !scene || !renderer) return;
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    ndcVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndcVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(ndcVec, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (!h.object || !h.object.visible) continue;
      if (h.object.isPoints || h.object.isLine) continue;
      if (h.distance >= MIN_FOCUS && h.distance <= MAX_FOCUS) {
        state.focusDist = h.distance;
        applyCameraOptics();
        syncUI();
        showAFIndicator(clientX, clientY, h.distance);
        return;
      }
    }
  }

  // ---- Mechanical Shutter & Clean PNG Capture ----
  function renderContactSheet() {
    rollEl.innerHTML = '';
    for (let i = state.shots.length - 1; i >= 0; i--) {
      const shot = state.shots[i];
      const card = document.createElement('div');
      card.className = 'gfc-thumb';
      card.innerHTML = `
        <img src="${shot.dataUrl}" alt="${shot.filename}" />
        <div class="gfc-thumb-cap">
          <span>${String(shot.frameNo).padStart(2, '0')}A</span>
          <span>${shot.shortMeta}</span>
        </div>
      `;
      card.addEventListener('click', () => openLightbox(i));
      rollEl.appendChild(card);
    }
  }

  function openLightbox(idx) {
    if (idx < 0 || idx >= state.shots.length) return;
    state.lightboxIdx = idx;
    const shot = state.shots[idx];
    lbImg.src = shot.dataUrl;
    lbMeta.textContent = `${String(shot.frameNo).padStart(2, '0')}A · ${shot.exifLine}`;
    lbDl.href = shot.dataUrl;
    lbDl.download = shot.filename;
    lightbox.classList.add('gfc-lb-open');
  }

  function closeLightbox() {
    state.lightboxIdx = -1;
    lightbox.classList.remove('gfc-lb-open');
  }

  function capture() {
    if (!state.active || !renderer) return null;

    playMechanicalShutterSound();

    // 1. Render a crisp clean frame right now with focus peaking temporarily suppressed
    const prevPeak = filmPass.uniforms.uFocusPeaking.value;
    filmPass.uniforms.uFocusPeaking.value = 0.0;
    applyCameraOptics();
    if (typeof getCleanCapture === 'function') {
      getCleanCapture();
    } else if (composer) {
      composer.render();
    } else if (scene && camera) {
      renderer.render(scene, camera);
    }

    // 2. Copy WebGL framebuffer synchronously before browser swaps buffers
    const glCanvas = renderer.domElement;
    const w = glCanvas.width || 1280;
    const h = glCanvas.height || 720;
    const stock = FILM_STOCKS[state.stockIdx] ?? FILM_STOCKS[0];
    const exifLine = `${String(worldName).toUpperCase()}  ·  ${state.focalLength}mm  ${formatFStop(state.fStop)}  1/${state.shutterDenom}s  ISO ${state.iso}  ·  ${stock.label}`;

    const outCanvas = document.createElement('canvas');
    const borderPx = state.exifFrame ? Math.round(Math.max(20, h * 0.032)) : 0;
    const bottomStripPx = state.exifFrame ? Math.round(Math.max(46, h * 0.068)) : 0;
    outCanvas.width  = w + borderPx * 2;
    outCanvas.height = h + borderPx + bottomStripPx;
    const ctx = outCanvas.getContext('2d');

    if (state.exifFrame) {
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      ctx.drawImage(glCanvas, borderPx, borderPx, w, h);
      // Thin warm hairline around frame
      ctx.strokeStyle = 'rgba(255, 245, 230, 0.14)';
      ctx.lineWidth = Math.max(1, Math.round(w / 1280));
      ctx.strokeRect(borderPx - 0.5, borderPx - 0.5, w + 1, h + 1);

      const fontSize = Math.round(Math.max(12, bottomStripPx * 0.34));
      ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = 'rgba(255, 212, 138, 0.90)';
      ctx.textBaseline = 'middle';
      const textY = borderPx + h + bottomStripPx * 0.52;
      ctx.textAlign = 'left';
      ctx.fillText(exifLine, borderPx + 4, textY);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(235, 232, 224, 0.52)';
      ctx.fillText(`FRAME ${String(state.shots.length + 1).padStart(2, '0')}A · bevelez.ai`, outCanvas.width - borderPx - 4, textY);
    } else {
      ctx.drawImage(glCanvas, 0, 0, w, h);
    }

    filmPass.uniforms.uFocusPeaking.value = prevPeak;

    // 3. 90ms mechanical black shutter blink
    blinkEl.classList.add('gfc-flash');
    setTimeout(() => blinkEl.classList.remove('gfc-flash'), 90);

    const frameNo = state.shots.length + 1;
    const slug = String(worldName).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const filename = `${slug}-${stock.key}-${state.focalLength}mm-f${state.fStop}-${String(frameNo).padStart(2, '0')}.png`;
    const dataUrl = outCanvas.toDataURL('image/png');

    const shot = {
      frameNo,
      filename,
      dataUrl,
      exifLine,
      shortMeta: `${state.focalLength}mm ${formatFStop(state.fStop)}`,
    };
    state.shots.push(shot);
    state.rollOpen = true;
    renderContactSheet();
    syncUI();
    return shot;
  }

  // ---- Event Listeners ----
  const onPillClick = () => setActive(!state.active);
  pill.addEventListener('click', onPillClick);

  exitBtn.addEventListener('click', () => setActive(false));
  apertureSel.addEventListener('change', () => {
    state.fStop = parseFloat(apertureSel.value);
    applyCameraOptics();
    syncUI();
  });
  shutterSel.addEventListener('change', () => {
    state.autoShutter = false;
    state.shutterDenom = parseInt(shutterSel.value, 10);
    applyCameraOptics();
    syncUI();
  });
  autoShutBtn.addEventListener('click', () => {
    state.autoShutter = !state.autoShutter;
    applyCameraOptics();
    syncUI();
  });
  isoSel.addEventListener('change', () => {
    state.iso = parseInt(isoSel.value, 10);
    applyCameraOptics();
    syncUI();
  });
  stockSel.addEventListener('change', () => {
    state.stockIdx = parseInt(stockSel.value, 10);
    applyCameraOptics();
    syncUI();
  });
  focusSlider.addEventListener('input', () => {
    state.focusDist = sliderToFocus(parseFloat(focusSlider.value));
    applyCameraOptics();
    syncUI();
  });
  peakBtn.addEventListener('click', () => {
    state.focusPeaking = !state.focusPeaking;
    applyCameraOptics();
    syncUI();
  });
  exifBtn.addEventListener('click', () => {
    state.exifFrame = !state.exifFrame;
    syncUI();
  });
  rollBtn.addEventListener('click', () => {
    state.rollOpen = !state.rollOpen;
    syncUI();
  });
  shutterBtn.addEventListener('click', () => capture());

  lbClose.addEventListener('click', closeLightbox);
  lbPrev.addEventListener('click', () => {
    if (state.shots.length > 0) openLightbox((state.lightboxIdx - 1 + state.shots.length) % state.shots.length);
  });
  lbNext.addEventListener('click', () => {
    if (state.shots.length > 0) openLightbox((state.lightboxIdx + 1) % state.shots.length);
  });
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  const onPointerDown = (e) => {
    if (!state.active || e.button !== 0) return;
    if (e.target !== renderer?.domElement) return;
    pointerDownPos = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    if (!state.active || !pointerDownPos) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    pointerDownPos = null;
    // Quick click (< 6px drag) snaps Click-to-Autofocus; longer drag lets host camera look freely!
    if (Math.hypot(dx, dy) < 6 && e.target === renderer?.domElement) {
      tryAutofocusAt(e.clientX, e.clientY);
    }
  };
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointerup', onPointerUp, true);

  const onKeyDown = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
      if (e.key === 'Escape' && state.active) {
        e.target.blur();
      }
      return;
    }

    if (e.code === 'KeyP' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      setActive(!state.active);
      return;
    }

    if (!state.active) return;

    if (e.code === 'Escape') {
      e.preventDefault();
      if (state.lightboxIdx >= 0) closeLightbox();
      else setActive(false);
    } else if (state.lightboxIdx >= 0) {
      if (e.code === 'ArrowLeft') openLightbox((state.lightboxIdx - 1 + state.shots.length) % state.shots.length);
      else if (e.code === 'ArrowRight') openLightbox((state.lightboxIdx + 1) % state.shots.length);
    } else if (e.code === 'Space') {
      e.preventDefault();
      e.stopImmediatePropagation();
      capture();
    } else if (e.code === 'BracketLeft') {
      e.preventDefault();
      state.focusDist = Math.max(MIN_FOCUS, state.focusDist * 0.90);
      applyCameraOptics();
      syncUI();
    } else if (e.code === 'BracketRight') {
      e.preventDefault();
      state.focusDist = Math.min(MAX_FOCUS, state.focusDist * 1.11);
      applyCameraOptics();
      syncUI();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);

  const onResize = () => {
    if (state.active) applyCameraOptics();
  };
  window.addEventListener('resize', onResize);

  syncUI();

  return {
    pass: filmPass,
    state,
    isActive: () => state.active,
    toggle: () => setActive(!state.active),
    setActive,
    setPillVisible: (visible) => pill.classList.toggle('gfc-hidden', !visible),
    setChromeVisible: (visible) => {
      vf.style.visibility = visible ? '' : 'hidden';
      pill.classList.toggle('gfc-hidden', !visible);
    },
    setDepthTexture: (tex) => {
      filmPass.uniforms.uDepthTex.value = tex;
      filmPass.uniforms.uHasDepth.value = tex ? 1.0 : 0.0;
    },
    capture,
    update: (elapsedTime = 0) => {
      if (!state.active) return; // literal 0 ms overhead when inactive!
      filmPass.uniforms.uTime.value = elapsedTime;
      if (camera) {
        filmPass.uniforms.uCameraNear.value = camera.near;
        filmPass.uniforms.uCameraFar.value  = camera.far;
      }
      if (renderer) {
        renderer.getDrawingBufferSize(sizeVec);
        filmPass.uniforms.uResolution.value.set(Math.max(1, sizeVec.x), Math.max(1, sizeVec.y));
      }
    },
    dispose: () => {
      setActive(false);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onResize);
      pill.remove();
      vf.remove();
      blinkEl.remove();
      lightbox.remove();
    },
  };
}
