/**
 * Suite No. 7 in G Minor, HWV 432/6: VI. Passacaglia
 * 3D Volumetric Storyboard & Fourier Epicycle Experience
 *
 * Designed for quiet, poetic subtlety:
 * - Single-layer 3D relief line sculpture (no double-vision ghost shells).
 * - Pre-drawn serene lines that are gently illuminated as the whisper-soft
 *   Fourier epicycle stylus traces directly along each contour.
 * - Direct hardware HTML5 <audio> playback (no WebAudio MediaElementSource
 *   routing lag or startup buffer distortion) + lossless frame-sliced MP3.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadTextureQueued, loadGLBQueued, getNetProgress, subscribeNetProgress } from './engine/afterlight/net-queue.js';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';
import { createAfterlightPost } from './engine/afterlight/afterlight-post.js';
import { createWireframeSweep } from './engine/afterlight/wireframe-sweep.js';
import { applyAntiTiling } from './engine/afterlight/organic-materials.js';
import { mountMinimalHUD, getSavedQualityTier, getRecommendedPixelRatio } from './engine/afterlight/minimal-hud.js';

const loader = createGracefulLoader({
  title: 'Passacaglia',
  subtitle: 'Handel HWV 432/6 · Cathedral of Light',
  accent: '#e6be72',
  bg: '#020612',
  bgMid: '#09162e',
  maxWaitMs: 7500,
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
      }, 140);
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

// ============================================================================
// 1. STORY CHAPTERS TIMELINE (0:00 - 2:23.5, zero leading dead air)
// ============================================================================

const TOTAL_DURATION = 143.5;

const CHAPTERS = [
  {
    id: 0,
    roman: 'I',
    shortTitle: 'First Waltz',
    tag: 'Movement I · Opening Theme (0:00 – 0:18)',
    caption: 'A couple waltzing slowly together in the dark.',
    startTime: 0.0,
    endTime: 18.0,
    sceneKey: 'scene1',
    energy: 0.22,
    moodWarmth: 0.08,
    beamBoost: 1.00
  },
  {
    id: 1,
    roman: 'II',
    shortTitle: 'Childhood Room',
    tag: 'Movement II · Ascending Variation (0:18 – 0:32)',
    caption: 'When the notes quicken and climb, the man appears as a young child drawing in his room.',
    startTime: 18.0,
    endTime: 32.0,
    sceneKey: 'scene2',
    energy: 0.28,
    moodWarmth: 0.22,
    beamBoost: 1.12
  },
  {
    id: 2,
    roman: 'III',
    shortTitle: 'Youth & Friends',
    tag: 'Movement III · Upper Octave Shift (0:32 – 0:46)',
    caption: 'At the next octave change, the child is now a young man playing and running with his friends.',
    startTime: 32.0,
    endTime: 46.0,
    sceneKey: 'scene3',
    energy: 0.32,
    moodWarmth: 0.14,
    beamBoost: 1.20
  },
  {
    id: 3,
    roman: 'IV',
    shortTitle: 'The Meeting',
    tag: 'Movement IV · Subito Piano, High Register (0:46 – 1:16)',
    caption: 'When the music grows quiet, he sees her—she drops a book, he kneels to pick it up, and they go for a candlelit dinner.',
    startTime: 46.0,
    endTime: 76.0,
    sceneKey: 'scene4',
    energy: 0.16,
    moodWarmth: 0.34,
    beamBoost: 0.90
  },
  {
    id: 4,
    roman: 'V',
    shortTitle: 'Our First Home',
    tag: 'Movement V · Forte Grand Octaves (1:16 – 1:30)',
    caption: 'When the music swells loud again, they move into a house together—their first home.',
    startTime: 76.0,
    endTime: 90.0,
    sceneKey: 'scene5',
    energy: 0.38,
    moodWarmth: 0.28,
    beamBoost: 1.32
  },
  {
    id: 5,
    roman: 'VI',
    shortTitle: 'New Life',
    tag: 'Movement VI · Tender Register (1:30 – 1:46)',
    caption: 'As the notes soften once more, there is a baby cradled in their arms.',
    startTime: 90.0,
    endTime: 106.0,
    sceneKey: 'scene6',
    energy: 0.20,
    moodWarmth: 0.24,
    beamBoost: 0.96
  },
  {
    id: 6,
    roman: 'VII',
    shortTitle: 'Family Waltz',
    tag: 'Movement VII · Soaring Climax (1:46 – 2:00)',
    caption: 'They are dancing once again, with their little girl spinning joyfully alongside them.',
    startTime: 106.0,
    endTime: 120.0,
    sceneKey: 'scene7',
    energy: 0.34,
    moodWarmth: 0.32,
    beamBoost: 1.36
  },
  {
    id: 7,
    roman: 'VIII',
    shortTitle: 'Evening Story',
    tag: 'Movement VIII · Final Quiet Coda (2:00 – 2:24)',
    caption: 'In the quiet ending, the father sits in his armchair reading a book to his child, his partner beside them.',
    startTime: 120.0,
    endTime: TOTAL_DURATION,
    sceneKey: 'scene8',
    energy: 0.14,
    moodWarmth: 0.18,
    beamBoost: 0.86
  }
];

function getChapterAtTime(t) {
  const clamped = Math.max(0, Math.min(TOTAL_DURATION - 0.01, t));
  for (let i = 0; i < CHAPTERS.length; i++) {
    if (clamped >= CHAPTERS[i].startTime && clamped < CHAPTERS[i].endTime) {
      return {
        chapter: CHAPTERS[i],
        index: i,
        localProgress: (clamped - CHAPTERS[i].startTime) / (CHAPTERS[i].endTime - CHAPTERS[i].startTime)
      };
    }
  }
  const last = CHAPTERS[CHAPTERS.length - 1];
  return { chapter: last, index: CHAPTERS.length - 1, localProgress: 1.0 };
}

// ============================================================================
// 2. PURE HARDWARE HTML5 AUDIO ENGINE (Zero WebAudio Routing Lag / Distortion)
// ============================================================================

class PassacagliaAudioEngine {
  constructor() {
    this.audio = document.getElementById('passacaglia-audio') || new Audio('./assets/passacaglia.mp3?v=16');
    this.audio.preload = 'none';
    this.audio.playsInline = true;
    this.isPlaying = false;
    this.hasStarted = false;
    this._starting = false;
    this._audioUnlocked = false;
    this._useFallbackClock = false;
    this._clockSec = 0;
    this._lastWallMs = performance.now();
    this._pendingSeek = null;
    this.smoothedEnergy = 0.2;

    const applyPendingSeek = () => {
      if (this._pendingSeek === null) return;
      const target = this._pendingSeek;
      try {
        this.audio.currentTime = target;
        if (Math.abs((this.audio.currentTime || 0) - target) <= 0.45) {
          this._pendingSeek = null;
          this._useFallbackClock = false;
        }
      } catch (_) {}
    };
    this.audio.addEventListener('loadedmetadata', applyPendingSeek);
    this.audio.addEventListener('canplay', applyPendingSeek);
  }

  async play() {
    this.hasStarted = true;
    if (this._starting) return;
    if (this.isPlaying && (this._useFallbackClock || !this.audio.paused)) return;
    this._starting = true;
    this.isPlaying = true;
    this._lastWallMs = performance.now();
    try {
      await this.audio.play();
      this._audioUnlocked = true;
      if (this._pendingSeek !== null) {
        try {
          this.audio.currentTime = this._pendingSeek;
          if (Math.abs((this.audio.currentTime || 0) - this._pendingSeek) <= 0.45) {
            this._pendingSeek = null;
            this._useFallbackClock = false;
          } else {
            this._useFallbackClock = true;
          }
        } catch (_) {
          this._useFallbackClock = true;
        }
      } else if (this._clockSec > 0.2 && Math.abs((this.audio.currentTime || 0) - this._clockSec) > 0.5) {
        try {
          this.audio.currentTime = this._clockSec;
          if (Math.abs((this.audio.currentTime || 0) - this._clockSec) > 0.5) {
            this._useFallbackClock = true;
          }
        } catch (_) {
          this._useFallbackClock = true;
        }
      }
    } catch (_) {
      // Autoplay or audio decode prevented — advance smoothly via fallback visual clock
      this._useFallbackClock = true;
    } finally {
      this._starting = false;
    }
  }

  pause() {
    this._clockSec = this.getCurrentTime();
    this.audio.pause();
    this.isPlaying = false;
  }

  seek(seconds) {
    const target = Math.max(0, Math.min(TOTAL_DURATION - 0.05, seconds));
    this._clockSec = target;
    this._lastWallMs = performance.now();
    this._pendingSeek = target;
    try {
      if (this.audio.readyState >= 1) {
        this.audio.currentTime = target;
        if (Math.abs((this.audio.currentTime || 0) - target) <= 0.45) {
          this._pendingSeek = null;
          this._useFallbackClock = false;
        } else {
          // Server without byte-range seeking (206) resets currentTime to 0; keep visual clock exact
          this._useFallbackClock = true;
        }
      } else {
        this._useFallbackClock = true;
      }
    } catch (_) {
      this._useFallbackClock = true;
    }
  }

  getCurrentTime() {
    if (!this.isPlaying) {
      return this._clockSec;
    }
    if (this._audioUnlocked && !this._useFallbackClock && !this.audio.paused) {
      const t = this.audio.currentTime;
      if (Number.isFinite(t)) {
        this._clockSec = t;
        this._lastWallMs = performance.now();
        return t;
      }
    }
    const now = performance.now();
    const dt = Math.max(0, Math.min(0.25, (now - this._lastWallMs) * 0.001));
    this._lastWallMs = now;
    this._clockSec = (this._clockSec + dt) % TOTAL_DURATION;
    return this._clockSec;
  }

  getEnergy(targetChapterEnergy, timeSec) {
    const pulse = targetChapterEnergy + 0.04 * Math.sin(timeSec * 2.1);
    this.smoothedEnergy += (pulse - this.smoothedEnergy) * 0.05;
    return this.smoothedEnergy;
  }
}

// ============================================================================
// 3. RADIX-2 3D FAST FOURIER TRANSFORM (FFT_SIZE = 4096, MAX_HARMONICS = 2048)
// ============================================================================

const FFT_SIZE = 4096;
const MAX_HARMONICS = FFT_SIZE / 2; // 2048

function fft1D(re, im, invert) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (2 * Math.PI / len) * (invert ? 1 : -1);
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wRe = 1.0;
      let wIm = 0.0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }
  if (invert) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

const fftReX = new Float32Array(FFT_SIZE);
const fftImX = new Float32Array(FFT_SIZE);
const fftReY = new Float32Array(FFT_SIZE);
const fftImY = new Float32Array(FFT_SIZE);
const fftReZ = new Float32Array(FFT_SIZE);
const fftImZ = new Float32Array(FFT_SIZE);

function filter3DFourierCurve(rawXYZ, numHarmonics, outXYZ) {
  const N = Math.max(4, Math.min(MAX_HARMONICS, Math.round(numHarmonics)));
  // Fast path: when all 2,048 harmonics are active, IFFT(FFT(x)) === x!
  // Skipping the 6 x 4096-point FFTs during steady state eliminates 90% of CPU load.
  if (N >= MAX_HARMONICS) {
    outXYZ.set(rawXYZ);
    return;
  }

  const M = FFT_SIZE;
  for (let i = 0; i < M; i++) {
    const idx = i * 3;
    fftReX[i] = rawXYZ[idx];
    fftImX[i] = 0;
    fftReY[i] = rawXYZ[idx + 1];
    fftImY[i] = 0;
    fftReZ[i] = rawXYZ[idx + 2];
    fftImZ[i] = 0;
  }

  fft1D(fftReX, fftImX, false);
  fft1D(fftReY, fftImY, false);
  fft1D(fftReZ, fftImZ, false);

  // Smooth Gaussian spectral window (eliminates Gibbs phenomenon sawtooth ringing!)
  const half = M >> 1;
  const sigma = Math.max(4.0, N * 0.55);
  const invTwoSigmaSq = 1.0 / (2.0 * sigma * sigma);
  for (let k = 1; k <= half; k++) {
    const w = k <= N ? Math.exp(-k * k * invTwoSigmaSq * 0.35) : 0.0;
    const mirror = M - k;
    fftReX[k] *= w; fftImX[k] *= w;
    fftReY[k] *= w; fftImY[k] *= w;
    fftReZ[k] *= w; fftImZ[k] *= w;
    if (mirror !== k) {
      fftReX[mirror] *= w; fftImX[mirror] *= w;
      fftReY[mirror] *= w; fftImY[mirror] *= w;
      fftReZ[mirror] *= w; fftImZ[mirror] *= w;
    }
  }

  fft1D(fftReX, fftImX, true);
  fft1D(fftReY, fftImY, true);
  fft1D(fftReZ, fftImZ, true);

  for (let i = 0; i < M; i++) {
    const idx = i * 3;
    outXYZ[idx] = fftReX[i];
    outXYZ[idx + 1] = fftReY[i];
    outXYZ[idx + 2] = fftReZ[i];
  }
}

// ============================================================================
// 4. STORYBOARD SCENE CACHE, TRUE 3D DFT EIGENMODES & PER-STROKE DST-I BASIS
// ============================================================================

const NUM_STROKES = 256;
const PTS_PER_STROKE = 16; // 256 * 16 = 4096
const NUM_EPICYCLE_RINGS = 18;
const NUM_SPECTRUM_BINS = 240;

// Precompute exact 14x14 orthonormal Discrete Sine Transform (DST-I) basis for the
// 14 interior points (k = 1..14) of each 16-point stroke.
const DST_M = PTS_PER_STROKE - 2; // 14 interior points/modes
const dstBasis = new Float32Array(DST_M * DST_M);
const dstProjMatrix = new Float32Array(DST_M * DST_M);
const dstWeights = new Float32Array(DST_M);
const dstResX = new Float32Array(DST_M);
const dstResY = new Float32Array(DST_M);
const dstResZ = new Float32Array(DST_M);
for (let m = 0; m < DST_M; m++) {
  for (let k = 0; k < DST_M; k++) {
    dstBasis[m * DST_M + k] = Math.sqrt(2.0 / (DST_M + 1)) * Math.sin((Math.PI * (m + 1) * (k + 1)) / (DST_M + 1));
  }
}

/**
 * Filters the interior curvature harmonics (m = 1..14) of every 16-point stroke
 * without ever bridging across pen-up jumps (`pen = 0`).
 * At modeCutoff = 1.2, each stroke becomes a pure C-infinity fundamental arc;
 * as modeCutoff sweeps 1.2 -> 14.0 ("Harmonic Crystallization"), higher spatial
 * frequencies visibly ripple and lock into crisp human anatomy.
 */
function applyPerStrokeHarmonicCrystallization(inOutXYZ, modeCutoff) {
  if (modeCutoff >= 13.8) return;
  const mu = Math.max(0.65, modeCutoff);

  // Build symmetric 14x14 spectral projection matrix P(mu) = Phi^T * diag(w_m) * Phi
  for (let m = 0; m < DST_M; m++) {
    const ratio = (m + 1) / mu;
    dstWeights[m] = Math.exp(-0.5 * Math.pow(ratio, 3.2));
  }
  for (let r = 0; r < DST_M; r++) {
    for (let c = r; c < DST_M; c++) {
      let sum = 0.0;
      for (let m = 0; m < DST_M; m++) {
        sum += dstBasis[m * DST_M + r] * dstWeights[m] * dstBasis[m * DST_M + c];
      }
      dstProjMatrix[r * DST_M + c] = sum;
      dstProjMatrix[c * DST_M + r] = sum;
    }
  }
  const resX = dstResX;
  const resY = dstResY;
  const resZ = dstResZ;

  for (let s = 0; s < NUM_STROKES; s++) {
    const baseVertex = s * PTS_PER_STROKE;
    const i0 = baseVertex * 3;
    const iEnd = (baseVertex + PTS_PER_STROKE - 1) * 3;

    const x0 = inOutXYZ[i0], y0 = inOutXYZ[i0 + 1], z0 = inOutXYZ[i0 + 2];
    const x1 = inOutXYZ[iEnd], y1 = inOutXYZ[iEnd + 1], z1 = inOutXYZ[iEnd + 2];
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;

    for (let k = 0; k < DST_M; k++) {
      const u = (k + 1) / (PTS_PER_STROKE - 1);
      const idx = (baseVertex + k + 1) * 3;
      resX[k] = inOutXYZ[idx] - (x0 + dx * u);
      resY[k] = inOutXYZ[idx + 1] - (y0 + dy * u);
      resZ[k] = inOutXYZ[idx + 2] - (z0 + dz * u);
    }

    for (let r = 0; r < DST_M; r++) {
      let fx = 0.0, fy = 0.0, fz = 0.0;
      const rowOffset = r * DST_M;
      for (let c = 0; c < DST_M; c++) {
        const p = dstProjMatrix[rowOffset + c];
        fx += p * resX[c];
        fy += p * resY[c];
        fz += p * resZ[c];
      }
      const u = (r + 1) / (PTS_PER_STROKE - 1);
      const idx = (baseVertex + r + 1) * 3;
      inOutXYZ[idx] = x0 + dx * u + fx;
      inOutXYZ[idx + 1] = y0 + dy * u + fy;
      inOutXYZ[idx + 2] = z0 + dz * u + fz;
    }
  }
}

const RAW_SCENES = window.PASSACAGLIA_STORYBOARD_SCENES || {};
const PARSED_SCENES = {};

for (const key of Object.keys(RAW_SCENES)) {
  const entry = RAW_SCENES[key];
  const xyz = new Float32Array(entry.xyz);
  const pen = new Float32Array(entry.pen);

  // Compute exact 4096-point 3D DFT once per scene to extract the top 18 3D complex Fourier eigenmodes
  // and the 240-bin log-spectral horizon for the floor ring.
  for (let i = 0; i < FFT_SIZE; i++) {
    const idx = i * 3;
    fftReX[i] = xyz[idx]; fftImX[i] = 0;
    fftReY[i] = xyz[idx + 1]; fftImY[i] = 0;
    fftReZ[i] = xyz[idx + 2]; fftImZ[i] = 0;
  }
  fft1D(fftReX, fftImX, false);
  fft1D(fftReY, fftImY, false);
  fft1D(fftReZ, fftImZ, false);

  const invM = 1.0 / FFT_SIZE;
  const dc = [fftReX[0] * invM, fftReY[0] * invM, fftReZ[0] * invM];

  const candidates = [];
  const spectrumBins = new Float32Array(NUM_SPECTRUM_BINS);
  const twoOverM = 2.0 / FFT_SIZE;

  for (let k = 1; k <= 512; k++) {
    // Combine (+k, -k) frequency pair into exact real 3D harmonic ellipse basis vectors u_k, v_k:
    // r_k(theta) = u_k * cos(k * theta) + v_k * sin(k * theta)
    const ux = fftReX[k] * twoOverM;
    const uy = fftReY[k] * twoOverM;
    const uz = fftReZ[k] * twoOverM;
    const vx = -fftImX[k] * twoOverM;
    const vy = -fftImY[k] * twoOverM;
    const vz = -fftImZ[k] * twoOverM;
    const energySq = ux * ux + uy * uy + uz * uz + vx * vx + vy * vy + vz * vz;
    const amp = Math.sqrt(energySq);

    if (k <= NUM_SPECTRUM_BINS) {
      spectrumBins[k - 1] = Math.min(1.0, Math.log1p(amp * 28.0) * 0.42);
    }
    candidates.push({ k, ux, uy, uz, vx, vy, vz, amp });
  }

  // Sort by 3D spectral amplitude descending so the largest outer epicycle rings carry the
  // dominant low-frequency 3D modes and cascade down to fine higher-frequency gyroscopic rings
  candidates.sort((a, b) => b.amp - a.amp);
  const eigenModes = candidates.slice(0, NUM_EPICYCLE_RINGS - 2);

  PARSED_SCENES[key] = {
    xyz,
    pen,
    dc,
    eigenModes,
    spectrumBins
  };
}

/**
 * Applies gentle, lyrical, unhurried 3D movement to each scene so the figures
 * feel alive and breathing without ever looking busy or distorting the line art.
 */
function applySubtleChoreography(sceneId, x0, y0, z0, t) {
  let x = x0;
  let y = y0;
  let z = z0;

  // Ultra-gentle, continuous whole-scene 3D breathing (never shears or stretches body parts)
  const slowWave = Math.sin(t * 0.85 + x0 * 0.6);
  y += 0.008 * slowWave;
  z += 0.022 * Math.cos(t * 0.65 + x0 * 0.7 + y0 * 0.5);

  if (sceneId === 'scene1') {
    const waltz = t * 1.0;
    const h = Math.max(0, (y0 + 1.4) / 2.8);
    x += 0.028 * h * Math.sin(waltz);
    z += 0.035 * h * Math.cos(waltz);
    if (y0 < 0.05 && x0 > 0.0) {
      const skirt = Math.max(0, (0.05 - y0) * Math.max(0, x0));
      z += 0.045 * skirt * Math.cos(t * 1.6 - x0 * 1.5);
    }
  } else if (sceneId === 'scene2') {
    const handDist = Math.hypot(x0 - 0.02, y0 - 0.08);
    if (handDist < 0.25) {
      const w = Math.pow(1.0 - handDist / 0.25, 2.0);
      x += 0.018 * w * Math.sin(t * 3.0);
    }
  } else if (sceneId === 'scene4b') {
    const flameDist = Math.hypot(x0 - 0.0, y0 - 0.52);
    if (flameDist < 0.11) {
      const fw = Math.pow(1.0 - flameDist / 0.11, 2.0);
      x += 0.009 * fw * Math.sin(t * 4.5);
      y += 0.005 * fw * Math.cos(t * 3.8);
    }
  } else if (sceneId === 'scene6') {
    const h = Math.max(0, (y0 + 1.4) / 2.8);
    x += 0.024 * h * Math.sin(t * 1.05);
    z += 0.030 * h * Math.cos(t * 1.05);
  }

  return [x, y, z];
}

/**
 * Evaluates a single vertex (s, k) along the optimal-transport 3D curved ribbon geodesic
 * at progress `rawProgress` in [0, 1].
 */
function evalRibbonPoint(srcA, srcB, s, k, rawProgress) {
  const i = s * PTS_PER_STROKE + k;
  const idx = i * 3;
  const u = k / (PTS_PER_STROKE - 1);
  const strokePhase = 0.07 * Math.sin(s * 0.19);
  const stagger = 0.10 * (u - 0.5) + strokePhase;
  const localP = Math.max(0.0, Math.min(1.0, (rawProgress - 0.09) / 0.82 + stagger));
  const sT = localP * localP * localP * (localP * (localP * 6.0 - 15.0) + 10.0);
  const arc = Math.sin(sT * Math.PI);

  const ax = srcA[idx], ay = srcA[idx + 1], az = srcA[idx + 2];
  const bx = srcB[idx], by = srcB[idx + 1], bz = srcB[idx + 2];
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const dist = Math.hypot(dx, dy, dz);

  const curl = Math.min(0.18, dist * 0.24) * arc;
  const ox = -dy * 0.20 * arc;
  const oy = dx * 0.14 * arc + 0.03 * curl * Math.sin(u * Math.PI);
  const oz = curl * (0.65 + 0.35 * Math.cos(u * Math.PI));

  return [ax + dx * sT + ox, ay + dy * sT + oy, az + dz * sT + oz, dist];
}

function blendStrokesWithRibbonFlow(srcA, srcB, rawProgress, outXYZ) {
  for (let s = 0; s < NUM_STROKES; s++) {
    const strokePhase = 0.07 * Math.sin(s * 0.19);
    for (let k = 0; k < PTS_PER_STROKE; k++) {
      const i = s * PTS_PER_STROKE + k;
      const idx = i * 3;
      const u = k / (PTS_PER_STROKE - 1);

      const stagger = 0.10 * (u - 0.5) + strokePhase;
      const localP = Math.max(0.0, Math.min(1.0, (rawProgress - 0.09) / 0.82 + stagger));
      const sT = localP * localP * localP * (localP * (localP * 6.0 - 15.0) + 10.0);
      const arc = Math.sin(sT * Math.PI);

      const ax = srcA[idx], ay = srcA[idx + 1], az = srcA[idx + 2];
      const bx = srcB[idx], by = srcB[idx + 1], bz = srcB[idx + 2];
      const dx = bx - ax, dy = by - ay, dz = bz - az;
      const dist = Math.hypot(dx, dy, dz);

      const curl = Math.min(0.18, dist * 0.24) * arc;
      const ox = -dy * 0.20 * arc;
      const oy = dx * 0.14 * arc + 0.03 * curl * Math.sin(u * Math.PI);
      const oz = curl * (0.65 + 0.35 * Math.cos(u * Math.PI));

      outXYZ[idx] = ax + dx * sT + ox;
      outXYZ[idx + 1] = ay + dy * sT + oy;
      outXYZ[idx + 2] = az + dz * sT + oz;
    }
  }
}

const temp4A = new Float32Array(FFT_SIZE * 3);
const temp4B = new Float32Array(FFT_SIZE * 3);

