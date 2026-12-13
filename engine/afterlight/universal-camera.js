// universal-camera.js — Zero-Chrome Full-Bleed Viewport UI & Pietro-Inspired "Universal Camera"
// Designed for Next-Gen Afterlight WebGL2 architectural scenes (Three.js r170):
//   - Entry overlay: 100% live edge-to-edge 3D canvas + ONE minimal floating bottom bar (NO opaque modal!)
//   - Explore mode: Zero-chrome full-bleed viewport + tiny fade-out keybind hint in bottom-left
//   - Universal Camera [P]: Hairline corner brackets + ONE compact translucent bottom pill
//       ([24mm|35mm|50mm|85mm] · [f/1.4|f/2.8|f/4|f/8] · [◉ Shutter PNG] · [AF/Click Focus] · [±EV] · [Stock])
//   - Settings Drawer [Esc / Gear]: Exposure EV, Sharpness, GI Toggle [G], GI Split Wipe slider,
//       Light Shafts, Reflections, Audio, Save Still, ← Archive
//   - Safe Promise-wrapped requestPointerLock + seamless click-drag mouse look fallback

import * as THREE from 'three';

const FOCAL_LENGTHS = [24, 35, 50, 85];
const APERTURES = [1.4, 2.8, 4, 8];
const FILM_STOCKS = [
  { id: 0, label: 'Natural' },
  { id: 1, label: 'Portra 400' },
  { id: 2, label: 'CineStill 800T' },
  { id: 3, label: 'Tri-X' },
];

const STYLE_ID = 'afterlight-universal-camera-styles';

