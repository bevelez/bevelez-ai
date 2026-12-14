// engine/afterlight/minimal-hud.js
// Radical Minimalist 3D HUD System (Afterlight Standard)
// - 0% center-screen UI clutter during live 3D viewing (95-100% pure canvas)
// - Quiet top-left Archive back pill + bottom-left serif title, CTA & borderless key hints
// - ONE circular bottom-right glass Drawer: Sound (Lyria synced), Quality (Balanced 60FPS / Ultra),
//   Viewpoints, Wireframe Sweep, and Clean Canvas (H) toggle.

const STYLE_ID = 'afterlight-minimal-hud-styles';
const QUALITY_STORAGE_KEY = 'bevelez_quality_tier';

export function getSavedQualityTier() {
  try {
    const q = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (q === 'ultra' || q === 'balanced') return q;
  } catch { /* noop */ }
  return 'balanced';
}

export function getRecommendedPixelRatio(tier = getSavedQualityTier()) {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') || window.innerWidth < 760;
  if (tier === 'ultra') return Math.min(dpr, isMobile ? 1.75 : 2.0);
  return Math.min(dpr, isMobile ? 1.25 : 1.5);
}

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    .al-mhud-root {
      position: fixed;
      inset: 0;
      z-index: 48;
      pointer-events: none;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      color: #f4f1ea;
      -webkit-font-smoothing: antialiased;
    }
    .al-mhud-root * { box-sizing: border-box; }
    .al-mhud-back {
      position: fixed;
      top: max(16px, env(safe-area-inset-top));
      left: max(16px, env(safe-area-inset-left));
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 13px;
      border-radius: 999px;
      background: rgba(8, 10, 14, 0.44);
      border: 1px solid rgba(255, 255, 255, 0.14);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      color: rgba(244, 241, 234, 0.86);
      text-decoration: none;
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 10.5px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      transition: opacity 0.25s ease, background 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
    }
    .al-mhud-back:hover {
      background: rgba(14, 17, 24, 0.68);
      border-color: rgba(244, 214, 152, 0.42);
      color: #ffffff;
    }

    .al-mhud-titleblock {
      position: fixed;
      left: max(20px, env(safe-area-inset-left));
      bottom: max(20px, env(safe-area-inset-bottom));
      max-width: min(360px, calc(100vw - 96px));
      pointer-events: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
      transition: opacity 0.28s ease, transform 0.28s ease;
      text-shadow: 0 2px 18px rgba(0, 0, 0, 0.72);
    }
    .al-mhud-eyebrow {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 10px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: rgba(242, 224, 186, 0.76);
    }
    .al-mhud-title {
      font-family: 'Cormorant Garamond', Georgia, serif;
      font-weight: 500;
      font-size: clamp(24px, 3.2vw, 34px);
      line-height: 1.02;
      letter-spacing: -0.01em;
      color: #faf7f0;
      margin: 0;
    }
    .al-mhud-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-top: 2px;
      pointer-events: auto;
    }
    .al-mhud-cta {
      appearance: none;
      border: 1px solid rgba(255, 250, 240, 0.85);
      background: rgba(250, 246, 236, 0.94);
      color: #101216;
      padding: 7px 15px;
      border-radius: 999px;
      font-family: 'Inter', -apple-system, sans-serif;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
      cursor: pointer;
      transition: transform 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.34);
    }
    .al-mhud-cta:hover {
      background: #ffffff;
      transform: translateY(-1px);
    }
    .al-mhud-hints {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 10px;
      letter-spacing: 0.08em;
      color: rgba(240, 238, 232, 0.62);
      margin-top: 1px;
    }

    /* Bottom-right single circular Settings / Light / Quality / Sound trigger + drawer */
    .al-mhud-br {
      position: fixed;
      right: max(18px, env(safe-area-inset-right));
      bottom: max(18px, env(safe-area-inset-bottom));
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 10px;
      pointer-events: auto;
      z-index: 50;
    }
    .al-mhud-fab-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .al-mhud-fab {
      width: 40px;
      height: 40px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(10, 12, 17, 0.54);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      color: rgba(248, 245, 238, 0.92);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.2s ease, border-color 0.2s ease, transform 0.18s ease, opacity 0.25s ease;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42);
    }
    .al-mhud-fab:hover,
    .al-mhud-fab[aria-expanded="true"] {
      background: rgba(18, 22, 30, 0.82);
      border-color: rgba(244, 214, 152, 0.48);
      color: #ffffff;
    }
    .al-mhud-fab.is-active {
      border-color: rgba(244, 214, 152, 0.62);
      color: #f6d58b;
    }

    .al-mhud-drawer {
      width: min(256px, calc(100vw - 32px));
      padding: 14px;
      border-radius: 16px;
      background: rgba(10, 12, 17, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.14);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.58);
      display: flex;
      flex-direction: column;
      gap: 11px;
      transform-origin: bottom right;
      transition: opacity 0.22s ease, transform 0.22s ease;
    }
    .al-mhud-drawer[hidden] {
      display: none;
    }
    .al-mhud-sec-label {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 9.5px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(236, 228, 212, 0.56);
      margin-bottom: 5px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .al-mhud-seg {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 5px;
      padding: 3px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .al-mhud-seg button,
    .al-mhud-btn {
      appearance: none;
      border: 1px solid transparent;
      background: transparent;
      color: rgba(242, 239, 232, 0.76);
      padding: 6px 8px;
      border-radius: 7px;
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 10.5px;
      letter-spacing: 0.06em;
      cursor: pointer;
      transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
      text-align: center;
    }
    .al-mhud-seg button.is-selected {
      background: rgba(248, 242, 230, 0.15);
      border-color: rgba(244, 214, 152, 0.42);
      color: #ffffff;
    }
    .al-mhud-btn {
      width: 100%;
      background: rgba(255, 255, 255, 0.05);
      border-color: rgba(255, 255, 255, 0.10);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 7px 10px;
    }
    .al-mhud-btn:hover {
      background: rgba(255, 255, 255, 0.11);
      color: #ffffff;
    }
    .al-mhud-vp-list {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .al-mhud-vp-chip {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.04);
      color: rgba(242, 239, 232, 0.8);
      padding: 5px 8px;
      border-radius: 8px;
      font-size: 10.5px;
      cursor: pointer;
      transition: background 0.16s ease, border-color 0.16s ease;
    }
    .al-mhud-vp-chip:hover,
    .al-mhud-vp-chip.is-selected {
      background: rgba(244, 214, 152, 0.18);
      border-color: rgba(244, 214, 152, 0.5);
      color: #ffffff;
    }

    /* Clean Canvas (H) mode — 100% unobstructed canvas with whisper restore button */
    body.al-clean-canvas .al-mhud-back,
    body.al-clean-canvas .al-mhud-titleblock,
    body.al-clean-canvas .al-mhud-drawer {
      opacity: 0 !important;
      pointer-events: none !important;
      transform: translateY(6px);
    }
    body.al-clean-canvas .al-mhud-fab {
      opacity: 0.24;
    }
    body.al-clean-canvas .al-mhud-fab:hover {
      opacity: 0.96;
    }

    @media (max-width: 520px) {
      .al-mhud-titleblock {
        left: 14px;
        bottom: 14px;
        max-width: calc(100vw - 80px);
      }
      .al-mhud-hints { display: none; }
      .al-mhud-br { right: 12px; bottom: 12px; }
    }
  `;
  document.head.appendChild(st);
}

/**
 * Mount a radical minimalist Afterlight HUD & collapsible settings drawer.
 * Worlds that already render their own quiet title block can pass `renderTitle: false`
 * to mount ONLY the sleek bottom-right Quality / Sound / Clean-Canvas drawer!
 */
export function mountMinimalHUD(options = {}) {
  injectStyles();
  const {
    title = document.title.split('—')[0].split('·')[0].trim(),
    eyebrow = '',
    backHref = './vault.html',
    backLabel = 'Archive',
    renderBack = false,
    renderTitle = false,
    ctaLabel = '',
    onCta = null,
    hints = '',
    viewpoints = null, // [{ label, onSelect }]
    onQualityChange = null,
    onSoundToggle = null,
    onWireframeToggle = null,
    extraActions = null, // [{ label, badge, onClick }]
    bindCleanCanvasKey = true,
  } = options;

  let quality = getSavedQualityTier();
  let drawerOpen = false;
  let cleanCanvas = false;

  const root = document.createElement('div');
  root.className = 'al-mhud-root';
  root.setAttribute('data-al-mhud', '1');

  if (renderBack) {
    const a = document.createElement('a');
    a.className = 'al-mhud-back';
    a.href = backHref;
    a.innerHTML = `<span aria-hidden="true">&larr;</span><span>${backLabel}</span>`;
    root.appendChild(a);
  }

  let titleEl = null;
  if (renderTitle) {
    const tb = document.createElement('div');
    tb.className = 'al-mhud-titleblock';
    if (eyebrow) {
      const eb = document.createElement('div');
      eb.className = 'al-mhud-eyebrow';
      eb.textContent = eyebrow;
      tb.appendChild(eb);
    }
    const h1 = document.createElement('h1');
    h1.className = 'al-mhud-title';
    h1.textContent = title;
    tb.appendChild(h1);
    if (ctaLabel && typeof onCta === 'function') {
      const act = document.createElement('div');
      act.className = 'al-mhud-actions';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'al-mhud-cta';
      btn.textContent = ctaLabel;
      btn.addEventListener('click', (e) => onCta(e, btn));
      act.appendChild(btn);
      tb.appendChild(act);
    }
    if (hints) {
      const hi = document.createElement('div');
      hi.className = 'al-mhud-hints';
      hi.textContent = hints;
      tb.appendChild(hi);
    }
    titleEl = tb;
    root.appendChild(tb);
  }

  // Bottom-right Drawer + Circular FABs (Sound + Settings)
  const br = document.createElement('div');
  br.className = 'al-mhud-br';

  const drawer = document.createElement('div');
  drawer.className = 'al-mhud-drawer';
  drawer.hidden = true;

  // 1. Quality Section
  const qSec = document.createElement('div');
  qSec.innerHTML = `<div class="al-mhud-sec-label"><span>Quality</span><span data-q-badge>${quality === 'ultra' ? 'Ultra · 4x' : 'Balanced · 60 FPS'}</span></div>`;
  const qSeg = document.createElement('div');
  qSeg.className = 'al-mhud-seg';
  const btnBal = document.createElement('button');
  btnBal.type = 'button';
  btnBal.textContent = 'Balanced';
  const btnUlt = document.createElement('button');
  btnUlt.type = 'button';
  btnUlt.textContent = 'Ultra';
  const qBadge = qSec.querySelector('[data-q-badge]');

  const syncQualityUI = () => {
    btnBal.classList.toggle('is-selected', quality === 'balanced');
    btnUlt.classList.toggle('is-selected', quality === 'ultra');
    if (qBadge) qBadge.textContent = quality === 'ultra' ? 'Ultra · 4x' : 'Balanced · 60 FPS';
  };
  const setQuality = (next) => {
    if (next !== 'balanced' && next !== 'ultra') return;
    quality = next;
    try { localStorage.setItem(QUALITY_STORAGE_KEY, quality); } catch { /* noop */ }
    syncQualityUI();
    if (typeof onQualityChange === 'function') onQualityChange(quality, getRecommendedPixelRatio(quality));
    window.dispatchEvent(new CustomEvent('bevelez:quality-change', {
      detail: { quality, dpr: getRecommendedPixelRatio(quality) },
    }));
  };
  btnBal.addEventListener('click', () => setQuality('balanced'));
  btnUlt.addEventListener('click', () => setQuality('ultra'));
  qSeg.append(btnBal, btnUlt);
  qSec.appendChild(qSeg);
  drawer.appendChild(qSec);
  syncQualityUI();

  // 2. Sound Section (auto-wires to window.__LYRIA_AUDIO__ or custom onSoundToggle)
  const sSec = document.createElement('div');
  sSec.innerHTML = `<div class="al-mhud-sec-label"><span>Audio</span><span data-s-badge>Studio Score</span></div>`;
  const sBtn = document.createElement('button');
  sBtn.type = 'button';
  sBtn.className = 'al-mhud-btn';
  sBtn.innerHTML = `<span>Soundtrack</span><span data-s-state>Off · M</span>`;
  sSec.appendChild(sBtn);
  drawer.appendChild(sSec);

  // 3. Optional Viewpoints
  if (Array.isArray(viewpoints) && viewpoints.length > 0) {
    const vSec = document.createElement('div');
    vSec.innerHTML = `<div class="al-mhud-sec-label"><span>Viewpoints</span></div>`;
    const list = document.createElement('div');
    list.className = 'al-mhud-vp-list';
    viewpoints.forEach((vp, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'al-mhud-vp-chip' + (idx === 0 ? ' is-selected' : '');
      chip.textContent = vp.label;
      chip.addEventListener('click', () => {
        list.querySelectorAll('.al-mhud-vp-chip').forEach((c) => c.classList.remove('is-selected'));
        chip.classList.add('is-selected');
        vp.onSelect?.(idx);
      });
      list.appendChild(chip);
    });
    vSec.appendChild(list);
    drawer.appendChild(vSec);
  }

  // 4. Optional Wireframe & Extra Actions
  if (typeof onWireframeToggle === 'function') {
    const wBtn = document.createElement('button');
    wBtn.type = 'button';
    wBtn.className = 'al-mhud-btn';
    wBtn.innerHTML = `<span>Wireframe Sweep</span><span>Shift+W</span>`;
    wBtn.addEventListener('click', () => onWireframeToggle());
    drawer.appendChild(wBtn);
  }
  if (Array.isArray(extraActions)) {
    extraActions.forEach((act) => {
      const ab = document.createElement('button');
      ab.type = 'button';
      ab.className = 'al-mhud-btn';
      ab.innerHTML = `<span>${act.label}</span><span>${act.badge || ''}</span>`;
      ab.addEventListener('click', () => act.onClick?.(ab));
      drawer.appendChild(ab);
    });
  }

  // 5. Clean Canvas (H) toggle
  const hBtn = document.createElement('button');
  hBtn.type = 'button';
  hBtn.className = 'al-mhud-btn';
  hBtn.innerHTML = `<span>Clean Canvas</span><span data-h-state>H</span>`;
  const toggleCleanCanvas = (force) => {
    cleanCanvas = typeof force === 'boolean' ? force : !cleanCanvas;
    document.body.classList.toggle('al-clean-canvas', cleanCanvas);
    if (cleanCanvas) {
      drawerOpen = false;
      drawer.hidden = true;
      gearFab.setAttribute('aria-expanded', 'false');
    }
  };
  hBtn.addEventListener('click', () => toggleCleanCanvas());
  drawer.appendChild(hBtn);

  // FAB Row: Quick Sound Icon + Circular Settings Drawer Trigger
  const fabRow = document.createElement('div');
  fabRow.className = 'al-mhud-fab-row';

  const soundFab = document.createElement('button');
  soundFab.type = 'button';
  soundFab.className = 'al-mhud-fab';
  soundFab.title = 'Toggle Studio Audio (M)';
  soundFab.setAttribute('aria-label', 'Toggle Studio Audio');

  const SVG_SOUND_ON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
  const SVG_SOUND_OFF = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;
  const SVG_SLIDERS = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>`;

  const syncSoundUI = () => {
    const playing = Boolean(window.__LYRIA_AUDIO__?.isPlaying?.());
    soundFab.innerHTML = playing ? SVG_SOUND_ON : SVG_SOUND_OFF;
    soundFab.classList.toggle('is-active', playing);
    const stSpan = sBtn.querySelector('[data-s-state]');
    if (stSpan) stSpan.textContent = playing ? 'On · M' : 'Muted · M';
  };

  const handleSoundClick = () => {
    if (typeof onSoundToggle === 'function') {
      onSoundToggle();
    } else if (window.__LYRIA_AUDIO__) {
      window.__LYRIA_AUDIO__.toggleMute();
    }
    syncSoundUI();
  };
  soundFab.addEventListener('click', handleSoundClick);
  sBtn.addEventListener('click', handleSoundClick);
  window.addEventListener('bevelez:lyria-audio', syncSoundUI);
  syncSoundUI();

  const gearFab = document.createElement('button');
  gearFab.type = 'button';
  gearFab.className = 'al-mhud-fab';
  gearFab.title = 'Camera, Quality & Display';
  gearFab.setAttribute('aria-label', 'Camera, Quality & Display');
  gearFab.setAttribute('aria-expanded', 'false');
  gearFab.innerHTML = SVG_SLIDERS;
  gearFab.addEventListener('click', () => {
    if (cleanCanvas) toggleCleanCanvas(false);
    drawerOpen = !drawerOpen;
    drawer.hidden = !drawerOpen;
    gearFab.setAttribute('aria-expanded', String(drawerOpen));
  });

  fabRow.append(soundFab, gearFab);
  br.append(drawer, fabRow);
  root.appendChild(br);
  document.body.appendChild(root);

  const onKeyDown = (e) => {
    if (!bindCleanCanvasKey || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    if (e.key === 'h' || e.key === 'H') {
      toggleCleanCanvas();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  return {
    root,
    drawer,
    titleEl,
    setQuality,
    getQuality: () => quality,
    toggleCleanCanvas,
    syncSoundUI,
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('bevelez:lyria-audio', syncSoundUI);
      root.remove();
    },
  };
}