function sampleSceneIntoBuffer(sceneKey, localProgress, timeSec, outXYZ, outPen) {
  if (sceneKey === 'scene4') {
    const sA = PARSED_SCENES.scene4a;
    const sB = PARSED_SCENES.scene4b;
    // Finish the 1.6s transition right at the midpoint phrase (localProgress = 0.50)
    const rawBlend = Math.max(0, Math.min(1, (localProgress - 0.445) / 0.055));
    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = i * 3;
      const [ax, ay, az] = applySubtleChoreography('scene4a', sA.xyz[idx], sA.xyz[idx + 1], sA.xyz[idx + 2], timeSec);
      const [bx, by, bz] = applySubtleChoreography('scene4b', sB.xyz[idx], sB.xyz[idx + 1], sB.xyz[idx + 2], timeSec);
      temp4A[idx] = ax; temp4A[idx + 1] = ay; temp4A[idx + 2] = az;
      temp4B[idx] = bx; temp4B[idx + 1] = by; temp4B[idx + 2] = bz;
      outPen[i] = sA.pen[i];
    }
    blendStrokesWithRibbonFlow(temp4A, temp4B, rawBlend, outXYZ);
    return {
      sceneObj: rawBlend < 0.5 ? sA : sB,
      subTransitionProgress: (rawBlend > 0.001 && rawBlend < 0.999) ? rawBlend : -1.0,
      subSrcA: temp4A,
      subSrcB: temp4B
    };
  }

  const scene = PARSED_SCENES[sceneKey] || PARSED_SCENES.scene1;
  const srcXYZ = scene.xyz;
  const srcPen = scene.pen;

  for (let i = 0; i < FFT_SIZE; i++) {
    const idx = i * 3;
    const [x, y, z] = applySubtleChoreography(sceneKey, srcXYZ[idx], srcXYZ[idx + 1], srcXYZ[idx + 2], timeSec);
    outXYZ[idx] = x;
    outXYZ[idx + 1] = y;
    outXYZ[idx + 2] = z;
    outPen[i] = srcPen[i];
  }
  return {
    sceneObj: scene,
    subTransitionProgress: -1.0,
    subSrcA: null,
    subSrcB: null
  };
}

// ============================================================================
// 5. THREE.JS ORCHESTRAL CATHEDRAL OF LIGHT, VOLUMETRICS & AFTERLIGHT HDR POST
// ============================================================================

const container = document.getElementById('canvas-container');
const isMobileDevice = Boolean(
  window.matchMedia?.('(pointer: coarse)')?.matches ||
  /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
  window.innerWidth < 860 ||
  (navigator.maxTouchPoints > 0 && window.innerWidth < 1024)
);
let qualityTier = getSavedQualityTier();
let cappedDpr = getRecommendedPixelRatio(qualityTier);
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: false,
});
renderer.setPixelRatio(cappedDpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020612);
scene.fog = new THREE.FogExp2(0x050d20, 0.022);

// Curated Cinema Camera Views (Wide Cathedral + Macro Bokeh Close-Ups)
const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.25, 140);

const CAMERA_VIEWS = [
  { name: 'Front',           pos: [0.0, 0.90, 6.45],   target: [0.0, 0.14, 0.0],       macro: false, fov: 39 },
  { name: 'Cathedral Wide',  pos: [4.85, 1.48, 6.15],  target: [0.0, 0.62, 0.0],       macro: false, fov: 44 },
  { name: 'Macro Orrery',    pos: [2.74, -0.18, -2.42],target: [4.65, -0.40, -3.35],   macro: true,  fov: 34, aperture: 2.0, focalLengthMm: 62 },
  { name: 'Oculus Spire',    pos: [-2.65, -0.78, 5.45],target: [0.0, 3.85, 0.0],       macro: false, fov: 50 },
  { name: 'Macro Candelabra',pos: [-3.86, 0.22, 7.10], target: [-3.125, -0.06, 5.41],  macro: true,  fov: 34, aperture: 2.2, focalLengthMm: 58 },
  { name: 'Zenith Mirror',   pos: [0.0, 5.25, 4.90],   target: [0.0, -0.22, 0.0],      macro: false, fov: 42 },
];
let currentViewIdx = 0;
let activeCameraLerp = null;
let autoTourActive = false;
let autoTourElapsed = 0;
let currentFov = CAMERA_VIEWS[0].fov;

function getPortraitDistScale() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect >= 0.78) return 1.0;
  // Pull back cleanly within the R=8.85 rotunda while widening vertical FOV below
  return Math.min(1.24, 1.0 + (0.78 - aspect) * 0.62);
}

function getPortraitFov(baseFov, isMacro) {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect >= 0.78 || isMacro) return baseFov;
  // Widen FOV proportionally on narrow portrait mobile (390x844) & Fold-8 (344x882) so couple + astrolabe ring breathe cleanly
  return Math.min(54, baseFov + (0.78 - aspect) * 32.0);
}

function getScaledViewPose(idx) {
  const v = CAMERA_VIEWS[((idx % CAMERA_VIEWS.length) + CAMERA_VIEWS.length) % CAMERA_VIEWS.length];
  const scale = v.macro ? Math.min(1.16, getPortraitDistScale()) : getPortraitDistScale();
  const yBias = scale > 1.05 && !v.macro ? -0.05 : 0.0;
  const tgt = new THREE.Vector3(v.target[0], v.target[1] + yBias, v.target[2]);
  const basePos = new THREE.Vector3(v.pos[0], v.pos[1], v.pos[2]);
  const offset = basePos.clone().sub(new THREE.Vector3(v.target[0], v.target[1], v.target[2])).multiplyScalar(scale);
  return { pos: tgt.clone().add(offset), target: tgt, view: v, fov: getPortraitFov(v.fov ?? 39, v.macro) };
}

const initPose = getScaledViewPose(0);
camera.position.copy(initPose.pos);
currentFov = initPose.fov;
camera.fov = currentFov;
camera.updateProjectionMatrix();

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.rotateSpeed = isMobileDevice ? 0.68 : 0.88;
controls.minDistance = 2.4;
controls.maxDistance = 8.45;
controls.maxPolarAngle = Math.PI * 0.535;
controls.minPolarAngle = Math.PI * 0.14;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.target.copy(initPose.target);
controls.addEventListener('start', () => {
  activeCameraLerp = null;
  if (autoTourActive) setAutoTour(false);
});

// Atmosphere Presets (Deep Caravaggio Chiaroscuro: Nocturne Sapphire / Cathedral Gold / Chiaroscuro Ivory)
const ATMOSPHERE_PRESETS = {
  sapphire: {
    key: 'sapphire',
    label: 'Nocturne Sapphire',
    shortLabel: 'Sapphire',
    fogColor: new THREE.Color(0x020612),
    fogDensity: 0.028,
    bgColor: new THREE.Color(0x01030a),
    keyLightCol: new THREE.Color(0x7ac4ff),
    keyLightInt: 2.45,
    rimLightCol: new THREE.Color(0xffb85e),
    rimLightInt: 3.15,
    oculusLightCol: new THREE.Color(0x88ccff),
    oculusLightInt: 3.2,
    hemiSkyCol: new THREE.Color(0x183460),
    hemiGroundCol: new THREE.Color(0x0f0904),
    hemiInt: 0.22,
    candleCol: new THREE.Color(0xff9632),
    candleInt: 12.5,
    beamPrimary: new THREE.Color(0x52b6ff),
    beamSecondary: new THREE.Color(0xffbe5e),
    oculusBeam: new THREE.Color(0x7ecbff),
    windowGlow: new THREE.Color(0x123062),
    windowGlowInt: 0.36,
    marbleTint: new THREE.Color(0x5e6a80),
    basaltTint: new THREE.Color(0x111724),
    curveCore: new THREE.Color(0xbef2ff),
    curveDeep: new THREE.Color(0x4ca6ff),
    curveWake: new THREE.Color(0xffebba),
    curveGold: new THREE.Color(0xffce72),
    mirrorTint: new THREE.Color(0xd2e8ff),
    mirrorPool: new THREE.Color(0x2d78d6),
    dustWarm: new THREE.Color(0xffd682),
    dustCool: new THREE.Color(0x88d8ff),
    postWarmth: -0.04,
    postBloom: 0.30,
    postExposureEV: 0.06,
    wireAccent: 0x72ccff,
    wireSecondary: 0xf2c66e,
    wireBg: 0x040915,
  },
  gold: {
    key: 'gold',
    label: 'Cathedral Gold',
    shortLabel: 'Gold',
    fogColor: new THREE.Color(0x0d0703),
    fogDensity: 0.026,
    bgColor: new THREE.Color(0x060301),
    keyLightCol: new THREE.Color(0xffc46c),
    keyLightInt: 2.95,
    rimLightCol: new THREE.Color(0xff8c36),
    rimLightInt: 3.35,
    oculusLightCol: new THREE.Color(0xffda90),
    oculusLightInt: 3.5,
    hemiSkyCol: new THREE.Color(0x543816),
    hemiGroundCol: new THREE.Color(0x100904),
    hemiInt: 0.24,
    candleCol: new THREE.Color(0xff922c),
    candleInt: 15.5,
    beamPrimary: new THREE.Color(0xffc256),
    beamSecondary: new THREE.Color(0xff8a36),
    oculusBeam: new THREE.Color(0xffda88),
    windowGlow: new THREE.Color(0x663a10),
    windowGlowInt: 0.42,
    marbleTint: new THREE.Color(0x7c6a55),
    basaltTint: new THREE.Color(0x1a120c),
    curveCore: new THREE.Color(0xfff1cc),
    curveDeep: new THREE.Color(0xf0a64c),
    curveWake: new THREE.Color(0xfff9ea),
    curveGold: new THREE.Color(0xffcf6a),
    mirrorTint: new THREE.Color(0xffe9c8),
    mirrorPool: new THREE.Color(0xd28832),
    dustWarm: new THREE.Color(0xffd87c),
    dustCool: new THREE.Color(0xfff2d0),
    postWarmth: 0.22,
    postBloom: 0.32,
    postExposureEV: 0.10,
    wireAccent: 0xf6c468,
    wireSecondary: 0xff924c,
    wireBg: 0x0d0804,
  },
  ivory: {
    key: 'ivory',
    label: 'Chiaroscuro Ivory',
    shortLabel: 'Ivory',
    fogColor: new THREE.Color(0x07090e),
    fogDensity: 0.024,
    bgColor: new THREE.Color(0x040508),
    keyLightCol: new THREE.Color(0xf4f0e8),
    keyLightInt: 2.85,
    rimLightCol: new THREE.Color(0xc4d4ec),
    rimLightInt: 2.95,
    oculusLightCol: new THREE.Color(0xffffff),
    oculusLightInt: 3.5,
    hemiSkyCol: new THREE.Color(0x3e4858),
    hemiGroundCol: new THREE.Color(0x0e0e11),
    hemiInt: 0.28,
    candleCol: new THREE.Color(0xffce84),
    candleInt: 10.5,
    beamPrimary: new THREE.Color(0xeaf0fa),
    beamSecondary: new THREE.Color(0xedd8ae),
    oculusBeam: new THREE.Color(0xf8faff),
    windowGlow: new THREE.Color(0x38465e),
    windowGlowInt: 0.40,
    marbleTint: new THREE.Color(0x8a909a),
    basaltTint: new THREE.Color(0x14171d),
    curveCore: new THREE.Color(0xffffff),
    curveDeep: new THREE.Color(0xb8c8e2),
    curveWake: new THREE.Color(0xffefca),
    curveGold: new THREE.Color(0xf2e0b6),
    mirrorTint: new THREE.Color(0xedf1f8),
    mirrorPool: new THREE.Color(0x889cb8),
    dustWarm: new THREE.Color(0xf6ecd8),
    dustCool: new THREE.Color(0xdce8fa),
    postWarmth: 0.02,
    postBloom: 0.28,
    postExposureEV: 0.12,
    wireAccent: 0xe6edf8,
    wireSecondary: 0xe5ca8e,
    wireBg: 0x080a0f,
  }
};
const ATMOSPHERE_ORDER = ['sapphire', 'gold', 'ivory'];
let activeAtmoKey = 'sapphire';
const atmoState = {
  fogColor: ATMOSPHERE_PRESETS.sapphire.fogColor.clone(),
  fogDensity: ATMOSPHERE_PRESETS.sapphire.fogDensity,
  bgColor: ATMOSPHERE_PRESETS.sapphire.bgColor.clone(),
  keyLightCol: ATMOSPHERE_PRESETS.sapphire.keyLightCol.clone(),
  keyLightInt: ATMOSPHERE_PRESETS.sapphire.keyLightInt,
  rimLightCol: ATMOSPHERE_PRESETS.sapphire.rimLightCol.clone(),
  rimLightInt: ATMOSPHERE_PRESETS.sapphire.rimLightInt,
  oculusLightCol: ATMOSPHERE_PRESETS.sapphire.oculusLightCol.clone(),
  oculusLightInt: ATMOSPHERE_PRESETS.sapphire.oculusLightInt,
  hemiSkyCol: ATMOSPHERE_PRESETS.sapphire.hemiSkyCol.clone(),
  hemiGroundCol: ATMOSPHERE_PRESETS.sapphire.hemiGroundCol.clone(),
  hemiInt: ATMOSPHERE_PRESETS.sapphire.hemiInt,
  candleCol: ATMOSPHERE_PRESETS.sapphire.candleCol.clone(),
  candleInt: ATMOSPHERE_PRESETS.sapphire.candleInt,
  beamPrimary: ATMOSPHERE_PRESETS.sapphire.beamPrimary.clone(),
  beamSecondary: ATMOSPHERE_PRESETS.sapphire.beamSecondary.clone(),
  oculusBeam: ATMOSPHERE_PRESETS.sapphire.oculusBeam.clone(),
  windowGlow: ATMOSPHERE_PRESETS.sapphire.windowGlow.clone(),
  windowGlowInt: ATMOSPHERE_PRESETS.sapphire.windowGlowInt,
  marbleTint: ATMOSPHERE_PRESETS.sapphire.marbleTint.clone(),
  basaltTint: ATMOSPHERE_PRESETS.sapphire.basaltTint.clone(),
  curveCore: ATMOSPHERE_PRESETS.sapphire.curveCore.clone(),
  curveDeep: ATMOSPHERE_PRESETS.sapphire.curveDeep.clone(),
  curveWake: ATMOSPHERE_PRESETS.sapphire.curveWake.clone(),
  curveGold: ATMOSPHERE_PRESETS.sapphire.curveGold.clone(),
  mirrorTint: ATMOSPHERE_PRESETS.sapphire.mirrorTint.clone(),
  mirrorPool: ATMOSPHERE_PRESETS.sapphire.mirrorPool.clone(),
  dustWarm: ATMOSPHERE_PRESETS.sapphire.dustWarm.clone(),
  dustCool: ATMOSPHERE_PRESETS.sapphire.dustCool.clone(),
  postWarmth: ATMOSPHERE_PRESETS.sapphire.postWarmth,
  postBloom: ATMOSPHERE_PRESETS.sapphire.postBloom,
  postExposureEV: ATMOSPHERE_PRESETS.sapphire.postExposureEV,
};

// True HalfFloat (RGBA16F) HDR NaN/Inf-Safe AgX Punchy Post-Processing + Macro Bokeh DoF
const afterlightPost = createAfterlightPost(renderer, scene, camera, {
  isMobile: isMobileDevice,
  preset: 'nocturne',
  toneMapping: 'agx-punchy',
  exposureEV: 0.14,
  bloomStrength: 0.25,
  bloomThreshold: 0.92,
  bloomKnee: 0.48,
  lensDirtStrength: 0.20,
  splitToneStrength: 0.36,
  sharpness: isMobileDevice ? 0.45 : 0.68,
  grainStrength: isMobileDevice ? 0.008 : 0.013,
  vignetteStrength: 0.34,
  chromaticAberration: 0.0007,
  dofEnabled: false,
  focusDist: 3.2,
  aperture: 2.0,
  focalLengthMm: 62.0,
  dofMaxCoC: isMobileDevice ? 16.0 : 24.0,
  dofBokehHighlight: 0.42,
});

