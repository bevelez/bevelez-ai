import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONSERVATORY_CONFIG } from './clair-de-lune/conservatory.js';
import {
  buildConservatoryEnvironment,
  enhanceMaterialWithSHProbes
} from './clair-de-lune/conservatory-materials.js';
import { GLSL_SAMPLE_GI_LIGHTMAP } from './tools/gi-baker/gi_loader.js';
import { createAfterlightPost } from './engine/afterlight/afterlight-post.js';
import { loadGLBQueued, loadTextureQueued } from './engine/afterlight/net-queue.js';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';
import { applyRoundEdgeMargins } from './engine/afterlight/round-edge.js';
import { createSimulatedBanner } from './engine/afterlight/scree-cloth.js';

const clairLoader = createGracefulLoader({
  title: 'Clair de Lune',
  subtitle: 'Claude Debussy · Concert Grand',
  accent: '#d8c598',
  bg: '#080b14',
  bgMid: '#131b2e',
  maxWaitMs: 6500
});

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
// 2. DARK FELT GRAND PIANO ENGINE (Web Audio API)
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
    if (!AudioCtx) return;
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
    if (!this.ctx) return;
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
// 3. SCENE, CAMERAS & AFTERLIGHT HDR POST-PROCESSING PIPELINE
// ============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050812);
scene.fog = new THREE.FogExp2(0x070b18, 0.0115);

const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.18,
  120
);

// Architectural Conservatory Coordinate Constants
const floorY = CONSERVATORY_CONFIG.floorY; // -1.55
const PIANO_SCALE = 1.50;                  // Exact 1.50x architectural scale match with conservatory room
const PIANO_POS_Z = -1.65;                 // Seated cleanly in central moonbeam pool (Z: -4.10 .. +0.01)

// 3 Curated Museum-Grade Camera Perspectives:
//   0: Hero Concert Grand & Moonlight (full soaring open Steinway lid + 88 keys + full moon + foreground candelabra)
//   1: Close-Up Keyboard & Gold Harp Strings (flush 88 keys inside Y=0.730m keybed + gleaming gold harp & strings!)
//   2: Wide Parisian Conservatory & Candelabras (full Haussmann salon, parquet, 3 arched windows, curtains, candelabras)
const CAMERA_VIEWS = [
  { pos: new THREE.Vector3(2.82, 0.54, 2.48), look: new THREE.Vector3(-0.08, -0.14, -1.78) },
  { pos: new THREE.Vector3(1.12, 0.44, 0.88), look: new THREE.Vector3(-0.18, -0.36, -1.18) },
  { pos: new THREE.Vector3(5.05, 1.24, 3.85), look: new THREE.Vector3(-0.88, 0.24, -2.68) }
];
let currentViewIdx = 0;
camera.position.copy(CAMERA_VIEWS[0].pos);
camera.lookAt(CAMERA_VIEWS[0].look);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: false
});
const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const dprCap = isCoarsePointer ? 1.25 : 1.5;
const cappedDpr = Math.min(window.devicePixelRatio || 1, dprCap);
renderer.setPixelRatio(cappedDpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NoToneMapping; // Handled in RGBA16F HDR by createAfterlightPost (ACES Filmic)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Afterlight RGBA16F HDR Post-Processing: ACES Filmic + Clamped Unsharp Mask + Restrained Bloom (<= 0.18)
const afterlightPost = createAfterlightPost(renderer, scene, camera, {
  exposureEV: 0.14,
  autoExposure: false,
  bloomStrength: 0.13,
  bloomThreshold: 1.22,
  bloomKnee: 0.36,
  lensDirtStrength: 0.08,
  splitToneStrength: 0.28,
  sharpness: isCoarsePointer ? 0.42 : 0.56,
  grainStrength: 0.011,
  vignetteStrength: 0.24,
  dofEnabled: false,
  msaaSamples: isCoarsePointer ? 0 : 4
});

const sharedShaderUniforms = {
  uTime: { value: 0 },
  uResonance: { value: 0 },
  uLastNoteX: { value: 0 }
};

// ============================================================================
// 4. PARISIAN MOONLIT SKY DOME & PMREM IBL (assets/classics-v2/tex/paris_moonlight_sky.webp)
// ============================================================================
const ASSET_TEX_BASE = './assets/classics-v2/tex/';
const ASSET_MODEL_BASE = './assets/classics-v2/models/';
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

const loadTracker = {
  texturesLoaded: 0,
  texturesTotal: 7,
  modelsLoaded: 0,
  modelsTotal: 3
};

function loadPbrTex(filename, { isColor = false, repeat = [1, 1], flipY = true, onLoaded = null } = {}) {
  const tex = loadTextureQueued(`${ASSET_TEX_BASE}${filename}`, {
    srgb: isColor,
    flipY,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: maxAniso,
    onLoad: (t) => {
      loadTracker.texturesLoaded++;
      if (onLoaded) onLoaded(t);
    },
    onError: (err) => {
      console.warn(`[Clair de Lune] Failed to load texture ${filename}:`, err);
    }
  });
  tex.repeat.set(repeat[0], repeat[1]);
  return tex;
}

// Create a smooth initial fallback PMREM so piano lacquer gleams immediately before WebP arrives
function buildParisMoonlightPMREM(skyTexture = null) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      tSky: { value: skyTexture },
      uHasTex: { value: skyTexture ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D tSky;
      uniform float uHasTex;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 baseCol = mix(vec3(0.015, 0.022, 0.042), vec3(0.055, 0.088, 0.175), smoothstep(-0.25, 0.72, d.y));

        if (uHasTex > 0.5) {
          float az = atan(d.x, -d.z);
          float el = asin(clamp(d.y, -1.0, 1.0));
          // Seamless mirrored horizontal mapping of paris_moonlight_sky.webp
          float uRaw = 0.605 + (az + 0.34) / 1.92;
          float uTri = abs(mod(uRaw + 1.0, 2.0) - 1.0);
          float vClamped = clamp(0.755 + (el - 0.19) / 1.08, 0.04, 0.98);
          vec3 texCol = texture2D(tSky, vec2(uTri, vClamped)).rgb;
          // Boost lunar sky luminance cleanly in linear space for crisp lacquer reflections
          float skyMask = smoothstep(-0.14, 0.12, d.y);
          float lum = dot(texCol, vec3(0.2126, 0.7152, 0.0722));
          vec3 hdrSky = texCol * (1.25 + smoothstep(0.45, 0.92, lum) * 2.8);
          baseCol = mix(baseCol, hdrSky, skyMask * 0.88);
        }

        // Luminous silver-blue moonlit French window reflections from back-left (-X, +Y, -Z)
        vec3 moonWindowDir = normalize(vec3(-0.34, 0.24, -0.91));
        baseCol += vec3(0.42, 0.60, 0.96) * pow(max(dot(d, moonWindowDir), 0.0), 4.0);
        baseCol += vec3(0.85, 1.02, 1.35) * pow(max(dot(d, moonWindowDir), 0.0), 22.0);

        // Soft left-side French window reflection lobe
        vec3 leftWinDir = normalize(vec3(-0.92, 0.24, -0.30));
        baseCol += vec3(0.28, 0.44, 0.78) * pow(max(dot(d, leftWinDir), 0.0), 4.5);

        // Warm amber candlelight reflections from flanking 5-branch brass candelabras
        vec3 candleRightDir = normalize(vec3(0.68, 0.12, -0.72));
        vec3 candleFrontRight = normalize(vec3(0.82, 0.08, 0.10));
        baseCol += vec3(0.95, 0.56, 0.20) * pow(max(dot(d, candleRightDir), 0.0), 7.0);
        baseCol += vec3(0.75, 0.42, 0.14) * pow(max(dot(d, candleFrontRight), 0.0), 9.0);

        gl_FragColor = vec4(baseCol, 1.0);
      }
    `
  });

  const envSphere = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), envMat);
  envScene.add(envSphere);
  const envTex = pmrem.fromScene(envScene, 0.025).texture;
  envSphere.geometry.dispose();
  envMat.dispose();
  pmrem.dispose();
  return envTex;
}

scene.environment = buildParisMoonlightPMREM(null);
scene.environmentIntensity = 0.72;

// Visible Parisian Nocturnal Sky Dome using paris_moonlight_sky.webp
const parisSkyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: {
    tSky: { value: null },
    uHasTex: { value: 0.0 },
    uTime: sharedShaderUniforms.uTime,
    uResonance: sharedShaderUniforms.uResonance
  },
  vertexShader: /* glsl */`
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tSky;
    uniform float uHasTex;
    uniform float uTime;
    uniform float uResonance;
    varying vec3 vDir;

    float pSkyHash(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec3 d = normalize(vDir);
      float az = atan(d.x, -d.z);          // 0 = straight -Z (back wall), negative = left (-X)
      float el = asin(clamp(d.y, -1.0, 1.0));

      vec3 col = mix(vec3(0.055, 0.095, 0.21), vec3(0.014, 0.028, 0.082), smoothstep(-0.04, 0.65, d.y));

      if (uHasTex > 0.5) {
        // Place the full cratered moon in paris_moonlight_sky.webp (u=0.605, v=0.755)
        // squarely centered inside the tall arched Parisian French window clear of top UI!
        float uRaw = 0.605 + (az + 0.39) / 1.92;
        float uTri = abs(mod(uRaw + 1.0, 2.0) - 1.0);
        float vRaw = 0.755 + (el - 0.125) / 1.06;
        float vClamped = clamp(vRaw, 0.02, 0.985);

        vec3 texLin = texture2D(tSky, vec2(uTri, vClamped)).rgb;
        float lum = dot(texLin, vec3(0.2126, 0.7152, 0.0722));

        // Preserve cratered moon surface while adding a refined lunar HDR highlight glow for ACES bloom
        float moonCore = smoothstep(0.52, 0.88, lum) * smoothstep(0.65, 0.0, abs(az + 0.39));
        vec3 skySample = texLin * (1.22 + moonCore * 1.15);

        // Smooth zenith blend if looking high through skylight
        float zenithFade = smoothstep(0.95, 0.62, vRaw);
        col = mix(col, skySample, zenithFade);
      }

      // Subtle distant nocturnal Parisian garden cypress & mansard skyline along the very bottom panes
      float horizonLine = -0.025
        + 0.052 * pow(max(0.0, sin(az * 10.0 + 0.8)), 2.8)
        + 0.036 * pow(max(0.0, sin(az * 19.0 - 1.4)), 3.2);
      if (d.y < horizonLine) {
        float sil = smoothstep(horizonLine, horizonLine - 0.018, d.y);
        vec3 silCol = mix(vec3(0.012, 0.020, 0.046), vec3(0.055, 0.088, 0.165), smoothstep(-0.12, 0.03, d.y));
        col = mix(col, silCol, sil * 0.88);
      }

      // Delicate harmonic resonance breath
      col *= (0.97 + uResonance * 0.06);
      gl_FragColor = vec4(col, 1.0);
    }
  `
});

const parisSkyDome = new THREE.Mesh(new THREE.SphereGeometry(94, 48, 32), parisSkyMat);
parisSkyDome.name = 'paris_moonlight_sky_dome';
parisSkyDome.frustumCulled = false;
scene.add(parisSkyDome);

// Load paris_moonlight_sky.webp and upgrade both Sky Dome and PMREM IBL seamlessly!
const parisSkyTex = loadPbrTex('paris_moonlight_sky.webp', {
  isColor: true,
  repeat: [1, 1],
  flipY: true,
  onLoaded: (tex) => {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    parisSkyMat.uniforms.tSky.value = tex;
    parisSkyMat.uniforms.uHasTex.value = 1.0;

    const prevEnv = scene.environment;
    scene.environment = buildParisMoonlightPMREM(tex);
    if (prevEnv) prevEnv.dispose();
  }
});

// ============================================================================
// 5. LIGHTING — SILVER-BLUE MOONLIGHT + WARM CANDLELIGHT COUNTERPOINT
// ============================================================================
const ambientLight = new THREE.AmbientLight(0x131d38, 0.14);
scene.add(ambientLight);

// Direct silver-blue moonlight slanting through the arched French windows onto parquet & Steinway lid!
const moonDirVec = new THREE.Vector3(...CONSERVATORY_CONFIG.moonDir).normalize();
const overheadKeyLight = new THREE.DirectionalLight(0xc2dcff, 2.05);
overheadKeyLight.position.copy(moonDirVec).multiplyScalar(17.5).add(new THREE.Vector3(0.0, 0.3, -1.5));
overheadKeyLight.target.position.set(0.0, floorY + 0.85, PIANO_POS_Z);
overheadKeyLight.castShadow = true;
overheadKeyLight.shadow.mapSize.set(isCoarsePointer ? 1024 : 2048, isCoarsePointer ? 1024 : 2048);
overheadKeyLight.shadow.camera.left = -9.5;
overheadKeyLight.shadow.camera.right = 9.5;
overheadKeyLight.shadow.camera.top = 8.2;
overheadKeyLight.shadow.camera.bottom = -8.2;
overheadKeyLight.shadow.camera.near = 1.5;
overheadKeyLight.shadow.camera.far = 34.0;
overheadKeyLight.shadow.bias = -0.00038;
overheadKeyLight.shadow.normalBias = 0.018;
overheadKeyLight.shadow.radius = 4.5;
scene.add(overheadKeyLight);
scene.add(overheadKeyLight.target);

// Cool moonlit architectural fill from left-front window bounce so dark Steinway curves separate cleanly
const subtleRimLight = new THREE.DirectionalLight(0x7aa4ea, 0.36);
subtleRimLight.position.set(5.8, 4.4, 4.2);
scene.add(subtleRimLight);

// Intimate warm golden candlelight pools across the Steinway keyboard, music desk & gold harp
// (positioned carefully so glossy open lid & ivory keys glow warmly with ZERO pinpoint glare blobs!)
const warmFallboardLight = new THREE.PointLight(0xffbe6a, 1.55, 5.8, 1.65);
warmFallboardLight.position.set(0.42, floorY + 2.04, PIANO_POS_Z + 1.88);
scene.add(warmFallboardLight);

const harpGlowLight = new THREE.PointLight(0xedc276, 1.35, 5.4, 1.6);
harpGlowLight.position.set(1.18, floorY + 1.52, PIANO_POS_Z - 0.35);
scene.add(harpGlowLight);

// Dynamic candelabra point lights (populated when candelabras are mounted)
const candelabraLights = [];

// ============================================================================
// 6. SHARED GLSL HELPERS (Analytic Round-Edge + Spruce Wood + Hammered Brass)
// ============================================================================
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

// Analytic beveled-edge normal rolling (paired with applyRoundEdgeMargins aMargins attribute)
const GLSL_ROUND_EDGE = /* glsl */`
  vec3 cdlEvalRoundEdge(vec3 worldN, vec3 geomN, vec3 worldPos, vec4 margins, float radius, out float edgeWear) {
    edgeWear = 0.0;
    if (radius <= 1e-5) return worldN;
    if (margins.x + margins.y + margins.z + margins.w < 1e-5) return worldN;

    vec3 dPdx = dFdx(worldPos);
    vec3 dPdy = dFdy(worldPos);
    vec3 gN = normalize(geomN);
    vec3 r1 = cross(dPdy, gN);
    vec3 r2 = cross(gN, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) < 1e-10) return worldN;
    float invDet = 1.0 / det;

    vec4 dMdx = dFdx(margins);
    vec4 dMdy = dFdy(margins);

    vec3 bevelPush = vec3(0.0);
    float maxWear = 0.0;
    for (int i = 0; i < 4; i++) {
      float m = margins[i];
      if (m >= radius) continue;
      vec3 gradM = (r1 * dMdx[i] + r2 * dMdy[i]) * invDet;
      float gLen = length(gradM);
      if (gLen < 1e-4) continue;
      float pxFoot = max(abs(dMdx[i]) + abs(dMdy[i]), 1e-5);
      float aa = smoothstep(0.0, 1.0, radius / (pxFoot * 1.40));
      float t = clamp(1.0 - m / radius, 0.0, 1.0);
      float roll = t * (0.45 + 0.55 * t) * 0.7071 * aa;
      bevelPush -= (gradM / gLen) * roll;
      maxWear = max(maxWear, t * aa);
    }

    float pushLen = length(bevelPush);
    if (pushLen > 1e-5) {
      if (pushLen > 0.82) bevelPush *= (0.82 / pushLen);
      edgeWear = clamp(maxWear, 0.0, 1.0);
      return normalize(worldN + bevelPush);
    }
    return worldN;
  }
