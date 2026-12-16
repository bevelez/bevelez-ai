/**
 * HEAR EVERYTHING — Zero-Sign-In HTML5 Audio + 1024-pt 3-Band Web Audio FFT Engine
 * Deferred cold-load (0 ERR_ABORTED), iOS 'interrupted' AudioContext recovery,
 * real silence preservation (strictly flat horizon during true pauses), and multi-bank support.
 */
export class WorldAudioEngine {
  constructor(tracks, callbacks = {}) {
    this.tracks = tracks;
    this.callbacks = callbacks;
    this.currentIndex = 0;
    this._loadedSrc = '';
    this.volume = 0.90;
    this.isPlaying = false;

    this.audio = new Audio();
    this.audio.preload = 'none';
    this.audio.crossOrigin = 'anonymous';
    this.audio.volume = this.volume;

    this.ctx = null;
    this.analyser = null;
    this.sourceNode = null;
    this.fftData = new Uint8Array(512);
    this.webAudioConnected = false;

    this._pendingSeekHandler = null;
    this._pendingSeekTarget = null;
    this._zeroStartAt = null;
    this._everSawRealFFT = false;

    this._bindEvents();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.isPlaying && this.ctx && this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
    });
  }

  setTracks(tracks, newIndex = 0) {
    this.pause();
    this.tracks = tracks;
    this.currentIndex = Math.max(0, Math.min(tracks.length - 1, newIndex));
    this._loadedSrc = '';
    this._clearPendingSeek();
    this._zeroStartAt = null;
    this._everSawRealFFT = false;
  }

  _bindEvents() {
    this.audio.addEventListener('play', () => {
      this.isPlaying = true;
      this._zeroStartAt = null;
      this.callbacks.onStateChange?.(true);
    });
    this.audio.addEventListener('pause', () => {
      this.isPlaying = false;
      this._zeroStartAt = null;
      this.callbacks.onStateChange?.(false);
    });
    this.audio.addEventListener('error', () => {
      if (!this.audio.getAttribute('src')) return;
      this.isPlaying = false;
      this.callbacks.onStateChange?.(false);
      this.callbacks.onError?.('Could not load audio — tap Play to retry.');
    });
    this.audio.addEventListener('ended', () => {
      const next = (this.currentIndex + 1) % this.tracks.length;
      this.callbacks.onAutoAdvance?.(next);
    });
    const emitTime = () => {
      if (this._pendingSeekTarget !== null) return;
      const tr = this.tracks[this.currentIndex];
      const dur = Number.isFinite(this.audio.duration) && this.audio.duration > 0
        ? this.audio.duration
        : (tr?.durationSec || 300);
      this.callbacks.onTimeUpdate?.(this.audio.currentTime || 0, dur);
    };
    this.audio.addEventListener('timeupdate', emitTime);
    this.audio.addEventListener('loadedmetadata', emitTime);
  }

  _ensureWebAudio() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.78;
      this.fftData = new Uint8Array(this.analyser.frequencyBinCount);
      this.sourceNode = this.ctx.createMediaElementSource(this.audio);
      this.sourceNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.webAudioConnected = true;
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      this.webAudioConnected = false;
    }
  }

  _clearPendingSeek() {
    if (this._pendingSeekHandler) {
      this.audio.removeEventListener('loadedmetadata', this._pendingSeekHandler);
      this.audio.removeEventListener('canplay', this._pendingSeekHandler);
      this._pendingSeekHandler = null;
    }
    this._pendingSeekTarget = null;
  }

  isLoaded() {
    const tr = this.tracks[this.currentIndex];
    return Boolean(tr && this._loadedSrc === tr.audio && this.audio.getAttribute('src'));
  }

  loadTrack(index, autoplay = false, seekSeconds = null) {
    const idx = Math.max(0, Math.min(this.tracks.length - 1, index));
    this.currentIndex = idx;
    const tr = this.tracks[idx];
    this._clearPendingSeek();
    this._zeroStartAt = null;
    this._everSawRealFFT = false;

    if (!autoplay && this._loadedSrc !== tr.audio) {
      if (!this.audio.paused) this.audio.pause();
      return;
    }

    const needsLoad = this._loadedSrc !== tr.audio || !this.audio.getAttribute('src');
    if (needsLoad) {
      this.audio.src = tr.audio;
      this.audio.load();
      this._loadedSrc = tr.audio;
    }

    if (typeof seekSeconds === 'number' && Number.isFinite(seekSeconds) && seekSeconds >= 0) {
      const target = Math.max(0, seekSeconds);
      const applySeek = () => {
        try { this.audio.currentTime = target; } catch {}
        if (Math.abs((this.audio.currentTime || 0) - target) <= 1.5 || target === 0) {
          this._clearPendingSeek();
          const dur = Number.isFinite(this.audio.duration) && this.audio.duration > 0
            ? this.audio.duration
            : tr.durationSec;
          this.callbacks.onTimeUpdate?.(this.audio.currentTime || target, dur);
        }
      };
      if (!needsLoad && this.audio.readyState >= 1) {
        applySeek();
      } else {
        this._pendingSeekTarget = target;
        this._pendingSeekHandler = applySeek;
        this.audio.addEventListener('loadedmetadata', applySeek);
        this.audio.addEventListener('canplay', applySeek);
      }
    }

    if (autoplay) {
      this._ensureWebAudio();
      this.audio.play().catch(() => {
        this.isPlaying = false;
        this.callbacks.onStateChange?.(false);
      });
    }
  }

  togglePlay() {
    this._ensureWebAudio();
    if (!this.isLoaded()) {
      this.loadTrack(this.currentIndex, true, 0);
      return;
    }
    if (this.audio.paused) {
      this.audio.play().catch(() => {});
    } else {
      this.audio.pause();
    }
  }

  pause() {
    if (!this.audio.paused) this.audio.pause();
  }

  seekTo(seconds, startIfPaused = true) {
    const target = Math.max(0, Number(seconds) || 0);
    if (!this.isLoaded()) {
      if (startIfPaused) this.loadTrack(this.currentIndex, true, target);
      return;
    }
    try {
      this.audio.currentTime = target;
      if (startIfPaused) {
        this._ensureWebAudio();
        if (this.audio.paused) this.audio.play().catch(() => {});
      }
    } catch {}
  }

  sampleFFT(t) {
    if (this.webAudioConnected && this.analyser && this.ctx && this.isPlaying) {
      this.analyser.getByteFrequencyData(this.fftData);
      const nyq = (this.ctx.sampleRate || 48000) * 0.5;
      const binHz = nyq / this.fftData.length;
      const avgRange = (f0, f1) => {
        const i0 = Math.max(1, Math.floor(f0 / binHz));
        const i1 = Math.min(this.fftData.length - 1, Math.ceil(f1 / binHz));
        let sum = 0, cnt = 0;
        for (let i = i0; i <= i1; i++) { sum += this.fftData[i]; cnt++; }
        return cnt > 0 ? sum / (cnt * 255) : 0;
      };
      const bass = avgRange(55, 260);
      const mid = avgRange(260, 1400);
      const high = avgRange(1400, 6000);
      if (bass + mid + high < 0.008) {
        if (this._everSawRealFFT && this.ctx.state === 'running') {
          return { bins: this.fftData, bass: 0, mid: 0, high: 0 };
        }
        if ((this.audio.currentTime || 0) > 1.5) {
          if (this._zeroStartAt === null) this._zeroStartAt = t;
          if (t - this._zeroStartAt > 1.5) return this._fallbackEnv(t);
        }
        return { bins: this.fftData, bass: 0, mid: 0, high: 0 };
      }
      this._everSawRealFFT = true;
      this._zeroStartAt = null;
      return { bins: this.fftData, bass, mid, high };
    }
    if (this.isPlaying && !this.webAudioConnected) return this._fallbackEnv(t);
    return { bins: this.fftData, bass: 0, mid: 0, high: 0 };
  }

  _fallbackEnv(t) {
    const talk = 0.5 + 0.5 * Math.sin(t * 5.2) * Math.cos(t * 2.1);
    const bright = 0.5 + 0.5 * Math.sin(t * 8.4 + 1.1);
    return { bins: this.fftData, bass: 0.34 * talk + 0.14, mid: 0.42 * talk + 0.16, high: 0.24 * bright + 0.08 };
  }
}
