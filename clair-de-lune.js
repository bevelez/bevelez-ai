import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { CONSERVATORY_CONFIG } from './clair-de-lune/conservatory.js';
import {
  buildConservatoryEnvironment,
  enhanceMaterialWithSHProbes
} from './clair-de-lune/conservatory-materials.js';
import { GLSL_SAMPLE_GI_LIGHTMAP } from './tools/gi-baker/gi_loader.js';
import { createAfterlightPost, CINEMA_POST_PRESETS } from './engine/afterlight/afterlight-post.js';
import { createVolumetricShafts, createAtmosphereMotes } from './engine/afterlight/volumetric-shafts.js';
import { createWireframeSweep } from './engine/afterlight/wireframe-sweep.js';
import { loadGLBQueued, loadTextureQueued } from './engine/afterlight/net-queue.js';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';
import { applyRoundEdgeMargins } from './engine/afterlight/round-edge.js';
import { createSimulatedBanner } from './engine/afterlight/scree-cloth.js';
import {
  mountMinimalHUD,
  getSavedQualityTier,
  getRecommendedPixelRatio
} from './engine/afterlight/minimal-hud.js';
import { createLyriaSoundtrack } from './engine/afterlight/lyria-audio.js';

const clairLoader = createGracefulLoader({
  title: 'Clair de Lune',
  subtitle: 'Claude Debussy · Concert Grand',
  accent: '#d8c598',
  bg: '#080b14',
  bgMid: '#131b2e',
  minShowMs: 120,
  maxWaitMs: 1800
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

// Optional gentle Lyria nocturnal strings pad (off until toggled via Sound FAB or M — never fights Debussy's felt piano!)
const nocturneStrings = createLyriaSoundtrack({
  src: './assets/audio/overlook.mp3',
  volume: 0.16,
  label: 'Nocturnal Strings · Lyria',
  autoStartOnGesture: false,
  bindHotkey: true
});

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

// 5 Curated Museum-Grade Camera Perspectives (with shallow Bokeh DoF metadata for macro & water shots!):
//   0: Sanctuary — Hero Concert Grand over rippling mirror-water sanctuary, moonbeams, full moon & botanicals
//   1: Ivory Macro — Intimate shallow-DoF macro across ivory/ebony keys, parchment Debussy score & candlelight
//   2: Gilded Harp — Macro close-up into burnished gold harp, taut strings & mirror obsidian lid
//   3: Mirror Water — Low skimming reflection across floating magnolia petals & rippled water mirroring piano & moon
//   4: Conservatory — Wide Parisian salon framing all arched windows, billowing sheer curtains & volumetric shafts
const CAMERA_VIEWS = [
  {
    name: 'Sanctuary',
    pos: new THREE.Vector3(3.05, 0.36, 2.75),
    look: new THREE.Vector3(-0.18, -0.34, -1.85),
    fov: 43,
    dof: false,
    focusDist: 4.9,
    aperture: 2.8,
    focalLengthMm: 38
  },
  {
    name: 'Ivory Macro',
    pos: new THREE.Vector3(1.16, 0.16, 0.72),
    look: new THREE.Vector3(-0.14, -0.42, -0.88),
    fov: 36,
    dof: true,
    focusDist: 1.58,
    aperture: 2.0,
    focalLengthMm: 54
  },
  {
    name: 'Gilded Harp',
    pos: new THREE.Vector3(1.88, 0.56, -0.35),
    look: new THREE.Vector3(-0.14, -0.18, -2.05),
    fov: 37,
    dof: true,
    focusDist: 2.45,
    aperture: 2.0,
    focalLengthMm: 50
  },
  {
    name: 'Mirror Water',
    pos: new THREE.Vector3(3.55, -0.58, 2.55),
    look: new THREE.Vector3(-0.28, -0.68, -2.05),
    fov: 42,
    dof: true,
    focusDist: 4.45,
    aperture: 2.2,
    focalLengthMm: 42
  },
  {
    name: 'Conservatory',
    pos: new THREE.Vector3(4.95, 1.02, 3.88),
    look: new THREE.Vector3(-0.78, 0.12, -2.55),
    fov: 45,
    dof: false,
    focusDist: 7.4,
    aperture: 4.0,
    focalLengthMm: 32
  }
];
let currentViewIdx = 0;
camera.fov = CAMERA_VIEWS[0].fov;
camera.updateProjectionMatrix();
camera.position.copy(CAMERA_VIEWS[0].pos);
camera.lookAt(CAMERA_VIEWS[0].look);

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: false
});
const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
let qualityTier = getSavedQualityTier();
let cappedDpr = qualityTier === 'ultra' ? getRecommendedPixelRatio('ultra') : Math.min(getRecommendedPixelRatio('balanced'), 1.25);
renderer.setPixelRatio(cappedDpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NoToneMapping; // Handled in RGBA16F HDR by createAfterlightPost (AgX Punchy)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = qualityTier === 'ultra';
renderer.shadowMap.needsUpdate = true;
container.appendChild(renderer.domElement);

// Afterlight RGBA16F HDR Post-Processing: AgX Punchy + 4-Pass Zero-Noise Circular Bokeh DoF + 2x/4x MSAA
const afterlightPost = createAfterlightPost(renderer, scene, camera, {
  ...CINEMA_POST_PRESETS.nocturne,
  toneMapping: 'agx-punchy',
  exposureEV: 0.14,
  autoExposure: false,
  bloomStrength: 0.19,
  bloomThreshold: 1.04,
  bloomKnee: 0.34,
  lensDirtStrength: 0.16,
  splitToneStrength: 0.36,
  sharpness: isCoarsePointer ? 0.36 : 0.48,
  grainStrength: 0.010,
  vignetteStrength: 0.34,
  gradeSaturation: 1.08,
  gradeWarmth: -0.04,
  shadowLift: 0.002,
  dofEnabled: false,
  focusDist: CAMERA_VIEWS[0].focusDist,
  aperture: CAMERA_VIEWS[0].aperture,
  focalLengthMm: CAMERA_VIEWS[0].focalLengthMm,
  dofMaxCoC: isCoarsePointer ? 10.5 : 16.0,
  dofBokehHighlight: 1.55,
  msaaSamples: qualityTier === 'ultra' ? (isCoarsePointer ? 2 : 4) : 2
});

// Real-time architectural wireframe inspect sweep (X or WIRE button)
const wireSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0x8ec8ff,
  secondaryHex: 0xe6c37a,
  backdropHex: 0x050914,
  maxDist: 42.0
});

const sharedShaderUniforms = {
  uTime: { value: 0 },
  uResonance: { value: 0 },
  uLastNoteX: { value: 0 },
  uCandleFlicker: { value: 1.0 },
  uRippleTime: { value: 99.0 },
  uRippleOrigin: { value: new THREE.Vector2(0.0, PIANO_POS_Z + 0.55) }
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
  modelsTotal: 6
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

// Build a high-contrast dark Parisian conservatory PMREM (near-black room walls sliced strictly by crisp arched window mullions, full moon & warm 2200K candle flames!)
// This makes piano-black Steinway clearcoat lacquer read as TRUE LIQUID JET-BLACK MIRROR OBSIDIAN (NEVER blue-grey plastic!)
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
        float az = atan(d.x, -d.z);
        float el = asin(clamp(d.y, -1.0, 1.0));

        // Pitch-dark chiaroscuro Parisian conservatory walls & coffered ceiling (ZERO flat blue-grey wash!)
        vec3 baseCol = vec3(0.0025, 0.0038, 0.0085) * (0.65 + 0.35 * smoothstep(-0.2, 0.8, d.y));

        // 3 Crisp Arched Back French Windows (-Z wall) + 2 Left French Windows (-X wall) with dark wooden mullion grilles!
        float backMask = smoothstep(0.35, 0.65, -d.z) * smoothstep(-0.02, 0.04, el) * smoothstep(0.68, 0.56, el);
        float backBay = smoothstep(0.24, 0.16, abs(mod(az + 0.52, 0.68) - 0.34)) * step(abs(az), 1.05);
        float backMullionV = smoothstep(0.018, 0.032, abs(fract(az * 5.6) - 0.5));
        float backMullionH = smoothstep(0.016, 0.028, abs(fract(el * 7.2) - 0.5));
        float backPane = backMask * backBay * backMullionV * backMullionH;

        float leftMask = smoothstep(0.45, 0.72, -d.x) * smoothstep(-0.02, 0.04, el) * smoothstep(0.64, 0.52, el);
        float leftBay = smoothstep(0.26, 0.18, abs(mod(d.z + 0.35, 0.65) - 0.325));
        float leftMullionV = smoothstep(0.018, 0.032, abs(fract(d.z * 5.0) - 0.5));
        float leftMullionH = smoothstep(0.016, 0.028, abs(fract(el * 7.2) - 0.5));
        float leftPane = leftMask * leftBay * leftMullionV * leftMullionH;

        float winMask = clamp(backPane + leftPane * 0.78, 0.0, 1.0);
        vec3 winSkyCol = vec3(0.38, 0.58, 0.96);
        if (uHasTex > 0.5 && winMask > 0.01) {
          float uRaw = 0.605 + (az + 0.34) / 1.92;
          float uTri = abs(mod(uRaw + 1.0, 2.0) - 1.0);
          float vClamped = clamp(0.755 + (el - 0.19) / 1.08, 0.04, 0.98);
          vec3 texCol = texture2D(tSky, vec2(uTri, vClamped)).rgb;
          float lum = dot(texCol, vec3(0.2126, 0.7152, 0.0722));
          winSkyCol = texCol * (1.45 + smoothstep(0.42, 0.90, lum) * 3.8);
        }
        baseCol += winSkyCol * winMask * 1.65;

        // Razor-crisp full moon specular catchlight
        vec3 moonWindowDir = normalize(vec3(-0.36, 0.19, -0.91));
        baseCol += vec3(1.45, 1.75, 2.25) * pow(max(dot(d, moonWindowDir), 0.0), 96.0);

        // Tight pinpoint 2200K warm golden candle flame specular streaks on jet-black lacquer!
        vec3 candleRightDir = normalize(vec3(0.76, 0.08, -0.64));
        vec3 candleFrontRight = normalize(vec3(0.84, 0.04, 0.14));
        vec3 candleLeftDir = normalize(vec3(-0.84, 0.08, -0.52));
        baseCol += vec3(3.4, 1.75, 0.48) * pow(max(dot(d, candleRightDir), 0.0), 54.0);
        baseCol += vec3(3.2, 1.60, 0.42) * pow(max(dot(d, candleFrontRight), 0.0), 64.0);
        baseCol += vec3(2.2, 1.15, 0.32) * pow(max(dot(d, candleLeftDir), 0.0), 54.0);

        gl_FragColor = vec4(baseCol, 1.0);
      }
    `
  });

  const envSphere = new THREE.Mesh(new THREE.SphereGeometry(20, 40, 24), envMat);
  envScene.add(envSphere);
  const envTex = pmrem.fromScene(envScene, 0.012).texture;
  envSphere.geometry.dispose();
  envMat.dispose();
  pmrem.dispose();
  return envTex;
}

scene.environment = buildParisMoonlightPMREM(null);
scene.environmentIntensity = 0.44;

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

      // Seamless nocturnal misty lakeside vista outside all 5 French windows (ZERO black void trench!)
      float horizonLine = 0.032
        + 0.038 * pow(max(0.0, sin(az * 7.0 + 0.6)), 2.4)
        + 0.026 * pow(max(0.0, sin(az * 15.0 - 1.2)), 2.8)
        + 0.014 * sin(az * 29.0 + 2.1);
      if (d.y < horizonLine) {
        // Layered misty nocturnal cypress hills receding cleanly behind the shimmering moonlit lake
        float hillMask = smoothstep(horizonLine, horizonLine - 0.014, d.y);
        vec3 hillCol = mix(vec3(0.018, 0.034, 0.072), vec3(0.048, 0.078, 0.155), smoothstep(-0.02, 0.06, d.y));
        col = mix(col, hillCol, hillMask * 0.92);

        // Continuous shimmering moonlit lake water extending seamlessly down past all window sills (zero black gap!)
        if (d.y < 0.008) {
          float lakeMask = smoothstep(0.008, -0.022, d.y);
          float moonAzDiff = abs(az + 0.39);
          float depthT = clamp((-d.y) / 0.35, 0.0, 1.0);
          float wave = sin(d.y * 240.0 + uTime * 1.45 + sin(az * 38.0) * 1.5) * 0.5 + 0.5;
          float wave2 = cos(d.y * 410.0 - uTime * 2.05 + az * 26.0) * 0.5 + 0.5;
          float shimmer = exp(-moonAzDiff * moonAzDiff * 18.0) * (0.38 + 0.62 * wave * wave2);
          float mistGlow = exp(-depthT * 3.2) * 0.45;
          vec3 lakeDeep = mix(vec3(0.032, 0.062, 0.135), vec3(0.016, 0.032, 0.074), depthT);
          vec3 lakeBase = lakeDeep + vec3(0.58, 0.78, 1.18) * (shimmer * 1.05 + mistGlow * 0.24);
          col = mix(col, lakeBase, lakeMask * 0.96);
        }
      }

      // Delicate harmonic resonance breath
      col *= (0.98 + uResonance * 0.07);
      gl_FragColor = vec4(col, 1.0);
    }
  `
});

