// -----------------------------------------------------------------------------
// Whitepine Alpine Audio Engine — Lyria Studio Score + Filtered Acoustic Foley
// Zero arcade oscillator beeps/boops/jingles — pure alpine wind, deep snow carve,
// frozen creek ice scrape, warm damped 2-stroke sled hum & Lyria Alpenglow score!
// -----------------------------------------------------------------------------

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

function makeSoftClipCurve(drive = 2.0) {
  const n = 512;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive);
  }
  return curve;
}

export class AlpineAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ready = false;
    this._noiseBuffer = null;

    // Continuous acoustic foley & warm damped 2-stroke sled nodes
    this.masterGain = null;
    this.engOsc1 = null;
    this.engOsc2 = null;
    this.engFilter = null;
    this.engGain = null;

    this.turboRushFilter = null;
    this.turboRushGain = null;

    this.carveFilter = null;
    this.carveGain = null;

    this.iceFilter = null;
    this.iceGain = null;

    this.windWhistleFilter = null;
    this.windRumbleFilter = null;
    this.windGain = null;

    this.airFilter = null;
    this.airGain = null;

    // Google Flow Music (Lyria) studio stereo score with equal-power crossfade loop
    this.soundtrack = createLyriaSoundtrack({
      src: './assets/audio/whitepine.mp3',
      volume: 0.56,
      label: 'Whitepine Alpenglow · Lyria',
      autoStartOnGesture: true,
      bindHotkey: false, // managed centrally via Whitepine + Minimal HUD so SFX + Score stay in sync
    });
  }

  unlock() {
    if (
      typeof navigator !== 'undefined' &&
      navigator.userActivation &&
      !navigator.userActivation.isActive &&
      !navigator.userActivation.hasBeenActive
    ) {
      return;
    }

    if (!this.muted) {
      this.soundtrack.start();
    }

    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
    } catch {
      return;
    }

    const ctx = this.ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0.0 : 0.68;
    this.masterGain.connect(ctx.destination);

    // 2.5s looped warm pink/brown noise buffer for powder carve, ice scrape, wind & flare foley
    const len = Math.floor(ctx.sampleRate * 2.5);
    this._noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = this._noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.22) * 1.35));
    }

    // 1) Warm Damped 2-Stroke Mountain Sled Hum (low-pass muffled acoustic thrum, zero harsh buzz)
    const engShaper = ctx.createWaveShaper();
    engShaper.curve = makeSoftClipCurve(2.1);

    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 260;
    this.engFilter.Q.value = 1.35;

    const engSubLPF = ctx.createBiquadFilter();
    engSubLPF.type = 'lowpass';
    engSubLPF.frequency.value = 460;

    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0.0;

    this.engOsc1 = ctx.createOscillator();
    this.engOsc1.type = 'sawtooth';
    this.engOsc1.frequency.value = 54;

    this.engOsc2 = ctx.createOscillator();
    this.engOsc2.type = 'triangle';
    this.engOsc2.frequency.value = 108;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.42;

    this.engOsc1.connect(engShaper);
    this.engOsc2.connect(osc2Gain);
    osc2Gain.connect(engShaper);
    engShaper.connect(this.engFilter);
    this.engFilter.connect(engSubLPF);
    engSubLPF.connect(this.engGain);
    this.engGain.connect(this.masterGain);

    this.engOsc1.start();
    this.engOsc2.start();

    // Filtered Turbo Intake Air Rush (replaces shrill sine whistle with authentic pressurized air surge!)
    const turboSrc = ctx.createBufferSource();
    turboSrc.buffer = this._noiseBuffer;
    turboSrc.loop = true;
    this.turboRushFilter = ctx.createBiquadFilter();
    this.turboRushFilter.type = 'bandpass';
    this.turboRushFilter.frequency.value = 1450;
    this.turboRushFilter.Q.value = 1.8;
    this.turboRushGain = ctx.createGain();
    this.turboRushGain.gain.value = 0.0;
    turboSrc.connect(this.turboRushFilter);
    this.turboRushFilter.connect(this.turboRushGain);
    this.turboRushGain.connect(this.masterGain);
    turboSrc.start();

    // 2) Continuous Deep-Powder Snow Carve Swoosh
    const carveSrc = ctx.createBufferSource();
    carveSrc.buffer = this._noiseBuffer;
    carveSrc.loop = true;

    this.carveFilter = ctx.createBiquadFilter();
    this.carveFilter.type = 'bandpass';
    this.carveFilter.frequency.value = 1180;
    this.carveFilter.Q.value = 0.85;

    this.carveGain = ctx.createGain();
    this.carveGain.gain.value = 0.0;

    carveSrc.connect(this.carveFilter);
    this.carveFilter.connect(this.carveGain);
    this.carveGain.connect(this.masterGain);
    carveSrc.start();

    // 3) Crisp Frozen-Creek Ice-Edge Scrape
    const iceSrc = ctx.createBufferSource();
    iceSrc.buffer = this._noiseBuffer;
    iceSrc.loop = true;

    this.iceFilter = ctx.createBiquadFilter();
    this.iceFilter.type = 'bandpass';
    this.iceFilter.frequency.value = 2850;
    this.iceFilter.Q.value = 4.2;

    this.iceGain = ctx.createGain();
    this.iceGain.gain.value = 0.0;

    iceSrc.connect(this.iceFilter);
    this.iceFilter.connect(this.iceGain);
    this.iceGain.connect(this.masterGain);
    iceSrc.start();

    // 4) Alpine Timberline Wind Gusts (soft resonant conifer rush + low valley rumble)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this._noiseBuffer;
    windSrc.loop = true;

    this.windWhistleFilter = ctx.createBiquadFilter();
    this.windWhistleFilter.type = 'bandpass';
    this.windWhistleFilter.frequency.value = 460;
    this.windWhistleFilter.Q.value = 2.1;

    this.windRumbleFilter = ctx.createBiquadFilter();
    this.windRumbleFilter.type = 'lowpass';
    this.windRumbleFilter.frequency.value = 160;

    const whistleMix = ctx.createGain();
    whistleMix.gain.value = 0.44;
    const rumbleMix = ctx.createGain();
    rumbleMix.gain.value = 0.72;

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;

    windSrc.connect(this.windWhistleFilter);
    this.windWhistleFilter.connect(whistleMix);
    whistleMix.connect(this.windGain);

    windSrc.connect(this.windRumbleFilter);
    this.windRumbleFilter.connect(rumbleMix);
    rumbleMix.connect(this.windGain);

    this.windGain.connect(this.masterGain);
    windSrc.start();

    // 5) Airborne Mogul Wind Whoosh
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = this._noiseBuffer;
    airSrc.loop = true;

    this.airFilter = ctx.createBiquadFilter();
    this.airFilter.type = 'bandpass';
    this.airFilter.frequency.value = 640;
    this.airFilter.Q.value = 1.25;

    this.airGain = ctx.createGain();
    this.airGain.gain.value = 0.0;

    airSrc.connect(this.airFilter);
    this.airFilter.connect(this.airGain);
    this.airGain.connect(this.masterGain);
    airSrc.start();

    this.ready = true;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    this.soundtrack.setMuted(this.muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0.0 : 0.68,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  update(sledState, weatherState, elapsed, activePlay) {
    const spdNorm = Math.min(1.4, sledState.speed / 36.0);
    // Modulate Lyria soundtrack intensity subtly with downhill carving speed & storm drama
    this.soundtrack.setIntensity(
      activePlay ? Math.min(1.0, 0.45 + spdNorm * 0.42 + (sledState.turboActive ? 0.16 : 0.0)) : 0.38
    );

    if (!this.ready || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const carveMag = Math.min(
      1.35,
      Math.abs(sledState.steerAngle) + sledState.driftFactor * 0.9 + Math.abs(sledState.carveSlip || 0) * 1.15
    );
    const windStr = weatherState.windStrength;
    const playScale = activePlay ? 1.0 : 0.36;

    // Warm damped 2-stroke sled hum
    const airRev = sledState.grounded ? 0.0 : 14.0;
    const turboRev = sledState.turboActive ? 22.0 : 0.0;
    const baseFreq = 44.0 + spdNorm * 58.0 + turboRev + airRev + Math.sin(elapsed * 26.0) * 1.1;
    this.engOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engOsc2.frequency.setTargetAtTime(baseFreq * 1.996, now, 0.05);
    this.engFilter.frequency.setTargetAtTime(
      195.0 + spdNorm * 420.0 + (sledState.turboActive ? 290.0 : 0.0),
      now,
      0.06
    );
    this.engGain.gain.setTargetAtTime(
      (0.048 + spdNorm * 0.058 + (sledState.turboActive ? 0.028 : 0.0)) * playScale,
      now,
      0.06
    );

    // Filtered pressurized turbo air rush
    this.turboRushFilter.frequency.setTargetAtTime(
      1250 + spdNorm * 720 + (sledState.turboActive ? 880 : 0),
      now,
      0.07
    );
    this.turboRushGain.gain.setTargetAtTime(
      (sledState.turboActive ? 0.085 : spdNorm * 0.012) * playScale,
      now,
      0.07
    );

    // Rich deep-powder snow carve swoosh
    const onSnow = sledState.grounded ? Math.max(0.0, 1.0 - sledState.iceFactor * 0.9) : 0.0;
    const carveVol =
      onSnow *
      Math.min(1.0, spdNorm * 0.85) *
      (0.058 + carveMag * 0.175 + sledState.driftFactor * 0.12) *
      playScale;
    this.carveFilter.frequency.setTargetAtTime(
      880 + carveMag * 1120 + spdNorm * 380,
      now,
      0.05
    );
    this.carveGain.gain.setTargetAtTime(carveVol, now, 0.05);

    // Frozen creek ice-edge crystalline scrape
    const onIce = sledState.grounded ? sledState.iceFactor : 0.0;
    const iceVol =
      onIce * Math.min(1.0, spdNorm) * (0.065 + carveMag * 0.14) * playScale;
    this.iceFilter.frequency.setTargetAtTime(
      2450 + spdNorm * 1150 + carveMag * 720,
      now,
      0.04
    );
    this.iceGain.gain.setTargetAtTime(iceVol, now, 0.04);

    // Alpine pine wind gusts
    const gustWave = 0.65 + 0.35 * Math.sin(elapsed * 0.65) * Math.cos(elapsed * 0.27);
    this.windWhistleFilter.frequency.setTargetAtTime(
      360 + windStr * 360 + gustWave * 145,
      now,
      0.15
    );
    this.windGain.gain.setTargetAtTime(
      (0.052 + windStr * 0.15 * gustWave) * playScale,
      now,
      0.15
    );

    // Mogul airborne wind whoosh
    const airVol = !sledState.grounded ? Math.min(0.16, 0.055 + spdNorm * 0.085) * playScale : 0.0;
    this.airFilter.frequency.setTargetAtTime(480 + spdNorm * 520, now, 0.06);
    this.airGain.gain.setTargetAtTime(airVol, now, 0.06);
  }

  // Realistic acoustic magnesium flare pass whoosh + warm thermal hiss (ZERO arcade oscillator chimes!)
  playGateChime() {
    if (!this.ready || !this.ctx || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 1.65;
    flt.frequency.setValueAtTime(1950, now);
    flt.frequency.exponentialRampToValueAtTime(520, now + 0.34);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.22, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.40);
  }

  // Pure realistic Doppler pine-bough rush + cascading snow dump shush (ZERO oscillator pings!)
  playNearMiss() {
    if (!this.ready || !this.ctx || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 1.85;
    flt.frequency.setValueAtTime(2200, now);
    flt.frequency.exponentialRampToValueAtTime(420, now + 0.32);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.25, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.38);
  }

  // Soft damped snow-pillow landing thump + powder splash burst
  playLandingThump(impactSpeed = 6, isIce = false) {
    if (!this.ready || !this.ctx || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const str = Math.min(1.0, Math.max(0.25, impactSpeed / 14.0));

    // Low filtered snow compression thud (pure filtered noise burst + low damped body)
    const lowSrc = ctx.createBufferSource();
    lowSrc.buffer = this._noiseBuffer;
    const lowFlt = ctx.createBiquadFilter();
    lowFlt.type = 'lowpass';
    lowFlt.frequency.setValueAtTime(isIce ? 260 : 145, now);
    const lowG = ctx.createGain();
    lowG.gain.setValueAtTime(0.32 * str, now);
    lowG.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    lowSrc.connect(lowFlt);
    lowFlt.connect(lowG);
    lowG.connect(this.masterGain);
    lowSrc.start(now);
    lowSrc.stop(now + 0.24);

    // Powder puff splash burst
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = isIce ? 'bandpass' : 'lowpass';
    flt.frequency.setValueAtTime(isIce ? 2750 : 1120, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.19 * str, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.30);
  }

  // Muffled timberline snow-bank / bough brush thud
  playTreeHit() {
    if (!this.ready || !this.ctx || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const lowSrc = ctx.createBufferSource();
    lowSrc.buffer = this._noiseBuffer;
    const lowFlt = ctx.createBiquadFilter();
    lowFlt.type = 'lowpass';
    lowFlt.frequency.setValueAtTime(190, now);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.36, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    lowSrc.connect(lowFlt);
    lowFlt.connect(og);
    og.connect(this.masterGain);
    lowSrc.start(now);
    lowSrc.stop(now + 0.22);

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(680, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.26);
  }
}
