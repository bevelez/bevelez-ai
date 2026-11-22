// SOLSTICE VAULT — Procedural Web Audio Engine
// Brushless FPV Micro-Drone Harmonics · Resonant Concrete Cathedral Convolution Reverb ·
// Rushing Water-Skim Whoosh · Ascending Lydian Gate Chimes · Concrete Scrape Impact.

const GATE_FREQS = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  783.99, // G5
  880.00, // A5
  987.77, // B5
  1046.50, // C6
  1174.66, // D6
  1318.51  // E6
];

export function createSanctumAudio() {
  let ctx = null;
  let masterGain = null;
  let dryBus = null;
  let wetBus = null;
  let reverbNode = null;

  // Continuous drone & skim synthesis nodes
  let motorOscA = null;
  let motorOscB = null;
  let motorSubOsc = null;
  let motorFilter = null;
  let motorGain = null;

  let propNoiseFilter = null;
  let propNoiseGain = null;

  let skimFilterA = null;
  let skimFilterB = null;
  let skimGain = null;

  let muted = false;
  let initialized = false;
  let lastImpactTime = 0;

  function buildCathedralImpulse(audioCtx, duration = 2.4, decay = 2.8) {
    const rate = audioCtx.sampleRate;
    const len = Math.floor(rate * duration);
    const buffer = audioCtx.createBuffer(2, len, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      // Warm low-passed exponential cathedral tail
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1.0 - t, decay);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env * 0.42;
      }
      // Crisp early concrete colonnade reflections (18ms..115ms)
      const taps = [0.018, 0.033, 0.052, 0.078, 0.109];
      for (let k = 0; k < taps.length; k++) {
        const idx = Math.floor((taps[k] + ch * 0.004) * rate);
        if (idx < len) {
          data[idx] += (0.55 - k * 0.08) * (k % 2 === 0 ? 1 : -1);
        }
      }
    }
    return buffer;
  }

  function createNoiseBuffer(audioCtx, seconds = 2.5) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    // Gentle pink-weighted noise for organic water rush & prop air wash
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      d[i] = (b0 + b1 + b2 + w * 0.18) * 0.65;
    }
    return buf;
  }

  function init() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      ctx = new AudioCtx();
    } catch {
      return;
    }

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0.0 : 0.78;
    masterGain.connect(ctx.destination);

    dryBus = ctx.createGain();
    dryBus.gain.value = 0.72;
    dryBus.connect(masterGain);

    wetBus = ctx.createGain();
    wetBus.gain.value = 0.44;
    reverbNode = ctx.createConvolver();
    reverbNode.buffer = buildCathedralImpulse(ctx, 2.4, 2.75);
    wetBus.connect(reverbNode);
    reverbNode.connect(masterGain);

    // --- 1. Brushless Micro-Drone Harmonic Motors ---
    motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'bandpass';
    motorFilter.frequency.value = 620;
    motorFilter.Q.value = 1.65;

    motorGain = ctx.createGain();
    motorGain.gain.value = 0.0001;

    motorOscA = ctx.createOscillator();
    motorOscA.type = 'sawtooth';
    motorOscA.frequency.value = 185;

    motorOscB = ctx.createOscillator();
    motorOscB.type = 'triangle';
    motorOscB.frequency.value = 374; // 2nd harmonic detuned slightly for 4-rotor chorus

    motorSubOsc = ctx.createOscillator();
    motorSubOsc.type = 'sine';
    motorSubOsc.frequency.value = 92;

    const motorSubGain = ctx.createGain();
    motorSubGain.gain.value = 0.35;

    motorOscA.connect(motorFilter);
    motorOscB.connect(motorFilter);
    motorSubOsc.connect(motorSubGain);
    motorSubGain.connect(motorGain);

    motorFilter.connect(motorGain);
    motorGain.connect(dryBus);
    motorGain.connect(wetBus);

    motorOscA.start();
    motorOscB.start();
    motorSubOsc.start();

    // --- 2. Propeller Air Wash Noise ---
    const noiseBuf = createNoiseBuffer(ctx, 2.5);
    const propNoiseSrc = ctx.createBufferSource();
    propNoiseSrc.buffer = noiseBuf;
    propNoiseSrc.loop = true;

    propNoiseFilter = ctx.createBiquadFilter();
    propNoiseFilter.type = 'bandpass';
    propNoiseFilter.frequency.value = 950;
    propNoiseFilter.Q.value = 0.9;

    propNoiseGain = ctx.createGain();
    propNoiseGain.gain.value = 0.0001;

    propNoiseSrc.connect(propNoiseFilter);
    propNoiseFilter.connect(propNoiseGain);
    propNoiseGain.connect(dryBus);
    propNoiseGain.connect(wetBus);
    propNoiseSrc.start();

    // --- 3. Rushing Surface-Skim Water Whoosh ---
    const skimNoiseSrc = ctx.createBufferSource();
    skimNoiseSrc.buffer = noiseBuf;
    skimNoiseSrc.loop = true;

    skimFilterA = ctx.createBiquadFilter();
    skimFilterA.type = 'bandpass';
    skimFilterA.frequency.value = 1250;
    skimFilterA.Q.value = 1.25;

    skimFilterB = ctx.createBiquadFilter();
    skimFilterB.type = 'highpass';
    skimFilterB.frequency.value = 380;

    skimGain = ctx.createGain();
    skimGain.gain.value = 0.0001;

    skimNoiseSrc.connect(skimFilterA);
    skimFilterA.connect(skimFilterB);
    skimFilterB.connect(skimGain);
    skimGain.connect(dryBus);
    skimGain.connect(wetBus);
    skimNoiseSrc.start();

    initialized = true;
  }

  function update({ throttle = 0.25, speed = 0, skimFactor = 0, angularStress = 0, isBoosting = false, active = false }) {
    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const normSpeed = Math.min(1.0, speed / 34.0);
    const targetPitch = 165 + throttle * 310 + normSpeed * 125 + angularStress * 62 + (isBoosting ? 95 : 0);

    motorOscA.frequency.setTargetAtTime(targetPitch, now, 0.04);
    motorOscB.frequency.setTargetAtTime(targetPitch * 2.018, now, 0.04);
    motorSubOsc.frequency.setTargetAtTime(targetPitch * 0.5, now, 0.05);
    motorFilter.frequency.setTargetAtTime(420 + targetPitch * 2.2, now, 0.05);

    const motorLevel = active
      ? 0.042 + throttle * 0.048 + (isBoosting ? 0.028 : 0)
      : 0.018;
    motorGain.gain.setTargetAtTime(motorLevel, now, 0.08);

    // Propeller air chop
    propNoiseFilter.frequency.setTargetAtTime(680 + normSpeed * 1400 + (isBoosting ? 500 : 0), now, 0.05);
    propNoiseGain.gain.setTargetAtTime(active ? 0.025 + normSpeed * 0.065 + (isBoosting ? 0.04 : 0) : 0.008, now, 0.07);

    // Laminar water-skim rushing whoosh when < 1.4m above water
    const skimLevel = active ? skimFactor * (0.04 + normSpeed * 0.20) : 0.012;
    skimFilterA.frequency.setTargetAtTime(750 + normSpeed * 1950 + skimFactor * 600, now, 0.05);
    skimGain.gain.setTargetAtTime(skimLevel, now, 0.06);
  }

  function playGateChime(gateIndex) {
    if (!initialized || !ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const freq = GATE_FREQS[gateIndex % GATE_FREQS.length];

    // Pure crystalline bronze-bell triad echoing through concrete reverb
    const partials = [1.0, 1.5, 2.0];
    partials.forEach((mul, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * mul, now);
      osc.frequency.exponentialRampToValueAtTime(freq * mul * 1.004, now + 0.45);

      const amp = idx === 0 ? 0.16 : idx === 1 ? 0.06 : 0.045;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 0.95 : 0.55));

      osc.connect(gain);
      gain.connect(dryBus);
      gain.connect(wetBus);

      osc.start(now);
      osc.stop(now + 1.05);
    });
  }

  function playLapFinish(isBest) {
    if (!initialized || !ctx || muted) return;
    const now = ctx.currentTime;
    const chord = isBest ? [523.25, 659.25, 783.99, 987.77, 1318.51] : [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      const t0 = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.65);

      osc.connect(gain);
      gain.connect(dryBus);
      gain.connect(wetBus);
      osc.start(t0);
      osc.stop(t0 + 1.75);
    });
  }

  function playImpact(strength = 0.5) {
    if (!initialized || !ctx || muted) return;
    const now = ctx.currentTime;
    if (now - lastImpactTime < 0.16) return;
    lastImpactTime = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 + strength * 60, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.24, 0.08 + strength * 0.18), now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(dryBus);
    gain.connect(wetBus);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0 : 0.78, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function toggleMute() {
    init();
    return setMuted(!muted);
  }

  return {
    init,
    update,
    playGateChime,
    playLapFinish,
    playImpact,
    setMuted,
    toggleMute,
    isMuted: () => muted
  };
}
