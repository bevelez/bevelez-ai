import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';

/**
 * THERMOSPHERE — Sleek Swept Blended-Wing Hypersonic Delta Craft & Mach Supersonic FX
 *
 * - Built-in museum-grade multi-part SR-72 / Darkstar-inspired swept blended-wing hypersonic delta:
 *   - Smooth lofted chined needle fuselage, swept cranked-arrow delta wings with articulated elevons,
 *     canted twin V-tails with rudders, diverterless supersonic side intakes, gold-tinted stealth
 *     bubble canopy with interior HUD glow, sintered carbon-ceramic thermal belly/leading edges,
 *     brushed titanium dorsal plating with procedural panel lines & rivets, and twin multi-petal
 *     recessed vectoring afterburner nozzles with incandescent flameholder rings.
 * - Clean hook to automatically swap to `./assets/craft-v3/hypersonic_delta_v3.glb` when present.
 * - Twin dual-layer incandescent Mach Shock-Diamond afterburner plumes.
 * - Zero-stale-trail wingtip condensation vortices + over-wing high-G LEX vapor ribbons.
 * - Swept hypersonic Re-Entry Plasma Bow-Shock + Prandtl-Glauert transonic Mach-1 vapor cone.
 */

// Load Blender 4.5 hero `./assets/craft-v3/hypersonic_delta_v3.glb` (built-in lofted delta stays instant fallback!)
const ENABLE_EXTERNAL_DELTA_GLB = true;

// --- Cohesive Incandescent Plasma Sheath + Solid 3D Mach Shock-Diamond Shaders ---

const EXHAUST_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const EXHAUST_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uThrottle;
uniform float uAfterburner;
uniform float uLayer; // 0.0 = outer fiery molten-amber plasma jet sheath, 1.0 = inner incandescent blue-gold core jet

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

void main() {
  vec3 N = normalize(vNormal + vec3(0.0, 0.0, 1e-5));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 1e-5));
  float ndv = abs(dot(N, V));
  // Smooth volumetric jet envelope: bright solid core, soft gaseous silhouette edges, ZERO hollow rings!
  float coreFade = smoothstep(0.06, 0.68, ndv);
  coreFade = pow(max(coreFade, 0.0001), mix(1.05, 0.85, uLayer));

  // vUv.y = 0.0 at nozzle exit -> 1.0 at pointed plume tail
  float axial = clamp(vUv.y, 0.0, 1.0);
  float throatIn = smoothstep(0.0, 0.025, axial);
  float tipOut = pow(max(1.0 - axial, 0.0001), mix(1.15, 0.95, uLayer));

  // Continuous roaring supersonic flame stream with standing Mach pressure swells (NEVER drops to 0 -> zero dots!)
  float shear = 0.88 + 0.12 * sin(vUv.x * 18.84955 + axial * 10.0 - uTime * 42.0);
  float swell = 0.72 + 0.28 * (sin(axial * 26.0 - uTime * 36.0) * 0.5 + 0.5);
  float flicker = 0.94 + 0.06 * sin(uTime * 82.0 + axial * 19.0);

  // Iconic Top-Gun Maverick / SR-72 afterburner palette:
  // outer sheath: electric violet-blue nozzle ionization -> blazing molten orange-amber jet flame!
  // inner core: intense cyan-white throat -> luminous pale gold centerline linking all shock diamonds!
  vec3 outerFlame = mix(vec3(0.55, 0.78, 2.35), vec3(3.15, 1.18, 0.24), smoothstep(0.05, 0.36, axial));
  outerFlame = mix(outerFlame, vec3(2.45, 0.58, 0.08), smoothstep(0.55, 0.96, axial));
  vec3 innerCore = mix(vec3(2.35, 2.95, 3.85), vec3(3.65, 2.05, 0.68), smoothstep(0.14, 0.72, axial));
  vec3 col = mix(outerFlame, innerCore, uLayer);

  // Blazing nozzle throat ignition linking seamlessly into turbine combustor ring
  float throat = exp(-axial * 4.8);
  col += mix(vec3(3.2, 1.6, 0.42), vec3(2.4, 3.0, 3.9), uAfterburner * 0.65) * throat * (0.95 + 0.65 * uAfterburner);

  float boostGain = mix(0.88 + 0.52 * uThrottle + 0.92 * uAfterburner, 1.10 + 1.25 * uAfterburner, uLayer);
  float intensity = coreFade * throatIn * tipOut * shear * swell * flicker * boostGain;
  vec3 finalCol = clamp(col * intensity, vec3(0.0), vec3(8.5));
  gl_FragColor = vec4(finalCol, clamp(intensity * 0.92, 0.0, 0.96));
}
`;

// Tightly overlapping solid 3D Mach shock-diamond cores embedded INSIDE the continuous blazing plasma flame!
const SHOCK_DIAMOND_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uAfterburner;
uniform float uNodeFade;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

void main() {
  vec3 N = normalize(vNormal + vec3(0.0, 0.0, 1e-5));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 1e-5));
  float coreDensity = pow(max(abs(dot(N, V)), 0.0001), 1.45);
  float axialProfile = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
  float pulse = 0.93 + 0.07 * sin(uTime * 68.0 + uNodeFade * 14.0);

  // Luminous blue-white -> warm gold compression wave peaks inside the orange-amber flame envelope
  vec3 hotCore = mix(vec3(3.8, 2.15, 0.62), vec3(2.55, 3.20, 4.15), clamp(uAfterburner * 0.42 + uNodeFade * 0.45, 0.0, 1.0));
  float energy = coreDensity * pow(max(axialProfile, 0.0001), 0.70) * pulse * uNodeFade * (0.72 + 0.95 * uAfterburner);
  vec3 col = clamp(hotCore * energy, vec3(0.0), vec3(8.0));
  gl_FragColor = vec4(col, clamp(energy, 0.0, 0.94));
}
`;

// --- Swept Hypersonic Delta Re-Entry Plasma Bow-Shock Fresnel Shader ---

const PLASMA_VERT = /* glsl */ `
uniform float uTime;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  float wakeAmt = smoothstep(0.04, 0.72, uv.y);
  float ripple = sin(position.z * 1.9 - uTime * 34.0 + position.x * 1.7) * 0.08 * wakeAmt * uIntensity;
  vec3 displaced = position + normal * ripple;

  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vec3 wn = mat3(modelMatrix) * normal;
  vNormal = wn / max(length(wn), 1e-4);
  vec3 toCam = cameraPosition - wp.xyz;
  vViewDir = toCam / max(length(toCam), 1e-4);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const PLASMA_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  if (uIntensity <= 0.005) discard;

  vec3 N = vNormal / max(length(vNormal), 1e-4);
  vec3 V = vViewDir / max(length(vViewDir), 1e-4);
  float ndv = clamp(abs(dot(N, V)), 0.0, 0.9999);
  float fresnel = pow(max(1.0 - ndv, 0.0001), 1.85);

  float noseHeat = exp(-vUv.y * 4.8);
  float lb = (vUv.y - 0.22) / 0.18;
  float leadingBand = exp(-(lb * lb));
  float wakeFade = (1.0 - smoothstep(0.32, 1.0, vUv.y)) * smoothstep(0.0, 0.04, vUv.y);

  float n1 = noise(vec2(vUv.x * 14.0, vUv.y * 9.0 - uTime * 14.0));
  float n2 = noise(vec2(vUv.x * 28.0 + 4.1, vUv.y * 18.0 - uTime * 24.0));
  float streaks = 0.42 + 0.58 * (n1 * 0.6 + n2 * 0.4);

  vec3 whiteHot = vec3(3.6, 2.55, 1.25);
  vec3 amberShock = vec3(3.25, 0.96, 0.16);
  vec3 crimsonTail = vec3(2.15, 0.30, 0.06);
  vec3 ionViolet = vec3(1.05, 0.28, 1.55);

  vec3 col = mix(crimsonTail, amberShock, 1.0 - smoothstep(0.14, 0.64, vUv.y));
  col = mix(col, whiteHot, clamp(noseHeat * 0.85 + leadingBand * 0.36, 0.0, 1.0));
  col = mix(col, ionViolet, smoothstep(0.64, 0.96, vUv.y) * 0.45);

  float energy = (fresnel * 1.32 + leadingBand * fresnel * 0.72 + noseHeat * 0.48) * streaks * wakeFade * uIntensity;
  gl_FragColor = vec4(clamp(col * energy * 1.08, vec3(0.0), vec3(14.0)), clamp(energy * 0.84, 0.0, 1.0));
}
`;

// --- Prandtl-Glauert Mach-1 Vapor Condensation Cone Shader ---