`;

// ============================================================================
// 7. CONSERVATORY ENVIRONMENT + WEBP PBR + ROUND-EDGE BEVELS + C++ 3-BOUNCE GI
// ============================================================================
// Temporary base materials passed to buildConservatoryEnvironment (piano props are hidden & replaced!)
const placeholderBrassMat = new THREE.MeshStandardMaterial({ color: 0xc9a358, metalness: 0.9, roughness: 0.25 });
const placeholderLacquerMat = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.16 });

const conservatory = buildConservatoryEnvironment(renderer, sharedShaderUniforms, {
  hammeredBrassMat: placeholderBrassMat,
  lacquerBlackMat: placeholderLacquerMat
});
scene.add(conservatory.rootGroup);

// Hide legacy procedural sky, legacy window mullions/glass/ivy, and legacy candle props
// (replaced cleanly by paris_moonlight_sky.webp, conservatory_arch_window.glb, sheer cloth curtains,
// ornate_candelabra.glb, and concert_grand_piano.glb!)
[
  'conservatory_nocturnal_sky',
  'conservatory_mullion',
  'conservatory_frosted_glass',
  'conservatory_ivy',
  'conservatory_candle_props'
].forEach((name) => {
  const obj = conservatory.rootGroup.getObjectByName(name);
  if (obj) obj.visible = false;
});

// Load High-Res Classics-v2 WebP PBR Textures for the Parisian Conservatory
const parquetAlbedo = loadPbrTex('conservatory_parquet_oak.webp',   { isColor: true,  repeat: [1.35, 1.35] });
const parquetNormal = loadPbrTex('conservatory_parquet_oak-n.webp', { isColor: false, repeat: [1.35, 1.35] });
const parquetRough  = loadPbrTex('conservatory_parquet_oak-r.webp', { isColor: false, repeat: [1.35, 1.35] });

const plasterAlbedo = loadPbrTex('conservatory_plaster_mold.webp',   { isColor: true,  repeat: [1, 1] });
const plasterNormal = loadPbrTex('conservatory_plaster_mold-n.webp', { isColor: false, repeat: [1, 1] });
const plasterRough  = loadPbrTex('conservatory_plaster_mold-r.webp', { isColor: false, repeat: [1, 1] });

// Helper: Upgrade lightmapped conservatory surfaces with WebP PBR + Analytic Round-Edge Bevels + Live C++ 3-Bounce GI!
function enhanceConservatoryWebPMaterial(mat, giUniforms, opts = {}) {
  const roundEdgeRadius = opts.roundEdgeRadius ?? 0.0;
  const edgeWearStrength = opts.edgeWearStrength ?? 0.08;
  const giBoost = opts.giBoost ?? 1.55;
  const aoSpecStrength = opts.aoSpecStrength ?? 0.65;
  const parquetFloorLift = opts.parquetFloorLift ?? 0.0;
  const cacheTag = opts.cacheKey ?? 'cdl-webp-gi';

  mat.customProgramCacheKey = () => `${cacheTag}-v2`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGiIrradiance = giUniforms.uGiIrradiance;
    shader.uniforms.uGiDirection  = giUniforms.uGiDirection;
    shader.uniforms.uGiIntensity  = giUniforms.uGiIntensity;
    shader.uniforms.uHasGI        = giUniforms.uHasGI;
    shader.uniforms.uRoundEdgeRadius = { value: roundEdgeRadius };
    shader.uniforms.uEdgeWearStrength = { value: edgeWearStrength };
    shader.uniforms.uGiBoost      = { value: giBoost };
    shader.uniforms.uAoSpecStr    = { value: aoSpecStrength };
    shader.uniforms.uFloorLift    = { value: parquetFloorLift };

    const useMargins = roundEdgeRadius > 0.0001;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 uv2;
        ${useMargins ? 'attribute vec4 aMargins;\nvarying vec4 vAlMargins;' : ''}
        varying vec2 vGiUv2;
        varying vec3 vGiWorldPos;
        varying vec3 vGiWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vGiUv2 = uv2;
        vGiWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vGiWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        ${useMargins ? 'vAlMargins = aMargins;' : ''}`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGiIntensity;
        uniform float uHasGI;
        uniform float uRoundEdgeRadius;
        uniform float uEdgeWearStrength;
        uniform float uGiBoost;
        uniform float uAoSpecStr;
        uniform float uFloorLift;
        varying vec2 vGiUv2;
        varying vec3 vGiWorldPos;
        varying vec3 vGiWorldNormal;
        ${useMargins ? 'varying vec4 vAlMargins;' : ''}
        ${GLSL_SAMPLE_GI_LIGHTMAP}
        ${useMargins ? GLSL_ROUND_EDGE : ''}`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${useMargins ? `
        {
          vec3 alWorldN = normalize(vec3(
            dot(viewMatrix[0].xyz, normal),
            dot(viewMatrix[1].xyz, normal),
            dot(viewMatrix[2].xyz, normal)
          ));
          float alEdgeWear = 0.0;
          alWorldN = cdlEvalRoundEdge(alWorldN, vGiWorldNormal, vGiWorldPos, vAlMargins, uRoundEdgeRadius, alEdgeWear);
          if (alEdgeWear > 0.001) {
            diffuseColor.rgb *= (1.0 + alEdgeWear * uEdgeWearStrength);
            roughnessFactor = max(0.10, roughnessFactor - alEdgeWear * 0.09);
          }
          normal = normalize((viewMatrix * vec4(alWorldN, 0.0)).xyz);
        }` : ''}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec3 giGeomN = normalize(gl_FrontFacing ? vGiWorldNormal : -vGiWorldNormal);
          vec3 giBumpWorldN = normalize(vec3(
            dot(viewMatrix[0].xyz, normal),
            dot(viewMatrix[1].xyz, normal),
            dot(viewMatrix[2].xyz, normal)
          ));
          float giBakedAO = 1.0;
          vec3 giIrrad = sampleGILightmap(vGiUv2, giGeomN, giBumpWorldN, giBakedAO);
          float giActive = uGiIntensity * uHasGI;

          // Smoothly lift old oversized baker-proxy floor footprint slightly so sculpted Steinway real shadow dominates
          if (uFloorLift > 0.01) {
            giBakedAO = mix(giBakedAO, max(giBakedAO, 0.72), uFloorLift);
            giIrrad = max(giIrrad, vec3(0.065, 0.088, 0.145) * uFloorLift);
          }

          vec3 giBounceDiff = (diffuseColor.rgb * (1.0 - metalnessFactor) / 3.14159265) * giIrrad * giActive * uGiBoost;
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * mix(0.24, mix(0.34, 0.88, giBakedAO), giActive) + giBounceDiff;

          float giLumLift = clamp(dot(giIrrad, vec3(0.2126, 0.7152, 0.0722)) * 1.45, 0.25, 1.35);
          reflectedLight.indirectSpecular *= mix(0.22, mix(1.0 - uAoSpecStr, 1.0, giBakedAO) * mix(0.62, 1.0, giLumLift), giActive);
        }`
      );
  };
  mat.needsUpdate = true;
}

