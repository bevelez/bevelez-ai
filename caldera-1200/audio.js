// caldera-1200/audio.js
// 100% Procedural Web Audio Volcanic Caldera & 6x6 Crawler Soundscape
// Heavy diesel-electric crawler rumble, basalt cracking pops, pressurized cryo-foam hiss
// + obsidian glass-cooling crackles, and deep seismic sub-bass swells. Zero external files.

export class VolcanicAudio {
  constructor(options = {}) {
    this.isLab = Boolean(options.isLab);
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.initialized = false;
    this.noiseBuffer = null;

    // Continuous nodes
    this.subOsc = null;
    this.subGain = null;
    this.rumbleFilter = null;
    this.rumbleGain = null;

    // Rig engine nodes (game mode)
    this.dieselOsc1 = null;
    this.dieselOsc2 = null;
    this.whineOsc = null;
    this.engineGain = null;
    this.whineGain = null;
    this.cryoFilter = null;
    this.cryoGain = null;

    this._lastCrackTime = 0;
    this._lastQuenchTime = 0;
  }

  _ensureInit() {
    if (this.initialized) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      this.ctx = new AudioCtx();
    } catch {
      return false;
    }

    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(ctx.destination);

    // Pre-generate 2-second white/pink noise buffer for volcanic rumble, cryo hiss & cracks
    const sr = ctx.sampleRate;
    const len = sr * 2;
    this.noiseBuffer = ctx.createBuffer(1, len, sr);
    const ch = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }

    // 1. Deep Seismic Caldera Sub-Bass & Magma Bed (continuous)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.noiseBuffer;
    rumbleSrc.loop = true;

    this.rumbleFilter = ctx.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.frequency.value = 82;
    this.rumbleFilter.Q.value = 1.6;

    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = 0.24;

    rumbleSrc.connect(this.rumbleFilter);
    this.rumbleFilter.connect(this.rumbleGain);
    this.rumbleGain.connect(this.master);
    rumbleSrc.start();

    this.subOsc = ctx.createOscillator();
    this.subOsc.type = 'sine';
    this.subOsc.frequency.value = 36;
    this.subGain = ctx.createGain();
    this.subGain.gain.value = 0.12;
    this.subOsc.connect(this.subGain);
    this.subGain.connect(this.master);
    this.subOsc.start();

    // 2. Pressurized Cryo-Foam Continuous High-Pressure Hiss
    const cryoSrc = ctx.createBufferSource();
    cryoSrc.buffer = this.noiseBuffer;
    cryoSrc.loop = true;
    this.cryoFilter = ctx.createBiquadFilter();
    this.cryoFilter.type = 'bandpass';
    this.cryoFilter.frequency.value = 2800;
    this.cryoFilter.Q.value = 1.25;
    this.cryoGain = ctx.createGain();
    this.cryoGain.gain.value = 0.0;
    cryoSrc.connect(this.cryoFilter);
    this.cryoFilter.connect(this.cryoGain);
    this.cryoGain.connect(this.master);
    cryoSrc.start();

    // 3. Heavy Diesel-Electric 6x6 Crawler Engine (game mode)
    if (!this.isLab) {
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0.0;
      const engLP = ctx.createBiquadFilter();
      engLP.type = 'lowpass';
      engLP.frequency.value = 260;

      this.dieselOsc1 = ctx.createOscillator();
      this.dieselOsc1.type = 'sawtooth';
      this.dieselOsc1.frequency.value = 38;

      this.dieselOsc2 = ctx.createOscillator();
      this.dieselOsc2.type = 'triangle';
      this.dieselOsc2.frequency.value = 57;

      this.dieselOsc1.connect(engLP);
      this.dieselOsc2.connect(engLP);
      engLP.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.dieselOsc1.start();
      this.dieselOsc2.start();

      // Electric 6-wheel hub-motor traction whine
      this.whineOsc = ctx.createOscillator();
      this.whineOsc.type = 'triangle';
      this.whineOsc.frequency.value = 190;
      const whineBP = ctx.createBiquadFilter();
      whineBP.type = 'bandpass';
      whineBP.frequency.value = 620;
      whineBP.Q.value = 3.2;
      this.whineGain = ctx.createGain();
      this.whineGain.gain.value = 0.0;
      this.whineOsc.connect(whineBP);
      whineBP.connect(this.whineGain);
      this.whineGain.connect(this.master);
      this.whineOsc.start();
    }

    this.initialized = true;
    return true;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled) {
      if (!this._ensureInit()) {
        this.enabled = false;
        return false;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.46, now, 0.08);
    } else if (this.initialized && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.0, now, 0.06);
    }
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  // Updates continuous diesel-electric 6x6 rumble, diff-lock whine & cryo hiss
  updateRigAudio(speed, throttle, diffLock, cryoFiring, plateDanger = 0, pyroIntensity = 0) {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (this.dieselOsc1 && this.engineGain) {
      const rpm = 34 + speed * 2.3 + throttle * 16 + (diffLock ? 18 : 0);
      this.dieselOsc1.frequency.setTargetAtTime(rpm, now, 0.06);
      this.dieselOsc2.frequency.setTargetAtTime(rpm * 1.498, now, 0.06);
      const engVol = 0.10 + throttle * 0.11 + (diffLock ? 0.07 : 0);
      this.engineGain.gain.setTargetAtTime(engVol, now, 0.06);

      const whineFreq = 180 + speed * 26 + (diffLock ? 150 : 0);
      this.whineOsc.frequency.setTargetAtTime(whineFreq, now, 0.05);
      this.whineGain.gain.setTargetAtTime(Math.min(0.08, speed * 0.0042 + (diffLock ? 0.032 : 0)), now, 0.06);
    }

    // Pressurized Cryo-Foam jet hiss
    const targetCryo = cryoFiring ? 0.24 : 0.0;
    this.cryoGain.gain.setTargetAtTime(targetCryo, now, 0.04);
    if (cryoFiring) {
      this.cryoFilter.frequency.setTargetAtTime(2400 + Math.random() * 900, now, 0.05);
    }

    // Seismic caldera swell responds to plate collapse & advancing pyroclastic wall
    const sev = Math.max(plateDanger, pyroIntensity);
    this.rumbleFilter.frequency.setTargetAtTime(78 + sev * 130, now, 0.12);
    this.rumbleGain.gain.setTargetAtTime(0.22 + sev * 0.28, now, 0.12);
    this.subOsc.frequency.setTargetAtTime(34 + sev * 14, now, 0.14);
    this.subGain.gain.setTargetAtTime(0.11 + sev * 0.16, now, 0.14);
  }

  // Updates subtle lab brush sound (molten magma sizzle vs glacier ice resonance vs cryo hiss)
  updateLabAudio(mode, isDragging, isCryo, ambientHeat) {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    const targetCryo = isDragging && isCryo ? 0.22 : 0.0;
    this.cryoGain.gain.setTargetAtTime(targetCryo, now, 0.04);
    this.rumbleFilter.frequency.setTargetAtTime(65 + ambientHeat * 95 + (isDragging && !isCryo ? 90 : 0), now, 0.1);
    this.rumbleGain.gain.setTargetAtTime(mode > 0.5 ? 0.12 : 0.20 + ambientHeat * 0.14, now, 0.12);
    this.subOsc.frequency.setTargetAtTime(mode > 0.5 ? 52 : 34 + ambientHeat * 10, now, 0.18);
  }

  // Sharp rocky basalt fracture crack + deep sub-thud
  playBasaltCrack(intensity = 0.8) {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    if (now - this._lastCrackTime < 0.09) return;
    this._lastCrackTime = now;

    const ctx = this.ctx;
    // High-energy rocky snap
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650 + Math.random() * 800, now);
    bp.Q.value = 2.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(now, Math.random() * 1.2, 0.16);

    // Sub-rock shift thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.22 * intensity, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  // Obsidian glass-cooling crystalline crackle & thermal ping when Cryo-Foam freezes magma!
  playGlassQuench() {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    if (now - this._lastQuenchTime < 0.075) return;
    this._lastQuenchTime = now;

    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const baseF = 2400 + Math.random() * 3400;
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.exponentialRampToValueAtTime(baseF * 0.62, now + 0.075);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  // Deep volcanic seismic pulse boom
  playEruptionPulse() {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 1.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.3);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 1.1);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.master);
    src.start(now, 0, 1.25);
  }

  // Harmonic confirmation chime when securing a Seismic Research Core or completing extraction
  playCoreChime(index = 0) {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    const ctx = this.ctx;
    const chords = [
      [330, 495, 660],
      [392, 587, 784],
      [440, 659, 880],
      [523.25, 659.25, 783.99, 1046.5],
    ];
    const notes = chords[Math.min(index, chords.length - 1)];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.055);
      g.gain.linearRampToValueAtTime(0.16, now + i * 0.055 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.055 + 0.65);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.7);
    });
  }
}
