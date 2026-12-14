// Temple of Time — Lyria Cathedral Chamber Score + Acoustic Stone-Vault Foley Engine
// - Equal-power crossfade stereo Google Flow Music (Lyria) score (`./assets/audio/temple-of-time.mp3`)
// - 3.8s Algorithmic Stone-Vault Reverb, Surface-Aware Marble/Puddle/Stone Footsteps,
//   Distant Lancet Wind, Vault Water Drips, Subtle Distant Bronze Chimes & Song of Time Resonance (E)
// - ZERO synthetic oscillator organ/choir drone or synthetic arpeggio beeps over the studio score!

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export function createTempleAudio() {
  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  let reverbSend = null;
  let windGain = null;
  let initialized = false;
  let muted = true;
  let dripTimer = 3.2;
  let chimeTimer = 15.0;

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
        const decay = Math.pow(1.0 - t, 2.75) * (i < rate * 0.04 ? 0.45 : 1.0);
        const white = Math.random() * 2 - 1;
        const cutoff = 0.30 - t * 0.21;
        lp += cutoff * (white - lp);
        data[i] = lp * decay * 0.48;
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
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      return false;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0.0001 : 0.68;
      masterGain.connect(ctx.destination);

      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createCathedralImpulse(ctx);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.56;
      reverbSend.connect(reverbNode);
      reverbNode.connect(masterGain);

      startAmbientWind();
      initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  function startAmbientWind() {
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = last * 0.968 + (Math.random() * 2 - 1) * 0.032;
        d[i] = last * 3.8;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 240;
    filter.Q.value = 1.2;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.075;
    const windLfoG = ctx.createGain();
    windLfoG.gain.value = 65;
    windLfo.connect(windLfoG);
    windLfoG.connect(filter.frequency);
    windLfo.start();

    windGain = ctx.createGain();
    windGain.gain.value = 0.068;
    src.connect(filter);
    filter.connect(windGain);
    windGain.connect(masterGain);
    windGain.connect(reverbSend);
    src.start();
  }

  function applyFoleyMute(isMuted) {
    muted = Boolean(isMuted);
    if (!muted) ensureUnlocked();
    if (masterGain && ctx) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.68, now, 0.16);
    }
  }

  // Studio Lyria stereo orchestral/choral cathedral score (zero cold-load fetches; equal-power crossfade loop!)
  const lyria = createLyriaSoundtrack({
    src: './assets/audio/temple-of-time.mp3',
    volume: 0.56,
    label: 'Cathedral Chamber · Lyria',
    autoStartOnGesture: true,
    bindHotkey: true,
    onPlayingChange: (playing, lyriaMuted, state) => {
      if (state === 'loading') return;
      if (playing || (!lyriaMuted && state === 'missing')) {
        applyFoleyMute(false);
      } else if (lyriaMuted) {
        applyFoleyMute(true);
      }
    },
  });

  // Play weighted echoing cathedral stone footstep, marble chancel tap, or rainwater puddle splash!
  function playFootstep(surface = 'stone', intensity = 1.0) {
    let surf = surface;
    let gainScale = typeof intensity === 'number' ? Math.max(0.2, Math.min(1.6, intensity)) : 1.0;
    if (typeof surface === 'boolean') {
      surf = surface ? 'wet_marble' : (intensity ? 'marble_chancel' : 'stone');
      gainScale = 1.0;
    }
    if (!ensureUnlocked() || muted) return;
    const now = ctx.currentTime;
    const jitter = 0.90 + Math.random() * 0.20;

    if (surf === 'wet_marble' || surf === 'puddle') {
      const len = Math.floor(ctx.sampleRate * 0.18);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.042));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((1250 + Math.random() * 480) * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(2200, now + 0.11);
      bp.Q.value = 1.9;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18 * gainScale, now + 0.009);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);

      src.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      g.connect(reverbSend);
      src.start(now);

      const heel = ctx.createOscillator();
      heel.type = 'triangle';
      heel.frequency.setValueAtTime(124 * jitter, now);
      heel.frequency.exponentialRampToValueAtTime(46, now + 0.05);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.09 * gainScale, now);
      hg.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);
      heel.connect(hg);
      hg.connect(masterGain);
      hg.connect(reverbSend);
      heel.start(now);
      heel.stop(now + 0.07);
    } else {
      const isChancel = surf === 'marble_chancel' || surf === 'sanctuary';
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const baseF = isChancel ? 164 : 128;
      osc.frequency.setValueAtTime((baseF + Math.random() * 20) * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(isChancel ? 58 : 44, now + 0.062);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime((isChancel ? 0.14 : 0.16) * gainScale, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.078);

      osc.connect(g);
      g.connect(masterGain);
      g.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.085);

      const nLen = Math.floor(ctx.sampleRate * 0.065);
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        nData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.014));
      }
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = nBuf;
      const nBp = ctx.createBiquadFilter();
      nBp.type = 'bandpass';
      nBp.frequency.value = (isChancel ? 1850 : 1280) * jitter;
      nBp.Q.value = 2.1;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.072 * gainScale, now);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);
      nSrc.connect(nBp);
      nBp.connect(ng);
      ng.connect(masterGain);
      ng.connect(reverbSend);
      nSrc.start(now);
    }
  }

  // Restrained echoing ceiling water droplet into nave rainwater pools (filtered acoustic impulse, zero beep!)
  function playWaterDrip() {
    if (!initialized || muted) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.045);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.006));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const f0 = 1380 + Math.random() * 520;
    bp.frequency.setValueAtTime(f0, now);
    bp.frequency.exponentialRampToValueAtTime(f0 * 1.45, now + 0.032);
    bp.Q.value = 9.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    src.connect(bp);
    bp.connect(g);
    g.connect(reverbSend);
    src.start(now);
  }

  // Ultra-subtle distant sanctuary bronze sanctuary bell/chime breeze wash (reverb-only, zero harsh tone!)
  function playDistantChime() {
    if (!initialized || muted) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.018));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const modes = [587.33, 659.25, 880.0];
    bp.frequency.value = modes[Math.floor(Math.random() * modes.length)];
    bp.Q.value = 34.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    src.connect(bp);
    bp.connect(g);
    g.connect(reverbSend);
    src.start(now);
  }

  // Interactive [E] Song of Time Sacred Harmonic Resonance (explicit user trigger only!)
  function playSongOfTimeResonance() {
    if (!ensureUnlocked()) return;
    if (muted) setMuted(false);
    const now = ctx.currentTime;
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
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(0.095, now + n.t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0006, now + n.t + n.d + 0.35);
      osc.connect(lp);
      lp.connect(g);
      g.connect(reverbSend);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.45);
    }
  }

  function setMuted(nextMuted) {
    const m = Boolean(nextMuted);
    applyFoleyMute(m);
    if (m) {
      lyria.setMuted(true);
    } else {
      lyria.start();
    }
  }

  function toggleMute() {
    const nextMuted = !muted;
    setMuted(nextMuted);
    return !nextMuted;
  }

  function update(dt) {
    if (!initialized || muted) return;
    dripTimer -= dt;
    if (dripTimer <= 0) {
      playWaterDrip();
      dripTimer = 3.8 + Math.random() * 5.2;
    }
    chimeTimer -= dt;
    if (chimeTimer <= 0) {
      playDistantChime();
      chimeTimer = 18.0 + Math.random() * 14.0;
    }
  }

  return {
    lyria,
    ensureUnlocked,
    playFootstep,
    playSongOfTimeResonance,
    setMuted,
    toggleMusic: () => toggleMute(),
    toggleMute,
    update,
    get musicEnabled() { return !muted; },
    get muted() { return muted; },
    dispose() {
      lyria.dispose();
      if (ctx) {
        try { ctx.close(); } catch { /* noop */ }
      }
    },
  };
}
