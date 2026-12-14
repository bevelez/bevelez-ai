import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

import {
  CanyonTerrainSystem,
  getCanyonCenter,
  getTerrainHeight,
  getTerrainNormal,
  getCloudRiverFactor,
  SECTORS,
} from './terrain.js';
import {
  ATMOSPHERE_PRESETS,
  AtmosphericSkySystem,
  VolumetricCloudPass,
} from './sky.js';
import { SupersonicCraft } from './craft.js';
import { ThermosphereAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { getNetProgress, subscribeNetProgress } from '../engine/afterlight/net-queue.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';

const loader = createGracefulLoader({
  title: 'Thermosphere',
  subtitle: 'Orbital-to-Deck · Hypersonic Canyon Flight',
  accent: '#ff9b4a',
  bg: '#050812',
  bgMid: '#161428',
  maxWaitMs: 6000,
});

function finishLoaderWhenAssetsReady() {
  let done = false;
  let settleTimer = null;
  let unsub = null;
  const finish = () => {
    if (done) return;
    done = true;
    if (settleTimer) clearTimeout(settleTimer);
    if (unsub) { unsub(); unsub = null; }
    loader.done();
  };
  const check = (snap) => {
    if (done) return;
    if (snap.total === 0 || (snap.completed >= snap.total && snap.active === 0 && snap.pending === 0)) {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const cur = getNetProgress();
        if (cur.total === 0 || (cur.completed >= cur.total && cur.active === 0 && cur.pending === 0)) {
          finish();
        }
      }, 120);
    } else if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
  };
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      unsub = subscribeNetProgress(check);
    });
  });
}

// --- Curated Top-Gun Cinema Auto Tour Views ---

const TOUR_VIEWS = [
  {
    id: 'canyon-bank',
    label: 'Canyon Bank',
    duration: 7.5,
    fov: 58,
    dof: 0.14,
    aperture: 4.5,
    maxBlur: 4.5,
    orbital: false,
  },
  {
    id: 'burner-macro',
    label: 'Burner Macro',
    duration: 6.5,
    fov: 45,
    dof: 0.95,
    aperture: 2.0,
    maxBlur: 16.0,
    orbital: false,
  },
  {
    id: 'deck-skim',
    label: 'Deck Skim',
    duration: 6.5,
    fov: 62,
    dof: 0.22,
    aperture: 3.8,
    maxBlur: 6.0,
    orbital: false,
  },
  {
    id: 'orbital-dive',
    label: 'Orbital Dive',
    duration: 6.5,
    fov: 58,
    dof: 0.0,
    aperture: 8.0,
    maxBlur: 0.0,
    orbital: true,
  },
];

const ATMO_ORDER = ['golden', 'dusk', 'noon'];

// --- Film-Grade Zero-Noise 3-Pass Karis-Prefiltered Circular Bokeh DoF (37-Tap Desktop / 19-Tap Mobile, NaN-Safe!) ---
//     Pass A (Half-Res): Karis-weighted 2x2 prefilter + subject-locked CoC (kills thin-edge specular fireflies!)
//     Pass B (Half-Res): Deterministic 3-ring concentric circular gather (ZERO per-pixel random/IGN stipple!)
//     Pass C (Full-Res): 9-tap 3x3 tent reconstruction + tack-sharp focal plane composite (depthless RTs -> ZERO feedback loop!)

const BOKEH_DOF_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const DOF_COMMON_GLSL = /* glsl */ `
// True IEEE-754 ordered NaN/Inf firewall (on Apple Metal, clamp(max(NaN,0),0,24) can remain NaN!)
float safeCh(float x, float hi) {
  return (x >= 0.0 && x <= hi) ? x : (x > hi ? hi : 0.0);
}
vec3 safeHDR(vec3 c) {
  return vec3(safeCh(c.r, 24.0), safeCh(c.g, 24.0), safeCh(c.b, 24.0));
}
float linearizeDepth(float d, float nearZ, float farZ) {
  float z = clamp(d, 0.0, 0.999999) * 2.0 - 1.0;
  return (2.0 * nearZ * farZ) / max(farZ + nearZ - z * (farZ - nearZ), 1e-4);
}
float computeSubjectCoC(float rawDepth, float nearZ, float farZ, float focusDist, float dofStrength) {
  float lin = (rawDepth >= 0.99995) ? farZ : linearizeDepth(rawDepth, nearZ, farZ);
  // Generous subject-locked focal zone keeps entire 14.3m delta airframe + V-tails 100% razor sharp!
  float focalRange = max(focusDist * 0.50, 6.2);
  float distDiff = max(0.0, abs(lin - focusDist) - focalRange * 0.50);
  return clamp(distDiff / (focusDist * 1.40 + 18.0), 0.0, 1.0) * dofStrength;
}
`;

// --- Pre-Bloom IEEE-754 HDR NaN/Inf Firewall Pass (guarantees UnrealBloomPass can NEVER turn black!) ---

