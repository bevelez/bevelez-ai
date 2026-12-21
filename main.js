// main.js — v3: Open Moonlit Mythical Cliffside Overlook, Open-Air Ivy Side Street
// with True 3D Bent-Glass TubeGeometry Side-Street Sign, Cascading Moon God Rays,
// Lush Emerald Pines & Fireflies, and Open Moonlit Viaduct DeLorean Drive Mode for bevelez.ai.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { AtelierAudioEngine } from './audio.js?v=15';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';
import { createWireframeSweep } from './engine/afterlight/wireframe-sweep.js';
import { loadGLBQueued } from './engine/afterlight/net-queue.js';

const IS_MOBILE =
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
  (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
  window.innerWidth <= 900;
const IS_MOBILE_PORTRAIT = IS_MOBILE && window.innerHeight > window.innerWidth;
const MAX_DPR = IS_MOBILE ? 1.15 : 1.25;
const bootStartMs = performance.now();

const REDUCED_MOTION =
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const THEME_STORAGE_KEY = 'bevelez_theme_v2';
const BEST_SCORE_KEY = 'bevelez_drive_best_score_v1';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore private mode
  }
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

const initialTheme = getInitialTheme();
document.documentElement.dataset.theme = initialTheme;
const initialMetaTheme = document.getElementById('meta-theme-color');
if (initialMetaTheme) {
  initialMetaTheme.setAttribute('content', initialTheme === 'light' ? '#e7e3da' : '#0a0a0c');
}

const isWarmCache = Boolean(
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  navigator.serviceWorker.controller
);

const loader = createGracefulLoader({
  title: 'bevelez.ai',
  subtitle: 'BRANDON EDWARD VELEZ',
  accent: '#d99622',
  bg: initialTheme === 'light' ? '#e7e3da' : '#09101a',
  bgMid: initialTheme === 'light' ? '#f3f1eb' : '#11222e',
  light: initialTheme === 'light',
  warmStart: isWarmCache,
  minShowMs: isWarmCache ? 0 : 110,
  maxWaitMs: 6800,
  autoTrackNet: false
});
loader.setProgress(0.24, 'Loading Overlook & DeLorean…');

// Kick off Draco WASM preload + DeLorean GLB download immediately in parallel with scene construction!
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
dracoLoader.preload();
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
const deloreanLoadPromise = loadGLBQueued(gltfLoader, 'assets/models/night-drive-car.glb', { retries: 4, baseDelayMs: 250 });
const spruceLoadPromise = loadGLBQueued(gltfLoader, 'assets/vehicles-v2/models/alpine_spruce_snow.glb', { retries: 3, baseDelayMs: 250 });

// ============================================================================
// 1. PROCEDURAL SMOOTHED MIPMAPPED PBR TEXTURES (Zero Specular Fireflies, <35ms)
// ============================================================================
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSmoothNormalMap(heightBuf, size, strength = 1.55) {
  const smooth = new Float32Array(size * size);
  const s0 = (x, y) => heightBuf[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      smooth[y * size + x] =
        (s0(x - 1, y - 1) + 2 * s0(x, y - 1) + s0(x + 1, y - 1) +
         2 * s0(x - 1, y) + 4 * s0(x, y) + 2 * s0(x + 1, y) +
         s0(x - 1, y + 1) + 2 * s0(x, y + 1) + s0(x + 1, y + 1)) / 16;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const sample = (x, y) => smooth[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createMossyCobblePBR(maxAniso, repeatX = 12, repeatY = 10) {
  const size = IS_MOBILE ? 256 : 512;
  const rng = mulberry32(7331);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  // Damp mossy dark slate mortar crevices
  ctx.fillStyle = '#0d1917';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#242424';
  rctx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 7;
  const rh = size / rows;
  const cw = size / cols;
  const gap = Math.max(2, Math.round(size / 128));
  const rad = Math.max(3, Math.round(size / 84));

  for (let r = 0; r < rows; r++) {
    const ox = (r % 2) * (cw * 0.48) + (rng() - 0.5) * (cw * 0.08);
    for (let c = -1; c <= cols + 1; c++) {
      const w = cw * (0.86 + rng() * 0.16) - gap * 2;
      const h = rh - gap * 2;
      const x = c * cw + ox + gap;
      const y = r * rh + gap;

      // Rain-wet cool granite/slate cobbles with subtle mossy mineral hues
      const base = 30 + Math.floor(rng() * 18);
      const mossTinge = rng() < 0.24 ? 8 : 0;
      ctx.fillStyle = `rgb(${base}, ${base + 4 + mossTinge}, ${base + 9})`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rad);
      ctx.fill();

      const grad = ctx.createRadialGradient(x + w * 0.45, y + h * 0.42, 1, x + w * 0.5, y + h * 0.5, w * 0.65);
      grad.addColorStop(0, 'rgba(225, 245, 245, 0.09)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rad);
      ctx.fill();

      const rv = 46 + Math.floor(rng() * 64);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.beginPath();
      rctx.roundRect(x, y, w, h, rad);
      rctx.fill();
    }
  }

  // Subtle emerald moss cushions tucked along cobble seams
  for (let m = 0; m < 18; m++) {
    const mx = rng() * size;
    const my = rng() * size;
    const mr = size * (0.04 + rng() * 0.08);
    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
    mg.addColorStop(0, 'rgba(34, 88, 62, 0.42)');
    mg.addColorStop(1, 'rgba(22, 64, 46, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mirror-wet rain puddle roughness sheen
  for (let p = 0; p < 14; p++) {
    const px = rng() * size;
    const py = rng() * size;
    const pr = size * (0.10 + rng() * 0.16);
    const rg = rctx.createRadialGradient(px, py, pr * 0.15, px, py, pr);
    rg.addColorStop(0, 'rgba(18, 18, 18, 0.90)');
    rg.addColorStop(0.65, 'rgba(42, 42, 42, 0.50)');
    rg.addColorStop(1, 'rgba(95, 95, 95, 0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(px, py, pr, 0, Math.PI * 2);
    rctx.fill();
  }

  const cData = ctx.getImageData(0, 0, size, size).data;
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    height[i] = Math.min(1, (cData[i * 4 + 1] / 255) * 2.4);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = maxAniso;

  const normalMap = buildSmoothNormalMap(height, size, 1.75);
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.anisotropy = maxAniso;

  return { map, roughnessMap, normalMap };
}

function createWeatheredStonePBR(maxAniso) {
  const size = IS_MOBILE ? 256 : 512;
  const rng = mulberry32(8217);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  ctx.fillStyle = '#1d2428';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#a4a4a4';
  rctx.fillRect(0, 0, size, size);

  const courses = 6;
  const ch = size / courses;
  const gap = Math.max(2, Math.round(size / 170));

  for (let r = 0; r < courses; r++) {
    const blocks = 3;
    const bw = size / blocks;
    const ox = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= blocks; c++) {
      const tone = 46 + Math.floor(rng() * 16);
      ctx.fillStyle = `rgb(${tone}, ${tone + 4}, ${tone + 7})`;
      ctx.fillRect(c * bw + ox + gap, r * ch + gap, bw - gap * 2, ch - gap * 2);

      const rv = 136 + Math.floor(rng() * 54);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(c * bw + ox + gap, r * ch + gap, bw - gap * 2, ch - gap * 2);
    }
  }

  // Soft mossy weathering near stone crevices (Ghibli / ancient sanctuary patina!)
  for (let m = 0; m < 22; m++) {
    const mx = rng() * size;
    const my = rng() * size;
    const mr = size * (0.06 + rng() * 0.14);
    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
    mg.addColorStop(0, 'rgba(30, 82, 58, 0.34)');
    mg.addColorStop(1, 'rgba(20, 56, 42, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  const cData = ctx.getImageData(0, 0, size, size).data;
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    height[i] = Math.min(1, (cData[i * 4 + 1] / 255) * 1.9);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = maxAniso;

  const normalMap = buildSmoothNormalMap(height, size, 1.2);
  normalMap.repeat.set(2, 2);
  normalMap.anisotropy = maxAniso;

  return { map, roughnessMap, normalMap };
}

function createBrushedMetalTex(maxAniso) {
  const size = 256;
  const rng = mulberry32(5513);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5a6066';
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x++) {
    const v = 78 + Math.floor(rng() * 34);
    ctx.fillStyle = `rgba(${v + 4}, ${v + 8}, ${v + 12}, 0.42)`;
    ctx.fillRect(x, 0, 1, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

// Micro-Normal Brushed Stainless + Glistening Wet Raindrop Bead PBR Maps for Macro DeLorean Close-Ups!
function createRainBeadMaps(maxAniso) {
  const size = IS_MOBILE ? 256 : 512;
  const rng = mulberry32(198588);
  const hBuf = new Float32Array(size * size);
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d');

  // Fine horizontal anisotropic brushed stainless steel micro-grain baseline
  rctx.fillStyle = '#484848';
  rctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const streak = (rng() - 0.5) * 0.14;
    const rv = 54 + Math.floor(rng() * 32);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y, size, 1);
    for (let x = 0; x < size; x++) {
      hBuf[y * size + x] = 0.25 + streak + Math.sin(x * 0.08 + y * 0.7) * 0.018;
    }
  }

  // Sculpt hundreds of physical convex dome-shaped raindrop beads + micro-rivulets (mirror-smooth roughness ~0.04!)
  const dropCount = IS_MOBILE ? 180 : 420;
  for (let i = 0; i < dropCount; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = (1.6 + Math.pow(rng(), 2.2) * 5.2) * (size / 512);
    const ry = rx * (1.0 + rng() * 0.48); // slight vertical gravity teardrop stretch
    const minX = Math.floor(cx - rx - 1);
    const maxX = Math.ceil(cx + rx + 1);
    const minY = Math.floor(cy - ry - 1);
    const maxY = Math.ceil(cy + ry + 1);
    for (let py = minY; py <= maxY; py++) {
      const dy = (py - cy) / ry;
      const wy = ((py % size) + size) % size;
      for (let px = minX; px <= maxX; px++) {
        const dx = (px - cx) / rx;
        const r2 = dx * dx + dy * dy;
        if (r2 < 1.0) {
          const dome = Math.sqrt(1.0 - r2);
          const wx = ((px % size) + size) % size;
          const idx = wy * size + wx;
          hBuf[idx] = Math.max(hBuf[idx], 0.28 + dome * 0.68);
        }
      }
    }
    // Mirror-wet raindrop clearcoat bead in roughness map
    const rg = rctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
    rg.addColorStop(0.0, 'rgba(10, 10, 10, 0.96)');
    rg.addColorStop(0.75, 'rgba(18, 18, 18, 0.85)');
    rg.addColorStop(1.0, 'rgba(64, 64, 64, 0.0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  const normalMap = buildSmoothNormalMap(hBuf, size, 1.85);
  normalMap.repeat.set(3.5, 3.5);
  normalMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3.5, 3.5);
  roughnessMap.anisotropy = maxAniso;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

function createSoftGlowSprite(r, g, b, opacity = 0.75, size = 128) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${r},${g},${b},0.94)`);
  grad.addColorStop(0.28, `rgba(${r},${g},${b},0.38)`);
  grad.addColorStop(0.68, `rgba(${r},${g},${b},0.08)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity
    })
  );
}

function createSoftRadialShadowTex(size = 128) {
  // Crisp rounded superellipse contact shadow (|u|^4 + |v|^4)^0.25 tightly grounding DeLorean & JDM traffic onto wet stone!
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const id = ctx.createImageData(size, size);
  const d = id.data;
  for (let y = 0; y < size; y++) {
    const v = ((y + 0.5) / size) * 2 - 1;
    const v4 = Math.pow(Math.abs(v), 4);
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const dist = Math.pow(Math.pow(Math.abs(u), 4) + v4, 0.25);
      const t = THREE.MathUtils.clamp((dist - 0.52) / 0.44, 0, 1);
      const smooth = 1 - t * t * (3 - 2 * t);
      const alpha = Math.round(smooth * 0.90 * 255);
      const o = (y * size + x) * 4;
      d[o] = 3;
      d[o + 1] = 6;
      d[o + 2] = 10;
      d[o + 3] = alpha;
    }
  }
  ctx.putImageData(id, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Painterly Baked Architectural Contact AO + Dappled Tree-Canopy Sunlight Shadow Map for Terrace Flagstones!
function createDappledTerraceShadowTex(size = 512) {
  const rng = mulberry32(4091);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Neutral white = no darkening in MultiplyBlending
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // 1. Soft architectural Contact AO along North balustrade (top), West balustrade (left) & Side Street facade (right)
  const northAO = ctx.createLinearGradient(0, 0, 0, size * 0.24);
  northAO.addColorStop(0, 'rgba(42, 58, 56, 0.68)');
  northAO.addColorStop(0.5, 'rgba(54, 72, 68, 0.26)');
  northAO.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = northAO;
  ctx.fillRect(0, 0, size, size * 0.26);

  const westAO = ctx.createLinearGradient(0, 0, size * 0.42, 0);
  westAO.addColorStop(0, 'rgba(32, 48, 46, 0.78)');
  westAO.addColorStop(0.45, 'rgba(44, 64, 60, 0.42)');
  westAO.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = westAO;
  ctx.fillRect(0, 0, size * 0.44, size);

  const eastAO = ctx.createLinearGradient(size, 0, size * 0.56, 0);
  eastAO.addColorStop(0, 'rgba(30, 44, 44, 0.74)');
  eastAO.addColorStop(0.5, 'rgba(46, 62, 58, 0.34)');
  eastAO.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = eastAO;
  ctx.fillRect(size * 0.54, 0, size * 0.46, size);

  // Soft foreground vignette shadow pulling eye toward the DeLorean & sunlit mountain pass
  const southAO = ctx.createLinearGradient(0, size, 0, size * 0.72);
  southAO.addColorStop(0, 'rgba(36, 52, 50, 0.52)');
  southAO.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = southAO;
  ctx.fillRect(0, size * 0.70, size, size * 0.30);

  // 2. Organic dappled tree-canopy shadow clusters sweeping diagonally from West & East trees across flagstones!
  const clusters = [
    [0.14, 0.36, 0.24], [0.24, 0.50, 0.22], [0.18, 0.72, 0.25], [0.34, 0.62, 0.16],
    [0.82, 0.30, 0.22], [0.76, 0.54, 0.24], [0.84, 0.76, 0.22], [0.64, 0.44, 0.16],
    [0.44, 0.18, 0.14], [0.62, 0.20, 0.16]
  ];
  for (const [cx, cy, cr] of clusters) {
    for (let k = 0; k < 14; k++) {
      const ang = rng() * Math.PI * 2;
      const dist = rng() * cr * 0.78;
      const lx = (cx + Math.cos(ang) * dist) * size;
      const ly = (cy + Math.sin(ang) * dist) * size;
      const lr = size * (0.025 + rng() * 0.068);
      const g = ctx.createRadialGradient(lx, ly, lr * 0.12, lx, ly, lr);
      g.addColorStop(0, `rgba(28, 46, 42, ${0.14 + rng() * 0.16})`);
      g.addColorStop(0.65, `rgba(38, 56, 52, ${0.07 + rng() * 0.08})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(lx, ly, lr * 1.25, lr * 0.82, -0.45 + rng() * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Delicate sunlit leaf-gap highlights piercing gently through the canopy shade
  for (let s = 0; s < 22; s++) {
    const sx = (0.10 + rng() * 0.80) * size;
    const sy = (0.18 + rng() * 0.66) * size;
    const sr = size * (0.018 + rng() * 0.032);
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    sg.addColorStop(0, 'rgba(255, 250, 236, 0.34)');
    sg.addColorStop(1, 'rgba(255, 250, 236, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrateredMoonTexture() {
  const size = 512;
  const rng = mulberry32(1985);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const half = size / 2;
  const rad = half * 0.88;

  // Painterly neutral-silver lunar sphere base drawn smoothly to rad (feathered via destination-in below!)
  const base = ctx.createRadialGradient(half * 0.88, half * 0.86, size * 0.05, half, half, rad);
  base.addColorStop(0, '#f3f7fa');
  base.addColorStop(0.58, '#dde5ec');
  base.addColorStop(0.84, '#b8c6d2');
  base.addColorStop(1, '#98aab8');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(half, half, rad, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, rad, 0, Math.PI * 2);
  ctx.clip();

  // Iconic dark basalt lunar maria (Mare Imbrium, Mare Serenitatis, Mare Tranquillitatis, Oceanus Procellarum)
  const maria = [
    [-0.22, -0.18, 0.30, 0.24, 0.38],
    [0.18, -0.16, 0.24, 0.20, 0.35],
    [0.24, 0.06, 0.28, 0.22, 0.36],
    [-0.30, 0.10, 0.26, 0.32, 0.32],
    [0.02, 0.04, 0.22, 0.18, 0.26],
    [0.36, 0.22, 0.16, 0.14, 0.30],
    [-0.12, -0.38, 0.24, 0.12, 0.28]
  ];
  for (const [mx, my, rx, ry, alpha] of maria) {
    const cx = half + mx * rad;
    const cy = half + my * rad;
    const r = Math.max(rx, ry) * rad;
    const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    g.addColorStop(0, `rgba(74, 96, 118, ${alpha})`);
    g.addColorStop(0.62, `rgba(88, 112, 134, ${alpha * 0.65})`);
    g.addColorStop(1, 'rgba(90, 118, 140, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * rad, ry * rad, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine impact craters with subtle highlight rims
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * rad * 0.85;
    const x = half + Math.cos(a) * dist;
    const y = half + Math.sin(a) * dist;
    const r = rad * (0.022 + rng() * 0.075);
    const g = ctx.createRadialGradient(x - r * 0.18, y - r * 0.18, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(68, 88, 108, ${0.14 + rng() * 0.14})`);
    g.addColorStop(0.72, `rgba(195, 215, 230, ${0.08 + rng() * 0.08})`);
    g.addColorStop(1, 'rgba(130, 155, 175, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tycho southern highland bright ray system
  const tx = half - rad * 0.12;
  const ty = half + rad * 0.56;
  const tg = ctx.createRadialGradient(tx, ty, 0, tx, ty, rad * 0.42);
  tg.addColorStop(0, 'rgba(245, 250, 255, 0.52)');
  tg.addColorStop(0.22, 'rgba(225, 238, 248, 0.18)');
  tg.addColorStop(1, 'rgba(225, 238, 248, 0)');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.arc(tx, ty, rad * 0.42, 0, Math.PI * 2);
  ctx.fill();

  // Gentle shadow terminator along lower-right limb for realistic spherical depth
  const limb = ctx.createRadialGradient(half - rad * 0.18, half - rad * 0.14, rad * 0.35, half, half, rad);
  limb.addColorStop(0, 'rgba(0, 0, 0, 0)');
  limb.addColorStop(0.75, 'rgba(16, 32, 48, 0.12)');
  limb.addColorStop(1, 'rgba(10, 24, 38, 0.42)');
  ctx.fillStyle = limb;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  // Smooth destination-in radial alpha feather (0.42 -> 0.49 canvas radius) eliminates ANY pale cyan outline ring!
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const feather = ctx.createRadialGradient(half, half, half * 0.72, half, half, half * 0.94);
  feather.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  feather.addColorStop(0.58, 'rgba(255, 255, 255, 0.94)');
  feather.addColorStop(0.82, 'rgba(255, 255, 255, 0.38)');
  feather.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = feather;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Sprite-sheet UV remappers matching Blender 4.5 foliage cards (courtyard_tree, climbing_ivy, alpine_spruce)
function remapFoliageCardUVs(geometry, cols, rows, seed = 919) {
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  if (!posAttr || !uvAttr) return geometry;
  const vertCount = posAttr.count;
  const idx = geometry.index ? geometry.index.array : null;
  const triCount = Math.floor((idx ? idx.length : vertCount) / 3);
  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const unite = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    unite(i0, i1); unite(i1, i2);
  }
  const rngUv = mulberry32(seed);
  const compCell = new Map();
  const totalCells = cols * rows;
  const newUv = new Float32Array(vertCount * 2);
  const srcUv = uvAttr.array;
  for (let i = 0; i < vertCount; i++) {
    const root = find(i);
    let cell = compCell.get(root);
    if (cell === undefined) { cell = Math.floor(rngUv() * totalCells); compCell.set(root, cell); }
    const c = cell % cols, r = Math.floor(cell / cols);
    const u = Math.min(0.985, Math.max(0.015, srcUv[i * 2]));
    const v = Math.min(0.985, Math.max(0.015, 1.0 - srcUv[i * 2 + 1]));
    newUv[i * 2] = (c + u) / cols;
    newUv[i * 2 + 1] = (r + v) / rows;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
  return geometry;
}

function remapSpruceBoughAtlasUVs(geo) {
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  const idxAttr = geo.index;
  if (!posAttr || !uvAttr || !idxAttr) return geo;
  const vCount = posAttr.count;
  const parent = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) parent[i] = i;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
  const idx = idxAttr.array;
  for (let k = 0; k < idx.length; k += 3) { union(idx[k], idx[k + 1]); union(idx[k + 1], idx[k + 2]); }
  const rng = mulberry32(4173);
  const compMeta = new Map();
  for (let i = 0; i < vCount; i++) {
    const root = find(i);
    if (!compMeta.has(root)) {
      const cell = Math.floor(rng() * 4) & 3;
      compMeta.set(root, { col: cell & 1, row: (cell >> 1) & 1, mirror: rng() > 0.5 });
    }
  }
  const pad = 0.014;
  const span = 0.5 - pad * 2.0;
  for (let i = 0; i < vCount; i++) {
    const { col, row, mirror } = compMeta.get(find(i));
    const ou = THREE.MathUtils.clamp(uvAttr.getX(i), 0.0, 1.0);
    const ov = THREE.MathUtils.clamp(uvAttr.getY(i), 0.0, 1.0);
    const mu = mirror ? 1.0 - ou : ou;
    const lu = col === 1 ? mu : (1.0 - ov);
    const lv = col === 1 ? ov : mu;
    uvAttr.setXY(i, col * 0.5 + pad + lu * span, row * 0.5 + pad + lv * span);
  }
  uvAttr.needsUpdate = true;
  return geo;
}

// ============================================================================
// 2. RENDERER, SCENE, CAMERA & LUMINOUS MOONLIT PALETTES
// ============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const THEME_PALETTES = {
  dark: {
    bg: new THREE.Color('#09131f'),
    fog: new THREE.Color('#132934'),
    fogDensity: 0.0085, // Wide open atmospheric depth — lets mountains, spires & moon breathe!
    skyTop: new THREE.Color('#060d1c'),
    skyMid: new THREE.Color('#0f2838'),
    skyHorizon: new THREE.Color('#27505c'),
    auroraColor: new THREE.Color('#34b898'),
    hemiSky: new THREE.Color('#8ec6e2'),
    hemiGround: new THREE.Color('#142d26'),
    hemiIntensity: 0.65,
    moonLightColor: new THREE.Color('#cde9ff'),
    moonLightIntensity: 2.35,
    rimColor: new THREE.Color('#5dc0a4'),
    rimIntensity: 0.88,
    lampIntensity: 4.6,
    alleyLantern: 5.5,
    puddleDeep: new THREE.Color('#07121d'),
    puddleSky: new THREE.Color('#325c70'),
    puddleMoon: new THREE.Color('#b8e6ff'),
    stoneTint: new THREE.Color('#889ea8'),
    cobbleTint: new THREE.Color('#667b87'),
    mistColor: new THREE.Color('#64a4b0'),
    mistOpacity: 0.16,
    godRayOpacity: 0.20,
    rainOpacity: 0.22,
    exposure: 1.06,
    moonOpacity: 0.95,
    moonHaloOpacity: 0.24,
    starAlpha: 0.85
  },
  light: {
    bg: new THREE.Color('#a8bcc5'),
    fog: new THREE.Color('#aec2c9'),
    fogDensity: 0.0064,
    skyTop: new THREE.Color('#577a96'),
    skyMid: new THREE.Color('#8daab9'),
    skyHorizon: new THREE.Color('#d8d6c8'),
    auroraColor: new THREE.Color('#8ec8b6'),
    hemiSky: new THREE.Color('#b6cbd6'),
    hemiGround: new THREE.Color('#22342e'),
    hemiIntensity: 0.38,
    moonLightColor: new THREE.Color('#ffe0ad'),
    moonLightIntensity: 2.65,
    rimColor: new THREE.Color('#7eb2a8'),
    rimIntensity: 0.44,
    lampIntensity: 1.2,
    alleyLantern: 2.8,
    puddleDeep: new THREE.Color('#1e303a'),
    puddleSky: new THREE.Color('#9db2b8'),
    puddleMoon: new THREE.Color('#ffe8c4'),
    stoneTint: new THREE.Color('#6c7a74'),
    cobbleTint: new THREE.Color('#3b4745'),
    mistColor: new THREE.Color('#d2dcda'),
    mistOpacity: 0.11,
    godRayOpacity: 0.16,
    rainOpacity: 0.13,
    exposure: 0.81,
    moonOpacity: 0.0,
    moonHaloOpacity: 0.04,
    starAlpha: 0.0
  }
};

let activeTheme = initialTheme;
let themeBlend = activeTheme === 'light' ? 1 : 0;
let targetThemeBlend = themeBlend;

const fog = new THREE.FogExp2(THEME_PALETTES[activeTheme].fog.getHex(), THEME_PALETTES[activeTheme].fogDensity);
scene.fog = fog;
scene.background = THEME_PALETTES[activeTheme].bg.clone();

const camera = new THREE.PerspectiveCamera(
  46,
  window.innerWidth / Math.max(1, window.innerHeight),
  0.25,
  340
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
  preserveDrawingBuffer: false
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = THEME_PALETTES[activeTheme].exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
if (container) container.appendChild(renderer.domElement);

// Staggered GPU texture pre-uploader: prevents 15+ textures uploading in a single mobile frame burst
const pendingTexUploads = [];
const queuedTexSet = new WeakSet();
function queueTextureUpload(tex) {
  if (!tex || !tex.isTexture || queuedTexSet.has(tex)) return;
  queuedTexSet.add(tex);
  pendingTexUploads.push(tex);
}
function uploadObjectTextures(root) {
  if (!root || typeof renderer.initTexture !== 'function') return;
  const seen = new Set();
  const keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m) continue;
      for (let k = 0; k < keys.length; k++) {
        const t = m[keys[k]];
        if (t && t.isTexture && !seen.has(t)) {
          seen.add(t);
          queuedTexSet.add(t);
          try { renderer.initTexture(t); } catch {}
        }
      }
    }
  });
}

// Studio PMREM tailored to luminous silver-teal moonlit sky & emerald forest bounce (lazy-built per theme!)
let envDark = null;
let envLight = null;
function buildEnvMap(lightMode) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(lightMode ? '#9eb6be' : '#122432');
  const addPanel = (w, h, x, y, z, hex) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 1.5, 0);
    envScene.add(m);
    return m;
  };
  const meshes = [
    addPanel(24, 8, -5, 14, -12, lightMode ? 0xdde5e2 : 0xb8e0f5), // soft overcast misty sky band (zero harsh whiteout!)
    addPanel(16, 6, 12, 3, -4, lightMode ? 0xcad6cf : 0x4e7c84),   // symmetric cool moonlit side bounce
    addPanel(16, 6, -12, 3.5, 4, lightMode ? 0x7e999e : 0x386274), // cool shaded alpine fill
    addPanel(12, 5, 6, 2.5, -6, lightMode ? 0xd4ccb8 : 0x3b6476)   // balanced cool moonlit fill (kills right-lane orange wash!)
  ];
  const rt = pmrem.fromScene(envScene, 0.04);
  meshes.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
  pmrem.dispose();
  return rt.texture;
}
function getEnvMap(lightMode) {
  if (lightMode) {
    if (!envLight) envLight = buildEnvMap(true);
    return envLight;
  }
  if (!envDark) envDark = buildEnvMap(false);
  return envDark;
}
scene.environment = getEnvMap(activeTheme === 'light');

const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), IS_MOBILE ? 2 : 6);
const streetCobblePBR = createMossyCobblePBR(maxAniso, 11, 10);
const boulevardCobblePBR = (() => {
  const map = streetCobblePBR.map.clone(); map.repeat.set(5.5, 46); map.needsUpdate = true;
  const normalMap = streetCobblePBR.normalMap.clone(); normalMap.repeat.set(5.5, 46); normalMap.needsUpdate = true;
  const roughnessMap = streetCobblePBR.roughnessMap.clone(); roughnessMap.repeat.set(5.5, 46); roughnessMap.needsUpdate = true;
  return { map, normalMap, roughnessMap };
})();
const stonePBR = createWeatheredStonePBR(maxAniso);
const brushedMetalTex = createBrushedMetalTex(maxAniso);
const rainBeadPBR = createRainBeadMaps(maxAniso);

loader.setProgress(0.58, 'Loading DeLorean & valley…');

// ============================================================================
// 3. MYTHICAL MOONLIT SKY DOME, GIANT FULL MOON & CASCADING VOLUMETRIC GOD RAYS
// ============================================================================
const MOON_POS = new THREE.Vector3(-18, 44, -165);

