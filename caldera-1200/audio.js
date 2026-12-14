// caldera-1200/audio.js
// Lyria Studio Soundtrack + Filtered Acoustic Volcanic Caldera & Heavy 6x6 Crawler Foley
// Zero generic synth oscillators or arcade arpeggios — uses Lyria stereo soundtrack bed layered
// with filtered seismic caldera rumble, broadband diesel-electric crawler rumble, pressurized
// cryo-foam hiss, basalt fracture snaps, and thermal obsidian steam-quench crackles.

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export class VolcanicAudio {
  constructor(options = {}) {
    this.isLab = Boolean(options.isLab);
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.initialized = false;
    this.noiseBuffer = null;
    this.pinkBuffer = null;

    // Continuous filtered acoustic nodes
    this.rumbleFilter = null;
    this.rumbleGain = null;
    this.magmaBodyFilter = null;
    this.magmaBodyGain = null;

    // Heavy broadband 6x6 crawler drivetrain + tire gravel bed (zero sawtooth buzzers!)
    this.engineFilter = null;
    this.engineGain = null;
    this.engineLfo = null;
    this.engineLfoGain = null;
    this.tireFilter = null;
    this.tireGain = null;
    this.cryoFilter = null;
    this.cryoGain = null;

    this._lastCrackTime = 0;
    this._lastQuenchTime = 0;

    // Lyria studio stereo soundtrack (lazy-loaded on first user gesture; graceful 404 fallback)
    this.lyria = createLyriaSoundtrack({
      src: './assets/audio/caldera-1200.mp3',
      volume: 0.56,
      crossfadeSec: 2.2,
      autoStartOnGesture: false,
      bindHotkey: false,
      label: 'Caldera 1200 · Lyria',
    });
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

    // Pre-generate 3-second white & warm pink/brown noise buffers for organic acoustic foley
    const sr = ctx.sampleRate;
    const len = sr * 3;
    this.noiseBuffer = ctx.createBuffer(1, len, sr);
    const ch = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }

    this.pinkBuffer = ctx.createBuffer(1, len, sr);
    const pch = this.pinkBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11));
      b6 = white * 0.115926;
    }

    // 1. Deep Seismic Caldera Sub-Rumble & Convection Roar (100% filtered acoustic pink noise)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.pinkBuffer;
    rumbleSrc.loop = true;

    this.rumbleFilter = ctx.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.frequency.value = 72;
    this.rumbleFilter.Q.value = 1.4;

    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = 0.34;

    rumbleSrc.connect(this.rumbleFilter);
    this.rumbleFilter.connect(this.rumbleGain);
    this.rumbleGain.connect(this.master);
    rumbleSrc.start();

    // Warm resonant magma vent cavern breath
    const ventSrc = ctx.createBufferSource();
    ventSrc.buffer = this.pinkBuffer;
    ventSrc.loop = true;
    this.magmaBodyFilter = ctx.createBiquadFilter();
    this.magmaBodyFilter.type = 'bandpass';
    this.magmaBodyFilter.frequency.value = 138;
    this.magmaBodyFilter.Q.value = 1.1;
    this.magmaBodyGain = ctx.createGain();
    this.magmaBodyGain.gain.value = 0.14;
    ventSrc.connect(this.magmaBodyFilter);
    this.magmaBodyFilter.connect(this.magmaBodyGain);
    this.magmaBodyGain.connect(this.master);
    ventSrc.start(0, 0.7);

    // 2. Pressurized Cryo-Foam Continuous High-Pressure Liquid-N2 Hiss
    const cryoSrc = ctx.createBufferSource();
    cryoSrc.buffer = this.noiseBuffer;
    cryoSrc.loop = true;
    this.cryoFilter = ctx.createBiquadFilter();
    this.cryoFilter.type = 'bandpass';
    this.cryoFilter.frequency.value = 2600;
    this.cryoFilter.Q.value = 1.15;
    this.cryoGain = ctx.createGain();
    this.cryoGain.gain.value = 0.0;
    cryoSrc.connect(this.cryoFilter);
    this.cryoFilter.connect(this.cryoGain);
    this.cryoGain.connect(this.master);
    cryoSrc.start();

    // 3. Heavy Filtered Broadband 6x6 Diesel-Electric Crawler Drivetrain + Basalt Tire Crunch
    if (!this.isLab) {
      const engSrc = ctx.createBufferSource();
      engSrc.buffer = this.pinkBuffer;
      engSrc.loop = true;

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'bandpass';
      this.engineFilter.frequency.value = 78;
      this.engineFilter.Q.value = 2.6;

      const engLP = ctx.createBiquadFilter();
      engLP.type = 'lowpass';
      engLP.frequency.value = 180;

      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0.0;

      // Subtle mechanical combustion/drivetrain thrum LFO (modulates gain softly, never audible pitch beep!)
      this.engineLfo = ctx.createOscillator();
      this.engineLfo.type = 'sine';
      this.engineLfo.frequency.value = 16;
      this.engineLfoGain = ctx.createGain();
      this.engineLfoGain.gain.value = 0.035;
      this.engineLfo.connect(this.engineLfoGain);
      this.engineLfoGain.connect(this.engineGain.gain);

      engSrc.connect(this.engineFilter);
      this.engineFilter.connect(engLP);
      engLP.connect(this.engineGain);
      this.engineGain.connect(this.master);
      engSrc.start(0, 1.3);
      this.engineLfo.start();

      // Heavy 6-wheel basalt gravel & volcanic slag rolling noise
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = this.noiseBuffer;
      tireSrc.loop = true;
      this.tireFilter = ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 420;
      this.tireFilter.Q.value = 0.95;
      this.tireGain = ctx.createGain();
      this.tireGain.gain.value = 0.0;
      tireSrc.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.master);
      tireSrc.start(0, 0.4);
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
      this.master.gain.setTargetAtTime(0.46, now, 0.12);
      if (this.lyria) this.lyria.play().catch(() => {});
    } else {
      if (this.initialized && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(0.0, now, 0.08);
      }
      if (this.lyria) this.lyria.pause();
    }
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  // Updates continuous filtered 6x6 broadband drivetrain, basalt tire crunch, seismic swell & cryo hiss
  updateRigAudio(speed, throttle, diffLock, cryoFiring, plateDanger = 0, pyroIntensity = 0) {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (this.engineFilter && this.engineGain) {
      const centerFreq = 64 + speed * 3.4 + throttle * 26 + (diffLock ? 22 : 0);
      this.engineFilter.frequency.setTargetAtTime(centerFreq, now, 0.08);
      const lfoHz = 13 + speed * 1.15 + throttle * 7.5 + (diffLock ? 5 : 0);
      this.engineLfo.frequency.setTargetAtTime(lfoHz, now, 0.08);
      const engVol = 0.14 + throttle * 0.16 + Math.min(0.10, speed * 0.005) + (diffLock ? 0.08 : 0);
      this.engineGain.gain.setTargetAtTime(engVol, now, 0.08);
      this.engineLfoGain.gain.setTargetAtTime(engVol * 0.24, now, 0.08);

      const tireVol = Math.min(0.14, speed * 0.0085 + (diffLock && speed > 0.5 ? 0.03 : 0));
      this.tireFilter.frequency.setTargetAtTime(320 + speed * 24, now, 0.08);
      this.tireGain.gain.setTargetAtTime(tireVol, now, 0.08);
    }

    // Pressurized Cryo-Foam jet hiss
    const targetCryo = cryoFiring ? 0.22 : 0.0;
    this.cryoGain.gain.setTargetAtTime(targetCryo, now, 0.05);
    if (cryoFiring) {
      this.cryoFilter.frequency.setTargetAtTime(2200 + Math.random() * 850, now, 0.05);
    }

    // Seismic caldera swell responds to plate collapse & advancing pyroclastic wall
    const sev = Math.max(plateDanger, pyroIntensity);
    this.rumbleFilter.frequency.setTargetAtTime(68 + sev * 115, now, 0.14);
    this.rumbleGain.gain.setTargetAtTime(0.30 + sev * 0.32, now, 0.14);
    this.magmaBodyFilter.frequency.setTargetAtTime(125 + sev * 95, now, 0.16);
    this.magmaBodyGain.gain.setTargetAtTime(0.12 + sev * 0.20, now, 0.16);
  }

  // Updates subtle lab brush sound (molten magma convection vs glacier wind vs cryo hiss)
  updateLabAudio(mode, isDragging, isCryo, ambientHeat) {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    const targetCryo = isDragging && isCryo ? 0.20 : 0.0;
    this.cryoGain.gain.setTargetAtTime(targetCryo, now, 0.05);
    this.rumbleFilter.frequency.setTargetAtTime(60 + ambientHeat * 85 + (isDragging && !isCryo ? 80 : 0), now, 0.12);
    this.rumbleGain.gain.setTargetAtTime(mode > 0.5 ? 0.16 : 0.26 + ambientHeat * 0.16, now, 0.12);
    this.magmaBodyFilter.frequency.setTargetAtTime(mode > 0.5 ? 240 : 120 + ambientHeat * 65, now, 0.18);
  }

  // Sharp rocky basalt fracture snap + deep sub-rock thump (pure filtered acoustic transients)
  playBasaltCrack(intensity = 0.8) {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    if (now - this._lastCrackTime < 0.09) return;
    this._lastCrackTime = now;

    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520 + Math.random() * 680, now);
    bp.Q.value = 2.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(now, Math.random() * 1.4, 0.18);

    // Low seismic granite drop
    const lowSrc = ctx.createBufferSource();
    lowSrc.buffer = this.pinkBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, now);
    lp.frequency.exponentialRampToValueAtTime(42, now + 0.26);
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0.32 * intensity, now);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    lowSrc.connect(lp);
    lp.connect(lg);
    lg.connect(this.master);
    lowSrc.start(now, Math.random() * 1.4, 0.3);
  }

  // Acoustic obsidian glass-cooling steam quench & micro-fracture crackle (zero sine pings!)
  playGlassQuench() {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    if (now - this._lastQuenchTime < 0.085) return;
    this._lastQuenchTime = now;

    const ctx = this.ctx;
    // Crisp high-temperature steam burst + vitreous cooling crackle
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3200 + Math.random() * 1600, now);
    hp.Q.value = 3.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(now, Math.random() * 1.6, 0.13);
  }

  // Deep volcanic seismic pressure wave boom (filtered acoustic sub-noise)
  playEruptionPulse() {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + 1.35);
    lp.Q.value = 2.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.54, now + 0.04);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.master);
    src.start(now, Math.random() * 0.8, 1.5);
  }

  // Heavy mechanical pneumatic core lock-in & warm resonant metallic latch (zero arcade chords!)
  playCoreChime(index = 0) {
    if (!this.enabled || !this.initialized) return;
    const now = this.ctx.currentTime;
    const ctx = this.ctx;

    // 1. Heavy hydraulic lock thud
    const thudSrc = ctx.createBufferSource();
    thudSrc.buffer = this.pinkBuffer;
    const thudLP = ctx.createBiquadFilter();
    thudLP.type = 'lowpass';
    thudLP.frequency.setValueAtTime(220 + index * 30, now);
    thudLP.frequency.exponentialRampToValueAtTime(55, now + 0.22);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.32, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thudSrc.connect(thudLP);
    thudLP.connect(tg);
    tg.connect(this.master);
    thudSrc.start(now, Math.random() * 1.1, 0.28);

    // 2. Pneumatic seal vent release hiss
    const hissSrc = ctx.createBufferSource();
    hissSrc.buffer = this.noiseBuffer;
    const hissBP = ctx.createBiquadFilter();
    hissBP.type = 'bandpass';
    hissBP.frequency.setValueAtTime(1650 + index * 180, now + 0.04);
    hissBP.Q.value = 1.6;
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.001, now + 0.04);
    hg.gain.linearRampToValueAtTime(0.14, now + 0.07);
    hg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    hissSrc.connect(hissBP);
    hissBP.connect(hg);
    hg.connect(this.master);
    hissSrc.start(now + 0.04, Math.random() * 1.2, 0.36);
  }
}