const CSS_TEXT = /* css */ `
.al-ui-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 40;
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
  color: rgba(246, 242, 234, 0.94);
  user-select: none;
  -webkit-font-smoothing: antialiased;
}
.al-ui-root, .al-ui-root * {
  box-sizing: border-box;
}
.al-ui-root.al-capture-hide {
  opacity: 0 !important;
  visibility: hidden !important;
}

/* 1. Minimal Floating Entry Bar (Full Live Edge-to-Edge Canvas, ZERO Opaque Modal!) */
.al-entry-bar {
  position: absolute;
  left: 50%;
  bottom: 26px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 10px 14px 10px 22px;
  border-radius: 999px;
  background: rgba(12, 11, 9, 0.56);
  backdrop-filter: blur(18px) saturate(1.2);
  -webkit-backdrop-filter: blur(18px) saturate(1.2);
  border: 1px solid rgba(255, 244, 224, 0.14);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.38);
  pointer-events: auto;
  transition: opacity 0.35s ease, transform 0.35s ease;
  max-width: calc(100vw - 32px);
}
.al-entry-bar.al-hidden {
  opacity: 0;
  transform: translate(-50%, 16px);
  pointer-events: none;
}
.al-entry-head {
  display: contents;
}
.al-entry-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 1px;
  white-space: nowrap;
  order: 1;
}
.al-entry-title {
  font-family: 'Cormorant Garamond', Georgia, 'Times New Roman', serif;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 1.1;
  color: #faf5ea;
}
.al-entry-sub {
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(246, 240, 228, 0.56);
}
.al-vp-group {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 6px;
  border-left: 1px solid rgba(255, 244, 224, 0.12);
  border-right: 1px solid rgba(255, 244, 224, 0.12);
  order: 2;
}
.al-entry-cta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  order: 3;
}
.al-vp-btn {
  background: transparent;
  border: none;
  color: rgba(245, 240, 230, 0.62);
  font-size: 11px;
  font-weight: 500;
  padding: 5px 9px;
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
  white-space: nowrap;
}
.al-vp-btn:hover { color: #fff; background: rgba(255, 255, 255, 0.08); }
.al-vp-btn.active { color: #110f0c; background: rgba(246, 236, 214, 0.92); }
.al-explore-btn {
  border: none;
  border-radius: 999px;
  padding: 8px 20px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background: #f5ebd8;
  color: #13110e;
  cursor: pointer;
  transition: transform 0.18s ease, background 0.18s ease;
  white-space: nowrap;
}
.al-explore-btn:hover { background: #ffffff; transform: translateY(-1px); }
.al-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(255, 244, 224, 0.16);
  background: rgba(255, 255, 255, 0.04);
  color: rgba(246, 242, 234, 0.84);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s, color 0.2s;
  flex-shrink: 0;
}
.al-icon-btn:hover {
  background: rgba(255, 255, 255, 0.13);
  border-color: rgba(255, 244, 224, 0.34);
  color: #fff;
}

/* 2. Explore Mode Fade-Out Keybind Hint (Bottom-Left) */
.al-hint {
  position: absolute;
  left: 20px;
  bottom: 18px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.03em;
  color: rgba(245, 240, 230, 0.72);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.65);
  transition: opacity 0.8s ease;
  pointer-events: none;
}
.al-hint.al-dim { opacity: 0.16; }
.al-hint.al-hidden { opacity: 0; }

/* GI Split Wipe Subtle Header Labels (only visible when splitX > 0.01) */
.al-wipe-labels {
  position: absolute;
  top: 18px;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  padding: 0 24px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(250, 244, 230, 0.76);
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.75);
  opacity: 0;
  transition: opacity 0.25s ease;
  pointer-events: none;
}
.al-wipe-labels.active { opacity: 1; }

/* 3. Universal Camera [P]: Hairline Corner Brackets + Compact Translucent Pill */
.al-cam-overlay {
  position: absolute;
  inset: 0;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.25s ease, visibility 0.25s ease;
  pointer-events: none;
}
.al-cam-overlay.active {
  opacity: 1;
  visibility: visible;
}
.al-bracket {
  position: absolute;
  width: 24px;
  height: 24px;
  border-color: rgba(255, 248, 235, 0.52);
  border-style: solid;
  border-width: 0;
}
.al-bracket.tl { top: 26px; left: 26px; border-top-width: 1px; border-left-width: 1px; }
.al-bracket.tr { top: 26px; right: 26px; border-top-width: 1px; border-right-width: 1px; }
.al-bracket.bl { bottom: 26px; left: 26px; border-bottom-width: 1px; border-left-width: 1px; }
.al-bracket.br { bottom: 26px; right: 26px; border-bottom-width: 1px; border-right-width: 1px; }

.al-focus-pip {
  position: absolute;
  width: 34px;
  height: 34px;
  margin-left: -17px;
  margin-top: -17px;
  border: 1px solid rgba(246, 214, 138, 0.85);
  opacity: 0;
  transform: scale(1.25);
  transition: opacity 0.25s ease, transform 0.22s ease;
  pointer-events: none;
}
.al-focus-pip.show {
  opacity: 1;
  transform: scale(1.0);
}
.al-focus-dist {
  position: absolute;
  left: 50%;
  top: 38px;
  transform: translateX(-50%);
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  color: rgba(250, 230, 178, 0.92);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8);
  white-space: nowrap;
}

.al-cam-pill {
  position: absolute;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
  border-radius: 999px;
  background: rgba(11, 10, 9, 0.64);
  backdrop-filter: blur(20px) saturate(1.2);
  -webkit-backdrop-filter: blur(20px) saturate(1.2);
  border: 1px solid rgba(255, 246, 228, 0.16);
  box-shadow: 0 12px 38px rgba(0, 0, 0, 0.44);
  pointer-events: auto;
  max-width: calc(100vw - 24px);
  flex-wrap: nowrap;
  overflow-x: auto;
}
.al-cam-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.al-cam-div {
  width: 1px;
  height: 18px;
  background: rgba(255, 246, 228, 0.15);
  flex-shrink: 0;
}
.al-cam-row-break {
  display: none;
}
.al-cam-btn {
  background: transparent;
  border: none;
  color: rgba(245, 240, 230, 0.64);
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  padding: 5px 7px;
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.16s, color 0.16s;
  white-space: nowrap;
}
.al-cam-btn:hover { color: #fff; background: rgba(255, 255, 255, 0.08); }
.al-cam-btn.active {
  color: #13110e;
  background: rgba(248, 238, 218, 0.94);
  font-weight: 600;
}
.al-shutter-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 2px solid rgba(250, 244, 232, 0.9);
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  flex-shrink: 0;
  transition: transform 0.12s ease;
}
.al-shutter-btn::after {
  content: '';
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #faf4e8;
  transition: transform 0.12s ease, background 0.12s ease;
}
.al-shutter-btn:hover::after { background: #ffffff; transform: scale(0.94); }
.al-shutter-btn:active { transform: scale(0.92); }

.al-ev-readout {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  min-width: 46px;
  text-align: center;
  color: rgba(248, 242, 230, 0.9);
}

.al-shutter-flash {
  position: fixed;
  inset: 0;
  background: #ffffff;
  opacity: 0;
  pointer-events: none;
  z-index: 60;
  transition: opacity 0.18s ease-out;
}
.al-shutter-flash.flash {
  opacity: 0.72;
  transition: none;
}

/* 4. Settings Drawer [Esc / Gear] */
.al-drawer {
  position: absolute;
  top: 16px;
  right: 16px;
  bottom: 16px;
  width: 296px;
  max-width: calc(100vw - 32px);
  border-radius: 16px;
  background: rgba(12, 11, 9, 0.78);
  backdrop-filter: blur(24px) saturate(1.2);
  -webkit-backdrop-filter: blur(24px) saturate(1.2);
  border: 1px solid rgba(255, 244, 224, 0.14);
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.52);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  pointer-events: auto;
  transform: translateX(calc(100% + 28px));
  opacity: 0;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
  overflow-y: auto;
}
.al-drawer.open {
  transform: translateX(0);
  opacity: 1;
}
.al-drawer-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(255, 244, 224, 0.1);
}
.al-drawer-title {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: 0.02em;
}
.al-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.al-field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: rgba(246, 240, 228, 0.84);
}
.al-field-val {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  color: rgba(246, 220, 160, 0.92);
}
.al-slider {
  width: 100%;
  accent-color: #f0d290;
  cursor: pointer;
}
.al-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  font-size: 12px;
  color: rgba(246, 240, 228, 0.86);
}
.al-switch {
  width: 36px;
  height: 20px;
  border-radius: 999px;
  border: 1px solid rgba(255, 244, 224, 0.2);
  background: rgba(255, 255, 255, 0.08);
  position: relative;
  cursor: pointer;
  transition: background 0.18s;
  padding: 0;
}
.al-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: rgba(246, 240, 228, 0.72);
  transition: transform 0.18s, background 0.18s;
}
.al-switch.on {
  background: rgba(242, 206, 128, 0.34);
  border-color: rgba(242, 206, 128, 0.65);
}
.al-switch.on::after {
  transform: translateX(16px);
  background: #f8e3b0;
}
.al-drawer-actions {
  margin-top: auto;
  padding-top: 14px;
  border-top: 1px solid rgba(255, 244, 224, 0.1);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.al-action-btn {
  width: 100%;
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid rgba(255, 244, 224, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: #faf4e8;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  text-align: center;
  text-decoration: none;
  display: block;
  transition: background 0.18s, border-color 0.18s;
}
.al-action-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 244, 224, 0.34);
}
.al-action-btn.primary {
  background: #f4ead6;
  color: #13110e;
  border-color: transparent;
  font-weight: 600;
}
.al-action-btn.primary:hover { background: #ffffff; }

/* Viewpoints selector inside Settings Drawer */
.al-drawer-vps {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.al-drawer-vp-btn {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 244, 224, 0.14);
  color: rgba(245, 240, 230, 0.78);
  font-size: 11px;
  font-weight: 500;
  padding: 5px 10px;
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.18s, color 0.18s, border-color 0.18s;
}
.al-drawer-vp-btn:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.12);
}
.al-drawer-vp-btn.active {
  color: #13110e;
  background: rgba(246, 236, 214, 0.94);
  border-color: transparent;
  font-weight: 600;
}

/* 5. Native Ultra-Minimal Mobile Touch Controls (100% hidden on desktop!) */
.al-mobile-pills,
.al-vstick {
  display: none;
}
.al-ui-root.al-touch-device .al-mobile-pills {
  position: absolute;
  top: max(14px, env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right));
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
  opacity: 0;
  visibility: hidden;
  transform: translateY(-6px);
  transition: opacity 0.24s ease, transform 0.24s ease, visibility 0.24s ease;
}
.al-ui-root.al-touch-device .al-mobile-pills.visible {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}
.al-mob-pill-btn {
  height: 38px;
  min-width: 38px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 244, 224, 0.18);
  background: rgba(12, 11, 9, 0.56);
  backdrop-filter: blur(16px) saturate(1.2);
  -webkit-backdrop-filter: blur(16px) saturate(1.2);
  color: rgba(248, 242, 230, 0.90);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.34);
  cursor: pointer;
  touch-action: manipulation;
  transition: background 0.18s, color 0.18s, border-color 0.18s, transform 0.12s;
}
.al-mob-pill-btn.icon-only {
  width: 38px;
  padding: 0;
}
.al-mob-pill-btn:active {
  transform: scale(0.94);
}
.al-mob-pill-btn.active {
  background: rgba(246, 236, 214, 0.94);
  color: #13110e;
  border-color: transparent;
}

/* Floating Left-Half Minimal Virtual Thumbstick */
.al-ui-root.al-touch-device .al-vstick {
  position: absolute;
  left: 66px;
  bottom: max(76px, calc(env(safe-area-inset-bottom) + 60px));
  width: 88px;
  height: 88px;
  margin-left: -44px;
  margin-top: -44px;
  border-radius: 50%;
  border: 1px solid rgba(255, 246, 228, 0.28);
  background: rgba(12, 11, 9, 0.22);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.22s ease, border-color 0.18s ease, background 0.18s ease, visibility 0.22s ease;
}
.al-ui-root.al-touch-device .al-vstick.idle {
  opacity: 0.46;
  visibility: visible;
  top: auto;
  margin-top: 0;
}
.al-ui-root.al-touch-device .al-vstick.active {
  opacity: 1;
  visibility: visible;
  bottom: auto;
  border-color: rgba(255, 246, 228, 0.56);
  background: rgba(12, 11, 9, 0.34);
  transition: opacity 0.08s ease;
}
.al-vstick-knob {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(248, 238, 218, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.4);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.38);
  transform: translate(0px, 0px);
  will-change: transform;
}

/* 6. Mobile Portrait & Landscape Responsive Rules */
@media (max-width: 768px) {
  .al-entry-bar {
    border-radius: 20px;
    width: calc(100vw - 24px);
    max-width: 420px;
    bottom: max(14px, env(safe-area-inset-bottom));
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding: 12px 14px;
  }
  .al-entry-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
  }
  .al-entry-title-wrap {
    order: 0;
    min-width: 0;
    flex: 1 1 auto;
    overflow: hidden;
  }
  .al-entry-title {
    font-size: 18px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .al-entry-sub {
    font-size: 9px;
    letter-spacing: 0.10em;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .al-entry-cta {
    order: 0;
    gap: 8px;
  }
  .al-explore-btn {
    padding: 7px 15px;
    font-size: 11px;
  }
  .al-vp-group {
    order: 0;
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    border: none;
    border-top: 1px solid rgba(255, 244, 224, 0.1);
    padding: 8px 18px 0 0;
    gap: 6px;
    -webkit-mask-image: linear-gradient(to right, #000 86%, transparent 100%);
    mask-image: linear-gradient(to right, #000 86%, transparent 100%);
  }
  .al-vp-group::-webkit-scrollbar {
    display: none;
  }
  .al-hint {
    left: 16px;
    bottom: max(14px, env(safe-area-inset-bottom));
    font-size: 10px;
  }
  .al-wipe-labels {
    top: max(60px, calc(env(safe-area-inset-top) + 48px));
    padding: 0 16px;
    font-size: 9px;
  }
  .al-drawer {
    top: max(12px, env(safe-area-inset-top));
    right: 12px;
    bottom: max(12px, env(safe-area-inset-bottom));
    width: min(312px, calc(100vw - 24px));
    padding: 16px;
    gap: 14px;
  }
}

@media (max-width: 640px) {
  .al-bracket {
    width: 18px;
    height: 18px;
  }
  .al-bracket.tl { top: max(14px, env(safe-area-inset-top)); left: 14px; }
  .al-bracket.tr { top: max(14px, env(safe-area-inset-top)); right: 14px; }
  .al-bracket.bl { bottom: max(106px, calc(env(safe-area-inset-bottom) + 100px)); left: 14px; }
  .al-bracket.br { bottom: max(106px, calc(env(safe-area-inset-bottom) + 100px)); right: 14px; }
  .al-cam-pill {
    border-radius: 22px;
    width: calc(100vw - 20px);
    max-width: 410px;
    bottom: max(14px, env(safe-area-inset-bottom));
    padding: 10px 10px;
    gap: 8px 6px;
    flex-wrap: wrap;
    justify-content: center;
    overflow-x: visible;
  }
  .al-cam-div {
    display: none;
  }
  .al-cam-row-break {
    display: block;
    flex-basis: 100%;
    height: 0;
    margin: 0;
    padding: 0;
  }
  .al-cam-seg {
    background: rgba(255, 255, 255, 0.05);
    border-radius: 999px;
    padding: 2px;
  }
  .al-cam-btn {
    font-size: 10.5px;
    padding: 5px 6px;
  }
  .al-ev-readout {
    font-size: 10.5px;
    min-width: 42px;
  }
  .al-shutter-btn {
    width: 34px;
    height: 34px;
  }
  .al-shutter-btn::after {
    width: 22px;
    height: 22px;
  }
}

/* 7. Narrow Cover-Screen QC — Folded Samsung Galaxy Z Fold 8 (344x882 & 320x840) */
@media (max-width: 390px) {
  .al-entry-bar {
    width: calc(100vw - 16px);
    max-width: calc(100vw - 16px);
    bottom: max(12px, env(safe-area-inset-bottom));
    padding: 10px 12px;
    gap: 8px;
    border-radius: 18px;
  }
  .al-entry-head {
    gap: 8px;
  }
  .al-entry-title {
    font-size: clamp(15px, 4.8vw, 19px);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .al-entry-sub {
    font-size: 8.5px;
    letter-spacing: 0.08em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .al-entry-cta {
    gap: 6px;
  }
  .al-explore-btn {
    padding: 7px 14px;
    font-size: 11px;
    letter-spacing: 0.05em;
  }
  .al-icon-btn {
    width: 32px;
    height: 32px;
  }
  .al-vp-group {
    padding: 7px 14px 0 0;
    gap: 4px;
  }
  .al-vp-btn {
    font-size: 10.5px;
    padding: 4px 8px;
  }
  .al-cam-pill {
    width: calc(100vw - 16px);
    max-width: calc(100vw - 16px);
    bottom: max(12px, env(safe-area-inset-bottom));
    padding: 8px 8px;
    gap: 6px 4px;
    border-radius: 18px;
  }
  .al-cam-seg {
    gap: 1px;
    padding: 2px;
  }
  .al-cam-btn {
    font-size: 10px;
    padding: 4px 5px;
  }
  .al-cam-btn[data-action="stock"] {
    max-width: 76px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .al-ev-readout {
    font-size: 10px;
    min-width: 38px;
  }
  .al-shutter-btn {
    width: 32px;
    height: 32px;
  }
  .al-shutter-btn::after {
    width: 20px;
    height: 20px;
  }
  .al-ui-root.al-touch-device .al-mobile-pills {
    top: max(12px, env(safe-area-inset-top));
    right: max(10px, env(safe-area-inset-right));
    gap: 6px;
  }
  .al-mob-pill-btn {
    height: 36px;
    min-width: 36px;
    padding: 0 10px;
    font-size: 10.5px;
  }
  .al-mob-pill-btn.icon-only {
    width: 36px;
  }
  .al-ui-root.al-touch-device .al-vstick {
    left: 58px;
    bottom: max(70px, calc(env(safe-area-inset-bottom) + 56px));
    width: 80px;
    height: 80px;
    margin-left: -40px;
    margin-top: -40px;
  }
  .al-vstick-knob {
    width: 28px;
    height: 28px;
  }
  .al-hint {
    left: 12px;
    right: 12px;
    bottom: max(12px, env(safe-area-inset-bottom));
    font-size: 9.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .al-drawer {
    right: 10px;
    width: calc(100vw - 20px);
    padding: 15px;
    gap: 12px;
  }
}

@media (max-width: 350px) {
  .al-entry-bar {
    width: calc(100vw - 14px);
    max-width: calc(100vw - 14px);
    padding: 9px 10px;
    gap: 7px;
  }
  .al-entry-head {
    gap: 6px;
  }
  .al-explore-btn {
    padding: 6px 12px;
    font-size: 10.5px;
  }
  .al-icon-btn {
    width: 30px;
    height: 30px;
  }
  .al-vp-btn {
    font-size: 10px;
    padding: 4px 7px;
  }
  .al-cam-pill {
    width: calc(100vw - 14px);
    max-width: calc(100vw - 14px);
    padding: 7px 6px;
    gap: 5px 3px;
  }
  .al-cam-btn {
    font-size: 9.5px;
    padding: 4px 4.5px;
  }
  .al-cam-btn[data-action="stock"] {
    max-width: 68px;
  }
  .al-ev-readout {
    font-size: 9.5px;
    min-width: 34px;
  }
  .al-shutter-btn {
    width: 30px;
    height: 30px;
  }
  .al-shutter-btn::after {
    width: 19px;
    height: 19px;
  }
  .al-ui-root.al-touch-device .al-mobile-pills {
    top: max(10px, env(safe-area-inset-top));
    right: max(8px, env(safe-area-inset-right));
    gap: 5px;
  }
  .al-mob-pill-btn {
    height: 34px;
    min-width: 34px;
    padding: 0 9px;
    font-size: 10px;
  }
  .al-mob-pill-btn.icon-only {
    width: 34px;
  }
  .al-ui-root.al-touch-device .al-vstick {
    left: 52px;
    bottom: max(64px, calc(env(safe-area-inset-bottom) + 52px));
    width: 76px;
    height: 76px;
    margin-left: -38px;
    margin-top: -38px;
  }
  .al-vstick-knob {
    width: 26px;
    height: 26px;
  }
  .al-drawer {
    right: 8px;
    width: calc(100vw - 16px);
    padding: 14px;
  }
}

@media (max-height: 500px) and (max-width: 920px) {
  .al-entry-bar {
    bottom: max(10px, env(safe-area-inset-bottom));
    padding: 8px 12px;
    gap: 8px;
  }
  .al-cam-pill {
    bottom: max(10px, env(safe-area-inset-bottom));
    padding: 6px 10px;
  }
  .al-ui-root.al-touch-device .al-vstick.idle {
    bottom: max(46px, calc(env(safe-area-inset-bottom) + 36px));
  }
}
`;

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS_TEXT;
  document.head.appendChild(style);
}