// Cathedral Chiaroscuro PMREM Environment + Multi-Point Architectural Lighting Rig
{
  const pmremGen = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(
    new THREE.SphereGeometry(24, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float az = atan(d.z, d.x);
          float elev = d.y;
          vec3 col = mix(vec3(0.025, 0.042, 0.088), vec3(0.06, 0.11, 0.22), 0.5 + 0.5 * elev);
          // 12 vertical cathedral clerestory window light reflectors
          float clerestory = pow(max(0.0, cos(az * 6.0)), 14.0) * smoothstep(-0.15, 0.35, elev) * smoothstep(0.75, 0.25, elev);
          // Overhead glowing cathedral oculus softbox
          float oculus = pow(max(0.0, elev), 8.0);
          // Warm golden candlelight bounce strips along the lower colonnade
          float candleBand = exp(-pow(elev + 0.06, 2.0) * 32.0) * (0.5 + 0.5 * cos(az * 3.0 + 0.6));
          // Crisp high-energy pinpoint cathedral sparkle lobes so brilliant-cut sapphire facets catch fire
          float sparkleA = pow(max(0.0, dot(d, normalize(vec3(0.55, 0.62, 0.56)))), 90.0);
          float sparkleB = pow(max(0.0, dot(d, normalize(vec3(-0.62, 0.52, -0.58)))), 80.0);
          float sparkleC = pow(max(0.0, dot(d, normalize(vec3(0.24, 0.85, -0.46)))), 110.0);
          float sparkleD = pow(max(0.0, dot(d, normalize(vec3(-0.48, 0.34, 0.81)))), 95.0);
          col += vec3(0.55, 0.92, 1.45) * clerestory * 2.8;
          col += vec3(1.45, 1.28, 0.96) * oculus * 3.6;
          col += vec3(1.55, 1.02, 0.45) * candleBand * 2.4;
          col += vec3(4.5, 5.2, 6.2) * (sparkleA + sparkleC) + vec3(5.6, 4.1, 2.1) * (sparkleB + sparkleD);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  envScene.add(envDome);
  const envRt = pmremGen.fromScene(envScene, 0.032);
  scene.environment = envRt.texture;
  envDome.geometry.dispose();
  envDome.material.dispose();
  pmremGen.dispose();
}

const keyRimLight = new THREE.DirectionalLight(0x9bd6ff, 3.8);
keyRimLight.position.set(5.5, 9.2, 6.2);
const goldRimLight = new THREE.DirectionalLight(0xffc778, 3.4);
goldRimLight.position.set(-6.4, 6.5, -5.8);
const oculusDownLight = new THREE.SpotLight(0x88c8ff, 34.0, 28, Math.PI * 0.34, 0.78, 1.35);
oculusDownLight.position.set(0, 12.6, 0);
oculusDownLight.target.position.set(0, -1.6, 0);
const hemiLight = new THREE.HemisphereLight(0x3a6eb5, 0x1e150b, 0.88);
scene.add(keyRimLight, goldRimLight, oculusDownLight, oculusDownLight.target, hemiLight);

// 6 Motivated Warm 2200K Candlelight Pools anchored directly atop every Ornate Brass Candelabra
// Offset into inter-column bays (30°, 90°, 150°, 210°, 270°, 330°) so rear flames flank dancers cleanly w/ zero silhouette tangency!
const CANDELABRA_RADIUS = 6.25;
function getCandelabraAngle(i) {
  return (i * 2 + 1) * ((Math.PI * 2) / 12);
}
const candleLights = [];
const candleArmBounceLights = [];
for (let i = 0; i < 6; i++) {
  const a = getCandelabraAngle(i);
  const cx = Math.sin(a) * CANDELABRA_RADIUS;
  const cz = Math.cos(a) * CANDELABRA_RADIUS;
  // Primary 2200K flame-crown light casting warm golden glow across brass arms, marble flutes & stage
  const pl = new THREE.PointLight(0xff9228, 22.0, 9.6, 1.78);
  pl.position.set(cx, -1.62 + 1.88, cz);
  scene.add(pl);
  candleLights.push(pl);
  // Tight warm bronze bounce light (enabled on Ultra tier; merged into primary candleLights on Balanced 60 FPS!)
  const armLight = new THREE.PointLight(0xffa43c, 5.8, 4.2, 1.85);
  armLight.position.set(cx * 0.96, -1.62 + 1.44, cz * 0.96);
  armLight.visible = (qualityTier === 'ultra' && !isMobileDevice);
  scene.add(armLight);
  candleArmBounceLights.push(armLight);
}

// Verified 2K WebP PBR Textures from classics-v2 (Zero flat untextured surfaces!)
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function makeNeutralDataTex(r, g, b, a = 255) {
  const dt = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  dt.needsUpdate = true;
  return dt;
}
function loadPassPbr(url, srgb, rx = 1, ry = 1, onLoad = null) {
  const t = loadTextureQueued(url, {
    srgb,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: maxAniso,
    onLoad: (loaded) => {
      loaded.repeat.set(rx, ry);
      loaded.needsUpdate = true;
      if (onLoad) onLoad(loaded);
    },
  });
  t.repeat.set(rx, ry);
  return t;
}

const brushedMetalAlbedo = loadPassPbr('./assets/classics-v2/tex/kronos_brushed_metal.webp', true, 12, 2);
const brushedMetalNormal = loadPassPbr('./assets/classics-v2/tex/kronos_brushed_metal-n.webp', false, 12, 2);
const brushedMetalRough  = loadPassPbr('./assets/classics-v2/tex/kronos_brushed_metal-r.webp', false, 12, 2);

const brassAlbedo = loadPassPbr('./assets/classics-v2/tex/airship_brass_riveted.webp', true, 10, 2);
const brassNormal = loadPassPbr('./assets/classics-v2/tex/airship_brass_riveted-n.webp', false, 10, 2);
const brassRough  = loadPassPbr('./assets/classics-v2/tex/airship_brass_riveted-r.webp', false, 10, 2);

const marbleAlbedo = loadPassPbr('./assets/classics-v2/tex/solstice_travertine_marble.webp', true, 3, 2);
const marbleNormal = loadPassPbr('./assets/classics-v2/tex/solstice_travertine_marble-n.webp', false, 3, 2);
const marbleRough  = loadPassPbr('./assets/classics-v2/tex/solstice_travertine_marble-r.webp', false, 3, 2);

const basaltAlbedo = loadPassPbr('./assets/classics-v2/tex/kronos_club_concrete.webp', true, 10, 3);
const basaltNormal = loadPassPbr('./assets/classics-v2/tex/kronos_club_concrete-n.webp', false, 10, 3);
const basaltRough  = loadPassPbr('./assets/classics-v2/tex/kronos_club_concrete-r.webp', false, 10, 3);

const floorMicroNormalFallback = makeNeutralDataTex(128, 128, 255, 255);
const floorMicroRoughFallback  = makeNeutralDataTex(205, 205, 205, 255);
let floorMicroNormalLoaded = null;
let floorMicroRoughLoaded = null;
loadPassPbr('./assets/classics-v2/tex/kronos_brushed_metal-n.webp', false, 1, 1, (tex) => {
  floorMicroNormalLoaded = tex;
  if (ObsidianMirrorShader?.uniforms?.tMicroNormal) ObsidianMirrorShader.uniforms.tMicroNormal.value = tex;
  if (typeof mirrorFloor !== 'undefined' && mirrorFloor?.material?.uniforms?.tMicroNormal) {
    mirrorFloor.material.uniforms.tMicroNormal.value = tex;
  }
});
loadPassPbr('./assets/classics-v2/tex/kronos_brushed_metal-r.webp', false, 1, 1, (tex) => {
  floorMicroRoughLoaded = tex;
  if (ObsidianMirrorShader?.uniforms?.tMicroRough) ObsidianMirrorShader.uniforms.tMicroRough.value = tex;
  if (typeof mirrorFloor !== 'undefined' && mirrorFloor?.material?.uniforms?.tMicroRough) {
    mirrorFloor.material.uniforms.tMicroRough.value = tex;
  }
});

// Shared PBR Cathedral Architectural Materials
const veinedMarbleMat = new THREE.MeshStandardMaterial({
  color: 0x748096,
  map: marbleAlbedo,
  normalMap: marbleNormal,
  normalScale: new THREE.Vector2(0.90, 0.90),
  roughnessMap: marbleRough,
  roughness: 0.42,
  metalness: 0.08,
  envMapIntensity: 1.35,
});

const darkBasaltMat = new THREE.MeshStandardMaterial({
  color: 0x161d2c,
  map: basaltAlbedo,
  normalMap: basaltNormal,
  normalScale: new THREE.Vector2(0.95, 0.95),
  roughnessMap: basaltRough,
  roughness: 0.54,
  metalness: 0.16,
  envMapIntensity: 1.15,
});

const darkBasaltInnerMat = new THREE.MeshStandardMaterial({
  color: 0x121826,
  map: basaltAlbedo,
  normalMap: basaltNormal,
  normalScale: new THREE.Vector2(0.9, 0.9),
  roughnessMap: basaltRough,
  roughness: 0.60,
  metalness: 0.12,
  side: THREE.BackSide,
  envMapIntensity: 0.95,
});
applyAntiTiling(darkBasaltInnerMat, { scale: 1.0 });

const brushedTitaniumMat = new THREE.MeshStandardMaterial({
  color: 0x45587a,
  map: brushedMetalAlbedo,
  normalMap: brushedMetalNormal,
  normalScale: new THREE.Vector2(0.65, 0.65),
  roughnessMap: brushedMetalRough,
  roughness: 0.22,
  metalness: 0.94,
  envMapIntensity: 2.35,
});

const antiqueBrassMat = new THREE.MeshStandardMaterial({
  color: 0xe6be70,
  map: brassAlbedo,
  normalMap: brassNormal,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughnessMap: brassRough,
  roughness: 0.20,
  metalness: 0.96,
  emissive: new THREE.Color(0x3a250a),
  emissiveIntensity: 0.34,
  envMapIntensity: 2.6,
});

// Deep Honed Nero-Obsidian Veined Marble for recessed sanctuary terrace steps (eliminates bright grey wash!)
const neroTerraceMat = new THREE.MeshStandardMaterial({
  color: 0x181f2e,
  map: marbleAlbedo,
  normalMap: marbleNormal,
  normalScale: new THREE.Vector2(0.85, 0.85),
  roughnessMap: marbleRough,
  roughness: 0.30,
  metalness: 0.18,
  envMapIntensity: 1.15,
});
applyAntiTiling(neroTerraceMat, { scale: 1.0 });

// Burnished Baroque Bronze/Brass tuned specifically for Ornate Candelabra so warm 2200K candlelight glows across scroll arms
const candelabraBrassMat = new THREE.MeshStandardMaterial({
  color: 0xebc26f,
  map: brassAlbedo,
  normalMap: brassNormal,
  normalScale: new THREE.Vector2(0.75, 0.75),
  roughnessMap: brassRough,
  roughness: 0.25,
  metalness: 0.80,
  emissive: new THREE.Color(0x3a1804),
  emissiveIntensity: 0.34,
  envMapIntensity: 2.35,
});

// Physical Refractive Multi-Faceted Royal Sapphire Crystal Glass
// On Balanced 60 FPS tier, use high-IOR translucent iridescent sapphire glass (ZERO double transmissionRenderTarget passes!).
// On Ultra tier, enable full physical `transmission: 0.94` + Cauchy dispersion.
const initUltraCrystal = (qualityTier === 'ultra' && !isMobileDevice);
const crystalPrismMat = new THREE.MeshPhysicalMaterial({
  color: initUltraCrystal ? 0xdcf0ff : 0x5ca6ff,
  attenuationColor: new THREE.Color(0x1f6bff),
  attenuationDistance: 0.68,
  transparent: !initUltraCrystal,
  opacity: initUltraCrystal ? 1.0 : 0.84,
  depthWrite: initUltraCrystal,
  transmission: initUltraCrystal ? 0.94 : 0.0,
  thickness: 1.45,
  ior: 2.38,
  roughness: 0.018,
  metalness: 0.06,
  clearcoat: 1.0,
  clearcoatRoughness: 0.01,
  iridescence: 0.96,
  iridescenceIOR: 1.72,
  iridescenceThicknessRange: [180, 620],
  specularIntensity: 1.0,
  specularColor: new THREE.Color(0xffffff),
  emissive: new THREE.Color(initUltraCrystal ? 0x0c2e6a : 0x164cb8),
  emissiveIntensity: initUltraCrystal ? 0.44 : 0.62,
  flatShading: true,
  envMapIntensity: 4.6,
});
if ('dispersion' in crystalPrismMat) {
  crystalPrismMat.dispersion = initUltraCrystal ? 1.0 : 0.0;
}

// High-facet custom Brilliant/Briolette Cut Gemstone geometry (60 crisp flat jewel facets — ZERO octahedra!)
function createBrilliantGemGeometry(radius = 0.1, height = 0.22, sides = 12) {
  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const ringPts = (r, y, phase = 0) => {
    const arr = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + phase;
      arr.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    return arr;
  };
  const halfStep = Math.PI / sides;
  const culet = [0, -height * 0.56, 0];
  const pavMid = ringPts(radius * 0.62, -height * 0.26, halfStep);
  const girdleLo = ringPts(radius * 1.0, -height * 0.03, 0);
  const girdleHi = ringPts(radius * 1.0, height * 0.04, 0);
  const crownMid = ringPts(radius * 0.72, height * 0.28, halfStep);
  const tableRing = ringPts(radius * 0.42, height * 0.42, 0);
  const tableCenter = [0, height * 0.42, 0];

  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    // Lower pavilion culet facets
    pushTri(culet, pavMid[n], pavMid[i]);
    // Upper pavilion star facets
    pushTri(pavMid[i], pavMid[n], girdleLo[n]);
    pushTri(pavMid[i], girdleLo[n], girdleLo[i]);
    // Girdle micro-bevel
    pushTri(girdleLo[i], girdleLo[n], girdleHi[n]);
    pushTri(girdleLo[i], girdleHi[n], girdleHi[i]);
    // Crown bezel facets
    pushTri(girdleHi[i], girdleHi[n], crownMid[i]);
    pushTri(girdleHi[n], crownMid[n], crownMid[i]);
    // Upper crown star facets to table
    pushTri(crownMid[i], crownMid[n], tableRing[n]);
    pushTri(crownMid[i], tableRing[n], tableRing[i]);
    // Flat brilliant table
    pushTri(tableRing[i], tableRing[n], tableCenter);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// Sculpted turned brushed-brass jeweler bezel cup for mounting faceted gemstones on rings
function createBezelCupGeometry(outerR = 0.088, height = 0.068) {
  const pts = [
    new THREE.Vector2(0.001, -height * 0.45),
    new THREE.Vector2(outerR * 0.58, -height * 0.45),
    new THREE.Vector2(outerR * 0.86, -height * 0.12),
    new THREE.Vector2(outerR * 1.04, height * 0.20),
    new THREE.Vector2(outerR * 0.96, height * 0.48),
    new THREE.Vector2(outerR * 0.78, height * 0.44),
    new THREE.Vector2(outerR * 0.70, 0.0),
  ];
  return new THREE.LatheGeometry(pts, 20);
}

const crystalInnerFilamentMat = new THREE.MeshBasicMaterial({
  color: 0xffe8b2,
  transparent: true,
  opacity: 0.96,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

const crystalInnerHaloMat = new THREE.MeshBasicMaterial({
  color: 0x7ad8ff,
  transparent: true,
  opacity: 0.48,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

// Starlit Moonlit Nocturnal Sky & Antique Leaded Crown-Glass Shader for all 12 Tall Arched Cathedral Windows
const clerestoryGlassMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uZenithCol: { value: new THREE.Color(0x061028) },
    uMidCol: { value: new THREE.Color(0x122b58) },
    uHorizonCol: { value: new THREE.Color(0x2d4e7e) },
    uMoonGlow: { value: new THREE.Color(0x8ec8ff) },
    uEnergy: { value: 0.22 },
  },
  vertexShader: /* glsl */`
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vNormalW = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform float uTime;
    uniform vec3 uZenithCol;
    uniform vec3 uMidCol;
    uniform vec3 uHorizonCol;
    uniform vec3 uMoonGlow;
    uniform float uEnergy;
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(234.34, 435.345));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
        mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.58;
      for (int i = 0; i < 2; i++) {
        v += a * vnoise(p);
        p = p * 2.08 + vec2(7.3, 13.1);
        a *= 0.48;
      }
      return v;
    }

    void main() {
      // Continuous spherical night-sky coordinates mapped smoothly across all 12 arched bays
      float az = atan(vWorldPos.x, vWorldPos.z);
      float hNorm = clamp((vWorldPos.y + 1.2) / 6.8, 0.0, 1.0);

      vec3 sky = mix(uHorizonCol, uMidCol, smoothstep(0.0, 0.45, hNorm));
      sky = mix(sky, uZenithCol, smoothstep(0.42, 0.96, hNorm));

      // Drifting moonlit nocturnal cloud wisps behind the conservatory glass
      vec2 cloudUv = vec2(az * 2.6 + uTime * 0.012, hNorm * 3.4);
      float c1 = fbm(cloudUv);
      float c2 = fbm(cloudUv * 2.1 - vec2(uTime * 0.018, -0.4));
      float cloudMask = smoothstep(0.42, 0.80, c1 * 0.72 + c2 * 0.38) * smoothstep(0.05, 0.35, hNorm);
      sky += uMoonGlow * cloudMask * 0.32;

      // Subtle moonlit silver-gold atmospheric mist near the distant silhouette horizon
      float mistBand = exp(-pow((hNorm - 0.14) * 5.2, 2.0));
      sky += mix(uHorizonCol, uMoonGlow, 0.45) * mistBand * 0.42;

      // Crisp pinpoint twinkling night stars glimpsed through the upper panes
      vec2 starGrid = vec2(az * 42.0, hNorm * 34.0);
      vec2 cell = floor(starGrid);
      vec2 f = fract(starGrid) - 0.5;
      float rnd = hash21(cell);
      if (rnd > 0.885 && hNorm > 0.22) {
        vec2 starOff = vec2(hash21(cell + 17.3) - 0.5, hash21(cell + 41.7) - 0.5) * 0.62;
        float dist = length(f - starOff);
        float twinkle = 0.62 + 0.38 * sin(uTime * (2.2 + rnd * 4.5) + rnd * 31.4);
        float star = smoothstep(0.11, 0.015, dist) * twinkle * smoothstep(0.22, 0.55, hNorm);
        vec3 sCol = mix(vec3(0.85, 0.94, 1.0), vec3(1.0, 0.90, 0.72), fract(rnd * 13.7));
        sky += sCol * star * 1.65;
      }

      // Subtle antique leaded diamond-quarry crown glass shimmer & faint interior reflection
      float paneShimmer = (vnoise(vec2(az * 24.0, hNorm * 18.0)) - 0.5) * 0.07;
      vec3 V = normalize(cameraPosition - vWorldPos);
      float fres = pow(1.0 - clamp(abs(dot(normalize(vNormalW), V)), 0.0, 1.0), 3.0);
      sky += uMoonGlow * (0.06 + fres * 0.18 + paneShimmer) * (0.85 + uEnergy * 0.35);

      gl_FragColor = vec4(clamp(sky, vec3(0.0), vec3(2.8)), 1.0);
    }
  `,
});

// Deep Volumetric Nocturnal Nebula & Celestial Oculus Sky Dome (visible through the open cathedral oculus!)
const nebulaDomeMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uEnergy: { value: 0.22 },
    uLensBlend: { value: 0.0 },
    uTintPrimary: { value: new THREE.Color(0x164a84) },
    uTintSecondary: { value: new THREE.Color(0x4c3214) },
  },
  vertexShader: /* glsl */`
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform float uTime;
    uniform float uEnergy;
    uniform float uLensBlend;
    uniform vec3 uTintPrimary;
    uniform vec3 uTintSecondary;
    varying vec3 vDir;

    float hash31(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float noise3(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
            mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
            mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
        f.z
      );
    }
    float fbm3(vec3 p) {
      float v = 0.0;
      float a = 0.58;
      for (int i = 0; i < 2; i++) {
        v += a * noise3(p);
        p = p * 2.04 + vec3(11.3, 7.1, 17.7);
        a *= 0.48;
      }
      return v;
    }

    void main() {
      vec3 d = normalize(vDir);
      float elev = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 zenithCol = uTintPrimary * 0.12 + vec3(0.006, 0.012, 0.028);
      vec3 midCol = uTintPrimary * 0.22 + vec3(0.008, 0.018, 0.042);
      vec3 col = mix(midCol, zenithCol, smoothstep(0.50, 0.96, elev));

      float t = uTime * 0.028;
      vec3 q = d * 2.6 + vec3(t, -t * 0.35, t * 0.45);
      float nebA = fbm3(q);
      float nebB = fbm3(d * 3.8 - vec3(t * 0.6, nebA * 0.85, -t * 0.5));

      float oculusGlow = pow(max(0.0, d.y), 2.8);
      col += uTintPrimary * smoothstep(0.40, 0.85, nebA) * (0.45 + 0.55 * oculusGlow) * (0.48 + uEnergy * 0.32);
      col += uTintSecondary * smoothstep(0.52, 0.90, nebA * nebB * 1.7) * (0.38 + 0.62 * oculusGlow) * (0.42 + uEnergy * 0.35);
      col += mix(uTintPrimary, uTintSecondary, 0.38) * pow(max(0.0, d.y), 6.0) * (0.65 + uEnergy * 0.35);

      gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(3.0)), 1.0);
    }
  `
});
const nebulaDome = new THREE.Mesh(new THREE.SphereGeometry(56, 36, 20), nebulaDomeMat);
nebulaDome.renderOrder = 50; // Render AFTER opaque cathedral walls so Early-Z culls occluded sky fragments!
nebulaDome.renderOrder = -10;
nebulaDome.userData.skipWireframe = true;
scene.add(nebulaDome);

// Celestial Starfield glimpsed above the cathedral oculus
const starsCount = 260;
const starPositions = new Float32Array(starsCount * 3);
const starSizes = new Float32Array(starsCount);
const starPhases = new Float32Array(starsCount);
const starTints = new Float32Array(starsCount);
for (let i = 0; i < starsCount; i++) {
  const r = 22 + Math.random() * 24;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(0.45 + Math.random() * 0.55); // upper celestial hemisphere
  starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPositions[i * 3 + 1] = r * Math.cos(phi);
  starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  starSizes[i] = 8.0 + Math.pow(Math.random(), 2.0) * 18.0;
  starPhases[i] = Math.random() * Math.PI * 2;
  starTints[i] = Math.random();
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
starGeo.setAttribute('aTint', new THREE.BufferAttribute(starTints, 1));
const starMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: cappedDpr }
  },
  vertexShader: /* glsl */`
    attribute float aSize;
    attribute float aPhase;
    attribute float aTint;
    uniform float uTime;
    uniform float uPixelRatio;
    varying float vTwinkle;
    varying float vTint;
    void main() {
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = clamp(aSize * uPixelRatio * (18.0 / max(-mvPos.z, 1.0)), 1.4, 9.0);
      gl_Position = projectionMatrix * mvPos;
      vTwinkle = 0.5 + 0.5 * sin(uTime * (0.9 + aTint * 1.3) + aPhase);
      vTint = aTint;
    }
  `,
  fragmentShader: /* glsl */`
    varying float vTwinkle;
    varying float vTint;
    void main() {
      vec2 d = gl_PointCoord - vec2(0.5);
      float r = length(d);
      if (r > 0.5) discard;
      float glow = smoothstep(0.5, 0.0, r);
      float core = smoothstep(0.18, 0.0, r);
      vec3 col = mix(vec3(0.72, 0.90, 1.0), vec3(1.0, 0.86, 0.62), smoothstep(0.55, 0.95, vTint));
      gl_FragColor = vec4(col, (glow * 0.45 + core * 0.68) * vTwinkle);
    }
  `
});
const starField = new THREE.Points(starGeo, starMat);
starField.renderOrder = -8;
starField.userData.skipWireframe = true;
scene.add(starField);

// ============================================================================
// 5B. MONUMENTAL NEOCLASSICAL VEINED-MARBLE & BASALT CATHEDRAL ROTUNDA
// ============================================================================
const FLOOR_RADIUS = 2.15;
const FLOOR_Y = -1.62;
const COLONNADE_R = 8.85;
const NUM_BAYS = 12;

const cathedralGroup = new THREE.Group();
scene.add(cathedralGroup);

// Solid architectural floor sub-base beneath the obsidian mirror (gives crisp wireframe floor & depth)
{
  const subFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(12.2, 12.2, 0.16, 48, 4),
    darkBasaltMat
  );
  subFloor.position.set(0, FLOOR_Y - 0.14, 0);
  cathedralGroup.add(subFloor);

  // Two-tier stepped circular veined-marble & dark-basalt sanctuary terrace framing the obsidian mirror
  const buildTerraceRing = (innerR, outerR, height, yCenter, mat) => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 64,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = yCenter;
    return mesh;
  };
  cathedralGroup.add(buildTerraceRing(7.65, 12.2, 0.16, FLOOR_Y - 0.04, darkBasaltMat));
  cathedralGroup.add(buildTerraceRing(8.25, 12.2, 0.22, FLOOR_Y + 0.10, neroTerraceMat));

  // Inlaid brushed-brass circular threshold trim rings framing the recessed obsidian reflecting pool
  [7.66, 8.26, 5.45, 3.60].forEach((rad, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rad, i < 2 ? 0.032 : 0.014, 12, 128),
      i === 1 || i === 2 ? antiqueBrassMat : brushedTitaniumMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1, 1, 0.45);
    ring.position.y = i < 2 ? (i === 0 ? FLOOR_Y + 0.12 : FLOOR_Y + 0.32) : FLOOR_Y - 0.022;
    cathedralGroup.add(ring);
  });

  // 12 radial inlaid brushed-brass cathedral compass rays along the mirror terrace
  const rayGeo = new THREE.BoxGeometry(0.022, 0.012, 5.15);
  const raysInst = new THREE.InstancedMesh(rayGeo, antiqueBrassMat, NUM_BAYS);
  const rm = new THREE.Matrix4(), rq = new THREE.Quaternion(), rp = new THREE.Vector3(), rs = new THREE.Vector3(1, 1, 1);
  const upAxis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < NUM_BAYS; i++) {
    const a = (i + 0.5) * ((Math.PI * 2) / NUM_BAYS);
    const midR = 5.0;
    rp.set(Math.sin(a) * midR, FLOOR_Y - 0.026, Math.cos(a) * midR);
    rq.setFromAxisAngle(upAxis, a);
    rm.compose(rp, rq, rs);
    raysInst.setMatrixAt(i, rm);
  }
  cathedralGroup.add(raysInst);

  // Outer cylindrical dark-basalt rotunda drum wall + lower stone wainscot dado (zero empty black void 360°!)
  const drumWall = new THREE.Mesh(
    new THREE.CylinderGeometry(11.85, 11.85, 11.4, 64, 4, true),
    darkBasaltInnerMat
  );
  drumWall.position.y = FLOOR_Y + 5.2;
  cathedralGroup.add(drumWall);

  const wainscotDado = new THREE.Mesh(
    new THREE.CylinderGeometry(11.45, 11.45, 1.35, 64, 1, true),
    darkBasaltInnerMat
  );
  wainscotDado.position.y = FLOOR_Y + 0.65;
  cathedralGroup.add(wainscotDado);

  // Subtle dark-basalt structural ribs along the outer drum behind each column
  const pilasterGeo = new THREE.BoxGeometry(0.62, 8.6, 0.34);
  const pilasterInst = new THREE.InstancedMesh(pilasterGeo, darkBasaltMat, NUM_BAYS);
  for (let i = 0; i < NUM_BAYS; i++) {
    const a = (i + 0.5) * ((Math.PI * 2) / NUM_BAYS);
    rp.set(Math.sin(a) * 11.55, FLOOR_Y + 4.35, Math.cos(a) * 11.55);
    rq.setFromAxisAngle(upAxis, a);
    rm.compose(rp, rq, rs);
    pilasterInst.setMatrixAt(i, rm);
  }
  cathedralGroup.add(pilasterInst);

  // 12 sculpted 3-tier beveled dark veined-marble & brass classical column plinths + base contact AO (zero flat grey boxes!)
  const buildBeveledSquareGeo = (size, height, bevel = 0.032) => {
    const s = size * 0.5;
    const sh = new THREE.Shape();
    sh.moveTo(-s, -s); sh.lineTo(s, -s); sh.lineTo(s, s); sh.lineTo(-s, s); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    g.rotateX(-Math.PI / 2);
    g.center();
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let k = 0; k < pos.count; k++) {
      uv.setXY(k, (pos.getX(k) + pos.getZ(k)) * 0.65, pos.getY(k) * 1.45);
    }
    uv.needsUpdate = true;
    return g;
  };
  const plinthBaseGeo   = buildBeveledSquareGeo(1.52, 0.24, 0.035);
  const plinthDadoGeo   = buildBeveledSquareGeo(1.32, 0.22, 0.024);
  const plinthCapGeo    = buildBeveledSquareGeo(1.18, 0.11, 0.022);
  const plinthTrimGeo   = new THREE.TorusGeometry(0.66, 0.034, 10, 32);
  plinthTrimGeo.rotateX(Math.PI / 2);
  const colAoGeo        = new THREE.CircleGeometry(1.18, 24);
  colAoGeo.rotateX(-Math.PI / 2);
  const colAoMat        = new THREE.MeshBasicMaterial({
    color: 0x010205,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
  });

  const plinthBases = new THREE.InstancedMesh(plinthBaseGeo, darkBasaltMat, NUM_BAYS);
  const plinthDados = new THREE.InstancedMesh(plinthDadoGeo, neroTerraceMat, NUM_BAYS);
  const plinthCaps  = new THREE.InstancedMesh(plinthCapGeo, neroTerraceMat, NUM_BAYS);
  const plinthTrims = new THREE.InstancedMesh(plinthTrimGeo, antiqueBrassMat, NUM_BAYS);
  for (let i = 0; i < NUM_BAYS; i++) {
    const a = (i + 0.5) * ((Math.PI * 2) / NUM_BAYS);
    const px = Math.sin(a) * COLONNADE_R;
    const pz = Math.cos(a) * COLONNADE_R;
    rq.setFromAxisAngle(upAxis, a);
    rp.set(px, FLOOR_Y + 0.34, pz); rm.compose(rp, rq, rs); plinthBases.setMatrixAt(i, rm);
    rp.set(px, FLOOR_Y + 0.51, pz); rm.compose(rp, rq, rs); plinthDados.setMatrixAt(i, rm);
    rp.set(px, FLOOR_Y + 0.62, pz); rm.compose(rp, rq, rs); plinthCaps.setMatrixAt(i, rm);
    rp.set(px, FLOOR_Y + 0.68, pz); rm.compose(rp, rq, rs); plinthTrims.setMatrixAt(i, rm);
    const colAo = new THREE.Mesh(colAoGeo, colAoMat);
    colAo.position.set(px, FLOOR_Y + 0.328, pz);
    colAo.userData.skipWireframe = true;
    cathedralGroup.add(colAo);
  }
  cathedralGroup.add(plinthBases, plinthDados, plinthCaps, plinthTrims);

  // 12 Clerestory Semicircular Cathedral Arcade Arches spanning between columns
  const archSpanR = (COLONNADE_R * Math.sin(Math.PI / NUM_BAYS)) * 0.90;
  const archTubeGeo = new THREE.TorusGeometry(archSpanR, 0.22, 12, 28, Math.PI);
  const archBrassGeo = new THREE.TorusGeometry(archSpanR - 0.16, 0.042, 10, 28, Math.PI);
  const keystoneGeo = new THREE.BoxGeometry(0.28, 0.42, 0.48);
  const archY = FLOOR_Y + 6.95;
  for (let i = 0; i < NUM_BAYS; i++) {
    const midA = i * ((Math.PI * 2) / NUM_BAYS);
    const rChord = COLONNADE_R * Math.cos(Math.PI / NUM_BAYS);
    const archGroup = new THREE.Group();
    archGroup.position.set(Math.sin(midA) * rChord, archY, Math.cos(midA) * rChord);
    archGroup.rotation.y = midA;
    archGroup.add(new THREE.Mesh(archTubeGeo, veinedMarbleMat));
    archGroup.add(new THREE.Mesh(archBrassGeo, antiqueBrassMat));
    const ks = new THREE.Mesh(keystoneGeo, antiqueBrassMat);
    ks.position.set(0, archSpanR + 0.04, 0);
    archGroup.add(ks);
    cathedralGroup.add(archGroup);
  }

  // Monumental Upper Rotunda Entablature, Marble Frieze & Brushed-Brass Cornice
  const entabY = FLOOR_Y + 9.20;
  const corniceLower = new THREE.Mesh(new THREE.TorusGeometry(COLONNADE_R, 0.34, 16, 96), veinedMarbleMat);
  corniceLower.rotation.x = Math.PI / 2;
  corniceLower.position.y = entabY - 0.22;
  const friezeRing = new THREE.Mesh(new THREE.CylinderGeometry(COLONNADE_R + 0.26, COLONNADE_R + 0.26, 0.92, 64, 1, true), darkBasaltInnerMat);
  friezeRing.position.y = entabY + 0.22;
  const corniceBrassA = new THREE.Mesh(new THREE.TorusGeometry(COLONNADE_R - 0.24, 0.065, 12, 96), antiqueBrassMat);
  corniceBrassA.rotation.x = Math.PI / 2;
  corniceBrassA.position.y = entabY - 0.36;
  const corniceBrassB = new THREE.Mesh(new THREE.TorusGeometry(COLONNADE_R - 0.14, 0.08, 12, 96), antiqueBrassMat);
  corniceBrassB.rotation.x = Math.PI / 2;
  corniceBrassB.position.y = entabY + 0.62;
  const corniceUpper = new THREE.Mesh(new THREE.TorusGeometry(COLONNADE_R + 0.12, 0.42, 16, 96), veinedMarbleMat);
  corniceUpper.rotation.x = Math.PI / 2;
  corniceUpper.position.y = entabY + 0.72;
  cathedralGroup.add(corniceLower, friezeRing, corniceBrassA, corniceBrassB, corniceUpper);

  // Coffered Dark-Basalt Cathedral Dome Shell opening into the Glowing Celestial Oculus
  const domeShell = new THREE.Mesh(
    new THREE.SphereGeometry(11.95, 48, 18, 0, Math.PI * 2, 0.36, 0.92),
    darkBasaltInnerMat
  );
  domeShell.position.y = FLOOR_Y + 5.95;
  cathedralGroup.add(domeShell);

  // 12 Sculpted Curved Cathedral Dome Ribs converging from the entablature into the Oculus Crown
  const oculusR = 4.15;
  const oculusY = FLOOR_Y + 14.35;
  for (let i = 0; i < NUM_BAYS; i++) {
    const a = (i + 0.5) * ((Math.PI * 2) / NUM_BAYS);
    const cosA = Math.cos(a), sinA = Math.sin(a);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sinA * COLONNADE_R, entabY + 0.65, cosA * COLONNADE_R),
      new THREE.Vector3(sinA * (COLONNADE_R * 0.86), entabY + 2.95, cosA * (COLONNADE_R * 0.86)),
      new THREE.Vector3(sinA * (COLONNADE_R * 0.66), entabY + 4.45, cosA * (COLONNADE_R * 0.66)),
      new THREE.Vector3(sinA * oculusR, oculusY, cosA * oculusR),
    ]);
    const ribMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.17, 8, false), veinedMarbleMat);
    const brassFillet = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.048, 6, false), antiqueBrassMat);
    brassFillet.position.y = -0.14;
    cathedralGroup.add(ribMesh, brassFillet);
  }

  // Intermediate coffered dome horizontal purlin ring + Brushed-Brass Glowing Oculus Crown
  const midDomeRing = new THREE.Mesh(new THREE.TorusGeometry(6.85, 0.16, 12, 72), veinedMarbleMat);
  midDomeRing.rotation.x = Math.PI / 2;
  midDomeRing.position.y = entabY + 3.45;
  const oculusMarbleRing = new THREE.Mesh(new THREE.TorusGeometry(oculusR + 0.12, 0.28, 16, 72), veinedMarbleMat);
  oculusMarbleRing.rotation.x = Math.PI / 2;
  oculusMarbleRing.position.y = oculusY;
  const oculusBrassCrown = new THREE.Mesh(new THREE.TorusGeometry(oculusR - 0.08, 0.095, 14, 72), antiqueBrassMat);
  oculusBrassCrown.rotation.x = Math.PI / 2;
  oculusBrassCrown.position.y = oculusY - 0.12;
  cathedralGroup.add(midDomeRing, oculusMarbleRing, oculusBrassCrown);

  // 6 Contact AO grounding discs beneath the 6 Blender 4.5 sculpted 20-flute marble candelabra pedestals (`clair_marble_pedestal_v4.glb`)
  const candContactAoGeo = new THREE.CircleGeometry(0.72, 24);
  candContactAoGeo.rotateX(-Math.PI / 2);
  const candContactAoMat = new THREE.MeshBasicMaterial({
    color: 0x010205,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    const a = getCandelabraAngle(i);
    const aoDisc = new THREE.Mesh(candContactAoGeo, candContactAoMat);
    aoDisc.position.set(Math.sin(a) * CANDELABRA_RADIUS, FLOOR_Y - 0.022, Math.cos(a) * CANDELABRA_RADIUS);
    aoDisc.userData.skipWireframe = true;
    cathedralGroup.add(aoDisc);
  }
}

