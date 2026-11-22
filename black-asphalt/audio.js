// BLACK ASPHALT: WRECKAGE — Procedural Web Audio Soundscape
// Throaty Turbo-V8 Engine + Nitro Spool, Slip-Angle Tire Screech <-> Hydroplane Spray Hiss,
// Dual Hood Flak Autocannons, Metallic Crash Crunch, Concrete Pillar Shatter, Storm Rain/Thunder,
// and Brooding Industrial Combat Pulse.

function makeDistortionCurve(amount = 28) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export function createAsphaltAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let muted = false;
  let initialized = false;

  // Continuous synthesis nodes
  let v8OscA = null;
  let v8OscB = null;
  let v8Sub = null;
  let v8Filter = null;
  let v8Gain = null;

  let turboOsc = null;
  let turboGain = null;

  let screechFilter = null;
  let screechGain = null;

  let sprayFilter = null;
  let sprayGain = null;

  let rainFilter = null;
  let rainGain = null;

  // Industrial combat pulse sequencer
  let beatAccum = 0;
  let beatStep = 0;

  function init() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0.0 : 0.72;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;
    master.connect(comp);
    comp.connect(ctx.destination);

    // Pre-generate 2.5s reusable white noise buffer
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.5);
    noiseBuf = ctx.createBuffer(1, len, sr);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // --- 1. Throaty Turbo-V8 Engine ---
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDistortionCurve(22);
    shaper.oversample = '2x';

    v8Filter = ctx.createBiquadFilter();
    v8Filter.type = 'lowpass';
    v8Filter.frequency.value = 260;
    v8Filter.Q.value = 2.8;

    v8Gain = ctx.createGain();
    v8Gain.gain.value = 0.0;

    v8OscA = ctx.createOscillator();
    v8OscA.type = 'sawtooth';
    v8OscA.frequency.value = 54;

    v8OscB = ctx.createOscillator();
    v8OscB.type = 'sawtooth';
    v8OscB.frequency.value = 81;

    v8Sub = ctx.createOscillator();
    v8Sub.type = 'triangle';
    v8Sub.frequency.value = 27;

    const mixV8 = ctx.createGain();
    mixV8.gain.value = 0.38;
    v8OscA.connect(mixV8);
    v8OscB.connect(mixV8);
    v8Sub.connect(mixV8);
    mixV8.connect(shaper);
    shaper.connect(v8Filter);
    v8Filter.connect(v8Gain);
    v8Gain.connect(master);

    v8OscA.start();
    v8OscB.start();
    v8Sub.start();

    // --- 2. Turbocharger Spool Whine (Nitro Ram) ---
    turboOsc = ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 1400;
    turboGain = ctx.createGain();
    turboGain.gain.value = 0.0;
    turboOsc.connect(turboGain);
    turboGain.connect(master);
    turboOsc.start();

    // --- 3. Slip-Angle Dry/Damp Tire Screech ---
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noiseBuf;
    screechSrc.loop = true;
    screechFilter = ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1150;
    screechFilter.Q.value = 9.5;
    screechGain = ctx.createGain();
    screechGain.gain.value = 0.0;
    screechSrc.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(master);
    screechSrc.start();

    // --- 4. Hydroplane Water-Spray Hiss ---
    const spraySrc = ctx.createBufferSource();
    spraySrc.buffer = noiseBuf;
    spraySrc.loop = true;
    sprayFilter = ctx.createBiquadFilter();
    sprayFilter.type = 'bandpass';
    sprayFilter.frequency.value = 2400;
    sprayFilter.Q.value = 1.1;
    sprayGain = ctx.createGain();
    sprayGain.gain.value = 0.0;
    spraySrc.connect(sprayFilter);
    sprayFilter.connect(sprayGain);
    sprayGain.connect(master);
    spraySrc.start();

    // --- 5. Ambient Nocturnal Rainstorm Curtain ---
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1650;
    rainFilter.Q.value = 0.65;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.06;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();

    initialized = true;
  }

  function setMuted(flag) {
    muted = !!flag;
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0.0 : 0.72, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function toggleMute() {
    init();
    return setMuted(!muted);
  }

  // --- Industrial Combat Pulse Step ---
  function triggerIndustrialStep(step, intensity, isBoss) {
    if (!ctx || !master || muted || intensity < 0.05) return;
    const now = ctx.currentTime;
    const subStep = step % 8;

    // Deep industrial sub-kick on 0, 4 (and syncopated 6 on boss wave)
    if (subStep === 0 || subStep === 4 || (isBoss && subStep === 6)) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isBoss ? 105 : 92, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
      g.gain.setValueAtTime(0.20 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    // Metallic industrial hi-hat / snare grit on 2 & 6
    if (subStep === 2 || subStep === 6) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'highpass';
      bp.frequency.value = subStep === 2 ? 2400 : 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.065 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(now, Math.random() * 1.2, 0.1);
    }

    // Dark reese-bass industrial drone stab on 0 & 3
    if (subStep === 0 || subStep === 3 || subStep === 5) {
      const notes = isBoss ? [46.25, 49.0, 43.65, 55.0] : [41.2, 41.2, 46.25, 38.89];
      const freq = notes[Math.floor(step / 8) % notes.length];
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(260 + (isBoss ? 120 : 0), now);
      flt.frequency.exponentialRampToValueAtTime(95, now + 0.22);
      g.gain.setValueAtTime(0.085 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(flt);
      flt.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  }

  // --- Continuous Telemetry Modulation ---
  function update(dt, state) {
    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const isPlaying = state.mode === 'playing';
    const spd = Math.max(0, state.speedMph || 0);
    const slip = Math.max(0, state.slipSpeed || 0);
    const puddle = Math.max(0, Math.min(1, state.puddle || 0));
    const nitro = state.nitroActive ? 1.0 : 0.0;
    const wet = Math.max(0.4, Math.min(1.0, state.wetness || 0.5));

    // Simulated 5-speed V8 gear sweep for throaty realistic rev cadence
    const gearWidth = 24;
    const gearFrac = (spd % gearWidth) / gearWidth;
    const rpmBase = 48 + Math.min(96, spd * 0.62) + gearFrac * 26 + nitro * 36;
    const engineVol = isPlaying ? (0.14 + Math.min(0.16, spd * 0.0018) + nitro * 0.09) : 0.055;

    v8OscA.frequency.setTargetAtTime(rpmBase, now, 0.04);
    v8OscB.frequency.setTargetAtTime(rpmBase * 1.498, now, 0.04);
    v8Sub.frequency.setTargetAtTime(rpmBase * 0.5, now, 0.04);
    v8Filter.frequency.setTargetAtTime(210 + spd * 5.2 + nitro * 520, now, 0.05);
    v8Gain.gain.setTargetAtTime(engineVol, now, 0.06);

    // High-pitched turbocharger whine during Nitro Ram
    turboOsc.frequency.setTargetAtTime(1150 + spd * 11 + nitro * 980, now, 0.05);
    turboGain.gain.setTargetAtTime(isPlaying ? nitro * 0.075 : 0.0, now, 0.06);

    // Tire Screech (dry/damp) <-> Hydroplane Water Spray Hiss (puddles)
    const drySlip = Math.max(0, Math.min(1, (slip - 3.2) / 11.0)) * (1.0 - puddle * 0.78);
    screechFilter.frequency.setTargetAtTime(920 + Math.min(900, slip * 55), now, 0.04);
    screechGain.gain.setTargetAtTime(isPlaying ? drySlip * 0.16 : 0.0, now, 0.04);

    const hydroAmt = puddle * Math.min(1.0, spd / 55.0) * (0.45 + Math.min(0.85, slip / 10.0));
    sprayFilter.frequency.setTargetAtTime(1500 + spd * 18, now, 0.05);
    sprayGain.gain.setTargetAtTime((isPlaying ? 0.24 : 0.08) * hydroAmt, now, 0.05);

    // Ambient rainstorm downpour bed
    rainGain.gain.setTargetAtTime(0.05 + wet * 0.11, now, 0.25);
    rainFilter.frequency.setTargetAtTime(1400 + wet * 750, now, 0.25);

    // Industrial 118 BPM pulse during active combat
    if (isPlaying) {
      const stepDur = 60 / 118 / 2; // 8th-note steps
      beatAccum += dt;
      if (beatAccum >= stepDur) {
        beatAccum -= stepDur;
        triggerIndustrialStep(beatStep++, 0.65 + (state.wave === 3 ? 0.35 : 0), state.wave === 3);
      }
    }
  }

  // --- One-Shot Combat SFX ---
  function playFlak(barrel = 0) {
    if (!ctx || ctx.state !== 'running' || !master || muted) return;
    const now = ctx.currentTime;

    // Mechanical breach thump
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(barrel === 0 ? 195 : 182, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.065);
    og.gain.setValueAtTime(0.24, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(og);
    og.connect(master);
    osc.start(now);
    osc.stop(now + 0.08);

    // Crisp autocannon crack
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = barrel === 0 ? 1850 : 2100;
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(master);
    src.start(now, Math.random() * 1.4, 0.08);
  }

  function playCrash(intensity = 0.8) {
    if (!ctx || ctx.state !== 'running' || !master || muted) return;
    const now = ctx.currentTime;
    const k = Math.max(0.2, Math.min(1.0, intensity));

    // Low-end kinetic body impact thud
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110 + k * 45, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.24);
    sg.gain.setValueAtTime(0.45 * k, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sub.connect(sg);
    sg.connect(master);
    sub.start(now);
    sub.stop(now + 0.30);

    // Sheet-metal crunch & shear burst
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(880 + k * 650, now);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.28);
    bp.Q.value = 2.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.38 * k, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(master);
    src.start(now, Math.random(), 0.32);
  }

  function playPillarShatter() {
    if (!ctx || ctx.state !== 'running' || !master || muted) return;
    playCrash(1.0);
    const now = ctx.currentTime;

    // Cascading concrete rubble crackles
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.065 + Math.random() * 0.025;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 620 - i * 95;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28 * (1 - i * 0.18), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      src.connect(lp);
      lp.connect(g);
      g.connect(master);
      src.start(t, Math.random(), 0.24);
    }
  }

  function playWreckExplosion(isBoss = false) {
    if (!ctx || ctx.state !== 'running' || !master || muted) return;
    playPillarShatter();
    const now = ctx.currentTime;
    const dur = isBoss ? 1.15 : 0.72;

    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(isBoss ? 78 : 92, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    sg.gain.setValueAtTime(isBoss ? 0.52 : 0.38, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    sub.connect(lp);
    lp.connect(sg);
    sg.connect(master);
    sub.start(now);
    sub.stop(now + dur + 0.05);
  }

  function playOvercharge() {
    if (!ctx || ctx.state !== 'running' || !master || muted) return;
    const now = ctx.currentTime;
    [440, 659.25, 880].forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  function playThunder() {
    if (!ctx || ctx.state !== 'running' || !master || muted) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);
    lp.frequency.exponentialRampToValueAtTime(65, now + 1.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.38, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
    src.connect(lp);
    lp.connect(g);
    g.connect(master);
    src.start(now, 0, 1.6);
  }

  return {
    init,
    toggleMute,
    isMuted: () => muted,
    update,
    playFlak,
    playCrash,
    playPillarShatter,
    playWreckExplosion,
    playOvercharge,
    playThunder
  };
}
