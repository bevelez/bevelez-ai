// universal-camera.js — Radical Minimalist Afterlight Viewport HUD & 35mm Universal Camera
// Designed for Next-Gen Afterlight WebGL2 architectural scenes (Three.js r170):
//   - 0% center-screen UI during live 3D viewing (95-100% pure unobstructed canvas!)
//   - Quiet top-left translucent "← Archive" pill
//   - Refined bottom-left serif title + Explore pill + tiny viewpoint chips + subtle inline key hints
//   - ONE sleek collapsible bottom-right frosted-glass Settings / Camera / Quality (Balanced 60 FPS | Ultra) /
//       Presets / Sound (M) / Clean Canvas (H) drawer
//   - Universal Camera [P]: Hairline corner brackets + compact translucent bottom lens pill
//   - Safe Promise-wrapped requestPointerLock + desktop click-drag + mobile virtual thumbstick

import * as THREE from 'three';
import { getSavedQualityTier, getRecommendedPixelRatio } from './minimal-hud.js';

const QUALITY_STORAGE_KEY = 'bevelez_quality_tier';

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

/* 0. Quiet Top-Left Archive Back Pill */
.al-back-pill {
  position: fixed;
  top: max(16px, env(safe-area-inset-top));
  left: max(16px, env(safe-area-inset-left));
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 13px;
  border-radius: 999px;
  background: rgba(8, 10, 14, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: rgba(244, 241, 234, 0.86);
  text-decoration: none;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  transition: opacity 0.25s ease, background 0.2s ease, border-color 0.2s ease, transform 0.25s ease;
  z-index: 42;
}
.al-back-pill:hover {
  background: rgba(14, 17, 24, 0.72);
  border-color: rgba(244, 214, 152, 0.45);
  color: #ffffff;
}
.al-back-pill.al-hidden {
  opacity: 0;
  pointer-events: none;
  transform: translateY(-6px);
}

/* 1. Radical Minimalist Bottom-Left Editorial Block (0% Center-Screen UI, NO heavy dark box!) */
.al-entry-bar {
  position: fixed;
  left: max(20px, env(safe-area-inset-left));
  bottom: max(20px, env(safe-area-inset-bottom));
  max-width: min(680px, calc(100vw - 130px));
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 7px;
  padding: 0;
  background: transparent;
  border: none;
  box-shadow: none;
  pointer-events: none;
  transition: opacity 0.3s ease, transform 0.3s ease;
  text-shadow: 0 2px 18px rgba(0, 0, 0, 0.78);
}
.al-entry-bar.al-hidden {
  opacity: 0;
  transform: translateY(10px);
  pointer-events: none;
}
.al-entry-bar.al-hidden * {
  pointer-events: none !important;
}
.al-entry-head {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}
.al-entry-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.al-entry-sub {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 9.5px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(244, 224, 182, 0.78);
  order: -1;
}
.al-entry-title {
  font-family: 'Cormorant Garamond', Georgia, 'Times New Roman', serif;
  font-size: clamp(24px, 3.1vw, 34px);
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1.02;
  color: #faf7f0;
}
.al-entry-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 2px;
  pointer-events: auto;
}
.al-entry-cta {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}
.al-explore-btn {
  appearance: none;
  border: 1px solid rgba(255, 250, 240, 0.85);
  border-radius: 999px;
  padding: 6px 15px;
  font-family: 'Inter', 'Space Grotesk', -apple-system, sans-serif;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  background: rgba(250, 246, 236, 0.94);
  color: #101216;
  cursor: pointer;
  transition: transform 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.34);
  white-space: nowrap;
}
.al-explore-btn:hover { background: #ffffff; transform: translateY(-1px); }

.al-vp-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px 4px;
  border-radius: 14px;
  background: rgba(8, 10, 14, 0.38);
  border: 1px solid rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.al-vp-btn {
  background: transparent;
  border: none;
  color: rgba(244, 240, 232, 0.72);
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.04em;
  padding: 4px 8px;
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.18s, color 0.18s;
  white-space: nowrap;
}
.al-vp-btn:hover { color: #fff; background: rgba(255, 255, 255, 0.10); }
.al-vp-btn.active { color: #11100d; background: rgba(248, 240, 224, 0.92); font-weight: 600; }

.al-entry-hints {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 9.5px;
  letter-spacing: 0.08em;
  color: rgba(240, 236, 228, 0.62);
  text-shadow: 0 1px 10px rgba(0, 0, 0, 0.85);
}
.al-entry-credit {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 9px;
  letter-spacing: 0.05em;
  color: rgba(240, 236, 228, 0.48);
  text-decoration: none;
  pointer-events: auto;
  transition: color 0.18s ease;
}
.al-entry-credit:hover { color: rgba(248, 236, 206, 0.88); }

.al-icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  border: 1px solid rgba(255, 244, 224, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: rgba(246, 242, 234, 0.86);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s, color 0.2s;
  flex-shrink: 0;
}
.al-icon-btn:hover {
  background: rgba(255, 255, 255, 0.15);
  border-color: rgba(244, 214, 152, 0.45);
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

/* 4. Single Bottom-Right Frosted-Glass Corner Stack (Circular FABs + Collapsible Drawer) */
.al-br-stack {
  position: fixed;
  right: max(18px, env(safe-area-inset-right));
  bottom: max(18px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  pointer-events: none;
  z-index: 48;
}
.al-fab-row {
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
}
.al-fab {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(10, 12, 17, 0.52);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  color: rgba(248, 245, 238, 0.90);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.18s ease, opacity 0.25s ease, color 0.2s ease;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42);
}
.al-fab:hover,
.al-fab[aria-expanded="true"] {
  background: rgba(18, 22, 30, 0.84);
  border-color: rgba(244, 214, 152, 0.52);
  color: #ffffff;
}
.al-fab.is-active {
  border-color: rgba(244, 214, 152, 0.64);
  color: #f6d58b;
}

.al-drawer {
  width: min(278px, calc(100vw - 28px));
  max-height: min(76vh, 560px);
  border-radius: 16px;
  background: rgba(10, 12, 17, 0.80);
  backdrop-filter: blur(24px) saturate(1.25);
  -webkit-backdrop-filter: blur(24px) saturate(1.25);
  border: 1px solid rgba(255, 246, 230, 0.14);
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.58);
  padding: 15px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  pointer-events: none;
  transform-origin: bottom right;
  transform: translateY(10px) scale(0.97);
  opacity: 0;
  visibility: hidden;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.20s ease, visibility 0.20s ease;
  overflow-y: auto;
  scrollbar-width: thin;
}
.al-drawer.open {
  transform: translateY(0) scale(1);
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}
.al-drawer-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(255, 244, 224, 0.1);
}
.al-drawer-title {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 19px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #faf6ed;
}
.al-sec-label {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 9.5px;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: rgba(236, 228, 212, 0.56);
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 5px;
}
.al-seg {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.al-seg-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: rgba(242, 239, 232, 0.74);
  padding: 6px 6px;
  border-radius: 7px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
  text-align: center;
  white-space: nowrap;
}
.al-seg-btn:hover { color: #ffffff; background: rgba(255, 255, 255, 0.07); }
.al-seg-btn.is-selected {
  background: rgba(248, 242, 230, 0.16);
  border-color: rgba(244, 214, 152, 0.45);
  color: #ffffff;
}
.al-drawer-row-btn {
  width: 100%;
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.10);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(244, 240, 232, 0.86);
  border-radius: 9px;
  padding: 7px 10px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10.5px;
  letter-spacing: 0.05em;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}
.al-drawer-row-btn:hover {
  background: rgba(255, 255, 255, 0.11);
  color: #ffffff;
}
.al-drawer-row-btn.is-active {
  background: rgba(244, 214, 152, 0.18);
  border-color: rgba(244, 214, 152, 0.52);
  color: #fff6df;
}
.al-drawer-quick-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.al-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.al-field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  color: rgba(246, 240, 228, 0.84);
}
.al-field-val {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10.5px;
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
  padding: 4px 0;
  font-size: 11.5px;
  color: rgba(246, 240, 228, 0.86);
}
.al-switch {
  width: 34px;
  height: 19px;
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
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: rgba(246, 240, 228, 0.72);
  transition: transform 0.18s, background 0.18s;
}
.al-switch.on {
  background: rgba(242, 206, 128, 0.34);
  border-color: rgba(242, 206, 128, 0.65);
}
.al-switch.on::after {
  transform: translateX(15px);
  background: #f8e3b0;
}
.al-drawer-actions {
  padding-top: 10px;
  border-top: 1px solid rgba(255, 244, 224, 0.1);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.al-action-btn {
  width: 100%;
  padding: 8px 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 244, 224, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: #faf4e8;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  text-align: center;
  text-decoration: none;
  display: block;
  transition: background 0.18s, border-color 0.18s;
}
.al-action-btn:hover {
  background: rgba(255, 255, 255, 0.13);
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
  gap: 5px;
}
.al-drawer-vp-btn {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 244, 224, 0.14);
  color: rgba(245, 240, 230, 0.78);
  font-size: 10.5px;
  font-weight: 500;
  padding: 4px 9px;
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
.al-drawer-credit {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 9px;
  color: rgba(240, 236, 228, 0.50);
  text-decoration: none;
  text-align: center;
  margin-top: 2px;
}
.al-drawer-credit:hover { color: rgba(248, 238, 212, 0.90); }

/* Clean Canvas [H] mode — 100% pure canvas with whisper restore FAB */
body.al-clean-canvas .al-back-pill,
body.al-clean-canvas .al-entry-bar,
body.al-clean-canvas .al-hint,
body.al-clean-canvas .al-drawer {
  opacity: 0 !important;
  pointer-events: none !important;
}
body.al-clean-canvas .al-fab {
  opacity: 0.22;
}
body.al-clean-canvas .al-fab:hover {
  opacity: 0.96;
}
.al-ui-root.al-cam-active .al-fab-row,
.al-ui-root.al-cam-active .al-back-pill {
  opacity: 0;
  pointer-events: none;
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
    left: max(14px, env(safe-area-inset-left));
    bottom: max(14px, env(safe-area-inset-bottom));
    max-width: calc(100vw - 114px);
    gap: 5px;
  }
  .al-entry-title {
    font-size: clamp(20px, 5.2vw, 26px);
  }
  .al-entry-sub {
    font-size: 8.5px;
    letter-spacing: 0.12em;
  }
  .al-entry-hints {
    display: none;
  }
  .al-explore-btn {
    padding: 6px 13px;
    font-size: 11px;
  }
  .al-vp-group {
    max-width: 100%;
    overflow-x: auto;
    flex-wrap: nowrap;
    scrollbar-width: none;
  }
  .al-vp-group::-webkit-scrollbar { display: none; }
  .al-br-stack {
    right: max(12px, env(safe-area-inset-right));
    bottom: max(12px, env(safe-area-inset-bottom));
  }
  .al-hint {
    left: 14px;
    bottom: max(14px, env(safe-area-inset-bottom));
    font-size: 10px;
    max-width: calc(100vw - 110px);
  }
  .al-wipe-labels {
    top: max(56px, calc(env(safe-area-inset-top) + 44px));
    padding: 0 16px;
    font-size: 9px;
  }
  .al-drawer {
    width: min(290px, calc(100vw - 24px));
    max-height: 70vh;
    padding: 14px;
    gap: 10px;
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
    left: 10px;
    bottom: max(12px, env(safe-area-inset-bottom));
    max-width: calc(100vw - 102px);
    gap: 4px;
  }
  .al-entry-title {
    font-size: clamp(17px, 5vw, 22px);
  }
  .al-entry-sub {
    font-size: 8px;
    letter-spacing: 0.09em;
  }
  .al-explore-btn {
    padding: 5px 12px;
    font-size: 10.5px;
  }
  .al-vp-btn {
    font-size: 9.5px;
    padding: 3px 6px;
  }
  .al-fab {
    width: 34px;
    height: 34px;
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
    left: 8px;
    max-width: calc(100vw - 94px);
    gap: 4px;
  }
  .al-explore-btn {
    padding: 5px 10px;
    font-size: 10px;
  }
  .al-vp-btn {
    font-size: 9px;
    padding: 3px 5px;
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
    sharpness: opts.sharpness ?? post?.params?.sharpness ?? 0.72,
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
    quality: (opts.quality === 'ultra' || opts.quality === 'balanced') ? opts.quality : getSavedQualityTier(),
    cleanCanvas: false,
    autoTourActive: false,
    wireframeActive: false,
    activePreset: opts.activePreset ?? (Array.isArray(opts.presets) && opts.presets[0] ? opts.presets[0].id : null),
  };
  const presets = Array.isArray(opts.presets) ? opts.presets : [];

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

  // Build Radical Minimalist Afterlight DOM (0% center-screen UI!)
  const root = document.createElement('div');
  root.className = 'al-ui-root' + (isTouchDevice ? ' al-touch-device' : '');

  // 0. Quiet Top-Left Archive Back Pill
  const backPill = document.createElement('a');
  backPill.className = 'al-back-pill';
  backPill.href = opts.archiveHref ?? './index.html';
  backPill.innerHTML = `<span aria-hidden="true">&larr;</span><span>${opts.archiveLabel ?? 'Archive'}</span>`;
  root.appendChild(backPill);

  // 1. Refined Bottom-Left Serif Title + Explore Pill + Tiny Viewpoint Selector + Inline Key Hints
  const vpKeyHint = viewpoints.length > 0 ? `1–${viewpoints.length} Views · ` : '';
  const defaultInlineHints = opts.hints ?? `${vpKeyHint}P Camera · M Sound · H Clean Canvas`;
  const entryBar = document.createElement('div');
  entryBar.className = 'al-entry-bar';
  entryBar.innerHTML = `
    <div class="al-entry-head">
      <div class="al-entry-title-wrap">
        ${opts.subtitle ? `<div class="al-entry-sub">${opts.subtitle}</div>` : ''}
        <div class="al-entry-title">${opts.title ?? 'Afterlight'}</div>
      </div>
    </div>
    <div class="al-entry-row">
      <div class="al-entry-cta">
        <button type="button" class="al-explore-btn">Explore</button>
      </div>
      ${viewpoints.length > 0 ? '<div class="al-vp-group"></div>' : ''}
    </div>
    <div class="al-entry-hints">${defaultInlineHints}</div>
    ${opts.credit?.label ? `<a class="al-entry-credit" href="${opts.credit.href ?? '#'}" target="_blank" rel="noopener noreferrer">${opts.credit.label}</a>` : ''}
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
  const DESKTOP_HINT = 'WASD Move · Shift Sprint · C Crouch · P Camera · M Sound · H Clean Canvas · Esc Settings';
  const TOUCH_HINT = 'Left thumb: Move · Right thumb: Look';
  const hintEl = document.createElement('div');
  hintEl.className = 'al-hint al-hidden';
  hintEl.textContent = isTouchDevice ? TOUCH_HINT : DESKTOP_HINT;
  root.appendChild(hintEl);

  // 2b. Mobile Quick-Pills (hidden on desktop; kept ultra-minimal for touch explore mode)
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

  // 4. Single Bottom-Right Collapsible Frosted-Glass Settings / Camera / Quality / Sound / Clean-Canvas Drawer + FABs
  const brStack = document.createElement('div');
  brStack.className = 'al-br-stack';

  const SVG_SOUND_ON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
  const SVG_SOUND_OFF = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;
  const SVG_SLIDERS = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>`;

  const drawer = document.createElement('div');
  drawer.className = 'al-drawer';
  drawer.innerHTML = `
    <div class="al-drawer-hdr">
      <div class="al-drawer-title">${opts.title ?? 'Settings'}</div>
      <button type="button" class="al-icon-btn" data-action="close-drawer" aria-label="Close">×</button>
    </div>

    <div>
      <div class="al-sec-label"><span>Quality</span><span data-q-badge>${state.quality === 'ultra' ? 'Ultra · 4x' : 'Balanced · 60 FPS'}</span></div>
      <div class="al-seg" role="group" aria-label="Render Quality Tier">
        <button type="button" class="al-seg-btn ${state.quality === 'balanced' ? 'is-selected' : ''}" data-quality="balanced">Balanced 60 FPS</button>
        <button type="button" class="al-seg-btn ${state.quality === 'ultra' ? 'is-selected' : ''}" data-quality="ultra">Ultra</button>
      </div>
    </div>

    ${presets.length > 0 ? `
    <div>
      <div class="al-sec-label"><span>Atmosphere</span><span>T</span></div>
      <div class="al-seg" data-presets-wrap role="group" aria-label="Lighting Atmosphere"></div>
    </div>` : ''}

    <div class="al-drawer-quick-col">
      <button type="button" class="al-drawer-row-btn" data-action="open-camera"><span>35mm Camera</span><span>P</span></button>
      ${typeof opts.onAutoTourToggle === 'function' ? `<button type="button" class="al-drawer-row-btn" data-action="toggle-tour"><span>Auto Tour</span><span data-tour-state>Off · T</span></button>` : ''}
      ${typeof opts.onWireframeToggle === 'function' ? `<button type="button" class="al-drawer-row-btn" data-action="toggle-wire"><span>Wireframe Sweep</span><span>Shift+W</span></button>` : ''}
      <button type="button" class="al-drawer-row-btn" data-action="toggle-sound"><span>Soundtrack &amp; Foley</span><span data-s-state>Off · M</span></button>
    </div>

    ${viewpoints.length > 0 ? `
    <div class="al-field">
      <div class="al-sec-label"><span>Viewpoints</span><span>${viewpoints.length}</span></div>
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
      <div class="al-toggle-row"><span>Audio (M)</span><button type="button" class="al-switch ${state.audioEnabled ? 'on' : ''}" data-toggle="audio"></button></div>
    </div>

    <div class="al-drawer-actions">
      <button type="button" class="al-drawer-row-btn" data-action="clean-canvas"><span>Clean Canvas</span><span>H</span></button>
      <button type="button" class="al-action-btn primary" data-action="save-still">Save Still (PNG)</button>
      ${opts.credit?.label ? `<a class="al-drawer-credit" href="${opts.credit.href ?? '#'}" target="_blank" rel="noopener noreferrer">${opts.credit.label}</a>` : ''}
    </div>
  `;

  const fabRow = document.createElement('div');
  fabRow.className = 'al-fab-row';

  const soundFab = document.createElement('button');
  soundFab.type = 'button';
  soundFab.className = 'al-fab';
  soundFab.title = 'Toggle Studio Audio (M)';
  soundFab.setAttribute('aria-label', 'Toggle Studio Audio');
  soundFab.innerHTML = SVG_SOUND_OFF;

  const settingsFab = document.createElement('button');
  settingsFab.type = 'button';
  settingsFab.className = 'al-fab';
  settingsFab.title = 'Camera, Quality & Display (Esc)';
  settingsFab.setAttribute('aria-label', 'Camera, Quality & Display');
  settingsFab.setAttribute('aria-expanded', 'false');
  settingsFab.innerHTML = SVG_SLIDERS;

  fabRow.append(soundFab, settingsFab);
  brStack.append(drawer, fabRow);
  root.appendChild(brStack);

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
  const qBadgeEl = drawer.querySelector('[data-q-badge]');
  const qBalBtn = drawer.querySelector('[data-quality="balanced"]');
  const qUltBtn = drawer.querySelector('[data-quality="ultra"]');
  const soundRowBtn = drawer.querySelector('[data-action="toggle-sound"]');
  const soundRowState = drawer.querySelector('[data-s-state]');
  const tourRowBtn = drawer.querySelector('[data-action="toggle-tour"]');
  const tourRowState = drawer.querySelector('[data-tour-state]');
  const wireRowBtn = drawer.querySelector('[data-action="toggle-wire"]');
  const presetsWrap = drawer.querySelector('[data-presets-wrap]');
  const presetBtns = [];
  if (presetsWrap) {
    presets.forEach((pr) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'al-seg-btn' + (pr.id === state.activePreset ? ' is-selected' : '');
      b.textContent = pr.label;
      b.dataset.presetId = pr.id;
      b.addEventListener('click', () => {
        setActivePreset(pr.id);
        opts.onPresetChange?.(pr.id);
      });
      presetsWrap.appendChild(b);
      presetBtns.push(b);
    });
  }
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

  function syncQualityUI() {
    if (qBalBtn) qBalBtn.classList.toggle('is-selected', state.quality === 'balanced');
    if (qUltBtn) qUltBtn.classList.toggle('is-selected', state.quality === 'ultra');
    if (qBadgeEl) qBadgeEl.textContent = state.quality === 'ultra' ? 'Ultra · 4x' : 'Balanced · 60 FPS';
  }

  let dispatchingQuality = false;
  function setQuality(nextTier, fromExternalEvent = false) {
    const tier = nextTier === 'ultra' ? 'ultra' : 'balanced';
    const dpr = getRecommendedPixelRatio(tier);
    state.quality = tier;
    try { localStorage.setItem(QUALITY_STORAGE_KEY, tier); } catch { /* noop */ }
    syncQualityUI();
    if (opts.renderer && typeof opts.onQualityChange !== 'function') {
      opts.renderer.setPixelRatio(dpr);
      opts.renderer.setSize(window.innerWidth, window.innerHeight);
      post?.setQuality?.(tier);
      post?.setSize?.(window.innerWidth, window.innerHeight);
    }
    opts.onQualityChange?.(tier, dpr);
    if (!fromExternalEvent && typeof window !== 'undefined') {
      dispatchingQuality = true;
      try {
        window.dispatchEvent(new CustomEvent('bevelez:quality-change', {
          detail: { quality: tier, dpr },
        }));
      } finally {
        dispatchingQuality = false;
      }
    }
    return { quality: tier, dpr };
  }

  function syncAudioUI() {
    const lyria = typeof window !== 'undefined' ? window.__LYRIA_AUDIO__ : null;
    const isPlaying = lyria ? Boolean(lyria.isPlaying?.()) : state.audioEnabled;
    if (lyria && isPlaying !== state.audioEnabled) {
      state.audioEnabled = isPlaying;
    }
    soundFab.innerHTML = state.audioEnabled ? SVG_SOUND_ON : SVG_SOUND_OFF;
    soundFab.classList.toggle('is-active', state.audioEnabled);
    audioSwitch.classList.toggle('on', state.audioEnabled);
    if (soundRowBtn) soundRowBtn.classList.toggle('is-active', state.audioEnabled);
    if (soundRowState) soundRowState.textContent = state.audioEnabled ? 'On · M' : 'Muted · M';
  }

  function setAudioEnabled(enabled) {
    state.audioEnabled = Boolean(enabled);
    syncAudioUI();
  }

  function setActivePreset(presetId) {
    state.activePreset = presetId;
    presetBtns.forEach((b) => b.classList.toggle('is-selected', b.dataset.presetId === presetId));
  }

  function setAutoTourActive(active) {
    state.autoTourActive = Boolean(active);
    if (tourRowBtn) tourRowBtn.classList.toggle('is-active', state.autoTourActive);
    if (tourRowState) tourRowState.textContent = state.autoTourActive ? 'On · T' : 'Off · T';
  }

  function setWireframeActive(active) {
    state.wireframeActive = Boolean(active);
    if (wireRowBtn) wireRowBtn.classList.toggle('is-active', state.wireframeActive);
  }

  function setCleanCanvas(force) {
    state.cleanCanvas = typeof force === 'boolean' ? force : !state.cleanCanvas;
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('al-clean-canvas', state.cleanCanvas);
    }
    if (state.cleanCanvas && state.mode === 'settings') {
      setMode(state.prevModeBeforeSettings === 'entry' ? 'entry' : 'explore');
    }
    opts.onCleanCanvasChange?.(state.cleanCanvas);
    return state.cleanCanvas;
  }

  function handleAudioToggleClick() {
    const next = !state.audioEnabled;
    state.audioEnabled = next;
    if (typeof opts.onAudioToggle === 'function') {
      opts.onAudioToggle(next);
    } else if (typeof window !== 'undefined' && window.__LYRIA_AUDIO__) {
      window.__LYRIA_AUDIO__.setMuted(!next);
    }
    syncAudioUI();
    syncPostAndCallbacks();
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
    syncAudioUI();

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
    if (nextMode === 'settings' && state.cleanCanvas) {
      state.cleanCanvas = false;
      if (typeof document !== 'undefined') document.body.classList.remove('al-clean-canvas');
      opts.onCleanCanvasChange?.(false);
    }
    state.mode = nextMode;

    entryBar.classList.toggle('al-hidden', nextMode !== 'entry');
    backPill.classList.toggle('al-hidden', nextMode === 'camera');
    camOverlay.classList.toggle('active', nextMode === 'camera');
    root.classList.toggle('al-cam-active', nextMode === 'camera');
    drawer.classList.toggle('open', nextMode === 'settings');
    settingsFab.setAttribute('aria-expanded', String(nextMode === 'settings'));
    settingsFab.classList.toggle('is-active', nextMode === 'settings');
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
  settingsFab.addEventListener('click', () => {
    if (state.cleanCanvas) {
      setCleanCanvas(false);
      return;
    }
    if (state.mode === 'settings') {
      setMode(state.prevModeBeforeSettings === 'entry' ? 'entry' : 'explore');
    } else {
      setMode('settings');
    }
  });
  soundFab.addEventListener('click', handleAudioToggleClick);
  if (soundRowBtn) soundRowBtn.addEventListener('click', handleAudioToggleClick);
  if (qBalBtn) qBalBtn.addEventListener('click', () => setQuality('balanced'));
  if (qUltBtn) qUltBtn.addEventListener('click', () => setQuality('ultra'));
  drawer.querySelector('[data-action="open-camera"]').addEventListener('click', () => {
    setMode('camera');
  });
  if (tourRowBtn) {
    tourRowBtn.addEventListener('click', () => {
      const next = !state.autoTourActive;
      setAutoTourActive(next);
      opts.onAutoTourToggle?.(next);
    });
  }
  if (wireRowBtn) {
    wireRowBtn.addEventListener('click', () => {
      opts.onWireframeToggle?.();
    });
  }
  drawer.querySelector('[data-action="clean-canvas"]').addEventListener('click', () => {
    setCleanCanvas(true);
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
  audioSwitch.addEventListener('click', handleAudioToggleClick);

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
    } else if (code === 'KeyP' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      setMode(state.mode === 'camera' ? 'explore' : 'camera');
    } else if (code === 'KeyG' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      setSplitX(state.splitX > 0.05 ? 0.0 : 0.5);
    } else if (code === 'KeyH' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      setCleanCanvas();
    } else if (code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // If Lyria audio isn't globally binding M, toggle via UI audio callback
      if (typeof window === 'undefined' || !window.__LYRIA_AUDIO__) {
        handleAudioToggleClick();
      }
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

  const onExternalQuality = (ev) => {
    if (dispatchingQuality) return;
    const q = ev?.detail?.quality;
    if (q === 'balanced' || q === 'ultra') {
      setQuality(q, true);
    }
  };
  const onLyriaAudioEvent = (ev) => {
    const playing = Boolean(ev?.detail?.playing);
    state.audioEnabled = playing;
    syncAudioUI();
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
    window.addEventListener('bevelez:quality-change', onExternalQuality);
    window.addEventListener('bevelez:lyria-audio', onLyriaAudioEvent);
  }

  // Apply initial state
  syncQualityUI();
  syncAudioUI();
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
      window.removeEventListener('bevelez:quality-change', onExternalQuality);
      window.removeEventListener('bevelez:lyria-audio', onLyriaAudioEvent);
    }
    if (typeof document !== 'undefined') {
      document.body.classList.remove('al-clean-canvas');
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
    setQuality,
    getQuality: () => state.quality,
    setCleanCanvas,
    isCleanCanvas: () => state.cleanCanvas,
    setAudioEnabled,
    setActivePreset,
    setAutoTourActive,
    setWireframeActive,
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