class HdrSanitizePass extends Pass {
  constructor() {
    super();
    this.needsSwap = true;
    this.material = new THREE.ShaderMaterial({
      vertexShader: BOKEH_DOF_VERT,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        float safeCh(float x, float hi) {
          return (x >= 0.0 && x <= hi) ? x : (x > hi ? hi : 0.0);
        }
        void main() {
          vec4 s = texture2D(tDiffuse, vUv);
          gl_FragColor = vec4(safeCh(s.r, 24.0), safeCh(s.g, 24.0), safeCh(s.b, 24.0), 1.0);
        }
      `,
      uniforms: {
        tDiffuse: { value: null },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }

  render(renderer, writeBuffer, readBuffer) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

const DOF_PREFILTER_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 uFullRes;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uDofStrength;
varying vec2 vUv;
${DOF_COMMON_GLSL}

void main() {
  vec2 hPx = 0.5 / max(uFullRes, vec2(1.0));
  vec2 uv0 = clamp(vUv + vec2(-hPx.x, -hPx.y), vec2(0.001), vec2(0.999));
  vec2 uv1 = clamp(vUv + vec2( hPx.x, -hPx.y), vec2(0.001), vec2(0.999));
  vec2 uv2 = clamp(vUv + vec2(-hPx.x,  hPx.y), vec2(0.001), vec2(0.999));
  vec2 uv3 = clamp(vUv + vec2( hPx.x,  hPx.y), vec2(0.001), vec2(0.999));

  vec3 c0 = safeHDR(texture2D(tDiffuse, uv0).rgb);
  vec3 c1 = safeHDR(texture2D(tDiffuse, uv1).rgb);
  vec3 c2 = safeHDR(texture2D(tDiffuse, uv2).rgb);
  vec3 c3 = safeHDR(texture2D(tDiffuse, uv3).rgb);

  float k0 = computeSubjectCoC(texture2D(tDepth, uv0).r, uNear, uFar, uFocusDist, uDofStrength);
  float k1 = computeSubjectCoC(texture2D(tDepth, uv1).r, uNear, uFar, uFocusDist, uDofStrength);
  float k2 = computeSubjectCoC(texture2D(tDepth, uv2).r, uNear, uFar, uFocusDist, uDofStrength);
  float k3 = computeSubjectCoC(texture2D(tDepth, uv3).r, uNear, uFar, uFocusDist, uDofStrength);

  // Karis luminance stability weight eliminates thin-edge specular aliasing fireflies before bokeh gather!
  float w0 = (1.0 / (1.0 + max(c0.r, max(c0.g, c0.b)) * 0.14)) * (0.15 + k0);
  float w1 = (1.0 / (1.0 + max(c1.r, max(c1.g, c1.b)) * 0.14)) * (0.15 + k1);
  float w2 = (1.0 / (1.0 + max(c2.r, max(c2.g, c2.b)) * 0.14)) * (0.15 + k2);
  float w3 = (1.0 / (1.0 + max(c3.r, max(c3.g, c3.b)) * 0.14)) * (0.15 + k3);

  vec3 avgCol = (c0 * w0 + c1 * w1 + c2 * w2 + c3 * w3) / max(w0 + w1 + w2 + w3, 1e-4);
  float avgCoC = (k0 + k1 + k2 + k3) * 0.25;
  gl_FragColor = vec4(safeHDR(avgCol), clamp(avgCoC, 0.0, 1.0));
}
`;

function makeDofGatherFrag(rings = 3) {
  const numRings = rings >= 3 ? 3 : 2;
  const maxJ = numRings === 3 ? 18 : 12;
  return /* glsl */ `
precision highp float;
uniform sampler2D tHalf;
uniform vec2 uFullRes;
uniform float uMaxBlurPx;
varying vec2 vUv;
${DOF_COMMON_GLSL}

void main() {
  vec4 center = texture2D(tHalf, vUv);
  float centerCoC = center.a;
  vec3 centerCol = safeHDR(center.rgb);
  float radiusPx = centerCoC * uMaxBlurPx;

  if (radiusPx < 0.45) {
    gl_FragColor = vec4(centerCol, 0.0);
    return;
  }

  vec2 invRes = 1.0 / max(uFullRes, vec2(1.0));
  vec3 acc = centerCol;
  float wSum = 1.0;

  // Deterministic concentric circular bokeh rings (37 taps desktop / 19 taps mobile — ZERO IGN/random stipple!)
  for (int rIdx = 1; rIdx <= ${numRings}; rIdx++) {
    float ringFrac = float(rIdx) / ${numRings}.0;
    int segs = rIdx * 6;
    float stepAng = 6.2831853 / float(segs);
    float phaseOff = float(rIdx) * 0.5235988; // stagger rings smoothly by 30 deg
    float sampleR = ringFrac * radiusPx;
    for (int j = 0; j < ${maxJ}; j++) {
      if (j >= segs) break;
      float ang = float(j) * stepAng + phaseOff;
      vec2 suv = clamp(vUv + vec2(cos(ang), sin(ang)) * sampleR * invRes, vec2(0.001), vec2(0.999));
      vec4 s = texture2D(tHalf, suv);
      float sCoC = s.a;
      float sRad = sCoC * uMaxBlurPx;
      // Strict sharp-craft foreground rejection prevents airframe silhouette bleeding into canyon background!
      float bgAccept = smoothstep(0.05, 0.24, sCoC);
      float discCov = smoothstep(sampleR - 1.5, sampleR + 1.1, sRad + 0.85);
      vec3 sCol = safeHDR(s.rgb);
      float lum = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
      float bokehW = (1.0 + smoothstep(1.15, 4.2, lum) * 0.85) * bgAccept * discCov;
      acc += sCol * bokehW;
      wSum += bokehW;
    }
  }

  gl_FragColor = vec4(safeHDR(acc / max(wSum, 1e-4)), centerCoC);
}
`;
}

const DOF_COMPOSITE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform sampler2D tFar;
uniform vec2 uFullRes;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uDofStrength;
uniform float uMaxBlurPx;
varying vec2 vUv;
${DOF_COMMON_GLSL}

// 9-tap 3x3 Tent reconstruction filter bridges concentric rings into a 100% continuous smooth optical disc!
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
  vec3 sharpCol = safeHDR(texture2D(tDiffuse, vUv).rgb);
  float fullCoC = computeSubjectCoC(texture2D(tDepth, vUv).r, uNear, uFar, uFocusDist, uDofStrength);
  float fullRadius = fullCoC * uMaxBlurPx;

  // Keep craft & focal plane 100% tack-sharp at native full resolution!
  if (fullRadius <= 0.35) {
    gl_FragColor = vec4(sharpCol, 1.0);
    return;
  }

  vec2 halfTexel = 2.0 / max(uFullRes, vec2(2.0));
  vec4 farSample = sampleTent(tFar, vUv, halfTexel);
  float blend = smoothstep(0.35, 2.6, fullRadius) * smoothstep(0.01, 0.08, farSample.a);
  gl_FragColor = vec4(mix(sharpCol, safeHDR(farSample.rgb), blend), 1.0);
}
`;

class BokehDoFPass extends Pass {
  constructor(camera, getDepthTexture, width = 1280, height = 720, isMobile = false) {
    super();
    this.camera = camera;
    this.getDepthTexture = getDepthTexture;
    // CRITICAL: needsSwap = false with dedicated depthless internal RTs guarantees ZERO WebGL2 depth-feedback loops!
    this.needsSwap = false;

    this.fallbackDepth = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    this.fallbackDepth.needsUpdate = true;

    const rw = Math.max(2, width | 0);
    const rh = Math.max(2, height | 0);
    const hw = Math.max(1, rw >> 1);
    const hh = Math.max(1, rh >> 1);

    const rtOpts = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.halfRT = new THREE.WebGLRenderTarget(hw, hh, rtOpts);
    this.farRT = new THREE.WebGLRenderTarget(hw, hh, rtOpts);
    this.fullRT = new THREE.WebGLRenderTarget(rw, rh, rtOpts);

    // Shared control uniforms exposed cleanly to main loop
    this.uniforms = {
      uFocusDist: { value: 14.0 },
      uDofStrength: { value: 0.0 },
      uMaxBlurPx: { value: 12.0 },
      uFullRes: { value: new THREE.Vector2(rw, rh) },
    };

    this.prefilterMat = new THREE.ShaderMaterial({
      vertexShader: BOKEH_DOF_VERT,
      fragmentShader: DOF_PREFILTER_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        uFullRes: this.uniforms.uFullRes,
        uNear: { value: 1.0 },
        uFar: { value: 22000.0 },
        uFocusDist: this.uniforms.uFocusDist,
        uDofStrength: this.uniforms.uDofStrength,
      },
      depthTest: false,
      depthWrite: false,
    });
    this.prefilterQuad = new FullScreenQuad(this.prefilterMat);

    this.gatherMat = new THREE.ShaderMaterial({
      vertexShader: BOKEH_DOF_VERT,
      fragmentShader: makeDofGatherFrag(isMobile ? 2 : 3),
      uniforms: {
        tHalf: { value: this.halfRT.texture },
        uFullRes: this.uniforms.uFullRes,
        uMaxBlurPx: this.uniforms.uMaxBlurPx,
      },
      depthTest: false,
      depthWrite: false,
    });
    this.gatherQuad = new FullScreenQuad(this.gatherMat);

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: BOKEH_DOF_VERT,
      fragmentShader: DOF_COMPOSITE_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tFar: { value: this.farRT.texture },
        uFullRes: this.uniforms.uFullRes,
        uNear: { value: 1.0 },
        uFar: { value: 22000.0 },
        uFocusDist: this.uniforms.uFocusDist,
        uDofStrength: this.uniforms.uDofStrength,
        uMaxBlurPx: this.uniforms.uMaxBlurPx,
      },
      depthTest: false,
      depthWrite: false,
    });
    this.compositeQuad = new FullScreenQuad(this.compositeMat);

    this.copyMat = new THREE.ShaderMaterial({
      vertexShader: BOKEH_DOF_VERT,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          gl_FragColor = texture2D(tDiffuse, vUv);
        }
      `,
      uniforms: {
        tDiffuse: { value: this.fullRT.texture },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.copyQuad = new FullScreenQuad(this.copyMat);
  }

  setSize(w, h) {
    const rw = Math.max(2, w | 0);
    const rh = Math.max(2, h | 0);
    const hw = Math.max(1, rw >> 1);
    const hh = Math.max(1, rh >> 1);
    this.halfRT.setSize(hw, hh);
    this.farRT.setSize(hw, hh);
    this.fullRT.setSize(rw, rh);
    this.uniforms.uFullRes.value.set(rw, rh);
  }

  render(renderer, writeBuffer, readBuffer) {
    // Zero GPU cost & zero copy when DoF is inactive (active flight / Orbital Dive)
    if (this.uniforms.uDofStrength.value <= 0.005 || this.uniforms.uMaxBlurPx.value <= 0.25) {
      return;
    }

    const depthTex = (this.getDepthTexture && this.getDepthTexture()) || this.fallbackDepth;

    // Pass A: Half-Res Karis 2x2 Prefilter + Subject CoC -> depthless halfRT
    this.prefilterMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.prefilterMat.uniforms.tDepth.value = depthTex;
    this.prefilterMat.uniforms.uNear.value = this.camera.near;
    this.prefilterMat.uniforms.uFar.value = this.camera.far;
    renderer.setRenderTarget(this.halfRT);
    this.prefilterQuad.render(renderer);

    // Pass B: Half-Res Deterministic 37-Tap Concentric Circular Gather -> depthless farRT
    this.gatherMat.uniforms.tHalf.value = this.halfRT.texture;
    renderer.setRenderTarget(this.farRT);
    this.gatherQuad.render(renderer);

    // Pass C: Full-Res 3x3 Tent Reconstruction + Razor-Sharp Craft Composite -> depthless fullRT
    this.compositeMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.compositeMat.uniforms.tDepth.value = depthTex;
    this.compositeMat.uniforms.tFar.value = this.farRT.texture;
    this.compositeMat.uniforms.uNear.value = this.camera.near;
    this.compositeMat.uniforms.uFar.value = this.camera.far;
    renderer.setRenderTarget(this.fullRT);
    this.compositeQuad.render(renderer);

    // Copy depthless fullRT back into readBuffer (zero feedback loop!)
    this.copyMat.uniforms.tDiffuse.value = this.fullRT.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.copyQuad.render(renderer);
  }

  dispose() {
    this.halfRT.dispose();
    this.farRT.dispose();
    this.fullRT.dispose();
    this.fallbackDepth.dispose();
    this.prefilterMat.dispose();
    this.prefilterQuad.dispose();
    this.gatherMat.dispose();
    this.gatherQuad.dispose();
    this.compositeMat.dispose();
    this.compositeQuad.dispose();
    this.copyMat.dispose();
    this.copyQuad.dispose();
  }
}

// --- GPU 1x1 Ping-Pong Real-Time Eye-Adaptation Auto-Exposure Shader (NaN-Safe!) ---

const AutoExposureShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tSceneHDR;
    uniform sampler2D tPrevExp;
    uniform float uDt;
    uniform float uInit;
    uniform float uAltitude;
    uniform float uCloudFlash;
    uniform float uExpBias;

    varying vec2 vUv;

    void main() {
      float logSum = 0.0;
      float wSum = 0.0;
      for (int y = 0; y < 7; y++) {
        for (int x = 0; x < 7; x++) {
          vec2 suv = vec2((float(x) + 0.5) / 7.0, (float(y) + 0.5) / 7.0);
          vec3 raw = texture2D(tSceneHDR, suv).rgb;
          vec3 c = vec3(
            (raw.r >= 0.0 && raw.r <= 24.0) ? raw.r : (raw.r > 24.0 ? 24.0 : 0.0),
            (raw.g >= 0.0 && raw.g <= 24.0) ? raw.g : (raw.g > 24.0 ? 24.0 : 0.0),
            (raw.b >= 0.0 && raw.b <= 24.0) ? raw.b : (raw.b > 24.0 ? 24.0 : 0.0)
          );
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float w = 1.40 - length(suv - vec2(0.5));
          logSum += log(clamp(lum, 0.045, 3.0)) * w;
          wSum += w;
        }
      }
      float avgLum = exp(logSum / max(wSum, 1e-4));
      if (!(avgLum >= 0.02 && avgLum <= 10.0)) avgLum = 0.28;
      float effectiveLum = avgLum + uCloudFlash * 0.40;
      float orbitT = smoothstep(0.30, 0.90, uAltitude);
      float targetKey = mix(0.245, 0.185, orbitT) * uExpBias;
      float maxExp = mix(1.16, 1.06, orbitT);
      float desiredExp = clamp(targetKey / max(effectiveLum, 0.088), 0.74, maxExp);
      if (!(desiredExp >= 0.5 && desiredExp <= 2.0)) desiredExp = 1.0;

      float prevExp = texture2D(tPrevExp, vec2(0.5)).r;
      if (!(prevExp >= 0.5 && prevExp <= 2.0)) prevExp = desiredExp;
      float adaptSpeed = (desiredExp < prevExp) ? 1.15 : 0.65;
      float adapted = (uInit > 0.5)
        ? desiredExp
        : mix(prevExp, desiredExp, clamp(1.0 - exp(-uDt * adaptSpeed), 0.0, 1.0));
      if (!(adapted >= 0.5 && adapted <= 2.0)) adapted = 1.0;

      gl_FragColor = vec4(adapted, avgLum, desiredExp, 1.0);
    }
  `,
};

// --- Merged Final Cinema Screen-FX Shader (Shadow-Occluded God-Rays + FXAA + AgX/ACES + 35mm Grain) ---

const ScreenFXShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    tAutoExp: { value: null },
    uSunScreenPos: { value: new THREE.Vector2(0.62, 0.72) },
    uSunVisible: { value: 1.0 },
    uAltitude: { value: 0.0 },
    uSpeedBlur: { value: 0.0 },
    uMachPulse: { value: 0.0 },
    uCloudFlash: { value: 0.0 },
    uMoisture: { value: 0.0 },
    uCockpit: { value: 0.0 },
    uPlasmaGlow: { value: 0.0 },
    uSkimGlow: { value: 0.0 },
    uDamageFlash: { value: 0.0 },
    uShaftTint: { value: new THREE.Color(1.38, 0.86, 0.42) },
    uTime: { value: 0.0 },
    uAspect: { value: 16 / 9 },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform sampler2D tAutoExp;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisible;
    uniform float uAltitude;
    uniform float uSpeedBlur;
    uniform float uMachPulse;
    uniform float uCloudFlash;
    uniform float uMoisture;
    uniform float uCockpit;
    uniform float uPlasmaGlow;
    uniform float uSkimGlow;
    uniform float uDamageFlash;
    uniform vec3 uShaftTint;
    uniform float uTime;
    uniform float uAspect;
    uniform vec2 uResolution;

    varying vec2 vUv;

    float safeCh(float x, float hi) {
      return (x >= 0.0 && x <= hi) ? x : (x > hi ? hi : 0.0);
    }

    vec3 safeHDR(vec3 c) {
      return vec3(safeCh(c.r, 24.0), safeCh(c.g, 24.0), safeCh(c.b, 24.0));
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec2 barrelWarp(vec2 uv, float k) {
      vec2 p = uv * 2.0 - 1.0;
      float r2 = dot(p, p);
      p *= 1.0 + k * r2;
      return p * 0.5 + 0.5;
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
      vec3 v = ACESInputMat * safeHDR(x);
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return clamp(ACESOutputMat * (a / max(b, vec3(1e-5))), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 sc = vec3(safeCh(c.r, 1.0), safeCh(c.g, 1.0), safeCh(c.b, 1.0));
      vec3 lo = sc * 12.92;
      vec3 hi = 1.055 * pow(max(sc, vec3(0.00001)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), sc));
    }

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    void main() {
      vec2 uv = mix(vUv, barrelWarp(vUv, 0.068), uCockpit);
      vec2 centerVec = uv - 0.5;
      float rad = length(centerVec * vec2(uAspect, 1.0));
      float dropMask = 0.0;

      // Visor moisture droplets strictly in Cockpit Cam
      if (uMoisture > 0.02 && uCockpit > 0.5) {
        vec2 grid = uv * vec2(18.0 * uAspect, 18.0);
        grid.y += uTime * 1.6;
        vec2 cell = floor(grid);
        vec2 rndOff = vec2(hash12(cell + 1.7), hash12(cell + 29.3)) - 0.5;
        vec2 f = fract(grid) - 0.5 - rndOff * 0.62;
        float h = hash12(cell);
        if (h > 0.80) {
          float dropRad = 0.07 + 0.09 * hash12(cell + 7.1);
          float dropR = length(f);
          float edgeOnly = smoothstep(0.56, 1.04, rad);
          float bead = (1.0 - smoothstep(dropRad * 0.45, dropRad, dropR)) * edgeOnly;
          uv += f * bead * 0.032 * uMoisture;
          dropMask = (bead * bead) * uMoisture * 0.35;
        }
      }

      vec2 dirFromCenter = uv - 0.5;
      float caStrength = (0.0009 + uSpeedBlur * 0.0045 + uMachPulse * 0.0075) * smoothstep(0.24, 0.90, rad);
      vec2 safeUv = clamp(uv, 0.001, 0.999);

      vec3 col;
      if (uSpeedBlur > 0.04 || uMachPulse > 0.03) {
        float blurAmt = (uSpeedBlur * 0.011 + uMachPulse * 0.018) * smoothstep(0.32, 0.96, rad);
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 5; i++) {
          float f = float(i) / 4.0;
          vec2 sUv = clamp(safeUv - dirFromCenter * (blurAmt * f), 0.001, 0.999);
          acc.r += safeHDR(texture2D(tDiffuse, clamp(sUv + dirFromCenter * caStrength, 0.001, 0.999)).rgb).r;
          acc.g += safeHDR(texture2D(tDiffuse, sUv).rgb).g;
          acc.b += safeHDR(texture2D(tDiffuse, clamp(sUv - dirFromCenter * caStrength, 0.001, 0.999)).rgb).b;
        }
        col = acc * 0.2;
      } else {
        col.r = safeHDR(texture2D(tDiffuse, clamp(safeUv + dirFromCenter * caStrength, 0.001, 0.999)).rgb).r;
        col.g = safeHDR(texture2D(tDiffuse, safeUv).rgb).g;
        col.b = safeHDR(texture2D(tDiffuse, clamp(safeUv - dirFromCenter * caStrength, 0.001, 0.999)).rgb).b;
      }

      // 16-Tap IGN-Jittered Shadow-Occluded Golden Canyon Crepuscular God-Rays
      if (uSunVisible > 0.02) {
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime * 19.3) * 32.0, vec2(0.06711056, 0.00583715))));
        vec2 toSun = safeUv - uSunScreenPos;
        float rayLen = length(toSun);
        vec2 deltaUv = toSun * (min(0.58, rayLen) / max(rayLen, 0.0001) / 16.0);
        vec2 rayUv = safeUv - deltaUv * ign;
        float illumDecay = 1.0;
        vec3 rayAccum = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          rayUv -= deltaUv;
          vec2 clampedRay = clamp(rayUv, 0.002, 0.998);
          float dSample = texture2D(tDepth, clampedRay).r;
          float skyOpen = smoothstep(0.99972, 0.99998, dSample);
          vec3 s = min(safeHDR(texture2D(tDiffuse, clampedRay).rgb), vec3(2.4));
          float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
          float bright = smoothstep(0.56, 1.85, l);
          rayAccum += s * skyOpen * bright * illumDecay;
          illumDecay *= 0.885;
        }
        float sunDist = length((safeUv - uSunScreenPos) * vec2(uAspect, 1.0));
        float radialFade = exp(-sunDist * 1.30);
        float canyonAtmo = mix(1.0, 0.14, smoothstep(0.18, 0.82, uAltitude));
        vec3 godRay = rayAccum * (0.028 * uSunVisible * radialFade * canyonAtmo) * uShaftTint;
        col += min(godRay, vec3(0.52, 0.32, 0.16));
      }

      // Cockpit GoPro Optical Canopy Glint
      if (uCockpit > 0.02) {
        vec2 pSun = (safeUv - uSunScreenPos) * vec2(uAspect, 1.0);
        float sunDist = length(pSun);
        float sunAngle = atan(pSun.y, pSun.x);
        float sunProximity = exp(-sunDist * 3.0) * uSunVisible;
        float ring1 = pow(max(0.0001, sin(sunDist * 92.0 + sin(sunAngle * 3.0) * 1.4)), 22.0);
        float ring2 = pow(max(0.0001, sin(sunDist * 165.0 - cos(sunAngle * 5.0) * 1.8)), 28.0);
        float fineArc = smoothstep(0.06, 0.35, sunDist) * (ring1 * 0.06 + ring2 * 0.045);
        float anamorphicStreak = exp(-abs(pSun.y) * 30.0) * exp(-abs(pSun.x) * 3.6) * 0.10;
        col += vec3(1.20, 0.86, 0.52) * (fineArc + anamorphicStreak) * sunProximity * uCockpit;
        float visorMask = smoothstep(0.90, 1.26, rad);
        col *= mix(1.0, 0.66, visorMask * uCockpit);
      }

      col += vec3(1.18, 1.05, 0.88) * uCloudFlash * 0.24;
      col += vec3(1.05, 0.98, 0.92) * dropMask * 0.16;

      float edgeMask = smoothstep(0.68, 1.32, rad);
      col += vec3(1.15, 0.34, 0.07) * edgeMask * uPlasmaGlow * 0.045;
      col += vec3(1.05, 0.62, 0.16) * smoothstep(0.50, 1.18, rad) * uSkimGlow * 0.14;
      col += vec3(1.6, 0.16, 0.12) * smoothstep(0.45, 1.15, rad) * uDamageFlash * 0.45;

      // Eye-adapted ACES Filmic tone mapping (IEEE-754 guarded against NaN exposure)
      float rawExp = texture2D(tAutoExp, vec2(0.5)).r;
      float adaptedExp = (rawExp >= 0.68 && rawExp <= 1.24) ? rawExp : clamp((rawExp > 0.0 ? rawExp : 1.0), 0.68, 1.24);
      vec3 mapped = acesFilmic(col * adaptedExp);

      // FXAA edge anti-aliasing + edge-aware clarity (zero jagged wingtip/mesa edges!)
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 rgbNW = acesFilmic(texture2D(tDiffuse, clamp(safeUv + vec2(-px.x, -px.y), 0.001, 0.999)).rgb * adaptedExp);
      vec3 rgbNE = acesFilmic(texture2D(tDiffuse, clamp(safeUv + vec2( px.x, -px.y), 0.001, 0.999)).rgb * adaptedExp);
      vec3 rgbSW = acesFilmic(texture2D(tDiffuse, clamp(safeUv + vec2(-px.x,  px.y), 0.001, 0.999)).rgb * adaptedExp);
      vec3 rgbSE = acesFilmic(texture2D(tDiffuse, clamp(safeUv + vec2( px.x,  px.y), 0.001, 0.999)).rgb * adaptedExp);

      float lNW = luma(rgbNW);
      float lNE = luma(rgbNE);
      float lSW = luma(rgbSW);
      float lSE = luma(rgbSE);
      float lM  = luma(mapped);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      float contrast = lMax - lMin;

      vec3 aaCol = mapped;
      if (contrast > max(0.045, lMax * 0.12)) {
        vec2 dir;
        dir.x = -((lNW + lNE) - (lSW + lSE));
        dir.y =  ((lNW + lSW) - (lNE + lSE));
        float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
        float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
        dir = clamp(dir * rcpDirMin, vec2(-4.0), vec2(4.0)) * px;

        vec3 rgbA = 0.5 * (
          acesFilmic(texture2D(tDiffuse, clamp(safeUv + dir * (1.0 / 3.0 - 0.5), 0.001, 0.999)).rgb * adaptedExp) +
          acesFilmic(texture2D(tDiffuse, clamp(safeUv + dir * (2.0 / 3.0 - 0.5), 0.001, 0.999)).rgb * adaptedExp)
        );
        vec3 rgbB = rgbA * 0.5 + 0.25 * (
          acesFilmic(texture2D(tDiffuse, clamp(safeUv + dir * -0.5, 0.001, 0.999)).rgb * adaptedExp) +
          acesFilmic(texture2D(tDiffuse, clamp(safeUv + dir *  0.5, 0.001, 0.999)).rgb * adaptedExp)
        );
        float lB = luma(rgbB);
        aaCol = (lB < lMin || lB > lMax) ? rgbA : rgbB;
      }

      // Gentle clamped local clarity strictly on low-contrast textures (zero edge re-sharpening on thin fin silhouettes!)
      vec3 blur4 = 0.25 * (rgbNW + rgbNE + rgbSW + rgbSE);
      float sharpAmt = mix(0.28, 0.0, smoothstep(0.08, 0.22, contrast));
      vec3 sharpDelta = clamp((aaCol - blur4) * sharpAmt, -0.07 * aaCol, 0.09 * aaCol);
      col = clamp(aaCol + sharpDelta, 0.0, 1.0);

      // Clean optical vignette
      float vig = 1.0 - smoothstep(0.60, 1.36, rad) * 0.24;
      col *= vig;

      // Safe linear -> sRGB + restrained 35mm midtone film grain & anti-banding dither
      col = linearToSRGB(max(col, vec3(0.0)));
      float mLuma = luma(col);
      float midMask = 4.0 * mLuma * (1.0 - mLuma);
      float g1 = hash12(gl_FragCoord.xy + fract(uTime * 17.31) * 419.0);
      float g2 = hash12(gl_FragCoord.xy * 1.13 - fract(uTime * 11.73) * 283.0);
      float grain = (g1 + g2 - 1.0) * 0.012 * (0.28 + 0.72 * midMask);
      col = clamp(col + grain, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

class ThermosphereScreenFXPass extends Pass {
  constructor(getDepthTexture) {
    super();
    this.getDepthTexture = getDepthTexture;
    this.needsSwap = true;
    this.dt = 0.016;
    this._expIdx = 0;
    this._expInit = false;

    this.fallbackDepth = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    this.fallbackDepth.needsUpdate = true;

    const expOpts = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.expRTs = [new THREE.WebGLRenderTarget(1, 1, expOpts), new THREE.WebGLRenderTarget(1, 1, expOpts)];

    this.autoExpMat = new THREE.ShaderMaterial({
      uniforms: {
        tSceneHDR: { value: null },
        tPrevExp: { value: this.expRTs[0].texture },
        uDt: { value: 0.016 },
        uInit: { value: 1.0 },
        uAltitude: { value: 0.0 },
        uCloudFlash: { value: 0.0 },
        uExpBias: { value: 1.0 },
      },
      vertexShader: AutoExposureShader.vertexShader,
      fragmentShader: AutoExposureShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.autoExpQuad = new FullScreenQuad(this.autoExpMat);

    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(ScreenFXShader.uniforms),
      vertexShader: ScreenFXShader.vertexShader,
      fragmentShader: ScreenFXShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.uniforms = this.material.uniforms;
    this.fsQuad = new FullScreenQuad(this.material);
  }

  render(renderer, writeBuffer, readBuffer) {
    const prevRT = this.expRTs[this._expIdx];
    const currRT = this.expRTs[1 - this._expIdx];
    this._expIdx = 1 - this._expIdx;

    this.autoExpMat.uniforms.tSceneHDR.value = readBuffer.texture;
    this.autoExpMat.uniforms.tPrevExp.value = prevRT.texture;
    this.autoExpMat.uniforms.uDt.value = Math.min(this.dt, 0.1);
    this.autoExpMat.uniforms.uInit.value = this._expInit ? 0.0 : 1.0;
    this.autoExpMat.uniforms.uAltitude.value = this.uniforms.uAltitude.value;
    this.autoExpMat.uniforms.uCloudFlash.value = this.uniforms.uCloudFlash.value;

    renderer.setRenderTarget(currRT);
    this.autoExpQuad.render(renderer);
    this._expInit = true;

    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = (this.getDepthTexture && this.getDepthTexture()) || this.fallbackDepth;
    this.uniforms.tAutoExp.value = currRT.texture;

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
    }
    this.fsQuad.render(renderer);
  }

  dispose() {
    this.expRTs[0].dispose();
    this.expRTs[1].dispose();
    this.fallbackDepth.dispose();
    this.autoExpMat.dispose();
    this.autoExpQuad.dispose();
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

function getDisplayAltitude(worldY) {
  if (worldY <= 400) return Math.max(0, worldY);
  const extra = worldY - 400;
  return 400 + extra * 1.45 + Math.pow(extra / 1000, 2.35) * 2050;
}

class ThermosphereGame {
  constructor() {
    this.container = document.getElementById('viewport');
    this.atmoIndex = 0;
    this.currentPreset = ATMOSPHERE_PRESETS[ATMO_ORDER[this.atmoIndex]];
    this.sunDir = this.currentPreset.sunDir.clone();

    this._initRenderer();
    this._initScene();
    this._initPostProcessing();
    this._initState();
    this._initDOM();
    this._bindEvents();

    // Apply default Golden Hour atmosphere & start live Top-Gun canyon showcase immediately!
    this.setAtmosphere(ATMO_ORDER[this.atmoIndex], true);
    this._enterTourView(0, true);

    this._lastFrameTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
    finishLoaderWhenAssetsReady();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const isMobile = window.matchMedia?.('(pointer: coarse)')?.matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this.isMobile = Boolean(isMobile);
    this.targetDpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2.0);
    this.renderer.setPixelRatio(this.targetDpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / window.innerHeight,
      0.8,
      22000
    );

    this.sunLight = new THREE.DirectionalLight(0xffc07a, 4.1);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(2000);
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x4c7ed6, 0x8a3a18, 0.68);
    this.scene.add(this.hemiLight);

    this.sky = new AtmosphericSkySystem(this.scene, this.renderer, this.sunDir);
    this.terrain = new CanyonTerrainSystem(this.scene, this.sunDir);
    this.craft = new SupersonicCraft(this.scene, this.sunDir);
    this.audio = new ThermosphereAudio();

    // Real-time Lit <-> Wireframe Inspect Sweep (`X` / `WIRE` button)
    this.wireSweep = createWireframeSweep(this.renderer, this.scene, this.camera, {
      accentHex: this.currentPreset.wireAccent,
      secondaryHex: this.currentPreset.wireSecondary,
      backdropHex: 0x060b13,
      maxDist: 3800,
    });
  }

  _createComposerRT(w, h) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    rt.depthTexture.format = THREE.DepthFormat;
    rt.depthTexture.minFilter = THREE.NearestFilter;
    rt.depthTexture.magFilter = THREE.NearestFilter;
    return rt;
  }

  _initPostProcessing() {
    const w = Math.max(1, Math.floor(window.innerWidth * this.targetDpr));
    const h = Math.max(1, Math.floor(window.innerHeight * this.targetDpr));

    const rt1 = this._createComposerRT(w, h);
    this.composer = new EffectComposer(this.renderer, rt1);
    this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.composer.renderTarget2.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget2.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture.magFilter = THREE.NearestFilter;

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.cloudPass = new VolumetricCloudPass(
      this.camera,
      this.sky.cloudNoiseTexture,
      this.sunDir,
      w,
      h,
      this.isMobile ? 0.55 : 0.65
    );
    this.composer.addPass(this.cloudPass);

    // Film-Grade Zero-Noise 3-Pass Karis-Prefiltered 37-Tap Circular Bokeh DoF
    this.dofPass = new BokehDoFPass(this.camera, () => this.cloudPass.lastDepthTexture, w, h, this.isMobile);
    this.composer.addPass(this.dofPass);

    // Bulletproof IEEE-754 Pre-Bloom HDR Sanitizer -> guarantees ZERO NaN black-frame bloom blowouts on Metal!
    this.hdrSanitizePass = new HdrSanitizePass();
    this.composer.addPass(this.hdrSanitizePass);

    // Selective HDR Bloom: Mach shock diamonds, golden sun rims & orbital re-entry plasma glow crisply
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
      0.22,
      0.34,
      1.28
    );
    this.composer.addPass(this.bloomPass);

    this.fxPass = new ThermosphereScreenFXPass(() => this.cloudPass.lastDepthTexture);
    this.fxPass.uniforms.uAspect.value = window.innerWidth / window.innerHeight;
    this.fxPass.uniforms.uResolution.value.set(w, h);
    this.composer.addPass(this.fxPass);
  }

  _initState() {
    this.mode = 'attract'; // 'attract' | 'playing' | 'summary'
    this.autoTour = true;
    this.tourViewIdx = 0;
    this.tourViewElapsed = 0;
    this.tourFlightZ = -1320;
    this.orbitalTimer = 0;

    this.isCockpit = false;
    this.hudHidden = false;
    this.invertPitch = false;

    this.time = 0;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.02;
    this.roll = -0.36;
    this.speed = 355;
    this.mach = 1.07;
    this.afterburner = 0.72;
    this.airbrake = 0;
    this.burnerFuel = 1.0;
    this.plasmaIntensity = 0.0;
    this.gLoad = 1.45;
    this.dofCurrent = 0.22;
    this.dofMaxBlurCurrent = 6.0;

    // Gameplay telemetry
    this.runTimeLeft = 60.0;
    this.runElapsed = 0.0;
    this.score = 0;
    this.multiplier = 1;
    this.multiplierCharge = 0;
    this.bestMultiplier = 1;
    this.peakMach = 0;
    this.lowestSkimAGL = 999;
    this.gatesCleared = 0;
    this.hull = 3;
    this.invulnTimer = 0;
    this.currentSectorIndex = 0;
    this.wasSupersonic = false;
    this.hadCloudDeckBurst = false;
    this.hasEnteredCanyon = false;
    this.slipstreamCooldown = 0;

    // Screen FX envelopes
    this.cloudFlash = 0;
    this.moisture = 0;
    this.machPulse = 0;
    this.damageFlash = 0;
    this.cameraShake = 0;
    this.skimGlow = 0;
    this.calloutTimer = 0;

    // Input state
    this.keys = new Set();
    this.mouseActive = false;
    this.mouseNdcX = 0;
    this.mouseNdcY = 0;
    this.mouseLastMoved = -10;
    this.touchInput = {
      active: false,
      x: 0,
      y: 0,
      boost: false,
      brake: false,
      stickPointerId: null,
      burnerPointers: new Set(),
      flarePointers: new Set(),
    };

    // Adaptive FPS guard
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._perfDropped = false;

    // Scratch math objects
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._quat = new THREE.Quaternion();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);
    this._camTargetPos = new THREE.Vector3();
    this._camLookAt = new THREE.Vector3();
    this._sunWorldPos = new THREE.Vector3();
    this._sunProj = new THREE.Vector3();
    this._normalTmp = new THREE.Vector3();
    this._drawSize = new THREE.Vector2();
  }

  _initDOM() {
    this.dom = {
      edSubtitle: document.getElementById('ed-subtitle'),
      summaryOverlay: document.getElementById('summary-overlay'),
      hudRoot: document.getElementById('hud-root'),
      btnLaunch: document.getElementById('btn-launch'),
      btnAutoTour: document.getElementById('btn-autotour'),
      btnView: document.getElementById('btn-view'),
      btnAtmo: document.getElementById('btn-atmo'),
      btnWire: document.getElementById('btn-wire'),
      btnWirePlay: document.getElementById('btn-wire-play'),
      btnAudioDock: document.getElementById('btn-audio-dock'),
      btnHideDock: document.getElementById('btn-hide-dock'),
      btnShowUi: document.getElementById('btn-show-ui'),
      btnRestart: document.getElementById('btn-restart'),
      btnBackTour: document.getElementById('btn-back-tour'),
      btnCam: document.getElementById('btn-cam'),
      btnHud: document.getElementById('btn-hud'),
      btnAudio: document.getElementById('btn-audio'),
      btnReset: document.getElementById('btn-reset'),
      valTimer: document.getElementById('val-timer'),
      valScore: document.getElementById('val-score'),
      valMult: document.getElementById('val-mult'),
      multPill: document.getElementById('mult-pill'),
      valSectorCode: document.getElementById('val-sector-code'),
      valSectorName: document.getElementById('val-sector-name'),
      valMach: document.getElementById('val-mach'),
      valSpeed: document.getElementById('val-speed'),
      valAlt: document.getElementById('val-alt'),
      valAgl: document.getElementById('val-agl'),
      aglBox: document.getElementById('agl-box'),
      burnerFill: document.getElementById('burner-fill'),
      hullPips: document.querySelectorAll('.hull-pip'),
      callout: document.getElementById('hud-callout'),
      reticle: document.getElementById('flight-reticle'),
      horizonLine: document.getElementById('horizon-line'),
      tsStick: document.getElementById('ts-stick'),
      tsKnob: document.getElementById('ts-knob'),
      tcBurner: document.getElementById('tc-burner'),
      tcFlare: document.getElementById('tc-flare'),
      sumGrade: document.getElementById('sum-grade'),
      sumScore: document.getElementById('sum-score'),
      sumMach: document.getElementById('sum-mach'),
      sumAgl: document.getElementById('sum-agl'),
      sumGates: document.getElementById('sum-gates'),
      sumMult: document.getElementById('sum-mult'),
      sumSector: document.getElementById('sum-sector'),
      sumStatus: document.getElementById('sum-status'),
    };
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._onResize());

    window.addEventListener('keydown', (e) => {
      const code = e.code;

      // Live Wireframe Inspect Sweep (`X`) MUST trigger BEFORE flight keys!
      if (!e.ctrlKey && !e.metaKey && !e.altKey && code === 'KeyX') {
        e.preventDefault();
        this.triggerWireframeSweep();
        return;
      }

      this.keys.add(code);

      if (code === 'KeyC') {
        if (this.mode === 'playing') this.toggleCamera();
        else this.cycleTourView();
        return;
      }
      if (code === 'KeyH') {
        this.toggleHUD();
        return;
      }
      if (code === 'KeyM') {
        this.audio.init();
        this.toggleAudio();
        return;
      }
      if (code === 'KeyG') {
        this.cycleAtmosphere();
        return;
      }
      if (code === 'KeyV') {
        if (this.mode !== 'playing') this.cycleTourView();
        return;
      }
      if (code === 'KeyT') {
        if (this.mode !== 'playing') this.toggleAutoTour();
        return;
      }
      if (this.mode !== 'playing' && (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4')) {
        const idx = parseInt(code.slice(5), 10) - 1;
        this.autoTour = false;
        this._updateDockLabels();
        this._enterTourView(idx, true);
        return;
      }
      if (code === 'KeyR') {
        this.audio.init();
        this.startRun();
        return;
      }
      if (code === 'KeyI') {
        this.invertPitch = !this.invertPitch;
        this.showCallout(this.invertPitch ? 'PITCH: INVERTED' : 'PITCH: STANDARD', '#7ce8ff');
        return;
      }

      const isFlightKey =
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'Enter';

      if (isFlightKey && this.mode !== 'playing') {
        e.preventDefault();
        this.audio.init();
        this.startRun();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      this.mouseNdcX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNdcY = (e.clientY / window.innerHeight) * 2 - 1;
      this.mouseLastMoved = this.time;
      this.mouseActive = true;
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this._resetTouchInput();
    });

    this._bindTouchControls();

    // Editorial dock controls
    this.dom.btnLaunch.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.startRun();
    });
    this.dom.btnAutoTour.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleAutoTour();
    });
    this.dom.btnView.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cycleTourView();
    });
    this.dom.btnAtmo.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cycleAtmosphere();
    });
    this.dom.btnWire.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerWireframeSweep();
    });
    this.dom.btnWirePlay.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerWireframeSweep();
    });
    this.dom.btnAudioDock.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.toggleAudio();
    });
    this.dom.btnHideDock.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleHUD();
    });
    this.dom.btnShowUi.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleHUD();
    });

    // Summary & Active HUD controls
    this.dom.btnRestart.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.startRun();
    });
    this.dom.btnBackTour.addEventListener('click', (e) => {
      e.stopPropagation();
      this.returnToAttract();
    });
    this.dom.btnCam.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleCamera();
    });
    this.dom.btnHud.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleHUD();
    });
    this.dom.btnAudio.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.toggleAudio();
    });
    this.dom.btnReset.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.startRun();
    });
  }

  _resetTouchInput() {
    const ti = this.touchInput;
    ti.active = false;
    ti.x = 0;
    ti.y = 0;
    ti.boost = false;
    ti.brake = false;
    ti.stickPointerId = null;
    ti.burnerPointers.clear();
    ti.flarePointers.clear();
    if (this.dom.tsStick) this.dom.tsStick.classList.remove('active');
    if (this.dom.tsKnob) this.dom.tsKnob.style.transform = 'translate3d(0px, 0px, 0)';
    if (this.dom.tcBurner) this.dom.tcBurner.classList.remove('pressed');
    if (this.dom.tcFlare) this.dom.tcFlare.classList.remove('pressed');
  }

  _bindTouchControls() {
    const stick = this.dom.tsStick;
    const knob = this.dom.tsKnob;
    const btnBurner = this.dom.tcBurner;
    const btnFlare = this.dom.tcFlare;
    const ti = this.touchInput;

    const updateStickFromEvent = (e) => {
      if (!stick) return;
      const rect = stick.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(22, rect.width * 0.36);
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > maxR) {
        dx = (dx / len) * maxR;
        dy = (dy / len) * maxR;
      }
      ti.x = THREE.MathUtils.clamp(dx / maxR, -1, 1);
      ti.y = THREE.MathUtils.clamp(-dy / maxR, -1, 1);
      if (knob) {
        knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }
    };

    const releaseStick = (pointerId) => {
      if (ti.stickPointerId !== pointerId) return;
      ti.stickPointerId = null;
      ti.active = false;
      ti.x = 0;
      ti.y = 0;
      if (stick) stick.classList.remove('active');
      if (knob) knob.style.transform = 'translate3d(0px, 0px, 0)';
    };

    if (stick) {
      stick.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.init();
        ti.stickPointerId = e.pointerId;
        ti.active = true;
        stick.classList.add('active');
        try { stick.setPointerCapture(e.pointerId); } catch {}
        updateStickFromEvent(e);
      });
      stick.addEventListener('pointermove', (e) => {
        if (ti.stickPointerId !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateStickFromEvent(e);
      });
      stick.addEventListener('pointerup', (e) => releaseStick(e.pointerId));
      stick.addEventListener('pointercancel', (e) => releaseStick(e.pointerId));
      stick.addEventListener('lostpointercapture', (e) => releaseStick(e.pointerId));
      stick.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    const bindHoldBtn = (el, setRef, prop) => {
      if (!el) return;
      const release = (pid) => {
        if (!setRef.has(pid)) return;
        setRef.delete(pid);
        ti[prop] = setRef.size > 0;
        el.classList.toggle('pressed', ti[prop]);
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.init();
        try { el.setPointerCapture(e.pointerId); } catch {}
        setRef.add(e.pointerId);
        ti[prop] = true;
        el.classList.add('pressed');
      });
      el.addEventListener('pointerup', (e) => {
        e.preventDefault();
        release(e.pointerId);
      });
      el.addEventListener('pointercancel', (e) => release(e.pointerId));
      el.addEventListener('lostpointercapture', (e) => release(e.pointerId));
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      return release;
    };

    const releaseBurner = bindHoldBtn(btnBurner, ti.burnerPointers, 'boost');
    const releaseFlare = bindHoldBtn(btnFlare, ti.flarePointers, 'brake');

    window.addEventListener('pointermove', (e) => {
      if (ti.stickPointerId === e.pointerId) updateStickFromEvent(e);
    });
    window.addEventListener('pointerup', (e) => {
      releaseStick(e.pointerId);
      if (releaseBurner) releaseBurner(e.pointerId);
      if (releaseFlare) releaseFlare(e.pointerId);
    });
    window.addEventListener('pointercancel', (e) => {
      releaseStick(e.pointerId);
      if (releaseBurner) releaseBurner(e.pointerId);
      if (releaseFlare) releaseFlare(e.pointerId);
    });
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(this.targetDpr);
    this.renderer.setSize(w, h);

    this.composer.setPixelRatio(this.targetDpr);
    this.composer.setSize(w, h);

    const rw = Math.max(1, Math.floor(w * this.targetDpr));
    const rh = Math.max(1, Math.floor(h * this.targetDpr));
    if (this.composer.renderTarget1.depthTexture) this.composer.renderTarget1.depthTexture.dispose();
    if (this.composer.renderTarget2.depthTexture) this.composer.renderTarget2.depthTexture.dispose();

    this.composer.renderTarget1.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
    this.composer.renderTarget1.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget1.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget1.depthTexture.magFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
    this.composer.renderTarget2.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget2.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture.magFilter = THREE.NearestFilter;
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();

    this.cloudPass.setSize(rw, rh);
    this.dofPass.setSize(rw, rh);
    this.fxPass.uniforms.uAspect.value = w / h;
    this.fxPass.uniforms.uResolution.value.set(rw, rh);
  }

  // --- Atmosphere, Wireframe & Auto Tour Controls ---

  setAtmosphere(presetId, silent = false) {
    const preset = ATMOSPHERE_PRESETS[presetId] || ATMOSPHERE_PRESETS.golden;
    this.currentPreset = preset;
    this.atmoIndex = Math.max(0, ATMO_ORDER.indexOf(preset.id));
    this.sunDir.copy(preset.sunDir).normalize();

    this.sunLight.color.setHex(preset.sunLightHex);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(2000);
    this.hemiLight.color.setHex(preset.hemiSkyHex);
    this.hemiLight.groundColor.setHex(preset.hemiGroundHex);

    const altitudeNorm = THREE.MathUtils.clamp((this.pos.y - 120) / 1950, 0, 1);
    this.sky.setAtmosphere(preset, altitudeNorm, this.time);
    this.cloudPass.setAtmosphere(preset);
    this.terrain.setAtmosphere(preset);
    this.wireSweep.setPalette(preset.wireAccent, preset.wireSecondary, 0x060b13);
    this.fxPass.autoExpMat.uniforms.uExpBias.value = preset.exposureBias;
    this.fxPass.uniforms.uShaftTint.value.copy(preset.shaftTint);

    this._updateDockLabels();
    if (!silent && this.mode === 'playing') this.showCallout(`ATMOSPHERE · ${preset.label.toUpperCase()}`, '#f5cc78');
  }

  cycleAtmosphere() {
    const nextIdx = (this.atmoIndex + 1) % ATMO_ORDER.length;
    this.setAtmosphere(ATMO_ORDER[nextIdx]);
  }

  triggerWireframeSweep() {
    this.wireSweep.triggerSweep();
  }

  setWireframeProgress(p) {
    this.wireSweep.setProgress(p);
  }

  toggleAutoTour() {
    this.autoTour = !this.autoTour;
    this._updateDockLabels();
  }

  cycleTourView() {
    const next = (this.tourViewIdx + 1) % TOUR_VIEWS.length;
    this._enterTourView(next, true);
  }

  setTourView(idxOrId) {
    let idx = typeof idxOrId === 'number'
      ? idxOrId
      : TOUR_VIEWS.findIndex((v) => v.id === idxOrId);
    if (idx < 0 || idx >= TOUR_VIEWS.length) idx = 0;
    this._enterTourView(idx, true);
  }

  _updateDockLabels() {
    const view = TOUR_VIEWS[this.tourViewIdx];
    const preset = this.currentPreset;
    if (this.dom.btnAutoTour) this.dom.btnAutoTour.classList.toggle('active', this.autoTour);
    if (this.dom.btnView) this.dom.btnView.textContent = `View: ${view.label}`;
    if (this.dom.btnAtmo) this.dom.btnAtmo.textContent = preset.label;
    if (this.dom.edSubtitle) {
      this.dom.edSubtitle.textContent = `TAPE NO. 11 · ${view.label.toUpperCase()} · ${preset.label.toUpperCase()}`;
    }
  }

  toggleCamera() {
    this.isCockpit = !this.isCockpit;
    this.craft.setCockpitView(this.isCockpit);
    this.dom.btnCam.innerHTML = this.isCockpit
      ? '<span class="kb-key">C · </span>COCKPIT'
      : '<span class="kb-key">C · </span>CHASE';
    this.dom.btnCam.classList.toggle('active', this.isCockpit);
    this.showCallout(this.isCockpit ? 'CAM: GOPRO CANOPY' : 'CAM: SUPERSONIC CHASE', '#d4f4ff');
  }

  toggleHUD() {
    this.hudHidden = !this.hudHidden;
    document.body.classList.toggle('ui-hidden', this.hudHidden);
    this.dom.hudRoot.classList.toggle('hud-hidden', this.hudHidden);
    if (this.dom.btnHud) this.dom.btnHud.classList.toggle('active', this.hudHidden);
  }

  toggleAudio() {
    const muted = this.audio.toggleMute();
    if (this.dom.btnAudio) {
      this.dom.btnAudio.innerHTML = muted
        ? '<span class="kb-key">M · </span>MUTED'
        : '<span class="kb-key">M · </span>AUDIO';
      this.dom.btnAudio.classList.toggle('muted', muted);
    }
    if (this.dom.btnAudioDock) {
      this.dom.btnAudioDock.textContent = muted ? 'Muted' : 'Audio';
      this.dom.btnAudioDock.classList.toggle('active', !muted);
    }
  }

  showCallout(text, color = '#ffae52') {
    this.dom.callout.textContent = text;
    this.dom.callout.style.color = color;
    this.dom.callout.style.textShadow = `0 0 22px ${color}66`;
    this.dom.callout.classList.add('visible');
    this.calloutTimer = 1.85;
  }

  returnToAttract() {
    this.mode = 'attract';
    document.body.classList.remove('mode-playing');
    this.dom.summaryOverlay.classList.add('hidden');
    this.dom.hudRoot.classList.remove('live', 'is-playing');
    this.isCockpit = false;
    this.craft.setCockpitView(false);
    this.autoTour = true;
    this._enterTourView(0, true);
  }

  /**
   * Transitions cleanly into one of the 4 curated Top-Gun / Orbital cinema angles,
   * snapping pose & wiping wingtip condensation ribbons so ZERO stale trails ever appear!
   */
  _enterTourView(idx, snapCamera = true) {
    const prevWasOrbital = TOUR_VIEWS[this.tourViewIdx]?.orbital ?? false;
    this.tourViewIdx = ((idx % TOUR_VIEWS.length) + TOUR_VIEWS.length) % TOUR_VIEWS.length;
    this.tourViewElapsed = 0;
    const view = TOUR_VIEWS[this.tourViewIdx];

    if (view.orbital) {
      this.orbitalTimer = 0;
      const c = getCanyonCenter(-140);
      this.pos.set(c.x - 16, 1860, 120);
      this.yaw = Math.atan2(c.dxdz, 1.0);
      this.pitch = -0.30;
      this.roll = -0.26;
      this.speed = 490;
      this.mach = 1.48;
      this.afterburner = 0.55;
      this.plasmaIntensity = 1.0;
    } else {
      // If returning from Orbital Dive or resetting out of bounds, enter right before iconic Red Mesa Arch!
      if (prevWasOrbital || this.tourFlightZ < -7400 || this.tourFlightZ > -1000) {
        this.tourFlightZ = -1320;
      }
      if (view.id === 'canyon-bank') {
        this.tourFlightZ = -1320; // Heroic sightline directly approaching the z=-2170 Rainbow Arch!
      } else if (view.id === 'burner-macro') {
        this.tourFlightZ = -2780; // Dramatic sunlit canyon corridor for tight afterburner bokeh macro!
      } else if (view.id === 'deck-skim') {
        this.tourFlightZ = -3210; // Skimming low toward the z=-3610 natural sandstone arch (240m clear of gates)!
      }
      const c = getCanyonCenter(this.tourFlightZ);
      const slalom = view.id === 'canyon-bank' ? -c.halfWidth * 0.14 : c.halfWidth * 0.10;
      const x = c.x + slalom;
      const floorH = getTerrainHeight(x, this.tourFlightZ);
      const agl = view.id === 'deck-skim' ? 14.5 : view.id === 'burner-macro' ? 28.0 : 32.0;
      this.pos.set(x, floorH + agl, this.tourFlightZ);
      this.yaw = Math.atan2(c.dxdz, 1.0);
      this.pitch = -0.02;
      this.roll = view.id === 'canyon-bank' ? -0.44 : view.id === 'burner-macro' ? 0.34 : -0.26;
      this.speed = 368;
      this.mach = 1.11;
      this.afterburner = view.id === 'burner-macro' ? 0.96 : 0.78;
      this.plasmaIntensity = 0.0;
    }

    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.craft.root.position.copy(this.pos);
    this.craft.root.quaternion.setFromEuler(this._euler);
    // CRITICAL: wipe wingtip vortices on every camera/position jump -> ZERO stale trails!
    this.craft.resetTrails();

    if (snapCamera) {
      this._snapTourCamera(view);
      const altNorm = THREE.MathUtils.clamp((this.pos.y - 120) / 1950, 0, 1);
      this.sky.bakeEnvironment(altNorm, this.time);
    }
    this._updateDockLabels();
  }

  _computeTourCameraGoal(view, outPos, outLook) {
    this.craft.root.updateMatrixWorld(true);
    this._forward.set(0, 0, -1).applyQuaternion(this.craft.root.quaternion);
    this._right.set(1, 0, 0).applyQuaternion(this.craft.root.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(this.craft.root.quaternion);

    // Keep full 8.9m delta wingspan cleanly framed on narrow mobile portrait (390px & 344px Fold-8!)
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const portraitScale = aspect < 0.75 ? 1.44 : aspect < 1.1 ? 1.18 : 1.0;
    const sideScale = aspect < 0.75 ? 0.56 : 1.0;
    const t = this.tourViewElapsed;

    if (view.id === 'canyon-bank') {
      // Hero Top-Gun 3/4 rear-starboard low-wingtip bank framing full delta jet + sandstone arch + sunlit clouds!
      const sway = Math.sin(t * 0.45) * 1.4;
      outPos
        .copy(this.pos)
        .addScaledVector(this._forward, -12.8 * portraitScale)
        .addScaledVector(this._right, (5.8 + sway) * sideScale)
        .addScaledVector(this._worldUp, 2.35 * portraitScale);
      outLook
        .copy(this.pos)
        .addScaledVector(this._forward, 30.0)
        .addScaledVector(this._worldUp, 2.8);
    } else if (view.id === 'burner-macro') {
      // Tight telephoto macro close-up off port canted V-tail & blazing twin Mach shock-diamond nozzles (f/2.0 Bokeh DoF!)
      const pan = Math.sin(t * 0.6) * 0.85;
      outPos
        .copy(this.pos)
        .addScaledVector(this._forward, -9.4 * portraitScale)
        .addScaledVector(this._right, (-4.3 + pan) * sideScale)
        .addScaledVector(this._worldUp, 1.65 * portraitScale);
      outLook
        .copy(this.pos)
        .addScaledVector(this._forward, 2.2)
        .addScaledVector(this._worldUp, 0.3);
    } else if (view.id === 'deck-skim') {
      // Visceral 14m AGL ground-effect canyon floor skim looking slightly upward into towering red-rock mesas & god rays!
      outPos
        .copy(this.pos)
        .addScaledVector(this._forward, -13.2 * portraitScale)
        .addScaledVector(this._right, 4.4 * sideScale)
        .addScaledVector(this._worldUp, 0.45);
      outLook
        .copy(this.pos)
        .addScaledVector(this._forward, 38.0)
        .addScaledVector(this._worldUp, 5.4);
    } else {
      // Orbital Thermosphere Dive: 3/4 high-shoulder hero angle revealing curved blue limb, stars, plasma shock & cloud sea!
      outPos
        .copy(this.pos)
        .addScaledVector(this._forward, -14.2 * portraitScale)
        .addScaledVector(this._right, 6.2 * sideScale)
        .addScaledVector(this._worldUp, 3.6 * portraitScale);
      outLook
        .copy(this.pos)
        .addScaledVector(this._forward, 26.0)
        .addScaledVector(this._worldUp, 1.4);
    }

    // Hard 5-point terrain & canyon-wall clearance guard: camera NEVER clips into cliffs, ribs, or arch piers!
    if (!view.orbital) {
      const camC = getCanyonCenter(outPos.z);
      const maxLat = camC.halfWidth * 0.42;
      outPos.x = THREE.MathUtils.clamp(outPos.x, camC.x - maxLat, camC.x + maxLat);
    }
    const camGround = Math.max(
      getTerrainHeight(outPos.x, outPos.z),
      getTerrainHeight(outPos.x - 4.5, outPos.z),
      getTerrainHeight(outPos.x + 4.5, outPos.z),
      getTerrainHeight(outPos.x, outPos.z - 4.5),
      getTerrainHeight(outPos.x, outPos.z + 4.5)
    ) + 4.8;
    if (outPos.y < camGround) outPos.y = camGround;
  }

  _snapTourCamera(view) {
    this._computeTourCameraGoal(view, this._camTargetPos, this._camLookAt);
    this.camera.position.copy(this._camTargetPos);
    this.camera.up.copy(this._worldUp);
    this.camera.lookAt(this._camLookAt);
    this.camera.fov = view.fov;
    this.camera.updateProjectionMatrix();
    this.dofCurrent = view.dof;
    this.dofMaxBlurCurrent = view.maxBlur;
  }

  startRun() {
    this.mode = 'playing';
    document.body.classList.add('mode-playing');
    this.dom.summaryOverlay.classList.add('hidden');
    this.dom.hudRoot.classList.add('live', 'is-playing');
    this._resetTouchInput();

    this.terrain.resetCourse();

    const startZ = 180;
    const c = getCanyonCenter(startZ - 950);
    this.pos.set(c.x, 2180, startZ);
    this.yaw = Math.atan2(c.dxdz, 1.0);
    this.pitch = -0.84;
    this.roll = 0;
    this.speed = 760;
    this.mach = 2.28;
    this.afterburner = 0;
    this.airbrake = 0;
    this.burnerFuel = 1.0;
    this.plasmaIntensity = 1.0;
    this.gLoad = 1.0;
    this.dofCurrent = 0.0;

    this.runTimeLeft = 60.0;
    this.runElapsed = 0.0;
    this.score = 0;
    this.multiplier = 1;
    this.multiplierCharge = 0;
    this.bestMultiplier = 1;
    this.peakMach = 1.0;
    this.lowestSkimAGL = 999;
    this.gatesCleared = 0;
    this.hull = 3;
    this.invulnTimer = 1.0;
    this.currentSectorIndex = 0;
    this.wasSupersonic = true;
    this.hadCloudDeckBurst = false;
    this.hasEnteredCanyon = false;
    this.slipstreamCooldown = 0;

    this.cloudFlash = 0;
    this.moisture = 0;
    this.machPulse = 0;
    this.damageFlash = 0;
    this.cameraShake = 0.25;
    this.skimGlow = 0;

    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.craft.root.position.copy(this.pos);
    this.craft.root.quaternion.setFromEuler(this._euler);
    this.craft.resetTrails();

    this._forward.set(0, 0, -1).applyQuaternion(this.craft.root.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(this.craft.root.quaternion);
    this.camera.position.copy(this.pos).addScaledVector(this._forward, -14.5).addScaledVector(this._up, 3.2);

    this.sky.bakeEnvironment(1.0, this.time);
    this.showCallout('ORBITAL PLASMA RE-ENTRY', '#ff8c38');
  }

  _finishRun(breached = false) {
    this.mode = 'summary';
    document.body.classList.remove('mode-playing');
    this.dom.hudRoot.classList.remove('is-playing');
    this._resetTouchInput();
    this.dom.summaryOverlay.classList.remove('hidden');
    this.afterburner = 0;
    this.airbrake = 0;

    let grade = 'C';
    if (this.score >= 38000) grade = 'S';
    else if (this.score >= 24000) grade = 'A';
    else if (this.score >= 12000) grade = 'B';

    this.dom.sumGrade.textContent = grade;
    this.dom.sumStatus.textContent = breached
      ? 'HULL THERMAL BREACH · TELEMETRY ARCHIVED'
      : '60s TELEMETRY WINDOW COMPLETE';
    this.dom.sumScore.textContent = Math.floor(this.score).toLocaleString();
    this.dom.sumMach.textContent = `M ${this.peakMach.toFixed(2)}`;
    this.dom.sumAgl.textContent =
      this.lowestSkimAGL < 500 ? `${this.lowestSkimAGL.toFixed(1)} m` : '—';
    this.dom.sumGates.textContent = `${this.gatesCleared}`;
    this.dom.sumMult.textContent = `${this.bestMultiplier}×`;
    this.dom.sumSector.textContent = SECTORS[this.currentSectorIndex].name;
  }

  _updateAttract(dt) {
    const view = TOUR_VIEWS[this.tourViewIdx];
    this.tourViewElapsed += dt;

    if (this.autoTour && this.tourViewElapsed >= view.duration) {
      this._enterTourView((this.tourViewIdx + 1) % TOUR_VIEWS.length, true);
      return;
    }

    if (view.orbital) {
      this.orbitalTimer += dt;
      if (this.orbitalTimer > 7.5) {
        this._enterTourView(this.tourViewIdx, true);
        return;
      }
      const u = Math.min(1.0, this.orbitalTimer / 7.5);
      const targetZ = THREE.MathUtils.lerp(120, -1180, u);
      const targetY = THREE.MathUtils.lerp(1860, 820, u * u);
      const c = getCanyonCenter(targetZ);
      this.pos.x = THREE.MathUtils.lerp(this.pos.x, c.x - 16, Math.min(1, dt * 4.0));
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, targetY, Math.min(1, dt * 4.5));
      this.pos.z = targetZ;

      const headingYaw = Math.atan2(c.dxdz, 1.0);
      this.yaw = THREE.MathUtils.lerp(this.yaw, headingYaw, Math.min(1, dt * 4.5));
      this.pitch = THREE.MathUtils.lerp(this.pitch, -0.28 - u * 0.14, Math.min(1, dt * 4.0));
      this.roll = THREE.MathUtils.lerp(this.roll, -0.28 + Math.sin(this.orbitalTimer * 0.9) * 0.18, Math.min(1, dt * 4.0));
      this.speed = 485;
      this.mach = 1.46;
      this.afterburner = 0.62;
      this.plasmaIntensity = THREE.MathUtils.smoothstep(this.pos.y, 1180, 1580);
      this.gLoad = 1.35;
    } else {
      // Smooth dramatic canyon carving along Red Mesa Gorge -> Obsidian Spire Rift
      const tourSpeed = view.id === 'burner-macro' ? 128 : view.id === 'deck-skim' ? 156 : 142;
      this.tourFlightZ -= tourSpeed * dt;
      if (this.tourFlightZ < -7800) {
        this.tourFlightZ = -1320;
        const cWrap = getCanyonCenter(this.tourFlightZ);
        this.pos.set(cWrap.x, getTerrainHeight(cWrap.x, this.tourFlightZ) + 32, this.tourFlightZ);
        this.craft.resetTrails();
      }

      const cNow = getCanyonCenter(this.tourFlightZ);
      const slalomAmp = view.id === 'deck-skim' ? 0.18 : 0.22;
      const slalom = Math.sin(this.tourFlightZ * 0.0024) * (cNow.halfWidth * slalomAmp);
      const desiredX = cNow.x + slalom;
      const floorH = getTerrainHeight(desiredX, this.tourFlightZ);
      const baseAgl = view.id === 'deck-skim' ? 14.5 : view.id === 'burner-macro' ? 28.0 : 32.0;
      const targetY = floorH + baseAgl + Math.sin(this.time * 0.85) * 4.5;

      const prevX = this.pos.x;
      const prevZ = this.pos.z;
      this.pos.x = THREE.MathUtils.lerp(this.pos.x, desiredX, Math.min(1, dt * 5.0));
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, targetY, Math.min(1, dt * 5.2));
      this.pos.z = this.tourFlightZ;

      const dx = this.pos.x - prevX;
      const dz = this.pos.z - prevZ;
      const headingYaw = Math.abs(dz) > 0.01 ? Math.atan2(-dx, -dz) : Math.atan2(cNow.dxdz, 1.0);
      const desiredRoll =
        view.id === 'canyon-bank'
          ? -0.44 + Math.sin(this.time * 0.65) * 0.18 - cNow.dxdz * 0.36
          : view.id === 'burner-macro'
            ? 0.30 + Math.sin(this.time * 0.75) * 0.16
            : -Math.cos(this.tourFlightZ * 0.0024) * 0.38 - cNow.dxdz * 0.35;

      this.yaw = THREE.MathUtils.lerp(this.yaw, headingYaw, Math.min(1, dt * 5.0));
      this.pitch = THREE.MathUtils.lerp(this.pitch, Math.cos(this.time * 0.85) * 0.035, Math.min(1, dt * 4.5));
      this.roll = THREE.MathUtils.lerp(this.roll, desiredRoll, Math.min(1, dt * 4.0));

      this.speed = view.id === 'burner-macro' ? 378 : 352 + Math.sin(this.time * 0.7) * 20;
      this.mach = this.speed / 332.0;
      this.afterburner = view.id === 'burner-macro' ? 0.98 : 0.76 + 0.16 * Math.sin(this.time * 1.1);
      this.plasmaIntensity = 0.0;
      this.gLoad = 1.25 + Math.abs(this.roll) * 2.2;
    }

    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.craft.root.position.copy(this.pos);
    this.craft.root.quaternion.setFromEuler(this._euler);
  }

  _updatePlaying(dt) {
    this.runElapsed += dt;
    this.runTimeLeft = Math.max(0, this.runTimeLeft - dt);
    if (this.runTimeLeft <= 0) {
      this._finishRun(false);
      return;
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.slipstreamCooldown > 0) this.slipstreamCooldown = Math.max(0, this.slipstreamCooldown - dt);

    let steerX = 0;
    let steerY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) steerY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) steerY -= 1;

    const keyboardActive = steerX !== 0 || steerY !== 0;
    if (!keyboardActive && this.touchInput.active) {
      steerX = this.touchInput.x;
      steerY = this.touchInput.y;
    } else if (!keyboardActive && this.mouseActive && this.time - this.mouseLastMoved < 3.5) {
      const mx = Math.abs(this.mouseNdcX) < 0.07 ? 0 : (this.mouseNdcX - Math.sign(this.mouseNdcX) * 0.07) / 0.93;
      const my = Math.abs(this.mouseNdcY) < 0.07 ? 0 : (this.mouseNdcY - Math.sign(this.mouseNdcY) * 0.07) / 0.93;
      steerX = THREE.MathUtils.clamp(mx * 1.15, -1, 1);
      steerY = THREE.MathUtils.clamp(-my * 1.15, -1, 1);
    }

    if (this.invertPitch) steerY = -steerY;

    const wantBurner =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touchInput.boost;
    const wantBrake =
      this.keys.has('Space') ||
      this.touchInput.brake;

    const groundH = getTerrainHeight(this.pos.x, this.pos.z);
    const agl = this.pos.y - groundH;
    if (!this.hasEnteredCanyon && (agl < 95 || this.pos.y < 120)) {
      this.hasEnteredCanyon = true;
      this.wasSupersonic = false;
      this.showCallout('SECTOR 01 // RED MESA GORGE', '#ffae52');
    }
    const isOrbitalDive = !this.hasEnteredCanyon;

    if (wantBurner && this.burnerFuel > 0.04) {
      this.afterburner = THREE.MathUtils.lerp(this.afterburner, 1.0, Math.min(1, dt * 8.0));
      this.burnerFuel = Math.max(0, this.burnerFuel - dt * (isOrbitalDive ? 0.22 : 0.34));
    } else {
      this.afterburner = THREE.MathUtils.lerp(this.afterburner, 0.0, Math.min(1, dt * 5.0));
      this.burnerFuel = Math.min(1.0, this.burnerFuel + dt * 0.075);
    }
    this.airbrake = THREE.MathUtils.lerp(this.airbrake, wantBrake ? 1.0 : 0.0, Math.min(1, dt * 9.0));

    const baseCruise = 195 + this.currentSectorIndex * 18 + Math.min(35, (this.multiplier - 1) * 5);
    const diveSpeed = THREE.MathUtils.lerp(310, 820, THREE.MathUtils.smoothstep(this.pos.y, 180, 1850))
      + this.afterburner * 95
      - this.airbrake * 125;
    const targetSpeed = isOrbitalDive
      ? Math.max(190, diveSpeed)
      : Math.max(125, baseCruise + this.afterburner * 195 - this.airbrake * 75 - Math.max(0, Math.sin(this.pitch)) * 40);

    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * (isOrbitalDive ? 3.5 : 3.2)));
    this.mach = this.speed / 332.0;
    if (this.mach > this.peakMach && !isOrbitalDive) this.peakMach = this.mach;

    if (this.mach < 0.94) {
      this.wasSupersonic = false;
    } else if (this.mach >= 1.0 && !this.wasSupersonic && !isOrbitalDive) {
      this.wasSupersonic = true;
      this.machPulse = 1.0;
      this.cameraShake = Math.max(this.cameraShake, 0.55);
      this.audio.triggerSonicBoom();
      this.showCallout('MACH 1.0 // SONIC BOOM', '#d4f4ff');
      this.score += 500 * this.multiplier;
    }

    const targetRoll = -steerX * 1.08;
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 7.8));

    const canyonNow = getCanyonCenter(this.pos.z - 120);
    const canyonHeading = Math.atan2(canyonNow.dxdz, 1.0);
    const yawRate = steerX * -1.35 + -this.roll * 0.35;
    this.yaw += yawRate * dt;
    const maxYawOffset = 0.88;
    const relYaw = THREE.MathUtils.clamp(this.yaw - canyonHeading, -maxYawOffset, maxYawOffset);
    this.yaw = canyonHeading + relYaw;
    if (Math.abs(steerX) < 0.08) {
      this.yaw = THREE.MathUtils.lerp(this.yaw, canyonHeading, Math.min(1, dt * (isOrbitalDive ? 2.4 : 0.55)));
    }
    if (isOrbitalDive) {
      const cDrop = getCanyonCenter(this.pos.z - 220);
      this.pos.x = THREE.MathUtils.lerp(this.pos.x, cDrop.x, Math.min(1, dt * 1.4));
    }

    if (isOrbitalDive) {
      const flareT = 1.0 - THREE.MathUtils.smoothstep(agl, 65, 440);
      const divePitch = THREE.MathUtils.lerp(-0.92, -0.05, flareT) + steerY * 0.28 + this.airbrake * 0.24;
      this.pitch = THREE.MathUtils.lerp(this.pitch, divePitch, Math.min(1, dt * 5.6));
    } else {
      const targetPitch = THREE.MathUtils.clamp(steerY * 0.54 + this.airbrake * 0.16, -0.58, 0.58);
      this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, dt * 5.8));
    }

    if (!isOrbitalDive && this.pos.y > 460 && this.pitch > 0) {
      this.pitch = THREE.MathUtils.lerp(this.pitch, -0.08, Math.min(1, dt * 2.5));
    }

    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this._quat.setFromEuler(this._euler);
    this._forward.set(0, 0, -1).applyQuaternion(this._quat);
    this._right.set(1, 0, 0).applyQuaternion(this._quat);

    this.vel.copy(this._forward).multiplyScalar(this.speed);

    if (!isOrbitalDive && agl < 14.0 && agl > 2.2 && this.vel.y < 14.0) {
      const cushion = (1.0 - agl / 14.0) * 32.0;
      this.vel.y += cushion * dt * 5.0;
    }

    this.pos.addScaledVector(this.vel, dt);
    this.gLoad = 1.0 + Math.abs(this.roll) * 2.4 + Math.abs(steerY) * 1.4;

    this.plasmaIntensity = THREE.MathUtils.smoothstep(this.pos.y, 1280, 1650);

    const inUpperCloud = this.pos.y > 470 && this.pos.y < 940;
    if (inUpperCloud) {
      this.moisture = Math.min(1.0, this.moisture + dt * 2.4);
      this.cloudFlash = Math.min(0.85, this.cloudFlash + dt * 1.6);
      if (!this.hadCloudDeckBurst) {
        this.hadCloudDeckBurst = true;
        this.showCallout('CLOUD DECK PENETRATION', '#fff0d4');
      }
    }

    const newGroundH = getTerrainHeight(this.pos.x, this.pos.z);
    const newAgl = this.pos.y - newGroundH;

    const leftWallH = getTerrainHeight(this.pos.x - this._right.x * 18, this.pos.z - this._right.z * 18);
    const rightWallH = getTerrainHeight(this.pos.x + this._right.x * 18, this.pos.z + this._right.z * 18);
    const leftWallDist = leftWallH > this.pos.y - 4 ? 12.0 : Math.max(8, this.pos.y - leftWallH);
    const rightWallDist = rightWallH > this.pos.y - 4 ? 12.0 : Math.max(8, this.pos.y - rightWallH);
    const minClearance = Math.min(newAgl, leftWallDist, rightWallDist);
    const wallProximity = THREE.MathUtils.clamp(1.0 - minClearance / 32.0, 0, 1);

    if (!isOrbitalDive && minClearance < 18.0 && newAgl > 1.8) {
      if (newAgl < this.lowestSkimAGL) this.lowestSkimAGL = newAgl;
      this.skimGlow = THREE.MathUtils.lerp(this.skimGlow, 1.0, Math.min(1, dt * 7.0));
      this.burnerFuel = Math.min(1.0, this.burnerFuel + dt * 0.36);

      this.multiplierCharge += dt * 0.62;
      if (this.multiplierCharge >= 1.0 && this.multiplier < 8) {
        this.multiplierCharge -= 1.0;
        this.multiplier = Math.min(8, this.multiplier + 1);
        if (this.multiplier > this.bestMultiplier) this.bestMultiplier = this.multiplier;
        this.showCallout(`GROUND EFFECT ${this.multiplier}×`, '#ffbc42');
      }
      this.score += (210 + this.mach * 140) * this.multiplier * dt;
    } else {
      this.skimGlow = THREE.MathUtils.lerp(this.skimGlow, 0.0, Math.min(1, dt * 4.0));
      if (!isOrbitalDive) {
        this.multiplierCharge -= dt * 0.22;
        if (this.multiplierCharge < 0) {
          if (this.multiplier > 1) {
            this.multiplier -= 1;
            this.multiplierCharge = 0.72;
          } else {
            this.multiplierCharge = 0;
          }
        }
        this.score += 45 * this.multiplier * dt;
      }
    }

    const riverDensity = getCloudRiverFactor(this.pos.x, this.pos.y, this.pos.z);
    if (riverDensity > 0.34) {
      this.moisture = Math.min(1.0, this.moisture + dt * 1.9);
      this.burnerFuel = Math.min(1.0, this.burnerFuel + dt * 0.25);
      if (this.slipstreamCooldown <= 0 && !isOrbitalDive) {
        this.slipstreamCooldown = 2.6;
        this.speed = Math.min(440, this.speed + 68);
        this.cloudFlash = Math.max(this.cloudFlash, 0.42);
        this.score += 250 * this.multiplier;
        this.audio.triggerSlipstream();
        this.showCallout('THERMAL SLIPSTREAM BOOST', '#7ce8ff');
      }
    }

    for (let i = 0; i < this.terrain.beacons.length; i++) {
      const b = this.terrain.beacons[i];
      if (b.cleared) continue;
      if (this.pos.z <= b.z + 18 && this.pos.z >= b.z - 55) {
        const dxGate = Math.abs(this.pos.x - b.x);
        const dyGate = this.pos.y - b.floorY;
        if (dxGate <= b.gateHalf + 14 && dyGate <= 135) {
          this.terrain.markBeaconCleared(b);
          this.gatesCleared += 1;
          this.multiplierCharge = Math.min(0.95, this.multiplierCharge + 0.55);
          this.burnerFuel = Math.min(1.0, this.burnerFuel + 0.32);
          const pts = 1000 * this.multiplier;
          this.score += pts;
          this.audio.triggerGateChime(this.multiplier);
          this.showCallout(`BEACON GATE +${pts.toLocaleString()}`, '#ffd166');
        }
      }
    }

    const nextSectorIdx = getCanyonCenter(this.pos.z).sectorIndex;
    if (nextSectorIdx !== this.currentSectorIndex && !isOrbitalDive) {
      this.currentSectorIndex = nextSectorIdx;
      const sec = SECTORS[nextSectorIdx];
      this.showCallout(`${sec.code} // ${sec.name}`, sec.accent);
      this.audio.triggerGateChime(this.multiplier + 2);
    }

