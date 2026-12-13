// Temple of Time — Procedural Cathedral Web Audio Engine (Strictly User-Activation Gated)
// 3.8s Algorithmic Stone-Vault Reverb, Surface-Aware Marble/Puddle Footsteps,
// Distant Lancet Wind, Water Drips, Choir/Harp Pad (M) & Song of Time Cadence (E)

export function createTempleAudio() {
  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  let reverbSend = null;
  let padGain = null;
  let windGain = null;
  let initialized = false;
  let musicEnabled = true;
  let muted = false;
  let dripTimer = 2.4;
  let harpTimer = 1.8;

  // Synthesize lush 3.8-second stereo Gothic stone cathedral impulse response
  function createCathedralImpulse(audioCtx) {
    const duration = 3.8;
    const rate = audioCtx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = audioCtx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Fast stone early reflections + warm high-frequency-damped cathedral tail
        const decay = Math.pow(1.0 - t, 2.75) * (i < rate * 0.04 ? 0.45 : 1.0);
        const white = Math.random() * 2 - 1;
        // One-pole lowpass darkening the tail like weathered limestone!
        const cutoff = 0.32 - t * 0.22;
        lp += cutoff * (white - lp);
        data[i] = lp * decay * 0.52;
      }
    }
    return impulse;
  }

  function ensureUnlocked() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }
    // Strictly respect browser user activation policy (0 autoplay console warnings!)
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      return false;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0.0 : 0.72;
      masterGain.connect(ctx.destination);

      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createCathedralImpulse(ctx);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.56;
      reverbSend.connect(reverbNode);
      reverbNode.connect(masterGain);

      startAmbientWind();
      startCathedralChoirPad();
      initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  function startAmbientWind() {
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.04;
      d[i] = last * 4.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 280;
    filter.Q.value = 1.4;

    windGain = ctx.createGain();
    windGain.gain.value = 0.085;
    src.connect(filter);
    filter.connect(windGain);
    windGain.connect(masterGain);
    windGain.connect(reverbSend);
    src.start();
  }

  function startCathedralChoirPad() {
    padGain = ctx.createGain();
    padGain.gain.value = musicEnabled ? 0.105 : 0.0001;
    padGain.connect(reverbSend);
    padGain.connect(masterGain);

    // Warm D-Dorian sanctuary drone chord (D3, A3, F4, A4) shaped through soft vocal formant filter
    const freqs = [146.83, 220.0, 293.66, 349.23];
    const formant = ctx.createBiquadFilter();
    formant.type = 'lowpass';
    formant.frequency.value = 640;
    formant.Q.value = 2.2;
    formant.connect(padGain);

    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freqs[i];
      osc.detune.value = (i - 1.5) * 4.5;
      const g = ctx.createGain();
      g.gain.value = 0.22 / (1 + i * 0.22);
      osc.connect(g);
      g.connect(formant);
      osc.start();
    }
  }

  // Play delicate echoing cathedral marble footstep or rainwater puddle splash!
  function playFootstep(isPuddle, isSanctuary) {
    if (!ensureUnlocked() || muted) return;
    const now = ctx.currentTime;

    if (isPuddle) {
      // Filtered shallow water splash burst + crystalline water droplet ping
      const len = Math.floor(ctx.sampleRate * 0.14);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.032));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400 + Math.random() * 550, now);
      bp.Q.value = 2.4;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      src.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      g.connect(reverbSend);
      src.start(now);
    } else {
      // Crisp stone marble tap with hollow cathedral reverb tail
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const baseF = isSanctuary ? 165 : 138;
      osc.frequency.setValueAtTime(baseF + Math.random() * 22, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.055);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.connect(g);
      g.connect(masterGain);
      g.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.075);
    }
  }

  // Periodic echoing ceiling water drip into nave rainwater pools
  function playWaterDrip() {
    if (!initialized || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const startF = 1150 + Math.random() * 580;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.52, now + 0.055);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(g);
    g.connect(reverbSend);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Slow shimmering ambient harp note while cathedral music is active
  const HARP_SCALE = [293.66, 329.63, 349.23, 440.0, 523.25, 587.33, 659.25];
  function playAmbientHarpNote() {
    if (!initialized || muted || !musicEnabled) return;
    const now = ctx.currentTime;
    const f = HARP_SCALE[Math.floor(Math.random() * HARP_SCALE.length)];
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.036, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

    osc.connect(g);
    g.connect(reverbSend);
    osc.start(now);
    osc.stop(now + 2.5);
  }

  // Interactive [E] Song of Time Sacred Harmonic Resonance (Ocarina + Harp + Choir Swell!)
  function playSongOfTimeResonance() {
    if (!ensureUnlocked() || muted) return;
    const now = ctx.currentTime;
    // Reverent 6-note modal sanctuary phrase (A4 -> D4 -> F4 -> A4 -> D4 -> F4 -> luminous A4/C#5/E5 swell)
    const notes = [
      { f: 440.00, t: 0.00, d: 0.52 },
      { f: 293.66, t: 0.46, d: 0.92 },
      { f: 349.23, t: 1.24, d: 0.54 },
      { f: 440.00, t: 1.72, d: 0.52 },
      { f: 293.66, t: 2.18, d: 0.92 },
      { f: 349.23, t: 2.98, d: 0.65 },
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      // Warm gentle breathy vibrato
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.2;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 2.4;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);

      // Subtle flute-like second harmonic shimmer
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(n.f * 2.0, now + n.t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(0.145, now + n.t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.d + 0.35);

      const g2 = ctx.createGain();
      g2.gain.value = 0.14;

      osc.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(masterGain);
      g.connect(reverbSend);

      osc.start(now + n.t);
      osc2.start(now + n.t);
      lfo.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.45);
      osc2.stop(now + n.t + n.d + 0.45);
      lfo.stop(now + n.t + n.d + 0.45);
    }

    // Radiant ascending golden harp/choir resolution chord at t = 3.45s
    const chord = [293.66, 440.0, 587.33, 698.46, 880.0];
    chord.forEach((f, i) => {
      const t0 = now + 3.45 + i * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.075, t0 + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 3.4);
      osc.connect(g);
      g.connect(reverbSend);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 3.5);
    });
  }

  function toggleMusic() {
    ensureUnlocked();
    musicEnabled = !musicEnabled;
    if (padGain && ctx) {
      padGain.gain.setTargetAtTime(musicEnabled && !muted ? 0.105 : 0.0001, ctx.currentTime, 0.35);
    }
    return musicEnabled;
  }

  function toggleMute() {
    ensureUnlocked();
    muted = !muted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0 : 0.72, ctx.currentTime, 0.15);
    }
    return !muted;
  }

  function update(dt) {
    if (!initialized || muted) return;
    dripTimer -= dt;
    if (dripTimer <= 0) {
      playWaterDrip();
      dripTimer = 2.8 + Math.random() * 4.5;
    }
    if (musicEnabled) {
      harpTimer -= dt;
      if (harpTimer <= 0) {
        playAmbientHarpNote();
        harpTimer = 3.2 + Math.random() * 3.8;
      }
    }
  }

  return {
    ensureUnlocked,
    playFootstep,
    playSongOfTimeResonance,
    toggleMusic,
    toggleMute,
    update,
    get musicEnabled() { return musicEnabled; },
    get muted() { return muted; },
  };
}