// Helper: Remap UVs on Haussmann plaster walls so conservatory_plaster_mold.webp's tall molded panels
// span cleanly from dado wainscot (-0.15) to entablature cornice (+4.18) with zero misplaced dado stripes!
function remapHaussmannPlasterUVs(geo, mode = 'wall') {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return;

  const yBot = CONSERVATORY_CONFIG.wainscotTopY; // -0.15
  const yTop = CONSERVATORY_CONFIG.corniceBotY;  //  4.18
  const ySpan = Math.max(0.1, yTop - yBot);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm ? Math.abs(norm.getY(i)) : 0;

    if (mode === 'wall' && ny < 0.72 && y >= yBot - 0.15 && y <= yTop + 0.15) {
      const nx = norm ? Math.abs(norm.getX(i)) : 0;
      const horiz = nx > 0.5 ? z : x;
      const u = horiz * 0.245;
      const t = THREE.MathUtils.clamp((y - yBot) / ySpan, 0.0, 1.0);
      // Map vertical wall strictly onto the tall upper molded plaster boiserie panels (v: 0.355..0.985)
      const v = 0.355 + t * 0.630;
      uv.setXY(i, u, v);
    } else {
      // Aged mineral limestone plaster field for pilasters, cornices, soffits & clerestory
      const u0 = uv.getX(i);
      const v0 = uv.getY(i);
      const uMapped = 0.14 + (((u0 * 0.45) % 1 + 1) % 1) * 0.22;
      const vMapped = 0.44 + (((v0 * 0.45) % 1 + 1) % 1) * 0.46;
      uv.setXY(i, uMapped, vMapped);
    }
  }
  uv.needsUpdate = true;
}

// Build & Assign Upgraded Conservatory WebP PBR + RoundEdge + C++ GI Materials
const upgradedParquetMat = new THREE.MeshPhysicalMaterial({
  map: parquetAlbedo,
  normalMap: parquetNormal,
  normalScale: new THREE.Vector2(0.85, 0.85),
  roughnessMap: parquetRough,
  roughness: 0.62,
  metalness: 0.04,
  color: new THREE.Color(0xcab69c),
  clearcoat: 0.32,
  clearcoatRoughness: 0.24,
  envMapIntensity: 1.15
});
enhanceConservatoryWebPMaterial(upgradedParquetMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-parquet',
  giBoost: 1.62,
  aoSpecStrength: 0.52,
  parquetFloorLift: 0.65
});

const upgradedWainscotMat = new THREE.MeshStandardMaterial({
  map: parquetAlbedo,
  normalMap: parquetNormal,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughnessMap: parquetRough,
  roughness: 0.58,
  metalness: 0.04,
  color: new THREE.Color(0x5d412d),
  envMapIntensity: 0.85
});
enhanceConservatoryWebPMaterial(upgradedWainscotMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-wainscot',
  roundEdgeRadius: 0.014,
  edgeWearStrength: 0.16,
  giBoost: 1.68,
  aoSpecStrength: 0.72
});

const upgradedPlasterMat = new THREE.MeshStandardMaterial({
  map: plasterAlbedo,
  normalMap: plasterNormal,
  normalScale: new THREE.Vector2(0.95, 0.95),
  roughnessMap: plasterRough,
  roughness: 0.88,
  metalness: 0.01,
  color: new THREE.Color(0xc9c5bc),
  envMapIntensity: 0.65
});
enhanceConservatoryWebPMaterial(upgradedPlasterMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-plaster',
  roundEdgeRadius: 0.012,
  edgeWearStrength: 0.10,
  giBoost: 1.68,
  aoSpecStrength: 0.68
});

const upgradedPilasterMat = new THREE.MeshStandardMaterial({
  map: plasterAlbedo,
  normalMap: plasterNormal,
  normalScale: new THREE.Vector2(0.75, 0.75),
  roughnessMap: plasterRough,
  roughness: 0.82,
  metalness: 0.02,
  color: new THREE.Color(0xc5c2ba),
  envMapIntensity: 0.72
});
enhanceConservatoryWebPMaterial(upgradedPilasterMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-pilaster',
  roundEdgeRadius: 0.016,
  edgeWearStrength: 0.14,
  giBoost: 1.70,
  aoSpecStrength: 0.70
});

const upgradedCorniceMat = new THREE.MeshStandardMaterial({
  map: plasterAlbedo,
  normalMap: plasterNormal,
  normalScale: new THREE.Vector2(0.70, 0.70),
  roughnessMap: plasterRough,
  roughness: 0.86,
  metalness: 0.01,
  color: new THREE.Color(0xb8b5ae),
  envMapIntensity: 0.62
});
enhanceConservatoryWebPMaterial(upgradedCorniceMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-cornice',
  roundEdgeRadius: 0.014,
  edgeWearStrength: 0.12,
  giBoost: 1.72,
  aoSpecStrength: 0.72
});

const upgradedCorniceDetailMat = new THREE.MeshStandardMaterial({
  map: plasterAlbedo,
  normalMap: plasterNormal,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughnessMap: plasterRough,
  roughness: 0.84,
  metalness: 0.01,
  color: new THREE.Color(0xb4b1aa)
});
enhanceMaterialWithSHProbes(upgradedCorniceDetailMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-dentil-sh',
  diffuseScale: 1.48,
  specScale: 0.22
});

// Apply upgraded materials & analytic round-edge margins onto the conservatory meshes
const meshUpgradeSpecs = [
  { name: 'conservatory_parquet',        mat: upgradedParquetMat,       bevel: false, remap: null },
  { name: 'conservatory_wainscot',       mat: upgradedWainscotMat,      bevel: true,  remap: null },
  { name: 'conservatory_plaster',        mat: upgradedPlasterMat,       bevel: true,  remap: 'wall' },
  { name: 'conservatory_pilaster',       mat: upgradedPilasterMat,      bevel: true,  remap: 'stone' },
  { name: 'conservatory_cornice',        mat: upgradedCorniceMat,       bevel: true,  remap: 'stone' },
  { name: 'conservatory_cornice_detail', mat: upgradedCorniceDetailMat, bevel: false, remap: 'stone' }
];

meshUpgradeSpecs.forEach(({ name, mat, bevel, remap }) => {
  const m = conservatory.rootGroup.getObjectByName(name);
  if (!m || !m.geometry) return;
  if (remap) remapHaussmannPlasterUVs(m.geometry, remap);
  if (bevel) applyRoundEdgeMargins(m.geometry);
  m.material = mat;
});

// Add clean iron skylight rafters overhead (since legacy conservatory_mullion was hidden)
{
  const skMat = new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.45, metalness: 0.72 });
  const skGroup = new THREE.Group();
  const skX0 = -5.6, skX1 = -0.4, skZ0 = -5.4, skZ1 = -1.2, ceilY = CONSERVATORY_CONFIG.ceilingY;
  for (let i = 0; i <= 4; i++) {
    const sx = skX0 + (i / 4) * (skX1 - skX0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, skZ1 - skZ0), skMat);
    bar.position.set(sx, ceilY + 0.05, (skZ0 + skZ1) * 0.5);
    skGroup.add(bar);
  }
  for (let j = 0; j <= 3; j++) {
    const sz = skZ0 + (j / 3) * (skZ1 - skZ0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(skX1 - skX0, 0.12, 0.08), skMat);
    bar.position.set((skX0 + skX1) * 0.5, ceilY + 0.05, sz);
    skGroup.add(bar);
  }
  scene.add(skGroup);
}

// ============================================================================
// 8. SHEER MOONLIT CONSERVATORY CURTAINS (engine/afterlight/scree-cloth.js)
// ============================================================================
const curtainGroup = new THREE.Group();
curtainGroup.name = 'moonlit_sheer_curtains';
scene.add(curtainGroup);

const curtainRodBrassMat = new THREE.MeshStandardMaterial({
  color: 0xc2984c,
  metalness: 0.90,
  roughness: 0.28
});
enhanceMaterialWithSHProbes(curtainRodBrassMat, conservatory.giUniforms, {
  cacheKey: 'cdl-curtain-rod-brass',
  diffuseScale: 1.15,
  specScale: 0.9
});

