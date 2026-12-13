// KOMOREBI — Cassette No. 18
// Pure Procedural Web Audio API Spatial Kyoto Soundscape:
// Surface-aware footsteps (hollow cedar planks, wet bathhouse stone with slap-echo,
// shallow water splashes, mossy courtyard gravel) + serene rain-cleared mountain breeze,
// trickling bamboo kakehi stream, distant shishi-odoshi bamboo clack, water drips & furin chimes.

export function createKomorebiAudio() {
  let ctx = null;
  let masterGain = null;
  let reverbSend = null;
  let noiseBuf = null;
  let muted = false;
  let unlocked = false;

  // Ambient loop nodes & scheduling timers
  let streamGain = null;
  let windGain = null;
  let nextShishiTime = 7.5;
  let nextDripTime = 2.2;
  let nextChimeTime = 12.0;
  let nextBirdTime = 6.5;
  let cicadaGain = null;

  function createNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 3;
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.12) * 0.65;
      }
    }
    return buf;
  }

  function createBathhouseImpulse(audioCtx) {
    const sr = audioCtx.sampleRate;
    const len = Math.floor(sr * 1.45);
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 3.4);
        // Subtle early tiled-room reflections + warm cedar tail
        d[i] = (Math.random() * 2 - 1) * env * 0.42;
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
      masterGain.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 0.72, ctx.currentTime + 1.2);
      masterGain.connect(ctx.destination);

      // Subtle tiled-bathhouse / courtyard convolution reverb bus
      const conv = ctx.createConvolver();
      conv.buffer = createBathhouseImpulse(ctx);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.34;
      reverbSend.connect(conv);
      conv.connect(masterGain);

      noiseBuf = createNoiseBuffer(ctx);

      // 1. Serene Kyoto Cedar Mountain Breeze (bandpass-filtered stereo pink noise)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 390;
      windFilter.Q.value = 1.4;

      const windLfo = ctx.createOscillator();
      windLfo.frequency.value = 0.11;
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.value = 140;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);
      windLfo.start();

      windGain = ctx.createGain();
      windGain.gain.value = 0.11;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);
      windSrc.start();

      // 2. Continuous Trickling Bamboo Kakehi Water Stream into Onsen Pool
      const streamSrc = ctx.createBufferSource();
      streamSrc.buffer = noiseBuf;
      streamSrc.loop = true;

      const streamBp = ctx.createBiquadFilter();
      streamBp.type = 'bandpass';
      streamBp.frequency.value = 1450;
      streamBp.Q.value = 2.6;

      const streamMod = ctx.createOscillator();
      streamMod.frequency.value = 2.7;
      const streamModG = ctx.createGain();
      streamModG.gain.value = 280;
      streamMod.connect(streamModG);
      streamModG.connect(streamBp.frequency);
      streamMod.start();

      streamGain = ctx.createGain();
      streamGain.gain.value = 0.055;
      streamSrc.connect(streamBp);
      streamBp.connect(streamGain);
      streamGain.connect(masterGain);
      streamGain.connect(reverbSend);
      streamSrc.start();

      // 3. Soft distant Kyoto autumn dusk cicadas (high airy shimmer outdoors)
      const cicSrc = ctx.createBufferSource();
      cicSrc.buffer = noiseBuf;
      cicSrc.loop = true;
      const cicBp = ctx.createBiquadFilter();
      cicBp.type = 'bandpass';
      cicBp.frequency.value = 4650;
      cicBp.Q.value = 6.5;
      cicadaGain = ctx.createGain();
      cicadaGain.gain.value = 0.006;
      cicSrc.connect(cicBp);
      cicBp.connect(cicadaGain);
      cicadaGain.connect(masterGain);
      cicSrc.start();
    } catch {
      unlocked = false;
    }
  }

  function setMuted(isMuted) {
    muted = Boolean(isMuted);
    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.72, now, 0.12);
    }
  }

  function playWaterDrip(intensity = 0.6) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f0 = 1250 + Math.random() * 680;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.72, now + 0.055);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.048 * intensity, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g);
    g.connect(masterGain);
    g.connect(reverbSend);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  // Authentic Kyoto bamboo shishi-odoshi hollow clack!
  function playShishiOdoshi() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const freqs = [385, 760, 1280];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * (0.97 + Math.random() * 0.06), now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.11);
      const amp = idx === 0 ? 0.11 : (idx === 1 ? 0.055 : 0.025);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (0.14 - idx * 0.025));
      osc.connect(g);
      g.connect(masterGain);
      g.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.18);
    });
  }

  // Subtle Kyoto temple bronze wind-chime (pentatonic Hirajoshi / Yo resonance)
  function playTempleChime() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const notes = [587.33, 659.25, 783.99, 880.0, 1174.66]; // D5, E5, G5, A5, D6
    const f = notes[Math.floor(Math.random() * notes.length)];
    [1.0, 2.756].forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f * ratio;
      const amp = idx === 0 ? 0.028 : 0.011;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 2.6 : 1.1));
      osc.connect(g);
      g.connect(reverbSend);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 2.8);
    });
  }

  // Surface-aware procedural footsteps (wood, tatami, wet_stone, water, gravel, stone)!
  function playFootstep(surface = 'stone', intensity = 1.0) {
    if (!ctx || !noiseBuf || muted) return;
    const now = ctx.currentTime;
    const jitter = 0.90 + Math.random() * 0.22;
    const gainScale = Math.max(0.25, Math.min(1.5, intensity));

    if (surface === 'tatami') {
      // Soft muffled woven-rush tatami mat pad + delicate straw brush rustle
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.11 * gainScale, now + 0.010);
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
      // Hollow resonant aged-cedar engawa plank thump + subtle dry floorboard creak!
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(118 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(54, now + 0.095);
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.18 * gainScale, now + 0.006);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      osc.connect(og);
      og.connect(masterGain);
      og.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.14);

      // Dry wooden shoe tap + faint creak harmonic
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
      // Damp Kyoto basalt bathhouse deck slap + thin water-film shimmer + tiled room echo
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.055);
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.12 * gainScale, now + 0.004);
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
      ng.gain.linearRampToValueAtTime(0.135 * gainScale, now + 0.007);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      ng.connect(reverbSend);
      ns.start(now, Math.random() * 1.5, 0.13);
    } else if (surface === 'water') {
      // Shallow splashing wade + sparkling water droplets!
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(850 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(2400 * jitter, now + 0.14);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.16 * gainScale, now + 0.014);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      ng.connect(reverbSend);
      ns.start(now, Math.random() * 1.5, 0.28);
      if (Math.random() > 0.35) playWaterDrip(0.75 * gainScale);
    } else if (surface === 'gravel') {
      // Crunchy mossy garden gravel grains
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
      // Dry Kyoto granite stepping stone / courtyard flagstone tap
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

  // Distant Kyoto autumn mountain songbird (soft flute-like two-note trill)
  function playMountainBird() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const base = 2480 + Math.random() * 620;
    const notes = [base, base * 1.18, base * 0.94];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, t0 + 0.09);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.012, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
      osc.connect(g);
      g.connect(reverbSend);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  function update(elapsed, camPos) {
    if (!ctx || muted) return;
    // Spatialize kakehi water trickle to nearest bamboo spout (pool & courtyard tsukubai!)
    if (streamGain && camPos) {
      const dPool = Math.hypot(camPos.x - (-3.65), camPos.z - (-5.45));
      const dCourt = Math.hypot(camPos.x - (-4.05), camPos.z - 2.75);
      const distSpout = Math.min(dPool, dCourt);
      const targetStream = Math.max(0.018, 0.12 / (1.0 + distSpout * 0.24));
      streamGain.gain.setTargetAtTime(targetStream, ctx.currentTime, 0.2);
    }
    // Breeze & distant cicadas fuller outdoors in the courtyard
    const outdoor = camPos ? Math.max(0, Math.min(1, (camPos.z - 1.4) / 4.5)) : 0.4;
    if (windGain) {
      windGain.gain.setTargetAtTime(0.070 + outdoor * 0.085, ctx.currentTime, 0.3);
    }
    if (cicadaGain) {
      const pulse = 0.72 + 0.28 * Math.sin(elapsed * 0.55);
      cicadaGain.gain.setTargetAtTime((0.002 + outdoor * 0.009) * pulse, ctx.currentTime, 0.4);
    }

    if (elapsed >= nextDripTime) {
      playWaterDrip(0.45 + Math.random() * 0.45);
      nextDripTime = elapsed + 2.4 + Math.random() * 4.2;
    }
    if (elapsed >= nextShishiTime) {
      playShishiOdoshi();
      nextShishiTime = elapsed + 11.5 + Math.random() * 7.5;
    }
    if (elapsed >= nextChimeTime) {
      playTempleChime();
      nextChimeTime = elapsed + 15.0 + Math.random() * 13.0;
    }
    if (elapsed >= nextBirdTime) {
      if (outdoor > 0.25) playMountainBird();
      nextBirdTime = elapsed + 9.0 + Math.random() * 11.0;
    }
  }

  return {
    get isMuted() { return muted; },
    get isUnlocked() { return unlocked; },
    unlock,
    setMuted,
    playFootstep,
    update,
    dispose() {
      if (ctx) {
        try { ctx.close(); } catch {}
      }
    }
  };
}
