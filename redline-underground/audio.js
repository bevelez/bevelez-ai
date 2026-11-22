// REDLINE UNDERGROUND — Cassette No. 17
// Procedural Web Audio API Sound Engine:
// 6-Speed Turbocharged Inline-6/JDM Engine, Authentic Turbo Blow-Off Valve (BOV) Flutter,
// Exhaust Backfire Pops, Wet-Asphalt Drift Tire Howl, Pressurized N2O Hiss,
// Traffic Doppler Whooshes, Countdown/REP Chimes & 132 BPM Dark-Electro Breakbeat Track.

export function createUndergroundAudio() {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;

  let initialized = false;
  let muted = false;
  let musicEnabled = true;

  // Continuous engine & environment nodes
  let engOsc1 = null;
  let engOsc2 = null;
  let engSub = null;
  let engFilter = null;
  let engGain = null;

  let turboOsc = null;
  let turboGain = null;

  let tireHowlFilter = null;
  let tireHowlGain = null;
  let tireSquealOsc = null;
  let tireSquealGain = null;

  let wetSprayGain = null;

  let nitroFilter = null;
  let nitroGain = null;
  let nitroSubOsc = null;
  let nitroSubGain = null;

  let noiseBuffer = null;

  // 132 BPM Underground Dark-Electro Breakbeat Sequencer
  const BPM = 132;
  const STEP_SEC = 60 / BPM / 4; // 16th note
  let nextStepTime = 0;
  let stepIndex = 0;

  function makeNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function makeSaturationCurve(amount = 24) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  function ensureInit() {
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
      noiseBuffer = makeNoiseBuffer(ctx);

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.72;
      masterGain.connect(ctx.destination);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.85;
      sfxGain.connect(masterGain);

      musicGain = ctx.createGain();
      musicGain.gain.value = musicEnabled ? 0.42 : 0;
      musicGain.connect(masterGain);

      // --- 1. Screaming 6-Speed Turbocharged Tuner Engine ---
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSaturationCurve(18);
      shaper.oversample = '2x';

      engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 420;
      engFilter.Q.value = 3.2;

      engGain = ctx.createGain();
      engGain.gain.value = 0.001;

      engOsc1 = ctx.createOscillator();
      engOsc1.type = 'sawtooth';
      engOsc1.frequency.value = 65;

      engOsc2 = ctx.createOscillator();
      engOsc2.type = 'sawtooth';
      engOsc2.frequency.value = 98; // fifth harmonic growl

      engSub = ctx.createOscillator();
      engSub.type = 'triangle';
      engSub.frequency.value = 32.5;

      const osc1Mix = ctx.createGain();
      osc1Mix.gain.value = 0.42;
      const osc2Mix = ctx.createGain();
      osc2Mix.gain.value = 0.28;
      const subMix = ctx.createGain();
      subMix.gain.value = 0.48;

      engOsc1.connect(osc1Mix).connect(shaper);
      engOsc2.connect(osc2Mix).connect(shaper);
      engSub.connect(subMix).connect(shaper);
      shaper.connect(engFilter).connect(engGain).connect(sfxGain);

      engOsc1.start();
      engOsc2.start();
      engSub.start();

      // --- 2. Turbocharger Spool Whine ---
      turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 2400;
      turboGain = ctx.createGain();
      turboGain.gain.value = 0.0;
      turboOsc.connect(turboGain).connect(sfxGain);
      turboOsc.start();

      // --- 3. Wet Asphalt Road Spray + Drift Tire Howl ---
      const spraySrc = ctx.createBufferSource();
      spraySrc.buffer = noiseBuffer;
      spraySrc.loop = true;
      const sprayFilt = ctx.createBiquadFilter();
      sprayFilt.type = 'bandpass';
      sprayFilt.frequency.value = 1850;
      sprayFilt.Q.value = 0.7;
      wetSprayGain = ctx.createGain();
      wetSprayGain.gain.value = 0.0;
      spraySrc.connect(sprayFilt).connect(wetSprayGain).connect(sfxGain);
      spraySrc.start();

      const driftSrc = ctx.createBufferSource();
      driftSrc.buffer = noiseBuffer;
      driftSrc.loop = true;
      tireHowlFilter = ctx.createBiquadFilter();
      tireHowlFilter.type = 'bandpass';
      tireHowlFilter.frequency.value = 980;
      tireHowlFilter.Q.value = 5.5;
      tireHowlGain = ctx.createGain();
      tireHowlGain.gain.value = 0.0;
      driftSrc.connect(tireHowlFilter).connect(tireHowlGain).connect(sfxGain);
      driftSrc.start();

      tireSquealOsc = ctx.createOscillator();
      tireSquealOsc.type = 'triangle';
      tireSquealOsc.frequency.value = 840;
      tireSquealGain = ctx.createGain();
      tireSquealGain.gain.value = 0.0;
      tireSquealOsc.connect(tireSquealGain).connect(sfxGain);
      tireSquealOsc.start();

      // --- 4. Pressurized Nitrous Oxide (N2O) Jet & Sub-Roar ---
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuffer;
      nitroSrc.loop = true;
      nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 3400;
      nitroFilter.Q.value = 1.6;
      nitroGain = ctx.createGain();
      nitroGain.gain.value = 0.0;
      nitroSrc.connect(nitroFilter).connect(nitroGain).connect(sfxGain);
      nitroSrc.start();

      nitroSubOsc = ctx.createOscillator();
      nitroSubOsc.type = 'sawtooth';
      nitroSubOsc.frequency.value = 54;
      const nSubFilt = ctx.createBiquadFilter();
      nSubFilt.type = 'lowpass';
      nSubFilt.frequency.value = 160;
      nitroSubGain = ctx.createGain();
      nitroSubGain.gain.value = 0.0;
      nitroSubOsc.connect(nSubFilt).connect(nitroSubGain).connect(sfxGain);
      nitroSubOsc.start();

      nextStepTime = ctx.currentTime + 0.08;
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
    filt.frequency.setValueAtTime(3900, now);
    filt.frequency.exponentialRampToValueAtTime(1650, now + 0.34);
    filt.Q.value = 4.4;

    const gain = ctx.createGain();
    const peak = Math.min(0.32, 0.12 + boostLevel * 0.22);
    // Classic JDM compressor surge flutter envelope (3 crisp pulses!)
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(peak * 0.22, now + 0.075);
    gain.gain.linearRampToValueAtTime(peak * 0.72, now + 0.105);
    gain.gain.exponentialRampToValueAtTime(peak * 0.16, now + 0.175);
    gain.gain.linearRampToValueAtTime(peak * 0.44, now + 0.205);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(filt).connect(gain).connect(sfxGain);
    src.start(now);
    src.stop(now + 0.38);
  }

  // --- Exhaust Backfire Crackle / Pop ---
  function triggerBackfire(intensity = 0.8) {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;

    // Low exhaust thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.095);
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.28 * intensity, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(oGain).connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // Sharp exhaust crackle pop
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 620;
    filt.Q.value = 1.4;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.30 * intensity, now);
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
    filt.frequency.setValueAtTime(860 * (0.7 + speedRatio * 0.5), now);
    filt.frequency.exponentialRampToValueAtTime(175, now + 0.28);
    filt.Q.value = 2.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.06);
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

  // --- Guardrail Scrape / Bumper Impact ---
  function triggerImpact(strength = 0.6) {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.4, 0.16 + strength * 0.28), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);

    // Metallic crunch
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 2.5;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(Math.min(0.24, strength * 0.22), now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(bp).connect(ng).connect(sfxGain);
    src.start(now);
    src.stop(now + 0.13);
  }

  // --- Countdown Beep / Style REP Chime / Underglow Click ---
  function triggerChime(kind = 'rep') {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.connect(g).connect(sfxGain);

    if (kind === 'countdown') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (kind === 'go') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046, now + 0.08);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.start(now);
      osc.stop(now + 0.38);
    } else if (kind === 'lap') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.3, now);
      osc.frequency.setValueAtTime(880, now + 0.09);
      osc.frequency.setValueAtTime(1174.6, now + 0.18);
      g.gain.setValueAtTime(0.20, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.47);
    } else {
      // Crisp underground REP neon synth blip
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  // --- 132 BPM Dark-Electro Underground Breakbeat Track Scheduler ---
  // D Phrygian / D Minor underground street racing progression
  const BASS_NOTES = [
    36.71, 36.71, 0, 36.71,  43.65, 0, 36.71, 0,
    38.89, 38.89, 0, 43.65,  48.99, 0, 43.65, 32.70
  ];
  const ARP_NOTES = [
    293.66, 349.23, 440.00, 349.23,  311.13, 440.00, 523.25, 440.00,
    293.66, 392.00, 440.00, 587.33,  523.25, 440.00, 349.23, 311.13
  ];

  function scheduleMusicStep(t, step) {
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;

    // 1. Syncopated Underground Breakbeat Kick (steps 0, 6, 10 + occasional 14)
    if (s16 === 0 || s16 === 6 || s16 === 10 || (bar === 3 && s16 === 14)) {
      const kOsc = ctx.createOscillator();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(135, t);
      kOsc.frequency.exponentialRampToValueAtTime(36, t + 0.11);
      const kGain = ctx.createGain();
      kGain.gain.setValueAtTime(0.62, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      kOsc.connect(kGain).connect(musicGain);
      kOsc.start(t);
      kOsc.stop(t + 0.19);
    }

    // 2. Crisp Breakbeat Snare (steps 4, 12)
    if (s16 === 4 || s16 === 12) {
      const sSrc = ctx.createBufferSource();
      sSrc.buffer = noiseBuffer;
      const sFilt = ctx.createBiquadFilter();
      sFilt.type = 'highpass';
      sFilt.frequency.value = 1100;
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.32, t);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      sSrc.connect(sFilt).connect(sGain).connect(musicGain);
      sSrc.start(t);
      sSrc.stop(t + 0.14);

      const sBody = ctx.createOscillator();
      sBody.type = 'triangle';
      sBody.frequency.setValueAtTime(210, t);
      sBody.frequency.exponentialRampToValueAtTime(115, t + 0.06);
      const sbG = ctx.createGain();
      sbG.gain.setValueAtTime(0.24, t);
      sbG.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      sBody.connect(sbG).connect(musicGain);
      sBody.start(t);
      sBody.stop(t + 0.09);
    }

    // 3. Driving 16th Hi-Hats
    if (s16 % 2 === 0 || s16 === 15) {
      const hSrc = ctx.createBufferSource();
      hSrc.buffer = noiseBuffer;
      const hFilt = ctx.createBiquadFilter();
      hFilt.type = 'highpass';
      hFilt.frequency.value = 6800;
      const hGain = ctx.createGain();
      const open = s16 === 2 || s16 === 14;
      hGain.gain.setValueAtTime(open ? 0.11 : 0.065, t);
      hGain.gain.exponentialRampToValueAtTime(0.001, t + (open ? 0.095 : 0.038));
      hSrc.connect(hFilt).connect(hGain).connect(musicGain);
      hSrc.start(t);
      hSrc.stop(t + 0.11);
    }

    // 4. Gritty Dark-Electro Acid Bassline
    const bassHz = BASS_NOTES[s16] * (bar === 2 ? 1.189 : 1.0); // shift up minor third on bar 3
    if (bassHz > 0) {
      const bOsc = ctx.createOscillator();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(bassHz, t);
      const bFilt = ctx.createBiquadFilter();
      bFilt.type = 'lowpass';
      bFilt.frequency.setValueAtTime(640, t);
      bFilt.frequency.exponentialRampToValueAtTime(160, t + STEP_SEC * 1.4);
      bFilt.Q.value = 4.2;
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.28, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + STEP_SEC * 1.6);
      bOsc.connect(bFilt).connect(bGain).connect(musicGain);
      bOsc.start(t);
      bOsc.stop(t + STEP_SEC * 1.7);
    }

    // 5. Cyber Midnight Arpeggio Lead (enters gently on bars 1-3)
    if (bar !== 0 || s16 % 2 === 0) {
      const arpHz = ARP_NOTES[s16];
      const aOsc = ctx.createOscillator();
      aOsc.type = 'square';
      aOsc.frequency.setValueAtTime(arpHz, t);
      const aFilt = ctx.createBiquadFilter();
      aFilt.type = 'lowpass';
      aFilt.frequency.setValueAtTime(1750 + bar * 320, t);
      aFilt.frequency.exponentialRampToValueAtTime(420, t + STEP_SEC * 0.9);
      aFilt.Q.value = 3.0;
      const aGain = ctx.createGain();
      aGain.gain.setValueAtTime(0.068, t);
      aGain.gain.exponentialRampToValueAtTime(0.001, t + STEP_SEC * 0.95);
      aOsc.connect(aFilt).connect(aGain).connect(musicGain);
      aOsc.start(t);
      aOsc.stop(t + STEP_SEC);
    }
  }

  // --- Per-Frame Telemetry Update ---
  function update(telemetry) {
    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const {
      rpmNorm = 0.2,    // 0..1 (1200..8400 RPM)
      throttle = 0,     // 0..1
      speedNorm = 0,    // 0..1
      driftIntensity = 0, // 0..1
      nitro = 0,        // 0..1
      turboBoost = 0,   // 0..1
      activePlay = false
    } = telemetry;

    // Engine pitch & harmonic filter
    const baseHz = 46 + rpmNorm * 198 + nitro * 24;
    engOsc1.frequency.setTargetAtTime(baseHz, now, 0.025);
    engOsc2.frequency.setTargetAtTime(baseHz * 1.503, now, 0.025);
    engSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.025);

    const cutHz = 280 + rpmNorm * 1650 + throttle * 950 + nitro * 650;
    engFilter.frequency.setTargetAtTime(cutHz, now, 0.03);
    const engineVol = activePlay ? (0.14 + throttle * 0.16 + rpmNorm * 0.12) : 0.06;
    engGain.gain.setTargetAtTime(engineVol, now, 0.04);

    // Turbo spool whine
    turboOsc.frequency.setTargetAtTime(2150 + turboBoost * 3650 + rpmNorm * 850, now, 0.04);
    turboGain.gain.setTargetAtTime(activePlay ? turboBoost * 0.048 : 0.0, now, 0.05);

    // Wet road tire spray hiss
    wetSprayGain.gain.setTargetAtTime(activePlay ? speedNorm * 0.11 : 0.02, now, 0.06);

    // Wet-asphalt drift tire howl & screech
    const dAmt = activePlay ? driftIntensity : 0;
    tireHowlFilter.frequency.setTargetAtTime(760 + speedNorm * 580 + dAmt * 320, now, 0.04);
    tireHowlGain.gain.setTargetAtTime(dAmt * 0.24, now, 0.04);
    tireSquealOsc.frequency.setTargetAtTime(790 + dAmt * 180 + speedNorm * 120, now, 0.05);
    tireSquealGain.gain.setTargetAtTime(dAmt * 0.036, now, 0.04);

    // Pressurized N2O roar
    const nAmt = activePlay ? nitro : 0;
    nitroFilter.frequency.setTargetAtTime(2800 + nAmt * 1800, now, 0.04);
    nitroGain.gain.setTargetAtTime(nAmt * 0.22, now, 0.04);
    nitroSubOsc.frequency.setTargetAtTime(52 + rpmNorm * 28, now, 0.04);
    nitroSubGain.gain.setTargetAtTime(nAmt * 0.20, now, 0.04);

    // Schedule dark-electro 132 BPM breakbeat steps ahead
    if (musicEnabled && !muted) {
      if (nextStepTime < now - 0.3) nextStepTime = now + 0.04;
      while (nextStepTime < now + 0.14) {
        scheduleMusicStep(nextStepTime, stepIndex);
        stepIndex++;
        nextStepTime += STEP_SEC;
      }
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.03);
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
    if (musicGain && ctx) {
      musicGain.gain.setTargetAtTime(musicEnabled ? 0.42 : 0, ctx.currentTime, 0.05);
    }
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
    isMusicEnabled: () => musicEnabled
  };
}