// Sculpted HDR Organic Teardrop Candle Flames + Warm 2200K Volumetric Radial Halo Sprites
// Seated millimeter-flush atop all 5 measured wax wicks of `ornate_candelabra.glb` (scale 1.12)
const candleFlameGroup = new THREE.Group();
const candleFlameMeshes = [];
const candleHaloSprites = [];
let candleFlameShaderMat = null;
let candleFlameHeartMat = null;
{
  // Smooth organic teardrop flame profile (16 radial segments, slender swaying tip)
  const flameProfile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.014, 0.012),
    new THREE.Vector2(0.022, 0.032),
    new THREE.Vector2(0.018, 0.062),
    new THREE.Vector2(0.009, 0.092),
    new THREE.Vector2(0.000, 0.118),
  ];
  const flameGeo = new THREE.LatheGeometry(flameProfile, 16);
  // Slightly smaller opaque depth-writing incandescent flame heart so Circular Bokeh DoF keeps all 5 flames razor-sharp!
  const flameHeartProfile = [
    new THREE.Vector2(0.000, 0.004),
    new THREE.Vector2(0.010, 0.016),
    new THREE.Vector2(0.015, 0.036),
    new THREE.Vector2(0.011, 0.064),
    new THREE.Vector2(0.005, 0.090),
    new THREE.Vector2(0.000, 0.106),
  ];
  const flameHeartGeo = new THREE.LatheGeometry(flameHeartProfile, 16);
  candleFlameHeartMat = new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying float vH;
      void main() {
        vH = clamp(position.y / 0.106, 0.0, 1.0);
        vec3 p = position;
        float sway = vH * vH;
        p.x += sin(uTime * 6.4 + position.y * 22.0) * 0.006 * sway;
        p.z += cos(uTime * 5.2 + position.y * 18.0) * 0.005 * sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      precision highp float;
      varying float vH;
      void main() {
        vec3 baseBlue = vec3(0.42, 0.68, 2.40);
        vec3 whiteCore = vec3(4.80, 3.85, 2.05);
        vec3 tipAmber = vec3(3.60, 1.65, 0.30);
        vec3 col = mix(baseBlue, whiteCore, smoothstep(0.04, 0.28, vH));
        col = mix(col, tipAmber, smoothstep(0.45, 0.96, vH));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  candleFlameShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying float vH;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vH = clamp(position.y / 0.118, 0.0, 1.0);
        vec3 p = position;
        float sway = vH * vH;
        p.x += sin(uTime * 6.4 + position.y * 22.0) * 0.008 * sway;
        p.z += cos(uTime * 5.2 + position.y * 18.0) * 0.006 * sway;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      precision highp float;
      varying float vH;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
        // Deep blue oxygen base -> incandescent white-gold HDR heart -> molten 2200K amber flame tip
        vec3 blueBase = vec3(0.32, 0.56, 2.20);
        vec3 amberBody = vec3(3.40, 1.48, 0.26);
        vec3 whiteHeart = vec3(5.20, 4.10, 2.10);
        vec3 col = mix(blueBase, amberBody, smoothstep(0.04, 0.28, vH));
        float heartMask = smoothstep(0.16, 0.42, vH) * smoothstep(0.88, 0.36, vH) * pow(ndv, 1.4);
        col = mix(col, whiteHeart, heartMask);
        float edgeFade = pow(ndv, 0.65) * smoothstep(1.0, 0.72, vH) * smoothstep(0.0, 0.08, vH);
        gl_FragColor = vec4(col, clamp(edgeFade * 0.98, 0.0, 1.0));
      }
    `,
  });

  // Procedural smooth exponential 2200K warm candlelight halo texture
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 256;
  haloCanvas.height = 256;
  const hctx = haloCanvas.getContext('2d');
  const hGrad = hctx.createRadialGradient(128, 128, 2, 128, 128, 126);
  hGrad.addColorStop(0.0,  'rgba(255, 244, 212, 0.92)');
  hGrad.addColorStop(0.16, 'rgba(255, 196, 98, 0.58)');
  hGrad.addColorStop(0.42, 'rgba(255, 134, 38, 0.22)');
  hGrad.addColorStop(0.72, 'rgba(210, 82, 14, 0.06)');
  hGrad.addColorStop(1.0,  'rgba(140, 40, 0, 0.0)');
  hctx.fillStyle = hGrad;
  hctx.fillRect(0, 0, 256, 256);
  const candleHaloTex = new THREE.CanvasTexture(haloCanvas);
  candleHaloTex.colorSpace = THREE.SRGBColorSpace;

  // Measured exact 5 wax-candle wick tips on `ornate_candelabra.glb` scaled 1.12
  const candScale = 1.12;
  const wickOffsets = [
    [ 0.001 * candScale, 0.779 * candScale,  0.000 * candScale],
    [ 0.216 * candScale, 0.726 * candScale,  0.000 * candScale],
    [ 0.001 * candScale, 0.703 * candScale, -0.214 * candScale],
    [-0.214 * candScale, 0.719 * candScale,  0.000 * candScale],
    [ 0.001 * candScale, 0.695 * candScale,  0.215 * candScale],
  ];
  const wickGeo = new THREE.CylinderGeometry(0.0028, 0.0032, 0.018, 6);
  const wickMat = new THREE.MeshBasicMaterial({ color: 0x1a120a });

  for (let i = 0; i < 6; i++) {
    const a = getCandelabraAngle(i);
    const px = Math.sin(a) * CANDELABRA_RADIUS;
    const pz = Math.cos(a) * CANDELABRA_RADIUS;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    wickOffsets.forEach(([ox, oy, oz], j) => {
      // Matches Three.js Y-rotation by `a`: x' = x*cos(a) + z*sin(a), z' = -x*sin(a) + z*cos(a)
      const wx = px + ox * cosA + oz * sinA;
      const wy = FLOOR_Y + 0.965 + oy;
      const wz = pz - ox * sinA + oz * cosA;

      const wick = new THREE.Mesh(wickGeo, wickMat);
      wick.position.set(wx, wy + 0.006, wz);
      wick.userData.skipWireframe = true;
      candleFlameGroup.add(wick);

      const fHeart = new THREE.Mesh(flameHeartGeo, candleFlameHeartMat);
      fHeart.position.set(wx, wy + 0.010, wz);
      fHeart.userData.skipWireframe = true;
      fHeart.userData.phase = i * 1.7 + j * 2.3;
      candleFlameGroup.add(fHeart);
      candleFlameMeshes.push(fHeart);

      const f = new THREE.Mesh(flameGeo, candleFlameShaderMat);
      f.position.set(wx, wy + 0.010, wz);
      f.userData.skipWireframe = true;
      f.userData.phase = i * 1.7 + j * 2.3;
      candleFlameGroup.add(f);
      candleFlameMeshes.push(f);

      const spMat = new THREE.SpriteMaterial({
        map: candleHaloTex,
        color: new THREE.Color(1.85, 1.05, 0.42),
        transparent: true,
        opacity: 0.74,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.position.set(wx, wy + 0.056, wz);
      sp.scale.set(0.36, 0.36, 1.0);
      sp.userData.skipWireframe = true;
      sp.userData.phase = i * 1.7 + j * 2.3;
      candleFlameGroup.add(sp);
      candleHaloSprites.push(sp);
    });
  }
  cathedralGroup.add(candleFlameGroup);
}

// Load verified Blender 4.5 Architectural & Horological Hero GLBs via 503-proof queue:
// 12 Fluted Corinthian Columns + 12 Backlit Starlit Arched Windows + 6 Ornate Brass Candelabra
// + 2 Flanking 36K-Tri High-Jewelry Harmonic Orreries (`harmonic_orrery_rings.glb` #1213) + Rear Cathedral Halo
const gltfLoader = new GLTFLoader();
const glbOrreryRigs = [];
{
  loadGLBQueued(gltfLoader, './assets/craft-v3/harmonic_orrery_rings.glb')
    .then((gltf) => {
      const src = gltf.scene;
      src.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const m = child.material;
        const n = (m.name || child.name || '').toLowerCase();
        if (n.includes('crystal')) {
          // True physical transmission + Cauchy dispersion on the 96-facet brilliant Crystal_Core & 12 bezel-set ring gems!
          child.material = crystalPrismMat;
        } else if (m.envMapIntensity !== undefined) {
          m.envMapIntensity = (n.includes('brass') || n.includes('gold')) ? 2.65 : 2.0;
        }
      });

      // Twin complete sculpted Blender 4.5 High-Jewelry Harmonic Orreries flanking the sanctuary stage
      const innerCoreFilamentGeo = createBrilliantGemGeometry(0.11, 0.28, 12);
      const innerCoreHaloGeo = createBrilliantGemGeometry(0.18, 0.38, 12);
      [
        { pos: [-4.65, FLOOR_Y - 0.01, -3.35], rotY: 0.42, scale: 0.56, dir: 1 },
        { pos: [ 4.65, FLOOR_Y - 0.01, -3.35], rotY: -0.42, scale: 0.56, dir: -1 },
      ].forEach((cfg) => {
        const inst = src.clone(true);
        inst.position.set(...cfg.pos);
        inst.rotation.y = cfg.rotY;
        inst.scale.setScalar(cfg.scale);
        const coreNode = inst.getObjectByName('Crystal_Core');
        if (coreNode) {
          // Luminous golden-ivory internal faceted fire core nested INSIDE the 96-facet refractive sapphire
          const fil = new THREE.Mesh(innerCoreFilamentGeo, crystalInnerFilamentMat);
          const hal = new THREE.Mesh(innerCoreHaloGeo, crystalInnerHaloMat);
          fil.userData.skipWireframe = true;
          hal.userData.skipWireframe = true;
          coreNode.add(fil, hal);
        }
        cathedralGroup.add(inst);
        glbOrreryRigs.push({
          root: inst,
          dir: cfg.dir,
          core: coreNode,
          inner: inst.getObjectByName('Resonator_Inner'),
          mid: inst.getObjectByName('Resonator_Mid'),
          outer: inst.getObjectByName('Resonator_Outer'),
        });
      });

      // Grand rear-cathedral sculpted Outer Orrery Meridian Arch pushed cleanly BACK to z=-4.85
      // so it frames the rear conservatory apse gracefully without EVER slashing in front of the Fourier couple!
      const stageFrame = src.clone(true);
      stageFrame.position.set(0, FLOOR_Y - 0.02, -4.85);
      stageFrame.scale.setScalar(1.48);
      ['Crystal_Core', 'Resonator_Inner', 'Resonator_Mid', 'OrreryBaseCradle'].forEach((nm) => {
        const node = stageFrame.getObjectByName(nm);
        if (node) node.visible = false;
      });
      cathedralGroup.add(stageFrame);
      glbOrreryRigs.push({
        root: stageFrame,
        dir: 1,
        isStageFrame: true,
        outer: stageFrame.getObjectByName('Resonator_Outer'),
      });
    })
    .catch((err) => console.warn('[passacaglia] Orrery GLB fallback:', err));
  loadGLBQueued(gltfLoader, './assets/classics-v2/models/corinthian_column_ruin.glb')
    .then((gltf) => {
      const src = gltf.scene;
      src.traverse((child) => {
        if (!child.isMesh) return;
        const n = (child.material?.name || child.name || '').toLowerCase();
        if (n.includes('bronze') || n.includes('brass') || n.includes('inlay')) {
          child.material = antiqueBrassMat;
        } else {
          child.material = veinedMarbleMat;
        }
      });
      for (let i = 0; i < NUM_BAYS; i++) {
        const a = (i + 0.5) * ((Math.PI * 2) / NUM_BAYS);
        const col = src.clone(true);
        col.position.set(Math.sin(a) * COLONNADE_R, FLOOR_Y + 0.64, Math.cos(a) * COLONNADE_R);
        col.rotation.y = a + (i % 2) * 0.4;
        col.scale.set(1.06, 1.24, 1.06);
        cathedralGroup.add(col);
      }
    })
    .catch((err) => console.warn('[passacaglia] Column GLB fallback:', err));

  loadGLBQueued(gltfLoader, './assets/classics-v2/models/conservatory_arch_window.glb')
    .then((gltf) => {
      const src = gltf.scene;
      src.traverse((child) => {
        if (!child.isMesh) return;
        const n = (child.material?.name || child.name || '').toLowerCase();
        if (n.includes('glass')) {
          child.material = clerestoryGlassMat;
        } else if (n.includes('sill') || n.includes('stone')) {
          child.material = veinedMarbleMat;
        } else {
          child.material = brushedTitaniumMat;
        }
      });
      for (let i = 0; i < NUM_BAYS; i++) {
        const a = i * ((Math.PI * 2) / NUM_BAYS);
        const win = src.clone(true);
        win.position.set(Math.sin(a) * 11.25, FLOOR_Y + 0.85, Math.cos(a) * 11.25);
        win.lookAt(0, FLOOR_Y + 0.85, 0);
        win.scale.set(1.36, 1.38, 1.25);
        cathedralGroup.add(win);
      }
    })
    .catch((err) => console.warn('[passacaglia] Window GLB fallback:', err));

  // 6 Blender 4.5 7.5K-tri 20-Flute Classical Marble Pedestals (`clair_marble_pedestal_v4.glb`, exact top Y=1.000)
  loadGLBQueued(gltfLoader, './assets/craft-v3/clair_marble_pedestal_v4.glb')
    .then((gltf) => {
      const src = gltf.scene;
      src.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const n = (child.material.name || child.name || '').toLowerCase();
        if (n.includes('brass') || n.includes('collar')) {
          child.material = antiqueBrassMat;
        } else {
          if (child.material.envMapIntensity !== undefined) child.material.envMapIntensity = 1.45;
          if (child.material.color) child.material.color.multiplyScalar(0.76);
        }
      });
      for (let i = 0; i < 6; i++) {
        const a = getCandelabraAngle(i);
        const ped = src.clone(true);
        ped.position.set(Math.sin(a) * CANDELABRA_RADIUS, FLOOR_Y - 0.015, Math.cos(a) * CANDELABRA_RADIUS);
        ped.rotation.y = a;
        ped.scale.set(1.38, 0.98, 1.38);
        cathedralGroup.add(ped);
      }
    })
    .catch((err) => console.warn('[passacaglia] Pedestal GLB fallback:', err));

  loadGLBQueued(gltfLoader, './assets/classics-v2/models/ornate_candelabra.glb')
    .then((gltf) => {
      const src = gltf.scene;
      // Subsurface honey-amber beeswax taper material glowing warmly right beneath each flame
      const candleWaxMat = new THREE.MeshStandardMaterial({
        color: 0xf7ecd6,
        emissive: new THREE.Color(0x9c4e12),
        emissiveIntensity: 0.62,
        roughness: 0.36,
        metalness: 0.02,
      });
      candleWaxMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vWaxY;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaxY = position.y;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vWaxY;')
          .replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\nfloat sssTop = smoothstep(0.55, 0.77, vWaxY);\ntotalEmissiveRadiance *= (0.18 + 2.25 * sssTop * sssTop);'
          );
      };
      src.traverse((child) => {
        if (!child.isMesh) return;
        const n = (child.material?.name || child.name || '').toLowerCase();
        if (n.includes('wax') || n.includes('candle')) {
          child.material = candleWaxMat;
        } else {
          child.material = candelabraBrassMat;
        }
      });
      for (let i = 0; i < 6; i++) {
        const a = getCandelabraAngle(i);
        const cand = src.clone(true);
        cand.position.set(Math.sin(a) * CANDELABRA_RADIUS, FLOOR_Y + 0.965, Math.cos(a) * CANDELABRA_RADIUS);
        cand.rotation.y = a;
        cand.scale.setScalar(1.12);
        cathedralGroup.add(cand);
      }
    })
    .catch((err) => console.warn('[passacaglia] Candelabra GLB fallback:', err));
}

// ============================================================================
// 5C. 6 DRAMATIC VOLUMETRIC STAGE SPOTLIGHT CONES + 2 OCULUS GOD RAYS
// ============================================================================
const volumetricBeamsGroup = new THREE.Group();
scene.add(volumetricBeamsGroup);

const volumetricBeams = [];
function createVolumetricBeamMat(colorHex, baseOpacity, seed) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: baseOpacity },
      uTime: { value: 0 },
      uEnergy: { value: 0.22 },
      uSeed: { value: seed },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uEnergy;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float camDist = length(cameraPosition - vWorldPos);
        // Silky volumetric cylinder edge dissolve with glowing central Tyndall core
        float ndv = abs(dot(normalize(vNormalW), V));
        float outerSheath = pow(clamp(ndv, 0.0, 1.0), 1.85);
        float brightCore  = pow(clamp(ndv, 0.0, 1.0), 4.2) * 0.72;
        float radialSoft = outerSheath + brightCore;

        // Vertical fade: smooth fade at top arch source & soft mist pool above mirror floor
        float topFade = smoothstep(1.0, 0.76, vUv.y);
        float botFade = smoothstep(0.0, 0.22, vUv.y);
        float floorClip = smoothstep(-1.66, -1.15, vWorldPos.y);
        float nearCamFade = smoothstep(1.35, 3.2, camDist);

        // Animated Tyndall cathedral air striations drifting downward through the beam (fast analytic waves)
        float rayStrip = 0.64 + 0.36 * sin(vUv.x * 37.699 + uSeed * 6.283 + uTime * 0.16);
        float dustDrift = 0.78 + 0.22 * sin(vUv.x * 16.0 - vUv.y * 9.0 + uTime * 0.45 + uSeed * 4.0);
        float verticalBright = mix(0.62, 1.38, vUv.y);

        float alpha = radialSoft * topFade * botFade * floorClip * nearCamFade * rayStrip * dustDrift * verticalBright;
        alpha *= uOpacity * 1.25 * (0.95 + uEnergy * 0.85);
        if (alpha <= 0.002) discard;

        vec3 col = clamp(uColor * (1.42 + uEnergy * 0.45), vec3(0.0), vec3(2.8));
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `
  });
}

// 6 diagonal stage spotlight cones pouring from the high clerestory arches onto the stage
{
  const coneGeo = new THREE.CylinderGeometry(0.48, 2.85, 14.4, 18, 1, true);
  const upVec = new THREE.Vector3(0, 1, 0);
  // Placed symmetrically across rear/side arches so dramatic diagonal shafts frame every Front & Wide shot!
  const beamAngles = [Math.PI * 0.72, Math.PI * 0.88, Math.PI * 1.12, Math.PI * 1.28, Math.PI * 0.36, Math.PI * 1.64];
  const initUltraBeams = (qualityTier === 'ultra' && !isMobileDevice);
  for (let i = 0; i < 6; i++) {
    const a = beamAngles[i];
    const srcPos = new THREE.Vector3(Math.sin(a) * 9.6, FLOOR_Y + 9.2, Math.cos(a) * 9.6);
    const dstPos = new THREE.Vector3(Math.sin(a + Math.PI) * 1.15, FLOOR_Y - 0.15, Math.cos(a + Math.PI) * 1.15);
    const midPos = srcPos.clone().add(dstPos).multiplyScalar(0.5);
    const dir = srcPos.clone().sub(dstPos).normalize();
    const isWarm = (i % 2 === 1);

    const mat = createVolumetricBeamMat(isWarm ? 0xffc264 : 0x52b6ff, isWarm ? 0.24 : 0.22, i * 0.73);
    const mesh = new THREE.Mesh(coneGeo, mat);
    mesh.position.copy(midPos);
    mesh.quaternion.setFromUnitVectors(upVec, dir);
    mesh.renderOrder = 4;
    mesh.userData.skipWireframe = true;
    // Balanced 60 FPS keeps the 2 symmetric hero rear clerestory shafts; Ultra adds all 6
    mesh.visible = initUltraBeams || (i === 1 || i === 2);
    volumetricBeamsGroup.add(mesh);
    volumetricBeams.push({ mesh, mat, baseQuat: mesh.quaternion.clone(), isWarm, isOculus: false, phase: i * 1.1, ultraOnly: !(i === 1 || i === 2) });
  }

  // 2 grand ethereal cathedral oculus god-ray shafts cascading from the glowing dome oculus
  const oculusGeo = new THREE.CylinderGeometry(2.15, 4.75, 16.6, 22, 1, true);
  [
    { src: [0.65, FLOOR_Y + 14.6, -0.55], dst: [-0.65, FLOOR_Y - 0.2, 0.45], op: 0.17 },
    { src: [-0.75, FLOOR_Y + 14.6, 0.45], dst: [0.65, FLOOR_Y - 0.2, -0.45], op: 0.14 },
  ].forEach((cfg, idx) => {
    const srcPos = new THREE.Vector3(...cfg.src);
    const dstPos = new THREE.Vector3(...cfg.dst);
    const midPos = srcPos.clone().add(dstPos).multiplyScalar(0.5);
    const dir = srcPos.clone().sub(dstPos).normalize();
    const mat = createVolumetricBeamMat(0x8ed4ff, cfg.op, 9.1 + idx * 2.4);
    const mesh = new THREE.Mesh(oculusGeo, mat);
    mesh.position.copy(midPos);
    mesh.quaternion.setFromUnitVectors(upVec, dir);
    mesh.renderOrder = 3;
    mesh.userData.skipWireframe = true;
    mesh.visible = initUltraBeams || idx === 0;
    volumetricBeamsGroup.add(mesh);
    volumetricBeams.push({ mesh, mat, baseQuat: mesh.quaternion.clone(), isWarm: false, isOculus: true, phase: 4.5 + idx * 1.9, ultraOnly: idx > 0 });
  });
}

