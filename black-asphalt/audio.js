// PACIFIC COAST VIADUCT · US 1 SUNSET DRIVE — Studio Google Flow Music (Lyria) + Coastal GT Foley Engine
// - Zero cold-load fetches (lazy decode ONLY on first user gesture or Sound button)
// - Equal-power crossfaded Lyria score (`./assets/audio/coastal-drive.mp3`)
// - Warm analog grand-tourer exhaust note + Pacific coastal ocean breeze & surf wash foley
// - Restrained tire scrub on high slip-angle drifts & warm harmonic sector chime
// - Pure coastal GT acoustics & Lyria studio score (zero harsh synth beeps!)

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export function createCoastalDriveAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let initialized = false;
  let muted = false;

  // Warm analog GT exhaust purr nodes
  let engOscA = null;
  let engOscB = null;
  let engSub = null;
  let engFilter = null;
  let engGain = null;

  // Pacific coastal ocean breeze + highway air rush
  let breezeFilter = null;
  let breezeGain = null;

  // Subtle tire drift scrub (band-passed organic rubber texture, never shrill)
  let scrubFilter = null;
  let scrubGain = null;

  const lyria = createLyriaSoundtrack({
    src: './assets/audio/coastal-drive.mp3',
    volume: 0.58,
    label: 'US 1 Sunset Drive · Lyria',
    autoStartOnGesture: true,
    bindHotkey: true
  });

  lyria.onStateChange((playing, lyriaMuted) => {
    muted = Boolean(lyriaMuted);
    if (playing && !initialized) initFoley();
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0.0001 : 0.68, ctx.currentTime, 0.08);
    }
  });

  function createPinkNoiseBuffer(audioCtx, seconds = 3.0) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.996 * b0 + w * 0.032;
        b1 = 0.982 * b1 + w * 0.038;
        b2 = 0.945 * b2 + w * 0.052;
        out[i] = (b0 + b1 + b2 + w * 0.14) * 0.55;
      }
      const fade = 512;
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        const tail = len - fade + i;
        out[i] = out[i] * k + out[tail] * (1 - k);
      }
    }
    return buf;
  }

  function initFoley() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    try {
      ctx = new AC();
    } catch {
      return;
    }

    master = ctx.createGain();
    master.gain.value = muted ? 0.0001 : 0.68;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 16;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.012;
    comp.release.value = 0.22;
    master.connect(comp);
    comp.connect(ctx.destination);

    noiseBuf = createPinkNoiseBuffer(ctx, 3.0);

    // 1. Warm Analog Grand-Tourer Exhaust Purr (smooth low-passed harmonic triad)
    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 220;
    engFilter.Q.value = 1.4;

    engGain = ctx.createGain();
    engGain.gain.value = 0.0001;

    engOscA = ctx.createOscillator();
    engOscA.type = 'triangle';
    engOscA.frequency.value = 62;

    engOscB = ctx.createOscillator();
    engOscB.type = 'sawtooth';
    engOscB.frequency.value = 93;
    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.26;

    engSub = ctx.createOscillator();
    engSub.type = 'sine';
    engSub.frequency.value = 31;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.52;

    engOscA.connect(engFilter);
    engOscB.connect(oscBGain);
    oscBGain.connect(engFilter);
    engSub.connect(subGain);
    subGain.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);

    engOscA.start();
    engOscB.start();
    engSub.start();

    // 2. Pacific Ocean Surf & Coastal Highway Breeze
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = noiseBuf;
    breezeSrc.loop = true;

    breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 420;
    breezeFilter.Q.value = 0.65;

    breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.045;

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(master);
    breezeSrc.start();

    // 3. Organic Damp-Asphalt Tire Drift Scrub
    const scrubSrc = ctx.createBufferSource();
    scrubSrc.buffer = noiseBuf;
    scrubSrc.loop = true;

    scrubFilter = ctx.createBiquadFilter();
    scrubFilter.type = 'bandpass';
    scrubFilter.frequency.value = 880;
    scrubFilter.Q.value = 3.4;

    scrubGain = ctx.createGain();
    scrubGain.gain.value = 0.0001;

    scrubSrc.connect(scrubFilter);
    scrubFilter.connect(scrubGain);
    scrubGain.connect(master);
    scrubSrc.start();

    initialized = true;
  }

  function init() {
    initFoley();
    if (!muted) lyria.start();
  }

  function update(state) {
    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const driving = state.mode === 'driving';
    const mph = Math.max(0, state.speedMph || 0);
    const spNorm = Math.min(1, mph / 145);
    const drift = Math.max(0, Math.min(1, state.driftIntensity || 0));
    const boost = state.boosting ? 1 : 0;

    // Realistic 6-speed GT rev cadence
    const gearSpan = 26;
    const gearFrac = (mph % gearSpan) / gearSpan;
    const baseFreq = 52 + spNorm * 66 + gearFrac * 24 + boost * 18;
    const engLevel = driving
      ? (0.068 + spNorm * 0.062 + boost * 0.032)
      : 0.022;

    engOscA.frequency.setTargetAtTime(baseFreq, now, 0.05);
    engOscB.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.05);
    engSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    engFilter.frequency.setTargetAtTime(175 + spNorm * 340 + boost * 240, now, 0.06);
    engGain.gain.setTargetAtTime(engLevel, now, 0.08);

    // Pacific breeze & coastal road wind rush
    const oceanSwell = 0.5 + 0.5 * Math.sin(now * 0.38);
    breezeFilter.frequency.setTargetAtTime(320 + spNorm * spNorm * 920 + oceanSwell * 120, now, 0.16);
    breezeGain.gain.setTargetAtTime(0.038 + spNorm * spNorm * 0.075 + oceanSwell * 0.015, now, 0.16);

    // Subtle tire scrub on coastal drifts
    scrubFilter.frequency.setTargetAtTime(760 + drift * 520, now, 0.06);
    scrubGain.gain.setTargetAtTime(driving ? drift * 0.095 : 0.0001, now, 0.06);

    lyria.setIntensity(driving ? Math.min(1, 0.54 + spNorm * 0.36 + boost * 0.1) : 0.52);
  }

  function playGateSplit(gateNum = 1) {
    if (!initialized || !ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    // Soft aerodynamic whoosh + subtle warm acoustic bell overtone (zero harsh synth beeps!)
    if (noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100, now);
      bp.frequency.exponentialRampToValueAtTime(340, now + 0.28);
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(now, Math.random() * 1.5, 0.34);
    }
    const notes = [293.66, 329.63, 392.0, 440.0, 523.25];
    const f = notes[(gateNum - 1) % notes.length];
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.78);
  }

  function playGuardrailBrush(intensity = 0.4) {
    if (!initialized || !ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11 * Math.max(0.2, Math.min(1, intensity)), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  function toggleMute() {
    initFoley();
    muted = lyria.toggleMute();
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0.0001 : 0.68, ctx.currentTime, 0.05);
    }
    return muted;
  }

  return {
    init,
    update,
    playGateSplit,
    playGuardrailBrush,
    toggleMute,
    isMuted: () => lyria.isMuted(),
    lyria
  };
}
