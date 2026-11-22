import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ============================================================================
// 1. CLAUDE DEBUSSY — CLAIR DE LUNE (L. 75, III — D♭ MAJOR, 9/8)
// ============================================================================
const CLAIR_DE_LUNE_SCORE = [
  { label: 'Measure 1 — Andante très expressif (D♭ major)', notes: [{ n: 'Db3', v: 0.34, d: 3.6, delay: 0 }, { n: 'Ab3', v: 0.36, d: 3.6, delay: 28 }, { n: 'F4', v: 0.40, d: 3.6, delay: 55 }, { n: 'F5', v: 0.54, d: 2.5, delay: 190 }, { n: 'Ab5', v: 0.60, d: 2.5, delay: 205 }], wait: 1.6 },
  { label: 'Measure 1 — D♭5 · F5', notes: [{ n: 'Db5', v: 0.48, d: 2.6, delay: 0 }, { n: 'F5', v: 0.52, d: 2.6, delay: 14 }], wait: 1.5 },

  { label: 'Measure 2 — G♭maj7', notes: [{ n: 'Gb2', v: 0.36, d: 3.2, delay: 0 }, { n: 'Db3', v: 0.36, d: 3.2, delay: 25 }, { n: 'Bb3', v: 0.40, d: 3.2, delay: 50 }, { n: 'Eb5', v: 0.52, d: 0.9, delay: 75 }, { n: 'Gb5', v: 0.56, d: 0.9, delay: 88 }], wait: 0.64 },
  { label: 'Measure 2 — F5 · A♭5', notes: [{ n: 'F5', v: 0.54, d: 0.9, delay: 0 }, { n: 'Ab5', v: 0.58, d: 0.9, delay: 12 }], wait: 0.64 },
  { label: 'Measure 2 — D♭5 · F5', notes: [{ n: 'Db5', v: 0.46, d: 2.8, delay: 0 }, { n: 'F5', v: 0.50, d: 2.8, delay: 14 }], wait: 1.65 },

  { label: 'Measure 3 — A♭7 / F', notes: [{ n: 'F2', v: 0.35, d: 3.0, delay: 0 }, { n: 'C3', v: 0.37, d: 3.0, delay: 25 }, { n: 'Ab3', v: 0.40, d: 3.0, delay: 45 }, { n: 'C5', v: 0.50, d: 0.9, delay: 70 }, { n: 'Eb5', v: 0.54, d: 0.9, delay: 82 }], wait: 0.64 },
  { label: 'Measure 3 — D♭5 · F5', notes: [{ n: 'Db5', v: 0.52, d: 0.9, delay: 0 }, { n: 'F5', v: 0.56, d: 0.9, delay: 12 }], wait: 0.64 },
  { label: 'Measure 3 — C5 · E♭5', notes: [{ n: 'C5', v: 0.46, d: 2.6, delay: 0 }, { n: 'Eb5', v: 0.50, d: 2.6, delay: 12 }, { n: 'Gb4', v: 0.40, d: 2.4, delay: 30 }], wait: 1.55 },

  { label: 'Measure 4 — E♭m9', notes: [{ n: 'Eb2', v: 0.36, d: 3.2, delay: 0 }, { n: 'Bb2', v: 0.38, d: 3.2, delay: 25 }, { n: 'Gb3', v: 0.40, d: 3.2, delay: 50 }, { n: 'Bb4', v: 0.50, d: 0.9, delay: 75 }, { n: 'Db5', v: 0.54, d: 0.9, delay: 88 }], wait: 0.64 },
  { label: 'Measure 4 — C5 · E♭5', notes: [{ n: 'C5', v: 0.51, d: 0.9, delay: 0 }, { n: 'Eb5', v: 0.55, d: 0.9, delay: 12 }], wait: 0.64 },
  { label: 'Measure 4 — A♭13', notes: [{ n: 'Ab2', v: 0.38, d: 2.6, delay: 0 }, { n: 'Gb3', v: 0.40, d: 2.6, delay: 25 }, { n: 'Bb4', v: 0.46, d: 2.4, delay: 50 }, { n: 'Db5', v: 0.50, d: 2.4, delay: 62 }], wait: 1.48 },

  { label: 'Measure 5 — D♭maj9', notes: [{ n: 'Db2', v: 0.38, d: 3.5, delay: 0 }, { n: 'Ab2', v: 0.40, d: 3.5, delay: 30 }, { n: 'F3', v: 0.42, d: 3.5, delay: 60 }, { n: 'F4', v: 0.48, d: 1.2, delay: 90 }, { n: 'Ab4', v: 0.54, d: 1.2, delay: 105 }], wait: 0.72 },
  { label: 'Measure 5 — G♭4 · B♭4', notes: [{ n: 'Gb4', v: 0.50, d: 0.9, delay: 0 }, { n: 'Bb4', v: 0.54, d: 0.9, delay: 14 }], wait: 0.58 },
  { label: 'Measure 5 — F4 · A♭4', notes: [{ n: 'F4', v: 0.46, d: 2.4, delay: 0 }, { n: 'Ab4', v: 0.50, d: 2.4, delay: 14 }], wait: 1.35 },

  { label: 'Measure 6 — G♭maj7', notes: [{ n: 'Gb2', v: 0.36, d: 3.0, delay: 0 }, { n: 'Db3', v: 0.38, d: 3.0, delay: 28 }, { n: 'Eb4', v: 0.48, d: 0.9, delay: 55 }, { n: 'Gb4', v: 0.52, d: 0.9, delay: 68 }], wait: 0.62 },
  { label: 'Measure 6 — F4 · A♭4', notes: [{ n: 'F4', v: 0.50, d: 0.9, delay: 0 }, { n: 'Ab4', v: 0.53, d: 0.9, delay: 12 }], wait: 0.62 },
  { label: 'Measure 6 — A♭7sus', notes: [{ n: 'Ab2', v: 0.38, d: 2.8, delay: 0 }, { n: 'Eb3', v: 0.40, d: 2.8, delay: 25 }, { n: 'Eb4', v: 0.44, d: 2.5, delay: 50 }, { n: 'Gb4', v: 0.48, d: 2.5, delay: 65 }], wait: 1.55 },

  { label: 'Measure 7 — E♭m7 / A♭', notes: [{ n: 'Ab2', v: 0.35, d: 3.2, delay: 0 }, { n: 'Gb3', v: 0.38, d: 3.2, delay: 25 }, { n: 'Db4', v: 0.46, d: 1.0, delay: 55 }, { n: 'F4', v: 0.50, d: 1.0, delay: 68 }], wait: 0.65 },
  { label: 'Measure 7 — E♭4 · G♭4', notes: [{ n: 'Eb4', v: 0.48, d: 0.9, delay: 0 }, { n: 'Gb4', v: 0.52, d: 0.9, delay: 12 }], wait: 0.62 },
  { label: 'Measure 8 — B♭m7', notes: [{ n: 'Bb2', v: 0.40, d: 3.2, delay: 0 }, { n: 'F3', v: 0.42, d: 3.2, delay: 30 }, { n: 'Db4', v: 0.50, d: 2.8, delay: 60 }, { n: 'F4', v: 0.54, d: 2.8, delay: 75 }], wait: 1.65 },

  { label: 'Measure 9 — Tempo rubato (D♭ major)', notes: [{ n: 'Db2', v: 0.44, d: 4.0, delay: 0 }, { n: 'Ab2', v: 0.46, d: 4.0, delay: 35 }, { n: 'Db3', v: 0.48, d: 3.8, delay: 70 }, { n: 'F3', v: 0.50, d: 3.8, delay: 105 }, { n: 'Ab4', v: 0.56, d: 3.2, delay: 145 }, { n: 'F5', v: 0.64, d: 3.2, delay: 185 }, { n: 'Ab5', v: 0.68, d: 3.2, delay: 215 }], wait: 1.75 },
  { label: 'Measure 10 — G♭6 / D♭', notes: [{ n: 'Db2', v: 0.40, d: 3.5, delay: 0 }, { n: 'Bb2', v: 0.44, d: 3.5, delay: 35 }, { n: 'Gb3', v: 0.48, d: 3.5, delay: 70 }, { n: 'Eb4', v: 0.52, d: 3.0, delay: 105 }, { n: 'Db5', v: 0.62, d: 3.0, delay: 145 }, { n: 'F5', v: 0.66, d: 3.0, delay: 175 }], wait: 1.55 },

  { label: 'Un poco mosso — D♭ major arpeggio', notes: [{ n: 'Db2', v: 0.46, d: 3.8, delay: 0 }, { n: 'Ab2', v: 0.40, d: 2.2, delay: 140 }, { n: 'Db3', v: 0.42, d: 2.2, delay: 280 }, { n: 'F3', v: 0.44, d: 2.2, delay: 420 }, { n: 'Ab3', v: 0.46, d: 2.2, delay: 560 }, { n: 'F4', v: 0.62, d: 2.6, delay: 280 }, { n: 'Ab4', v: 0.58, d: 1.8, delay: 700 }], wait: 1.15 },
  { label: 'Un poco mosso — G♭ / D♭', notes: [{ n: 'Db2', v: 0.44, d: 3.8, delay: 0 }, { n: 'Bb2', v: 0.40, d: 2.2, delay: 140 }, { n: 'Db3', v: 0.42, d: 2.2, delay: 280 }, { n: 'Gb3', v: 0.44, d: 2.2, delay: 420 }, { n: 'Bb3', v: 0.46, d: 2.2, delay: 560 }, { n: 'Bb4', v: 0.64, d: 2.0, delay: 140 }, { n: 'Ab4', v: 0.58, d: 1.8, delay: 560 }], wait: 1.15 },
  { label: 'Un poco mosso — E♭m9', notes: [{ n: 'Eb2', v: 0.46, d: 3.8, delay: 0 }, { n: 'Bb2', v: 0.40, d: 2.2, delay: 140 }, { n: 'Gb3', v: 0.42, d: 2.2, delay: 280 }, { n: 'Bb3', v: 0.44, d: 2.2, delay: 420 }, { n: 'Db5', v: 0.66, d: 2.2, delay: 140 }, { n: 'Bb4', v: 0.60, d: 1.8, delay: 560 }], wait: 1.15 },
  { label: 'Un poco mosso — A♭9', notes: [{ n: 'Ab2', v: 0.46, d: 4.0, delay: 0 }, { n: 'Eb3', v: 0.40, d: 2.4, delay: 140 }, { n: 'Gb3', v: 0.42, d: 2.4, delay: 280 }, { n: 'C4', v: 0.44, d: 2.4, delay: 420 }, { n: 'Gb4', v: 0.62, d: 2.2, delay: 140 }, { n: 'F4', v: 0.56, d: 2.2, delay: 560 }, { n: 'Eb4', v: 0.52, d: 2.4, delay: 840 }], wait: 1.45 }
];

