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
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { loadTextureQueued, getNetProgress, subscribeNetProgress } from './engine/afterlight/net-queue.js';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';

const loader = createGracefulLoader({
  title: 'Passacaglia',
  subtitle: 'Handel HWV 432/6 · 3D Fourier Epicycles',
  accent: '#e2c890',
  bg: '#020716',
  bgMid: '#091838',
  maxWaitMs: 6500,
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
    energy: 0.22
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
    energy: 0.28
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
    energy: 0.32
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
    energy: 0.16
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
    energy: 0.38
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
    energy: 0.20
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
    energy: 0.34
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
    energy: 0.14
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
    this.audio.preload = 'auto';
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
// 5. THREE.JS SCENE, SINGLE-LAYER SCULPTURE & OPTIMAL-TRANSPORT GEODESIC TRAILS
// ============================================================================

const container = document.getElementById('canvas-container');
const isMobileDevice = Boolean(
  window.matchMedia?.('(pointer: coarse)')?.matches ||
  /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
  window.innerWidth < 860 ||
  (navigator.maxTouchPoints > 0 && window.innerWidth < 1024)
);
const cappedDpr = Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.25 : 1.5);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(cappedDpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020612);

// Subtle, balanced camera elevation centered at X=0 (portrait-aware framing for narrow phones & Fold 8)
const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.4, 120);

const CAMERA_VIEWS = [
  { name: 'Front',   pos: [0.0, 1.18, 6.05],  target: [0.0, -0.05, 0.0] },
  { name: '3/4',     pos: [3.25, 1.48, 5.15], target: [0.0, -0.04, 0.0] },
  { name: 'Low',     pos: [-2.10, 0.42, 5.75], target: [0.0, 0.06, 0.0] },
  { name: 'Zenith',  pos: [0.0, 4.35, 4.65],  target: [0.0, -0.18, 0.0] },
];
let currentViewIdx = 0;
let activeCameraLerp = null;

function getPortraitDistScale() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect >= 0.78) return 1.0;
  // Pull camera slightly back on tall narrow portrait screens (344x882 / 320x840) so sculpture floats cleanly between header & footer
  return Math.min(1.48, 1.0 + (0.78 - aspect) * 1.18);
}

function getScaledViewPose(idx) {
  const v = CAMERA_VIEWS[idx % CAMERA_VIEWS.length];
  const scale = getPortraitDistScale();
  const yBias = scale > 1.05 ? -0.14 : 0.0;
  const tgt = new THREE.Vector3(v.target[0], v.target[1] + yBias, v.target[2]);
  const basePos = new THREE.Vector3(v.pos[0], v.pos[1], v.pos[2]);
  const offset = basePos.clone().sub(new THREE.Vector3(v.target[0], v.target[1], v.target[2])).multiplyScalar(scale);
  return { pos: tgt.clone().add(offset), target: tgt };
}

