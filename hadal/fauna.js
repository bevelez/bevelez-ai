import * as THREE from 'three';
import { mapSDF, calcSDFNormal } from './sdf-cavern.js';

// ============================================================================
// HADAL — Living Abyssal Bioluminescent Fauna
// BBC Blue Planet–grade GPU-animated translucent pulsing Jellyfish (Medusae)
// and trailing colonial Bioluminescent Siphonophores gliding through the chasm!
// ============================================================================

const JELLY_BELL_VERT = /* glsl */ `
uniform float uTime;
uniform float uPhase;
uniform float uPulseFreq;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying float vPulseWave;

void main() {
  vUv = uv;
  // vUv.y: 0.0 at bottom skirt rim -> 1.0 at apex crown (LatheGeometry mapping)
  float skirt = clamp(1.0 - uv.y, 0.0, 1.0);
  float angle = atan(position.z, position.x);

  // Authentic medusa propulsion cycle: gentle intake expansion -> brisk contraction thrust
  float cyc = uTime * uPulseFreq + uPhase;
  float wave = sin(cyc - skirt * 1.45);
  float asym = wave + 0.24 * sin(2.0 * (cyc - skirt * 1.45));
  vPulseWave = 0.5 + 0.5 * asym;

  // 12-lobe organic scalloped umbrella margin
  float scallop = sin(angle * 12.0 + uPhase) * 0.045 * skirt * skirt;

  vec3 pos = position;
  float radialPulse = 1.0 + asym * (0.20 * skirt * skirt + 0.05 * skirt) + scallop;
  pos.x *= radialPulse;
  pos.z *= radialPulse;
  pos.y += -asym * 0.14 * (1.0 - skirt * 0.65) + cos(angle * 12.0) * 0.025 * skirt * skirt;

  vLocalPos = pos;
  vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormalView = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const JELLY_BELL_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uPhase;
uniform vec3 uPrimaryCol;
uniform vec3 uAccentCol;
uniform float uPulseFreq;
uniform vec3 uLightPosL;
uniform vec3 uLightDir;
uniform float uFloodIntensity;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying float vPulseWave;

void main() {
  float nLen2 = dot(vNormalView, vNormalView);
  float vLen2 = dot(vViewPos, vViewPos);
  vec3 N = nLen2 > 1e-8 ? vNormalView * inversesqrt(nLen2) : vec3(0.0, 1.0, 0.0);
  vec3 V = vLen2 > 1e-8 ? vViewPos * inversesqrt(vLen2) : vec3(0.0, 0.0, 1.0);

  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(max(1.0 - ndv, 1e-4), 1.95);
  float rimSharp = pow(max(1.0 - ndv, 1e-4), 3.8);

  float skirt = clamp(1.0 - vUv.y, 0.0, 1.0);
  float angle = atan(vLocalPos.z, vLocalPos.x);

  // 16 delicate radial bioluminescent canal ribs + soft gossamer scalloped margin
  float radialRibs = pow(max(0.5 + 0.5 * cos(angle * 16.0), 1e-4), 5.0);
  float marginalRing = smoothstep(0.74, 0.94, skirt) * smoothstep(1.0, 0.95, skirt);

  // Traveling bioluminescent excitation wave cascading from bell crown down to skirt
  float bioWave = 0.5 + 0.5 * sin(skirt * 9.0 - uTime * (uPulseFreq * 2.1) + uPhase);
  float bioBurst = pow(max(bioWave, 1e-4), 2.8);

  // Warm translucent inner core subsurface scatter
  float coreGlow = smoothstep(0.66, 0.06, skirt) * (0.48 + 0.52 * ndv);

  // Dynamic submarine spotlight warm-amber / cyan translucent scatter through gelatinous bell!
  vec3 toBeam = vWorldPos - uLightPosL;
  float beamD = length(toBeam);
  float beamCos = dot(toBeam / max(beamD, 0.01), uLightDir);
  float beamCatch = smoothstep(0.68, 0.96, beamCos) / (1.0 + 0.012 * beamD * beamD) * uFloodIntensity;
  vec3 spotSSS = mix(vec3(0.22, 0.96, 1.18), vec3(1.45, 0.98, 0.52), smoothstep(0.84, 0.98, beamCos)) * beamCatch * (0.55 + 1.15 * fresnel);

  // Sheer jewel-like translucent gossamer bell membrane + luminous iridescent Fresnel & radial canals
  vec3 bodyCol = mix(uPrimaryCol * 0.22, uAccentCol * 0.72, coreGlow * 0.55 + bioBurst * 0.45);
  vec3 rimCol = mix(uPrimaryCol, uAccentCol, 0.32) * (fresnel * 1.48 + rimSharp * 1.18);
  vec3 ribCol = mix(uPrimaryCol, uAccentCol, 0.62) * radialRibs * (0.30 + 0.82 * bioBurst) * smoothstep(0.08, 0.45, skirt);
  vec3 edgeBand = uAccentCol * marginalRing * (0.76 + 0.58 * vPulseWave);

  vec3 col = bodyCol + rimCol + ribCol + edgeBand + spotSSS;
  float skirtFeather = 1.0 - smoothstep(0.95, 1.0, skirt) * 0.45;
  float alpha = clamp((0.10 + fresnel * 0.62 + radialRibs * 0.22 + marginalRing * 0.34 + coreGlow * 0.16 + beamCatch * 0.18) * skirtFeather, 0.05, 0.84);

  col = clamp(max(col, vec3(0.0)), vec3(0.0), vec3(6.2));
  gl_FragColor = vec4(col, alpha);
}
`;