// Sheer ivory-silver backlit linen/silk material with organic French pleats, woven translucency & live wind billow
function createSheerCurtainMaterial(phaseOffset = 0) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xdce6f7),
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.85,
    sheenColor: new THREE.Color(0xb2d2ff),
    sheenRoughness: 0.42,
    transparent: true,
    opacity: 0.64,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  mat.customProgramCacheKey = () => `cdl-sheer-curtain-v2-${phaseOffset}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedShaderUniforms.uTime;
    shader.uniforms.uResonance = sharedShaderUniforms.uResonance;
    shader.uniforms.uPhase = { value: phaseOffset };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uResonance;
        uniform float uPhase;
        varying vec2 vCurtainUv;
        varying vec3 vCurtainWorldPos;
        varying vec3 vCurtainWorldN;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Hang anchored cleanly at top rod (uv.y == 1.0), billowing gently downward in lunar draft
        float drape = pow(clamp(1.0 - uv.y, 0.0, 1.0), 1.35);
        float breeze1 = sin(uTime * 0.68 + position.x * 2.2 + position.y * 0.72 + uPhase) * 0.11;
        float breeze2 = cos(uTime * 1.12 - position.y * 1.35 + uPhase * 1.7) * 0.05;
        transformed.z += (breeze1 + breeze2) * drape * (1.0 + uResonance * 0.35);
        transformed.x += sin(uTime * 0.54 + position.y * 0.85 + uPhase) * 0.045 * drape;
        vCurtainUv = uv;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vCurtainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vCurtainWorldN = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uResonance;
        varying vec2 vCurtainUv;
        varying vec3 vCurtainWorldPos;
        varying vec3 vCurtainWorldN;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Subtle sheer voile linen weave & denser optical thickness along gathered pleat ridges
        float pleatWave = 0.5 + 0.5 * cos(vCurtainUv.x * 31.4159265);
        float weave = 0.94 + 0.06 * sin(vCurtainUv.x * 260.0) * sin(vCurtainUv.y * 420.0);
        diffuseColor.rgb *= weave * mix(0.84, 1.06, pleatWave);
        // Taper sheer opacity slightly at outer window-facing edge for gossamer moonlight bleed
        float edgeSoft = smoothstep(0.0, 0.08, vCurtainUv.x) * smoothstep(1.0, 0.92, vCurtainUv.x);
        diffuseColor.a *= mix(0.46, 1.12, pleatWave) * (0.68 + 0.32 * edgeSoft);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Translucent silver-blue moonlight transmission through sheer pleated silk folds
        vec3 cV = normalize(cameraPosition - vCurtainWorldPos);
        vec3 cN = normalize(gl_FrontFacing ? vCurtainWorldN : -vCurtainWorldN);
        float rim = pow(1.0 - abs(dot(cN, cV)), 1.9);
        float pleatRim = 0.5 + 0.5 * cos(vCurtainUv.x * 31.4159265);
        float winBand = smoothstep(-1.45, 0.25, vCurtainWorldPos.y) * smoothstep(4.2, 2.3, vCurtainWorldPos.y);
        totalEmissiveRadiance += vec3(0.16, 0.25, 0.44) * (0.20 + rim * 1.15 + pleatRim * 0.22) * (0.42 + 0.58 * winBand) * (0.95 + uResonance * 0.22);`
      );
  };
  return mat;
}

// Mount antique brass drapery rod spanning the central hero arched French window bay
{
  const rodY = 4.02;
  const rodZ = -7.04;
  const rodSpan = 3.65;
  const rodCenterX = -1.05; // Centered on Back Window 2

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, rodSpan, 12), curtainRodBrassMat);
  rod.rotation.z = Math.PI * 0.5;
  rod.position.set(rodCenterX, rodY, rodZ);
  curtainGroup.add(rod);

  [-1, 1].forEach((side) => {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), curtainRodBrassMat);
    finial.position.set(rodCenterX + side * (rodSpan * 0.5 + 0.04), rodY, rodZ);
    curtainGroup.add(finial);
    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.36, 8), curtainRodBrassMat);
    bracket.rotation.x = Math.PI * 0.5;
    bracket.position.set(rodCenterX + side * (rodSpan * 0.45), rodY, rodZ - 0.18);
    curtainGroup.add(bracket);
  });

  // 2 Tall Gently Swaying Sheer Moonlit Conservatory Curtains with authentic French pleats & gathered tiebacks!
  const curtainSpecs = [
    { x: -2.42, side: -1, wind: [ 0.38, 0.0, 0.72], seed: 1890, phase: 0.0 },
    { x:  0.32, side:  1, wind: [-0.30, 0.0, 0.64], seed: 1905, phase: 2.1 }
  ];

  curtainSpecs.forEach((cs, idx) => {
    const curtainMesh = createSimulatedBanner({
      name: `conservatory_sheer_curtain_${idx + 1}`,
      width: 1.24,
      height: 5.44, // hangs from y=4.02 down to y=-1.42 (just skimming parquet at -1.55)
      segX: 30,
      segY: 48,
      pinMode: 'rings',
      sag: 0.16,
      tearDepth: 0.0,
      wind: cs.wind,
      steps: 180,
      seed: cs.seed,
      castShadow: false,
      receiveShadow: true,
      material: createSheerCurtainMaterial(cs.phase)
    });

    // Sculpt authentic deep vertical Parisian French pleats & gentle mid-height pilaster tieback gather!
    const pos = curtainMesh.geometry.attributes.position;
    const uv = curtainMesh.geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i); // 1 at top rod, 0 at floor hem
      let x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i);

      // Deep tailored accordion pleats (5 full folds across each panel)
      const pleatZ = Math.cos(u * Math.PI * 10.0) * (0.078 + 0.032 * (1.0 - v));
      // Graceful Parisian conservatory tieback waist pulling inner window edge toward the flanking pilaster
      const waist = Math.exp(-Math.pow((v - 0.36) / 0.24, 2.0));
      const gatherPull = cs.side * waist * 0.24 * (cs.side < 0 ? u : (1.0 - u));
      // Soft floor-skimming outward billow at bottom hem
      const hemBell = Math.pow(Math.max(0, 0.32 - v) / 0.32, 1.8) * 0.14;

      x = x * (1.0 - waist * 0.26) + gatherPull;
      z = z + pleatZ + hemBell;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    curtainMesh.geometry.computeVertexNormals();

    curtainMesh.position.set(cs.x, rodY - 0.02, rodZ + 0.06);
    curtainMesh.renderOrder = 3;
    curtainGroup.add(curtainMesh);

    // Delicate gilded brass tieback cord wrapping the gathered waist
    const cordY = rodY - 5.44 * (1.0 - 0.36);
    const tieCord = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.012, 8, 20, Math.PI * 1.1),
      curtainRodBrassMat
    );
    tieCord.position.set(cs.x + cs.side * 0.22, cordY, rodZ + 0.10);
    tieCord.rotation.x = Math.PI * 0.5;
    tieCord.rotation.z = cs.side < 0 ? -0.4 : Math.PI - 0.4;
    curtainGroup.add(tieCord);
  });
}

// ============================================================================
// 9. ANIMATED CANDLE FLAME SYSTEM + FLUTED CONSERVATORY PEDESTALS
// ============================================================================
const candleFlameMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  uniforms: {
    uTime: sharedShaderUniforms.uTime
  },
  vertexShader: /* glsl */`
    uniform float uTime;
    varying vec2 vUv;
    varying float vSeed;
    void main() {
      vUv = uv;
      vec3 wpOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vSeed = wpOrigin.x * 3.7 + wpOrigin.z * 5.3;
      vec3 pos = position;
      float sway = (sin(uTime * 6.8 + vSeed) * 0.008 + sin(uTime * 13.4 + vSeed * 2.1) * 0.004) * uv.y;
      pos.x += sway;
      pos.y *= 0.94 + 0.08 * sin(uTime * 9.2 + vSeed * 1.4);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      p.x *= 1.42;
      float teardrop = length(vec2(p.x, (p.y + 0.14) * (p.y > -0.14 ? 0.84 : 1.38)));
      float outer = smoothstep(0.92, 0.14, teardrop);
      float core  = smoothstep(0.46, 0.0, length(p - vec2(0.0, -0.18)));
      // Linear HDR warm tungsten flame (> 1.2 triggers delicate Afterlight bloom!)
      vec3 col = mix(vec3(1.85, 0.62, 0.09), vec3(2.95, 2.05, 0.88), core);
      float alpha = clamp(outer * 0.94, 0.0, 1.0);
      if (alpha < 0.02) discard;
      gl_FragColor = vec4(col, alpha);
    }
  `
});

const flamePlaneGeo = new THREE.PlaneGeometry(0.068, 0.125);
flamePlaneGeo.translate(0, 0.056, 0);

// Exact measured 5 candle wax wick positions in ornate_candelabra.glb local space
const CANDELABRA_WICK_TIPS = [
  [ 0.0008, 0.779,  0.0003],
  [ 0.2161, 0.726,  0.0000],
  [ 0.0005, 0.703, -0.2143],
  [-0.2142, 0.719,  0.0001],
  [ 0.0005, 0.695,  0.2151]
];

const pedestalWoodMat = new THREE.MeshPhysicalMaterial({
  map: parquetAlbedo,
  normalMap: parquetNormal,
  normalScale: new THREE.Vector2(0.45, 0.45),
  roughness: 0.34,
  metalness: 0.04,
  clearcoat: 0.48,
  clearcoatRoughness: 0.18,
  color: new THREE.Color(0x221711)
});
enhanceMaterialWithSHProbes(pedestalWoodMat, conservatory.giUniforms, {
  cacheKey: 'cdl-pedestal-wood-sh',
  diffuseScale: 0.85,
  specScale: 0.55
});

const pedestalBrassTrimMat = new THREE.MeshStandardMaterial({
  color: 0xc99c4e,
  metalness: 0.92,
  roughness: 0.24
});
enhanceMaterialWithSHProbes(pedestalBrassTrimMat, conservatory.giUniforms, {
  cacheKey: 'cdl-pedestal-brass-sh',
  diffuseScale: 1.1,
  specScale: 1.0
});

