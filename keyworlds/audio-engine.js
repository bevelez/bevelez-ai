// keyworlds/audio-engine.js — Custom Lubed Mechanical Keycap Thock + Harmonic Chimes + Real Lyria 3.5 Stereo Score
// Zero harsh toy beeps: physically filtered PBT switch thock + pentatonic acoustic chimes + equal-power Lyria soundtrack.

import { createLyriaSoundtrack } from '../engine/afterlight/lyria-audio.js';

export class KeyworldsAudio {
  constructor() {
    this.ctx = null;
    this.noiseBuf = null;
    this.muted = false;
    this.musicActive = false;
    this.currentSrc = './assets/audio/temple-of-time.mp3';
    this.lyria = createLyriaSoundtrack({
      src: this.currentSrc,
      volume: 0.30,
      crossfadeSec: 3.0,
      autoStartOnGesture: false,
      bindHotkey: false,
      label: 'KEYWORLDS Lyria Score'
    });
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        // Pre-bake 60ms short filtered noise burst for authentic tactile mechanical key-switch impulse
        const len = Math.floor(this.ctx.sampleRate * 0.06);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.exp(-i / (len * 0.16));
          data[i] = (Math.random() * 2 - 1) * env;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setRealmTrack(src) {
    if (!src || src === this.currentSrc) return;
    this.currentSrc = src;
    const wasPlaying = this.musicActive && !this.muted;
    this.lyria?.dispose?.();
    this.lyria = createLyriaSoundtrack({
      src,
      volume: 0.30,
      crossfadeSec: 3.0,
      autoStartOnGesture: false,
      bindHotkey: false,
      label: 'KEYWORLDS Lyria Score'
    });
    if (wasPlaying) {
      this.lyria.start?.();
    }
  }

  toggleMute() {
    this.unlock();
    this.muted = !this.muted;
    if (this.muted) {
      this.lyria?.setMuted?.(true);
      this.musicActive = false;
    } else {
      this.lyria?.setMuted?.(false);
      this.lyria?.start?.();
      this.musicActive = true;
    }
    return !this.muted;
  }

  ensureMusicOnGesture() {
    this.unlock();
    if (!this.muted && !this.musicActive) {
      this.musicActive = true;
      this.lyria?.setMuted?.(false);
      this.lyria?.start?.();
    }
  }

  // Tactile lubed PBT mechanical keyboard "THOCK" (distinct weighty spacebar vs alpha key!)
  playKeyThock(isSpace = false, streak = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;

    const now = this.ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    // 1. Woody PBT switch bottom-out body resonance (short damped sine punch)
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = isSpace ? 128 : 195 + Math.min(streak, 15) * 4;
    osc.frequency.setValueAtTime(baseFreq * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, now + 0.048);

    oscGain.gain.setValueAtTime(isSpace ? 0.24 : 0.17, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(oscGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);

    // 2. Crisp tactile stem click (band-passed noise transient)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (isSpace ? 1450 : 2350) * pitchJitter;
    bp.Q.value = 1.9;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(isSpace ? 0.20 : 0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    src.connect(bp).connect(nGain).connect(this.ctx.destination);
    src.start(now);
  }

  // Warm pentatonic crystal-marimba SLAM chord on word clear!
  playWordSlam(streak = 1) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    // Warm D-major pentatonic harmonic intervals
    const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99];
    const rootIdx = Math.min(scale.length - 3, Math.floor(streak / 2));
    const freqs = [scale[rootIdx], scale[rootIdx + 2], scale[Math.min(scale.length - 1, rootIdx + 4)]];

    freqs.forEach((f, i) => {
      const t0 = now + i * 0.032;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.11 - i * 0.02, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.42);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    });
  }

  // Subtle muted woody double-clack on typo (never harsh buzz!)
  playMiss() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.055].forEach((off, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 145 : 112, now + off);
      osc.frequency.exponentialRampToValueAtTime(68, now + off + 0.06);
      gain.gain.setValueAtTime(0.15, now + off);
      gain.gain.exponentialRampToValueAtTime(0.001, now + off + 0.065);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + off);
      osc.stop(now + off + 0.07);
    });
  }
}