const JELLY_TENTACLE_VERT = /* glsl */ `
uniform float uTime;
uniform float uPhase;
uniform float uPulseFreq;
uniform float uWaveScale;

varying vec2 vUv;
varying float vSpark;

void main() {
  vUv = uv;
  // uv.x: 0.0 at bell attachment -> 1.0 at wispy trailing tip
  float along = uv.x;
  float amp = along * along * uWaveScale;
  float freq = uPulseFreq * 1.35;

  vec3 pos = position;
  pos.x += sin(along * 6.8 - uTime * freq + uPhase) * amp + cos(along * 11.5 - uTime * 1.4 + uPhase * 2.1) * amp * 0.28;
  pos.z += cos(along * 6.1 - uTime * (freq * 0.92) + uPhase * 1.5) * amp + sin(along * 9.8 - uTime * 1.2 + uPhase) * amp * 0.25;
  // Gentle trailing surge synced to bell contraction
  pos.y += sin(uTime * uPulseFreq + uPhase - along * 2.4) * 0.14 * along;

  vSpark = 0.5 + 0.5 * sin(along * 26.0 - uTime * 3.6 + uPhase * 3.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const JELLY_TENTACLE_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uPrimaryCol;
uniform vec3 uAccentCol;

varying vec2 vUv;
varying float vSpark;

void main() {
  float along = vUv.x;
  float fade = smoothstep(0.0, 0.08, along) * smoothstep(1.0, 0.16, along);
  float bead = pow(max(vSpark, 1e-4), 4.0);
  vec3 col = mix(uPrimaryCol * 0.72, uAccentCol * 1.65, bead * 0.78 + (1.0 - along) * 0.35);
  float alpha = clamp((0.22 + bead * 0.58) * fade, 0.0, 0.86);
  gl_FragColor = vec4(clamp(max(col * alpha, vec3(0.0)), vec3(0.0), vec3(6.0)), alpha);
}
`;