function buildSculptedPedestal(height = 1.15, topRadius = 0.24) {
  const g = new THREE.Group();

  const baseGeo = new THREE.BoxGeometry(topRadius * 2.25, 0.14, topRadius * 2.25);
  applyRoundEdgeMargins(baseGeo);
  const base = new THREE.Mesh(baseGeo, pedestalWoodMat);
  base.position.y = 0.07;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const plinthGeo = new THREE.CylinderGeometry(topRadius * 0.72, topRadius * 0.98, 0.14, 16);
  const plinth = new THREE.Mesh(plinthGeo, pedestalWoodMat);
  plinth.position.y = 0.21;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const shaftH = Math.max(0.25, height - 0.44);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(topRadius * 0.56, topRadius * 0.66, shaftH, 16), pedestalWoodMat);
  shaft.position.y = 0.28 + shaftH * 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  // Brass collar rings
  [0.29, height - 0.16].forEach((ry) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(topRadius * 0.63, 0.016, 10, 24), pedestalBrassTrimMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = ry;
    g.add(ring);
  });

  const capGeo = new THREE.BoxGeometry(topRadius * 2.05, 0.12, topRadius * 2.05);
  applyRoundEdgeMargins(capGeo);
  const cap = new THREE.Mesh(capGeo, pedestalWoodMat);
  cap.position.y = height - 0.06;
  cap.castShadow = true;
  cap.receiveShadow = true;
  g.add(cap);

  return g;
}

// ============================================================================
// 10. STEINWAY MODEL D RIG + FLUSH 88 INTERACTIVE PLAYABLE PIANO KEYS
// ============================================================================
// All piano geometry & 88 playable keys live inside `pianoRig` in exact Blender GLB metric units:
//   - Base casters at local Y = 0.000 -> world Y = floorY (-1.55)
//   - Recessed keybed floor at exact local Y = 0.730
//   - Cheek block inner walls at local X = [-0.651, +0.651] (1.302m clear)
//   - Fallboard face at Z = 0.737, rear red felt Z = [0.732, 0.752]
//   - Front keyslip inner edge at Z = 1.068 (top Y = 0.759), front red felt Z = [1.062, 1.070]
const pianoRig = new THREE.Group();
pianoRig.name = 'steinway_model_d_rig';
pianoRig.position.set(0.0, floorY, PIANO_POS_Z);
pianoRig.scale.setScalar(PIANO_SCALE);
scene.add(pianoRig);

// Custom Rich Steinway Model D Materials (applied to concert_grand_piano.glb submeshes!)
// 1. Deep rich satin-gloss obsidian lacquer (roughness 0.15, clearcoat 0.94, clearcoatRoughness 0.075 — never grey!)
const pianoEbonyLacquerMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0x020305),
  roughness: 0.15,
  metalness: 0.04,
  specularIntensity: 0.92,
  clearcoat: 0.94,
  clearcoatRoughness: 0.075,
  envMapIntensity: 1.38
});
pianoEbonyLacquerMat.customProgramCacheKey = () => 'cdl-steinway-ebony-v2';
pianoEbonyLacquerMat.onBeforeCompile = (shader) => {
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
      float cdlFres = pow(1.0 - clamp(dot(cdlN, cdlV), 0.0, 1.0), 3.6);
      // Whisper-subtle lunar sheen on obsidian lacquer bevels & harmonic golden reflection near active keys
      vec3 moonEdge = vec3(0.28, 0.42, 0.72) * cdlFres * 0.032;
      float nearKeys = smoothstep(-0.75, -0.30, vCdlWorldPos.y) * smoothstep(0.35, -0.35, vCdlWorldPos.y)
                     * smoothstep(-0.95, -0.35, vCdlWorldPos.z);
      float noteGlowX = exp(-pow((vCdlWorldPos.x - uLastNoteX) * 1.4, 2.0));
      vec3 keyReflect = vec3(0.92, 0.74, 0.42) * noteGlowX * nearKeys * uResonance * 0.16;
      totalEmissiveRadiance += moonEdge + keyReflect;`
    );
};
enhanceMaterialWithSHProbes(pianoEbonyLacquerMat, conservatory.giUniforms, {
  cacheKey: 'cdl-steinway-ebony-sh',
  diffuseScale: 0.10,
  specScale: 0.34,
  clearcoatScale: 0.28
});

// 2. Cast-iron burnished Steinway bronze-gold harp with procedural hammered micro-grain
const pianoGoldHarpMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0xcfa14b),
  metalness: 0.92,
  roughness: 0.24,
  clearcoat: 0.38,
  clearcoatRoughness: 0.15,
  envMapIntensity: 1.35
});
pianoGoldHarpMat.customProgramCacheKey = () => 'cdl-steinway-gold-harp-v2';
pianoGoldHarpMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vCdlWorldPos;\nvarying vec3 vCdlViewPos;`)
    .replace('#include <project_vertex>', `#include <project_vertex>\nvCdlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCdlViewPos = -mvPosition.xyz;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vCdlWorldPos;\nvarying vec3 vCdlViewPos;\n${CDL_NOISE_GLSL}`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 brassP = vCdlWorldPos.xz * 7.5 + vec2(vCdlWorldPos.y * 5.2);
      float d1 = cdlHammerVoronoi(brassP);
      float d2 = cdlNoise(brassP * 5.0);
      float cdlBrassH = d1 * 0.78 + d2 * 0.22;
      vec3 patina = vec3(0.48, 0.33, 0.12);
      vec3 burnish = vec3(0.88, 0.69, 0.33);
      diffuseColor.rgb = mix(patina, burnish, smoothstep(0.18, 0.85, cdlBrassH));`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = clamp(0.16 + (1.0 - cdlBrassH) * 0.22, 0.14, 0.42);`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal = normalize(normal - 0.042 * cdlSurfGrad(cdlBrassH, -vCdlViewPos, normal));`
    );
};
enhanceMaterialWithSHProbes(pianoGoldHarpMat, conservatory.giUniforms, {
  cacheKey: 'cdl-steinway-harp-sh',
  diffuseScale: 1.35,
  specScale: 1.35,
  clearcoatScale: 0.22
});

// 3. Taut steel & copper-wound concert strings
const pianoStringsMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color(0xdcc192),
  metalness: 0.96,
  roughness: 0.17,
  envMapIntensity: 1.4
});
enhanceMaterialWithSHProbes(pianoStringsMat, conservatory.giUniforms, {
  cacheKey: 'cdl-steinway-strings-sh',
  diffuseScale: 1.2,
  specScale: 1.3
});

// 4. Plush crimson Steinway wool felt (keybed rail, hitch-pin rail & damper heads)
const pianoRedFeltMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0x6e0b16),
  roughness: 0.93,
  metalness: 0.0,
  sheen: 0.65,
  sheenColor: new THREE.Color(0xb02232),
  sheenRoughness: 0.72
});
enhanceMaterialWithSHProbes(pianoRedFeltMat, conservatory.giUniforms, {
  cacheKey: 'cdl-steinway-felt-sh',
  diffuseScale: 1.35,
  specScale: 0.12
});

// 5. Polished concert brass pedals, hinges, lid prop & floor casters
const pianoBrassMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color(0xe4bc5a),
  metalness: 0.96,
  roughness: 0.15,
  envMapIntensity: 1.45
});
enhanceMaterialWithSHProbes(pianoBrassMat, conservatory.giUniforms, {
  cacheKey: 'cdl-steinway-brass-sh',
  diffuseScale: 1.25,
  specScale: 1.38
});

// 6. Warm varnished Sitka spruce soundboard with diagonal acoustic grain
const pianoSpruceMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0x9b622b),
  roughness: 0.30,
  metalness: 0.02,
  clearcoat: 0.78,
  clearcoatRoughness: 0.12,
  envMapIntensity: 1.0
});
pianoSpruceMat.customProgramCacheKey = () => 'cdl-steinway-spruce-v2';
pianoSpruceMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vCdlWorldPos;\nvarying vec3 vCdlViewPos;`)
    .replace('#include <project_vertex>', `#include <project_vertex>\nvCdlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCdlViewPos = -mvPosition.xyz;`);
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
      vec2 sp = mat2(0.95, -0.31, 0.31, 0.95) * vCdlWorldPos.xz;
      float warp = cdlFbm(vec2(sp.x * 1.1, sp.y * 2.4)) * 0.42;
      float rings = sin((sp.y * 38.0 + warp * 10.0) + sin(sp.x * 1.6) * 1.2);
      float fineG = sin(sp.y * 120.0 + warp * 18.0) * 0.30;
      float cdlGrain = 0.5 + 0.35 * rings + 0.15 * fineG;
      vec3 darkRing = vec3(0.22, 0.11, 0.038);
      vec3 warmSpruce = vec3(0.56, 0.32, 0.125);
      diffuseColor.rgb = mix(darkRing, warmSpruce, smoothstep(0.15, 0.88, cdlGrain));`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal = normalize(normal - 0.030 * cdlSurfGrad(cdlGrain, -vCdlViewPos, normal));`
    );
};
enhanceMaterialWithSHProbes(pianoSpruceMat, conservatory.giUniforms, {
  cacheKey: 'cdl-steinway-spruce-sh',
  diffuseScale: 1.65,
  specScale: 0.55,
  clearcoatScale: 0.25
});

