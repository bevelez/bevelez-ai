// audio.js — Refined architectural ambient soundscape & tactile micro-foley engine for bevelez.ai
// Muted by default until user gesture. Pure low-CPU procedural Web Audio API; the only optional
// download is the Lyria 3.5 orchestral bed for 'Moonlit Valley' (see generate_overlook_lyria.py).

import { SOUNDSCAPES, DEFAULT_SOUNDSCAPE } from './radio.js?v=6';

const STORAGE_KEY = 'bevelez_atelier_soundscape_v3';
const STEPS_PER_BAR = 16;
const LOOKAHEAD_MS = 35;
const SCHEDULE_AHEAD_SEC = 0.22;

// Lyria bed looping: equal-power crossfade between overlapping passes of the decoded MP3
const LYRIA_XFADE_SEC = 4.0;
const LYRIA_SCHEDULE_AHEAD_SEC = 2.5;
const LYRIA_FADE_IN = makeEqualPowerCurve(true);
const LYRIA_FADE_OUT = makeEqualPowerCurve(false);

function makeEqualPowerCurve(fadeIn, points = 64) {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1);
    curve[i] = Math.max(0.0001, fadeIn ? Math.sin(x * Math.PI * 0.5) : Math.cos(x * Math.PI * 0.5));
  }
  return curve;
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const OVERLOOK_LYRIA_URL = './assets/audio/overlook.mp3';

function detectActiveTrim(buffer, threshold = 0.004) {
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;

  let startSample = 0;
  const maxLead = Math.min(len - 1, Math.floor(sr * 3.5));
  for (let i = 0; i < maxLead; i += 64) {
    if (Math.abs(ch0[i]) > threshold || Math.abs(ch1[i]) > threshold) {
      startSample = Math.max(0, i - 128);
      break;
    }
  }

  let endSample = len;
  const minEnd = Math.min(len, startSample + Math.floor(sr * 8));
  for (let i = len - 1; i > minEnd; i -= 64) {
    if (Math.abs(ch0[i]) > threshold || Math.abs(ch1[i]) > threshold) {
      endSample = Math.min(len, i + 512);
      break;
    }
  }

  const trimStart = startSample / sr;
  const trimEnd = Math.max(trimStart + 6.0, endSample / sr);
  return { trimStart, trimEnd };
}