const NOTE_OFFSETS = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4,
  F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11
};

function noteToMidi(noteStr) {
  const match = noteStr.match(/^([A-G][b#]?)(\d)$/);
  if (!match) return 60;
  const [, pitch, oct] = match;
  return (parseInt(oct, 10) + 1) * 12 + NOTE_OFFSETS[pitch];
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ============================================================================
// 2. DARK FELT GRAND PIANO ENGINE
// ============================================================================
class DarkFeltPianoEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryGain = null;
    this.reverbGain = null;
    this.pianoWave = null;
    this.hammerNoiseBuffer = null;

    this.feltDarkness = 0.76;
    this.reverbAmount = 0.70;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.85;

    this.soundboardWarmth = this.ctx.createBiquadFilter();
    this.soundboardWarmth.type = 'peaking';
    this.soundboardWarmth.frequency.value = 200;
    this.soundboardWarmth.Q.value = 0.85;
    this.soundboardWarmth.gain.value = 3.8;

    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = 0.68;

    this.reverbGain = this.ctx.createGain();
    this.reverbGain.gain.value = this.reverbAmount * 0.75;

    this.convolver = this.createDarkHallReverb(4.0, 2.4);
    const reverbDamping = this.ctx.createBiquadFilter();
    reverbDamping.type = 'lowpass';
    reverbDamping.frequency.value = 1250;

    this.soundboardWarmth.connect(this.dryGain);
    this.soundboardWarmth.connect(reverbDamping);
    reverbDamping.connect(this.convolver);
    this.convolver.connect(this.reverbGain);

    this.dryGain.connect(this.masterGain);
    this.reverbGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Acoustic grand piano string overtone series (1/7th hammer strike point)
    const real = new Float32Array([0, 0.0, 0.11, 0.04, 0.018, 0.008, 0.004, 0.0, 0.001]);
    const imag = new Float32Array([0, 1.0, 0.42, 0.18, 0.08, 0.035, 0.012, 0.0, 0.004]);
    this.pianoWave = this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });

    // Soft felt hammer thud transient
    const bufLen = Math.floor(this.ctx.sampleRate * 0.026);
    this.hammerNoiseBuffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = this.hammerNoiseBuffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.sin((i / bufLen) * Math.PI) * Math.pow(1 - i / bufLen, 2.0);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }

  createDarkHallReverb(duration, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lp = lp * 0.8 + white * 0.2;
        d[i] = lp * Math.pow(1 - i / len, decay);
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  setFeltDarkness(val01) {
    this.feltDarkness = THREE.MathUtils.clamp(val01, 0.05, 0.95);
  }

  setReverbAmount(val01) {
    this.reverbAmount = THREE.MathUtils.clamp(val01, 0.05, 0.95);
    if (this.reverbGain && this.ctx) {
      this.reverbGain.gain.setTargetAtTime(this.reverbAmount * 0.85, this.ctx.currentTime, 0.05);
    }
  }

  playNote(midi, velocity = 0.55, durationSec = 2.8) {
    this.init();
    const now = this.ctx.currentTime;
    const freq = midiToFreq(midi);

    const registerScale = THREE.MathUtils.clamp(1.65 - (midi - 36) / 52, 0.55, 1.8);
    const totalDecay = Math.max(1.9, durationSec * 1.5 * registerScale);

    const voiceGain = this.ctx.createGain();
    const peakGain = 0.18 * Math.pow(velocity, 1.15);
    const sustainLevel = peakGain * 0.33;

    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(peakGain, now + 0.007);
    voiceGain.gain.exponentialRampToValueAtTime(sustainLevel, now + 0.38);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDecay);

    const brightnessFactor = 1.0 - this.feltDarkness * 0.78;
    const strikeCutoff = Math.min(4400, freq * (2.4 + brightnessFactor * 6.0) * (0.65 + velocity * 0.7));
    const sustainCutoff = Math.max(170, freq * (1.2 + brightnessFactor * 1.6));

    const stringFilter = this.ctx.createBiquadFilter();
    stringFilter.type = 'lowpass';
    stringFilter.Q.value = 0.65;
    stringFilter.frequency.setValueAtTime(strikeCutoff, now);
    stringFilter.frequency.exponentialRampToValueAtTime(sustainCutoff, now + 0.68);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.setPeriodicWave(this.pianoWave);
    osc2.setPeriodicWave(this.pianoWave);

    osc1.frequency.setValueAtTime(freq * 0.9994, now);
    osc2.frequency.setValueAtTime(freq * 1.0006, now);

    const bodyOsc = this.ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(freq, now);
    const bodyGain = this.ctx.createGain();
    bodyGain.gain.value = 0.58;

    osc1.connect(stringFilter);
    osc2.connect(stringFilter);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(stringFilter);

    const hammerSrc = this.ctx.createBufferSource();
    hammerSrc.buffer = this.hammerNoiseBuffer;
    const hammerFilter = this.ctx.createBiquadFilter();
    hammerFilter.type = 'bandpass';
    hammerFilter.frequency.value = Math.min(380, Math.max(105, freq * 0.6));
    hammerFilter.Q.value = 1.1;
    const hammerGain = this.ctx.createGain();
    hammerGain.gain.setValueAtTime(peakGain * (0.42 + this.feltDarkness * 0.38), now);
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

    hammerSrc.connect(hammerFilter);
    hammerFilter.connect(hammerGain);
    hammerGain.connect(this.soundboardWarmth);

    stringFilter.connect(voiceGain);
    voiceGain.connect(this.soundboardWarmth);

    osc1.start(now);
    osc2.start(now);
    bodyOsc.start(now);
    hammerSrc.start(now);

    const stopTime = now + totalDecay + 0.05;
    osc1.stop(stopTime);
    osc2.stop(stopTime);
    bodyOsc.stop(stopTime);
  }
}