// Convert 35mm full-frame focal length (mm) to vertical FOV (degrees)
function focalLengthToFov(mm) {
  return (2 * Math.atan(24 / (2 * Math.max(mm, 12))) * 180) / Math.PI;
}

/**
 * Creates the Afterlight zero-chrome viewport UI, safe pointer-lock + click-drag navigation,
 * Pietro-inspired Universal Camera [P], and minimal translucent Settings Drawer [Esc].
 */
export function createUniversalCameraUI(opts = {}) {
  injectStyles();

  const canvas = opts.canvas ?? opts.renderer?.domElement ?? null;
  const camera = opts.camera ?? null;
  const post = opts.post ?? null;
  const scene = opts.scene ?? null;
  const container = opts.container ?? (typeof document !== 'undefined' ? document.body : null);

  const viewpoints = Array.isArray(opts.viewpoints) ? opts.viewpoints : [];
  const defaultExploreFov = camera?.fov ?? opts.exploreFov ?? 52;

  const state = {
    mode: opts.initialMode ?? 'entry', // 'entry' | 'explore' | 'camera' | 'settings'
    prevModeBeforeSettings: 'explore',
    exposureEV: opts.exposureEV ?? post?.params?.exposureEV ?? 0.0,
    sharpness: opts.sharpness ?? post?.params?.sharpness ?? 0.90,
    giEnabled: opts.giEnabled ?? true,
    splitX: opts.splitX ?? 0.0,
    lightShafts: opts.lightShafts ?? true,
    reflections: opts.reflections ?? true,
    audioEnabled: opts.audioEnabled ?? false,
    focalLengthMm: opts.focalLengthMm ?? 35,
    aperture: opts.aperture ?? 2.8,
    focusDist: opts.focusDist ?? 6.0,
    autoFocus: opts.autoFocus ?? true,
    filmStock: opts.filmStock ?? 0,
    activeViewpoint: 0,
  };

  // Camera yaw/pitch state derived from initial camera rotation
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  if (camera) {
    euler.setFromQuaternion(camera.quaternion, 'YXZ');
  }
  let yaw = euler.y;
  let pitch = euler.x;
  let targetYaw = yaw;
  let targetPitch = pitch;

  const moveSpeed = opts.moveSpeed ?? 3.8;
  const sprintMult = opts.sprintMult ?? 1.58;
  const crouchMult = opts.crouchMult ?? 0.56;
  const accel = opts.accel ?? 13.5;
  const decel = opts.decel ?? 11.5;
  const gravity = opts.gravity ?? 14.0;
  const maxStepUp = opts.maxStepUp ?? 0.45;
  const eyeHeight = opts.eyeHeight ?? 1.62;
  const crouchEyeHeight = opts.crouchEyeHeight ?? 1.08;
  const baseStrideCadence = opts.strideCadence ?? 2.25;
  const getGroundHeight = typeof opts.getGroundHeight === 'function' ? opts.getGroundHeight : null;
  const onFootstep = typeof opts.onFootstep === 'function' ? opts.onFootstep : null;
  const flyMode = opts.flyMode ?? false;
  const lookSensitivity = opts.lookSensitivity ?? 0.0022;
  const keys = new Set();

  // Separate grounded foot position from rendered camera position (zero bob/crouch drift!)
  const footPos = new THREE.Vector3();
  const constraintScratch = new THREE.Vector3();
  let velX = 0, velY = 0, velZ = 0;
  let grounded = true;
  let crouching = false;
  let crouchKeyDownAt = 0;
  let curEyeHeight = eyeHeight;
  let viewpointAnchored = true;
  let anchoredEyeOffset = 0;
  let stridePhase = 0;
  let lastStepIndex = 0;
  let gaitWeight = 0;
  let idleTime = 0;
  let landDip = 0;
  let landDipVel = 0;
  let smoothedBobY = 0;
  let smoothedSwayX = 0;
  let smoothedRoll = 0;
  let smoothedPitchNod = 0;
  let lastHorizSpeed = 0;
  let footstepCount = 0;
  let lastStepFoot = 'left';

  function syncFootFromCamera(preserveViewpoint = true) {
    if (!camera) return;
    euler.setFromQuaternion(camera.quaternion, 'YXZ');
    yaw = targetYaw = euler.y;
    pitch = targetPitch = euler.x;
    footPos.x = camera.position.x;
    footPos.z = camera.position.z;
    const approxFootY = camera.position.y - curEyeHeight;
    const gY = getGroundHeight ? getGroundHeight(footPos.x, footPos.z, approxFootY) : approxFootY;
    if (flyMode) {
      footPos.y = approxFootY;
      anchoredEyeOffset = 0;
      viewpointAnchored = false;
    } else if (preserveViewpoint) {
      footPos.y = gY;
      anchoredEyeOffset = camera.position.y - (gY + curEyeHeight);
      viewpointAnchored = true;
    } else {
      footPos.y = gY;
      anchoredEyeOffset = 0;
      viewpointAnchored = false;
    }
    velX = 0;
    velY = 0;
    velZ = 0;
    grounded = true;
    gaitWeight = 0;
    landDip = 0;
    landDipVel = 0;
    smoothedBobY = 0;
    smoothedSwayX = 0;
    smoothedRoll = 0;
    smoothedPitchNod = 0;
    lastHorizSpeed = 0;
    lastStepIndex = Math.floor((stridePhase + Math.PI * 0.5) / Math.PI);
  }
  syncFootFromCamera(true);

  let isTouchDevice = typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    'ontouchstart' in window ||
    (navigator.maxTouchPoints ?? 0) > 0 ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );

  // Ensure mobile browsers never scroll-bounce or pinch-zoom the live WebGL canvas
  if (canvas) {
    canvas.style.touchAction = 'none';
  }

  let isDragging = false;
  let dragStartX = 0, dragStartY = 0, dragMoved = false;
  let lastDragX = 0, lastDragY = 0;

  // Multi-touch virtual thumbstick (left 46%) + touch-drag look (right 54%)
  let stickPointerId = null;
  let stickOriginX = 0, stickOriginY = 0;
  let stickMoved = false;
  let stickInputX = 0, stickInputY = 0; // analog [-1..1]
  const STICK_MAX_R = 40;

  let lookPointerId = null;
  let lookStartX = 0, lookStartY = 0;
  let lookLastX = 0, lookLastY = 0;
  let lookMoved = false;

  let hintTimer = null;
  let focusPipTimer = null;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // Build minimal DOM
  const root = document.createElement('div');
  root.className = 'al-ui-root' + (isTouchDevice ? ' al-touch-device' : '');

  // 1. Entry floating bar (edge-to-edge live scene; desktop 1-row pill, mobile 2-row glass card!)
  const entryBar = document.createElement('div');
  entryBar.className = 'al-entry-bar';
  entryBar.innerHTML = `
    <div class="al-entry-head">
      <div class="al-entry-title-wrap">
        <div class="al-entry-title">${opts.title ?? 'Afterlight'}</div>
        ${opts.subtitle ? `<div class="al-entry-sub">${opts.subtitle}</div>` : ''}
      </div>
      <div class="al-entry-cta">
        <button type="button" class="al-explore-btn">Explore</button>
        <button type="button" class="al-icon-btn" aria-label="Settings" title="Settings (Esc)">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
        </button>
      </div>
    </div>
    ${viewpoints.length > 0 ? '<div class="al-vp-group"></div>' : ''}
  `;
  root.appendChild(entryBar);

  const vpGroup = entryBar.querySelector('.al-vp-group');
  const vpBtns = [];
  if (vpGroup) {
    viewpoints.forEach((vp, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'al-vp-btn' + (idx === 0 ? ' active' : '');
      b.textContent = vp.label ?? `View ${idx + 1}`;
      b.addEventListener('click', () => setViewpoint(idx));
      vpGroup.appendChild(b);
      vpBtns.push(b);
    });
  }

  // 2. Explore fade-out keybind / touch hint & GI split wipe labels
  const DESKTOP_HINT = 'WASD Move · Shift Sprint · C Crouch · P Camera · G GI Wipe · Esc Settings';
  const TOUCH_HINT = 'Left thumb: Move · Right thumb: Look';
  const hintEl = document.createElement('div');
  hintEl.className = 'al-hint al-hidden';
  hintEl.textContent = isTouchDevice ? TOUCH_HINT : DESKTOP_HINT;
  root.appendChild(hintEl);

  // 2b. Mobile Quick-Pills (top-right, visible ONLY in Explore mode on touch devices)
  const mobilePills = document.createElement('div');
  mobilePills.className = 'al-mobile-pills';
  mobilePills.innerHTML = `
    <button type="button" class="al-mob-pill-btn icon-only" data-action="mob-cam" aria-label="Universal Camera" title="Universal Camera">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
        <circle cx="12" cy="13" r="4"></circle>
      </svg>
    </button>
    <button type="button" class="al-mob-pill-btn" data-action="mob-gi" aria-label="Toggle GI Split" title="Direct vs GI Split">GI</button>
    <button type="button" class="al-mob-pill-btn icon-only" data-action="mob-settings" aria-label="Settings & Viewpoints" title="Settings & Viewpoints">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="3"></circle>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
      </svg>
    </button>
  `;
  root.appendChild(mobilePills);
  const mobGiBtn = mobilePills.querySelector('[data-action="mob-gi"]');

  // 2c. Floating Left-Half Minimal Virtual Thumbstick (touch devices only)
  const vstickEl = document.createElement('div');
  vstickEl.className = 'al-vstick';
  vstickEl.innerHTML = '<div class="al-vstick-knob"></div>';
  root.appendChild(vstickEl);
  const vstickKnob = vstickEl.querySelector('.al-vstick-knob');

  const wipeLabels = document.createElement('div');
  wipeLabels.className = 'al-wipe-labels';
  wipeLabels.innerHTML = '<span>Direct Only</span><span>5-Bounce C++ GI</span>';
  root.appendChild(wipeLabels);

  // 3. Universal Camera [P] overlay: hairline brackets + compact pill
  const camOverlay = document.createElement('div');
  camOverlay.className = 'al-cam-overlay';
  camOverlay.innerHTML = `
    <div class="al-bracket tl"></div>
    <div class="al-bracket tr"></div>
    <div class="al-bracket bl"></div>
    <div class="al-bracket br"></div>
    <div class="al-focus-pip"><span class="al-focus-dist"></span></div>
    <div class="al-cam-pill">
      <div class="al-cam-seg" data-group="focal"></div>
      <div class="al-cam-div"></div>
      <div class="al-cam-seg" data-group="aperture"></div>
      <div class="al-cam-div"></div>
      <span class="al-cam-row-break" aria-hidden="true"></span>
      <button type="button" class="al-shutter-btn" title="Capture HUD-free PNG"></button>
      <div class="al-cam-div"></div>
      <button type="button" class="al-cam-btn active" data-action="af" title="Click scene to focus">AF</button>
      <div class="al-cam-div"></div>
      <div class="al-cam-seg" data-group="ev">
        <button type="button" class="al-cam-btn" data-action="ev-minus">−</button>
        <span class="al-ev-readout">0.0 EV</span>
        <button type="button" class="al-cam-btn" data-action="ev-plus">+</button>
      </div>
      <div class="al-cam-div"></div>
      <button type="button" class="al-cam-btn" data-action="stock" title="Cycle Film Stock">Natural</button>
      <button type="button" class="al-cam-btn" data-action="exit-cam" title="Exit Camera (P)">×</button>
    </div>
  `;
  root.appendChild(camOverlay);

  const focusPip = camOverlay.querySelector('.al-focus-pip');
  const focusDistLabel = camOverlay.querySelector('.al-focus-dist');
  const focalGroup = camOverlay.querySelector('[data-group="focal"]');
  const apertureGroup = camOverlay.querySelector('[data-group="aperture"]');
  const shutterBtn = camOverlay.querySelector('.al-shutter-btn');
  const afBtn = camOverlay.querySelector('[data-action="af"]');
  const evMinusBtn = camOverlay.querySelector('[data-action="ev-minus"]');
  const evPlusBtn = camOverlay.querySelector('[data-action="ev-plus"]');
  const evReadout = camOverlay.querySelector('.al-ev-readout');
  const stockBtn = camOverlay.querySelector('[data-action="stock"]');
  const exitCamBtn = camOverlay.querySelector('[data-action="exit-cam"]');

  const focalBtns = FOCAL_LENGTHS.map((mm) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'al-cam-btn' + (mm === state.focalLengthMm ? ' active' : '');
    b.textContent = `${mm}mm`;
    b.addEventListener('click', () => setFocalLength(mm));
    focalGroup.appendChild(b);
    return { mm, el: b };
  });

  const apertureBtns = APERTURES.map((f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'al-cam-btn' + (f === state.aperture ? ' active' : '');
    b.textContent = `f/${f}`;
    b.addEventListener('click', () => setAperture(f));
    apertureGroup.appendChild(b);
    return { f, el: b };
  });

  // Shutter optical flash layer
  const flashEl = document.createElement('div');
  flashEl.className = 'al-shutter-flash';

  // 4. Settings Drawer [Esc / Gear]
  const drawer = document.createElement('div');
  drawer.className = 'al-drawer';
  drawer.innerHTML = `
    <div class="al-drawer-hdr">
      <div class="al-drawer-title">${opts.title ?? 'Settings'}</div>
      <button type="button" class="al-icon-btn" data-action="close-drawer" aria-label="Close">×</button>
    </div>

    ${viewpoints.length > 0 ? `
    <div class="al-field">
      <div class="al-field-row"><span>Viewpoints</span><span class="al-field-val">${viewpoints.length}</span></div>
      <div class="al-drawer-vps"></div>
    </div>` : ''}

    <div class="al-field">
      <div class="al-field-row"><span>Exposure EV</span><span class="al-field-val" data-val="ev">0.00 EV</span></div>
      <input type="range" class="al-slider" data-input="ev" min="-2" max="2" step="0.05" value="${state.exposureEV}" />
    </div>

    <div class="al-field">
      <div class="al-field-row"><span>Sharpness</span><span class="al-field-val" data-val="sharp">${state.sharpness.toFixed(2)}</span></div>
      <input type="range" class="al-slider" data-input="sharp" min="0" max="1.5" step="0.05" value="${state.sharpness}" />
    </div>

    <div class="al-field">
      <div class="al-field-row"><span>GI Split Wipe</span><span class="al-field-val" data-val="wipe">0%</span></div>
      <input type="range" class="al-slider" data-input="wipe" min="0" max="1" step="0.01" value="${state.splitX}" />
    </div>

    <div>
      <div class="al-toggle-row"><span>Global Illumination (G)</span><button type="button" class="al-switch ${state.giEnabled ? 'on' : ''}" data-toggle="gi"></button></div>
      <div class="al-toggle-row"><span>Light Shafts</span><button type="button" class="al-switch ${state.lightShafts ? 'on' : ''}" data-toggle="shafts"></button></div>
      <div class="al-toggle-row"><span>Reflections</span><button type="button" class="al-switch ${state.reflections ? 'on' : ''}" data-toggle="reflections"></button></div>
      <div class="al-toggle-row"><span>Audio</span><button type="button" class="al-switch ${state.audioEnabled ? 'on' : ''}" data-toggle="audio"></button></div>
    </div>

    <div class="al-drawer-actions">
      <button type="button" class="al-action-btn primary" data-action="save-still">Save Still (PNG)</button>
      <a class="al-action-btn" href="${opts.archiveHref ?? './index.html'}">← Archive</a>
    </div>
  `;
  root.appendChild(drawer);

  if (container) {
    container.appendChild(root);
    container.appendChild(flashEl);
  }

  const evSlider = drawer.querySelector('[data-input="ev"]');
  const evValEl = drawer.querySelector('[data-val="ev"]');
  const sharpSlider = drawer.querySelector('[data-input="sharp"]');
  const sharpValEl = drawer.querySelector('[data-val="sharp"]');
  const wipeSlider = drawer.querySelector('[data-input="wipe"]');
  const wipeValEl = drawer.querySelector('[data-val="wipe"]');
  const giSwitch = drawer.querySelector('[data-toggle="gi"]');
  const shaftsSwitch = drawer.querySelector('[data-toggle="shafts"]');
  const reflSwitch = drawer.querySelector('[data-toggle="reflections"]');
  const audioSwitch = drawer.querySelector('[data-toggle="audio"]');
  const drawerVpWrap = drawer.querySelector('.al-drawer-vps');
  const drawerVpBtns = [];
  if (drawerVpWrap) {
    viewpoints.forEach((vp, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'al-drawer-vp-btn' + (idx === 0 ? ' active' : '');
      b.textContent = vp.label ?? `View ${idx + 1}`;
      b.addEventListener('click', () => {
        setViewpoint(idx);
        if (isTouchDevice && state.mode === 'settings') {
          setMode(state.prevModeBeforeSettings === 'entry' ? 'entry' : 'explore');
        }
      });
      drawerVpWrap.appendChild(b);
      drawerVpBtns.push(b);
    });
  }

  function enableTouchMode() {
    if (isTouchDevice) return;
    isTouchDevice = true;
    root.classList.add('al-touch-device');
    hintEl.textContent = TOUCH_HINT;
    mobilePills.classList.toggle('visible', state.mode === 'explore');
    updateVStickVisibility();
  }

  function resetTouchControls() {
    stickPointerId = null;
    stickMoved = false;
    stickInputX = 0;
    stickInputY = 0;
    lookPointerId = null;
    lookMoved = false;
    vstickEl.classList.remove('active');
    vstickEl.style.left = '';
    vstickEl.style.top = '';
    vstickKnob.style.transform = 'translate(0px, 0px)';
    updateVStickVisibility();
  }

  function updateVStickVisibility() {
    if (!isTouchDevice) return;
    if (stickPointerId !== null) {
      vstickEl.classList.remove('idle');
      vstickEl.classList.add('active');
    } else if (state.mode === 'explore') {
      vstickEl.classList.remove('active');
      vstickEl.classList.add('idle');
      vstickEl.style.left = '';
      vstickEl.style.top = '';
    } else {
      vstickEl.classList.remove('active', 'idle');
    }
  }

  // Safe Pointer Lock helper (never throws unhandled rejection!)
  function safeRequestPointerLock() {
    if (!canvas || opts.disablePointerLock) return;
    try {
      Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
    } catch (_) {
      // Ignore synchronously thrown SecurityError in sandboxed contexts
    }
  }

  function safeExitPointerLock() {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try {
        Promise.resolve(document.exitPointerLock?.()).catch(() => {});
      } catch (_) {}
    }
  }

  function syncPostAndCallbacks() {
    if (post?.setOptions) {
      post.setOptions({
        exposureEV: state.exposureEV,
        sharpness: state.sharpness,
        dofEnabled: state.mode === 'camera',
        focalLengthMm: state.focalLengthMm,
        aperture: state.aperture,
        focusDist: state.focusDist,
        filmStock: state.mode === 'camera' ? state.filmStock : 0,
      });
    }
    if (camera) {
      const wantFov = state.mode === 'camera' ? focalLengthToFov(state.focalLengthMm) : defaultExploreFov;
      if (Math.abs(camera.fov - wantFov) > 1e-3) {
        camera.fov = wantFov;
        camera.updateProjectionMatrix();
      }
    }

    const evStr = `${state.exposureEV >= 0 ? '+' : ''}${state.exposureEV.toFixed(1)} EV`;
    evReadout.textContent = evStr;
    evValEl.textContent = `${state.exposureEV >= 0 ? '+' : ''}${state.exposureEV.toFixed(2)} EV`;
    evSlider.value = String(state.exposureEV);
    sharpValEl.textContent = state.sharpness.toFixed(2);
    sharpSlider.value = String(state.sharpness);
    wipeValEl.textContent = `${Math.round(state.splitX * 100)}%`;
    wipeSlider.value = String(state.splitX);
    wipeLabels.classList.toggle('active', state.splitX > 0.01 && state.splitX < 0.99);
    if (mobGiBtn) mobGiBtn.classList.toggle('active', state.splitX > 0.05);

    giSwitch.classList.toggle('on', state.giEnabled);
    shaftsSwitch.classList.toggle('on', state.lightShafts);
    reflSwitch.classList.toggle('on', state.reflections);
    audioSwitch.classList.toggle('on', state.audioEnabled);

    opts.onChange?.({ ...state });
  }

  function setFocalLength(mm) {
    state.focalLengthMm = mm;
    focalBtns.forEach((b) => b.el.classList.toggle('active', b.mm === mm));
    syncPostAndCallbacks();
  }

  function setAperture(f) {
    state.aperture = f;
    apertureBtns.forEach((b) => b.el.classList.toggle('active', b.f === f));
    syncPostAndCallbacks();
  }

  function setExposureEV(ev) {
    state.exposureEV = Math.max(-2.0, Math.min(2.0, Math.round(ev * 20) / 20));
    syncPostAndCallbacks();
  }

  function setSplitX(val) {
    state.splitX = Math.max(0.0, Math.min(1.0, val));
    opts.onGiWipeChange?.(state.splitX);
    syncPostAndCallbacks();
  }

  function setViewpoint(index) {
    if (index < 0 || index >= viewpoints.length) return;
    state.activeViewpoint = index;
    vpBtns.forEach((b, i) => b.classList.toggle('active', i === index));
    drawerVpBtns.forEach((b, i) => b.classList.toggle('active', i === index));
    const vp = viewpoints[index];
    crouching = false;
    curEyeHeight = eyeHeight;
    if (camera && vp.position) {
      camera.position.set(vp.position[0], vp.position[1], vp.position[2]);
      if (vp.lookAt) {
        camera.lookAt(vp.lookAt[0], vp.lookAt[1], vp.lookAt[2]);
        euler.setFromQuaternion(camera.quaternion, 'YXZ');
        yaw = targetYaw = euler.y;
        pitch = targetPitch = euler.x;
      }
      syncFootFromCamera(true);
    }
    opts.onViewpointChange?.(index, vp);
  }

  function flashHintBriefly() {
    clearTimeout(hintTimer);
    hintEl.classList.remove('al-hidden', 'al-dim');
    hintTimer = setTimeout(() => {
      if (state.mode === 'explore') hintEl.classList.add('al-dim');
    }, 4800);
  }

  function setMode(nextMode, requestLock = false) {
    if (nextMode === 'settings' && state.mode !== 'settings') {
      state.prevModeBeforeSettings = state.mode;
    }
    state.mode = nextMode;

    entryBar.classList.toggle('al-hidden', nextMode !== 'entry');
    camOverlay.classList.toggle('active', nextMode === 'camera');
    drawer.classList.toggle('open', nextMode === 'settings');
    mobilePills.classList.toggle('visible', nextMode === 'explore');

    if (nextMode === 'settings' || nextMode === 'entry') {
      keys.clear();
      velX = 0;
      velZ = 0;
      resetTouchControls();
    } else {
      updateVStickVisibility();
    }

    if (nextMode === 'explore') {
      flashHintBriefly();
      if (requestLock && !isTouchDevice) safeRequestPointerLock();
    } else {
      hintEl.classList.add('al-hidden');
      safeExitPointerLock();
    }

    syncPostAndCallbacks();
    opts.onModeChange?.(nextMode);
  }

  function performClickFocus(clientX, clientY) {
    if (!camera || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    ndc.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;

    const targets = opts.focusTargets ?? (scene ? scene.children : []);
    if (!targets.length) return;

    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(targets, true);
    const valid = hits.find((h) => h.distance > 0.3 && h.object.visible);
    if (valid) {
      state.focusDist = Math.max(0.4, Math.min(80.0, valid.distance));
      syncPostAndCallbacks();

      focusPip.style.left = `${clientX - rect.left}px`;
      focusPip.style.top = `${clientY - rect.top}px`;
      focusDistLabel.textContent = `${state.focusDist.toFixed(1)}m`;
      focusPip.classList.add('show');
      clearTimeout(focusPipTimer);
      focusPipTimer = setTimeout(() => focusPip.classList.remove('show'), 1400);
    }
  }

  function captureStill(filename = null) {
    // Clean HUD-free capture + optical flash
    root.classList.add('al-capture-hide');
    let dataUrl = null;
    try {
      const slug = (opts.title ?? 'afterlight').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const name = filename ?? `${slug}-${Date.now()}.png`;
      if (opts.onCapture) {
        dataUrl = opts.onCapture(name);
      } else if (post?.capturePNG) {
        dataUrl = post.capturePNG(name);
      } else if (opts.renderer && scene && camera) {
        opts.renderer.render(scene, camera);
        dataUrl = opts.renderer.domElement.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } finally {
      root.classList.remove('al-capture-hide');
      flashEl.classList.add('flash');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => flashEl.classList.remove('flash'));
      });
    }
    return dataUrl;
  }

  // Wire UI buttons
  entryBar.querySelector('.al-explore-btn').addEventListener('click', () => {
    setMode('explore', true);
  });
  entryBar.querySelector('.al-icon-btn').addEventListener('click', () => {
    setMode('settings');
  });
  drawer.querySelector('[data-action="close-drawer"]').addEventListener('click', () => {
    setMode(state.prevModeBeforeSettings === 'entry' ? 'entry' : 'explore');
  });
  drawer.querySelector('[data-action="save-still"]').addEventListener('click', () => {
    captureStill();
  });

  evSlider.addEventListener('input', () => setExposureEV(parseFloat(evSlider.value)));
  sharpSlider.addEventListener('input', () => {
    state.sharpness = parseFloat(sharpSlider.value);
    syncPostAndCallbacks();
  });
  wipeSlider.addEventListener('input', () => setSplitX(parseFloat(wipeSlider.value)));

  giSwitch.addEventListener('click', () => {
    state.giEnabled = !state.giEnabled;
    opts.onGiToggle?.(state.giEnabled);
    syncPostAndCallbacks();
  });
  shaftsSwitch.addEventListener('click', () => {
    state.lightShafts = !state.lightShafts;
    opts.onLightShaftsToggle?.(state.lightShafts);
    syncPostAndCallbacks();
  });
  reflSwitch.addEventListener('click', () => {
    state.reflections = !state.reflections;
    opts.onReflectionsToggle?.(state.reflections);
    syncPostAndCallbacks();
  });
  audioSwitch.addEventListener('click', () => {
    state.audioEnabled = !state.audioEnabled;
    opts.onAudioToggle?.(state.audioEnabled);
    syncPostAndCallbacks();
  });

  shutterBtn.addEventListener('click', () => captureStill());
  afBtn.addEventListener('click', () => {
    state.autoFocus = !state.autoFocus;
    afBtn.classList.toggle('active', state.autoFocus);
  });
  evMinusBtn.addEventListener('click', () => setExposureEV(state.exposureEV - 0.25));
  evPlusBtn.addEventListener('click', () => setExposureEV(state.exposureEV + 0.25));
  stockBtn.addEventListener('click', () => {
    state.filmStock = (state.filmStock + 1) % FILM_STOCKS.length;
    stockBtn.textContent = FILM_STOCKS[state.filmStock].label;
    syncPostAndCallbacks();
  });
  exitCamBtn.addEventListener('click', () => setMode('explore'));
  mobilePills.querySelector('[data-action="mob-cam"]').addEventListener('click', () => {
    setMode(state.mode === 'camera' ? 'explore' : 'camera');
  });
  mobGiBtn.addEventListener('click', () => {
    setSplitX(state.splitX > 0.05 ? 0.0 : 0.5);
  });
  mobilePills.querySelector('[data-action="mob-settings"]').addEventListener('click', () => {
    setMode('settings');
  });

  // Canvas pointer-lock, desktop click-drag look, AND multi-touch mobile controls
  const onPointerDown = (e) => {
    if (e.pointerType === 'touch') {
      enableTouchMode();
      if (state.mode === 'settings') return;

      const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
      const inLeftZone = e.clientX < vw * 0.46;

      if ((state.mode === 'explore' || state.mode === 'camera') && inLeftZone && stickPointerId === null) {
        stickPointerId = e.pointerId;
        stickOriginX = e.clientX;
        stickOriginY = e.clientY;
        stickMoved = false;
        stickInputX = 0;
        stickInputY = 0;
        const clampedX = Math.max(52, Math.min(vw - 52, stickOriginX));
        const clampedY = Math.max(52, Math.min(vh - 52, stickOriginY));
        vstickEl.style.left = `${clampedX}px`;
        vstickEl.style.top = `${clampedY}px`;
        vstickKnob.style.transform = 'translate(0px, 0px)';
        updateVStickVisibility();
        try { canvas?.setPointerCapture?.(e.pointerId); } catch (_) {}
      } else if (lookPointerId === null) {
        lookPointerId = e.pointerId;
        lookStartX = lookLastX = e.clientX;
        lookStartY = lookLastY = e.clientY;
        lookMoved = false;
        try { canvas?.setPointerCapture?.(e.pointerId); } catch (_) {}
      }
      return;
    }

    if (e.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = lastDragX = e.clientX;
    dragStartY = lastDragY = e.clientY;
  };

  const onPointerMove = (e) => {
    if (e.pointerType === 'touch') {
      if (e.pointerId === stickPointerId) {
        const rawDx = e.clientX - stickOriginX;
        const rawDy = e.clientY - stickOriginY;
        const dist = Math.hypot(rawDx, rawDy);
        if (dist > 5) stickMoved = true;
        const clamped = Math.min(dist, STICK_MAX_R);
        const s = dist > 1e-4 ? clamped / dist : 0;
        const kx = rawDx * s;
        const ky = rawDy * s;
        vstickKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;

        const norm = clamped / STICK_MAX_R;
        const eff = norm > 0.08 ? (norm - 0.08) / 0.92 : 0;
        stickInputX = dist > 1e-4 ? (rawDx / dist) * eff : 0;
        stickInputY = dist > 1e-4 ? (-rawDy / dist) * eff : 0;
        return;
      }
      if (e.pointerId === lookPointerId && state.mode !== 'settings') {
        const dx = e.clientX - lookLastX;
        const dy = e.clientY - lookLastY;
        lookLastX = e.clientX;
        lookLastY = e.clientY;
        if (Math.hypot(e.clientX - lookStartX, e.clientY - lookStartY) > 6) {
          lookMoved = true;
        }
        targetYaw -= dx * lookSensitivity * 1.65;
        targetPitch = Math.max(-1.42, Math.min(1.42, targetPitch - dy * lookSensitivity * 1.65));
        return;
      }
      return;
    }

    const locked = typeof document !== 'undefined' && document.pointerLockElement === canvas;
    if (locked && (state.mode === 'explore' || state.mode === 'camera')) {
      targetYaw -= e.movementX * lookSensitivity;
      targetPitch = Math.max(-1.42, Math.min(1.42, targetPitch - e.movementY * lookSensitivity));
      return;
    }
    if (isDragging && state.mode !== 'settings') {
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 4) {
        dragMoved = true;
      }
      targetYaw -= dx * lookSensitivity * 1.15;
      targetPitch = Math.max(-1.42, Math.min(1.42, targetPitch - dy * lookSensitivity * 1.15));
    }
  };

  const onPointerUp = (e) => {
    if (e.pointerType === 'touch') {
      if (e.pointerId === stickPointerId) {
        const wasTap = !stickMoved;
        stickPointerId = null;
        stickMoved = false;
        stickInputX = 0;
        stickInputY = 0;
        vstickKnob.style.transform = 'translate(0px, 0px)';
        updateVStickVisibility();
        if (wasTap && state.mode === 'camera' && state.autoFocus) {
          performClickFocus(e.clientX, e.clientY);
        }
        return;
      }
      if (e.pointerId === lookPointerId) {
        const wasTap = !lookMoved;
        lookPointerId = null;
        lookMoved = false;
        if (wasTap && state.mode === 'camera' && state.autoFocus) {
          performClickFocus(e.clientX, e.clientY);
        }
        return;
      }
      return;
    }

    if (!isDragging) return;
    isDragging = false;
    if (!dragMoved && state.mode === 'camera' && state.autoFocus) {
      performClickFocus(e.clientX, e.clientY);
    }
  };

  const onKeyDown = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const code = e.code;
    keys.add(code);

    if (code === 'KeyC' && !flyMode && !e.repeat && (state.mode === 'explore' || state.mode === 'camera')) {
      crouching = !crouching;
      crouchKeyDownAt = performance.now();
      viewpointAnchored = false;
    } else if (code === 'KeyP') {
      e.preventDefault();
      setMode(state.mode === 'camera' ? 'explore' : 'camera');
    } else if (code === 'KeyG') {
      e.preventDefault();
      setSplitX(state.splitX > 0.05 ? 0.0 : 0.5);
    } else if (code === 'Escape') {
      if (state.mode === 'settings') {
        setMode(state.prevModeBeforeSettings === 'entry' ? 'entry' : 'explore');
      } else {
        setMode('settings');
      }
    } else if (code.startsWith('Digit') && viewpoints.length > 0) {
      const idx = parseInt(code.slice(5), 10) - 1;
      if (idx >= 0 && idx < viewpoints.length) setViewpoint(idx);
    }
  };

  const onKeyUp = (e) => {
    const code = e.code;
    keys.delete(code);
    // Hybrid crouch: quick tap toggles crouch; holding KeyC (>= 320ms) and releasing stands back up
    if (code === 'KeyC' && !flyMode && crouching && crouchKeyDownAt > 0) {
      if (performance.now() - crouchKeyDownAt >= 320) {
        crouching = false;
      }
      crouchKeyDownAt = 0;
    }
  };

  const onWindowBlur = () => {
    keys.clear();
    resetTouchControls();
  };

  const onWindowResize = () => {
    // Handle Fold / Unfold transitions (e.g. 344x882 cover screen <-> inner display) cleanly
    if (stickPointerId !== null) {
      resetTouchControls();
    } else {
      updateVStickVisibility();
    }
  };

  if (canvas) {
    canvas.addEventListener('pointerdown', onPointerDown);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onWindowResize);
  }

  // Apply initial state
  setMode(state.mode, false);

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const moveDelta = new THREE.Vector3();

  function fireFootstep(land = false, intensity = 0.92, footOverride = null) {
    footstepCount++;
    const foot = footOverride ?? (lastStepFoot === 'left' ? 'right' : 'left');
    lastStepFoot = foot;
    if (onFootstep) {
      const isSprintingNow = !crouching && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
      onFootstep(footPos, {
        foot,
        speed: lastHorizSpeed,
        sprint: isSprintingNow,
        crouch: crouching,
        land,
        intensity,
      });
    }
  }

  function update(dt = 0.016) {
    if (!camera) return;
    const clampedDt = Math.min(0.1, Math.max(0.0001, dt));
    idleTime += clampedDt;

    // Smooth look interpolation
    const lookDamp = 1 - Math.exp(-clampedDt * 18.0);
    yaw += (targetYaw - yaw) * lookDamp;
    pitch += (targetPitch - pitch) * lookDamp;

    if (state.mode === 'settings' || state.mode === 'entry') {
      const relax = 1 - Math.exp(-clampedDt * 12.0);
      smoothedRoll *= (1 - relax);
      smoothedPitchNod *= (1 - relax);
      euler.set(pitch + smoothedPitchNod, yaw, smoothedRoll, 'YXZ');
      camera.quaternion.setFromEuler(euler);
      return;
    }

    // Horizontal forward/right strictly from yaw (unaffected by pitch or head-roll!)
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    forward.set(-sinY, 0, -cosY);
    right.set(cosY, 0, -sinY);

    // WASD / Arrow movement + Analog Left Virtual Thumbstick
    let fIn = stickInputY, rIn = stickInputX, uIn = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) fIn += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) fIn -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) rIn += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) rIn -= 1;

    if (flyMode) {
      if (keys.has('KeyE') || keys.has('Space')) uIn += 1;
      if (keys.has('KeyQ') || keys.has('KeyC')) uIn -= 1;
      euler.set(pitch, yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);

      if (Math.abs(fIn) > 1e-4 || Math.abs(rIn) > 1e-4 || uIn !== 0) {
        camera.getWorldDirection(forward);
        right.crossVectors(forward, up).normalize();
        moveDelta.set(0, 0, 0);
        moveDelta.addScaledVector(forward, fIn);
        moveDelta.addScaledVector(right, rIn);
        moveDelta.y += uIn;
        const rawLen = moveDelta.length();
        if (rawLen > 1e-6) moveDelta.multiplyScalar(Math.min(1.0, rawLen) / rawLen);
        const spd = moveSpeed * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? sprintMult : 1.0);
        camera.position.addScaledVector(moveDelta, spd * clampedDt);
        if (opts.bounds) {
          const b = opts.bounds;
          if (b.minX !== undefined) camera.position.x = Math.max(b.minX, Math.min(b.maxX, camera.position.x));
          if (b.minY !== undefined) camera.position.y = Math.max(b.minY, Math.min(b.maxY, camera.position.y));
          if (b.minZ !== undefined) camera.position.z = Math.max(b.minZ, Math.min(b.maxZ, camera.position.z));
        }
        opts.constrainPosition?.(camera.position);
      }
      return;
    }

    // 1. Grounded Horizontal Velocity with Heavy Acceleration & Foot-Plant Deceleration
    const inMag = Math.hypot(fIn, rIn);
    const isSprinting = !crouching && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && inMag > 0.1;
    let wishVelX = 0;
    let wishVelZ = 0;
    if (inMag > 1e-4) {
      const clampedMag = Math.min(1.0, inMag);
      const invMag = 1.0 / inMag;
      const wishDirX = (forward.x * fIn + right.x * rIn) * invMag;
      const wishDirZ = (forward.z * fIn + right.z * rIn) * invMag;
      const speedMult = crouching ? crouchMult : (isSprinting ? sprintMult : 1.0);
      const targetSpd = moveSpeed * speedMult * clampedMag;
      wishVelX = wishDirX * targetSpd;
      wishVelZ = wishDirZ * targetSpd;
    }

    const velRate = inMag > 1e-4 ? accel : decel;
    const velAlpha = 1 - Math.exp(-clampedDt * velRate);
    velX += (wishVelX - velX) * velAlpha;
    velZ += (wishVelZ - velZ) * velAlpha;
    if (inMag <= 1e-4) {
      // Crisp physical foot-plant static friction eliminates any residual icy tail
      const curSpd = Math.hypot(velX, velZ);
      const drop = 2.8 * clampedDt;
      if (curSpd <= drop || curSpd < 0.02) {
        velX = 0;
        velZ = 0;
      } else {
        const keep = (curSpd - drop) / curSpd;
        velX *= keep;
        velZ *= keep;
      }
    }

    // 2. Integrate footPos horizontally + enforce bounds & collision constraints
    const prevFootX = footPos.x;
    const prevFootZ = footPos.z;
    footPos.x += velX * clampedDt;
    footPos.z += velZ * clampedDt;

    if (opts.bounds) {
      const b = opts.bounds;
      if (b.minX !== undefined) footPos.x = Math.max(b.minX, Math.min(b.maxX, footPos.x));
      if (b.minZ !== undefined) footPos.z = Math.max(b.minZ, Math.min(b.maxZ, footPos.z));
    }

    if (opts.constrainPosition) {
      constraintScratch.set(footPos.x, footPos.y + curEyeHeight, footPos.z);
      opts.constrainPosition(constraintScratch);
      footPos.x = constraintScratch.x;
      footPos.z = constraintScratch.z;
    }

    // 3. Real Ground Elevation, Step-Climbing (<= maxStepUp) & Gravity (-14 m/s^2)
    let groundY = getGroundHeight ? getGroundHeight(footPos.x, footPos.z, footPos.y) : footPos.y;
    let deltaY = groundY - footPos.y;

    // Prevent teleporting up steep vertical walls higher than maxStepUp
    if (deltaY > maxStepUp) {
      footPos.x = prevFootX;
      footPos.z = prevFootZ;
      velX = 0;
      velZ = 0;
      groundY = getGroundHeight ? getGroundHeight(footPos.x, footPos.z, footPos.y) : footPos.y;
      deltaY = groundY - footPos.y;
    }

    // Realized horizontal speed after collision sliding
    const actualDx = footPos.x - prevFootX;
    const actualDz = footPos.z - prevFootZ;
    const actualHorizSpeed = Math.hypot(actualDx, actualDz) / clampedDt;
    lastHorizSpeed = actualHorizSpeed;
    if (Math.hypot(velX, velZ) > 0.05 && actualHorizSpeed < Math.hypot(velX, velZ) * 0.85) {
      velX = actualDx / clampedDt;
      velZ = actualDz / clampedDt;
    }

    // Release editorial viewpoint height anchor the moment player starts walking
    if (actualHorizSpeed > 0.05) {
      viewpointAnchored = false;
    }
    if (!viewpointAnchored && Math.abs(anchoredEyeOffset) > 1e-4) {
      anchoredEyeOffset *= Math.exp(-clampedDt * 5.2);
      if (Math.abs(anchoredEyeOffset) < 0.001) anchoredEyeOffset = 0;
    }

    // Smooth crouch eye height transition (1.62m <-> 1.08m)
    const targetEyeH = crouching ? crouchEyeHeight : eyeHeight;
    curEyeHeight += (targetEyeH - curEyeHeight) * (1 - Math.exp(-clampedDt * 11.0));

    // Vertical step-climbing & gravity physics
    if (deltaY > 0.002 && deltaY <= maxStepUp) {
      // Smooth spring-damped riser climb with subtle upward knee push
      const climbAlpha = 1 - Math.exp(-clampedDt * 15.0);
      footPos.y += deltaY * climbAlpha;
      if (Math.abs(groundY - footPos.y) < 0.0015) footPos.y = groundY;
      if (deltaY > 0.055 && grounded) {
        landDipVel += Math.min(0.42, deltaY * 1.25);
      }
      velY = 0;
      grounded = true;
    } else if (deltaY < -0.03) {
      // Stepping off a stair or ledge: real gravity down to groundY
      grounded = false;
      velY -= gravity * clampedDt;
      footPos.y += velY * clampedDt;
      if (footPos.y <= groundY) {
        const impactSpeed = Math.abs(velY);
        footPos.y = groundY;
        velY = 0;
        grounded = true;
        if (impactSpeed > 0.55) {
          landDipVel -= Math.min(1.65, impactSpeed * 0.44);
          fireFootstep(true, Math.min(1.35, 0.58 + impactSpeed * 0.22));
        }
      }
    } else {
      footPos.y += deltaY * (1 - Math.exp(-clampedDt * 18.0));
      velY = 0;
      grounded = true;
    }

    // Tactile landing knee-dip damped spring
    const springK = 115.0;
    const springD = 19.5;
    landDipVel += (-springK * landDip - springD * landDipVel) * clampedDt;
    landDip = Math.max(-0.24, Math.min(0.06, landDip + landDipVel * clampedDt));

    // 4. True Figure-8 Human Stride Gait, Heel-Strike Footsteps & Subtle Idle Breathing
    const speedRatio = Math.min(1.0, actualHorizSpeed / Math.max(0.5, moveSpeed * 0.58));
    const targetGaitWeight = (grounded && actualHorizSpeed > 0.08) ? speedRatio : 0.0;
    gaitWeight += (targetGaitWeight - gaitWeight) * (1 - Math.exp(-clampedDt * 10.5));

    if (grounded && actualHorizSpeed > 0.06) {
      const cadence = baseStrideCadence * Math.pow(3.2 / Math.max(1.2, actualHorizSpeed), 0.24);
      stridePhase += actualHorizSpeed * clampedDt * cadence;
      const stepIndex = Math.floor((stridePhase + Math.PI * 0.5) / Math.PI);
      if (stepIndex > lastStepIndex) {
        lastStepIndex = stepIndex;
        const foot = (stepIndex % 2 === 1) ? 'right' : 'left';
        const stepIntensity = crouching ? 0.52 : (isSprinting ? 1.18 : 0.92);
        fireFootstep(false, stepIntensity, foot);
      }
    }

    // Attenuate head-bob cleanly to 25% while framing in Universal Camera [P] mode
    const camAtten = state.mode === 'camera' ? 0.25 : 1.0;
    const bobAmpY = (crouching ? 0.022 : (isSprinting ? 0.056 : 0.038)) * camAtten;
    const swayAmpX = (crouching ? 0.009 : (isSprinting ? 0.020 : 0.015)) * camAtten;
    const rollAmp = (crouching ? 0.0045 : (isSprinting ? 0.0115 : 0.0085)) * camAtten;
    const pitchNodAmp = (crouching ? 0.0022 : (isSprinting ? 0.0055 : 0.004)) * camAtten;

    const sinAbs = Math.abs(Math.sin(stridePhase));
    const cosP = Math.cos(stridePhase);
    // Asymmetric heel-strike dip + push-off lift
    const rawBobY = (0.28 - Math.pow(sinAbs, 0.72)) * bobAmpY * gaitWeight;
    const rawSwayX = cosP * swayAmpX * gaitWeight;
    const rawRoll = cosP * rollAmp * gaitWeight;
    const rawPitchNod = -sinAbs * pitchNodAmp * gaitWeight;

    const gaitSmooth = 1 - Math.exp(-clampedDt * 24.0);
    smoothedBobY += (rawBobY - smoothedBobY) * gaitSmooth;
    smoothedSwayX += (rawSwayX - smoothedSwayX) * gaitSmooth;
    smoothedRoll += (rawRoll - smoothedRoll) * gaitSmooth;
    smoothedPitchNod += (rawPitchNod - smoothedPitchNod) * gaitSmooth;

    // Subtle organic idle breathing when standing still
    const idleScale = (1.0 - gaitWeight * 0.72) * camAtten;
    const breathY = Math.sin(idleTime * 1.45) * 0.0045 * idleScale;
    const breathPitch = Math.sin(idleTime * 1.45 - 0.35) * 0.0012 * idleScale;

    // Compose rendered camera transform from independent footPos (zero cumulative height drift!)
    camera.position.set(
      footPos.x + right.x * smoothedSwayX,
      footPos.y + curEyeHeight + anchoredEyeOffset + landDip + smoothedBobY + breathY,
      footPos.z + right.z * smoothedSwayX
    );
    euler.set(pitch + smoothedPitchNod + breathPitch, yaw, smoothedRoll, 'YXZ');
    camera.quaternion.setFromEuler(euler);
  }

  function dispose() {
    clearTimeout(hintTimer);
    clearTimeout(focusPipTimer);
    if (canvas) canvas.removeEventListener('pointerdown', onPointerDown);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onWindowResize);
    }
    root.remove();
    flashEl.remove();
  }

  return {
    state,
    root,
    update,
    setMode,
    getMode: () => state.mode,
    setViewpoint,
    setFocalLength,
    setAperture,
    setExposureEV,
    setSplitX,
    captureStill,
    syncFootFromCamera,
    getLocomotionState: () => ({
      footPos: { x: footPos.x, y: footPos.y, z: footPos.z },
      speed: lastHorizSpeed,
      grounded,
      crouching,
      curEyeHeight,
      stridePhase,
      bobY: smoothedBobY,
      roll: smoothedRoll,
      landDip,
      footstepCount,
    }),
    dispose,
  };
}
