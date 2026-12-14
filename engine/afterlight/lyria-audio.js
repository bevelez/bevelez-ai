// engine/afterlight/lyria-audio.js
// Studio Equal-Power Seamless Crossfade Audio Engine for Google Flow Music (Lyria) Scores
// - Zero cold-load network contention (lazy fetch + decode ONLY on user gesture or explicit start)
// - Seamless equal-power crossfade loop (3.0s cos/sin overlap, auto-trims leading/trailing silence)
// - Warm studio mastering chain (HPF 32Hz -> gentle musical LPF -> DynamicsCompressor)
// - Synchronized global handle (window.__LYRIA_AUDIO__) for Minimal HUD Sound toggle & M hotkey

const DEFAULT_CROSSFADE_SEC = 3.0;
const SCHEDULE_AHEAD_SEC = 4.2;

/**
 * Scan decoded AudioBuffer to find exact non-silent start & end times so loop crossfades never dip.
 */
function detectActiveTrim(buffer, threshold = 0.004) {
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;

  let startSample = 0;
  const maxLead = Math.min(len - 1, Math.floor(sr * 3.5));
  for (let i = 0; i < maxLead; i += 64) {
    if (Math.abs(ch0[i]) > threshold || Math.abs(ch1[i]) > threshold) {
      startSample = Math.max(0, i - 128);
      break;
    }
  }

  let endSample = len;
  const minEnd = Math.min(len, startSample + Math.floor(sr * 8));
  for (let i = len - 1; i > minEnd; i -= 64) {
    if (Math.abs(ch0[i]) > threshold || Math.abs(ch1[i]) > threshold) {
      endSample = Math.min(len, i + 512);
      break;
    }
  }

  const trimStart = startSample / sr;
  const trimEnd = Math.max(trimStart + 6.0, endSample / sr);
  return { trimStart, trimEnd };
}

/**
 * Create a shared equal-power looping Google Flow Music (Lyria) soundtrack controller.
 * @param {object} options
 * @param {string} options.src - Relative or absolute URL to stereo MP3/OGG/WAV score
 * @param {number} [options.volume=0.52] - Nominal playback volume (0..1)
 * @param {number} [options.crossfadeSec=3.0] - Equal-power loop overlap in seconds
 * @param {boolean} [options.autoStartOnGesture=true] - Begin seamlessly on first user gesture
 * @param {boolean} [options.bindHotkey=true] - Bind 'M' key (outside inputs) to toggle mute
 * @param {AudioContext} [options.audioContext] - Optional existing AudioContext to share
 * @param {string} [options.label='Studio Score'] - Display title for HUD
 * @param {function} [options.onPlayingChange] - Optional callback(playing, muted)
 */