    if (newAgl < 2.4) {
      getTerrainNormal(this.pos.x, this.pos.z, this._normalTmp);
      this.pos.y = newGroundH + 7.5;
      const cCenter = getCanyonCenter(this.pos.z).x;
      this.pos.x += Math.sign(cCenter - this.pos.x) * 8.0;
      this.pitch = Math.max(0.14, this.pitch + 0.25);
      this.speed = Math.max(145, this.speed * 0.72);

      if (this.invulnTimer <= 0) {
        this.hull -= 1;
        this.invulnTimer = 1.35;
        this.damageFlash = 1.0;
        this.cameraShake = 0.95;
        this.multiplier = Math.max(1, Math.floor(this.multiplier * 0.5));
        this.multiplierCharge = 0;
        this.audio.triggerScrape(this.hull <= 0);
        if (this.hull <= 0) {
          this._finishRun(true);
          return;
        }
        this.showCallout(`TERRAIN GRAZE · HULL ${this.hull}/3`, '#ff5247');
      }
    }

    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.craft.root.position.copy(this.pos);
    this.craft.root.quaternion.setFromEuler(this._euler);

    this.audio.update({
      active: true,
      mach: this.mach,
      afterburner: this.afterburner,
      plasmaIntensity: this.plasmaIntensity,
      cloudDensity: inUpperCloud ? 0.95 : riverDensity,
      wallProximity,
      multiplier: this.multiplier,
      isCockpit: this.isCockpit,
    });
  }

  _updateCamera(dt) {
    this.craft.root.updateMatrixWorld(true);
    this._forward.set(0, 0, -1).applyQuaternion(this.craft.root.quaternion);
    this._right.set(1, 0, 0).applyQuaternion(this.craft.root.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(this.craft.root.quaternion);

    if (this.mode === 'attract') {
      const view = TOUR_VIEWS[this.tourViewIdx];
      const desiredNear = view.orbital ? 2.2 : 0.8;
      if (Math.abs(this.camera.near - desiredNear) > 0.05) this.camera.near = desiredNear;

      this._computeTourCameraGoal(view, this._camTargetPos, this._camLookAt);
      this.camera.position.lerp(this._camTargetPos, Math.min(1, dt * 8.0));

      // Subtle dynamic horizon roll during Top-Gun canyon banks
      const bankTilt = view.id === 'canyon-bank' ? 0.14 : view.id === 'burner-macro' ? 0.08 : 0.06;
      this._up.lerp(this._worldUp, 1.0 - bankTilt).normalize();
      this.camera.up.copy(this._up);
      this.camera.lookAt(this._camLookAt);

      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, view.fov, Math.min(1, dt * 5.0));
      this.camera.updateProjectionMatrix();

      this.dofCurrent = THREE.MathUtils.lerp(this.dofCurrent, view.dof, Math.min(1, dt * 4.5));
      this.dofMaxBlurCurrent = THREE.MathUtils.lerp(this.dofMaxBlurCurrent, view.maxBlur, Math.min(1, dt * 4.5));
      return;
    }

    // Active Playing / Summary Cameras (razor-sharp zero DoF!)
    this.dofCurrent = THREE.MathUtils.lerp(this.dofCurrent, 0.0, Math.min(1, dt * 8.0));

    const shakeMag =
      this.cameraShake * 0.72 +
      this.plasmaIntensity * 0.12 +
      this.afterburner * 0.06;
    const shakeX = Math.sin(this.time * 47.0) * shakeMag;
    const shakeY = Math.cos(this.time * 53.0) * shakeMag;

    if (this.isCockpit) {
      if (this.camera.near !== 0.25) this.camera.near = 0.25;
      this._camTargetPos
        .copy(this.pos)
        .addScaledVector(this._up, 1.15 + shakeY * 0.05)
        .addScaledVector(this._forward, 2.45)
        .addScaledVector(this._right, shakeX * 0.05);
      this.camera.position.copy(this._camTargetPos);

      this._camLookAt
        .copy(this.camera.position)
        .addScaledVector(this._forward, 120)
        .addScaledVector(this._up, -2.0);
      this.camera.up.copy(this._up);
      this.camera.lookAt(this._camLookAt);
    } else {
      const altT = THREE.MathUtils.clamp((this.pos.y - 160) / 1600, 0, 1);
      const desiredNear = THREE.MathUtils.lerp(0.9, 2.4, altT);
      if (Math.abs(this.camera.near - desiredNear) > 0.05) this.camera.near = desiredNear;

      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const pullScale = aspect < 0.75 ? 1.38 : 1.0;
      const pullBack = (15.2 + this.afterburner * 2.2) * pullScale;
      const liftUp = 3.1 * pullScale;

      this._camTargetPos
        .copy(this.pos)
        .addScaledVector(this._forward, -pullBack)
        .addScaledVector(this._up, liftUp)
        .addScaledVector(this._right, shakeX * 0.45);
      this._camTargetPos.y += shakeY * 0.35;

      const camGround = getTerrainHeight(this._camTargetPos.x, this._camTargetPos.z) + 3.2;
      if (this._camTargetPos.y < camGround) this._camTargetPos.y = camGround;

      this.camera.position.lerp(this._camTargetPos, Math.min(1, dt * 11.5));

      this._camLookAt
        .copy(this.pos)
        .addScaledVector(this._forward, 50)
        .addScaledVector(this._up, 1.8);

      this._up.lerp(this._worldUp, 0.78).normalize();
      this.camera.up.copy(this._up);
      this.camera.lookAt(this._camLookAt);
    }

    const targetFov = (this.isCockpit ? 78 : 64) + Math.min(18, Math.max(0, this.mach - 0.58) * 14 + this.afterburner * 8);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6.0));
    this.camera.updateProjectionMatrix();
  }

  _updateHUD(dt) {
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) {
        this.dom.callout.classList.remove('visible');
      }
    }

    if (this.hudHidden || this.mode !== 'playing') return;

    const agl = Math.max(0, this.pos.y - getTerrainHeight(this.pos.x, this.pos.z));
    const displayAlt = getDisplayAltitude(this.pos.y);
    const sec = SECTORS[this.currentSectorIndex];

    this.dom.valTimer.textContent = this.runTimeLeft.toFixed(1) + 's';
    this.dom.valTimer.classList.toggle('urgent', this.runTimeLeft < 10.0);
    this.dom.valScore.textContent = Math.floor(this.score).toLocaleString();
    this.dom.valMult.textContent = `${this.multiplier}×`;
    this.dom.multPill.classList.toggle('skimming', this.skimGlow > 0.25);

    this.dom.valSectorCode.textContent = sec.code;
    this.dom.valSectorName.textContent = sec.name;

    this.dom.valMach.textContent = `M ${this.mach.toFixed(2)}`;
    this.dom.valMach.classList.toggle('supersonic', this.mach >= 1.0);
    this.dom.valSpeed.textContent = `${Math.round(this.speed * 3.6)} KM/H`;

    this.dom.valAlt.textContent =
      displayAlt >= 1000 ? `${(displayAlt / 1000).toFixed(2)} KM` : `${Math.round(displayAlt)} M`;
    this.dom.valAgl.textContent = `AGL ${agl < 999 ? agl.toFixed(0) : '999+'} M`;
    this.dom.aglBox.classList.toggle('low-skim', agl < 18 && this.pos.y < 420);

    this.dom.burnerFill.style.width = `${Math.round(this.burnerFuel * 100)}%`;
    this.dom.burnerFill.classList.toggle('burning', this.afterburner > 0.25);

    for (let i = 0; i < this.dom.hullPips.length; i++) {
      this.dom.hullPips[i].classList.toggle('lost', i >= this.hull);
    }

    const rollDeg = THREE.MathUtils.radToDeg(-this.roll);
    const pitchPx = THREE.MathUtils.clamp(this.pitch * 68, -42, 42);
    this.dom.horizonLine.style.transform = `translate(-50%, calc(-50% + ${pitchPx.toFixed(1)}px)) rotate(${rollDeg.toFixed(1)}deg)`;
  }

  _updatePostFX(dt) {
    this.cloudFlash = Math.max(0, this.cloudFlash - dt * 1.45);
    this.moisture = Math.max(0, this.moisture - dt * 0.42);
    this.machPulse = Math.max(0, this.machPulse - dt * 1.85);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.6);

    this._sunWorldPos.copy(this.camera.position).addScaledVector(this.sunDir, 12000);
    this._sunProj.copy(this._sunWorldPos).project(this.camera);
    const inFront = this._sunProj.z < 1.0;
    this.fxPass.uniforms.uSunScreenPos.value.set(
      this._sunProj.x * 0.5 + 0.5,
      this._sunProj.y * 0.5 + 0.5
    );

    this._forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const sunAlign = Math.max(0, this._forward.dot(this.sunDir));
    this.fxPass.uniforms.uSunVisible.value = inFront ? THREE.MathUtils.smoothstep(sunAlign, 0.12, 0.70) : 0.0;

    // Lock Bokeh DoF focal plane directly onto our hypersonic delta craft!
    const focusDist = this.camera.position.distanceTo(this.pos);
    this.dofPass.uniforms.uFocusDist.value = Math.max(4.0, focusDist);
    this.dofPass.uniforms.uDofStrength.value = this.dofCurrent;
    this.dofPass.uniforms.uMaxBlurPx.value = this.dofMaxBlurCurrent;

    const altitudeNorm = THREE.MathUtils.clamp((this.pos.y - 120) / 1950, 0, 1);
    // Keep attract/Auto tour canyon walls razor-sharp (zero heavy radial smear!); reserve speed blur for active Mach flight!
    const speedBlur = this.mode === 'playing'
      ? THREE.MathUtils.clamp((this.mach - 0.78) * 0.95 + this.afterburner * 0.45, 0, 0.85)
      : 0.0;

    this.fxPass.dt = dt;
    this.fxPass.uniforms.uAltitude.value = altitudeNorm;
    this.fxPass.uniforms.uSpeedBlur.value = speedBlur;
    this.fxPass.uniforms.uMachPulse.value = this.machPulse;
    this.fxPass.uniforms.uCloudFlash.value = this.cloudFlash;
    this.fxPass.uniforms.uMoisture.value = this.moisture;
    this.fxPass.uniforms.uCockpit.value = this.isCockpit ? 1.0 : 0.0;
    this.fxPass.uniforms.uPlasmaGlow.value = this.plasmaIntensity;
    this.fxPass.uniforms.uSkimGlow.value = this.skimGlow;
    this.fxPass.uniforms.uDamageFlash.value = this.damageFlash;
    this.fxPass.uniforms.uTime.value = this.time;
  }

  _checkAdaptivePerformance(dt) {
    if (this._perfDropped || dt > 0.2) return;
    this._fpsAccum += dt;
    this._fpsFrames += 1;
    if (this._fpsAccum >= 2.8) {
      const avgFps = this._fpsFrames / this._fpsAccum;
      if (avgFps < 38 && this.targetDpr > 1.25) {
        this.targetDpr = 1.25;
        this._perfDropped = true;
        this.cloudPass.scale = 0.45;
        this._onResize();
      }
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastFrameTime) * 0.001));
    this._lastFrameTime = now;
    this.time += dt;

    if (this.mode === 'attract') {
      this._updateAttract(dt);
      this.audio.update({
        active: false,
        mach: this.mach,
        afterburner: this.afterburner,
        plasmaIntensity: this.plasmaIntensity,
        cloudDensity: this.pos.y > 470 && this.pos.y < 940 ? 0.6 : 0,
        wallProximity: 0.25,
        multiplier: 1,
        isCockpit: false,
      });
    } else if (this.mode === 'playing') {
      this._updatePlaying(dt);
    } else {
      this.pos.z -= 45 * dt;
      this.craft.root.position.copy(this.pos);
    }

    this._updateCamera(dt);

    const altitudeNorm = THREE.MathUtils.clamp((this.pos.y - 120) / 1950, 0, 1);
    const sector3Blend = getCanyonCenter(this.pos.z).s3;

    const p = this.currentPreset;
    this.sunLight.intensity = THREE.MathUtils.lerp(p.sunLightIntensity, 3.25, altitudeNorm);
    this.hemiLight.intensity = THREE.MathUtils.lerp(p.hemiIntensity, 0.38, altitudeNorm);

    this.sky.update(this.camera.position, altitudeNorm, this.time, this.sunDir);
    this.terrain.update(this.camera.position, altitudeNorm, this.time, this.sunDir);
    this.cloudPass.setParams(altitudeNorm, this.time, sector3Blend, this.sunDir);

    const kbPitch =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const pitchInput = kbPitch !== 0 ? kbPitch : (this.touchInput.active ? this.touchInput.y : this.airbrake * 0.5);
    const rollInput = THREE.MathUtils.clamp(-this.roll, -1, 1);

    this.craft.update(
      dt,
      this.time,
      {
        mach: this.mach,
        afterburner: this.afterburner,
        plasmaIntensity: this.plasmaIntensity,
        pitchInput,
        rollInput,
        gLoad: this.gLoad,
        humidity: Math.max(this.moisture, sector3Blend * 0.55),
        isCockpit: this.isCockpit,
        isPlaying: this.mode === 'playing',
        speed: this.speed,
      },
      this.sunDir
    );

    this._updatePostFX(dt);
    this._updateHUD(dt);

    this.composer.render();

    // Real-time Lit <-> Wireframe Inspect Sweep (zero overhead when inactive!)
    this.wireSweep.update(dt, this.time);
    if (this.wireSweep.active) {
      this.wireSweep.render();
      this.renderer.getDrawingBufferSize(this._drawSize);
      this.terrain.renderClipmapWireframe(this.renderer, this.camera, this.wireSweep.progress, this._drawSize);
    }

    this._checkAdaptivePerformance(dt);
  }
}

const bootThermosphere = () => {
  if (!window.__THERMOSPHERE__) {
    window.__THERMOSPHERE__ = new ThermosphereGame();
  }
};

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootThermosphere);
} else {
  bootThermosphere();
}