const skyUniforms = {
  uTopColor: { value: THEME_PALETTES[activeTheme].skyTop.clone() },
  uMidColor: { value: THEME_PALETTES[activeTheme].skyMid.clone() },
  uHorizonColor: { value: THEME_PALETTES[activeTheme].skyHorizon.clone() },
  uAuroraColor: { value: THEME_PALETTES[activeTheme].auroraColor.clone() },
  uStarAlpha: { value: THEME_PALETTES[activeTheme].starAlpha },
  uMoonDir: { value: MOON_POS.clone().normalize() },
  uTime: { value: 0 }
};

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(260, 32, 22),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uAuroraColor;
      uniform float uStarAlpha;
      uniform vec3 uMoonDir;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbmCloud(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.04 + vec2(7.3, -4.1);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.78, h));

        // Ethereal emerald-teal lunar aurora shimmer high in the night sky
        float band = exp(-pow((h - 0.34 - 0.05 * sin(vDir.x * 4.5 + uTime * 0.12)) * 8.5, 2.0));
        float wave = 0.5 + 0.5 * sin(vDir.x * 11.0 + vDir.z * 5.0 - uTime * 0.22);
        col += uAuroraColor * band * wave * 0.14 * uStarAlpha;

        // Luminous atmospheric scatter around the giant full moon (soft in night, whisper-gentle in Mist!)
        float md = max(0.0, dot(vDir, uMoonDir));
        float nightMask = smoothstep(0.0, 0.4, uStarAlpha);
        col += vec3(0.28, 0.52, 0.66) * pow(md, 9.0) * (0.08 + 0.24 * nightMask);
        col += vec3(0.52, 0.74, 0.86) * pow(md, 42.0) * (0.05 + 0.12 * nightMask);

        // Multi-layered volumetric moonlit cumulus & high cirrus cloud strata (RDR2 silver-lining Mie scatter!)
        vec2 skyPlane = vDir.xz / max(0.14, h + 0.10);
        vec2 drift1 = vec2(uTime * 0.012, -uTime * 0.007);
        vec2 warp = vec2(fbmCloud(skyPlane * 0.42 + drift1), fbmCloud(skyPlane * 0.42 - drift1 + 3.7));
        float cBase = fbmCloud(skyPlane * 0.58 + warp * 0.55 + drift1 * 1.4);
        float cEdge = fbmCloud(skyPlane * 1.35 - warp * 0.35 + drift1 * 2.1);
        float cloudMask = smoothstep(0.42, 0.76, cBase * 0.72 + cEdge * 0.28)
                        * smoothstep(0.035, 0.22, h)
                        * (1.0 - smoothstep(0.54, 0.90, h));
        // Silver-lined forward-scattered lunar rim vs deep indigo shadowed cloud belly!
        float silverLine = pow(md, 4.5) * (1.0 - smoothstep(0.56, 0.84, cBase)) + pow(md, 18.0) * 0.75;
        vec3 cloudDark = mix(vec3(0.32, 0.42, 0.48), vec3(0.04, 0.09, 0.15), nightMask);
        vec3 cloudRim = mix(vec3(0.95, 0.86, 0.72), vec3(0.56, 0.84, 0.96), nightMask);
        vec3 cloudCol = mix(cloudDark, cloudRim, clamp(0.20 + silverLine * 1.15, 0.0, 1.0));
        col = mix(col, cloudCol, cloudMask * mix(0.52, 0.66, nightMask));

        // High wispy moonlit cirrus streaks
        float cirrus = smoothstep(0.54, 0.84, fbmCloud(skyPlane * vec2(0.35, 1.45) + drift1 * 0.6))
                     * smoothstep(0.18, 0.46, h) * (1.0 - smoothstep(0.68, 0.96, h));
        col += cloudRim * cirrus * (0.08 + 0.14 * pow(md, 3.0)) * (0.45 + 0.55 * nightMask);

        // Razor-sharp circular pinpoint stars (occluded cleanly behind volumetric clouds!)
        if (uStarAlpha > 0.01 && h > 0.12) {
          float az = atan(vDir.x, -vDir.z);
          float el = asin(clamp(vDir.y, -1.0, 1.0));
          vec2 uvS = vec2(az * 58.0, el * 58.0);
          vec2 id = floor(uvS);
          vec2 f = fract(uvS);
          float r = hash(vec3(id, 3.7));
          if (r > 0.945) {
            vec2 center = vec2(
              0.22 + 0.56 * hash(vec3(id, 11.3)),
              0.22 + 0.56 * hash(vec3(id, 27.9))
            );
            float dist = length(f - center);
            float starRad = 0.045 + 0.045 * fract(r * 97.3);
            float disk = smoothstep(starRad, starRad * 0.15, dist);
            float tw = 0.65 + 0.35 * sin(uTime * 1.8 + r * 90.0);
            float moonClear = 1.0 - smoothstep(0.95, 0.992, md);
            float cloudOcc = 1.0 - smoothstep(0.25, 0.72, cloudMask);
            col += vec3(0.88, 0.96, 1.0) * disk * smoothstep(0.12, 0.34, h) * uStarAlpha * tw * moonClear * cloudOcc * 0.88;
          }
        }

        float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(col + dither, 1.0);
      }
    `
  })
);
scene.add(skyDome);

// Giant Photorealistic Cratered Full Moon + Calibrated Atmospheric Corona (crisp craters, zero blowout!)
const moonGroup = new THREE.Group();
moonGroup.position.copy(MOON_POS);
scene.add(moonGroup);

const moonDiskMat = new THREE.SpriteMaterial({
  map: createCrateredMoonTexture(),
  color: 0xc2d4e0,
  transparent: true,
  depthWrite: false,
  fog: false,
  opacity: THEME_PALETTES[activeTheme].moonOpacity
});
const moonDisk = new THREE.Sprite(moonDiskMat);
moonDisk.scale.set(18, 18, 1);
moonGroup.add(moonDisk);

const moonHaloInner = createSoftGlowSprite(168, 218, 236, THEME_PALETTES[activeTheme].moonHaloOpacity, 128);
moonHaloInner.material.fog = false;
moonHaloInner.scale.set(40, 40, 1);
moonGroup.add(moonHaloInner);

const moonHaloOuter = createSoftGlowSprite(58, 162, 180, THEME_PALETTES[activeTheme].moonHaloOpacity * 0.65, 128);
moonHaloOuter.material.fog = false;
moonHaloOuter.scale.set(86, 86, 1);
moonGroup.add(moonHaloOuter);

// Softly feathered golden alpine morning glow visible ONLY in Mist (Daylight) mode (zero hard white inner disc!)
const morningSunCanvas = document.createElement('canvas');
morningSunCanvas.width = 256;
morningSunCanvas.height = 256;
const mSunCtx = morningSunCanvas.getContext('2d');
const mSunGrad = mSunCtx.createRadialGradient(128, 128, 0, 128, 128, 128);
mSunGrad.addColorStop(0.00, 'rgba(255, 236, 196, 0.72)');
mSunGrad.addColorStop(0.24, 'rgba(255, 224, 172, 0.42)');
mSunGrad.addColorStop(0.55, 'rgba(244, 214, 166, 0.14)');
mSunGrad.addColorStop(0.84, 'rgba(226, 206, 174, 0.03)');
mSunGrad.addColorStop(1.00, 'rgba(226, 206, 174, 0.0)');
mSunCtx.fillStyle = mSunGrad;
mSunCtx.fillRect(0, 0, 256, 256);
const morningSunTex = new THREE.CanvasTexture(morningSunCanvas);
morningSunTex.colorSpace = THREE.SRGBColorSpace;
const morningSunGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: morningSunTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    opacity: activeTheme === 'light' ? 0.36 : 0.0
  })
);
morningSunGlow.position.set(-42, 24, -148);
morningSunGlow.scale.set(148, 148, 1);
scene.add(morningSunGlow);

// Cascading Diagonal Volumetric Moon God Rays slanting gracefully from the full moon across the emerald valley!
const godRayUniforms = {
  uTime: { value: 0 },
  uColor: { value: new THREE.Color('#a8e4ea') },
  uOpacity: { value: THEME_PALETTES[activeTheme].godRayOpacity }
};

const godRayMat = new THREE.ShaderMaterial({
  uniforms: godRayUniforms,
  transparent: true,
  depthWrite: false,
  fog: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    void main() {
      float xSoft = pow(sin(vUv.x * 3.14159265), 2.2);
      float ySoft = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.10, vUv.y);
      float s1 = 0.5 + 0.5 * sin(vUv.x * 16.0 + uTime * 0.24);
      float s2 = 0.5 + 0.5 * sin(vUv.x * 29.0 - uTime * 0.16 + 1.4);
      float s3 = 0.5 + 0.5 * sin(vUv.x * 9.0 + uTime * 0.11 + 2.6);
      float rays = 0.30 + 0.34 * s1 + 0.20 * s2 + 0.16 * s3;
      float alpha = xSoft * ySoft * rays * uOpacity;
      gl_FragColor = vec4(uColor, alpha);
    }
  `
});

const godRayGroup = new THREE.Group();
scene.add(godRayGroup);
[
  [-24, 18, -110, 32, 92, -0.44, 0.12],
  [-8, 19, -86, 28, 84, -0.42, -0.04],
  [9, 17, -74, 26, 78, -0.40, -0.16],
  [24, 16, -68, 22, 74, -0.38, -0.22],
  [-12, 15, -48, 20, 62, -0.40, 0.08],
  [6, 14, -36, 18, 54, -0.38, -0.20],
  [-1, 12, -20, 14, 40, -0.36, 0.04],
  [-5.5, 9.5, -10.5, 11.5, 28, -0.39, 0.18],
  [2.5, 8.8, -8.2, 9.8, 24, -0.37, -0.14]
].forEach(([rx, ry, rz, rw, rh, rotZ, rotY]) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), godRayMat);
  m.position.set(rx, ry, rz);
  m.rotation.z = rotZ;
  m.rotation.y = rotY;
  godRayGroup.add(m);
});

// ============================================================================
// 4. LIGHTING SYSTEM (Silvery Lunar Key + Emerald Bounce + Restrained Warm Accents)
// ============================================================================
const hemiLight = new THREE.HemisphereLight(
  THEME_PALETTES[activeTheme].hemiSky,
  THEME_PALETTES[activeTheme].hemiGround,
  THEME_PALETTES[activeTheme].hemiIntensity
);
scene.add(hemiLight);

const MOON_LIGHT_POS_DARK = new THREE.Vector3(-14, 24, -22);
const MOON_LIGHT_POS_MIST = new THREE.Vector3(-22, 11.2, -9.5); // Low grazing alpine morning sun casting dramatic soft shadows!

const moonLight = new THREE.DirectionalLight(
  THEME_PALETTES[activeTheme].moonLightColor,
  THEME_PALETTES[activeTheme].moonLightIntensity
);
moonLight.position.copy(activeTheme === 'light' ? MOON_LIGHT_POS_MIST : MOON_LIGHT_POS_DARK);
moonLight.castShadow = true;
const shadowRes = IS_MOBILE ? 1024 : 2048;
moonLight.shadow.mapSize.set(shadowRes, shadowRes);
moonLight.shadow.radius = 4.0;
moonLight.shadow.camera.near = 2;
moonLight.shadow.camera.far = 75;
moonLight.shadow.camera.left = -22;
moonLight.shadow.camera.right = 22;
moonLight.shadow.camera.top = 22;
moonLight.shadow.camera.bottom = -22;
moonLight.shadow.bias = -0.00045;
moonLight.shadow.normalBias = 0.03;
scene.add(moonLight);

const rimLight = new THREE.DirectionalLight(
  THEME_PALETTES[activeTheme].rimColor,
  THEME_PALETTES[activeTheme].rimIntensity
);
rimLight.position.set(16, 12, 14);
scene.add(rimLight);

// ============================================================================
// 5. SHARED ARCHITECTURAL, NATURE & VOLUMETRIC MATERIALS
// ============================================================================
const streetCobbleMat = new THREE.MeshStandardMaterial({
  color: THEME_PALETTES[activeTheme].cobbleTint.clone(),
  map: streetCobblePBR.map,
  roughnessMap: streetCobblePBR.roughnessMap,
  normalMap: streetCobblePBR.normalMap,
  normalScale: new THREE.Vector2(0.38, 0.38),
  roughness: 0.44,
  metalness: 0.12,
  envMapIntensity: 1.02
});

const boulevardCobbleMat = new THREE.MeshStandardMaterial({
  color: activeTheme === 'light' ? THEME_PALETTES.light.cobbleTint.clone() : new THREE.Color('#3b4e5e'),
  map: boulevardCobblePBR.map,
  roughnessMap: boulevardCobblePBR.roughnessMap,
  normalMap: boulevardCobblePBR.normalMap,
  normalScale: new THREE.Vector2(0.36, 0.36),
  roughness: 0.44,
  metalness: 0.12,
  envMapIntensity: 0.56
});

const stoneMat = new THREE.MeshStandardMaterial({
  color: THEME_PALETTES[activeTheme].stoneTint.clone(),
  map: stonePBR.map,
  roughnessMap: stonePBR.roughnessMap,
  normalMap: stonePBR.normalMap,
  normalScale: new THREE.Vector2(0.40, 0.40),
  roughness: 0.78,
  metalness: 0.05,
  envMapIntensity: 0.72
});

const titaniumMat = new THREE.MeshStandardMaterial({
  color: 0x3b4852,
  roughnessMap: brushedMetalTex,
  roughness: 0.32,
  metalness: 0.86,
  envMapIntensity: 1.32
});

const darkMonolithMat = new THREE.MeshStandardMaterial({
  color: 0x162228,
  roughness: 0.42,
  metalness: 0.34,
  envMapIntensity: 1.0
});

const brushedBrassMat = new THREE.MeshStandardMaterial({
  color: 0xd9a857,
  roughnessMap: brushedMetalTex,
  roughness: 0.30,
  metalness: 0.90,
  envMapIntensity: 1.4
});

const agedBronzeMat = new THREE.MeshStandardMaterial({
  color: 0x453b31,
  roughnessMap: brushedMetalTex,
  roughness: 0.44,
  metalness: 0.78,
  envMapIntensity: 1.05
});

const forgedIronMat = new THREE.MeshStandardMaterial({
  color: 0x181c20,
  roughness: 0.54,
  metalness: 0.78
});

const rubberMat = new THREE.MeshStandardMaterial({
  color: 0x0e1014,
  roughness: 0.88,
  metalness: 0.08
});

// Lush Emerald Nature Materials (Evergreen Pines, Ferns, Hanging Ivy, Moss!)
const barkMat = new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.92, metalness: 0.02 });
const pineDarkMat = new THREE.MeshStandardMaterial({ color: 0x11362a, roughness: 0.82, metalness: 0.04, envMapIntensity: 0.6 });
const pineMidMat = new THREE.MeshStandardMaterial({ color: 0x1b4d3b, roughness: 0.78, metalness: 0.04, envMapIntensity: 0.65 });
const pineBrightMat = new THREE.MeshStandardMaterial({ color: 0x26654c, roughness: 0.74, metalness: 0.05, envMapIntensity: 0.72 });
const ivyMat = new THREE.MeshStandardMaterial({ color: 0x1d5840, roughness: 0.68, metalness: 0.06, envMapIntensity: 0.85, side: THREE.DoubleSide });
const mossMat = new THREE.MeshStandardMaterial({ color: 0x21593f, roughness: 0.88, metalness: 0.02 });

function createVolumetricBeamMaterial(hexColor, opacity = 0.14) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float facing = abs(dot(normalize(vNormalView), normalize(vViewPos)));
        float edgeSoft = pow(facing, 2.5);
        float lenFade = smoothstep(0.0, 0.62, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        gl_FragColor = vec4(uColor, edgeSoft * lenFade * uOpacity);
      }
    `
  });
}

const swayingFoliage = [];

// Async Nano Banana Photorealistic PBR Map Upgrades (seamlessly enhance instant procedural base maps!)
const texLoader = new THREE.TextureLoader();
const deferredTexStarts = [];
let allowSecondaryTextures = false;
function flushSecondaryTextures() {
  if (allowSecondaryTextures) return;
  allowSecondaryTextures = true;
  while (deferredTexStarts.length > 0) deferredTexStarts.shift()();
}
function loadRepeatTex(url, isColor, repeatX, repeatY, flipY = true, immediate = false) {
  return new Promise((resolve, reject) => {
    const startLoad = () => {
      texLoader.load(
        url,
        (t) => {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.flipY = flipY;
          if (repeatX !== null) t.repeat.set(repeatX, repeatY);
          t.anisotropy = maxAniso;
          if (isColor) t.colorSpace = THREE.SRGBColorSpace;
          t.needsUpdate = true;
          queueTextureUpload(t);
          resolve(t);
        },
        undefined,
        reject
      );
    };
    if (immediate || allowSecondaryTextures) startLoad();
    else deferredTexStarts.push(startLoad);
  });
}

// Stream Nano Banana mossy stone masonry & wet mossy paver PBR maps onto terrace, viaduct & Side Street!
Promise.all([
  loadRepeatTex('assets/classics-v2/tex/solstice_moss_pavers.webp', true, 7, 6.5),
  loadRepeatTex('assets/classics-v2/tex/solstice_moss_pavers-n.webp', false, 7, 6.5),
  loadRepeatTex('assets/classics-v2/tex/solstice_moss_pavers-r.webp', false, 7, 6.5)
]).then(([m, n, r]) => {
  streetCobbleMat.map = m;
  streetCobbleMat.normalMap = n;
  streetCobbleMat.roughnessMap = r;
  streetCobbleMat.normalScale.set(0.62, 0.62);
  streetCobbleMat.roughness = 0.42;
  streetCobbleMat.needsUpdate = true;

  // Clone cleanly for highway-scale scrolling viaduct cobbles (2.2x finer repeat!)
  const bm = m.clone(); bm.repeat.set(7.0, 62); bm.needsUpdate = true;
  const bn = n.clone(); bn.repeat.set(7.0, 62); bn.needsUpdate = true;
  const br = r.clone(); br.repeat.set(7.0, 62); br.needsUpdate = true;
  boulevardCobbleMat.map = bm;
  boulevardCobbleMat.normalMap = bn;
  boulevardCobbleMat.roughnessMap = br;
  boulevardCobbleMat.normalScale.set(0.58, 0.58);
  boulevardCobbleMat.needsUpdate = true;
  boulevardCobblePBR.map = bm;
  boulevardCobblePBR.normalMap = bn;
  boulevardCobblePBR.roughnessMap = br;

  // Tailored bridge-scale flagstone mortar texture for the sweeping curved cliffside viaduct deck!
  const vm = m.clone(); vm.repeat.set(2.2, 3.2); vm.needsUpdate = true;
  const vn = n.clone(); vn.repeat.set(2.2, 3.2); vn.needsUpdate = true;
  const vr = r.clone(); vr.repeat.set(2.2, 3.2); vr.needsUpdate = true;
  viaductDeckMat.map = vm;
  viaductDeckMat.normalMap = vn;
  viaductDeckMat.roughnessMap = vr;
  viaductDeckMat.normalScale.set(0.68, 0.68);
  viaductDeckMat.roughness = 0.46;
  viaductDeckMat.needsUpdate = true;
  if (typeof scheduleDriveDeltaPrewarm === 'function') scheduleDriveDeltaPrewarm();
}).catch(() => {});

const viaductDeckMat = streetCobbleMat.clone();
const pilasterStoneMat = stoneMat.clone();

Promise.all([
  loadRepeatTex('assets/temple-v2/tex/mossy_stone_trim.webp', true, 2.2, 1.8),
  loadRepeatTex('assets/temple-v2/tex/mossy_stone_trim-n.webp', false, 2.2, 1.8),
  loadRepeatTex('assets/temple-v2/tex/mossy_stone_trim-r.webp', false, 2.2, 1.8)
]).then(([m, n, r]) => {
  stoneMat.map = m;
  stoneMat.normalMap = n;
  stoneMat.roughnessMap = r;
  stoneMat.normalScale.set(0.75, 0.75);
  stoneMat.roughness = 0.84;
  stoneMat.needsUpdate = true;

  // Unstretched vertical ashlar UV repeat for tall corner pilasters!
  const pm = m.clone(); pm.repeat.set(0.55, 2.4); pm.needsUpdate = true;
  const pn = n.clone(); pn.repeat.set(0.55, 2.4); pn.needsUpdate = true;
  const pr = r.clone(); pr.repeat.set(0.55, 2.4); pr.needsUpdate = true;
  pilasterStoneMat.map = pm;
  pilasterStoneMat.normalMap = pn;
  pilasterStoneMat.roughnessMap = pr;
  pilasterStoneMat.normalScale.set(0.75, 0.75);
  pilasterStoneMat.roughness = 0.84;
  pilasterStoneMat.needsUpdate = true;
}).catch(() => {});

// ============================================================================
// 6. EXPANDING RAINDROP RIPPLE PUDDLE SHADER + MOONLIT VALLEY LAKE SHADER
// ============================================================================
const puddleUniforms = {
  uTime: { value: 0 },
  uDeepColor: { value: THEME_PALETTES[activeTheme].puddleDeep.clone() },
  uSkyColor: { value: THEME_PALETTES[activeTheme].puddleSky.clone() },
  uMoonColor: { value: THEME_PALETTES[activeTheme].puddleMoon.clone() }
};

function createRainPuddleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: puddleUniforms,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyColor;
      uniform vec3 uMoonColor;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec2 rainRipples(vec2 p, float t) {
        vec2 cell = floor(p);
        vec2 f = fract(p);
        vec2 grad = vec2(0.0);
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 o = vec2(float(x), float(y));
            vec2 id = cell + o;
            float h = hash21(id);
            float phase = fract(t * (0.52 + h * 0.42) + h * 7.13);
            vec2 center = o + vec2(0.2 + 0.6 * hash21(id + 13.7), 0.2 + 0.6 * hash21(id + 29.3));
            vec2 d = f - center;
            float dist = length(d);
            float rad = phase * 0.72;
            float ring = exp(-pow((dist - rad) * 16.0, 2.0)) * (1.0 - phase) * (1.0 - phase);
            float wave = sin((dist - rad) * 32.0) * ring;
            grad += (d / max(0.001, dist)) * wave;
          }
        }
        return grad;
      }

      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float ang = atan(c.y, c.x);
        float wobble = 0.14 * sin(ang * 3.0 + 0.8) + 0.08 * cos(ang * 5.0 - 1.4);
        float mask = 1.0 - smoothstep(0.60, 0.98, length(c) + wobble);
        if (mask < 0.01) discard;

        vec2 p = vWorldPos.xz;
        vec2 rip = rainRipples(p * 1.28, uTime);
        vec3 N = normalize(vec3(rip.x * 0.26, 1.0, rip.y * 0.26));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 2.8);

        vec3 col = mix(uDeepColor, uSkyColor, 0.34 + fresnel * 0.62);

        // Luminous silver-cyan moon reflection shimmering across puddle
        vec3 L = normalize(vec3(-0.18, 0.65, -0.74));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 44.0);
        col += uMoonColor * (spec * 0.65 + length(rip) * 0.24);

        // Warm DeLorean headlight & taillight glimmer
        float carRefl = exp(-pow((p.x + 1.2) * 0.36, 2.0)) * exp(-pow((p.y + 1.4) * 0.32, 2.0));
        col += vec3(0.96, 0.82, 0.62) * carRefl * 0.34;

        gl_FragColor = vec4(col, mask * (0.62 + fresnel * 0.28));
      }
    `
  });
}

// ============================================================================
// 7. VAST INFINITE OPEN-WORLD LANDSCAPE (SHARED BY OVERLOOK, SIDE STREET & DRIVE!)
// ============================================================================
const vistaGroup = new THREE.Group();
scene.add(vistaGroup);

// 7A. Shimmering Moonlit Valley Lake far below in the canyon (y = -13m)
const valleyLakeUniforms = {
  uTime: { value: 0 },
  uDeep: { value: new THREE.Color('#091923') },
  uMoonGlint: { value: new THREE.Color('#b6eaf5') }
};
const valleyLake = new THREE.Mesh(
  new THREE.PlaneGeometry(340, 260),
  new THREE.ShaderMaterial({
    uniforms: valleyLakeUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uMoonGlint;
      varying vec3 vWorldPos;
      void main() {
        vec2 p = vWorldPos.xz;
        float w = sin(p.x * 0.35 + uTime * 0.8) * cos(p.y * 0.28 - uTime * 0.6);
        // Long silver-teal moon reflection path stretching across the misty canyon lake!
        float moonTrack = exp(-pow((p.x + 12.0 + w * 2.5) * 0.055, 2.0)) * smoothstep(-10.0, -90.0, p.y);
        float shimmer = 0.55 + 0.45 * sin(p.y * 1.4 - uTime * 2.2 + p.x * 0.5);
        vec3 col = mix(uDeep, vec3(0.14, 0.30, 0.38), smoothstep(-20.0, -140.0, p.y));
        col += uMoonGlint * moonTrack * shimmer * 0.58;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
);
valleyLake.rotation.x = -Math.PI * 0.5;
valleyLake.position.set(0, -13.5, -110);
vistaGroup.add(valleyLake);

// 7B. 4 Layered Multi-Ridge Glacial Alpine Mountain Ranges (Hyrule / Pacific Northwest Horizon Panorama!)
const alpineRangeUniforms = {
  uMistColor: { value: THEME_PALETTES[activeTheme].fog.clone() },
  uMoonDir: { value: MOON_POS.clone().normalize() },
  uRimColor: { value: new THREE.Color('#86d2de') },
  uMistRimColor: { value: new THREE.Color('#f7dfb4') },
  uThemeBlend: { value: themeBlend }
};

function smoothFbm(x, z, seed) {
  // Domain-warped smooth multi-octave glacial mountain massif (ZERO sharp geometric triangle spikes!)
  const wx = x + 0.55 * Math.sin(z * 0.72 + seed * 1.1) + 0.28 * Math.cos(x * 0.54 - seed * 0.7);
  const wz = z + 0.45 * Math.cos(x * 0.66 - seed * 0.9);
  let sum = 0, amp = 0.52, freq = 1.0;
  for (let o = 0; o < 5; o++) {
    const s = seed * 1.43 + o * 17.7;
    const waveA = Math.sin(wx * freq + s) * Math.cos(wz * freq * 0.82 - s * 0.55);
    const waveB = Math.sin((wx * 0.78 + wz * 0.62) * freq * 1.37 + s * 1.7);
    const smoothBand = 0.5 + 0.5 * (waveA * 0.62 + waveB * 0.38);
    // Gentle rounded glacial ridge crest (soft power curve — never a razor needle cone!)
    const roundedRidge = Math.pow(smoothBand, 1.35) * 0.72 + (1.0 - Math.pow(Math.abs(waveA), 1.45)) * 0.28;
    sum += roundedRidge * amp;
    freq *= 1.96;
    amp *= 0.46;
  }
  return sum;
}

function buildAlpineRange(zPos, width, depth, maxH, baseHex, peakHex, mistStrength, seed, yBase = -15.8) {
  const segsX = IS_MOBILE ? 104 : 180;
  const segsZ = IS_MOBILE ? 20 : 32;
  const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / (width * 0.5);
    const nz = Math.max(0, 1.0 - Math.abs(z) / (depth * 0.5));
    // Broad glacial valley saddle directly framing the full moon, god rays & curved stone viaduct!
    const valleyNotch = 1.0 - 0.58 * Math.exp(-Math.pow((nx + 0.06) * 2.55, 2.0));
    // Natural rolling mountain massifs rising symmetrically toward both canyon flanks without solitary needle cones
    const flankLift = 0.44 + 0.56 * Math.sin(Math.min(1.0, Math.abs(nx)) * Math.PI * 0.68);
    const massif = smoothFbm(x * 0.017, z * 0.024, seed);
    const detail = smoothFbm(x * 0.044, z * 0.048, seed + 13.5) * 0.18;
    const edgeTaper = Math.pow(nz, 0.78);
    const h = Math.max(0, (massif * 0.88 + detail) * maxH * valleyNotch * flankLift * edgeTaper);
    pos.setY(i, yBase + h);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(baseHex) },
      uPeakColor: { value: new THREE.Color(peakHex) },
      uMistColor: alpineRangeUniforms.uMistColor,
      uMoonDir: alpineRangeUniforms.uMoonDir,
      uRimColor: alpineRangeUniforms.uRimColor,
      uMistRimColor: alpineRangeUniforms.uMistRimColor,
      uThemeBlend: alpineRangeUniforms.uThemeBlend,
      uMistStrength: { value: mistStrength },
      uYBase: { value: yBase },
      uMaxH: { value: maxH }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uPeakColor;
      uniform vec3 uMistColor;
      uniform vec3 uMoonDir;
      uniform vec3 uRimColor;
      uniform vec3 uMistRimColor;
      uniform float uThemeBlend;
      uniform float uMistStrength;
      uniform float uYBase;
      uniform float uMaxH;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uMoonDir);
        float hNorm = clamp((vWorldPos.y - uYBase) / max(1.0, uMaxH), 0.0, 1.0);
        float slope = clamp(N.y, 0.0, 1.0);

        // Deep Pacific Northwest forested alpine lower slopes -> rugged granite flanks -> moon-silvered high crests!
        vec3 nightCol = mix(uBaseColor, uPeakColor, smoothstep(0.16, 0.80, hNorm));
        float snowCrest = smoothstep(0.62, 0.94, hNorm) * smoothstep(0.55, 0.92, slope);
        nightCol = mix(nightCol, vec3(0.46, 0.64, 0.72), snowCrest * 0.42);

        vec3 mistCol = mix(vec3(0.28, 0.40, 0.42), vec3(0.60, 0.68, 0.70), smoothstep(0.12, 0.86, hNorm));
        mistCol = mix(mistCol, vec3(0.86, 0.87, 0.84), snowCrest * 0.45);
        vec3 col = mix(nightCol, mistCol, uThemeBlend * 0.82);

        // Sculpted lunar / golden-hour directional ridge relief + atmospheric blue-gold rim glow!
        float ndl = max(0.0, dot(N, L));
        float fres = pow(1.0 - max(0.0, dot(N, V)), 2.8);
        col *= (0.46 + 0.82 * ndl);
        vec3 activeRim = mix(uRimColor, uMistRimColor, uThemeBlend);
        col += activeRim * fres * (0.24 + 0.56 * hNorm) * mix(1.0, 0.78, uThemeBlend);

        // Layered valley canyon mist + aerial blue-gold depth perspective separating every ridge!
        float valleyMist = smoothstep(0.38, -0.04, hNorm) * 0.82;
        float dist = length(cameraPosition - vWorldPos);
        float aerial = clamp(1.0 - exp(-dist * 0.0062 * uMistStrength), 0.0, 0.84);
        vec3 horizonFog = mix(uMistColor, mix(uMistColor, activeRim, 0.24), smoothstep(0.42, 0.95, hNorm));
        col = mix(col, horizonFog, clamp(max(valleyMist, aerial), 0.0, 0.88));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, zPos);
  vistaGroup.add(mesh);
  return mesh;
}

buildAlpineRange(-54,  230, 44,  24, '#081e1a', '#163834', 0.65, 11, -15.8); // Near forested emerald gorge ridge
buildAlpineRange(-96,  320, 58,  46, '#0e2930', '#25525d', 0.90, 29, -15.8); // Mid rolling misty conifer ridge
buildAlpineRange(-148, 420, 74,  84, '#163848', '#3e6e82', 1.12, 47, -15.8); // High alpine granite sierra
buildAlpineRange(-214, 540, 88, 114, '#1f475c', '#5a8c9e', 1.35, 71, -15.8); // Distant towering glacial peaks!

// Subtle distant highland lantern lights nestled along the misty valley ridges (depth & scale without primitive sticks!)
[
  [-36, 1.2, -52], [-31, 0.6, -54], [26, 2.8, -60], [32, 1.5, -56], [42, 4.2, -74], [-46, 3.6, -72]
].forEach(([lx, ly, lz]) => {
  const sp = createSoftGlowSprite(244, 198, 120, 0.44, 64);
  sp.position.set(lx, ly, lz);
  sp.scale.set(2.4, 2.4, 1);
  vistaGroup.add(sp);
});

// ============================================================================
// 8. FOREGROUND: OPEN CLIFFSIDE OVERLOOK TERRACE & SWEEPING VIADUCT (COURTYARD)
// ============================================================================
const courtyardGroup = new THREE.Group();
scene.add(courtyardGroup);

function addBox(parent, w, h, d, x, y, z, mat, receive = true, cast = false) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.receiveShadow = receive;
  m.castShadow = cast;
  parent.add(m);
  return m;
}

// Wet mossy cobblestone cliffside terrace cantilevered out over the canyon (ZERO BACK WALL!)
const terraceFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 22), streetCobbleMat);
terraceFloor.rotation.x = -Math.PI * 0.5;
terraceFloor.position.set(1.2, 0, -1.2);
terraceFloor.receiveShadow = true;
courtyardGroup.add(terraceFloor);