const parisSkyDome = new THREE.Mesh(new THREE.SphereGeometry(94, 48, 32), parisSkyMat);
parisSkyDome.name = 'paris_moonlight_sky_dome';
parisSkyDome.userData.skipWireframe = true;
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
// 5. LIGHTING — DRAMATIC CHIAROSCURO: STRONG MOONLIGHT + WARM 2200K CANDLE POOLS
// ============================================================================
const ambientLight = new THREE.AmbientLight(0x0c1428, 0.028);
scene.add(ambientLight);

// Strong motivated silver-blue moonlight pouring through the French window mullions, casting sharp shadow patterns!
const moonDirVec = new THREE.Vector3(...CONSERVATORY_CONFIG.moonDir).normalize();
const overheadKeyLight = new THREE.DirectionalLight(0xbcd8ff, 4.85);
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
overheadKeyLight.shadow.bias = -0.00032;
overheadKeyLight.shadow.normalBias = 0.016;
overheadKeyLight.shadow.radius = 2.4;
scene.add(overheadKeyLight);
scene.add(overheadKeyLight.target);

// Subtle cool nocturnal separation rim (kept restrained so room shadows stay deep chiaroscuro!)
const subtleRimLight = new THREE.DirectionalLight(0x6b94de, 0.18);
subtleRimLight.position.set(5.8, 4.4, 4.2);
scene.add(subtleRimLight);

// Tight downward SpotLight aimed strictly onto the open Debussy sheet music & ivory keys
// (keeps surrounding ebony cheek blocks pure mirror jet-black obsidian — ZERO broad plastic glare!)
const warmFallboardLight = new THREE.SpotLight(0xffac48, 3.2, 5.4, Math.PI * 0.23, 0.74, 1.75);
warmFallboardLight.position.set(0.55, floorY + 2.65, PIANO_POS_Z + 1.55);
warmFallboardLight.target.position.set(0.0, floorY + 1.12, PIANO_POS_Z + 1.28);
scene.add(warmFallboardLight);
scene.add(warmFallboardLight.target);

// Intimate warm golden candlelight bounce inside the cast-iron gold harp & spruce soundboard
const harpGlowLight = new THREE.PointLight(0xffb452, 2.4, 3.6, 1.85);
harpGlowLight.position.set(0.65, floorY + 1.62, PIANO_POS_Z - 0.35);
scene.add(harpGlowLight);

// Dynamic warm 2200K candelabra bounce dancing across obsidian piano lacquer & moonlit puddle floor
const candleBounceBasePos = new THREE.Vector3(1.88, floorY + 1.08, PIANO_POS_Z + 0.28);
const candleLacquerBounceLight = new THREE.PointLight(0xff8c2a, 6.2, 9.6, 1.72);
candleLacquerBounceLight.position.copy(candleBounceBasePos);
scene.add(candleLacquerBounceLight);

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
}, {
  skipLegacyTextures: true,
  skipLegacyShafts: true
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

// Build & Assign Upgraded Conservatory WebP PBR + Chiaroscuro GI Materials (crushed shadows, zero milky wash!)
const upgradedParquetMat = new THREE.MeshPhysicalMaterial({
  map: parquetAlbedo,
  normalMap: parquetNormal,
  normalScale: new THREE.Vector2(0.85, 0.85),
  roughnessMap: parquetRough,
  roughness: 0.28,
  metalness: 0.02,
  color: new THREE.Color(0x281e18),
  clearcoat: 0.55,
  clearcoatRoughness: 0.18,
  envMapIntensity: 0.72
});
enhanceConservatoryWebPMaterial(upgradedParquetMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-parquet-v4',
  giBoost: 0.40,
  aoSpecStrength: 0.68,
  parquetFloorLift: 0.0
});

const upgradedWainscotMat = new THREE.MeshStandardMaterial({
  map: parquetAlbedo,
  normalMap: parquetNormal,
  normalScale: new THREE.Vector2(0.32, 0.32),
  roughness: 0.88, // velvety satin-matte dark Parisian walnut — ZERO bright 1px baseboard specular stripe!
  metalness: 0.01,
  color: new THREE.Color(0x24160f),
  envMapIntensity: 0.14
});
enhanceConservatoryWebPMaterial(upgradedWainscotMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-wainscot-v5',
  roundEdgeRadius: 0.0,
  edgeWearStrength: 0.0,
  giBoost: 0.42,
  aoSpecStrength: 0.82
});

const upgradedPlasterMat = new THREE.MeshStandardMaterial({
  map: plasterAlbedo,
  normalMap: plasterNormal,
  normalScale: new THREE.Vector2(0.95, 0.95),
  roughnessMap: plasterRough,
  roughness: 0.90,
  metalness: 0.01,
  color: new THREE.Color(0x888990),
  envMapIntensity: 0.34
});
enhanceConservatoryWebPMaterial(upgradedPlasterMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-plaster-v4',
  roundEdgeRadius: 0.012,
  edgeWearStrength: 0.08,
  giBoost: 0.54,
  aoSpecStrength: 0.76
});

const upgradedPilasterMat = new THREE.MeshStandardMaterial({
  map: plasterAlbedo,
  normalMap: plasterNormal,
  normalScale: new THREE.Vector2(0.78, 0.78),
  roughnessMap: plasterRough,
  roughness: 0.86,
  metalness: 0.02,
  color: new THREE.Color(0x8a8c94),
  envMapIntensity: 0.38
});
enhanceConservatoryWebPMaterial(upgradedPilasterMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-pilaster-v4',
  roundEdgeRadius: 0.016,
  edgeWearStrength: 0.10,
  giBoost: 0.56,
  aoSpecStrength: 0.76
});

const upgradedCorniceMat = new THREE.MeshStandardMaterial({
  map: plasterAlbedo,
  normalMap: plasterNormal,
  normalScale: new THREE.Vector2(0.70, 0.70),
  roughnessMap: plasterRough,
  roughness: 0.88,
  metalness: 0.01,
  color: new THREE.Color(0x7c7e86),
  envMapIntensity: 0.32
});
enhanceConservatoryWebPMaterial(upgradedCorniceMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-cornice-v4',
  roundEdgeRadius: 0.014,
  edgeWearStrength: 0.08,
  giBoost: 0.52,
  aoSpecStrength: 0.78
});

const upgradedCorniceDetailMat = new THREE.MeshStandardMaterial({
  map: plasterAlbedo,
  normalMap: plasterNormal,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughnessMap: plasterRough,
  roughness: 0.86,
  metalness: 0.01,
  color: new THREE.Color(0x7a7c84)
});
enhanceMaterialWithSHProbes(upgradedCorniceDetailMat, conservatory.giUniforms, {
  cacheKey: 'cdl-webp-dentil-sh-v4',
  diffuseScale: 0.52,
  specScale: 0.14
});

