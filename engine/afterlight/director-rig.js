// engine/afterlight/director-rig.js — Editorial Museum Director Rig & Restrained Luxury HUD
// Quiet-luxury editorial showcase vitrines:
//   - Whisper-quiet serif title badge + floating glassmorphic bottom pill dock (92%+ canvas unobstructed)
//   - Curated Macro & Establishing Views with automatic Bokeh DoF rack-focus pulls (`post`)
//   - Silky `Auto tour` cinema camera (smooth eased transitions + living parallax dwell; yields on user drag)
//   - Live Atmosphere / Time-of-Day presets (syncs post, sky dome, volumetric shafts & custom callbacks)
//   - Live `X` / 1-tap mobile `WIRE` diagonal wireframe sweep
//   - Clean `H` Hide-UI toggle + guaranteed 0px horizontal overflow down to 344px Galaxy Z Fold-8 cover screens!

import * as THREE from 'three';
import { createWireframeSweep } from './wireframe-sweep.js';

const STYLE_ID = 'afterlight-director-rig-styles';

const DIRECTOR_CSS = /* css */ `
.al-dir-root {
  position: fixed;
  inset: 0;
  z-index: 45;
  pointer-events: none;
  font-family: 'Space Grotesk', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  color: rgba(246, 241, 232, 0.94);
  user-select: none;
  -webkit-user-select: none;
  -webkit-font-smoothing: antialiased;
  overflow: hidden;
}
.al-dir-root, .al-dir-root * {
  box-sizing: border-box;
}

/* Top-left restrained editorial gallery header */
.al-dir-header {
  position: absolute;
  top: max(18px, env(safe-area-inset-top));
  left: max(20px, env(safe-area-inset-left));
  max-width: min(380px, calc(100vw - 40px));
  display: flex;
  flex-direction: column;
  gap: 4px;
  pointer-events: auto;
  transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}
.al-dir-root.al-dir-hidden .al-dir-header {
  opacity: 0;
  transform: translateY(-8px);
  pointer-events: none;
}
.al-dir-root.al-dir-idle .al-dir-header,
.al-dir-root.al-dir-idle .al-dir-dock-wrap {
  opacity: 0.14;
}
.al-dir-root.al-dir-idle .al-dir-dock-wrap:hover,
.al-dir-root.al-dir-idle .al-dir-header:hover {
  opacity: 1;
}
.al-dir-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: fit-content;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(246, 240, 228, 0.62);
  text-decoration: none;
  padding: 2px 0;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.65);
  transition: color 0.2s ease;
}
.al-dir-back:hover {
  color: var(--al-dir-accent, #e8c47a);
}
.al-dir-title {
  margin: 0;
  font-family: 'Cormorant Garamond', Georgia, 'Times New Roman', serif;
  font-size: clamp(22px, 2.5vw, 31px);
  font-weight: 500;
  letter-spacing: 0.02em;
  line-height: 1.06;
  color: #faf6ee;
  text-shadow: 0 2px 18px rgba(0, 0, 0, 0.58);
}
.al-dir-sub {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: rgba(246, 240, 228, 0.60);
  text-shadow: 0 1px 10px rgba(0, 0, 0, 0.62);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Bottom floating quiet luxury glassmorphic dock */
.al-dir-dock-wrap {
  position: absolute;
  left: 50%;
  bottom: max(18px, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  width: fit-content;
  max-width: calc(100vw - 16px);
  pointer-events: auto;
  transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}
.al-dir-root.al-dir-hidden .al-dir-dock-wrap {
  opacity: 0;
  transform: translate(-50%, 14px);
  pointer-events: none;
}
.al-dir-dock {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 999px;
  background: rgba(11, 13, 17, 0.68);
  border: 1px solid rgba(255, 244, 224, 0.14);
  box-shadow: 0 12px 38px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(18px) saturate(135%);
  -webkit-backdrop-filter: blur(18px) saturate(135%);
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.al-dir-dock::-webkit-scrollbar {
  display: none;
}
.al-dir-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.al-dir-sep {
  width: 1px;
  height: 18px;
  background: rgba(255, 244, 224, 0.14);
  margin: 0 3px;
  flex-shrink: 0;
}
.al-dir-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: rgba(245, 240, 232, 0.72);
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.03em;
  line-height: 1;
  padding: 8px 11px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
  flex-shrink: 0;
  touch-action: manipulation;
}
.al-dir-btn:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.08);
}
.al-dir-btn:active {
  transform: scale(0.97);
}
.al-dir-btn.active {
  color: #11100d;
  background: rgba(247, 239, 222, 0.94);
  border-color: rgba(255, 255, 255, 0.28);
  font-weight: 600;
}
.al-dir-btn.al-dir-tour.active {
  color: #0e1217;
  background: var(--al-dir-accent, #e8c47a);
}
.al-dir-btn.al-dir-wire {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.10em;
  text-transform: uppercase;
  border-color: rgba(126, 200, 255, 0.26);
  color: rgba(168, 218, 255, 0.92);
}
.al-dir-btn.al-dir-wire:hover,
.al-dir-btn.al-dir-wire.active {
  background: rgba(126, 200, 255, 0.22);
  border-color: rgba(126, 200, 255, 0.65);
  color: #e8f5ff;
}
.al-dir-btn.al-dir-atmo {
  border-color: rgba(255, 244, 224, 0.12);
}
.al-dir-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.72;
  flex-shrink: 0;
}
.al-dir-btn.al-dir-tour.active .al-dir-dot {
  opacity: 1;
  animation: alDirPulse 1.6s ease-in-out infinite;
}
@keyframes alDirPulse {
  0%, 100% { transform: scale(0.85); opacity: 0.65; }
  50% { transform: scale(1.25); opacity: 1; }
}

/* Subtle Show-UI restore pill when HUD is hidden via H */
.al-dir-restore {
  position: absolute;
  right: max(14px, env(safe-area-inset-right));
  bottom: max(14px, env(safe-area-inset-bottom));
  pointer-events: auto;
  appearance: none;
  border: 1px solid rgba(255, 244, 224, 0.16);
  background: rgba(11, 13, 17, 0.56);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: rgba(246, 241, 232, 0.74);
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.10em;
  text-transform: uppercase;
  padding: 7px 11px;
  border-radius: 999px;
  cursor: pointer;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.25s ease, visibility 0.25s ease, color 0.2s ease;
}
.al-dir-root.al-dir-hidden .al-dir-restore {
  opacity: 0.72;
  visibility: visible;
}
.al-dir-root.al-dir-hidden.al-dir-silent .al-dir-restore {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}
.al-dir-restore:hover {
  opacity: 1;
  color: #ffffff;
}

/* Mobile & Fold-8 (390px and 344px): zero overflow, 100% visible 1-tap WIRE & views, zero clipped edges */
@media (max-width: 640px) {
  .al-dir-header {
    top: max(12px, env(safe-area-inset-top));
    left: max(12px, env(safe-area-inset-left));
    max-width: calc(100vw - 24px);
    gap: 2px;
  }
  .al-dir-title {
    font-size: 20px;
  }
  .al-dir-sub {
    font-size: 9px;
    letter-spacing: 0.11em;
  }
  .al-dir-dock-wrap {
    bottom: max(10px, env(safe-area-inset-bottom));
    width: calc(100vw - 14px);
    max-width: calc(100vw - 14px);
  }
  .al-dir-dock {
    width: 100%;
    padding: 6px 7px;
    gap: 4px 5px;
    border-radius: 18px;
    flex-wrap: wrap;
    justify-content: center;
    overflow-x: visible;
  }
  .al-dir-group {
    flex-wrap: wrap;
    justify-content: center;
  }
  .al-dir-btn {
    font-size: 10.5px;
    padding: 6.5px 9px;
  }
  .al-dir-btn.al-dir-wire {
    font-size: 9.5px;
    padding: 6.5px 8.5px;
  }
  .al-dir-sep {
    display: none;
  }
}

@media (max-width: 360px) {
  .al-dir-title { font-size: 18px; }
  .al-dir-dock-wrap { width: calc(100vw - 10px); max-width: calc(100vw - 10px); }
  .al-dir-dock { padding: 5px 5px; gap: 3px 4px; border-radius: 16px; }
  .al-dir-btn { font-size: 9.5px; padding: 5.5px 7.5px; }
  .al-dir-btn.al-dir-wire { font-size: 9px; padding: 5.5px 7px; }
}
`;

function injectDirectorStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = DIRECTOR_CSS;
  document.head.appendChild(style);
}

function toVec3(v, fallback = [0, 2, 8]) {
  if (v && v.isVector3) return v.clone();
  if (Array.isArray(v)) return new THREE.Vector3(v[0] ?? fallback[0], v[1] ?? fallback[1], v[2] ?? fallback[2]);
  return new THREE.Vector3(...fallback);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Creates an Editorial Museum Director Rig:
 *   - Curated Macro/Wide Views with automatic Bokeh DoF focus pulls
 *   - Smooth `Auto tour` director camera that gracefully yields to user drag/keys
 *   - Live Atmosphere / Time-of-Day preset switching
 *   - Live `X` & 1-tap mobile `WIRE` wireframe sweep
 *   - Quiet glassmorphic bottom pill dock + `H` Hide-UI toggle (0px mobile overflow at 390px & 344px)
 *
 * @param {object} opts
 */
export function createDirectorRig(opts = {}) {
  const {
    title = '',
    subtitle = '',
    backHref = './index.html',
    backLabel = '← Archive',
    showHeader = Boolean(opts.title),
    accent = '#e8c47a',
    camera = null,
    controls = null,
    renderer = null,
    scene = null,
    post = null,
    skyDome = null,
    shafts = null,
    wireframeSweep: providedWire = null,
    enableWire = true,
    wireOpts = {},
    views = [],
    atmospheres = [],
    actions = [],
    autoTour = false,
    autoFadeChrome = false,
    autoFadeIdleSec = 2.8,
    initialView = 0,
    initialAtmosphere = 0,
    pauseOnInteract = true,
    onViewChange = null,
    onAtmosphereChange = null,
    onCameraPose = null,
    onWireTrigger = null,
    container = typeof document !== 'undefined' ? document.body : null,
  } = opts;

  injectDirectorStyles();

  // Bind or create shared zero-mutation wireframe sweep if renderer+scene+camera provided
  let ownsWire = false;
  let wire = providedWire;
  if (!wire && enableWire && renderer && scene && camera) {
    wire = createWireframeSweep(renderer, scene, camera, wireOpts);
    ownsWire = true;
  }

  const normalizedViews = views.map((v, idx) => ({
    id: v.id ?? `view-${idx}`,
    label: v.label ?? `View ${idx + 1}`,
    pos: toVec3(v.pos, [0, 3, 10]),
    target: toVec3(v.target, [0, 1, 0]),
    fov: v.fov ?? (camera?.fov ?? 48),
    dofEnabled: v.dofEnabled,
    focusDist: v.focusDist,
    aperture: v.aperture,
    focalLengthMm: v.focalLengthMm,
    dwellSec: v.dwellSec ?? 6.2,
    transitionSec: v.transitionSec ?? 2.35,
    driftRadius: v.driftRadius ?? 0.32,
    driftSpeed: v.driftSpeed ?? 0.22,
    onEnter: typeof v.onEnter === 'function' ? v.onEnter : null,
  }));

  const state = {
    viewIndex: Math.max(0, Math.min(normalizedViews.length - 1, initialView)),
    atmosphereIndex: Math.max(0, Math.min(atmospheres.length - 1, initialAtmosphere)),
    autoTour: Boolean(autoTour && normalizedViews.length > 0),
    hudVisible: true,
    silentHide: false,
    transitioning: false,
    transTime: 0,
    transDuration: 2.2,
    dwellTime: 0,
    idleTime: 0,
    elapsed: 0,
  };

  const fromPos = new THREE.Vector3();
  const fromTarget = new THREE.Vector3();
  let fromFov = camera?.fov ?? 48;
  const curPos = new THREE.Vector3();
  const curTarget = new THREE.Vector3();
  let curFov = fromFov;
  const _tmpTarget = new THREE.Vector3();
  const _tmpPos = new THREE.Vector3();

  if (camera) {
    curPos.copy(camera.position);
    if (controls?.target) curTarget.copy(controls.target);
    else if (normalizedViews[state.viewIndex]) curTarget.copy(normalizedViews[state.viewIndex].target);
  }

  // Build restrained luxury editorial DOM
  let root = null;
  const viewButtons = [];
  const atmoButtons = [];
  let tourBtn = null;
  let wireBtn = null;
  let atmoCycleBtn = null;

  if (typeof document !== 'undefined' && container) {
    root = document.createElement('div');
    root.className = 'al-dir-root';
    root.style.setProperty('--al-dir-accent', accent);

    if (showHeader && title) {
      const header = document.createElement('header');
      header.className = 'al-dir-header';
      if (backHref) {
        const back = document.createElement('a');
        back.className = 'al-dir-back';
        back.href = backHref;
        back.textContent = backLabel;
        header.appendChild(back);
      }
      const h1 = document.createElement('h1');
      h1.className = 'al-dir-title';
      h1.textContent = title;
      header.appendChild(h1);
      if (subtitle) {
        const sub = document.createElement('div');
        sub.className = 'al-dir-sub';
        sub.textContent = subtitle;
        header.appendChild(sub);
      }
      root.appendChild(header);
    }

    const dockWrap = document.createElement('div');
    dockWrap.className = 'al-dir-dock-wrap';
    const dock = document.createElement('nav');
    dock.className = 'al-dir-dock';
    dock.setAttribute('aria-label', 'Scene Director Controls');

    const addSep = () => {
      if (dock.children.length > 0) {
        const sep = document.createElement('span');
        sep.className = 'al-dir-sep';
        sep.setAttribute('aria-hidden', 'true');
        dock.appendChild(sep);
      }
    };

    // 1. Auto tour pill
    if (normalizedViews.length > 0) {
      const tourGroup = document.createElement('div');
      tourGroup.className = 'al-dir-group';
      tourBtn = document.createElement('button');
      tourBtn.type = 'button';
      tourBtn.className = 'al-dir-btn al-dir-tour' + (state.autoTour ? ' active' : '');
      tourBtn.innerHTML = `<span class="al-dir-dot" aria-hidden="true"></span><span>Auto tour</span>`;
      tourBtn.addEventListener('click', () => setAutoTour(!state.autoTour));
      tourGroup.appendChild(tourBtn);
      dock.appendChild(tourGroup);
    }

    // 2. Curated View pills (Establishing / Hero / Macro Detail)
    if (normalizedViews.length > 1) {
      addSep();
      const viewGroup = document.createElement('div');
      viewGroup.className = 'al-dir-group';
      normalizedViews.forEach((v, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'al-dir-btn' + (idx === state.viewIndex ? ' active' : '');
        btn.textContent = v.label;
        btn.addEventListener('click', () => {
          setAutoTour(false);
          goToView(idx, { animate: true });
        });
        viewGroup.appendChild(btn);
        viewButtons.push(btn);
      });
      dock.appendChild(viewGroup);
    }

    // 3. Atmosphere / Time-of-Day pills
    if (atmospheres.length > 0) {
      addSep();
      const atmoGroup = document.createElement('div');
      atmoGroup.className = 'al-dir-group';
      if (atmospheres.length <= 3) {
        atmospheres.forEach((a, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'al-dir-btn al-dir-atmo' + (idx === state.atmosphereIndex ? ' active' : '');
          btn.textContent = a.label ?? a.id ?? `Mood ${idx + 1}`;
          btn.addEventListener('click', () => setAtmosphere(idx));
          atmoGroup.appendChild(btn);
          atmoButtons.push(btn);
        });
      } else {
        // Compact cycle pill when > 3 atmosphere moods keeps mobile dock uncluttered
        atmoCycleBtn = document.createElement('button');
        atmoCycleBtn.type = 'button';
        atmoCycleBtn.className = 'al-dir-btn al-dir-atmo';
        atmoCycleBtn.textContent = atmospheres[state.atmosphereIndex]?.label ?? 'Atmosphere';
        atmoCycleBtn.addEventListener('click', () => {
          setAtmosphere((state.atmosphereIndex + 1) % atmospheres.length);
        });
        atmoGroup.appendChild(atmoCycleBtn);
      }
      dock.appendChild(atmoGroup);
    }

    // 4. Optional world-specific quiet actions (Audio / Sonar / Play)
    if (Array.isArray(actions) && actions.length > 0) {
      addSep();
      const actGroup = document.createElement('div');
      actGroup.className = 'al-dir-group';
      actions.forEach((act) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'al-dir-btn' + (act.active ? ' active' : '');
        btn.textContent = act.label ?? 'Action';
        btn.addEventListener('click', () => {
          const res = act.onClick?.(btn);
          if (typeof res === 'boolean') btn.classList.toggle('active', res);
        });
        actGroup.appendChild(btn);
      });
      dock.appendChild(actGroup);
    }

    // 5. WIRE + Hide UI controls
    addSep();
    const utilGroup = document.createElement('div');
    utilGroup.className = 'al-dir-group';
    if (wire || onWireTrigger) {
      wireBtn = document.createElement('button');
      wireBtn.type = 'button';
      wireBtn.className = 'al-dir-btn al-dir-wire';
      wireBtn.title = 'Live Wireframe Inspect Sweep (X)';
      wireBtn.textContent = 'WIRE';
      wireBtn.addEventListener('click', () => triggerWire());
      utilGroup.appendChild(wireBtn);
    }
    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'al-dir-btn';
    hideBtn.title = 'Hide UI (H)';
    hideBtn.textContent = 'Hide';
    hideBtn.addEventListener('click', () => setHudVisible(false));
    utilGroup.appendChild(hideBtn);
    dock.appendChild(utilGroup);

    dockWrap.appendChild(dock);
    root.appendChild(dockWrap);

    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'al-dir-restore';
    restoreBtn.textContent = 'UI · H';
    restoreBtn.addEventListener('click', () => setHudVisible(true));
    root.appendChild(restoreBtn);

    container.appendChild(root);
  }

  function syncActiveButtons() {
    for (let i = 0; i < viewButtons.length; i++) {
      viewButtons[i].classList.toggle('active', i === state.viewIndex);
    }
    for (let i = 0; i < atmoButtons.length; i++) {
      atmoButtons[i].classList.toggle('active', i === state.atmosphereIndex);
    }
    if (atmoCycleBtn && atmospheres[state.atmosphereIndex]) {
      atmoCycleBtn.textContent = atmospheres[state.atmosphereIndex].label ?? 'Atmosphere';
    }
    if (tourBtn) {
      tourBtn.classList.toggle('active', state.autoTour);
    }
  }

  function applyViewPost(v) {
    if (!post || !v) return;
    const patch = {};
    if (v.dofEnabled !== undefined) patch.dofEnabled = Boolean(v.dofEnabled);
    if (v.aperture !== undefined) patch.aperture = v.aperture;
    if (v.focalLengthMm !== undefined) patch.focalLengthMm = v.focalLengthMm;
    if (v.focusDist !== undefined) {
      patch.focusDist = v.focusDist;
    } else if (v.dofEnabled) {
      patch.focusDist = Math.max(0.4, v.pos.distanceTo(v.target));
    }
    if (Object.keys(patch).length > 0) post.setOptions(patch);
  }

  function applyCameraPose(pos, target, fov) {
    if (camera) {
      camera.position.copy(pos);
      if (fov !== undefined && Math.abs((camera.fov ?? fov) - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      if (controls && controls.target) {
        controls.target.copy(target);
        controls.update?.();
      } else {
        camera.lookAt(target);
      }
    }
    onCameraPose?.(pos, target, fov);
  }

  function goToView(indexOrId, { animate = true } = {}) {
    if (normalizedViews.length === 0) return;
    let idx = typeof indexOrId === 'number'
      ? indexOrId
      : normalizedViews.findIndex((v) => v.id === indexOrId);
    if (idx < 0 || idx >= normalizedViews.length) idx = 0;

    state.viewIndex = idx;
    state.dwellTime = 0;
    const v = normalizedViews[idx];

    if (animate && camera) {
      fromPos.copy(camera.position);
      if (controls?.target) fromTarget.copy(controls.target);
      else fromTarget.copy(curTarget);
      fromFov = camera.fov ?? v.fov;
      state.transitioning = true;
      state.transTime = 0;
      state.transDuration = Math.max(0.25, v.transitionSec);
    } else {
      state.transitioning = false;
      curPos.copy(v.pos);
      curTarget.copy(v.target);
      curFov = v.fov;
      applyCameraPose(curPos, curTarget, curFov);
    }

    applyViewPost(v);
    syncActiveButtons();
    v.onEnter?.(v, idx);
    onViewChange?.(v, idx);
  }

  function setAutoTour(enabled) {
    const next = Boolean(enabled && normalizedViews.length > 0);
    if (state.autoTour === next) return;
    state.autoTour = next;
    state.dwellTime = 0;
    if (next && normalizedViews.length > 0) {
      goToView(state.viewIndex, { animate: true });
    }
    syncActiveButtons();
  }

  function setAtmosphere(indexOrId) {
    if (atmospheres.length === 0) return;
    let idx = typeof indexOrId === 'number'
      ? indexOrId
      : atmospheres.findIndex((a) => a.id === indexOrId);
    if (idx < 0 || idx >= atmospheres.length) idx = 0;

    state.atmosphereIndex = idx;
    const a = atmospheres[idx];
    if (post) {
      if (a.postPreset && post.applyPreset) post.applyPreset(a.postPreset, a.postOptions || {});
      else if (a.postOptions) post.setOptions(a.postOptions);
      if (a.exposureEV !== undefined) post.setOptions({ exposureEV: a.exposureEV });
    }
    if (skyDome && a.skyPreset) skyDome.setPreset(a.skyPreset, a.skyOptions || {});
    if (shafts && a.shaftPreset) shafts.setPreset(a.shaftPreset, a.shaftOptions || {});
    a.onSelect?.(a, idx);
    onAtmosphereChange?.(a, idx);
    syncActiveButtons();
  }

  function triggerWire() {
    if (wire) wire.triggerSweep();
    onWireTrigger?.(wire);
  }

  function setWireProgress(p) {
    if (wire) return wire.setProgress(p);
    return 0;
  }

  function setHudVisible(visible, silent = false) {
    state.hudVisible = Boolean(visible);
    state.silentHide = Boolean(!visible && silent);
    if (root) {
      root.classList.toggle('al-dir-hidden', !state.hudVisible);
      root.classList.toggle('al-dir-silent', state.silentHide);
    }
  }

  // User interaction gracefully yields Auto tour / active transition
  const onPointerDown = (e) => {
    if (!pauseOnInteract) return;
    if (root && root.contains(e.target)) return;
    if (state.autoTour || state.transitioning) {
      state.autoTour = false;
      state.transitioning = false;
      syncActiveButtons();
    }
  };

  const onKeyDown = (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyX' || e.key === 'x' || e.key === 'X')) {
      e.preventDefault();
      triggerWire();
      return;
    }
    if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'h' || e.key === 'H')) {
      setHudVisible(!state.hudVisible);
      return;
    }
    if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key >= '1' && e.key <= '9') {
      const idx = parseInt(e.key, 10) - 1;
      if (idx < normalizedViews.length) {
        setAutoTour(false);
        goToView(idx, { animate: true });
      }
    }
  };

  const onPointerMove = () => {
    state.idleTime = 0;
    if (root && root.classList.contains('al-dir-idle')) {
      root.classList.remove('al-dir-idle');
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchstart', onPointerMove, { passive: true });
    window.addEventListener('wheel', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown);
  }

  // Initialize first atmosphere if provided
  if (atmospheres.length > 0 && opts.applyInitialAtmosphere !== false) {
    setAtmosphere(state.atmosphereIndex);
  }
  if (normalizedViews.length > 0 && opts.applyInitialView) {
    goToView(state.viewIndex, { animate: false });
  }

  function update(dt = 0.016, elapsedSec = null) {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    state.elapsed = elapsedSec !== null ? elapsedSec : state.elapsed + safeDt;

    if (wire) {
      wire.update(safeDt, state.elapsed);
      if (wireBtn) wireBtn.classList.toggle('active', wire.active);
    }

    if (autoFadeChrome && root) {
      if (state.autoTour && state.hudVisible) {
        state.idleTime += safeDt;
        if (state.idleTime >= autoFadeIdleSec) root.classList.add('al-dir-idle');
      } else {
        state.idleTime = 0;
        root.classList.remove('al-dir-idle');
      }
    }

    if (normalizedViews.length === 0) return;
    const v = normalizedViews[state.viewIndex];

    if (state.transitioning) {
      state.transTime += safeDt;
      const rawT = Math.min(1, state.transTime / state.transDuration);
      const t = easeInOutCubic(rawT);
      curPos.lerpVectors(fromPos, v.pos, t);
      curTarget.lerpVectors(fromTarget, v.target, t);
      curFov = fromFov + (v.fov - fromFov) * t;
      applyCameraPose(curPos, curTarget, curFov);

      if (post && v.dofEnabled) {
        const desiredFocus = v.focusDist ?? Math.max(0.4, curPos.distanceTo(curTarget));
        post.setFocusTarget?.(desiredFocus, safeDt, 7.5);
      }
      if (rawT >= 1) {
        state.transitioning = false;
        state.dwellTime = 0;
      }
    } else if (state.autoTour) {
      state.dwellTime += safeDt;
      // Subtle living cinema crane parallax breathe during dwell
      const angle = state.dwellTime * v.driftSpeed;
      const r = v.driftRadius;
      _tmpPos.copy(v.pos);
      _tmpPos.x += Math.sin(angle) * r;
      _tmpPos.y += Math.sin(angle * 0.7) * (r * 0.28);
      _tmpPos.z += (Math.cos(angle) - 1.0) * (r * 0.45);
      _tmpTarget.copy(v.target);
      applyCameraPose(_tmpPos, _tmpTarget, v.fov);

      if (post && v.dofEnabled) {
        const desiredFocus = v.focusDist ?? Math.max(0.4, _tmpPos.distanceTo(_tmpTarget));
        post.setFocusTarget?.(desiredFocus, safeDt, 6.0);
      }

      if (state.dwellTime >= v.dwellSec && normalizedViews.length > 1) {
        goToView((state.viewIndex + 1) % normalizedViews.length, { animate: true });
      }
    }
  }

  function renderWireframe() {
    if (wire) wire.render();
  }

  function dispose() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchstart', onPointerMove);
      window.removeEventListener('wheel', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      if (window.__AFTERLIGHT_DIRECTOR__ === api) {
        delete window.__AFTERLIGHT_DIRECTOR__;
      }
    }
    if (ownsWire && wire) wire.dispose();
    if (root && root.parentNode) root.parentNode.removeChild(root);
  }

  const api = {
    state,
    root,
    wireframeSweep: wire,
    goToView,
    setAutoTour,
    setAtmosphere,
    triggerWire,
    setWireProgress,
    setHudVisible,
    update,
    renderWireframe,
    dispose,
  };

  // Expose deterministic QA hook for headless visual verification
  if (typeof window !== 'undefined') {
    window.__AFTERLIGHT_DIRECTOR__ = api;
  }

  return api;
}