// Debussy Clair de Lune open parchment sheet music resting flush on the GLB's sculpted music desk!
function createDebussySheetMusic() {
  const scoreCanvas = document.createElement('canvas');
  scoreCanvas.width = 768;
  scoreCanvas.height = 384;
  const ctx = scoreCanvas.getContext('2d');

  // Warm aged Parisian cream parchment
  const paperGrad = ctx.createLinearGradient(0, 0, 768, 384);
  paperGrad.addColorStop(0, '#e8dec9');
  paperGrad.addColorStop(0.5, '#efe6d4');
  paperGrad.addColorStop(1, '#dfd3bc');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, 768, 384);

  // Subtle book center spine fold shadow
  const spineGrad = ctx.createLinearGradient(354, 0, 414, 0);
  spineGrad.addColorStop(0, 'rgba(32, 22, 14, 0)');
  spineGrad.addColorStop(0.5, 'rgba(32, 22, 14, 0.34)');
  spineGrad.addColorStop(1, 'rgba(32, 22, 14, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(354, 0, 60, 384);

  // Title engraving on left page
  ctx.fillStyle = 'rgba(36, 28, 20, 0.72)';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Clair de Lune', 192, 42);
  ctx.font = '11px Georgia, serif';
  ctx.fillText('CLAUDE DEBUSSY', 576, 40);

  // Crisp engraved staves & Debussy 9/8 arpeggio notation
  ctx.strokeStyle = 'rgba(40, 32, 24, 0.48)';
  ctx.fillStyle = 'rgba(32, 24, 18, 0.72)';
  ctx.lineWidth = 1.0;
  for (let page = 0; page < 2; page++) {
    const ox = page === 0 ? 40 : 422;
    for (let st = 0; st < 5; st++) {
      const oy = 68 + st * 58;
      for (let ln = 0; ln < 5; ln++) {
        ctx.beginPath();
        ctx.moveTo(ox, oy + ln * 5);
        ctx.lineTo(ox + 302, oy + ln * 5);
        ctx.stroke();
      }
      for (let n = 0; n < 14; n++) {
        const nx = ox + 16 + n * 20 + ((st * 5 + n * 3) % 4);
        const ny = oy + ((st * 11 + n * 7) % 20);
        ctx.beginPath();
        ctx.ellipse(nx, ny, 3.6, 2.5, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(nx + 3.2, ny);
        ctx.lineTo(nx + 3.2, ny - 14);
        ctx.stroke();
      }
    }
  }

  const scoreTex = new THREE.CanvasTexture(scoreCanvas);
  scoreTex.colorSpace = THREE.SRGBColorSpace;
  scoreTex.anisotropy = maxAniso;

  const scoreMat = new THREE.MeshStandardMaterial({
    map: scoreTex,
    roughness: 0.86,
    metalness: 0.0,
    emissive: new THREE.Color(0x4a2f14),
    emissiveIntensity: 0.16,
    side: THREE.DoubleSide
  });
  enhanceMaterialWithSHProbes(scoreMat, conservatory.giUniforms, {
    cacheKey: 'cdl-score-sheet-sh',
    diffuseScale: 1.35,
    specScale: 0.12
  });

  // Gently open-curved 2-page parchment resting on GLB's sculpted music desk (X: ±0.46, Y: 0.98..1.27, Z: 0.48..0.60)
  const geo = new THREE.PlaneGeometry(0.58, 0.25, 16, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const fold = Math.sin(Math.abs(x / 0.29) * Math.PI) * 0.014;
    pos.setZ(i, fold);
  }
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, scoreMat);
  mesh.position.set(0.0, 1.118, 0.556);
  mesh.rotation.x = -0.34;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
pianoRig.add(createDebussySheetMusic());

// ============================================================================
// 10B. ALL 88 INTERACTIVE PLAYABLE KEYS FLUSH INSIDE Y=0.730m RECESSED KEYBED
// ============================================================================
const FIRST_MIDI = 21; // A0 (Full 88-key Steinway Model D!)
const LAST_MIDI  = 108; // C8

function isBlackMidi(midi) {
  const m = midi % 12;
  return m === 1 || m === 3 || m === 6 || m === 8 || m === 10;
}

let totalWhiteKeys = 0;
for (let m = FIRST_MIDI; m <= LAST_MIDI; m++) {
  if (!isBlackMidi(m)) totalWhiteKeys++;
} // 52 white keys + 36 black keys = 88 keys

// Measured Steinway GLB Keybed Recess:
//   X clear: [-0.651, +0.651] (1.302m), red felt span: [-0.640, +0.640] (1.280m)
//   Y floor: 0.730m, front keyslip top: 0.759m, rear felt top: 0.746m
//   Z clear: rear fallboard 0.737m (felt 0.752m) .. front keyslip inner 1.068m (front felt 1.062m)
const KEYBOARD_SPAN_M = 1.276;
const WHITE_PITCH_M   = KEYBOARD_SPAN_M / totalWhiteKeys; // ~0.02454m (true Steinway pitch!)
const WHITE_KEY_W     = WHITE_PITCH_M - 0.0020;           // 0.02254m with crisp 2mm shadow gap
const WHITE_KEY_H     = 0.036;                            // bottom Y=0.741 (tucked in keyslip), top Y=0.777 (+18mm proud!)
const WHITE_KEY_L     = 0.314;                            // Z=0.746 .. 1.060 (flush between rear felt & front keyslip!)
const KEY_PIVOT_Z     = 0.746;
const WHITE_KEY_Y     = 0.759;

const BLACK_KEY_W     = 0.0138;
const BLACK_KEY_H     = 0.029;                            // bottom Y=0.766, top Y=0.795 (+18mm above white key tops!)
const BLACK_KEY_L     = 0.196;                            // Z=0.746 .. 0.942
const BLACK_KEY_Y     = 0.7805;

const startX = -KEYBOARD_SPAN_M * 0.5 + WHITE_PITCH_M * 0.5;

const keyMap = new Map();
const interactableKeyMeshes = [];

// Sculpted crisp white ivory key geometry (origin at balance pivot Z=0, extends to +Z)
const whiteKeyGeo = new THREE.BoxGeometry(WHITE_KEY_W, WHITE_KEY_H, WHITE_KEY_L);
whiteKeyGeo.translate(0, 0, WHITE_KEY_L * 0.5);

// Sculpted tapered satin-ebony black key geometry (slight front bevel & top taper catching moonlight!)
function createBlackKeyGeometry(w, h, l) {
  const geo = new THREE.BoxGeometry(w, h, l, 1, 1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Subtle top width taper (real Steinway ebony sharp profile)
    if (y > 0) {
      x *= 0.84;
      // Front chamfer slopes slightly backward at the nose
      if (z > l * 0.4) {
        z -= 0.010;
      }
    }
    pos.setXYZ(i, x, y, z + l * 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}
const blackKeyGeo = createBlackKeyGeometry(BLACK_KEY_W, BLACK_KEY_H, BLACK_KEY_L);

// Authentic Steinway black-key lateral micro-offsets for realism
const BLACK_OFFSET_BY_PC = { 1: -0.0014, 3: 0.0014, 6: -0.0018, 8: 0.0, 10: 0.0018 };

let whiteIndex = 0;
for (let midi = FIRST_MIDI; midi <= LAST_MIDI; midi++) {
  const black = isBlackMidi(midi);
  let xPos = 0;

  if (!black) {
    xPos = startX + whiteIndex * WHITE_PITCH_M;
    whiteIndex++;
  } else {
    const pcOffset = BLACK_OFFSET_BY_PC[midi % 12] || 0;
    xPos = startX + (whiteIndex - 1) * WHITE_PITCH_M + WHITE_PITCH_M * 0.5 + pcOffset;
  }

  // Warm natural bone ivory for white keys, deep satin ebony for sharps/flats
  const mat = new THREE.MeshPhysicalMaterial({
    color: black ? 0x0b0c10 : 0xebe5d8,
    roughness: black ? 0.34 : 0.18,
    metalness: black ? 0.02 : 0.02,
    specularIntensity: black ? 0.42 : 0.65,
    clearcoat: black ? 0.28 : 0.65,
    clearcoatRoughness: black ? 0.22 : 0.10,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0
  });
  enhanceMaterialWithSHProbes(mat, conservatory.giUniforms, {
    cacheKey: black ? 'cdl-sh-key-black-v2' : 'cdl-sh-key-white-v2',
    diffuseScale: black ? 0.55 : 1.38,
    specScale: black ? 0.28 : 0.36,
    clearcoatScale: black ? 0.10 : 0.20
  });

  const pivot = new THREE.Group();
  pivot.position.set(xPos, black ? BLACK_KEY_Y : WHITE_KEY_Y, KEY_PIVOT_Z);

  const keyMesh = new THREE.Mesh(black ? blackKeyGeo : whiteKeyGeo, mat);
  keyMesh.userData = { midi };
  keyMesh.castShadow = true;
  keyMesh.receiveShadow = true;
  pivot.add(keyMesh);
  pianoRig.add(pivot);
  interactableKeyMeshes.push(keyMesh);

  // Subtle responsive golden resonance shimmer string aligned inside the GLB's harp string plane!
  const t = (midi - FIRST_MIDI) / (LAST_MIDI - FIRST_MIDI);
  const strX0 = THREE.MathUtils.lerp(-0.56, 0.55, t);
  const strZ0 = 0.40;
  const strZ1 = THREE.MathUtils.lerp(-1.32, -0.06, Math.pow(t, 1.15));
  const strX1 = THREE.MathUtils.lerp(-0.52, 0.56, t);
  const dx = strX1 - strX0;
  const dz = strZ1 - strZ0;
  const strLen = Math.hypot(dx, dz);

  const stringGeo = new THREE.CylinderGeometry(0.0018, 0.0018, strLen, 5);
  stringGeo.rotateX(Math.PI * 0.5);
  const stringMat = new THREE.MeshBasicMaterial({
    color: 0xffd584,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const stringMesh = new THREE.Mesh(stringGeo, stringMat);
  stringMesh.position.set((strX0 + strX1) * 0.5, 0.876, (strZ0 + strZ1) * 0.5);
  stringMesh.rotation.y = Math.atan2(dx, dz);
  pianoRig.add(stringMesh);

  keyMap.set(midi, {
    midi,
    pivot,
    mesh: keyMesh,
    mat,
    stringMesh,
    stringMat,
    stringBaseX: (strX0 + strX1) * 0.5,
    isBlack: black,
    depress: 0,
    glow: 0,
    xPos,
    worldX: xPos * PIANO_SCALE
  });
}

// ============================================================================
// 11. LOAD VERIFIED BLENDER 4.5 GLB HERO ASSETS
// ============================================================================
const gltfLoader = new GLTFLoader();

// A. Steinway Model D 9-Foot Concert Grand Piano (16.3K tris)
const pianoGlbPromise = loadGLBQueued(gltfLoader, `${ASSET_MODEL_BASE}concert_grand_piano.glb`)
  .then((gltf) => {
    const model = gltf.scene;
    model.name = 'concert_grand_piano_glb';

    const matMap = {
      piano_ebony_lacquer:     pianoEbonyLacquerMat,
      piano_gold_harp:         pianoGoldHarpMat,
      piano_strings:           pianoStringsMat,
      piano_felt_red:          pianoRedFeltMat,
      piano_brass:             pianoBrassMat,
      piano_spruce_soundboard: pianoSpruceMat
    };

    model.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const matName = child.material?.name || '';
      if (matMap[matName]) {
        child.material = matMap[matName];
      }
    });

    pianoRig.add(model);
    loadTracker.modelsLoaded++;
  })
  .catch((err) => console.error('[Clair de Lune] Failed to load concert_grand_piano.glb:', err));

// B. Sculpted Arched Parisian French Windows (5.1K tris each — 3 back + 2 left bays!)
const windowsGlbPromise = loadGLBQueued(gltfLoader, `${ASSET_MODEL_BASE}conservatory_arch_window.glb`)
  .then((gltf) => {
    const template = gltf.scene;

    const windowWoodMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x281e17),
      roughness: 0.44,
      metalness: 0.04,
      envMapIntensity: 0.85
    });
    enhanceMaterialWithSHProbes(windowWoodMat, conservatory.giUniforms, {
      cacheKey: 'cdl-arch-win-wood-sh',
      diffuseScale: 1.35,
      specScale: 0.55
    });

    const sillStoneMat = new THREE.MeshStandardMaterial({
      map: plasterAlbedo,
      normalMap: plasterNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: new THREE.Color(0xc2bbb0),
      roughness: 0.78,
      metalness: 0.02
    });
    enhanceMaterialWithSHProbes(sillStoneMat, conservatory.giUniforms, {
      cacheKey: 'cdl-arch-win-stone-sh',
      diffuseScale: 1.55,
      specScale: 0.28
    });

    const windowGlassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xa6c8f2),
      roughness: 0.20,
      metalness: 0.04,
      reflectivity: 0.72,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
      envMapIntensity: 0.95
    });

    const winMatMap = {
      window_wood:  windowWoodMat,
      window_glass: windowGlassMat,
      sill_stone:   sillStoneMat
    };

    template.traverse((child) => {
      if (!child.isMesh) return;
      const mName = child.material?.name || '';
      if (winMatMap[mName]) child.material = winMatMap[mName];
      child.castShadow = mName !== 'window_glass';
      child.receiveShadow = mName !== 'window_glass';
    });

    const windowsGroup = new THREE.Group();
    windowsGroup.name = 'parisian_arched_french_windows';

    // 3 Tall Arched Parisian French Windows along the back conservatory wall (z = -7.40, interior +Z)
    CONSERVATORY_CONFIG.backWindows.forEach((win, i) => {
      const inst = template.clone(true);
      inst.name = `back_arch_window_${i + 1}`;
      // Exact architectural fit inside the 2.20m x 3.77m masonry arch opening (sillY=-0.15 .. crown=3.62)
      inst.scale.set(0.95, 0.765, 1.0);
      inst.position.set(win.cx, -0.25, win.z - 0.05);
      windowsGroup.add(inst);
    });

    // 2 Tall Arched Parisian French Windows along the left conservatory wall (x = -7.60, interior +X)
    CONSERVATORY_CONFIG.leftWindows.forEach((win, i) => {
      const inst = template.clone(true);
      inst.name = `left_arch_window_${i + 1}`;
      inst.scale.set(0.95, 0.765, 1.0);
      inst.rotation.y = Math.PI * 0.5;
      inst.position.set(win.x - 0.05, -0.25, win.cz);
      windowsGroup.add(inst);
    });

    scene.add(windowsGroup);
    loadTracker.modelsLoaded++;
  })
  .catch((err) => console.error('[Clair de Lune] Failed to load conservatory_arch_window.glb:', err));