// Baked Dappled Canopy Sunlight + Architectural Contact AO Shadow Overlay (gives Mist mode deep, painterly tree shade!)
const dappledShadowMat = new THREE.MeshBasicMaterial({
  map: createDappledTerraceShadowTex(512),
  transparent: true,
  opacity: activeTheme === 'light' ? 0.72 : 0.24,
  blending: THREE.MultiplyBlending,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1
});
const dappledShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 22), dappledShadowMat);
dappledShadowPlane.rotation.x = -Math.PI * 0.5;
dappledShadowPlane.position.set(1.2, 0.011, -1.2);
courtyardGroup.add(dappledShadowPlane);

// Massive cliff stone foundation dropping straight down beneath the terrace into the mist
addBox(courtyardGroup, 24.4, 14, 22.4, 1.2, -7.05, -1.2, stoneMat, false, false);

// Sweeping Multi-Arch Carved Stone Viaduct with flagstone mortar paving & warm edge-lantern glow!
const viaductGroup = new THREE.Group();
courtyardGroup.add(viaductGroup);
const viaductLanternMat = new THREE.MeshBasicMaterial({ color: 0xffd280 });
const viaductPoolCanvas = document.createElement('canvas');
viaductPoolCanvas.width = 64;
viaductPoolCanvas.height = 64;
const vpCtx = viaductPoolCanvas.getContext('2d');
const vpGrad = vpCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
vpGrad.addColorStop(0.0, 'rgba(255, 206, 118, 0.48)');
vpGrad.addColorStop(0.5, 'rgba(244, 178, 76, 0.16)');
vpGrad.addColorStop(1.0, 'rgba(220, 150, 58, 0.0)');
vpCtx.fillStyle = vpGrad;
vpCtx.fillRect(0, 0, 64, 64);
const viaductPoolTex = new THREE.CanvasTexture(viaductPoolCanvas);
viaductPoolTex.colorSpace = THREE.SRGBColorSpace;
const viaductPoolMat = new THREE.MeshBasicMaterial({
  map: viaductPoolTex,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  opacity: 0.78
});
for (let i = 0; i < 9; i++) {
  const t = i / 8;
  const vz = -15.0 - i * 8.4;
  const vx = -3.8 - Math.pow(t, 1.38) * 14.5;
  const yaw = 0.15 + t * 0.28;

  const seg = new THREE.Group();
  seg.position.set(vx, -0.25 - t * 1.5, vz);
  seg.rotation.y = yaw;

  // Paved mossy flagstone road deck + carved stone parapets with coping ledges + viaduct piers!
  addBox(seg, 5.6, 0.55, 8.8, 0, 0, 0, viaductDeckMat, true, false);
  addBox(seg, 0.34, 0.74, 8.8, -2.65, 0.58, 0, stoneMat, false, false);
  addBox(seg, 0.34, 0.74, 8.8,  2.65, 0.58, 0, stoneMat, false, false);
  addBox(seg, 0.42, 0.09, 8.8, -2.65, 0.96, 0, titaniumMat, false, false);
  addBox(seg, 0.42, 0.09, 8.8,  2.65, 0.96, 0, titaniumMat, false, false);
  addBox(seg, 1.35, 14.5, 1.55, 0, -7.4, -4.1, stoneMat, false, false);

  // Slim carved stone edge-lantern pedestals & deck light pools guiding the eye gracefully into the mountain pass!
  if (i % 2 === 0) {
    [-2.65, 2.65].forEach((bx) => {
      addBox(seg, 0.22, 0.16, 0.22, bx, 1.08, 0, stoneMat, false, false);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.15), viaductLanternMat);
      lens.position.set(bx, 1.25, 0);
      seg.add(lens);
      addBox(seg, 0.26, 0.05, 0.26, bx, 1.37, 0, stoneMat, false, false);
      const bGlow = createSoftGlowSprite(250, 206, 126, 0.54, 64);
      bGlow.position.set(bx, 1.26, 0);
      bGlow.scale.set(1.85, 1.85, 1);
      seg.add(bGlow);
      const deckPool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.6), viaductPoolMat);
      deckPool.rotation.x = -Math.PI * 0.5;
      deckPool.position.set(bx > 0 ? 1.55 : -1.55, 0.295, 0);
      seg.add(deckPool);
    });
  }
  viaductGroup.add(seg);
}

// Low Waist-High Open Stone Balustrade along the North & West Cliff Edges (100% OPEN SIGHTLINES!)
function addOpenBalustrade(parent, x1, z1, x2, z2) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const cx = (x1 + x2) * 0.5;
  const cz = (z1 + z2) * 0.5;
  const ang = Math.atan2(x2 - x1, z2 - z1);
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.rotation.y = ang;

  // Low stone plinth + open top coping rail (waist height = 0.84m -> sky & valley totally unobstructed!)
  addBox(g, 0.42, 0.24, len, 0, 0.12, 0, stoneMat, true, true);
  addBox(g, 0.46, 0.11, len, 0, 0.82, 0, stoneMat, true, true);
  addBox(g, 0.06, 0.04, len, -0.22, 0.86, 0, titaniumMat, false, false); // quiet-future titanium edge trim

  const postCount = Math.max(2, Math.floor(len / 1.45));
  for (let i = 0; i <= postCount; i++) {
    const pz = (i / postCount - 0.5) * (len - 0.3);
    const isMajor = i === 0 || i === postCount || i % 3 === 0;
    addBox(g, isMajor ? 0.36 : 0.14, 0.56, isMajor ? 0.36 : 0.14, 0, 0.50, pz, stoneMat, true, true);
  }
  parent.add(g);
}

// Open North cliff overlook rail (gap at x = -6.5..-1.5 where the DeLorean aims out toward the sweeping viaduct!)
addOpenBalustrade(courtyardGroup, -10.4, -11.6, -6.4, -11.6);
addOpenBalustrade(courtyardGroup, -1.2, -11.6, 5.2, -11.6);
// Open West cliff edge balustrade
addOpenBalustrade(courtyardGroup, -10.4, 6.5, -10.4, -11.6);

// Subtle brushed-titanium guide strips inlaid flush in wet cobbles pointing toward the open viaduct
[-3.2, -0.6].forEach((rx) => {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 18), titaniumMat);
  rail.position.set(rx, 0.007, -3.0);
  courtyardGroup.add(rail);
});

// Live Raindrop-Splash Reflecting Puddles (catching moonlight, emerald pines, Side Street neon & DeLorean headlights!)
const puddleMat = createRainPuddleMaterial();
[
  [-0.2, 0.016, 0.6, 7.6, 5.4, 0.12],
  [4.8, 0.016, -4.2, 4.6, 5.2, -0.15],
  [-4.6, 0.016, -3.5, 4.4, 4.2, 0.3],
  [8.65, 0.016, -8.35, 3.6, 4.8, -0.06], // Lush Side Street mirror puddle beneath bronze door & Kasuga lantern!
  [-1.9, 0.016, -3.9, 5.2, 6.2, 0.24]    // Wet mirror sheen right around & under the parked DeLorean!
].forEach(([x, y, z, w, d, rot]) => {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), puddleMat);
  p.userData.skipWireframe = true;
  p.rotation.x = -Math.PI * 0.5;
  p.rotation.z = rot;
  p.position.set(x, y, z);
  courtyardGroup.add(p);
});

// Quiet-Future Brushed-Titanium Bollards with soft moonlight-warm slits flanking the overlook drive mouth
const bollardGlowMat = new THREE.MeshBasicMaterial({ color: 0xe6be6a });
[
  [-6.2, -11.2],
  [-1.3, -11.2],
  [-6.8, -4.5],
  [4.6, -2.5]
].forEach(([bx, bz]) => {
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.86, 12), titaniumMat);
  b.position.set(bx, 0.43, bz);
  b.castShadow = true;
  courtyardGroup.add(b);
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.24, 0.17), bollardGlowMat);
  slit.position.set(bx, 0.62, bz);
  courtyardGroup.add(slit);
});

// Blender 4.5 Hero Vegetation & Lantern Placement Anchors (ZERO low-poly geometric cones or blobs!)
// Overlook cliffside Alpine Spruce placements: [x, y, z, scale, rotY]
const OVERLOOK_SPRUCE_PLACEMENTS = [
  [-11.8, -2.6, -5.0, 0.90, 0.4],
  [-13.4, -4.4, -12.2, 1.08, 1.8],
  [-10.2, -5.8, -16.8, 0.96, 3.1],
  [-15.2, -3.2, 1.4, 1.00, 2.2],
  [-14.6, -5.2, -18.8, 1.12, 0.7],
  [-12.2, -2.2, -1.8, 0.88, 3.9],
  [2.2, -7.2, -16.2, 0.92, 0.9],
  [5.4, -6.4, -18.5, 1.02, 4.1],
  [7.4, -5.8, -15.6, 0.94, 2.5],
  [-6.8, -7.6, -20.5, 1.06, 5.2],
  [-0.8, -8.0, -21.5, 0.92, 1.6],
  [14.4, -2.2, -4.2, 0.98, 1.3],
  [13.6, -3.8, -14.0, 1.08, 2.9],
  [15.8, -2.8, -9.2, 1.04, 4.8],
  [9.2, -6.2, -18.2, 0.96, 0.5],
  [11.6, -5.2, -19.8, 1.06, 3.4]
];

// Overlook gnarled framing courtyard tree anchors: [x, y, z, scale, rotY]
const OVERLOOK_OAK_PLACEMENTS = [
  [-10.6, -1.0, -9.8, 0.64, 0.9],
  [-11.2, -0.8, -3.6, 0.58, 4.2],
  [-13.0, -2.2, -15.4, 0.70, 2.4],
  [-8.6, -2.8, -14.8, 0.56, 1.5],
  [3.6, -3.4, -14.6, 0.54, 3.1],
  [6.8, -2.6, -13.4, 0.60, 0.4],
  [8.4, -3.4, -17.2, 0.68, -0.8],
  [13.2, -0.8, -12.6, 0.64, -1.4]
];

// Overlook Japanese Maple accents overhanging terrace flanks (cast lush dappled canopy shadows!): [x, y, z, scale, rotY]
const OVERLOOK_MAPLE_PLACEMENTS = [
  [-9.8, -0.35, -7.4, 0.92, 0.6],
  [9.4, -0.25, -2.4, 0.88, -1.8],
  [5.8, -1.4, -13.0, 0.84, 2.2]
];

// Overlook & Side Street Carved Mossy Kasuga Stone Lantern placements: [x, y, z, scale, rotY]
const KASUGA_LANTERN_PLACEMENTS = [
  [-6.65, 0.0, -10.85, 0.92, 0.4],
  [9.65, 0.0, -5.85, 0.96, -0.45]
];

const blenderNatureGroup = new THREE.Group();
courtyardGroup.add(blenderNatureGroup);

// Restrained Warm Architectural Overlook Lamp (Left flank only — keeps moonlight palette cool emerald-silver!)
const streetLampLights = [];
const lampCones = [];
function addOverlookLamp(x, z, armDirX = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 4.9, 10), forgedIronMat);
  pole.position.y = 2.45;
  pole.castShadow = true;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.055, 0.055), titaniumMat);
  arm.position.set(armDirX * 0.52, 4.85, 0);
  g.add(arm);
  const bulb = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xfbe8be, side: THREE.DoubleSide })
  );
  bulb.rotation.x = Math.PI * 0.5;
  bulb.position.set(armDirX * 0.98, 4.80, 0);
  g.add(bulb);
  const halo = createSoftGlowSprite(240, 210, 148, 0.48);
  halo.position.set(armDirX * 0.98, 4.74, 0);
  halo.scale.set(2.1, 2.1, 1);
  g.add(halo);

  const coneMat = createVolumetricBeamMaterial(0xdbe8df, 0.11);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.7, 24, 1, true), coneMat);
  cone.position.set(armDirX * 0.98, 2.4, 0);
  g.add(cone);
  lampCones.push(coneMat);

  const pl = new THREE.PointLight(0xe5c88c, THEME_PALETTES[activeTheme].lampIntensity, 14.5, 1.6);
  pl.position.set(x + armDirX * 0.98, 4.5, z);
  courtyardGroup.add(pl);
  streetLampLights.push(pl);
  courtyardGroup.add(g);
}
addOverlookLamp(-9.6, -6.2, 1);

// ============================================================================
// 9. OPEN-AIR CLIFFSIDE SIDE STREET ("02 SIDE STREET" / data-view="alley")
// LEFT SIDE = 100% OPEN TO MOONLIT EMERALD VALLEY, PINES & GOD RAYS!
// RIGHT SIDE = IVY-DRAPED STONE FACADE, BRONZE DOOR & 3D BENT-GLASS SIGN TUBES!
// ============================================================================
const sideStreetGroup = new THREE.Group();
courtyardGroup.add(sideStreetGroup);

// Right-flank architectural stone gallery facade (x = 11.4, running z = -4.0 to -12.6, FACING WEST onto open cliff!)
// Corner stone pier at z = -4.0 cleanly shields the 3D bent-glass sign tubes from the Overlook camera!
addBox(sideStreetGroup, 1.2, 6.4, 9.0, 11.45, 3.2, -8.3, stoneMat, true, true);
// Stone cornice overhang + subtle brushed brass drip trim
addBox(sideStreetGroup, 2.0, 0.44, 9.4, 11.10, 6.2, -8.3, stoneMat, true, true);
addBox(sideStreetGroup, 0.08, 0.07, 9.4, 10.12, 5.98, -8.3, brushedBrassMat, false, false);
// Substantial mossy stone corner wing at South end (unstretched vertical stone UV!)
addBox(sideStreetGroup, 1.45, 6.2, 0.92, 10.75, 3.1, -3.95, pilasterStoneMat, true, true);
addBox(sideStreetGroup, 0.78, 6.2, 0.78, 10.75, 3.1, -12.55, pilasterStoneMat, true, true);

// Blender 4.5 Climbing Ivy anchor container (draped organically over cornice & door stone!)
const sideStreetIvyAnchor = new THREE.Group();
sideStreetGroup.add(sideStreetIvyAnchor);

// Architectural Paneled Weathered-Bronze Speakeasy Door (facing WEST onto the open moonlit promenade!)
const doorCenterZ = -8.6;
const doorFaceX = 10.84;

const doorBronzeMat = new THREE.MeshStandardMaterial({
  color: 0x5c4734,
  roughnessMap: brushedMetalTex,
  roughness: 0.34,
  metalness: 0.82,
  envMapIntensity: 1.35
});
const doorPanelInsetMat = new THREE.MeshStandardMaterial({
  color: 0x35291e,
  roughnessMap: brushedMetalTex,
  roughness: 0.44,
  metalness: 0.74,
  envMapIntensity: 1.1
});
const doorMoldingMat = new THREE.MeshStandardMaterial({
  color: 0x8d714e,
  roughnessMap: brushedMetalTex,
  roughness: 0.34,
  metalness: 0.84,
  envMapIntensity: 1.35
});
const doorKickplateMat = new THREE.MeshStandardMaterial({
  color: 0x6e563b,
  roughnessMap: brushedMetalTex,
  roughness: 0.54, // Satin weathered patina prevents harsh specular orb glare near the floor light!
  metalness: 0.72,
  envMapIntensity: 0.85
});

// Stone threshold step
addBox(sideStreetGroup, 0.72, 0.14, 1.96, 10.50, 0.07, doorCenterZ, stoneMat, true, false);
// Forged-iron outer doorframe + slim brushed-brass inner reveal trim
addBox(sideStreetGroup, 0.28, 0.15, 1.72, doorFaceX - 0.04, 2.66, doorCenterZ, forgedIronMat, true, false);
addBox(sideStreetGroup, 0.28, 2.60, 0.15, doorFaceX - 0.04, 1.36, doorCenterZ - 0.78, forgedIronMat, true, false);
addBox(sideStreetGroup, 0.28, 2.60, 0.15, doorFaceX - 0.04, 1.36, doorCenterZ + 0.78, forgedIronMat, true, false);
addBox(sideStreetGroup, 0.05, 0.04, 1.46, doorFaceX - 0.15, 2.57, doorCenterZ, brushedBrassMat, false, false);
addBox(sideStreetGroup, 0.05, 2.46, 0.04, doorFaceX - 0.15, 1.35, doorCenterZ - 0.70, brushedBrassMat, false, false);
addBox(sideStreetGroup, 0.05, 2.46, 0.04, doorFaceX - 0.15, 1.35, doorCenterZ + 0.70, brushedBrassMat, false, false);

// Heavy architectural bronze door slab + cleanly staggered upper/lower panels (ZERO coplanar rail z-fighting!)
addBox(sideStreetGroup, 0.12, 2.46, 1.38, doorFaceX - 0.01, 1.36, doorCenterZ, doorBronzeMat, true, true);
[
  [1.88, 0.82, 0.96],
  [0.85, 0.72, 0.96]
].forEach(([py, ph, pw]) => {
  // Raised molding frame sits strictly proud of door slab (west face = doorFaceX - 0.094)
  addBox(sideStreetGroup, 0.024, ph + 0.07, pw + 0.07, doorFaceX - 0.082, py, doorCenterZ, doorMoldingMat, false, false);
  // Dark bronze inset panel sits cleanly 8mm in front of molding outer lip with zero shared edges
  addBox(sideStreetGroup, 0.012, ph - 0.03, pw - 0.03, doorFaceX - 0.096, py, doorCenterZ, doorPanelInsetMat, false, false);
});
// Satin-patina brushed bronze kickplate along door bottom
addBox(sideStreetGroup, 0.018, 0.20, 1.28, doorFaceX - 0.080, 0.25, doorCenterZ, doorKickplateMat, false, false);

// Sliding brass peep-slit + hammered handle + crisp 2cm full-width amber door-bottom slit + soft floor light-fan decal!
addBox(sideStreetGroup, 0.036, 0.10, 0.32, doorFaceX - 0.108, 1.94, doorCenterZ, brushedBrassMat, false, false);
const peepGlowMat = new THREE.MeshBasicMaterial({ color: 0xf7ca72 });
const peepSlit = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.040), peepGlowMat);
peepSlit.rotation.y = -Math.PI * 0.5;
peepSlit.position.set(doorFaceX - 0.128, 1.94, doorCenterZ);
sideStreetGroup.add(peepSlit);

addBox(sideStreetGroup, 0.028, 0.28, 0.075, doorFaceX - 0.088, 1.24, doorCenterZ + 0.50, brushedBrassMat, false, false);
const handleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.19, 10), brushedBrassMat);
handleGrip.position.set(doorFaceX - 0.148, 1.24, doorCenterZ + 0.50);
sideStreetGroup.add(handleGrip);

// Crisp 2cm warm amber emissive slit running cleanly across the full bottom edge of the speakeasy door!
const doorThresholdGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(1.34, 0.022),
  new THREE.MeshBasicMaterial({ color: 0xffc660 })
);
doorThresholdGlow.rotation.y = -Math.PI * 0.5;
doorThresholdGlow.position.set(doorFaceX - 0.092, 0.151, doorCenterZ);
sideStreetGroup.add(doorThresholdGlow);

// Wide soft horizontal warm-amber floor light-fan decal spilling seamlessly across the stone step & wet flagstones!
const doorFanCanvas = document.createElement('canvas');
doorFanCanvas.width = 256;
doorFanCanvas.height = 256;
const dfCtx = doorFanCanvas.getContext('2d');
const dfGrad = dfCtx.createRadialGradient(236, 128, 8, 192, 128, 175);
dfGrad.addColorStop(0.00, 'rgba(255, 198, 92, 0.58)');
dfGrad.addColorStop(0.26, 'rgba(248, 174, 68, 0.30)');
dfGrad.addColorStop(0.62, 'rgba(232, 146, 46, 0.10)');
dfGrad.addColorStop(1.00, 'rgba(220, 124, 34, 0.0)');
dfCtx.fillStyle = dfGrad;
dfCtx.fillRect(0, 0, 256, 256);
const doorFanTex = new THREE.CanvasTexture(doorFanCanvas);
doorFanTex.colorSpace = THREE.SRGBColorSpace;
const doorFanMat = new THREE.MeshBasicMaterial({
  map: doorFanTex,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  opacity: 0.85
});
const doorStepFan = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.72), doorFanMat);
doorStepFan.rotation.x = -Math.PI * 0.5;
doorStepFan.position.set(10.48, 0.144, doorCenterZ);
sideStreetGroup.add(doorStepFan);

const doorFlagstoneFan = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.35), doorFanMat);
doorFlagstoneFan.rotation.x = -Math.PI * 0.5;
doorFlagstoneFan.position.set(9.18, 0.025, doorCenterZ);
sideStreetGroup.add(doorFlagstoneFan);

const doorSpillLight = new THREE.PointLight(0xf0a83e, 0.0, 4.2, 1.85);
doorSpillLight.position.set(doorFaceX - 0.92, 0.24, doorCenterZ);
sideStreetGroup.add(doorSpillLight);

// Warm Promenade Lantern Light & Soft Glow centered at the Carved Mossy Kasuga Stone Lantern!
const lanternHalo = createSoftGlowSprite(244, 198, 114, 0.72);
lanternHalo.position.set(9.65, 1.48, -5.85);
lanternHalo.scale.set(1.9, 1.9, 1);
sideStreetGroup.add(lanternHalo);

const alleyLanternLight = new THREE.PointLight(0xebb556, THEME_PALETTES[activeTheme].alleyLantern, 12.0, 1.6);
alleyLanternLight.position.set(9.55, 1.56, -5.85);
sideStreetGroup.add(alleyLanternLight);

// Subtle warm candlelight glow on the West Overlook Kasuga Stone Lantern too
const westLanternHalo = createSoftGlowSprite(242, 194, 112, 0.56);
westLanternHalo.position.set(-6.65, 1.42, -10.85);
westLanternHalo.scale.set(1.6, 1.6, 1);
courtyardGroup.add(westLanternHalo);
const westLanternLight = new THREE.PointLight(0xeab458, 2.4, 8.5, 1.7);
westLanternLight.position.set(-6.65, 1.48, -10.85);
courtyardGroup.add(westLanternLight);

// ----------------------------------------------------------------------------
// 9B. TRUE 3D BENT-GLASS TUBEGEOMETRY SIGN LETTERS ON IVY-CLAD STONE!
// Mounted directly on the West-facing stone facade above the bronze door (NO BOX!)
// ----------------------------------------------------------------------------
const NEON_GLYPHS = {
  G: { w: 0.74, strokes: [[[0.70, 0.80], [0.56, 0.96], [0.34, 1.0], [0.12, 0.88], [0.02, 0.56], [0.04, 0.24], [0.22, 0.04], [0.50, 0.02], [0.70, 0.16], [0.72, 0.46], [0.42, 0.46]]] },
  E: { w: 0.62, strokes: [[[0.60, 0.98], [0.06, 0.98], [0.06, 0.02], [0.62, 0.02]], [[0.08, 0.50], [0.50, 0.50]]] },
  M: { w: 0.84, strokes: [[[0.04, 0.02], [0.04, 0.98], [0.42, 0.28], [0.80, 0.98], [0.80, 0.02]]] },
  I: { w: 0.22, strokes: [[[0.11, 0.02], [0.11, 0.98]]] },
  N: { w: 0.70, strokes: [[[0.05, 0.02], [0.05, 0.98], [0.65, 0.02], [0.65, 0.98]]] },
  '4': { w: 0.68, strokes: [[[0.52, 0.02], [0.52, 0.98], [0.04, 0.34], [0.66, 0.34]]] },
  O: { w: 0.74, strokes: [[[0.37, 1.0], [0.14, 0.92], [0.03, 0.64], [0.03, 0.34], [0.15, 0.08], [0.37, 0.0], [0.60, 0.08], [0.71, 0.34], [0.71, 0.64], [0.59, 0.92], [0.37, 1.0]]] }
};

const neonTubeGroup = new THREE.Group();
// Mounted directly on the ivy-clad West-facing stone facade above the bronze door!
neonTubeGroup.position.set(doorFaceX - 0.02, 3.12, doorCenterZ);
neonTubeGroup.rotation.y = -Math.PI * 0.5;
sideStreetGroup.add(neonTubeGroup);

const neonCoreSteadyMat = new THREE.MeshBasicMaterial({ color: 0xeef9ff });
const neonGlowSteadyMat = new THREE.MeshBasicMaterial({ color: 0x189cff, transparent: true, opacity: 0.44, blending: THREE.AdditiveBlending, depthWrite: false });
const neonHaloSteadyMat = new THREE.MeshBasicMaterial({ color: 0x0077ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });

const neonCoreFlickMat = new THREE.MeshBasicMaterial({ color: 0xeef9ff });
const neonGlowFlickMat = new THREE.MeshBasicMaterial({ color: 0x189cff, transparent: true, opacity: 0.46, blending: THREE.AdditiveBlending, depthWrite: false });
const neonHaloFlickMat = new THREE.MeshBasicMaterial({ color: 0x0077ff, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending, depthWrite: false });

const neonSteadySprites = [];
const neonFlickSprites = [];

function build3DNeonTubes() {
  const tokens = [
    { ch: 'G', flick: false }, { ch: 'E', flick: false }, { ch: 'M', flick: false },
    { ch: 'I', flick: false }, { ch: 'N', flick: false }, { ch: 'I', flick: false },
    { ch: ' ', flick: false, gap: 0.42 }, { ch: '4', flick: true }
  ];

  const letterH = 0.28;
  const letterGap = 0.18;
  const tubeZ = 0.076;

  let totalUnitW = 0;
  tokens.forEach((tk, idx) => {
    if (tk.ch === ' ') totalUnitW += tk.gap;
    else {
      totalUnitW += NEON_GLYPHS[tk.ch].w;
      if (idx < tokens.length - 1 && tokens[idx + 1].ch !== ' ') totalUnitW += letterGap;
    }
  });
  const totalWorldW = totalUnitW * letterH;
  let cursorX = -totalWorldW * 0.5;

  // Letters pin directly into the weathered mossy stone via recessed endpoint standoff pins (zero dark crossbar dash!)
  let prevEnd = null;
  tokens.forEach((tk, idx) => {
    if (tk.ch === ' ') {
      cursorX += tk.gap * letterH;
      prevEnd = null;
      return;
    }
    const glyph = NEON_GLYPHS[tk.ch];
    const coreMat = tk.flick ? neonCoreFlickMat : neonCoreSteadyMat;
    const glowMat = tk.flick ? neonGlowFlickMat : neonGlowSteadyMat;
    const haloMat = tk.flick ? neonHaloFlickMat : neonHaloSteadyMat;

    glyph.strokes.forEach((pts) => {
      const worldPts = pts.map(([px, py]) => new THREE.Vector3(
        cursorX + px * letterH,
        (py - 0.5) * letterH,
        tubeZ
      ));
      let curve;
      if (pts.length >= 6) {
        curve = new THREE.CatmullRomCurve3(worldPts, false, 'catmullrom', 0.42);
      } else {
        const cp = new THREE.CurvePath();
        for (let i = 0; i < worldPts.length - 1; i++) cp.add(new THREE.LineCurve3(worldPts[i], worldPts[i + 1]));
        curve = cp;
      }
      const segs = Math.max(12, worldPts.length * 7);
      const coreMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, 0.009, 8, false), coreMat);
      const glowMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, 0.022, 8, false), glowMat);
      const haloMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(10, Math.floor(segs * 0.6)), 0.045, 6, false), haloMat);
      coreMesh.castShadow = glowMesh.castShadow = haloMesh.castShadow = false;
      neonTubeGroup.add(coreMesh, glowMesh, haloMesh);

      // Ultra-slim translucent slate glass-standoff pins tucked behind letter endpoints (ZERO dark rubber dashes!)
      [worldPts[0], worldPts[worldPts.length - 1]].forEach((ep) => {
        const pin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0026, 0.0032, 0.068, 6),
          new THREE.MeshBasicMaterial({ color: 0x2a455a, transparent: true, opacity: 0.48 })
        );
        pin.rotation.x = Math.PI * 0.5;
        pin.position.set(ep.x, ep.y, 0.034);
        pin.castShadow = false;
        neonTubeGroup.add(pin);
      });
      prevEnd = worldPts[worldPts.length - 1];
    });

    const sp = createSoftGlowSprite(34, 158, 255, tk.flick ? 0.36 : 0.32, 64);
    sp.position.set(cursorX + glyph.w * letterH * 0.5, 0, 0.04);
    sp.scale.set(0.45, 0.45, 1);
    neonTubeGroup.add(sp);
    if (tk.flick) neonFlickSprites.push(sp);
    else neonSteadySprites.push(sp);

    cursorX += glyph.w * letterH;
    if (idx < tokens.length - 1 && tokens[idx + 1].ch !== ' ') cursorX += letterGap * letterH;
  });
}
build3DNeonTubes();

// Localized kyber-sapphire bounce light illuminating the dark emerald ivy, top bronze doorframe & wet cobbles!
const neonAlleyLight = new THREE.PointLight(0x28a8ff, 0.0, 6.4, 1.7);
neonAlleyLight.position.set(doorFaceX - 0.55, 3.08, doorCenterZ);
sideStreetGroup.add(neonAlleyLight);

// Soft sapphire floor reflection sheen beneath the side-street bent-glass sign
const neonFloorPoolMat = createRoadBounceDecal(48, 172, 255, 0.36, 0.14, 0.68);
const neonFloorPool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.9), neonFloorPoolMat);
neonFloorPool.userData.skipWireframe = true;
neonFloorPool.rotation.x = -Math.PI * 0.5;
neonFloorPool.position.set(8.65, 0.023, doorCenterZ - 0.15);
sideStreetGroup.add(neonFloorPool);

// Generous invisible Raycaster hitbox over the Side Street promenade, lantern & bronze door
const alleyHitbox = new THREE.Mesh(
  new THREE.BoxGeometry(3.8, 4.8, 7.0),
  new THREE.MeshBasicMaterial({ visible: false })
);
alleyHitbox.position.set(9.8, 2.2, -8.2);
sideStreetGroup.add(alleyHitbox);

// ============================================================================
// 10. ICONIC BRUSHED-STEEL DELOREAN (PARKED POISED FOR ADVENTURE + DRIVEABLE!)
// ============================================================================
const carGroup = new THREE.Group();
scene.add(carGroup);

// Parked on the wet mossy cliffside terrace, angled outward toward the sweeping stone viaduct & moonlit valley!
const PARKED_CAR_POS = new THREE.Vector3(-1.85, 0.01, -3.55);
const PARKED_CAR_ROT_Y = 0.24; // nose aimed gracefully toward the sweeping viaduct & moonlit mountain pass!

const fallbackCarGroup = new THREE.Group();
fallbackCarGroup.visible = false; // Never show boxy placeholder during normal load; only used if GLB download fails!
const fbBody = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 4.25), titaniumMat);
fbBody.position.set(0, 0.54, 0);
fbBody.castShadow = true;
fallbackCarGroup.add(fbBody);
const fbCabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 1.95), darkMonolithMat);
fbCabin.position.set(0, 0.96, 0.15);
fbCabin.castShadow = true;
fallbackCarGroup.add(fbCabin);
carGroup.add(fallbackCarGroup);

const headLightL = new THREE.SpotLight(0xfff4dd, 5.8, 28, 0.50, 0.68, 1.35);
headLightL.position.set(-0.68, 0.72, -2.05);
headLightL.target.position.set(-1.05, 0.0, -13.0);
carGroup.add(headLightL);
carGroup.add(headLightL.target);

