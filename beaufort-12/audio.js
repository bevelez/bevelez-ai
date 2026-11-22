// Procedural Web Audio Storm, Hydrofoil Turbine, Rain-on-Glass, Wiper Thump & VHF Rescue Audio
// Zero external audio files — 100% real-time Web Audio API synthesis.

export function createBeaufortAudio(options = {}) {
  const isLabOnly = Boolean(options.labOnly);

  let ctx = null;
  let masterGain = null;
  let cockpitFilter = null;
  let noiseBuffer = null;

  // Continuous bed nodes
  let oceanGain = null;
  let oceanFilter = null;
  let hissGain = null;
  let hissFilter = null;
  let rainGain = null;
  let turbineGain = null;
  let turbineFilter = null;
  let osc1 = null;
  let osc2 = null;
  let foilSingOsc = null;
  let foilSingGain = null;

  let initialized = false;
  let muted = Boolean(options.startMuted);
  let vhfCooldown = 0;

  function createNoiseBuffer(audioCtx) {
    const sampleRate = audioCtx.sampleRate;
    const len = sampleRate * 3;
    const buf = audioCtx.createBuffer(2, len, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      // Pink-weighted noise via Paul Kellet 7-pole approximation
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
        b6 = white * 0.115926;
      }
    }
    return buf;
  }

  function initGraph() {
    if (initialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    noiseBuffer = createNoiseBuffer(ctx);

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.72;
    masterGain.connect(ctx.destination);

    // Master exterior/cockpit timbre filter (slightly muffles outdoor storm when inside cabin!)
    cockpitFilter = ctx.createBiquadFilter();
    cockpitFilter.type = 'lowpass';
    cockpitFilter.frequency.value = 16000;
    cockpitFilter.Q.value = 0.6;
    cockpitFilter.connect(masterGain);

    // 1. Roaring Ocean Swell & Storm Gale Bed
    const oceanSrc = ctx.createBufferSource();
    oceanSrc.buffer = noiseBuffer;
    oceanSrc.loop = true;
    oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 340;
    oceanFilter.Q.value = 0.9;
    oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.24;
    oceanSrc.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(cockpitFilter);
    oceanSrc.start();

    // 2. Windshield Rain Patter (bypasses cockpit muffle so rain stays crisp on glass!)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;
    const rainBP = ctx.createBiquadFilter();
    rainBP.type = 'bandpass';
    rainBP.frequency.value = 3400;
    rainBP.Q.value = 0.75;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;
    rainSrc.connect(rainBP);
    rainBP.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    if (!isLabOnly) {
      // 3. Hull-Water Hydrodynamic Spray Hiss
      const hissSrc = ctx.createBufferSource();
      hissSrc.buffer = noiseBuffer;
      hissSrc.loop = true;
      hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'bandpass';
      hissFilter.frequency.value = 1350;
      hissFilter.Q.value = 0.65;
      hissGain = ctx.createGain();
      hissGain.gain.value = 0.0;
      hissSrc.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(cockpitFilter);
      hissSrc.start();

      // 4. Twin Waterjet Turbine & Hydrofoil Singing Hum
      turbineFilter = ctx.createBiquadFilter();
      turbineFilter.type = 'lowpass';
      turbineFilter.frequency.value = 380;
      turbineFilter.Q.value = 2.4;
      turbineGain = ctx.createGain();
      turbineGain.gain.value = 0.0;

      osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 62;

      osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 93;

      osc1.connect(turbineFilter);
      osc2.connect(turbineFilter);
      turbineFilter.connect(turbineGain);
      turbineGain.connect(cockpitFilter);
      osc1.start();
      osc2.start();

      // Subtle high-harmonic foil singing resonance at 50+ kts
      foilSingOsc = ctx.createOscillator();
      foilSingOsc.type = 'sine';
      foilSingOsc.frequency.value = 420;
      foilSingGain = ctx.createGain();
      foilSingGain.gain.value = 0.0;
      foilSingOsc.connect(foilSingGain);
      foilSingGain.connect(masterGain);
      foilSingOsc.start();
    }

    initialized = true;
  }

  function unlock() {
    if (!initialized) initGraph();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.05);
    }
  }

  function toggleMute() {
    if (!initialized) unlock();
    setMuted(!muted);
    return muted;
  }

  function update(dt, state = {}) {
    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const storm = state.stormIntensity ?? 0.7;
    const speedKts = state.speedKts ?? 0;
    const speedNorm = Math.min(1.2, speedKts / 68);
    const boost = state.boostFactor ?? 0;
    const inWater = state.inWater !== undefined ? state.inWater : 1;
    const isCockpit = Boolean(state.isCockpit);
    const lensRain = state.lensRain ?? 0;

    // Subtle interior cockpit acoustic isolation vs open chase air
    cockpitFilter.frequency.setTargetAtTime(isCockpit ? 2100 : 15000, now, 0.12);

    // Ocean & wind swell roar
    const waveMod = 1.0 + 0.18 * Math.sin(now * 0.65);
    oceanFilter.frequency.setTargetAtTime((240 + storm * 480 + speedNorm * 220) * waveMod, now, 0.15);
    oceanGain.gain.setTargetAtTime(0.14 + storm * 0.24 + (1 - inWater) * 0.06, now, 0.12);

    // Windshield rain patter
    rainGain.gain.setTargetAtTime(lensRain * (isCockpit ? 0.16 : 0.09), now, 0.10);

    if (!isLabOnly && hissGain && turbineGain) {
      // Hull hiss cuts out cleanly when launching airborne off 6m crests!
      const targetHiss = inWater * (0.04 + speedNorm * 0.22 + boost * 0.14);
      hissGain.gain.setTargetAtTime(targetHiss, now, 0.06);
      hissFilter.frequency.setTargetAtTime(900 + speedNorm * 1650 + boost * 900, now, 0.08);

      // Twin waterjet turbine pitch & harmonic growl
      const baseHz = 48 + speedNorm * 72 + boost * 42;
      osc1.frequency.setTargetAtTime(baseHz, now, 0.06);
      osc2.frequency.setTargetAtTime(baseHz * 1.503, now, 0.06);
      turbineFilter.frequency.setTargetAtTime(220 + speedNorm * 680 + boost * 950, now, 0.08);
      turbineGain.gain.setTargetAtTime(0.035 + speedNorm * 0.075 + boost * 0.065, now, 0.08);

      // High-speed foil resonance hum (> 35 kts in water)
      const sing = inWater * Math.max(0, speedNorm - 0.45) * 0.022;
      foilSingOsc.frequency.setTargetAtTime(340 + speedNorm * 260 + boost * 110, now, 0.09);
      foilSingGain.gain.setTargetAtTime(sing, now, 0.09);

      // Periodic VHF rescue distress ping while active rescue flare is live
      if (state.activeGame && state.flareDist !== undefined) {
        vhfCooldown -= dt;
        if (vhfCooldown <= 0) {
          triggerVhfPing(state.flareDist);
          vhfCooldown = Math.max(1.3, Math.min(4.2, 1.2 + state.flareDist / 135));
        }
      }
    }
  }

  function triggerThunder(distMeters = 420) {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const delay = Math.min(0.85, Math.max(0.05, distMeters / 680));
    const start = ctx.currentTime + delay;

    // 1. Sharp sky-crack burst
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = noiseBuffer;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(620, start);
    crackFilter.frequency.exponentialRampToValueAtTime(95, start + 0.55);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.001, start);
    crackGain.gain.linearRampToValueAtTime(0.55, start + 0.03);
    crackGain.gain.exponentialRampToValueAtTime(0.001, start + 0.85);
    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(masterGain);
    crackSrc.start(start);
    crackSrc.stop(start + 0.9);

    // 2. Deep rolling sub-bass storm echo
    const rollSrc = ctx.createBufferSource();
    rollSrc.buffer = noiseBuffer;
    const rollFilter = ctx.createBiquadFilter();
    rollFilter.type = 'lowpass';
    rollFilter.frequency.setValueAtTime(160, start + 0.05);
    rollFilter.frequency.exponentialRampToValueAtTime(48, start + 2.8);
    const rollGain = ctx.createGain();
    rollGain.gain.setValueAtTime(0.001, start);
    rollGain.gain.linearRampToValueAtTime(0.85, start + 0.14);
    rollGain.gain.setTargetAtTime(0.28, start + 0.5, 0.35);
    rollGain.gain.exponentialRampToValueAtTime(0.001, start + 3.0);
    rollSrc.connect(rollFilter);
    rollFilter.connect(rollGain);
    rollGain.connect(masterGain);
    rollSrc.start(start);
    rollSrc.stop(start + 3.1);
  }

  function triggerWiperThump() {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;

    // Low mechanical solenoid thump at end of wiper sweep
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(92, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(34, now + 0.09);
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.14, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(masterGain);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.11);

    // Brief rubber-blade glass swoosh
    const swooSrc = ctx.createBufferSource();
    swooSrc.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.linearRampToValueAtTime(750, now + 0.24);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    swooSrc.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    swooSrc.start(now);
    swooSrc.stop(now + 0.28);
  }

  function triggerSplash(strength = 0.7, isCleanSlope = false) {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;
    const s = Math.min(1.2, Math.max(0.2, strength));

    // Heavy bass hydrodynamic impact
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.32 * s, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    sub.connect(subG);
    subG.connect(masterGain);
    sub.start(now);
    sub.stop(now + 0.26);

    // Spray roar burst
    const spSrc = ctx.createBufferSource();
    spSrc.buffer = noiseBuffer;
    const spF = ctx.createBiquadFilter();
    spF.type = 'bandpass';
    spF.frequency.setValueAtTime(1600, now);
    spF.frequency.exponentialRampToValueAtTime(420, now + 0.55);
    const spG = ctx.createGain();
    spG.gain.setValueAtTime(0.36 * s, now);
    spG.gain.exponentialRampToValueAtTime(0.001, now + 0.60);
    spSrc.connect(spF);
    spF.connect(spG);
    spG.connect(cockpitFilter);
    spSrc.start(now);
    spSrc.stop(now + 0.62);

    // Shimmering positive harmonic confirm on clean slope-matched landing!
    if (isCleanSlope) {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = freq;
        const g = ctx.createGain();
        const t0 = now + idx * 0.045;
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.08, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
        o.connect(g);
        g.connect(masterGain);
        o.start(t0);
        o.stop(t0 + 0.36);
      });
    }
  }

  function triggerVhfPing(distMeters = 300) {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;
    const prox = Math.max(0.15, Math.min(1.0, 1.0 - distMeters / 480));

    // Crisp marine emergency EPIRB beacon double-pip
    [0, 0.14].forEach((off) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(1240 + prox * 280, now + off);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime(0.032 * (0.4 + prox * 0.8), now + off + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.095);
      o.connect(g);
      g.connect(masterGain);
      o.start(now + off);
      o.stop(now + off + 0.11);
    });
  }

  function triggerRescueComplete(chain = 1) {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;
    const shift = Math.min(1.4, 1.0 + (chain - 1) * 0.06);
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((f, idx) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f * shift;
      const g = ctx.createGain();
      const t0 = now + idx * 0.055;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.13, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.65);
      o.connect(g);
      g.connect(masterGain);
      o.start(t0);
      o.stop(t0 + 0.68);
    });
  }

  function triggerCollision() {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;

    // Metallic hull-on-container crunch
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(145, now);
    o.frequency.exponentialRampToValueAtTime(38, now + 0.32);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 320;
    f.Q.value = 2.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    o.connect(f);
    f.connect(g);
    g.connect(masterGain);
    o.start(now);
    o.stop(now + 0.38);

    // High metallic ring burst
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = noiseBuffer;
    const nf = ctx.createBiquadFilter();
    nf.type = 'highpass';
    nf.frequency.value = 1800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    nSrc.connect(nf);
    nf.connect(ng);
    ng.connect(masterGain);
    nSrc.start(now);
    nSrc.stop(now + 0.26);
  }

  function triggerRipplePlink() {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(240 + Math.random() * 140, now);
    o.frequency.exponentialRampToValueAtTime(580, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    o.connect(g);
    g.connect(masterGain);
    o.start(now);
    o.stop(now + 0.18);
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted: () => muted,
    update,
    triggerThunder,
    triggerWiperThump,
    triggerSplash,
    triggerVhfPing,
    triggerRescueComplete,
    triggerCollision,
    triggerRipplePlink
  };
}