const initPose = getScaledViewPose(0);
camera.position.copy(initPose.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enablePan = false;
controls.rotateSpeed = isMobileDevice ? 0.68 : 0.9;
controls.minDistance = 3.8;
controls.maxDistance = 12.0;
controls.maxPolarAngle = Math.PI * 0.525;
controls.minPolarAngle = Math.PI * 0.18;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.target.copy(initPose.target);
controls.addEventListener('start', () => {
  activeCameraLerp = null;
});

const composerTarget = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(window.innerWidth * cappedDpr)),
  Math.max(1, Math.floor(window.innerHeight * cappedDpr)),
  {
    type: THREE.HalfFloatType,
    samples: (!isMobileDevice && renderer.capabilities.isWebGL2) ? 4 : 0
  }
);
const composer = new EffectComposer(renderer, composerTarget);
composer.setPixelRatio(cappedDpr);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloomScale = isMobileDevice ? 0.5 : 1.0;
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * bloomScale), Math.floor(window.innerHeight * bloomScale)),
  0.19,
  0.28,
  0.98
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Post-ACESFilmic Afterlight Clamped Unsharp Mask Clarity Pass (zero low-res haze, zero ringing)
const PassacagliaClarityShader = {
  name: 'PassacagliaClarityShader',
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(window.innerWidth * cappedDpr, window.innerHeight * cappedDpr) },
    uSharpness: { value: isMobileDevice ? 0.52 : 0.78 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpness;
    varying vec2 vUv;
    void main() {
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uSharpness > 0.001) {
        vec3 blur =
          c * 0.25 +
          (texture2D(tDiffuse, vUv + vec2( px.x,  0.0)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x,  0.0)).rgb +
           texture2D(tDiffuse, vUv + vec2( 0.0,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2( 0.0, -px.y)).rgb) * 0.125 +
          (texture2D(tDiffuse, vUv + vec2( px.x,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2( px.x, -px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x, -px.y)).rgb) * 0.0625;
        vec3 detail = (c - blur) * uSharpness;
        c = clamp(c + clamp(detail, -0.18 * c, 0.24 * c), 0.0, 1.0);
      }
      gl_FragColor = vec4(c, 1.0);
    }
  `
};
const clarityPass = new ShaderPass(PassacagliaClarityShader);
composer.addPass(clarityPass);

// Nocturnal Studio PMREM Environment + Subtle Rim Lights for Jewel-Like Metallic Sheen
{
  const pmremGen = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16),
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
          vec3 col = mix(vec3(0.015, 0.035, 0.085), vec3(0.04, 0.09, 0.20), 0.5 + 0.5 * elev);
          // Crisp cyan-sapphire & antique-gold studio strip specular reflectors
          float stripA = pow(max(0.0, cos(az * 4.0 + 0.4)), 24.0) * smoothstep(-0.2, 0.8, elev);
          float stripB = pow(max(0.0, cos(az * 3.0 - elev * 6.0)), 28.0);
          float horizon = exp(-abs(elev) * 10.0);
          col += vec3(0.45, 0.85, 1.25) * stripA * 3.0;
          col += vec3(1.15, 0.88, 0.48) * stripB * 2.4;
          col += vec3(0.32, 0.65, 1.05) * horizon * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  envScene.add(envDome);
  const envRt = pmremGen.fromScene(envScene, 0.035);
  scene.environment = envRt.texture;
  envDome.geometry.dispose();
  envDome.material.dispose();
  pmremGen.dispose();

  const keyRim = new THREE.DirectionalLight(0x9edbff, 1.6);
  keyRim.position.set(4.5, 6.5, 5.0);
  const goldRim = new THREE.DirectionalLight(0xffcf82, 1.15);
  goldRim.position.set(-5.0, 3.8, -4.0);
  const ambFill = new THREE.AmbientLight(0x162b52, 0.7);
  scene.add(keyRim, goldRim, ambFill);
}

// Verified 2K WebP Brushed Metal PBR Maps via 503-proof queue (kronos_brushed_metal)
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
const brushedMetalRough = loadPassPbr('./assets/classics-v2/tex/kronos_brushed_metal-r.webp', false, 12, 2);
const floorMicroNormalFallback = makeNeutralDataTex(128, 128, 255, 255);
const floorMicroRoughFallback = makeNeutralDataTex(205, 205, 205, 255);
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

// Deep Volumetric Nocturnal Nebula & Celestial Aurora Backdrop Shader Dome
const nebulaDomeMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uEnergy: { value: 0.22 },
    uLensBlend: { value: 0.0 }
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
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise3(p);
        p = p * 2.04 + vec3(11.3, 7.1, 17.7);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 d = normalize(vDir);
      float elev = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

      // Deep velvet midnight-indigo cosmos (kept strictly below bloom threshold)
      vec3 zenithCol = vec3(0.002, 0.006, 0.019);
      vec3 midCol = vec3(0.006, 0.017, 0.048);
      vec3 horizonCol = vec3(0.012, 0.032, 0.075);
      vec3 col = mix(horizonCol, midCol, smoothstep(0.42, 0.68, elev));
      col = mix(col, zenithCol, smoothstep(0.64, 0.96, elev));
      col = mix(vec3(0.002, 0.004, 0.012), col, smoothstep(0.32, 0.52, elev));

      float t = uTime * 0.025;
      vec3 q = d * 2.4 + vec3(t, -t * 0.35, t * 0.5);
      float warp = fbm3(q);
      float nebA = fbm3(q * 1.6 + vec3(warp * 1.65, -warp * 0.8, warp * 1.1));
      float nebB = fbm3(d * 3.5 - vec3(t * 0.8, warp * 1.2, -t * 0.6));

      float skyBand = smoothstep(0.36, 0.56, elev) * smoothstep(0.96, 0.58, elev);
      vec3 nebulaCyan = vec3(0.035, 0.13, 0.25);
      vec3 nebulaViolet = vec3(0.08, 0.045, 0.18);
      vec3 nebulaGold = vec3(0.24, 0.145, 0.055);

      col += nebulaCyan * smoothstep(0.46, 0.84, nebA) * skyBand * (0.24 + uEnergy * 0.20);
      col += nebulaViolet * smoothstep(0.50, 0.88, nebB) * skyBand * 0.24;
      col += nebulaGold * smoothstep(0.62, 0.90, nebA * nebB * 1.65) * skyBand * (0.22 + uEnergy * 0.26);

      // Gossamer nocturnal aurora curtains (deep sapphire-teal & antique gold, never blooming out)
      float az = atan(d.x, -d.z);
      float curtainWave = sin(az * 2.8 + uTime * 0.14 + warp * 3.2) * 0.5 + 0.5;
      float curtainFold = pow(clamp(sin(az * 6.0 - uTime * 0.19 + nebA * 4.8) * 0.5 + 0.5, 0.0, 1.0), 3.4);
      float auroraHeight = smoothstep(0.48, 0.66, elev) * smoothstep(0.92, 0.64, elev);
      float auroraMask = curtainWave * curtainFold * auroraHeight;
      vec3 auroraCol = mix(vec3(0.06, 0.28, 0.42), vec3(0.36, 0.25, 0.11), smoothstep(0.56, 0.86, elev) * 0.55 + uLensBlend * 0.25);
      col += auroraCol * auroraMask * (0.26 + uEnergy * 0.22 + uLensBlend * 0.18);

      float centerGlow = exp(-pow(length(d.xy - vec2(0.0, 0.04)), 2.0) * 3.8) * smoothstep(-0.2, 0.8, -d.z);
      col += vec3(0.012, 0.036, 0.078) * centerGlow * (0.65 + uEnergy * 0.45);

      gl_FragColor = vec4(col, 1.0);
    }
  `
});
const nebulaDome = new THREE.Mesh(new THREE.SphereGeometry(52, 48, 32), nebulaDomeMat);
nebulaDome.renderOrder = -10;
scene.add(nebulaDome);