const headLightR = new THREE.SpotLight(0xfff4dd, 5.8, 28, 0.50, 0.68, 1.35);
headLightR.position.set(0.68, 0.72, -2.05);
headLightR.target.position.set(1.05, 0.0, -13.0);
carGroup.add(headLightR);
carGroup.add(headLightR.target);

const headConeMat = createVolumetricBeamMaterial(0xf5eedb, 0.16);
[-0.66, 0.66].forEach((hx) => {
  const c = new THREE.Mesh(new THREE.ConeGeometry(1.45, 8.8, 20, 1, true), headConeMat);
  c.rotation.x = Math.PI * 0.5 + 0.04;
  c.position.set(hx, 0.58, -6.4);
  carGroup.add(c);

  const flare = createSoftGlowSprite(255, 242, 214, 0.58, 64);
  flare.position.set(hx, 0.72, -2.14);
  flare.scale.set(0.82, 0.60, 1);
  carGroup.add(flare);
});

const tailGlowLight = new THREE.PointLight(0xe63628, 2.75, 7.2, 1.75);
tailGlowLight.position.set(0, 0.74, 2.35);
carGroup.add(tailGlowLight);

// Sculpted macro studio catchlights tightly scoped to the DeLorean stainless steel & gullwing louvers!
const carMoonCatchLight = new THREE.PointLight(0xbbe6ff, 2.35, 5.4, 1.85);
carMoonCatchLight.position.set(-1.35, 2.15, -0.45);
carGroup.add(carMoonCatchLight);
const carWarmRimLight = new THREE.PointLight(0xffcb82, 1.35, 4.8, 1.95);
carWarmRimLight.position.set(1.55, 1.25, 1.45);
carGroup.add(carWarmRimLight);

// Tri-Color Wet Road Bounce Decals: crisp white headlight cone ahead + rich crimson taillight road glow behind!
function createRoadBounceDecal(r, g, b, innerA, midA, power = 1.0) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
  gr.addColorStop(0.0, `rgba(${r},${g},${b},${innerA})`);
  gr.addColorStop(0.42, `rgba(${r},${g},${b},${midA})`);
  gr.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: power
  });
}

const headRoadBounceMat = createRoadBounceDecal(246, 240, 224, 0.44, 0.18, 0.82);
const headRoadBounce = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 11.5), headRoadBounceMat);
headRoadBounce.rotation.x = -Math.PI * 0.5;
headRoadBounce.position.set(0, 0.024, -7.2);
carGroup.add(headRoadBounce);

const tailRoadBounceMat = createRoadBounceDecal(248, 42, 34, 0.62, 0.24, 0.88);
const tailRoadBounce = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.6), tailRoadBounceMat);
tailRoadBounce.rotation.x = -Math.PI * 0.5;
tailRoadBounce.position.set(0, 0.025, 2.95);
carGroup.add(tailRoadBounce);

// Twin Electric-Blue / Cyan Rear-Vent Boost Plumes + Live Electric-Blue Road Reflection Pool!
const boostPlumeUniforms = {
  uTime: { value: 0 },
  uIntensity: { value: 0 }
};
const boostOuterMat = new THREE.ShaderMaterial({
  uniforms: boostPlumeUniforms,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      vUv = uv;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uIntensity;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      // Cone tip is vUv.y = 1, vent base is vUv.y = 0 (rotated +Z so flame shoots rearward)
      float along = clamp(vUv.y, 0.0, 1.0);
      float pulse = 0.84 + 0.16 * sin(uTime * 52.0 - along * 14.0) * cos(uTime * 31.0 + along * 9.0);
      float lenFade = smoothstep(0.0, 0.14, along) * pow(1.0 - along, 1.55);
      float fres = pow(abs(dot(normalize(vNormal), normalize(vView))), 0.65);
      vec3 col = mix(vec3(0.45, 0.90, 1.0), vec3(0.06, 0.44, 1.0), along);
      float a = lenFade * fres * pulse * uIntensity * 0.95;
      gl_FragColor = vec4(col * 1.45, a);
    }
  `
});
const boostCoreMat = new THREE.ShaderMaterial({
  uniforms: boostPlumeUniforms,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: boostOuterMat.vertexShader,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uIntensity;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      float along = clamp(vUv.y, 0.0, 1.0);
      float pulse = 0.88 + 0.12 * sin(uTime * 68.0 - along * 18.0);
      float lenFade = smoothstep(0.0, 0.10, along) * pow(1.0 - along, 2.0);
      vec3 col = mix(vec3(0.95, 0.99, 1.0), vec3(0.32, 0.86, 1.0), along);
      gl_FragColor = vec4(col * 1.75, lenFade * pulse * uIntensity);
    }
  `
});

const boostPlumeGroup = new THREE.Group();
boostPlumeGroup.visible = false;
carGroup.add(boostPlumeGroup);
const boostOuterCones = [];
const boostCoreCones = [];
[-0.46, 0.46].forEach((vx) => {
  const outerGeo = new THREE.ConeGeometry(0.19, 2.45, 16, 1, true);
  outerGeo.translate(0, 1.225, 0);
  outerGeo.rotateX(Math.PI * 0.5);
  const outer = new THREE.Mesh(outerGeo, boostOuterMat);
  outer.position.set(vx, 0.64, 2.10);
  boostPlumeGroup.add(outer);
  boostOuterCones.push(outer);

  const coreGeo = new THREE.ConeGeometry(0.085, 1.38, 12, 1, true);
  coreGeo.translate(0, 0.69, 0);
  coreGeo.rotateX(Math.PI * 0.5);
  const core = new THREE.Mesh(coreGeo, boostCoreMat);
  core.position.set(vx, 0.64, 2.12);
  boostPlumeGroup.add(core);
  boostCoreCones.push(core);

  const ventFlare = createSoftGlowSprite(96, 214, 255, 0.92, 64);
  ventFlare.position.set(vx, 0.64, 2.16);
  ventFlare.scale.set(0.82, 0.72, 1);
  boostPlumeGroup.add(ventFlare);
});
const boostRoadBounceMat = createRoadBounceDecal(48, 184, 255, 0.72, 0.30, 0.0);
const boostRoadBounce = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.2), boostRoadBounceMat);
boostRoadBounce.rotation.x = -Math.PI * 0.5;
boostRoadBounce.position.set(0, 0.026, 3.65);
carGroup.add(boostRoadBounce);

const boostRoadLight = new THREE.PointLight(0x36b8ff, 0.0, 9.5, 1.65);
boostRoadLight.position.set(0, 0.68, 3.10);
carGroup.add(boostRoadLight);

// Subtle wispy idle exhaust vapor rising gently behind the DeLorean when parked on Overlook (0 MPH -> fades out in Drive!)
const idleVaporGroup = new THREE.Group();
carGroup.add(idleVaporGroup);
const vaporPuffTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(208, 228, 240, 0.34)');
  g.addColorStop(0.55, 'rgba(180, 206, 224, 0.14)');
  g.addColorStop(1.0, 'rgba(160, 190, 210, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const idleVaporPuffs = [];
for (let i = 0; i < 12; i++) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: vaporPuffTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.22
    })
  );
  const side = i % 2 === 0 ? -0.44 : 0.44;
  idleVaporGroup.add(sp);
  idleVaporPuffs.push({ sprite: sp, side, phase: i / 12 });
}

const carContactShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(2.68, 5.15),
  new THREE.MeshBasicMaterial({
    map: createSoftRadialShadowTex(128),
    transparent: true,
    opacity: 0.86,
    depthWrite: false
  })
);
carContactShadow.rotation.x = -Math.PI * 0.5;
carContactShadow.position.set(0, 0.028, 0.02);
carGroup.add(carContactShadow);

const carHitbox = new THREE.Mesh(
  new THREE.BoxGeometry(2.5, 1.7, 4.8),
  new THREE.MeshBasicMaterial({ visible: false })
);
carHitbox.position.set(0, 0.80, 0);
carGroup.add(carHitbox);

carGroup.position.copy(PARKED_CAR_POS);
carGroup.rotation.y = PARKED_CAR_ROT_Y;

const carWheels = [];
let carModelLoaded = false;
let carCompiled = false;
let carShadowDirty = false;
let overlookWaveReady = 0;
// Portrait phones only see DeLorean + Alpine Spruces in the opening frame (saves ~2.8 MB on mobile first load!)
const OVERLOOK_WAVE_TOTAL = IS_MOBILE_PORTRAIT ? 1 : 4;
let secondaryStreamsStarted = false;
let gpuPrewarmStarted = false;
let gpuPrewarmDone = false;

function updateWave1Progress() {
  const done = (carCompiled ? 1 : 0) + Math.min(overlookWaveReady, OVERLOOK_WAVE_TOTAL);
  const ratio = 0.28 + (done / (OVERLOOK_WAVE_TOTAL + 1)) * 0.68;
  const label = !carCompiled
    ? 'Loading DeLorean & trees…'
    : (overlookWaveReady < OVERLOOK_WAVE_TOTAL ? 'Placing valley evergreens…' : 'Warming shaders…');
  loader.setProgress(ratio, label);
}

deloreanLoadPromise
  .then((gltf) => {
    const model = gltf.scene;
    model.position.set(0, 0, 0);
    model.updateMatrixWorld(true);
    const carBox = new THREE.Box3().setFromObject(model);
    if (Number.isFinite(carBox.min.y)) {
      model.position.y = -carBox.min.y;
    }
    model.traverse((child) => {
      if (child.isMesh && child.material) {
        child.castShadow = true;
        child.receiveShadow = true;
        const m = child.material;
        const name = (m.name || child.name || '').toLowerCase();
        if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05) {
          if (m.emissive.b > m.emissive.r * 1.4 && m.emissive.g > 0.4) {
            m.emissive.setHex(0x45b8ff);
            m.emissiveIntensity = 0.88;
          } else {
            m.emissiveIntensity = Math.min(m.emissiveIntensity || 1.1, 1.35);
          }
        }
        if (m.isMeshStandardMaterial) {
          // Disable expensive full-scene KHR_materials_transmission offscreen pass on DeLorean window/lens glass
          // (they already use alphaMode BLEND + envMap reflections — cuts draw calls & shader compiles in HALF!)
          if ('transmission' in m && m.transmission > 0) {
            m.transmission = 0;
            m.thickness = 0;
            if (name.includes('window')) {
              m.transparent = true;
              m.opacity = Math.max(m.opacity ?? 0.35, 0.42);
            }
          }
          if (name.includes('window') || name.includes('glas')) {
            m.roughness = 0.09;
            m.envMapIntensity = 1.35;
          } else if (name.includes('wheel') || name.includes('tire') || name.includes('grille') || name.includes('engine')) {
            m.roughness = Math.max(m.roughness ?? 0.62, 0.56);
            m.envMapIntensity = 0.55;
          } else {
            m.roughness = 0.21;
            m.metalness = 0.93;
            m.normalMap = rainBeadPBR.normalMap;
            m.normalScale = new THREE.Vector2(0.44, 0.44);
            m.roughnessMap = rainBeadPBR.roughnessMap;
            m.envMapIntensity = 1.72;
            // Macro wet rain-bead clearcoat glint + anisotropic brushed-stainless Fresnel rim + grounded lower-sill AO!
            m.onBeforeCompile = (shader) => {
              shader.vertexShader = shader.vertexShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vCarWorldPos;\nvarying vec3 vCarWorldNormal;')
                .replace(
                  '#include <begin_vertex>',
                  '#include <begin_vertex>\nvCarWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCarWorldNormal = normalize(mat3(modelMatrix) * objectNormal);'
                );
              shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vCarWorldPos;\nvarying vec3 vCarWorldNormal;')
                .replace(
                  '#include <dithering_fragment>',
                  `float sillAO = mix(0.64, 1.0, smoothstep(0.06, 0.56, vCarWorldPos.y));
                   vec3 cV = normalize(vViewPosition);
                   vec3 cN = normalize(vNormal);
                   float ndvCar = max(0.0, abs(dot(cN, cV)));
                   float rimPop = pow(1.0 - ndvCar, 2.8);
                   // Crisp wet raindrop clearcoat highlight catching the silver full moon overhead!
                   float upWet = smoothstep(0.08, 0.78, vCarWorldNormal.y);
                   vec3 moonH = normalize(cV + normalize((viewMatrix * vec4(-0.18, 0.65, -0.74, 0.0)).xyz));
                   float beadSpec = pow(max(0.0, dot(cN, moonH)), 84.0) * (0.38 + 0.62 * upWet);
                   vec3 wetClearcoat = vec3(0.74, 0.92, 1.0) * (beadSpec * 0.58) + vec3(0.56, 0.78, 0.92) * rimPop * 0.24;
                   gl_FragColor.rgb = gl_FragColor.rgb * sillAO + wetClearcoat;
                   #include <dithering_fragment>`
                );
            };
            m.customProgramCacheKey = () => 'delorean_wet_rainbead_stainless_v2';
          }
        }
      }
      if (child.name && child.name.startsWith('BTTF_Wheel_')) {
        carWheels.push(child);
      }
    });
    // Pre-upload DeLorean PBR maps & pre-compile custom brushed-steel shaders BEFORE lifting the loader curtain!
    uploadObjectTextures(model);
    fallbackCarGroup.visible = false;
    carGroup.add(model);
    carModelLoaded = true;
    carShadowDirty = true;
    updateWave1Progress();
    const compilePromise = typeof renderer.compileAsync === 'function'
      ? renderer.compileAsync(carGroup, camera, scene).catch(() => { try { renderer.compile(carGroup, camera, scene); } catch {} })
      : Promise.resolve().then(() => { try { renderer.compile(carGroup, camera, scene); } catch {} });
    compilePromise.finally(() => {
      carCompiled = true;
      carShadowDirty = true;
      updateWave1Progress();
      if (typeof scheduleDriveDeltaPrewarm === 'function') scheduleDriveDeltaPrewarm();
    });
  })
  .catch(() => {
    fallbackCarGroup.visible = true;
    carCompiled = true;
    updateWave1Progress();
  });

// ============================================================================
// 11. OPEN-AIR MOONLIT ELEVATED COBBLESTONE VIADUCT (DRIVE MODE — NO TUNNEL!)
// ============================================================================
const boulevardGroup = new THREE.Group();
boulevardGroup.visible = false;
scene.add(boulevardGroup);

const roadLength = 190;
const blvdRoad = new THREE.Mesh(new THREE.PlaneGeometry(14.0, roadLength), boulevardCobbleMat);
blvdRoad.rotation.x = -Math.PI * 0.5;
blvdRoad.position.set(0, 0, -72);
blvdRoad.receiveShadow = true;
boulevardGroup.add(blvdRoad);

// Live Planar Mirrored Wet-Road Reflections + Scrolling Puddle Noise (Active ONLY in Drive Mode — 60 FPS locked!)
const driveReflectW = IS_MOBILE ? 192 : 384;
const driveReflectH = IS_MOBILE ? 108 : 216;
const driveReflectRT = new THREE.WebGLRenderTarget(driveReflectW, driveReflectH, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  depthBuffer: true
});
driveReflectRT.texture.colorSpace = THREE.SRGBColorSpace;
const driveReflectCam = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.3, 320);

const driveReflectUniforms = {
  uReflectTex: { value: driveReflectRT.texture },
  uReflectMatrix: { value: new THREE.Matrix4() },
  uScrollZ: { value: 0 },
  uTime: { value: 0 },
  uThemeBlend: { value: themeBlend }
};
const driveReflectMat = new THREE.ShaderMaterial({
  uniforms: driveReflectUniforms,
  transparent: true,
  depthWrite: false,
  vertexShader: /* glsl */ `
    uniform mat4 uReflectMatrix;
    varying vec4 vReflClip;
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vReflClip = uReflectMatrix * wp;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D uReflectTex;
    uniform float uScrollZ;
    uniform float uTime;
    uniform float uThemeBlend;
    varying vec4 vReflClip;
    varying vec3 vWorldPos;

    float h21(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 34.5);
      return fract(p.x * p.y);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
        mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    void main() {
      vec2 ruv = (vReflClip.xy / max(0.0001, vReflClip.w)) * 0.5 + 0.5;
      if (ruv.x < 0.0 || ruv.x > 1.0 || ruv.y < 0.0 || ruv.y > 1.0) discard;

      // Scrolling wet-cobble puddle mask + subtle micro-ripple distortion aligned 1:1 with viaduct speed!
      vec2 roadUv = vec2(vWorldPos.x * 0.36, (vWorldPos.z - uScrollZ) * 0.17);
      float p1 = vnoise(roadUv);
      float p2 = vnoise(roadUv * 2.4 + vec2(5.1, 2.7));
      float puddleMask = smoothstep(0.18, 0.78, p1 * 0.65 + p2 * 0.35);

      // Fine cobblestone mortar normal ripple softening reflections into realistic wet asphalt/stone streaks
      float ripX = (vnoise(vec2(vWorldPos.x * 4.2, (vWorldPos.z - uScrollZ) * 1.9)) - 0.5) * 0.011;
      float ripY = (vnoise(vec2(vWorldPos.x * 2.8, (vWorldPos.z - uScrollZ) * 4.5 + uTime * 0.6)) - 0.5) * 0.018;
      vec2 sUv = clamp(ruv + vec2(ripX, ripY), vec2(0.003), vec2(0.997));

      // 3-tap soft vertical anisotropic wet-road reflection streak!
      vec3 c0 = texture2D(uReflectTex, sUv).rgb;
      vec3 c1 = texture2D(uReflectTex, clamp(sUv + vec2(0.0, 0.013), vec2(0.003), vec2(0.997))).rgb;
      vec3 c2 = texture2D(uReflectTex, clamp(sUv - vec2(0.0, 0.013), vec2(0.003), vec2(0.997))).rgb;
      vec3 refl = c0 * 0.48 + (c1 + c2) * 0.26;

      vec3 V = normalize(cameraPosition - vWorldPos);
      float fresnel = pow(1.0 - max(0.0, V.y), 2.6);
      float distFade = smoothstep(138.0, 14.0, length(cameraPosition - vWorldPos));
      float edgeFade = smoothstep(7.0, 5.9, abs(vWorldPos.x));
      float reflLum = max(refl.r, max(refl.g, refl.b));
      // Gate night reflection alpha by luminance so dark matte gantry housings never smudge wet stone,
      // while moonlit sky, taillights, electric-blue plumes, sodium lamps & backlit BEVELEZ.AI gleam cleanly!
      float lumGate = mix(smoothstep(0.20, 0.42, reflLum), 1.0, uThemeBlend);
      float alpha = clamp((0.20 + 0.58 * fresnel) * (0.48 + 0.52 * puddleMask) * distFade * edgeFade * mix(1.0, 0.62, uThemeBlend) * lumGate, 0.0, 0.82);
      alpha = clamp(alpha + smoothstep(0.40, 0.95, reflLum) * 0.28 * distFade, 0.0, 0.88);
      gl_FragColor = vec4(refl * 1.24, alpha);
    }
  `
});
const driveReflectOverlay = new THREE.Mesh(new THREE.PlaneGeometry(13.8, roadLength), driveReflectMat);
driveReflectOverlay.rotation.x = -Math.PI * 0.5;
driveReflectOverlay.position.set(0, 0.014, -72);
boulevardGroup.add(driveReflectOverlay);

// Low open carved stone viaduct balustrades on BOTH sides (100% open to the giant moon, god rays & emerald pines!)
[-7.25, 7.25].forEach((sx) => {
  addBox(boulevardGroup, 0.52, 0.82, roadLength, sx, 0.41, -72, stoneMat, true, false);
  addBox(boulevardGroup, 0.10, 0.08, roadLength, sx > 0 ? 6.98 : -6.98, 0.84, -72, titaniumMat, false, false);
});

const laneStripeMat = new THREE.MeshBasicMaterial({ color: 0x9cb4b8, transparent: true, opacity: 0.36 });
// High-contrast discrete sodium-gold streetlight pools (4.4m x 7.2m) that flash rhythmically against deep blue road shadow!
const roadPoolCanvas = document.createElement('canvas');
roadPoolCanvas.width = 128;
roadPoolCanvas.height = 128;
const rpCtx = roadPoolCanvas.getContext('2d');
const rpGrad = rpCtx.createRadialGradient(64, 64, 2, 64, 64, 60);
rpGrad.addColorStop(0.00, 'rgba(255, 212, 122, 0.84)');
rpGrad.addColorStop(0.28, 'rgba(248, 184, 82, 0.44)');
rpGrad.addColorStop(0.60, 'rgba(224, 148, 52, 0.12)');
rpGrad.addColorStop(0.86, 'rgba(196, 122, 38, 0.02)');
rpGrad.addColorStop(1.00, 'rgba(180, 110, 32, 0.0)');
rpCtx.fillStyle = rpGrad;
rpCtx.fillRect(0, 0, 128, 128);
const roadPoolTex = new THREE.CanvasTexture(roadPoolCanvas);
roadPoolTex.colorSpace = THREE.SRGBColorSpace;
const roadPoolMat = new THREE.MeshBasicMaterial({
  map: roadPoolTex,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  opacity: 0.94
});
const roadPoolGeo = new THREE.PlaneGeometry(4.4, 6.8);
const blvdBays = [];
const BAY_COUNT = 10;
const BAY_SPACING = 18.0;

const blvdTreeAnchors = [];
const reflectorAmberMat = new THREE.MeshBasicMaterial({ color: 0xffb84d });
const reflectorSilverMat = new THREE.MeshBasicMaterial({ color: 0xdaf0ff });
const reflectorPostGeo = new THREE.BoxGeometry(0.10, 0.54, 0.08);
const reflectorBeadGeo = new THREE.BoxGeometry(0.09, 0.05, 0.06);

// Refined Swiss-Industrial Backlit Diegetic Highway Gantry Sign ("BEVELEZ.AI  ·  88 MPH")
function createGantrySignTex() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c1118';
  ctx.fillRect(0, 0, 1024, 160);
  // Subtle Swiss hairline border & top brass architectural accent rule
  ctx.strokeStyle = 'rgba(214, 172, 92, 0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 1004, 140);
  ctx.fillStyle = '#d8a248';
  ctx.fillRect(10, 10, 1004, 6);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 54px "Space Grotesk", "Inter", -apple-system, sans-serif';
  ctx.fillStyle = '#f3f1ea';
  ctx.fillText('BEVELEZ.AI   ·   88 MPH', 512, 82);

  // Subtle corner status ticks
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(162, 206, 228, 0.78)';
  ctx.textAlign = 'left';
  ctx.fillText('VIADUCT 03', 38, 128);
  ctx.textAlign = 'right';
  ctx.fillText('OVERLOOK', 986, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}
const gantrySignTex = createGantrySignTex();
const gantrySignMat = new THREE.MeshStandardMaterial({
  map: gantrySignTex,
  emissive: new THREE.Color(0xffffff),
  emissiveMap: gantrySignTex,
  emissiveIntensity: 1.08,
  roughness: 0.34,
  metalness: 0.25
});
let bevelezGantryBay = null;

for (let i = 0; i < BAY_COUNT; i++) {
  const bay = new THREE.Group();
  bay.position.z = 16 - i * BAY_SPACING;

  // Flanking Blender 4.5 Emerald Alpine Spruce anchor points rising dramatically past the open viaduct edge!
  const slotL = new THREE.Group();
  slotL.position.set(-11.4 - (i % 2) * 1.8, -3.6, 0);
  slotL.scale.setScalar(0.84 + (i % 3) * 0.12);
  slotL.rotation.y = i * 1.7;
  bay.add(slotL);
  blvdTreeAnchors.push(slotL);

  const slotR = new THREE.Group();
  slotR.position.set(11.4 + ((i + 1) % 2) * 1.8, -3.6, -4.5);
  slotR.scale.setScalar(0.84 + ((i + 1) % 3) * 0.12);
  slotR.rotation.y = i * 2.3 + 0.9;
  bay.add(slotR);
  blvdTreeAnchors.push(slotR);

  // High-cadence low-profile amber/silver roadside reflector posts every 9m along both viaduct curbs!
  [0, -9.0].forEach((rz, rIdx) => {
    [-6.90, 6.90].forEach((rx) => {
      const post = new THREE.Mesh(reflectorPostGeo, forgedIronMat);
      post.position.set(rx, 0.27, rz);
      bay.add(post);
      const bead = new THREE.Mesh(reflectorBeadGeo, rIdx === 0 ? reflectorAmberMat : reflectorSilverMat);
      bead.position.set(rx + (rx < 0 ? 0.04 : -0.04), 0.48, rz + 0.02);
      bay.add(bead);
    });
  });

  // Subtle elegant open viaduct lamp posts (sky stays 100% open overhead!)
  [-7.25, 7.25].forEach((lx) => {
    const dir = lx < 0 ? 1 : -1;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 4.9, 6), forgedIronMat);
    pole.position.set(lx, 2.45, 0);
    bay.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.05, 0.05), titaniumMat);
    arm.position.set(lx + dir * 0.62, 4.85, 0);
    bay.add(arm);
    const halo = createSoftGlowSprite(238, 204, 132, 0.58, 64);
    halo.position.set(lx + dir * 1.18, 4.76, 0);
    halo.scale.set(2.6, 2.6, 1);
    bay.add(halo);
    // Volumetric sodium rain-mist beam cones on alternating viaduct lamps for cinematic rainy depth!
    if (i % 2 === 0) {
      const blvdConeMat = createVolumetricBeamMaterial(0xf2d39c, 0.075);
      const blvdCone = new THREE.Mesh(new THREE.ConeGeometry(2.15, 4.6, 14, 1, true), blvdConeMat);
      blvdCone.userData.skipWireframe = true;
      blvdCone.position.set(lx + dir * 1.18, 2.42, 0);
      bay.add(blvdCone);
      lampCones.push(blvdConeMat);
    }
    // Discrete high-contrast golden streetlight ellipse pool cleanly falling to 0 well before halfway between poles!
    const pool = new THREE.Mesh(roadPoolGeo, roadPoolMat);
    pool.rotation.x = -Math.PI * 0.5;
    pool.position.set(lx + dir * 2.15, 0.026, 0);
    bay.add(pool);
  });

  // Architectural Swiss-industrial overhead highway gantry ("BEVELEZ.AI · 88 MPH") scrolling periodically!
  if (i === 3) {
    bevelezGantryBay = bay;
    const gantry = new THREE.Group();
    gantry.position.set(0, 0, -4.5);
    // Twin stone plinth bases + brushed-titanium tapered vertical truss columns
    [-7.35, 7.35].forEach((gx) => {
      addBox(gantry, 0.92, 1.35, 1.05, gx, 0.68, 0, stoneMat, false, false);
      addBox(gantry, 0.34, 5.45, 0.42, gx, 3.85, 0, titaniumMat, false, false);
      addBox(gantry, 0.42, 0.14, 0.52, gx, 6.45, 0, forgedIronMat, false, false);
    });
    // Sleek overhead twin titanium horizontal truss chords + vertical architectural struts
    addBox(gantry, 15.1, 0.16, 0.34, 0, 6.45, 0, titaniumMat, false, false);
    addBox(gantry, 15.1, 0.14, 0.34, 0, 5.55, 0, titaniumMat, false, false);
    for (let sx = -6.0; sx <= 6.0; sx += 2.0) {
      addBox(gantry, 0.08, 0.88, 0.24, sx, 6.00, 0, forgedIronMat, false, false);
    }
    // Centered diegetic backlit Swiss-industrial sign panel + crisp downward linear light bar
    addBox(gantry, 7.75, 1.24, 0.18, 0, 5.95, 0.20, forgedIronMat, false, false);
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(7.55, 1.12), gantrySignMat);
    signFace.position.set(0, 5.95, 0.31);
    gantry.add(signFace);
    const gantryStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(7.35, 0.055),
      new THREE.MeshBasicMaterial({ color: 0xf6e6c4 })
    );
    gantryStrip.rotation.x = Math.PI * 0.5;
    gantryStrip.position.set(0, 5.31, 0.22);
    gantry.add(gantryStrip);
    bay.add(gantry);
  }

  // Subtle dashed lane markers
  [-2.3, 2.3].forEach((dx) => {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 3.6), laneStripeMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(dx, 0.02, 0);
    bay.add(dash);
  });

  boulevardGroup.add(bay);
  blvdBays.push(bay);
}

const blvdSweepLights = [
  new THREE.PointLight(0x98c2d6, 1.35, 16, 1.8),
  new THREE.PointLight(0x98c2d6, 1.35, 16, 1.8)
];
blvdSweepLights.forEach((l) => {
  l.position.set(0, 5.2, -10);
  boulevardGroup.add(l);
});

// Sculpted Blender 4.5 JDM Sports Coupes for Drive Mode Near-Miss streaks (ZERO boxy blocks!)
const TRAFFIC_LANES = [-3.9, 0.0, 3.9];
const trafficCars = [];
const trafficBodyMat = new THREE.MeshStandardMaterial({ color: 0x16202a, roughness: 0.24, metalness: 0.82, envMapIntensity: 1.3 });
const trafficGlassMat = new THREE.MeshStandardMaterial({ color: 0x091017, roughness: 0.10, metalness: 0.92 });
const trafficTailMat = new THREE.MeshBasicMaterial({ color: 0xf0382e });
const trafficHeadMat = new THREE.MeshBasicMaterial({ color: 0xfff0cc });

function createNoirTrafficCar() {
  const g = new THREE.Group();
  const fallback = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.44, 4.25), trafficBodyMat);
  body.position.y = 0.46;
  fallback.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.34, 1.85), trafficGlassMat);
  roof.position.set(0, 0.82, 0.18);
  fallback.add(roof);
  g.add(fallback);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.075, 0.05), trafficTailMat);
  tailBar.position.set(0, 0.68, 2.22);
  fallback.add(tailBar);
  const tailHalo = createSoftGlowSprite(242, 58, 48, 0.48, 64);
  tailHalo.position.set(0, 0.72, 2.26);
  tailHalo.scale.set(2.2, 0.85, 1);
  g.add(tailHalo);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.38, 4.75),
    new THREE.MeshBasicMaterial({ map: createSoftRadialShadowTex(128), transparent: true, opacity: 0.84, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.028;
  shadow.userData.skipWireframe = true;
  g.add(shadow);

  [-0.64, 0.64].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.08, 0.05), trafficHeadMat);
    hl.position.set(hx, 0.56, -2.18);
    fallback.add(hl);
  });
  boulevardGroup.add(g);
  return { mesh: g, fallback, lane: 0, speed: 18, passed: false, hit: false };
}

for (let i = 0; i < 6; i++) {
  const tc = createNoirTrafficCar();
  tc.lane = i % 3;
  tc.speed = 15 + (i % 3) * 3.5;
  tc.mesh.position.set(TRAFFIC_LANES[tc.lane], 0, -28 - i * 24);
  trafficCars.push(tc);
}

// ============================================================================
// 11B. BLENDER 4.5 AAA HERO ASSETS STREAMER (Emerald Spruces, Ivy, Lanterns, Coupes!)
// ============================================================================
let heroAssetsLoaded = 0;
const HERO_ASSETS_TOTAL = 6;