const MACH_CONE_VERT = /* glsl */ `
uniform float uTime;
uniform float uStrength;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  float pulse = sin(uv.x * 25.13 + uTime * 24.0) * 0.09 * uStrength;
  vec3 pos = position + normal * pulse;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const MACH_CONE_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uStrength;
uniform vec3 uSunDir;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  if (uStrength <= 0.01) discard;

  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(uSunDir);

  float edgeProfile = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.58, 1.0, vUv.y));
  float rim = pow(max(1.0 - abs(dot(N, V)), 0.0001), 0.78) * 0.62 + 0.38;

  float n1 = noise(vec2(vUv.x * 18.0, vUv.y * 6.0 - uTime * 18.0));
  float n2 = noise(vec2(vUv.x * 36.0 + 2.3, vUv.y * 12.0 - uTime * 28.0));
  float mist = 0.42 + 0.58 * (n1 * 0.62 + n2 * 0.38);

  float backLight = pow(max(dot(-V, L), 0.0001), 3.0);
  vec3 vaporCol = mix(vec3(0.82, 0.90, 1.04), vec3(1.68, 1.24, 0.82), backLight * 0.72);

  float alpha = edgeProfile * rim * mist * uStrength * 0.52;
  gl_FragColor = vec4(vaporCol, clamp(alpha, 0.0, 0.66));
}
`;

// --- Over-Wing High-G LEX Strake Condensation Vapor Shader ---

