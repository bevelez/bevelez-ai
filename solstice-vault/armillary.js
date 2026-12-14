// SOLSTICE VAULT — Museum-Grade Classical Triumphal Archway, Carved Dentil Entablature,
// Blender 4.5 Cast-Bronze Celestial Armillary Sphere v4 (38K tris, 144-seg rings, lapis globe),
// Cast-Bronze Tripod Braziers w/ Volumetric GLSL Teardrop Flames, Molded Statue Plinth Collars,
// Coffered Nave Ceiling, Grounded Aisle Vault Corbels & Distant Coastal Aqueduct Horizon Silhouettes.
// All placements geometrically verified to preserve 100% unobstructed flight clearance across Circuit Gates 1..10.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued } from '../engine/afterlight/net-queue.js';
import { applyGISHProbeHook } from './temple.js';

// ============================================================================
// Procedural 1024px Engraved Astronomical Bronze & Compass-Rose PBR Textures
// ============================================================================
function createAstronomicalBandTextures() {
  const w = 1024;
  const h = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const ctx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d');

  // Deep patinated museum bronze base with subtle verdigris recessed frieze channel
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#b58d48');
  grad.addColorStop(0.14, '#6b4e27');
  grad.addColorStop(0.22, '#2d2316');
  grad.addColorStop(0.50, '#3e3221');
  grad.addColorStop(0.78, '#2d2316');
  grad.addColorStop(0.86, '#6b4e27');
  grad.addColorStop(1.0, '#b58d48');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Subtle horizontal brushed-metal anisotropic micro-streaks + verdigris patina wisps
  for (let i = 0; i < 320; i++) {
    const y = (i * 137.5) % h;
    const alpha = 0.035 + ((i * 29) % 10) * 0.007;
    ctx.fillStyle = i % 5 === 0
      ? `rgba(74, 122, 102, ${alpha * 1.15})`
      : i % 2 === 0
        ? `rgba(246, 212, 138, ${alpha})`
        : `rgba(18, 13, 8, ${alpha})`;
    ctx.fillRect(0, y, w, 1 + (i % 2));
  }

  // Raised inlaid-gold top & bottom border moldings
  ctx.fillStyle = '#e5be6c';
  ctx.fillRect(0, 14, w, 12);
  ctx.fillRect(0, h - 26, w, 12);
  ctx.fillStyle = '#1f170c';
  ctx.fillRect(0, 28, w, 5);
  ctx.fillRect(0, h - 33, w, 5);

  bctx.fillStyle = '#e8e8e8';
  bctx.fillRect(0, 12, w, 14);
  bctx.fillRect(0, h - 26, w, 14);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 28, w, 5);
  bctx.fillRect(0, h - 33, w, 5);

  // 72 crisp degree graduation ticks along top & bottom vernier tracks
  for (let i = 0; i < 72; i++) {
    const x = (i / 72) * w;
    const isMajor = i % 6 === 0;
    const isMid = i % 3 === 0;
    const tickH = isMajor ? 28 : isMid ? 18 : 11;
    const tickW = isMajor ? 3.2 : isMid ? 2.0 : 1.2;

    ctx.fillStyle = isMajor ? '#f6d88e' : '#c69e56';
    ctx.fillRect(x - tickW * 0.5, 36, tickW, tickH);
    ctx.fillRect(x - tickW * 0.5, h - 36 - tickH, tickW, tickH);

    bctx.fillStyle = isMajor ? '#ffffff' : '#bcbcbc';
    bctx.fillRect(x - tickW * 0.5, 36, tickW, tickH);
    bctx.fillRect(x - tickW * 0.5, h - 36 - tickH, tickW, tickH);
  }

  // 12 Classical Roman Numerals + Celestial Solstice Rosettes in center frieze
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 44px Georgia, serif';
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.font = '600 44px Georgia, serif';

  for (let i = 0; i < 12; i++) {
    const cx = ((i + 0.5) / 12) * w;
    ctx.fillStyle = '#19120a';
    ctx.fillText(romans[i], cx + 1.5, h * 0.5 + 2);
    ctx.fillStyle = '#eed084';
    ctx.fillText(romans[i], cx, h * 0.5);
    bctx.fillStyle = '#f0f0f0';
    bctx.fillText(romans[i], cx, h * 0.5);

    const sx = (i / 12) * w;
    const drawStar = (c2d, col, rOuter, rInner) => {
      c2d.save();
      c2d.translate(sx, h * 0.5);
      c2d.fillStyle = col;
      c2d.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const r = k % 2 === 0 ? rOuter : rInner;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (k === 0) c2d.moveTo(px, py);
        else c2d.lineTo(px, py);
      }
      c2d.closePath();
      c2d.fill();
      c2d.restore();
    };
    drawStar(ctx, '#e2b964', 14, 4.5);
    drawStar(bctx, '#ffffff', 14, 4.5);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createCompassRoseTextures() {
  const sz = 1024;
  const cx = sz * 0.5;
  const cy = sz * 0.5;

  const canvas = document.createElement('canvas');
  canvas.width = sz;
  canvas.height = sz;
  const ctx = canvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = sz;
  bumpCanvas.height = sz;
  const bctx = bumpCanvas.getContext('2d');

  // Honed dark travertine & patinated bronze observatory inlay base
  const radGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, sz * 0.5);
  radGrad.addColorStop(0.0, '#44392b');
  radGrad.addColorStop(0.45, '#332b22');
  radGrad.addColorStop(0.82, '#25201a');
  radGrad.addColorStop(1.0, '#1b1712');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, sz, sz);

  bctx.fillStyle = '#686868';
  bctx.fillRect(0, 0, sz, sz);

  // Subtle concentric marble veining
  for (let i = 0; i < 42; i++) {
    ctx.strokeStyle = `rgba(216, 196, 162, ${0.03 + (i % 5) * 0.01})`;
    ctx.lineWidth = 2 + (i % 4);
    ctx.beginPath();
    ctx.arc(cx, cy, 70 + i * 10.5, (i * 0.7) % 6.28, ((i * 0.7) + 2.6) % 6.28);
    ctx.stroke();
  }

  // Concentric inlaid-gold meridian rings
  const ringRadii = [476, 444, 396, 312, 210, 118];
  const ringWidths = [16, 6, 10, 6, 8, 10];
  for (let i = 0; i < ringRadii.length; i++) {
    ctx.strokeStyle = i % 2 === 0 ? '#e3b862' : '#b88b42';
    ctx.lineWidth = ringWidths[i];
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadii[i], 0, Math.PI * 2);
    ctx.stroke();

    bctx.strokeStyle = '#ececec';
    bctx.lineWidth = ringWidths[i];
    bctx.beginPath();
    bctx.arc(cx, cy, ringRadii[i], 0, Math.PI * 2);
    bctx.stroke();
  }

  // 72 engraved outer degree ticks
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r0 = isMajor ? 404 : 422;
    const r1 = 442;
    ctx.strokeStyle = isMajor ? '#f3d489' : '#c0984f';
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();

    bctx.strokeStyle = '#e0e0e0';
    bctx.lineWidth = isMajor ? 4 : 2;
    bctx.beginPath();
    bctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    bctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    bctx.stroke();
  }

  // 16-Point Gilded Astronomical Compass Star
  for (let pass = 0; pass < 2; pass++) {
    const pts = 8;
    const rotOff = pass === 0 ? 0 : Math.PI / 8;
    const tipR = pass === 0 ? 390 : 288;
    const midR = pass === 0 ? 78 : 58;

    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2 + rotOff;
      const aL = a - Math.PI / (pts * 1.45);
      const aR = a + Math.PI / (pts * 1.45);
      const tx = cx + Math.cos(a) * tipR;
      const ty = cy + Math.sin(a) * tipR;
      const lx = cx + Math.cos(aL) * midR;
      const ly = cy + Math.sin(aL) * midR;
      const rx = cx + Math.cos(aR) * midR;
      const ry = cy + Math.sin(aR) * midR;

      ctx.fillStyle = pass === 0 ? '#ebc676' : '#c2944a';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.lineTo(lx, ly);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pass === 0 ? '#8a642c' : '#694a1f';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.lineTo(rx, ry);
      ctx.closePath();
      ctx.fill();

      bctx.fillStyle = '#f2f2f2';
      bctx.beginPath();
      bctx.moveTo(cx, cy);
      bctx.lineTo(tx, ty);
      bctx.lineTo(lx, ly);
      bctx.closePath();
      bctx.fill();
      bctx.fillStyle = '#c4c4c4';
      bctx.beginPath();
      bctx.moveTo(cx, cy);
      bctx.lineTo(tx, ty);
      bctx.lineTo(rx, ry);
      bctx.closePath();
      bctx.fill();
    }
  }

  ctx.fillStyle = '#edd082';
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#251a0d';
  ctx.lineWidth = 6;
  ctx.stroke();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