function loadGlbTex(url, isColor, immediate = false) {
  return loadRepeatTex(url, isColor, null, null, false, immediate);
}

// WAVE 1 (Visible Overlook Frame — streams right behind DeLorean behind the curtain for ZERO tree pop-in!)
// 1. Cycles-Verified Blender 4.5 Alpine Spruce (5,830-vert sculpted bough volume + 3,376 needle cards -> lush PNW evergreens!)
Promise.all([
  spruceLoadPromise,
  loadGlbTex(IS_MOBILE ? 'assets/wave1-v2/tex/alpine_spruce_bark-m.webp' : 'assets/wave1-v2/tex/alpine_spruce_bark.webp', true, true),
  IS_MOBILE ? Promise.resolve(null) : loadGlbTex('assets/wave1-v2/tex/alpine_spruce_bark-n.webp', false, true),
  loadGlbTex(IS_MOBILE ? 'assets/wave1-v2/tex/spruce_bough_atlas-m.webp' : 'assets/wave1-v2/tex/spruce_bough_atlas.webp', true, true),
  IS_MOBILE ? Promise.resolve(null) : loadGlbTex('assets/wave1-v2/tex/spruce_bough_atlas-n.webp', false, true)
]).then(([gltf, barkAlbedo, barkNorm, boughAlbedo, boughNorm]) => {
  gltf.scene.updateMatrixWorld(true);
  let barkGeo = null;
  let boughGeo = null;
  let whorlGeo = null;
  gltf.scene.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const mn = (child.material?.name || '').toLowerCase();
    const g = child.geometry.clone();
    g.applyMatrix4(child.matrixWorld);
    if (mn === 'spruce_bark') barkGeo = g;
    else if (mn === 'spruce_bough_cards') boughGeo = remapSpruceBoughAtlasUVs(g);
    else if (mn === 'snow_cap') whorlGeo = g; // Repurpose Blender's 5,830-vert drooping bough whorls as dense pine canopy!
  });
  if (barkGeo && boughGeo) {
    // Paint sculpted bough whorls with radial inner-shadow (#102016) -> rich outer pine-tip (#274834) vertex colors!
    let sWhorlMat = null;
    if (whorlGeo) {
      const pos = whorlGeo.attributes.position;
      const nrm = whorlGeo.attributes.normal;
      const cols = new Float32Array(pos.count * 3);
      const cInner = new THREE.Color('#102016');
      const cOuter = new THREE.Color('#284b36');
      const cTmp = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const hNorm = THREE.MathUtils.clamp((vy - 1.0) / 9.8, 0, 1);
        const maxR = Math.max(0.28, (1.0 - hNorm * 0.85) * 2.25);
        const radT = THREE.MathUtils.clamp(Math.hypot(vx, vz) / maxR, 0, 1);
        const upBias = nrm ? THREE.MathUtils.clamp(nrm.getY(i) * 0.5 + 0.5, 0.25, 1.0) : 0.7;
        cTmp.copy(cInner).lerp(cOuter, THREE.MathUtils.clamp(radT * 0.78 + hNorm * 0.24, 0, 1));
        cTmp.multiplyScalar(0.72 + 0.38 * upBias);
        cols[i * 3] = cTmp.r;
        cols[i * 3 + 1] = cTmp.g;
        cols[i * 3 + 2] = cTmp.b;
      }
      whorlGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      sWhorlMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        ...(boughNorm ? { normalMap: boughNorm, normalScale: new THREE.Vector2(1.1, 1.1) } : {}),
        roughness: 0.90,
        metalness: 0.0,
        envMapIntensity: 0.34
      });
    }

    const sBarkMat = new THREE.MeshStandardMaterial({
      map: barkAlbedo,
      ...(barkNorm ? { normalMap: barkNorm, normalScale: new THREE.Vector2(1.1, 1.1) } : {}),
      color: 0x8a7f74,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.45
    });
    const sBoughMat = new THREE.MeshStandardMaterial({
      map: boughAlbedo,
      ...(boughNorm ? { normalMap: boughNorm, normalScale: new THREE.Vector2(0.85, 0.85) } : {}),
      color: 0x5aa67c, // Rich deep Pacific Northwest emerald needle tips!
      roughness: 0.82,
      metalness: 0.0,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      envMapIntensity: 0.48
    });

    // Instanced Overlook cliff spruces (3 draw calls total vs 96! Preserves lush sculpted silhouette at locked 60 FPS!)
    const spruceCount = OVERLOOK_SPRUCE_PLACEMENTS.length;
    const barkInst = new THREE.InstancedMesh(barkGeo, sBarkMat, spruceCount);
    barkInst.receiveShadow = true;
    const whorlInst = (whorlGeo && sWhorlMat) ? new THREE.InstancedMesh(whorlGeo, sWhorlMat, spruceCount) : null;
    if (whorlInst) whorlInst.receiveShadow = true;
    const boughInst = new THREE.InstancedMesh(boughGeo, sBoughMat, spruceCount);
    boughInst.receiveShadow = true;

    const _spDummy = new THREE.Object3D();
    const _spScale = new THREE.Vector3();
    OVERLOOK_SPRUCE_PLACEMENTS.forEach(([x, y, z, sc, ry], idx) => {
      _spDummy.position.set(x, y, z);
      _spDummy.rotation.set(0, ry, 0);
      _spDummy.scale.setScalar(sc);
      _spDummy.updateMatrix();
      barkInst.setMatrixAt(idx, _spDummy.matrix);

      if (whorlInst) {
        _spScale.set(sc * 1.38, sc * 1.04, sc * 1.38);
        _spDummy.scale.copy(_spScale);
        _spDummy.updateMatrix();
        whorlInst.setMatrixAt(idx, _spDummy.matrix);
      }

      _spScale.set(sc * 1.52, sc * 1.02, sc * 1.52);
      _spDummy.scale.copy(_spScale);
      _spDummy.updateMatrix();
      boughInst.setMatrixAt(idx, _spDummy.matrix);
    });
    barkInst.instanceMatrix.needsUpdate = true;
    if (whorlInst) whorlInst.instanceMatrix.needsUpdate = true;
    boughInst.instanceMatrix.needsUpdate = true;
    blenderNatureGroup.add(barkInst, boughInst);
    if (whorlInst) blenderNatureGroup.add(whorlInst);

    const makeBlvdSpruce = () => {
      const grp = new THREE.Group();
      const tb = new THREE.Mesh(barkGeo, sBarkMat);
      grp.add(tb);
      if (whorlGeo && sWhorlMat) {
        const wUpper = new THREE.Mesh(whorlGeo, sWhorlMat);
        wUpper.scale.set(1.36, 1.02, 1.36);
        grp.add(wUpper);
      }
      const tf1 = new THREE.Mesh(boughGeo, sBoughMat);
      tf1.scale.set(1.50, 1.02, 1.50);
      grp.add(tf1);
      return grp;
    };

    blvdTreeAnchors.forEach((slot) => {
      slot.add(makeBlvdSpruce());
    });
    if (typeof scheduleDriveDeltaPrewarm === 'function') scheduleDriveDeltaPrewarm();
  }
  overlookWaveReady++;
  heroAssetsLoaded++;
  updateWave1Progress();
}).catch(() => { overlookWaveReady++; heroAssetsLoaded++; updateWave1Progress(); });

// Wide-frame Overlook trees & lanterns: Wave 1 on Desktop/Landscape, Wave 2 (off-screen) on Portrait Mobile!
let peripheralOverlookStarted = false;
function startPeripheralOverlookStreams() {
  if (peripheralOverlookStarted) return;
  peripheralOverlookStarted = true;
  const imm = !IS_MOBILE_PORTRAIT;

// 2. Cycles-Verified Blender 4.5 Gnarled Courtyard Tree framing the left & right cliff edges!
Promise.all([
  loadGLBQueued(gltfLoader, 'assets/temple-v2/models/courtyard_tree.glb', { retries: 3, baseDelayMs: 250 }),
  loadGlbTex('assets/temple-v2/tex/courtyard_tree_foliage.webp', true, imm),
  IS_MOBILE ? Promise.resolve(null) : loadGlbTex('assets/temple-v2/tex/courtyard_tree_foliage-n.webp', false, imm)
]).then(([gltf, leafAlbedo, leafNorm]) => {
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafAlbedo,
    ...(leafNorm ? { normalMap: leafNorm } : {}),
    color: 0x8ad0a8,
    roughness: 0.72,
    metalness: 0.02,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    envMapIntensity: 0.75
  });
  const oakBarkMat = new THREE.MeshStandardMaterial({ color: 0x3b342d, roughness: 0.92, metalness: 0.02 });
  const oakCount = OVERLOOK_OAK_PLACEMENTS.length;
  const oakInstMeshes = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const mn = (obj.material?.name || '').toLowerCase();
    const g = obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    let mat;
    if (mn === 'foliage_tree_cards') {
      remapFoliageCardUVs(g, 2, 2, 919);
      mat = leafMat;
    } else {
      mat = oakBarkMat;
    }
    const inst = new THREE.InstancedMesh(g, mat, oakCount);
    inst.castShadow = mn !== 'foliage_tree_cards';
    inst.receiveShadow = true;
    oakInstMeshes.push(inst);
    blenderNatureGroup.add(inst);
  });
  const _oakDummy = new THREE.Object3D();
  OVERLOOK_OAK_PLACEMENTS.forEach(([x, y, z, sc, ry], idx) => {
    _oakDummy.position.set(x, y, z);
    _oakDummy.rotation.set(0, ry, 0);
    _oakDummy.scale.setScalar(sc);
    _oakDummy.updateMatrix();
    for (let m = 0; m < oakInstMeshes.length; m++) {
      oakInstMeshes[m].setMatrixAt(idx, _oakDummy.matrix);
    }
  });
  for (let m = 0; m < oakInstMeshes.length; m++) {
    oakInstMeshes[m].instanceMatrix.needsUpdate = true;
  }
  overlookWaveReady++;
  heroAssetsLoaded++;
  updateWave1Progress();
}).catch(() => { overlookWaveReady++; heroAssetsLoaded++; updateWave1Progress(); });

// 2B. Cycles-Verified Blender 4.5 Mountain Maples overhanging left & right terrace edges (casts rich dappled morning shadows!)
Promise.all([
  loadGLBQueued(gltfLoader, 'assets/komorebi-v2/models/japanese_maple_tree.glb', { retries: 3, baseDelayMs: 250 }),
  loadGlbTex('assets/komorebi-v2/tex/maple_leaf_atlas.webp', true, imm),
  IS_MOBILE ? Promise.resolve(null) : loadGlbTex('assets/komorebi-v2/tex/maple_leaf_atlas-n.webp', false, imm)
]).then(([gltf, mapleAlbedo, mapleNorm]) => {
  // Pre-bleed deep crimson-umber (#3d1410) into all low-alpha maple texels so mipmapping NEVER creates pink-white fringe noise!
  let cleanMapleMap = mapleAlbedo;
  if (mapleAlbedo?.image) {
    const img = mapleAlbedo.image;
    const maxDim = IS_MOBILE ? 512 : 1024;
    const mc = document.createElement('canvas');
    mc.width = Math.min(img.width || maxDim, maxDim);
    mc.height = Math.min(img.height || maxDim, maxDim);
    const mctx = mc.getContext('2d');
    mctx.drawImage(img, 0, 0, mc.width, mc.height);
    const id = mctx.getImageData(0, 0, mc.width, mc.height);
    const data = id.data;
    for (let p = 0; p < data.length; p += 4) {
      const a = data[p + 3];
      if (a < 165) {
        const blend = a / 165;
        data[p]     = Math.round(61 * (1 - blend) + data[p] * blend);
        data[p + 1] = Math.round(20 * (1 - blend) + data[p + 1] * blend);
        data[p + 2] = Math.round(16 * (1 - blend) + data[p + 2] * blend);
      }
    }
    mctx.putImageData(id, 0, 0);
    cleanMapleMap = new THREE.CanvasTexture(mc);
    cleanMapleMap.colorSpace = THREE.SRGBColorSpace;
    cleanMapleMap.flipY = false;
    cleanMapleMap.wrapS = cleanMapleMap.wrapT = THREE.ClampToEdgeWrapping;
    cleanMapleMap.anisotropy = maxAniso;
    cleanMapleMap.needsUpdate = true;
  }

  const mapleLeafMat = new THREE.MeshStandardMaterial({
    map: cleanMapleMap,
    ...(mapleNorm ? { normalMap: mapleNorm } : {}),
    vertexColors: true, // Painterly per-cluster shaded crimson -> burnt copper -> warm amber canopy depth!
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    alphaTest: 0.52,
    side: THREE.DoubleSide,
    envMapIntensity: 0.28
  });
  const mapleBarkMat = new THREE.MeshStandardMaterial({ color: 0x352e29, roughness: 0.92, metalness: 0.02 });
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const mn = (obj.material?.name || '').toLowerCase();
    if (mn === 'maple_foliage_cards') {
      remapFoliageCardUVs(obj.geometry, 3, 2, 709);
      // Painterly 3D canopy value gradient: shaded underside russet -> warm copper -> muted sunlit amber tips (±12% jitter!)
      const g = obj.geometry;
      g.computeBoundingBox();
      const bb = g.boundingBox;
      const pos = g.attributes.position;
      const idxArr = g.index ? g.index.array : null;
      const vc = pos.count;
      const parent = new Int32Array(vc);
      for (let i = 0; i < vc; i++) parent[i] = i;
      const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
      const triN = Math.floor((idxArr ? idxArr.length : vc) / 3);
      for (let t = 0; t < triN; t++) {
        const a = idxArr ? idxArr[t * 3] : t * 3;
        const b = idxArr ? idxArr[t * 3 + 1] : t * 3 + 1;
        const c = idxArr ? idxArr[t * 3 + 2] : t * 3 + 2;
        const ra = find(a);
        parent[find(b)] = ra;
        parent[find(c)] = ra;
      }
      const rngC = mulberry32(4317);
      const compCol = new Map();
      const cShade = new THREE.Color('#661c14');
      const cMid   = new THREE.Color('#a83c22');
      const cWarm  = new THREE.Color('#d46f34');
      const cAmber = new THREE.Color('#c8823c');
      const cOut = new THREE.Color();
      const cols = new Float32Array(vc * 3);
      const yMin = bb.min.y, ySpan = Math.max(0.5, bb.max.y - bb.min.y);
      const maxRad = Math.max(0.8, Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.5);
      for (let i = 0; i < vc; i++) {
        const root = find(i);
        let col = compCol.get(root);
        if (!col) {
          const vy = pos.getY(i), vx = pos.getX(i), vz = pos.getZ(i);
          const hT = THREE.MathUtils.clamp((vy - yMin) / ySpan, 0, 1);
          const rT = THREE.MathUtils.clamp(Math.hypot(vx, vz) / maxRad, 0, 1);
          const lit = THREE.MathUtils.clamp(hT * 0.68 + rT * 0.36 + (rngC() - 0.5) * 0.24, 0, 1);
          if (lit < 0.45) cOut.copy(cShade).lerp(cMid, lit / 0.45);
          else if (lit < 0.80) cOut.copy(cMid).lerp(cWarm, (lit - 0.45) / 0.35);
          else cOut.copy(cWarm).lerp(cAmber, (lit - 0.80) / 0.20);
          cOut.multiplyScalar(0.88 + rngC() * 0.24);
          col = cOut.clone();
          compCol.set(root, col);
        }
        cols[i * 3] = col.r;
        cols[i * 3 + 1] = col.g;
        cols[i * 3 + 2] = col.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      obj.material = mapleLeafMat;
    } else {
      obj.material = mapleBarkMat;
    }
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  OVERLOOK_MAPLE_PLACEMENTS.forEach(([x, y, z, sc, ry], idx) => {
    const clone = gltf.scene.clone(true);
    clone.position.set(x, y, z);
    clone.scale.setScalar(sc);
    clone.rotation.y = ry;
    blenderNatureGroup.add(clone);
    swayingFoliage.push({ obj: clone, phase: idx * 1.9 + 1.1, amp: 0.011 });
  });
  overlookWaveReady++;
  heroAssetsLoaded++;
  updateWave1Progress();
}).catch(() => { overlookWaveReady++; heroAssetsLoaded++; updateWave1Progress(); });

// 4. Cycles-Verified Blender 4.5 Mossy Carved Granite Kasuga Lanterns (Overlook Corner + Side Street Door!)
Promise.all([
  loadGLBQueued(gltfLoader, 'assets/komorebi-v2/models/stone_lantern_kasuga.glb', { retries: 3, baseDelayMs: 250 }),
  loadGlbTex('assets/komorebi-v2/tex/granite_moss_lantern.webp', true, imm),
  IS_MOBILE ? Promise.resolve(null) : loadGlbTex('assets/komorebi-v2/tex/granite_moss_lantern-n.webp', false, imm)
]).then(([gltf, granAlbedo, granNorm]) => {
  const kasugaStoneMat = new THREE.MeshStandardMaterial({
    map: granAlbedo,
    ...(granNorm ? { normalMap: granNorm } : {}),
    color: 0xc2cbc4,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.72
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const mn = (obj.material?.name || '').toLowerCase();
    obj.material = mn.includes('flame') || mn.includes('paper') || mn.includes('glow') ? flameCoreMat : kasugaStoneMat;
    obj.castShadow = !IS_MOBILE;
    obj.receiveShadow = true;
  });
  gltf.scene.updateMatrixWorld(true);
  const kBox = new THREE.Box3().setFromObject(gltf.scene);
  const yLift = Number.isFinite(kBox.min.y) ? -kBox.min.y : 0;

  KASUGA_LANTERN_PLACEMENTS.forEach(([x, y, z, sc, ry]) => {
    const lan = gltf.scene.clone(true);
    lan.position.set(x, y + yLift * sc, z);
    lan.scale.setScalar(sc);
    lan.rotation.y = ry;
    blenderNatureGroup.add(lan);
  });
  overlookWaveReady++;
  heroAssetsLoaded++;
  updateWave1Progress();
}).catch(() => { overlookWaveReady++; heroAssetsLoaded++; updateWave1Progress(); });
}
if (!IS_MOBILE_PORTRAIT) startPeripheralOverlookStreams();

// WAVE 2 (Off-screen Side Street ivy + Drive Mode traffic coupes + optional stone/paver WebP texture upgrades!)
function startSecondaryHeroStreams() {
  if (secondaryStreamsStarted) return;
  secondaryStreamsStarted = true;
  flushSecondaryTextures();
  startPeripheralOverlookStreams();

// 3. Cycles-Verified Blender 4.5 Botanical Climbing Ivy draped over Side Street stone & parapet!
Promise.all([
  loadGLBQueued(gltfLoader, 'assets/temple-v2/models/climbing_ivy_cluster.glb', { retries: 3, baseDelayMs: 250 }),
  loadGlbTex('assets/temple-v2/tex/ivy_foliage_atlas.webp', true),
  loadGlbTex('assets/temple-v2/tex/ivy_foliage_atlas-n.webp', false)
]).then(([gltf, ivyAlbedo, ivyNorm]) => {
  const ivyCardMat = new THREE.MeshStandardMaterial({
    map: ivyAlbedo,
    normalMap: ivyNorm,
    color: 0x88d4a6,
    roughness: 0.66,
    metalness: 0.04,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    envMapIntensity: 0.85
  });
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x264430, roughness: 0.88, metalness: 0.02 });
  const ivyPlacements = [
    [10.82, 0.25, -10.85, 0.96, -Math.PI * 0.5],
    [10.82, 1.85, -9.95, 0.78, -Math.PI * 0.5],
    [10.82, 2.35, -7.25, 0.74, -Math.PI * 0.5],
    [10.82, 0.25, -6.10, 0.92, -Math.PI * 0.5],
    [10.02, 0.15, -4.15, 0.86, 0.0], // Corner wing peeking gracefully onto the Overlook!
    [-10.25, -0.3, -11.35, 0.65, 0.25], // Parapet edge moss-ivy drape
    [-8.40, -0.25, -11.40, 0.62, 0.10],
    [1.65, -0.28, -11.40, 0.66, -0.14],
    [4.45, -0.24, -11.42, 0.70, 0.18],
    [-10.20, -0.20, -2.40, 0.68, Math.PI * 0.5],
    [-10.18, -0.25, 2.80, 0.72, Math.PI * 0.5]
  ];
  gltf.scene.updateMatrixWorld(true);
  const ivyInstMeshes = [];
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const mn = (obj.material?.name || '').toLowerCase();
    const g = obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    let mat;
    if (mn === 'foliage_ivy_cards') {
      remapFoliageCardUVs(g, 3, 2, 701);
      mat = ivyCardMat;
    } else {
      mat = vineMat;
    }
    const inst = new THREE.InstancedMesh(g, mat, ivyPlacements.length);
    ivyInstMeshes.push(inst);
    sideStreetIvyAnchor.add(inst);
  });
  const _ivyDummy = new THREE.Object3D();
  ivyPlacements.forEach(([ix, iy, iz, sc, ry], idx) => {
    _ivyDummy.position.set(ix, iy, iz);
    _ivyDummy.rotation.set(0, ry, 0);
    _ivyDummy.scale.setScalar(sc);
    _ivyDummy.updateMatrix();
    for (let m = 0; m < ivyInstMeshes.length; m++) {
      ivyInstMeshes[m].setMatrixAt(idx, _ivyDummy.matrix);
    }
  });
  for (let m = 0; m < ivyInstMeshes.length; m++) {
    ivyInstMeshes[m].instanceMatrix.needsUpdate = true;
  }
  heroAssetsLoaded++;
}).catch(() => { heroAssetsLoaded++; });

// 5. Cycles-Verified Blender 4.5 Widebody JDM Sports Coupes for Drive Mode Traffic!
loadGLBQueued(gltfLoader, 'assets/vehicles-v2/models/jdm_tuner_coupe.glb', { retries: 3, baseDelayMs: 250 })
  .then((gltf) => {
    const paints = [0x1c2836, 0x2b242c, 0x1a3034, 0x2c2d32, 0x1e2b3c, 0x26262a];
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const yOff = Number.isFinite(box.min.y) ? -box.min.y : 0;
    // Share trim, glass & wheel PBR materials across all 6 traffic coupes (cuts 15 duplicate materials!)
    const sharedDarkTrim = new THREE.MeshStandardMaterial({ color: 0x12161c, roughness: 0.65, metalness: 0.25 });
    const sharedGlassM = new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.08, metalness: 0.92, envMapIntensity: 1.4 });
    const sharedWheelM = new THREE.MeshStandardMaterial({ color: 0x525a64, roughness: 0.34, metalness: 0.85 });

    trafficCars.forEach((tc, idx) => {
      const carClone = gltf.scene.clone(true);
      carClone.position.y = yOff;
      const bodyPaint = new THREE.MeshStandardMaterial({
        color: paints[idx % paints.length],
        roughness: 0.24,
        metalness: 0.82,
        envMapIntensity: 1.35
      });
      carClone.traverse((ch) => {
        if (!ch.isMesh) return;
        const mn = (ch.material?.name || ch.name || '').toLowerCase();
        if (mn.includes('tail') || mn.includes('brake')) ch.material = trafficTailMat;
        else if (mn.includes('head') || mn.includes('light') || mn.includes('drl')) ch.material = trafficHeadMat;
        else if (mn.includes('glass') || mn.includes('wind') || mn.includes('cabin')) ch.material = sharedGlassM;
        else if (mn.includes('tire') || mn.includes('rubber') || mn.includes('carbon') || mn.includes('diffuser') || mn.includes('trim') || mn.includes('vent')) ch.material = sharedDarkTrim;
        else if (mn.includes('rim') || mn.includes('wheel') || mn.includes('caliper') || mn.includes('exhaust')) ch.material = sharedWheelM;
        else ch.material = bodyPaint;
      });
      tc.fallback.visible = false;
      tc.mesh.add(carClone);
    });
    heroAssetsLoaded++;
    if (typeof scheduleDriveDeltaPrewarm === 'function') scheduleDriveDeltaPrewarm();
  })
  .catch(() => { heroAssetsLoaded++; });
}
setTimeout(startSecondaryHeroStreams, 5200);

// 3B. Dense Layered Woodland Curled Ferns, Velvet Mossy Boulders & Wet Fallen Maple Leaves!
// Eliminates barren flat stone margins — frames Overlook, DeLorean & Side Street with living botanical craft!
(function buildOverlookBotanicals() {
  const botGroup = new THREE.Group();
  botGroup.name = 'OverlookBotanicals';
  courtyardGroup.add(botGroup);

  const rngB = mulberry32(88421);

  // A. Sculpted Velvet-Mossy Granite Boulders tucked organically along curbs, lanterns & cliff balustrades!
  const boulderAnchors = [
    [-9.55, 0.0, -10.85, 0.82, 0.52, 0.72],
    [-7.55, 0.0, -10.95, 0.62, 0.40, 0.58],
    [-9.65, 0.0,  -6.85, 0.76, 0.48, 0.68],
    [-9.45, 0.0,  -2.95, 0.68, 0.42, 0.62],
    [-8.95, 0.0,   1.65, 0.84, 0.54, 0.74],
    [-7.85, 0.0,   3.15, 0.56, 0.34, 0.48],
    [ 0.35, 0.0, -11.05, 0.58, 0.36, 0.52],
    [ 3.85, 0.0, -10.85, 0.78, 0.48, 0.66],
    [ 5.45, 0.0, -10.65, 0.64, 0.38, 0.56],
    [ 8.65, 0.0,  -3.45, 0.74, 0.46, 0.62],
    [ 9.45, 0.0,  -1.85, 0.86, 0.52, 0.76],
    [ 7.95, 0.0,   1.85, 0.70, 0.44, 0.64],
    [ 9.65, 0.0, -11.65, 0.66, 0.42, 0.58],
    [ 9.35, 0.0,  -5.15, 0.44, 0.28, 0.42],
    [-5.95, 0.0, -10.75, 0.46, 0.28, 0.42],
    [ 2.15, 0.0, -11.05, 0.48, 0.30, 0.44]
  ];

  const mossyRockMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.72
  });

  Promise.all([
    loadGlbTex('assets/komorebi-v2/tex/granite_moss_lantern.webp', true),
    loadGlbTex('assets/komorebi-v2/tex/granite_moss_lantern-n.webp', false)
  ]).then(([gMap, gNorm]) => {
    gMap.wrapS = gMap.wrapT = THREE.RepeatWrapping;
    gNorm.wrapS = gNorm.wrapT = THREE.RepeatWrapping;
    mossyRockMat.map = gMap;
    mossyRockMat.normalMap = gNorm;
    mossyRockMat.normalScale = new THREE.Vector2(1.15, 1.15);
    mossyRockMat.needsUpdate = true;
  }).catch(() => {});

  const cGranite = new THREE.Color('#4c5a5c');
  const cWetBase = new THREE.Color('#233234');
  const cMossTop = new THREE.Color('#2c6a44');
  const cTmpB = new THREE.Color();

  boulderAnchors.forEach(([bx, by, bz, sx, sy, sz], idx) => {
    const geo = new THREE.IcosahedronGeometry(1.0, 2);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const seed = idx * 17.3 + 4.1;
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const n1 = Math.sin(vx * 3.1 + seed) * Math.cos(vz * 2.9 - seed * 0.7) * 0.16;
      const n2 = Math.sin((vx + vy) * 5.4 + seed * 1.4) * 0.07;
      const disp = 1.0 + n1 + n2;
      vx *= sx * disp;
      vy = (vy * sy * disp) + sy * 0.24;
      if (vy < -0.02) vy = -0.02;
      vz *= sz * disp;
      pos.setXYZ(i, vx, vy, vz);
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const ny = nrm.getY(i);
      const py = pos.getY(i) / Math.max(0.1, sy);
      cTmpB.copy(cGranite);
      if (py < 0.35) cTmpB.lerp(cWetBase, 1.0 - py / 0.35);
      const mossT = THREE.MathUtils.clamp((ny - 0.36) * 2.1, 0, 1);
      cTmpB.lerp(cMossTop, mossT * 0.78);
      cols[i * 3] = cTmpB.r;
      cols[i * 3 + 1] = cTmpB.g;
      cols[i * 3 + 2] = cTmpB.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const mesh = new THREE.Mesh(geo, mossyRockMat);
    mesh.position.set(bx, by, bz);
    mesh.rotation.y = rngB() * Math.PI * 2;
    mesh.castShadow = !IS_MOBILE;
    mesh.receiveShadow = true;
    botGroup.add(mesh);
  });

  // B. Curled Woodland Fern Rosettes (7-frond curved geometry mapped to botanical bamboo_moss_atlas.webp!)
  function createFernRosetteGeo() {
    const fronds = 7;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const rF = mulberry32(4109);
    for (let f = 0; f < fronds; f++) {
      const yaw = (f / fronds) * Math.PI * 2 + (rF() - 0.5) * 0.38;
      const len = 0.62 + rF() * 0.34;
      const wid = 0.32 + rF() * 0.14;
      const lift = 0.34 + rF() * 0.22;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const rx = -sy, rz = cy;
      const col = f % 2;
      const segs = 4;
      const baseV = positions.length / 3;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const d = t * len;
        const y = Math.sin(t * Math.PI * 0.80) * lift;
        const w = wid * 0.5 * (0.55 + 0.45 * Math.sin(t * Math.PI));
        for (let side = -1; side <= 1; side += 2) {
          positions.push(cy * d + rx * (side * w), Math.max(0.015, y), sy * d + rz * (side * w));
          normals.push(cy * 0.28, 0.92, sy * 0.28);
          uvs.push((col + (side < 0 ? 0.06 : 0.94)) * 0.5, 0.02 + t * 0.31);
        }
      }
      for (let s = 0; s < segs; s++) {
        const a = baseV + s * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  loadRepeatTex('assets/komorebi-v2/tex/bamboo_moss_atlas.webp', true, null, null, true, true)
    .then((fernTex) => {
      fernTex.wrapS = fernTex.wrapT = THREE.ClampToEdgeWrapping;
      const fernMat = new THREE.MeshStandardMaterial({
        map: fernTex,
        color: 0x70c696,
        roughness: 0.66,
        metalness: 0.02,
        emissive: 0x0b261b,
        emissiveIntensity: 0.25,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        envMapIntensity: 0.82
      });
      const fernGeo = createFernRosetteGeo();
      const fernSpots = [
        // West balustrade & maple root carpet
        [-9.4, -10.2, 1.35], [-8.8, -8.8, 1.15], [-9.6, -7.2, 1.42], [-8.9, -5.4, 1.25],
        [-9.5, -3.6, 1.38], [-9.2, -1.8, 1.28], [-9.6,  0.4, 1.45], [-8.4,  2.2, 1.30],
        [-7.2,  3.5, 1.18], [-6.8, -10.6, 1.12], [-7.9, -10.8, 1.22], [-5.8, -10.9, 0.95],
        // North balustrade mossy pockets
        [-0.8, -10.9, 1.05], [ 0.6, -10.8, 1.18], [ 2.1, -10.9, 1.24], [ 3.6, -10.7, 1.35],
        [ 4.9, -10.6, 1.28], [ 6.2, -10.9, 1.16],
        // East flank, foreground right corner & Side Street stone edges!
        [ 8.4, -3.2, 1.32], [ 9.2, -2.1, 1.44], [ 8.8, -0.4, 1.28], [ 7.8,  1.2, 1.36],
        [ 6.8,  2.6, 1.22], [ 5.8,  3.4, 1.14], [ 9.5, -4.6, 1.12], [ 9.7, -6.7, 1.02],
        [ 9.9, -10.5, 1.18], [ 9.3, -11.4, 1.28], [ 7.6, -11.3, 1.15],
        // Subtle foreground left & right botanical framing curls (keeping central DeLorean & road 100% open!)
        [-6.6,  4.2, 1.32], [-5.4,  4.8, 1.12], [ 4.8,  4.2, 1.25], [ 6.4,  3.9, 1.38]
      ];
      const fernCount = IS_MOBILE ? Math.min(24, fernSpots.length) : fernSpots.length;
      const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
      fernInst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < fernCount; i++) {
        const [fx, fz, sc] = fernSpots[i];
        dummy.position.set(fx + (rngB() - 0.5) * 0.28, 0.015, fz + (rngB() - 0.5) * 0.28);
        dummy.rotation.set((rngB() - 0.5) * 0.14, rngB() * Math.PI * 2, (rngB() - 0.5) * 0.14);
        dummy.scale.setScalar(sc * (0.85 + rngB() * 0.32));
        dummy.updateMatrix();
        fernInst.setMatrixAt(i, dummy.matrix);
      }
      fernInst.instanceMatrix.needsUpdate = true;
      botGroup.add(fernInst);
    })
    .catch(() => {});

  // C. Scattered Wet Fallen Crimson Maple Leaves resting on mossy flagstones & Side Street steps!
  loadGlbTex('assets/komorebi-v2/tex/maple_leaf_atlas.webp', true, !IS_MOBILE_PORTRAIT)
    .then((leafTex) => {
      leafTex.wrapS = leafTex.wrapT = THREE.ClampToEdgeWrapping;
      const leafGeo = new THREE.PlaneGeometry(0.19, 0.19, 2, 2);
      leafGeo.rotateX(-Math.PI * 0.5);
      const uv = leafGeo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, 0.03 + uv.getX(i) * 0.27, 0.03 + (1.0 - uv.getY(i)) * 0.44);
      }
      const pos = leafGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i), lz = pos.getZ(i);
        pos.setY(i, 0.004 + (lx * lx + lz * lz) * 1.4);
      }
      leafGeo.computeVertexNormals();

      const leafMat = new THREE.MeshStandardMaterial({
        map: leafTex,
        color: 0xd86242,
        roughness: 0.34,
        metalness: 0.04,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      const leafTotal = IS_MOBILE ? 120 : 280;
      const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafTotal);
      leafInst.userData.skipWireframe = true;
      const dummy = new THREE.Object3D();
      const clusters = [
        [-8.2, -6.5, 3.6], [-7.5, -2.5, 3.2], [-6.8, 1.5, 3.4],
        [ 7.8, -3.5, 3.4], [ 8.6, -7.8, 2.8], [ 5.4, -9.8, 3.2],
        [ 5.6,  1.2, 3.6], [-4.5, -9.6, 2.6], [ 1.8, -9.8, 2.8]
      ];
      for (let i = 0; i < leafTotal; i++) {
        const cl = clusters[i % clusters.length];
        const a = rngB() * Math.PI * 2;
        const r = Math.pow(rngB(), 0.72) * cl[2];
        const lx = THREE.MathUtils.clamp(cl[0] + Math.cos(a) * r, -9.8, 10.1);
        const lz = THREE.MathUtils.clamp(cl[1] + Math.sin(a) * r, -11.1, 6.2);
        dummy.position.set(lx, 0.015, lz);
        dummy.rotation.set(0, rngB() * Math.PI * 2, 0);
        dummy.scale.setScalar(0.62 + rngB() * 0.85);
        dummy.updateMatrix();
        leafInst.setMatrixAt(i, dummy.matrix);
      }
      leafInst.instanceMatrix.needsUpdate = true;
      botGroup.add(leafInst);
    })
    .catch(() => {});
})();