const pianoEngine = new DarkFeltPianoEngine();

// ============================================================================
// 3. ARCHITECTURAL 3D DARK GRAND PIANO SCENE
// ============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070709);
scene.fog = new THREE.FogExp2(0x070709, 0.048);

const camera = new THREE.PerspectiveCamera(
  38,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);

const CAMERA_VIEWS = [
  { pos: new THREE.Vector3(-2.1, 3.6, 5.8), look: new THREE.Vector3(0.2, 0.1, -0.9) },
  { pos: new THREE.Vector3(0, 6.2, 1.8), look: new THREE.Vector3(0, 0, -0.4) },
  { pos: new THREE.Vector3(-3.4, 1.25, 3.8), look: new THREE.Vector3(0.9, 0.05, -0.5) }
];
let currentViewIdx = 0;
camera.position.copy(CAMERA_VIEWS[0].pos);
camera.lookAt(CAMERA_VIEWS[0].look);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const cappedDpr = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(cappedDpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Linear-HDR Post-Processing Pipeline (RenderPass -> UnrealBloomPass -> Bokeh/Vignette -> OutputPass)
const composerTarget = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(window.innerWidth * cappedDpr)),
  Math.max(1, Math.floor(window.innerHeight * cappedDpr)),
  {
    type: THREE.HalfFloatType,
    samples: renderer.capabilities.isWebGL2 ? 4 : 0
  }
);
const composer = new EffectComposer(renderer, composerTarget);
composer.setPixelRatio(cappedDpr);
composer.setSize(window.innerWidth, window.innerHeight);

const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
  0.26,
  0.46,
  1.02
);
composer.addPass(bloomPass);

const OpticalBokehVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(window.innerWidth * cappedDpr, window.innerHeight * cappedDpr) },
    uTime: { value: 0 },
    uResonance: { value: 0 },
    uFocusY: { value: 0.46 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uResonance;
    uniform float uFocusY;
    varying vec2 vUv;

    float ign(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec2 delta = vUv - vec2(0.5, uFocusY);
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      vec2 aspectDelta = vec2(delta.x * aspect, delta.y);
      float radial = length(aspectDelta);

      // Gentle optical depth-bokeh softening toward upper soundboard background and foreground corners
      float verticalDepth = abs(vUv.y - uFocusY);
      float coc = clamp((verticalDepth - 0.19) * 1.45 + max(0.0, radial - 0.48) * 0.9, 0.0, 1.0);
      float blurPx = coc * 2.15;

      vec4 center = texture2D(tDiffuse, vUv);
      vec3 col = center.rgb;
      if (blurPx > 0.12) {
        vec3 acc = col * 0.24;
        float wSum = 0.24;
        const float GOLDEN_ANGLE = 2.39996323;
        for (int i = 0; i < 8; i++) {
          float fi = float(i);
          float r = sqrt((fi + 0.5) / 8.0) * blurPx;
          float a = fi * GOLDEN_ANGLE + 0.35;
          vec2 off = vec2(cos(a), sin(a)) * r * texel;
          vec3 s = texture2D(tDiffuse, clamp(vUv + off, vec2(0.001), vec2(0.999))).rgb;
          // Highlight-preserving bokeh weight
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          float w = 1.0 + smoothstep(0.65, 1.8, lum) * 0.65;
          acc += s * w;
          wSum += w;
        }
        col = mix(col, acc / wSum, smoothstep(0.0, 0.65, coc) * 0.72);
      }

      // Subtle cool-lunar upper-left wash + rich dark salon contrast
      float moonWash = smoothstep(1.05, 0.0, length((vUv - vec2(0.14, 0.88)) * vec2(aspect, 1.0)));
      col += vec3(0.008, 0.013, 0.025) * moonWash * (0.85 + uResonance * 0.35);

      // Cinematic optical vignette preserving deep midnight velvet corners
      float vig = smoothstep(1.12, 0.26, radial);
      col *= mix(0.42, 1.02, vig);

      // Interleaved gradient noise dithering (eliminates 8-bit dark banding)
      float dither = (ign(gl_FragCoord.xy + fract(uTime) * 13.0) - 0.5) * (1.2 / 255.0);
      col = max(col + dither, vec3(0.0));

      gl_FragColor = vec4(col, center.a);
    }
  `
};
const opticalPass = new ShaderPass(OpticalBokehVignetteShader);
composer.addPass(opticalPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

const pmrem = new THREE.PMREMGenerator(renderer);
const roomEnv = new RoomEnvironment();
scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
scene.environmentIntensity = 0.42;
roomEnv.dispose();
pmrem.dispose();

// Understated Nocturnal Moonlight & Warm Salon Lighting
const ambientLight = new THREE.AmbientLight(0x0b0f1a, 0.44);
scene.add(ambientLight);

const overheadKeyLight = new THREE.DirectionalLight(0xc8deff, 2.05);
overheadKeyLight.position.set(-4.2, 8.2, 3.2);
overheadKeyLight.castShadow = true;
overheadKeyLight.shadow.mapSize.set(1024, 1024);
overheadKeyLight.shadow.camera.left = -5.8;
overheadKeyLight.shadow.camera.right = 5.8;
overheadKeyLight.shadow.camera.top = 4.6;
overheadKeyLight.shadow.camera.bottom = -4.6;
overheadKeyLight.shadow.camera.near = 2.0;
overheadKeyLight.shadow.camera.far = 20.0;
overheadKeyLight.shadow.bias = -0.00045;
overheadKeyLight.shadow.normalBias = 0.014;
overheadKeyLight.shadow.radius = 2.8;
scene.add(overheadKeyLight);

const subtleRimLight = new THREE.DirectionalLight(0x7ca6e6, 0.88);
subtleRimLight.position.set(5.2, 5.4, -5.2);
scene.add(subtleRimLight);

const warmFallboardLight = new THREE.PointLight(0xebc68a, 2.25, 11, 1.8);
warmFallboardLight.position.set(0.15, 1.95, 1.25);
scene.add(warmFallboardLight);

const harpGlowLight = new THREE.PointLight(0xd4a45e, 1.75, 9.5, 1.9);
harpGlowLight.position.set(-0.4, 1.45, -2.55);
scene.add(harpGlowLight);

// ============================================================================
// 4. SCULPTURAL 3D KEYBOARD & HARP CONSTRUCTION
// ============================================================================
const pianoGroup = new THREE.Group();
scene.add(pianoGroup);

const FIRST_MIDI = 36; // C2
const LAST_MIDI = 86;  // D6
const WHITE_KEY_W = 0.255;
const WHITE_KEY_H = 0.17;
const WHITE_KEY_L = 1.56;
const WHITE_KEY_GAP = 0.014;

const BLACK_KEY_W = 0.142;
const BLACK_KEY_H = 0.25;
const BLACK_KEY_L = 0.98;

function isBlackMidi(midi) {
  const m = midi % 12;
  return m === 1 || m === 3 || m === 6 || m === 8 || m === 10;
}

let totalWhiteKeys = 0;
for (let m = FIRST_MIDI; m <= LAST_MIDI; m++) {
  if (!isBlackMidi(m)) totalWhiteKeys++;
}
const keyboardSpanWidth = totalWhiteKeys * (WHITE_KEY_W + WHITE_KEY_GAP);
const startX = -keyboardSpanWidth / 2 + WHITE_KEY_W / 2;

const sharedShaderUniforms = {
  uTime: { value: 0 },
  uResonance: { value: 0 },
  uLastNoteX: { value: 0 }
};

// Shared GLSL helpers for procedural spruce wood-grain & hammered-brass micro-bump
const CDL_NOISE_GLSL = /* glsl */`
  vec2 cdlHash22(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453123);
  }
  float cdlHash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float cdlNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = cdlHash21(i);
    float b = cdlHash21(i + vec2(1.0, 0.0));
    float c = cdlHash21(i + vec2(0.0, 1.0));
    float d = cdlHash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float cdlFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * cdlNoise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }
  float cdlHammerVoronoi(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float md = 8.0;
    float md2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = cdlHash22(n + g);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md) {
          md2 = md;
          md = d;
        } else if (d < md2) {
          md2 = d;
        }
      }
    }
    // Smooth concave peen dimple profile
    return clamp(sqrt(md) * 1.15 - (sqrt(md2) - sqrt(md)) * 0.25, 0.0, 1.0);
  }
  vec3 cdlSurfGrad(float h, vec3 pos, vec3 N) {
    vec3 dPosX = dFdx(pos);
    vec3 dPosY = dFdy(pos);
    vec3 r1 = cross(dPosY, N);
    vec3 r2 = cross(N, dPosX);
    float det = dot(dPosX, r1);
    float dHx = dFdx(h);
    float dHy = dFdy(h);
    float invDet = abs(det) > 1e-5 ? (1.0 / det) : 0.0;
    return (dHx * r1 + dHy * r2) * invDet;
  }
