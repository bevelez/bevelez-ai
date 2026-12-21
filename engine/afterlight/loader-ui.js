// engine/afterlight/loader-ui.js — Graceful, Ultra-Minimal Loading Curtain for bevelez.ai
// Automatically hooks engine/afterlight/net-queue.js progress, adapts cleanly down to
// 320px/344px folded Samsung Galaxy Z Fold cover screens, and reveals the live 3D scene
// with a silky blur+opacity curtain transition (zero black flash or jarring pop-in!).

import { subscribeNetProgress } from './net-queue.js';

const STYLE_ID = 'afterlight-graceful-loader-styles';

const CSS = /* css */ `
.al-loader-curtain {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: max(20px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom));
  background: radial-gradient(circle at 50% 42%, var(--al-ld-bg-mid, #16151a) 0%, var(--al-ld-bg, #09090c) 76%);
  color: var(--al-ld-ink, #f4efe6);
  font-family: 'Space Grotesk', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  transition: opacity 0.62s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.62s ease, transform 0.62s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: auto;
  user-select: none;
  -webkit-font-smoothing: antialiased;
}
.al-loader-curtain.al-ld-light {
  --al-ld-bg: #ebe8e0;
  --al-ld-bg-mid: #f7f5ef;
  --al-ld-ink: #171614;
  --al-ld-muted: rgba(23, 22, 20, 0.56);
  --al-ld-track: rgba(23, 22, 20, 0.12);
}
.al-loader-curtain.al-ld-done {
  opacity: 0;
  visibility: hidden;
  transform: scale(1.015);
  pointer-events: none;
}
.al-loader-curtain.al-ld-warm {
  transition: opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.28s ease;
}
.al-loader-curtain.al-ld-warm .al-ld-card {
  opacity: 0;
  transition: opacity 0.25s ease;
}
.al-loader-curtain.al-ld-warm.al-ld-warm-reveal .al-ld-card {
  opacity: 1;
}
.al-ld-card {
  width: min(300px, calc(100vw - 44px));
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 14px;
}
.al-ld-orb {
  position: relative;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.al-ld-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1.5px solid var(--al-ld-track, rgba(255, 246, 232, 0.12));
  border-top-color: var(--al-ld-accent, #e8c47a);
  animation: alLdSpin 1.15s cubic-bezier(0.55, 0.18, 0.45, 0.85) infinite;
}
.al-ld-ring-inner {
  position: absolute;
  inset: 8px;
  border-radius: 50%;
  border: 1px solid transparent;
  border-bottom-color: var(--al-ld-accent, #e8c47a);
  opacity: 0.48;
  animation: alLdSpinRev 1.9s linear infinite;
}
.al-ld-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--al-ld-accent, #e8c47a);
  box-shadow: 0 0 12px var(--al-ld-accent, #e8c47a);
  animation: alLdPulse 1.8s ease-in-out infinite;
}
.al-ld-title {
  font-family: 'Cormorant Garamond', Georgia, 'Space Grotesk', serif;
  font-size: clamp(20px, 5.5vw, 26px);
  font-weight: 500;
  letter-spacing: 0.04em;
  line-height: 1.15;
  color: var(--al-ld-ink, #f6f1e7);
  margin: 0;
}
.al-ld-sub {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--al-ld-muted, rgba(244, 239, 230, 0.54));
  margin: -6px 0 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.al-ld-track {
  width: 100%;
  height: 2px;
  border-radius: 999px;
  background: var(--al-ld-track, rgba(255, 246, 232, 0.12));
  overflow: hidden;
  position: relative;
}
.al-ld-fill {
  height: 100%;
  width: 8%;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent 0%, var(--al-ld-accent, #e8c47a) 45%, #ffffff 100%);
  transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: width;
}
.al-ld-meta {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--al-ld-muted, rgba(244, 239, 230, 0.52));
}
.al-ld-status {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  min-width: 0;
  flex: 1;
}
.al-ld-pct {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  color: var(--al-ld-ink, #f4efe6);
  opacity: 0.82;
}
@keyframes alLdSpin {
  to { transform: rotate(360deg); }
}
@keyframes alLdSpinRev {
  to { transform: rotate(-360deg); }
}
@keyframes alLdPulse {
  0%, 100% { opacity: 0.45; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.18); }
}
@media (prefers-reduced-motion: reduce) {
  .al-ld-ring, .al-ld-ring-inner, .al-ld-dot { animation: none; }
  .al-loader-curtain { transition: opacity 0.2s ease; }
}
`;

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

/**
 * Creates a graceful loading curtain that automatically tracks net-queue.js asset progress,
 * supports explicit setProgress(0..1, statusText), and fades out cleanly via done()
 * (with an automatic maxWaitMs failsafe so it can never get stuck).
 */