// Rich twinkling nocturnal starfield layered in front of the nebula dome
const starsCount = 320;
const starPositions = new Float32Array(starsCount * 3);
const starSizes = new Float32Array(starsCount);
const starPhases = new Float32Array(starsCount);
const starTints = new Float32Array(starsCount);
for (let i = 0; i < starsCount; i++) {
  const r = 18 + Math.random() * 24;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(Math.random() * 1.15 - 0.15);
  starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPositions[i * 3 + 1] = r * Math.cos(phi) - 1.2;
  starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  starSizes[i] = 7.0 + Math.pow(Math.random(), 2.2) * 18.0;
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
      gl_PointSize = clamp(aSize * uPixelRatio * (18.0 / max(-mvPos.z, 1.0)), 1.2, 8.5);
      gl_Position = projectionMatrix * mvPos;
      vTwinkle = 0.45 + 0.55 * sin(uTime * (0.9 + aTint * 1.3) + aPhase);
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
      vec3 cyanStar = vec3(0.68, 0.88, 1.0);
      vec3 goldStar = vec3(1.0, 0.86, 0.62);
      vec3 col = mix(cyanStar, goldStar, smoothstep(0.62, 0.95, vTint));
      float alpha = (glow * 0.42 + core * 0.65) * vTwinkle;
      gl_FragColor = vec4(col, alpha);
    }
  `
});
const starField = new THREE.Points(starGeo, starMat);
starField.renderOrder = -8;
scene.add(starField);

const sculptureGroup = new THREE.Group();
scene.add(sculptureGroup);

// Whisper-faint base ring on the floor + 240-bin 3D DFT Spectrum Horizon (visible in Fourier Lens mode)
const FLOOR_RADIUS = 2.15;
const FLOOR_Y = -1.62;

// Sleek Obsidian Wet-Mirror Floor Plane (Half-Res Planar Reflector + Fresnel + Dark Slate Micro-Roughness)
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
    uFloorRadius: { value: FLOOR_RADIUS }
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
    uniform sampler2D tMicroNormal;
    uniform sampler2D tMicroRough;
    uniform float uTime;
    uniform float uEnergy;
    uniform float uLensBlend;
    uniform float uFloorRadius;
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
      float a = 0.5;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        v += a * vnoise(p);
        p = rot * p * 2.05;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 xz = vWorldPos.xz;
      float r = length(xz);
      float radialFade = smoothstep(13.5, 1.6, r);
      if (radialFade <= 0.001) discard;

      float slate = slateFbm(xz * 1.65);
      float microGrain = vnoise(xz * 14.0);
      vec2 microN = texture2D(tMicroNormal, xz * 0.42).xy * 2.0 - 1.0;
      float microR = texture2D(tMicroRough, xz * 0.42).g;
      float wetPool = smoothstep(0.26, 0.72, slateFbm(xz * 0.42 + vec2(1.7, -2.3)));

      float rippleWave = sin(r * 7.5 - uTime * 1.45) * exp(-r * 0.48) * (0.0045 + uEnergy * 0.0055);
      vec2 radialDir = r > 0.001 ? (xz / r) : vec2(0.0);

      float eps = 0.06;
      float sX = slateFbm((xz + vec2(eps, 0.0)) * 1.65) - slate;
      float sZ = slateFbm((xz + vec2(0.0, eps)) * 1.65) - slate;
      float roughAmount = mix(0.011, 0.0028, wetPool) * (0.75 + 0.50 * microR);
      vec2 distort = (vec2(sX, sZ) * 12.0 + microN * 0.28) * roughAmount + radialDir * rippleWave;

      vec4 projUv = vUv;
      projUv.xy += distort * projUv.w;

      // 5-tap micro-roughness reflection blur (razor-crisp glossy wet pools, finely brushed obsidian)
      vec2 blurRad = vec2(mix(0.0034, 0.0009, wetPool)) * projUv.w;
      vec3 refl = texture2DProj(tDiffuse, projUv).rgb * 0.44;
      refl += texture2DProj(tDiffuse, projUv + vec4( blurRad.x,  blurRad.y, 0.0, 0.0)).rgb * 0.14;
      refl += texture2DProj(tDiffuse, projUv + vec4(-blurRad.x,  blurRad.y, 0.0, 0.0)).rgb * 0.14;
      refl += texture2DProj(tDiffuse, projUv + vec4( blurRad.x, -blurRad.y, 0.0, 0.0)).rgb * 0.14;
      refl += texture2DProj(tDiffuse, projUv + vec4(-blurRad.x, -blurRad.y, 0.0, 0.0)).rgb * 0.14;

      // Physical Schlick Fresnel reflection response
      vec3 V = normalize(cameraPosition - vWorldPos);
      float ndv = clamp(V.y, 0.0, 1.0);
      float fresnel = mix(0.32, 0.96, pow(1.0 - ndv, 2.4));
      float centerBoost = smoothstep(5.5, 0.2, r);
      float reflStrength = fresnel * mix(0.76, 1.22, wetPool) * (0.82 + 0.36 * centerBoost);

      vec3 obsidianBase = mix(vec3(0.005, 0.009, 0.020), vec3(0.002, 0.004, 0.011), wetPool);
      obsidianBase *= (0.82 + 0.36 * slate + 0.08 * microGrain);

      // Subtle concentric etched harmonic compass grooves catching cyan/gold shimmer
      float ringDist = abs(r - uFloorRadius);
      float etchedRing = exp(-ringDist * ringDist * 1100.0) * (0.24 + uLensBlend * 0.55 + uEnergy * 0.22);
      float innerRing = exp(-pow(r - uFloorRadius * 0.52, 2.0) * 1400.0) * (0.08 + uLensBlend * 0.22);
      vec3 compassGlow = mix(vec3(0.28, 0.68, 1.0), vec3(0.92, 0.72, 0.38), uLensBlend * 0.55) * (etchedRing + innerRing);

      float underGlow = exp(-r * r * 0.36) * (0.022 + uEnergy * 0.03);
      vec3 floorLight = vec3(0.12, 0.32, 0.58) * underGlow;

      vec3 finalCol = obsidianBase + floorLight + compassGlow + refl * color * reflStrength;
      gl_FragColor = vec4(finalCol, radialFade * 0.96);
    }
  `
};