// ============================================================================
// 12. LIGHT SHIMMERING RAIN, LAYERED VALLEY MIST & GLOWING EMERALD FIREFLIES!
// ============================================================================
const RAIN_COUNT = IS_MOBILE ? 380 : 760;
const rainPos = new Float32Array(RAIN_COUNT * 6);
const rainDrops = [];
const rainRng = mulberry32(9021);
for (let i = 0; i < RAIN_COUNT; i++) {
  const x = (rainRng() - 0.5) * 36;
  const y = rainRng() * 14;
  const z = -22 + rainRng() * 34;
  const spd = 13 + rainRng() * 7;
  const len = 0.36 + rainRng() * 0.30;
  rainDrops.push({ x, y, z, spd, len });
  const o = i * 6;
  rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
  rainPos[o + 3] = x - 0.05; rainPos[o + 4] = y - len; rainPos[o + 5] = z;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({
  color: 0xcde6f5,
  transparent: true,
  opacity: THEME_PALETTES[activeTheme].rainOpacity,
  depthWrite: false
});
scene.add(new THREE.LineSegments(rainGeo, rainMat));

// Glowing Bokeh Emerald-Gold Mythical Fireflies & Floating Luminous Spores!
const FIREFLY_COUNT = IS_MOBILE ? 95 : 210;
const ffPos = new Float32Array(FIREFLY_COUNT * 3);
const ffColors = new Float32Array(FIREFLY_COUNT * 3);
const ffPhase = new Float32Array(FIREFLY_COUNT);
const ffSize = new Float32Array(FIREFLY_COUNT);
const ffData = [];
const ffRng = mulberry32(4417);
const cEmerald = new THREE.Color('#6effc8');
const cGold = new THREE.Color('#ffe08c');
const cAqua = new THREE.Color('#8ceeff');
for (let i = 0; i < FIREFLY_COUNT; i++) {
  const x = (ffRng() - 0.45) * 32;
  const y = 0.32 + ffRng() * 6.8;
  const z = -24 + ffRng() * 32;
  const ph = ffRng() * Math.PI * 2;
  ffData.push({ x, y, z, phase: ph, spd: 0.36 + ffRng() * 0.74 });
  ffPos[i * 3] = x; ffPos[i * 3 + 1] = y; ffPos[i * 3 + 2] = z;
  ffPhase[i] = ph;
  ffSize[i] = 0.75 + ffRng() * 1.45;
  const pick = i % 3 === 0 ? cEmerald : i % 3 === 1 ? cGold : cAqua;
  ffColors[i * 3] = pick.r; ffColors[i * 3 + 1] = pick.g; ffColors[i * 3 + 2] = pick.b;
}
const ffGeo = new THREE.BufferGeometry();
ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
ffGeo.setAttribute('color', new THREE.BufferAttribute(ffColors, 3));
ffGeo.setAttribute('aPhase', new THREE.BufferAttribute(ffPhase, 1));
ffGeo.setAttribute('aSize', new THREE.BufferAttribute(ffSize, 1));

const fireflyUniforms = {
  uTime: { value: 0 },
  uOpacity: { value: 0.88 },
  uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, MAX_DPR) }
};

const fireflyMat = new THREE.ShaderMaterial({
  uniforms: fireflyUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
  vertexShader: /* glsl */ `
    attribute float aPhase;
    attribute float aSize;
    uniform float uTime;
    uniform float uPixelRatio;
    varying vec3 vColor;
    varying float vPulse;
    void main() {
      vColor = color;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      float dist = max(1.6, -mvPos.z);
      vPulse = 0.38 + 0.62 * pow(0.5 + 0.5 * sin(uTime * 1.85 + aPhase * 3.1), 1.6);
      gl_PointSize = clamp((aSize * uPixelRatio * 74.0) / dist, 3.0, 26.0);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform float uOpacity;
    varying vec3 vColor;
    varying float vPulse;
    void main() {
      vec2 d = gl_PointCoord - 0.5;
      float r2 = dot(d, d);
      if (r2 > 0.25) discard;
      float core = exp(-r2 * 48.0);
      float bokehHalo = exp(-r2 * 10.5) * 0.52;
      vec3 col = mix(vColor, vec3(1.0, 0.98, 0.92), core * 0.65);
      float alpha = (core + bokehHalo) * vPulse * uOpacity;
      gl_FragColor = vec4(col * alpha, alpha);
    }
  `
});
const fireflies = new THREE.Points(ffGeo, fireflyMat);
fireflies.userData.skipWireframe = true;
courtyardGroup.add(fireflies);

// Multi-layer drifting canyon mist & valley clouds
const mistUniforms = {
  uTime: { value: 0 },
  uColor: { value: THEME_PALETTES[activeTheme].mistColor.clone() },
  uOpacity: { value: THEME_PALETTES[activeTheme].mistOpacity }
};
const mistMat = new THREE.ShaderMaterial({
  uniforms: mistUniforms,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    void main() {
      float xFade = smoothstep(0.0, 0.34, vUv.x) * smoothstep(1.0, 0.66, vUv.x);
      float yFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.16, vUv.y);
      float w1 = 0.5 + 0.5 * sin(vUv.x * 5.8 - uTime * 0.26 + sin(vUv.y * 3.8 - uTime * 0.32) * 1.3);
      float w2 = 0.5 + 0.5 * cos(vUv.x * 3.9 + uTime * 0.18 + vUv.y * 5.2);
      gl_FragColor = vec4(uColor, xFade * yFade * (w1 * 0.55 + w2 * 0.45) * uOpacity);
    }
  `
});

// Soft drifting canyon mist layers floating across the vast valley below the overlook!
[
  [-6, -2.5, -24, 42, 8.5, 0],
  [8, -3.5, -42, 58, 11.0, 0.08],
  [-14, -1.5, -62, 74, 14.0, -0.05]
].forEach(([mx, my, mz, mw, mh, mrot]) => {
  const mp = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), mistMat);
  mp.userData.skipWireframe = true;
  mp.position.set(mx, my, mz);
  mp.rotation.y = mrot;
  vistaGroup.add(mp);
});

// ============================================================================
// 13. CAMERA PRESETS, STATE MACHINE & DRIVE MODE PHYSICS
// ============================================================================
function getCameraPreset(viewName) {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const portrait = aspect < 0.85;
  const ultraNarrow = window.innerWidth <= 375;

  if (viewName === 'alley') {
    // OPEN-AIR CLIFFSIDE SIDE STREET:
    // On mobile/Fold-8, the drawer does NOT auto-open, so 100% of the vertical viewport is pure cinema:
    // frame open moonlit valley on left + climbing ivy + glowing 3D bent-glass sign + bronze door + Kasuga lantern!
    // On desktop, keep the entire facade cleanly in the left 64% viewport clear of the 430px right drawer!
    if (portrait) {
      return {
        pos: new THREE.Vector3(3.15, 2.02, -1.65),
        target: new THREE.Vector3(10.35, 1.95, -8.55),
        fov: ultraNarrow ? 58 : 54
      };
    }
    return {
      pos: new THREE.Vector3(3.85, 2.05, -2.20),
      target: new THREE.Vector3(11.35, 2.22, -7.45),
      fov: 46
    };
  }
  if (viewName === 'drive') {
    const camSpeedPull = THREE.MathUtils.clamp((driveSpeed - 72) / 68, -0.35, 1.0) * 0.52 + boostVisualBlend * 0.42;
    const camPitchLift = -driveChassisPitch * 1.4;
    if (portrait) {
      return {
        pos: new THREE.Vector3(driveCamLagX * 0.90, 2.28 + camPitchLift, (ultraNarrow ? 9.0 : 8.5) + camSpeedPull * 0.65),
        target: new THREE.Vector3(driveCarX * 0.86 + driveVelX * 0.055, 1.18, -18.0),
        fov: ultraNarrow ? 60 : 56
      };
    }
    return {
      pos: new THREE.Vector3(driveCamLagX * 0.74, 1.94 + camPitchLift, 6.75 + camSpeedPull),
      target: new THREE.Vector3(driveCarX * 0.54 + driveVelX * 0.095 + driveHeading * 1.8, 1.18, -18.0),
      fov: 46.5
    };
  }
  // Default 'courtyard' (THE OPEN OVERLOOK):
  // Zero side-street sign leak! Pure DeLorean, wet mossy cobbles, Blender emerald spruces, Kasuga lanterns,
  // sweeping arched viaduct, high-res alpine mountains, crisp cratered full moon & diagonal moon god rays!
  if (portrait) {
    return {
      pos: new THREE.Vector3(ultraNarrow ? 0.55 : 0.35, 2.22, ultraNarrow ? 8.6 : 7.8),
      target: new THREE.Vector3(-2.35, 2.85, -18.0),
      fov: ultraNarrow ? 56 : 53
    };
  }
  return {
    pos: new THREE.Vector3(1.15, 2.15, 6.45),
    target: new THREE.Vector3(-2.75, 3.15, -24.0),
    fov: 45
  };
}

let currentView = 'courtyard';
let alleyOpen = false;
let isDriving = false;
let alleyHovered = false;
let carHovered = false;
let uiHidden = false;

let driveCarX = 0;
let driveTargetX = 0;
let driveVelX = 0;
let driveSteerAngle = 0;
let driveHeading = 0;
let driveSlipAngle = 0;
let driveChassisPitch = 0;
let driveChassisPitchVel = 0;
let driveChassisRoll = 0;
let driveChassisRollVel = 0;
let driveCamLagX = 0;
let driveCamVelX = 0;
let driveCamBank = 0;
let driveSpeed = 72;
let driveRailCooldown = 0;
let driveDragActive = false;
let driveBoostTimer = 0;
let boostVisualBlend = 0;
let driveElapsedSec = 0;
let driveStartWallMs = 0;
let driveStreak = 0;
let driveScore = 0;
let driveBest = 0;
let driveCalloutTimer = 0;
let driveBumpShake = 0;
let roadScrollZ = 0;

try {
  const sb = parseInt(localStorage.getItem(BEST_SCORE_KEY), 10);
  if (Number.isFinite(sb) && sb > 0) driveBest = sb;
} catch {}

const driveKeys = { left: false, right: false, up: false, down: false };

const initPreset = getCameraPreset('courtyard');
const camPosCurrent = initPreset.pos.clone();
const camTargetCurrent = initPreset.target.clone();
let camFovCurrent = initPreset.fov;

camera.position.copy(camPosCurrent);
camera.fov = camFovCurrent;
camera.lookAt(camTargetCurrent);
camera.updateProjectionMatrix();

const pointerNDC = new THREE.Vector2(0, 0);
const parallaxOffset = new THREE.Vector2(0, 0);
const dragOrbit = new THREE.Vector2(0, 0);
const targetDragOrbit = new THREE.Vector2(0, 0);
const raycaster = new THREE.Raycaster();
const audio = new AtelierAudioEngine();

// ============================================================================
// 14. DOM BINDINGS & LOCKED UI A CONTRACT (100% Identical IDs)
// ============================================================================
const dom = {
  brandHome: document.getElementById('brand-home'),
  audioBtn: document.getElementById('btn-audio-toggle'),
  audioIcon: document.getElementById('audio-icon'),
  audioLabel: document.getElementById('audio-label'),
  visualizer: document.getElementById('audio-visualizer'),
  soundscapeBtn: document.getElementById('btn-soundscape-next'),
  soundscapeName: document.getElementById('soundscape-name'),
  themeBtn: document.getElementById('btn-theme-toggle'),
  wireBtn: document.getElementById('btn-wireframe-toggle'),
  tourBtn: document.getElementById('btn-auto-tour'),
  tourCaption: document.getElementById('tour-caption'),
  tourCaptionText: document.getElementById('tour-caption-text'),
  metaTheme: document.getElementById('meta-theme-color'),
  hideUiBtn: document.getElementById('btn-hide-ui'),
  hideUiLabel: document.getElementById('hide-ui-label'),
  workDrawer: document.getElementById('work-drawer'),
  workBackdrop: document.getElementById('work-backdrop'),
  workBtn: document.getElementById('btn-work-drawer'),
  alleyBtn: document.getElementById('btn-alleyway'),
  alleyDrawer: document.getElementById('alleyway-drawer'),
  alleyCloseBtn: document.getElementById('btn-alleyway-close'),
  alleyEnterBtn: document.getElementById('btn-alleyway-enter'),
  sideStreetPrompt: document.getElementById('sidestreet-prompt'),
  driveBtn: document.getElementById('btn-drive-mode'),
  driveHud: document.getElementById('drive-hud'),
  driveSpeed: document.getElementById('drive-speed'),
  driveStreak: document.getElementById('drive-streak'),
  driveScore: document.getElementById('drive-score'),
  driveBest: document.getElementById('drive-best'),
  driveCallout: document.getElementById('drive-callout'),
  driveHint: document.querySelector('.drive-hint'),
  driveBoostBtn: document.getElementById('btn-drive-boost'),
  driveExitBtn: document.getElementById('btn-drive-exit'),
  viewButtons: Array.from(document.querySelectorAll('[data-view]'))
};

const visCtx = dom.visualizer ? dom.visualizer.getContext('2d') : null;

function syncAudioUI() {
  if (dom.audioIcon) dom.audioIcon.textContent = audio.isPlaying ? '❚❚' : '▶';
  if (dom.audioLabel) dom.audioLabel.textContent = audio.isPlaying ? 'Playing' : 'Sound';
  if (dom.audioBtn) {
    dom.audioBtn.classList.toggle('is-playing', audio.isPlaying);
    dom.audioBtn.classList.toggle('is-active', audio.isPlaying);
    dom.audioBtn.setAttribute('aria-pressed', String(audio.isPlaying));
  }
  if (dom.soundscapeName) dom.soundscapeName.textContent = audio.currentName;
}

function isCompactMobile() {
  return window.innerWidth <= 680;
}

function syncViewUI() {
  dom.viewButtons.forEach((btn) => {
    const active = btn.getAttribute('data-view') === currentView;
    btn.classList.toggle('is-active', active);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  const inSideStreet = currentView === 'alley';
  document.body.classList.toggle('in-sidestreet', inSideStreet && !alleyOpen);
  if (dom.sideStreetPrompt) {
    dom.sideStreetPrompt.setAttribute('aria-hidden', String(!(inSideStreet && !alleyOpen)));
  }
  if (dom.alleyBtn) dom.alleyBtn.setAttribute('aria-expanded', String(alleyOpen));
  if (dom.alleyDrawer) {
    dom.alleyDrawer.classList.toggle('is-open', alleyOpen);
    dom.alleyDrawer.setAttribute('aria-hidden', String(!alleyOpen));
  }
  document.body.classList.toggle('is-driving', isDriving);
  if (dom.driveHud) {
    dom.driveHud.classList.toggle('is-active', isDriving);
    dom.driveHud.setAttribute('aria-hidden', String(!isDriving));
  }
}

function showDriveCallout(text) {
  if (!dom.driveCallout) return;
  dom.driveCallout.textContent = text;
  dom.driveCallout.classList.add('is-visible');
  driveCalloutTimer = 1.35;
}

function updateDriveHudNumbers() {
  if (dom.driveSpeed) dom.driveSpeed.textContent = String(Math.round(driveSpeed));
  if (dom.driveStreak) dom.driveStreak.textContent = `x${driveStreak}`;
  if (dom.driveScore) dom.driveScore.textContent = Math.round(driveScore).toLocaleString();
  if (dom.driveBest) dom.driveBest.textContent = Math.round(driveBest).toLocaleString();
}

function resetDriveRun() {
  driveCarX = 0;
  driveTargetX = 0;
  driveVelX = 0;
  driveSteerAngle = 0;
  driveHeading = 0;
  driveSlipAngle = 0;
  driveChassisPitch = 0;
  driveChassisPitchVel = 0;
  driveChassisRoll = 0;
  driveChassisRollVel = 0;
  driveCamLagX = 0;
  driveCamVelX = 0;
  driveCamBank = 0;
  driveSpeed = 74;
  driveRailCooldown = 0;
  driveDragActive = false;
  driveBoostTimer = 0;
  boostVisualBlend = 0;
  driveElapsedSec = 0;
  driveStartWallMs = performance.now();
  driveStreak = 0;
  driveScore = 0;
  driveBumpShake = 0;
  if (dom.driveHint) dom.driveHint.classList.remove('is-faded');
  // Stage viaduct gantry cleanly ahead for dramatic approach & boost pass!
  for (let i = 0; i < blvdBays.length; i++) {
    blvdBays[i].position.z = 16 - i * BAY_SPACING;
  }
  trafficCars.forEach((tc, idx) => {
    tc.lane = idx % 3;
    tc.speed = 15 + (idx % 3) * 3.5;
    tc.passed = false;
    tc.hit = false;
    tc.mesh.position.set(TRAFFIC_LANES[tc.lane], 0, -34 - idx * 24);
  });
  updateDriveHudNumbers();
}

function focusView(viewName, opts = {}) {
  const valid = viewName === 'alley' || viewName === 'drive' ? viewName : 'courtyard';
  if (!opts.keepTour && autoTourActive) setAutoTour(false);
  const prevView = currentView;
  const prevAlley = alleyOpen;
  const prevDrive = isDriving;

  currentView = valid;
  // On compact mobile / Fold-8 (<= 680px), switching to 02 Side Street keeps 100% of the 3D scene
  // open & unobstructed; tapping the 3D bronze door or #btn-alleyway-enter opens #alleyway-drawer!
  if (valid === 'alley') {
    alleyOpen = typeof opts.openDrawer === 'boolean' ? opts.openDrawer : !isCompactMobile();
  } else {
    alleyOpen = false;
  }
  isDriving = valid === 'drive';
  targetDragOrbit.set(0, 0);

  courtyardGroup.visible = !isDriving;
  boulevardGroup.visible = isDriving;
  // Keep PointLights permanently visible (gate via intensity only) so NUM_POINT_LIGHTS never triggers shader recompiles!
  const inAlley = valid === 'alley';
  doorSpillLight.intensity = inAlley ? 1.35 : 0;
  if (!inAlley) neonAlleyLight.intensity = 0;
  neonTubeGroup.visible = inAlley;
  if (!isDriving) boostRoadLight.intensity = 0;

  if (isDriving && !prevDrive) {
    resetDriveRun();
    if (dom.workDrawer && dom.workDrawer.classList.contains('is-open')) {
      dom.workDrawer.classList.remove('is-open');
      dom.workDrawer.setAttribute('aria-hidden', 'true');
      if (dom.workBackdrop) dom.workBackdrop.classList.remove('is-open');
      if (dom.workBtn) {
        dom.workBtn.classList.remove('is-active');
        dom.workBtn.setAttribute('aria-expanded', 'false');
      }
    }
    carGroup.position.set(0, 0.01, 0);
    carGroup.rotation.set(0, 0, 0);
    showDriveCallout(IS_MOBILE ? 'DRAG TO STEER · TAP BOOST' : 'W/S THROTTLE · A/D STEER · SHIFT BOOST');
  } else if (!isDriving) {
    carGroup.position.copy(PARKED_CAR_POS);
    carGroup.rotation.set(0, PARKED_CAR_ROT_Y, 0);
    if (dom.driveCallout) dom.driveCallout.classList.remove('is-visible');
  }

  audio.setAlleyProximity(valid === 'alley' ? 1 : 0);
  audio.setDriveState(isDriving, 0.45, false);

  if (!opts.silent) {
    if (alleyOpen && !prevAlley) audio.playAlleyLatch();
    else if (isDriving && !prevDrive) audio.playBoost();
    else if (valid !== prevView || prevAlley !== alleyOpen) audio.playViewShift();
  }

  syncViewUI();

  if (prevAlley !== alleyOpen || opts.forceAlleyEvent) {
    window.dispatchEvent(new CustomEvent('bevelez:alleyway', { detail: { open: alleyOpen } }));
  }
  return currentView;
}

function toggleAlleyway(force, opts = {}) {
  if (typeof force === 'boolean') {
    if (force) {
      focusView('alley', { openDrawer: typeof opts.openDrawer === 'boolean' ? opts.openDrawer : true, forceAlleyEvent: true });
    } else if (isCompactMobile() && currentView === 'alley' && alleyOpen && !opts.exitView) {
      // Closing the mobile door sheet keeps the user in the unobstructed 3D Side Street!
      focusView('alley', { openDrawer: false, forceAlleyEvent: true });
    } else {
      focusView('courtyard', { forceAlleyEvent: true });
    }
    return alleyOpen;
  }
  const entering = currentView !== 'alley';
  focusView(entering ? 'alley' : 'courtyard', {
    openDrawer: entering ? !isCompactMobile() : false,
    forceAlleyEvent: true
  });
  return alleyOpen;
}

function toggleDrive(force) {
  const next = typeof force === 'boolean' ? force : !isDriving;
  focusView(next ? 'drive' : 'courtyard');
  return isDriving;
}

function triggerBoost() {
  if (!isDriving) focusView('drive');
  driveBoostTimer = 2.6;
  audio.playBoost();
  showDriveCallout('OVERDRIVE SURGE');
  return true;
}

function setTheme(mode) {
  const normalized = mode === 'light' ? 'light' : 'dark';
  activeTheme = normalized;
  targetThemeBlend = normalized === 'light' ? 1 : 0;
  scene.environment = getEnvMap(normalized === 'light');
  if (document.documentElement.dataset.theme !== normalized) {
    document.documentElement.dataset.theme = normalized;
  }
  if (dom.metaTheme) {
    dom.metaTheme.setAttribute('content', normalized === 'light' ? '#e7e3da' : '#0a0a0c');
  }
  try { localStorage.setItem(THEME_STORAGE_KEY, normalized); } catch {}
  return activeTheme;
}

function setUiHidden(hidden) {
  uiHidden = Boolean(hidden);
  document.body.classList.toggle('ui-hidden', uiHidden);
  if (dom.hideUiBtn) {
    dom.hideUiBtn.classList.toggle('is-active', uiHidden);
    dom.hideUiBtn.setAttribute('aria-pressed', String(uiHidden));
  }
  if (dom.hideUiLabel) dom.hideUiLabel.textContent = uiHidden ? 'Show' : 'Hide';
}

audio.onStateChange = syncAudioUI;
audio.onSoundscapeChange = syncAudioUI;
syncAudioUI();
syncViewUI();
updateDriveHudNumbers();
// Keep PointLights permanently visible (gate via intensity only) to avoid runtime WebGL shader recompiles
doorSpillLight.intensity = currentView === 'alley' ? 1.35 : 0;
if (currentView !== 'alley') neonAlleyLight.intensity = 0;
neonTubeGroup.visible = currentView === 'alley';
boostRoadLight.intensity = 0;

if (dom.brandHome) {
  dom.brandHome.addEventListener('click', (e) => {
    e.preventDefault();
    if (uiHidden) setUiHidden(false);
    focusView('courtyard');
  });
}
if (dom.audioBtn) dom.audioBtn.addEventListener('click', () => audio.toggle());
if (dom.soundscapeBtn) {
  dom.soundscapeBtn.addEventListener('click', () => {
    audio.nextSoundscape();
    if (!audio.isPlaying) audio.start();
  });
}
if (dom.themeBtn) {
  dom.themeBtn.addEventListener('click', () => {
    audio.playClick();
    setTheme(activeTheme === 'light' ? 'dark' : 'light');
  });
}
if (dom.hideUiBtn) {
  dom.hideUiBtn.addEventListener('click', () => {
    audio.playClick();
    setUiHidden(!uiHidden);
  });
}

dom.viewButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const v = btn.getAttribute('data-view');
    if (v === 'alley') toggleAlleyway();
    else if (v === 'drive') toggleDrive();
    else if (v) focusView(v);
  });
});

if (dom.alleyBtn && !dom.alleyBtn.hasAttribute('data-view')) dom.alleyBtn.addEventListener('click', () => toggleAlleyway());
if (dom.alleyEnterBtn) dom.alleyEnterBtn.addEventListener('click', () => toggleAlleyway(true, { openDrawer: true }));
if (dom.driveBtn && !dom.driveBtn.hasAttribute('data-view')) dom.driveBtn.addEventListener('click', () => toggleDrive());
if (dom.alleyCloseBtn) dom.alleyCloseBtn.addEventListener('click', () => toggleAlleyway(false));
if (dom.alleyDrawer) {
  dom.alleyDrawer.addEventListener('click', (e) => {
    if (e.target === dom.alleyDrawer && alleyOpen) toggleAlleyway(false);
  });
}
if (dom.driveBoostBtn) dom.driveBoostBtn.addEventListener('click', () => triggerBoost());
if (dom.driveExitBtn) dom.driveExitBtn.addEventListener('click', () => focusView('courtyard'));
if (dom.wireBtn) {
  dom.wireBtn.addEventListener('click', () => {
    wireframeSweep.triggerSweep();
    dom.wireBtn.setAttribute('aria-pressed', 'true');
    setTimeout(() => dom.wireBtn?.setAttribute('aria-pressed', 'false'), 4800);
  });
}
if (dom.tourBtn) {
  dom.tourBtn.addEventListener('click', () => {
    audio.playClick();
    setAutoTour(!autoTourActive);
  });
}

window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyX') {
    e.preventDefault();
    wireframeSweep.triggerSweep();
    return;
  }
  if (e.key === 'Escape') {
    if (isDriving) focusView('courtyard');
    else if (alleyOpen) toggleAlleyway(false);
    else if (uiHidden) setUiHidden(false);
    return;
  }
  if (isDriving) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') driveKeys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') driveKeys.right = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') driveKeys.up = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') driveKeys.down = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') {
      e.preventDefault();
      if (driveBoostTimer <= 0.3) triggerBoost();
    }
    return;
  }
  if (e.key === '1') focusView('courtyard');
  else if (e.key === '2') focusView('alley');
  else if (e.key === '3') focusView('drive');
  else if (e.key === 't' || e.key === 'T') setAutoTour(!autoTourActive);
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') driveKeys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') driveKeys.right = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') driveKeys.up = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') driveKeys.down = false;
});

const themeObserver = new MutationObserver(() => {
  const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  if (next !== activeTheme) setTheme(next);
});
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// ============================================================================
// 15. POINTER / TOUCH INTERACTION: ORBIT, RAYCAST SIDE STREET/DELOREAN & STEER
// ============================================================================
let dragActive = false;
let dragMoved = false;
let dragStartX = 0;
let dragStartY = 0;
let dragLastX = 0;
let dragLastY = 0;
let activePointerId = null;

function isCanvasEvent(e) {
  const target = e.target;
  if (!target) return false;
  if (target === renderer.domElement) return true;
  if (target.closest && target.closest('a, button, input, header, footer, aside, nav, [role="dialog"], .editorial-sheet, .sheet-backdrop, .work-drawer, .alleyway-drawer, .drive-hud')) {
    return false;
  }
  return true;
}

function updateOverlookHover(clientX, clientY) {
  if (isDriving) return { alley: false, car: false };
  pointerNDC.x = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
  pointerNDC.y = -(clientY / Math.max(1, window.innerHeight)) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);

  const hitAlley = raycaster.intersectObject(alleyHitbox, false).length > 0;
  const hitCar = !alleyOpen && raycaster.intersectObject(carHitbox, false).length > 0;

  if (hitAlley !== alleyHovered || hitCar !== carHovered) {
    alleyHovered = hitAlley;
    carHovered = hitCar;
    renderer.domElement.style.cursor = (hitAlley || hitCar) ? 'pointer' : '';
    if ((hitAlley || hitCar) && audio.isPlaying) audio.playHover();
  }
  return { alley: hitAlley, car: hitCar };
}

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !dragActive && !isDriving) {
    if (isCanvasEvent(e)) updateOverlookHover(e.clientX, e.clientY);
    else if (alleyHovered || carHovered) {
      alleyHovered = false; carHovered = false;
      renderer.domElement.style.cursor = '';
    }
  }
  if (dragActive && e.pointerId === activePointerId) {
    const dx = e.clientX - dragLastX;
    const dy = e.clientY - dragLastY;
    dragLastX = e.clientX;
    dragLastY = e.clientY;
    if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 7) {
      dragMoved = true;
      if (autoTourActive) setAutoTour(false);
    }
    if (isDriving) {
      const steerSens = IS_MOBILE ? 0.032 : 0.020;
      driveDragActive = true;
      driveTargetX = THREE.MathUtils.clamp(driveTargetX + dx * steerSens, -4.55, 4.55);
    } else {
      targetDragOrbit.x = THREE.MathUtils.clamp(targetDragOrbit.x - dx * 0.0044, -1.8, 1.8);
      targetDragOrbit.y = THREE.MathUtils.clamp(targetDragOrbit.y + dy * 0.0032, -0.5, 0.75);
    }
  }
}, { passive: true });

window.addEventListener('pointerdown', (e) => {
  if (!isCanvasEvent(e)) return;
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  dragActive = true;
  dragMoved = false;
  activePointerId = e.pointerId;
  dragStartX = dragLastX = e.clientX;
  dragStartY = dragLastY = e.clientY;
}, { passive: true });

window.addEventListener('pointerup', (e) => {
  if (!dragActive || e.pointerId !== activePointerId) return;
  dragActive = false;
  driveDragActive = false;
  activePointerId = null;

  if (!dragMoved && !isDriving && isCanvasEvent(e)) {
    const hit = updateOverlookHover(e.clientX, e.clientY);
    if (hit.alley) toggleAlleyway(true, { openDrawer: true });
    else if (hit.car) focusView('drive');
    else if (alleyOpen) toggleAlleyway(false);
  }
}, { passive: true });

window.addEventListener('pointercancel', () => {
  dragActive = false;
  driveDragActive = false;
  activePointerId = null;
}, { passive: true });

function handleResize() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const pr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  fireflyUniforms.uPixelRatio.value = pr;
  if (bokehRT) {
    bokehRT.setSize(Math.max(2, Math.floor(w * pr)), Math.max(2, Math.floor(h * pr)));
    bokehUniforms.uResolution.value.set(Math.max(2, Math.floor(w * pr)), Math.max(2, Math.floor(h * pr)));
  }
}
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));

let cinemaCamOverride = null;
let driveAutopilot = false;

// ============================================================================
// 15B. CINEMA BOKEH DEPTH-OF-FIELD PASS & CURATED MACRO AUTO-TOUR DIRECTOR RIG
// ============================================================================
let autoTourActive = false;
let autoTourTime = 0;
let autoTourManualStop = -1;
let bokehManualOverride = null; // { enabled, focusDist, aperture, focalLengthMm }

const AUTO_TOUR_STOPS = [
  {
    name: 'MACRO · WET STAINLESS & RAIN BEADS · f/2.0',
    pos: new THREE.Vector3(0.88, 1.06, -0.35),
    target: new THREE.Vector3(-1.75, 0.78, -3.48),
    fov: 39,
    focusDist: 3.15,
    aperture: 2.2,
    focalLengthMm: 45,
    duration: 7.0
  },
  {
    name: 'OVERLOOK · MOONLIT VALLEY & GOD RAYS · f/4.0',
    pos: new THREE.Vector3(1.45, 2.25, 6.75),
    target: new THREE.Vector3(-2.75, 3.05, -24.0),
    fov: 45,
    focusDist: 10.5,
    aperture: 4.0,
    focalLengthMm: 35,
    duration: 6.5
  },
  {
    name: 'SIDE STREET · IVY, LANTERN & GLASS SIGN · f/2.2',
    pos: new THREE.Vector3(4.55, 1.85, -3.25),
    target: new THREE.Vector3(10.55, 1.92, -8.35),
    fov: 42,
    focusDist: 7.4,
    aperture: 2.2,
    focalLengthMm: 50,
    duration: 7.0
  },
  {
    name: 'VIADUCT · EMERALD MIST & FIREFLIES · f/2.8',
    pos: new THREE.Vector3(-5.15, 2.15, -6.25),
    target: new THREE.Vector3(-5.85, 1.45, -32.0),
    fov: 44,
    focusDist: 14.0,
    aperture: 2.8,
    focalLengthMm: 35,
    duration: 6.5
  }
];

function setAutoTour(active) {
  autoTourActive = Boolean(active);
  autoTourManualStop = -1;
  if (autoTourActive) {
    if (isDriving || alleyOpen) {
      focusView('courtyard', { silent: true, keepTour: true });
    }
    autoTourTime = 0;
  }
  document.body.classList.toggle('is-touring', autoTourActive);
  if (dom.tourBtn) {
    dom.tourBtn.classList.toggle('is-active', autoTourActive);
    dom.tourBtn.setAttribute('aria-pressed', String(autoTourActive));
  }
  if (dom.tourCaption) {
    dom.tourCaption.setAttribute('aria-hidden', String(!autoTourActive));
  }
  return autoTourActive;
}

let bokehRT = null;
let bokehDepthTex = null;
const bokehUniforms = {
  tColor: { value: null },
  tDepth: { value: null },
  uResolution: { value: new THREE.Vector2(Math.max(2, window.innerWidth), Math.max(2, window.innerHeight)) },
  uNear: { value: camera.near },
  uFar: { value: camera.far },
  uFocusDist: { value: 3.4 },
  uAperture: { value: 2.0 },
  uFocalLengthMm: { value: 50.0 },
  uExposure: { value: THEME_PALETTES[activeTheme].exposure },
  uTime: { value: 0.0 }
};

function ensureBokehRT() {
  if (bokehRT) return bokehRT;
  const pr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const w = Math.max(2, Math.floor(window.innerWidth * pr));
  const h = Math.max(2, Math.floor(window.innerHeight * pr));
  bokehDepthTex = new THREE.DepthTexture(w, h);
  bokehDepthTex.type = THREE.UnsignedIntType;
  bokehRT = new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType,
    depthTexture: bokehDepthTex,
    samples: 0
  });
  bokehUniforms.tColor.value = bokehRT.texture;
  bokehUniforms.tDepth.value = bokehDepthTex;
  bokehUniforms.uResolution.value.set(w, h);
  return bokehRT;
}

const bokehScene = new THREE.Scene();
const bokehCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const bokehMat = new THREE.ShaderMaterial({
  uniforms: bokehUniforms,
  depthTest: false,
  depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tColor;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uNear;
    uniform float uFar;
    uniform float uFocusDist;
    uniform float uAperture;
    uniform float uFocalLengthMm;
    uniform float uExposure;
    uniform float uTime;
    varying vec2 vUv;

    const float GOLDEN_ANGLE = 2.39996323;

    vec3 acesFilmic(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    vec3 sanitizeCol(vec3 c) {
      vec3 s = vec3(
        (c.r >= 0.0 && c.r <= 24.0) ? c.r : clamp(c.r, 0.0, 24.0),
        (c.g >= 0.0 && c.g <= 24.0) ? c.g : clamp(c.g, 0.0, 24.0),
        (c.b >= 0.0 && c.b <= 24.0) ? c.b : clamp(c.b, 0.0, 24.0)
      );
      return clamp(max(s, vec3(0.0)), 0.0, 24.0);
    }

    float linearizeDepth(float d) {
      float z = d * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-5);
    }

    float ign(vec2 p) {
      vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
      return fract(magic.z * fract(dot(p, magic.xy)));
    }

    float computeCoC(float dist) {
      float f = uFocalLengthMm * 0.001;
      float focus = max(uFocusDist, f + 0.15);
      float cocMeters = abs(dist - focus) / max(dist, 0.12) * (f * f) / max(uAperture * (focus - f), 1e-4);
      float cocNorm = cocMeters / 0.024;
      float nearDamp = (dist < focus) ? 0.42 : 1.0;
      return clamp(cocNorm * uResolution.y * nearDamp, 0.0, 14.0);
    }

    void main() {
      float cDepth = linearizeDepth(texture2D(tDepth, vUv).r);
      float cCoC = computeCoC(cDepth);
      vec3 cCol = sanitizeCol(texture2D(tColor, vUv).rgb);

      vec3 outCol = cCol;
      if (cCoC >= 0.65) {
        vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
        float ang = ign(gl_FragCoord.xy) * 6.2831853;
        float ca = cos(ang), sa = sin(ang);
        mat2 rot = mat2(ca, -sa, sa, ca);

        vec3 acc = cCol;
        float wSum = 1.0;
        for (int i = 0; i < 32; i++) {
          float r = sqrt((float(i) + 0.5) / 32.0);
          float th = float(i) * GOLDEN_ANGLE;
          vec2 disk = rot * (vec2(cos(th), sin(th)) * r);
          vec2 suv = clamp(vUv + disk * cCoC * invRes, vec2(0.002), vec2(0.998));
          float sDepth = linearizeDepth(texture2D(tDepth, suv).r);
          float sCoC = computeCoC(sDepth);
          vec3 sCol = sanitizeCol(texture2D(tColor, suv).rgb);
          float fgLeak = (sDepth < cDepth - 0.14) ? smoothstep(0.0, cCoC, sCoC) : 1.0;
          float lum = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
          float bokehHighlight = 1.0 + clamp(lum - 0.65, 0.0, 1.2) * 0.42;
          float w = fgLeak * bokehHighlight;
          acc += sCol * w;
          wSum += w;
        }
        outCol = acc / max(wSum, 1e-4);
      }

      // Filmic HDR exposure + ACES highlight roll-off + whisper-subtle cinema vignette & micro film grain
      outCol = acesFilmic(outCol * uExposure);
      vec2 dc = vUv - 0.5;
      float vig = 1.0 - dot(dc, dc) * 0.24;
      float grain = (ign(gl_FragCoord.xy + uTime * 31.7) - 0.5) * 0.012;
      outCol = linearToSRGB(clamp(outCol * vig + grain, 0.0, 1.0));
      gl_FragColor = vec4(outCol, 1.0);
    }
  `
});
bokehScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bokehMat));