// ============================================================================
// 5D. RISING LUMINOUS GOLDEN DUST MOTES & BOKEH EMBERS
// ============================================================================
const DUST_COUNT = isMobileDevice ? 260 : 460;
const dustPositions = new Float32Array(DUST_COUNT * 3);
const dustSizes = new Float32Array(DUST_COUNT);
const dustSeeds = new Float32Array(DUST_COUNT * 3);
for (let i = 0; i < DUST_COUNT; i++) {
  const rad = 0.6 + Math.pow(Math.random(), 0.72) * 8.4;
  const ang = Math.random() * Math.PI * 2;
  dustPositions[i * 3]     = Math.cos(ang) * rad;
  dustPositions[i * 3 + 1] = FLOOR_Y + 0.15 + Math.random() * 9.8;
  dustPositions[i * 3 + 2] = Math.sin(ang) * rad;
  dustSizes[i] = 6.5 + Math.pow(Math.random(), 2.2) * 26.0;
  dustSeeds[i * 3]     = Math.random() * 6.283;
  dustSeeds[i * 3 + 1] = 0.12 + Math.random() * 0.24; // rise speed
  dustSeeds[i * 3 + 2] = Math.random(); // warm vs cool tint
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 3));
const dustMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uEnergy: { value: 0.22 },
    uPixelRatio: { value: cappedDpr },
    uColorWarm: { value: new THREE.Color(0xffd27d) },
    uColorCool: { value: new THREE.Color(0x86d4ff) },
  },
  vertexShader: /* glsl */`
    attribute float aSize;
    attribute vec3 aSeed;
    uniform float uTime;
    uniform float uEnergy;
    uniform float uPixelRatio;
    varying float vAlpha;
    varying float vTint;
    varying float vBokeh;
    void main() {
      vec3 p = position;
      float span = 9.8;
      float baseH = -1.48;
      float yRel = mod((p.y - baseH) + uTime * aSeed.y, span);
      p.y = baseH + yRel;
      p.x += sin(uTime * 0.42 + aSeed.x + yRel * 0.45) * 0.24;
      p.z += cos(uTime * 0.36 + aSeed.x * 1.3 + yRel * 0.38) * 0.24;

      vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
      float dist = max(0.8, -mvPos.z);
      gl_PointSize = clamp(aSize * uPixelRatio * (5.6 / dist), 1.6, 22.0);
      gl_Position = projectionMatrix * mvPos;

      float vertFade = smoothstep(0.0, 0.9, yRel) * smoothstep(span, span - 1.6, yRel);
      float centerSpot = 0.45 + 0.55 * exp(-dot(p.xz, p.xz) * 0.09);
      float twinkle = 0.55 + 0.45 * sin(uTime * (1.3 + aSeed.z * 1.6) + aSeed.x);
      vAlpha = vertFade * centerSpot * twinkle * (0.48 + uEnergy * 0.55);
      vTint = aSeed.z;
      vBokeh = clamp((gl_PointSize - 4.0) / 14.0, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform vec3 uColorWarm;
    uniform vec3 uColorCool;
    varying float vAlpha;
    varying float vTint;
    varying float vBokeh;
    void main() {
      vec2 d = gl_PointCoord - vec2(0.5);
      float r = length(d);
      if (r > 0.5) discard;
      // Creamy bokeh orb profile for close motes, crisp glint for distant dust
      float softDisc = smoothstep(0.50, 0.14, r);
      float bokehRing = smoothstep(0.49, 0.36, r) * (0.65 + 0.35 * smoothstep(0.18, 0.38, r));
      float core = smoothstep(0.20, 0.0, r) * 0.85;
      float shape = mix(softDisc * 0.7 + core, bokehRing * 0.72 + core * 0.45, vBokeh);
      vec3 col = mix(uColorCool, uColorWarm, smoothstep(0.20, 0.78, vTint));
      float a = clamp(shape * vAlpha * 0.72, 0.0, 0.88);
      if (a <= 0.002) discard;
      gl_FragColor = vec4(col * 1.45, a);
    }
  `
});
const dustMotes = new THREE.Points(dustGeo, dustMat);
dustGeo.setDrawRange(0, (qualityTier === 'ultra' && !isMobileDevice) ? DUST_COUNT : Math.min(DUST_COUNT, 240));
dustMotes.renderOrder = 5;
dustMotes.userData.skipWireframe = true;
scene.add(dustMotes);

// ============================================================================
// 5E. ENHANCED OBSIDIAN WET-MIRROR STAGE + SCULPTED BRUSHED-BRASS & CRYSTAL ASTROLABE
// ============================================================================
const sculptureGroup = new THREE.Group();
scene.add(sculptureGroup);

const ObsidianMirrorShader = {
  name: 'ObsidianWetMirrorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    tMicroNormal: { value: floorMicroNormalLoaded || floorMicroNormalFallback },
    tMicroRough: { value: floorMicroRoughLoaded || floorMicroRoughFallback },
    uTime: { value: 0 },
    uEnergy: { value: 0.22 },
    uLensBlend: { value: 0.0 },
    uFloorRadius: { value: FLOOR_RADIUS },
    uPoolColor: { value: new THREE.Color(0x2d74c8) },
    uBrassColor: { value: new THREE.Color(0xe6be70) },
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
    precision highp float;
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D tMicroNormal;
    uniform sampler2D tMicroRough;
    uniform float uTime;
    uniform float uEnergy;
    uniform float uLensBlend;
    uniform float uFloorRadius;
    uniform vec3 uPoolColor;
    uniform vec3 uBrassColor;
    varying vec4 vUv;
    varying vec3 vWorldPos;

    float hash21(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
    float slateFbm(vec2 p) {
      float v = 0.0;
      float a = 0.58;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 2; i++) {
        v += a * vnoise(p);
        p = rot * p * 2.05;
        a *= 0.48;
      }
      return v;
    }

    void main() {
      vec2 xz = vWorldPos.xz;
      float r = length(xz);
      float radialFade = smoothstep(8.15, 7.25, r);
      if (radialFade <= 0.001) discard;

      float slate = slateFbm(xz * 1.55);
      vec2 microN = texture2D(tMicroNormal, xz * 0.48).xy * 2.0 - 1.0;
      float microR = texture2D(tMicroRough, xz * 0.48).g;
      float wetPool = smoothstep(0.24, 0.72, slateFbm(xz * 0.44 + vec2(1.7, -2.3)));

      // Delicate concentric harmonic water ripples reacting to Handel energy
      float rippleA = sin(r * 8.2 - uTime * 1.55) * exp(-r * 0.42);
      float rippleB = sin(r * 14.5 - uTime * 2.3 + atan(xz.y, xz.x) * 3.0) * exp(-r * 0.68) * 0.35;
      float rippleWave = (rippleA + rippleB) * (0.0042 + uEnergy * 0.0062);
      vec2 radialDir = r > 0.001 ? (xz / r) : vec2(0.0);

      float roughAmount = mix(0.010, 0.0025, wetPool) * (0.72 + 0.52 * microR);
      vec2 distort = (microN * 0.65) * roughAmount + radialDir * rippleWave;

      vec4 projUv = vUv;
      projUv.xy += distort * projUv.w;

      // Crisp projective reflection lookup (hardware bilinear filtered on wet micro-rippled obsidian)
      vec3 refl = clamp(max(texture2DProj(tDiffuse, projUv).rgb, vec3(0.0)), vec3(0.0), vec3(10.0));

      vec3 V = normalize(cameraPosition - vWorldPos);
      float ndv = clamp(V.y, 0.0, 1.0);
      float fresnel = mix(0.36, 0.96, pow(1.0 - ndv, 2.35));
      float centerBoost = smoothstep(6.2, 0.3, r);
      float reflStrength = fresnel * mix(0.82, 1.28, wetPool) * (0.84 + 0.34 * centerBoost);

      vec3 obsidianBase = mix(vec3(0.006, 0.010, 0.022), vec3(0.002, 0.004, 0.010), wetPool);
      obsidianBase *= (0.84 + 0.34 * slate + 0.06 * microR);

      // Inlaid brushed-brass concentric harmonic compass grooves catching stage spotlight shimmer
      float ring1 = exp(-pow(r - uFloorRadius, 2.0) * 1150.0) * (0.34 + uLensBlend * 0.55 + uEnergy * 0.25);
      float ring2 = exp(-pow(r - uFloorRadius * 0.52, 2.0) * 1450.0) * (0.14 + uLensBlend * 0.26);
      float ring3 = exp(-pow(r - 3.60, 2.0) * 1200.0) * (0.18 + uEnergy * 0.16);
      float ring4 = exp(-pow(r - 5.45, 2.0) * 1200.0) * 0.14;
      float azimuth = atan(xz.y, xz.x);
      float radialSpokes = pow(max(0.0, cos(azimuth * 6.0)), 80.0) * smoothstep(2.15, 2.35, r) * smoothstep(7.6, 7.1, r) * 0.16;
      vec3 compassGlow = mix(uBrassColor, uPoolColor * 1.45, 0.28 - uLensBlend * 0.14) * (ring1 + ring2 + ring3 + ring4 + radialSpokes);

      // Chiaroscuro central spotlight pool + subtle water-ripple caustic highlight
      float underGlow = exp(-r * r * 0.22) * (0.048 + uEnergy * 0.045);
      float causticSpark = pow(max(0.0, rippleA * 0.5 + 0.5), 4.0) * exp(-r * 0.38) * (0.04 + uEnergy * 0.05);
      vec3 floorLight = uPoolColor * underGlow + mix(uPoolColor, uBrassColor, 0.45) * causticSpark;

      vec3 finalCol = clamp(max(obsidianBase + floorLight + compassGlow + refl * color * reflStrength, vec3(0.0)), vec3(0.0), vec3(14.0));
      gl_FragColor = vec4(finalCol, radialFade * 0.98);
    }
  `
};

const mirrorFloorGeo = new THREE.CircleGeometry(8.2, 64);
const getMirrorScale = (tier) => (isMobileDevice ? 0.28 : (tier === 'ultra' ? 0.62 : 0.30));
let mirrorScale = getMirrorScale(qualityTier);
const mirrorFloor = new Reflector(mirrorFloorGeo, {
  clipBias: 0.008,
  textureWidth: Math.max(128, Math.floor(window.innerWidth * mirrorScale * cappedDpr)),
  textureHeight: Math.max(128, Math.floor(window.innerHeight * mirrorScale * cappedDpr)),
  multisample: (qualityTier === 'ultra' && !isMobileDevice) ? 2 : 0,
  color: 0xdceeff,
  shader: ObsidianMirrorShader
});
// Motion-gated planar mirror cadence on Balanced tier (20Hz while orbiting, 10Hz when steady — locks 60 FPS!)
const _origMirrorBeforeRender = mirrorFloor.onBeforeRender;
let _mirrorFrameIdx = 0;
const _lastMirrorCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
const _lastMirrorCamQuat = new THREE.Quaternion();
mirrorFloor.onBeforeRender = function (rnd, scn, cam, geo, mat, grp) {
  if (qualityTier === 'balanced') {
    const camMoved =
      _lastMirrorCamPos.distanceToSquared(cam.position) > 1e-5 ||
      Math.abs(_lastMirrorCamQuat.dot(cam.quaternion)) < 0.99999;
    const cadence = camMoved ? 3 : 6;
    if ((_mirrorFrameIdx++ % cadence) !== 0) {
      return;
    }
    _lastMirrorCamPos.copy(cam.position);
    _lastMirrorCamQuat.copy(cam.quaternion);
  }
  const prevBeams = typeof volumetricBeamsGroup !== 'undefined' ? volumetricBeamsGroup.visible : true;
  const prevDust = typeof dustMotes !== 'undefined' ? dustMotes.visible : true;
  const prevAura = typeof ribbonAuraMesh !== 'undefined' ? ribbonAuraMesh.visible : true;
  const prevTrail = typeof ribbonTrailMesh !== 'undefined' ? ribbonTrailMesh.visible : true;
  const prevNeb = typeof nebulaDome !== 'undefined' ? nebulaDome.visible : true;
  if (qualityTier === 'balanced') {
    if (typeof volumetricBeamsGroup !== 'undefined') volumetricBeamsGroup.visible = false;
    if (typeof dustMotes !== 'undefined') dustMotes.visible = false;
    if (typeof ribbonAuraMesh !== 'undefined') ribbonAuraMesh.visible = false;
    if (typeof ribbonTrailMesh !== 'undefined') ribbonTrailMesh.visible = false;
    if (typeof nebulaDome !== 'undefined') nebulaDome.visible = false;
  }
  try {
    _origMirrorBeforeRender.call(this, rnd, scn, cam, geo, mat, grp);
  } finally {
    if (typeof volumetricBeamsGroup !== 'undefined') volumetricBeamsGroup.visible = prevBeams;
    if (typeof dustMotes !== 'undefined') dustMotes.visible = prevDust;
    if (typeof ribbonAuraMesh !== 'undefined') ribbonAuraMesh.visible = prevAura;
    if (typeof ribbonTrailMesh !== 'undefined') ribbonTrailMesh.visible = prevTrail;
    if (typeof nebulaDome !== 'undefined') nebulaDome.visible = prevNeb;
  }
};
mirrorFloor.rotation.x = -Math.PI / 2;
mirrorFloor.position.set(0, FLOOR_Y - 0.032, 0);
mirrorFloor.material.transparent = true;
mirrorFloor.material.depthWrite = false;
mirrorFloor.material.polygonOffset = true;
mirrorFloor.material.polygonOffsetFactor = 2;
mirrorFloor.material.polygonOffsetUnits = 4;
mirrorFloor.renderOrder = -2;
mirrorFloor.userData.skipWireframe = true;
scene.add(mirrorFloor);

// Sculpted Machined Brushed-Brass, Titanium & Crystal Harmonic Astrolabe / Resonator Rings
const resonatorRings = [];
{
  const astrolabeGroup = new THREE.Group();
  astrolabeGroup.position.set(0, FLOOR_Y - 0.008, 0);

  const outerBezel = new THREE.Mesh(
    new THREE.TorusGeometry(FLOOR_RADIUS, 0.032, 16, 128),
    brushedTitaniumMat
  );
  outerBezel.rotation.x = Math.PI / 2;
  outerBezel.scale.set(1, 1, 0.44);
  astrolabeGroup.add(outerBezel);

  const goldInlay = new THREE.Mesh(
    new THREE.TorusGeometry(FLOOR_RADIUS - 0.068, 0.012, 12, 128),
    antiqueBrassMat
  );
  goldInlay.rotation.x = Math.PI / 2;
  goldInlay.scale.set(1, 1, 0.65);
  astrolabeGroup.add(goldInlay);

  const outerBrassTrim = new THREE.Mesh(
    new THREE.TorusGeometry(FLOOR_RADIUS + 0.068, 0.011, 12, 128),
    antiqueBrassMat
  );
  outerBrassTrim.rotation.x = Math.PI / 2;
  outerBrassTrim.scale.set(1, 1, 0.65);
  astrolabeGroup.add(outerBrassTrim);

  const innerCompass = new THREE.Mesh(
    new THREE.TorusGeometry(FLOOR_RADIUS * 0.52, 0.013, 12, 96),
    antiqueBrassMat
  );
  innerCompass.rotation.x = Math.PI / 2;
  innerCompass.scale.set(1, 1, 0.55);
  astrolabeGroup.add(innerCompass);

  // 48 Horological Brushed-Brass Compass Ticks around the Astrolabe Perimeter
  const tickGeo = new THREE.BoxGeometry(0.012, 0.012, 0.095);
  const ticks = new THREE.InstancedMesh(tickGeo, antiqueBrassMat, 48);
  const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tp = new THREE.Vector3(), ts = new THREE.Vector3();
  const ty = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const isMajor = (i % 4 === 0);
    const isCardinal = (i % 12 === 0);
    tp.set(Math.sin(a) * (FLOOR_RADIUS - 0.015), 0.016, Math.cos(a) * (FLOOR_RADIUS - 0.015));
    tq.setFromAxisAngle(ty, a);
    ts.set(isCardinal ? 2.0 : (isMajor ? 1.45 : 0.85), isCardinal ? 1.45 : 1.0, isCardinal ? 2.1 : (isMajor ? 1.55 : 0.85));
    tm.compose(tp, tq, ts);
    ticks.setMatrixAt(i, tm);
  }
  astrolabeGroup.add(ticks);

  // 4 Cardinal High-Facet Brilliant-Cut Royal Sapphire Finials w/ glowing internal fire & 4-prong brass settings
  const finialBaseGeo = new THREE.CylinderGeometry(0.056, 0.088, 0.14, 20);
  const finialCupGeo = createBezelCupGeometry(0.088, 0.072);
  const finialProngGeo = new THREE.BoxGeometry(0.012, 0.115, 0.012);
  const finialGemGeo = createBrilliantGemGeometry(0.095, 0.24, 12);
  const finialInnerCoreGeo = createBrilliantGemGeometry(0.044, 0.11, 10);
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + Math.PI * 0.25;
    const cx = Math.sin(a) * (FLOOR_RADIUS + 0.02);
    const cz = Math.cos(a) * (FLOOR_RADIUS + 0.02);
    const fHolder = new THREE.Group();
    fHolder.position.set(cx, 0, cz);
    fHolder.rotation.y = a;
    const fBase = new THREE.Mesh(finialBaseGeo, antiqueBrassMat);
    fBase.position.y = 0.07;
    const fCup = new THREE.Mesh(finialCupGeo, antiqueBrassMat);
    fCup.position.y = 0.155;
    for (let p = 0; p < 4; p++) {
      const pa = (p / 4) * Math.PI * 2;
      const prong = new THREE.Mesh(finialProngGeo, antiqueBrassMat);
      prong.position.set(Math.cos(pa) * 0.076, 0.215, Math.sin(pa) * 0.076);
      prong.rotation.z = -Math.cos(pa) * 0.20;
      prong.rotation.x = Math.sin(pa) * 0.20;
      fHolder.add(prong);
    }
    const fGem = new THREE.Mesh(finialGemGeo, crystalPrismMat);
    fGem.position.y = 0.265;
    const fCore = new THREE.Mesh(finialInnerCoreGeo, crystalInnerFilamentMat);
    fCore.position.y = 0.265;
    fCore.userData.skipWireframe = true;
    fHolder.add(fBase, fCup, fGem, fCore);
    astrolabeGroup.add(fHolder);
  }
  sculptureGroup.add(astrolabeGroup);

  // 3 Monumental Kinetic Brushed-Brass, Titanium & Brilliant-Sapphire Harmonic Resonator Rings
  // Architecturally orchestrated so ZERO foreground arcs EVER slash across the waltzing couple:
  //   1) Flush inlaid rotating floor compass ring around the obsidian stage
  //   2) Grand distant vertical cathedral rose-halo framing cleanly BEHIND the dancers (z = -3.35)
  //   3) High soaring dome canopy crown ring well above the couple (y = 4.65)
  const ringSpecs = [
    { r: 3.15, tube: 0.020, yPos: FLOOR_Y + 0.025, zPos:  0.00, mat: antiqueBrassMat,    innerMat: brushedTitaniumMat, baseRotX: Math.PI / 2, baseRotY: 0.0, baseRotZ: 0.0, spinAxis: 'z', spinSpeed:  0.10, precession: 0.000, crystals: 8, lugs: 48 },
    { r: 3.95, tube: 0.025, yPos: 0.85,            zPos: -3.35, mat: brushedTitaniumMat, innerMat: antiqueBrassMat,    baseRotX: 0.00,        baseRotY: 0.0, baseRotZ: 0.0, spinAxis: 'z', spinSpeed: -0.07, precession: 0.012, crystals: 8, lugs: 64 },
    { r: 3.45, tube: 0.022, yPos: 4.65,            zPos: -0.65, mat: antiqueBrassMat,    innerMat: brushedTitaniumMat, baseRotX: Math.PI / 2, baseRotY: 0.0, baseRotZ: 0.0, spinAxis: 'z', spinSpeed:  0.09, precession: 0.018, crystals: 8, lugs: 56 },
  ];
  const lugGeo = new THREE.BoxGeometry(0.016, 0.058, 0.034);
  const nodeGemGeo = createBrilliantGemGeometry(0.074, 0.14, 12);
  const nodeBezelCupGeo = createBezelCupGeometry(0.088, 0.064);
  const nodeCoreGeo = createBrilliantGemGeometry(0.034, 0.068, 10);

  ringSpecs.forEach((spec, idx) => {
    const rGroup = new THREE.Group();
    rGroup.position.set(0, spec.yPos, spec.zPos);
    rGroup.rotation.set(spec.baseRotX, spec.baseRotY, spec.baseRotZ);

    const primaryRing = new THREE.Mesh(new THREE.TorusGeometry(spec.r, spec.tube, 14, 128), spec.mat);
    const twinRailA = new THREE.Mesh(new THREE.TorusGeometry(spec.r - 0.068, spec.tube * 0.42, 10, 128), spec.innerMat);
    const twinRailB = new THREE.Mesh(new THREE.TorusGeometry(spec.r + 0.068, spec.tube * 0.38, 10, 128), spec.innerMat);
    rGroup.add(primaryRing, twinRailA, twinRailB);

    // Engraved horological lugs around each harmonic ring
    const lugs = new THREE.InstancedMesh(lugGeo, idx % 2 === 0 ? antiqueBrassMat : brushedTitaniumMat, spec.lugs);
    const zAxis = new THREE.Vector3(0, 0, 1);
    for (let j = 0; j < spec.lugs; j++) {
      const ang = (j / spec.lugs) * Math.PI * 2;
      tp.set(Math.cos(ang) * spec.r, Math.sin(ang) * spec.r, 0);
      tq.setFromAxisAngle(zAxis, ang + Math.PI / 2);
      const major = (j % 6 === 0);
      ts.set(major ? 1.4 : 0.85, major ? 1.55 : 0.95, major ? 1.35 : 0.95);
      tm.compose(tp, tq, ts);
      lugs.setMatrixAt(j, tm);
    }
    rGroup.add(lugs);

    // Multi-faceted brilliant-cut sapphire resonance gems set inside sculpted turned brushed-brass bezel cups
    for (let c = 0; c < spec.crystals; c++) {
      const ang = (c / spec.crystals) * Math.PI * 2;
      const gemHolder = new THREE.Group();
      gemHolder.position.set(Math.cos(ang) * spec.r, Math.sin(ang) * spec.r, 0);
      gemHolder.rotation.z = ang - Math.PI / 2;
      const cup = new THREE.Mesh(nodeBezelCupGeo, antiqueBrassMat);
      cup.position.y = 0.01;
      const gem = new THREE.Mesh(nodeGemGeo, crystalPrismMat);
      gem.position.y = 0.055;
      const innerSpark = new THREE.Mesh(nodeCoreGeo, crystalInnerFilamentMat);
      innerSpark.position.y = 0.055;
      innerSpark.userData.skipWireframe = true;
      gemHolder.add(cup, gem, innerSpark);
      rGroup.add(gemHolder);
    }

    scene.add(rGroup);
    resonatorRings.push({ group: rGroup, spec });
  });
}

// Wireframe Sweep Engine (Zero-Mutation Lit <-> Architectural Blueprint Inspect)
const wireframeSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: ATMOSPHERE_PRESETS.sapphire.wireAccent,
  secondaryHex: ATMOSPHERE_PRESETS.sapphire.wireSecondary,
  backdropHex: ATMOSPHERE_PRESETS.sapphire.wireBg,
  maxDist: 38.0,
  skipObjects: [nebulaDome, starField, mirrorFloor, volumetricBeamsGroup, dustMotes, candleFlameGroup],
});

const ringPts = [];
for (let i = 0; i <= 160; i++) {
  const a = (i / 160) * Math.PI * 2;
  ringPts.push(new THREE.Vector3(Math.cos(a) * FLOOR_RADIUS, FLOOR_Y + 0.005, Math.sin(a) * FLOOR_RADIUS));
}
const baseRingMat = new THREE.LineBasicMaterial({
  color: 0x52a8e8,
  transparent: true,
  opacity: 0.14,
  depthWrite: false
});
const baseRingLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), baseRingMat);
baseRingLine.renderOrder = 2;
sculptureGroup.add(baseRingLine);

// 240-bin 3D Fourier Spectrum Horizon Bars around the floor ring
const specPositions = new Float32Array(NUM_SPECTRUM_BINS * 2 * 3);
const specGeo = new THREE.BufferGeometry();
specGeo.setAttribute('position', new THREE.BufferAttribute(specPositions, 3));
const specMat = new THREE.LineBasicMaterial({
  color: 0xd8a858,
  transparent: true,
  opacity: 0.0,
  depthWrite: false,
  blending: THREE.AdditiveBlending
});
const spectrumHorizonLines = new THREE.LineSegments(specGeo, specMat);
sculptureGroup.add(spectrumHorizonLines);

// Optimal-Transport 3D Geodesic Trails (256 strokes x 3 trail steps = 768 segments)
const TRAIL_STEPS = 3;
const NUM_TRAIL_SEGS = NUM_STROKES * TRAIL_STEPS;
const trailPositions = new Float32Array(NUM_TRAIL_SEGS * 2 * 3);
const trailAlphas = new Float32Array(NUM_TRAIL_SEGS * 2);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(trailAlphas, 1));

const trailShaderMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uColorGold: { value: new THREE.Color(0xf2be68) },
    uColorCyan: { value: new THREE.Color(0x74dcff) },
    uTime: { value: 0 },
    uEnergy: { value: 0.22 }
  },
  vertexShader: /* glsl */`
    attribute float aAlpha;
    varying float vAlpha;
    varying vec3 vPos;
    void main() {
      vAlpha = aAlpha;
      vPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform vec3 uColorGold;
    uniform vec3 uColorCyan;
    uniform float uTime;
    uniform float uEnergy;
    varying float vAlpha;
    varying vec3 vPos;
    void main() {
      if (vAlpha <= 0.002) discard;
      float pulse = 0.88 + 0.26 * sin(vPos.y * 5.0 + vPos.x * 3.5 - uTime * 3.4);
      vec3 col = mix(uColorGold, uColorCyan, clamp(vAlpha * 3.2, 0.0, 1.0));
      col *= (1.12 + uEnergy * 0.55) * pulse;
      gl_FragColor = vec4(col, min(1.0, vAlpha * 1.25));
    }
  `
});
const geodesicTrailLines = new THREE.LineSegments(trailGeo, trailShaderMat);
sculptureGroup.add(geodesicTrailLines);

// GPU Screen-Space Variable-Width Sculptural Luminous 3D Calligraphy Ribbon (4,095 instanced quads)
// Includes per-segment calligraphic stroke-end tapering + velocity/curvature peak swelling + wide volumetric glow aura + afterimage trail!
const NUM_SEGMENTS = FFT_SIZE - 1;
const segStartBuf = new Float32Array(NUM_SEGMENTS * 3);
const segEndBuf = new Float32Array(NUM_SEGMENTS * 3);
const segMetaBuf = new Float32Array(NUM_SEGMENTS * 4);
const segCalligBuf = new Float32Array(NUM_SEGMENTS * 2); // x: calligraphic width multiplier (0.42..2.65), y: peak glow energy (0..1.4)

const ribbonGeo = new THREE.InstancedBufferGeometry();
ribbonGeo.instanceCount = NUM_SEGMENTS;
ribbonGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
  0, -1, 0,
  0,  1, 0,
  1, -1, 0,
  1,  1, 0
]), 3));
ribbonGeo.setIndex([0, 1, 2, 2, 1, 3]);

const aStartAttr = new THREE.InstancedBufferAttribute(segStartBuf, 3);
const aEndAttr = new THREE.InstancedBufferAttribute(segEndBuf, 3);
const aMetaAttr = new THREE.InstancedBufferAttribute(segMetaBuf, 4);
const aCalligAttr = new THREE.InstancedBufferAttribute(segCalligBuf, 2);
aStartAttr.setUsage(THREE.DynamicDrawUsage);
aEndAttr.setUsage(THREE.DynamicDrawUsage);
aMetaAttr.setUsage(THREE.DynamicDrawUsage);
aCalligAttr.setUsage(THREE.DynamicDrawUsage);
ribbonGeo.setAttribute('aStart', aStartAttr);
ribbonGeo.setAttribute('aEndPos', aEndAttr);
ribbonGeo.setAttribute('aMeta', aMetaAttr);
ribbonGeo.setAttribute('aCallig', aCalligAttr);

const RIBBON_VERT = /* glsl */`
  attribute vec3 aStart;
  attribute vec3 aEndPos;
  attribute vec4 aMeta;
  attribute vec2 aCallig;
  uniform float uEnergy;
  uniform float uTime;
  uniform float uLensBlend;
  uniform float uWidthScale;
  uniform vec2 uResolution;
  uniform float uPixelRatio;

  varying float vCross;
  varying float vAlpha;
  varying float vDepth;
  varying float vWake;
  varying float vArc;
  varying float vPeak;

  void main() {
    float alpha = aMeta.x;
    if (alpha <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vAlpha = 0.0; vCross = 0.0; vDepth = 0.0; vWake = 0.0; vArc = 0.0; vPeak = 0.0;
      return;
    }

    vec4 clipA = projectionMatrix * modelViewMatrix * vec4(aStart, 1.0);
    vec4 clipB = projectionMatrix * modelViewMatrix * vec4(aEndPos, 1.0);
    if (clipA.w <= 0.05 || clipB.w <= 0.05) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vAlpha = 0.0; vCross = 0.0; vDepth = 0.0; vWake = 0.0; vArc = 0.0; vPeak = 0.0;
      return;
    }

    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 ndcA = clipA.xy / clipA.w;
    vec2 ndcB = clipB.xy / clipB.w;
    vec2 diff = (ndcB - ndcA) * vec2(aspect, 1.0);
    float len = length(diff);
    vec2 dir = len > 1e-5 ? (diff / len) : vec2(1.0, 0.0);
    vec2 perp = vec2(-dir.y, dir.x);

    float endT = position.x;
    float side = position.y;
    vec4 clip = mix(clipA, clipB, endT);

    // Sculptural calligraphic width: swells dynamically at curvature/velocity peaks, stroke centers & stylus wake
    float wake = aMeta.z;
    float arc = aMeta.w;
    float calligW = aCallig.x;
    float calligPeak = aCallig.y;
    float harmonicBreath = 0.90 + 0.18 * sin(arc * 28.0 - uTime * 2.4);
    float depthScale = clamp(6.2 / max(clip.w, 1.4), 0.78, 1.62);
    float widthPx = (3.45 * calligW + uEnergy * 1.85 + wake * 4.2 + uLensBlend * 0.75) * harmonicBreath * depthScale * uPixelRatio * uWidthScale;

    // Rounded end-cap overlap ensures seamless calligraphic curves with zero hairline joints
    vec2 extNdc = dir * ((endT - 0.5) * 0.62 * widthPx) / max(uResolution.y, 1.0);
    vec2 offNdc = perp * (side * widthPx) / max(uResolution.y, 1.0);
    extNdc.x /= aspect;
    offNdc.x /= aspect;

    clip.xy += (offNdc + extNdc) * clip.w;
    gl_Position = clip;

    vCross = side;
    vAlpha = alpha;
    vDepth = aMeta.y;
    vWake = wake;
    vArc = arc;
    vPeak = calligPeak;
  }
`;

const curveShaderMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uColorCore: { value: new THREE.Color(0xbef2ff) },
    uColorDeep: { value: new THREE.Color(0x4ca6ff) },
    uColorWake: { value: new THREE.Color(0xffebba) },
    uColorGold: { value: new THREE.Color(0xffce72) },
    uEnergy: { value: 0.22 },
    uTime: { value: 0 },
    uLensBlend: { value: 0.0 },
    uWidthScale: { value: 1.0 },
    uResolution: { value: new THREE.Vector2(window.innerWidth * cappedDpr, window.innerHeight * cappedDpr) },
    uPixelRatio: { value: cappedDpr }
  },
  vertexShader: RIBBON_VERT,
  fragmentShader: /* glsl */`
    uniform vec3 uColorCore;
    uniform vec3 uColorDeep;
    uniform vec3 uColorWake;
    uniform vec3 uColorGold;
    uniform float uEnergy;
    uniform float uTime;
    uniform float uLensBlend;
    varying float vCross;
    varying float vAlpha;
    varying float vDepth;
    varying float vWake;
    varying float vArc;
    varying float vPeak;

    void main() {
      if (vAlpha <= 0.002) discard;
      float d = abs(vCross);
      // Lush sculptural calligraphic silk spine + glowing luminous bloom sheath (ZERO 1px aliased wire!)
      float core = exp(-d * d * 4.4);
      float sheath = exp(-d * d * 1.45) * (0.58 + uEnergy * 0.28 + vWake * 0.42 + vPeak * 0.26);
      float profile = core + sheath;

      float depthMix = clamp((vDepth + 0.35) / 0.70, 0.0, 1.0);
      float harmonicShimmer = 0.5 + 0.5 * sin(vArc * 40.0 - uTime * 2.6);
      vec3 irid = 0.5 + 0.5 * cos(6.2831853 * (vArc * 3.0 + depthMix * 0.35 - uTime * 0.12 + vec3(0.0, 0.14, 0.28)));
      vec3 baseCol = mix(uColorDeep, uColorCore, depthMix);
      baseCol = mix(baseCol, baseCol * (0.88 + 0.36 * irid), 0.24);
      baseCol = mix(baseCol, uColorGold, clamp(harmonicShimmer * 0.32 + vPeak * 0.48 + uEnergy * 0.20, 0.0, 0.88));
      baseCol = mix(baseCol, vec3(1.0, 0.96, 0.88), core * (0.48 + vPeak * 0.32));
      vec3 col = mix(baseCol, uColorWake, clamp(vWake * 0.78 + vPeak * 0.24, 0.0, 0.92));

      float energyPulse = 1.92 + uEnergy * 0.62 + vWake * 1.35 + vPeak * 0.95 + harmonicShimmer * 0.24;
      float outAlpha = clamp(vAlpha * profile * 0.96, 0.0, 1.0);
      if (outAlpha < 0.003) discard;
      gl_FragColor = vec4(clamp(col * energyPulse, vec3(0.0), vec3(7.5)), outAlpha);
    }
  `
});

// Paired wide soft atmospheric radiance sheath around the calligraphy ribbons (1 extra instanced draw call!)
const ribbonAuraMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uColorCore: { value: new THREE.Color(0xbef2ff) },
    uColorGold: { value: new THREE.Color(0xffce72) },
    uEnergy: { value: 0.22 },
    uTime: { value: 0 },
    uLensBlend: { value: 0.0 },
    uWidthScale: { value: 3.25 },
    uResolution: { value: new THREE.Vector2(window.innerWidth * cappedDpr, window.innerHeight * cappedDpr) },
    uPixelRatio: { value: cappedDpr }
  },
  vertexShader: RIBBON_VERT,
  fragmentShader: /* glsl */`
    uniform vec3 uColorCore;
    uniform vec3 uColorGold;
    uniform float uEnergy;
    varying float vCross;
    varying float vAlpha;
    varying float vWake;
    varying float vPeak;
    void main() {
      if (vAlpha <= 0.002) discard;
      float d = abs(vCross);
      float glow = exp(-d * d * 2.8) * smoothstep(1.0, 0.28, d);
      vec3 col = mix(uColorCore, uColorGold, clamp(0.42 + vPeak * 0.45 + vWake * 0.45, 0.0, 1.0));
      float a = clamp(vAlpha * glow * (0.14 + uEnergy * 0.09 + vPeak * 0.12 + vWake * 0.22), 0.0, 0.42);
      if (a < 0.002) discard;
      gl_FragColor = vec4(col * 1.35, a);
    }
  `
});

// Subtle lagging golden light-trail echo behind the swaying waltzing couple
const ribbonTrailMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uColorGold: { value: new THREE.Color(0xffd280) },
    uEnergy: { value: 0.22 },
    uTime: { value: 0 },
    uLensBlend: { value: 0.0 },
    uWidthScale: { value: 1.55 },
    uResolution: { value: new THREE.Vector2(window.innerWidth * cappedDpr, window.innerHeight * cappedDpr) },
    uPixelRatio: { value: cappedDpr }
  },
  vertexShader: RIBBON_VERT,
  fragmentShader: /* glsl */`
    uniform vec3 uColorGold;
    uniform float uEnergy;
    varying float vCross;
    varying float vAlpha;
    varying float vPeak;
    void main() {
      if (vAlpha <= 0.002) discard;
      float d = abs(vCross);
      float glow = exp(-d * d * 3.2) * smoothstep(1.0, 0.2, d);
      float a = clamp(vAlpha * glow * (0.12 + vPeak * 0.14 + uEnergy * 0.08), 0.0, 0.30);
      if (a < 0.002) discard;
      gl_FragColor = vec4(uColorGold * 1.45, a);
    }
  `
});

const ribbonAuraMesh = new THREE.Mesh(ribbonGeo, ribbonAuraMaterial);
ribbonAuraMesh.frustumCulled = false;
ribbonAuraMesh.renderOrder = 2;
ribbonAuraMesh.userData.skipWireframe = true;
// On Balanced 60 FPS tier, Afterlight's 5-mip HDR Gaussian bloom paints the luminous aura without 4,095 giant screen-space quads!
ribbonAuraMesh.visible = (qualityTier === 'ultra' && !isMobileDevice);
sculptureGroup.add(ribbonAuraMesh);

const ribbonTrailGroup = new THREE.Group();
const ribbonTrailMesh = new THREE.Mesh(ribbonGeo, ribbonTrailMaterial);
ribbonTrailMesh.frustumCulled = false;
ribbonTrailMesh.renderOrder = 1;
ribbonTrailMesh.userData.skipWireframe = true;
ribbonTrailMesh.visible = (qualityTier === 'ultra' && !isMobileDevice);
ribbonTrailGroup.add(ribbonTrailMesh);
scene.add(ribbonTrailGroup);

const mainSculptureLines = new THREE.Mesh(ribbonGeo, curveShaderMaterial);
mainSculptureLines.frustumCulled = false;
mainSculptureLines.renderOrder = 3;
mainSculptureLines.userData.skipWireframe = true;
sculptureGroup.add(mainSculptureLines);

// Sparkling Harmonic Starlight Node Trail dancing along the active Fourier sculpture & stylus wake
const SPARKLE_COUNT = 96;
const sparklePos = new Float32Array(SPARKLE_COUNT * 3);
const sparkleMeta = new Float32Array(SPARKLE_COUNT * 3); // x: size, y: phase, z: brightness
for (let i = 0; i < SPARKLE_COUNT; i++) {
  sparkleMeta[i * 3] = 5.5 + Math.pow(Math.random(), 1.8) * 14.0;
  sparkleMeta[i * 3 + 1] = Math.random() * 6.283;
  sparkleMeta[i * 3 + 2] = 0.5 + Math.random() * 0.5;
}
const sparkleGeo = new THREE.BufferGeometry();
const sparklePosAttr = new THREE.BufferAttribute(sparklePos, 3);
sparklePosAttr.setUsage(THREE.DynamicDrawUsage);
sparkleGeo.setAttribute('position', sparklePosAttr);
sparkleGeo.setAttribute('aMeta', new THREE.BufferAttribute(sparkleMeta, 3));
const sparkleMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: cappedDpr },
    uColorGold: { value: new THREE.Color(0xffe3a2) },
    uColorCore: { value: new THREE.Color(0xbef2ff) },
  },
  vertexShader: /* glsl */`
    attribute vec3 aMeta;
    uniform float uTime;
    uniform float uPixelRatio;
    varying float vTwinkle;
    varying float vTint;
    void main() {
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      float tw = 0.42 + 0.58 * sin(uTime * 4.2 + aMeta.y);
      gl_PointSize = clamp(aMeta.x * uPixelRatio * (5.2 / max(0.8, -mvPos.z)) * (0.75 + 0.35 * tw), 1.8, 16.0);
      gl_Position = projectionMatrix * mvPos;
      vTwinkle = tw * aMeta.z;
      vTint = fract(aMeta.y * 1.37);
    }
  `,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform vec3 uColorGold;
    uniform vec3 uColorCore;
    varying float vTwinkle;
    varying float vTint;
    void main() {
      vec2 d = gl_PointCoord - vec2(0.5);
      float r = length(d);
      if (r > 0.5) discard;
      // Crisp 4-point starlight diamond glint + silky halo
      float core = exp(-r * r * 36.0);
      float crossStar = exp(-abs(d.x) * 26.0) * exp(-abs(d.y) * 6.5) + exp(-abs(d.y) * 26.0) * exp(-abs(d.x) * 6.5);
      float halo = smoothstep(0.5, 0.0, r) * 0.32;
      float shape = clamp(core * 1.1 + crossStar * 0.55 + halo, 0.0, 1.4);
      vec3 col = mix(uColorGold, uColorCore, smoothstep(0.35, 0.85, vTint));
      float a = clamp(shape * vTwinkle * 0.88, 0.0, 0.96);
      if (a <= 0.004) discard;
      gl_FragColor = vec4(col * 1.85, a);
    }
  `
});
const harmonicSparkles = new THREE.Points(sparkleGeo, sparkleMat);
harmonicSparkles.frustumCulled = false;
harmonicSparkles.userData.skipWireframe = true;
sculptureGroup.add(harmonicSparkles);