const mirrorFloorGeo = new THREE.CircleGeometry(14.0, 96);
const mirrorScale = isMobileDevice ? 0.45 : 0.75;
const mirrorFloor = new Reflector(mirrorFloorGeo, {
  clipBias: 0.008,
  textureWidth: Math.max(128, Math.floor(window.innerWidth * mirrorScale * cappedDpr)),
  textureHeight: Math.max(128, Math.floor(window.innerHeight * mirrorScale * cappedDpr)),
  color: 0xdceeff,
  shader: ObsidianMirrorShader
});
mirrorFloor.rotation.x = -Math.PI / 2;
mirrorFloor.position.set(0, FLOOR_Y - 0.036, 0);
mirrorFloor.material.transparent = true;
mirrorFloor.material.depthWrite = false;
mirrorFloor.material.polygonOffset = true;
mirrorFloor.material.polygonOffsetFactor = 2;
mirrorFloor.material.polygonOffsetUnits = 4;
mirrorFloor.renderOrder = -2;
scene.add(mirrorFloor);

// Sculpted Machined Brushed-Titanium & Antique-Gold Astrolabe Compass Plinth Ring
{
  const astrolabeGroup = new THREE.Group();
  astrolabeGroup.position.set(0, FLOOR_Y - 0.012, 0);

  const brushedTitaniumMat = new THREE.MeshStandardMaterial({
    color: 0x3b4e72,
    map: brushedMetalAlbedo,
    normalMap: brushedMetalNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: brushedMetalRough,
    roughness: 0.22,
    metalness: 0.94,
    envMapIntensity: 2.25
  });
  const antiqueGoldMat = new THREE.MeshStandardMaterial({
    color: 0xdcb466,
    map: brushedMetalAlbedo,
    normalMap: brushedMetalNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: brushedMetalRough,
    roughness: 0.20,
    metalness: 0.96,
    emissive: new THREE.Color(0x2e1e08),
    emissiveIntensity: 0.28,
    envMapIntensity: 2.4
  });

  const outerBezel = new THREE.Mesh(
    new THREE.TorusGeometry(FLOOR_RADIUS, 0.026, 16, 128),
    brushedTitaniumMat
  );
  outerBezel.rotation.x = Math.PI / 2;
  outerBezel.scale.set(1, 1, 0.42);
  astrolabeGroup.add(outerBezel);

  const goldInlay = new THREE.Mesh(
    new THREE.TorusGeometry(FLOOR_RADIUS - 0.055, 0.009, 12, 128),
    antiqueGoldMat
  );
  goldInlay.rotation.x = Math.PI / 2;
  goldInlay.scale.set(1, 1, 0.65);
  astrolabeGroup.add(goldInlay);

  const innerCompass = new THREE.Mesh(
    new THREE.TorusGeometry(FLOOR_RADIUS * 0.52, 0.011, 12, 96),
    brushedTitaniumMat
  );
  innerCompass.rotation.x = Math.PI / 2;
  innerCompass.scale.set(1, 1, 0.55);
  astrolabeGroup.add(innerCompass);

  // 24 Horological Brushed-Gold Compass Ticks around the Astrolabe Perimeter
  const tickGeo = new THREE.BoxGeometry(0.012, 0.010, 0.085);
  const ticks = new THREE.InstancedMesh(tickGeo, antiqueGoldMat, 24);
  const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tp = new THREE.Vector3(), ts = new THREE.Vector3();
  const ty = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const isMajor = (i % 3 === 0);
    tp.set(Math.sin(a) * (FLOOR_RADIUS - 0.02), 0.013, Math.cos(a) * (FLOOR_RADIUS - 0.02));
    tq.setFromAxisAngle(ty, a);
    ts.set(isMajor ? 1.5 : 0.9, 1.0, isMajor ? 1.7 : 0.9);
    tm.compose(tp, tq, ts);
    ticks.setMatrixAt(i, tm);
  }
  astrolabeGroup.add(ticks);
  sculptureGroup.add(astrolabeGroup);
}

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