`;

// Glossy piano lacquer with subtle clearcoat fallboard moonlight gleam & reflected ivory warmth
const lacquerBlackMat = new THREE.MeshPhysicalMaterial({
  color: 0x07080b,
  roughness: 0.08,
  metalness: 0.14,
  clearcoat: 1.0,
  clearcoatRoughness: 0.032
});
lacquerBlackMat.customProgramCacheKey = () => 'cdl-lacquer-moon-v1';
lacquerBlackMat.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = sharedShaderUniforms.uTime;
  shader.uniforms.uResonance = sharedShaderUniforms.uResonance;
  shader.uniforms.uLastNoteX = sharedShaderUniforms.uLastNoteX;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vCdlWorldPos;
      varying vec3 vCdlWorldNormal;`
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vCdlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vCdlWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float uTime;
      uniform float uResonance;
      uniform float uLastNoteX;
      varying vec3 vCdlWorldPos;
      varying vec3 vCdlWorldNormal;`
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 cdlN = normalize(vCdlWorldNormal);
      vec3 cdlV = normalize(cameraPosition - vCdlWorldPos);
      float cdlFres = pow(1.0 - clamp(dot(cdlN, cdlV), 0.0, 1.0), 3.4);
      // Diagonal moonlight streak gliding subtly across the vertical fallboard & keybed rim
      float fallboardMask = smoothstep(-0.88, -0.60, vCdlWorldPos.z) * smoothstep(-0.45, -0.66, vCdlWorldPos.z) * smoothstep(-0.02, 0.14, vCdlWorldPos.y);
      float diagBeam = exp(-pow((vCdlWorldPos.x * 0.36 - vCdlWorldPos.y * 0.9 + 0.55), 2.0) * 1.45);
      float beamRipple = 0.88 + 0.12 * sin(vCdlWorldPos.x * 1.9 + uTime * 0.45);
      vec3 moonGleam = vec3(0.46, 0.62, 0.92) * (cdlFres * 0.14 + fallboardMask * diagBeam * beamRipple * (0.14 + cdlFres * 0.24));
      // Soft reflected golden warmth near recently struck keys along the fallboard base
      float keyReflectX = exp(-pow((vCdlWorldPos.x - uLastNoteX) * 0.68, 2.0));
      float keyReflectY = smoothstep(0.56, 0.04, vCdlWorldPos.y) * fallboardMask;
      vec3 keyGleam = vec3(0.88, 0.72, 0.46) * keyReflectX * keyReflectY * uResonance * 0.22;
      totalEmissiveRadiance += moonGleam + keyGleam;`
    );
};

// Procedural Sitka spruce soundboard shader (wood grain + lacquer roughness + micro-bump)
const spruceSoundboardMat = new THREE.MeshPhysicalMaterial({
  color: 0x6f4724,
  roughness: 0.34,
  metalness: 0.02,
  clearcoat: 0.76,
  clearcoatRoughness: 0.13
});
spruceSoundboardMat.customProgramCacheKey = () => 'cdl-spruce-wood-v1';
spruceSoundboardMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vCdlWorldPos;
      varying vec3 vCdlViewPos;`
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vCdlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vCdlViewPos = -mvPosition.xyz;`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vCdlWorldPos;
      varying vec3 vCdlViewPos;
      ${CDL_NOISE_GLSL}
      float cdlSpruceHeight(vec2 xz, out float grainBand, out float medullary) {
        // Fine resonant Sitka spruce fibers oriented diagonally across the soundboard
        vec2 p = mat2(0.96, -0.28, 0.28, 0.96) * xz;
        float warp = cdlFbm(vec2(p.x * 0.55, p.y * 1.4)) * 0.48;
        float rings = sin((p.y * 26.0 + warp * 12.0) + sin(p.x * 1.1) * 1.4);
        float fineGrain = sin(p.y * 92.0 + warp * 22.0) * 0.35;
        grainBand = 0.5 + 0.35 * rings + 0.15 * fineGrain;
        // Subtle acoustic spruce medullary rays perpendicular to the grain
        medullary = smoothstep(0.55, 0.95, cdlNoise(vec2(p.x * 18.0, p.y * 2.4)));
        return grainBand * 0.65 + medullary * 0.2;
      }`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float cdlGrainBand = 0.5;
      float cdlMedullary = 0.0;
      float cdlSpruceH = cdlSpruceHeight(vCdlWorldPos.xz, cdlGrainBand, cdlMedullary);
      // Warm amber heartwood vs darker winter growth rings + aged perimeter patina
      vec3 spruceDark = vec3(0.11, 0.055, 0.022);
      vec3 spruceWarm = vec3(0.36, 0.19, 0.075);
      vec3 spruceGold = vec3(0.54, 0.32, 0.13);
      vec3 woodCol = mix(spruceDark, spruceWarm, smoothstep(0.14, 0.86, cdlGrainBand));
      woodCol = mix(woodCol, spruceGold, cdlMedullary * 0.26);
      float edgeFade = smoothstep(4.8, 1.2, length((vCdlWorldPos.xz - vec2(0.0, -2.7)) * vec2(0.85, 1.15)));
      diffuseColor.rgb = woodCol * (0.42 + 0.62 * edgeFade);`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + (1.0 - cdlGrainBand) * 0.24 - cdlMedullary * 0.06, 0.14, 0.72);`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal = normalize(normal - 0.038 * cdlSurfGrad(cdlSpruceH, -vCdlViewPos, normal));`
    );
};