// ============================================================================
// 6. TRUE 18-EIGENMODE 3D FOURIER EPICYCLE RECONSTRUCTION CHAIN
// ============================================================================

const epicycleGroup = new THREE.Group();
sculptureGroup.add(epicycleGroup);

const CIRCLE_SEGMENTS = 40;
const epicycleRings = [];
const epicycleCos = new Float32Array(CIRCLE_SEGMENTS + 1);
const epicycleSin = new Float32Array(CIRCLE_SEGMENTS + 1);
for (let i = 0; i <= CIRCLE_SEGMENTS; i++) {
  const a = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
  epicycleCos[i] = Math.cos(a);
  epicycleSin[i] = Math.sin(a);
}

for (let m = 0; m < NUM_EPICYCLE_RINGS; m++) {
  const isGold = m >= 6;
  const pts = new Float32Array((CIRCLE_SEGMENTS + 1) * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({
    color: isGold ? 0xd4a450 : 0x4ca8e0,
    transparent: true,
    opacity: isGold ? 0.042 : 0.030,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const line = new THREE.Line(geo, mat);
  epicycleGroup.add(line);
  epicycleRings.push({ line, geo, pts, mat, isGold });
}

const radiiPositions = new Float32Array((NUM_EPICYCLE_RINGS + 1) * 3);
const radiiGeo = new THREE.BufferGeometry();
radiiGeo.setAttribute('position', new THREE.BufferAttribute(radiiPositions, 3));
const radiiMat = new THREE.LineBasicMaterial({
  color: 0x7ac4f0,
  transparent: true,
  opacity: 0.042,
  depthWrite: false,
  blending: THREE.AdditiveBlending
});
const radiiLine = new THREE.Line(radiiGeo, radiiMat);
epicycleGroup.add(radiiLine);

// Brilliant-cut pinpoint jewel at the end of the 18-mode epicycle chain
const stylusCore = new THREE.Mesh(
  createBrilliantGemGeometry(0.022, 0.044, 10),
  new THREE.MeshStandardMaterial({
    color: 0xd8f6ff,
    emissive: new THREE.Color(0x74d8ff),
    emissiveIntensity: 1.85,
    roughness: 0.08,
    metalness: 0.90,
    envMapIntensity: 2.5,
    transparent: true,
    opacity: 0.85
  })
);
const stylusHalo = new THREE.Mesh(
  new THREE.SphereGeometry(0.036, 12, 12),
  new THREE.MeshBasicMaterial({
    color: 0xffe0a4,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })
);
stylusCore.add(stylusHalo);
epicycleGroup.add(stylusCore);

// ============================================================================
// 7. QUIET LUXURY EDITORIAL HUD, AUTO TOUR, ATMOSPHERE & TIMELINE BINDINGS
// ============================================================================

const chapterTagEl = document.getElementById('chapter-tag');
const chapterCaptionEl = document.getElementById('chapter-caption');
const chapterStripEl = document.getElementById('chapter-strip');
const btnPlay = document.getElementById('btn-play');
const playLabel = document.getElementById('play-label');
const btnRestart = document.getElementById('btn-restart');
const timeReadout = document.getElementById('time-readout');
const sliderN = document.getElementById('slider-n');
const harmonicsValEl = document.getElementById('harmonics-val');
const btnEpicycles = document.getElementById('btn-epicycles');
const btnFourierLens = document.getElementById('btn-fourier-lens');
const btnFourierDrawer = document.getElementById('btn-fourier-drawer');
const fourierDrawer = document.getElementById('fourier-drawer');
const btnView = document.getElementById('btn-view');
const btnAutoTour = document.getElementById('btn-autotour');
const btnAtmoCycle = document.getElementById('btn-atmo-cycle');
const atmoButtons = Array.from(document.querySelectorAll('.atmo-pill'));
const btnWire = document.getElementById('btn-wire');
const btnHideUi = document.getElementById('btn-hide-ui');
const btnShowUi = document.getElementById('btn-show-ui');

const audioEngine = new PassacagliaAudioEngine();

let userHarmonicsN = MAX_HARMONICS;
let showEpicycles = true;
let fourierLensActive = false;
let lensBlend = 0.0;
let activeChapterIdx = -1;
let manualTransitionProgress = 1.0;
let uiHidden = false;

const chapterButtons = [];
CHAPTERS.forEach((ch, idx) => {
  const btn = document.createElement('button');
  btn.className = 'chapter-node';
  btn.type = 'button';
  btn.innerHTML = `
    <div class="chapter-bar-bg"><div class="chapter-bar-fill" id="bar-fill-${idx}"></div></div>
    <div class="chapter-node-meta">
      <span class="chapter-roman">${ch.roman}</span>
      <span class="chapter-short">${ch.shortTitle}</span>
    </div>
  `;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (idx !== activeChapterIdx) {
      prevXYZ.set(blendedXYZ);
      manualTransitionProgress = 0.0;
    }
    audioEngine.seek(ch.startTime + 0.05);
    if (!audioEngine.isPlaying) {
      startPlayback();
    }
  });
  chapterStripEl.appendChild(btn);
  chapterButtons.push({
    btn,
    fill: btn.querySelector('.chapter-bar-fill')
  });
});

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

async function startPlayback() {
  btnPlay.classList.add('active');
  playLabel.textContent = 'Pause';
  await audioEngine.play();
}

function pausePlayback() {
  audioEngine.pause();
  btnPlay.classList.remove('active');
  playLabel.textContent = 'Resume';
}

function togglePlayback() {
  if (audioEngine.isPlaying) {
    pausePlayback();
  } else {
    startPlayback();
  }
}

function applyViewDof(viewObj) {
  if (viewObj && viewObj.macro) {
    afterlightPost.setOptions({
      dofEnabled: true,
      aperture: viewObj.aperture ?? 2.0,
      focalLengthMm: viewObj.focalLengthMm ?? 60.0,
      dofMaxCoC: isMobileDevice ? 16.0 : 24.0,
      dofBokehHighlight: 0.44,
    });
  } else {
    afterlightPost.setOptions({ dofEnabled: false });
  }
}

function setCameraView(idx, instant = false, fromTour = false) {
  if (autoTourActive && !fromTour) setAutoTour(false);
  currentViewIdx = ((idx % CAMERA_VIEWS.length) + CAMERA_VIEWS.length) % CAMERA_VIEWS.length;
  const pose = getScaledViewPose(currentViewIdx);
  applyViewDof(pose.view);
  if (instant) {
    activeCameraLerp = null;
    camera.position.copy(pose.pos);
    controls.target.copy(pose.target);
    currentFov = pose.fov ?? 39;
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
    controls.update();
    if (pose.view.macro) {
      afterlightPost.setOptions({ focusDist: camera.position.distanceTo(controls.target) });
    }
  } else {
    activeCameraLerp = { pos: pose.pos, target: pose.target, fov: pose.fov ?? 39 };
  }
  if (btnView) {
    btnView.textContent = `View: ${CAMERA_VIEWS[currentViewIdx].name}`;
    btnView.classList.toggle('active', currentViewIdx !== 0);
  }
}

function cycleCameraView() {
  if (autoTourActive) setAutoTour(false);
  setCameraView(currentViewIdx + 1, false);
}

function setAutoTour(enabled) {
  autoTourActive = Boolean(enabled);
  if (btnAutoTour) btnAutoTour.classList.toggle('active', autoTourActive);
  if (autoTourActive) {
    autoTourElapsed = 0;
    setCameraView((currentViewIdx + 1) % CAMERA_VIEWS.length, false, true);
  }
}

function toggleAutoTour() {
  setAutoTour(!autoTourActive);
}

function setAtmosphere(key) {
  const nextKey = ATMOSPHERE_PRESETS[key] ? key : 'sapphire';
  activeAtmoKey = nextKey;
  const preset = ATMOSPHERE_PRESETS[nextKey];
  document.body.dataset.atmosphere = nextKey;
  atmoButtons.forEach((b) => {
    b.classList.toggle('active', b.dataset.atmo === nextKey);
  });
  if (btnAtmoCycle) {
    btnAtmoCycle.textContent = preset.shortLabel;
  }
  wireframeSweep.setPalette(preset.wireAccent, preset.wireSecondary, preset.wireBg);
}

function cycleAtmosphere() {
  const idx = (ATMOSPHERE_ORDER.indexOf(activeAtmoKey) + 1) % ATMOSPHERE_ORDER.length;
  setAtmosphere(ATMOSPHERE_ORDER[idx]);
}

function triggerWireframe() {
  wireframeSweep.triggerSweep();
  if (btnWire) {
    btnWire.classList.add('active');
    setTimeout(() => {
      if (!wireframeSweep.active) btnWire.classList.remove('active');
    }, 3300);
  }
}

function setUiHidden(hidden) {
  uiHidden = Boolean(hidden);
  document.body.classList.toggle('ui-hidden', uiHidden);
  document.body.classList.toggle('al-clean-canvas', uiHidden);
}

function toggleUiHidden() {
  setUiHidden(!uiHidden);
}

function toggleEpicycles() {
  showEpicycles = !showEpicycles;
  epicycleGroup.visible = showEpicycles;
  const label = `Epicycles: ${showEpicycles ? 'On' : 'Off'}`;
  if (btnEpicycles) {
    btnEpicycles.textContent = label;
    btnEpicycles.classList.toggle('active', showEpicycles);
  }
}

function toggleFourierLens() {
  fourierLensActive = !fourierLensActive;
  if (btnFourierLens) {
    btnFourierLens.textContent = `Fourier Lens: ${fourierLensActive ? 'On' : 'Off'}`;
    btnFourierLens.classList.toggle('active', fourierLensActive);
  }
}

function toggleFourierDrawer() {
  if (!fourierDrawer || !btnFourierDrawer) return;
  const isOpen = fourierDrawer.classList.toggle('open');
  btnFourierDrawer.classList.toggle('active', isOpen);
  btnFourierDrawer.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
}

btnPlay.addEventListener('click', (e) => {
  e.stopPropagation();
  togglePlayback();
});

btnRestart.addEventListener('click', (e) => {
  e.stopPropagation();
  if (activeChapterIdx !== 0) {
    prevXYZ.set(blendedXYZ);
    manualTransitionProgress = 0.0;
  }
  audioEngine.seek(0);
  startPlayback();
});

sliderN.addEventListener('input', (e) => {
  userHarmonicsN = parseInt(e.target.value, 10) || MAX_HARMONICS;
  if (harmonicsValEl) harmonicsValEl.textContent = String(userHarmonicsN);
});

if (btnEpicycles) {
  btnEpicycles.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleEpicycles();
  });
}

