// COSMODROME BAY 4 — Procedural Surface-Aware Spatial Web Audio Engine
// Generates cavernous brutalist hangar wind resonance, distant metallic structural groans,
// echoing skylight water drips, and dynamic surface-aware footsteps (concrete / rainwater puddle / steel catwalk).

export function createCosmodromeAudio() {
  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  let noiseBuffer = null;
  let enabled = false;
  let muted = false;
  let nextDripTime = 0;
  let nextCreakTime = 0;

  function buildNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  // Synthesize cavernous 48m brutalist concrete cathedral impulse response (2.8s lush tail)
  function buildHangarReverb(audioCtx) {
    const rate = audioCtx.sampleRate;
    const duration = 2.75;
    const len = Math.floor(rate * duration);
    const ir = audioCtx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.35) * (i < rate * 0.025 ? i / (rate * 0.025) : 1);
        const white = Math.random() * 2 - 1;
        // Progressive high-frequency air damping inside concrete vault
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env * 0.55;
      }
    }
    const conv = audioCtx.createConvolver();
    conv.buffer = ir;
    return conv;
  }

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    noiseBuffer = buildNoiseBuffer(ctx);

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0.0 : 0.72;
    masterGain.connect(ctx.destination);

    reverbNode = buildHangarReverb(ctx);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0.55;
    reverbNode.connect(reverbWet);
    reverbWet.connect(masterGain);

    // Continuous cavernous wind resonance whistling through collapsed skylight bays & clerestory louvers
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;

    const windLP = ctx.createBiquadFilter();
    windLP.type = 'bandpass';
    windLP.frequency.value = 185;
    windLP.Q.value = 2.6;

    const windLFO = ctx.createOscillator();
    windLFO.frequency.value = 0.085;
    const windLFOGain = ctx.createGain();
    windLFOGain.gain.value = 72;
    windLFO.connect(windLFOGain);
    windLFOGain.connect(windLP.frequency);
    windLFO.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0.11;
    windSrc.connect(windLP);
    windLP.connect(windGain);
    windGain.connect(masterGain);
    windGain.connect(reverbNode);
    windSrc.start();

    // Subtle deep sub-bass architectural air pressure hum (42 Hz brutalist hall room mode)
    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.value = 42.5;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.028;
    humOsc.connect(humGain);
    humGain.connect(masterGain);
    humOsc.start();

    enabled = true;
    nextDripTime = ctx.currentTime + 1.2;
    nextCreakTime = ctx.currentTime + 5.5;
  }

  function playWaterDrip() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const baseFreq = 920 + Math.random() * 680;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.72, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.055);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055 + Math.random() * 0.035, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(masterGain);
    gain.connect(reverbNode);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  function playMetallicCreak() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    // Distant steel crane / rocket cradle thermal settling groan
    const osc = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const f0 = 78 + Math.random() * 55;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * (0.82 + Math.random() * 0.25), now + 1.8);

    mod.frequency.value = 4.2 + Math.random() * 3.0;
    modGain.gain.value = 8.0;
    mod.connect(modGain);
    modGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.value = 340 + Math.random() * 240;
    filter.Q.value = 6.5;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.022, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(reverbNode);
    osc.start(now);
    mod.start(now);
    osc.stop(now + 2.0);
    mod.stop(now + 2.0);
  }

  // Surface-aware echoing industrial bootsteps: dusty concrete, rainwater puddles, or hollow clanging steel catwalk!
  function playFootstep(surface = 'concrete', intensity = 1.0) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const gainScale = Math.max(0.25, Math.min(1.6, typeof intensity === 'number' ? intensity : 1.0));
    const jitter = 0.92 + Math.random() * 0.16;

    if (surface === 'puddle') {
      // Wet rainwater splash burst + heavy industrial boot heel slap
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((1450 + Math.random() * 500) * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.16);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22 * gainScale, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      g.connect(reverbNode);
      src.start(now);
      src.stop(now + 0.25);

      const heel = ctx.createOscillator();
      heel.type = 'sine';
      heel.frequency.setValueAtTime(102 * jitter, now);
      heel.frequency.exponentialRampToValueAtTime(38, now + 0.075);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.0001, now);
      hg.gain.linearRampToValueAtTime(0.11 * gainScale, now + 0.005);
      hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      heel.connect(hg);
      hg.connect(masterGain);
      hg.connect(reverbNode);
      heel.start(now);
      heel.stop(now + 0.10);
    } else if (surface === 'steel_catwalk') {
      // Hollow metallic steel catwalk grate clang (resonant twin metallic partials + heavy boot strike)
      const freqs = [245 + Math.random() * 22, 610 + Math.random() * 48, 1280 + Math.random() * 90];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.value = freqs[i] * jitter;
        const g = ctx.createGain();
        const amp = (i === 0 ? 0.12 : i === 1 ? 0.065 : 0.032) * gainScale;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25 - i * 0.04);
        osc.connect(g);
        g.connect(masterGain);
        g.connect(reverbNode);
        osc.start(now);
        osc.stop(now + 0.29);
      }
    } else {
      // Heavy echoing dusty concrete boot strike (low heel thud + gritty hangar dust scuff)
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime((112 + Math.random() * 22) * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.085);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.175 * gainScale, now + 0.005);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(og);
      og.connect(masterGain);
      og.connect(reverbNode);
      osc.start(now);
      osc.stop(now + 0.125);

      const grit = ctx.createBufferSource();
      grit.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = (2050 + Math.random() * 580) * jitter;
      hp.Q.value = 1.9;
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.0001, now);
      gg.gain.linearRampToValueAtTime(0.082 * gainScale, now + 0.008);
      gg.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      grit.connect(hp);
      hp.connect(gg);
      gg.connect(masterGain);
      gg.connect(reverbNode);
      grit.start(now);
      grit.stop(now + 0.095);
    }
  }

  function update() {
    if (!ctx || !enabled || muted) return;
    const now = ctx.currentTime;
    if (now >= nextDripTime) {
      playWaterDrip();
      nextDripTime = now + 1.8 + Math.random() * 3.4;
    }
    if (now >= nextCreakTime) {
      playMetallicCreak();
      nextCreakTime = now + 8.5 + Math.random() * 11.0;
    }
  }

  function toggleMute() {
    if (!ctx) init();
    muted = !muted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0 : 0.72, ctx.currentTime, 0.06);
    }
    return muted;
  }

  return {
    init,
    update,
    playFootstep,
    toggleMute,
    isMuted: () => muted
  };
}