export function createGracefulLoader(opts = {}) {
  const {
    title = document.title.split('—')[0].split('|')[0].trim() || 'Loading',
    subtitle = 'WebGL2 · Blender 4.5 · PBR',
    accent = '#e8c47a',
    bg = '#09090c',
    bgMid = '#16151a',
    light = false,
    warmStart = false,
    autoTrackNet = true,
    minShowMs = 280,
    maxWaitMs = 9000,
    mountTo = typeof document !== 'undefined' ? document.body : null,
  } = opts;

  if (typeof document === 'undefined' || !mountTo) {
    return {
      setProgress() {},
      setStatus() {},
      setError() {},
      done() {},
      remove() {},
      el: null,
    };
  }

  injectStyles();

  // Reuse an inline pre-render placeholder if present, else create fresh curtain
  const existing = document.getElementById('al-pre-loader');
  if (existing) existing.remove();

  const el = document.createElement('div');
  el.className = 'al-loader-curtain' + (light ? ' al-ld-light' : '') + (warmStart ? ' al-ld-warm' : '');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  if (!light) {
    el.style.setProperty('--al-ld-bg', bg);
    el.style.setProperty('--al-ld-bg-mid', bgMid);
  }
  el.style.setProperty('--al-ld-accent', accent);

  el.innerHTML = `
    <div class="al-ld-card">
      <div class="al-ld-orb" aria-hidden="true">
        <span class="al-ld-ring"></span>
        <span class="al-ld-ring-inner"></span>
        <span class="al-ld-dot"></span>
      </div>
      <h1 class="al-ld-title"></h1>
      <div class="al-ld-sub"></div>
      <div class="al-ld-track"><div class="al-ld-fill"></div></div>
      <div class="al-ld-meta">
        <span class="al-ld-status">Initializing scene…</span>
        <span class="al-ld-pct">8%</span>
      </div>
    </div>
  `;

  const titleEl = el.querySelector('.al-ld-title');
  const subEl = el.querySelector('.al-ld-sub');
  const fillEl = el.querySelector('.al-ld-fill');
  const statusEl = el.querySelector('.al-ld-status');
  const pctEl = el.querySelector('.al-ld-pct');

  titleEl.textContent = title;
  subEl.textContent = subtitle;
  mountTo.appendChild(el);

  const createdAt = performance.now();
  let currentPct = 0.08;
  let finished = false;
  let unsubNet = null;
  let safetyTimer = null;
  let warmRevealTimer = null;

  if (warmStart) {
    // Only show the progress card on a warm cached visit if GPU compile takes >650ms
    warmRevealTimer = setTimeout(() => {
      if (!finished) el.classList.add('al-ld-warm-reveal');
    }, 650);
  }

  function renderProgress(ratio, statusText) {
    if (finished) return;
    const clamped = Math.max(currentPct, Math.min(0.99, Number(ratio) || 0));
    currentPct = clamped;
    const p = Math.round(clamped * 100);
    fillEl.style.width = `${p}%`;
    pctEl.textContent = `${p}%`;
    if (statusText) statusEl.textContent = statusText;
  }

  if (autoTrackNet) {
    unsubNet = subscribeNetProgress((snap) => {
      if (finished || snap.total <= 0) return;
      const mapped = 0.10 + snap.ratio * 0.85;
      const label = snap.completed < snap.total
        ? `Streaming assets (${snap.completed}/${snap.total})…`
        : 'Compiling shaders…';
      renderProgress(mapped, label);
    });
  }

  function finishNow() {
    if (finished) return;
    finished = true;
    if (unsubNet) { unsubNet(); unsubNet = null; }
    if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
    if (warmRevealTimer) { clearTimeout(warmRevealTimer); warmRevealTimer = null; }
    fillEl.style.width = '100%';
    pctEl.textContent = '100%';
    statusEl.textContent = 'Ready';
    const elapsed = performance.now() - createdAt;
    const wait = Math.max(0, minShowMs - elapsed);
    setTimeout(() => {
      // Wait 2 animation frames so the first rendered WebGL frame is presented cleanly beneath!
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          el.classList.add('al-ld-done');
          setTimeout(() => {
            if (el.parentNode) el.parentNode.removeChild(el);
          }, 700);
        });
      });
    }, wait);
  }

  if (maxWaitMs > 0) {
    safetyTimer = setTimeout(() => {
      if (!finished) finishNow();
    }, maxWaitMs);
  }

  return {
    el,
    setProgress(ratio, statusText) {
      renderProgress(ratio, statusText);
    },
    setStatus(text) {
      if (!finished && text) statusEl.textContent = text;
    },
    setError(message) {
      if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
      if (unsubNet) { unsubNet(); unsubNet = null; }
      statusEl.textContent = message || 'Unable to initialize WebGL2';
      fillEl.style.background = '#ff6b6b';
      pctEl.textContent = '!';
    },
    done() {
      finishNow();
    },
    remove() {
      if (unsubNet) { unsubNet(); unsubNet = null; }
      if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
      if (warmRevealTimer) { clearTimeout(warmRevealTimer); warmRevealTimer = null; }
      if (el.parentNode) el.parentNode.removeChild(el);
    },
  };
}