const LEX_VAPOR_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uStrength;
uniform vec3 uSunDir;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  if (uStrength <= 0.01) discard;
  float across = sin(vUv.x * 3.14159265);
  float along = smoothstep(0.0, 0.18, vUv.y) * pow(max(1.0 - vUv.y, 0.0001), 1.35);
  float n = noise(vec2(vUv.x * 5.0, vUv.y * 8.0 - uTime * 16.0)) * 0.6 +
            noise(vec2(vUv.x * 11.0 + 3.7, vUv.y * 16.0 - uTime * 26.0)) * 0.4;
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(uSunDir);
  float sunKiss = pow(max(dot(-V, L), 0.0001), 2.5);
  vec3 col = mix(vec3(0.86, 0.91, 0.98), vec3(1.55, 1.18, 0.78), sunKiss * 0.65);
  float a = across * along * (0.45 + 0.55 * n) * uStrength * 0.34;
  if (a < 0.005) discard;
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.42));
}
`;

// --- Procedural Aerospace Brushed Titanium Panel-Line PBR Textures (<8ms boot) ---

function createAerospacePanelTextures() {
  const S = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = S;
  colCanvas.height = S;
  const cCtx = colCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = S;
  roughCanvas.height = S;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = S;
  bumpCanvas.height = S;
  const bCtx = bumpCanvas.getContext('2d');

  // Base dark stealth titanium-graphite tone
  cCtx.fillStyle = '#4e5563';
  cCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  // Subtle tonal panel patches (realistic titanium/composite alloy plate variation)
  const rng = (seed) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  const cols = 8;
  const rows = 12;
  const pw = S / cols;
  const ph = S / rows;
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const h = rng(ix * 31 + iy * 97);
      const shade = Math.round(66 + h * 34);
      const blue = Math.round(shade * 1.12);
      cCtx.fillStyle = `rgb(${shade}, ${Math.round(shade * 1.05)}, ${blue})`;
      cCtx.fillRect(ix * pw + 2, iy * ph + 2, pw - 4, ph - 4);

      const rough = Math.round(64 + rng(ix * 53 + iy * 17) * 48);
      rCtx.fillStyle = `rgb(${rough},${rough},${rough})`;
      rCtx.fillRect(ix * pw + 2, iy * ph + 2, pw - 4, ph - 4);
    }
  }

  // Brushed longitudinal airflow micro-streaks
  cCtx.globalAlpha = 0.08;
  for (let i = 0; i < 420; i++) {
    const x = rng(i * 11.3) * S;
    const y = rng(i * 23.7) * S;
    const len = 40 + rng(i * 5.9) * 180;
    cCtx.fillStyle = i % 2 === 0 ? '#b8c8dc' : '#1b202a';
    cCtx.fillRect(x, y, 1.5, len);
  }
  cCtx.globalAlpha = 1.0;

  // Recessed stealth panel seams + sawtooth maintenance hatches
  const drawSeam = (x0, y0, x1, y1, w = 2.2) => {
    cCtx.strokeStyle = 'rgba(14, 18, 26, 0.78)';
    cCtx.lineWidth = w;
    cCtx.beginPath();
    cCtx.moveTo(x0, y0);
    cCtx.lineTo(x1, y1);
    cCtx.stroke();

    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = w + 1;
    bCtx.beginPath();
    bCtx.moveTo(x0, y0);
    bCtx.lineTo(x1, y1);
    bCtx.stroke();

    rCtx.strokeStyle = '#c8c8c8';
    rCtx.lineWidth = w + 1;
    rCtx.beginPath();
    rCtx.moveTo(x0, y0);
    rCtx.lineTo(x1, y1);
    rCtx.stroke();
  };

  for (let ix = 0; ix <= cols; ix++) drawSeam(ix * pw, 0, ix * pw, S, 2.0);
  for (let iy = 0; iy <= rows; iy++) drawSeam(0, iy * ph, S, iy * ph, 2.0);

  // Sawtooth stealth avionics bay diamond outlines
  for (let i = 0; i < 6; i++) {
    const cx = (1 + (i % 3) * 2.5) * pw;
    const cy = (1.5 + Math.floor(i / 3) * 5.5) * ph;
    const rx = pw * 0.72;
    const ry = ph * 0.62;
    drawSeam(cx, cy - ry, cx + rx, cy, 2.4);
    drawSeam(cx + rx, cy, cx, cy + ry, 2.4);
    drawSeam(cx, cy + ry, cx - rx, cy, 2.4);
    drawSeam(cx - rx, cy, cx, cy - ry, 2.4);
  }

  // Precision micro-fastener dots along panel edges
  bCtx.fillStyle = '#383838';
  cCtx.fillStyle = 'rgba(200, 218, 238, 0.22)';
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      for (let k = 1; k < 4; k++) {
        const rx = ix * pw + (pw * k) / 4;
        const ry = iy * ph + 6;
        bCtx.fillRect(rx - 1, ry - 1, 2.2, 2.2);
        cCtx.fillRect(rx - 1, ry - 1, 2, 2);
      }
    }
  }

  const wrapTex = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.2, 2.6);
    tex.anisotropy = 8;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: wrapTex(colCanvas, true),
    roughnessMap: wrapTex(roughCanvas, false),
    bumpMap: wrapTex(bumpCanvas, false),
  };
}

// --- Smooth Parametric Aerodynamic Cross-Section Loft Builder ---

/**
 * Lofts a closed smooth surface through an array of axial cross-section rings.
 * Each ring is an array of [x, y, z] points of equal length N (forming a closed loop).
 */
function buildLoftedGeometry(rings, closeFront = true, closeBack = true) {
  const numRings = rings.length;
  const segs = rings[0].length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < numRings; r++) {
    const v = r / Math.max(1, numRings - 1);
    const ring = rings[r];
    for (let s = 0; s <= segs; s++) {
      const pt = ring[s % segs];
      positions.push(pt[0], pt[1], pt[2]);
      uvs.push(s / segs, v);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < numRings - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  if (closeFront) {
    const r0 = rings[0];
    let cx = 0, cy = 0, cz = 0;
    for (const p of r0) { cx += p[0]; cy += p[1]; cz += p[2]; }
    cx /= segs; cy /= segs; cz /= segs;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 0.0);
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, s + 1, s);
    }
  }

  if (closeBack) {
    const rL = rings[numRings - 1];
    let cx = 0, cy = 0, cz = 0;
    for (const p of rL) { cx += p[0]; cy += p[1]; cz += p[2]; }
    cx /= segs; cy /= segs; cz /= segs;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 1.0);
    const base = (numRings - 1) * stride;
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, base + s, base + s + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an SR-72 Darkstar chined blended-wing fuselage cross-section ring at station z.
 * Produces crisp horizontal chine edges, sculpted twin-engine dorsal lobes, and flattened belly.
 */
function makeChinedRing(z, halfW, topH, botH, chineY, twinLobe = 0.0, segs = 28) {
  const ring = [];
  for (let i = 0; i < segs; i++) {
    // theta: 0 = starboard chine, PI/2 = top center, PI = port chine, 3PI/2 = bottom center
    const theta = (i / segs) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const x = c * halfW;
    let y;
    if (s >= 0) {
      // Sculpted dorsal fuselage crown + optional twin-nacelle muscular shoulders
      const arch = Math.pow(s, 0.72) * topH;
      const lobe = twinLobe * Math.exp(-Math.pow((Math.abs(c) - 0.48) / 0.24, 2.0)) * Math.pow(s, 0.45);
      y = chineY + arch + lobe;
    } else {
      // Flattened hypersonic compression-lift carbon-ceramic belly
      y = chineY - Math.pow(-s, 0.62) * botH;
    }
    ring.push([x, y, z]);
  }
  return ring;
}

/**
 * Builds a sleek lofted supersonic swept blended delta wing (side = +1 right, -1 left).
 */
function buildSweptWingGeometry(side = 1) {
  // Spanwise airfoil stations from fuselage blend root to razor wingtip
  // [spanX, leZ, teZ, thickness, yCenter, dihedralY]
  const stations = [
    [0.82, -3.55, 5.45, 0.46, 0.06, 0.0],
    [1.62, -1.65, 5.15, 0.34, 0.02, -0.02],
    [2.55,  0.45, 4.90, 0.22, -0.02, -0.05],
    [3.58,  2.42, 4.80, 0.13, -0.05, -0.08],
    [4.46,  4.12, 5.02, 0.055, -0.08, -0.10],
  ];

  const airfoilSegs = 16;
  const rings = stations.map(([sx, leZ, teZ, thick, yc, dy]) => {
    const chord = teZ - leZ;
    const ring = [];
    for (let i = 0; i < airfoilSegs; i++) {
      const ang = (i / airfoilSegs) * Math.PI * 2;
      // u = 0 at leading edge, 1 at trailing edge
      const u = 0.5 - 0.5 * Math.cos(ang);
      const z = leZ + u * chord;
      // Supersonic double-wedge biconvex airfoil profile
      const profile = Math.sin(Math.PI * u) * (1.0 - 0.22 * u);
      const isUpper = Math.sin(ang) >= 0;
      const y = yc + dy + (isUpper ? profile * thick * 0.68 : -profile * thick * 0.36);
      ring.push([sx * side, y, z]);
    }
    // Mirror winding for left wing so outward normals stay outward
    if (side < 0) ring.reverse();
    return ring;
  });

  return buildLoftedGeometry(rings, true, true);
}

/**
 * Builds a sleek canted diamond-airfoil vertical stabilizer (V-tail).
 */
function buildCantedTailGeometry(side = 1) {
  // [xOff, yOff, leZ, teZ, thick]
  const cant = 0.62; // ~32 deg outward cant
  const stations = [
    [1.46 * side, 0.20, 2.35, 6.02, 0.16],
    [1.82 * side, 0.85, 3.18, 6.08, 0.12],
    [2.22 * side, 1.56, 4.08, 6.18, 0.08],
    [2.56 * side, 2.15, 4.92, 6.26, 0.04],
  ];
  const segs = 12;
  const rings = stations.map(([xBase, yBase, leZ, teZ, thick]) => {
    const chord = teZ - leZ;
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const u = 0.5 - 0.5 * Math.cos(ang);
      const z = leZ + u * chord;
      const prof = Math.sin(Math.PI * u) * thick * 0.5;
      const sgn = Math.sin(ang) >= 0 ? 1 : -1;
      // Normal perpendicular to canted fin surface
      const nx = Math.cos(cant) * sgn * prof;
      const ny = -Math.sin(cant) * side * sgn * prof;
      ring.push([xBase + nx, yBase + ny, z]);
    }
    if (side < 0) ring.reverse();
    return ring;
  });
  return buildLoftedGeometry(rings, true, true);
}

/**
 * Builds the gold-tinted teardrop stealth cockpit canopy glass loft.
 */
function buildCanopyGeometry() {
  // [z, halfW, topY, baseY]
  const stations = [
    [-4.10, 0.08, 0.34, 0.30],
    [-3.55, 0.36, 0.66, 0.35],
    [-2.80, 0.55, 0.92, 0.40],
    [-1.95, 0.58, 0.96, 0.42],
    [-1.10, 0.48, 0.84, 0.42],
    [-0.25, 0.28, 0.66, 0.40],
    [ 0.45, 0.06, 0.50, 0.40],
  ];
  const segs = 20;
  const rings = stations.map(([z, hw, topY, baseY]) => {
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const x = c * hw;
      const y = s >= 0 ? baseY + Math.pow(s, 0.78) * (topY - baseY) : baseY + s * 0.06;
      ring.push([x, y, z]);
    }
    return ring;
  });
  return buildLoftedGeometry(rings, true, true);
}

/**
 * Builds the swept hypersonic delta Re-Entry Plasma Bow-Shock chevron envelope.
 */
function buildPlasmaBowShockGeometry() {
  const uSegs = 36;
  const vSegs = 24;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = nose tip stagnation apex, 1 = aft shock cone trailing wings
    const z = -7.85 + v * 14.8;
    const spread = Math.pow(v, 0.78);
    const rx = 0.22 + spread * 5.35;
    const ry = 0.18 + spread * 1.95;

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = u * Math.PI * 2.0;
      const x = Math.cos(theta) * rx;
      // Slight belly bias since lower thermal shield takes peak re-entry plasma stagnation!
      const y = Math.sin(theta) * ry - 0.35 * (1.0 - v * 0.5);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildMachConeGeometry() {
  // Razor-crisp sculpted Prandtl-Glauert transonic vapor shock disc over mid-delta wings
  const pts = [
    new THREE.Vector2(4.65, 0.0),
    new THREE.Vector2(3.45, 0.72),
    new THREE.Vector2(2.35, 1.55),
    new THREE.Vector2(1.55, 2.45),
    new THREE.Vector2(1.10, 3.10),
  ];
  const geo = new THREE.LatheGeometry(pts, 44, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Dynamic world-space wingtip condensation vortex ribbon (zero per-frame heap allocations).
 * Cleanly resets on teleport/reset/mode switch or large discontinuities -> ZERO stale trails!
 */
class VortexRibbon {
  constructor(scene, segments = 22) {
    this.segments = segments;
    this.points = new Float32Array(segments * 3);
    this.initialized = false;

    const vertCount = segments * 2;
    this.positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];

    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      uvs[i * 4] = t;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = t;
      uvs[i * 4 + 3] = 1;
      if (i < segments - 1) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geo.setIndex(indices);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0.0 },
        uTime: { value: 0.0 },
        uTipPos: { value: new THREE.Vector3() },
        uColor: { value: new THREE.Color(1.08, 0.96, 0.86) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vCamDist = length(wp.xyz - cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uOpacity;
        uniform float uTime;
        uniform vec3 uTipPos;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vWorldPos;
        float vHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float vNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = p - i;
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(vHash(i), vHash(i + vec2(1.0, 0.0)), f.x),
            mix(vHash(i + vec2(0.0, 1.0)), vHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        void main() {
          float crossFade = pow(max(sin(vUv.y * 3.14159265), 0.0001), 2.1);
          // Frame-rate-independent WORLD-SPACE dissipation (always 10-16m silky vapor trail, never a 120m solid wire!)
          float tipDist = length(vWorldPos - uTipPos);
          float worldFade = smoothstep(0.35, 2.2, tipDist) * exp(-tipDist * 0.145);
          float tailFade = pow(max(1.0 - vUv.x, 0.0001), 2.2);
          float wisp = 0.42 + 0.58 * vNoise(vec2(tipDist * 0.42 - uTime * 7.0, vUv.y * 3.2 + tipDist * 0.18));
          float camFade = smoothstep(5.5, 13.5, vCamDist);
          float a = crossFade * worldFade * tailFade * wisp * camFade * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor, clamp(a, 0.0, 0.30));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.userData.skipWireframe = true;
    scene.add(this.mesh);
  }

  clear() {
    this.initialized = false;
    this.mesh.visible = false;
    this.mat.uniforms.uOpacity.value = 0.0;
  }

  reset(tipWorldPos) {
    for (let i = 0; i < this.segments; i++) {
      this.points[i * 3] = tipWorldPos.x;
      this.points[i * 3 + 1] = tipWorldPos.y;
      this.points[i * 3 + 2] = tipWorldPos.z;
    }
    this.initialized = true;
    // Also collapse vertex positions immediately so no stale triangle can flash for 1 frame
    for (let i = 0; i < this.segments; i++) {
      const v0 = i * 6;
      this.positions[v0] = tipWorldPos.x;
      this.positions[v0 + 1] = tipWorldPos.y;
      this.positions[v0 + 2] = tipWorldPos.z;
      this.positions[v0 + 3] = tipWorldPos.x;
      this.positions[v0 + 4] = tipWorldPos.y;
      this.positions[v0 + 5] = tipWorldPos.z;
    }
    this.posAttr.needsUpdate = true;
  }

  update(tipWorldPos, craftUp, opacity, time = 0.0) {
    if (opacity <= 0.015) {
      this.clear();
      return;
    }
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uTipPos.value.copy(tipWorldPos);

    if (!this.initialized) {
      this.reset(tipWorldPos);
    } else {
      const ddx = tipWorldPos.x - this.points[0];
      const ddy = tipWorldPos.y - this.points[1];
      const ddz = tipWorldPos.z - this.points[2];
      // Instant clean reset on any teleport, loop wrap, or big frame jump
      if (ddx * ddx + ddy * ddy + ddz * ddz > 36.0 * 36.0) {
        this.reset(tipWorldPos);
      }
    }

    for (let i = this.segments - 1; i > 0; i--) {
      this.points[i * 3] = this.points[(i - 1) * 3];
      this.points[i * 3 + 1] = this.points[(i - 1) * 3 + 1];
      this.points[i * 3 + 2] = this.points[(i - 1) * 3 + 2];
    }
    this.points[0] = tipWorldPos.x;
    this.points[1] = tipWorldPos.y;
    this.points[2] = tipWorldPos.z;

    const ux = craftUp.x;
    const uy = craftUp.y;
    const uz = craftUp.z;

    for (let i = 0; i < this.segments; i++) {
      const t = i / (this.segments - 1);
      const halfW = 0.11 + t * 0.56;
      const px = this.points[i * 3];
      const py = this.points[i * 3 + 1];
      const pz = this.points[i * 3 + 2];

      const v0 = i * 6;
      this.positions[v0] = px - ux * halfW;
      this.positions[v0 + 1] = py - uy * halfW;
      this.positions[v0 + 2] = pz - uz * halfW;
      this.positions[v0 + 3] = px + ux * halfW;
      this.positions[v0 + 4] = py + uy * halfW;
      this.positions[v0 + 5] = pz + uz * halfW;
    }

    this.posAttr.needsUpdate = true;
    this.mat.uniforms.uOpacity.value = opacity;
    this.mesh.visible = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

export class SupersonicCraft {
  constructor(scene, sunDir) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.airframeGroup = new THREE.Group();
    this.root.add(this.airframeGroup);

    // Dynamic trim sub-group (subtle aerodynamic pitch/roll/yaw servo feedback)
    this.deltaGroup = new THREE.Group();
    this.airframeGroup.add(this.deltaGroup);

    this.loadedTextures = [];
    this.disposables = [];
    this.elevons = [];
    this.rudders = [];
    this.navStrobes = [];
    this.flameholderMats = [];
    this.heatshieldMat = null;
    this.glbHeatshieldMat = null;
    this.glbPlasmaCoreMat = null;
    this.canopyMat = null;
    this._wingtipLocal = new THREE.Vector3(4.46, -0.08, 4.92);

    this._currentTrimPitch = 0;
    this._currentTrimYaw = 0;
    this._currentTrimRoll = 0;

    // 1. Build museum-grade Swept Blended-Wing Hypersonic Delta Airframe (immediate primary!)
    this.proceduralAirframe = new THREE.Group();
    this.deltaGroup.add(this.proceduralAirframe);
    this._buildHypersonicDeltaAirframe();

    // Optional clean swap hook if `assets/craft-v3/hypersonic_delta_v3.glb` is enabled/delivered
    if (ENABLE_EXTERNAL_DELTA_GLB) {
      this._tryLoadExternalDeltaGLB('./assets/craft-v3/hypersonic_delta_v3.glb');
    }

    // 2. First-Person GoPro Canopy Strut Rig (visible strictly in Cockpit Cam [C]!)
    this._buildCockpitRig();

    // 3. Twin Dual-Layer Incandescent Mach Shock-Diamond Afterburner Plumes
    this._buildAfterburnerPlumes();

    // 4. Swept Hypersonic Re-Entry Plasma Bow-Shock Shell + Dynamic Lights
    this._buildPlasmaAndLights();

    // 5. Prandtl-Glauert Mach-1 Vapor Condensation Cone + High-G Over-Wing LEX Vapor Sheets
    this._buildCondensationFX(sunDir);

    // 6. Wingtip Condensation Vortex Ribbons (sleek 16-segment wispy supersonic vapor trails!)
    this.leftVortex = new VortexRibbon(scene, 16);
    this.rightVortex = new VortexRibbon(scene, 16);

    // 7. GPU-Instanced Ablation Plasma Sparks & Supersonic Airflow Motes
    this._initStreakPool();

    // Pre-allocated scratch vectors (ZERO per-frame heap allocation)
    this._tipLeft = new THREE.Vector3();
    this._tipRight = new THREE.Vector3();
    this._upVec = new THREE.Vector3();
    this._dummyObj = new THREE.Object3D();
    this._tmpColor = new THREE.Color();
    this._heatColorCold = new THREE.Color(0x4a0e02);
    this._heatColorMid = new THREE.Color(0xff6b14);
    this._heatColorHot = new THREE.Color(0xfff0c4);
  }

  _trackGeo(geo) {
    this.disposables.push(geo);
    return geo;
  }

  _trackMat(mat) {
    this.disposables.push(mat);
    return mat;
  }

  _buildHypersonicDeltaAirframe() {
    const panelTex = createAerospacePanelTextures();
    this.loadedTextures.push(panelTex.map, panelTex.roughnessMap, panelTex.bumpMap);

    // Also stream existing brushed titanium normal map asynchronously (zero 404s!)
    const brushedN = loadTextureQueued('./assets/classics-v2/tex/kronos_brushed_metal-n.webp', {
      srgb: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: 8,
    });
    brushedN.repeat.set(3.0, 3.0);
    this.loadedTextures.push(brushedN);

    // Brushed aerospace titanium dorsal skin (SR-72 Darkstar satin gunmetal-titanium — restrained specular eliminates fin-tip stipple!)
    const titaniumMat = this._trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xa2aebf,
      map: panelTex.map,
      roughnessMap: panelTex.roughnessMap,
      bumpMap: panelTex.bumpMap,
      bumpScale: 0.032,
      normalMap: brushedN,
      normalScale: new THREE.Vector2(0.24, 0.24),
      metalness: 0.84,
      roughness: 0.36,
      clearcoat: 0.18,
      clearcoatRoughness: 0.36,
      envMapIntensity: 1.72,
    }));

    // Darker heat-tempered inconel-titanium for aft engine deck, nacelles & spine
    const inconelMat = this._trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x565e6d,
      map: panelTex.map,
      roughnessMap: panelTex.roughnessMap,
      normalMap: brushedN,
      normalScale: new THREE.Vector2(0.42, 0.42),
      metalness: 0.92,
      roughness: 0.26,
      clearcoat: 0.25,
      envMapIntensity: 2.35,
    }));

    // Sintered Carbon-Ceramic RCC thermal shield (belly + nose cone + leading edges — glows incandescent in re-entry!)
    const carbonRccMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0x1a1c22,
      roughnessMap: panelTex.roughnessMap,
      bumpMap: panelTex.bumpMap,
      bumpScale: 0.045,
      metalness: 0.26,
      roughness: 0.62,
      emissive: new THREE.Color(0xff6b14),
      emissiveIntensity: 0.06,
      envMapIntensity: 1.35,
    }));
    this.heatshieldMat = carbonRccMat;

    // Gold-vapor-deposited stealth radar-deflecting cockpit canopy glass
    const canopyMat = this._trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x3b2c12,
      metalness: 0.72,
      roughness: 0.045,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      emissive: new THREE.Color(0x9a6418),
      emissiveIntensity: 0.14,
      envMapIntensity: 3.1,
    }));
    this.canopyMat = canopyMat;

    // Accent brushed-gold experimental flight-test striping (Top-Gun Darkstar trim!)
    const goldAccentMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0xe6ad48,
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 2.4,
    }));

    // Dark recessed intake throat matte absorber
    const darkCavityMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0x090b10,
      metalness: 0.2,
      roughness: 0.92,
    }));

    // --- A. Lofted Chined Blended-Wing Main Fuselage ---
    // [z, halfW, topH, botH, chineY, twinLobe]
    const fuseSpec = [
      [-7.35, 0.02, 0.02, 0.01, -0.02, 0.0],
      [-6.55, 0.22, 0.15, 0.10, -0.02, 0.0],
      [-5.55, 0.48, 0.30, 0.18, -0.01, 0.0],
      [-4.35, 0.80, 0.46, 0.26,  0.00, 0.0],
      [-3.05, 1.15, 0.56, 0.32,  0.00, 0.04],
      [-1.75, 1.48, 0.62, 0.36,  0.00, 0.12],
      [-0.35, 1.82, 0.66, 0.38,  0.00, 0.22],
      [ 1.15, 2.08, 0.64, 0.36, -0.01, 0.30],
      [ 2.75, 2.18, 0.58, 0.34, -0.02, 0.34],
      [ 4.25, 2.04, 0.48, 0.30, -0.02, 0.32],
      [ 5.45, 1.76, 0.36, 0.24, -0.02, 0.24],
      [ 6.18, 1.38, 0.22, 0.15, -0.02, 0.08],
      [ 6.68, 0.48, 0.07, 0.05, -0.02, 0.0],
    ];
    const fuseRings = fuseSpec.map(([z, hw, th, bh, cy, lobe]) =>
      makeChinedRing(z, hw, th, bh, cy, lobe, 28)
    );
    const fuseMesh = new THREE.Mesh(this._trackGeo(buildLoftedGeometry(fuseRings, true, true)), titaniumMat);
    this.proceduralAirframe.add(fuseMesh);

    // Sintered Carbon-Ceramic Thermal Nose Cap (-7.40 .. -5.25)
    const noseRings = [
      makeChinedRing(-7.42, 0.015, 0.015, 0.01, -0.02, 0.0, 20),
      makeChinedRing(-6.60, 0.23,  0.16,  0.11, -0.02, 0.0, 20),
      makeChinedRing(-5.45, 0.52,  0.32,  0.20, -0.01, 0.0, 20),
    ];
    const noseCap = new THREE.Mesh(this._trackGeo(buildLoftedGeometry(noseRings, true, true)), carbonRccMat);
    this.proceduralAirframe.add(noseCap);

    // Sintered Carbon-Ceramic Belly Heatshield Pan (offset cleanly below fuselage belly, zero z-fighting!)
    const bellyRings = fuseSpec.slice(2, 11).map(([z, hw, , bh, cy]) => {
      const ring = [];
      const segs = 16;
      for (let i = 0; i < segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        const x = c * hw * 0.90;
        const y = s < 0
          ? cy - Math.pow(-s, 0.62) * (bh + 0.045)
          : cy - bh * 0.25 + s * 0.04;
        ring.push([x, y, z]);
      }
      return ring;
    });
    const bellyPan = new THREE.Mesh(this._trackGeo(buildLoftedGeometry(bellyRings, true, true)), carbonRccMat);
    this.proceduralAirframe.add(bellyPan);

    // Sculpted Dorsal Spine Fairing & Avionics Ridge
    const spineRings = [
      makeChinedRing(-0.20, 0.34, 0.26, 0.02, 0.56, 0.0, 14),
      makeChinedRing( 1.50, 0.42, 0.28, 0.02, 0.56, 0.0, 14),
      makeChinedRing( 3.60, 0.34, 0.22, 0.02, 0.46, 0.0, 14),
      makeChinedRing( 5.55, 0.20, 0.12, 0.02, 0.28, 0.0, 14),
      makeChinedRing( 6.45, 0.06, 0.04, 0.01, 0.04, 0.0, 14),
    ];
    const spineMesh = new THREE.Mesh(this._trackGeo(buildLoftedGeometry(spineRings, true, true)), inconelMat);
    this.proceduralAirframe.add(spineMesh);

    // --- B. Swept Blended Delta Wings + Dark RCC Leading-Edge Thermal Strips + Articulated Elevons ---
    for (const side of [-1, 1]) {
      const wingMesh = new THREE.Mesh(this._trackGeo(buildSweptWingGeometry(side)), titaniumMat);
      this.proceduralAirframe.add(wingMesh);

      // Razor-sharp Carbon-Ceramic leading edge thermal protection strip
      const leCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.84 * side,  0.04, -3.55),
        new THREE.Vector3(1.66 * side,  0.00, -1.65),
        new THREE.Vector3(2.60 * side, -0.04,  0.45),
        new THREE.Vector3(3.62 * side, -0.07,  2.42),
        new THREE.Vector3(4.48 * side, -0.09,  4.12),
      ]);
      const leTube = new THREE.Mesh(
        this._trackGeo(new THREE.TubeGeometry(leCurve, 22, 0.068, 8, false)),
        carbonRccMat
      );
      this.proceduralAirframe.add(leTube);

      // Sleek experimental brushed-gold wing chine accent stripe
      const stripeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.18 * side, 0.24, -1.80),
        new THREE.Vector3(2.48 * side, 0.08,  1.20),
        new THREE.Vector3(3.96 * side, -0.01, 3.85),
      ]);
      const stripeMesh = new THREE.Mesh(
        this._trackGeo(new THREE.TubeGeometry(stripeCurve, 14, 0.026, 6, false)),
        goldAccentMat
      );
      this.proceduralAirframe.add(stripeMesh);

      // Articulated Wing Elevon Control Surface (pivots live with pitch + roll!)
      const elevonPivot = new THREE.Group();
      elevonPivot.position.set(2.95 * side, -0.04, 4.86);
      const elevonGeo = this._trackGeo(new THREE.BoxGeometry(1.75, 0.065, 0.62));
      elevonGeo.translate(0, 0, 0.28);
      const elevonMesh = new THREE.Mesh(elevonGeo, inconelMat);
      elevonPivot.add(elevonMesh);
      this.proceduralAirframe.add(elevonPivot);
      this.elevons.push({ pivot: elevonPivot, side });

      // Wingtip sculpted micro-winglet & navigation strobe lens
      const tipPodGeo = this._trackGeo(new THREE.CylinderGeometry(0.032, 0.042, 0.92, 10));
      tipPodGeo.rotateX(Math.PI / 2);
      const tipPod = new THREE.Mesh(tipPodGeo, carbonRccMat);
      tipPod.position.set(4.46 * side, -0.08, 4.58);
      this.proceduralAirframe.add(tipPod);

      const navCol = side < 0 ? 0xff3b30 : 0x32ff92;
      const navMat = this._trackMat(new THREE.MeshBasicMaterial({ color: navCol }));
      const navDot = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.058, 8, 8)), navMat);
      navDot.position.set(4.50 * side, -0.06, 4.35);
      navDot.userData.skipWireframe = true;
      this.proceduralAirframe.add(navDot);
      this.navStrobes.push({ mesh: navDot, phase: side < 0 ? 0.0 : 0.4 });
    }

    // --- C. Twin Canted Vertical Stabilizers (V-Tails) + Gold Tail Flashes + Rudders ---
    for (const side of [-1, 1]) {
      const tailMesh = new THREE.Mesh(this._trackGeo(buildCantedTailGeometry(side)), titaniumMat);
      this.proceduralAirframe.add(tailMesh);

      // Carbon leading edge on canted V-tail
      const finLe = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.46 * side, 0.20, 2.35),
        new THREE.Vector3(2.02 * side, 1.22, 3.65),
        new THREE.Vector3(2.56 * side, 2.15, 4.92),
      ]);
      const finLeMesh = new THREE.Mesh(
        this._trackGeo(new THREE.TubeGeometry(finLe, 12, 0.042, 6, false)),
        carbonRccMat
      );
      this.proceduralAirframe.add(finLeMesh);

      // Crisp pale-amber aerospace formation light strip on outer V-tail face
      const slimeMat = this._trackMat(new THREE.MeshBasicMaterial({ color: 0xffd27a }));
      const slimeGeo = this._trackGeo(new THREE.BoxGeometry(0.025, 0.14, 0.85));
      const slime = new THREE.Mesh(slimeGeo, slimeMat);
      slime.position.set(2.08 * side, 1.25, 4.88);
      slime.rotation.z = -0.56 * side;
      slime.userData.skipWireframe = true;
      this.proceduralAirframe.add(slime);
    }

    // --- D. Diverterless Supersonic Side Intakes & Dorsal Engine Nacelles ---
    for (const side of [-1, 1]) {
      // Sculpted nacelle cowling leading into twin afterburners
      const nacRings = [
        makeChinedRing(-1.65, 0.34, 0.22, 0.14, -0.02, 0.0, 16),
        makeChinedRing( 0.40, 0.56, 0.34, 0.22,  0.00, 0.0, 16),
        makeChinedRing( 3.20, 0.62, 0.38, 0.24,  0.00, 0.0, 16),
        makeChinedRing( 5.45, 0.58, 0.34, 0.22, -0.02, 0.0, 16),
      ].map((ring) => ring.map(([x, y, z]) => [x + 1.06 * side, y + 0.10, z]));
      const nacMesh = new THREE.Mesh(this._trackGeo(buildLoftedGeometry(nacRings, true, true)), inconelMat);
      this.proceduralAirframe.add(nacMesh);

      // Dark supersonic intake lip & throat cavity under forward chine
      const intakeGeo = this._trackGeo(new THREE.BoxGeometry(0.58, 0.28, 1.35));
      const intakeMesh = new THREE.Mesh(intakeGeo, darkCavityMat);
      intakeMesh.position.set(1.06 * side, -0.08, -1.35);
      intakeMesh.rotation.y = side * 0.12;
      this.proceduralAirframe.add(intakeMesh);
    }

    // --- E. Gold-Tinted Stealth Bubble Cockpit Canopy + Titanium Bow Frame + Soft HUD Glow ---
    const canopyMesh = new THREE.Mesh(this._trackGeo(buildCanopyGeometry()), canopyMat);
    this.proceduralAirframe.add(canopyMesh);

    const canopyFrameCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.52, 0.42, -2.55),
      new THREE.Vector3(-0.42, 0.84, -2.42),
      new THREE.Vector3( 0.00, 0.99, -2.35),
      new THREE.Vector3( 0.42, 0.84, -2.42),
      new THREE.Vector3( 0.52, 0.42, -2.55),
    ]);
    const canopyBow = new THREE.Mesh(
      this._trackGeo(new THREE.TubeGeometry(canopyFrameCurve, 20, 0.034, 8, false)),
      inconelMat
    );
    this.proceduralAirframe.add(canopyBow);

    // Faint glowing cyan-amber cockpit HUD prism glint under forward canopy windscreen
    const hudGlintMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: 0x62e8ff,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    const hudGlint = new THREE.Mesh(this._trackGeo(new THREE.PlaneGeometry(0.32, 0.16)), hudGlintMat);
    hudGlint.position.set(0, 0.62, -2.95);
    hudGlint.rotation.x = -0.35;
    hudGlint.userData.skipWireframe = true;
    this.proceduralAirframe.add(hudGlint);

    // --- F. Twin Recessed Multi-Petal Thrust-Vectoring Afterburner Nozzles (Macro Hero Detail!) ---
    const petalCount = 14;
    const petalGeo = this._trackGeo(new THREE.BoxGeometry(0.18, 0.036, 0.82));
    petalGeo.translate(0, 0, 0.36);

    for (const side of [-1, 1]) {
      const nozzleGroup = new THREE.Group();
      nozzleGroup.position.set(1.04 * side, 0.06, 5.52);

      // Outer inconel shroud collar
      const shroudGeo = this._trackGeo(new THREE.CylinderGeometry(0.54, 0.48, 0.52, 24, 1, true));
      shroudGeo.rotateX(Math.PI / 2);
      const shroud = new THREE.Mesh(shroudGeo, inconelMat);
      shroud.position.z = 0.22;
      nozzleGroup.add(shroud);

      // 14 overlapping variable-geometry turkey-feather petals
      for (let p = 0; p < petalCount; p++) {
        const ang = (p / petalCount) * Math.PI * 2;
        const pHolder = new THREE.Group();
        pHolder.rotation.z = ang;
        const petal = new THREE.Mesh(petalGeo, p % 2 === 0 ? inconelMat : carbonRccMat);
        petal.position.set(0, 0.46, 0.16);
        petal.rotation.x = 0.11; // Subtle convergent-divergent taper
        pHolder.add(petal);
        nozzleGroup.add(pHolder);
      }

      // Recessed dark combustor barrel
      const barrelGeo = this._trackGeo(new THREE.CylinderGeometry(0.42, 0.38, 0.72, 20, 1, true));
      barrelGeo.rotateX(Math.PI / 2);
      const barrel = new THREE.Mesh(barrelGeo, darkCavityMat);
      barrel.position.z = 0.25;
      nozzleGroup.add(barrel);

      // Glowing incandescent turbine flameholder ring + inner ceramic liner (blazes brighter with afterburner!)
      const flameMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.6, 1.25, 0.38),
      }));
      const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.28, 0.045, 10, 24));
      const flameRing = new THREE.Mesh(ringGeo, flameMat);
      flameRing.position.z = 0.14;
      flameRing.userData.skipWireframe = true;
      nozzleGroup.add(flameRing);

      const coreDiskGeo = this._trackGeo(new THREE.CircleGeometry(0.36, 20));
      const coreDisk = new THREE.Mesh(coreDiskGeo, flameMat);
      coreDisk.position.z = 0.08;
      coreDisk.userData.skipWireframe = true;
      nozzleGroup.add(coreDisk);

      this.flameholderMats.push(flameMat);
      this.proceduralAirframe.add(nozzleGroup);
    }
  }

  _tryLoadExternalDeltaGLB(url) {
    const gltfLoader = new GLTFLoader();
    loadGLBQueued(gltfLoader, url)
      .then((gltf) => {
        const model = gltf.scene;
        // Exact Y-up meter dimensions from assets/craft-v3/manifest.json:
        // size=[8.5, 2.49, 14.29], forward=-Z, base flush Y=0 -> shift Y=-0.58 to center mass
        model.position.set(0, -0.58, 0);
        model.scale.setScalar(1.0);

        model.traverse((child) => {
          if (!child.isMesh || !child.material) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            const name = mat.name || '';
            if (name === 'delta_titanium_dorsal') {
              // Satin aerospace titanium: prevents HDR specular fireflies/stipple along thin canted V-tail fin tips
              mat.metalness = 0.84;
              mat.roughness = Math.max(mat.roughness ?? 0.36, 0.36);
              mat.envMapIntensity = 1.65;
              if ('clearcoat' in mat) {
                mat.clearcoat = 0.18;
                mat.clearcoatRoughness = 0.38;
              }
            } else if (name === 'delta_ceramic_tps') {
              mat.emissive = new THREE.Color(0xff6b14);
              mat.emissiveIntensity = 0.05;
              mat.envMapIntensity = 1.35;
              this.glbHeatshieldMat = mat;
            } else if (name === 'delta_gold_canopy') {
              mat.metalness = 0.78;
              mat.roughness = 0.06;
              mat.emissive = new THREE.Color(0x9a6418);
              mat.emissiveIntensity = 0.16;
              mat.envMapIntensity = 2.6;
            } else if (name === 'delta_scramjet_nozzle') {
              mat.metalness = 0.88;
              mat.roughness = 0.34;
              mat.envMapIntensity = 1.85;
            } else if (name === 'delta_plasma_core') {
              mat.emissive = new THREE.Color(0xff9e3c);
              mat.emissiveIntensity = 2.0;
              this.glbPlasmaCoreMat = mat;
            } else if (name === 'delta_accent_stripe') {
              mat.metalness = 0.86;
              mat.roughness = 0.30;
              mat.envMapIntensity = 1.85;
            }
            mat.needsUpdate = true;
          }
        });

        // Align twin Mach shock-diamond plumes & wingtip vortices millimeter-accurately to GLB nozzles & tips!
        // GLB nozzles: (±0.67, 0.64 - 0.58 = +0.06, z = 6.92) | GLB wingtips: (±4.25, 0.38 - 0.58 = -0.20, 4.80)
        if (this.plumes.length >= 2) {
          this.plumes[0].position.set(-0.67, 0.06, 6.92);
          this.plumes[1].position.set( 0.67, 0.06, 6.92);
        }
        this._wingtipLocal.set(4.25, -0.20, 4.80);

        this.proceduralAirframe.visible = false;
        this.deltaGroup.add(model);
        this.resetTrails();
      })
      .catch(() => {
        // Built-in museum-grade procedural hypersonic delta remains active seamlessly
      });
  }

  _buildCockpitRig() {
    const cockpitMetalMat = this._trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x2e3642,
      metalness: 0.88,
      roughness: 0.32,
      clearcoat: 0.35,
      envMapIntensity: 1.5,
    }));

    this.cockpitStrutGroup = new THREE.Group();
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.98, 0.66, -2.55),
      new THREE.Vector3(-0.88, 1.38, -2.72),
      new THREE.Vector3( 0.00, 1.62, -2.82),
      new THREE.Vector3( 0.88, 1.38, -2.72),
      new THREE.Vector3( 0.98, 0.66, -2.55),
    ]);
    const railL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.84, 0.64, -3.55),
      new THREE.Vector3(-0.96, 0.72, -1.80),
      new THREE.Vector3(-0.74, 0.68,  0.45),
    ]);
    const railR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.84, 0.64, -3.55),
      new THREE.Vector3(0.96, 0.72, -1.80),
      new THREE.Vector3(0.74, 0.68,  0.45),
    ]);
    const hudFrameL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.28, 0.72, -2.75),
      new THREE.Vector3(-0.26, 1.04, -2.58),
    ]);
    const hudFrameR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.28, 0.72, -2.75),
      new THREE.Vector3(0.26, 1.04, -2.58),
    ]);
    this.cockpitStrutGroup.add(new THREE.Mesh(this._trackGeo(new THREE.TubeGeometry(bowCurve, 24, 0.038, 8, false)), cockpitMetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(this._trackGeo(new THREE.TubeGeometry(railL, 12, 0.042, 6, false)), cockpitMetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(this._trackGeo(new THREE.TubeGeometry(railR, 12, 0.042, 6, false)), cockpitMetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(this._trackGeo(new THREE.TubeGeometry(hudFrameL, 6, 0.015, 6, false)), cockpitMetalMat));
    this.cockpitStrutGroup.add(new THREE.Mesh(this._trackGeo(new THREE.TubeGeometry(hudFrameR, 6, 0.015, 6, false)), cockpitMetalMat));
    this.cockpitStrutGroup.visible = false;
    this.root.add(this.cockpitStrutGroup);
  }

  _buildAfterburnerPlumes() {
    this.exhaustOuterMat = this._trackMat(new THREE.ShaderMaterial({
      vertexShader: EXHAUST_VERT,
      fragmentShader: EXHAUST_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uThrottle: { value: 0.75 },
        uAfterburner: { value: 0.4 },
        uLayer: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    }));

    this.exhaustInnerMat = this._trackMat(new THREE.ShaderMaterial({
      vertexShader: EXHAUST_VERT,
      fragmentShader: EXHAUST_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uThrottle: { value: 0.75 },
        uAfterburner: { value: 0.4 },
        uLayer: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    }));

    // NOTE: rotateX(+PI/2) maps +Y (radiusTop) -> +Z (AFT TIP) and -Y (radiusBottom) -> -Z (NOZZLE EXIT)!
    // Continuous roaring molten-amber outer plasma flame sheath + blazing inner core jet
    const outerGeo = this._trackGeo(new THREE.CylinderGeometry(0.05, 0.39, 5.2, 24, 1, true));
    outerGeo.rotateX(Math.PI / 2);
    outerGeo.translate(0, 0, 2.55);

    const innerGeo = this._trackGeo(new THREE.CylinderGeometry(0.02, 0.25, 4.2, 18, 1, true));
    innerGeo.rotateX(Math.PI / 2);
    innerGeo.translate(0, 0, 2.05);

    // Solid 3D biconical Mach shock-diamond geometry tucked tightly & overlapping INSIDE the flame sheath!
    const diamondPts = [
      new THREE.Vector2(0.002, -0.50),
      new THREE.Vector2(0.42,  -0.30),
      new THREE.Vector2(0.88,  -0.10),
      new THREE.Vector2(1.00,   0.00),
      new THREE.Vector2(0.88,   0.10),
      new THREE.Vector2(0.42,   0.30),
      new THREE.Vector2(0.002,  0.50),
    ];
    const diamondGeo = this._trackGeo(new THREE.LatheGeometry(diamondPts, 16));
    diamondGeo.rotateX(Math.PI / 2);

    const diamondNodes = [
      { z: 0.44, r: 0.225, len: 0.78, fade: 1.00 },
      { z: 1.06, r: 0.190, len: 0.74, fade: 0.82 },
      { z: 1.70, r: 0.155, len: 0.66, fade: 0.62 },
      { z: 2.34, r: 0.118, len: 0.56, fade: 0.42 },
    ];

    this.diamondMats = diamondNodes.map((node) =>
      this._trackMat(new THREE.ShaderMaterial({
        vertexShader: EXHAUST_VERT,
        fragmentShader: SHOCK_DIAMOND_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uAfterburner: { value: 0.4 },
          uNodeFade: { value: node.fade },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      }))
    );

    this.plumes = [];
    for (const side of [-1, 1]) {
      const grp = new THREE.Group();
      grp.position.set(1.04 * side, 0.06, 6.02);

      const outerMesh = new THREE.Mesh(outerGeo, this.exhaustOuterMat);
      outerMesh.userData.skipWireframe = true;
      grp.add(outerMesh);

      const innerMesh = new THREE.Mesh(innerGeo, this.exhaustInnerMat);
      innerMesh.userData.skipWireframe = true;
      grp.add(innerMesh);

      for (let k = 0; k < diamondNodes.length; k++) {
        const node = diamondNodes[k];
        const dMesh = new THREE.Mesh(diamondGeo, this.diamondMats[k]);
        dMesh.position.set(0, 0, node.z);
        dMesh.scale.set(node.r, node.r, node.len);
        dMesh.userData.skipWireframe = true;
        grp.add(dMesh);
      }

      this.deltaGroup.add(grp);
      this.plumes.push(grp);
    }
  }

  _buildPlasmaAndLights() {
    this.plasmaMat = this._trackMat(new THREE.ShaderMaterial({
      vertexShader: PLASMA_VERT,
      fragmentShader: PLASMA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }));
    this.plasmaMesh = new THREE.Mesh(this._trackGeo(buildPlasmaBowShockGeometry()), this.plasmaMat);
    this.plasmaMesh.userData.skipWireframe = true;
    this.plasmaMesh.visible = false;
    this.root.add(this.plasmaMesh);

    // Incandescent bow-shock glow light during orbital re-entry
    this.plasmaLight = new THREE.PointLight(0xff8c2e, 0, 38, 1.35);
    this.plasmaLight.position.set(0, -1.2, -7.2);
    this.root.add(this.plasmaLight);

    // Crisp cool cerulean sky rim sculpting titanium dorsal spine & canopy
    this.rimFillLight = new THREE.PointLight(0x8ac4ff, 2.4, 24, 1.4);
    this.rimFillLight.position.set(-2.4, 5.2, 4.0);
    this.root.add(this.rimFillLight);

    // Warm sunlit Navajo sandstone canyon radiosity bounce illuminating craft underside!
    this.canyonBounceLight = new THREE.PointLight(0xff8c3e, 0, 26, 1.35);
    this.canyonBounceLight.position.set(-3.5, -3.4, 0.5);
    this.root.add(this.canyonBounceLight);

    // Electric afterburner light casting Mach-diamond glow onto canted tails & beaver-tail deck!
    this.burnerLight = new THREE.PointLight(0x7cd8ff, 5.5, 22, 1.4);
    this.burnerLight.position.set(0, 0.45, 7.2);
    this.root.add(this.burnerLight);
  }

  _buildCondensationFX(sunDir) {
    // Prandtl-Glauert transonic Mach-1 vapor cone
    this.machConeMat = this._trackMat(new THREE.ShaderMaterial({
      vertexShader: MACH_CONE_VERT,
      fragmentShader: MACH_CONE_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uStrength: { value: 0.0 },
        uSunDir: { value: sunDir.clone().normalize() },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.machConeMesh = new THREE.Mesh(this._trackGeo(buildMachConeGeometry()), this.machConeMat);
    this.machConeMesh.position.set(0, 0.08, 2.35);
    this.machConeMesh.visible = false;
    this.machConeMesh.userData.skipWireframe = true;
    this.root.add(this.machConeMesh);

    // High-G over-wing LEX strake vapor sheets
    this.lexVaporMat = this._trackMat(new THREE.ShaderMaterial({
      vertexShader: MACH_CONE_VERT,
      fragmentShader: LEX_VAPOR_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uStrength: { value: 0.0 },
        uSunDir: { value: sunDir.clone().normalize() },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));

    this.lexVaporMeshes = [];
    for (const side of [-1, 1]) {
      const geo = this._trackGeo(new THREE.PlaneGeometry(1.55, 5.4, 6, 12));
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const pz = pos.getZ(i);
        // Taper & sweep along delta strake
        const t = (pz + 2.7) / 5.4; // 0 front -> 1 aft
        pos.setX(i, px * (0.35 + t * 0.95) + side * (1.25 + t * 1.45));
        pos.setY(i, 0.24 - t * 0.14 + Math.sin(t * Math.PI) * 0.16);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, this.lexVaporMat);
      mesh.position.set(0, 0.04, 1.85);
      mesh.visible = false;
      mesh.userData.skipWireframe = true;
      this.deltaGroup.add(mesh);
      this.lexVaporMeshes.push(mesh);
    }
  }

  _initStreakPool() {
    this.streakCount = 140;
    const streakGeo = this._trackGeo(new THREE.CylinderGeometry(0.036, 0.012, 1.0, 5, 1));
    streakGeo.rotateX(Math.PI / 2);

    this.streakMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));

    this.streakMesh = new THREE.InstancedMesh(streakGeo, this.streakMat, this.streakCount);
    this.streakMesh.frustumCulled = false;
    this.streakMesh.userData.skipWireframe = true;
    this.root.add(this.streakMesh);

    this.streaks = [];
    for (let i = 0; i < this.streakCount; i++) {
      const ang = Math.random() * Math.PI * 2.0;
      const rad = 2.8 + Math.random() * 2.6;
      this.streaks.push({
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad * 0.55,
        z: -6.5 + Math.random() * 18.0,
        speed: 62 + Math.random() * 88,
        len: 1.2 + Math.random() * 2.2,
        phase: Math.random() * 6.28,
      });
    }
  }

  setCockpitView(isCockpit) {
    this.deltaGroup.visible = !isCockpit;
    this.cockpitStrutGroup.visible = Boolean(isCockpit);
    this.machConeMesh.renderOrder = isCockpit ? 4 : 2;
    this.resetTrails();
  }

  resetTrails() {
    this.root.updateMatrixWorld(true);
    const w = this._wingtipLocal;
    this._tipLeft.set(-w.x, w.y, w.z).applyMatrix4(this.root.matrixWorld);
    this._tipRight.set(w.x, w.y, w.z).applyMatrix4(this.root.matrixWorld);
    this.leftVortex.reset(this._tipLeft);
    this.rightVortex.reset(this._tipRight);
    this.leftVortex.clear();
    this.rightVortex.clear();
  }

  update(dt, time, state, sunDir) {
    const {
      mach,
      afterburner,
      plasmaIntensity,
      pitchInput,
      rollInput,
      gLoad,
      humidity,
      isCockpit,
      speed,
    } = state;

    // 1. Subtle aerodynamic attitude trim + live articulated elevon deflection
    const kTrim = Math.min(1, dt * 8.5);
    this._currentTrimPitch = THREE.MathUtils.lerp(this._currentTrimPitch, pitchInput * 0.08, kTrim);
    this._currentTrimYaw = THREE.MathUtils.lerp(this._currentTrimYaw, -rollInput * 0.06, kTrim);
    this._currentTrimRoll = THREE.MathUtils.lerp(this._currentTrimRoll, rollInput * 0.10, kTrim);

    this.deltaGroup.rotation.set(
      this._currentTrimPitch,
      this._currentTrimYaw,
      this._currentTrimRoll
    );

    for (let i = 0; i < this.elevons.length; i++) {
      const el = this.elevons[i];
      el.pivot.rotation.x = THREE.MathUtils.clamp(-pitchInput * 0.34 + rollInput * el.side * 0.28, -0.45, 0.45);
    }

    // 2. Incandescent thermal glow on carbon-ceramic nose, belly & leading edges
    const machHeat = THREE.MathUtils.smoothstep(mach, 1.05, 1.95);
    const thermalLoad = THREE.MathUtils.clamp(
      plasmaIntensity * 1.05 + afterburner * 0.24 + machHeat * 0.28,
      0.0,
      1.15
    );
    const activeHeatMat = this.glbHeatshieldMat || this.heatshieldMat;
    if (activeHeatMat) {
      const flicker = 0.93 + 0.07 * Math.sin(time * 27.0);
      if (thermalLoad < 0.45) {
        const t = thermalLoad / 0.45;
        activeHeatMat.emissive.copy(this._heatColorCold).lerp(this._heatColorMid, t);
      } else {
        const t = Math.min(1.0, (thermalLoad - 0.45) / 0.60);
        activeHeatMat.emissive.copy(this._heatColorMid).lerp(this._heatColorHot, t);
      }
      activeHeatMat.emissiveIntensity = (0.04 + Math.pow(thermalLoad, 1.7) * 2.45) * flicker;
    }

    // Pulse nav strobes subtly
    for (let i = 0; i < this.navStrobes.length; i++) {
      const st = this.navStrobes[i];
      const blink = 0.65 + 0.35 * Math.pow(Math.max(0, Math.sin(time * 5.2 + st.phase * 6.28)), 4.0);
      st.mesh.scale.setScalar(0.85 + blink * 0.45);
    }

    // 3. Twin Incandescent Mach Shock-Diamond Afterburner Plumes & Flameholders
    const throttle = THREE.MathUtils.clamp((speed - 85) / 260, 0.42, 1.0);
    for (const mat of [this.exhaustOuterMat, this.exhaustInnerMat]) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uThrottle.value = throttle;
      mat.uniforms.uAfterburner.value = afterburner;
    }
    if (this.diamondMats) {
      for (let i = 0; i < this.diamondMats.length; i++) {
        this.diamondMats[i].uniforms.uTime.value = time;
        this.diamondMats[i].uniforms.uAfterburner.value = afterburner;
      }
    }

    const plumeScaleZ = 0.78 + throttle * 0.34 + afterburner * 0.62 + Math.sin(time * 58) * 0.035;
    const plumeScaleXY = 0.98 + afterburner * 0.16;
    for (let i = 0; i < this.plumes.length; i++) {
      this.plumes[i].scale.set(plumeScaleXY, plumeScaleXY, plumeScaleZ);
    }

    for (let i = 0; i < this.flameholderMats.length; i++) {
      const fm = this.flameholderMats[i];
      fm.color.setRGB(
        THREE.MathUtils.lerp(2.5, 2.9, afterburner),
        THREE.MathUtils.lerp(1.15, 2.35, afterburner),
        THREE.MathUtils.lerp(0.38, 3.35, afterburner)
      );
    }
    if (this.glbPlasmaCoreMat) {
      this.glbPlasmaCoreMat.emissive.setRGB(
        THREE.MathUtils.lerp(1.0, 0.72, afterburner),
        THREE.MathUtils.lerp(0.46, 0.88, afterburner),
        THREE.MathUtils.lerp(0.16, 1.0, afterburner)
      );
      this.glbPlasmaCoreMat.emissiveIntensity = 1.6 + afterburner * 2.8;
    }

    this.burnerLight.intensity = 4.2 + afterburner * 9.5;
    this.burnerLight.color.setRGB(
      THREE.MathUtils.lerp(1.0, 0.56, afterburner),
      THREE.MathUtils.lerp(0.62, 0.88, afterburner),
      THREE.MathUtils.lerp(0.32, 1.0, afterburner)
    );

    // Sunlit red-rock canyon bounce light onto dark ceramic belly
    const inCanyonMask = 1.0 - THREE.MathUtils.smoothstep(this.root.position.y, 160, 460);
    this.canyonBounceLight.intensity = inCanyonMask * 5.2 * (1.0 - plasmaIntensity);

    // 4. Swept Re-Entry Plasma Bow-Shock
    this.plasmaMat.uniforms.uTime.value = time;
    this.plasmaMat.uniforms.uIntensity.value = isCockpit ? plasmaIntensity * 0.36 : plasmaIntensity;
    this.plasmaMesh.visible = plasmaIntensity > 0.008;
    this.plasmaLight.intensity = plasmaIntensity * 18.0 + thermalLoad * 2.2;

    // 5. Prandtl-Glauert Mach-1 Vapor Condensation Cone (flashes crisply right at transonic Mach 1.0 sonic boom during active flight!)
    const transonicPeak =
      THREE.MathUtils.smoothstep(mach, 0.98, 1.002) *
      (1.0 - THREE.MathUtils.smoothstep(mach, 1.015, 1.035));
    const highGSupersonic = THREE.MathUtils.smoothstep(mach, 0.96, 1.05) * Math.max(0, gLoad - 3.35) * 0.42;
    const coneStrength = (state.isPlaying ? 1.0 : 0.0) * THREE.MathUtils.clamp(transonicPeak + highGSupersonic, 0, 1) * (1.0 - plasmaIntensity * 0.85);
    this.machConeMat.uniforms.uTime.value = time;
    this.machConeMat.uniforms.uStrength.value = coneStrength;
    if (sunDir) {
      this.machConeMat.uniforms.uSunDir.value.copy(sunDir);
      this.lexVaporMat.uniforms.uSunDir.value.copy(sunDir);
    }
    this.machConeMesh.visible = coneStrength > 0.015 && !isCockpit;
    const coneScale = 0.88 + coneStrength * 0.30;
    this.machConeMesh.scale.set(coneScale, coneScale, 0.84 + coneStrength * 0.42);

    const lexStrength = THREE.MathUtils.clamp(
      (Math.max(0, gLoad - 1.08) * 0.58 + humidity * 0.45 + coneStrength * 0.35) * inCanyonMask,
      0,
      1
    );
    this.lexVaporMat.uniforms.uTime.value = time;
    this.lexVaporMat.uniforms.uStrength.value = lexStrength;
    for (let i = 0; i < this.lexVaporMeshes.length; i++) {
      this.lexVaporMeshes[i].visible = lexStrength > 0.02 && !isCockpit;
    }

    // 6. Wingtip Condensation Vortex Ribbons (anchored cleanly at swept delta wingtips!)
    this.root.updateMatrixWorld(true);
    const wt = this._wingtipLocal;
    this._tipLeft.set(-wt.x, wt.y, wt.z).applyMatrix4(this.root.matrixWorld);
    this._tipRight.set(wt.x, wt.y, wt.z).applyMatrix4(this.root.matrixWorld);
    this._upVec.set(0, 1, 0).applyQuaternion(this.root.quaternion);

    const lowAirMask = 1.0 - THREE.MathUtils.smoothstep(this.root.position.y, 260, 520);
    const vortexOpacity =
      THREE.MathUtils.clamp(
        0.06 +
          Math.abs(rollInput) * 0.18 +
          Math.max(0, gLoad - 1.15) * 0.14 +
          humidity * 0.20 +
          coneStrength * 0.18,
        0.0,
        0.28
      ) * lowAirMask;

    this.leftVortex.update(this._tipLeft, this._upVec, vortexOpacity, time);
    this.rightVortex.update(this._tipRight, this._upVec, vortexOpacity, time);

    // 7. GPU-Instanced Orbital Re-Entry Ablation Plasma Sparks (strictly in plasma re-entry -> ZERO canyon hairline streaks!)
    const isPlasmaMode = plasmaIntensity > 0.10;
    const streakSpeedMul = isPlasmaMode ? 2.15 : 1.0;
    const activeOpacity = isPlasmaMode
      ? (isCockpit ? 0.22 : 0.26 + plasmaIntensity * 0.34)
      : 0.0;
    this.streakMat.opacity = activeOpacity;
    this.streakMesh.visible = activeOpacity > 0.015;

    for (let i = 0; i < this.streakCount; i++) {
      const s = this.streaks[i];
      s.z += s.speed * streakSpeedMul * dt;
      if (s.z > 14.5) {
        if (isPlasmaMode) {
          const ang = Math.random() * Math.PI * 2.0;
          const rad = 2.6 + Math.random() * 2.4;
          s.z = -7.2 + Math.random() * 5.0;
          s.x = Math.cos(ang) * rad;
          s.y = Math.sin(ang) * rad * 0.45 - 0.15;
        } else {
          s.z = -38 - Math.random() * 28;
          const angle = Math.random() * Math.PI * 2;
          const rad = 6.0 + Math.random() * 22.0;
          s.x = Math.cos(angle) * rad;
          s.y = Math.sin(angle) * rad * 0.65;
        }
      }

      const stretch = s.len * (isPlasmaMode ? 0.95 : 0.65 + mach * 0.85);
      this._dummyObj.position.set(s.x, s.y, s.z);
      this._dummyObj.scale.set(
        isPlasmaMode ? 0.72 : 0.52,
        isPlasmaMode ? 0.72 : 0.52,
        stretch
      );
      this._dummyObj.updateMatrix();
      this.streakMesh.setMatrixAt(i, this._dummyObj.matrix);

      if (isPlasmaMode) {
        const hot = Math.sin(s.phase + time * 11.0) * 0.5 + 0.5;
        const wakeFade = THREE.MathUtils.clamp(1.0 - (s.z + 6.5) / 20.0, 0.18, 1.0);
        this._tmpColor.setRGB(2.2 * wakeFade, (0.52 + hot * 0.78) * wakeFade, (0.08 + hot * 0.20) * wakeFade);
      } else {
        this._tmpColor.setRGB(1.20, 0.92, 0.58);
      }
      this.streakMesh.setColorAt(i, this._tmpColor);
    }
    this.streakMesh.instanceMatrix.needsUpdate = true;
    if (this.streakMesh.instanceColor) this.streakMesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.leftVortex.dispose();
    this.rightVortex.dispose();
    for (const d of this.disposables) d.dispose();
    for (const tex of this.loadedTextures) tex.dispose();
  }
}
