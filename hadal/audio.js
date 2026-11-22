// ============================================================================
// HADAL / GYROID ABYSS — Procedural Hydrophone & Bathyscaphe Web Audio Engine
// Zero external audio assets — pure Web Audio API synthesis
// ============================================================================

export function createHadalAudio() {
  let ctx = null;
  let masterGain = null;
  let echoIn = null;
  let echoDelays = [];
  let thrusterGain = null;
  let thrusterFilter = null;
  let bubbleLfoGain = null;
  let droneGain = null;
  let droneFilter = null;
  let threatOsc = null;
  let threatGain = null;

  let initialized = false;
  let muted = false;
  let groanTimer = 5.5;
  let lastLockTick = 0;

  function createNoiseBuffer(audioCtx, seconds = 2.5) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const ch = buf.getChannelData(0);
    // Warm pink-ish underwater noise via simple 3-pole leaky integrator
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.04) * 2.2));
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

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0.0001 : 0.72;
    masterGain.connect(ctx.destination);

    // 4-Tap Multi-Echo Abyssal Cavern Delay Bus
    echoIn = ctx.createGain();
    echoIn.gain.value = 0.65;
    const tapTimes = [0.24, 0.52, 0.88, 1.32];
    const tapGains = [0.46, 0.30, 0.19, 0.11];
    const tapCutoffs = [1650, 1100, 740, 480];

    echoDelays = [];
    for (let i = 0; i < tapTimes.length; i++) {
      const delay = ctx.createDelay(2.4);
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

    // Continuous Abyssal Pressure Sub-Drone (38 Hz + 56.5 Hz binaural depth bed)
    droneGain = ctx.createGain();
    droneGain.gain.value = 0.11;
    droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 115;

    const drone1 = ctx.createOscillator();
    drone1.type = 'sine';
    drone1.frequency.value = 38.0;
    const drone2 = ctx.createOscillator();
    drone2.type = 'triangle';
    drone2.frequency.value = 56.5;

    const d2Gain = ctx.createGain();
    d2Gain.gain.value = 0.35;
    drone1.connect(droneFilter);
    drone2.connect(d2Gain);
    d2Gain.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(masterGain);
    drone1.start();
    drone2.start();

    // Leviathan Proximity Sub-Bass Tension Pulse
    threatOsc = ctx.createOscillator();
    threatOsc.type = 'sine';
    threatOsc.frequency.value = 44.0;
    threatGain = ctx.createGain();
    threatGain.gain.value = 0.0001;
    threatOsc.connect(threatGain);
    threatGain.connect(masterGain);
    threatOsc.start();

    // Continuous 6-DOF Thruster Cavitation & Bubble Stream
    const noiseBuf = createNoiseBuffer(ctx, 2.5);
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    thrusterFilter = ctx.createBiquadFilter();
    thrusterFilter.type = 'bandpass';
    thrusterFilter.frequency.value = 260;
    thrusterFilter.Q.value = 1.6;

    thrusterGain = ctx.createGain();
    thrusterGain.gain.value = 0.015;

    // Bubble flutter LFO modulating bandpass frequency
    const bubbleLfo = ctx.createOscillator();
    bubbleLfo.type = 'sine';
    bubbleLfo.frequency.value = 9.5;
    bubbleLfoGain = ctx.createGain();
    bubbleLfoGain.gain.value = 65;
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

  function unlock() {
    if (!initialized) init();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function setMuted(val) {
    muted = Boolean(val);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.72, ctx.currentTime, 0.05);
    }
  }

  function isMuted() {
    return muted;
  }

  // Deep Metallic Active Sonar Ping with Cave-Distance-Coupled Multi-Tap Echoes
  function playSonarPing(wallDist = 28.0, strength = 1.0) {
    unlock();
    if (!ctx || muted) return;

    const now = ctx.currentTime;
    // Scale cave echo spacing organically by nearest SDF rock reflection distance
    const scale = Math.max(0.55, Math.min(1.65, wallDist / 26.0));
    const baseTaps = [0.22, 0.49, 0.84, 1.28];
    for (let i = 0; i < echoDelays.length; i++) {
      echoDelays[i].delayTime.setTargetAtTime(baseTaps[i] * scale, now, 0.04);
    }

    const pingBus = ctx.createGain();
    pingBus.gain.setValueAtTime(0.0001, now);
    pingBus.gain.linearRampToValueAtTime(0.32 * strength, now + 0.01);
    pingBus.gain.exponentialRampToValueAtTime(0.0005, now + 1.45);
    pingBus.connect(masterGain);
    pingBus.connect(echoIn);

    // Classic titanium deep-sea sonar bell harmonic triad
    const freqs = [1380, 2760, 690];
    const weights = [0.62, 0.24, 0.34];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 1 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.992, now + 1.35);

      const g = ctx.createGain();
      g.gain.value = weights[i];
      osc.connect(g);
      g.connect(pingBus);
      osc.start(now);
      osc.stop(now + 1.5);
    }

    // Subtle deep hydrophone pulse thump underneath the metallic ring
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(118, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.32);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.24 * strength, now);
    tg.gain.exponentialRampToValueAtTime(0.0005, now + 0.36);
    thump.connect(tg);
    tg.connect(masterGain);
    thump.start(now);
    thump.stop(now + 0.38);
  }

  // Pressurized Titanium Hull Groan & Creak in Deep Water
  function playHullGroan(depthNorm = 0.5) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const baseF = 58 + Math.random() * 34;
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.linearRampToValueAtTime(baseF * (0.76 + Math.random() * 0.14), now + 1.6);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(185 + depthNorm * 140, now);
    bp.frequency.linearRampToValueAtTime(110, now + 1.6);
    bp.Q.value = 8.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055 + depthNorm * 0.065, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.85);

    osc.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);
    osc.start(now);
    osc.stop(now + 1.9);
  }

  // Eerie Distant Abyssal Leviathan Sub-Bass Whale Groan
  function playLeviathanRoar(dist = 45) {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const prox = Math.max(0.2, Math.min(1.0, 1.0 - dist / 115.0));

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 1.9);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(52, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 2.1);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420 * prox + 120, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 2.0);
    lp.Q.value = 5.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24 * prox, now + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 2.25);

    osc.connect(lp);
    sub.connect(lp);
    lp.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);

    osc.start(now);
    sub.start(now);
    osc.stop(now + 2.3);
    sub.stop(now + 2.3);
  }

  // Salvage Beacon Telemetry Lock Pulse
  function playBeaconLockTick(progress) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastLockTick < 0.22) return;
    lastLockTick = now;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540 + progress * 580, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  // Black-Box Beacon Recovered Maritime Triad Chime
  function playBeaconRecovered() {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const t0 = now + i * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.9);
      osc.connect(g);
      g.connect(masterGain);
      g.connect(echoIn);
      osc.start(t0);
      osc.stop(t0 + 0.95);
    }
  }

  // Extraction Bell Docking Victory Chord
  function playExtractionVictory() {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const chord = [261.63, 392.0, 493.88, 587.33, 783.99];
    for (let i = 0; i < chord.length; i++) {
      const t0 = now + i * 0.1;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(chord[i], t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 2.2);
      osc.connect(g);
      g.connect(masterGain);
      g.connect(echoIn);
      osc.start(t0);
      osc.stop(t0 + 2.3);
    }
  }

  // Breadcrumb Golden Tether Buoy Deploy Cue
  function playBuoyDeploy() {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
    osc.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  // Floodlight Switch Mechanical Titanium Relay Click
  function playLampToggle(level = 1) {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(level === 0 ? 180 : level === 1 ? 290 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 950;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
    osc.connect(lp);
    lp.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // Hull Rock Scrape / Leviathan Strike Metallic Impact
  function playHullImpact(severity = 0.5) {
    unlock();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const sev = Math.max(0.15, Math.min(1.0, severity));

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 * (0.8 + sev * 0.4), now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32 * sev, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.46);
    osc.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  // Continuous Per-Frame Modulation (Thruster Bubbles, Pressure Drone, Threat Pulse)
  function update(dt, elapsed, state = {}) {
    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const speedNorm = Math.max(0, Math.min(1, state.speedNorm || 0));
    const depthNorm = Math.max(0, Math.min(1, (state.depth || 40) / 420));
    const threat = Math.max(0, Math.min(1, state.threatLevel || 0));

    // Thruster bubble cavitation swells smoothly with 6-DOF thrust
    thrusterGain.gain.setTargetAtTime(0.014 + speedNorm * 0.145, now, 0.08);
    thrusterFilter.frequency.setTargetAtTime(185 + speedNorm * 390, now, 0.08);
    bubbleLfoGain.gain.setTargetAtTime(45 + speedNorm * 140, now, 0.1);

    // Abyssal sub-bass drone deepens with hydrostatic pressure
    droneGain.gain.setTargetAtTime(0.08 + depthNorm * 0.10, now, 0.2);
    droneFilter.frequency.setTargetAtTime(125 - depthNorm * 45, now, 0.2);

    // Ominous pulsing sub-bass heartbeat when Leviathan stalks nearby
    const throb = threat > 0.08
      ? (0.5 + 0.5 * Math.sin(elapsed * (4.2 + threat * 4.5))) * threat * 0.20
      : 0.0001;
    threatGain.gain.setTargetAtTime(throb, now, 0.06);
    threatOsc.frequency.setTargetAtTime(42 + threat * 16, now, 0.1);

    // Organic sporadic pressurized hull groans in deep water
    groanTimer -= dt * (0.45 + depthNorm * 1.45);
    if (groanTimer <= 0) {
      groanTimer = 7.5 + Math.random() * 8.5;
      if (depthNorm > 0.22) {
        playHullGroan(depthNorm);
      }
    }
  }

  return {
    unlock,
    setMuted,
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
