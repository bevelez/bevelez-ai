// cosmodrome/materials.js — Afterlight WebGL2 PBR Material & Texture Library for Cosmodrome Bay 4
// Wires high-res .webp PBR maps (cosmodrome_concrete_weathered, cosmodrome_rust_steel,
// cosmodrome_hazard_floor, cosmodrome_dust_sky + Temple 3x2 ivy_foliage_atlas) onto
// createAfterlightMaterial() with:
//   - Dual-layer C++ GI v2 lightmaps (giMode: 'lightmap') on static hangar concrete & steel
//   - 6-Face 3D Ambient-Cube + per-vertex aContactAO (giMode: 'volume', flipY = false!) on ALL Blender .glb assets
//   - Stochastic triGrid anti-tiling on vaulted concrete ceilings & monolithic walls
//   - Organic rainwater floor wetPatches beneath the broken skylight + weathered stencil & hazard curb textures!

import * as THREE from 'three';
import { createAfterlightMaterial } from '../engine/afterlight/afterlight-material.js';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';
import { FLOOR_WET_PATCHES, COSMODROME_LAYOUT } from './layout.js';

const COSMO_TEX_BASE = './assets/wave1-v2/tex';
const TEMPLE_TEX_BASE = './assets/temple-v2/tex';

// Deterministic PRNG for weathered industrial stencil & hazard canvas textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Procedural 512² Aerospace Regenerative Cooling-Tube Normal, Roughness &
// Inconel/Titanium Thermal Heat-Tint Textures for 96-Segment Rocket Engine Bells!
// UV.x wraps 0..1 circumferentially; UV.y runs 0 (throat) -> 0.55 (exit lip) -> 1.0 (inner soot wall)
// ============================================================================
function createRocketNozzleTextures(aniso) {
  const w = 512;
  const h = 512;
  const rng = mulberry32(198805);

  // 1. Albedo Map: Iridescent Thermal Heat-Tint (Throat Blue-Violet -> Burnt Bronze -> Straw -> Satin Inconel -> Soot Inner!)
  const albCanvas = document.createElement('canvas');
  albCanvas.width = w; albCanvas.height = h;
  const actx = albCanvas.getContext('2d');

  // Outer bell thermal temper gradient (y = 0..286 -> throat to exit lip; y = 286..512 -> soot-to-Inconel metallic inner bore!)
  const grad = actx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.00, '#32467a'); // Heat-blued royal titanium throat
  grad.addColorStop(0.12, '#704488'); // Iridescent violet oxidation band
  grad.addColorStop(0.24, '#aa6a36'); // Rich burnt bronze Inconel temper
  grad.addColorStop(0.36, '#d2b076'); // Warm straw-gold heat zone
  grad.addColorStop(0.47, '#b8c0ca'); // Brushed satin raw Inconel / titanium alloy
  grad.addColorStop(0.54, '#88909a'); // Reinforced forged exit rim catchlight
  grad.addColorStop(0.57, '#606670'); // Beveled forged exit inner lip specular rim
  grad.addColorStop(0.63, '#3c3a40'); // Charcoal exhaust soot band near exit lip (NEVER pure pitch-black void!)
  grad.addColorStop(0.76, '#5c5a62'); // Dark satin heat-tempered Inconel inner expansion wall
  grad.addColorStop(0.88, '#7e6e60'); // Warm bronze-tinted regenerative-cooled mid-bore catching skylight!
  grad.addColorStop(1.00, '#5a504a'); // Deep convergent throat chamber
  actx.fillStyle = grad;
  actx.fillRect(0, 0, w, h);

  // Fine vertical regenerative cooling-channel tonal striations on BOTH outer bell & inner expansion contour!
  const channels = 144;
  for (let i = 0; i < channels; i++) {
    const x = (i / channels) * w;
    const cw = w / channels;
    actx.fillStyle = (i % 2 === 0) ? 'rgba(255,250,240,0.07)' : 'rgba(14,18,26,0.12)';
    actx.fillRect(x, 0, cw * 0.52, h);
  }
  // Welded circumferential reinforcement seams & tiny fastener/weld bead dots
  for (const vy of [0.16, 0.30, 0.43, 0.53, 0.68, 0.82]) {
    const py = vy * h;
    actx.fillStyle = vy < 0.55 ? 'rgba(22, 24, 30, 0.45)' : 'rgba(18, 18, 22, 0.36)';
    actx.fillRect(0, py - 2, w, 4);
    actx.fillStyle = vy < 0.55 ? 'rgba(235, 224, 205, 0.22)' : 'rgba(215, 202, 184, 0.16)';
    actx.fillRect(0, py + 2, w, 2);
  }
  // Directional supersonic exhaust soot & metallic polish streaks inside the bore!
  for (let i = 0; i < 280; i++) {
    const x = rng() * w;
    const y = h * 0.57 + rng() * h * 0.40;
    const sh = 24 + rng() * 110;
    actx.fillStyle = rng() < 0.52 ? 'rgba(14,14,18,0.22)' : 'rgba(148,132,116,0.12)';
    actx.fillRect(x, y, 1.5 + rng() * 3.5, sh);
  }

  // 2. Tangent-Space Normal Map: Sharp Vertical Regenerative Cooling Tubes on BOTH Outer & Inner Expansion Wall!
  const nrmCanvas = document.createElement('canvas');
  nrmCanvas.width = w; nrmCanvas.height = h;
  const nctx = nrmCanvas.getContext('2d');
  const nImg = nctx.createImageData(w, h);
  const nd = nImg.data;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    const ribMask = v < 0.56 ? 1.0 : 0.72; // Strong visible cooling-channel specular flutes inside the bore too!
    // Welded hoop ridges along axial V
    let dyWeld = 0.0;
    for (const vy of [0.16, 0.30, 0.43, 0.53, 0.68, 0.82]) {
      const dv = (v - vy) * 180.0;
      if (Math.abs(dv) < 3.0) dyWeld += -dv * Math.exp(-dv * dv * 0.6) * (vy < 0.55 ? 0.65 : 0.38);
    }
    for (let x = 0; x < w; x++) {
      const u = x / w;
      // 144 parallel tubular regenerative cooling channels around the circumference!
      const phase = u * channels * Math.PI * 2.0;
      const dxTube = Math.cos(phase) * 0.58 * ribMask;
      // Fine circumferential lathe brush micro-grooves
      const dyBrush = Math.sin(v * 260.0 + Math.sin(u * 18.0) * 0.5) * 0.08;
      const nx = dxTube;
      const ny = dyWeld + dyBrush;
      const nz = Math.sqrt(Math.max(0.1, 1.0 - nx * nx - ny * ny));
      const idx = (y * w + x) * 4;
      nd[idx + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);

  // 3. Roughness Map: Anisotropic Satin Titanium Outer (0.24..0.35) -> Soot-to-Satin-Metal Inner Bore (0.56 -> 0.40)!
  const rghCanvas = document.createElement('canvas');
  rghCanvas.width = w; rghCanvas.height = h;
  const rctx = rghCanvas.getContext('2d');
  const rGrad = rctx.createLinearGradient(0, 0, 0, h);
  rGrad.addColorStop(0.00, '#5a5a5a'); // 0.35 throat heat-blued
  rGrad.addColorStop(0.28, '#4a4a4a'); // 0.29 satin bronze Inconel
  rGrad.addColorStop(0.52, '#444444'); // 0.27 brushed titanium rim
  rGrad.addColorStop(0.57, '#646464'); // 0.39 beveled lip rim sheen
  rGrad.addColorStop(0.65, '#969696'); // 0.59 soot-dusted outer bore
  rGrad.addColorStop(0.82, '#6e6e6e'); // 0.43 satin brushed Inconel mid-bore catching skylight!
  rGrad.addColorStop(1.00, '#787878'); // 0.47 inner throat metal
  rctx.fillStyle = rGrad;
  rctx.fillRect(0, 0, w, h);
  for (let i = 0; i < channels; i++) {
    const x = (i / channels) * w;
    rctx.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
    rctx.fillRect(x, 0, w / channels * 0.5, h);
  }

  const mkTex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  };
  return {
    map: mkTex(albCanvas, true),
    normalMap: mkTex(nrmCanvas, false),
    roughnessMap: mkTex(rghCanvas, false),
  };
}