// Apply upgraded materials & analytic round-edge margins onto the conservatory meshes
const meshUpgradeSpecs = [
  { name: 'conservatory_parquet',        mat: upgradedParquetMat,       bevel: false, remap: null },
  { name: 'conservatory_wainscot',       mat: upgradedWainscotMat,      bevel: false, remap: null },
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
        // Hang anchored cleanly at top rod (uv.y == 1.0), billowing visibly in the nocturnal lunar draft!
        float drape = pow(clamp(1.0 - uv.y, 0.0, 1.0), 1.25);
        float breeze1 = sin(uTime * 1.05 + position.x * 2.0 + position.y * 0.68 + uPhase) * 0.22;
        float breeze2 = cos(uTime * 1.72 - position.y * 1.25 + uPhase * 1.7) * 0.10;
        transformed.z += (breeze1 + breeze2) * drape * (1.0 + uResonance * 0.42);
        transformed.x += sin(uTime * 0.88 + position.y * 0.82 + uPhase) * 0.095 * drape;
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

const flamePlaneGeo = new THREE.PlaneGeometry(0.072, 0.132);
flamePlaneGeo.translate(0, 0.058, 0);

// Warm volumetric 2200K candle halo sprite hovering softly around every wax wick
const candleHaloCanvas = document.createElement('canvas');
candleHaloCanvas.width = candleHaloCanvas.height = 128;
{
  const hctx = candleHaloCanvas.getContext('2d');
  const hg = hctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  hg.addColorStop(0.0,  'rgba(255, 224, 152, 0.92)');
  hg.addColorStop(0.20, 'rgba(255, 168, 72, 0.56)');
  hg.addColorStop(0.52, 'rgba(255, 118, 32, 0.16)');
  hg.addColorStop(1.0,  'rgba(255, 92, 16, 0.0)');
  hctx.fillStyle = hg;
  hctx.fillRect(0, 0, 128, 128);
}
const candleHaloTex = new THREE.CanvasTexture(candleHaloCanvas);
candleHaloTex.colorSpace = THREE.SRGBColorSpace;
const candleHaloMat = new THREE.SpriteMaterial({
  map: candleHaloTex,
  color: 0xffb354,
  transparent: true,
  opacity: 0.68,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const candleHaloSprites = [];

// Exact measured 5 candle wax wick positions in ornate_candelabra.glb local space
const CANDELABRA_WICK_TIPS = [
  [ 0.0008, 0.779,  0.0003],
  [ 0.2161, 0.726,  0.0000],
  [ 0.0005, 0.703, -0.2143],
  [-0.2142, 0.719,  0.0001],
  [ 0.0005, 0.695,  0.2151]
];

const pedestalBrassTrimMat = new THREE.MeshStandardMaterial({
  color: 0xd2a452,
  metalness: 0.94,
  roughness: 0.22
});
enhanceMaterialWithSHProbes(pedestalBrassTrimMat, conservatory.giUniforms, {
  cacheKey: 'cdl-pedestal-brass-sh-v4',
  diffuseScale: 0.75,
  specScale: 0.85
});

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

// Custom Rich Steinway Model D Materials (applied to clair_steinway_hero_v4.glb 36.7K-tri hero submeshes!)
// 1. True liquid jet-black Steinway mirror clearcoat lacquer (ZERO flat navy-grey plastic wash!)
// Only crisp arched window mullions, moon & 2200K golden candle streaks break the pitch-black obsidian body!
const pianoEbonyLacquerMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0x000000),
  roughness: 0.036,
  metalness: 0.0,
  specularIntensity: 1.0,
  clearcoat: 1.0,
  clearcoatRoughness: 0.018,
  envMapIntensity: 1.95
});
pianoEbonyLacquerMat.customProgramCacheKey = () => 'cdl-steinway-ebony-v6';
pianoEbonyLacquerMat.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = sharedShaderUniforms.uTime;
  shader.uniforms.uResonance = sharedShaderUniforms.uResonance;
  shader.uniforms.uLastNoteX = sharedShaderUniforms.uLastNoteX;
  shader.uniforms.uCandleFlicker = sharedShaderUniforms.uCandleFlicker;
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
      uniform float uCandleFlicker;
      varying vec3 vCdlWorldPos;
      varying vec3 vCdlWorldNormal;`
    )
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      // Crush diffuse sky/moon ambient wash on obsidian lacquer so the body stays true mirror piano-black!
      reflectedLight.directDiffuse *= 0.04;
      reflectedLight.indirectDiffuse *= 0.02;
      reflectedLight.indirectSpecular = pow(max(reflectedLight.indirectSpecular, vec3(0.0)), vec3(1.18)) * 0.92;`
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 cdlN = normalize(vCdlWorldNormal);
      vec3 cdlV = normalize(cameraPosition - vCdlWorldPos);
      float upMask = smoothstep(-0.10, 0.35, cdlN.y);
      float cdlFres = pow(1.0 - clamp(dot(cdlN, cdlV), 0.0, 1.0), 6.2) * upMask;
      // Razor-tight cool silver-moonlight vs dancing warm golden candelabra rim gleam strictly on curved bevels
      vec3 moonEdge = vec3(0.46, 0.68, 1.0) * cdlFres * 0.036;
      float warmSide = smoothstep(0.05, 0.92, cdlN.x) * cdlFres;
      vec3 candleEdge = vec3(1.0, 0.56, 0.16) * warmSide * 0.072 * uCandleFlicker;
      float nearKeys = smoothstep(-0.75, -0.30, vCdlWorldPos.y) * smoothstep(0.35, -0.35, vCdlWorldPos.y)
                     * smoothstep(-0.95, -0.35, vCdlWorldPos.z);
      float noteGlowX = exp(-pow((vCdlWorldPos.x - uLastNoteX) * 1.4, 2.0));
      vec3 keyReflect = vec3(0.98, 0.76, 0.40) * noteGlowX * nearKeys * uResonance * 0.18;
      totalEmissiveRadiance += moonEdge + candleEdge + keyReflect;`
    );
};

// 2. Cast-iron burnished Steinway bronze-gold harp with procedural hammered micro-grain
const pianoGoldHarpMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0xdcb056),
  metalness: 0.94,
  roughness: 0.19,
  clearcoat: 0.52,
  clearcoatRoughness: 0.11,
  envMapIntensity: 1.95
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

// 3. Anisotropic silver-steel treble strings & warm copper-wound bass strings + blued steel pins + walnut dampers
const pianoStringsMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0xe6e8ee),
  metalness: 0.98,
  roughness: 0.14,
  anisotropy: 0.78,
  envMapIntensity: 2.1
});
enhanceMaterialWithSHProbes(pianoStringsMat, conservatory.giUniforms, {
  cacheKey: 'cdl-steinway-strings-sh-v5',
  diffuseScale: 0.65,
  specScale: 1.1
});

const pianoCopperStringsMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0xc8743c),
  metalness: 0.96,
  roughness: 0.18,
  anisotropy: 0.82,
  envMapIntensity: 2.0
});
enhanceMaterialWithSHProbes(pianoCopperStringsMat, conservatory.giUniforms, {
  cacheKey: 'cdl-steinway-copper-sh-v5',
  diffuseScale: 0.65,
  specScale: 1.1
});

const pianoTuningPinsMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color(0x465264),
  metalness: 0.94,
  roughness: 0.24,
  envMapIntensity: 1.65
});

const pianoDamperWoodMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0x18100c),
  roughness: 0.28,
  metalness: 0.04,
  clearcoat: 0.62,
  clearcoatRoughness: 0.18,
  envMapIntensity: 1.25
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

// Authentic Steinway-style gilded fallboard crest inlay + razor-thin brushed-brass keyslip trim line!
{
  const logoCanvas = document.createElement('canvas');
  logoCanvas.width = 512;
  logoCanvas.height = 96;
  const lctx = logoCanvas.getContext('2d');
  lctx.clearRect(0, 0, 512, 96);
  lctx.fillStyle = '#e8c474';
  lctx.font = '600 30px Georgia, "Times New Roman", serif';
  lctx.textAlign = 'center';
  lctx.textBaseline = 'middle';
  lctx.fillText('É R A R D  ·  P A R I S', 256, 42);
  lctx.fillStyle = 'rgba(232, 196, 116, 0.72)';
  lctx.font = 'italic 16px Georgia, serif';
  lctx.fillText('1890', 256, 72);
  const logoTex = new THREE.CanvasTexture(logoCanvas);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = maxAniso;

  const logoMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.060),
    new THREE.MeshStandardMaterial({
      map: logoTex,
      transparent: true,
      roughness: 0.24,
      metalness: 0.88,
      emissive: new THREE.Color(0x9a7432),
      emissiveIntensity: 0.14,
      depthWrite: false
    })
  );
  // Flush right on the upright front fallboard face cleanly above the GLB's sculpted brass crest bar!
  logoMesh.position.set(0.0, 0.874, 0.742);
  pianoRig.add(logoMesh);
}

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

// Sculpted 2-piece Steinway ivory white key geometry: clearly visible 3.6mm protruding beveled ivory top cap
// overhanging a recessed darker keystick face so Ivory Macro shows unmistakable artisan craftsmanship!
function createWhiteKeyGeometry(w, h, l) {
  // Multi-slice extruded key profile along Z with a bold chamfered ivory cap & recessed wooden under-lip
  const geo = new THREE.BoxGeometry(w, h, l, 4, 4, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / (w * 0.5);
    const ny = y / (h * 0.5);
    const nz = z / (l * 0.5);

    if (ny > 0.75) {
      // Crisp 1.2mm chamfered ivory top bevel catching moonlight & candle glints along every key edge!
      x *= 0.92;
      if (nz > 0.85) {
        y -= 0.0018;
        z += 0.0042; // bold visible Steinway ivory front lip overhang!
      }
    } else if (ny > 0.35) {
      // Ivory veneer cap thickness (~6mm) protruding slightly forward
      if (nz > 0.85) z += 0.0042;
    } else {
      // Recessed wooden keystick body tucked 4mm back beneath the ivory lip (creates crisp front shadow step!)
      if (nz > 0.70) z -= 0.0045;
      x *= 0.96;
    }
    // Delicate tactile crown arch across top center
    if (ny > 0.75 && Math.abs(nx) < 0.65) {
      y += 0.0008;
    }
    pos.setXYZ(i, x, y, z + l * 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}
const whiteKeyGeo = createWhiteKeyGeometry(WHITE_KEY_W, WHITE_KEY_H, WHITE_KEY_L);

// Sculpted Steinway satin-ebony black sharp key: tapered chamfered matte side cheeks + arched glossy top & curved nose!
function createBlackKeyGeometry(w, h, l) {
  const geo = new THREE.BoxGeometry(w, h, l, 4, 4, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = Math.abs(x) / (w * 0.5);
    const ny = (y + h * 0.5) / h; // 0 at bottom, 1 at top
    const nz = (z + l * 0.5) / l; // 0 at rear, 1 at front nose

    // Classic trapezoidal Steinway sharp taper from base (100%) to narrow sculpted crown (68%)
    const widthScale = THREE.MathUtils.lerp(1.02, 0.66, Math.pow(ny, 0.85));
    x *= widthScale;

    // Rounded pill-arched crown along top surface
    if (ny > 0.72) {
      y -= Math.pow(nx, 2.2) * 0.0032;
    }

    // Sloped, gracefully rounded front nose profile (ZERO sharp rectangular front slab!)
    if (nz > 0.72) {
      const noseT = (nz - 0.72) / 0.28; // 0..1 at tip
      z -= ny * 0.022 * Math.pow(noseT, 1.35);
      if (ny > 0.55) {
        y -= Math.pow(noseT, 2.2) * 0.0068;
      }
    }
    pos.setXYZ(i, x, y, z + l * 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}
const blackKeyGeo = createBlackKeyGeometry(BLACK_KEY_W, BLACK_KEY_H, BLACK_KEY_L);

// Live animated wooden & crimson-felt damper heads inside the harp reacting to every MIDI strike!
const liveDamperHeadGeo = new THREE.BoxGeometry(0.0135, 0.016, 0.046);
const liveDamperFeltGeo = new THREE.BoxGeometry(0.0125, 0.009, 0.044);
liveDamperFeltGeo.translate(0, -0.011, 0);
const liveDamperWireGeo = new THREE.CylinderGeometry(0.0009, 0.0009, 0.036, 5);
liveDamperWireGeo.translate(0, -0.026, 0);

// Authentic Steinway black-key lateral micro-offsets for realism
const BLACK_OFFSET_BY_PC = { 1: -0.0014, 3: 0.0014, 6: -0.0018, 8: 0.0, 10: 0.0018 };

let keyRngSeed = 751890;
const keyRand = () => { keyRngSeed = (keyRngSeed * 1664525 + 1013904223) >>> 0; return keyRngSeed / 4294967296; };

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

  // Per-key hand-aged warm ivory albedo/sheen variance & natural finger-polish roughness jitter
  const ageVar = keyRand();
  const keyColor = new THREE.Color(black ? 0x07090e : 0xf5efe2);
  if (!black) {
    // Subtle aged elephant-ivory warm bone hue variance + softer middle-octave finger patina
    const centerWear = Math.exp(-Math.pow((midi - 64) / 22, 2.0));
    keyColor.offsetHSL((ageVar - 0.5) * 0.012, (ageVar - 0.35) * 0.06 + centerWear * 0.03, (ageVar - 0.5) * 0.035);
  }
  const mat = new THREE.MeshPhysicalMaterial({
    color: keyColor,
    roughness: black ? (0.34 + ageVar * 0.08) : (0.10 + ageVar * 0.09),
    metalness: 0.01,
    specularIntensity: black ? 0.88 : 0.90,
    clearcoat: black ? 0.82 : 0.92,
    clearcoatRoughness: black ? (0.08 + ageVar * 0.06) : (0.05 + ageVar * 0.06),
    sheen: black ? 0.0 : 0.34,
    sheenColor: new THREE.Color(0xffe8c2),
    sheenRoughness: 0.46,
    envMapIntensity: black ? 1.95 : 1.75,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0
  });
  if (black) {
    // Glossy polished top spine contrasted against matte satin-ebony sloped side cheeks!
    mat.customProgramCacheKey = () => 'cdl-sharp-gloss-top-matte-sides';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vSharpUp;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvSharpUp = objectNormal.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSharpUp;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.56, 0.08, smoothstep(0.52, 0.88, vSharpUp));');
    };
  }
  enhanceMaterialWithSHProbes(mat, conservatory.giUniforms, {
    cacheKey: black ? 'cdl-sh-key-black-v6' : 'cdl-sh-key-white-v6',
    diffuseScale: black ? 0.14 : 0.88,
    specScale: black ? 0.24 : 0.34,
    clearcoatScale: black ? 0.16 : 0.22
  });

  const pivot = new THREE.Group();
  // Realistic hand-regulated Steinway micro height/roll variance (±0.5mm, ±0.0018 rad) so keys never look CAD-cloned!
  const jitterY = (keyRand() - 0.5) * 0.0010;
  const jitterRoll = (keyRand() - 0.5) * 0.0036;
  pivot.position.set(xPos, (black ? BLACK_KEY_Y : WHITE_KEY_Y) + jitterY, KEY_PIVOT_Z);
  pivot.rotation.z = jitterRoll;

  const keyMesh = new THREE.Mesh(black ? blackKeyGeo : whiteKeyGeo, mat);
  keyMesh.userData = { midi };
  keyMesh.castShadow = true;
  keyMesh.receiveShadow = true;
  pivot.add(keyMesh);
  pianoRig.add(pivot);
  interactableKeyMeshes.push(keyMesh);

  // Live animated harp damper assembly seated 100% flush along clair_steinway_hero_v4.glb's measured damper row (X=[-0.621..0.371], Y=0.852..0.870, Z=0.142..0.253)!
  let damperGroup = null;
  let damperBaseY = 0.858;
  if (midi >= 24 && midi <= 84) {
    const dtNorm = (midi - 24) / (84 - 24);
    const dxPos = THREE.MathUtils.lerp(-0.58, 0.35, dtNorm);
    const dzPos = THREE.MathUtils.lerp(0.165, 0.238, dtNorm);
    damperGroup = new THREE.Group();
    damperGroup.position.set(dxPos, damperBaseY, dzPos);
    const dWood = new THREE.Mesh(liveDamperHeadGeo, pianoDamperWoodMat);
    const dFelt = new THREE.Mesh(liveDamperFeltGeo, pianoRedFeltMat);
    const dWire = new THREE.Mesh(liveDamperWireGeo, pianoStringsMat);
    dWood.scale.set(0.76, 0.72, 0.72);
    dFelt.scale.set(0.76, 0.72, 0.72);
    damperGroup.add(dWood, dFelt, dWire);
    pianoRig.add(damperGroup);
  }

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
    damperGroup,
    damperBaseY,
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
// 11. LOAD MUSEUM-GRADE BLENDER 4.5 CRAFT-V3/V4 GLB HERO ASSETS
// ============================================================================
const gltfLoader = new GLTFLoader();
const CRAFT_V3_BASE = './assets/craft-v3/';

// A. Steinway Model D 9-Foot Concert Grand Piano v4 (36,746 tris — beveled S-rim, porthole cast-iron harp, 58 dampers, 216 pins, Bezier scroll desk!)
const pianoGlbPromise = loadGLBQueued(gltfLoader, `${CRAFT_V3_BASE}clair_steinway_hero_v4.glb`)
  .then((gltf) => {
    const model = gltf.scene;
    model.name = 'concert_grand_piano_v4_glb';

    const matMap = {
      piano_ebony_lacquer:       pianoEbonyLacquerMat,
      piano_gold_harp:           pianoGoldHarpMat,
      piano_strings:             pianoStringsMat,
      piano_copper_bass_strings: pianoCopperStringsMat,
      piano_tuning_pins:         pianoTuningPinsMat,
      piano_damper_wood:         pianoDamperWoodMat,
      piano_felt_red:            pianoRedFeltMat,
      piano_brass:               pianoBrassMat,
      piano_spruce_soundboard:   pianoSpruceMat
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
  .catch((err) => console.error('[Clair de Lune] Failed to load clair_steinway_hero_v4.glb:', err));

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

// C. Ornate 5-Branch Brass Candelabras mounted atop 20-Flute Veined Carrara Marble Pedestals (Blender 4.5 v4!)
const candelabraGlbPromise = Promise.all([
  loadGLBQueued(gltfLoader, `${ASSET_MODEL_BASE}ornate_candelabra.glb`),
  loadGLBQueued(gltfLoader, `${CRAFT_V3_BASE}clair_marble_pedestal_v4.glb`)
])
  .then(([candGltf, pedGltf]) => {
    const template = candGltf.scene;
    const pedTemplate = pedGltf.scene;

    const antiqueBrassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xd6a64e),
      metalness: 0.94,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.75
    });
    enhanceMaterialWithSHProbes(antiqueBrassMat, conservatory.giUniforms, {
      cacheKey: 'cdl-candelabra-brass-sh-v4',
      diffuseScale: 0.72,
      specScale: 1.05
    });

    const candleWaxMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xf7ead0),
      roughness: 0.44,
      metalness: 0.0,
      emissive: new THREE.Color(0xff942c),
      emissiveIntensity: 0.38
    });

    template.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const mName = child.material?.name || '';
      if (mName === 'brass_antique') child.material = antiqueBrassMat;
      else if (mName === 'candle_wax') child.material = candleWaxMat;
    });

    pedTemplate.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material) {
        const mn = (child.material.name || '').toLowerCase();
        if (mn.includes('brass')) {
          child.material.metalness = 0.94;
          child.material.roughness = 0.22;
          child.material.envMapIntensity = 1.65;
        } else {
          // Veined Carrara marble catching warm 2200K candlelight pools & moonlight rim
          child.material.roughness = 0.34;
          child.material.envMapIntensity = 0.85;
        }
      }
    });

    const candelabraGroup = new THREE.Group();
    candelabraGroup.name = 'ornate_brass_candelabras';

    // 3 Strategically Placed Candelabras on 20-Flute Veined Marble Pedestals casting real 2200K warm pools!
    const placements = [
      { x: -5.35, z: -2.45, pedestalH: 1.18, pedXZ: 1.24, scale: 1.36, rotY:  0.42, lightIntensity: 12.5, lightDist: 8.6, phase: 0.4 },
      { x:  3.05, z: -5.35, pedestalH: 1.22, pedXZ: 1.26, scale: 1.40, rotY: -0.35, lightIntensity: 13.5, lightDist: 9.0, phase: 2.1 },
      { x:  2.22, z: -1.35, pedestalH: 0.88, pedXZ: 1.08, scale: 1.12, rotY: -0.62, lightIntensity: 11.2, lightDist: 7.8, phase: 4.0 }
    ];

    placements.forEach((p, idx) => {
      const stand = new THREE.Group();
      stand.name = `candelabra_station_${idx + 1}`;
      stand.position.set(p.x, floorY, p.z);

      const pedestal = pedTemplate.clone(true);
      pedestal.scale.set(p.pedXZ, p.pedestalH, p.pedXZ);
      stand.add(pedestal);

      const cand = template.clone(true);
      cand.position.y = p.pedestalH;
      cand.scale.setScalar(p.scale);
      cand.rotation.y = p.rotY;

      // Mount 5 flickering HDR candle flames + soft warm glow halos precisely onto the 5 wax tips!
      CANDELABRA_WICK_TIPS.forEach(([wx, wy, wz]) => {
        for (let r = 0; r < 2; r++) {
          const flame = new THREE.Mesh(flamePlaneGeo, candleFlameMat);
          flame.position.set(wx, wy - 0.004, wz);
          flame.rotation.y = r * Math.PI * 0.5 + 0.35;
          cand.add(flame);
        }
        const halo = new THREE.Sprite(candleHaloMat);
        halo.position.set(wx, wy + 0.052, wz);
        halo.scale.set(0.32, 0.32, 1.0);
        halo.userData = { baseScale: 0.32, phase: p.phase + wx * 9.0 + wz * 7.0 };
        cand.add(halo);
        candleHaloSprites.push(halo);
      });

      stand.add(cand);
      candelabraGroup.add(stand);

      // Motivated 2200K warm tungsten candle pool illuminating brass, marble flutes, piano rim & mirror water!
      const lightY = floorY + p.pedestalH + 0.86 * p.scale;
      const pt = new THREE.PointLight(0xff8e2c, p.lightIntensity, p.lightDist, 1.85);
      pt.position.set(p.x, lightY, p.z);
      scene.add(pt);
      candelabraLights.push({
        light: pt,
        base: p.lightIntensity,
        baseX: p.x,
        baseY: lightY,
        baseZ: p.z,
        phase: p.phase
      });
    });

    scene.add(candelabraGroup);
    loadTracker.modelsLoaded += 2;
  })
  .catch((err) => console.error('[Clair de Lune] Failed to load candelabra/marble pedestal:', err));

// D. Sculpted Tufted Chesterfield Leather Concert Piano Bench (Blender 4.5 v4 — 5,424 tris, ZERO stick-box bench!)
const benchGlbPromise = loadGLBQueued(gltfLoader, `${CRAFT_V3_BASE}clair_piano_bench_v4.glb`)
  .then((gltf) => {
    const bench = gltf.scene;
    bench.name = 'concert_piano_bench_v4';
    bench.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const mn = (child.material?.name || '').toLowerCase();
      if (mn.includes('ebony') || mn.includes('lacquer')) {
        child.material = pianoEbonyLacquerMat;
      } else if (mn.includes('brass')) {
        child.material = pianoBrassMat;
      } else if (child.material) {
        // Supple dark tufted Chesterfield calfskin catching moonlight & candle sheen
        child.material.roughness = 0.42;
        child.material.envMapIntensity = 1.25;
      }
    });
    bench.scale.setScalar(1.30);
    bench.position.set(-0.08, floorY, PIANO_POS_Z + 2.38);
    bench.rotation.y = 0.11;
    scene.add(bench);
    loadTracker.modelsLoaded++;
  })
  .catch((err) => console.error('[Clair de Lune] Failed to load clair_piano_bench_v4.glb:', err));

// E. Real Blender 4.5 Conservatory Botanicals + Moonlit Exterior Cherry Silhouettes (ZERO 8-tri plastic ferns!)
const botanicalGroup = new THREE.Group();
botanicalGroup.name = 'conservatory_botanicals';
scene.add(botanicalGroup);

const botanicalsGlbPromise = Promise.all([
  loadGLBQueued(gltfLoader, `${CRAFT_V3_BASE}conservatory_fern_urn.glb`),
  loadGLBQueued(gltfLoader, `${CRAFT_V3_BASE}curled_fern_cluster_v3.glb`),
  loadGLBQueued(gltfLoader, `${CRAFT_V3_BASE}mossy_boulder_cluster_v3.glb`),
  loadGLBQueued(gltfLoader, `${CRAFT_V3_BASE}ancient_cherry_tree_v3.glb`)
])
  .then(([urnGltf, fernGltf, boulderGltf, treeGltf]) => {
    const prepOrganic = (root, isFoliageDark = true) => {
      root.traverse((ch) => {
        if (!ch.isMesh) return;
        ch.castShadow = true;
        ch.receiveShadow = true;
        if (ch.material) {
          const mn = (ch.material.name || '').toLowerCase();
          if (mn.includes('fern') || mn.includes('leaf') || mn.includes('foliage') || mn.includes('blossom')) {
            ch.material.side = THREE.DoubleSide;
            if (isFoliageDark) ch.material.envMapIntensity = 0.65;
          } else {
            ch.material.envMapIntensity = 0.72;
          }
        }
      });
    };
    prepOrganic(urnGltf.scene, true);
    prepOrganic(fernGltf.scene, true);
    prepOrganic(boulderGltf.scene, false);
    prepOrganic(treeGltf.scene, true);

    // 3 Museum-grade Veined Marble & Brass Fern Urns flanking the sanctuary & foreground bokeh!
    [
      { x: -3.25, z: -4.75, scale: 1.05, rotY: 0.45 },
      { x:  3.35, z: -3.15, scale: 0.98, rotY: -0.65 },
      { x: -2.75, z:  1.25, scale: 0.92, rotY: 1.15 }
    ].forEach((u, idx) => {
      const urn = urnGltf.scene.clone(true);
      urn.name = `conservatory_fern_urn_${idx + 1}`;
      urn.position.set(u.x, floorY, u.z);
      urn.scale.setScalar(u.scale);
      urn.rotation.y = u.rotY;
      botanicalGroup.add(urn);
    });

    // Enchanted damp-conservatory curled ferns & wet mossy boulders creeping along the French window alcoves
    [
      { x: -6.35, z: -5.95, scale: 1.25, rotY: 0.8 },
      { x: -6.55, z: -1.65, scale: 1.10, rotY: 1.9 },
      { x:  1.15, z: -6.55, scale: 1.05, rotY: -0.5 },
      { x:  4.25, z: -5.85, scale: 1.20, rotY: 2.3 }
    ].forEach((f, idx) => {
      const fc = fernGltf.scene.clone(true);
      fc.name = `conservatory_floor_fern_${idx + 1}`;
      fc.position.set(f.x, floorY, f.z);
      fc.scale.setScalar(f.scale);
      fc.rotation.y = f.rotY;
      botanicalGroup.add(fc);
    });

    [
      { x: -6.65, z: -6.20, scale: 0.85, rotY: 0.4 },
      { x:  4.45, z: -6.15, scale: 0.78, rotY: 2.1 }
    ].forEach((b, idx) => {
      const mb = boulderGltf.scene.clone(true);
      mb.name = `conservatory_mossy_boulder_${idx + 1}`;
      mb.position.set(b.x, floorY - 0.04, b.z);
      mb.scale.setScalar(b.scale);
      mb.rotation.y = b.rotY;
      botanicalGroup.add(mb);
    });

    // Silhouetted moonlit cherry trees outside the arched French windows framing (never covering!) the full moon
    [
      { x: -7.1, y: floorY - 0.4, z: -10.8, scale: 1.18, rotY: 0.6 },
      { x:  4.2, y: floorY - 0.4, z: -11.2, scale: 1.15, rotY: -1.2 },
      { x: -11.2, y: floorY - 0.4, z: -3.2, scale: 1.18, rotY: 1.8 }
    ].forEach((t, idx) => {
      const tr = treeGltf.scene.clone(true);
      tr.name = `exterior_moonlit_tree_${idx + 1}`;
      tr.position.set(t.x, t.y, t.z);
      tr.scale.setScalar(t.scale);
      tr.rotation.y = t.rotY;
      botanicalGroup.add(tr);
    });

    loadTracker.modelsLoaded++;
  })
  .catch((err) => console.error('[Clair de Lune] Failed to load Blender botanicals:', err));

Promise.allSettled([pianoGlbPromise, windowsGlbPromise, candelabraGlbPromise, benchGlbPromise, botanicalsGlbPromise]).then(() => {
  clairLoader.setProgress(0.96, 'Illuminating moonlit conservatory…');
  clairLoader.done();
});

// ============================================================================
// 11B. FLOODED MIRROR-WATER SANCTUARY FLOOR (Planar Reflector + Harmonic Ripples)
// ============================================================================
const MirrorWaterShader = {
  name: 'ClairMirrorWaterShader',
  uniforms: {
    color:         { value: null },
    tDiffuse:      { value: null },
    textureMatrix: { value: null },
    uTime:         sharedShaderUniforms.uTime,
    uResonance:    sharedShaderUniforms.uResonance,
    uRippleTime:   sharedShaderUniforms.uRippleTime,
    uRippleOrigin: sharedShaderUniforms.uRippleOrigin,
    uMoonTint:     { value: new THREE.Color(0x9ac6ff) },
    uWarmTint:     { value: new THREE.Color(0xffb866) }
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorldPos;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */`
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uResonance;
    uniform float uRippleTime;
    uniform vec2 uRippleOrigin;
    uniform vec3 uMoonTint;
    uniform vec3 uWarmTint;
    varying vec4 vUv;
    varying vec3 vWorldPos;

    float wHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float wNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
        mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }
    float wFbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        v += a * wNoise(p);
        p = rot * p * 2.04;
        a *= 0.5;
      }
      return v;
    }

    float waterHeight(vec2 xz) {
      // Silky layered capillary ripples drifting across the moonlit sanctuary floor
      float h = 0.0;
      h += sin(xz.x * 3.8 + xz.y * 2.4 + uTime * 0.92) * 0.0022;
      h += cos(xz.x * 6.4 - xz.y * 5.2 - uTime * 1.24) * 0.0014;
      h += (wNoise(xz * 3.4 + vec2(uTime * 0.24, -uTime * 0.19)) - 0.5) * 0.0032;

      // Concentric harmonic ripple ring radiating from struck piano chords
      vec2 dr = xz - uRippleOrigin;
      float dist = length(dr);
      float waveR = uRippleTime * 1.45;
      float ringEnv = exp(-pow(dist - waveR, 2.0) * 3.6) * exp(-uRippleTime * 0.52) * smoothstep(0.0, 0.25, dist);
      h += sin((dist - waveR) * 18.0) * ringEnv * 0.0065;

      // Crisp repeating raindrop & floating-petal meniscus ripple rings across the dark obsidian water!
      vec2 rCell = floor(xz * 0.72);
      vec2 rLoc = fract(xz * 0.72) - 0.5;
      float rSeed = wHash(rCell);
      float rAge = fract(uTime * 0.44 + rSeed);
      vec2 rCtr = (vec2(wHash(rCell + 11.3), wHash(rCell + 37.9)) - 0.5) * 0.40;
      float rD = length(rLoc - rCtr);
      float rRad = rAge * 0.44;
      float rRing = exp(-pow((rD - rRad) * 18.0, 2.0)) * (1.0 - rAge);
      h += sin((rD - rRad) * 42.0) * rRing * 0.0062;

      // Gentle ambient pulse ring around piano casters
      float pDist = length(xz - vec2(0.0, -1.65));
      h += sin(pDist * 8.5 - uTime * 1.6) * exp(-pDist * 0.55) * (0.0018 + uResonance * 0.0046);
      return h;
    }

    void main() {
      vec2 xz = vWorldPos.xz;
      // Organic flooded-conservatory obsidian mirror basin feathering softly into wet espresso oak near far room walls
      float edgeNoise = wFbm(xz * 0.58 + vec2(2.3, -1.1));
      float dBack = smoothstep(-7.35, -5.85, xz.y + (edgeNoise - 0.5) * 0.85);
      float dLeft = smoothstep(-7.50, -5.90, xz.x + (edgeNoise - 0.5) * 0.85);
      float dRight = smoothstep(7.2, 4.2, xz.x + (edgeNoise - 0.5) * 1.25);
      float dFront = smoothstep(7.4, 4.4, xz.y + (edgeNoise - 0.5) * 1.25);
      float puddlePool = dBack * dLeft * dRight * dFront;
      float outerPuddles = smoothstep(0.46, 0.72, wFbm(xz * 0.72 + vec2(-0.8, 3.1))) * 0.65;
      float wetMask = clamp(max(puddlePool, outerPuddles * dBack * dLeft), 0.0, 1.0);
      if (wetMask < 0.01) discard;

      // Analytic ripple normal gradient
      float eps = 0.036;
      float h0 = waterHeight(xz);
      float hx = waterHeight(xz + vec2(eps, 0.0)) - h0;
      float hz = waterHeight(xz + vec2(0.0, eps)) - h0;
      vec3 N = normalize(vec3(-hx * 28.0, 1.0, -hz * 28.0));

      vec4 projUv = vUv;
      projUv.xy += N.xz * 0.14 * projUv.w;

      // Distance-aware mirror reflection: razor-sharp tight at contact around piano & pedestals, gently softening with distance!
      float contactProx = min(
        length(xz - vec2(0.0, -1.65)) * 0.45,
        min(length(xz - vec2(2.22, -1.35)), length(xz - vec2(-0.08, 0.73)))
      );
      float distBlur = mix(0.0004, 0.0034, smoothstep(0.35, 3.6, contactProx));
      vec2 blur = vec2(distBlur) * projUv.w;
      vec3 refl = texture2DProj(tDiffuse, projUv).rgb * 0.44;
      refl += texture2DProj(tDiffuse, projUv + vec4( blur.x,  blur.y, 0.0, 0.0)).rgb * 0.14;
      refl += texture2DProj(tDiffuse, projUv + vec4(-blur.x,  blur.y, 0.0, 0.0)).rgb * 0.14;
      refl += texture2DProj(tDiffuse, projUv + vec4( blur.x, -blur.y, 0.0, 0.0)).rgb * 0.14;
      refl += texture2DProj(tDiffuse, projUv + vec4(-blur.x, -blur.y, 0.0, 0.0)).rgb * 0.14;
      refl = clamp(max(refl, vec3(0.0)), vec3(0.0), vec3(4.5));
      // Deep obsidian water reflection curve: crush broad pale-blue vinyl flood so ONLY crisp windows, moon, piano & 2200K candles gleam!
      refl = pow(refl, vec3(1.62)) * 0.54;

      vec3 V = normalize(cameraPosition - vWorldPos);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float fresnel = mix(0.10, 0.88, pow(1.0 - ndv, 3.9));

      // Narrow, razor-crisp lunar glitter path strictly aligned under the full moon window (NO broad pale-blue puddle!)
      vec3 Lmoon = normalize(vec3(-0.36, 0.28, -0.89));
      vec3 Hmoon = normalize(Lmoon + V);
      float moonCorridor = exp(-pow((xz.x + 0.55) * 0.78, 2.0));
      float moonSpec = pow(max(dot(N, Hmoon), 0.0), 310.0) * 1.95 * (0.20 + 0.80 * moonCorridor);

      vec3 Lcandle = normalize(vec3(2.22, -0.1, -1.35) - vWorldPos);
      vec3 Hcandle = normalize(Lcandle + V);
      float candleDist = length(vec3(2.22, -0.1, -1.35) - vWorldPos);
      float candleSpec = pow(max(dot(N, Hcandle), 0.0), 92.0) * (2.8 / (1.0 + candleDist * candleDist * 0.24));

      // Grounded dark contact AO beneath the Steinway body, tufted bench & fluted marble pedestals
      float pianoContact = 1.0 - 0.72 * exp(-dot(xz - vec2(-0.08, -1.65), xz - vec2(-0.08, -1.65)) * 0.72);
      float benchContact = 1.0 - 0.56 * exp(-dot(xz - vec2(-0.08, 0.73), xz - vec2(-0.08, 0.73)) * 3.2);
      float pedContact   = 1.0 - 0.62 * exp(-dot(xz - vec2(2.22, -1.35), xz - vec2(2.22, -1.35)) * 5.4);
      float contactAO = pianoContact * benchContact * pedContact;

      // Deep abyssal midnight-indigo liquid depth tint (true dark mirror water, ZERO pale blue vinyl!)
      vec3 waterTint = vec3(0.0004, 0.0010, 0.0026) * (0.65 + 0.35 * wetMask);
      float reflGain = mix(0.18, 0.84, fresnel) * contactAO;
      vec3 col = waterTint + refl * color * reflGain + uMoonTint * moonSpec * 0.92 + uWarmTint * candleSpec * 1.05;
      float alpha = clamp(wetMask * mix(0.72, 0.95, fresnel), 0.0, 0.95);
      gl_FragColor = vec4(col, alpha);
    }
  `
};

const mirrorWaterGeo = new THREE.PlaneGeometry(15.2, 15.2);
let mirrorWaterScale = qualityTier === 'ultra' ? (isCoarsePointer ? 0.48 : 0.66) : 0.36;
let mirrorFrameCounter = 0;
let forceMirrorRefresh = true;
const mirrorWater = new Reflector(mirrorWaterGeo, {
  clipBias: 0.005,
  textureWidth: Math.max(256, Math.floor(window.innerWidth * mirrorWaterScale * cappedDpr)),
  textureHeight: Math.max(256, Math.floor(window.innerHeight * mirrorWaterScale * cappedDpr)),
  color: 0xdceaff,
  shader: MirrorWaterShader
});
mirrorWater.name = 'sanctuary_mirror_water';
mirrorWater.rotation.x = -Math.PI * 0.5;
mirrorWater.position.set(0.2, floorY + 0.014, 0.1);
mirrorWater.material.transparent = true;
mirrorWater.material.depthWrite = false;
mirrorWater.material.polygonOffset = true;
mirrorWater.material.polygonOffsetFactor = -1;
mirrorWater.material.polygonOffsetUnits = -2;
mirrorWater.renderOrder = 1;
mirrorWater.userData.skipWireframe = true;
scene.add(mirrorWater);

// ============================================================================
// 11C. DRAMATIC VOLUMETRIC MOONLIGHT GOD RAYS (Motivated directly by the full moon!)
// ============================================================================
const moonBeamDir = new THREE.Vector3(0.18, -0.58, 0.79).normalize();
const volumetricMoonShafts = createVolumetricShafts({
  name: 'clair_volumetric_moonbeams',
  preset: 'moonlight',
  radialSegments: 32,
  shafts: [
    // Back Window 1 -> luminous silver-blue diagonal shaft sweeping down behind bass rim (clear of piano front cheeks!)
    { origin: [-4.55, 2.95, -7.05], dir: moonBeamDir, length: 9.2, topRadius: 0.52, bottomRadius: 1.25, opacity: 0.48, color: 0x8cc6ff, secondaryColor: 0xeef6ff, seed: 1.2 },
    // Back Window 2 -> Hero crisp full-moon god-ray pouring from moon window across open harp & lid without washing front lacquer!
    { origin: [-1.05, 3.05, -7.05], dir: new THREE.Vector3(0.14, -0.60, 0.78).normalize(), length: 9.4, topRadius: 0.56, bottomRadius: 1.32, opacity: 0.58, color: 0x9cd2ff, secondaryColor: 0xf7fbff, seed: 2.7 },
    // Back Window 3 -> illuminates right mirror water & floating petals
    { origin: [ 2.45, 2.90, -7.05], dir: moonBeamDir, length: 8.8, topRadius: 0.48, bottomRadius: 1.18, opacity: 0.36, color: 0x84bcfa, secondaryColor: 0xe2f0ff, seed: 4.1 },
    // Left Window 1 -> side-raking beam grazing curtains & upper pilaster
    { origin: [-7.25, 2.80, -4.15], dir: new THREE.Vector3(0.76, -0.52, 0.38).normalize(), length: 8.6, topRadius: 0.48, bottomRadius: 1.15, opacity: 0.36, color: 0x88c0f8, secondaryColor: 0xe4f2ff, seed: 5.8 },
    // Left Window 2 -> foreground rim moonbeam over botanical urn
    { origin: [-7.25, 2.65, -0.35], dir: new THREE.Vector3(0.78, -0.50, 0.36).normalize(), length: 7.8, topRadius: 0.44, bottomRadius: 1.05, opacity: 0.30, color: 0x82b8f4, secondaryColor: 0xdcedff, seed: 7.3 }
  ]
});
scene.add(volumetricMoonShafts.group);

// Prevent additive volumetric cones from flooding the planar mirror-water reflector as a flat pale-blue patch!
// Balanced 60 FPS tier renders mirror water every 3rd frame at 0.36x scale (every frame at 0.66x in Ultra)!
{
  const origBeforeRender = mirrorWater.onBeforeRender;
  mirrorWater.onBeforeRender = function (r, s, c, g, m, grp) {
    const cadence = qualityTier === 'ultra' ? 1 : 3;
    const shouldRender = forceMirrorRefresh || (mirrorFrameCounter % cadence === 0);
    mirrorFrameCounter++;
    if (!shouldRender) return;
    forceMirrorRefresh = false;
    const prevVis = volumetricMoonShafts.group.visible;
    volumetricMoonShafts.group.visible = false;
    origBeforeRender.call(this, r, s, c, g, m, grp);
    volumetricMoonShafts.group.visible = prevVis;
  };
}

// ============================================================================
// 11D. FLOATING GLOWING MAGNOLIA PETALS & MOONLIT FIREFLIES
// ============================================================================
const sanctuaryFireflies = createAtmosphereMotes({
  name: 'clair_moonlit_fireflies',
  preset: 'fireflies',
  count: 140,
  center: [0.0, 0.35, -1.6],
  bounds: [11.5, 4.6, 10.5],
  colorA: 0xffe4a0,
  colorB: 0x9cd0ff,
  size: 16.0,
  opacity: 0.78,
  twinkle: 0.92,
  swirl: 0.55
});
scene.add(sanctuaryFireflies.points);

// Sculpted gently cupped magnolia petal geometry for water-floating & falling petals
function createPetalGeometry() {
  const geo = new THREE.PlaneGeometry(0.082, 0.125, 4, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / 0.041;
    const ny = y / 0.0625;
    // Teardrop outline taper
    const taper = Math.max(0.06, Math.cos(ny * Math.PI * 0.46) * (0.85 + 0.25 * (1.0 - ny)));
    const sx = x * taper;
    // Gentle botanical cup curvature
    const cupZ = (nx * nx * 0.011) + (ny * ny * 0.014);
    pos.setXYZ(i, sx, y, cupZ);
  }
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

const petalGeo = createPetalGeometry();
const petalMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(0xf6f0e6),
  roughness: 0.36,
  metalness: 0.0,
  sheen: 0.75,
  sheenColor: new THREE.Color(0xb8dcff),
  emissive: new THREE.Color(0x9ab8e8),
  emissiveIntensity: 0.24,
  side: THREE.DoubleSide
});

const WATER_PETAL_COUNT = 52;
const FALLING_PETAL_COUNT = 28;
const TOTAL_PETALS = WATER_PETAL_COUNT + FALLING_PETAL_COUNT;
const petalInstanced = new THREE.InstancedMesh(petalGeo, petalMat, TOTAL_PETALS);
petalInstanced.name = 'floating_magnolia_petals';
petalInstanced.userData.skipWireframe = true;
petalInstanced.renderOrder = 2;

const petalData = [];
const petalDummy = new THREE.Object3D();
const petalTint = new THREE.Color();
let pSeed = 189003;
const pRand = () => { pSeed = (pSeed * 1664525 + 1013904223) >>> 0; return pSeed / 4294967296; };

for (let i = 0; i < TOTAL_PETALS; i++) {
  const isFloating = i < WATER_PETAL_COUNT;
  let x, y, z;
  if (isFloating) {
    // Ring of floating petals drifting around piano & in the foreground mirror water
    const ang = pRand() * Math.PI * 2;
    const rad = 1.65 + pRand() * 4.4;
    x = Math.cos(ang) * rad - 0.15;
    z = PIANO_POS_Z + Math.sin(ang) * rad * 0.92 + 0.65;
    y = floorY + 0.022;
  } else {
    x = -4.2 + pRand() * 7.8;
    y = floorY + 0.6 + pRand() * 5.2;
    z = -5.4 + pRand() * 7.6;
  }
  const scale = (0.72 + pRand() * 0.78) * (isFloating ? 1.05 : 0.92);
  petalData.push({
    isFloating,
    baseX: x,
    baseY: y,
    baseZ: z,
    rotY: pRand() * Math.PI * 2,
    phase: pRand() * Math.PI * 2,
    speed: 0.14 + pRand() * 0.22,
    scale
  });
  petalTint.setHex(pRand() > 0.35 ? 0xf8f3eb : 0xe4eeff);
  petalInstanced.setColorAt(i, petalTint);
}
petalInstanced.instanceColor.needsUpdate = true;
scene.add(petalInstanced);

// (Legacy procedural urns & boxy bench removed — replaced cleanly in Section 11D-E with Blender 4.5 v4 GLBs!)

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
    // Launch a concentric harmonic ripple ring across the mirror-water floor!
    if (sharedShaderUniforms.uRippleTime.value > 0.35) {
      sharedShaderUniforms.uRippleTime.value = 0.0;
      sharedShaderUniforms.uRippleOrigin.value.set(
        keyObj.worldX * 0.7,
        PIANO_POS_Z + 0.65 + (Math.random() - 0.5) * 0.45
      );
    }
    spawnNoteParticles(keyObj.worldX, velocity);
  }
}

// ============================================================================
// 13. SEQUENCER, AUTO TOUR, ATMOSPHERE PRESETS, WIRE SWEEP & MINIMALIST CONTROLS
// ============================================================================
let hasBegun = false;
let scoreIndex = 0;
let isPlayingScore = false;
let isTouchPerformMode = false;
let tempoMultiplier = 1.0;
let stepTimeout = null;
let lockCameraForVerify = false;
let autoTourActive = false;
let autoTourTime = 0.0;
let currentMoodIdx = 0;

const ATMOSPHERE_MOODS = [
  {
    name: 'Moonlight',
    moonColor: 0xbcd8ff,
    moonIntensity: 4.85,
    rimColor: 0x6b94de,
    rimIntensity: 0.18,
    fogHex: 0x050812,
    fogDensity: 0.0125,
    shaftA: 0x92c8ff,
    shaftB: 0xf0f8ff,
    shaftOpacity: 1.0,
    waterMoon: 0x9ac6ff,
    waterWarm: 0xffa644,
    postWarmth: -0.04,
    exposureEV: 0.14,
    candleMult: 1.0
  },
  {
    name: 'Candlelit',
    moonColor: 0x8aaad8,
    moonIntensity: 2.35,
    rimColor: 0xffa44a,
    rimIntensity: 0.24,
    fogHex: 0x0a070c,
    fogDensity: 0.0135,
    shaftA: 0xffbd72,
    shaftB: 0xffe4b6,
    shaftOpacity: 0.85,
    waterMoon: 0x8eaad8,
    waterWarm: 0xffb454,
    postWarmth: 0.24,
    exposureEV: 0.16,
    candleMult: 1.42
  },
  {
    name: 'Blue Dawn',
    moonColor: 0xaadfff,
    moonIntensity: 5.20,
    rimColor: 0xb6a4f8,
    rimIntensity: 0.26,
    fogHex: 0x081022,
    fogDensity: 0.0145,
    shaftA: 0x9ce0ff,
    shaftB: 0xf4e8ff,
    shaftOpacity: 1.15,
    waterMoon: 0xaadfff,
    waterWarm: 0xffc482,
    postWarmth: -0.12,
    exposureEV: 0.18,
    candleMult: 0.82
  }
];

const whisperPrompt = document.getElementById('whisper-prompt');
const harmonicLabel = document.getElementById('harmonic-label');
const btnPlay = document.getElementById('btn-play');
const playLabel = document.getElementById('play-label');
const statusDot = document.getElementById('status-dot');
const btnMode = document.getElementById('btn-mode');
const btnCamera = document.getElementById('btn-camera');
const btnGI = document.getElementById('btn-gi');
const btnTour = document.getElementById('btn-tour');
const btnMood = document.getElementById('btn-mood');
const btnWire = document.getElementById('btn-wire');
const btnHud = document.getElementById('btn-hud');
const btnHudRestore = document.getElementById('btn-hud-restore');

function applyAtmosphereMood(idx) {
  currentMoodIdx = ((idx % ATMOSPHERE_MOODS.length) + ATMOSPHERE_MOODS.length) % ATMOSPHERE_MOODS.length;
  const m = ATMOSPHERE_MOODS[currentMoodIdx];
  overheadKeyLight.color.setHex(m.moonColor);
  overheadKeyLight.intensity = m.moonIntensity;
  subtleRimLight.color.setHex(m.rimColor);
  subtleRimLight.intensity = m.rimIntensity;
  scene.fog.color.setHex(m.fogHex);
  scene.fog.density = m.fogDensity;
  volumetricMoonShafts.setColor(m.shaftA, m.shaftB);
  volumetricMoonShafts.setOpacity(0.50 * m.shaftOpacity);
  MirrorWaterShader.uniforms.uMoonTint.value.setHex(m.waterMoon);
  MirrorWaterShader.uniforms.uWarmTint.value.setHex(m.waterWarm);
  afterlightPost.setOptions({
    gradeWarmth: m.postWarmth,
    exposureEV: m.exposureEV
  });
  if (btnMood) btnMood.textContent = m.name;
}

function updateViewButtonUI() {
  if (!btnCamera) return;
  const v = CAMERA_VIEWS[currentViewIdx];
  const idxNum = String(currentViewIdx + 1).padStart(2, '0');
  btnCamera.textContent = `${idxNum} ${v.name}`;
}

function setAutoTour(active) {
  autoTourActive = Boolean(active);
  if (btnTour) btnTour.classList.toggle('active', autoTourActive);
  if (autoTourActive) {
    lockCameraForVerify = false;
    autoTourTime = currentViewIdx * 7.5;
  }
}

function setHudHidden(hidden) {
  const h = Boolean(hidden);
  document.body.classList.toggle('hud-hidden', h);
  if (minimalHud) minimalHud.toggleCleanCanvas(h);
}

function applyQualityTier(nextTier, nextDpr) {
  qualityTier = nextTier === 'ultra' ? 'ultra' : 'balanced';
  cappedDpr = qualityTier === 'ultra'
    ? (typeof nextDpr === 'number' ? nextDpr : getRecommendedPixelRatio('ultra'))
    : Math.min(typeof nextDpr === 'number' ? nextDpr : getRecommendedPixelRatio('balanced'), 1.25);
  mirrorWaterScale = qualityTier === 'ultra' ? (isCoarsePointer ? 0.48 : 0.66) : 0.36;
  forceMirrorRefresh = true;
  renderer.shadowMap.autoUpdate = qualityTier === 'ultra';
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(cappedDpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  afterlightPost.setQuality(qualityTier);
  afterlightPost.setMsaaSamples(qualityTier === 'ultra' ? (isCoarsePointer ? 2 : 4) : 2);
  afterlightPost.setSize(window.innerWidth, window.innerHeight);
  if (mirrorWater && mirrorWater.getRenderTarget) {
    const rt = mirrorWater.getRenderTarget();
    if (rt && rt.setSize) {
      rt.setSize(
        Math.max(256, Math.floor(window.innerWidth * mirrorWaterScale * cappedDpr)),
        Math.max(256, Math.floor(window.innerHeight * mirrorWaterScale * cappedDpr))
      );
    }
  }
  dustMat.uniforms.uPixelRatio.value = cappedDpr;
  noteMoteMat.uniforms.uPixelRatio.value = cappedDpr;
}

let minimalHud = null;
minimalHud = mountMinimalHUD({
  title: 'Clair de Lune',
  backHref: './vault.html',
  backLabel: 'Archive',
  renderBack: true,
  renderTitle: false,
  viewpoints: CAMERA_VIEWS.map((v, idx) => ({
    label: v.name,
    onSelect: () => {
      setAutoTour(false);
      lockCameraForVerify = false;
      currentViewIdx = idx;
      updateViewButtonUI();
    }
  })),
  onQualityChange: (tier, dpr) => applyQualityTier(tier, dpr),
  onSoundToggle: () => nocturneStrings.toggleMute(),
  onWireframeToggle: () => wireSweep.triggerSweep(),
  extraActions: [
    {
      label: 'Atmosphere',
      badge: 'Moonlight',
      onClick: (btn) => {
        applyAtmosphereMood(currentMoodIdx + 1);
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = ATMOSPHERE_MOODS[currentMoodIdx].name;
      }
    },
    {
      label: 'Auto Tour',
      badge: 'Off',
      onClick: (btn) => {
        setAutoTour(!autoTourActive);
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = autoTourActive ? 'On' : 'Off';
      }
    },
    {
      label: 'Perform Mode',
      badge: 'Auto',
      onClick: (btn) => {
        ensureStarted();
        isTouchPerformMode = !isTouchPerformMode;
        clearTimeout(stepTimeout);
        if (!isTouchPerformMode && isPlayingScore) playCurrentScoreStep();
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = isTouchPerformMode ? 'Touch' : 'Auto';
      }
    },
    {
      label: 'GI 3-Bounce',
      badge: 'On',
      onClick: (btn) => {
        const next = toggleGI();
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = next ? 'On' : 'Direct';
      }
    }
  ],
  bindCleanCanvasKey: false
});

if (btnTour) {
  btnTour.addEventListener('click', (e) => {
    e.stopPropagation();
    setAutoTour(!autoTourActive);
  });
}

if (btnMood) {
  btnMood.addEventListener('click', (e) => {
    e.stopPropagation();
    applyAtmosphereMood(currentMoodIdx + 1);
  });
}

if (btnWire) {
  btnWire.addEventListener('click', (e) => {
    e.stopPropagation();
    wireSweep.triggerSweep();
  });
}

if (btnHud) {
  btnHud.addEventListener('click', (e) => {
    e.stopPropagation();
    setHudHidden(true);
  });
}

if (btnHudRestore) {
  btnHudRestore.addEventListener('click', (e) => {
    e.stopPropagation();
    setHudHidden(false);
  });
}

applyAtmosphereMood(0);
updateViewButtonUI();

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

// Compute aspect-compensated camera pose so Mobile 390x844 & Fold-8 344x882 frame the ENTIRE Steinway + bench + candelabras!
const _portraitViewDir = new THREE.Vector3();
function computeResponsivePose(posIn, lookIn, fovIn, outPos, outLook = null) {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  outPos.copy(posIn);
  if (outLook) outLook.copy(lookIn);
  if (aspect < 0.88) {
    const pullFactor = THREE.MathUtils.clamp((0.96 / Math.max(aspect, 0.36)) - 1.0, 0.0, 1.65);
    _portraitViewDir.subVectors(posIn, lookIn);
    outPos.copy(lookIn).addScaledVector(_portraitViewDir, 1.0 + pullFactor * 0.64);
    outPos.y += pullFactor * 0.24;
    if (outLook) outLook.x -= pullFactor * 0.22;
    return fovIn + pullFactor * 8.5;
  }
  return fovIn;
}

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
    setAutoTour(false);
    currentViewIdx = ((idx % CAMERA_VIEWS.length) + CAMERA_VIEWS.length) % CAMERA_VIEWS.length;
    updateViewButtonUI();
    const v = CAMERA_VIEWS[currentViewIdx];
    afterlightPost.setOptions({
      dofEnabled: Boolean(v.dof),
      focusDist: v.focusDist,
      aperture: v.aperture,
      focalLengthMm: v.focalLengthMm
    });
    if (instant) {
      lockCameraForVerify = true;
      const rPos = new THREE.Vector3();
      camera.fov = computeResponsivePose(v.pos, v.look, v.fov, rPos);
      camera.updateProjectionMatrix();
      camera.position.copy(rPos);
      currentLookAt.copy(v.look);
      camera.lookAt(currentLookAt);
    }
  },
  setAutoTour,
  setMood: applyAtmosphereMood,
  triggerWire: () => wireSweep.triggerSweep(),
  setWireProgress: (p) => wireSweep.setProgress(p),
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

btnCamera.addEventListener('click', (e) => {
  e.stopPropagation();
  setAutoTour(false);
  lockCameraForVerify = false;
  currentViewIdx = (currentViewIdx + 1) % CAMERA_VIEWS.length;
  updateViewButtonUI();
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

  if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyX' || e.key === 'x' || e.key === 'X')) {
    e.preventDefault();
    wireSweep.triggerSweep();
    return;
  }

  if (e.shiftKey && (e.key === 'H' || e.key === 'h')) {
    e.preventDefault();
    setHudHidden(!document.body.classList.contains('hud-hidden'));
    return;
  }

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
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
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
  sharedShaderUniforms.uRippleTime.value = Math.min(25.0, sharedShaderUniforms.uRippleTime.value + dt);

  // Update volumetric moonlight god rays, drifting moonlit fireflies & floating magnolia petals!
  volumetricMoonShafts.update(dt, elapsed);
  sanctuaryFireflies.update(dt, elapsed);

  const isMacroView = (currentViewIdx === 1 || currentViewIdx === 2);
  for (let i = 0; i < TOTAL_PETALS; i++) {
    const p = petalData[i];
    let pScale = p.scale;
    if (p.isFloating) {
      // Unmistakable graceful nocturnal water-current drift & gentle rotation across the dark obsidian mirror floor
      const driftX = p.baseX + Math.sin(elapsed * (p.speed * 2.4) + p.phase) * 0.34;
      const driftZ = p.baseZ + Math.cos(elapsed * (p.speed * 1.9) + p.phase) * 0.28;
      const bobY = p.baseY + Math.sin(elapsed * 1.55 + p.phase * 1.7) * 0.005;
      petalDummy.position.set(driftX, bobY, driftZ);
      petalDummy.rotation.set(
        Math.sin(elapsed * 1.1 + p.phase) * 0.07,
        p.rotY + elapsed * 0.16,
        Math.cos(elapsed * 0.95 + p.phase) * 0.07
      );
    } else {
      const fallCycle = ((p.baseY - floorY - elapsed * (0.42 + p.speed * 0.55)) % 5.6 + 5.6) % 5.6;
      const y = floorY + 0.08 + fallCycle;
      const swayX = p.baseX + Math.sin(elapsed * 1.15 + p.phase) * 0.52;
      const swayZ = p.baseZ + Math.cos(elapsed * 0.92 + p.phase * 1.3) * 0.44;
      petalDummy.position.set(swayX, y, swayZ);
      petalDummy.rotation.set(
        Math.sin(elapsed * 1.6 + p.phase) * 0.72,
        p.rotY + elapsed * 0.72,
        Math.cos(elapsed * 1.3 + p.phase) * 0.65
      );
      // Cull near-plane falling petals in macro views so NO petal ever smears across the keyboard/fallboard lens!
      const camDistSq = petalDummy.position.distanceToSquared(camera.position);
      if (camDistSq < (isMacroView ? 4.8 : 1.6)) {
        pScale = 0.0;
      }
    }
    petalDummy.scale.setScalar(pScale);
    petalDummy.updateMatrix();
    petalInstanced.setMatrixAt(i, petalDummy.matrix);
  }
  petalInstanced.instanceMatrix.needsUpdate = true;

  // Animate all 88 piano keys, live lifting harp damper heads & vibrating golden resonance strings!
  keyMap.forEach((k) => {
    k.depress = k.depress > 0.001 ? THREE.MathUtils.lerp(k.depress, 0, dt * 7.8) : 0;
    k.glow = k.glow > 0.001 ? THREE.MathUtils.lerp(k.glow, 0, dt * 2.2) : 0;

    // Realistic Steinway key dip cleanly inside the recessed Y=0.730m keybed (zero clipping!)
    k.pivot.rotation.x = k.depress * 0.042;

    // Live lifting wooden/crimson-felt damper head inside the Gilded Harp whenever a note sounds!
    if (k.damperGroup) {
      const liftAmt = Math.max(k.depress, k.glow * 0.65);
      k.damperGroup.position.y = k.damperBaseY + liftAmt * 0.024;
    }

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

  // Organic multi-frequency candelabra 2200K flicker, spatial dancing candle bounce on lacquer & moonlit puddle floor!
  const res = sharedShaderUniforms.uResonance.value;
  const mood = ATMOSPHERE_MOODS[currentMoodIdx];
  const candleWave = 1.0 + Math.sin(elapsed * 5.2) * 0.14 + Math.cos(elapsed * 12.7) * 0.08 + Math.sin(elapsed * 21.4) * 0.04;
  sharedShaderUniforms.uCandleFlicker.value = candleWave;
  const candleFlicker = (candleWave - 1.0) * 1.1;
  warmFallboardLight.intensity = (3.2 + res * 0.52 + candleFlicker) * mood.candleMult;
  harpGlowLight.intensity = (2.5 + res * 0.68 + candleFlicker * 0.5) * mood.candleMult;

  candleLacquerBounceLight.intensity = (6.2 * candleWave + res * 1.2) * mood.candleMult;
  candleLacquerBounceLight.position.set(
    candleBounceBasePos.x + Math.sin(elapsed * 3.8) * 0.032,
    candleBounceBasePos.y + Math.cos(elapsed * 6.4) * 0.022,
    candleBounceBasePos.z + Math.cos(elapsed * 4.3) * 0.028
  );

  for (let i = 0; i < candelabraLights.length; i++) {
    const cl = candelabraLights[i];
    const fl = Math.sin(elapsed * 5.4 + cl.phase) * 0.95 + Math.cos(elapsed * 13.1 + cl.phase * 1.9) * 0.48;
    cl.light.intensity = (cl.base + fl) * mood.candleMult;
    cl.light.position.set(
      cl.baseX + Math.sin(elapsed * 4.1 + cl.phase) * 0.024,
      cl.baseY + Math.cos(elapsed * 7.2 + cl.phase) * 0.016,
      cl.baseZ + Math.cos(elapsed * 4.7 + cl.phase) * 0.024
    );
  }
  for (let i = 0; i < candleHaloSprites.length; i++) {
    const sp = candleHaloSprites[i];
    const pulse = 1.0 + Math.sin(elapsed * 6.2 + sp.userData.phase) * 0.09 + Math.cos(elapsed * 14.3 + sp.userData.phase) * 0.04;
    const sc = sp.userData.baseScale * pulse * (0.92 + 0.14 * mood.candleMult);
    sp.scale.set(sc, sc, 1.0);
  }

  // Keep Afterlight bloom lush yet NaN-safe & restrained
  afterlightPost.setOptions({
    bloomStrength: Math.min(0.24, 0.18 + res * 0.045)
  });

  // Smooth camera transition, dreamy Auto tour with zero-noise macro Bokeh DoF, & full portrait framing!
  if (!lockCameraForVerify) {
    const targetPos = _camTargetPos;
    const targetLook = _camTargetLook;
    let targetFov = 42;
    let targetDof = false;
    let targetFocusDist = 4.6;
    let targetAperture = 2.8;
    let targetFocalMm = 40;

    if (autoTourActive) {
      autoTourTime += dt;
      const segDur = 7.5;
      const n = CAMERA_VIEWS.length;
      const rawIdx = Math.floor(autoTourTime / segDur) % n;
      const nextIdx = (rawIdx + 1) % n;
      const localT = (autoTourTime % segDur) / segDur;
      const glide = localT > 0.62 ? (localT - 0.62) / 0.38 : 0.0;
      const ease = glide * glide * (3.0 - 2.0 * glide);

      const vA = CAMERA_VIEWS[rawIdx];
      const vB = CAMERA_VIEWS[nextIdx];
      targetPos.lerpVectors(vA.pos, vB.pos, ease);
      targetLook.lerpVectors(vA.look, vB.look, ease);
      targetPos.x += Math.sin(elapsed * 0.38) * 0.16;
      targetPos.y += Math.cos(elapsed * 0.29) * 0.06;

      const baseFov = THREE.MathUtils.lerp(vA.fov, vB.fov, ease);
      targetFov = computeResponsivePose(targetPos, targetLook, baseFov, targetPos, targetLook);
      targetDof = Boolean(ease < 0.5 ? vA.dof : vB.dof);
      // Track live distance during transitions so hero piano never goes accidentally blurry mid-glide!
      targetFocusDist = glide > 0.01 ? camera.position.distanceTo(targetLook) : THREE.MathUtils.lerp(vA.focusDist, vB.focusDist, ease);
      targetAperture = THREE.MathUtils.lerp(vA.aperture, vB.aperture, ease);
      targetFocalMm = THREE.MathUtils.lerp(vA.focalLengthMm, vB.focalLengthMm, ease);

      if (rawIdx !== currentViewIdx) {
        currentViewIdx = rawIdx;
        updateViewButtonUI();
      }
    } else {
      const view = CAMERA_VIEWS[currentViewIdx];
      targetPos.set(
        view.pos.x + pointer.x * 0.18,
        view.pos.y + pointer.y * 0.12,
        view.pos.z
      );
      targetLook.copy(view.look);
      targetFov = computeResponsivePose(targetPos, targetLook, view.fov, targetPos, targetLook);
      targetDof = Boolean(view.dof);
      targetFocusDist = view.focusDist;
      targetAperture = view.aperture;
      targetFocalMm = view.focalLengthMm;
    }

    camera.position.lerp(targetPos, Math.min(1, dt * (autoTourActive ? 2.6 : 4.0)));
    currentLookAt.lerp(targetLook, Math.min(1, dt * (autoTourActive ? 3.2 : 5.0)));
    camera.lookAt(currentLookAt);

    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 3.5));
      camera.updateProjectionMatrix();
    }

    afterlightPost.setOptions({
      dofEnabled: targetDof,
      aperture: targetAperture,
      focalLengthMm: targetFocalMm
    });
    afterlightPost.setFocusTarget(targetFocusDist, dt, 5.5);
  }

  if (qualityTier !== 'ultra' && (mirrorFrameCounter <= 4 || mirrorFrameCounter % 12 === 0)) {
    renderer.shadowMap.needsUpdate = true;
  }
  afterlightPost.render(dt);
  wireSweep.update(dt, elapsed);
  wireSweep.render();
}

animate();

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  cappedDpr = getRecommendedPixelRatio(qualityTier);
  forceMirrorRefresh = true;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(cappedDpr);
  renderer.setSize(w, h);
  afterlightPost.setSize(w, h);
  if (mirrorWater && mirrorWater.getRenderTarget) {
    const rt = mirrorWater.getRenderTarget();
    if (rt && rt.setSize) {
      rt.setSize(
        Math.max(256, Math.floor(w * mirrorWaterScale * cappedDpr)),
        Math.max(256, Math.floor(h * mirrorWaterScale * cappedDpr))
      );
    }
  }
  dustMat.uniforms.uPixelRatio.value = cappedDpr;
  noteMoteMat.uniforms.uPixelRatio.value = cappedDpr;
});