export class AtelierAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.masterWarmth = null;
    this.musicBus = null;
    this.foleyBus = null;
    this.reverbSend = null;
    this.reverbNode = null;
    this.reverbReturn = null;
    this.analyser = null;
    this.freqData = new Uint8Array(64);

    // Continuous atmospheric beds (rain on wet stone + architectural room air + alley hum + drive hush)
    this.rainGain = null;
    this.rainFilter = null;
    this.airGain = null;
    this.humGain = null;
    this.tireGain = null;
    this.tireFilter = null;
    this.windGain = null;
    this.windFilter = null;
    this.driveSlapSend = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.noiseBuffer = null;

    // Point Moonlit Overlook / Drive soundscape directly to the real Google Flow Music Lyria stereo score
    this.soundscapes = SOUNDSCAPES.map((sc) => (
      sc.id === 'moonlit_valley'
        ? {
            ...sc,
            subtitle: 'Google Flow Music (Lyria) orchestral score & soft rain',
            lyriaTrack: OVERLOOK_LYRIA_URL,
            lyriaLevel: 0.62
          }
        : sc
    ));
    this.soundscapeIndex = this.loadIndex();
    this.soundscape = this.soundscapes[this.soundscapeIndex];

    this.isPlaying = false;
    this.alleyProximity = 0; // 0 = courtyard, 1 = alleyway
    this.driveMode = false;
    this.driveSpeedNorm = 0;
    this.driveBoosting = false;
    this.schedulerTimer = null;
    this.currentStep = 0;
    this.nextStepTime = 0;

    this.onStateChange = null;
    this.onSoundscapeChange = null;

    // Lazy-loaded Google Flow Music Lyria orchestral bed ('idle' | 'loading' | 'ready' | 'missing')
    // Zero cold-load fetch: only fetched and decoded after user sound activation.
    this.lyriaState = 'idle';
    this.lyriaUrl = null;
    this.lyriaBuffer = null;
    this.lyriaTrimStart = 0;
    this.lyriaTrimEnd = 0;
    this.lyriaBus = null;
    this.lyriaActive = false;
    this.lyriaPasses = [];
    this.lyriaNextStart = 0;

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      if (document.hidden && this.isPlaying) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.18);
      } else if (!document.hidden && this.isPlaying) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.76, now, 0.25);
        this.nextStepTime = Math.max(this.nextStepTime, now + 0.06);
      }
    });
  }

  loadIndex() {
    try {
      const saved = parseInt(localStorage.getItem(STORAGE_KEY), 10);
      if (Number.isInteger(saved) && saved >= 0 && saved < SOUNDSCAPES.length) return saved;
    } catch {
      // ignore private mode
    }
    return DEFAULT_SOUNDSCAPE;
  }

  get currentName() {
    return this.soundscape.name;
  }

  get stepDuration() {
    // 16th-note subdivisions of a slow architectural tempo
    return (60 / this.soundscape.bpm) / 4;
  }

  ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master bus -> gentle warm limiter/filter -> analyser -> destination
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    const masterWarmth = ctx.createBiquadFilter();
    masterWarmth.type = 'lowpass';
    masterWarmth.frequency.value = 6800;
    masterWarmth.Q.value = 0.55;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 2.6;
    compressor.attack.value = 0.015;
    compressor.release.value = 0.28;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.84;

    masterGain.connect(masterWarmth);
    masterWarmth.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);

    // Dry procedural music bus (smoothly ducked when studio Lyria score is active)
    const musicBus = ctx.createGain();
    musicBus.gain.value = 0.86;
    musicBus.connect(masterGain);

    // Acoustic foley bus (stays crisp alongside Lyria score)
    const foleyBus = ctx.createGain();
    foleyBus.gain.value = 0.92;
    foleyBus.connect(masterGain);

    // Architectural stone hall convolution reverb
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = this.soundscape.reverbMix;

    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = this.createHallImpulse(ctx, 3.4, 2.7);

    const reverbTone = ctx.createBiquadFilter();
    reverbTone.type = 'lowpass';
    reverbTone.frequency.value = 2100;

    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.72;

    reverbSend.connect(reverbNode);
    reverbNode.connect(reverbTone);
    reverbTone.connect(reverbReturn);
    reverbReturn.connect(masterGain);

    // Pink noise buffer for rain hush + architectural room air
    this.noiseBuffer = this.createPinkNoiseBuffer(ctx, 4.0);

    // Continuous rain bed (wet basalt cobblestone rain patter)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;

    const rainHP = ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 420;

    const rainLP = ctx.createBiquadFilter();
    rainLP.type = 'lowpass';
    rainLP.frequency.value = 2200;
    rainLP.Q.value = 0.6;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;

    rainSrc.connect(rainHP);
    rainHP.connect(rainLP);
    rainLP.connect(rainGain);
    rainGain.connect(masterGain);
    rainGain.connect(reverbSend);
    rainSrc.start();

    // Deep subtle twilight architectural room air
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = this.noiseBuffer;
    airSrc.loop = true;

    const airBP = ctx.createBiquadFilter();
    airBP.type = 'bandpass';
    airBP.frequency.value = 185;
    airBP.Q.value = 1.2;

    const airGain = ctx.createGain();
    airGain.gain.value = 0.0001;

    airSrc.connect(airBP);
    airBP.connect(airGain);
    airGain.connect(masterGain);
    airSrc.start();

    // Ultra-faint warm vintage glass-tube transformer hum (audible ONLY near the Alleyway when sound is on)
    const humOscA = ctx.createOscillator();
    const humOscB = ctx.createOscillator();
    humOscA.type = 'sine';
    humOscB.type = 'sine';
    humOscA.frequency.value = 120;
    humOscB.frequency.value = 240;

    const humSubB = ctx.createGain();
    humSubB.gain.value = 0.28;

    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 340;

    const humGain = ctx.createGain();
    humGain.gain.value = 0.0001;

    humOscA.connect(humFilter);
    humOscB.connect(humSubB);
    humSubB.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(masterGain);
    humOscA.start();
    humOscB.start();

    // Silky wet-tire cobblestone road spray + subtle warm turbine purr (active ONLY in Drive Mode)
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = this.noiseBuffer;
    tireSrc.loop = true;

    const tireBP = ctx.createBiquadFilter();
    tireBP.type = 'bandpass';
    tireBP.frequency.value = 680;
    tireBP.Q.value = 0.85;

    const tireGain = ctx.createGain();
    tireGain.gain.value = 0.0001;

    tireSrc.connect(tireBP);
    tireBP.connect(tireGain);
    tireGain.connect(masterGain);
    tireSrc.start();

    // Gentle speed-squared filtered highway wind rush (active ONLY in Drive Mode, tucked under Moonlit Valley)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windBP = ctx.createBiquadFilter();
    windBP.type = 'bandpass';
    windBP.frequency.value = 340;
    windBP.Q.value = 0.72;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.0001;

    windSrc.connect(windBP);
    windBP.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    // 58ms L / 72ms R stereo roadside viaduct slap-back delay (active ONLY in Drive Mode!)
    const driveSlapSend = ctx.createGain();
    driveSlapSend.gain.value = 0.0001;

    const slapDelayL = ctx.createDelay(0.2);
    slapDelayL.delayTime.value = 0.058;
    const slapFilterL = ctx.createBiquadFilter();
    slapFilterL.type = 'lowpass';
    slapFilterL.frequency.value = 1650;

    const slapDelayR = ctx.createDelay(0.2);
    slapDelayR.delayTime.value = 0.072;
    const slapFilterR = ctx.createBiquadFilter();
    slapFilterR.type = 'lowpass';
    slapFilterR.frequency.value = 1500;

    driveSlapSend.connect(slapDelayL);
    slapDelayL.connect(slapFilterL);
    driveSlapSend.connect(slapDelayR);
    slapDelayR.connect(slapFilterR);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      panL.pan.value = -0.85;
      const panR = ctx.createStereoPanner();
      panR.pan.value = 0.85;
      slapFilterL.connect(panL);
      panL.connect(masterGain);
      slapFilterR.connect(panR);
      panR.connect(masterGain);
    } else {
      const merger = ctx.createChannelMerger(2);
      slapFilterL.connect(merger, 0, 0);
      slapFilterR.connect(merger, 0, 1);
      merger.connect(masterGain);
    }
    tireGain.connect(driveSlapSend);
    windGain.connect(driveSlapSend);

    const engineOsc = ctx.createOscillator();
    engineOsc.type = 'triangle';
    engineOsc.frequency.value = 78;

    const engineLP = ctx.createBiquadFilter();
    engineLP.type = 'lowpass';
    engineLP.frequency.value = 260;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;

    engineOsc.connect(engineLP);
    engineLP.connect(engineGain);
    engineGain.connect(masterGain);
    engineGain.connect(driveSlapSend);
    engineOsc.start();

    this.masterGain = masterGain;
    this.masterWarmth = masterWarmth;
    this.musicBus = musicBus;
    this.foleyBus = foleyBus;
    this.reverbSend = reverbSend;
    this.reverbNode = reverbNode;
    this.reverbReturn = reverbReturn;
    this.analyser = analyser;
    this.rainGain = rainGain;
    this.rainFilter = rainLP;
    this.airGain = airGain;
    this.humGain = humGain;
    this.tireGain = tireGain;
    this.tireFilter = tireBP;
    this.windGain = windGain;
    this.windFilter = windBP;
    this.driveSlapSend = driveSlapSend;
    this.engineOsc = engineOsc;
    this.engineGain = engineGain;
    this.freqData = new Uint8Array(analyser.frequencyBinCount);
  }

  createPinkNoiseBuffer(ctx, seconds = 4.0) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
        b6 = white * 0.115926;
      }
      // Smooth loop seam over first/last 512 samples
      const fade = 512;
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const tailIdx = length - fade + i;
        out[i] = out[i] * t + out[tailIdx] * (1 - t);
      }
    }
    return buffer;
  }

  createHallImpulse(ctx, duration = 3.2, decay = 2.6) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (rate * 0.018)));
        // One-pole lowpass inside IR for warm stone absorption
        const white = (Math.random() * 2 - 1) * env;
        prev = prev * 0.64 + white * 0.36;
        data[i] = prev;
      }
    }
    return impulse;
  }

  updateAtmosphereMix() {
    if (!this.ctx || !this.rainGain || !this.airGain) return;
    const now = this.ctx.currentTime;
    const sc = this.soundscape;
    // Stepping near the Speakeasy Alleyway gently swells the rain-on-cobblestone hush
    const targetRain = sc.rainLevel + this.alleyProximity * 0.11;
    const targetAir = sc.airLevel + this.alleyProximity * 0.018;
    const targetCutoff = 1950 + this.alleyProximity * 750;

    this.rainGain.gain.setTargetAtTime(this.isPlaying ? targetRain : 0.0001, now, 0.45);
    this.airGain.gain.setTargetAtTime(this.isPlaying ? targetAir : 0.0001, now, 0.45);
    if (this.humGain) {
      const targetHum = this.isPlaying && this.alleyProximity > 0.25 && !this.driveMode ? 0.011 * this.alleyProximity : 0.0001;
      this.humGain.gain.setTargetAtTime(targetHum, now, 0.5);
    }
    if (this.tireGain && this.tireFilter && this.engineGain && this.engineOsc) {
      if (this.isPlaying && this.driveMode) {
        const sp = this.driveSpeedNorm;
        const sp2 = sp * sp;
        this.tireGain.gain.setTargetAtTime(0.052 + sp * 0.088 + (this.driveBoosting ? 0.036 : 0), now, 0.22);
        this.tireFilter.frequency.setTargetAtTime(520 + sp * 780 + (this.driveBoosting ? 320 : 0), now, 0.22);
        this.engineGain.gain.setTargetAtTime(0.030 + sp * 0.042 + (this.driveBoosting ? 0.022 : 0), now, 0.22);
        this.engineOsc.frequency.setTargetAtTime(68 + sp * 62 + (this.driveBoosting ? 28 : 0), now, 0.22);
        if (this.windGain && this.windFilter) {
          this.windGain.gain.setTargetAtTime(0.014 + sp2 * 0.072 + (this.driveBoosting ? 0.032 : 0), now, 0.24);
          this.windFilter.frequency.setTargetAtTime(280 + sp2 * 1120 + (this.driveBoosting ? 380 : 0), now, 0.24);
        }
        if (this.driveSlapSend) {
          this.driveSlapSend.gain.setTargetAtTime(0.22 + sp * 0.10, now, 0.28);
        }
      } else {
        this.tireGain.gain.setTargetAtTime(0.0001, now, 0.3);
        this.engineGain.gain.setTargetAtTime(0.0001, now, 0.3);
        if (this.windGain) this.windGain.gain.setTargetAtTime(0.0001, now, 0.32);
        if (this.driveSlapSend) this.driveSlapSend.gain.setTargetAtTime(0.0001, now, 0.32);
      }
    }
    if (this.rainFilter) {
      this.rainFilter.frequency.setTargetAtTime(targetCutoff, now, 0.45);
    }
    if (this.reverbSend) {
      this.reverbSend.gain.setTargetAtTime(sc.reverbMix + this.alleyProximity * 0.08, now, 0.4);
    }
  }

  setAlleyProximity(amount) {
    this.alleyProximity = Math.max(0, Math.min(1, Number(amount) || 0));
    this.updateAtmosphereMix();
  }

  setDriveState(active, speedNorm = 0.4, boosting = false) {
    const prevDrive = this.driveMode;
    this.driveMode = Boolean(active);
    this.driveSpeedNorm = Math.max(0, Math.min(1, Number(speedNorm) || 0));
    this.driveBoosting = Boolean(boosting);
    this.updateAtmosphereMix();
    if (prevDrive !== this.driveMode && this.isPlaying) {
      this.syncLyriaBed();
    }
  }

  async toggle() {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    await this.start();
    return true;
  }

  async start() {
    this.ensureContext();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return;
      }
    }
    this.isPlaying = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
    this.masterGain.gain.linearRampToValueAtTime(0.76, now + 0.65);

    this.currentStep = 0;
    this.nextStepTime = now + 0.08;
    this.updateAtmosphereMix();
    this.syncLyriaBed();

    if (!this.schedulerTimer) {
      this.schedulerTimer = window.setInterval(() => this.schedulerTick(), LOOKAHEAD_MS);
    }
    this.schedulerTick();
    this.notify();
  }

  stop() {
    this.isPlaying = false;
    if (this.schedulerTimer) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.14);
      this.updateAtmosphereMix();
      this.syncLyriaBed();
    }
    this.notify();
  }

  setSoundscape(index) {
    const count = this.soundscapes.length;
    this.soundscapeIndex = ((index % count) + count) % count;
    this.soundscape = this.soundscapes[this.soundscapeIndex];
    this.currentStep = 0;
    try {
      localStorage.setItem(STORAGE_KEY, String(this.soundscapeIndex));
    } catch {
      // ignore
    }
    this.updateAtmosphereMix();
    this.syncLyriaBed();
    if (this.isPlaying) {
      this.playViewShift();
    }
    if (typeof this.onSoundscapeChange === 'function') {
      this.onSoundscapeChange(this.soundscape, this.soundscapeIndex);
    }
    this.notify();
    return this.soundscape;
  }

  nextSoundscape() {
    return this.setSoundscape(this.soundscapeIndex + 1);
  }

  prevSoundscape() {
    return this.setSoundscape(this.soundscapeIndex - 1);
  }

  notify() {
    if (typeof this.onStateChange === 'function') {
      this.onStateChange({
        isPlaying: this.isPlaying,
        soundscape: this.soundscape,
        index: this.soundscapeIndex
      });
    }
  }

  // ============================================================================
  // Procedural Ambient Scheduler
  // ============================================================================
  schedulerTick() {
    if (!this.isPlaying || !this.ctx) return;
    const horizon = this.ctx.currentTime + SCHEDULE_AHEAD_SEC;
    let guard = 0;
    while (this.nextStepTime < horizon && guard < 8) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      this.nextStepTime += this.stepDuration;
      this.currentStep = (this.currentStep + 1) % (this.soundscape.chords.length * STEPS_PER_BAR);
      guard++;
    }
    // Keep the optional Lyria bed looping seamlessly (next pass queued ahead of the crossfade)
    if (this.lyriaActive && this.lyriaNextStart > 0 &&
        this.ctx.currentTime > this.lyriaNextStart - LYRIA_SCHEDULE_AHEAD_SEC) {
      this.scheduleLyriaPass(Math.max(this.lyriaNextStart, this.ctx.currentTime + 0.05));
    }
  }

  // ============================================================================
  // Google Flow Music (Lyria) Orchestral Bed (Moonlit Overlook & Viaduct Drive)
  // ============================================================================
  syncLyriaBed() {
    if (!this.ctx || !this.masterGain) return;
    const url = this.soundscape.lyriaTrack || (this.driveMode ? OVERLOOK_LYRIA_URL : null);
    if (!this.isPlaying || !url) {
      this.fadeOutLyria(2.0);
      return;
    }
    if (this.lyriaUrl !== url) {
      this.fadeOutLyria(1.0);
      this.lyriaUrl = url;
      this.lyriaBuffer = null;
      this.lyriaState = 'idle';
    }
    if (this.lyriaState === 'idle') {
      this.loadLyriaTrack(url);
    } else if (this.lyriaState === 'ready' && !this.lyriaActive) {
      this.startLyriaBed();
    }
  }

  loadLyriaTrack(url) {
    if (typeof fetch !== 'function') {
      this.lyriaState = 'missing';
      return;
    }
    this.lyriaState = 'loading';
    let resolved = url;
    try {
      resolved = new URL(url, import.meta.url).href;
    } catch {
      // keep relative URL
    }
    fetch(resolved, { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error('lyria-missing');
        return res.arrayBuffer();
      })
      .then((data) => new Promise((resolve, reject) => {
        // Callback form keeps older Safari happy; promise form covers everyone else
        const maybe = this.ctx.decodeAudioData(data, resolve, reject);
        if (maybe && typeof maybe.then === 'function') maybe.then(resolve, reject);
      }))
      .then((buffer) => {
        if (this.lyriaUrl !== url) return;
        this.lyriaBuffer = buffer;
        const trim = detectActiveTrim(buffer);
        this.lyriaTrimStart = trim.trimStart;
        this.lyriaTrimEnd = trim.trimEnd;
        this.lyriaState = 'ready';
        this.syncLyriaBed();
      })
      .catch(() => {
        // Silent fallback: procedural ambience continues seamlessly if audio file not yet present
        if (this.lyriaUrl === url) this.lyriaState = 'missing';
      });
  }

  startLyriaBed() {
    if (!this.ctx || !this.lyriaBuffer) return;
    if (!this.lyriaBus) {
      // Routed cleanly through masterGain -> high-fidelity warmth filter -> compressor
      this.lyriaBus = this.ctx.createGain();
      this.lyriaBus.connect(this.masterGain);
    }
    const now = this.ctx.currentTime;
    this.lyriaBus.gain.cancelScheduledValues(now);
    this.lyriaBus.gain.setValueAtTime(this.soundscape.lyriaLevel || 0.62, now);
    // Open master warmth filter so full stereo Lyria orchestration shines without mud
    if (this.masterWarmth) {
      this.masterWarmth.frequency.setTargetAtTime(16200, now, 0.35);
    }
    // Duck procedural synth musicBus to silence so ONLY Lyria + acoustic foley are heard
    if (this.musicBus) {
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(0.0001, now, 0.45);
    }
    this.lyriaActive = true;
    this.scheduleLyriaPass(now + 0.05, true);
  }

  scheduleLyriaPass(startTime, isFirst = false) {
    const ctx = this.ctx;
    const buffer = this.lyriaBuffer;
    if (!ctx || !buffer || !this.lyriaBus) return;
    const trimStart = this.lyriaTrimStart || 0;
    const trimEnd = this.lyriaTrimEnd > trimStart + 4 ? this.lyriaTrimEnd : buffer.duration;
    const playDur = Math.max(4.0, trimEnd - trimStart);
    const xfade = Math.min(LYRIA_XFADE_SEC, playDur * 0.24);
    const fadeInDur = isFirst ? Math.min(1.6, xfade) : xfade;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.setValueCurveAtTime(LYRIA_FADE_IN, startTime, fadeInDur);
    const fadeOutAt = startTime + playDur - xfade;
    if (fadeOutAt > startTime + fadeInDur + 0.05) {
      g.gain.setValueAtTime(1.0, fadeOutAt);
      g.gain.setValueCurveAtTime(LYRIA_FADE_OUT, fadeOutAt, xfade);
    }
    // Separate automation-free fader so a fade-out never collides with the crossfade curves
    const fader = ctx.createGain();
    fader.gain.value = 1;
    src.connect(g);
    g.connect(fader);
    fader.connect(this.lyriaBus);

    const pass = { src, fader };
    src.onended = () => {
      const idx = this.lyriaPasses.indexOf(pass);
      if (idx >= 0) this.lyriaPasses.splice(idx, 1);
      try { fader.disconnect(); } catch { /* already detached */ }
    };
    src.start(startTime, trimStart, playDur + 0.08);
    this.lyriaPasses.push(pass);
    this.lyriaNextStart = startTime + playDur - xfade;
  }

  fadeOutLyria(seconds = 2.0) {
    if (!this.ctx) return;
    const wasActive = this.lyriaActive;
    this.lyriaActive = false;
    this.lyriaNextStart = 0;
    const now = this.ctx.currentTime;
    if (wasActive && this.musicBus) {
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(0.86, now, 0.35);
    }
    if (wasActive && this.masterWarmth) {
      this.masterWarmth.frequency.setTargetAtTime(6800, now, 0.35);
    }
    if (!this.lyriaPasses.length) return;
    this.lyriaPasses.forEach(({ src, fader }) => {
      try {
        fader.gain.cancelScheduledValues(now);
        fader.gain.setValueAtTime(Math.max(0.0001, fader.gain.value), now);
        fader.gain.linearRampToValueAtTime(0.0001, now + seconds);
      } catch {
        // ignore automation edge cases
      }
      try {
        src.stop(now + seconds + 0.05);
      } catch {
        // source already finished
      }
    });
  }

  scheduleStep(step, time) {
    // When Google Flow Music Lyria score is active, mute all procedural synth pads/arpeggios/leads
    if (this.lyriaActive) return;
    const sc = this.soundscape;
    if (sc.voice === 'orchestral') {
      this.scheduleOrchestralStep(step, time);
      return;
    }
    const barIndex = Math.floor(step / STEPS_PER_BAR);
    const stepInBar = step % STEPS_PER_BAR;
    const chord = sc.chords[barIndex % sc.chords.length];
    const barDur = STEPS_PER_BAR * this.stepDuration;

    // 1. Warm breathing pad & deep root at the top of each bar
    if (stepInBar === 0) {
      this.playWarmPad(chord, time, barDur * 1.12, sc.padLevel, sc.filterCutoff);
      this.playSubRoot(chord[0], time, barDur * 0.95, 0.14);
    }

    // 2. Gentle broken arpeggio voicing on soft inner beats (humanized timing + velocity)
    if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12) {
      const voiceIdx = (stepInBar / 4) % Math.max(1, chord.length - 1);
      const midi = chord[Math.min(chord.length - 1, 1 + voiceIdx)];
      const humanDelay = Math.random() * 0.025;
      const vel = 0.14 + Math.random() * 0.06;
      if (sc.voice === 'felt') {
        this.playFeltPiano(midi, time + humanDelay, this.stepDuration * 7.5, vel);
      } else if (sc.voice === 'rhodes') {
        this.playWarmRhodes(midi, time + humanDelay, this.stepDuration * 8.0, vel * 0.95);
      } else {
        this.playAtelierChime(midi + 12, time + humanDelay, this.stepDuration * 9.5, vel * 0.78);
      }
    }

    // 3. Expressive sparse melody notes
    for (let i = 0; i < sc.melody.length; i++) {
      const [mBar, mStep, midi, durBeats, vel] = sc.melody[i];
      if (mBar === barIndex && mStep === stepInBar) {
        const durSec = durBeats * (60 / sc.bpm);
        const humanDelay = Math.random() * 0.022;
        if (sc.voice === 'felt') {
          this.playFeltPiano(midi, time + humanDelay, durSec, vel * 0.62);
        } else if (sc.voice === 'rhodes') {
          this.playWarmRhodes(midi, time + humanDelay, durSec, vel * 0.58);
        } else {
          this.playAtelierChime(midi, time + humanDelay, durSec * 1.15, vel * 0.54);
        }
      }
    }

    // 4. Delicate wet-stone raindrop shimmer when rain is active
    if ((sc.rainLevel + this.alleyProximity * 0.11) > 0.08 && Math.random() < 0.24) {
      const dropMidi = chord[chord.length - 1] + 12 + (Math.random() < 0.5 ? 0 : 12);
      this.playRainDroplet(dropMidi, time + Math.random() * 0.18, 0.026);
    }
  }

  // Moonlit Valley — hushed D-minor chamber orchestra (contrabass, divisi strings, solo cello,
  // distant horns, harp). When the Lyria bed is carrying the music, new orchestral notes stop
  // being scheduled and the sustaining ones decay naturally underneath its fade-in.
  scheduleOrchestralStep(step, time) {
    const sc = this.soundscape;
    const barIndex = Math.floor(step / STEPS_PER_BAR);
    const stepInBar = step % STEPS_PER_BAR;
    const chord = sc.chords[barIndex % sc.chords.length];
    const beat = 60 / sc.bpm;
    const barDur = STEPS_PER_BAR * this.stepDuration;

    if (!this.lyriaActive) {
      // 1. Bowed contrabass + divisi low strings at the top of each bar
      if (stepInBar === 0) {
        this.playContrabass(chord[0], time, barDur * 1.18, 0.105);
        this.playStringBed(chord.slice(1, 4), time, barDur * 1.24, sc.padLevel, sc.filterCutoff);
      }

      // 2. Solo cello voice
      for (let i = 0; i < sc.melody.length; i++) {
        const [mBar, mStep, midi, durBeats, vel] = sc.melody[i];
        if (mBar === barIndex && mStep === stepInBar) {
          this.playCello(midi, time + Math.random() * 0.03, durBeats * beat, vel);
        }
      }

      // 3. Distant French horn open-fifth swells
      const horns = sc.horns || [];
      for (let i = 0; i < horns.length; i++) {
        const [hBar, hStep, midis, durBeats, vel] = horns[i];
        if (hBar === barIndex && hStep === stepInBar) {
          this.playHornSwell(midis, time, durBeats * beat, vel);
        }
      }

      // 4. Sparse harp / felt arpeggio floating above
      const harpPlan = { 6: [3, 0.6], 9: [4, 0.55], 12: [5, 0.5] };
      const plan = harpPlan[stepInBar];
      if (plan && Math.random() < plan[1]) {
        this.playHarp(chord[plan[0]] + 12, time + Math.random() * 0.02, 0.05 + Math.random() * 0.03);
      } else if (stepInBar === 15 && barIndex % 2 === 1 && Math.random() < 0.3) {
        this.playHarp(chord[3] + 24, time + Math.random() * 0.02, 0.035);
      }
    }

    // 5. Wet-stone droplet shimmer only when the rain swells (near the alley)
    if ((sc.rainLevel + this.alleyProximity * 0.11) > 0.08 && Math.random() < 0.16) {
      const dropMidi = chord[chord.length - 1] + 12 + (Math.random() < 0.5 ? 0 : 12);
      this.playRainDroplet(dropMidi, time + Math.random() * 0.18, 0.02);
    }
  }

  // ============================================================================
  // Orchestral Voices (velvet, low-passed, no buzz)
  // ============================================================================
  connectVoice(node, dry = 1, wet = 0.5) {
    const ctx = this.ctx;
    if (dry > 0) {
      if (dry === 1) {
        node.connect(this.musicBus);
      } else {
        const d = ctx.createGain();
        d.gain.value = dry;
        node.connect(d);
        d.connect(this.musicBus);
      }
    }
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet;
      node.connect(w);
      w.connect(this.reverbSend);
    }
  }

  playContrabass(midi, time, duration, level = 0.1) {
    const ctx = this.ctx;
    const f = midiToFreq(midi);

    const saw = ctx.createOscillator();
    const tri = ctx.createOscillator();
    const sub = ctx.createOscillator();
    saw.type = 'sawtooth';
    tri.type = 'triangle';
    sub.type = 'sine';
    saw.frequency.setValueAtTime(f, time);
    tri.frequency.setValueAtTime(f, time);
    tri.detune.setValueAtTime(-5, time);
    sub.frequency.setValueAtTime(midi >= 40 ? f * 0.5 : f, time);

    const sawG = ctx.createGain();
    const triG = ctx.createGain();
    const subG = ctx.createGain();
    sawG.gain.value = 0.3;
    triG.gain.value = 0.7;
    subG.gain.value = 0.5;

    // Bow bloom: the tone opens as the bow settles into the string, then darkens
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.4;
    lp.frequency.setValueAtTime(170, time);
    lp.frequency.linearRampToValueAtTime(330, time + 1.4);
    lp.frequency.linearRampToValueAtTime(220, time + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(level * 0.5, time + 0.28);
    env.gain.linearRampToValueAtTime(level, time + 1.6);
    env.gain.linearRampToValueAtTime(level * 0.8, time + duration * 0.72);
    env.gain.linearRampToValueAtTime(0.0001, time + duration);

    saw.connect(sawG);
    tri.connect(triG);
    sawG.connect(lp);
    triG.connect(lp);
    lp.connect(env);
    sub.connect(subG);
    subG.connect(env);
    this.connectVoice(env, 1, 0.3);

    [saw, tri, sub].forEach((o) => {
      o.start(time);
      o.stop(time + duration + 0.08);
    });
  }

  playStringBed(notes, time, duration, level = 0.05, cutoff = 900) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(cutoff * 0.5, time);
    lp.frequency.linearRampToValueAtTime(cutoff, time + duration * 0.5);
    lp.frequency.linearRampToValueAtTime(cutoff * 0.5, time + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(level, time + Math.min(2.4, duration * 0.4));
    env.gain.linearRampToValueAtTime(level * 0.8, time + duration * 0.75);
    env.gain.linearRampToValueAtTime(0.0001, time + duration);

    lp.connect(env);
    this.connectVoice(env, 1, 0.6);

    const perVoice = 0.5 / Math.max(1, notes.length);
    for (let i = 0; i < notes.length; i++) {
      const f = midiToFreq(notes[i]);
      for (let k = 0; k < 2; k++) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, time);
        osc.detune.setValueAtTime(k === 0 ? -7 : 6 + i, time);
        const g = ctx.createGain();
        g.gain.value = perVoice;
        osc.connect(g);
        g.connect(lp);
        osc.start(time);
        osc.stop(time + duration + 0.08);
      }
    }
  }

  playCello(midi, time, duration, velocity = 0.8) {
    const ctx = this.ctx;
    const f = midiToFreq(midi);
    const peak = 0.105 * velocity;
    const release = 0.65;
    const end = time + duration + release;

    const saw = ctx.createOscillator();
    const tri = ctx.createOscillator();
    saw.type = 'sawtooth';
    tri.type = 'triangle';
    saw.frequency.setValueAtTime(f, time);
    tri.frequency.setValueAtTime(f, time);
    tri.detune.setValueAtTime(3, time);

    const sawG = ctx.createGain();
    const triG = ctx.createGain();
    sawG.gain.value = 0.42;
    triG.gain.value = 0.8;

    // Delayed expressive vibrato (cents), blooming after the bow attack
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(4.9 + Math.random() * 0.5, time);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0, time);
    lfoDepth.gain.setValueAtTime(0, time + 0.45);
    lfoDepth.gain.linearRampToValueAtTime(7, time + 1.3);
    lfo.connect(lfoDepth);
    lfoDepth.connect(saw.detune);
    lfoDepth.connect(tri.detune);

    // Wooden body formants + velvet lowpass with a soft bow bloom
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 290;
    body.Q.value = 1.1;
    body.gain.value = 4;

    const wood = ctx.createBiquadFilter();
    wood.type = 'peaking';
    wood.frequency.value = 1050;
    wood.Q.value = 1.4;
    wood.gain.value = 2;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(600, time);
    lp.frequency.linearRampToValueAtTime(1350, time + 0.5);
    lp.frequency.linearRampToValueAtTime(1000, time + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak * 0.45, time + 0.12);
    env.gain.linearRampToValueAtTime(peak, time + Math.min(0.75, duration * 0.4));
    env.gain.linearRampToValueAtTime(peak * 0.86, time + Math.max(0.8, duration - 0.3));
    env.gain.linearRampToValueAtTime(0.0001, end);

    saw.connect(sawG);
    tri.connect(triG);
    sawG.connect(body);
    triG.connect(body);
    body.connect(wood);
    wood.connect(lp);
    lp.connect(env);
    this.connectVoice(env, 1, 0.55);

    [saw, tri, lfo].forEach((o) => {
      o.start(time);
      o.stop(end + 0.05);
    });
  }

  playHornSwell(midis, time, duration, velocity = 0.8) {
    const ctx = this.ctx;
    const peakAt = time + duration * 0.45;

    // Brass brightens with dynamics, then mellows as it fades into the hall
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(360, time);
    lp.frequency.linearRampToValueAtTime(820, peakAt);
    lp.frequency.linearRampToValueAtTime(340, time + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.05 * velocity, peakAt);
    env.gain.linearRampToValueAtTime(0.0001, time + duration);

    lp.connect(env);
    // Mostly reverb return: distant, across the valley
    this.connectVoice(env, 0.35, 1.0);

    const perNote = 1 / Math.max(1, midis.length);
    midis.forEach((m, idx) => {
      const f = midiToFreq(m);
      const saw = ctx.createOscillator();
      const tri = ctx.createOscillator();
      saw.type = 'sawtooth';
      tri.type = 'triangle';
      saw.frequency.setValueAtTime(f, time);
      tri.frequency.setValueAtTime(f, time);
      saw.detune.setValueAtTime(idx === 0 ? -4 : 4, time);
      tri.detune.setValueAtTime(idx === 0 ? 3 : -3, time);
      const sg = ctx.createGain();
      const tg = ctx.createGain();
      sg.gain.value = 0.35 * perNote;
      tg.gain.value = 0.65 * perNote;
      saw.connect(sg);
      tri.connect(tg);
      sg.connect(lp);
      tg.connect(lp);
      saw.start(time);
      tri.start(time);
      saw.stop(time + duration + 0.08);
      tri.stop(time + duration + 0.08);
    });
  }

  playHarp(midi, time, velocity = 0.06) {
    const ctx = this.ctx;
    const f = midiToFreq(midi);
    const ring = 2.8;

    const fund = ctx.createOscillator();
    const octave = ctx.createOscillator();
    fund.type = 'sine';
    octave.type = 'triangle';
    fund.frequency.setValueAtTime(f, time);
    octave.frequency.setValueAtTime(f * 2, time);
    octave.detune.setValueAtTime((Math.random() - 0.5) * 5, time);

    const octG = ctx.createGain();
    octG.gain.setValueAtTime(0.14, time);
    octG.gain.exponentialRampToValueAtTime(0.0001, time + 0.9);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(2800, time);
    lp.frequency.exponentialRampToValueAtTime(900, time + 1.2);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.006);
    env.gain.exponentialRampToValueAtTime(velocity * 0.4, time + 0.3);
    env.gain.exponentialRampToValueAtTime(0.0001, time + ring);

    fund.connect(lp);
    octave.connect(octG);
    octG.connect(lp);
    lp.connect(env);
    this.connectVoice(env, 1, 0.7);

    fund.start(time);
    octave.start(time);
    fund.stop(time + ring + 0.05);
    octave.stop(time + ring + 0.05);
  }

  // ============================================================================
  // Instrument Voices (Zero Harshness, Warm Analog / Acoustic Voicing)
  // ============================================================================
  playFeltPiano(midi, time, duration, velocity = 0.28) {
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'triangle';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(freq, time);
    oscB.frequency.setValueAtTime(freq * 2.0, time);
    oscA.detune.setValueAtTime((Math.random() - 0.5) * 4.5, time);
    oscB.detune.setValueAtTime((Math.random() - 0.5) * 6.0, time);

    const gA = ctx.createGain();
    const gB = ctx.createGain();
    gA.gain.value = 0.78;
    gB.gain.value = 0.18;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2600, freq * 4.2), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.45), time + Math.min(1.6, duration));
    filter.Q.value = 0.65;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.022);
    env.gain.exponentialRampToValueAtTime(velocity * 0.34, time + 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    oscA.connect(gA);
    oscB.connect(gB);
    gA.connect(filter);
    gB.connect(filter);
    filter.connect(env);
    env.connect(this.musicBus);
    env.connect(this.reverbSend);

    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + duration + 0.06);
    oscB.stop(time + duration + 0.06);
  }

  playWarmRhodes(midi, time, duration, velocity = 0.26) {
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const carrier = ctx.createOscillator();
    const tine = ctx.createOscillator();
    carrier.type = 'sine';
    tine.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);
    tine.frequency.setValueAtTime(freq * 3.0, time);

    const tineGain = ctx.createGain();
    tineGain.gain.setValueAtTime(velocity * 0.22, time);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.018);
    env.gain.exponentialRampToValueAtTime(velocity * 0.42, time + 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, time);
    filter.frequency.exponentialRampToValueAtTime(640, time + duration);

    carrier.connect(env);
    tine.connect(tineGain);
    tineGain.connect(env);
    env.connect(filter);
    filter.connect(this.musicBus);
    filter.connect(this.reverbSend);

    carrier.start(time);
    tine.start(time);
    carrier.stop(time + duration + 0.06);
    tine.stop(time + 0.3);
  }

  playAtelierChime(midi, time, duration, velocity = 0.22) {
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2.002, time);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.16, time);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.55);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.045);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc1.connect(env);
    osc2.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(this.musicBus);
    env.connect(this.reverbSend);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.08);
    osc2.stop(time + duration + 0.08);
  }

  playWarmPad(chord, time, duration, level = 0.14, cutoff = 1350) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff * 0.45, time);
    filter.frequency.linearRampToValueAtTime(cutoff * 0.82, time + duration * 0.48);
    filter.frequency.linearRampToValueAtTime(cutoff * 0.42, time + duration);
    filter.Q.value = 0.7;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(level, time + Math.min(2.2, duration * 0.35));
    env.gain.linearRampToValueAtTime(level * 0.78, time + duration * 0.74);
    env.gain.linearRampToValueAtTime(0.0001, time + duration);

    filter.connect(env);
    env.connect(this.musicBus);
    env.connect(this.reverbSend);

    // Voicing subset (3–4 lush warm tones)
    const notes = chord.slice(1, 5);
    const perNote = 1 / Math.max(1, notes.length);
    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(midiToFreq(notes[i]), time);
      osc.detune.setValueAtTime((i - 1.5) * 4.5, time);
      const g = ctx.createGain();
      g.gain.value = perNote;
      osc.connect(g);
      g.connect(filter);
      osc.start(time);
      osc.stop(time + duration + 0.08);
    }
  }

  playSubRoot(midi, time, duration, level = 0.14) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi - 12), time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(level, time + 0.75);
    env.gain.linearRampToValueAtTime(level * 0.7, time + duration * 0.72);
    env.gain.linearRampToValueAtTime(0.0001, time + duration);

    osc.connect(env);
    env.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + duration + 0.06);
  }

  playRainDroplet(midi, time, level = 0.024) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f = midiToFreq(midi);
    osc.frequency.setValueAtTime(f, time);
    osc.frequency.exponentialRampToValueAtTime(f * 1.03, time + 0.14);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(level, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.36);

    osc.connect(env);
    env.connect(this.reverbSend);
    osc.start(time);
    osc.stop(time + 0.4);
  }

  // ============================================================================
  // Tactile Architectural UI Micro-Foley (Whisper-quiet, only when audio is on)
  // ============================================================================
  playHover() {
    if (!this.isPlaying || !this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.028);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.018, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playClick() {
    if (!this.isPlaying || !this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.038);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playViewShift() {
    if (!this.isPlaying || !this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const notes = [62, 69]; // D4 + A4 open architectural fifth
    notes.forEach((m, idx) => {
      this.playAtelierChime(m, now + idx * 0.045, 1.15, 0.055);
    });
  }

  playAlleyLatch() {
    if (!this.isPlaying || !this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    // Soft metallic brass-latch double click
    [0, 0.065].forEach((offset, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const f = i === 0 ? 340 : 520;
      osc.frequency.setValueAtTime(f, now + offset);
      osc.frequency.exponentialRampToValueAtTime(f * 0.48, now + offset + 0.032);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.045, now + offset + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.038);

      osc.connect(g);
      g.connect(this.musicBus);
      g.connect(this.reverbSend);
      osc.start(now + offset);
      osc.stop(now + offset + 0.048);
    });
    // Distant muted warm speakeasy bloom (F#m9)
    [54, 61, 64, 68].forEach((m, idx) => {
      this.playWarmRhodes(m, now + 0.09 + idx * 0.035, 1.9, 0.06);
    });
  }

  playBoost() {
    if (!this.isPlaying || !this.ctx || !this.foleyBus) return;
    const now = this.ctx.currentTime;
    if (!this.lyriaActive && this.musicBus) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(248, now + 0.36);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.exponentialRampToValueAtTime(1550, now + 0.30);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.082, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.musicBus);
      g.connect(this.reverbSend);
      if (this.driveSlapSend) g.connect(this.driveSlapSend);
      osc.start(now);
      osc.stop(now + 0.60);
    }

    // Crisp filtered turbine / electric-exhaust boost whoosh layered under Lyria orchestral score!
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.65;
      bp.frequency.setValueAtTime(260, now);
      bp.frequency.exponentialRampToValueAtTime(2100, now + 0.26);
      bp.frequency.exponentialRampToValueAtTime(540, now + 0.88);

      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.0001, now);
      wg.gain.linearRampToValueAtTime(0.11, now + 0.08);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.90);

      src.connect(bp);
      bp.connect(wg);
      wg.connect(this.foleyBus);
      if (this.driveSlapSend) wg.connect(this.driveSlapSend);
      src.start(now, Math.random() * 2.0, 0.94);
    }
  }

  playNearMiss(streak = 1) {
    if (!this.isPlaying || !this.ctx || !this.foleyBus) return;
    const now = this.ctx.currentTime;
    // Skip procedural chime when studio Lyria score is active; keep pure aerodynamic doppler swoosh!
    if (!this.lyriaActive && this.musicBus) {
      const scale = [62, 64, 66, 69, 73, 74, 76, 81];
      const midi = scale[Math.min(scale.length - 1, Math.max(0, streak - 1))];
      this.playAtelierChime(midi, now, 0.72, 0.075);
    }

    // Quick wet-air doppler pass
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(340, now + 0.22);
      bp.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.foleyBus);
      src.start(now, Math.random() * 2.0, 0.28);
    }
  }

  playBump() {
    if (!this.isPlaying || !this.ctx || !this.foleyBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc.connect(g);
    g.connect(this.foleyBus);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  getFrequencyData() {
    if (this.analyser && this.isPlaying) {
      this.analyser.getByteFrequencyData(this.freqData);
      return this.freqData;
    }
    this.freqData.fill(0);
    return this.freqData;
  }
}

export { AtelierAudioEngine as CyberAudioEngine };