// Procedural hammered-brass cast-iron harp PBR shader (Voronoi peen dimples + patina + micro-bump)
const hammeredBrassMat = new THREE.MeshPhysicalMaterial({
  color: 0xc9a358,
  metalness: 0.90,
  roughness: 0.26,
  clearcoat: 0.42,
  clearcoatRoughness: 0.14
});
hammeredBrassMat.customProgramCacheKey = () => 'cdl-hammered-brass-v1';
hammeredBrassMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vCdlWorldPos;
      varying vec3 vCdlViewPos;`
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vCdlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vCdlViewPos = -mvPosition.xyz;`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vCdlWorldPos;
      varying vec3 vCdlViewPos;
      ${CDL_NOISE_GLSL}`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 brassP = vCdlWorldPos.xz * 4.8 + vec2(vCdlWorldPos.y * 3.5);
      float dimple1 = cdlHammerVoronoi(brassP);
      float dimple2 = cdlHammerVoronoi(brassP * 2.0 + 7.3);
      float sandGrain = cdlNoise(brassP * 6.0);
      float cdlBrassH = dimple1 * 0.70 + dimple2 * 0.22 + sandGrain * 0.08;
      vec3 patinaBronze = vec3(0.40, 0.27, 0.10);
      vec3 burnishedGold = vec3(0.84, 0.66, 0.34);
      diffuseColor.rgb = mix(patinaBronze, burnishedGold, smoothstep(0.18, 0.84, cdlBrassH));`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = clamp(0.17 + (1.0 - cdlBrassH) * 0.24 + sandGrain * 0.05, 0.14, 0.48);`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal = normalize(normal - 0.055 * cdlSurfGrad(cdlBrassH, -vCdlViewPos, normal));`
    );
};

const woolFeltMat = new THREE.MeshStandardMaterial({
  color: 0x4a101b,
  roughness: 0.92
});

// Subtle dark matte-satin obsidian salon floor fading invisibly into midnight void
const salonFloorGeo = new THREE.CircleGeometry(14.5, 72);
salonFloorGeo.rotateX(-Math.PI / 2);
const salonFloorMat = new THREE.MeshStandardMaterial({
  color: 0x040508,
  roughness: 0.88,
  metalness: 0.02,
  transparent: true
});
salonFloorMat.customProgramCacheKey = () => 'cdl-salon-floor-v1';
salonFloorMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFloorWorldPos;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvFloorWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFloorWorldPos;')
    .replace(
      '#include <dithering_fragment>',
      `float floorR = length(vFloorWorldPos.xz - vec2(0.0, -1.6));
      gl_FragColor.a *= smoothstep(11.5, 3.8, floorR);
      #include <dithering_fragment>`
    );
};
const salonFloor = new THREE.Mesh(salonFloorGeo, salonFloorMat);
salonFloor.position.set(0, -0.40, -1.6);
salonFloor.receiveShadow = true;
scene.add(salonFloor);

// Keybed foundation & Cheek blocks
const keybedBase = new THREE.Mesh(
  new THREE.BoxGeometry(keyboardSpanWidth + 0.9, 0.34, 2.2),
  lacquerBlackMat
);
keybedBase.position.set(0, -0.22, 0.15);
keybedBase.castShadow = true;
keybedBase.receiveShadow = true;
pianoGroup.add(keybedBase);

[-1, 1].forEach((side) => {
  const cheek = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.50, 2.15),
    lacquerBlackMat
  );
  cheek.position.set(side * (keyboardSpanWidth / 2 + 0.22), -0.02, 0.15);
  cheek.castShadow = true;
  cheek.receiveShadow = true;
  pianoGroup.add(cheek);
});

const fallboard = new THREE.Mesh(
  new THREE.BoxGeometry(keyboardSpanWidth + 0.6, 0.64, 0.18),
  lacquerBlackMat
);
fallboard.position.set(0, 0.25, -0.74);
fallboard.castShadow = true;
fallboard.receiveShadow = true;
pianoGroup.add(fallboard);

// Delicate gilded brass hairline inlay across the lacquered fallboard
const fallboardInlay = new THREE.Mesh(
  new THREE.BoxGeometry(keyboardSpanWidth + 0.3, 0.016, 0.012),
  hammeredBrassMat
);
fallboardInlay.position.set(0, 0.22, -0.646);
pianoGroup.add(fallboardInlay);

const feltStrip = new THREE.Mesh(
  new THREE.BoxGeometry(keyboardSpanWidth + 0.1, 0.07, 0.08),
  woolFeltMat
);
feltStrip.position.set(0, 0.08, -0.63);
feltStrip.castShadow = true;
feltStrip.receiveShadow = true;
pianoGroup.add(feltStrip);

const soundboard = new THREE.Mesh(
  new THREE.BoxGeometry(keyboardSpanWidth + 0.7, 0.14, 4.6),
  spruceSoundboardMat
);
soundboard.position.set(0, -0.15, -3.1);
soundboard.receiveShadow = true;
pianoGroup.add(soundboard);

// Sculpted Cast-Iron Hammered-Brass Grand Piano Harp, Pinblock & S-Curve Bridge
const harpGroup = new THREE.Group();
pianoGroup.add(harpGroup);

const halfW = keyboardSpanWidth / 2;

// Lacquered piano rim enclosing the soundboard
const leftRim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 4.7), lacquerBlackMat);
leftRim.position.set(-halfW - 0.34, 0.04, -3.08);
leftRim.castShadow = true;
leftRim.receiveShadow = true;
harpGroup.add(leftRim);

const rightRim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 4.7), lacquerBlackMat);
rightRim.position.set(halfW + 0.34, 0.04, -3.08);
rightRim.castShadow = true;
rightRim.receiveShadow = true;
harpGroup.add(rightRim);

const tailRim = new THREE.Mesh(new THREE.BoxGeometry(keyboardSpanWidth + 0.92, 0.42, 0.24), lacquerBlackMat);
tailRim.position.set(0, 0.04, -5.36);
tailRim.castShadow = true;
tailRim.receiveShadow = true;
harpGroup.add(tailRim);

// Hammered-brass tuning pinblock plate & agraffe bar behind the fallboard
const pinblockPlate = new THREE.Mesh(
  new THREE.BoxGeometry(keyboardSpanWidth + 0.36, 0.085, 0.56),
  hammeredBrassMat
);
pinblockPlate.position.set(0, -0.045, -1.08);
pinblockPlate.castShadow = true;
pinblockPlate.receiveShadow = true;
harpGroup.add(pinblockPlate);

// Curved cast-iron harp rear arch framing the treble-to-bass string tail
const harpArchCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-halfW - 0.12, -0.02, -1.2),
  new THREE.Vector3(-halfW - 0.08, -0.01, -4.85),
  new THREE.Vector3(-halfW * 0.25, -0.01, -5.12),
  new THREE.Vector3(halfW * 0.48, -0.01, -4.35),
  new THREE.Vector3(halfW + 0.12, -0.02, -3.05),
  new THREE.Vector3(halfW + 0.12, -0.02, -1.2)
]);
const harpArchMesh = new THREE.Mesh(
  new THREE.TubeGeometry(harpArchCurve, 44, 0.085, 10, false),
  hammeredBrassMat
);
harpArchMesh.scale.y = 0.55;
harpArchMesh.castShadow = true;
harpArchMesh.receiveShadow = true;
harpGroup.add(harpArchMesh);

