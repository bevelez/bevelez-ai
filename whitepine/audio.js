// -----------------------------------------------------------------------------
// Procedural Alpine Snowmobile & Blizzard Web Audio Engine (Zero External Files)
// Strictly gated on user gesture — 0 browser autoplay console warnings
// -----------------------------------------------------------------------------

function makeSoftClipCurve(drive = 2.4) {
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

    // Continuous synthesis nodes
    this.masterGain = null;
    this.engOsc1 = null;
    this.engOsc2 = null;
    this.engFilter = null;
    this.engGain = null;

    this.turboOsc = null;
    this.turboGain = null;

    this.carveFilter = null;
    this.carveGain = null;

    this.iceFilter = null;
    this.iceGain = null;

    this.windWhistleFilter = null;
    this.windRumbleFilter = null;
    this.windGain = null;

    this.airFilter = null;
    this.airGain = null;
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
    this.masterGain.gain.value = this.muted ? 0.0 : 0.72;
    this.masterGain.connect(ctx.destination);

    // 2.5s looped pink-ish noise buffer shared by snow carve, ice scrape, wind & air whoosh
    const len = Math.floor(ctx.sampleRate * 2.5);
    this._noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = this._noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.24) * 1.4));
    }

    // 1) Turbo Mountain Snowmobile Engine (snappy 2-stroke / turbo twin synth)
    const engShaper = ctx.createWaveShaper();
    engShaper.curve = makeSoftClipCurve(2.8);
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 340;
    this.engFilter.Q.value = 2.6;

    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0.0;

    this.engOsc1 = ctx.createOscillator();
    this.engOsc1.type = 'sawtooth';
    this.engOsc1.frequency.value = 58;

    this.engOsc2 = ctx.createOscillator();
    this.engOsc2.type = 'triangle';
    this.engOsc2.frequency.value = 116;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.48;

    this.engOsc1.connect(engShaper);
    this.engOsc2.connect(osc2Gain);
    osc2Gain.connect(engShaper);
    engShaper.connect(this.engFilter);
    this.engFilter.connect(this.engGain);
    this.engGain.connect(this.masterGain);

    this.engOsc1.start();
    this.engOsc2.start();

    // Turbocharger spool whine
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1900;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0.0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.turboOsc.start();

    // 2) Continuous Deep-Powder Snow Carve Hiss
    const carveSrc = ctx.createBufferSource();
    carveSrc.buffer = this._noiseBuffer;
    carveSrc.loop = true;

    this.carveFilter = ctx.createBiquadFilter();
    this.carveFilter.type = 'bandpass';
    this.carveFilter.frequency.value = 1350;
    this.carveFilter.Q.value = 0.95;

    this.carveGain = ctx.createGain();
    this.carveGain.gain.value = 0.0;

    carveSrc.connect(this.carveFilter);
    this.carveFilter.connect(this.carveGain);
    this.carveGain.connect(this.masterGain);
    carveSrc.start();

    // 3) Crisp Frozen-Creek Ice-Skate Scrape
    const iceSrc = ctx.createBufferSource();
    iceSrc.buffer = this._noiseBuffer;
    iceSrc.loop = true;

    this.iceFilter = ctx.createBiquadFilter();
    this.iceFilter.type = 'bandpass';
    this.iceFilter.frequency.value = 3250;
    this.iceFilter.Q.value = 5.8;

    this.iceGain = ctx.createGain();
    this.iceGain.gain.value = 0.0;

    iceSrc.connect(this.iceFilter);
    this.iceFilter.connect(this.iceGain);
    this.iceGain.connect(this.masterGain);
    iceSrc.start();

    // 4) Whistling Pine Blizzard Wind Gusts
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this._noiseBuffer;
    windSrc.loop = true;

    this.windWhistleFilter = ctx.createBiquadFilter();
    this.windWhistleFilter.type = 'bandpass';
    this.windWhistleFilter.frequency.value = 540;
    this.windWhistleFilter.Q.value = 3.2;

    this.windRumbleFilter = ctx.createBiquadFilter();
    this.windRumbleFilter.type = 'lowpass';
    this.windRumbleFilter.frequency.value = 175;

    const whistleMix = ctx.createGain();
    whistleMix.gain.value = 0.52;
    const rumbleMix = ctx.createGain();
    rumbleMix.gain.value = 0.65;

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
    this.airFilter.frequency.value = 720;
    this.airFilter.Q.value = 1.4;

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
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0.0 : 0.72,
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
    if (!this.ready || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const spdNorm = Math.min(1.4, sledState.speed / 36.0);
    const carveMag = Math.min(1.3, Math.abs(sledState.steerAngle) + sledState.driftFactor * 0.9);
    const windStr = weatherState.windStrength;
    const playScale = activePlay ? 1.0 : 0.42;

    // Engine RPM pitch & harmonic brightness
    const airRev = sledState.grounded ? 0.0 : 18.0;
    const turboRev = sledState.turboActive ? 26.0 : 0.0;
    const baseFreq = 48.0 + spdNorm * 72.0 + turboRev + airRev + Math.sin(elapsed * 28.0) * 1.4;
    this.engOsc1.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.engOsc2.frequency.setTargetAtTime(baseFreq * 1.995, now, 0.045);
    this.engFilter.frequency.setTargetAtTime(
      240.0 + spdNorm * 620.0 + (sledState.turboActive ? 420.0 : 0.0),
      now,
      0.06
    );
    this.engGain.gain.setTargetAtTime(
      (0.065 + spdNorm * 0.075 + (sledState.turboActive ? 0.035 : 0.0)) * playScale,
      now,
      0.06
    );

    // Turbocharger spool whine
    const turboFreq = 1850 + spdNorm * 1450 + (sledState.turboActive ? 1400 : 0);
    this.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.08);
    this.turboGain.gain.setTargetAtTime(
      (sledState.turboActive ? 0.042 : spdNorm * 0.008) * playScale,
      now,
      0.08
    );

    // Powder carve hiss (rich spray surge when carving hard in deep snow!)
    const onSnow = sledState.grounded ? Math.max(0.0, 1.0 - sledState.iceFactor * 0.9) : 0.0;
    const carveVol =
      onSnow *
      Math.min(1.0, spdNorm * 0.85) *
      (0.055 + carveMag * 0.165 + sledState.driftFactor * 0.12) *
      playScale;
    this.carveFilter.frequency.setTargetAtTime(
      980 + carveMag * 1250 + spdNorm * 450,
      now,
      0.05
    );
    this.carveGain.gain.setTargetAtTime(carveVol, now, 0.05);

    // Frozen creek ice-skate crystalline scrape
    const onIce = sledState.grounded ? sledState.iceFactor : 0.0;
    const iceVol =
      onIce * Math.min(1.0, spdNorm) * (0.07 + carveMag * 0.16) * playScale;
    this.iceFilter.frequency.setTargetAtTime(
      2650 + spdNorm * 1350 + carveMag * 850,
      now,
      0.04
    );
    this.iceGain.gain.setTargetAtTime(iceVol, now, 0.04);

    // Whistling pine blizzard wind gusts
    const gustWave = 0.65 + 0.35 * Math.sin(elapsed * 0.65) * Math.cos(elapsed * 0.27);
    this.windWhistleFilter.frequency.setTargetAtTime(
      400 + windStr * 410 + gustWave * 180,
      now,
      0.15
    );
    this.windGain.gain.setTargetAtTime(
      (0.055 + windStr * 0.16 * gustWave) * playScale,
      now,
      0.15
    );

    // Mogul airborne wind whoosh
    const airVol = !sledState.grounded ? Math.min(0.18, 0.06 + spdNorm * 0.09) * playScale : 0.0;
    this.airFilter.frequency.setTargetAtTime(520 + spdNorm * 580, now, 0.06);
    this.airGain.gain.setTargetAtTime(airVol, now, 0.06);
  }

  playGateChime(multiplier = 1) {
    if (!this.ready || !this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
    const root = notes[Math.min(notes.length - 1, Math.max(0, multiplier - 1))];

    [root, root * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.13 / (idx + 1), now + idx * 0.045 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.42);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.46);
    });
  }

  playNearMiss(multiplier = 1) {
    if (!this.ready || !this.ctx || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Rapid Doppler pine-bough whoosh + cascading snow shake
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 2.0;
    flt.frequency.setValueAtTime(2600, now);
    flt.frequency.exponentialRampToValueAtTime(480, now + 0.28);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.24, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.36);

    // Crisp crystalline harmonic ping scaling up with Slalom Multiplier!
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    const base = 660 * Math.pow(1.09, Math.min(7, multiplier - 1));
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.14);
    og.gain.setValueAtTime(0.001, now);
    og.gain.exponentialRampToValueAtTime(0.095, now + 0.012);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playLandingThump(impactSpeed = 6, isIce = false) {
    if (!this.ready || !this.ctx || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const str = Math.min(1.0, Math.max(0.25, impactSpeed / 14.0));

    // Soft sub-bass pillow snow thump
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isIce ? 155 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    og.gain.setValueAtTime(0.22 * str, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // Powder puff splash burst
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = isIce ? 'bandpass' : 'lowpass';
    flt.frequency.setValueAtTime(isIce ? 2900 : 1200, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18 * str, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.30);
  }

  playTreeHit() {
    if (!this.ready || !this.ctx || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    og.gain.setValueAtTime(0.28, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(750, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.25);
  }
}