// Zero-Mutation Real-Time Lit <-> Wireframe Inspect Sweep (X or setWireframeSweep(0..1))
skyDome.userData.skipWireframe = true;
moonGroup.userData.skipWireframe = true;
morningSunGlow.userData.skipWireframe = true;
godRayGroup.userData.skipWireframe = true;
driveReflectOverlay.userData.skipWireframe = true;
carContactShadow.userData.skipWireframe = true;
dappledShadowPlane.userData.skipWireframe = true;
idleVaporGroup.userData.skipWireframe = true;
const wireframeSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0x7ec8ff,
  secondaryHex: 0xf0c86e,
  backdropHex: 0x050a12,
  maxDist: 165.0
});

// Lightweight Edge-Weighted Radial Speed-Streak Vignette (Active ONLY during high-speed Drive / Boost — center DeLorean stays razor-sharp!)
const speedOverlayScene = new THREE.Scene();
const speedOverlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const speedStreakUniforms = {
  uTime: { value: 0 },
  uIntensity: { value: 0 },
  uBoost: { value: 0 },
  uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) }
};
const speedStreakMat = new THREE.ShaderMaterial({
  uniforms: speedStreakUniforms,
  transparent: true,
  depthTest: false,
  depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform float uTime;
    uniform float uIntensity;
    uniform float uBoost;
    uniform float uAspect;
    varying vec2 vUv;

    float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() {
      if (uIntensity < 0.01) discard;
      vec2 p = (vUv - vec2(0.5, 0.46)) * vec2(uAspect, 1.0);
      float r = length(p);
      // Keep center DeLorean & wet reflections 100% razor-sharp!
      float edgeMask = smoothstep(0.46, 0.98, r);
      if (edgeMask < 0.005) discard;

      // Razor-fine high-frequency optical speed needles along the outer perimeter (zero chunky ovals!)
      float ang = atan(p.y, p.x);
      float sector = floor(ang * 140.0);
      float f = fract(ang * 140.0);
      float seed = hash1(sector + 19.3);
      float rayWidth = smoothstep(0.42, 0.04, abs(f - 0.5));
      float wave = pow(max(0.0, sin(r * 12.0 - uTime * (22.0 + uBoost * 24.0) + seed * 6.283)), 6.0);
      float streak = rayWidth * wave * step(0.58, seed) * edgeMask * uIntensity;

      vec3 streakCol = mix(vec3(0.68, 0.86, 0.96), vec3(0.38, 0.88, 1.0), uBoost);
      float vigAlpha = edgeMask * edgeMask * (0.12 + 0.14 * uBoost) * uIntensity;
      vec3 col = mix(vec3(0.02, 0.05, 0.09), streakCol, clamp(streak * 2.4, 0.0, 1.0));
      float alpha = clamp(vigAlpha + streak * (0.18 + 0.24 * uBoost), 0.0, 0.44);
      gl_FragColor = vec4(col, alpha);
    }
  `
});
const speedStreakQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), speedStreakMat);
speedOverlayScene.add(speedStreakQuad);

window.__BEVELEZ_SCENE__ = {
  focusView: (name) => focusView(name),
  toggleDrive: (force) => toggleDrive(force),
  toggleAlleyway: (force) => toggleAlleyway(force),
  setTheme: (mode) => setTheme(mode),
  toggleAudio: () => audio.toggle(),
  nextSoundscape: () => {
    const sc = audio.nextSoundscape();
    if (!audio.isPlaying) audio.start();
    return sc.name;
  },
  triggerBoost: () => triggerBoost(),
  playClick: () => audio.playClick(),
  setDriveAutopilot: (on) => { driveAutopilot = Boolean(on); },
  toggleAutoTour: (force) => setAutoTour(typeof force === 'boolean' ? force : !autoTourActive),
  setAutoTourStop: (idx) => {
    setAutoTour(true);
    autoTourManualStop = THREE.MathUtils.clamp(idx | 0, 0, AUTO_TOUR_STOPS.length - 1);
    const st = AUTO_TOUR_STOPS[autoTourManualStop];
    camPosCurrent.copy(st.pos);
    camTargetCurrent.copy(st.target);
    camFovCurrent = st.fov;
    if (dom.tourCaptionText) dom.tourCaptionText.textContent = st.name;
    return st.name;
  },
  setBokeh: (enabled, focusDist = 3.4, aperture = 1.8, focalLengthMm = 50) => {
    bokehManualOverride = enabled ? { enabled: true, focusDist, aperture, focalLengthMm } : null;
  },
  setWireframeSweep: (progress) => {
    const val = wireframeSweep.setProgress(progress);
    renderer.render(scene, camera);
    wireframeSweep.render();
    return val;
  },
  triggerWireframeSweep: () => wireframeSweep.triggerSweep(),
  setCinemaCamera: (posArr, targetArr, fovVal = 45) => {
    cinemaCamOverride = {
      pos: new THREE.Vector3(...posArr),
      target: new THREE.Vector3(...targetArr),
      fov: fovVal
    };
  },
  clearCinemaCamera: () => { cinemaCamOverride = null; },
  getState: () => ({
    view: currentView,
    alleyOpen,
    isDriving,
    theme: activeTheme,
    audioPlaying: audio.isPlaying,
    soundscape: audio.currentName,
    uiHidden,
    carLoaded: carModelLoaded,
    carCompiled,
    gpuPrewarmDone,
    assetsReady: carModelLoaded && heroAssetsLoaded >= HERO_ASSETS_TOTAL,
    heroAssetsLoaded,
    driveSpeed: Math.round(driveSpeed),
    driveStreak,
    driveScore: Math.round(driveScore),
    wireframeSweep: wireframeSweep.progress,
    fps: Math.round(smoothedFps),
    drawCalls: renderer.info.render.calls,
    programs: renderer.info.programs ? renderer.info.programs.length : 0
  })
};

// ============================================================================
// 15B. ZERO-FLASH STAGGERED GPU PREWARM (Eliminates Drive, Boost & Side-Street Stutters!)
// ============================================================================
const driveWarmupCam = new THREE.PerspectiveCamera(50, 1.5, 0.3, 320);
driveWarmupCam.position.set(0, 2.5, 6.2);
driveWarmupCam.lookAt(0, 0.8, -28);
driveWarmupCam.updateMatrixWorld(true);

let driveDeltaPrewarmTimer = null;

function prewarmSpeedAndBoost() {
  if (document.hidden) return;
  const prevBoostVis = boostPlumeGroup.visible;
  const prevPlumeInt = boostPlumeUniforms.uIntensity.value;
  const prevStreakInt = speedStreakUniforms.uIntensity.value;
  const prevStreakBoost = speedStreakUniforms.uBoost.value;
  try {
    // 1. Compile radial speed-streak full-screen overlay against default screen framebuffer (matches TONE_MAPPING!)
    speedStreakUniforms.uIntensity.value = 0.65;
    speedStreakUniforms.uBoost.value = 1.0;
    speedStreakUniforms.uAspect.value = camera.aspect;
    renderer.compile(speedOverlayScene, speedOverlayCam);

    // 2. Compile twin electric-blue boost plume ShaderMaterials & vent flare sprites
    boostPlumeGroup.visible = true;
    boostPlumeUniforms.uIntensity.value = 1.0;
    renderer.compile(boostPlumeGroup, camera, scene);
  } catch {}
  finally {
    speedStreakUniforms.uIntensity.value = prevStreakInt;
    speedStreakUniforms.uBoost.value = prevStreakBoost;
    boostPlumeGroup.visible = prevBoostVis;
    boostPlumeUniforms.uIntensity.value = prevPlumeInt;
  }
}

function prewarmSideStreetTubes() {
  if (document.hidden || neonTubeGroup.visible) return;
  try {
    neonTubeGroup.visible = true;
    renderer.compile(neonTubeGroup, camera, scene);
  } catch {}
  finally {
    neonTubeGroup.visible = currentView === 'alley';
  }
}

function prewarmDrivePass(passKind) {
  if (isDriving || document.hidden) return;
  const prevCourt = courtyardGroup.visible;
  const prevBlvd = boulevardGroup.visible;
  const prevBoost = boostPlumeGroup.visible;
  const prevPlumeInt = boostPlumeUniforms.uIntensity.value;
  const prevShadows = renderer.shadowMap.enabled;
  const prevTarget = renderer.getRenderTarget();
  const prevRoad = blvdRoad.visible;
  const prevReflOv = driveReflectOverlay.visible;
  const prevContact = carContactShadow.visible;
  const prevHead = headRoadBounce.visible;
  const prevTail = tailRoadBounce.visible;
  const prevBoostDecal = boostRoadBounce.visible;
  try {
    courtyardGroup.visible = false;
    boulevardGroup.visible = true;
    boostPlumeGroup.visible = true;
    boostPlumeUniforms.uIntensity.value = 1.0;

    if (passKind === 'lit') {
      // Pre-compile exact Drive Mode shadowed PBR shaders (NUM_POINT_LIGHTS = 6) + driveReflectMat!
      renderer.shadowMap.enabled = true;
      renderer.compile(scene, driveWarmupCam);
    } else if (passKind === 'reflect') {
      // Allocate driveReflectRT FBO & pre-compile exact shadowless Drive reflection shaders in 1 offscreen pass!
      blvdRoad.visible = false;
      driveReflectOverlay.visible = false;
      carContactShadow.visible = false;
      headRoadBounce.visible = false;
      tailRoadBounce.visible = false;
      boostRoadBounce.visible = false;
      renderer.shadowMap.enabled = false;

      driveReflectCam.fov = 50;
      driveReflectCam.aspect = Math.max(0.5, camera.aspect);
      driveReflectCam.near = camera.near;
      driveReflectCam.far = camera.far;
      driveReflectCam.updateProjectionMatrix();
      driveReflectCam.position.set(0, -2.5, 6.2);
      driveReflectCam.up.set(0, 1, 0);
      driveReflectCam.lookAt(0, -0.8, -28);
      driveReflectCam.updateMatrixWorld(true);

      renderer.setRenderTarget(driveReflectRT);
      renderer.clear();
      renderer.render(scene, driveReflectCam);
      renderer.setRenderTarget(prevTarget);
    }
  } catch {}
  finally {
    courtyardGroup.visible = prevCourt;
    boulevardGroup.visible = prevBlvd;
    boostPlumeGroup.visible = prevBoost;
    boostPlumeUniforms.uIntensity.value = prevPlumeInt;
    blvdRoad.visible = prevRoad;
    driveReflectOverlay.visible = prevReflOv;
    carContactShadow.visible = prevContact;
    headRoadBounce.visible = prevHead;
    tailRoadBounce.visible = prevTail;
    boostRoadBounce.visible = prevBoostDecal;
    renderer.shadowMap.enabled = prevShadows;
    renderer.setRenderTarget(prevTarget);
  }
}

function scheduleDriveDeltaPrewarm() {
  if (!gpuPrewarmStarted || isDriving) return;
  if (driveDeltaPrewarmTimer) clearTimeout(driveDeltaPrewarmTimer);
  driveDeltaPrewarmTimer = setTimeout(() => {
    driveDeltaPrewarmTimer = null;
    if (isDriving || document.hidden) return;
    requestAnimationFrame(() => {
      prewarmDrivePass('lit');
      setTimeout(() => {
        if (!isDriving && !document.hidden) {
          requestAnimationFrame(() => prewarmDrivePass('reflect'));
        }
      }, 90);
    });
  }, 180);
}

function scheduleGpuPrewarm() {
  if (gpuPrewarmStarted) return;
  gpuPrewarmStarted = true;
  // Staggered zero-flash warmup steps spaced gently between frames after Overlook reveal
  const steps = [
    () => {
      // Queue static Drive / Boost / Side Street canvas & road PBR textures for smooth 2-per-frame GPU upload
      [
        gantrySignTex,
        roadPoolTex,
        boostRoadBounceMat.map,
        headRoadBounceMat.map,
        tailRoadBounceMat.map,
        vaporPuffTex,
        neonFloorPoolMat.map,
        boulevardCobblePBR.map,
        boulevardCobblePBR.normalMap,
        boulevardCobblePBR.roughnessMap
      ].forEach(queueTextureUpload);
    },
    () => prewarmSpeedAndBoost(),
    () => prewarmSideStreetTubes(),
    () => prewarmDrivePass('lit'),
    () => {
      prewarmDrivePass('reflect');
      gpuPrewarmDone = true;
    }
  ];
  let idx = 0;
  const runNext = () => {
    if (idx >= steps.length) return;
    const stepFn = steps[idx++];
    setTimeout(() => {
      requestAnimationFrame(() => {
        stepFn();
        runNext();
      });
    }, idx === 1 ? 140 : 110);
  };
  runNext();
}

// ============================================================================
// 16. MAIN ANIMATION LOOP
// ============================================================================
let lastTime = performance.now();
let elapsed = 0;
let frameCount = 0;
let lastShadowHeroCount = -1;
let smoothedFps = 60;
let loaderDismissed = false;

const _tmpColor = new THREE.Color();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _blueCore = new THREE.Color(0xeef9ff);
const _blueDim = new THREE.Color(0x285680);

const _godRayDark = new THREE.Color('#a8e4ea');
const _godRayMist = new THREE.Color('#fff0d6');

function applyThemeBlend(t) {
  const d = THEME_PALETTES.dark;
  const l = THEME_PALETTES.light;

  scene.background.copy(d.bg).lerp(l.bg, t);
  fog.color.copy(d.fog).lerp(l.fog, t);
  fog.density = THREE.MathUtils.lerp(d.fogDensity, l.fogDensity, t);

  skyUniforms.uTopColor.value.copy(d.skyTop).lerp(l.skyTop, t);
  skyUniforms.uMidColor.value.copy(d.skyMid).lerp(l.skyMid, t);
  skyUniforms.uHorizonColor.value.copy(d.skyHorizon).lerp(l.skyHorizon, t);
  skyUniforms.uAuroraColor.value.copy(d.auroraColor).lerp(l.auroraColor, t);
  skyUniforms.uStarAlpha.value = THREE.MathUtils.lerp(d.starAlpha, l.starAlpha, t);

  hemiLight.color.copy(d.hemiSky).lerp(l.hemiSky, t);
  hemiLight.groundColor.copy(d.hemiGround).lerp(l.hemiGround, t);
  hemiLight.intensity = THREE.MathUtils.lerp(d.hemiIntensity, l.hemiIntensity, t);

  moonLight.position.copy(MOON_LIGHT_POS_DARK).lerp(MOON_LIGHT_POS_MIST, t);
  moonLight.color.copy(d.moonLightColor).lerp(l.moonLightColor, t);
  moonLight.intensity = THREE.MathUtils.lerp(d.moonLightIntensity, l.moonLightIntensity, t);
  rimLight.color.copy(d.rimColor).lerp(l.rimColor, t);
  rimLight.intensity = THREE.MathUtils.lerp(d.rimIntensity, l.rimIntensity, t);

  const lInt = THREE.MathUtils.lerp(d.lampIntensity, l.lampIntensity, t);
  for (let i = 0; i < streetLampLights.length; i++) streetLampLights[i].intensity = lInt;
  const coneOp = THREE.MathUtils.lerp(0.11, 0.03, t);
  for (let i = 0; i < lampCones.length; i++) lampCones[i].uniforms.uOpacity.value = coneOp;

  puddleUniforms.uDeepColor.value.copy(d.puddleDeep).lerp(l.puddleDeep, t);
  puddleUniforms.uSkyColor.value.copy(d.puddleSky).lerp(l.puddleSky, t);
  puddleUniforms.uMoonColor.value.copy(d.puddleMoon).lerp(l.puddleMoon, t);

  stoneMat.color.copy(d.stoneTint).lerp(l.stoneTint, t);
  streetCobbleMat.color.copy(d.cobbleTint).lerp(l.cobbleTint, t);
  viaductDeckMat.color.copy(d.cobbleTint).lerp(l.cobbleTint, t);
  // Deeper moonlit blue-slate wet cobbles in Drive Mode so golden streetlight pools pop rhythmically!
  boulevardCobbleMat.color.set('#3b4e5e').lerp(l.cobbleTint, t);
  viaductPoolMat.opacity = THREE.MathUtils.lerp(0.78, 0.22, t);
  roadPoolMat.opacity = THREE.MathUtils.lerp(0.94, 0.26, t);
  streetCobbleMat.envMapIntensity = THREE.MathUtils.lerp(1.02, 0.52, t);
  dappledShadowMat.opacity = THREE.MathUtils.lerp(0.24, 0.80, t);

  mistUniforms.uColor.value.copy(d.mistColor).lerp(l.mistColor, t);
  mistUniforms.uOpacity.value = THREE.MathUtils.lerp(d.mistOpacity, l.mistOpacity, t);
  godRayUniforms.uColor.value.copy(_godRayDark).lerp(_godRayMist, t);
  godRayUniforms.uOpacity.value = THREE.MathUtils.lerp(d.godRayOpacity, l.godRayOpacity, t);
  rainMat.opacity = THREE.MathUtils.lerp(d.rainOpacity, l.rainOpacity, t);
  headConeMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(0.16, 0.045, t);
  moonDiskMat.opacity = THREE.MathUtils.lerp(d.moonOpacity, l.moonOpacity, t);
  const haloOp = THREE.MathUtils.lerp(d.moonHaloOpacity, l.moonHaloOpacity, t);
  moonHaloInner.material.opacity = haloOp;
  moonHaloOuter.material.opacity = haloOp * 0.65;
  morningSunGlow.material.opacity = THREE.MathUtils.lerp(0.0, 0.36, t);
  alpineRangeUniforms.uMistColor.value.copy(d.fog).lerp(l.fog, t);
  alpineRangeUniforms.uThemeBlend.value = t;
  fireflyUniforms.uOpacity.value = THREE.MathUtils.lerp(0.88, 0.24, t);
  renderer.toneMappingExposure = THREE.MathUtils.lerp(d.exposure, l.exposure, t);
}

function drawAudioVisualizer(nowSec) {
  if (!visCtx || !dom.visualizer) return;
  const w = dom.visualizer.width;
  const h = dom.visualizer.height;
  visCtx.clearRect(0, 0, w, h);

  const bars = 8;
  const barW = 2;
  const gap = (w - bars * barW) / (bars + 1);
  const data = audio.getFrequencyData();
  const isLight = activeTheme === 'light';

  for (let i = 0; i < bars; i++) {
    let amp;
    if (audio.isPlaying) {
      const bin = Math.min(data.length - 1, 2 + i * 3);
      amp = Math.max(0.16, (data[bin] / 255) * 0.92 + 0.08 * Math.sin(nowSec * 3.1 + i));
    } else {
      amp = 0.14 + 0.04 * Math.sin(nowSec * 1.1 + i * 0.6);
    }
    const bh = Math.max(2, Math.round(amp * (h - 2)));
    const x = Math.round(gap + i * (barW + gap));
    const y = Math.round((h - bh) * 0.5);
    visCtx.fillStyle = audio.isPlaying
      ? (i % 3 === 0 ? '#d99622' : (isLight ? '#18181c' : '#f5f4f0'))
      : (isLight ? 'rgba(20,20,24,0.28)' : 'rgba(245,244,240,0.28)');
    visCtx.fillRect(x, y, barW, bh);
  }
}

function updateDriveSimulation(dt) {
  driveElapsedSec += dt;
  const wallDriveSec = driveStartWallMs > 0 ? (performance.now() - driveStartWallMs) * 0.001 : driveElapsedSec;
  if (dom.driveHint && !dom.driveHint.classList.contains('is-faded') && (driveElapsedSec > 3.2 || wallDriveSec > 3.2)) {
    dom.driveHint.classList.add('is-faded');
  }
  if (driveBoostTimer > 0) driveBoostTimer = Math.max(0, driveBoostTimer - dt);
  if (driveRailCooldown > 0) driveRailCooldown = Math.max(0, driveRailCooldown - dt);

  const boosting = driveBoostTimer > 0;
  const accelerating = driveKeys.up;
  const braking = driveKeys.down && !boosting;
  const prevSpeed = driveSpeed;
  const prevVelX = driveVelX;

  // Weighted longitudinal speed curve (effortless 76 MPH cruise, 98 MPH throttle surge, 138 MPH flux boost, 46 MPH trail-brake)
  let targetSpd = 76;
  let accelRate = 2.0;
  if (boosting) {
    targetSpd = 138;
    accelRate = 3.6;
  } else if (accelerating) {
    targetSpd = 98;
    accelRate = 2.45;
  } else if (braking) {
    targetSpd = 46;
    accelRate = 3.4;
  }
  // Subtle aerodynamic scrub when holding a high slip-angle drift
  const slipDrag = Math.min(10, Math.abs(driveSlipAngle) * 28);
  driveSpeed += (Math.max(42, targetSpd - slipDrag) - driveSpeed) * (1 - Math.exp(-dt * accelRate));
  const driveLongAccel = (driveSpeed - prevSpeed) / Math.max(0.001, dt);

  // Smooth electric-blue twin thruster plume & road bounce blend
  const boostTarget = boosting ? 1.0 : 0.0;
  boostVisualBlend += (boostTarget - boostVisualBlend) * (1 - Math.exp(-dt * (boosting ? 9.5 : 4.2)));
  boostPlumeGroup.visible = boostVisualBlend > 0.015;
  boostPlumeUniforms.uTime.value = elapsed;
  boostPlumeUniforms.uIntensity.value = boostVisualBlend;
  const stretchZ = 0.55 + 0.65 * boostVisualBlend + Math.sin(elapsed * 48) * 0.06 * boostVisualBlend;
  for (let i = 0; i < boostOuterCones.length; i++) {
    boostOuterCones[i].scale.set(0.85 + 0.25 * boostVisualBlend, 0.85 + 0.25 * boostVisualBlend, stretchZ);
    boostCoreCones[i].scale.set(0.85 + 0.20 * boostVisualBlend, 0.85 + 0.20 * boostVisualBlend, stretchZ * 0.92);
  }
  boostRoadBounceMat.opacity = boostVisualBlend * 0.88;
  boostRoadLight.intensity = boostVisualBlend * 6.5;
  tailRoadBounceMat.opacity = braking ? 0.98 : 0.62;

  const worldMPS = driveSpeed * 0.447;
  const speedNorm = THREE.MathUtils.clamp((driveSpeed - 46) / 92, 0, 1);
  const isNarrowPortrait = (window.innerWidth / Math.max(1, window.innerHeight)) < 0.65;
  const maxLaneX = isNarrowPortrait ? 2.25 : 4.55;
  const keySteer = (driveKeys.right ? 1 : 0) - (driveKeys.left ? 1 : 0);
  let desiredSteer = keySteer;

  if (driveAutopilot) {
    // Choreographed silky zero-collision S-curve weave showcase + automatic boost under BEVELEZ.AI gantry!
    const sWave = Math.sin(driveElapsedSec * 1.15) * (isNarrowPortrait ? 1.45 : 3.1);
    let bestLaneX = driveTargetX;
    let bestScore = -1e9;
    const candidateXs = isNarrowPortrait ? [-1.8, -0.9, 0.0, 0.9, 1.8] : [-3.8, -1.9, 0.0, 1.9, 3.8];
    for (let li = 0; li < candidateXs.length; li++) {
      const lx = candidateXs[li];
      let minClear = 120;
      let blocked = false;
      for (let ti = 0; ti < trafficCars.length; ti++) {
        const tc = trafficCars[ti];
        const tz = tc.mesh.position.z;
        if (Math.abs(tc.mesh.position.x - lx) < 2.25 && tz < 6.0 && tz > -68.0) {
          minClear = Math.min(minClear, Math.abs(tz));
          if (Math.abs(tz) < 24.0) blocked = true;
        }
      }
      const laneScore = (blocked ? -200 : minClear) - Math.abs(lx - sWave) * 4.5 - Math.abs(lx - driveCarX) * 0.65;
      if (laneScore > bestScore) {
        bestScore = laneScore;
        bestLaneX = lx;
      }
    }
    driveTargetX += (bestLaneX - driveTargetX) * (1 - Math.exp(-dt * 4.2));
    // Proportional-derivative steering command through the real slip-angle chassis model
    desiredSteer = THREE.MathUtils.clamp((driveTargetX - driveCarX) * 0.78 - driveVelX * 0.14, -1, 1);
    if (bevelezGantryBay && !boosting && driveElapsedSec > 0.65) {
      const gz = bevelezGantryBay.position.z - 4.5;
      if (gz > -52 && gz < -16) {
        triggerBoost();
      }
    }
  } else if (driveDragActive) {
    // Silky touch/pointer steering routed through progressive steering & tire grip
    driveTargetX = THREE.MathUtils.clamp(driveTargetX, -maxLaneX, maxLaneX);
    desiredSteer = THREE.MathUtils.clamp((driveTargetX - driveCarX) * 0.85 - driveVelX * 0.12, -1, 1);
  } else {
    driveTargetX = driveCarX;
  }

  // 1. Progressive Speed-Sensitive Steering (smooth low-speed agility, poised high-speed stability — zero digital snap!)
  const steerRamp = Math.abs(desiredSteer) > 0.02 ? (5.4 - speedNorm * 1.1) : (6.0 + speedNorm * 2.8);
  driveSteerAngle += (desiredSteer - driveSteerAngle) * (1 - Math.exp(-dt * steerRamp));
  const steerAuthority = THREE.MathUtils.lerp(1.18, 0.72, speedNorm);

  // 2. Real Lateral Slip-Angle Buildup & Smooth Counter-Steer Drift Recovery on Viaduct Curves
  const maxHeading = 0.25 * steerAuthority;
  const targetHeading = driveSteerAngle * maxHeading;
  const headingRate = Math.abs(desiredSteer) > 0.02 ? 6.8 : 7.8;
  driveHeading += (targetHeading - driveHeading) * (1 - Math.exp(-dt * headingRate));

  // Gentle sweeping viaduct camber texture (keeps road feeling alive without pushing an idle car into a rail)
  const centerMargin = 1.0 - THREE.MathUtils.clamp(Math.abs(driveCarX) / maxLaneX, 0, 1);
  const viaductCurveDrift = Math.sin(roadScrollZ * 0.011) * 0.34 * centerMargin * (0.4 + 0.6 * speedNorm);

  // Pacejka-style saturating wet-cobble lateral cornering response + counter-steer stability recovery
  const targetLatVel = Math.sin(driveHeading) * worldMPS * 0.78;
  const slipDelta = targetLatVel - driveVelX;
  const wetGrip = braking ? 4.4 : (Math.abs(driveSteerAngle) > 0.72 && speedNorm > 0.35 ? 5.1 : 6.6);
  const satSlip = Math.tanh(slipDelta / 7.2) * 7.2;
  driveVelX += (satSlip * wetGrip + viaductCurveDrift) * dt;
  driveCarX += driveVelX * dt;

  // Track aerodynamic/tire slip angle for expressive drift yaw & smooth recovery
  const rawSlip = Math.atan2(driveVelX - targetLatVel, Math.max(14, worldMPS));
  driveSlipAngle += (THREE.MathUtils.clamp(rawSlip, -0.22, 0.22) - driveSlipAngle) * (1 - Math.exp(-dt * 9.0));

  // 3. Soft Elastic Guardrail Deflection (ZERO hard wall pinning!)
  const railCushion = maxLaneX - 0.58;
  const absX = Math.abs(driveCarX);
  if (absX > railCushion) {
    const signX = Math.sign(driveCarX);
    const pen = absX - railCushion;
    // Smooth progressive inward cushion force before reaching stone parapet
    driveVelX -= signX * (pen * 20.0 + pen * pen * 34.0) * dt;
    driveHeading *= Math.exp(-dt * 7.5);
    if (absX >= maxLaneX) {
      const impactOut = driveVelX * signX;
      driveCarX = signX * maxLaneX;
      if (impactOut > 0) {
        driveVelX = -signX * Math.max(1.8, Math.min(5.2, impactOut * 0.46));
        driveHeading = -signX * 0.055;
        if (impactOut > 2.6 && driveRailCooldown <= 0) {
          driveRailCooldown = 0.45;
          driveBumpShake = Math.max(driveBumpShake, Math.min(0.32, impactOut * 0.055));
          audio.playBump();
        }
      }
    }
  }

  // 4. Weighted Chassis Pitch/Roll Suspension Dynamics
  const driveLatG = THREE.MathUtils.clamp((driveVelX - prevVelX) / Math.max(0.001, dt), -24, 24);
  const targetPitch = THREE.MathUtils.clamp(
    driveLongAccel * 0.0013 + boostVisualBlend * 0.030 - (braking ? 0.032 : 0),
    -0.048,
    0.055
  );
  const targetRoll = THREE.MathUtils.clamp(
    -driveVelX * 0.0115 - driveLatG * 0.0036 - driveSlipAngle * 0.14,
    -0.095,
    0.095
  );
  // Spring-damper body weight transfer (natural rebound without wobbling)
  driveChassisPitchVel += ((targetPitch - driveChassisPitch) * 34.0 - driveChassisPitchVel * 8.6) * dt;
  driveChassisPitch += driveChassisPitchVel * dt;
  driveChassisRollVel += ((targetRoll - driveChassisRoll) * 30.0 - driveChassisRollVel * 8.2) * dt;
  driveChassisRoll += driveChassisRollVel * dt;

  // 5. Second-Order Critically-Damped Spring Chase Camera (breathes smoothly with curves & speed!)
  const camK = isNarrowPortrait ? 44.0 : 18.5;
  const camDamp = isNarrowPortrait ? 13.0 : 8.2;
  const camAccelX = (driveCarX - driveCamLagX) * camK - driveCamVelX * camDamp;
  driveCamVelX += camAccelX * dt;
  driveCamLagX += driveCamVelX * dt;
  const targetCamBank = THREE.MathUtils.clamp(-driveVelX * 0.0085 - driveLatG * 0.0018, -0.052, 0.052);
  driveCamBank += (targetCamBank - driveCamBank) * (1 - Math.exp(-dt * 5.6));

  // Subtle wet-cobble suspension ripple + pitch squat
  const cobbleHeave = Math.sin(roadScrollZ * 1.45) * 0.0045 + Math.cos(roadScrollZ * 3.1) * 0.0022;
  carGroup.position.x = driveCarX;
  carGroup.position.y = 0.012 + cobbleHeave - Math.abs(driveChassisRoll) * 0.06;
  carGroup.position.z = 0;
  carGroup.rotation.y = THREE.MathUtils.clamp(-(driveHeading + driveSlipAngle * 0.65), -0.32, 0.32);
  carGroup.rotation.z = driveChassisRoll;
  carGroup.rotation.x = driveChassisPitch;

  for (let i = 0; i < carWheels.length; i++) {
    carWheels[i].rotation.x -= worldMPS * dt * 2.8;
  }

  roadScrollZ += worldMPS * dt;
  boulevardCobblePBR.map.offset.y = (roadScrollZ * 0.22) % 1;
  boulevardCobblePBR.normalMap.offset.y = boulevardCobblePBR.map.offset.y;
  boulevardCobblePBR.roughnessMap.offset.y = boulevardCobblePBR.map.offset.y;

  const span = BAY_COUNT * BAY_SPACING;
  for (let i = 0; i < blvdBays.length; i++) {
    blvdBays[i].position.z += worldMPS * dt;
    if (blvdBays[i].position.z > 22) blvdBays[i].position.z -= span;
  }

  for (let i = 0; i < blvdSweepLights.length; i++) {
    const phase = ((roadScrollZ + i * BAY_SPACING) % (BAY_SPACING * 2)) - BAY_SPACING;
    blvdSweepLights[i].position.z = phase;
  }

  driveScore += worldMPS * dt * (1 + driveStreak * 0.35);
  for (let i = 0; i < trafficCars.length; i++) {
    const tc = trafficCars[i];
    tc.mesh.position.z += (worldMPS - tc.speed) * dt;
    const dz = tc.mesh.position.z - carGroup.position.z;
    const dx = Math.abs(tc.mesh.position.x - driveCarX);

    if (!tc.hit && Math.abs(dz) < 3.4 && dx < 1.55) {
      tc.hit = true;
      tc.passed = true;
      driveBumpShake = 0.45;
      if (driveStreak > 0) {
        driveStreak = 0;
        showDriveCallout('CLIPPED · STREAK RESET');
      }
      audio.playBump();
    } else if (!tc.passed && !tc.hit && dz > 1.5 && dz < 4.5) {
      tc.passed = true;
      if (dx < 3.15) {
        driveStreak++;
        const pts = Math.round(150 * driveStreak * (boosting ? 1.5 : 1));
        driveScore += pts;
        audio.playNearMiss(driveStreak);
        showDriveCallout(`NEAR MISS ×${driveStreak}  +${pts}`);
      }
    }

    // Recycle traffic cleanly behind the DeLorean before it can brush the chase camera lens / foreground corner!
    const nearCamCullZ = Math.max(2.0, camera.position.z - 5.2);
    if (tc.mesh.position.z > nearCamCullZ) {
      tc.passed = false;
      tc.hit = false;
      tc.lane = Math.floor(Math.random() * 3);
      tc.speed = 13 + Math.random() * 9;
      let farthestZ = -90;
      for (let j = 0; j < trafficCars.length; j++) {
        if (trafficCars[j].mesh.position.z < farthestZ) farthestZ = trafficCars[j].mesh.position.z;
      }
      let spawnZ = farthestZ - 24 - Math.random() * 14;
      for (let j = 0; j < trafficCars.length; j++) {
        if (j !== i && trafficCars[j].lane === tc.lane && Math.abs(trafficCars[j].mesh.position.z - spawnZ) < 18) {
          spawnZ -= 18;
        }
      }
      tc.mesh.position.set(TRAFFIC_LANES[tc.lane], 0, spawnZ);
    }
  }

  const roundedScore = Math.round(driveScore);
  if (roundedScore > driveBest) {
    driveBest = roundedScore;
    try { localStorage.setItem(BEST_SCORE_KEY, String(driveBest)); } catch {}
  }

  if (driveBumpShake > 0) driveBumpShake = Math.max(0, driveBumpShake - dt * 1.8);
  if (driveCalloutTimer > 0) {
    driveCalloutTimer -= dt;
    if (driveCalloutTimer <= 0 && dom.driveCallout) dom.driveCallout.classList.remove('is-visible');
  }
  audio.setDriveState(true, THREE.MathUtils.clamp((driveSpeed - 65) / 80, 0, 1), boosting);
  updateDriveHudNumbers();
}

function updateRainAndFireflies(dt) {
  const posAttr = rainGeo.getAttribute('position');
  const arr = posAttr.array;
  const forwardVel = isDriving ? driveSpeed * 0.34 : 0.4;
  const windX = isDriving ? -driveVelX * 0.22 : -0.9;

  for (let i = 0; i < RAIN_COUNT; i++) {
    const d = rainDrops[i];
    d.y -= d.spd * dt;
    d.x += windX * dt;
    d.z += forwardVel * dt;
    if (d.y < 0.05 || d.z > 14) {
      d.y = 11.5 + Math.random() * 3.5;
      d.x = (Math.random() - 0.5) * 32 + (isDriving ? driveCarX : 0);
      d.z = isDriving ? (-28 + Math.random() * 36) : (-16 + Math.random() * 28);
    }
    const o = i * 6;
    arr[o] = d.x; arr[o + 1] = d.y; arr[o + 2] = d.z;
    arr[o + 3] = d.x + windX * 0.032; arr[o + 4] = d.y - d.len; arr[o + 5] = d.z + forwardVel * (isDriving ? 0.048 : 0.01);
  }
  posAttr.needsUpdate = true;

  if (!isDriving) {
    const fAttr = ffGeo.getAttribute('position');
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const f = ffData[i];
      const fx = f.x + Math.sin(elapsed * f.spd + f.phase) * 0.65;
      const fy = f.y + Math.cos(elapsed * f.spd * 0.8 + f.phase) * 0.42;
      const fz = f.z + Math.sin(elapsed * f.spd * 0.6 + f.phase * 1.3) * 0.55;
      fAttr.setXYZ(i, fx, fy, fz);
    }
    fAttr.needsUpdate = true;
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  if (document.hidden) {
    lastTime = now;
    return;
  }

  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
  lastTime = now;
  elapsed += REDUCED_MOTION ? dt * 0.2 : dt;
  smoothedFps = smoothedFps * 0.92 + (1 / dt) * 0.08;

  if (Math.abs(targetThemeBlend - themeBlend) > 0.0005) {
    themeBlend += (targetThemeBlend - themeBlend) * Math.min(1, dt * 4.5);
    applyThemeBlend(themeBlend);
    renderer.shadowMap.needsUpdate = true;
  }
  // Drain up to 2 queued async texture GPU uploads per frame (zero multi-texture burst stalls on mobile!)
  if (pendingTexUploads.length > 0 && typeof renderer.initTexture === 'function') {
    const budget = isDriving ? 1 : 2;
    for (let u = 0; u < budget && pendingTexUploads.length > 0; u++) {
      const tex = pendingTexUploads.shift();
      if (tex && tex.isTexture) {
        try { renderer.initTexture(tex); } catch {}
      }
    }
  }

  // Event-driven shadow map refresh: zero per-frame static tree shadow re-rendering on Overlook!
  const driveShadowCadence = IS_MOBILE ? 6 : 3;
  if (frameCount < 10 || carShadowDirty || heroAssetsLoaded !== lastShadowHeroCount || (isDriving && frameCount % driveShadowCadence === 0)) {
    lastShadowHeroCount = heroAssetsLoaded;
    carShadowDirty = false;
    renderer.shadowMap.needsUpdate = true;
  }

  skyUniforms.uTime.value = elapsed;
  puddleUniforms.uTime.value = elapsed;
  mistUniforms.uTime.value = elapsed;
  godRayUniforms.uTime.value = elapsed;
  valleyLakeUniforms.uTime.value = elapsed;
  fireflyUniforms.uTime.value = elapsed;

  if (!REDUCED_MOTION) {
    updateRainAndFireflies(dt);
    // Gentle breeze swaying emerald pines & cliffside ferns
    for (let i = 0; i < swayingFoliage.length; i++) {
      const sf = swayingFoliage[i];
      sf.obj.rotation.z = Math.sin(elapsed * 0.95 + sf.phase) * sf.amp;
    }
  }

  if (isDriving) {
    idleVaporGroup.visible = false;
    updateDriveSimulation(dt);
  } else {
    boostPlumeGroup.visible = false;
    boostRoadBounceMat.opacity = 0;
    boostRoadLight.intensity = 0;
    // Gentle rising wispy idle exhaust vapor behind parked DeLorean (0 MPH on Moonlit Overlook!)
    idleVaporGroup.visible = !REDUCED_MOTION;
    if (!REDUCED_MOTION) {
      const vaporTheme = THREE.MathUtils.lerp(1.0, 0.42, themeBlend);
      for (let i = 0; i < idleVaporPuffs.length; i++) {
        const vp = idleVaporPuffs[i];
        const age = (elapsed * 0.34 + vp.phase) % 1.0;
        const driftX = vp.side + Math.sin(elapsed * 1.1 + i * 1.7) * 0.14 * age - 0.10 * age;
        const riseY = 0.28 + age * 0.92;
        const driftZ = 2.22 + age * 0.58;
        vp.sprite.position.set(driftX, riseY, driftZ);
        const sc = 0.26 + age * 0.82;
        vp.sprite.scale.set(sc, sc * 0.85, 1);
        vp.sprite.material.opacity = Math.sin(age * Math.PI) * 0.24 * vaporTheme;
      }
    }
    const headBase = THREE.MathUtils.lerp(5.8, 2.5, themeBlend) * (carHovered ? 1.35 : 1.0);
    headLightL.intensity = headBase;
    headLightR.intensity = headBase;
  }

  // Promenade lantern gentle warmth
  const lanternPulse = 1.0 + Math.sin(elapsed * 2.4) * 0.04 + Math.sin(elapsed * 5.8) * 0.02;
  const alleyBoost = alleyOpen ? 1.35 : alleyHovered ? 1.25 : 1.0;
  const baseLantern = THREE.MathUtils.lerp(THEME_PALETTES.dark.alleyLantern, THEME_PALETTES.light.alleyLantern, themeBlend);
  alleyLanternLight.intensity = baseLantern * lanternPulse * alleyBoost;
  lanternHalo.material.opacity = THREE.MathUtils.lerp(0.68, 0.28, themeBlend) * alleyBoost * lanternPulse;

  _tmpColor.setHex(alleyOpen || alleyHovered ? 0xffd98a : 0xd9a042);
  peepGlowMat.color.copy(_tmpColor);

  // True 3D Bent-Glass TubeGeometry side-street sign faint organic sapphire flicker!
  let steadyLevel = 0.95;
  let flickLevel = 0.96;
  if (!REDUCED_MOTION) {
    steadyLevel = 0.93 + 0.03 * Math.sin(elapsed * 9.2) + 0.015 * Math.sin(elapsed * 22.5);
    const cyc = elapsed % 4.6;
    let dip = 1.0;
    if (cyc > 3.72 && cyc < 3.81) dip = 0.28;
    else if (cyc > 3.85 && cyc < 3.92) dip = 0.54;
    else if (cyc > 3.96 && cyc < 4.01) dip = 0.18;
    else if (cyc > 4.01 && cyc < 4.26) {
      const rt = (cyc - 4.01) / 0.25;
      dip = 0.38 + 0.62 * (1 - Math.pow(1 - rt, 2));
    } else {
      const micro = Math.sin(elapsed * 18.7) * Math.sin(elapsed * 43.1);
      dip = micro > 0.93 ? 0.72 : 0.96 + 0.03 * Math.sin(elapsed * 5.8);
    }
    flickLevel = dip;
  }
  const signThemeDim = THREE.MathUtils.lerp(1.0, 0.80, themeBlend);
  neonCoreSteadyMat.color.copy(_blueDim).lerp(_blueCore, steadyLevel);
  neonGlowSteadyMat.opacity = 0.44 * steadyLevel * signThemeDim;
  neonHaloSteadyMat.opacity = 0.18 * steadyLevel * signThemeDim;

  neonCoreFlickMat.color.copy(_blueDim).lerp(_blueCore, flickLevel);
  neonGlowFlickMat.opacity = 0.48 * flickLevel * signThemeDim;
  neonHaloFlickMat.opacity = 0.20 * flickLevel * signThemeDim;

  for (let i = 0; i < neonSteadySprites.length; i++) neonSteadySprites[i].material.opacity = 0.32 * steadyLevel * signThemeDim;
  for (let i = 0; i < neonFlickSprites.length; i++) neonFlickSprites[i].material.opacity = 0.36 * flickLevel * signThemeDim;
  neonAlleyLight.intensity = currentView === 'alley'
    ? (1.1 + 1.15 * flickLevel) * signThemeDim * (alleyOpen ? 1.25 : 0.92)
    : 0;

  // Camera spring interpolation
  const preset = getCameraPreset(currentView);
  const lerpK = 1 - Math.exp(-dt * (isDriving ? 6.5 : 3.6));

  if (!IS_MOBILE && !isDriving) {
    parallaxOffset.x += (pointerNDC.x * 0.48 - parallaxOffset.x) * Math.min(1, dt * 2.8);
    parallaxOffset.y += (pointerNDC.y * 0.24 - parallaxOffset.y) * Math.min(1, dt * 2.8);
  }
  dragOrbit.x += (targetDragOrbit.x - dragOrbit.x) * Math.min(1, dt * 4.5);
  dragOrbit.y += (targetDragOrbit.y - dragOrbit.y) * Math.min(1, dt * 4.5);

  _targetPos.copy(preset.pos);
  _targetLook.copy(preset.target);

  if (isDriving) {
    const shakeX = driveBumpShake > 0 ? Math.sin(elapsed * 65) * driveBumpShake * 0.35 : 0;
    const shakeY = driveBumpShake > 0 ? Math.cos(elapsed * 52) * driveBumpShake * 0.22 : 0;
    _targetPos.x += shakeX;
    _targetPos.y += shakeY;
    const speedFov = THREE.MathUtils.clamp((driveSpeed - 70) * 0.14, -2.5, 5.5) + 7.5 * boostVisualBlend;
    camFovCurrent += (preset.fov + speedFov - camFovCurrent) * (1 - Math.exp(-dt * 4.8));
  } else {
    driveCamBank *= Math.exp(-dt * 6.0);
    const oScale = currentView === 'alley' ? 0.32 : 0.78;
    _targetPos.x += (parallaxOffset.x + dragOrbit.x) * oScale;
    _targetPos.y += (parallaxOffset.y + dragOrbit.y) * oScale * 0.55;
    _targetLook.x += dragOrbit.x * oScale * 0.5;
    camFovCurrent += (preset.fov - camFovCurrent) * lerpK;
  }

  let activeBokeh = null;
  if (cinemaCamOverride) {
    camPosCurrent.copy(cinemaCamOverride.pos);
    camTargetCurrent.copy(cinemaCamOverride.target);
    camFovCurrent = cinemaCamOverride.fov;
  } else if (autoTourActive && !isDriving) {
    autoTourTime += dt;
    let totalDur = 0;
    for (let i = 0; i < AUTO_TOUR_STOPS.length; i++) totalDur += AUTO_TOUR_STOPS[i].duration;
    let stopIdx = 0;
    let localT = 0;
    if (autoTourManualStop >= 0) {
      stopIdx = autoTourManualStop;
      localT = 0.5;
    } else {
      let rem = autoTourTime % totalDur;
      for (let i = 0; i < AUTO_TOUR_STOPS.length; i++) {
        if (rem <= AUTO_TOUR_STOPS[i].duration) {
          stopIdx = i;
          localT = rem / AUTO_TOUR_STOPS[i].duration;
          break;
        }
        rem -= AUTO_TOUR_STOPS[i].duration;
      }
    }
    const st = AUTO_TOUR_STOPS[stopIdx];
    const drift = (localT - 0.5) * 0.75;
    _targetPos.copy(st.pos);
    _targetPos.x += Math.sin(localT * Math.PI) * 0.32 + drift * 0.28;
    _targetPos.y += Math.sin(localT * Math.PI * 2) * 0.06;
    _targetLook.copy(st.target);
    const tourLerp = 1 - Math.exp(-dt * 2.1);
    camPosCurrent.lerp(_targetPos, tourLerp);
    camTargetCurrent.lerp(_targetLook, tourLerp);
    camFovCurrent += (st.fov - camFovCurrent) * tourLerp;
    if (dom.tourCaptionText && dom.tourCaptionText.textContent !== st.name) {
      dom.tourCaptionText.textContent = st.name;
    }
    activeBokeh = {
      focusDist: st.focusDist,
      aperture: st.aperture,
      focalLengthMm: st.focalLengthMm
    };
  } else {
    camPosCurrent.lerp(_targetPos, lerpK);
    camTargetCurrent.lerp(_targetLook, lerpK);
  }
  if (bokehManualOverride && bokehManualOverride.enabled) {
    activeBokeh = bokehManualOverride;
  }

  camera.position.copy(camPosCurrent);
  if (Math.abs(camera.fov - camFovCurrent) > 0.02) {
    camera.fov = camFovCurrent;
    camera.updateProjectionMatrix();
  }
  camera.up.set(Math.sin(driveCamBank), Math.cos(driveCamBank), 0);
  camera.lookAt(camTargetCurrent);

  // Render live planar mirrored wet-road reflection pass ONLY while driving (throttled for locked 60 FPS!)
  if (isDriving) {
    driveReflectUniforms.uScrollZ.value = roadScrollZ;
    driveReflectUniforms.uTime.value = elapsed;
    driveReflectUniforms.uThemeBlend.value = themeBlend;
    const reflCadence = IS_MOBILE ? 3 : 2;
    if (frameCount % reflCadence === 0 || driveElapsedSec < 0.08) {
      driveReflectCam.fov = camera.fov;
      driveReflectCam.aspect = camera.aspect;
      driveReflectCam.near = camera.near;
      driveReflectCam.far = camera.far;
      driveReflectCam.updateProjectionMatrix();
      driveReflectCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
      driveReflectCam.up.set(-camera.up.x, camera.up.y, 0);
      driveReflectCam.lookAt(camTargetCurrent.x, -camTargetCurrent.y, camTargetCurrent.z);
      driveReflectCam.updateMatrixWorld(true);
      driveReflectUniforms.uReflectMatrix.value.multiplyMatrices(driveReflectCam.projectionMatrix, driveReflectCam.matrixWorldInverse);

      blvdRoad.visible = false;
      driveReflectOverlay.visible = false;
      carContactShadow.visible = false;
      headRoadBounce.visible = false;
      tailRoadBounce.visible = false;
      boostRoadBounce.visible = false;
      const prevShadows = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false;
      renderer.setRenderTarget(driveReflectRT);
      renderer.clear();
      renderer.render(scene, driveReflectCam);
      renderer.setRenderTarget(null);
      renderer.shadowMap.enabled = prevShadows;
      blvdRoad.visible = true;
      driveReflectOverlay.visible = true;
      carContactShadow.visible = true;
      headRoadBounce.visible = true;
      tailRoadBounce.visible = true;
      boostRoadBounce.visible = true;
    }
  }

  if (activeBokeh && !isDriving) {
    const rt = ensureBokehRT();
    bokehUniforms.uNear.value = camera.near;
    bokehUniforms.uFar.value = camera.far;
    bokehUniforms.uFocusDist.value += (activeBokeh.focusDist - bokehUniforms.uFocusDist.value) * Math.min(1, dt * 3.5);
    bokehUniforms.uAperture.value += (activeBokeh.aperture - bokehUniforms.uAperture.value) * Math.min(1, dt * 3.5);
    bokehUniforms.uFocalLengthMm.value += (activeBokeh.focalLengthMm - bokehUniforms.uFocalLengthMm.value) * Math.min(1, dt * 3.5);
    bokehUniforms.uExposure.value = renderer.toneMappingExposure;
    bokehUniforms.uTime.value = elapsed;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(bokehScene, bokehCam);
  } else {
    renderer.render(scene, camera);
  }

  // Edge-weighted radial speed-streak vignette during high-speed Drive / Boost (center DeLorean razor-sharp!)
  if (isDriving) {
    const spdNorm = THREE.MathUtils.clamp((driveSpeed - 78) / 60, 0, 1);
    const streakAmt = Math.max(spdNorm * 0.45, boostVisualBlend * 0.95);
    if (streakAmt > 0.015) {
      speedStreakUniforms.uTime.value = elapsed;
      speedStreakUniforms.uIntensity.value = streakAmt;
      speedStreakUniforms.uBoost.value = boostVisualBlend;
      speedStreakUniforms.uAspect.value = camera.aspect;
      const prevAC = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(speedOverlayScene, speedOverlayCam);
      renderer.autoClear = prevAC;
    }
  }

  // Zero-mutation real-time Lit <-> Wireframe inspect sweep (0 cost when idle!)
  wireframeSweep.update(dt, elapsed);
  wireframeSweep.render();

  drawAudioVisualizer(elapsed);

  frameCount++;
  const bootElapsed = performance.now() - bootStartMs;
  const wave1Ready = carCompiled && overlookWaveReady >= OVERLOOK_WAVE_TOTAL;
  const readyToReveal = (wave1Ready && frameCount >= 2) || (carCompiled && bootElapsed > 4800 && frameCount >= 2) || (bootElapsed > 6200 && frameCount >= 2);
  if (!loaderDismissed && readyToReveal) {
    loaderDismissed = true;
    document.body.classList.add('scene-ready');
    loader.setProgress(1.0, 'Ready');
    loader.done();
    startSecondaryHeroStreams();
    scheduleGpuPrewarm();
  }
}

requestAnimationFrame(animate);
