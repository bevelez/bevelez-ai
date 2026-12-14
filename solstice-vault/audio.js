// SOLSTICE VAULT — Studio Google Flow Music (Lyria) + Resonant Sanctuary Foley Engine
// - Zero cold-load audio fetches (lazy decode ONLY on first user gesture or Sound button)
// - Equal-power crossfaded Lyria orchestral score (`./assets/audio/solstice-vault.mp3`)
// - Warm cathedral-reverb water lapping & sanctuary stone breeze foley
// - Restrained FPV micro-drone & laminar water-skim aerodynamics active ONLY during Flight mode

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

const BRONZE_BELL_FREQS = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  392.00, // G4
  440.00, // A4
  493.88, // B4
  523.25, // C5
  587.33, // D5
  659.25  // E5
];

export function createSanctumAudio() {
  let ctx = null;
  let masterGain = null;
  let dryBus = null;
  let wetBus = null;
  let reverbNode = null;

  // Sanctuary water lapping & cathedral breeze foley
  let waterAmbFilter = null;
  let waterAmbGain = null;
  let breezeFilter = null;
  let breezeGain = null;

  // FPV Flight-only nodes (strictly silent during Tour mode!)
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

  // Shared studio Lyria soundtrack (zero cold-load fetch; synced to Minimal HUD Sound FAB)
  const lyria = createLyriaSoundtrack({
    src: './assets/audio/solstice-vault.mp3',
    volume: 0.56,
    label: 'Solstice Vault · Lyria',
    autoStartOnGesture: true,
    bindHotkey: false
  });

  lyria.onStateChange((playing, lyriaMuted) => {
    muted = Boolean(lyriaMuted);
    if (playing && !initialized) {
      initFoley();
    }
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.72, ctx.currentTime, 0.08);
    }
  });

  function buildCathedralImpulse(audioCtx, duration = 2.8, decay = 2.6) {
    const rate = audioCtx.sampleRate;
    const len = Math.floor(rate * duration);
    const buffer = audioCtx.createBuffer(2, len, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1.0 - t, decay);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.76 + white * 0.24;
        data[i] = lp * env * 0.42;
      }
      const taps = [0.021, 0.039, 0.061, 0.092, 0.128];
      for (let k = 0; k < taps.length; k++) {
        const idx = Math.floor((taps[k] + ch * 0.004) * rate);
        if (idx < len) {
          data[idx] += (0.48 - k * 0.07) * (k % 2 === 0 ? 1 : -1);
        }
      }
    }
    return buffer;
  }

  function createPinkNoiseBuffer(audioCtx, seconds = 3.5) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2 + w * 0.14) * 0.58;
      }
      const fade = 512;
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        const tail = len - fade + i;
        d[i] = d[i] * k + d[tail] * (1 - k);
      }
    }
    return buf;
  }

  function initFoley() {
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
    masterGain.gain.value = muted ? 0.0001 : 0.72;
    masterGain.connect(ctx.destination);

    dryBus = ctx.createGain();
    dryBus.gain.value = 0.68;
    dryBus.connect(masterGain);

    wetBus = ctx.createGain();
    wetBus.gain.value = 0.52;
    reverbNode = ctx.createConvolver();
    reverbNode.buffer = buildCathedralImpulse(ctx, 2.8, 2.6);
    wetBus.connect(reverbNode);
    reverbNode.connect(masterGain);

    const noiseBuf = createPinkNoiseBuffer(ctx, 3.5);

    // --- 0A. Resonant Flooded Sanctuary Water Lapping Foley ---
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = noiseBuf;
    waterSrc.loop = true;

    waterAmbFilter = ctx.createBiquadFilter();
    waterAmbFilter.type = 'bandpass';
    waterAmbFilter.frequency.value = 540;
    waterAmbFilter.Q.value = 0.85;

    waterAmbGain = ctx.createGain();
    waterAmbGain.gain.value = 0.036;

    waterSrc.connect(waterAmbFilter);
    waterAmbFilter.connect(waterAmbGain);
    waterAmbGain.connect(dryBus);
    waterAmbGain.connect(wetBus);
    waterSrc.start();

    // --- 0B. High Oculus Stone Breeze Foley ---
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = noiseBuf;
    breezeSrc.loop = true;

    breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 230;
    breezeFilter.Q.value = 1.4;

    breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.028;

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(wetBus);
    breezeSrc.start();

    // --- 1. Brushless Micro-Drone Motors (Flight Mode Only) ---
    motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'bandpass';
    motorFilter.frequency.value = 520;
    motorFilter.Q.value = 1.45;

    motorGain = ctx.createGain();
    motorGain.gain.value = 0.0001;

    motorOscA = ctx.createOscillator();
    motorOscA.type = 'triangle';
    motorOscA.frequency.value = 165;

    motorOscB = ctx.createOscillator();
    motorOscB.type = 'sine';
    motorOscB.frequency.value = 334;

    motorSubOsc = ctx.createOscillator();
    motorSubOsc.type = 'sine';
    motorSubOsc.frequency.value = 82;

    const motorSubGain = ctx.createGain();
    motorSubGain.gain.value = 0.32;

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

    // --- 2. Propeller Air Wash Noise (Flight Mode Only) ---
    const propNoiseSrc = ctx.createBufferSource();
    propNoiseSrc.buffer = noiseBuf;
    propNoiseSrc.loop = true;

    propNoiseFilter = ctx.createBiquadFilter();
    propNoiseFilter.type = 'bandpass';
    propNoiseFilter.frequency.value = 880;
    propNoiseFilter.Q.value = 0.9;

    propNoiseGain = ctx.createGain();
    propNoiseGain.gain.value = 0.0001;

    propNoiseSrc.connect(propNoiseFilter);
    propNoiseFilter.connect(propNoiseGain);
    propNoiseGain.connect(dryBus);
    propNoiseGain.connect(wetBus);
    propNoiseSrc.start();

    // --- 3. Rushing Surface-Skim Water Whoosh (Flight Mode Only) ---
    const skimNoiseSrc = ctx.createBufferSource();
    skimNoiseSrc.buffer = noiseBuf;
    skimNoiseSrc.loop = true;

    skimFilterA = ctx.createBiquadFilter();
    skimFilterA.type = 'bandpass';
    skimFilterA.frequency.value = 1180;
    skimFilterA.Q.value = 1.15;

    skimFilterB = ctx.createBiquadFilter();
    skimFilterB.type = 'highpass';
    skimFilterB.frequency.value = 360;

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

  function init() {
    initFoley();
    if (!muted) lyria.start();
  }

  function update({ throttle = 0.25, speed = 0, skimFactor = 0, angularStress = 0, isBoosting = false, active = false }) {
    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Gentle organic sanctuary water lapping + oculus air breath
    const swell = 0.5 + 0.5 * Math.sin(now * 0.42);
    if (waterAmbFilter && waterAmbGain) {
      waterAmbFilter.frequency.setTargetAtTime(460 + swell * 220, now, 0.25);
      waterAmbGain.gain.setTargetAtTime(active ? 0.018 : (0.032 + swell * 0.018), now, 0.25);
    }
    if (breezeFilter && breezeGain) {
      breezeFilter.frequency.setTargetAtTime(195 + (1 - swell) * 115, now, 0.35);
      breezeGain.gain.setTargetAtTime(active ? 0.014 : (0.024 + (1 - swell) * 0.014), now, 0.35);
    }

    const normSpeed = Math.min(1.0, speed / 34.0);
    const targetPitch = 155 + throttle * 285 + normSpeed * 115 + angularStress * 55 + (isBoosting ? 85 : 0);

    motorOscA.frequency.setTargetAtTime(targetPitch, now, 0.04);
    motorOscB.frequency.setTargetAtTime(targetPitch * 2.012, now, 0.04);
    motorSubOsc.frequency.setTargetAtTime(targetPitch * 0.5, now, 0.05);
    motorFilter.frequency.setTargetAtTime(380 + targetPitch * 2.0, now, 0.05);

    // Strictly silent drone motor during Tour mode so only Lyria score + temple water foley play!
    const motorLevel = active
      ? 0.034 + throttle * 0.040 + (isBoosting ? 0.022 : 0)
      : 0.0001;
    motorGain.gain.setTargetAtTime(motorLevel, now, 0.10);

    propNoiseFilter.frequency.setTargetAtTime(640 + normSpeed * 1300 + (isBoosting ? 460 : 0), now, 0.05);
    propNoiseGain.gain.setTargetAtTime(active ? 0.022 + normSpeed * 0.058 + (isBoosting ? 0.035 : 0) : 0.0001, now, 0.10);

    const skimLevel = active ? skimFactor * (0.04 + normSpeed * 0.18) : 0.0001;
    skimFilterA.frequency.setTargetAtTime(720 + normSpeed * 1850 + skimFactor * 550, now, 0.05);
    skimGain.gain.setTargetAtTime(skimLevel, now, 0.08);

    // Gently swell Lyria score intensity during high-speed skim flight
    lyria.setIntensity(active ? Math.min(1, 0.55 + normSpeed * 0.38) : 0.52);
  }

  // Warm low-passed temple bronze bowl resonance on flight gate pass (zero harsh synth beeps!)
  function playGateChime(gateIndex) {
    if (!initialized || !ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const freq = BRONZE_BELL_FREQS[gateIndex % BRONZE_BELL_FREQS.length];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1450, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 1.15);
    lp.connect(wetBus);

    [1.0, 1.5].forEach((mul, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mul, now);
      const amp = idx === 0 ? 0.095 : 0.032;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 1.25 : 0.72));
      osc.connect(gain);
      gain.connect(lp);
      osc.start(now);
      osc.stop(now + 1.35);
    });
  }

  function playLapFinish() {
    if (!initialized || !ctx || muted) return;
    const now = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    lp.connect(wetBus);

    [261.63, 392.0, 523.25].forEach((f, i) => {
      const t0 = now + i * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.075, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.1);
      osc.connect(gain);
      gain.connect(lp);
      osc.start(t0);
      osc.stop(t0 + 2.2);
    });
  }

  function playImpact(strength = 0.5) {
    if (!initialized || !ctx || muted) return;
    const now = ctx.currentTime;
    if (now - lastImpactTime < 0.16) return;
    lastImpactTime = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 + strength * 50, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.18);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.20, 0.07 + strength * 0.15), now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(dryBus);
    gain.connect(wetBus);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    lyria.setMuted(muted);
    if (!muted) initFoley();
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.72, ctx.currentTime, 0.05);
    }
    return muted;
  }

  function toggleMute() {
    initFoley();
    const nextMuted = lyria.toggleMute();
    muted = nextMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.72, ctx.currentTime, 0.05);
    }
    return muted;
  }

  return {
    init,
    update,
    playGateChime,
    playLapFinish,
    playImpact,
    setMuted,
    toggleMute,
    isMuted: () => lyria.isMuted(),
    lyria
  };
}
