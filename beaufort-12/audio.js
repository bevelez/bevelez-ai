// Beaufort 12 Studio Audio Engine: Lyria Orchestral Score + Realistic Filtered North Atlantic Storm Foley
// Zero arcade oscillator beeps/boops — filtered gale wind, crashing surf, rain-on-glass, thunder & hull creaks.

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export function createBeaufortAudio(options = {}) {
  const isLabOnly = Boolean(options.labOnly);

  const lyria = createLyriaSoundtrack({
    src: './assets/audio/beaufort-12.mp3',
    volume: 0.56,
    label: 'Beaufort 12 Tempest · Lyria',
    autoStartOnGesture: false,
    bindHotkey: false,
    onPlayingChange: (_playing, isMuted) => {
      syncFoleyMute(isMuted);
    },
  });

  let ctx = null;
  let masterGain = null;
  let cockpitFilter = null;
  let noiseBuffer = null;

  // Continuous acoustic foley bed nodes (100% filtered noise — zero raw oscillator hums/beeps)
  let oceanGain = null;
  let oceanFilter = null;
  let galeGain = null;
  let galeFilter = null;
  let hissGain = null;
  let hissFilter = null;
  let rainGain = null;
  let jetGain = null;
  let jetFilter = null;

  let initialized = false;
  let muted = Boolean(options.startMuted);
  let creakCooldown = 2.8;

  function createNoiseBuffer(audioCtx) {
    const sampleRate = audioCtx.sampleRate;
    const len = sampleRate * 4;
    const buf = audioCtx.createBuffer(2, len, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      // Warm pink-weighted noise via Paul Kellet 7-pole approximation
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
    masterGain.gain.value = muted ? 0 : 0.62;
    masterGain.connect(ctx.destination);

    // Master exterior/cockpit timbre filter (subtle cabin acoustic isolation)
    cockpitFilter = ctx.createBiquadFilter();
    cockpitFilter.type = 'lowpass';
    cockpitFilter.frequency.value = 14000;
    cockpitFilter.Q.value = 0.6;
    cockpitFilter.connect(masterGain);

    // 1. Deep North Atlantic Swell & Crashing Surf Bed
    const oceanSrc = ctx.createBufferSource();
    oceanSrc.buffer = noiseBuffer;
    oceanSrc.loop = true;
    oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 320;
    oceanFilter.Q.value = 0.85;
    oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.22;
    oceanSrc.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(cockpitFilter);
    oceanSrc.start();

    // 2. Howling North Atlantic Gale Wind Shear (filtered bandpass pink noise)
    const galeSrc = ctx.createBufferSource();
    galeSrc.buffer = noiseBuffer;
    galeSrc.loop = true;
    galeFilter = ctx.createBiquadFilter();
    galeFilter.type = 'bandpass';
    galeFilter.frequency.value = 540;
    galeFilter.Q.value = 2.6;
    galeGain = ctx.createGain();
    galeGain.gain.value = 0.08;
    galeSrc.connect(galeFilter);
    galeFilter.connect(galeGain);
    galeGain.connect(cockpitFilter);
    galeSrc.start();

    // 3. Windshield Rain Patter (bypasses cockpit muffle so rain stays crisp on glass)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;
    const rainBP = ctx.createBiquadFilter();
    rainBP.type = 'bandpass';
    rainBP.frequency.value = 3200;
    rainBP.Q.value = 0.72;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;
    rainSrc.connect(rainBP);
    rainBP.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    if (!isLabOnly) {
      // 4. Hull-Water Hydrodynamic Spray Hiss & Foil Wake Wash
      const hissSrc = ctx.createBufferSource();
      hissSrc.buffer = noiseBuffer;
      hissSrc.loop = true;
      hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'bandpass';
      hissFilter.frequency.value = 1280;
      hissFilter.Q.value = 0.62;
      hissGain = ctx.createGain();
      hissGain.gain.value = 0.0;
      hissSrc.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(cockpitFilter);
      hissSrc.start();

      // 5. Acoustic Hydrofoil Waterjet Rush (broadband sculpted air/water thrust — zero harsh sawtooth)
      const jetSrc = ctx.createBufferSource();
      jetSrc.buffer = noiseBuffer;
      jetSrc.loop = true;
      jetFilter = ctx.createBiquadFilter();
      jetFilter.type = 'bandpass';
      jetFilter.frequency.value = 210;
      jetFilter.Q.value = 1.65;
      jetGain = ctx.createGain();
      jetGain.gain.value = 0.0;
      jetSrc.connect(jetFilter);
      jetFilter.connect(jetGain);
      jetGain.connect(cockpitFilter);
      jetSrc.start();
    }

    initialized = true;
  }

  function syncFoleyMute(nextMuted) {
    muted = Boolean(nextMuted);
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.62, ctx.currentTime, 0.08);
    }
  }

  function unlock() {
    if (!initialized) initGraph();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!muted && lyria.getState() === 'idle') {
      lyria.start();
    }
  }

  function setMuted(nextMuted) {
    syncFoleyMute(nextMuted);
    lyria.setMuted(Boolean(nextMuted));
  }

  function toggleMute() {
    if (!initialized) unlock();
    const nextMuted = !muted;
    syncFoleyMute(nextMuted);
    lyria.setMuted(nextMuted);
    return muted;
  }

  function triggerHullCreak(intensity = 0.6) {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;
    const dur = 0.35 + Math.random() * 0.45;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const f0 = 140 + Math.random() * 110;
    bp.frequency.setValueAtTime(f0, now);
    bp.frequency.exponentialRampToValueAtTime(f0 * (0.62 + Math.random() * 0.25), now + dur);
    bp.Q.value = 8.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(0.055 * intensity, now + dur * 0.32);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(cockpitFilter);
    src.start(now, Math.random() * 1.5, dur + 0.05);
  }

  function update(dt, state = {}) {
    const storm = state.stormIntensity ?? 0.7;
    const speedKts = state.speedKts ?? 0;
    const speedNorm = Math.min(1.2, speedKts / 68);
    const boost = state.boostFactor ?? 0;
    const inWater = state.inWater !== undefined ? state.inWater : 1;
    const isCockpit = Boolean(state.isCockpit);
    const lensRain = state.lensRain ?? 0;

    // Modulate Lyria score warmth & intensity subtly with storm & cockpit shelter
    lyria.setIntensity(0.45 + storm * 0.35 + boost * 0.2, isCockpit ? 4200 : 16500);

    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Subtle interior cockpit acoustic isolation vs open chase air
    cockpitFilter.frequency.setTargetAtTime(isCockpit ? 2100 : 14500, now, 0.12);

    // Ocean & crashing surf roar
    const waveMod = 1.0 + 0.22 * Math.sin(now * 0.58) + 0.11 * Math.sin(now * 1.27);
    oceanFilter.frequency.setTargetAtTime((220 + storm * 440 + speedNorm * 190) * waveMod, now, 0.15);
    oceanGain.gain.setTargetAtTime(0.14 + storm * 0.22 + (1 - inWater) * 0.05, now, 0.12);

    // Howling gale wind shear
    const gust = 0.65 + 0.35 * Math.sin(now * 0.42 + 1.3) * Math.cos(now * 0.19);
    galeFilter.frequency.setTargetAtTime(380 + storm * 460 * gust + speedNorm * 260, now, 0.22);
    galeGain.gain.setTargetAtTime((0.035 + storm * 0.095) * gust, now, 0.20);

    // Windshield rain patter
    rainGain.gain.setTargetAtTime(lensRain * (isCockpit ? 0.15 : 0.08), now, 0.10);

    if (!isLabOnly && hissGain && jetGain) {
      // Hull hiss cuts out cleanly when launching airborne off 6m crests
      const targetHiss = inWater * (0.04 + speedNorm * 0.20 + boost * 0.12);
      hissGain.gain.setTargetAtTime(targetHiss, now, 0.06);
      hissFilter.frequency.setTargetAtTime(860 + speedNorm * 1550 + boost * 820, now, 0.08);

      // Filtered hydro-turbine rush (broadband water displacement)
      jetFilter.frequency.setTargetAtTime(160 + speedNorm * 280 + boost * 320, now, 0.08);
      jetGain.gain.setTargetAtTime(0.03 + speedNorm * 0.08 + boost * 0.08, now, 0.08);

      // Periodic strained carbon/rigging storm creak under heavy wave load
      creakCooldown -= dt;
      if (creakCooldown <= 0 && inWater > 0.5 && storm > 0.45) {
        triggerHullCreak(0.45 + storm * 0.55);
        creakCooldown = 2.6 + Math.random() * 4.2;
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
    crackGain.gain.linearRampToValueAtTime(0.48, start + 0.03);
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
    rollGain.gain.linearRampToValueAtTime(0.75, start + 0.14);
    rollGain.gain.setTargetAtTime(0.24, start + 0.5, 0.35);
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

    // Soft filtered noise rubber-blade sweep & damped mechanical stop (zero synth beep)
    const swooSrc = ctx.createBufferSource();
    swooSrc.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1320, now);
    bp.frequency.linearRampToValueAtTime(640, now + 0.24);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.052, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    swooSrc.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    swooSrc.start(now);
    swooSrc.stop(now + 0.28);

    const stopSrc = ctx.createBufferSource();
    stopSrc.buffer = noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 120;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.14, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    stopSrc.connect(lp);
    lp.connect(sg);
    sg.connect(masterGain);
    stopSrc.start(now);
    stopSrc.stop(now + 0.1);
  }

  function triggerSplash(strength = 0.7, _isCleanSlope = false) {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;
    const s = Math.min(1.2, Math.max(0.2, strength));

    // Heavy low-passed hydrodynamic hull slam (pure filtered acoustic noise)
    const slamSrc = ctx.createBufferSource();
    slamSrc.buffer = noiseBuffer;
    const slamLP = ctx.createBiquadFilter();
    slamLP.type = 'lowpass';
    slamLP.frequency.setValueAtTime(190, now);
    slamLP.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    const slamG = ctx.createGain();
    slamG.gain.setValueAtTime(0.45 * s, now);
    slamG.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    slamSrc.connect(slamLP);
    slamLP.connect(slamG);
    slamG.connect(masterGain);
    slamSrc.start(now);
    slamSrc.stop(now + 0.36);

    // Crashing spray roar burst
    const spSrc = ctx.createBufferSource();
    spSrc.buffer = noiseBuffer;
    const spF = ctx.createBiquadFilter();
    spF.type = 'bandpass';
    spF.frequency.setValueAtTime(1650, now);
    spF.frequency.exponentialRampToValueAtTime(400, now + 0.58);
    const spG = ctx.createGain();
    spG.gain.setValueAtTime(0.36 * s, now);
    spG.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
    spSrc.connect(spF);
    spF.connect(spG);
    spG.connect(cockpitFilter);
    spSrc.start(now);
    spSrc.stop(now + 0.66);
  }

  // Stripped arcade VHF beeps / triangle chord fanfare / ripple plinks -> realistic acoustic foley!
  function triggerVhfPing() {
    // Intentionally silent: zero arcade EPIRB digital beeps over the Lyria orchestral score.
  }

  function triggerRescueComplete() {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    // Realistic winch cable lock clunk + sea-swell surge instead of arcade arpeggio
    triggerHullCreak(0.85);
    triggerSplash(0.45, false);
  }

  function triggerCollision() {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;

    // Deep resonant steel-hull impact crunch (pure filtered noise bursts, zero sawtooth beep)
    const impactSrc = ctx.createBufferSource();
    impactSrc.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(280, now);
    f.frequency.exponentialRampToValueAtTime(65, now + 0.36);
    f.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.58, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    impactSrc.connect(f);
    f.connect(g);
    g.connect(masterGain);
    impactSrc.start(now);
    impactSrc.stop(now + 0.44);

    // Metallic hull scrape overtone
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = noiseBuffer;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 1650;
    nf.Q.value = 4.0;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    nSrc.connect(nf);
    nf.connect(ng);
    ng.connect(masterGain);
    nSrc.start(now);
    nSrc.stop(now + 0.28);
  }

  function triggerRipplePlink() {
    if (!initialized || !ctx || ctx.state !== 'running' || muted) return;
    triggerSplash(0.22, false);
  }

  return {
    lyria,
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
    triggerRipplePlink,
  };
}
