// KOMOREBI — Lyria Kyoto Sanctuary Score + Acoustic Courtyard Soundscape Engine
// - Equal-power crossfade stereo Google Flow Music (Lyria) score (`./assets/audio/komorebi.mp3`)
// - Layered rain-cleared Kyoto courtyard acoustic foley:
//     * Soft trickling bamboo kakehi stream water flow (spatialized to nearest spout)
//     * Distant wooden shishi-odoshi bamboo clack every ~14–22s (filtered woody transient, ZERO beeps!)
//     * Subtle stereo Kyoto cedar mountain breeze
//     * Surface-aware stone, wet basalt, hollow cedar engawa, woven tatami, gravel & water footsteps
// - ZERO synthetic oscillator chimes, birds, or tinny beeps!

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export function createKomorebiAudio() {
  let ctx = null;
  let masterGain = null;
  let reverbSend = null;
  let noiseBuf = null;
  let muted = true;
  let unlocked = false;

  // Ambient loop nodes & scheduling timers
  let streamGain = null;
  let streamAirGain = null;
  let windGain = null;
  let nextShishiTime = 9.5;
  let nextDripTime = 3.2;

  function createNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 4;
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.10) * 0.62;
      }
    }
    return buf;
  }

  function createBathhouseImpulse(audioCtx) {
    const sr = audioCtx.sampleRate;
    const len = Math.floor(sr * 1.55);
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 3.1);
        const w = Math.random() * 2 - 1;
        lp = lp * 0.62 + w * 0.38;
        d[i] = lp * env * 0.40;
      }
    }
    return buf;
  }

  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    try {
      ctx = new AC();
      unlocked = true;

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 0.66, ctx.currentTime + 1.0);
      masterGain.connect(ctx.destination);

      // Subtle tiled-bathhouse / open cedar courtyard convolution reverb bus
      const conv = ctx.createConvolver();
      conv.buffer = createBathhouseImpulse(ctx);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.36;
      reverbSend.connect(conv);
      conv.connect(masterGain);

      noiseBuf = createNoiseBuffer(ctx);

      // 1. Subtle Rain-Cleared Kyoto Cedar Breeze (soft stereo low-bandpass pink noise)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.15;

      const windLfo = ctx.createOscillator();
      windLfo.frequency.value = 0.095;
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.value = 115;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);
      windLfo.start();

      windGain = ctx.createGain();
      windGain.gain.value = 0.085;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);
      windSrc.start();

      // 2. Soft Trickling Bamboo Kakehi Stream Water Flow (warm water body + gentle brook froth)
      const streamSrc = ctx.createBufferSource();
      streamSrc.buffer = noiseBuf;
      streamSrc.loop = true;

      const streamBp = ctx.createBiquadFilter();
      streamBp.type = 'bandpass';
      streamBp.frequency.value = 1180;
      streamBp.Q.value = 1.85;

      const streamMod = ctx.createOscillator();
      streamMod.frequency.value = 1.9;
      const streamModG = ctx.createGain();
      streamModG.gain.value = 210;
      streamMod.connect(streamModG);
      streamModG.connect(streamBp.frequency);
      streamMod.start();

      streamGain = ctx.createGain();
      streamGain.gain.value = 0.052;
      streamSrc.connect(streamBp);
      streamBp.connect(streamGain);
      streamGain.connect(masterGain);
      streamGain.connect(reverbSend);
      streamSrc.start();

      // Delicate upper water trickle texture (soft rain-cleared courtyard brook shimmer)
      const airSrc = ctx.createBufferSource();
      airSrc.buffer = noiseBuf;
      airSrc.loop = true;
      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.value = 2850;
      airBp.Q.value = 1.6;
      streamAirGain = ctx.createGain();
      streamAirGain.gain.value = 0.018;
      airSrc.connect(airBp);
      airBp.connect(streamAirGain);
      streamAirGain.connect(masterGain);
      streamAirGain.connect(reverbSend);
      airSrc.start();
    } catch {
      unlocked = false;
    }
  }

  function applyFoleyMute(isMuted) {
    muted = Boolean(isMuted);
    if (!muted) unlock();
    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.66, now, 0.16);
    }
  }

  // Studio Lyria Kyoto Sanctuary Score (lazy-loaded strictly on first user gesture or M!)
  const lyria = createLyriaSoundtrack({
    src: './assets/audio/komorebi.mp3',
    volume: 0.58,
    label: 'Kyoto Sanctuary · Lyria',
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

  function setMuted(isMuted) {
    const m = Boolean(isMuted);
    applyFoleyMute(m);
    if (m) {
      lyria.setMuted(true);
    } else {
      lyria.start();
    }
  }

  // Restrained acoustic water droplet (narrowband filtered noise pulse, zero pure-sine beep!)
  function playWaterDrip(intensity = 0.55) {
    if (!ctx || !noiseBuf || muted) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const f0 = 1350 + Math.random() * 540;
    bp.frequency.setValueAtTime(f0, now);
    bp.frequency.exponentialRampToValueAtTime(f0 * 1.48, now + 0.036);
    bp.Q.value = 8.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.044 * intensity, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    g.connect(reverbSend);
    src.start(now, Math.random() * 2.5, 0.06);
  }

  // Authentic Wooden Kyoto Shishi-Odoshi Bamboo Clack (filtered woody knock + hollow bamboo body + water tip!)
  function playShishiOdoshi() {
    if (!ctx || !noiseBuf || muted) return;
    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    // 1. Hollow bamboo cylinder striking wet garden stone (two tightly resonant wood bands excited by short noise)
    const bands = [
      { freq: 345 * jitter, q: 14.0, amp: 0.24, dur: 0.11 },
      { freq: 695 * jitter, q: 16.0, amp: 0.16, dur: 0.085 },
      { freq: 1180 * jitter, q: 10.0, amp: 0.09, dur: 0.045 },
    ];
    for (let i = 0; i < bands.length; i++) {
      const b = bands[i];
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(b.freq, now);
      bp.frequency.exponentialRampToValueAtTime(b.freq * 0.93, now + b.dur);
      bp.Q.value = b.q;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(b.amp, now + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + b.dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      g.connect(reverbSend);
      src.start(now, Math.random() * 2.5, b.dur + 0.02);
    }

    // 2. Soft secondary wooden settle tap (~180ms later) + brief water-pour trickle
    const t2 = now + 0.185;
    const settle = ctx.createBufferSource();
    settle.buffer = noiseBuf;
    const sbp = ctx.createBiquadFilter();
    sbp.type = 'bandpass';
    sbp.frequency.value = 410 * jitter;
    sbp.Q.value = 12.0;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t2);
    sg.gain.linearRampToValueAtTime(0.075, t2 + 0.003);
    sg.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.07);
    settle.connect(sbp);
    sbp.connect(sg);
    sg.connect(reverbSend);
    settle.start(t2, Math.random() * 2.5, 0.085);
  }

  // Surface-aware procedural footsteps (wood, tatami, wet_stone, water, gravel, stone)!
  function playFootstep(surface = 'stone', intensity = 1.0) {
    if (!ctx || !noiseBuf || muted) return;
    const now = ctx.currentTime;
    const jitter = 0.90 + Math.random() * 0.22;
    const gainScale = Math.max(0.25, Math.min(1.5, intensity));

    if (surface === 'tatami') {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.10 * gainScale, now + 0.010);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      osc.connect(og);
      og.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.11);

      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1750 * jitter;
      bp.Q.value = 1.5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.048 * gainScale, now + 0.012);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      ns.start(now, Math.random() * 1.5, 0.10);
    } else if (surface === 'wood') {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(118 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(54, now + 0.095);
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.16 * gainScale, now + 0.006);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      osc.connect(og);
      og.connect(masterGain);
      og.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.14);

      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620 * jitter;
      bp.Q.value = 2.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.09 * gainScale, now + 0.005);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      ns.start(now, Math.random() * 1.5, 0.09);
    } else if (surface === 'wet_stone') {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.055);
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.11 * gainScale, now + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
      osc.connect(og);
      og.connect(masterGain);
      og.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.075);

      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(2600 * jitter, now + 0.09);
      bp.Q.value = 1.9;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.13 * gainScale, now + 0.007);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      ng.connect(reverbSend);
      ns.start(now, Math.random() * 1.5, 0.13);
    } else if (surface === 'water') {
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(850 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(2400 * jitter, now + 0.14);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.15 * gainScale, now + 0.014);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      ng.connect(reverbSend);
      ns.start(now, Math.random() * 1.5, 0.28);
      if (Math.random() > 0.35) playWaterDrip(0.70 * gainScale);
    } else if (surface === 'gravel') {
      for (let gIdx = 0; gIdx < 3; gIdx++) {
        const dt = gIdx * 0.022;
        const ns = ctx.createBufferSource();
        ns.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = (2400 + gIdx * 750) * jitter;
        hp.Q.value = 2.0;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now + dt);
        ng.gain.linearRampToValueAtTime(0.075 * gainScale, now + dt + 0.006);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + dt + 0.055);
        ns.connect(hp);
        hp.connect(ng);
        ng.connect(masterGain);
        ns.start(now + dt, Math.random() * 2.0, 0.07);
      }
    } else {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(64, now + 0.048);
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.095 * gainScale, now + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(og);
      og.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.068);

      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1350 * jitter;
      bp.Q.value = 2.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.11 * gainScale, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      ng.connect(reverbSend);
      ns.start(now, Math.random() * 1.5, 0.08);
    }
  }

  function update(elapsed, camPos) {
    if (!ctx || muted) return;
    // Spatialize kakehi water stream to nearest bamboo spout (onsen pool & courtyard tsukubai!)
    if (streamGain && camPos) {
      const dPool = Math.hypot(camPos.x - (-3.65), camPos.z - (-5.45));
      const dCourt = Math.hypot(camPos.x - (-4.05), camPos.z - 2.75);
      const distSpout = Math.min(dPool, dCourt);
      const targetStream = Math.max(0.022, 0.11 / (1.0 + distSpout * 0.24));
      streamGain.gain.setTargetAtTime(targetStream, ctx.currentTime, 0.22);
      if (streamAirGain) {
        streamAirGain.gain.setTargetAtTime(targetStream * 0.34, ctx.currentTime, 0.22);
      }
    }
    // Gentle cedar mountain breeze breathes fuller outdoors in the autumn courtyard
    const outdoor = camPos ? Math.max(0, Math.min(1, (camPos.z - 1.4) / 4.5)) : 0.4;
    if (windGain) {
      windGain.gain.setTargetAtTime(0.058 + outdoor * 0.072, ctx.currentTime, 0.3);
    }

    if (elapsed >= nextDripTime) {
      playWaterDrip(0.40 + Math.random() * 0.40);
      nextDripTime = elapsed + 3.2 + Math.random() * 4.8;
    }
    // Distant wooden shishi-odoshi bamboo clack every ~14–22s!
    if (elapsed >= nextShishiTime) {
      playShishiOdoshi();
      nextShishiTime = elapsed + 14.0 + Math.random() * 8.0;
    }
  }

  return {
    lyria,
    get isMuted() { return muted; },
    get isUnlocked() { return unlocked; },
    unlock,
    setMuted,
    playFootstep,
    update,
    dispose() {
      lyria.dispose();
      if (ctx) {
        try { ctx.close(); } catch { /* noop */ }
      }
    },
  };
}