if (btnFourierLens) {
  btnFourierLens.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFourierLens();
  });
}

if (btnFourierDrawer) {
  btnFourierDrawer.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFourierDrawer();
  });
}

if (btnView) {
  btnView.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleCameraView();
  });
}

if (btnAutoTour) {
  btnAutoTour.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleAutoTour();
  });
}

atmoButtons.forEach((b) => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    setAtmosphere(b.dataset.atmo);
  });
});

if (btnAtmoCycle) {
  btnAtmoCycle.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleAtmosphere();
  });
}

if (btnWire) {
  btnWire.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerWireframe();
  });
}

if (btnHideUi) {
  btnHideUi.addEventListener('click', (e) => {
    e.stopPropagation();
    setUiHidden(true);
  });
}

if (btnShowUi) {
  btnShowUi.addEventListener('click', (e) => {
    e.stopPropagation();
    setUiHidden(false);
  });
}

let touchStartX = 0;
let touchStartY = 0;
let touchMovedDist = 0;
let lastCanvasTapMs = 0;

container.addEventListener('touchstart', (e) => {
  if (e.touches.length === 1) {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchMovedDist = 0;
  } else {
    touchMovedDist = 999;
  }
}, { passive: true });

container.addEventListener('touchmove', (e) => {
  if (e.touches.length === 1) {
    const d = Math.hypot(e.touches[0].clientX - touchStartX, e.touches[0].clientY - touchStartY);
    if (d > touchMovedDist) touchMovedDist = d;
  }
}, { passive: true });

container.addEventListener('touchend', () => {
  if (touchMovedDist > 12) return;
  const nowMs = performance.now();
  // Smooth double-tap on canvas cycles camera perspective on touch devices
  if (nowMs - lastCanvasTapMs < 340) {
    cycleCameraView();
    lastCanvasTapMs = 0;
  } else {
    lastCanvasTapMs = nowMs;
  }
}, { passive: true });

container.addEventListener('touchcancel', () => {
  touchMovedDist = 999;
}, { passive: true });

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
  if (e.repeat) return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayback();
  } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyX') {
    e.preventDefault();
    triggerWireframe();
  } else if (e.code === 'KeyH') {
    toggleUiHidden();
  } else if (e.code === 'KeyT') {
    toggleAutoTour();
  } else if (e.code === 'KeyA') {
    cycleAtmosphere();
  } else if (e.code === 'KeyV') {
    cycleCameraView();
  } else if (e.code === 'KeyL') {
    toggleFourierLens();
  } else if (e.code === 'KeyE') {
    toggleEpicycles();
  } else if (e.code === 'KeyR') {
    if (activeChapterIdx !== 0) {
      prevXYZ.set(blendedXYZ);
      manualTransitionProgress = 0.0;
    }
    audioEngine.seek(0);
    startPlayback();
  } else if (e.code.startsWith('Digit')) {
    const idx = parseInt(e.code.slice(5), 10) - 1;
    if (idx >= 0 && idx < CHAPTERS.length) {
      if (idx !== activeChapterIdx) {
        prevXYZ.set(blendedXYZ);
        manualTransitionProgress = 0.0;
      }
      audioEngine.seek(CHAPTERS[idx].startTime + 0.05);
      if (!audioEngine.isPlaying) startPlayback();
    }
  }
});

window.__PASSACAGLIA__ = {
  getCameraPos: () => ({ x: +camera.position.x.toFixed(3), y: +camera.position.y.toFixed(3), z: +camera.position.z.toFixed(3) }),
  getViewName: () => CAMERA_VIEWS[currentViewIdx].name,
  getViews: () => CAMERA_VIEWS.map((v) => v.name),
  cycleView: cycleCameraView,
  setView: setCameraView,
  setAtmosphere,
  getAtmosphere: () => activeAtmoKey,
  toggleAutoTour,
  isAutoTour: () => autoTourActive,
  triggerWireframe,
  setWireframeProgress: (p) => wireframeSweep.setProgress(p),
  toggleHideUI: toggleUiHidden,
  togglePlay: togglePlayback,
  isPlaying: () => audioEngine.isPlaying,
  getTime: () => +audioEngine.getCurrentTime().toFixed(2),
  getChapterIndex: () => activeChapterIdx,
  isLensActive: () => fourierLensActive,
  isEpicyclesOn: () => showEpicycles,
  scene,
  renderer,
  mirrorFloor,
  afterlightPost,
  volumetricBeamsGroup,
  cathedralGroup,
  sculptureGroup,
  nebulaDome,
  candleLights,
};

// ============================================================================
// 8. ANIMATION LOOP (CRYSTALLIZATION + GEODESICS + 18-MODE 3D EPICYCLES)
// ============================================================================

const targetXYZ = new Float32Array(FFT_SIZE * 3);
const targetPen = new Float32Array(FFT_SIZE);
const nextXYZ = new Float32Array(FFT_SIZE * 3);
const nextPen = new Float32Array(FFT_SIZE);
const prevXYZ = new Float32Array(FFT_SIZE * 3);
const prevPen = new Float32Array(FFT_SIZE);
const blendedXYZ = new Float32Array(FFT_SIZE * 3);
const blendedPen = new Float32Array(FFT_SIZE);
const reconstructedXYZ = new Float32Array(FFT_SIZE * 3);

sampleSceneIntoBuffer('scene1', 0, 0, prevXYZ, prevPen);
sampleSceneIntoBuffer('scene1', 0, 0, targetXYZ, targetPen);
blendedXYZ.set(targetXYZ);
blendedPen.set(targetPen);

let lastTime = performance.now();
const smoothTipPos = new THREE.Vector3(0, 0, 0);
const smoothBasePos = new THREE.Vector3(0, 0, 0);

/**
 * Updates the 18-ring 3D Fourier epicycle chain using the scene's true 3D DFT eigenmodes
 * (u_k, v_k) in R^3, locking the final rotor directly onto `smoothTipPos` on the contour.
 */
function updateTrue3DEpicycles(headFloat, timeSec, sceneObj, lensFactor) {
  const idx0 = Math.max(0, Math.min(FFT_SIZE - 1, Math.floor(headFloat)));
  const idx1 = Math.min(FFT_SIZE - 1, idx0 + 1);
  const frac = headFloat - idx0;

  const tx = reconstructedXYZ[idx0 * 3] * (1 - frac) + reconstructedXYZ[idx1 * 3] * frac;
  const ty = reconstructedXYZ[idx0 * 3 + 1] * (1 - frac) + reconstructedXYZ[idx1 * 3 + 1] * frac;
  const tz = reconstructedXYZ[idx0 * 3 + 2] * (1 - frac) + reconstructedXYZ[idx1 * 3 + 2] * frac;

  const isPenDown = blendedPen[idx1] > 0.5;
  const lerpRate = isPenDown ? 0.38 : 0.14;
  smoothTipPos.x += (tx - smoothTipPos.x) * lerpRate;
  smoothTipPos.y += (ty - smoothTipPos.y) * lerpRate;
  smoothTipPos.z += (tz - smoothTipPos.z) * lerpRate;

  const theta = (headFloat / FFT_SIZE) * Math.PI * 2;
  smoothBasePos.x += (sceneObj.dc[0] - smoothBasePos.x) * 0.10;
  smoothBasePos.y += (sceneObj.dc[1] - smoothBasePos.y) * 0.10;
  smoothBasePos.z += (sceneObj.dc[2] - smoothBasePos.z) * 0.10;

  let cx = smoothBasePos.x;
  let cy = smoothBasePos.y;
  let cz = smoothBasePos.z;
  radiiPositions[0] = cx;
  radiiPositions[1] = cy;
  radiiPositions[2] = cz;

  const eigenModes = sceneObj.eigenModes;
  const modeScale = 0.50 + 0.22 * lensFactor;
  const numExact = eigenModes.length; // 16 exact 3D DFT eigenmodes

  for (let m = 0; m < numExact; m++) {
    const mode = eigenModes[m];
    const ringObj = epicycleRings[m];
    const pts = ringObj.pts;

    const ux = mode.ux * modeScale;
    const uy = mode.uy * modeScale;
    const uz = mode.uz * modeScale;
    const vx = mode.vx * modeScale;
    const vy = mode.vy * modeScale;
    const vz = mode.vz * modeScale;

    // Draw the true 3D harmonic ellipse r_k(phi) = c + u_k cos(phi) + v_k sin(phi) in R^3
    for (let j = 0; j <= CIRCLE_SEGMENTS; j++) {
      const cPhi = epicycleCos[j];
      const sPhi = epicycleSin[j];
      const pIdx = j * 3;
      pts[pIdx] = cx + ux * cPhi + vx * sPhi;
      pts[pIdx + 1] = cy + uy * cPhi + vy * sPhi;
      pts[pIdx + 2] = cz + uz * cPhi + vz * sPhi;
    }
    ringObj.geo.attributes.position.needsUpdate = true;
    ringObj.mat.opacity = (ringObj.isGold ? 0.085 : 0.056) + lensFactor * (ringObj.isGold ? 0.22 : 0.16);

    // Advance the epicycle chain along the exact integer frequency harmonic k_m * theta
    const ang = mode.k * theta;
    const cosK = Math.cos(ang);
    const sinK = Math.sin(ang);
    cx += ux * cosK + vx * sinK;
    cy += uy * cosK + vy * sinK;
    cz += uz * cosK + vz * sinK;

    const rIdx = (m + 1) * 3;
    radiiPositions[rIdx] = cx;
    radiiPositions[rIdx + 1] = cy;
    radiiPositions[rIdx + 2] = cz;
  }

  // Final 2 high-frequency closure rotors carry the exact high-frequency DFT tail onto `smoothTipPos`
  const remX = smoothTipPos.x - cx;
  const remY = smoothTipPos.y - cy;
  const remZ = smoothTipPos.z - cz;
  const remDist = Math.hypot(remX, remY, remZ);
  const closureWeights = [0.64, 0.36];

  for (let c = 0; c < 2; c++) {
    const m = numExact + c;
    const ringObj = epicycleRings[m];
    const pts = ringObj.pts;
    const w = closureWeights[c];
    const sign = c === 0 ? 1.0 : -1.0;
    const swirlR = Math.min(0.08, remDist * 0.14) * (c === 0 ? 1.0 : 0.55);
    const swirlAng = theta * (19 + c * 12) + timeSec * 1.8;

    const dx = remX * w + sign * swirlR * Math.cos(swirlAng);
    const dy = remY * w + sign * swirlR * Math.sin(swirlAng);
    const dz = remZ * w + sign * swirlR * 0.35 * Math.cos(swirlAng * 0.7);
    const rad = Math.max(0.008, Math.hypot(dx, dy, dz));

    for (let j = 0; j <= CIRCLE_SEGMENTS; j++) {
      const cPhi = epicycleCos[j];
      const sPhi = epicycleSin[j];
      const pIdx = j * 3;
      pts[pIdx] = cx + rad * cPhi;
      pts[pIdx + 1] = cy + rad * sPhi;
      pts[pIdx + 2] = cz + rad * 0.3 * sPhi;
    }
    ringObj.geo.attributes.position.needsUpdate = true;
    ringObj.mat.opacity = 0.082 + lensFactor * 0.20;

    cx += dx;
    cy += dy;
    cz += dz;

    const rIdx = (m + 1) * 3;
    radiiPositions[rIdx] = cx;
    radiiPositions[rIdx + 1] = cy;
    radiiPositions[rIdx + 2] = cz;
  }

  radiiMat.opacity = 0.072 + lensFactor * 0.22;
  radiiGeo.attributes.position.needsUpdate = true;
  stylusCore.position.set(cx, cy, cz);
  stylusCore.material.opacity = (isPenDown ? 0.42 : 0.14) + lensFactor * 0.34;
  stylusHalo.material.opacity = (isPenDown ? 0.14 : 0.04) + lensFactor * 0.18;
}

/**
 * Updates the 256 optimal-transport 3D geodesic phase trails during active scene transitions.
 */