const SIPHON_VERT = /* glsl */ `
uniform float uTime;
uniform float uPhase;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying float vWave;

void main() {
  vUv = uv;
  float along = uv.x;
  vec3 pos = position;

  // Graceful ribbon-like oceanic current undulation along the entire colonial siphonophore chain
  float w1 = sin(along * 8.5 - uTime * 1.15 + uPhase);
  float w2 = cos(along * 5.2 - uTime * 0.85 + uPhase * 1.7);
  pos.y += w1 * 0.58 + w2 * 0.24;
  pos.x += cos(along * 6.4 - uTime * 0.92 + uPhase) * 0.45;
  pos.z += sin(along * 4.8 - uTime * 0.76 + uPhase * 1.3) * 0.35;

  vWave = 0.5 + 0.5 * sin(along * 34.0 - uTime * 3.2 + uPhase);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mv.xyz;
  vNormalView = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const SIPHON_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uPhase;
uniform vec3 uStemCol;
uniform vec3 uNodeCol;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying float vWave;

void main() {
  float nLen2 = dot(vNormalView, vNormalView);
  float vLen2 = dot(vViewPos, vViewPos);
  vec3 N = nLen2 > 1e-8 ? vNormalView * inversesqrt(nLen2) : vec3(0.0, 1.0, 0.0);
  vec3 V = vLen2 > 1e-8 ? vViewPos * inversesqrt(vLen2) : vec3(0.0, 0.0, 1.0);

  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(max(1.0 - ndv, 1e-4), 2.1);
  // Soft cylindrical tubular edge fade so filaments read as gossamer translucent jellyfish-like colonies (NOT flat twisted ribbons!)
  float tubeCore = pow(ndv, 0.65);
  float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.80, vUv.x);

  // Delicate pearlescent glowing zooid lanterns pulsing in a tranquil wave down the translucent stem
  float seg = pow(max(0.5 + 0.5 * sin(vUv.x * 54.0), 1e-4), 4.0);
  float pulseWave = pow(max(vWave, 1e-4), 2.6);

  vec3 col = mix(uStemCol * 0.65, uNodeCol * 1.55, clamp(seg * (0.45 + 0.72 * pulseWave), 0.0, 1.0));
  col += mix(uStemCol, uNodeCol, 0.35) * fresnel * 0.85;

  float alpha = clamp((0.14 * tubeCore + fresnel * 0.28 + seg * 0.42 * (0.4 + 0.6 * pulseWave)) * endFade, 0.0, 0.76);
  gl_FragColor = vec4(clamp(max(col * alpha, vec3(0.0)), vec3(0.0), vec3(6.0)), alpha);
}
`;

