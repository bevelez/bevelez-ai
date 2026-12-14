// REDLINE UNDERGROUND — Cassette No. 17
// Lyria Studio Score ("Wangan Midnight") + Filtered Analog JDM Motorsport Foley:
// Warm Analog-Filtered Inline-6 Turbo Engine & Exhaust Note, Authentic Turbo BOV Flutter,
// Exhaust Backfire Crackle, Rain / Wet-Tarmac Spray Hiss, Realistic Tire-Slip Scrub,
// Traffic Doppler Whoosh & Guardrail Scrape — ZERO cheap oscillator arpeggios or arcade beeps!

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export function createUndergroundAudio() {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;

  let initialized = false;
  let muted = false;
  let musicEnabled = true;

  // Continuous analog-filtered engine & acoustic wet-road nodes
  let engOsc1 = null;
  let engOsc2 = null;
  let engSub = null;
  let engFilter = null;
  let engWarmLPF = null;
  let engGain = null;

  let turboAirFilter = null;
  let turboAirGain = null;

  let tireScrubFilter = null;
  let tireScrubGain = null;

  let wetSprayFilter = null;
  let wetSprayGain = null;

  let nitroFilter = null;
  let nitroGain = null;
  let nitroSubOsc = null;
  let nitroSubGain = null;

  let noiseBuffer = null;

  // Google Flow Music (Lyria) studio stereo score with seamless equal-power crossfade loop
  const soundtrack = createLyriaSoundtrack({
    src: './assets/audio/redline-underground.mp3',
    volume: 0.58,
    label: 'Wangan Midnight · Lyria',
    autoStartOnGesture: true,
    bindHotkey: false, // synchronized centrally via Redline + Minimal HUD
  });

  function makePinkNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 2.5;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.28) * 1.25));
    }
    return buf;
  }

  function makeSaturationCurve(amount = 14) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * (1.2 + amount * 0.08));
    }
    return curve;
  }

  function ensureInit() {
    if (!muted && musicEnabled) {
      soundtrack.start();
    }
    if (initialized) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();
      noiseBuffer = makePinkNoiseBuffer(ctx);

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.70;
      masterGain.connect(ctx.destination);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.82;
      sfxGain.connect(masterGain);

      // --- 1. Warm Analog-Filtered 6-Speed Turbo Inline-6 Engine & Exhaust Note ---
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSaturationCurve(14);
      shaper.oversample = '2x';

      engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 340;
      engFilter.Q.value = 1.65;

      engWarmLPF = ctx.createBiquadFilter();
      engWarmLPF.type = 'lowpass';
      engWarmLPF.frequency.value = 1150;
      engWarmLPF.Q.value = 0.7;

      engGain = ctx.createGain();
      engGain.gain.value = 0.001;

      engOsc1 = ctx.createOscillator();
      engOsc1.type = 'sawtooth';
      engOsc1.frequency.value = 62;

      engOsc2 = ctx.createOscillator();
      engOsc2.type = 'triangle';
      engOsc2.frequency.value = 93; // warm fifth inline-6 exhaust resonance

      engSub = ctx.createOscillator();
      engSub.type = 'triangle';
      engSub.frequency.value = 31;

      const osc1Mix = ctx.createGain();
      osc1Mix.gain.value = 0.36;
      const osc2Mix = ctx.createGain();
      osc2Mix.gain.value = 0.30;
      const subMix = ctx.createGain();
      subMix.gain.value = 0.54;

      engOsc1.connect(osc1Mix).connect(shaper);
      engOsc2.connect(osc2Mix).connect(shaper);
      engSub.connect(subMix).connect(shaper);
      shaper.connect(engFilter).connect(engWarmLPF).connect(engGain).connect(sfxGain);

      engOsc1.start();
      engOsc2.start();
      engSub.start();

      // --- 2. Filtered Turbocharger Intake Spool Rush (pure bandpass air intake, zero shrill sine whine) ---
      const turboSrc = ctx.createBufferSource();
      turboSrc.buffer = noiseBuffer;
      turboSrc.loop = true;
      turboAirFilter = ctx.createBiquadFilter();
      turboAirFilter.type = 'bandpass';
      turboAirFilter.frequency.value = 2100;
      turboAirFilter.Q.value = 3.2;
      turboAirGain = ctx.createGain();
      turboAirGain.gain.value = 0.0;
      turboSrc.connect(turboAirFilter).connect(turboAirGain).connect(sfxGain);
      turboSrc.start();

      // --- 3. Rain & Wet Asphalt Tire Spray Hiss + Realistic Tire-Slip Scrub ---
      const spraySrc = ctx.createBufferSource();
      spraySrc.buffer = noiseBuffer;
      spraySrc.loop = true;
      wetSprayFilter = ctx.createBiquadFilter();
      wetSprayFilter.type = 'bandpass';
      wetSprayFilter.frequency.value = 1650;
      wetSprayFilter.Q.value = 0.65;
      wetSprayGain = ctx.createGain();
      wetSprayGain.gain.value = 0.0;
      spraySrc.connect(wetSprayFilter).connect(wetSprayGain).connect(sfxGain);
      spraySrc.start();

      const driftSrc = ctx.createBufferSource();
      driftSrc.buffer = noiseBuffer;
      driftSrc.loop = true;
      tireScrubFilter = ctx.createBiquadFilter();
      tireScrubFilter.type = 'bandpass';
      tireScrubFilter.frequency.value = 860;
      tireScrubFilter.Q.value = 3.4;
      tireScrubGain = ctx.createGain();
      tireScrubGain.gain.value = 0.0;
      driftSrc.connect(tireScrubFilter).connect(tireScrubGain).connect(sfxGain);
      driftSrc.start();

      // --- 4. Pressurized Nitrous Oxide (N2O) Jet Rush & Deep Exhaust Sub-Roar ---
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuffer;
      nitroSrc.loop = true;
      nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 2850;
      nitroFilter.Q.value = 1.4;
      nitroGain = ctx.createGain();
      nitroGain.gain.value = 0.0;
      nitroSrc.connect(nitroFilter).connect(nitroGain).connect(sfxGain);
      nitroSrc.start();

      nitroSubOsc = ctx.createOscillator();
      nitroSubOsc.type = 'triangle';
      nitroSubOsc.frequency.value = 50;
      const nSubFilt = ctx.createBiquadFilter();
      nSubFilt.type = 'lowpass';
      nSubFilt.frequency.value = 135;
      nitroSubGain = ctx.createGain();
      nitroSubGain.gain.value = 0.0;
      nitroSubOsc.connect(nSubFilt).connect(nitroSubGain).connect(sfxGain);
      nitroSubOsc.start();

      initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  // --- Authentic Turbo Blow-Off Valve ("psshh-tu-tu-tu!") Flutter ---
  function triggerTurboBOV(boostLevel = 0.85) {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(3400, now);
    filt.frequency.exponentialRampToValueAtTime(1450, now + 0.34);
    filt.Q.value = 3.8;

    const gain = ctx.createGain();
    const peak = Math.min(0.28, 0.11 + boostLevel * 0.18);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(peak * 0.22, now + 0.075);
    gain.gain.linearRampToValueAtTime(peak * 0.68, now + 0.105);
    gain.gain.exponentialRampToValueAtTime(peak * 0.16, now + 0.175);
    gain.gain.linearRampToValueAtTime(peak * 0.40, now + 0.205);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(filt).connect(gain).connect(sfxGain);
    src.start(now);
    src.stop(now + 0.38);
  }

  // --- Exhaust Backfire Crackle / Pop (Pure Filtered Combustion Burst) ---
  function triggerBackfire(intensity = 0.8) {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;

    const lowSrc = ctx.createBufferSource();
    lowSrc.buffer = noiseBuffer;
    const lowFilt = ctx.createBiquadFilter();
    lowFilt.type = 'lowpass';
    lowFilt.frequency.value = 185;
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.32 * intensity, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    lowSrc.connect(lowFilt).connect(oGain).connect(sfxGain);
    lowSrc.start(now);
    lowSrc.stop(now + 0.11);

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 560;
    filt.Q.value = 1.3;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28 * intensity, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    src.connect(filt).connect(nGain).connect(sfxGain);
    src.start(now);
    src.stop(now + 0.095);
  }

  // --- Traffic Doppler Whoosh on Near-Miss Pass ---
  function triggerTrafficWhoosh(pan = 0, speedRatio = 1.0) {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(820 * (0.7 + speedRatio * 0.5), now);
    filt.frequency.exponentialRampToValueAtTime(165, now + 0.28);
    filt.Q.value = 1.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, pan)), now);
      src.connect(filt).connect(gain).connect(panner).connect(sfxGain);
    } else {
      src.connect(filt).connect(gain).connect(sfxGain);
    }
    src.start(now);
    src.stop(now + 0.32);
  }

  // --- Guardrail Scrape / Metallic Deflection ---
  function triggerImpact(strength = 0.6) {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;

    const thudSrc = ctx.createBufferSource();
    thudSrc.buffer = noiseBuffer;
    const thudF = ctx.createBiquadFilter();
    thudF.type = 'lowpass';
    thudF.frequency.value = 150;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.42, 0.18 + strength * 0.28), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    thudSrc.connect(thudF).connect(g).connect(sfxGain);
    thudSrc.start(now);
    thudSrc.stop(now + 0.16);

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1320;
    bp.Q.value = 2.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(Math.min(0.24, strength * 0.22), now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(bp).connect(ng).connect(sfxGain);
    src.start(now);
    src.stop(now + 0.13);
  }

  // --- Subtle Mechanical / Pressurized Acoustic Cue (ZERO arcade oscillator beeps or boops!) ---
  function triggerChime(kind = 'rep') {
    if (!initialized || muted || !ctx || !noiseBuffer) return;
    if (kind === 'go') {
      // Crisp wastegate launch pressure release on GREEN!
      triggerTurboBOV(0.95);
      return;
    }
    if (kind === 'lap') {
      // Restrained aerodynamic gantry pass whoosh
      triggerTrafficWhoosh(0, 0.9);
    }
    // Countdown & REP popups stay whisper-quiet so Lyria score & turbo engine remain pure cinema
  }

  // --- Per-Frame Telemetry Update ---
  function update(telemetry) {
    const {
      rpmNorm = 0.2,
      throttle = 0,
      speedNorm = 0,
      driftIntensity = 0,
      nitro = 0,
      turboBoost = 0,
      activePlay = false
    } = telemetry;

    // Modulate Lyria studio soundtrack dynamics with race speed & N2O surge!
    soundtrack.setIntensity(
      activePlay ? Math.min(1.0, 0.48 + speedNorm * 0.36 + nitro * 0.18) : 0.42
    );

    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Warm analog-filtered inline-6 engine & exhaust growl
    const baseHz = 44 + rpmNorm * 168 + nitro * 20;
    engOsc1.frequency.setTargetAtTime(baseHz, now, 0.028);
    engOsc2.frequency.setTargetAtTime(baseHz * 1.502, now, 0.028);
    engSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.028);

    const cutHz = 210 + rpmNorm * 1120 + throttle * 640 + nitro * 480;
    engFilter.frequency.setTargetAtTime(cutHz, now, 0.035);
    const engineVol = activePlay ? (0.11 + throttle * 0.13 + rpmNorm * 0.10) : 0.045;
    engGain.gain.setTargetAtTime(engineVol, now, 0.045);

    // Filtered turbo intake spool rush
    turboAirFilter.frequency.setTargetAtTime(1850 + turboBoost * 1650 + rpmNorm * 580, now, 0.05);
    turboAirGain.gain.setTargetAtTime(activePlay ? turboBoost * 0.055 : 0.0, now, 0.05);

    // Rain & wet-tarmac spray hiss
    wetSprayFilter.frequency.setTargetAtTime(1250 + speedNorm * 950, now, 0.07);
    wetSprayGain.gain.setTargetAtTime(activePlay ? (0.035 + speedNorm * 0.115) : 0.028, now, 0.06);

    // Realistic wet-asphalt tire-slip scrub (pure acoustic bandpass rush, zero triangle screech beep!)
    const dAmt = activePlay ? driftIntensity : 0;
    tireScrubFilter.frequency.setTargetAtTime(680 + speedNorm * 440 + dAmt * 290, now, 0.045);
    tireScrubGain.gain.setTargetAtTime(dAmt * 0.25, now, 0.045);

    // Pressurized N2O afterburner roar
    const nAmt = activePlay ? nitro : 0;
    nitroFilter.frequency.setTargetAtTime(2400 + nAmt * 1550, now, 0.04);
    nitroGain.gain.setTargetAtTime(nAmt * 0.20, now, 0.04);
    nitroSubOsc.frequency.setTargetAtTime(48 + rpmNorm * 24, now, 0.04);
    nitroSubGain.gain.setTargetAtTime(nAmt * 0.16, now, 0.04);
  }

  function setMuted(m) {
    muted = !!m;
    soundtrack.setMuted(muted || !musicEnabled);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.70, ctx.currentTime, 0.03);
    }
    return muted;
  }

  function toggleMute() {
    ensureInit();
    return setMuted(!muted);
  }

  function toggleMusic() {
    ensureInit();
    musicEnabled = !musicEnabled;
    soundtrack.setMuted(muted || !musicEnabled);
    return musicEnabled;
  }

  return {
    unlock: ensureInit,
    update,
    triggerTurboBOV,
    triggerBackfire,
    triggerTrafficWhoosh,
    triggerImpact,
    triggerChime,
    toggleMute,
    toggleMusic,
    isMuted: () => muted,
    isMusicEnabled: () => musicEnabled,
    soundtrack
  };
}