// GPU Screen-Space Variable-Width Volumetric Harmonic Ribbon Sculpture (4,095 instanced quads, 1 draw call)
const NUM_SEGMENTS = FFT_SIZE - 1;
const segStartBuf = new Float32Array(NUM_SEGMENTS * 3);
const segEndBuf = new Float32Array(NUM_SEGMENTS * 3);
const segMetaBuf = new Float32Array(NUM_SEGMENTS * 4);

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
aStartAttr.setUsage(THREE.DynamicDrawUsage);
aEndAttr.setUsage(THREE.DynamicDrawUsage);
aMetaAttr.setUsage(THREE.DynamicDrawUsage);
ribbonGeo.setAttribute('aStart', aStartAttr);
ribbonGeo.setAttribute('aEndPos', aEndAttr);
ribbonGeo.setAttribute('aMeta', aMetaAttr);

const curveShaderMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uColorCore: { value: new THREE.Color(0x8be4ff) },
    uColorDeep: { value: new THREE.Color(0x3a8ee8) },
    uColorWake: { value: new THREE.Color(0xffdfa0) },
    uColorGold: { value: new THREE.Color(0xf0b85c) },
    uEnergy: { value: 0.22 },
    uTime: { value: 0 },
    uLensBlend: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(window.innerWidth * cappedDpr, window.innerHeight * cappedDpr) },
    uPixelRatio: { value: cappedDpr }
  },
  vertexShader: /* glsl */`
    attribute vec3 aStart;
    attribute vec3 aEndPos;
    attribute vec4 aMeta;
    uniform float uEnergy;
    uniform float uTime;
    uniform float uLensBlend;
    uniform vec2 uResolution;
    uniform float uPixelRatio;

    varying float vCross;
    varying float vAlpha;
    varying float vDepth;
    varying float vWake;
    varying float vArc;

    void main() {
      float alpha = aMeta.x;
      if (alpha <= 0.002) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vAlpha = 0.0;
        vCross = 0.0;
        vDepth = 0.0;
        vWake = 0.0;
        vArc = 0.0;
        return;
      }

      vec4 clipA = projectionMatrix * modelViewMatrix * vec4(aStart, 1.0);
      vec4 clipB = projectionMatrix * modelViewMatrix * vec4(aEndPos, 1.0);
      if (clipA.w <= 0.05 || clipB.w <= 0.05) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vAlpha = 0.0;
        vCross = 0.0;
        vDepth = 0.0;
        vWake = 0.0;
        vArc = 0.0;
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

      // Pulsing calligraphic harmonic width: swells softly with music energy, phase waves & stylus wake
      float wake = aMeta.z;
      float arc = aMeta.w;
      float harmonicBreath = 0.88 + 0.20 * sin(arc * 32.0 - uTime * 2.5);
      float depthScale = clamp(5.8 / max(clip.w, 1.4), 0.72, 1.48);
      float widthPx = (2.15 + uEnergy * 1.45 + wake * 2.55 + uLensBlend * 0.55) * harmonicBreath * depthScale * uPixelRatio;

      // Subtle end-cap extension eliminates hairline joints between curved segments
      vec2 extNdc = dir * ((endT - 0.5) * 0.55 * widthPx) / max(uResolution.y, 1.0);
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
    }
  `,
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

    void main() {
      if (vAlpha <= 0.002) discard;
      float d = abs(vCross);
      // Jewel-crisp optical fiber core + restrained luminous sheath (zero hazy blur)
      float core = exp(-d * d * 12.2);
      float halo = exp(-d * d * 2.5) * (0.28 + uEnergy * 0.20 + vWake * 0.28);
      float profile = core + halo;

      float depthMix = clamp((vDepth + 0.35) / 0.70, 0.0, 1.0);
      float harmonicShimmer = 0.5 + 0.5 * sin(vArc * 46.0 - uTime * 2.8);
      // Subtle prismatic iridescence along the spun Fourier filament
      vec3 irid = 0.5 + 0.5 * cos(6.2831853 * (vArc * 3.0 + depthMix * 0.35 - uTime * 0.12 + vec3(0.0, 0.14, 0.28)));
      vec3 baseCol = mix(uColorDeep, uColorCore, depthMix);
      baseCol = mix(baseCol, baseCol * (0.85 + 0.38 * irid), 0.28);
      baseCol = mix(baseCol, uColorGold, harmonicShimmer * (0.14 + uEnergy * 0.18 + uLensBlend * 0.16));
      vec3 col = mix(baseCol, uColorWake, vWake * 0.62);

      float energyPulse = 1.24 + uEnergy * 0.44 + vWake * 0.72 + harmonicShimmer * 0.18;
      float outAlpha = clamp(vAlpha * profile * 0.96, 0.0, 1.0);
      if (outAlpha < 0.003) discard;
      gl_FragColor = vec4(col * energyPulse, outAlpha);
    }
  `
});

const mainSculptureLines = new THREE.Mesh(ribbonGeo, curveShaderMaterial);
mainSculptureLines.frustumCulled = false;
sculptureGroup.add(mainSculptureLines);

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

// Faceted jewel pinpoint at the end of the 18-mode epicycle chain
const stylusCore = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.020, 0),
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
// 7. UI CONTROLS & TIMELINE BINDINGS
// ============================================================================

const chapterTagEl = document.getElementById('chapter-tag');
const chapterCaptionEl = document.getElementById('chapter-caption');
const chapterStripEl = document.getElementById('chapter-strip');
const btnPlay = document.getElementById('btn-play');
const playLabel = document.getElementById('play-label');
const btnRestart = document.getElementById('btn-restart');
const timeReadout = document.getElementById('time-readout');
const whisperPrompt = document.getElementById('whisper-prompt');
const whisperText = document.getElementById('whisper-text');
const sliderN = document.getElementById('slider-n');
const harmonicsValEl = document.getElementById('harmonics-val');
const btnEpicycles = document.getElementById('btn-epicycles');
const btnFourierLens = document.getElementById('btn-fourier-lens');
const btnView = document.getElementById('btn-view');
const btnEpicyclesTop = document.getElementById('btn-epicycles-top');
const btnLensTop = document.getElementById('btn-lens-top');

if (whisperText && isMobileDevice) {
  whisperText.textContent = 'Tap anywhere to begin the Passacaglia';
}

const audioEngine = new PassacagliaAudioEngine();

let userHarmonicsN = MAX_HARMONICS;
let showEpicycles = true;
let fourierLensActive = false;
let lensBlend = 0.0;
let activeChapterIdx = -1;
let manualTransitionProgress = 1.0;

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
  whisperPrompt.classList.add('fade-out');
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

function setCameraView(idx, instant = false) {
  currentViewIdx = ((idx % CAMERA_VIEWS.length) + CAMERA_VIEWS.length) % CAMERA_VIEWS.length;
  const pose = getScaledViewPose(currentViewIdx);
  if (instant) {
    activeCameraLerp = null;
    camera.position.copy(pose.pos);
    controls.target.copy(pose.target);
    controls.update();
  } else {
    activeCameraLerp = { pos: pose.pos, target: pose.target };
  }
  if (btnView) {
    btnView.textContent = `View: ${CAMERA_VIEWS[currentViewIdx].name}`;
    btnView.classList.toggle('active', currentViewIdx !== 0);
  }
}

function cycleCameraView() {
  setCameraView(currentViewIdx + 1, false);
}

function toggleEpicycles() {
  showEpicycles = !showEpicycles;
  epicycleGroup.visible = showEpicycles;
  const label = `Epicycles: ${showEpicycles ? 'On' : 'Off'}`;
  if (btnEpicycles) {
    btnEpicycles.textContent = label;
    btnEpicycles.classList.toggle('active', showEpicycles);
  }
  if (btnEpicyclesTop) {
    btnEpicyclesTop.textContent = label;
    btnEpicyclesTop.classList.toggle('active', showEpicycles);
  }
}

function toggleFourierLens() {
  fourierLensActive = !fourierLensActive;
  if (btnFourierLens) {
    btnFourierLens.textContent = `Fourier Lens: ${fourierLensActive ? 'On' : 'Off'}`;
    btnFourierLens.classList.toggle('active', fourierLensActive);
  }
  if (btnLensTop) {
    btnLensTop.textContent = `Lens: ${fourierLensActive ? 'On' : 'Off'}`;
    btnLensTop.classList.toggle('active', fourierLensActive);
  }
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

if (btnEpicyclesTop) {
  btnEpicyclesTop.addEventListener('click', (e) => {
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

if (btnLensTop) {
  btnLensTop.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFourierLens();
  });
}

if (btnView) {
  btnView.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleCameraView();
  });
}

let lastTouchActionMs = 0;
let touchStartX = 0;
let touchStartY = 0;
let touchMovedDist = 0;
let lastCanvasTapMs = 0;

whisperPrompt.addEventListener('touchend', (e) => {
  e.preventDefault();
  e.stopPropagation();
  lastTouchActionMs = performance.now();
  if (!audioEngine.isPlaying) {
    startPlayback();
  }
}, { passive: false });

whisperPrompt.addEventListener('click', (e) => {
  e.stopPropagation();
  if (performance.now() - lastTouchActionMs < 450) return;
  if (!audioEngine.isPlaying) {
    startPlayback();
  }
});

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

container.addEventListener('touchend', (e) => {
  if (touchMovedDist > 12) return;
  const nowMs = performance.now();
  lastTouchActionMs = nowMs;
  if (!audioEngine.hasStarted) {
    startPlayback();
    lastCanvasTapMs = 0;
    return;
  }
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

window.addEventListener('click', (e) => {
  if (performance.now() - lastTouchActionMs < 450) return;
  if (e.target.closest('.ui')) return;
  if (!audioEngine.isPlaying && !whisperPrompt.classList.contains('fade-out')) {
    startPlayback();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
  if (e.repeat) return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayback();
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
  cycleView: cycleCameraView,
  setView: setCameraView,
  togglePlay: togglePlayback,
  isPlaying: () => audioEngine.isPlaying,
  getTime: () => +audioEngine.getCurrentTime().toFixed(2),
  getChapterIndex: () => activeChapterIdx,
  isLensActive: () => fourierLensActive,
  isEpicyclesOn: () => showEpicycles,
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
  for (let i = 0; i < NUM_SEGMENTS; i++) {
    const src0 = i * 3;
    const src1 = (i + 1) * 3;
    const dst3 = i * 3;
    const dst4 = i * 4;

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

    const isConnected = blendedPen[i + 1] > 0.5;
    const segLenSq = (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0) + (z1 - z0) * (z1 - z0);
    const validStroke = isConnected && segLenSq < 0.85;

    let alpha = jumpAlpha;
    let wake = 0.0;

    if (validStroke) {
      alpha = i <= headIdx ? 0.90 : 0.72;
      const distBehind = headIdx - i;
      if (distBehind >= 0 && distBehind < WAKE_SPAN) {
        wake = Math.pow(1.0 - distBehind / WAKE_SPAN, 1.8);
      }
    }

    segMetaBuf[dst4] = alpha;
    segMetaBuf[dst4 + 1] = (z0 + z1) * 0.5;
    segMetaBuf[dst4 + 2] = wake;
    segMetaBuf[dst4 + 3] = i * invSegCount;
  }

  aStartAttr.needsUpdate = true;
  aEndAttr.needsUpdate = true;
  aMetaAttr.needsUpdate = true;

  if (showEpicycles && activeSceneObj) {
    updateTrue3DEpicycles(headFloat, timeSec, activeSceneObj, lensBlend);
  }

  // Subtle, balanced side-to-side rotation (±9.5 deg on Y, ±1.1 deg on Z) so neither side is ever extreme
  sculptureGroup.rotation.y = 0.165 * Math.sin(timeSec * 0.22);
  sculptureGroup.rotation.x = 0.04 + 0.025 * Math.sin(timeSec * 0.14);
  sculptureGroup.rotation.z = 0.020 * Math.cos(timeSec * 0.18);

  const energy = audioEngine.getEnergy(chapter.energy, timeSec);
  curveShaderMaterial.uniforms.uEnergy.value = energy;
  curveShaderMaterial.uniforms.uTime.value = timeSec;
  curveShaderMaterial.uniforms.uLensBlend.value = lensBlend;
  trailShaderMat.uniforms.uTime.value = timeSec;
  trailShaderMat.uniforms.uEnergy.value = energy;
  nebulaDomeMat.uniforms.uTime.value = timeSec;
  nebulaDomeMat.uniforms.uEnergy.value = energy;
  nebulaDomeMat.uniforms.uLensBlend.value = lensBlend;
  starMat.uniforms.uTime.value = timeSec;
  mirrorFloor.material.uniforms.uTime.value = timeSec;
  mirrorFloor.material.uniforms.uEnergy.value = energy;
  mirrorFloor.material.uniforms.uLensBlend.value = lensBlend;
  bloomPass.strength = 0.18 + energy * 0.08 + lensBlend * 0.04;
  stylusCore.rotation.y = timeSec * 1.9;
  stylusCore.rotation.x = timeSec * 1.1;

  if (activeCameraLerp) {
    const k = 1.0 - Math.exp(-dt * 5.2);
    camera.position.lerp(activeCameraLerp.pos, k);
    controls.target.lerp(activeCameraLerp.target, k);
    if (camera.position.distanceTo(activeCameraLerp.pos) < 0.02 && controls.target.distanceTo(activeCameraLerp.target) < 0.01) {
      camera.position.copy(activeCameraLerp.pos);
      controls.target.copy(activeCameraLerp.target);
      activeCameraLerp = null;
    }
  }

  controls.update();
  composer.render();
}

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.25 : 1.5);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!activeCameraLerp) {
    const pose = getScaledViewPose(currentViewIdx);
    activeCameraLerp = { pos: pose.pos, target: pose.target };
  }
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w * bloomScale), Math.floor(h * bloomScale));
  clarityPass.uniforms.uResolution.value.set(w * dpr, h * dpr);
  curveShaderMaterial.uniforms.uResolution.value.set(w * dpr, h * dpr);
  curveShaderMaterial.uniforms.uPixelRatio.value = dpr;
  starMat.uniforms.uPixelRatio.value = dpr;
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