// ============================================================================
// Procedural 512² Coaxial Copper-Bronze / Steel Rocket Injector Face Plate Texture
// ============================================================================
function createInjectorFaceTexture(aniso) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5, cy = size * 0.5;

  // Radial brushed bronze-titanium combustion chamber face
  const bg = ctx.createRadialGradient(cx, cy, 18, cx, cy, size * 0.5);
  bg.addColorStop(0.00, '#b08b62'); // Central machined copper-bronze pintle boss
  bg.addColorStop(0.24, '#886c52'); // Inner LOX/LH2 coaxial swirl zone
  bg.addColorStop(0.56, '#645c58'); // Mid steel/bronze injector plate
  bg.addColorStop(0.84, '#444246'); // Heat-darkened outer chamber perimeter
  bg.addColorStop(1.00, '#2c2b2e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Concentric machined injector manifold rings & hundreds of dark coaxial fuel/LOX orifice ports
  const rings = [
    { r: 58,  n: 12, dot: 5.5 },
    { r: 96,  n: 20, dot: 5.0 },
    { r: 134, n: 28, dot: 4.5 },
    { r: 172, n: 36, dot: 4.2 },
    { r: 208, n: 44, dot: 3.8 },
  ];
  for (const ring of rings) {
    ctx.strokeStyle = 'rgba(220, 194, 160, 0.24)';
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(cx, cy, ring.r, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * Math.PI * 2;
      const px = cx + Math.cos(a) * ring.r;
      const py = cy + Math.sin(a) * ring.r;
      // Brass orifice collar + dark drilled bore
      ctx.fillStyle = '#c49d6e';
      ctx.beginPath(); ctx.arc(px, py, ring.dot + 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#141418';
      ctx.beginPath(); ctx.arc(px, py, ring.dot, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 6 Radial anti-instability acoustic baffle ribs (classic F-1 / RD-0120 signature!)
  ctx.strokeStyle = '#3a3430';
  ctx.lineWidth = 10;
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
    ctx.lineTo(cx + Math.cos(a) * 238, cy + Math.sin(a) * 238);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(218, 192, 158, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 36, cy + Math.sin(a) * 36);
    ctx.lineTo(cx + Math.cos(a) * 234, cy + Math.sin(a) * 234);
    ctx.stroke();
    ctx.strokeStyle = '#3a3430';
    ctx.lineWidth = 10;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// Procedural 512² Matte Filament-Wound Carbon-Overwrap COPV Texture (ZERO Baubles!)
// ============================================================================
function createCopvCarbonTexture(aniso) {
  const size = 512;
  const alb = document.createElement('canvas');
  alb.width = size; alb.height = size;
  const ctx = alb.getContext('2d');
  const rng = mulberry32(320911);

  ctx.fillStyle = '#2c312d'; // Matte dark olive-charcoal carbon-epoxy overwrap
  ctx.fillRect(0, 0, size, size);

  // Geodesic ±45° filament-wound carbon-fiber tows wrapping the composite vessel
  for (let step = -size; step < size * 2; step += 12) {
    const v1 = 36 + Math.floor(rng() * 18);
    ctx.strokeStyle = `rgba(${v1}, ${v1 + 4}, ${v1}, 0.55)`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(step, 0); ctx.lineTo(step + size, size); ctx.stroke();

    const v2 = 30 + Math.floor(rng() * 16);
    ctx.strokeStyle = `rgba(${v2 + 5}, ${v2 + 7}, ${v2 + 3}, 0.50)`;
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(step + size, 0); ctx.lineTo(step, size); ctx.stroke();
  }
  // Subtle resin-coat sheen variation & equatorial technical stencil band
  ctx.fillStyle = 'rgba(218, 214, 198, 0.42)';
  ctx.fillRect(0, size * 0.44, size, 3);
  ctx.fillRect(0, size * 0.56, size, 3);
  ctx.fillStyle = 'rgba(225, 220, 204, 0.72)';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('He · 320 АТМ · БАЛЛОН ВД', size * 0.25, size * 0.50);
  ctx.fillText('He · 320 АТМ · БАЛЛОН ВД', size * 0.75, size * 0.50);

  // Matching filament bump/normal map
  const nrm = document.createElement('canvas');
  nrm.width = size; nrm.height = size;
  const nctx = nrm.getContext('2d');
  const img = nctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p1 = Math.sin((x + y) * 0.52);
      const p2 = Math.sin((x - y) * 0.52);
      const nx = (p1 + p2) * 0.22;
      const ny = (p1 - p2) * 0.22;
      const nz = Math.sqrt(Math.max(0.1, 1.0 - nx * nx - ny * ny));
      const idx = (y * size + x) * 4;
      d[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  nctx.putImageData(img, 0, 0);

  const mk = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(alb, true), normalMap: mk(nrm, false) };
}

// ============================================================================
// Procedural 1024² Weathered Soviet Primer Aerospace Panel Skin Texture
// (Per-panel tone jitter, riveted seams, chipped primer scuffs, soot & Cyrillic callouts!)
// ============================================================================
function createBoosterPrimerPanelTexture(aniso) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(19881115);

  // Muted weathered Soviet aerospace grey-blue primer base (ZERO bright CG-blue plastic, clearly legible panel value contrast!)
  ctx.fillStyle = '#747c7f';
  ctx.fillRect(0, 0, size, size);

  // Distinct rectangular riveted alloy skin panels with authentic per-panel tone & tint variation!
  const cols = 4, rows = 4;
  const pw = size / cols, ph = size / rows;
  const tones = ['#656e72', '#828a8d', '#73797a', '#8f9698', '#606669', '#7d8280'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
      ctx.fillRect(c * pw + 2, r * ph + 2, pw - 4, ph - 4);

      // Subtle handling scuffs & oxidized primer clouds inside each panel
      for (let k = 0; k < 18; k++) {
        const sx = c * pw + rng() * pw;
        const sy = r * ph + rng() * ph;
        const rad = 16 + rng() * 64;
        const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, rad);
        g.addColorStop(0, rng() < 0.45 ? 'rgba(26, 28, 30, 0.14)' : 'rgba(130, 126, 118, 0.10)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
      }
      // Chipped bare aluminum primer edge scuffs along seams
      ctx.strokeStyle = 'rgba(182, 186, 188, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * pw + 4, r * ph + 4, pw - 8, ph - 8);
      // Dark recessed panel joint seam
      ctx.strokeStyle = 'rgba(16, 18, 20, 0.72)';
      ctx.lineWidth = 3;
      ctx.strokeRect(c * pw, r * ph, pw, ph);
      // Perimeter flush rivets
      ctx.fillStyle = 'rgba(28, 31, 34, 0.72)';
      for (let rx = c * pw + 18; rx < (c + 1) * pw - 10; rx += 28) {
        ctx.beginPath(); ctx.arc(rx, r * ph + 11, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(rx, (r + 1) * ph - 11, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      for (let ry = r * ph + 18; ry < (r + 1) * ph - 10; ry += 28) {
        ctx.beginPath(); ctx.arc(c * pw + 11, ry, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc((c + 1) * pw - 11, ry, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // Oil/soot runoff streaks & subtle Soviet technical inspection callouts
  for (let i = 0; i < 140; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const sh = 35 + rng() * 140;
    const dg = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    dg.addColorStop(0, 'rgba(18, 17, 16, 0.24)');
    dg.addColorStop(1, 'rgba(18, 17, 16, 0.0)');
    ctx.fillStyle = dg;
    ctx.fillRect(sx, sy, 2 + rng() * 5, sh);
  }
  ctx.font = '700 18px "JetBrains Mono", monospace';
  const callouts = [
    { x: 64,  y: 78,  t: 'ЛЮК · 04', col: 'rgba(226, 186, 86, 0.75)' },
    { x: 560, y: 318, t: 'ОТСЕК ДУ · РД-0120', col: 'rgba(220, 214, 200, 0.65)' },
    { x: 300, y: 580, t: 'ОПАСНО · ВД', col: 'rgba(218, 86, 52, 0.78)' },
    { x: 790, y: 830, t: 'СТ-14 · КРИО', col: 'rgba(226, 186, 86, 0.72)' },
  ];
  for (const co of callouts) {
    ctx.fillStyle = co.col;
    ctx.fillText(co.t, co.x, co.y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.flipY = false; // GLB convention!
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// Procedural 1024² Weathered Soviet Pine Timber Stave Texture for Cable Drums!
// ============================================================================
function createCableReelWoodTexture(aniso) {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const rng = mulberry32(600412);

  ctx.fillStyle = '#5e4934';
  ctx.fillRect(0, 0, size, size);

  // Horizontal weathered pine stave planks with per-plank tone & dark oil-soaked joints
  const plankCount = 12;
  const ph = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const shade = 74 + Math.floor(rng() * 34);
    ctx.fillStyle = `rgb(${shade + 18}, ${shade}, ${shade - 18})`;
    ctx.fillRect(0, p * ph + 2, size, ph - 3);
    // Fine longitudinal timber grain fibers
    for (let g = 0; g < 42; g++) {
      const gy = p * ph + 3 + rng() * (ph - 6);
      ctx.fillStyle = rng() < 0.5 ? 'rgba(28, 20, 12, 0.16)' : 'rgba(175, 146, 108, 0.10)';
      ctx.fillRect(0, gy, size, 1 + rng() * 2.5);
    }
    // Deep recessed dark plank seam
    ctx.fillStyle = 'rgba(18, 13, 8, 0.78)';
    ctx.fillRect(0, p * ph, size, 3.5);
    // Oxidized nail/bolt heads with rust runoff along staves
    for (let bx = 64; bx < size; bx += 192) {
      ctx.fillStyle = '#241c15';
      ctx.beginPath(); ctx.arc(bx, p * ph + ph * 0.5, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(84, 42, 18, 0.34)';
      ctx.beginPath(); ctx.arc(bx, p * ph + ph * 0.5, 13, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Oil & damp water grime blotches
  for (let i = 0; i < 90; i++) {
    const x = rng() * size, y = rng() * size, r = 24 + rng() * 95;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(16, 13, 10, 0.24)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Faded black Soviet industrial stencil marking
  ctx.fillStyle = 'rgba(22, 19, 16, 0.68)';
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.fillText('КАБЕЛЬ 6кВ · ЦЕХ 04', 90, size * 0.32);
  ctx.fillText('БАРАБАН №14 · БРУТТО 840КГ', 110, size * 0.74);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.flipY = false;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// Seamless Continuous Weathered Soviet Forged Steel Plate Texture (ZERO Checkerboard!)
// Combined with world-space oxidation & floor grime shader in arch.rivetedSteel & craneOrange
// ============================================================================
function createContinuousSteelTexture(aniso, baseHex = '#484d54', accentHex = '#3a3f46') {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(baseHex === '#484d54' ? 88421 : 99123);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle large tonal rolled-steel mill scale clouds (zero grid/checkerboard!)
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 24 + rng() * 96;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const warm = rng() < 0.30;
    g.addColorStop(0, warm ? 'rgba(98, 62, 42, 0.08)' : 'rgba(26, 30, 36, 0.11)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Subtle horizontal & vertical welded industrial plate seam lines + tiny rivet lines
  ctx.strokeStyle = 'rgba(18, 20, 24, 0.42)';
  ctx.lineWidth = 2.5;
  for (const pos of [256, 512, 768]) {
    ctx.beginPath(); ctx.moveTo(0, pos); ctx.lineTo(size, pos); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pos, 0); ctx.lineTo(pos, size); ctx.stroke();
    // Fine metallic rivet rows along plate joints
    ctx.fillStyle = 'rgba(28, 30, 35, 0.65)';
    for (let k = 16; k < size; k += 32) {
      ctx.beginPath(); ctx.arc(k, pos - 9, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(k, pos + 9, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Fine vertical rain/condensation streak patina
  for (let i = 0; i < 180; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const sh = 40 + rng() * 220;
    const dg = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    dg.addColorStop(0, rng() < 0.45 ? 'rgba(104, 58, 32, 0.14)' : 'rgba(18, 20, 24, 0.16)');
    dg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dg;
    ctx.fillRect(sx, sy, 2 + rng() * 6, sh);
  }
  void accentHex;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// High-Res Energia Booster Cryo Frost Crust, Panel Lines & Cyrillic Stencil Overlay Texture
// ============================================================================
function createBoosterDecalFrostTexture(aniso) {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(19870515);

  ctx.clearRect(0, 0, w, h);

  // Subtle aerospace panel-line grid & rivet bands wrapping the tank cylinder
  ctx.strokeStyle = 'rgba(34, 42, 52, 0.34)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= w; x += 256) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y <= h; y += 128) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // Frosted white crystalline LOX condensation crust concentrated around the cryogenic tank belly!
  for (let i = 0; i < 620; i++) {
    const x = rng() * w;
    const y = h * (0.14 + rng() * 0.72);
    const r = 10 + rng() * 58;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, `rgba(232, 244, 255, ${0.14 + rng() * 0.20})`);
    g.addColorStop(0.6, `rgba(216, 232, 248, ${0.06 + rng() * 0.08})`);
    g.addColorStop(1, 'rgba(210, 228, 246, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Gravity frost-condensation drip streaks flowing downward around cylinder sides (along U toward cylinder belly!)
  for (let i = 0; i < 280; i++) {
    const x = rng() * w;
    const y = h * (0.08 + rng() * 0.84);
    const len = 45 + rng() * 190;
    const dg = ctx.createLinearGradient(x, y, x + len, y);
    dg.addColorStop(0, 'rgba(236, 246, 255, 0.34)');
    dg.addColorStop(1, 'rgba(220, 236, 250, 0.0)');
    ctx.fillStyle = dg;
    ctx.fillRect(x, y, len, 2 + rng() * 5);
  }

  // Authentic Soviet Energia-Buran Stencil Markings oriented UPRIGHT & LEFT-TO-RIGHT along cylinder axis!
  // Positioned at u=0.335 (West upper-mid flank, 30 deg above horizontal cryo pipes!) & u=0.665 (East upper-mid flank!)
  const drawSideMarkings = (cx, rotAng) => {
    ctx.save();
    ctx.translate(cx, h * 0.50);
    ctx.rotate(rotAng);
    // Bold Soviet aerospace red/orange hazard stripe framing the Cyrillic designation
    ctx.fillStyle = 'rgba(208, 52, 26, 0.90)';
    ctx.fillRect(-355, -104, 710, 12);
    ctx.fillRect(-355,   94, 710, 10);

    // Crisp stenciled Cyrillic designation: ЭНЕРГИЯ · 04
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(20, 24, 32, 0.94)';
    ctx.font = '700 82px "Space Grotesk", "Arial Black", sans-serif';
    ctx.fillText('ЭНЕРГИЯ · 04', 0, -24);

    ctx.fillStyle = 'rgba(196, 48, 24, 0.92)';
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillText('ОКИСЛИТЕЛЬ · LOX-11K25 · БУРАН', 0, 48);

    // Black telemetry alignment target crosshairs cleanly flanking ЭНЕРГИЯ · 04
    for (const ox of [-368, 368]) {
      ctx.strokeStyle = 'rgba(20, 24, 30, 0.86)';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(ox, -24, 18, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox - 26, -24); ctx.lineTo(ox + 26, -24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, -50); ctx.lineTo(ox, 2); ctx.stroke();
    }
    ctx.restore();
  };
  drawSideMarkings(w * 0.338,  Math.PI * 0.5);
  drawSideMarkings(w * 0.662, -Math.PI * 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

// High-res weathered industrial concrete & riveted-steel header plaque:
// "BAY 04 // BURAN-ENERGIA LAUNCH ASSEMBLY" + subtle Baikonur MIK-112 markings
function createBlastStencilTexture(aniso) {
  const w = 2048;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(404112);

  // Brutalist weathered concrete-steel base plate
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#444649');
  bg.addColorStop(0.5, '#555758');
  bg.addColorStop(1.0, '#3e4042');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle concrete aggregate noise & panel seam lines
  for (let i = 0; i < 4800; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 1 + rng() * 3.5;
    const v = 50 + Math.floor(rng() * 55);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},${0.06 + rng() * 0.10})`;
    ctx.fillRect(x, y, r, r);
  }

  // Dark weathered safety framing bands top & bottom
  ctx.fillStyle = 'rgba(205, 118, 34, 0.72)';
  ctx.fillRect(36, 26, w - 72, 12);
  ctx.fillRect(36, h - 38, w - 72, 12);

  // Rivet/anchor bolts along plate perimeter
  ctx.fillStyle = '#2b2c2e';
  for (let x = 70; x <= w - 70; x += 140) {
    for (const y of [62, h - 62]) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      // Subtle rust drip from each anchor bolt
      const dripLen = 20 + rng() * 65;
      const dg = ctx.createLinearGradient(x, y, x, y + dripLen);
      dg.addColorStop(0, 'rgba(110, 54, 24, 0.42)');
      dg.addColorStop(1, 'rgba(110, 54, 24, 0.0)');
      ctx.fillStyle = dg;
      ctx.fillRect(x - 4, y, 8, dripLen);
      ctx.fillStyle = '#2b2c2e';
    }
  }

  // Main weathered Soviet aerospace stencil typography (clean generous horizontal margins!)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(238, 230, 210, 0.90)';
  ctx.font = '700 66px "Space Grotesk", "Arial Black", sans-serif';
  ctx.fillText('BAY 04  //  BURAN-ENERGIA LAUNCH ASSEMBLY', w * 0.5, h * 0.44);

  // Secondary engineering stencil designation
  ctx.fillStyle = 'rgba(228, 154, 68, 0.80)';
  ctx.font = '600 30px "JetBrains Mono", monospace';
  ctx.fillText('MIK-112  ·  ORBITAL INTEGRATION HALL  ·  SECTOR 04-N  ·  ЦЕХ 04', w * 0.5, h * 0.72);

  // Weathering scuffs, vertical rain-soot streaks, and paint chipping across letters!
  for (let i = 0; i < 160; i++) {
    const sx = rng() * w;
    const sy = rng() * h * 0.4;
    const sw = 3 + rng() * 14;
    const sh = 60 + rng() * 240;
    const g = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    g.addColorStop(0, `rgba(28, 25, 22, ${0.12 + rng() * 0.16})`);
    g.addColorStop(1, 'rgba(28, 25, 22, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, sy, sw, sh);
  }
  for (let i = 0; i < 650; i++) {
    const x = 60 + rng() * (w - 120);
    const y = 70 + rng() * (h - 140);
    const rw = 2 + rng() * 11;
    const rh = 2 + rng() * 6;
    ctx.fillStyle = `rgba(74, 73, 70, ${0.25 + rng() * 0.45})`;
    ctx.fillRect(x, y, rw, rh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// High-res weathered industrial safety-yellow & charcoal-black hazard chevron curbing texture
function createHazardCurbTexture(aniso) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(90210);

  // Worn dusty ochre safety-yellow concrete base (desaturated photographic industrial yellow!)
  ctx.fillStyle = '#c89124';
  ctx.fillRect(0, 0, size, size);

  // Diagonal charcoal-black hazard chevrons (seamless 45-degree tiling!)
  ctx.fillStyle = '#202225';
  const stripeW = size / 8;
  for (let k = -size; k < size * 2; k += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k + stripeW, 0);
    ctx.lineTo(k + stripeW - size, size);
    ctx.lineTo(k - size, size);
    ctx.closePath();
    ctx.fill();
  }

  // Heavy concrete chipping, tire scuffs & hydraulic oil grime so curbing looks genuinely aged
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 2 + rng() * 18;
    const h = 2 + rng() * 14;
    const concreteChip = rng() < 0.58;
    ctx.fillStyle = concreteChip
      ? `rgba(116, 112, 106, ${0.18 + rng() * 0.42})`
      : `rgba(26, 24, 22, ${0.14 + rng() * 0.34})`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Heavy woven Soviet olive-khaki waxed canvas fabric for Verlet draped equipment tarps
function createCanvasTarpTexture(aniso) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(77123);

  ctx.fillStyle = '#5d6149';
  ctx.fillRect(0, 0, size, size);

  // Cross-hatch heavy canvas weave
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(32,34,26,0.16)' : 'rgba(130,132,108,0.10)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? 'rgba(32,34,26,0.14)' : 'rgba(130,132,108,0.09)';
    ctx.fillRect(x, 0, 1, size);
  }
  // Stitched panel seams & dust smudges
  ctx.strokeStyle = 'rgba(36, 36, 28, 0.48)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();

  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 4 + rng() * 24;
    ctx.fillStyle = rng() < 0.5
      ? `rgba(148, 134, 102, ${0.03 + rng() * 0.06})`
      : `rgba(30, 28, 22, ${0.04 + rng() * 0.07})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createCosmodromeMaterials(renderer, giBake = null, opts = {}) {
  const isMobile = typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );
  const maxAniso = Math.min(isMobile ? 2 : 8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4);
  const texCache = new Map();
  const texPromises = [];
  const ownedCanvasTex = [];
  const afterlightMats = [];
  let texLoadedCount = 0;
  let texTotalCount = 0;
  const onTexProgress = typeof opts.onTexProgress === 'function' ? opts.onTexProgress : null;

  function loadTex(baseUrl, filename, { srgb = true, flipY = true, wrap = THREE.RepeatWrapping, aniso = maxAniso } = {}) {
    const key = `${baseUrl}/${filename}|${srgb ? 1 : 0}|${flipY ? 1 : 0}|${wrap}`;
    if (texCache.has(key)) return texCache.get(key);
    texTotalCount++;
    let resolveTex;
    texPromises.push(new Promise((r) => { resolveTex = r; }));
    const settle = () => {
      texLoadedCount++;
      onTexProgress?.(texLoadedCount, texTotalCount, filename);
      resolveTex();
    };
    const tex = loadTextureQueued(`${baseUrl}/${filename}`, {
      srgb,
      flipY,
      wrapS: wrap,
      wrapT: wrap,
      anisotropy: aniso,
      onLoad: settle,
      onError: settle,
    });
    texCache.set(key, tex);
    return tex;
  }

  function loadPBRSet(baseUrl, baseName, opts = {}) {
    const flipY = opts.flipY ?? true;
    const wrap = opts.wrap ?? THREE.RepeatWrapping;
    return {
      map: loadTex(baseUrl, `${baseName}.webp`, { srgb: true, flipY, wrap }),
      normalMap: loadTex(baseUrl, `${baseName}-n.webp`, { srgb: false, flipY, wrap }),
      roughnessMap: loadTex(baseUrl, `${baseName}-r.webp`, { srgb: false, flipY, wrap }),
    };
  }

  function makeAL(opts) {
    const m = createAfterlightMaterial({
      giBake,
      giIntensity: 1.48,
      giSkyScale: 1.24,
      giBounceScale: 1.58,
      envMapIntensity: 0.56,
      ...opts,
    });
    afterlightMats.push(m);
    return m;
  }

  // =========================================================================
  // 1. STATIC BRUTALIST ARCHITECTURE MATERIALS (giMode: 'lightmap', flipY = true)
  // =========================================================================
  const concreteSet = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_concrete_weathered', { flipY: true });
  const rustSet     = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_rust_steel',         { flipY: true });
  const floorSet    = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_hazard_floor',       { flipY: true });

  const stencilTex = createBlastStencilTexture(maxAniso);
  const hazardTex  = createHazardCurbTexture(maxAniso);
  const tarpTex    = createCanvasTarpTexture(maxAniso);
  const continuousSteelTex = createContinuousSteelTexture(maxAniso, '#484d54');
  const continuousCraneTex = createContinuousSteelTexture(maxAniso, '#b85020');
  const nozzlePBR  = createRocketNozzleTextures(maxAniso);
  const injectorFaceTex = createInjectorFaceTexture(maxAniso);
  const copvCarbonPBR = createCopvCarbonTexture(maxAniso);
  const boosterPrimerTex = createBoosterPrimerPanelTexture(maxAniso);
  const cableReelWoodTex = createCableReelWoodTexture(maxAniso);
  const boosterDecalFrostTex = createBoosterDecalFrostTexture(maxAniso);
  ownedCanvasTex.push(
    stencilTex, hazardTex, tarpTex,
    continuousSteelTex, continuousCraneTex,
    nozzlePBR.map, nozzlePBR.normalMap, nozzlePBR.roughnessMap,
    injectorFaceTex, copvCarbonPBR.map, copvCarbonPBR.normalMap,
    boosterPrimerTex, cableReelWoodTex,
    boosterDecalFrostTex
  );

  const arch = {
    hangarFloor: makeAL({
      ...floorSet,
      color: 0x3b3e3b, // Deep weathered industrial charcoal Soviet hangar concrete (NEVER pale chalky grey!)
      roughness: 0.64,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.18, 1.18),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.014,
      edgeWearStrength: 0.10,
      dampHeight: 0.28,
      dampFloorY: 0.0,
      mossStrength: 0.04,
      mossColor: 0x2e3524,
      wetPatches: FLOOR_WET_PATCHES,
      wetStrength: 1.0,
      envMapIntensity: 1.02,
    }),

    trenchConcrete: makeAL({
      ...concreteSet,
      color: 0xa8a6a0,
      roughness: 0.84,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.15, 1.15),
      giMode: 'lightmap',
      antiTile: true,
      antiTileScale: 0.75,
      roundEdgeRadius: 0.022,
      edgeWearStrength: 0.12,
      dampHeight: 1.15, // Heavy dark damp capillary soak rising cleanly above trenchWaterY (-0.34m)!
      dampFloorY: COSMODROME_LAYOUT.trenchWaterY,
      streakStrength: 0.62,
      envMapIntensity: 0.36,
    }),

    hazardCurb: makeAL({
      map: hazardTex,
      normalMap: floorSet.normalMap,
      roughnessMap: floorSet.roughnessMap,
      color: 0xe8e0d0,
      roughness: 0.72,
      metalness: 0.04,
      normalScale: new THREE.Vector2(0.85, 0.85),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.024,
      edgeWearStrength: 0.20,
      dampHeight: 0.16,
      dampFloorY: 0.0,
      envMapIntensity: 0.42,
    }),

    brutalistConcrete: makeAL({
      ...concreteSet,
      color: 0xdad7d0,
      roughness: 0.88,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.18, 1.18),
      giMode: 'lightmap',
      antiTile: false, // Keeps authentic vertical Soviet board-formwork & tie-rod rust streaks vertical!
      roundEdgeRadius: 0.032,
      edgeWearStrength: 0.16,
      dampHeight: 1.75,
      dampFloorY: 0.0,
      streakStrength: 0.58,
      peelBlend: 0.18,
      peelColor: 0x625f58,
      envMapIntensity: 0.26,
    }),

    vaultConcrete: makeAL({
      ...concreteSet,
      color: 0xd0cec8,
      roughness: 0.90,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.12, 1.12),
      giMode: 'lightmap',
      antiTile: true, // Stochastic triGrid breaks up repetition across the colossal 48m vaulted roof!
      antiTileScale: 0.65,
      roundEdgeRadius: 0.028,
      edgeWearStrength: 0.14,
      streakStrength: 0.48,
      peelBlend: 0.20,
      peelColor: 0x5c5852,
      envMapIntensity: 0.22,
    }),

    rivetedSteel: makeAL({
      map: continuousSteelTex,
      normalMap: rustSet.normalMap,
      roughnessMap: rustSet.roughnessMap,
      color: 0xa6aeb8, // Unified forged industrial steel (ZERO checkerboard rust squares!)
      roughness: 0.50,
      metalness: 0.66,
      normalScale: new THREE.Vector2(1.10, 1.10),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.020,
      edgeWearStrength: 0.26,
      dampHeight: 1.45,
      dampFloorY: 0.0,
      streakStrength: 0.44,
      envMapIntensity: 1.12,
    }),

    craneOrange: makeAL({
      map: continuousCraneTex,
      normalMap: rustSet.normalMap,
      roughnessMap: rustSet.roughnessMap,
      color: 0xe6722c, // Unified weathered Soviet safety-orange bridge crane (ZERO checkerboard tiles!)
      roughness: 0.54,
      metalness: 0.36,
      normalScale: new THREE.Vector2(0.95, 0.95),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.022,
      edgeWearStrength: 0.22,
      streakStrength: 0.38,
      envMapIntensity: 0.72,
    }),

    blastStencil: makeAL({
      map: stencilTex,
      normalMap: concreteSet.normalMap,
      roughnessMap: concreteSet.roughnessMap,
      color: 0xf4f0e8,
      roughness: 0.80,
      metalness: 0.12,
      normalScale: new THREE.Vector2(0.55, 0.55),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.0,
      envMapIntensity: 0.36,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),

    shadowShell: new THREE.MeshBasicMaterial({
      color: 0x101114,
      colorWrite: false,
      depthWrite: false,
    }),

    controlGlass: new THREE.MeshStandardMaterial({
      color: 0x18222a,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      envMapIntensity: 1.15,
    }),
  };

  // =========================================================================
  // 2. BLENDER 4.5 .GLB HERO PROP MATERIALS (flipY = false! giMode: 'volume' + Contact AO!)
  // =========================================================================
  const glbConcrete = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_concrete_weathered', { flipY: false });
  const glbRust     = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_rust_steel',         { flipY: false });
  const glbFloor    = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_hazard_floor',       { flipY: false });
  const glbIvy      = loadPBRSet(TEMPLE_TEX_BASE, 'ivy_foliage_atlas', { flipY: false, wrap: THREE.ClampToEdgeWrapping });

  const makeVol = (opts) => makeAL({
    giMode: 'volume',
    useContactAO: false, // Enabled per-mesh on 1:1 baked aContactAO attachment!
    roundEdgeRadius: 0.0,
    giIntensity: 1.45,
    giSkyScale: 1.0,
    giBounceScale: 1.0,
    ...opts,
  });

  const glb = {
    // --- Orbital Booster Stage (24m Energia/Buran Hero Centerpiece!) ---
    booster_white_paint: makeVol({
      normalMap: glbFloor.normalMap,
      roughnessMap: glbFloor.roughnessMap,
      color: 0xf2ede3, // Crisp aerospace thermal-white fuselage gleaming in afternoon steppe sun!
      roughness: 0.42,
      metalness: 0.16,
      normalScale: new THREE.Vector2(0.30, 0.30),
      streakStrength: 0.20,
      peelBlend: 0.07,
      peelColor: 0x8a8378,
      giIntensity: 1.55,
      envMapIntensity: 0.95,
    }),
    booster_orange_band: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xe45e20, // Authentic Soviet aerospace safety-orange interstage & tank stripe
      roughness: 0.46,
      metalness: 0.14,
      normalScale: new THREE.Vector2(0.40, 0.40),
      streakStrength: 0.20,
      giIntensity: 1.52,
      envMapIntensity: 0.80,
    }),
    booster_dark_steel: makeVol({
      map: boosterPrimerTex,
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xdadede, // Lets weathered Soviet slate-grey primer panels, scuffs & Cyrillic callouts read crisp (ZERO CG-blue, ZERO crushed black!)
      roughness: 0.56,
      metalness: 0.38,
      normalScale: new THREE.Vector2(0.72, 0.72),
      streakStrength: 0.28,
      peelBlend: 0.08,
      peelColor: 0x484b4d,
      giIntensity: 1.52,
      envMapIntensity: 0.88,
    }),
    // High-Precision 96-Segment Parabolic Inconel/Titanium Rocket Nozzle Bell Material (with metallic lit soot-to-Inconel inner bore!)
    heroNozzleInconel: new THREE.MeshStandardMaterial({
      ...nozzlePBR,
      color: 0xffffff,
      roughness: 1.0, // Driven by nozzlePBR.roughnessMap (0.24..0.35 outer Inconel -> 0.43..0.59 metallic inner bore!)
      metalness: 0.88,
      normalScale: new THREE.Vector2(1.45, 1.45),
      envMapIntensity: 2.35,
    }),
    // Visibly Lit Machined Bronze/Steel Concentric Coaxial RD-0120 Rocket Injector Face!
    heroInjectorFace: new THREE.MeshStandardMaterial({
      map: injectorFaceTex,
      roughness: 0.36,
      metalness: 0.80,
      emissive: new THREE.Color(0x2c241c), // Subtle warm internal throat skylight scatter so injector rings never crush black!
      emissiveIntensity: 0.22,
      envMapIntensity: 1.85,
    }),
    // Matte Geodesic Filament-Wound Carbon-Overwrap COPV Helium Vessel (ZERO glossy orange baubles!)
    heroCopvCarbon: new THREE.MeshStandardMaterial({
      ...copvCarbonPBR,
      color: 0xd8dcd4,
      roughness: 0.82,
      metalness: 0.14,
      normalScale: new THREE.Vector2(0.85, 0.85),
      envMapIntensity: 0.45,
    }),
    heroNozzleChrome: new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.14,
      metalness: 0.98,
      envMapIntensity: 2.20,
    }),
    heroNozzleManifold: new THREE.MeshStandardMaterial({
      map: boosterPrimerTex,
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xb2b8ba, // Weathered matte-satin brushed Soviet forged alloy steel (never crushed glossy black!)
      roughness: 0.46,
      metalness: 0.68,
      normalScale: new THREE.Vector2(0.55, 0.55),
      envMapIntensity: 1.25,
    }),
    boosterDecalFrost: new THREE.MeshStandardMaterial({
      map: boosterDecalFrostTex,
      transparent: true,
      roughness: 0.86, // Matte aerospace stencil ink & powdery crystalline LOX frost (zero shrink-wrap plastic glare!)
      metalness: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      envMapIntensity: 0.34,
    }),
    engine_bell_titanium: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xd4def0, // Heat-tempered regenerative-cooled titanium bells catching dramatic golden glints!
      roughness: 0.18,
      metalness: 0.92,
      normalScale: new THREE.Vector2(0.40, 0.40),
      giIntensity: 1.55,
      envMapIntensity: 2.15,
    }),
    cryo_pipe_metal: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xd0dae6,
      roughness: 0.22,
      metalness: 0.90,
      normalScale: new THREE.Vector2(0.36, 0.36),
      envMapIntensity: 1.55,
    }),

    // --- Overhead Safety-Orange Gantry Crane Hook Block ---
    crane_orange: makeVol({
      ...glbRust,
      color: 0xf47a2e,
      roughness: 0.52,
      metalness: 0.28,
      normalScale: new THREE.Vector2(0.85, 0.85),
      streakStrength: 0.24,
      giIntensity: 1.22,
      envMapIntensity: 0.74,
    }),
    crane_dark_steel: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0x464b52,
      roughness: 0.36,
      metalness: 0.88,
      normalScale: new THREE.Vector2(0.65, 0.65),
      envMapIntensity: 1.10,
    }),
    crane_cable: makeVol({
      color: 0x686d74,
      roughness: 0.42,
      metalness: 0.84,
      envMapIntensity: 0.95,
    }),

    // --- Scissor Lift Maintenance Platform (5.07m tall) ---
    lift_yellow_orange: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xe69820,
      roughness: 0.50,
      metalness: 0.22,
      normalScale: new THREE.Vector2(0.55, 0.55),
      dampHeight: 0.36,
      streakStrength: 0.20,
      giIntensity: 1.18,
      envMapIntensity: 0.68,
    }),
    lift_steel: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0x626870,
      roughness: 0.42,
      metalness: 0.82,
      normalScale: new THREE.Vector2(0.65, 0.65),
      dampHeight: 0.30,
      envMapIntensity: 0.92,
    }),
    lift_rubber: makeVol({
      color: 0x222428,
      roughness: 0.86,
      metalness: 0.04,
      dampHeight: 0.22,
      envMapIntensity: 0.24,
    }),

    // --- Cryogenic LOX/LH2 Tank Manifold Skids ---
    tank_painted: makeVol({
      normalMap: glbConcrete.normalMap,
      roughnessMap: glbFloor.roughnessMap,
      color: 0xc5cec4, // Industrial Soviet pale sage-grey pressurized tank coating
      roughness: 0.56,
      metalness: 0.18,
      normalScale: new THREE.Vector2(0.42, 0.42),
      dampHeight: 0.45,
      streakStrength: 0.34,
      giIntensity: 1.15,
      envMapIntensity: 0.58,
    }),
    pipe_steel: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0x9aa4ae,
      roughness: 0.34,
      metalness: 0.86,
      normalScale: new THREE.Vector2(0.45, 0.45),
      envMapIntensity: 1.12,
    }),
    valve_red: makeVol({
      color: 0xc22e24,
      roughness: 0.44,
      metalness: 0.22,
      envMapIntensity: 0.66,
    }),

    // --- Hangar Catwalk Trusses (Intact & Sheared Broken) ---
    truss_steel: makeVol({
      ...glbRust,
      color: 0x70757c,
      roughness: 0.56,
      metalness: 0.72,
      normalScale: new THREE.Vector2(0.95, 0.95),
      streakStrength: 0.28,
      giIntensity: 1.15,
      envMapIntensity: 0.74,
    }),
    rust_accent: makeVol({
      ...glbRust,
      color: 0x9a4d2a,
      roughness: 0.78,
      metalness: 0.40,
      normalScale: new THREE.Vector2(1.05, 1.05),
      envMapIntensity: 0.40,
    }),
    lamp_glow: new THREE.MeshStandardMaterial({
      color: 0xfff2d2,
      emissive: new THREE.Color(0xffb852),
      emissiveIntensity: 1.75,
      roughness: 0.22,
      metalness: 0.05,
    }),

    // --- Industrial Clutter: Oil Drums, Cable Reels, Tool Crates ---
    drum_rust: makeVol({
      ...glbRust,
      color: 0x8a543a,
      roughness: 0.68,
      metalness: 0.48,
      normalScale: new THREE.Vector2(0.90, 0.90),
      dampHeight: 0.32,
      envMapIntensity: 0.52,
    }),
    cable_black: makeVol({
      color: 0x202226,
      roughness: 0.58,
      metalness: 0.12,
      envMapIntensity: 0.42,
    }),
    crate_olive: makeVol({
      normalMap: glbFloor.normalMap,
      roughnessMap: glbFloor.roughnessMap,
      color: 0x566045,
      roughness: 0.72,
      metalness: 0.14,
      normalScale: new THREE.Vector2(0.55, 0.55),
      dampHeight: 0.28,
      giIntensity: 1.15,
      envMapIntensity: 0.38,
    }),
    wood_spool: makeVol({
      map: cableReelWoodTex,
      normalMap: glbConcrete.normalMap,
      roughnessMap: glbConcrete.roughnessMap,
      color: 0xc8baa6, // Weathered Russian pine planks w/ oil stains, bolt rust & КАБЕЛЬ 6кВ stencil!
      roughness: 0.84,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.85, 0.85),
      dampHeight: 0.34,
      envMapIntensity: 0.28,
    }),

    // --- Reusable Botanical Climbing Ivy from Temple (3x2 RGBA Alpha-Cutout Atlas!) ---
    ivy_stem: makeVol({
      color: 0x524938,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.16,
    }),
    foliage_ivy_cards: makeVol({
      ...glbIvy,
      color: 0xe6f0d4,
      roughness: 0.58,
      metalness: 0.0,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      normalScale: new THREE.Vector2(0.70, 0.70),
      emissive: new THREE.Color(0x16260c), // Subtle backlit leaf translucency in steppe sunlight!
      emissiveIntensity: 0.30,
      giIntensity: 1.38,
      envMapIntensity: 0.32,
    }),
  };

  // =========================================================================
  // 3. VERLET DRAPED CANVAS TARP & HIGH-DENSITY MICRO-DEBRIS SCREE MATERIALS
  // =========================================================================
  const drapedTarp = makeVol({
    map: tarpTex,
    normalMap: concreteSet.normalMap,
    roughnessMap: concreteSet.roughnessMap,
    color: 0xd8d2c0,
    roughness: 0.86,
    metalness: 0.02,
    normalScale: new THREE.Vector2(0.45, 0.45),
    dampHeight: 0.22,
    side: THREE.DoubleSide,
    giIntensity: 1.20,
    envMapIntensity: 0.26,
  });

  const scree = {
    concreteChunk: makeVol({
      color: 0x8f8c84,
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.20,
    }),
    concreteSlab: makeVol({
      color: 0xa4a096,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.26,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    rebarBolt: makeVol({
      color: 0x6e432d,
      roughness: 0.62,
      metalness: 0.76,
      envMapIntensity: 0.58,
    }),
    plasterChip: makeVol({
      color: 0xbcb6aa,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    steppeLeaf: makeVol({
      color: 0x8a7242, // Dry wind-blown golden-ochre Kazakhstan steppe leaves & twigs!
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.20,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  };

  // 1. Oily Stained Soviet Concrete Hangar Floor: world-space expansion seams, tire tracks, oil stains & mirror puddles!
  const origFloorCompile = arch.hangarFloor.onBeforeCompile;
  arch.hangarFloor.customProgramCacheKey = () => 'afterlight_v2_cosmodrome_oily_floor_2';
  arch.hangarFloor.onBeforeCompile = (shader, r) => {
    origFloorCompile(shader, r);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        `float alReflMix = clamp((0.18 + 0.82 * alFresnel) * alWaterMask * uWetStrength, 0.0, 0.92);`,
        `float alReflMix = clamp((0.34 + 0.66 * alFresnel) * smoothstep(0.02, 0.76, alWaterMask) * uWetStrength, 0.0, 0.95);`
      )
      .replace(
        `alReflUv += alRippleN.xz * (0.024 * alWaterMask);`,
        `alReflUv += alRippleN.xz * (0.014 * alWaterMask);`
      )
      .replace(
        `#include <roughnessmap_fragment>`,
        `#include <roughnessmap_fragment>
        {
          vec2 fxz = vAlWorldPos.xz;
          // Poured concrete expansion-joint slab grid (4.0m slabs)
          vec2 slabDist = abs(fract(fxz / 4.0 + 0.5) - 0.5) * 4.0;
          float seam = 1.0 - smoothstep(0.014, 0.055, min(slabDist.x, slabDist.y));
          // Twin heavy crawler & forklift rubber tire-skid tracks down West & East service aisles
          float laneW = exp(-pow((abs(fxz.x) - 5.55) * 1.9, 2.0)) + exp(-pow((abs(fxz.x) - 7.10) * 1.9, 2.0));
          float trackWear = clamp(laneW * (0.62 + 0.38 * alFbm2(fxz * 0.35 + vec2(3.1, -1.7))), 0.0, 1.0);
          // Worn chipped industrial yellow-ochre bay safety aisle stripe flanking the crane & lift lanes
          float stripeBand = exp(-pow((abs(fxz.x) - 4.58) * 14.0, 2.0)) * step(-18.5, fxz.y) * step(fxz.y, 17.5);
          float stripeWear = smoothstep(0.32, 0.64, alFbm2(fxz * 0.9 + vec2(4.2, -2.1)));
          float safetyStripe = stripeBand * stripeWear * 0.58;
          // Bold organic dark hydraulic oil & kerosene spill slicks near lifts, cable drums & cradles!
          float oilField = alFbm2(fxz * 0.22 + vec2(-5.4, 8.2)) * 0.62 + alFbm2(fxz * 0.62 + vec2(2.3, -4.9)) * 0.38;
          float oilStain = smoothstep(0.42, 0.66, oilField);
          float grunge = alFbm2(fxz * 0.14 + vec2(11.2, 4.6));
          float warmAggregate = alFbm2(fxz * 0.85 + vec2(-3.7, 9.4));
          // Deepened industrial charcoal-slate concrete (kills pale chalky grey in Steppe sunlight!)
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.148, 0.142), 0.42);
          diffuseColor.rgb *= vec3(0.76, 0.75, 0.72) * mix(0.62, 1.12, grunge) * mix(0.88, 1.08, warmAggregate);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.30, 0.08), safetyStripe);
          diffuseColor.rgb *= (1.0 - seam * 0.64);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.052, 0.048), trackWear * 0.48);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.024, 0.022), oilStain * 0.68);
          roughnessFactor = mix(roughnessFactor, 0.94, seam * 0.88);
          roughnessFactor = mix(roughnessFactor, 0.32, trackWear * 0.55);
          roughnessFactor = mix(roughnessFactor, 0.06, oilStain * 0.88);
        }`
      );
  };

  // 2. Continuous World-Space Industrial Weathering on Riveted Steel (North Blast Doors, Ribs, Cradles — ZERO Checkerboard!)
  const origSteelCompile = arch.rivetedSteel.onBeforeCompile;
  arch.rivetedSteel.customProgramCacheKey = () => 'afterlight_v2_cosmodrome_continuous_steel_2';
  arch.rivetedSteel.onBeforeCompile = (shader, r) => {
    origSteelCompile(shader, r);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        `#include <roughnessmap_fragment>`,
        `#include <roughnessmap_fragment>
        {
          vec3 swp = vAlWorldPos;
          // Continuous multi-meter world-space oxidation patches + vertical bolt drips + floor oil grime!
          float broadOx = smoothstep(0.46, 0.78, alFbm2(vec2(swp.x + swp.z, swp.y * 0.85) * 0.16 + vec2(2.4, -3.1)));
          float boltDrip = smoothstep(0.56, 0.82, alFbm2(vec2((swp.x + swp.z) * 1.35, swp.y * 0.18) + vec2(7.1, 1.3)));
          float floorGrime = smoothstep(3.2, 0.0, swp.y);
          vec3 rustTone = vec3(0.32, 0.14, 0.07);
          float rustAmt = clamp(broadOx * 0.46 + boltDrip * 0.28, 0.0, 0.65);
          diffuseColor.rgb = mix(diffuseColor.rgb, rustTone, rustAmt);
          diffuseColor.rgb *= (1.0 - floorGrime * 0.42);
          roughnessFactor = mix(roughnessFactor, 0.88, clamp(rustAmt * 0.85 + floorGrime * 0.4, 0.0, 0.9));
        }`
      );
  };

  // 3. Weathered Soviet Primer Aft Booster Bulkhead & Hull: per-panel tone jitter + RP-1/LOX exhaust soot fanning forward!
  const origBoosterSteelCompile = glb.booster_dark_steel.onBeforeCompile;
  glb.booster_dark_steel.customProgramCacheKey = () => 'afterlight_v2_cosmodrome_booster_primer_3';
  glb.booster_dark_steel.onBeforeCompile = (shader, r) => {
    origBoosterSteelCompile(shader, r);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        `#include <roughnessmap_fragment>`,
        `#include <roughnessmap_fragment>
        {
          vec3 bwp = vAlWorldPos;
          // Cylindrical panel-grid cell hash for authentic riveted Soviet alloy panel-to-panel tone/roughness variance!
          float bAng = atan(bwp.y - 3.98, bwp.x);
          vec2 panelCell = floor(vec2(bwp.z * 0.65, bAng * 2.55));
          float pHash = fract(sin(dot(panelCell, vec2(127.1, 311.7))) * 43758.5453);
          float pTone = mix(0.82, 1.16, pHash);
          // Dark RP-1/LOX static-fire exhaust scorch & soot fanning forward from the aft engine bay (world Z ~ 9.2..11.2)!
          float aftSoot = smoothstep(7.2, 10.6, bwp.z);
          float sootStreaks = alFbm2(vec2(bwp.z * 0.45, bAng * 4.2) + vec2(3.1, -1.4));
          float scorch = aftSoot * smoothstep(0.36, 0.80, sootStreaks) * 0.34;
          // Scuffed oil & handling grime near bulkhead engine stations
          float grime = alFbm2(bwp.xy * 1.15 + vec2(bwp.z * 0.35, -2.2));
          // Desaturate away from CG-blue toward authentic muted Soviet aerospace primer grey-slate!
          float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(luma * 0.96, luma * 0.99, luma * 1.03), 0.50);
          diffuseColor.rgb *= pTone * mix(0.90, 1.12, grime);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.105, 0.10), scorch);
          roughnessFactor = clamp(roughnessFactor * mix(0.88, 1.18, pHash) + scorch * 0.32, 0.28, 0.92);
        }`
      );
  };

  // Subtle per-panel skin tone variation & aft exhaust soot drift on the white Energia fuselage barrel!
  const origBoosterWhiteCompile = glb.booster_white_paint.onBeforeCompile;
  glb.booster_white_paint.customProgramCacheKey = () => 'afterlight_v2_cosmodrome_booster_white_3';
  glb.booster_white_paint.onBeforeCompile = (shader, r) => {
    origBoosterWhiteCompile(shader, r);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        `#include <roughnessmap_fragment>`,
        `#include <roughnessmap_fragment>
        {
          vec3 bwp = vAlWorldPos;
          float bAng = atan(bwp.y - 3.98, bwp.x);
          vec2 panelCell = floor(vec2(bwp.z * 0.48, bAng * 2.2));
          float pHash = fract(sin(dot(panelCell, vec2(91.7, 263.3))) * 43758.5453);
          float aftDrift = smoothstep(5.0, 9.8, bwp.z) * smoothstep(0.36, 0.78, alFbm2(vec2(bwp.z * 0.4, bAng * 3.5)));
          diffuseColor.rgb *= mix(0.90, 1.05, pHash);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.14), aftDrift * 0.32);
          roughnessFactor = clamp(roughnessFactor + aftDrift * 0.25 + (pHash - 0.5) * 0.12, 0.26, 0.88);
        }`
      );
  };

  // Kazakhstan Steppe Golden-Afternoon Sky Dome Texture (1344x756)
  const skyTexture = loadTex(COSMO_TEX_BASE, 'cosmodrome_dust_sky.webp', {
    srgb: true,
    flipY: true,
    wrap: THREE.ClampToEdgeWrapping,
    aniso: 1,
  });

  function bindGIBake(bake) {
    if (!bake) return;
    for (let i = 0; i < afterlightMats.length; i++) {
      afterlightMats[i].userData?.afterlight?.bindGIBake?.(bake);
    }
  }

  function setFloorPlanarReflect(tex) {
    arch.hangarFloor.userData?.afterlight?.setPlanarReflect?.(tex);
  }

  function dispose() {
    for (const tex of texCache.values()) tex.dispose();
    for (const tex of ownedCanvasTex) tex.dispose();
    for (const m of afterlightMats) m.dispose();
    arch.shadowShell.dispose();
    arch.controlGlass.dispose();
    glb.lamp_glow.dispose();
  }

  const texturesReady = Promise.all(texPromises);

  return {
    arch,
    glb,
    drapedTarp,
    scree,
    skyTexture,
    afterlightMats,
    texturesReady,
    get texCount() { return texTotalCount; },
    bindGIBake,
    setFloorPlanarReflect,
    dispose,
  };
}
