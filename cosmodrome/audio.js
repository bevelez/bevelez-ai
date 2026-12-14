// COSMODROME BAY 4 — Lyria Monumental Score + Deep Acoustic Hangar Foley Engine
// - Equal-power crossfade stereo Google Flow Music (Lyria) score (`./assets/audio/cosmodrome.mp3`)
// - Deep, restrained acoustic hangar foley (ZERO synthetic beeps or harsh sawtooth oscillators!):
//     * 48m brutalist concrete vault convolution reverb (2.8s air-damped tail)
//     * Cavernous low-pressure sub-wind draft across shattered skylight bays
//     * Periodic pressurized cryo-steam vent hiss (LOX/LH2 manifold release)
//     * Distant structural steel truss settling creak (bandpass-filtered noise resonance)
//     * Subtle skylight water drips & surface-aware concrete / puddle / steel catwalk bootsteps

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export function createCosmodromeAudio() {
  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  let noiseBuffer = null;
  let pinkBuffer = null;
  let enabled = false;
  let muted = true;
  let nextDripTime = 0;
  let nextCryoHissTime = 0;
  let nextCreakTime = 0;

  function buildNoiseBuffers(audioCtx) {
    const len = audioCtx.sampleRate * 4;
    const white = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    const pink = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const wd = white.getChannelData(ch);
      const pd = pink.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, brown = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        wd[i] = w;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        brown = brown * 0.985 + w * 0.015;
        pd[i] = (b0 + b1 + b2 + brown * 1.4) * 0.52;
      }
    }
    return { white, pink };
  }

  // Synthesize cavernous 48m brutalist concrete cathedral impulse response (2.8s damped tail)
  function buildHangarReverb(audioCtx) {
    const rate = audioCtx.sampleRate;
    const duration = 2.8;
    const len = Math.floor(rate * duration);
    const ir = audioCtx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.35) * (i < rate * 0.025 ? i / (rate * 0.025) : 1);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.74 + white * 0.26;
        data[i] = lp * env * 0.52;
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

    try {
      ctx = new AudioCtx();
      const bufs = buildNoiseBuffers(ctx);
      noiseBuffer = bufs.white;
      pinkBuffer = bufs.pink;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0.0001 : 0.68;
      masterGain.connect(ctx.destination);

      reverbNode = buildHangarReverb(ctx);
      const reverbWet = ctx.createGain();
      reverbWet.gain.value = 0.54;
      reverbNode.connect(reverbWet);
      reverbWet.connect(masterGain);

      // 1. Deep Cavernous Sub-Wind Draft across shattered roof bays & blast-door plenum (pure filtered noise!)
      const subSrc = ctx.createBufferSource();
      subSrc.buffer = pinkBuffer;
      subSrc.loop = true;

      const subLP = ctx.createBiquadFilter();
      subLP.type = 'lowpass';
      subLP.frequency.value = 115;
      subLP.Q.value = 1.6;

      const subLfo = ctx.createOscillator();
      subLfo.frequency.value = 0.065;
      const subLfoG = ctx.createGain();
      subLfoG.gain.value = 34;
      subLfo.connect(subLfoG);
      subLfoG.connect(subLP.frequency);
      subLfo.start();

      const subGain = ctx.createGain();
      subGain.gain.value = 0.14;
      subSrc.connect(subLP);
      subLP.connect(subGain);
      subGain.connect(masterGain);
      subGain.connect(reverbNode);
      subSrc.start();

      // 2. High-Vault Steppe Draft Air Current (soft bandpass whistle through shattered clerestory)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = pinkBuffer;
      windSrc.loop = true;

      const windBp = ctx.createBiquadFilter();
      windBp.type = 'bandpass';
      windBp.frequency.value = 225;
      windBp.Q.value = 2.1;

      const windLFO = ctx.createOscillator();
      windLFO.frequency.value = 0.085;
      const windLFOGain = ctx.createGain();
      windLFOGain.gain.value = 64;
      windLFO.connect(windLFOGain);
      windLFOGain.connect(windBp.frequency);
      windLFO.start();

      const windGain = ctx.createGain();
      windGain.gain.value = 0.072;
      windSrc.connect(windBp);
      windBp.connect(windGain);
      windGain.connect(masterGain);
      windGain.connect(reverbNode);
      windSrc.start();

      enabled = true;
      nextDripTime = ctx.currentTime + 2.4;
      nextCryoHissTime = ctx.currentTime + 4.8;
      nextCreakTime = ctx.currentTime + 10.5;
    } catch {
      enabled = false;
    }
  }

  function applyFoleyMute(nextMuted) {
    muted = Boolean(nextMuted);
    if (!muted) init();
    if (masterGain && ctx) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.68, now, 0.14);
    }
  }

  // Studio Lyria Bay 04 Monument Score (lazy-loaded strictly on first user gesture or M!)
  const lyria = createLyriaSoundtrack({
    src: './assets/audio/cosmodrome.mp3',
    volume: 0.58,
    label: 'Bay 04 Monument · Lyria',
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

  // Periodic Pressurized Cryo-Steam Vent Hiss (LOX/LH2 manifold relief valve -> reverberant hiss!)
  function playCryoSteamHiss() {
    if (!ctx || !noiseBuffer || muted) return;
    const now = ctx.currentTime;
    const dur = 1.6 + Math.random() * 1.4;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1150;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600 + Math.random() * 900, now);
    bp.frequency.exponentialRampToValueAtTime(1450, now + dur);
    bp.Q.value = 1.25;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.048 + Math.random() * 0.022, now + 0.14);
    gain.gain.setValueAtTime(0.042, now + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(masterGain);
    gain.connect(reverbNode);
    src.start(now, Math.random() * 1.2, dur + 0.08);
  }

  // Restrained echoing skylight water drop into flooded flame trench (filtered impulse, zero beep!)
  function playWaterDrip() {
    if (!ctx || !noiseBuffer || muted) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const f0 = 1080 + Math.random() * 520;
    bp.frequency.setValueAtTime(f0, now);
    bp.frequency.exponentialRampToValueAtTime(f0 * 1.45, now + 0.036);
    bp.Q.value = 9.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.042 + Math.random() * 0.020, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(reverbNode);
    src.start(now, Math.random() * 2.0, 0.06);
  }

  // Distant steel bridge-crane / gantry thermal settling creak (bandpass-filtered noise stress resonance, ZERO raw sawtooth!)
  function playMetallicCreak() {
    if (!ctx || !pinkBuffer || muted) return;
    const now = ctx.currentTime;
    const dur = 1.8 + Math.random() * 0.9;

    const src = ctx.createBufferSource();
    src.buffer = pinkBuffer;

    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    const f0 = 165 + Math.random() * 85;
    bp1.frequency.setValueAtTime(f0, now);
    bp1.frequency.exponentialRampToValueAtTime(f0 * (0.78 + Math.random() * 0.14), now + dur);
    bp1.Q.value = 18.0;

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(f0 * 2.38, now);
    bp2.frequency.exponentialRampToValueAtTime(f0 * 2.05, now + dur);
    bp2.Q.value = 14.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp1);
    src.connect(bp2);
    bp1.connect(g);
    bp2.connect(g);
    g.connect(reverbNode);
    src.start(now, Math.random() * 1.5, dur + 0.1);
  }

  // Surface-aware echoing industrial bootsteps: dusty concrete, rainwater puddles, or hollow clanging steel catwalk!
  function playFootstep(surface = 'concrete', intensity = 1.0) {
    if (!ctx || !noiseBuffer || muted) return;
    const now = ctx.currentTime;
    const gainScale = Math.max(0.25, Math.min(1.6, typeof intensity === 'number' ? intensity : 1.0));
    const jitter = 0.92 + Math.random() * 0.16;

    if (surface === 'puddle') {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((1450 + Math.random() * 500) * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.16);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.20 * gainScale, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      g.connect(reverbNode);
      src.start(now, Math.random() * 1.5, 0.25);

      const heel = ctx.createOscillator();
      heel.type = 'sine';
      heel.frequency.setValueAtTime(102 * jitter, now);
      heel.frequency.exponentialRampToValueAtTime(38, now + 0.075);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.0001, now);
      hg.gain.linearRampToValueAtTime(0.10 * gainScale, now + 0.005);
      hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      heel.connect(hg);
      hg.connect(masterGain);
      hg.connect(reverbNode);
      heel.start(now);
      heel.stop(now + 0.10);
    } else if (surface === 'steel_catwalk') {
      // Resonant metallic grate footstep using filtered noise impulse + damped low clang
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (560 + Math.random() * 65) * jitter;
      bp.Q.value = 8.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.20 * gainScale, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      src.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      g.connect(reverbNode);
      src.start(now, Math.random() * 1.5, 0.24);

      const thud = ctx.createOscillator();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(215 * jitter, now);
      thud.frequency.exponentialRampToValueAtTime(92, now + 0.08);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.0001, now);
      tg.gain.linearRampToValueAtTime(0.095 * gainScale, now + 0.004);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      thud.connect(tg);
      tg.connect(masterGain);
      tg.connect(reverbNode);
      thud.start(now);
      thud.stop(now + 0.18);
    } else {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime((112 + Math.random() * 22) * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.085);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.165 * gainScale, now + 0.005);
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
      gg.gain.linearRampToValueAtTime(0.078 * gainScale, now + 0.008);
      gg.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      grit.connect(hp);
      hp.connect(gg);
      gg.connect(masterGain);
      gg.connect(reverbNode);
      grit.start(now, Math.random() * 1.5, 0.095);
    }
  }

  function update() {
    if (!ctx || !enabled || muted) return;
    const now = ctx.currentTime;
    if (now >= nextDripTime) {
      playWaterDrip();
      nextDripTime = now + 2.8 + Math.random() * 4.4;
    }
    if (now >= nextCryoHissTime) {
      playCryoSteamHiss();
      nextCryoHissTime = now + 9.0 + Math.random() * 7.5;
    }
    if (now >= nextCreakTime) {
      playMetallicCreak();
      nextCreakTime = now + 13.0 + Math.random() * 12.0;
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
    return muted;
  }

  return {
    lyria,
    init,
    update,
    playFootstep,
    setMuted,
    toggleMute,
    isMuted: () => muted,
    dispose() {
      lyria.dispose();
      if (ctx) {
        try { ctx.close(); } catch { /* noop */ }
      }
    },
  };
}