// Diagonal S-curve acoustic soundboard bridge (where vibrating strings couple into spruce)
const bridgeCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-halfW * 0.88, -0.04, -4.45),
  new THREE.Vector3(-halfW * 0.32, -0.035, -3.95),
  new THREE.Vector3(halfW * 0.26, -0.035, -3.15),
  new THREE.Vector3(halfW * 0.88, -0.04, -2.35)
]);
const bridgeMesh = new THREE.Mesh(
  new THREE.TubeGeometry(bridgeCurve, 36, 0.055, 8, false),
  hammeredBrassMat
);
bridgeMesh.scale.y = 0.65;
bridgeMesh.castShadow = true;
bridgeMesh.receiveShadow = true;
harpGroup.add(bridgeMesh);

// 4 Cast-iron structural harp fan struts with acoustic porthole rings
const strutConfigs = [
  { x0: -halfW * 0.72, x1: -halfW * 0.78, z1: -4.95 },
  { x0: -halfW * 0.20, x1: -halfW * 0.34, z1: -5.05 },
  { x0: halfW * 0.30, x1: halfW * 0.16, z1: -4.70 },
  { x0: halfW * 0.76, x1: halfW * 0.78, z1: -3.65 }
];
strutConfigs.forEach((sc) => {
  const strutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sc.x0, 0.01, -1.16),
    new THREE.Vector3((sc.x0 + sc.x1) * 0.5, 0.065, (-1.16 + sc.z1) * 0.5),
    new THREE.Vector3(sc.x1, 0.005, sc.z1)
  ]);
  const strut = new THREE.Mesh(
    new THREE.TubeGeometry(strutCurve, 18, 0.068, 8, false),
    hammeredBrassMat
  );
  strut.scale.y = 0.52;
  strut.castShadow = true;
  strut.receiveShadow = true;
  harpGroup.add(strut);
});

// Recessed cast-iron soundboard medallions (signature Steinway-style acoustic portholes)
const portholeGeo = new THREE.TorusGeometry(0.24, 0.032, 10, 24);
portholeGeo.rotateX(Math.PI / 2);
[
  [-halfW * 0.54, -4.45],
  [0.05, -4.35],
  [halfW * 0.52, -3.65]
].forEach(([px, pz]) => {
  const ring = new THREE.Mesh(portholeGeo, hammeredBrassMat);
  ring.position.set(px, -0.055, pz);
  ring.castShadow = true;
  ring.receiveShadow = true;
  harpGroup.add(ring);
});

// GPU-instanced steel tuning pins along the hammered-brass pinblock (1 draw call)
const pinCount = (LAST_MIDI - FIRST_MIDI + 1) * 2;
const pinGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.09, 6);
const pinMat = new THREE.MeshStandardMaterial({
  color: 0xbac4d4,
  metalness: 0.94,
  roughness: 0.22
});
const tuningPinsInst = new THREE.InstancedMesh(pinGeo, pinMat, pinCount);
tuningPinsInst.castShadow = false;
tuningPinsInst.receiveShadow = true;
const pinDummy = new THREE.Object3D();
let pinIdx = 0;
for (let m = FIRST_MIDI; m <= LAST_MIDI; m++) {
  const t = (m - FIRST_MIDI) / (LAST_MIDI - FIRST_MIDI);
  const px = THREE.MathUtils.lerp(-halfW + 0.16, halfW - 0.16, t);
  for (let row = 0; row < 2; row++) {
    pinDummy.position.set(px + (row === 0 ? -0.02 : 0.02), 0.035, -0.96 - row * 0.16);
    pinDummy.rotation.set(0.08, 0, 0);
    pinDummy.updateMatrix();
    tuningPinsInst.setMatrixAt(pinIdx++, pinDummy.matrix);
  }
}
tuningPinsInst.instanceMatrix.needsUpdate = true;
harpGroup.add(tuningPinsInst);

// Keys & Strings
const keyMap = new Map();
const interactableKeyMeshes = [];

const whiteGeo = new THREE.BoxGeometry(WHITE_KEY_W, WHITE_KEY_H, WHITE_KEY_L);
whiteGeo.translate(0, 0, WHITE_KEY_L / 2);

const blackGeo = new THREE.BoxGeometry(BLACK_KEY_W, BLACK_KEY_H, BLACK_KEY_L);
blackGeo.translate(0, 0, BLACK_KEY_L / 2);

let whiteIndex = 0;
for (let midi = FIRST_MIDI; midi <= LAST_MIDI; midi++) {
  const black = isBlackMidi(midi);
  let xPos = 0;

  if (!black) {
    xPos = startX + whiteIndex * (WHITE_KEY_W + WHITE_KEY_GAP);
    whiteIndex++;
  } else {
    xPos = startX + (whiteIndex - 1) * (WHITE_KEY_W + WHITE_KEY_GAP) + (WHITE_KEY_W + WHITE_KEY_GAP) * 0.5;
  }

  // Warm natural bone ivory for white keys, satin ebony for sharps/flats
  const baseColorHex = black ? 0x101013 : 0xe2ddd2;
  const mat = new THREE.MeshPhysicalMaterial({
    color: baseColorHex,
    roughness: black ? 0.26 : 0.14,
    metalness: 0.04,
    clearcoat: black ? 0.45 : 0.88,
    clearcoatRoughness: 0.07,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0
  });

  const pivot = new THREE.Group();
  pivot.position.set(xPos, black ? 0.08 : 0.0, -0.62);

  const keyMesh = new THREE.Mesh(black ? blackGeo : whiteGeo, mat);
  keyMesh.userData = { midi };
  keyMesh.castShadow = true;
  keyMesh.receiveShadow = true;
  pivot.add(keyMesh);
  pianoGroup.add(pivot);
  interactableKeyMeshes.push(keyMesh);

  // Subtle bronze/steel string receding across the spruce soundboard & brass harp
  const normalizedPitch = (midi - FIRST_MIDI) / (LAST_MIDI - FIRST_MIDI);
  const stringLen = 4.2 - normalizedPitch * 2.35;
  const stringGeo = new THREE.CylinderGeometry(0.011, 0.011, stringLen, 6);
  stringGeo.rotateX(Math.PI / 2);
  const stringMat = new THREE.MeshStandardMaterial({
    color: 0x7c6844,
    metalness: 0.90,
    roughness: 0.24,
    emissive: new THREE.Color(0xe5c17d),
    emissiveIntensity: 0.0,
    transparent: true,
    opacity: 0.52
  });
  const stringMesh = new THREE.Mesh(stringGeo, stringMat);
  stringMesh.position.set(xPos, 0.025, -0.88 - stringLen / 2);
  pianoGroup.add(stringMesh);

  keyMap.set(midi, {
    midi,
    pivot,
    mesh: keyMesh,
    mat,
    stringMesh,
    stringMat,
    isBlack: black,
    depress: 0,
    glow: 0,
    xPos
  });
}

// ============================================================================
// 4B. VOLUMETRIC MOONLIGHT WINDOW SHAFTS & FLOATING GOLDEN DUST MOTES
// ============================================================================
const moonlightGroup = new THREE.Group();
scene.add(moonlightGroup);

const moonlightShaftMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  uniforms: {
    uTime: sharedShaderUniforms.uTime,
    uResonance: sharedShaderUniforms.uResonance,
    uColorCool: { value: new THREE.Color(0x98b9ea) },
    uColorWarm: { value: new THREE.Color(0xe6cba0) }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */`
    uniform float uTime;
    uniform float uResonance;
    uniform vec3 uColorCool;
    uniform vec3 uColorWarm;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    float shaftNoise(vec2 p) {
      return 0.5 + 0.25 * sin(p.x * 2.1 + p.y * 0.7)
                 + 0.15 * sin(p.x * 4.7 - p.y * 1.3)
                 + 0.10 * cos(p.x * 8.3 + p.y * 2.4);
    }

    void main() {
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 N = normalize(vWorldNormal);
      // Crisp yet velvety cylindrical edge falloff for unmistakable diagonal moonlight shafts
      float edgeFade = pow(abs(dot(N, V)), 2.45);
      float axialFade = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.10, vUv.y);
      float floorFade = smoothstep(-0.36, 0.45, vWorldPos.y);
      float camFade = smoothstep(1.2, 3.6, length(cameraPosition - vWorldPos));

      float rays = 0.72 + 0.28 * shaftNoise(vec2(vUv.x * 11.0 + uTime * 0.04, vUv.y * 3.2 - uTime * 0.07));
      float mullion = 0.76 + 0.24 * sin(vUv.x * 12.56637 + 0.6);

      float warmMix = smoothstep(2.0, -0.1, vWorldPos.y) * 0.22;
      vec3 col = mix(uColorCool, uColorWarm, warmMix);

      float alpha = edgeFade * axialFade * floorFade * camFade * rays * mullion * (0.095 + uResonance * 0.035);
      if (alpha < 0.001) discard;
      gl_FragColor = vec4(col, alpha);
    }
  `
});

// Three distinct arched-windowpane moonlight shafts pouring diagonally over the keyboard & harp
const shaftOriginBase = new THREE.Vector3(-4.9, 6.1, -3.4);
const shaftTargetBase = new THREE.Vector3(0.3, -0.32, 0.15);
const shaftDir = new THREE.Vector3().subVectors(shaftTargetBase, shaftOriginBase);
const shaftLen = shaftDir.length();
const shaftQuat = new THREE.Quaternion().setFromUnitVectors(
  new THREE.Vector3(0, -1, 0),
  shaftDir.clone().normalize()
);

[
  { offset: new THREE.Vector3(-1.95, 0.15, -0.65), topR: 0.34, botR: 0.86 },
  { offset: new THREE.Vector3(0.05, 0.0, 0.0), topR: 0.42, botR: 1.04 },
  { offset: new THREE.Vector3(2.05, -0.1, 0.65), topR: 0.32, botR: 0.82 }
].forEach((cfg) => {
  const coneGeo = new THREE.CylinderGeometry(cfg.topR, cfg.botR, shaftLen, 32, 1, true);
  const cone = new THREE.Mesh(coneGeo, moonlightShaftMat);
  const mid = shaftOriginBase.clone().add(shaftTargetBase).multiplyScalar(0.5).add(cfg.offset);
  cone.position.copy(mid);
  cone.quaternion.copy(shaftQuat);
  moonlightGroup.add(cone);
});

// Floating Golden & Moonlit Dust Motes drifting through the shafts
const DUST_COUNT = 280;
const dustPositions = new Float32Array(DUST_COUNT * 3);
const dustSizes = new Float32Array(DUST_COUNT);
const dustPhases = new Float32Array(DUST_COUNT);
const dustTints = new Float32Array(DUST_COUNT);

for (let i = 0; i < DUST_COUNT; i++) {
  // Concentrate 75% of motes inside the diagonal moonlight corridor, 25% ambient salon air
  if (i < DUST_COUNT * 0.75) {
    const t = Math.random();
    const along = new THREE.Vector3().lerpVectors(shaftOriginBase, shaftTargetBase, 0.18 + t * 0.80);
    const spread = 1.4 + t * 2.2;
    dustPositions[i * 3] = along.x + (Math.random() - 0.5) * spread * 2.2;
    dustPositions[i * 3 + 1] = Math.max(0.08, along.y + (Math.random() - 0.5) * 1.4);
    dustPositions[i * 3 + 2] = along.z + (Math.random() - 0.5) * spread * 1.5;
  } else {
    dustPositions[i * 3] = (Math.random() - 0.5) * 11.0;
    dustPositions[i * 3 + 1] = 0.15 + Math.random() * 4.4;
    dustPositions[i * 3 + 2] = -4.6 + Math.random() * 6.8;
  }
  dustSizes[i] = 10.0 + Math.random() * 20.0;
  dustPhases[i] = Math.random() * Math.PI * 2.0;
  dustTints[i] = Math.random();
}

const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1));
dustGeo.setAttribute('aTint', new THREE.BufferAttribute(dustTints, 1));

const dustMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: sharedShaderUniforms.uTime,
    uResonance: sharedShaderUniforms.uResonance,
    uPixelRatio: { value: cappedDpr }
  },
  vertexShader: /* glsl */`
    attribute float aSize;
    attribute float aPhase;
    attribute float aTint;
    uniform float uTime;
    uniform float uResonance;
    uniform float uPixelRatio;
    varying float vTwinkle;
    varying float vTint;
    void main() {
      vec3 pos = position;
      float t = uTime * 0.28 + aPhase;
      pos.x += sin(t * 1.1 + pos.y * 0.9) * 0.24;
      pos.y += cos(t * 0.72 + pos.x * 0.6) * 0.14 + uResonance * 0.08 * sin(aPhase * 2.3);
      pos.z += sin(t * 0.85 - pos.x * 0.5) * 0.20;

      vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
      float dist = max(1.2, -mvPos.z);
      gl_PointSize = clamp(aSize * uPixelRatio / dist, 1.5, 22.0);
      gl_Position = projectionMatrix * mvPos;

      vTwinkle = 0.42 + 0.58 * pow(0.5 + 0.5 * sin(uTime * 1.35 + aPhase * 3.1), 1.6);
      vTint = aTint;
    }
  `,
  fragmentShader: /* glsl */`
    uniform float uResonance;
    varying float vTwinkle;
    varying float vTint;
    void main() {
      vec2 d = gl_PointCoord - vec2(0.5);
      float r = length(d);
      if (r > 0.5) discard;
      float softDisc = smoothstep(0.5, 0.06, r);
      float core = smoothstep(0.20, 0.0, r);
      vec3 goldCol = vec3(1.0, 0.84, 0.54);
      vec3 moonCol = vec3(0.76, 0.88, 1.0);
      vec3 col = mix(goldCol, moonCol, vTint * 0.55);
      float alpha = (softDisc * 0.48 + core * 0.55) * vTwinkle * (0.58 + uResonance * 0.42);
      gl_FragColor = vec4(col * (1.1 + core * 0.8), alpha);
    }
  `
});
const dustPoints = new THREE.Points(dustGeo, dustMat);
scene.add(dustPoints);

let resonanceTarget = 0;

function triggerPianoKey(midi, velocity = 0.55, durationSec = 2.6) {
  pianoEngine.playNote(midi, velocity, durationSec);

  const keyObj = keyMap.get(midi);
  if (keyObj) {
    keyObj.depress = 1.0;
    keyObj.glow = 1.0;
    resonanceTarget = Math.min(1.0, resonanceTarget + velocity * 0.52);
    sharedShaderUniforms.uLastNoteX.value = THREE.MathUtils.lerp(
      sharedShaderUniforms.uLastNoteX.value,
      keyObj.xPos,
      0.45
    );
  }
}

// ============================================================================
// 5. SEQUENCER & MINIMALIST CONTROLS
// ============================================================================
let hasBegun = false;
let scoreIndex = 0;
let isPlayingScore = false;
let isTouchPerformMode = false;
let tempoMultiplier = 1.0;
let stepTimeout = null;

const whisperPrompt = document.getElementById('whisper-prompt');
const harmonicLabel = document.getElementById('harmonic-label');
const btnPlay = document.getElementById('btn-play');
const playLabel = document.getElementById('play-label');
const statusDot = document.getElementById('status-dot');
const btnMode = document.getElementById('btn-mode');
const btnCamera = document.getElementById('btn-camera');

