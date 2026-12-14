// ============================================================================
// HADAL — Studio Lyria Score + Deep Hydrophone Rumble & Resonant Sonar Audio
// Zero cheap digital beeps — Lyria soundtrack + warm filtered hydrophone foley
// ============================================================================

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export function createHadalAudio() {
  let ctx = null;
  let masterGain = null;
  let echoIn = null;
  let echoDelays = [];
  let thrusterGain = null;
  let thrusterFilter = null;
  let bubbleLfoGain = null;
  let rumbleGain = null;
  let rumbleFilter = null;
  let noiseBuf = null;

  let initialized = false;
  let muted = false;
  let groanTimer = 6.5;

  const lyria = createLyriaSoundtrack({
    src: './assets/audio/hadal.mp3',
    volume: 0.56,
    label: 'Hadal Trench · Lyria',
    autoStartOnGesture: false,
    bindHotkey: false,
    onPlayingChange: (_playing, isMuted) => {
      syncFoleyMute(isMuted);
    },
  });

  function createNoiseBuffer(audioCtx, seconds = 3.5) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.028;
        b1 = 0.986 * b1 + white * 0.032;
        b2 = 0.952 * b2 + white * 0.045;
        b3 = 0.880 * b3 + white * 0.055;
        out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3) * 1.75));
      }
    }
    return buf;
  }

  function init() {
    if (initialized) return true;
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      return false;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
    } catch {
      return false;
    }

    noiseBuf = createNoiseBuffer(ctx, 3.5);

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0.0001 : 0.62;
    masterGain.connect(ctx.destination);

    // 4-Tap Multi-Echo Abyssal Cavern Delay Bus (warm underwater damping)
    echoIn = ctx.createGain();
    echoIn.gain.value = 0.62;
    const tapTimes = [0.28, 0.60, 1.02, 1.54];
    const tapGains = [0.44, 0.28, 0.17, 0.09];
    const tapCutoffs = [1150, 780, 520, 340];

    echoDelays = [];
    for (let i = 0; i < tapTimes.length; i++) {
      const delay = ctx.createDelay(2.6);
      delay.delayTime.value = tapTimes[i];

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = tapCutoffs[i];

      const g = ctx.createGain();
      g.gain.value = tapGains[i];

      echoIn.connect(delay);
      delay.connect(lp);
      lp.connect(g);
      g.connect(masterGain);
      echoDelays.push(delay);
    }

    // Deep Hydrophone Abyssal Current & Hydrostatic Rumble (pure filtered low-end noise, zero harsh hum)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = noiseBuf;
    rumbleSrc.loop = true;
    rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 92;
    rumbleFilter.Q.value = 1.2;
    rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.24;
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(masterGain);
    rumbleSrc.start();

    // Continuous 6-DOF Thruster Cavitation & Bubble Stream
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    thrusterFilter = ctx.createBiquadFilter();
    thrusterFilter.type = 'bandpass';
    thrusterFilter.frequency.value = 220;
    thrusterFilter.Q.value = 1.8;

    thrusterGain = ctx.createGain();
    thrusterGain.gain.value = 0.012;

    const bubbleLfo = ctx.createOscillator();
    bubbleLfo.type = 'sine';
    bubbleLfo.frequency.value = 8.2;
    bubbleLfoGain = ctx.createGain();
    bubbleLfoGain.gain.value = 48;
    bubbleLfo.connect(bubbleLfoGain);
    bubbleLfoGain.connect(thrusterFilter.frequency);

    noiseSrc.connect(thrusterFilter);
    thrusterFilter.connect(thrusterGain);
    thrusterGain.connect(masterGain);
    noiseSrc.start();
    bubbleLfo.start();

    initialized = true;
    return true;
  }

  function syncFoleyMute(val) {
    muted = Boolean(val);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.62, ctx.currentTime, 0.08);
    }
  }

  function unlock() {
    if (!initialized) init();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!muted && lyria.getState() === 'idle') {
      lyria.start();
    }
  }

  function setMuted(val) {
    syncFoleyMute(val);
    lyria.setMuted(Boolean(val));
  }

  function toggleMute() {
    unlock();
    const next = !muted;
    syncFoleyMute(next);
    lyria.setMuted(next);
    return muted;
  }

  function isMuted() {
    return muted;
  }

  // Warm Resonant Filtered Acoustic Submarine Sonar Ping (cavern-echoed, NOT a harsh digital beep!)
  function playSonarPing(wallDist = 28.0, strength = 1.0) {
    unlock();
    if (!ctx || muted) return;

    const now = ctx.currentTime;
    const scale = Math.max(0.55, Math.min(1.65, wallDist / 26.0));
    const baseTaps = [0.26, 0.58, 0.98, 1.48];
    for (let i = 0; i < echoDelays.length; i++) {
      echoDelays[i].delayTime.setTargetAtTime(baseTaps[i] * scale, now, 0.04);
    }

    const warmLP = ctx.createBiquadFilter();
    warmLP.type = 'lowpass';
    warmLP.frequency.setValueAtTime(1250, now);
    warmLP.frequency.exponentialRampToValueAtTime(480, now + 1.65);
    warmLP.Q.value = 1.8;

    const pingBus = ctx.createGain();
    pingBus.gain.setValueAtTime(0.0001, now);
    pingBus.gain.linearRampToValueAtTime(0.22 * strength, now + 0.025);
    pingBus.gain.exponentialRampToValueAtTime(0.0005, now + 1.85);
    warmLP.connect(pingBus);
    pingBus.connect(masterGain);
    pingBus.connect(echoIn);

    // Warm resonant hull-coupled submarine acoustic ping (fundamental + warm sub-octave)
    const freqs = [622.25, 311.12];
    const weights = [0.72, 0.34];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.988, now + 1.7);
      const g = ctx.createGain();
      g.gain.value = weights[i];
      osc.connect(g);
      g.connect(warmLP);
      osc.start(now);
      osc.stop(now + 1.9);
    }

    // Subtle deep hydrophone water-pressure pulse underneath
    const thumpSrc = ctx.createBufferSource();
    thumpSrc.buffer = noiseBuf;
    const thumpLP = ctx.createBiquadFilter();
    thumpLP.type = 'lowpass';
    thumpLP.frequency.value = 110;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.28 * strength, now);
    tg.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
    thumpSrc.connect(thumpLP);
    thumpLP.connect(tg);
    tg.connect(masterGain);
    thumpSrc.start(now);
    thumpSrc.stop(now + 0.38);
  }

  // Pressurized Titanium Hull Acoustic Groan (filtered noise resonance, zero raw sawtooth)
  function playHullGroan(depthNorm = 0.5) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const dur = 1.65;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const baseF = 115 + Math.random() * 55;
    bp.frequency.setValueAtTime(baseF, now);
    bp.frequency.exponentialRampToValueAtTime(baseF * 0.62, now + dur);
    bp.Q.value = 12.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.11 + depthNorm * 0.10, now + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);
    src.start(now, Math.random() * 1.2, dur + 0.08);
  }

  // Eerie Distant Abyssal Leviathan Sub-Bass Hydrophone Moan
  function playLeviathanRoar(dist = 45) {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const prox = Math.max(0.2, Math.min(1.0, 1.0 - dist / 115.0));

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(118, now);
    bp.frequency.exponentialRampToValueAtTime(48, now + 2.1);
    bp.Q.value = 7.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.45 * prox, now + 0.32);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 2.35);

    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);
    src.start(now, 0, 2.4);
  }

  // Stripped cheap digital beeps/arpeggios -> tactile acoustic hydrophone & latch foley!
  function playBeaconLockTick() {
    // Silent: avoids repetitive digital arcade beeping during salvage tether lock
  }

  function playBeaconRecovered() {
    playSonarPing(18.0, 0.72);
  }

  function playExtractionVictory() {
    playSonarPing(14.0, 0.9);
  }

  function playBuoyDeploy() {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.26);
    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    src.start(now, Math.random(), 0.28);
  }

  function playLampToggle() {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    // Soft mechanical relay click via damped bandpass noise (zero square-wave beep)
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 820;
    bp.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.042);
    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    src.start(now, Math.random(), 0.06);
  }

  function playHullImpact(severity = 0.5) {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const sev = Math.max(0.15, Math.min(1.0, severity));

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220 * (0.8 + sev * 0.4), now);
    lp.frequency.exponentialRampToValueAtTime(48, now + 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.46 * sev, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.48);
    src.connect(lp);
    lp.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);
    src.start(now, 0, 0.52);
  }

  function update(dt, _elapsed, state = {}) {
    const speedNorm = Math.max(0, Math.min(1, state.speedNorm || 0));
    const depthNorm = Math.max(0, Math.min(1, (state.depth || 40) / 420));
    const threat = Math.max(0, Math.min(1, state.threatLevel || 0));

    lyria.setIntensity(0.45 + depthNorm * 0.25 + threat * 0.30, 14500 - depthNorm * 3500);

    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    thrusterGain.gain.setTargetAtTime(0.012 + speedNorm * 0.135, now, 0.08);
    thrusterFilter.frequency.setTargetAtTime(175 + speedNorm * 360, now, 0.08);
    bubbleLfoGain.gain.setTargetAtTime(42 + speedNorm * 120, now, 0.1);

    rumbleGain.gain.setTargetAtTime(0.18 + depthNorm * 0.14 + threat * 0.12, now, 0.22);
    rumbleFilter.frequency.setTargetAtTime(110 - depthNorm * 35 + threat * 25, now, 0.22);

    groanTimer -= dt * (0.45 + depthNorm * 1.45);
    if (groanTimer <= 0) {
      groanTimer = 8.0 + Math.random() * 8.5;
      if (depthNorm > 0.22) {
        playHullGroan(depthNorm);
      }
    }
  }

  return {
    lyria,
    unlock,
    setMuted,
    toggleMute,
    isMuted,
    playSonarPing,
    playHullGroan,
    playLeviathanRoar,
    playBeaconLockTick,
    playBeaconRecovered,
    playExtractionVictory,
    playBuoyDeploy,
    playLampToggle,
    playHullImpact,
    update,
  };
}