// C. Ornate 5-Branch Brass Candelabras (3.8K tris each) with flickering HDR flames & warm pools
const candelabraGlbPromise = loadGLBQueued(gltfLoader, `${ASSET_MODEL_BASE}ornate_candelabra.glb`)
  .then((gltf) => {
    const template = gltf.scene;

    const antiqueBrassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xcfa14c),
      metalness: 0.92,
      roughness: 0.24,
      clearcoat: 0.25,
      clearcoatRoughness: 0.20,
      envMapIntensity: 1.35
    });
    enhanceMaterialWithSHProbes(antiqueBrassMat, conservatory.giUniforms, {
      cacheKey: 'cdl-candelabra-brass-sh',
      diffuseScale: 1.25,
      specScale: 1.25
    });

    const candleWaxMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xf3e8d2),
      roughness: 0.46,
      metalness: 0.0,
      emissive: new THREE.Color(0xff9b38),
      emissiveIntensity: 0.16
    });
    enhanceMaterialWithSHProbes(candleWaxMat, conservatory.giUniforms, {
      cacheKey: 'cdl-candelabra-wax-sh',
      diffuseScale: 1.3,
      specScale: 0.20
    });

    template.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const mName = child.material?.name || '';
      if (mName === 'brass_antique') child.material = antiqueBrassMat;
      else if (mName === 'candle_wax') child.material = candleWaxMat;
    });

    const candelabraGroup = new THREE.Group();
    candelabraGroup.name = 'ornate_brass_candelabras';

    // 3 Strategically Placed Candelabras framing the arched windows, left fluted pilaster & Steinway piano
    const placements = [
      // 1. Left conservatory fluted pilaster flanking the side arched French windows (clearly visible in Wide view!)
      { x: -5.35, z: -2.45, pedestalH: 1.18, scale: 1.38, rotY:  0.42, lightIntensity: 3.1, lightDist: 6.6, phase: 0.4 },
      // 2. Back-right arched window & conservatory plaster alcove flank
      { x:  3.05, z: -5.35, pedestalH: 1.22, scale: 1.42, rotY: -0.35, lightIntensity: 3.2, lightDist: 6.8, phase: 2.1 },
      // 3. Intimate piano-side sculpted guéridon illuminating the treble curve, gold harp & keys
      { x:  2.22, z: -1.35, pedestalH: 0.86, scale: 1.12, rotY: -0.62, lightIntensity: 2.5, lightDist: 5.8, phase: 4.0 }
    ];

    placements.forEach((p, idx) => {
      const stand = new THREE.Group();
      stand.name = `candelabra_station_${idx + 1}`;
      stand.position.set(p.x, floorY, p.z);

      const pedestal = buildSculptedPedestal(p.pedestalH, 0.22 * p.scale);
      stand.add(pedestal);

      const cand = template.clone(true);
      cand.position.y = p.pedestalH;
      cand.scale.setScalar(p.scale);
      cand.rotation.y = p.rotY;

      // Mount 5 flickering HDR candle flames precisely onto the 5 wax tips!
      CANDELABRA_WICK_TIPS.forEach(([wx, wy, wz]) => {
        for (let r = 0; r < 2; r++) {
          const flame = new THREE.Mesh(flamePlaneGeo, candleFlameMat);
          flame.position.set(wx, wy - 0.004, wz);
          flame.rotation.y = r * Math.PI * 0.5 + 0.35;
          cand.add(flame);
        }
      });

      stand.add(cand);
      candelabraGroup.add(stand);

      // Localized warm golden candle PointLight hovering gently over the 5 flames
      const lightY = floorY + p.pedestalH + 0.88 * p.scale;
      const pt = new THREE.PointLight(0xffad4c, p.lightIntensity, p.lightDist, 1.85);
      pt.position.set(p.x, lightY, p.z);
      scene.add(pt);
      candelabraLights.push({ light: pt, base: p.lightIntensity, phase: p.phase });
    });

    scene.add(candelabraGroup);
    loadTracker.modelsLoaded++;
  })
  .catch((err) => console.error('[Clair de Lune] Failed to load ornate_candelabra.glb:', err));

Promise.allSettled([pianoGlbPromise, windowsGlbPromise, candelabraGlbPromise]).then(() => {
  clairLoader.setProgress(0.96, 'Illuminating moonlit conservatory…');
  clairLoader.done();
});

// ============================================================================
// 12. FLOATING MOONLIT DUST MOTES & RISING HARMONIC NOTE PARTICLES
// ============================================================================
const DUST_COUNT = 340;
const dustPositions = new Float32Array(DUST_COUNT * 3);
const dustSizes = new Float32Array(DUST_COUNT);
const dustPhases = new Float32Array(DUST_COUNT);
const dustTints = new Float32Array(DUST_COUNT);

const moonRayProp = moonDirVec.clone().negate();
const dustOrigins = [
  new THREE.Vector3(-4.55, 2.35, -7.0),
  new THREE.Vector3(-1.05, 2.45, -7.0),
  new THREE.Vector3( 2.45, 2.35, -7.0),
  new THREE.Vector3(-7.20, 2.35, -4.15),
  new THREE.Vector3(-7.20, 2.25, -0.35)
];

for (let i = 0; i < DUST_COUNT; i++) {
  if (i < DUST_COUNT * 0.70) {
    const orig = dustOrigins[i % dustOrigins.length];
    const alongDist = 0.8 + Math.random() * 8.6;
    const spread = 0.85 + (alongDist / 9.0) * 1.25;
    dustPositions[i * 3]     = orig.x + moonRayProp.x * alongDist + (Math.random() - 0.5) * spread * 1.5;
    dustPositions[i * 3 + 1] = Math.max(-1.35, orig.y + moonRayProp.y * alongDist + (Math.random() - 0.5) * 1.45);
    dustPositions[i * 3 + 2] = orig.z + moonRayProp.z * alongDist + (Math.random() - 0.5) * spread * 1.4;
    dustTints[i] = 0.50 + Math.random() * 0.50;
  } else {
    dustPositions[i * 3]     = (Math.random() - 0.5) * 10.5;
    dustPositions[i * 3 + 1] = -0.9 + Math.random() * 4.8;
    dustPositions[i * 3 + 2] = -6.0 + Math.random() * 8.8;
    dustTints[i] = Math.random() * 0.42;
  }
  dustSizes[i] = 7.5 + Math.random() * 15.0;
  dustPhases[i] = Math.random() * Math.PI * 2.0;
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
      float t = uTime * 0.24 + aPhase;
      pos.x += sin(t * 1.05 + pos.y * 0.85) * 0.20;
      pos.y += cos(t * 0.68 + pos.x * 0.55) * 0.13 + uResonance * 0.06 * sin(aPhase * 2.3);
      pos.z += sin(t * 0.82 - pos.x * 0.48) * 0.18;

      vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
      float dist = max(1.4, -mvPos.z);
      gl_PointSize = clamp(aSize * uPixelRatio / dist, 1.3, 16.0);
      gl_Position = projectionMatrix * mvPos;

      vTwinkle = 0.36 + 0.64 * pow(0.5 + 0.5 * sin(uTime * 1.25 + aPhase * 3.1), 1.6);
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
      vec3 goldCol = vec3(1.0, 0.82, 0.48);
      vec3 moonCol = vec3(0.76, 0.88, 1.0);
      vec3 col = mix(goldCol, moonCol, vTint);
      float alpha = (softDisc * 0.40 + core * 0.46) * vTwinkle * (0.46 + uResonance * 0.32);
      gl_FragColor = vec4(col * (0.82 + core * 0.48), alpha);
    }
  `
});
const dustPoints = new THREE.Points(dustGeo, dustMat);
scene.add(dustPoints);

// Delicate Rising Harmonic Note Particles spawned gently above struck keys
const MAX_NOTE_MOTES = 72;
const noteMotePos = new Float32Array(MAX_NOTE_MOTES * 3);
const noteMoteLife = new Float32Array(MAX_NOTE_MOTES);
const noteMoteVel = [];
for (let i = 0; i < MAX_NOTE_MOTES; i++) {
  noteMotePos[i * 3 + 1] = -99;
  noteMoteLife[i] = 0;
  noteMoteVel.push({ x: 0, y: 0, z: 0 });
}
let nextNoteMote = 0;

const noteMoteGeo = new THREE.BufferGeometry();
noteMoteGeo.setAttribute('position', new THREE.BufferAttribute(noteMotePos, 3));
noteMoteGeo.setAttribute('aLife', new THREE.BufferAttribute(noteMoteLife, 1));

const noteMoteMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uPixelRatio: { value: cappedDpr }
  },
  vertexShader: /* glsl */`
    attribute float aLife;
    uniform float uPixelRatio;
    varying float vLife;
    void main() {
      vLife = aLife;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      float dist = max(0.8, -mvPos.z);
      gl_PointSize = clamp((10.0 + aLife * 14.0) * uPixelRatio / dist, 1.0, 22.0) * step(0.01, aLife);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: /* glsl */`
    varying float vLife;
    void main() {
      if (vLife <= 0.01) discard;
      float r = length(gl_PointCoord - vec2(0.5));
      if (r > 0.5) discard;
      float glow = smoothstep(0.5, 0.02, r);
      float alpha = glow * smoothstep(0.0, 0.25, vLife) * smoothstep(1.0, 0.55, vLife) * 0.72;
      vec3 col = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.84, 0.52), vLife);
      gl_FragColor = vec4(col * 1.15, alpha);
    }
  `
});
const noteMotePoints = new THREE.Points(noteMoteGeo, noteMoteMat);
noteMotePoints.frustumCulled = false;
scene.add(noteMotePoints);