function playCurrentScoreStep() {
  const step = CLAIR_DE_LUNE_SCORE[scoreIndex];
  scoreIndex = (scoreIndex + 1) % CLAIR_DE_LUNE_SCORE.length;

  harmonicLabel.textContent = step.label;

  step.notes.forEach((nObj) => {
    const midi = noteToMidi(nObj.n);
    const delayMs = (nObj.delay || 0) / tempoMultiplier;
    setTimeout(() => {
      triggerPianoKey(midi, nObj.v, nObj.d);
    }, delayMs);
  });

  if (isPlayingScore && !isTouchPerformMode) {
    const nextWaitMs = (step.wait * 1000) / tempoMultiplier;
    clearTimeout(stepTimeout);
    stepTimeout = setTimeout(playCurrentScoreStep, nextWaitMs);
  }
}

function ensureStarted() {
  if (hasBegun) return;
  hasBegun = true;
  whisperPrompt.classList.add('fade-out');
  pianoEngine.init();
  isPlayingScore = true;
  playLabel.textContent = 'Playing';
  statusDot.style.opacity = '1';
  if (!isTouchPerformMode) {
    playCurrentScoreStep();
  }
}

btnPlay.addEventListener('click', () => {
  if (!hasBegun) {
    ensureStarted();
    return;
  }
  pianoEngine.init();
  isPlayingScore = !isPlayingScore;
  playLabel.textContent = isPlayingScore ? 'Playing' : 'Paused';
  statusDot.style.opacity = isPlayingScore ? '1' : '0.3';
  clearTimeout(stepTimeout);
  if (isPlayingScore && !isTouchPerformMode) {
    playCurrentScoreStep();
  }
});

btnMode.addEventListener('click', () => {
  ensureStarted();
  isTouchPerformMode = !isTouchPerformMode;
  btnMode.textContent = isTouchPerformMode ? 'Mode: Perform by touch' : 'Mode: Auto';
  btnMode.classList.toggle('active', isTouchPerformMode);
  clearTimeout(stepTimeout);
  if (!isTouchPerformMode && isPlayingScore) {
    playCurrentScoreStep();
  }
});

btnCamera.addEventListener('click', () => {
  currentViewIdx = (currentViewIdx + 1) % CAMERA_VIEWS.length;
});

document.getElementById('slider-felt').addEventListener('input', (e) => {
  pianoEngine.setFeltDarkness(Number(e.target.value) / 100);
});

document.getElementById('slider-reverb').addEventListener('input', (e) => {
  pianoEngine.setReverbAmount(Number(e.target.value) / 100);
});

document.getElementById('slider-tempo').addEventListener('input', (e) => {
  tempoMultiplier = Number(e.target.value) / 100;
});

// Raycasting for 3D Piano Keys
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let isPointerDown = false;
let lastHoveredMidi = null;

function handleKeyInteraction(clientX, clientY, isInitialDown = false) {
  if (!hasBegun) {
    ensureStarted();
  }

  pointer.x = (clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const hits = raycaster.intersectObjects(interactableKeyMeshes, false);
  if (hits.length > 0) {
    const midi = hits[0].object.userData.midi;
    if (isInitialDown || midi !== lastHoveredMidi) {
      lastHoveredMidi = midi;
      if (isTouchPerformMode && isInitialDown) {
        playCurrentScoreStep();
      } else {
        triggerPianoKey(midi, 0.58, 2.6);
      }
    }
  } else if (isInitialDown && isTouchPerformMode) {
    playCurrentScoreStep();
  }
}

container.addEventListener('pointerdown', (e) => {
  isPointerDown = true;
  handleKeyInteraction(e.clientX, e.clientY, true);
});

window.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  if (isPointerDown && !isTouchPerformMode) {
    handleKeyInteraction(e.clientX, e.clientY, false);
  }
});

window.addEventListener('pointerup', () => {
  isPointerDown = false;
  lastHoveredMidi = null;
});

const KEYBOARD_TO_MIDI = {
  a: 61, s: 63, d: 65, f: 66, g: 68, h: 70, j: 72, k: 73, l: 75, ';': 77
};

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (!hasBegun) {
    ensureStarted();
    return;
  }
  if (e.key === ' ') {
    e.preventDefault();
    playCurrentScoreStep();
    return;
  }
  const midi = KEYBOARD_TO_MIDI[e.key.toLowerCase()];
  if (midi) {
    triggerPianoKey(midi, 0.58, 2.6);
  }
});

// ============================================================================
// 6. ANIMATION LOOP
// ============================================================================
const clock = new THREE.Clock();
const currentLookAt = new THREE.Vector3().copy(CAMERA_VIEWS[0].look);
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt;

  // Smooth harmonic resonance envelope driving moonlight shaft breath, dust motes & fallboard gleam
  resonanceTarget = Math.max(0, resonanceTarget - dt * 0.42);
  sharedShaderUniforms.uResonance.value = THREE.MathUtils.lerp(
    sharedShaderUniforms.uResonance.value,
    resonanceTarget,
    Math.min(1, dt * 4.5)
  );
  sharedShaderUniforms.uTime.value = elapsed;

  keyMap.forEach((k) => {
    k.depress = k.depress > 0.001 ? THREE.MathUtils.lerp(k.depress, 0, dt * 8.0) : 0;
    k.glow = k.glow > 0.001 ? THREE.MathUtils.lerp(k.glow, 0, dt * 2.4) : 0;

    // Realistic piano key dip around balance rail
    k.pivot.rotation.x = k.depress * 0.065;

    // Subtle warm ivory/amber reflection on struck key
    k.mat.emissive.setHex(0xd4b57b);
    k.mat.emissiveIntensity = k.glow * 0.34;

    // Subtle metallic string shimmer & selective bloom glow on the harp
    k.stringMat.opacity = 0.44 + k.glow * 0.52;
    k.stringMat.color.setHex(k.glow > 0.1 ? 0xe6cb94 : 0x7c6844);
    k.stringMat.emissiveIntensity = k.glow * 1.15;
    k.stringMesh.position.x = k.xPos + (k.glow > 0.05 ? Math.sin(elapsed * 95) * 0.004 * k.glow : 0);
  });

  // Gentle candlelight / moonlight breathing on the interior harp & fallboard lights
  const res = sharedShaderUniforms.uResonance.value;
  warmFallboardLight.intensity = 2.15 + res * 0.65 + Math.sin(elapsed * 1.1) * 0.08;
  harpGlowLight.intensity = 1.65 + res * 0.78;
  bloomPass.strength = 0.25 + res * 0.14;
  opticalPass.uniforms.uTime.value = elapsed;
  opticalPass.uniforms.uResonance.value = res;
  opticalPass.uniforms.uFocusY.value = currentViewIdx === 1 ? 0.50 : 0.45;

  const view = CAMERA_VIEWS[currentViewIdx];
  const aspect = window.innerWidth / window.innerHeight;
  const mobileBackoff = aspect < 1.0 ? (1.0 - aspect) * 4.0 : 0;

  const targetX = view.pos.x + pointer.x * 0.22;
  const targetY = view.pos.y + pointer.y * 0.14;
  const targetZ = view.pos.z + mobileBackoff;

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, dt * 4);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, dt * 4);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, dt * 4);

  currentLookAt.lerp(view.look, dt * 5);
  camera.lookAt(currentLookAt);

  composer.render();
}

animate();

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  opticalPass.uniforms.uResolution.value.set(w * dpr, h * dpr);
  dustMat.uniforms.uPixelRatio.value = dpr;
});