function buildJellyBellGeometry() {
  // Sculpted organic deep-sea medusa dome profile (from bottom skirt margin up to curved apex crown)
  const pts = [
    new THREE.Vector2(0.84, -0.34),
    new THREE.Vector2(0.96, -0.20),
    new THREE.Vector2(0.99, -0.02),
    new THREE.Vector2(0.92, 0.22),
    new THREE.Vector2(0.76, 0.45),
    new THREE.Vector2(0.50, 0.62),
    new THREE.Vector2(0.20, 0.71),
    new THREE.Vector2(0.01, 0.73),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

function buildInnerGonadGeometry() {
  const pts = [
    new THREE.Vector2(0.02, -0.18),
    new THREE.Vector2(0.24, -0.04),
    new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.22, 0.36),
    new THREE.Vector2(0.02, 0.42),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.computeVertexNormals();
  return geo;
}

function buildTentacleGeometry(radiusOffset, angle, length, thickness, spiral) {
  const pts = [];
  const segs = 9;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const r = radiusOffset * (1.0 - u * 0.32) + Math.sin(u * Math.PI * 2.0 + spiral) * 0.08 * u;
    const a = angle + u * spiral;
    pts.push(new THREE.Vector3(Math.cos(a) * r, -0.24 - u * length, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 18, thickness, 5, false);

  // Taper filament gracefully to razor-fine tip
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const u = Math.min(1, Math.max(0, uv.getX(i)));
    curve.getPointAt(u, c);
    const sc = Math.max(0.16, 1.0 - u * 0.82);
    pos.setXYZ(
      i,
      c.x + (pos.getX(i) - c.x) * sc,
      c.y + (pos.getY(i) - c.y) * sc,
      c.z + (pos.getZ(i) - c.z) * sc
    );
  }
  geo.computeVertexNormals();
  return geo;
}

export function createAbyssalFauna(scene, sdfParams, cavernUniforms = null) {
  const root = new THREE.Group();
  scene.add(root);

  const fallbackLightPos = { value: new THREE.Vector3(0, 10, 5) };
  const fallbackLightDir = { value: new THREE.Vector3(0, 0, -1) };
  const fallbackFlood = { value: 1.0 };
  const uLightPosL = cavernUniforms?.uLightPosL || fallbackLightPos;
  const uLightDir = cavernUniforms?.uLightDir || fallbackLightDir;
  const uFloodIntensity = cavernUniforms?.uFloodIntensity || fallbackFlood;

  const bellGeo = buildJellyBellGeometry();
  const gonadGeo = buildInnerGonadGeometry();

  // Shared 4 frilly oral arms + 8 outer fishing filaments per medusa
  const tentacleGeos = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2.0 + 0.35;
    tentacleGeos.push(buildTentacleGeometry(0.18, ang, 2.35 + (i % 2) * 0.45, 0.052, 1.35));
  }
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2.0;
    tentacleGeos.push(buildTentacleGeometry(0.76, ang, 3.25 + (i % 3) * 0.55, 0.017, 0.55));
  }

  // Curated pelagic bioluminescent medusae:
  // First 5 float gracefully in the upper sunlit cathedral chasm (visible on Frame 0 Desktop & Mobile!)
  // Remaining 8 populate the mid-chasm, monolith nave & thermal abyss vaults!
  const jellySpecs = [
    // Hero Frame-0 Cathedral Medusae (staged gracefully across both Desktop 16:9 & Mobile 9:19.5!)
    { home: new THREE.Vector3(2.9, 11.4, -4.8), scale: 0.74, primary: 0x22e8ff, accent: 0xffb244, freq: 1.55, radius: 1.6, phase: 0.4 },
    { home: new THREE.Vector3(6.6, 8.8, -4.4), scale: 0.72, primary: 0x26ecff, accent: 0xffa83c, freq: 1.48, radius: 1.3, phase: 1.1 },
    { home: new THREE.Vector3(-4.2, 8.9, -7.8), scale: 0.92, primary: 0x1ee2d4, accent: 0x8a64ff, freq: 1.35, radius: 2.1, phase: 1.9 },
    { home: new THREE.Vector3(-2.4, 13.8, 1.2), scale: 0.64, primary: 0x3cecff, accent: 0xffae44, freq: 1.68, radius: 0.85, phase: 3.1 },
    { home: new THREE.Vector3(4.6, 7.6, -9.4), scale: 0.80, primary: 0x18c4ff, accent: 0x58ffd2, freq: 1.44, radius: 1.9, phase: 4.4 },
    { home: new THREE.Vector3(-5.8, 12.8, 0.4), scale: 0.68, primary: 0x3ad6ff, accent: 0xffbe52, freq: 1.62, radius: 1.7, phase: 5.2 },
    { home: new THREE.Vector3(-2.6, 7.4, 0.2), scale: 0.56, primary: 0x22d6ff, accent: 0x9c72ff, freq: 1.52, radius: 1.2, phase: 2.2 },
    // Mid-chasm & Descent Shaft Medusae
    { home: new THREE.Vector3(3.4, -3.5, -9.2), scale: 0.95, primary: 0x18f0e4, accent: 0xff9c38, freq: 1.30, radius: 2.5, phase: 0.9 },
    { home: new THREE.Vector3(-4.5, -14.0, -13.5), scale: 1.05, primary: 0x36b8ff, accent: 0x9c62ff, freq: 1.22, radius: 2.6, phase: 2.4 },
    { home: new THREE.Vector3(16.5, -12.8, -16.2), scale: 0.88, primary: 0x28f2d8, accent: 0xffb848, freq: 1.48, radius: 2.2, phase: 3.7 },
    { home: new THREE.Vector3(-3.2, -28.0, -18.0), scale: 1.12, primary: 0x22d2ff, accent: 0xff6e54, freq: 1.18, radius: 2.8, phase: 5.0 },
    { home: new THREE.Vector3(-21.5, -35.5, -24.5), scale: 0.90, primary: 0x42e2ff, accent: 0xa46cff, freq: 1.38, radius: 2.3, phase: 1.2 },
    { home: new THREE.Vector3(4.0, -48.0, -25.5), scale: 1.18, primary: 0x1cf2c8, accent: 0xffa83c, freq: 1.15, radius: 3.0, phase: 2.9 },
    { home: new THREE.Vector3(23.0, -59.5, -42.0), scale: 0.95, primary: 0x26d8ff, accent: 0xff7c4c, freq: 1.32, radius: 2.4, phase: 4.1 },
    { home: new THREE.Vector3(-12.5, -78.0, -56.0), scale: 1.24, primary: 0xffa23a, accent: 0x24f0ff, freq: 1.12, radius: 3.2, phase: 0.6 },
  ];

  const jellies = [];
  const disposableMats = [];

  for (let i = 0; i < jellySpecs.length; i++) {
    const spec = jellySpecs[i];
    const group = new THREE.Group();
    group.position.copy(spec.home);
    group.scale.setScalar(spec.scale);
    root.add(group);

    const primaryCol = new THREE.Color(spec.primary);
    const accentCol = new THREE.Color(spec.accent);

    const bellMat = new THREE.ShaderMaterial({
      vertexShader: JELLY_BELL_VERT,
      fragmentShader: JELLY_BELL_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: spec.phase },
        uPulseFreq: { value: spec.freq },
        uPrimaryCol: { value: primaryCol },
        uAccentCol: { value: accentCol },
        uLightPosL,
        uLightDir,
        uFloodIntensity,
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    disposableMats.push(bellMat);

    const bellMesh = new THREE.Mesh(bellGeo, bellMat);
    bellMesh.renderOrder = 19;
    group.add(bellMesh);

    // Glowing inner bioluminescent core inside translucent bell
    const gonadMat = new THREE.ShaderMaterial({
      vertexShader: JELLY_BELL_VERT,
      fragmentShader: `
        precision highp float;
        uniform vec3 uAccentCol;
        uniform vec3 uPrimaryCol;
        varying vec2 vUv;
        varying float vPulseWave;
        void main() {
          float g = smoothstep(0.0, 0.65, vUv.y);
          vec3 col = mix(uAccentCol * 0.95, uPrimaryCol * 0.82, g * 0.5) * (0.55 + 0.38 * vPulseWave);
          float a = clamp(0.28 + 0.24 * vPulseWave, 0.0, 0.58);
          gl_FragColor = vec4(clamp(max(col * a, vec3(0.0)), vec3(0.0), vec3(3.5)), a);
        }
      `,
      uniforms: {
        uTime: bellMat.uniforms.uTime,
        uPhase: bellMat.uniforms.uPhase,
        uPulseFreq: bellMat.uniforms.uPulseFreq,
        uPrimaryCol: bellMat.uniforms.uPrimaryCol,
        uAccentCol: bellMat.uniforms.uAccentCol,
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposableMats.push(gonadMat);

    const gonadMesh = new THREE.Mesh(gonadGeo, gonadMat);
    gonadMesh.renderOrder = 18;
    gonadMesh.userData.skipWireframe = true;
    group.add(gonadMesh);

    const tentMat = new THREE.ShaderMaterial({
      vertexShader: JELLY_TENTACLE_VERT,
      fragmentShader: JELLY_TENTACLE_FRAG,
      uniforms: {
        uTime: bellMat.uniforms.uTime,
        uPhase: { value: spec.phase },
        uPulseFreq: { value: spec.freq },
        uWaveScale: { value: 0.48 },
        uPrimaryCol: { value: primaryCol },
        uAccentCol: { value: accentCol },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    disposableMats.push(tentMat);

    for (let t = 0; t < tentacleGeos.length; t++) {
      const tm = new THREE.Mesh(tentacleGeos[t], tentMat);
      tm.renderOrder = 19;
      tm.userData.skipWireframe = true;
      group.add(tm);
    }

    jellies.push({
      spec,
      group,
      bellMat,
      pos: spec.home.clone(),
    });
  }

  // --------------------------------------------------------------------------
  // Bioluminescent Colonial Siphonophores (Sinuous Glowing Abyssal Ribbon Chains)
  // --------------------------------------------------------------------------

  const siphonSpecs = [
    // Two visible in upper sunlit cathedral chasm on Frame 0 (Desktop + Mobile Portrait) & Cathedral view!
    { home: new THREE.Vector3(-2.2, 13.8, -4.8), length: 7.6, yaw: 0.45, tilt: 0.24, stem: 0x1ee6ff, node: 0xffb844, phase: 0.5 },
    { home: new THREE.Vector3(5.2, 8.4, -12.8), length: 7.4, yaw: -0.72, tilt: -0.34, stem: 0x30c8ff, node: 0x58ffd8, phase: 2.3 },
    // Deeper drifting pelagic chains
    { home: new THREE.Vector3(-3.8, -8.5, -11.5), length: 9.5, yaw: 0.95, tilt: 0.22, stem: 0x22e4e8, node: 0xffaa38, phase: 4.0 },
    { home: new THREE.Vector3(3.6, -26.0, -17.5), length: 10.2, yaw: -0.35, tilt: 0.40, stem: 0x4c9eff, node: 0x3cf8ff, phase: 1.4 },
    { home: new THREE.Vector3(-4.2, -46.0, -24.5), length: 9.8, yaw: 0.62, tilt: -0.25, stem: 0x20f0d4, node: 0xff8e44, phase: 3.2 },
    { home: new THREE.Vector3(2.8, -68.0, -34.5), length: 10.6, yaw: -0.88, tilt: 0.30, stem: 0xffa83a, node: 0x3ef4ff, phase: 5.1 },
  ];

  const siphonGeos = [];
  const siphons = [];

  for (let i = 0; i < siphonSpecs.length; i++) {
    const spec = siphonSpecs[i];
    const pts = [];
    for (let s = 0; s <= 12; s++) {
      const u = s / 12;
      const x = (u - 0.5) * spec.length;
      const y = Math.sin(u * Math.PI * 2.0 + spec.phase) * 0.72;
      const z = Math.cos(u * Math.PI * 1.6 + spec.phase) * 0.55;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const ribbonGeo = new THREE.TubeGeometry(curve, 44, 0.078, 8, false);
    // Taper both ends organically like a colonial siphonophore chain
    const pos = ribbonGeo.attributes.position;
    const uv = ribbonGeo.attributes.uv;
    const c = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      const u = Math.min(1, Math.max(0, uv.getX(k)));
      curve.getPointAt(u, c);
      const env = Math.sin(u * Math.PI);
      const beadMod = 0.65 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(u * 68.0), 2.0);
      const sc = Math.max(0.14, env * beadMod);
      pos.setXYZ(
        k,
        c.x + (pos.getX(k) - c.x) * sc,
        c.y + (pos.getY(k) - c.y) * sc,
        c.z + (pos.getZ(k) - c.z) * sc
      );
    }
    ribbonGeo.computeVertexNormals();
    siphonGeos.push(ribbonGeo);

    const mat = new THREE.ShaderMaterial({
      vertexShader: SIPHON_VERT,
      fragmentShader: SIPHON_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: spec.phase },
        uStemCol: { value: new THREE.Color(spec.stem) },
        uNodeCol: { value: new THREE.Color(spec.node) },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    disposableMats.push(mat);

    const group = new THREE.Group();
    group.position.copy(spec.home);
    group.rotation.set(spec.tilt, spec.yaw, 0.12);
    const mesh = new THREE.Mesh(ribbonGeo, mat);
    mesh.renderOrder = 19;
    group.add(mesh);
    root.add(group);

    siphons.push({ spec, group, mat });
  }

  const tmpNorm = new THREE.Vector3();

  return {
    root,
    update(dt, elapsed) {
      // Gently pulse & drift all bioluminescent medusae while staying clear of SDF rock walls
      for (let i = 0; i < jellies.length; i++) {
        const j = jellies[i];
        const sp = j.spec;
        j.bellMat.uniforms.uTime.value = elapsed;

        const orb = elapsed * 0.14 + sp.phase;
        // Subtle biological propulsion heave synchronized to bell contraction
        const surge = Math.sin(elapsed * sp.freq + sp.phase - 0.65) * 0.24;
        const tx = sp.home.x + Math.cos(orb) * sp.radius;
        const ty = sp.home.y + Math.sin(orb * 0.72) * (sp.radius * 0.62) + surge;
        const tz = sp.home.z + Math.sin(orb * 0.88) * (sp.radius * 0.82);
        j.pos.set(tx, ty, tz);

        if (sdfParams) {
          const d = mapSDF(j.pos.x, j.pos.y, j.pos.z, sdfParams);
          if (d < 2.2) {
            calcSDFNormal(j.pos.x, j.pos.y, j.pos.z, tmpNorm, sdfParams);
            j.pos.addScaledVector(tmpNorm, 2.2 - d);
          }
        }

        j.group.position.copy(j.pos);
        // Organic gentle pelagic lean in drift direction
        j.group.rotation.set(
          Math.sin(orb * 0.8 + sp.phase) * 0.22,
          orb * 0.35,
          Math.cos(orb * 0.7) * 0.24
        );
      }

      // Gently glide all bioluminescent siphonophore chains on slow abyssal currents
      for (let i = 0; i < siphons.length; i++) {
        const s = siphons[i];
        const sp = s.spec;
        s.mat.uniforms.uTime.value = elapsed;
        const t = elapsed * 0.11 + sp.phase;
        s.group.position.set(
          sp.home.x + Math.sin(t) * 1.4,
          sp.home.y + Math.cos(t * 0.85) * 0.85,
          sp.home.z + Math.cos(t * 0.7) * 1.1
        );
        s.group.rotation.y = sp.yaw + Math.sin(t * 0.6) * 0.18;
      }
    },
    dispose() {
      scene.remove(root);
      bellGeo.dispose();
      gonadGeo.dispose();
      tentacleGeos.forEach((g) => g.dispose());
      siphonGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