export function createLyriaSoundtrack(options = {}) {
  const {
    src,
    volume = 0.52,
    crossfadeSec = DEFAULT_CROSSFADE_SEC,
    autoStartOnGesture = true,
    bindHotkey = true,
    audioContext = null,
    label = 'Studio Score',
    onPlayingChange = null,
  } = options;

  let ctx = audioContext || null;
  let ownsCtx = !audioContext;
  let masterGain = null;
  let warmthFilter = null;
  let compressor = null;
  let decodedBuffer = null;
  let trimStart = 0;
  let trimEnd = 0;

  let state = 'idle'; // 'idle' | 'loading' | 'ready' | 'playing' | 'missing' | 'disposed'
  let muted = false;
  let wantPlaying = false;
  let baseVolume = Math.max(0, Math.min(1, volume));
  let intensity = 0.5;
  let nextStartTime = 0;
  let schedulerTimer = null;
  const activePasses = new Set();
  const listeners = new Set();
  if (typeof onPlayingChange === 'function') listeners.add(onPlayingChange);

  function notify() {
    const playing = state === 'playing' && !muted;
    listeners.forEach((fn) => {
      try { fn(playing, muted, state); } catch { /* noop */ }
    });
    window.dispatchEvent(new CustomEvent('bevelez:lyria-audio', {
      detail: { playing, muted, state, label, src },
    }));
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    ownsCtx = true;

    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = 32;
    hpf.Q.value = 0.7;

    warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.value = 16500;
    warmthFilter.Q.value = 0.6;

    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 14;
    compressor.ratio.value = 3.0;
    compressor.attack.value = 0.015;
    compressor.release.value = 0.22;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    masterGain.connect(hpf);
    hpf.connect(warmthFilter);
    warmthFilter.connect(compressor);
    compressor.connect(ctx.destination);
    return ctx;
  }

  function ensureNodesForSharedCtx() {
    if (!ctx || masterGain) return;
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = 32;
    hpf.Q.value = 0.7;

    warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.value = 16500;
    warmthFilter.Q.value = 0.6;

    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 14;
    compressor.ratio.value = 3.0;
    compressor.attack.value = 0.015;
    compressor.release.value = 0.22;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    masterGain.connect(hpf);
    hpf.connect(warmthFilter);
    warmthFilter.connect(compressor);
    compressor.connect(ctx.destination);
  }

  async function loadAndDecode() {
    if (!src || state === 'loading' || state === 'disposed') return;
    if (decodedBuffer) {
      state = 'ready';
      if (wantPlaying) beginLoop();
      return;
    }
    state = 'loading';
    notify();

    const ac = ensureContext();
    if (!ac) {
      state = 'missing';
      notify();
      return;
    }
    ensureNodesForSharedCtx();

    try {
      const resp = await fetch(src, { cache: 'force-cache' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arrayBuf = await resp.arrayBuffer();
      if (state === 'disposed') return;

      const buf = await new Promise((resolve, reject) => {
        const maybe = ac.decodeAudioData(arrayBuf, resolve, reject);
        if (maybe && typeof maybe.then === 'function') maybe.then(resolve, reject);
      });
      if (state === 'disposed') return;

      decodedBuffer = buf;
      const trim = detectActiveTrim(buf);
      trimStart = trim.trimStart;
      trimEnd = trim.trimEnd;
      state = 'ready';
      if (wantPlaying) beginLoop();
      else notify();
    } catch {
      if (state !== 'disposed') {
        state = 'missing';
        notify();
      }
    }
  }

  function makeEqualPowerCurve(fadeIn, steps = 64) {
    const curve = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      curve[i] = fadeIn
        ? Math.sin(t * Math.PI * 0.5)
        : Math.cos(t * Math.PI * 0.5);
    }
    return curve;
  }

  const fadeInCurve = makeEqualPowerCurve(true, 64);
  const fadeOutCurve = makeEqualPowerCurve(false, 64);

  function schedulePass(startWhen, isFirst = false) {
    if (!ctx || !decodedBuffer || !masterGain || state !== 'playing') return;
    const playDur = Math.max(4.0, trimEnd - trimStart);
    const xfade = Math.min(crossfadeSec, playDur * 0.24);

    const source = ctx.createBufferSource();
    source.buffer = decodedBuffer;

    const passGain = ctx.createGain();
    const t0 = Math.max(ctx.currentTime + 0.02, startWhen);
    const fadeInDur = isFirst ? Math.min(1.6, xfade) : xfade;

    passGain.gain.setValueAtTime(0.0001, t0);
    passGain.gain.setValueCurveAtTime(fadeInCurve, t0, fadeInDur);

    const fadeOutStart = t0 + playDur - xfade;
    if (fadeOutStart > t0 + fadeInDur + 0.05) {
      passGain.gain.setValueAtTime(1.0, fadeOutStart);
      passGain.gain.setValueCurveAtTime(fadeOutCurve, fadeOutStart, xfade);
    }

    source.connect(passGain);
    passGain.connect(masterGain);

    const rec = { source, passGain };
    activePasses.add(rec);
    source.onended = () => {
      activePasses.delete(rec);
      try { source.disconnect(); passGain.disconnect(); } catch { /* noop */ }
    };

    try {
      source.start(t0, trimStart, playDur + 0.08);
    } catch {
      activePasses.delete(rec);
      return;
    }

    nextStartTime = t0 + playDur - xfade;
  }

  function applyGain(rampSec = 0.85) {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const target = (muted || state !== 'playing') ? 0.0001 : Math.max(0.0001, baseVolume * (0.78 + 0.28 * intensity));
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
    masterGain.gain.exponentialRampToValueAtTime(target, now + Math.max(0.04, rampSec));
  }

  function beginLoop() {
    if (!decodedBuffer || !ctx || state === 'disposed') return;
    if (state === 'playing') {
      applyGain(0.5);
      notify();
      return;
    }
    ensureNodesForSharedCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    state = 'playing';
    const now = ctx.currentTime;
    schedulePass(now + 0.04, true);
    applyGain(1.4);

    if (schedulerTimer) clearInterval(schedulerTimer);
    schedulerTimer = setInterval(() => {
      if (state !== 'playing' || !ctx) return;
      if (ctx.currentTime > nextStartTime - SCHEDULE_AHEAD_SEC) {
        schedulePass(Math.max(nextStartTime, ctx.currentTime + 0.05), false);
      }
    }, 650);
    notify();
  }

  function start() {
    if (state === 'disposed') return;
    wantPlaying = true;
    muted = false;
    const ac = ensureContext();
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    if (decodedBuffer) {
      beginLoop();
    } else if (state === 'idle' || state === 'missing') {
      loadAndDecode();
    } else {
      notify();
    }
  }

  function stop(fadeSec = 0.9) {
    wantPlaying = false;
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.05, fadeSec));
    }
    const toStop = Array.from(activePasses);
    activePasses.clear();
    setTimeout(() => {
      toStop.forEach(({ source, passGain }) => {
        try { source.stop(); source.disconnect(); passGain.disconnect(); } catch { /* noop */ }
      });
    }, Math.ceil(fadeSec * 1000) + 60);

    if (state === 'playing') state = decodedBuffer ? 'ready' : 'idle';
    notify();
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (!muted && state !== 'playing') {
      start();
      return;
    }
    applyGain(0.35);
    notify();
  }

  function toggleMute() {
    if (state !== 'playing') {
      start();
      return false;
    }
    setMuted(!muted);
    return muted;
  }

  function setVolume(v) {
    baseVolume = Math.max(0, Math.min(1, Number(v) || 0));
    applyGain(0.25);
  }

  function setIntensity(val, filterHz = null) {
    intensity = Math.max(0, Math.min(1, Number(val) || 0));
    if (ctx && warmthFilter && typeof filterHz === 'number') {
      const now = ctx.currentTime;
      warmthFilter.frequency.setTargetAtTime(Math.max(400, Math.min(19500, filterHz)), now, 0.25);
    }
    applyGain(0.35);
  }

  // Gesture auto-unlock (zero cold-load audio requests before real user interaction!)
  let gestureBound = false;
  const onFirstGesture = () => {
    unbindGesture();
    if (!muted && state !== 'disposed') start();
  };
  function bindGesture() {
    if (gestureBound || !autoStartOnGesture) return;
    gestureBound = true;
    window.addEventListener('pointerdown', onFirstGesture, { passive: true, once: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true, once: true });
    window.addEventListener('touchstart', onFirstGesture, { passive: true, once: true });
  }
  function unbindGesture() {
    if (!gestureBound) return;
    gestureBound = false;
    window.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
    window.removeEventListener('touchstart', onFirstGesture);
  }
  if (autoStartOnGesture) bindGesture();

  const onKeyDown = (e) => {
    if (!bindHotkey || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    }
  };
  if (bindHotkey) window.addEventListener('keydown', onKeyDown);

  const api = {
    label,
    src,
    start,
    stop,
    toggleMute,
    setMuted,
    setVolume,
    setIntensity,
    isPlaying: () => state === 'playing' && !muted,
    isMuted: () => muted || state !== 'playing',
    getState: () => state,
    onStateChange: (fn) => {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dispose: () => {
      unbindGesture();
      if (bindHotkey) window.removeEventListener('keydown', onKeyDown);
      stop(0.15);
      state = 'disposed';
      if (ownsCtx && ctx && ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
      if (window.__LYRIA_AUDIO__ === api) delete window.__LYRIA_AUDIO__;
    },
  };

  window.__LYRIA_AUDIO__ = api;
  return api;
}