// ============================================================================
// Procedural Classical Veined Travertine Ashlar Texture (for Gate Pylons & Plinths)
// ============================================================================
function createClassicalStoneBlockTextures() {
  const w = 512;
  const h = 512;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d');

  ctx.fillStyle = '#c8baa2';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, w, h);

  // Staggered monumental Roman ashlar courses (4 courses x 2 blocks per repeat)
  const rows = 4;
  const rowH = h / rows;
  const cols = 2;
  const colW = w / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const bx = col * colW + offset;
      const by = r * rowH;
      const seed = (r * 17 + col * 31 + 100) % 19;
      const delta = (seed / 19 - 0.5) * 20;
      const cr = Math.round(202 + delta);
      const cg = Math.round(189 + delta * 0.92);
      const cb = Math.round(166 + delta * 0.80);
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);

      bctx.fillStyle = `rgb(${132 + Math.round(delta * 0.6)},${132 + Math.round(delta * 0.6)},${132 + Math.round(delta * 0.6)})`;
      bctx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);

      // Subtle travertine mineral bedding streaks inside each block
      for (let s = 0; s < 14; s++) {
        const sy = by + 6 + ((s * 9.3 + seed * 3.1) % (rowH - 12));
        const a = 0.04 + (s % 4) * 0.015;
        ctx.fillStyle = s % 2 === 0 ? `rgba(244,234,214,${a})` : `rgba(82,70,54,${a})`;
        ctx.fillRect(bx + 3, sy, colW - 6, 1.5 + (s % 3));
      }

      // Recessed mortar bevel joint
      ctx.strokeStyle = 'rgba(56, 46, 35, 0.52)';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(bx + 1.5, by + 1.5, colW - 3, rowH - 3);

      bctx.strokeStyle = '#323232';
      bctx.lineWidth = 4;
      bctx.strokeRect(bx + 1.5, by + 1.5, colW - 3, rowH - 3);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

// ============================================================================
// Volumetric Animated Teardrop Brazier / Lantern Flame Shader (ZERO Facets!)
// ============================================================================
function createTeardropFlameGeometry(height = 0.34, radius = 0.095) {
  const pts = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = base, 1 = tapered flame tip
    // Classic smooth teardrop profile: plump rounded lower belly tapering cleanly to soft flame tip
    const r = radius * Math.sin(Math.pow(t, 0.58) * Math.PI) * Math.pow(1.0 - t * 0.65, 0.55);
    pts.push(new THREE.Vector2(Math.max(0.001, r), t * height));
  }
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

function createLanternFlameMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uClipReflection: sharedUniforms.uClipReflection,
      uIntensity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vH;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vSeed;

      void main() {
        vec4 originW = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSeed = fract(sin(dot(originW.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
        vH = clamp(position.y / 0.34, 0.0, 1.0);

        // Organic upward flame dance (base anchored, upper tip sways & breathes softly)
        float swayAmp = vH * vH;
        float t = uTime * 3.8 + vSeed;
        vec3 p = position;
        p.x += (sin(t * 1.3 + vH * 5.2) * 0.022 + sin(t * 2.7 - vH * 3.1) * 0.011) * swayAmp;
        p.z += (cos(t * 1.15 + vH * 4.8) * 0.022 + cos(t * 2.35 + vH * 2.9) * 0.011) * swayAmp;
        p.y *= 0.94 + 0.08 * sin(t * 2.1 + vSeed);

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uClipReflection;
      uniform float uIntensity;
      varying float vH;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vSeed;

      void main() {
        if (uClipReflection > 0.5 && vWorldPos.y < -0.02) discard;

        float ndv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
        float softEdge = pow(ndv, 1.55);

        // Animated vertical thermal turbulence
        float t = uTime * 4.6 + vSeed;
        float flicker = 0.88 + 0.12 * sin(t * 2.4 + vH * 6.0) * cos(t * 1.7 - vH * 4.0);

        // Blackbody thermal gradient: warm honey-gold core -> vivid amber -> deep burnt-orange flame tip
        vec3 coreCol = vec3(1.48, 1.08, 0.52);
        vec3 midCol  = vec3(1.36, 0.58, 0.12);
        vec3 tipCol  = vec3(0.82, 0.20, 0.03);

        float coreMask = smoothstep(0.50, 0.06, vH) * pow(ndv, 2.3);
        vec3 col = mix(midCol, tipCol, smoothstep(0.28, 0.90, vH));
        col = mix(col, coreCol, coreMask);

        float verticalEnv = smoothstep(0.0, 0.16, vH) * smoothstep(1.0, 0.20, vH);
        float alpha = clamp(softEdge * verticalEnv * 1.05, 0.0, 1.0);
        gl_FragColor = vec4(col * alpha * flicker * uIntensity, alpha);
      }
    `
  });
}

// Soft radial additive glow halo behind each brazier/lantern flame (zero hard edges!)
function createFlameHaloTexture() {
  const sz = 128;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(sz * 0.5, sz * 0.5, 2, sz * 0.5, sz * 0.5, sz * 0.5);
  g.addColorStop(0.0, 'rgba(255, 232, 168, 0.65)');
  g.addColorStop(0.28, 'rgba(255, 164, 62, 0.28)');
  g.addColorStop(0.62, 'rgba(218, 86, 18, 0.08)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, sz, sz);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Helper: beveled architectural ring band (for procedural fallback only)
function buildOrnateArmillaryRing(radius, width, thickness, matPrimary, matGold, tickCount = 36, segs = 96) {
  const ringGroup = new THREE.Group();
  const bandGeo = new THREE.CylinderGeometry(radius, radius, width, segs, 1, true);
  const bandOuter = new THREE.Mesh(bandGeo, matPrimary);
  bandOuter.castShadow = true;
  bandOuter.receiveShadow = true;
  ringGroup.add(bandOuter);

  const innerR = Math.max(0.1, radius - thickness);
  const bandInnerGeo = new THREE.CylinderGeometry(innerR, innerR, width, segs, 1, true);
  bandInnerGeo.scale(-1, 1, 1);
  ringGroup.add(new THREE.Mesh(bandInnerGeo, matPrimary));

  const edgeGeo = new THREE.TorusGeometry(radius - thickness * 0.5, thickness * 0.58, 12, segs);
  edgeGeo.rotateX(Math.PI * 0.5);
  const topEdge = new THREE.Mesh(edgeGeo, matGold);
  topEdge.position.y = width * 0.5;
  topEdge.castShadow = true;
  ringGroup.add(topEdge);
  const botEdge = new THREE.Mesh(edgeGeo, matGold);
  botEdge.position.y = -width * 0.5;
  botEdge.castShadow = true;
  ringGroup.add(botEdge);

  if (tickCount > 0) {
    const pipGeo = new THREE.BoxGeometry(thickness * 0.55, width * 0.34, 0.042);
    const pipInst = new THREE.InstancedMesh(pipGeo, matGold, tickCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const isCardinal = i % Math.max(1, Math.floor(tickCount / 4)) === 0;
      dummy.position.set(Math.cos(a) * (radius + thickness * 0.16), 0, Math.sin(a) * (radius + thickness * 0.16));
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(isCardinal ? 1.55 : 1.0, isCardinal ? 1.75 : 1.0, isCardinal ? 1.45 : 1.0);
      dummy.updateMatrix();
      pipInst.setMatrixAt(i, dummy.matrix);
    }
    pipInst.instanceMatrix.needsUpdate = true;
    ringGroup.add(pipInst);
  }
  return ringGroup;
}

// ============================================================================
// Main Observatory & Classical Architecture Builder
// ============================================================================
export function createCelestialObservatory(scene, temple, options = {}) {
  const { sharedUniforms, giUniforms, colliders } = temple;
  const root = new THREE.Group();
  root.name = 'SolsticeCelestialObservatory';

  const bandTex = createAstronomicalBandTextures();
  const compassTex = createCompassRoseTextures();
  const stoneBlockTex = createClassicalStoneBlockTextures();
  const flameHaloTex = createFlameHaloTexture();
  const disposables = [
    bandTex.map, bandTex.bumpMap,
    compassTex.map, compassTex.bumpMap,
    stoneBlockTex.map, stoneBlockTex.bumpMap,
    flameHaloTex
  ];

  // --- Museum-Grade Classical Stone, Cast Bronze, Inlaid Gold & Honed Marble Materials ---
  const darkCastBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x3f301e,
    roughness: 0.36,
    metalness: 0.90,
    envMapIntensity: 1.55
  });
  const darkAntiqueBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x7a5c33,
    roughness: 0.30,
    metalness: 0.92,
    envMapIntensity: 1.65
  });
  const polishedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xeac36c,
    roughness: 0.21,
    metalness: 0.95,
    envMapIntensity: 1.80
  });
  const engravedZodiacMat = new THREE.MeshStandardMaterial({
    color: 0xf7e6c0,
    map: bandTex.map,
    bumpMap: bandTex.bumpMap,
    bumpScale: 0.05,
    roughness: 0.28,
    metalness: 0.88,
    envMapIntensity: 1.65,
    side: THREE.DoubleSide
  });
  const compassInlayMat = new THREE.MeshStandardMaterial({
    color: 0xf0e2c6,
    map: compassTex.map,
    bumpMap: compassTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.36,
    metalness: 0.62,
    envMapIntensity: 1.45
  });
  const daisTravertineMat = new THREE.MeshStandardMaterial({
    color: 0xdfd3be,
    map: stoneBlockTex.map,
    bumpMap: stoneBlockTex.bumpMap,
    bumpScale: 0.045,
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.95
  });
  const classicalStoneMat = new THREE.MeshStandardMaterial({
    color: 0xcabaa2,
    map: stoneBlockTex.map,
    bumpMap: stoneBlockTex.bumpMap,
    bumpScale: 0.055,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.88
  });
  const classicalTrimStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd0c1aa,
    map: stoneBlockTex.map,
    bumpMap: stoneBlockTex.bumpMap,
    bumpScale: 0.036,
    roughness: 0.74,
    metalness: 0.0,
    envMapIntensity: 0.90
  });
  const cofferShadowMat = new THREE.MeshStandardMaterial({
    color: 0x8d7e69,
    map: stoneBlockTex.map,
    bumpMap: stoneBlockTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.56
  });
  const ceilingCofferMat = new THREE.MeshStandardMaterial({
    color: 0x998973,
    map: stoneBlockTex.map,
    bumpMap: stoneBlockTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.52
  });
  const veinedMarblePlinthMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd2,
    roughness: 0.40,
    metalness: 0.02,
    envMapIntensity: 1.05
  });
  const distantAqueductMat = new THREE.MeshStandardMaterial({
    color: 0xc2b298,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.65
  });
  const emberBedMat = new THREE.MeshStandardMaterial({
    color: 0x2a1408,
    emissive: new THREE.Color(0xff5a12),
    emissiveIntensity: 2.1,
    roughness: 0.92,
    metalness: 0.0
  });
  const sunCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xffdf94,
    emissive: new THREE.Color(0xffb448),
    emissiveIntensity: 2.35,
    roughness: 0.08,
    metalness: 0.12,
    envMapIntensity: 1.8
  });

  const flameMat = createLanternFlameMaterial(sharedUniforms);
  const flameHaloMat = new THREE.SpriteMaterial({
    map: flameHaloTex,
    color: 0xffb85c,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  disposables.push(
    darkCastBronzeMat, classicalStoneMat, classicalTrimStoneMat,
    cofferShadowMat, ceilingCofferMat, veinedMarblePlinthMat, distantAqueductMat,
    emberBedMat, flameMat, flameHaloMat
  );

  // Wire C++ 3D L1 SH Volumetric Probes + Reflection Clipping + Waterline Dampness + Caustics
  const probeCommon = {
    clipReflection: true,
    clipUniform: sharedUniforms.uClipReflection,
    giScale: 1.42,
    waterCaustics: true,
    sharedUniforms
  };
  applyGISHProbeHook(darkCastBronzeMat, giUniforms, { ...probeCommon, giScale: 1.38, waterlineDamp: true });
  applyGISHProbeHook(darkAntiqueBronzeMat, giUniforms, probeCommon);
  applyGISHProbeHook(polishedGoldMat, giUniforms, { ...probeCommon, giScale: 1.56 });
  applyGISHProbeHook(engravedZodiacMat, giUniforms, { ...probeCommon, giScale: 1.50 });
  applyGISHProbeHook(compassInlayMat, giUniforms, { ...probeCommon, giScale: 1.38, waterlineDamp: true });
  applyGISHProbeHook(daisTravertineMat, giUniforms, { ...probeCommon, giScale: 1.24, waterlineDamp: true });
  applyGISHProbeHook(classicalStoneMat, giUniforms, { ...probeCommon, giScale: 1.20, waterlineDamp: true });
  applyGISHProbeHook(classicalTrimStoneMat, giUniforms, { ...probeCommon, giScale: 1.18, waterlineDamp: true });
  applyGISHProbeHook(cofferShadowMat, giUniforms, { ...probeCommon, giScale: 1.02, waterCaustics: false });
  applyGISHProbeHook(ceilingCofferMat, giUniforms, { ...probeCommon, giScale: 0.82, waterCaustics: false });
  applyGISHProbeHook(veinedMarblePlinthMat, giUniforms, { ...probeCommon, giScale: 1.28, waterlineDamp: true });
  applyGISHProbeHook(distantAqueductMat, giUniforms, { clipReflection: true, clipUniform: sharedUniforms.uClipReflection, giScale: 1.0, waterCaustics: false });

  // Bind 2K PBR relief & travertine maps asynchronously if temple already loaded them
  if (temple.pbrSets) {
    temple.pbrSets.bronze?.ready.then(() => {
      if (temple.pbrSets.bronze.normalMap) {
        const n = temple.pbrSets.bronze.normalMap.clone();
        n.flipY = true;
        n.repeat.set(3, 3);
        n.needsUpdate = true;
        darkAntiqueBronzeMat.normalMap = n;
        darkAntiqueBronzeMat.normalScale.set(0.45, 0.45);
        darkAntiqueBronzeMat.needsUpdate = true;
        darkCastBronzeMat.normalMap = n;
        darkCastBronzeMat.normalScale.set(0.55, 0.55);
        darkCastBronzeMat.needsUpdate = true;
        disposables.push(n);
      }
    });
    temple.pbrSets.travertine?.ready.then(() => {
      if (temple.pbrSets.travertine.normalMap) {
        const n = temple.pbrSets.travertine.normalMap.clone();
        n.flipY = true;
        n.repeat.set(2.0, 2.0);
        n.needsUpdate = true;
        daisTravertineMat.normalMap = n;
        daisTravertineMat.normalScale.set(0.48, 0.48);
        daisTravertineMat.needsUpdate = true;
        classicalStoneMat.normalMap = n;
        classicalStoneMat.normalScale.set(0.54, 0.54);
        classicalStoneMat.needsUpdate = true;
        classicalTrimStoneMat.normalMap = n;
        classicalTrimStoneMat.normalScale.set(0.42, 0.42);
        classicalTrimStoneMat.needsUpdate = true;
        veinedMarblePlinthMat.normalMap = n;
        veinedMarblePlinthMat.normalScale.set(0.32, 0.32);
        veinedMarblePlinthMat.needsUpdate = true;
        disposables.push(n);
      }
      if (temple.pbrSets.travertine.map) {
        const m = temple.pbrSets.travertine.map.clone();
        m.flipY = true;
        m.repeat.set(2.0, 2.0);
        m.needsUpdate = true;
        veinedMarblePlinthMat.map = m;
        veinedMarblePlinthMat.needsUpdate = true;
        classicalTrimStoneMat.map = m;
        classicalTrimStoneMat.needsUpdate = true;
        disposables.push(m);
      }
    });
  }

  // Shared sculpted teardrop flame geometry (zero hard polygon facets!)
  const bollardFlameGeo = createTeardropFlameGeometry(0.24, 0.060);
  const brazierFlameGeo = createTeardropFlameGeometry(0.42, 0.115);
  disposables.push(bollardFlameGeo, brazierFlameGeo);

  // ==========================================================================
  // HERO #1: MONUMENTAL CAST-BRONZE CELESTIAL ARMILLARY SPHERE v4 AT (0, 0, -16)
  // ==========================================================================
  const HERO_Z = -16.0;
  const SPHERE_Y = 4.85;
  const heroGroup = new THREE.Group();
  heroGroup.position.set(0, 0, HERO_Z);
  root.add(heroGroup);

  // --- 1A. Stepped Travertine & Inlaid-Brass Meridian Island Dais ---
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.85, 1.48, 56), daisTravertineMat);
  tier1.position.y = -0.66;
  tier1.receiveShadow = true;
  tier1.castShadow = true;
  heroGroup.add(tier1);

  const waterCollar = new THREE.Mesh(new THREE.TorusGeometry(3.56, 0.062, 12, 80), darkAntiqueBronzeMat);
  waterCollar.rotation.x = Math.PI * 0.5;
  waterCollar.position.y = 0.08;
  heroGroup.add(waterCollar);

  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(2.82, 3.00, 0.36, 56), daisTravertineMat);
  tier2.position.y = 0.26;
  tier2.receiveShadow = true;
  tier2.castShadow = true;
  heroGroup.add(tier2);

  const compassPlate = new THREE.Mesh(new THREE.CylinderGeometry(2.74, 2.74, 0.035, 64), compassInlayMat);
  compassPlate.position.y = 0.455;
  compassPlate.receiveShadow = true;
  heroGroup.add(compassPlate);

  const daisRimGold = new THREE.Mesh(new THREE.TorusGeometry(2.78, 0.052, 12, 80), polishedGoldMat);
  daisRimGold.rotation.x = Math.PI * 0.5;
  daisRimGold.position.y = 0.46;
  heroGroup.add(daisRimGold);

  // 4 Sculpted Cast-Bronze Lantern Bollards with Open Cage & Volumetric GLSL Teardrop Flames!
  // (Replaces 8-tri faceted octahedrons cleanly!)
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + Math.PI * 0.25;
    const bx = Math.cos(a) * 2.52;
    const bz = Math.sin(a) * 2.52;
    const bollard = new THREE.Group();
    bollard.position.set(bx, 0.45, bz);
    bollard.rotation.y = -a;

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.29, 0.28, 12), classicalTrimStoneMat);
    plinth.position.y = 0.14;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    bollard.add(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.145, 0.58, 16), darkCastBronzeMat);
    shaft.position.y = 0.57;
    shaft.castShadow = true;
    bollard.add(shaft);

    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.10, 0.09, 20), darkAntiqueBronzeMat);
    dish.position.y = 0.89;
    bollard.add(dish);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 10, 28), polishedGoldMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = 0.935;
    bollard.add(collar);

    // 4 Delicate wrought-bronze lantern cage ribs + upper crown ring framing the teardrop flame
    for (let r = 0; r < 4; r++) {
      const ra = (r / 4) * Math.PI * 2 + Math.PI * 0.25;
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.34, 8), darkCastBronzeMat);
      rib.position.set(Math.cos(ra) * 0.135, 1.10, Math.sin(ra) * 0.135);
      bollard.add(rib);
    }
    const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.016, 8, 24), darkAntiqueBronzeMat);
    topRing.rotation.x = Math.PI * 0.5;
    topRing.position.y = 1.26;
    bollard.add(topRing);

    const capDome = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.13, 16), darkCastBronzeMat);
    capDome.position.y = 1.33;
    bollard.add(capDome);

    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), emberBedMat);
    ember.scale.set(1.0, 0.42, 1.0);
    ember.position.y = 0.94;
    bollard.add(ember);

    const flame = new THREE.Mesh(bollardFlameGeo, flameMat);
    flame.position.y = 0.945;
    flame.userData.skipWireframe = true;
    bollard.add(flame);

    const halo = new THREE.Sprite(flameHaloMat);
    halo.position.y = 1.07;
    halo.scale.set(0.44, 0.52, 1.0);
    halo.userData.skipWireframe = true;
    bollard.add(halo);

    heroGroup.add(bollard);
  }

  // --- 1B. Procedural Multi-Ring Armillary Fallback (hidden immediately when Blender 4.5 v4 GLB mounts) ---
  const proceduralHeroGroup = new THREE.Group();
  heroGroup.add(proceduralHeroGroup);

  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.56, 0.34, 24), daisTravertineMat);
  pedBase.position.y = 0.63;
  proceduralHeroGroup.add(pedBase);
  const pedDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.18, 1.12, 16), daisTravertineMat);
  pedDrum.position.y = 1.38;
  proceduralHeroGroup.add(pedDrum);
  const pedCrown = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 0.96, 0.32, 24), darkAntiqueBronzeMat);
  pedCrown.position.y = 2.08;
  proceduralHeroGroup.add(pedCrown);

  const spherePivot = new THREE.Group();
  spherePivot.position.set(0, SPHERE_Y, 0);
  proceduralHeroGroup.add(spherePivot);
  const horizonRing = buildOrnateArmillaryRing(2.68, 0.24, 0.14, engravedZodiacMat, polishedGoldMat, 48, 72);
  spherePivot.add(horizonRing);
  const obliquityGroup = new THREE.Group();
  obliquityGroup.rotation.z = THREE.MathUtils.degToRad(23.44);
  spherePivot.add(obliquityGroup);
  const zodiacCage = new THREE.Group();
  obliquityGroup.add(zodiacCage);
  zodiacCage.add(buildOrnateArmillaryRing(2.14, 0.38, 0.085, engravedZodiacMat, polishedGoldMat, 36, 72));
  const innerGimbalA = new THREE.Group();
  obliquityGroup.add(innerGimbalA);
  innerGimbalA.add(buildOrnateArmillaryRing(1.56, 0.15, 0.065, darkAntiqueBronzeMat, polishedGoldMat, 24, 64));
  const sunCrystal = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), sunCrystalMat);
  spherePivot.add(sunCrystal);

  // Warm local point light from the Sun-Core casting living specular gleams on cast bronze & mirror water
  const coreLight = new THREE.PointLight(0xffcf78, 5.8, 26, 1.6);
  coreLight.position.set(0, SPHERE_Y, HERO_Z);
  root.add(coreLight);

  if (colliders && colliders.cylinders) {
    colliders.cylinders.push({
      x: 0.0,
      z: HERO_Z,
      r: 2.62,
      yMin: -1.4,
      yMax: 7.55
    });
  }

  // ==========================================================================
  // HERO #2: MONUMENTAL CLASSICAL TRIUMPHAL ARCHWAY GATEWAY AT (0, 0, 0)
  // Fluted Classical Stone Pylons + Carved Entablature + 26 Dentils + Coffered Soffit +
  // True Semicircular Bronze Solstice Arch (ZERO leaning trapezoids, ZERO "sickle horns"!)
  // (Inner flight bore |X| <= 3.78m & crown <= 11.9m — Gate 2 [0,3,0] & Gate 9 [0,14.2,-4] 100% open!)
  // ==========================================================================
  const gatewayGroup = new THREE.Group();
  gatewayGroup.name = 'ClassicalTriumphalGateway';
  root.add(gatewayGroup);

  const PYLON_X = 5.38;
  const ARCH_SPRING_Y = 5.42;
  const ARCH_R = 3.86;

  // --- 2A. Twin Vertical Fluted Classical Gate Pylons (x = ±5.38, z = 0, y = 0.50..9.55) ---
  for (const sx of [-1, 1]) {
    const px = sx * PYLON_X;
    const pylon = new THREE.Group();
    pylon.position.set(px, 0, 0);
    gatewayGroup.add(pylon);

    // 1. Stepped Molded Attic Base Plinth (seated cleanly atop geometry.js water-breaking terrace at y = 0.50!)
    const baseLower = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.34, 5.06), classicalTrimStoneMat);
    baseLower.position.y = 0.67;
    baseLower.castShadow = true;
    baseLower.receiveShadow = true;
    pylon.add(baseLower);

    const baseUpper = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.24, 4.74), classicalTrimStoneMat);
    baseUpper.position.y = 0.96;
    baseUpper.castShadow = true;
    baseUpper.receiveShadow = true;
    pylon.add(baseUpper);

    const baseBronzeTrim = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.08, 4.66), darkAntiqueBronzeMat);
    baseBronzeTrim.position.y = 1.11;
    pylon.add(baseBronzeTrim);

    // 2. Monumental Ashlar Pylon Core (inner face at |x| = 5.38 - 1.48 = 3.90m -> 7.80m wide open flight bore!)
    const coreH = 7.72; // y = 1.15 .. 8.87
    const core = new THREE.Mesh(new THREE.BoxGeometry(2.96, coreH, 4.24), classicalStoneMat);
    core.position.y = 1.15 + coreH * 0.5;
    core.castShadow = true;
    core.receiveShadow = true;
    pylon.add(core);

    // 3. 4 Engaged Fluted Classical Pilasters (2 on South +Z face, 2 on North -Z face)
    for (const sz of [-1, 1]) {
      for (const localX of [-1.06, 1.06]) {
        const pilGroup = new THREE.Group();
        pilGroup.position.set(localX, 0, sz * 2.18);
        pylon.add(pilGroup);

        // Pilaster shaft
        const pilShaft = new THREE.Mesh(new THREE.BoxGeometry(0.68, 7.36, 0.24), classicalTrimStoneMat);
        pilShaft.position.y = 1.15 + 7.36 * 0.5;
        pilShaft.castShadow = true;
        pilShaft.receiveShadow = true;
        pilGroup.add(pilShaft);

        // 5 vertical sculpted stone flute ridges creating authentic light-and-shadow fluting
        for (let f = -2; f <= 2; f++) {
          const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 7.12, 0.065), classicalTrimStoneMat);
          ridge.position.set(f * 0.135, 1.15 + 7.36 * 0.5, sz * 0.13);
          pilGroup.add(ridge);
        }

        // Pilaster Attic base molding
        const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.26, 0.36), classicalTrimStoneMat);
        pBase.position.y = 1.24;
        pilGroup.add(pBase);

        // Bronze astragal necking ring beneath capital
        const pNeck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.32), darkAntiqueBronzeMat);
        pNeck.position.y = 8.48;
        pilGroup.add(pNeck);

        // Stepped Flared Classical Capital (y = 8.52..9.52)
        const pCap1 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 0.38), classicalTrimStoneMat);
        pCap1.position.y = 8.70;
        pCap1.castShadow = true;
        pilGroup.add(pCap1);

        const pCap2 = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.28, 0.46), classicalTrimStoneMat);
        pCap2.position.y = 9.02;
        pCap2.castShadow = true;
        pilGroup.add(pCap2);
      }

      // Recessed Dark-Shadowed Classical Niche Panel between the 2 front/back pilasters
      const nicheRecess = new THREE.Mesh(new THREE.BoxGeometry(1.32, 4.95, 0.10), cofferShadowMat);
      nicheRecess.position.set(0, 4.95, sz * 2.13);
      pylon.add(nicheRecess);

      const nicheFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.20, 0.22), classicalTrimStoneMat);
      nicheFrameTop.position.set(0, 7.52, sz * 2.18);
      pylon.add(nicheFrameTop);

      const nicheFrameBot = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.20, 0.22), classicalTrimStoneMat);
      nicheFrameBot.position.set(0, 2.38, sz * 2.18);
      pylon.add(nicheFrameBot);

      // Engraved Cast-Bronze Astronomical Relief Medallion inside each pylon niche
      const medDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.06, 40), compassInlayMat);
      medDisc.rotation.x = Math.PI * 0.5;
      medDisc.position.set(0, 5.18, sz * 2.20);
      pylon.add(medDisc);

      const medBezel = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 10, 40), darkAntiqueBronzeMat);
      medBezel.position.set(0, 5.18, sz * 2.22);
      pylon.add(medBezel);
    }

    // 4. Stepped Monumental Pylon Capital Block (y = 8.87..9.55)
    const capMid = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.34, 4.72), classicalTrimStoneMat);
    capMid.position.y = 9.04;
    capMid.castShadow = true;
    capMid.receiveShadow = true;
    pylon.add(capMid);

    const capTop = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.34, 5.04), classicalTrimStoneMat);
    capTop.position.y = 9.38;
    capTop.castShadow = true;
    capTop.receiveShadow = true;
    pylon.add(capTop);

    // 5. Inner Archway Jamb Bronze Pilaster & Sculpted Stone-and-Bronze Impost Springer (y = 0.50..5.42)
    // Grounds the semicircular bronze triumphal arch cleanly — ZERO "sickle horns" dipping into water!
    const innerX = -sx * 1.50; // world x = ±3.88
    const jambReveal = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.92, 0.96), darkCastBronzeMat);
    jambReveal.position.set(innerX, 0.50 + 4.92 * 0.5, 0);
    jambReveal.castShadow = true;
    pylon.add(jambReveal);

    const jambGoldBead = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.86, 0.22), polishedGoldMat);
    jambGoldBead.position.set(innerX - sx * 0.11, 0.50 + 4.86 * 0.5, 0);
    pylon.add(jambGoldBead);

    const jambBaseShoe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 1.24), darkCastBronzeMat);
    jambBaseShoe.position.set(innerX, 0.67, 0);
    pylon.add(jambBaseShoe);

    const impostStone = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 1.48), classicalTrimStoneMat);
    impostStone.position.set(innerX, ARCH_SPRING_Y - 0.14, 0);
    impostStone.castShadow = true;
    pylon.add(impostStone);

    const impostGold = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.10, 1.56), polishedGoldMat);
    impostGold.position.set(innerX, ARCH_SPRING_Y + 0.06, 0);
    pylon.add(impostGold);

    // Outer flanking bronze scroll trim strip on outer pylon face
    const outerBand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 7.40, 0.32), darkAntiqueBronzeMat);
    outerBand.position.set(sx * 1.50, 4.95, 0);
    pylon.add(outerBand);
  }

  // --- 2B. Carved Classical Entablature, Zodiac Bronze Frieze, 26 Dentils & Overhanging Cornice (y = 9.55..11.88) ---
  // 1. Stepped 2-Fascia Architrave
  const architraveLow = new THREE.Mesh(new THREE.BoxGeometry(14.15, 0.34, 4.52), classicalTrimStoneMat);
  architraveLow.position.set(0, 9.72, 0);
  architraveLow.castShadow = true;
  architraveLow.receiveShadow = true;
  gatewayGroup.add(architraveLow);

  const architraveHigh = new THREE.Mesh(new THREE.BoxGeometry(14.42, 0.30, 4.74), classicalTrimStoneMat);
  architraveHigh.position.set(0, 10.04, 0);
  architraveHigh.castShadow = true;
  architraveHigh.receiveShadow = true;
  gatewayGroup.add(architraveHigh);

  // Recessed Coffered Archway Underside Soffit (5 deep dark coffers overhead spanning the 7.7m archway bore!)
  for (let c = -2; c <= 2; c++) {
    const cx = c * 1.44;
    const soffitPanel = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 3.10), cofferShadowMat);
    soffitPanel.position.set(cx, 9.53, 0);
    gatewayGroup.add(soffitPanel);

    const soffitTrim = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 3.16), darkAntiqueBronzeMat);
    soffitTrim.position.set(cx, 9.545, 0);
    gatewayGroup.add(soffitTrim);
  }

  // 2. Engraved Astronomical Zodiac Bronze Frieze Band (y = 10.19..10.71)
  const friezeGeo = new THREE.BoxGeometry(14.10, 0.52, 4.58);
  const friezeMesh = new THREE.Mesh(friezeGeo, engravedZodiacMat);
  friezeMesh.position.set(0, 10.45, 0);
  friezeMesh.castShadow = true;
  gatewayGroup.add(friezeMesh);

  const friezeBeadBot = new THREE.Mesh(new THREE.BoxGeometry(14.28, 0.07, 4.70), polishedGoldMat);
  friezeBeadBot.position.set(0, 10.20, 0);
  gatewayGroup.add(friezeBeadBot);

  const friezeBeadTop = new THREE.Mesh(new THREE.BoxGeometry(14.34, 0.08, 4.76), polishedGoldMat);
  friezeBeadTop.position.set(0, 10.72, 0);
  gatewayGroup.add(friezeBeadTop);

  // 3. 26 Individually Sculpted Classical Stone Dentil Blocks on South & North Faces + Side Returns!
  const dentilGeo = new THREE.BoxGeometry(0.28, 0.24, 0.26);
  const dentilMatrices = [];
  const _dm = new THREE.Object3D();
  for (const sz of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const dx = -6.75 + (i / 25) * 13.50;
      _dm.position.set(dx, 10.88, sz * 2.40);
      _dm.rotation.set(0, 0, 0);
      _dm.scale.set(1, 1, 1);
      _dm.updateMatrix();
      dentilMatrices.push(_dm.matrix.clone());
    }
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const dz = -2.05 + (i / 8) * 4.10;
      _dm.position.set(sx * 7.18, 10.88, dz);
      _dm.rotation.set(0, Math.PI * 0.5, 0);
      _dm.scale.set(1, 1, 1);
      _dm.updateMatrix();
      dentilMatrices.push(_dm.matrix.clone());
    }
  }
  const dentilInst = new THREE.InstancedMesh(dentilGeo, classicalTrimStoneMat, dentilMatrices.length);
  for (let i = 0; i < dentilMatrices.length; i++) dentilInst.setMatrixAt(i, dentilMatrices[i]);
  dentilInst.instanceMatrix.needsUpdate = true;
  dentilInst.castShadow = true;
  dentilInst.receiveShadow = true;
  gatewayGroup.add(dentilInst);

  // 4. Bold Projecting Overhanging Classical Corona Cornice + Stepped Parapet Attic (y = 11.00..11.86)
  const corniceSoffit = new THREE.Mesh(new THREE.BoxGeometry(14.76, 0.16, 4.98), classicalStoneMat);
  corniceSoffit.position.set(0, 11.06, 0);
  corniceSoffit.castShadow = true;
  gatewayGroup.add(corniceSoffit);

  const corniceCorona = new THREE.Mesh(new THREE.BoxGeometry(15.26, 0.36, 5.38), classicalTrimStoneMat);
  corniceCorona.position.set(0, 11.32, 0);
  corniceCorona.castShadow = true;
  corniceCorona.receiveShadow = true;
  gatewayGroup.add(corniceCorona);

  const parapetAttic = new THREE.Mesh(new THREE.BoxGeometry(14.20, 0.36, 4.62), classicalStoneMat);
  parapetAttic.position.set(0, 11.68, 0);
  parapetAttic.castShadow = true;
  parapetAttic.receiveShadow = true;
  gatewayGroup.add(parapetAttic);

  // --- 2C. True Semicircular Monumental Cast-Bronze Solstice Archway (0..Math.PI, ZERO water-piercing horns!) ---
  const archGroup = new THREE.Group();
  archGroup.position.set(0, ARCH_SPRING_Y, 0);
  gatewayGroup.add(archGroup);

  const archMainTorus = new THREE.Mesh(new THREE.TorusGeometry(ARCH_R, 0.155, 16, 96, Math.PI), darkAntiqueBronzeMat);
  archMainTorus.castShadow = true;
  archGroup.add(archMainTorus);

  const archOuterMolding = new THREE.Mesh(new THREE.TorusGeometry(ARCH_R + 0.20, 0.068, 12, 96, Math.PI), darkCastBronzeMat);
  archGroup.add(archOuterMolding);

  const archInnerGold = new THREE.Mesh(new THREE.TorusGeometry(ARCH_R - 0.19, 0.056, 12, 96, Math.PI), polishedGoldMat);
  archGroup.add(archInnerGold);

  // Carved bronze & gold astronomical keystone crest locking arch crown directly into entablature soffit
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.62), darkCastBronzeMat);
  keystone.position.set(0, ARCH_R + 0.08, 0);
  keystone.castShadow = true;
  archGroup.add(keystone);

  const keystoneGold = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.68), polishedGoldMat);
  keystoneGold.position.set(0, ARCH_R + 0.08, 0);
  archGroup.add(keystoneGold);

  // 25 gilded radial solstice degree pointers strictly along the upper semicircle arch (6°..174°)
  const archTickGeo = new THREE.BoxGeometry(0.05, 0.24, 0.11);
  const archTicks = new THREE.InstancedMesh(archTickGeo, polishedGoldMat, 25);
  const _d = new THREE.Object3D();
  for (let i = 0; i < 25; i++) {
    const a = THREE.MathUtils.degToRad(6 + (i / 24) * 168);
    const isMajor = i % 3 === 0;
    const rad = ARCH_R + 0.30 + (isMajor ? 0.06 : 0.0);
    _d.position.set(Math.cos(a) * rad, Math.sin(a) * rad, 0);
    _d.rotation.set(0, 0, a - Math.PI * 0.5);
    _d.scale.set(isMajor ? 1.35 : 0.85, isMajor ? 1.45 : 0.9, 1.0);
    _d.updateMatrix();
    archTicks.setMatrixAt(i, _d.matrix);
  }
  archTicks.instanceMatrix.needsUpdate = true;
  archGroup.add(archTicks);

  // Gently oscillating upper vernier astronomical meridian arc (stays strictly in upper arch quadrant!)
  const archVernier = new THREE.Group();
  archGroup.add(archVernier);
  for (const offsetA of [THREE.MathUtils.degToRad(34), THREE.MathUtils.degToRad(108)]) {
    const arcMesh = new THREE.Mesh(new THREE.TorusGeometry(ARCH_R - 0.34, 0.038, 10, 36, THREE.MathUtils.degToRad(38)), polishedGoldMat);
    arcMesh.rotation.z = offsetA;
    archVernier.add(arcMesh);
    const midA = offsetA + THREE.MathUtils.degToRad(19);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), polishedGoldMat);
    orb.position.set(Math.cos(midA) * (ARCH_R - 0.34), Math.sin(midA) * (ARCH_R - 0.34), 0);
    archVernier.add(orb);
  }

  // --- Gilded Compass-Rose Meridian Medallion inlaid beneath Central Rotunda Water Floor (Z = 0) ---
  const rotundaMedallion = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.04, 64), compassInlayMat);
  rotundaMedallion.position.set(0, -0.09, 0);
  rotundaMedallion.receiveShadow = true;
  root.add(rotundaMedallion);

  // ==========================================================================
  // HERO #2D: 4 CLASSICAL CAST-BRONZE TRIPOD BRAZIERS W/ VOLUMETRIC TEARDROP FLAMES
  // Seated cleanly on the 4 Gate Terrace Corners (replaces plain mini-astrolabes!)
  // ==========================================================================
  const brazierLights = [];
  // Lathe profile for gadrooned Roman cast-bronze fire basin
  const basinPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.16, 0.03),
    new THREE.Vector2(0.32, 0.14),
    new THREE.Vector2(0.42, 0.28),
    new THREE.Vector2(0.46, 0.33),
    new THREE.Vector2(0.39, 0.34),
    new THREE.Vector2(0.31, 0.24),
    new THREE.Vector2(0.12, 0.16),
    new THREE.Vector2(0.01, 0.15)
  ];
  const brazierBasinGeo = new THREE.LatheGeometry(basinPts, 32);
  disposables.push(brazierBasinGeo);

  for (const sx of [-1, 1]) {
    const terraceBand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 5.45), darkAntiqueBronzeMat);
    terraceBand.position.set(sx * 3.65, 0.51, 0);
    root.add(terraceBand);

    for (const sz of [-1, 1]) {
      const brazier = new THREE.Group();
      brazier.position.set(sx * 4.42, 0.50, sz * 2.54);

      // Stepped octagonal travertine base pad
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.50, 0.16, 8), classicalTrimStoneMat);
      pad.position.y = 0.08;
      pad.castShadow = true;
      pad.receiveShadow = true;
      brazier.add(pad);

      // Cast-bronze tripod base ring
      const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.034, 10, 28), darkCastBronzeMat);
      baseRing.rotation.x = Math.PI * 0.5;
      baseRing.position.y = 0.19;
      brazier.add(baseRing);

      // 3 Sculpted Curved Cast-Bronze Tripod Legs rising cleanly into the fire bowl
      for (let k = 0; k < 3; k++) {
        const la = (k / 3) * Math.PI * 2 + (sx > 0 ? 0.35 : -0.35);
        const legCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(la) * 0.34, 0.18, Math.sin(la) * 0.34),
          new THREE.Vector3(Math.cos(la) * 0.22, 0.56, Math.sin(la) * 0.22),
          new THREE.Vector3(Math.cos(la) * 0.26, 0.94, Math.sin(la) * 0.26),
          new THREE.Vector3(Math.cos(la) * 0.36, 1.18, Math.sin(la) * 0.36)
        ]);
        const legGeo = new THREE.TubeGeometry(legCurve, 18, 0.034, 10, false);
        const leg = new THREE.Mesh(legGeo, darkCastBronzeMat);
        leg.castShadow = true;
        brazier.add(leg);

        // Clawed bronze foot pad
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), darkAntiqueBronzeMat);
        foot.scale.set(1.2, 0.6, 1.2);
        foot.position.set(Math.cos(la) * 0.34, 0.175, Math.sin(la) * 0.34);
        brazier.add(foot);
      }

      // Mid-tripod stabilizing bronze tie ring + central plumb finial
      const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.026, 10, 24), darkAntiqueBronzeMat);
      midRing.rotation.x = Math.PI * 0.5;
      midRing.position.y = 0.62;
      brazier.add(midRing);

      // Sculpted gadrooned antique-bronze fire basin
      const basin = new THREE.Mesh(brazierBasinGeo, darkCastBronzeMat);
      basin.position.y = 0.96;
      basin.castShadow = true;
      basin.receiveShadow = true;
      brazier.add(basin);

      const basinRim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.030, 12, 36), polishedGoldMat);
      basinRim.rotation.x = Math.PI * 0.5;
      basinRim.position.y = 1.29;
      brazier.add(basinRim);

      // Glowing charcoal ember mound inside the fire bowl
      const embers = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 12), emberBedMat);
      embers.scale.set(1.0, 0.36, 1.0);
      embers.position.y = 1.21;
      brazier.add(embers);

      // Layered Volumetric GLSL Animated Teardrop Flames (primary heart + 2 smaller dancing tongues!)
      const mainFlame = new THREE.Mesh(brazierFlameGeo, flameMat);
      mainFlame.position.y = 1.22;
      mainFlame.userData.skipWireframe = true;
      brazier.add(mainFlame);

      for (let f = 0; f < 2; f++) {
        const fa = f * Math.PI + 0.6;
        const subFlame = new THREE.Mesh(bollardFlameGeo, flameMat);
        subFlame.position.set(Math.cos(fa) * 0.11, 1.22, Math.sin(fa) * 0.11);
        subFlame.scale.set(0.85, 0.95, 0.85);
        subFlame.userData.skipWireframe = true;
        brazier.add(subFlame);
      }

      const halo = new THREE.Sprite(flameHaloMat);
      halo.position.y = 1.40;
      halo.scale.set(0.62, 0.72, 1.0);
      halo.userData.skipWireframe = true;
      brazier.add(halo);

      root.add(brazier);

      // Warm local firelight on the 2 hero foreground South braziers (sz = +1) for golden pylon bounce!
      if (sz > 0) {
        const bl = new THREE.PointLight(0xffa94a, 2.6, 14, 1.75);
        bl.position.set(sx * 4.42, 2.05, sz * 2.54);
        root.add(bl);
        brazierLights.push(bl);
      }
    }

    // Colonnade bronze collars & walkway solstice azimuth rails
    for (const pz of [-38, -24, -10, 10, 24, 38]) {
      const capCollar = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.052, 10, 40), darkAntiqueBronzeMat);
      capCollar.rotation.x = Math.PI * 0.5;
      capCollar.position.set(sx * 12.5, 0.42, pz);
      root.add(capCollar);

      const upperCollar = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.044, 10, 36), darkAntiqueBronzeMat);
      upperCollar.rotation.x = Math.PI * 0.5;
      upperCollar.position.set(sx * 12.5, 19.45, pz);
      root.add(upperCollar);
    }
    for (const segCenterZ of [-31.0, 31.0]) {
      const inlayStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 43.2), darkAntiqueBronzeMat);
      inlayStrip.position.set(sx * 10.62, 0.352, segCenterZ);
      root.add(inlayStrip);
    }
  }

  // ==========================================================================
  // HERO #2E: MOLDED VEINED-MARBLE & CAST-BRONZE STATUE PLINTH COLLARS
  // Covers the plain boxy base + flat orange disc sticker on foreground Oracle Statues!
  // ==========================================================================
  const heroStatuePlinths = [
    { x: -8.35, y: -0.06, z:   4.4, ry:  Math.PI * 0.24, s: 2.18 },
    { x:  8.35, y: -0.06, z:   4.4, ry: -Math.PI * 0.24, s: 2.18 },
    { x: -11.45, y: 0.34, z:  17.0, ry:  Math.PI * 0.42, s: 2.12 },
    { x:  11.45, y: 0.34, z:  17.0, ry: -Math.PI * 0.42, s: 2.12 },
    { x: -11.45, y: 0.34, z: -17.0, ry:  Math.PI * 0.56, s: 2.12 },
    { x:  11.45, y: 0.34, z: -17.0, ry: -Math.PI * 0.56, s: 2.12 }
  ];
  for (const sp of heroStatuePlinths) {
    const k = sp.s / 2.18;
    const collarGrp = new THREE.Group();
    collarGrp.position.set(sp.x, sp.y, sp.z);
    collarGrp.rotation.y = sp.ry;
    root.add(collarGrp);

    // Molded veined-marble pedestal sleeve wrapping neatly around the native pedestal height (0..1.38*k)
    const baseStep = new THREE.Mesh(new THREE.BoxGeometry(1.78 * k, 0.24 * k, 1.78 * k), veinedMarblePlinthMat);
    baseStep.position.y = 0.12 * k;
    baseStep.receiveShadow = true;
    baseStep.castShadow = true;
    collarGrp.add(baseStep);

    const dadoCore = new THREE.Mesh(new THREE.BoxGeometry(1.48 * k, 0.94 * k, 1.48 * k), veinedMarblePlinthMat);
    dadoCore.position.y = 0.70 * k;
    dadoCore.receiveShadow = true;
    dadoCore.castShadow = true;
    collarGrp.add(dadoCore);

    const topCornice = new THREE.Mesh(new THREE.BoxGeometry(1.74 * k, 0.18 * k, 1.74 * k), veinedMarblePlinthMat);
    topCornice.position.y = 1.24 * k;
    topCornice.receiveShadow = true;
    topCornice.castShadow = true;
    collarGrp.add(topCornice);

    const bronzeRim = new THREE.Mesh(new THREE.BoxGeometry(1.56 * k, 0.055 * k, 1.56 * k), darkAntiqueBronzeMat);
    bronzeRim.position.y = 1.13 * k;
    collarGrp.add(bronzeRim);

    // Carved cast-bronze astronomical relief plaques inset on all 4 vertical faces (replaces flat orange disc!)
    for (let side = 0; side < 4; side++) {
      const a = side * Math.PI * 0.5;
      const plaqueGrp = new THREE.Group();
      plaqueGrp.rotation.y = a;
      collarGrp.add(plaqueGrp);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06 * k, 0.62 * k, 0.06 * k), darkCastBronzeMat);
      frame.position.set(0, 0.70 * k, 0.75 * k);
      plaqueGrp.add(frame);

      const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * k, 0.24 * k, 0.04 * k, 32), compassInlayMat);
      medallion.rotation.x = Math.PI * 0.5;
      medallion.position.set(0, 0.70 * k, 0.785 * k);
      plaqueGrp.add(medallion);

      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.245 * k, 0.022 * k, 8, 32), darkAntiqueBronzeMat);
      bezel.position.set(0, 0.70 * k, 0.795 * k);
      plaqueGrp.add(bezel);
    }
  }

  // ==========================================================================
  // HERO #2F: RECESSED COFFERED NAVE CEILING BAYS & STRUCTURALLY GROUNDED AISLE VAULT CORBELS
  // (Eliminates flat brutalist ceilings & visually grounds East aisle soffit terminations at z = +4 & -20!)
  // ==========================================================================
  // 1. Recessed Classical Stone Coffered Ceiling Panels embedded flush into the Nave Vault (strictly clear of the 5 oculi!)
  const cofferBandZs = [-48, -44, -22, -19.5, 19.5, 22, 44, 48];
  const cofferFrameGeo = new THREE.BoxGeometry(3.9, 0.24, 2.65);
  const cofferRecessGeo = new THREE.BoxGeometry(3.25, 0.10, 2.05);
  const cofferRosetteGeo = new THREE.CylinderGeometry(0.30, 0.36, 0.10, 16);
  const cofferFrameMats = [];
  const cofferRecessMats = [];
  const cofferRosetteMats = [];
  for (const cz of cofferBandZs) {
    for (const cx of [-8.2, -4.1, 0, 4.1, 8.2]) {
      _dm.position.set(cx, 20.96, cz);
      _dm.rotation.set(0, 0, 0);
      _dm.scale.set(1, 1, 1);
      _dm.updateMatrix();
      cofferFrameMats.push(_dm.matrix.clone());

      _dm.position.set(cx, 20.86, cz);
      _dm.updateMatrix();
      cofferRecessMats.push(_dm.matrix.clone());

      _dm.position.set(cx, 20.82, cz);
      _dm.updateMatrix();
      cofferRosetteMats.push(_dm.matrix.clone());
    }
  }
  const cofferFrameInst = new THREE.InstancedMesh(cofferFrameGeo, ceilingCofferMat, cofferFrameMats.length);
  const cofferRecessInst = new THREE.InstancedMesh(cofferRecessGeo, cofferShadowMat, cofferRecessMats.length);
  const cofferRosetteInst = new THREE.InstancedMesh(cofferRosetteGeo, darkAntiqueBronzeMat, cofferRosetteMats.length);
  for (let i = 0; i < cofferFrameMats.length; i++) {
    cofferFrameInst.setMatrixAt(i, cofferFrameMats[i]);
    cofferRecessInst.setMatrixAt(i, cofferRecessMats[i]);
    cofferRosetteInst.setMatrixAt(i, cofferRosetteMats[i]);
  }
  cofferFrameInst.instanceMatrix.needsUpdate = true;
  cofferRecessInst.instanceMatrix.needsUpdate = true;
  cofferRosetteInst.instanceMatrix.needsUpdate = true;
  root.add(cofferFrameInst, cofferRecessInst, cofferRosetteInst);

  // 2. Classical Cornice Trim & Sculpted Curved Stone Vault Arch Brackets grounding East & West Aisle Soffits
  for (const sx of [-1, 1]) {
    const segs = sx > 0 ? [{ z1: -62, z2: -20 }, { z1: 4, z2: 62 }] : [{ z1: -62, z2: 62 }];
    for (const seg of segs) {
      const len = seg.z2 - seg.z1;
      const cz = (seg.z1 + seg.z2) * 0.5;
      const naveMolding = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, len + 0.16), classicalStoneMat);
      naveMolding.position.set(sx * 12.82, 10.36, cz);
      naveMolding.castShadow = true;
      root.add(naveMolding);

      const naveBronzeReveal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, len + 0.08), darkAntiqueBronzeMat);
      naveBronzeReveal.position.set(sx * 12.86, 9.04, cz);
      root.add(naveBronzeReveal);
    }
  }
  // Smooth Curved Roman Stone Vault Corbel Brackets (zero blocky stair-steps!) grounding East aisle z = +4 & z = -20!
  const bracketShape = new THREE.Shape();
  bracketShape.moveTo(0, 0);
  bracketShape.lineTo(5.6, 0);
  bracketShape.lineTo(5.6, -2.9);
  bracketShape.quadraticCurveTo(3.2, -0.85, 0, -0.42);
  bracketShape.closePath();
  const curvedBracketGeo = new THREE.ExtrudeGeometry(bracketShape, {
    depth: 1.24,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 16
  });
  curvedBracketGeo.translate(0, 0, -0.62);
  disposables.push(curvedBracketGeo);

  for (const term of [{ z: 4.0, dirToPier: 1 }, { z: -20.0, dirToPier: -1 }]) {
    const endCap = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.42, 0.56), classicalStoneMat);
    endCap.position.set(18.1, 10.36, term.z - term.dirToPier * 0.12);
    endCap.castShadow = true;
    root.add(endCap);

    const endBronzeBand = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.18, 0.36), darkAntiqueBronzeMat);
    endBronzeBand.position.set(18.1, 9.02, term.z - term.dirToPier * 0.04);
    root.add(endBronzeBand);

    for (const bx of [13.15, 22.55]) {
      const bracket = new THREE.Mesh(curvedBracketGeo, classicalStoneMat);
      bracket.position.set(bx, 9.0, term.z);
      bracket.rotation.y = term.dirToPier > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      bracket.castShadow = true;
      bracket.receiveShadow = true;
      root.add(bracket);
    }
  }

  // ==========================================================================
  // HERO #3: GRAND OCULUS ZENITH ASTROLABE CROWN AT (0, 21.05, 0)
  // ==========================================================================
  const oculusCrown = new THREE.Group();
  oculusCrown.position.set(0, 21.05, 0);
  root.add(oculusCrown);

  const zenithRing = new THREE.Mesh(new THREE.TorusGeometry(6.35, 0.14, 14, 96), polishedGoldMat);
  zenithRing.rotation.x = Math.PI * 0.5;
  zenithRing.castShadow = true;
  oculusCrown.add(zenithRing);

  const zenithInner = new THREE.Mesh(new THREE.TorusGeometry(5.65, 0.075, 10, 84), darkAntiqueBronzeMat);
  zenithInner.rotation.x = Math.PI * 0.5;
  oculusCrown.add(zenithInner);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const isCard = i % 3 === 0;
    const ptrLen = isCard ? 1.25 : 0.72;
    const ptr = new THREE.Mesh(new THREE.ConeGeometry(isCard ? 0.14 : 0.085, ptrLen, 6), polishedGoldMat);
    const r = 6.05 - ptrLen * 0.42;
    ptr.position.set(Math.cos(a) * r, -0.08, Math.sin(a) * r);
    ptr.rotation.z = Math.PI * 0.5;
    ptr.rotation.y = -a;
    oculusCrown.add(ptr);
  }

  // ==========================================================================
  // HERO #4: DISTANT CLASSICAL AQUEDUCT ARCHES & RUINED HORIZON COLONNADES
  // Frames layered architectural depth fading into golden/storm coastal mist outside all portals!
  // ==========================================================================
  function buildDistantAqueductSegment(centerX, centerZ, rotY, arches = 7, span = 12.0, height = 16.5) {
    const aq = new THREE.Group();
    aq.position.set(centerX, -1.2, centerZ);
    aq.rotation.y = rotY;
    const totalLen = arches * span;
    const halfLen = totalLen * 0.5;

    // Continuous weathered stone aqueduct entablature & channel crown
    const crown = new THREE.Mesh(new THREE.BoxGeometry(totalLen + 4.0, 2.6, 3.6), distantAqueductMat);
    crown.position.y = height;
    aq.add(crown);

    const lip = new THREE.Mesh(new THREE.BoxGeometry(totalLen + 5.2, 0.65, 4.2), distantAqueductMat);
    lip.position.y = height + 1.45;
    aq.add(lip);

    // Tall tapered stone piers + semicircular aqueduct arches rising out of distant coastal mist
    for (let i = 0; i <= arches; i++) {
      const px = -halfLen + i * span;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, height, 3.4), distantAqueductMat);
      pier.position.set(px, height * 0.5, 0);
      aq.add(pier);

      if (i < arches) {
        const archR = (span - 2.6) * 0.5;
        const archMesh = new THREE.Mesh(new THREE.TorusGeometry(archR, 0.85, 8, 20, Math.PI), distantAqueductMat);
        archMesh.position.set(px + span * 0.5, height - archR - 0.8, 0);
        archMesh.scale.set(1.0, 1.0, 1.85);
        aq.add(archMesh);
      }
    }
    return aq;
  }

  // North horizon Roman aqueduct silhouetted beautifully through North Portal Arch (visible in Hero & Macro!)
  root.add(buildDistantAqueductSegment(4.0, -94.0, 0.12, 9, 13.0, 22.0));
  // East coastal aqueduct & ruined colonnade silhouetted outside the sunlit East sky slit & arches!
  root.add(buildDistantAqueductSegment(88.0, -8.0, Math.PI * 0.5 - 0.10, 9, 14.0, 17.5));
  // West distant coastal aqueduct beyond the West colonnade arches
  root.add(buildDistantAqueductSegment(-92.0, -12.0, Math.PI * 0.5 + 0.08, 8, 14.0, 16.5));
  // South horizon ruined aqueduct silhouette
  root.add(buildDistantAqueductSegment(-8.0, 120.0, -0.10, 8, 14.0, 18.0));

  scene.add(root);

  // ==========================================================================
  // BLENDER 4.5 HERO GLB INTEGRATION:
  // 1) ./assets/craft-v3/celestial_armillary_v4.glb (38,092 tris, 144-seg cast bronze, lapis globe!)
  // 2) ./assets/craft-v3/curled_fern_cluster_v3.glb + ./assets/craft-v3/mossy_boulder_cluster_v3.glb
  // ==========================================================================
  const gltfLoader = new GLTFLoader();
  let glbArmillaryNodes = null;
  let glbSunCoreMats = [];
  const heroCenter = new THREE.Vector3(0, SPHERE_Y, HERO_Z);

  const armillaryReadyPromise = loadGLBQueued(gltfLoader, './assets/craft-v3/celestial_armillary_v4.glb')
    .then((gltf) => {
      const model = gltf.scene;
      // Native bbox: height 3.288m, radius 1.202m, base flush Y=0 -> scale 2.18x gives 7.17m monument!
      const HERO_SCALE = 2.18;
      model.scale.setScalar(HERO_SCALE);
      model.position.set(0, 0.455, 0);

      // PRESERVE native Cycles-authored PBR textures, metalness, roughness, verdigris ticks & lapis globe!
      model.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          const mName = (m.name || '').toLowerCase();
          if (mName.includes('sun_core')) {
            m.emissive = new THREE.Color(0xffb84d);
            m.emissiveIntensity = 1.85;
            m.envMapIntensity = 1.85;
            glbSunCoreMats.push(m);
          } else if (mName.includes('bronze') || mName.includes('gold') || mName.includes('brass') || mName.includes('inner')) {
            // Keep native roughness/metalness/maps 100% intact; boost reflection energy for crisp cast-bronze sheen
            m.envMapIntensity = 1.85;
            applyGISHProbeHook(m, giUniforms, { ...probeCommon, giScale: 1.56 });
          } else if (mName.includes('azure') || mName.includes('saturn') || mName.includes('orb') || mName.includes('globe')) {
            // Lapis-lazuli celestial globe & banded Saturnian agate orb
            m.envMapIntensity = 1.45;
            applyGISHProbeHook(m, giUniforms, { ...probeCommon, giScale: 1.50 });
          } else {
            m.envMapIntensity = 1.22;
            applyGISHProbeHook(m, giUniforms, { ...probeCommon, giScale: 1.40, waterlineDamp: mName.includes('travertine') });
          }
        }
      });

      const ringOuter = model.getObjectByName('Ring_Outer');
      const ringMid = model.getObjectByName('Ring_Mid');
      const ringInner = model.getObjectByName('Ring_Inner');
      const planetGlobe = model.getObjectByName('Planet_Globe');
      const coreSun = model.getObjectByName('Core_Sun');
      glbArmillaryNodes = {
        model,
        ringOuter,
        ringMid,
        ringInner,
        planetGlobe,
        coreSun,
        baseOuterRot: ringOuter ? ringOuter.rotation.clone() : null,
        baseMidRot: ringMid ? ringMid.rotation.clone() : null,
        baseInnerRot: ringInner ? ringInner.rotation.clone() : null,
        baseGlobeRot: planetGlobe ? planetGlobe.rotation.clone() : null
      };

      model.updateMatrixWorld(true);
      if (coreSun) {
        const wp = new THREE.Vector3();
        coreSun.getWorldPosition(wp);
        heroCenter.set(0, 0.455 + wp.y, HERO_Z);
        coreLight.position.copy(heroCenter);
      } else {
        heroCenter.set(0, 0.455 + 2.15 * HERO_SCALE, HERO_Z);
        coreLight.position.copy(heroCenter);
      }

      heroGroup.add(model);
      proceduralHeroGroup.visible = false;
      return model;
    })
    .catch((err) => {
      console.warn('[SolsticeVault] Celestial Armillary v4 GLB fallback to procedural:', err?.message || err);
      return null;
    });

  // Grounded Botanical Curled Ferns tucked organically along damp mossy colonnade plinths & broken ruins
  const fernGlbPromise = loadGLBQueued(gltfLoader, './assets/craft-v3/curled_fern_cluster_v3.glb')
    .then((gltf) => {
      const fernSpecs = [
        { x: -6.55, y: 0.48, z:  2.72, ry:  0.4, s: 1.05 },
        { x:  6.55, y: 0.48, z:  2.72, ry: -0.9, s: 1.00 },
        { x: -6.55, y: 0.48, z: -2.72, ry:  2.2, s: 0.98 },
        { x:  6.55, y: 0.48, z: -2.72, ry: -2.4, s: 1.08 },
        { x: -10.85, y: 0.34, z:  12.4, ry:  1.1, s: 1.12 },
        { x:  10.85, y: 0.34, z:  13.2, ry: -1.4, s: 1.06 },
        { x: -10.85, y: 0.34, z: -12.6, ry:  0.7, s: 1.15 },
        { x:  10.85, y: 0.34, z: -13.4, ry: -0.6, s: 1.08 },
        { x: -10.85, y: 0.34, z:  26.2, ry:  1.9, s: 1.02 },
        { x:  10.85, y: 0.34, z:  26.6, ry: -2.1, s: 1.04 }
      ];

      gltf.scene.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          applyGISHProbeHook(m, giUniforms, {
            clipReflection: true,
            clipUniform: sharedUniforms.uClipReflection,
            giScale: 1.48,
            sunDirUniform: sharedUniforms.uSunDir,
            sunColorUniform: sharedUniforms.uBeamColor,
            translucency: 0.48
          });
        }
      });

      for (const fs of fernSpecs) {
        const clone = gltf.scene.clone(true);
        clone.position.set(fs.x, fs.y, fs.z);
        clone.rotation.y = fs.ry;
        clone.scale.setScalar(fs.s);
        root.add(clone);
      }
      return true;
    })
    .catch((err) => {
      console.warn('[SolsticeVault] Curled fern GLB skip:', err?.message || err);
      return null;
    });

  // Mossy Boulders nestled cleanly around damp broken-column water edges (strictly clear of flight gates!)
  const boulderGlbPromise = loadGLBQueued(gltfLoader, './assets/craft-v3/mossy_boulder_cluster_v3.glb')
    .then((gltf) => {
      const boulderSpecs = [
        { x: -10.15, y: -0.18, z:  19.6, ry:  0.65, s: 0.72 },
        { x:  10.10, y: -0.18, z:  14.8, ry: -1.15, s: 0.76 },
        { x:  -9.95, y: -0.18, z:  -9.6, ry:  2.10, s: 0.68 },
        { x:  10.05, y: -0.18, z:  -9.2, ry: -2.35, s: 0.74 },
        { x:  -6.95, y: -0.12, z:   2.95, ry: 0.90, s: 0.56 },
        { x:   6.95, y: -0.12, z:   2.95, ry: -0.80, s: 0.58 }
      ];

      gltf.scene.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          applyGISHProbeHook(m, giUniforms, {
            clipReflection: true,
            clipUniform: sharedUniforms.uClipReflection,
            giScale: 1.32,
            waterlineDamp: true,
            waterCaustics: true,
            sharedUniforms
          });
        }
      });

      for (const bs of boulderSpecs) {
        const clone = gltf.scene.clone(true);
        clone.position.set(bs.x, bs.y, bs.z);
        clone.rotation.y = bs.ry;
        clone.scale.setScalar(bs.s);
        root.add(clone);
      }
      return true;
    })
    .catch((err) => {
      console.warn('[SolsticeVault] Mossy boulder GLB skip:', err?.message || err);
      return null;
    });

  const readyPromise = Promise.allSettled([armillaryReadyPromise, fernGlbPromise, boulderGlbPromise]);

  function update(elapsedTime, moodId = 'golden') {
    const pulse = 0.90 + 0.10 * Math.sin(elapsedTime * 1.9);
    const flicker = 0.90 + 0.06 * Math.sin(elapsedTime * 7.3) + 0.04 * Math.cos(elapsedTime * 11.7);
    const moodLightMul = moodId === 'midnight' ? 1.48 : moodId === 'storm' ? 1.24 : 1.0;

    flameMat.uniforms.uIntensity.value = moodId === 'midnight' ? 1.24 : moodId === 'storm' ? 1.12 : 0.92;
    flameHaloMat.opacity = moodId === 'midnight' ? 0.62 : moodId === 'storm' ? 0.52 : 0.42;

    if (glbArmillaryNodes) {
      if (glbArmillaryNodes.ringOuter) {
        glbArmillaryNodes.ringOuter.rotation.y = (glbArmillaryNodes.baseOuterRot?.y || 0) + elapsedTime * 0.14;
      }
      if (glbArmillaryNodes.ringMid) {
        glbArmillaryNodes.ringMid.rotation.x = (glbArmillaryNodes.baseMidRot?.x || 0) + elapsedTime * 0.22;
        glbArmillaryNodes.ringMid.rotation.y = (glbArmillaryNodes.baseMidRot?.y || 0) - elapsedTime * 0.12;
      }
      if (glbArmillaryNodes.planetGlobe) {
        glbArmillaryNodes.planetGlobe.rotation.y = (glbArmillaryNodes.baseGlobeRot?.y || 0) + elapsedTime * 0.36;
      }
      if (glbArmillaryNodes.ringInner) {
        glbArmillaryNodes.ringInner.rotation.z = (glbArmillaryNodes.baseInnerRot?.z || 0) - elapsedTime * 0.30;
        glbArmillaryNodes.ringInner.rotation.y = (glbArmillaryNodes.baseInnerRot?.y || 0) + elapsedTime * 0.20;
      }
      if (glbArmillaryNodes.coreSun) {
        glbArmillaryNodes.coreSun.rotation.y = elapsedTime * 0.42;
        glbArmillaryNodes.coreSun.rotation.x = Math.sin(elapsedTime * 0.4) * 0.18;
      }
      for (let i = 0; i < glbSunCoreMats.length; i++) {
        glbSunCoreMats[i].emissiveIntensity = 1.85 * pulse * moodLightMul;
      }
    } else {
      zodiacCage.rotation.y = elapsedTime * 0.14;
      innerGimbalA.rotation.y = -elapsedTime * 0.24;
      sunCrystal.rotation.y = elapsedTime * 0.42;
      sunCrystalMat.emissiveIntensity = 2.25 * pulse * moodLightMul;
    }

    coreLight.intensity = 5.8 * pulse * moodLightMul;
    coreLight.color.setHex(moodId === 'midnight' ? 0xffc872 : moodId === 'storm' ? 0xffce82 : 0xffd280);

    for (let i = 0; i < brazierLights.length; i++) {
      brazierLights[i].intensity = (moodId === 'midnight' ? 4.2 : moodId === 'storm' ? 3.2 : 2.3) * flicker;
    }

    // Gentle oscillation of upper semicircular vernier arc (strictly clear of imposts & water!)
    archVernier.rotation.z = Math.sin(elapsedTime * 0.32) * 0.16;
    oculusCrown.rotation.y = -elapsedTime * 0.04;
  }

  function dispose() {
    root.traverse((obj) => {
      if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    });
    darkAntiqueBronzeMat.dispose();
    polishedGoldMat.dispose();
    engravedZodiacMat.dispose();
    compassInlayMat.dispose();
    daisTravertineMat.dispose();
    sunCrystalMat.dispose();
    for (const d of disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }

  return {
    root,
    heroGroup,
    heroCenter,
    coreLight,
    armillaryReadyPromise,
    readyPromise,
    update,
    dispose
  };
}