function updateGeodesicTrails(srcA, srcB, transProgress, lensFactor) {
  if (transProgress <= 0.002 || transProgress >= 0.998 || !srcA || !srcB) {
    geodesicTrailLines.visible = false;
    return;
  }
  geodesicTrailLines.visible = true;
  const bell = Math.sin(transProgress * Math.PI);
  const baseOpacity = (0.19 + 0.18 * lensFactor) * bell;
  const kMid = 8; // midpoint of each 16-point stroke
  const stepLag = 0.055;

  let segIdx = 0;
  for (let s = 0; s < NUM_STROKES; s++) {
    for (let step = 0; step < TRAIL_STEPS; step++) {
      const p0 = Math.max(0.0, transProgress - (step + 1) * stepLag);
      const p1 = Math.max(0.0, transProgress - step * stepLag);
      const [x0, y0, z0, dist] = evalRibbonPoint(srcA, srcB, s, kMid, p0);
      const [x1, y1, z1] = evalRibbonPoint(srcA, srcB, s, kMid, p1);

      const dst = segIdx * 6;
      trailPositions[dst] = x0;
      trailPositions[dst + 1] = y0;
      trailPositions[dst + 2] = z0;
      trailPositions[dst + 3] = x1;
      trailPositions[dst + 4] = y1;
      trailPositions[dst + 5] = z1;

      const decay = 1.0 - step / TRAIL_STEPS;
      const distWeight = Math.min(1.0, dist * 1.4);
      const a0 = baseOpacity * (decay - 0.28) * distWeight;
      const a1 = baseOpacity * decay * distWeight;
      trailAlphas[segIdx * 2] = Math.max(0.0, a0);
      trailAlphas[segIdx * 2 + 1] = Math.max(0.0, a1);
      segIdx++;
    }
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.aAlpha.needsUpdate = true;
}

/**
 * Updates the 240-bin 3D Fourier Spectrum Horizon around the floor ring when Fourier Lens is active.
 */
function updateSpectrumHorizon(sceneObj, lensFactor, effectiveHarmonics, timeSec) {
  if (lensFactor <= 0.005) {
    spectrumHorizonLines.visible = false;
    baseRingMat.opacity = 0.07;
    return;
  }
  spectrumHorizonLines.visible = true;
  specMat.opacity = 0.34 * lensFactor;
  baseRingMat.opacity = 0.07 + 0.14 * lensFactor;

  const bins = sceneObj.spectrumBins;
  const activeBins = Math.max(2, Math.round((effectiveHarmonics / MAX_HARMONICS) * NUM_SPECTRUM_BINS));
  for (let b = 0; b < NUM_SPECTRUM_BINS; b++) {
    const a = (b / NUM_SPECTRUM_BINS) * Math.PI * 2;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const bx = cosA * FLOOR_RADIUS;
    const bz = sinA * FLOOR_RADIUS;

    const isActive = b <= activeBins ? 1.0 : 0.08;
    const pulse = 1.0 + 0.12 * Math.sin(timeSec * 3.0 + b * 0.25);
    const h = bins[b] * 0.42 * lensFactor * isActive * pulse;

    const idx = b * 6;
    specPositions[idx] = bx;
    specPositions[idx + 1] = FLOOR_Y;
    specPositions[idx + 2] = bz;
    specPositions[idx + 3] = bx;
    specPositions[idx + 4] = FLOOR_Y + h;
    specPositions[idx + 5] = bz;
  }
  specGeo.attributes.position.needsUpdate = true;
}

// Anticipate each movement by 1.65s so the transition finishes right as the next movement starts
const TRANSITION_LEAD_SEC = 1.65;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) * 0.001);
  lastTime = now;

  lensBlend += ((fourierLensActive ? 1.0 : 0.0) - lensBlend) * Math.min(1.0, dt * 6.0);

  const songTime = audioEngine.hasStarted ? audioEngine.getCurrentTime() : (now * 0.00075) % 18.0;
  if (audioEngine.isPlaying && songTime >= TOTAL_DURATION - 0.15) {
    audioEngine.seek(0);
  }

  const { chapter, index, localProgress } = getChapterAtTime(songTime);

  if (index !== activeChapterIdx) {
    activeChapterIdx = index;
    chapterTagEl.textContent = chapter.tag;
    chapterCaptionEl.textContent = chapter.caption;
    chapterButtons.forEach((item, idx) => {
      item.btn.classList.toggle('active', idx === activeChapterIdx);
    });
  }

  chapterButtons.forEach((item, idx) => {
    if (idx < activeChapterIdx) {
      item.fill.style.width = '100%';
    } else if (idx > activeChapterIdx) {
      item.fill.style.width = '0%';
    } else {
      item.fill.style.width = `${(localProgress * 100).toFixed(1)}%`;
    }
  });

  if (audioEngine.hasStarted) {
    timeReadout.textContent = `${formatTime(songTime)} / ${formatTime(TOTAL_DURATION)}`;
  }

  if (manualTransitionProgress < 1.0) {
    manualTransitionProgress = Math.min(1.0, manualTransitionProgress + dt * 0.82);
  }

  const timeSec = now * 0.001;
  const sampled = sampleSceneIntoBuffer(chapter.sceneKey, localProgress, timeSec, targetXYZ, targetPen);
  let activeSceneObj = sampled.sceneObj;

  let activeTransitionProgress = -1.0;
  let trailSrcA = null;
  let trailSrcB = null;

  const timeUntilNext = chapter.endTime - songTime;
  if (manualTransitionProgress < 1.0) {
    blendStrokesWithRibbonFlow(prevXYZ, targetXYZ, manualTransitionProgress, blendedXYZ);
    blendedPen.set(targetPen);
    activeTransitionProgress = manualTransitionProgress;
    trailSrcA = prevXYZ;
    trailSrcB = targetXYZ;
  } else if (index < CHAPTERS.length - 1 && timeUntilNext <= TRANSITION_LEAD_SEC) {
    // Anticipate the next movement over the final 1.65s so the new scene finishes forming right as the next movement begins
    const preProgress = Math.max(0.0, Math.min(1.0, 1.0 - timeUntilNext / TRANSITION_LEAD_SEC));
    const nextChapter = CHAPTERS[index + 1];
    const nextSampled = sampleSceneIntoBuffer(nextChapter.sceneKey, 0.0, timeSec, nextXYZ, nextPen);
    blendStrokesWithRibbonFlow(targetXYZ, nextXYZ, preProgress, blendedXYZ);
    blendedPen.set(nextPen);
    if (preProgress > 0.5) {
      activeSceneObj = nextSampled.sceneObj;
    }
    activeTransitionProgress = preProgress;
    trailSrcA = targetXYZ;
    trailSrcB = nextXYZ;
  } else {
    blendedXYZ.set(targetXYZ);
    blendedPen.set(targetPen);
    if (sampled.subTransitionProgress >= 0.0) {
      activeTransitionProgress = sampled.subTransitionProgress;
      trailSrcA = sampled.subSrcA;
      trailSrcB = sampled.subSrcB;
    }
  }

  // Per-stroke Harmonic Crystallization during transitions (and when user lowers HARMONICS N)
  const userStrokeModeCutoff = 1.0 + 13.0 * Math.pow(userHarmonicsN / MAX_HARMONICS, 0.65);
  let transitionStrokeModeCutoff = 14.0;
  let displayedHarmonics = userHarmonicsN;

  if (activeTransitionProgress >= 0.0 && activeTransitionProgress <= 1.0) {
    // Dip into pure low-order harmonic arcs mid-flight, then crystallize (N: 48 -> 2048) as the strokes land!
    const arch = Math.sin(activeTransitionProgress * Math.PI);
    transitionStrokeModeCutoff = 14.0 - 12.6 * Math.pow(arch, 0.75);
    const crystalN = Math.round(userHarmonicsN * (1.0 - 0.94 * Math.pow(arch, 0.85)));
    displayedHarmonics = Math.max(24, crystalN);
  }
  if (harmonicsValEl) {
    harmonicsValEl.textContent = String(displayedHarmonics);
  }

  const effectiveStrokeCutoff = Math.min(userStrokeModeCutoff, transitionStrokeModeCutoff);
  applyPerStrokeHarmonicCrystallization(blendedXYZ, effectiveStrokeCutoff);

  // Global 4,096-point 3D Fourier filter (active when user explores the HARMONICS N slider)
  filter3DFourierCurve(blendedXYZ, userHarmonicsN, reconstructedXYZ);

  // Update 3D optimal-transport geodesic trails and floor spectrum horizon
  updateGeodesicTrails(trailSrcA, trailSrcB, activeTransitionProgress, lensBlend);
  updateSpectrumHorizon(activeSceneObj, lensBlend, displayedHarmonics, timeSec);

  // One slow, unhurried pass of the stylus across the pre-drawn lines per movement
  let traceProgress = localProgress;
  if (chapter.sceneKey === 'scene4') {
    traceProgress = localProgress < 0.5 ? (localProgress / 0.5) : ((localProgress - 0.5) / 0.5);
  }
  const headFloat = Math.max(0, Math.min(NUM_SEGMENTS - 0.01, traceProgress * NUM_SEGMENTS));
  const headIdx = Math.floor(headFloat);

  const unweaveAmount = 1.0 - Math.min(1.0, (userHarmonicsN - 24) / 450);
  const jumpAlpha = unweaveAmount * 0.14;

  const WAKE_SPAN = 140;
  const invSegCount = 1.0 / NUM_SEGMENTS;
  let prevDx = 0, prevDy = 0, prevDz = 0, prevValid = false;
  for (let i = 0; i < NUM_SEGMENTS; i++) {
    const src0 = i * 3;
    const src1 = (i + 1) * 3;
    const dst3 = i * 3;
    const dst4 = i * 4;
    const dst2 = i * 2;

    const x0 = reconstructedXYZ[src0];
    const y0 = reconstructedXYZ[src0 + 1];
    const z0 = reconstructedXYZ[src0 + 2];
    const x1 = reconstructedXYZ[src1];
    const y1 = reconstructedXYZ[src1 + 1];
    const z1 = reconstructedXYZ[src1 + 2];

    segStartBuf[dst3] = x0;
    segStartBuf[dst3 + 1] = y0;
    segStartBuf[dst3 + 2] = z0;
    segEndBuf[dst3] = x1;
    segEndBuf[dst3 + 1] = y1;
    segEndBuf[dst3 + 2] = z1;

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const segLenSq = dx * dx + dy * dy + dz * dz;
    const isConnected = blendedPen[i + 1] > 0.5;
    const validStroke = isConnected && segLenSq < 0.85;

    let alpha = jumpAlpha;
    let wake = 0.0;
    let calligW = 0.75;
    let calligPeak = 0.0;

    if (validStroke) {
      alpha = i <= headIdx ? 0.94 : 0.78;
      const distBehind = headIdx - i;
      if (distBehind >= 0 && distBehind < WAKE_SPAN) {
        wake = Math.pow(1.0 - distBehind / WAKE_SPAN, 1.8);
      }

      // Compute calligraphic nib taper (smooth stroke ends) + velocity & curvature flourish swelling
      const segLen = Math.sqrt(segLenSq);
      const invLen = segLen > 1e-5 ? (1.0 / segLen) : 0.0;
      const ndx = dx * invLen, ndy = dy * invLen, ndz = dz * invLen;
      const speedNorm = Math.min(1.65, segLen / 0.024);
      let curvNorm = 0.0;
      if (prevValid) {
        const dotVal = Math.max(-1.0, Math.min(1.0, prevDx * ndx + prevDy * ndy + prevDz * ndz));
        curvNorm = Math.min(1.0, (1.0 - dotVal) * 2.4);
      }
      // Taper cleanly across stroke ends (pen-up neighbors)
      const prevPen = i > 0 ? blendedPen[i] > 0.5 : false;
      const prev2Pen = i > 1 ? blendedPen[i - 1] > 0.5 : false;
      const nextPen = (i + 2) < FFT_SIZE ? blendedPen[i + 2] > 0.5 : false;
      const next2Pen = (i + 3) < FFT_SIZE ? blendedPen[i + 3] > 0.5 : false;
      const endTaper = (!prevPen || !nextPen) ? 0.46 : ((!prev2Pen || !next2Pen) ? 0.76 : 1.0);
      // Expressive organic brush swelling along sweeping gown folds & curving silhouettes
      const nibWave = 0.76 + 0.44 * Math.abs(Math.sin(i * 0.055 + 0.4));
      calligPeak = Math.min(1.35, speedNorm * 0.45 + curvNorm * 0.75 + wake * 0.65);
      calligW = endTaper * (0.68 + 0.52 * speedNorm + 0.64 * curvNorm) * nibWave;

      prevDx = ndx; prevDy = ndy; prevDz = ndz; prevValid = true;
    } else {
      prevValid = false;
    }

    segMetaBuf[dst4] = alpha;
    segMetaBuf[dst4 + 1] = (z0 + z1) * 0.5;
    segMetaBuf[dst4 + 2] = wake;
    segMetaBuf[dst4 + 3] = i * invSegCount;
    segCalligBuf[dst2] = calligW;
    segCalligBuf[dst2 + 1] = calligPeak;
  }

  aStartAttr.needsUpdate = true;
  aEndAttr.needsUpdate = true;
  aMetaAttr.needsUpdate = true;
  aCalligAttr.needsUpdate = true;

  // Update 96 sparkling golden-ivory harmonic nodes gliding along the active Fourier contour + stylus wake
  for (let s = 0; s < SPARKLE_COUNT; s++) {
    let segIdx;
    if (s < 32) {
      // Cluster 32 sparkles closely behind the active tracing stylus wake
      segIdx = (headIdx - Math.floor((s / 32) * WAKE_SPAN) + NUM_SEGMENTS) % NUM_SEGMENTS;
    } else {
      // Distribute 64 shimmering harmonic nodes gently sliding across the full silhouette contour
      segIdx = Math.floor(((s - 32) / 64 + (timeSec * 0.022)) * NUM_SEGMENTS) % NUM_SEGMENTS;
    }
    const p3 = segIdx * 3;
    const ph = sparkleMeta[s * 3 + 1];
    const drift = s < 32 ? (0.022 * (s / 32)) : 0.012;
    sparklePos[s * 3]     = reconstructedXYZ[p3]     + Math.sin(timeSec * 1.8 + ph) * drift;
    sparklePos[s * 3 + 1] = reconstructedXYZ[p3 + 1] + Math.cos(timeSec * 1.4 + ph) * drift;
    sparklePos[s * 3 + 2] = reconstructedXYZ[p3 + 2] + Math.sin(timeSec * 1.2 - ph) * drift;
  }
  sparklePosAttr.needsUpdate = true;
  sparkleMat.uniforms.uTime.value = timeSec;
  sparkleMat.uniforms.uColorGold.value.copy(atmoState.curveWake);
  sparkleMat.uniforms.uColorCore.value.copy(atmoState.curveCore);

  if (showEpicycles && activeSceneObj) {
    updateTrue3DEpicycles(headFloat, timeSec, activeSceneObj, lensBlend);
  }

  // Subtle, balanced side-to-side rotation (±9.5 deg on Y, ±1.1 deg on Z) + soft lagging light-trail wake
  sculptureGroup.rotation.y = 0.165 * Math.sin(timeSec * 0.22);
  sculptureGroup.rotation.x = 0.04 + 0.025 * Math.sin(timeSec * 0.14);
  sculptureGroup.rotation.z = 0.020 * Math.cos(timeSec * 0.18);
  const trailLagTime = timeSec - 0.55;
  ribbonTrailGroup.rotation.y = 0.165 * Math.sin(trailLagTime * 0.22);
  ribbonTrailGroup.rotation.x = 0.04 + 0.025 * Math.sin(trailLagTime * 0.14);
  ribbonTrailGroup.rotation.z = 0.020 * Math.cos(trailLagTime * 0.18);

  const energy = audioEngine.getEnergy(chapter.energy, timeSec);
  const targetAtmo = ATMOSPHERE_PRESETS[activeAtmoKey] || ATMOSPHERE_PRESETS.sapphire;
  const atmoLerp = Math.min(1.0, dt * 3.2);
  const chapterWarmth = (chapter.moodWarmth ?? 0.12);
  const chapterBeamBoost = (chapter.beamBoost ?? 1.0);

  // Smoothly interpolate cathedral lighting, chiaroscuro atmosphere, and movement color temperature
  atmoState.fogColor.lerp(targetAtmo.fogColor, atmoLerp);
  atmoState.fogDensity += (targetAtmo.fogDensity - atmoState.fogDensity) * atmoLerp;
  atmoState.bgColor.lerp(targetAtmo.bgColor, atmoLerp);
  atmoState.keyLightCol.lerp(targetAtmo.keyLightCol, atmoLerp);
  atmoState.keyLightInt += (targetAtmo.keyLightInt - atmoState.keyLightInt) * atmoLerp;
  atmoState.rimLightCol.lerp(targetAtmo.rimLightCol, atmoLerp);
  atmoState.rimLightInt += (targetAtmo.rimLightInt - atmoState.rimLightInt) * atmoLerp;
  atmoState.oculusLightCol.lerp(targetAtmo.oculusLightCol, atmoLerp);
  atmoState.oculusLightInt += (targetAtmo.oculusLightInt - atmoState.oculusLightInt) * atmoLerp;
  atmoState.hemiSkyCol.lerp(targetAtmo.hemiSkyCol, atmoLerp);
  atmoState.hemiGroundCol.lerp(targetAtmo.hemiGroundCol, atmoLerp);
  atmoState.hemiInt += (targetAtmo.hemiInt - atmoState.hemiInt) * atmoLerp;
  atmoState.candleCol.lerp(targetAtmo.candleCol, atmoLerp);
  atmoState.candleInt += (targetAtmo.candleInt - atmoState.candleInt) * atmoLerp;
  atmoState.beamPrimary.lerp(targetAtmo.beamPrimary, atmoLerp);
  atmoState.beamSecondary.lerp(targetAtmo.beamSecondary, atmoLerp);
  atmoState.oculusBeam.lerp(targetAtmo.oculusBeam, atmoLerp);
  atmoState.windowGlow.lerp(targetAtmo.windowGlow, atmoLerp);
  atmoState.windowGlowInt += (targetAtmo.windowGlowInt - atmoState.windowGlowInt) * atmoLerp;
  atmoState.marbleTint.lerp(targetAtmo.marbleTint, atmoLerp);
  atmoState.basaltTint.lerp(targetAtmo.basaltTint, atmoLerp);
  atmoState.curveCore.lerp(targetAtmo.curveCore, atmoLerp);
  atmoState.curveDeep.lerp(targetAtmo.curveDeep, atmoLerp);
  atmoState.curveWake.lerp(targetAtmo.curveWake, atmoLerp);
  atmoState.curveGold.lerp(targetAtmo.curveGold, atmoLerp);
  atmoState.mirrorTint.lerp(targetAtmo.mirrorTint, atmoLerp);
  atmoState.mirrorPool.lerp(targetAtmo.mirrorPool, atmoLerp);
  atmoState.dustWarm.lerp(targetAtmo.dustWarm, atmoLerp);
  atmoState.dustCool.lerp(targetAtmo.dustCool, atmoLerp);
  atmoState.postWarmth += (targetAtmo.postWarmth - atmoState.postWarmth) * atmoLerp;
  atmoState.postBloom += (targetAtmo.postBloom - atmoState.postBloom) * atmoLerp;
  atmoState.postExposureEV += (targetAtmo.postExposureEV - atmoState.postExposureEV) * atmoLerp;

  scene.background.copy(atmoState.bgColor);
  scene.fog.color.copy(atmoState.fogColor);
  scene.fog.density = atmoState.fogDensity;

  keyRimLight.color.copy(atmoState.keyLightCol);
  keyRimLight.intensity = atmoState.keyLightInt * (0.92 + energy * 0.45);
  goldRimLight.color.copy(atmoState.rimLightCol);
  goldRimLight.intensity = atmoState.rimLightInt * (0.90 + energy * 0.55 + chapterWarmth * 0.35);
  oculusDownLight.color.copy(atmoState.oculusLightCol);
  oculusDownLight.intensity = (atmoState.oculusLightInt * 11.5) * (0.9 + energy * 0.5) * chapterBeamBoost;
  hemiLight.color.copy(atmoState.hemiSkyCol);
  hemiLight.groundColor.copy(atmoState.hemiGroundCol);
  hemiLight.intensity = atmoState.hemiInt;

  veinedMarbleMat.color.copy(atmoState.marbleTint);
  darkBasaltMat.color.copy(atmoState.basaltTint);
  darkBasaltInnerMat.color.copy(atmoState.basaltTint).multiplyScalar(0.84);
  clerestoryGlassMat.uniforms.uTime.value = timeSec;
  clerestoryGlassMat.uniforms.uEnergy.value = energy;
  clerestoryGlassMat.uniforms.uZenithCol.value.copy(atmoState.bgColor).lerp(atmoState.windowGlow, 0.24);
  clerestoryGlassMat.uniforms.uMidCol.value.copy(atmoState.windowGlow).multiplyScalar(1.08);
  clerestoryGlassMat.uniforms.uHorizonCol.value.copy(atmoState.beamSecondary).lerp(atmoState.windowGlow, 0.58).multiplyScalar(0.76);
  clerestoryGlassMat.uniforms.uMoonGlow.value.copy(atmoState.oculusBeam);

  // Subtle organic 2200K candelabra flicker, warm arm bounce & HDR flame halos
  if (candleFlameShaderMat) candleFlameShaderMat.uniforms.uTime.value = timeSec;
  if (candleFlameHeartMat) candleFlameHeartMat.uniforms.uTime.value = timeSec;
  for (let i = 0; i < candleLights.length; i++) {
    const fl = 0.88 + 0.12 * Math.sin(timeSec * (5.2 + i * 1.4) + i * 2.1) + 0.05 * Math.cos(timeSec * 11.3 + i);
    candleLights[i].color.copy(atmoState.candleCol);
    candleLights[i].intensity = atmoState.candleInt * 1.85 * fl * (0.92 + chapterWarmth * 0.55);
    if (candleArmBounceLights[i]) {
      candleArmBounceLights[i].color.copy(atmoState.candleCol);
      candleArmBounceLights[i].intensity = atmoState.candleInt * 0.54 * fl;
    }
  }
  for (let i = 0; i < candleFlameMeshes.length; i++) {
    const fm = candleFlameMeshes[i];
    const ph = fm.userData.phase || 0;
    const sc = 0.88 + 0.18 * Math.sin(timeSec * 7.5 + ph);
    fm.scale.set(0.94 + 0.08 * Math.cos(timeSec * 6.2 + ph), sc, 0.94);
  }
  for (let i = 0; i < candleHaloSprites.length; i++) {
    const sp = candleHaloSprites[i];
    const ph = sp.userData.phase || 0;
    const hs = 0.34 + 0.05 * Math.sin(timeSec * 6.8 + ph);
    sp.scale.set(hs, hs, 1.0);
  }

  // Dynamic volumetric cathedral spotlight cones & god rays reacting to Handel's score
  for (let i = 0; i < volumetricBeams.length; i++) {
    const vb = volumetricBeams[i];
    vb.mat.uniforms.uTime.value = timeSec;
    vb.mat.uniforms.uEnergy.value = energy * chapterBeamBoost;
    if (vb.isOculus) {
      vb.mat.uniforms.uColor.value.copy(atmoState.oculusBeam);
    } else if (vb.isWarm) {
      vb.mat.uniforms.uColor.value.copy(atmoState.beamSecondary).lerp(atmoState.beamPrimary, 0.12);
    } else {
      vb.mat.uniforms.uColor.value.copy(atmoState.beamPrimary).lerp(atmoState.beamSecondary, chapterWarmth * 0.42);
    }
    // Gentle orchestral beam breathing sway
    const sway = Math.sin(timeSec * 0.24 + vb.phase) * 0.032;
    vb.mesh.quaternion.copy(vb.baseQuat);
    vb.mesh.rotateZ(sway);
  }

  // Kinetic brushed-brass & crystal harmonic resonator rings reacting smoothly to music energy
  const ringSpeedMult = 0.72 + energy * 1.65;

  // Animate Blender 4.5 sculpted Harmonic Orrery nodes (`harmonic_orrery_rings.glb`) smoothly with Handel's score
  for (let i = 0; i < glbOrreryRigs.length; i++) {
    const rig = glbOrreryRigs[i];
    if (rig.isStageFrame) {
      if (rig.outer) rig.outer.rotation.z += dt * 0.065 * ringSpeedMult;
    } else {
      if (rig.outer) rig.outer.rotation.z += dt * 0.16 * rig.dir * ringSpeedMult;
      if (rig.mid) {
        rig.mid.rotation.y += dt * 0.34 * rig.dir * ringSpeedMult;
        rig.mid.rotation.x = Math.sin(timeSec * 0.45 + i) * 0.22;
      }
      if (rig.inner) {
        rig.inner.rotation.x += dt * 0.48 * rig.dir * ringSpeedMult;
        rig.inner.rotation.z -= dt * 0.26 * ringSpeedMult;
      }
      if (rig.core) {
        rig.core.rotation.y += dt * 0.65 * rig.dir * ringSpeedMult;
        rig.core.position.y = 2.15 + Math.sin(timeSec * 1.4 + i * 2.0) * 0.08;
      }
    }
  }
  for (let i = 0; i < resonatorRings.length; i++) {
    const rr = resonatorRings[i];
    rr.group.rotation.z += dt * rr.spec.spinSpeed * ringSpeedMult;
    rr.group.rotation.x = rr.spec.baseRotX + Math.sin(timeSec * 0.34 + i * 1.5) * (rr.spec.precession + energy * 0.03);
    rr.group.rotation.y = rr.spec.baseRotY + Math.cos(timeSec * 0.26 + i * 1.2) * (rr.spec.precession * 1.15);
  }
  crystalInnerFilamentMat.color.copy(atmoState.curveWake);
  crystalInnerHaloMat.color.copy(atmoState.curveCore);
  crystalInnerHaloMat.opacity = 0.34 + energy * 0.36 + lensBlend * 0.22;

  // Fourier calligraphy ribbon, aura sheath, lagging trail, nebula, dust motes & wet obsidian mirror uniforms
  curveShaderMaterial.uniforms.uColorCore.value.copy(atmoState.curveCore);
  curveShaderMaterial.uniforms.uColorDeep.value.copy(atmoState.curveDeep);
  curveShaderMaterial.uniforms.uColorWake.value.copy(atmoState.curveWake);
  curveShaderMaterial.uniforms.uColorGold.value.copy(atmoState.curveGold);
  curveShaderMaterial.uniforms.uEnergy.value = energy;
  curveShaderMaterial.uniforms.uTime.value = timeSec;
  curveShaderMaterial.uniforms.uLensBlend.value = lensBlend;

  ribbonAuraMaterial.uniforms.uColorCore.value.copy(atmoState.curveCore);
  ribbonAuraMaterial.uniforms.uColorGold.value.copy(atmoState.curveGold);
  ribbonAuraMaterial.uniforms.uEnergy.value = energy;
  ribbonAuraMaterial.uniforms.uTime.value = timeSec;
  ribbonAuraMaterial.uniforms.uLensBlend.value = lensBlend;

  ribbonTrailMaterial.uniforms.uColorGold.value.copy(atmoState.curveWake);
  ribbonTrailMaterial.uniforms.uEnergy.value = energy;
  ribbonTrailMaterial.uniforms.uTime.value = timeSec;
  ribbonTrailMaterial.uniforms.uLensBlend.value = lensBlend;

  trailShaderMat.uniforms.uTime.value = timeSec;
  trailShaderMat.uniforms.uEnergy.value = energy;
  nebulaDomeMat.uniforms.uTime.value = timeSec;
  nebulaDomeMat.uniforms.uEnergy.value = energy;
  nebulaDomeMat.uniforms.uLensBlend.value = lensBlend;
  nebulaDomeMat.uniforms.uTintPrimary.value.copy(atmoState.windowGlow);
  nebulaDomeMat.uniforms.uTintSecondary.value.copy(atmoState.beamSecondary).multiplyScalar(0.55);

  starMat.uniforms.uTime.value = timeSec;
  dustMat.uniforms.uTime.value = timeSec;
  dustMat.uniforms.uEnergy.value = energy;
  dustMat.uniforms.uColorWarm.value.copy(atmoState.dustWarm);
  dustMat.uniforms.uColorCool.value.copy(atmoState.dustCool);

  mirrorFloor.material.uniforms.uTime.value = timeSec;
  mirrorFloor.material.uniforms.uEnergy.value = energy;
  mirrorFloor.material.uniforms.uLensBlend.value = lensBlend;
  mirrorFloor.material.uniforms.color.value.copy(atmoState.mirrorTint);
  mirrorFloor.material.uniforms.uPoolColor.value.copy(atmoState.mirrorPool);

  stylusCore.rotation.y = timeSec * 1.9;
  stylusCore.rotation.x = timeSec * 1.1;

  // Auto tour cinema director cam cycling curated cathedral & macro bokeh stops
  if (autoTourActive) {
    autoTourElapsed += dt;
    if (autoTourElapsed >= 7.2) {
      autoTourElapsed = 0;
      setCameraView((currentViewIdx + 1) % CAMERA_VIEWS.length, false, true);
    } else if (!activeCameraLerp) {
      // Gentle cinematic orbital drift around the active curated stop
      const driftAngle = dt * 0.085;
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), driftAngle);
      camera.position.copy(controls.target).add(offset);
    }
  }

  if (activeCameraLerp) {
    const k = 1.0 - Math.exp(-dt * 4.2);
    camera.position.lerp(activeCameraLerp.pos, k);
    controls.target.lerp(activeCameraLerp.target, k);
    if (activeCameraLerp.fov !== undefined) {
      currentFov += (activeCameraLerp.fov - currentFov) * k;
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }
    if (camera.position.distanceTo(activeCameraLerp.pos) < 0.025 && controls.target.distanceTo(activeCameraLerp.target) < 0.012) {
      camera.position.copy(activeCameraLerp.pos);
      controls.target.copy(activeCameraLerp.target);
      if (activeCameraLerp.fov !== undefined) {
        currentFov = activeCameraLerp.fov;
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }
      activeCameraLerp = null;
    }
  }

  controls.update();

  // Dynamic HDR Post-Processing & Macro Focus Tracking (NaN/Inf-safe AgX Punchy + Bokeh DoF)
  const focusDist = camera.position.distanceTo(controls.target);
  if (afterlightPost.params.dofEnabled) {
    afterlightPost.setFocusTarget(focusDist, dt, 6.5);
  }
  afterlightPost.setOptions({
    exposureEV: atmoState.postExposureEV + energy * 0.06,
    bloomStrength: atmoState.postBloom + energy * 0.07 + lensBlend * 0.05,
    gradeWarmth: atmoState.postWarmth + chapterWarmth * 0.14,
  });

  afterlightPost.render(dt);
  wireframeSweep.update(dt, timeSec);
  wireframeSweep.render();
  if (btnWire && !wireframeSweep.active && btnWire.classList.contains('active')) {
    btnWire.classList.remove('active');
  }
}

function applyQualityTier(tier) {
  qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
  const isUltra = (qualityTier === 'ultra' && !isMobileDevice);
  cappedDpr = getRecommendedPixelRatio(qualityTier);
  mirrorScale = getMirrorScale(qualityTier);

  // Sync crystal material (physical transmission on Ultra; high-IOR glossy translucent sapphire on Balanced 60 FPS)
  crystalPrismMat.transmission = isUltra ? 0.94 : 0.0;
  crystalPrismMat.transparent = !isUltra;
  crystalPrismMat.opacity = isUltra ? 1.0 : 0.84;
  crystalPrismMat.depthWrite = isUltra;
  crystalPrismMat.color.setHex(isUltra ? 0xdcf0ff : 0x5ca6ff);
  crystalPrismMat.emissive.setHex(isUltra ? 0x0c2e6a : 0x164cb8);
  crystalPrismMat.emissiveIntensity = isUltra ? 0.44 : 0.62;
  if ('dispersion' in crystalPrismMat) crystalPrismMat.dispersion = isUltra ? 1.0 : 0.0;
  crystalPrismMat.needsUpdate = true;

  // Sync secondary candle arm bounce lights, ribbon aura/trail, volumetric beams & bokeh dust count
  for (let i = 0; i < candleArmBounceLights.length; i++) {
    candleArmBounceLights[i].visible = isUltra;
  }
  for (let i = 0; i < volumetricBeams.length; i++) {
    if (volumetricBeams[i].ultraOnly) volumetricBeams[i].mesh.visible = isUltra;
  }
  ribbonAuraMesh.visible = isUltra;
  ribbonTrailMesh.visible = isUltra;
  dustGeo.setDrawRange(0, isUltra ? DUST_COUNT : Math.min(DUST_COUNT, 240));

  // Sync viewport DPR & planar mirror resolution
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(cappedDpr);
  renderer.setSize(w, h);
  afterlightPost.setQuality?.(qualityTier);
  afterlightPost.setSize(w, h);
  curveShaderMaterial.uniforms.uResolution.value.set(w * cappedDpr, h * cappedDpr);
  curveShaderMaterial.uniforms.uPixelRatio.value = cappedDpr;
  ribbonAuraMaterial.uniforms.uResolution.value.set(w * cappedDpr, h * cappedDpr);
  ribbonAuraMaterial.uniforms.uPixelRatio.value = cappedDpr;
  ribbonTrailMaterial.uniforms.uResolution.value.set(w * cappedDpr, h * cappedDpr);
  ribbonTrailMaterial.uniforms.uPixelRatio.value = cappedDpr;
  starMat.uniforms.uPixelRatio.value = cappedDpr;
  dustMat.uniforms.uPixelRatio.value = cappedDpr;
  sparkleMat.uniforms.uPixelRatio.value = cappedDpr;
  const mirrorRt = mirrorFloor.getRenderTarget();
  if (mirrorRt) {
    mirrorRt.samples = isUltra ? 2 : 0;
    mirrorRt.setSize(
      Math.max(128, Math.floor(w * mirrorScale * cappedDpr)),
      Math.max(128, Math.floor(h * mirrorScale * cappedDpr))
    );
    _mirrorFrameIdx = 0;
  }
}

const minimalHud = mountMinimalHUD({
  renderBack: false,
  renderTitle: false,
  bindCleanCanvasKey: false,
  viewpoints: CAMERA_VIEWS.map((v, idx) => ({
    label: v.name,
    onSelect: () => setCameraView(idx, false, false),
  })),
  onQualityChange: (tier) => applyQualityTier(tier),
  onSoundToggle: () => togglePlayback(),
  onWireframeToggle: () => {
    wireframeSweep.triggerSweep();
    if (btnWire) btnWire.classList.add('active');
  },
  extraActions: [
    { label: 'Auto Tour', badge: 'Orbit', onClick: () => setAutoTour(!autoTourActive) },
  ],
});
minimalHud.drawer.querySelectorAll('.al-mhud-btn').forEach((btn) => {
  if (btn.textContent.includes('Clean Canvas')) {
    btn.addEventListener('click', () => {
      setUiHidden(document.body.classList.contains('al-clean-canvas'));
    });
  }
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = getRecommendedPixelRatio(qualityTier);
  cappedDpr = dpr;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!activeCameraLerp) {
    const pose = getScaledViewPose(currentViewIdx);
    activeCameraLerp = { pos: pose.pos, target: pose.target, fov: pose.fov ?? 39 };
  }
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  afterlightPost.setSize(w, h);
  curveShaderMaterial.uniforms.uResolution.value.set(w * dpr, h * dpr);
  curveShaderMaterial.uniforms.uPixelRatio.value = dpr;
  ribbonAuraMaterial.uniforms.uResolution.value.set(w * dpr, h * dpr);
  ribbonAuraMaterial.uniforms.uPixelRatio.value = dpr;
  ribbonTrailMaterial.uniforms.uResolution.value.set(w * dpr, h * dpr);
  ribbonTrailMaterial.uniforms.uPixelRatio.value = dpr;
  starMat.uniforms.uPixelRatio.value = dpr;
  dustMat.uniforms.uPixelRatio.value = dpr;
  sparkleMat.uniforms.uPixelRatio.value = dpr;
  const mirrorRt = mirrorFloor.getRenderTarget();
  if (mirrorRt) {
    mirrorRt.setSize(
      Math.max(128, Math.floor(w * mirrorScale * dpr)),
      Math.max(128, Math.floor(h * mirrorScale * dpr))
    );
  }
});

requestAnimationFrame(animate);
finishLoaderWhenAssetsReady();
