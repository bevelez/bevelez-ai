/**
 * THERMOSPHERE — Procedural Web Audio Engine
 *
 * Synthesizes atmospheric re-entry plasma roar, twin-jet turbine & afterburner howl,
 * dynamic canyon-wall proximity echo filter, Mach-1 sonic boom audio duck + sub-thump,
 * cloud-deck penetration rush, ground-effect lock hum, and beacon gate chimes.
 * Zero external audio files.
 */

export class ThermosphereAudio {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.muted = false;
    this.masterGain = null;
    this.duckGain = null;
    this.noiseBuffer = null;

    // Continuous synthesis nodes
    this.plasmaGain = null;
    this.plasmaFilter = null;
    this.jetNoiseGain = null;
    this.jetNoiseFilter = null;
    this.burnerGain = null;
    this.burnerFilter = null;
    this.turbineOsc1 = null;
    this.turbineOsc2 = null;
    this.turbineGain = null;
    this.cloudGain = null;
    this.cloudFilter = null;
    this.canyonEchoGain = null;
    this.canyonDelayL = null;
    this.canyonDelayR = null;
    this.skimOsc = null;
    this.skimGain = null;

    this._lastBoomTime = -10;
  }

  init() {
    // Respect browser autoplay policy silently (zero console warnings on synthetic triggers)
    if (
      typeof navigator !== 'undefined' &&
      navigator.userActivation &&
      !navigator.userActivation.hasBeenActive
    ) {
      return;
    }

    if (this.initialized) {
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
    const now = ctx.currentTime;

    // Master bus + Sonic-Boom ducking stage + soft compressor
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(18, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.004, now);
    compressor.release.setValueAtTime(0.18, now);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0.0 : 0.62, now);

    this.duckGain = ctx.createGain();
    this.duckGain.gain.setValueAtTime(1.0, now);

    this.duckGain.connect(compressor);
    compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Pre-generate 3 seconds of rich pink/brownish noise buffer for looping atmospheric beds
    const sr = ctx.sampleRate;
    const len = sr * 3;
    this.noiseBuffer = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = this.noiseBuffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
        b6 = white * 0.115926;
      }
    }

    const makeLoopNoise = () => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.start(now);
      return src;
    };

    // 1. Orbital Re-Entry Plasma Bow-Shock Roar
    const plasmaSrc = makeLoopNoise();
    this.plasmaFilter = ctx.createBiquadFilter();
    this.plasmaFilter.type = 'bandpass';
    this.plasmaFilter.frequency.setValueAtTime(280, now);
    this.plasmaFilter.Q.setValueAtTime(0.85, now);
    this.plasmaGain = ctx.createGain();
    this.plasmaGain.gain.setValueAtTime(0.0, now);
    plasmaSrc.connect(this.plasmaFilter);
    this.plasmaFilter.connect(this.plasmaGain);
    this.plasmaGain.connect(this.duckGain);

    // 2. Twin-Jet Supersonic Airflow & Exhaust Roar
    const jetSrc = makeLoopNoise();
    this.jetNoiseFilter = ctx.createBiquadFilter();
    this.jetNoiseFilter.type = 'lowpass';
    this.jetNoiseFilter.frequency.setValueAtTime(750, now);
    this.jetNoiseFilter.Q.setValueAtTime(1.2, now);
    this.jetNoiseGain = ctx.createGain();
    this.jetNoiseGain.gain.setValueAtTime(0.0, now);
    jetSrc.connect(this.jetNoiseFilter);
    this.jetNoiseFilter.connect(this.jetNoiseGain);
    this.jetNoiseGain.connect(this.duckGain);

    // 3. Afterburner Deep Growl Layer
    const burnerSrc = makeLoopNoise();
    this.burnerFilter = ctx.createBiquadFilter();
    this.burnerFilter.type = 'bandpass';
    this.burnerFilter.frequency.setValueAtTime(155, now);
    this.burnerFilter.Q.setValueAtTime(0.65, now);
    this.burnerGain = ctx.createGain();
    this.burnerGain.gain.setValueAtTime(0.0, now);
    burnerSrc.connect(this.burnerFilter);
    this.burnerFilter.connect(this.burnerGain);
    this.burnerGain.connect(this.duckGain);

    // 4. Dual Detuned Twin-Turbine Harmonic Whine
    this.turbineOsc1 = ctx.createOscillator();
    this.turbineOsc2 = ctx.createOscillator();
    this.turbineOsc1.type = 'sawtooth';
    this.turbineOsc2.type = 'triangle';
    this.turbineOsc1.frequency.setValueAtTime(165, now);
    this.turbineOsc2.frequency.setValueAtTime(332, now);

    const turbineFilter = ctx.createBiquadFilter();
    turbineFilter.type = 'bandpass';
    turbineFilter.frequency.setValueAtTime(920, now);
    turbineFilter.Q.setValueAtTime(2.6, now);

    this.turbineGain = ctx.createGain();
    this.turbineGain.gain.setValueAtTime(0.0, now);
    this.turbineOsc1.connect(turbineFilter);
    this.turbineOsc2.connect(turbineFilter);
    turbineFilter.connect(this.turbineGain);
    this.turbineGain.connect(this.duckGain);
    this.turbineOsc1.start(now);
    this.turbineOsc2.start(now);

    // 5. Canyon Wall Proximity Stereo Echo Comb-Filter
    this.canyonDelayL = ctx.createDelay(0.25);
    this.canyonDelayR = ctx.createDelay(0.25);
    this.canyonDelayL.delayTime.setValueAtTime(0.048, now);
    this.canyonDelayR.delayTime.setValueAtTime(0.067, now);

    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'bandpass';
    echoFilter.frequency.setValueAtTime(520, now);
    echoFilter.Q.setValueAtTime(1.1, now);

    this.canyonEchoGain = ctx.createGain();
    this.canyonEchoGain.gain.setValueAtTime(0.0, now);

    this.jetNoiseGain.connect(this.canyonDelayL);
    this.burnerGain.connect(this.canyonDelayR);
    this.canyonDelayL.connect(echoFilter);
    this.canyonDelayR.connect(echoFilter);
    echoFilter.connect(this.canyonEchoGain);
    this.canyonEchoGain.connect(this.duckGain);

    // 6. Cloud Penetration Mist Rush
    const cloudSrc = makeLoopNoise();
    this.cloudFilter = ctx.createBiquadFilter();
    this.cloudFilter.type = 'bandpass';
    this.cloudFilter.frequency.setValueAtTime(1350, now);
    this.cloudFilter.Q.setValueAtTime(0.9, now);
    this.cloudGain = ctx.createGain();
    this.cloudGain.gain.setValueAtTime(0.0, now);
    cloudSrc.connect(this.cloudFilter);
    this.cloudFilter.connect(this.cloudGain);
    this.cloudGain.connect(this.duckGain);

    // 7. Subtle Ground-Effect Proximity Lock Harmonic Hum
    this.skimOsc = ctx.createOscillator();
    this.skimOsc.type = 'sine';
    this.skimOsc.frequency.setValueAtTime(220, now);
    this.skimGain = ctx.createGain();
    this.skimGain.gain.setValueAtTime(0.0, now);
    this.skimOsc.connect(this.skimGain);
    this.skimGain.connect(this.duckGain);
    this.skimOsc.start(now);

    this.initialized = true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0.0 : 0.62, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  update(state) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const {
      active,
      mach,
      afterburner,
      plasmaIntensity,
      cloudDensity,
      wallProximity, // 0..1 (1 = skimming < 12m off canyon rock)
      multiplier,
      isCockpit,
    } = state;

    const scale = active ? 1.0 : 0.28; // Softer ambient wind in attract cam
    const cockpitMuffle = isCockpit ? 0.72 : 1.0;

    // 1. Re-Entry Plasma Bow-Shock Roar
    const pGain = plasmaIntensity * 0.58 * scale;
    this.plasmaGain.gain.setTargetAtTime(pGain, now, 0.06);
    this.plasmaFilter.frequency.setTargetAtTime(190 + plasmaIntensity * 620, now, 0.08);

    // 2. Supersonic Jet Roar & Turbine Spool
    const airDensity = 1.0 - plasmaIntensity * 0.55;
    const jGain = (0.14 + Math.min(1.4, mach) * 0.26) * airDensity * scale;
    this.jetNoiseGain.gain.setTargetAtTime(jGain, now, 0.05);
    this.jetNoiseFilter.frequency.setTargetAtTime(
      (360 + mach * 1450 + afterburner * 950) * cockpitMuffle,
      now,
      0.06
    );

    const bGain = afterburner * 0.55 * scale;
    this.burnerGain.gain.setTargetAtTime(bGain, now, 0.04);
    this.burnerFilter.frequency.setTargetAtTime(115 + mach * 90, now, 0.05);

    const baseFreq = 135 + mach * 155 + afterburner * 42;
    this.turbineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.turbineOsc2.frequency.setTargetAtTime(baseFreq * 2.015, now, 0.05);
    this.turbineGain.gain.setTargetAtTime((0.035 + mach * 0.05 + afterburner * 0.04) * scale, now, 0.05);

    // 3. Canyon Wall Proximity Echo
    const echoAmt = wallProximity * (0.45 + afterburner * 0.35) * scale;
    this.canyonEchoGain.gain.setTargetAtTime(echoAmt, now, 0.06);
    const delayBase = 0.022 + (1.0 - wallProximity) * 0.055;
    this.canyonDelayL.delayTime.setTargetAtTime(delayBase, now, 0.08);
    this.canyonDelayR.delayTime.setTargetAtTime(delayBase * 1.37, now, 0.08);

    // 4. Cloud-Deck / Cloud-River Mist Rush
    this.cloudGain.gain.setTargetAtTime(cloudDensity * 0.42 * scale, now, 0.05);
    this.cloudFilter.frequency.setTargetAtTime(900 + mach * 1100, now, 0.07);

    // 5. Ground-Effect Lock Telemetry Hum
    const skimAmp = wallProximity > 0.32 && active ? Math.min(0.065, (wallProximity - 0.32) * 0.095) : 0.0;
    const multSemitones = Math.min(8, multiplier) * 1.5;
    const skimFreq = 220 * Math.pow(2, multSemitones / 12);
    this.skimOsc.frequency.setTargetAtTime(skimFreq, now, 0.06);
    this.skimGain.gain.setTargetAtTime(skimAmp, now, 0.05);
  }

  /**
   * Dramatic Mach-1 Sonic Boom: transient shockwave crack + 44Hz sub-thump + 240ms audio duck!
   */
  triggerSonicBoom() {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this._lastBoomTime < 1.8) return;
    this._lastBoomTime = now;

    const ctx = this.ctx;

    // 1. Duck ambient engines briefly so the pressure shockwave hits with visceral punch
    this.duckGain.gain.cancelScheduledValues(now);
    this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, now);
    this.duckGain.gain.linearRampToValueAtTime(0.24, now + 0.025);
    this.duckGain.gain.exponentialRampToValueAtTime(1.0, now + 0.32);

    // 2. Sub-bass pressure thump (110Hz -> 36Hz pitch drop)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(125, now);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.28);
    subGain.gain.setValueAtTime(0.85, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.48);

    // 3. Sharp transonic double-crack impulse
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = this.noiseBuffer;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(1400, now);
    crackFilter.Q.setValueAtTime(0.7, now);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.72, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.masterGain);
    crackSrc.start(now);
    crackSrc.stop(now + 0.18);
  }

  /**
   * Crisp harmonic telemetry lock chime when threading a cliff beacon gate.
   */
  triggerGateChime(multiplier = 1) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const root = 440 * Math.pow(2, Math.min(7, multiplier - 1) / 12);
    const freqs = [root, root * 1.25, root * 1.5];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      const t0 = now + idx * 0.035;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  /**
   * Thermal slipstream cloud-river boost surge sound.
   */
  triggerSlipstream() {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.26);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.32);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  /**
   * Metallic terrain graze / hull scrape impact thud.
   */
  triggerScrape(heavy = false) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 110 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.32 : 0.18));
    gain.gain.setValueAtTime(heavy ? 0.38 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.34 : 0.2));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