function spawnNoteParticles(worldX, velocity) {
  const count = velocity > 0.5 ? 2 : 1;
  const worldKeyY = floorY + WHITE_KEY_Y * PIANO_SCALE + 0.05;
  const worldKeyZ = PIANO_POS_Z + 0.90 * PIANO_SCALE;
  for (let c = 0; c < count; c++) {
    const idx = nextNoteMote;
    nextNoteMote = (nextNoteMote + 1) % MAX_NOTE_MOTES;
    noteMotePos[idx * 3]     = worldX + (Math.random() - 0.5) * 0.05;
    noteMotePos[idx * 3 + 1] = worldKeyY;
    noteMotePos[idx * 3 + 2] = worldKeyZ + (Math.random() - 0.5) * 0.14;
    noteMoteLife[idx] = 1.0;
    noteMoteVel[idx].x = (Math.random() - 0.5) * 0.08;
    noteMoteVel[idx].y = 0.26 + Math.random() * 0.22;
    noteMoteVel[idx].z = -0.10 + (Math.random() - 0.5) * 0.08;
  }
}

let resonanceTarget = 0;

function triggerPianoKey(midi, velocity = 0.55, durationSec = 2.6, silent = false) {
  if (!silent) {
    pianoEngine.playNote(midi, velocity, durationSec);
  }

  const keyObj = keyMap.get(midi);
  if (keyObj) {
    keyObj.depress = 1.0;
    keyObj.glow = 1.0;
    resonanceTarget = Math.min(1.0, resonanceTarget + velocity * 0.52);
    sharedShaderUniforms.uLastNoteX.value = THREE.MathUtils.lerp(
      sharedShaderUniforms.uLastNoteX.value,
      keyObj.worldX,
      0.45
    );
    spawnNoteParticles(keyObj.worldX, velocity);
  }
}

// ============================================================================
// 13. SEQUENCER & MINIMALIST CONTROLS
// ============================================================================
let hasBegun = false;
let scoreIndex = 0;
let isPlayingScore = false;
let isTouchPerformMode = false;
let tempoMultiplier = 1.0;
let stepTimeout = null;
let lockCameraForVerify = false;

const whisperPrompt = document.getElementById('whisper-prompt');
const harmonicLabel = document.getElementById('harmonic-label');
const btnPlay = document.getElementById('btn-play');
const playLabel = document.getElementById('play-label');
const statusDot = document.getElementById('status-dot');
const btnMode = document.getElementById('btn-mode');
const btnCamera = document.getElementById('btn-camera');
const btnGI = document.getElementById('btn-gi');

function updateGIButtonUI(enabled) {
  if (!btnGI) return;
  btnGI.textContent = enabled ? 'GI: 3-Bounce' : 'GI: Direct';
  btnGI.classList.toggle('active', enabled);
}

function toggleGI() {
  const next = conservatory.setGIEnabled(!conservatory.state.giEnabled);
  updateGIButtonUI(next);
  return next;
}

if (btnGI) {
  btnGI.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleGI();
  });
}

window.__clairGI = {
  toggle: toggleGI,
  setEnabled: (v) => {
    const next = conservatory.setGIEnabled(v);
    updateGIButtonUI(next);
    return next;
  },
  isEnabled: () => conservatory.state.giEnabled,
  isLoaded: () => conservatory.state.giLoaded,
  getMeta: () => conservatory.state.meta
};

// Non-intrusive verification & QA hook
window.__clairVerify = {
  getLoadState: () => ({
    texturesLoaded: loadTracker.texturesLoaded,
    texturesTotal: loadTracker.texturesTotal,
    modelsLoaded: loadTracker.modelsLoaded,
    modelsTotal: loadTracker.modelsTotal,
    giLoaded: conservatory.state.giLoaded,
    keyCount: keyMap.size
  }),
  setView: (idx, instant = true) => {
    currentViewIdx = ((idx % CAMERA_VIEWS.length) + CAMERA_VIEWS.length) % CAMERA_VIEWS.length;
    if (instant) {
      lockCameraForVerify = true;
      const v = CAMERA_VIEWS[currentViewIdx];
      camera.position.copy(v.pos);
      currentLookAt.copy(v.look);
      camera.lookAt(currentLookAt);
    }
  },
  setCustomCamera: (px, py, pz, lx, ly, lz) => {
    lockCameraForVerify = true;
    camera.position.set(px, py, pz);
    currentLookAt.set(lx, ly, lz);
    camera.lookAt(currentLookAt);
  },
  hidePrompt: () => {
    if (whisperPrompt) {
      whisperPrompt.style.transition = 'none';
      whisperPrompt.style.opacity = '0';
      whisperPrompt.classList.add('fade-out');
    }
  },
  triggerChord: (notes = ['Db3', 'Ab3', 'F4', 'F5', 'Ab5']) => {
    notes.forEach((n) => triggerPianoKey(noteToMidi(n), 0.62, 2.8, true));
  }
};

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
  lockCameraForVerify = false;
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

// Raycasting for All 88 Playable 3D Piano Keys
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

  if (e.key === 'g' || e.key === 'G') {
    toggleGI();
    if (hasBegun && !e.shiftKey && e.key === 'g') {
      triggerPianoKey(KEYBOARD_TO_MIDI.g, 0.58, 2.6);
    }
    return;
  }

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
// 14. ANIMATION LOOP
// ============================================================================
const clock = new THREE.Clock();
const currentLookAt = new THREE.Vector3().copy(CAMERA_VIEWS[0].look);
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt;

  // Smooth harmonic resonance envelope
  resonanceTarget = Math.max(0, resonanceTarget - dt * 0.42);
  sharedShaderUniforms.uResonance.value = THREE.MathUtils.lerp(
    sharedShaderUniforms.uResonance.value,
    resonanceTarget,
    Math.min(1, dt * 4.5)
  );
  sharedShaderUniforms.uTime.value = elapsed;

  // Animate all 88 piano keys & vibrating golden harp resonance strings
  keyMap.forEach((k) => {
    k.depress = k.depress > 0.001 ? THREE.MathUtils.lerp(k.depress, 0, dt * 7.8) : 0;
    k.glow = k.glow > 0.001 ? THREE.MathUtils.lerp(k.glow, 0, dt * 2.2) : 0;

    // Realistic Steinway key dip cleanly inside the recessed Y=0.730m keybed (zero clipping!)
    k.pivot.rotation.x = k.depress * 0.040;

    // Subtle warm golden ivory/ebony reflection on struck key
    k.mat.emissive.setHex(0xdcb876);
    k.mat.emissiveIntensity = k.glow * 0.42;

    // Responsive harmonic shimmer string vibration above gold harp
    k.stringMat.opacity = k.glow * 0.90;
    k.stringMesh.position.x = k.stringBaseX + (k.glow > 0.04 ? Math.sin(elapsed * 98) * 0.0022 * k.glow : 0);
  });

  // Update rising harmonic note particles
  let notesDirty = false;
  for (let i = 0; i < MAX_NOTE_MOTES; i++) {
    if (noteMoteLife[i] > 0) {
      noteMoteLife[i] = Math.max(0, noteMoteLife[i] - dt * 0.48);
      noteMotePos[i * 3]     += noteMoteVel[i].x * dt;
      noteMotePos[i * 3 + 1] += noteMoteVel[i].y * dt;
      noteMotePos[i * 3 + 2] += noteMoteVel[i].z * dt;
      notesDirty = true;
    }
  }
  if (notesDirty) {
    noteMoteGeo.attributes.position.needsUpdate = true;
    noteMoteGeo.attributes.aLife.needsUpdate = true;
  }

  // Organic multi-frequency candelabra & fallboard flicker + restrained bloom (strictly <= 0.18!)
  const res = sharedShaderUniforms.uResonance.value;
  const candleFlicker = Math.sin(elapsed * 4.7) * 0.06 + Math.sin(elapsed * 11.3) * 0.035;
  warmFallboardLight.intensity = 1.52 + res * 0.32 + candleFlicker;
  harpGlowLight.intensity = 1.32 + res * 0.45;

  for (let i = 0; i < candelabraLights.length; i++) {
    const cl = candelabraLights[i];
    const fl = Math.sin(elapsed * 5.1 + cl.phase) * 0.14 + Math.cos(elapsed * 12.7 + cl.phase * 1.9) * 0.07;
    cl.light.intensity = cl.base + fl;
  }

  // Keep Afterlight bloom restrained (strictly <= 0.18)
  afterlightPost.setOptions({
    bloomStrength: Math.min(0.18, 0.135 + res * 0.042)
  });

  // Smooth camera transition & subtle cursor parallax (unless locked for deterministic capture)
  if (!lockCameraForVerify) {
    const view = CAMERA_VIEWS[currentViewIdx];
    const aspect = window.innerWidth / window.innerHeight;
    const mobileBackoff = aspect < 1.0 ? (1.0 - aspect) * 3.0 : 0;

    const targetX = view.pos.x + pointer.x * 0.18;
    const targetY = view.pos.y + pointer.y * 0.12;
    const targetZ = view.pos.z + mobileBackoff;

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, dt * 4);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, dt * 4);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, dt * 4);

    currentLookAt.lerp(view.look, dt * 5);
    camera.lookAt(currentLookAt);
  }

  afterlightPost.render(dt);
}

animate();

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  afterlightPost.setSize(w, h);
  dustMat.uniforms.uPixelRatio.value = dpr;
  noteMoteMat.uniforms.uPixelRatio.value = dpr;
});
