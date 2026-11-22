// REDLINE UNDERGROUND — Cassette No. 17
// Closed ~2.15 km Wet-Neon City Street Circuit, Glossy Wet Midnight Asphalt Shader,
// Animated Neon Chevron Turn-Barrier Walls, Elevated Overpass Deck, Start/Finish Gantry,
// and Illuminated Steel-Ribbed Sub-Harbor Tunnel.

import * as THREE from 'three';

export const ROAD_HALF_WIDTH = 11.5; // 23m wide 4-lane downtown boulevard
export const TRACK_SAMPLES = 760;
export const MAX_UNDERGLOWS = 6;

// Control points carefully laid out for a smooth, zero-self-intersection ~2.15 km closed loop:
// Downtown Start/Finish Straight -> Chinatown Turn 1 -> Skyway Overpass (+13.5m) ->
// Dockside S-Chicane & Drift Hairpin -> Illuminated Sub-Harbor Tunnel -> Final Sweeper
const RAW_CONTROL_POINTS = [
  new THREE.Vector3(-265,  0.0,  155), // 0: Final corner exit onto Start/Finish straight
  new THREE.Vector3(-265,  0.0,   35), // 1: Start/Finish gantry & grid
  new THREE.Vector3(-265,  0.0, -115), // 2: High-speed downtown straight end
  new THREE.Vector3(-232,  0.4, -245), // 3: Turn 1 Chinatown sweeping right
  new THREE.Vector3(-108,  2.2, -300), // 4: Mid-Town fast apex -> begins ramp
  new THREE.Vector3(  25,  7.8, -258), // 5: Skyway Overpass climb
  new THREE.Vector3( 162, 13.6, -280), // 6: Skyway Overpass crest
  new THREE.Vector3( 288, 12.6, -208), // 7: Elevated high-speed sweeper
  new THREE.Vector3( 322,  6.2,  -72), // 8: Overpass descent ramp
  new THREE.Vector3( 238,  0.8,   35), // 9: Dockside S-chicane left apex
  new THREE.Vector3( 318,  0.0,  150), // 10: Dockside wide outer swing
  new THREE.Vector3( 248,  0.0,  275), // 11: Dockside Drift Hairpin apex
  new THREE.Vector3( 112,  0.0,  228), // 12: Hairpin exit -> Tunnel approach
  new THREE.Vector3(   4, -2.6,  272), // 13: Sub-Harbor Tunnel entry
  new THREE.Vector3(-118, -3.6,  282), // 14: Sub-Harbor Tunnel deep sweep
  new THREE.Vector3(-228, -1.6,  246), // 15: Sub-Harbor Tunnel exit ramp
];

const UP_WORLD = new THREE.Vector3(0, 1, 0);

function buildTrackData() {
  const curve = new THREE.CatmullRomCurve3(RAW_CONTROL_POINTS, true, 'centripetal', 0.5);
  const totalLength = curve.getLength();

  const samples = [];
  const rawCurv = new Float32Array(TRACK_SAMPLES);

  // Pass 1: uniform arc-length positions & horizontal frames
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const u = i / TRACK_SAMPLES;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const rightFlat = new THREE.Vector3().crossVectors(tangent, UP_WORLD).normalize();
    const upFlat = new THREE.Vector3().crossVectors(rightFlat, tangent).normalize();
    samples.push({
      index: i,
      u,
      dist: u * totalLength,
      pos,
      tangent,
      right: rightFlat,
      up: upFlat,
      curvature: 0,
      bank: 0,
      halfWidth: ROAD_HALF_WIDTH,
      isTunnel: false,
      isOverpass: false,
      zone: 'downtown'
    });
  }

  // Pass 2: signed horizontal curvature (positive = right turn, negative = left turn)
  const ds = totalLength / TRACK_SAMPLES;
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const prev = samples[(i - 2 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = samples[(i + 2) % TRACK_SAMPLES];
    const dt = new THREE.Vector3().subVectors(next.tangent, prev.tangent).divideScalar(4 * ds);
    rawCurv[i] = dt.dot(samples[i].right);
  }

  // Smooth curvature over a 9-sample window for clean banking & chevron detection
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    let sum = 0;
    for (let k = -4; k <= 4; k++) {
      sum += rawCurv[(i + k + TRACK_SAMPLES) % TRACK_SAMPLES];
    }
    const c = sum / 9;
    const s = samples[i];
    s.curvature = c;

    // Zone classification by arc fraction u
    // Tunnel spans roughly control points 13..15 (u ~ 0.745 .. 0.915)
    // Overpass spans elevated section where pos.y > 4.2m
    const inTunnel = s.u >= 0.745 && s.u <= 0.912;
    const onOverpass = !inTunnel && s.pos.y >= 4.2;
    s.isTunnel = inTunnel;
    s.isOverpass = onOverpass;
    if (inTunnel) s.zone = 'tunnel';
    else if (onOverpass) s.zone = 'overpass';
    else if (s.u >= 0.57 && s.u <= 0.72) s.zone = 'hairpin';
    else if (s.u >= 0.14 && s.u <= 0.28) s.zone = 'chinatown';
    else s.zone = 'downtown';

    // Gentle authentic road banking into corners (up to ~8.5 deg, toned down in tunnel)
    const maxBank = inTunnel ? 0.065 : 0.145;
    const bank = THREE.MathUtils.clamp(-c * 14.5, -maxBank, maxBank);
    s.bank = bank;

    // Rotate right & up around tangent by bank angle
    const cosB = Math.cos(bank);
    const sinB = Math.sin(bank);
    const r0 = s.right.clone();
    const u0 = s.up.clone();
    s.right.copy(r0).multiplyScalar(cosB).addScaledVector(u0, sinB).normalize();
    s.up.copy(u0).multiplyScalar(cosB).addScaledVector(r0, -sinB).normalize();
  }

  // Locate start/finish line exact distance (near control point 1: x=-265, z=35)
  let startDist = 0;
  let bestStartD2 = Infinity;
  const startTarget = RAW_CONTROL_POINTS[1];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const d2 = samples[i].pos.distanceToSquared(startTarget);
    if (d2 < bestStartD2) {
      bestStartD2 = d2;
      startDist = samples[i].dist;
    }
  }

  function wrapDist(dist) {
    let d = dist % totalLength;
    if (d < 0) d += totalLength;
    return d;
  }

  function sampleAtDist(dist, out = {}) {
    const d = wrapDist(dist);
    const fIdx = (d / totalLength) * TRACK_SAMPLES;
    const i0 = Math.floor(fIdx) % TRACK_SAMPLES;
    const i1 = (i0 + 1) % TRACK_SAMPLES;
    const alpha = fIdx - Math.floor(fIdx);
    const a = samples[i0];
    const b = samples[i1];

    if (!out.pos) out.pos = new THREE.Vector3();
    if (!out.tangent) out.tangent = new THREE.Vector3();
    if (!out.right) out.right = new THREE.Vector3();
    if (!out.up) out.up = new THREE.Vector3();

    out.pos.lerpVectors(a.pos, b.pos, alpha);
    out.tangent.lerpVectors(a.tangent, b.tangent, alpha).normalize();
    out.right.lerpVectors(a.right, b.right, alpha).normalize();
    out.up.crossVectors(out.right, out.tangent).normalize();
    out.dist = d;
    out.u = d / totalLength;
    out.curvature = a.curvature + (b.curvature - a.curvature) * alpha;
    out.bank = a.bank + (b.bank - a.bank) * alpha;
    out.halfWidth = ROAD_HALF_WIDTH;
    out.isTunnel = alpha < 0.5 ? a.isTunnel : b.isTunnel;
    out.isOverpass = alpha < 0.5 ? a.isOverpass : b.isOverpass;
    out.zone = alpha < 0.5 ? a.zone : b.zone;
    return out;
  }

  // Fast local-window spline projection with global fallback
  const _tmpDiff = new THREE.Vector3();
  function projectWorldToTrack(worldPos, hintDist = null, out = {}) {
    let bestIdx = 0;
    let bestD2 = Infinity;

    if (hintDist !== null && Number.isFinite(hintDist)) {
      const centerIdx = Math.floor((wrapDist(hintDist) / totalLength) * TRACK_SAMPLES) % TRACK_SAMPLES;
      const win = 24;
      for (let k = -win; k <= win; k++) {
        const idx = (centerIdx + k + TRACK_SAMPLES) % TRACK_SAMPLES;
        const p = samples[idx].pos;
        const dx = worldPos.x - p.x;
        const dz = worldPos.z - p.z;
        const dy = (worldPos.y - p.y) * 0.5;
        const d2 = dx * dx + dz * dz + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
    }

    // Fallback global scan if far from hint
    if (bestD2 > 2200) {
      bestD2 = Infinity;
      for (let i = 0; i < TRACK_SAMPLES; i++) {
        const p = samples[i].pos;
        const dx = worldPos.x - p.x;
        const dz = worldPos.z - p.z;
        const dy = (worldPos.y - p.y) * 0.45;
        const d2 = dx * dx + dz * dz + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
    }

    const base = samples[bestIdx];
    _tmpDiff.subVectors(worldPos, base.pos);
    const along = _tmpDiff.dot(base.tangent);
    const refinedDist = wrapDist(base.dist + along);
    sampleAtDist(refinedDist, out);

    _tmpDiff.subVectors(worldPos, out.pos);
    out.lateral = _tmpDiff.dot(out.right);
    out.vertical = _tmpDiff.dot(out.up);
    return out;
  }

  // Distance check helper for city building clearance
  function minDistanceToTrackXZ(x, z) {
    let minD2 = Infinity;
    for (let i = 0; i < TRACK_SAMPLES; i += 2) {
      const p = samples[i].pos;
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    return Math.sqrt(minD2);
  }

  return {
    curve,
    samples,
    totalLength,
    startDist,
    halfWidth: ROAD_HALF_WIDTH,
    wrapDist,
    sampleAtDist,
    projectWorldToTrack,
    minDistanceToTrackXZ
  };
}

// --- Glossy Wet Midnight Asphalt Material (Custom GLSL) ---
function createWetAsphaltMaterial(startDist, totalLength) {
  const glowPos = [];
  const glowColor = [];
  for (let i = 0; i < MAX_UNDERGLOWS; i++) {
    glowPos.push(new THREE.Vector4(0, -100, 0, 1.0));
    glowColor.push(new THREE.Vector4(0, 0, 0, 0.0));
  }

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStartDist: { value: startDist },
      uTotalLength: { value: totalLength },
      uGlowPos: { value: glowPos },
      uGlowColor: { value: glowColor },
      uHeadPos: { value: new THREE.Vector3(0, 1, 0) },
      uHeadDir: { value: new THREE.Vector3(0, 0, -1) },
      uHeadRight: { value: new THREE.Vector3(1, 0, 0) },
      uFogColor: { value: new THREE.Color(0x060a16) },
      uFogDensity: { value: 0.00245 },
      uNitroBoost: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aCurvature;
      attribute float aTunnel;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vRoadUv; // x = across [-1.05..1.05], y = longitudinal meters
      varying float vCurvature;
      varying float vTunnel;

      void main() {
        vRoadUv = uv;
        vCurvature = aCurvature;
        vTunnel = aTunnel;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      #define MAX_GLOWS ${MAX_UNDERGLOWS}

      uniform float uTime;
      uniform float uStartDist;
      uniform float uTotalLength;
      uniform vec4 uGlowPos[MAX_GLOWS];
      uniform vec4 uGlowColor[MAX_GLOWS];
      uniform vec3 uHeadPos;
      uniform vec3 uHeadDir;
      uniform vec3 uHeadRight;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uNitroBoost;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vRoadUv;
      varying float vCurvature;
      varying float vTunnel;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.04;
          a *= 0.5;
        }
        return v;
      }

      // Animated circular raindrop ripples in standing puddles
      vec2 rainRipples(vec2 p, float t) {
        vec2 grad = vec2(0.0);
        for (int i = 0; i < 2; i++) {
          float sc = i == 0 ? 1.45 : 2.35;
          vec2 uv = p * sc;
          vec2 id = floor(uv);
          vec2 gv = fract(uv) - 0.5;
          float rnd = hash21(id + float(i) * 17.3);
          float phase = fract(t * (0.95 + rnd * 0.55) + rnd);
          vec2 c = (vec2(hash21(id + 3.1), hash21(id + 9.7)) - 0.5) * 0.52;
          vec2 d = gv - c;
          float dist = length(d) + 1e-4;
          float ring = sin((dist - phase * 0.44) * 44.0) * exp(-dist * 7.5) * (1.0 - phase);
          grad += (d / dist) * ring * 0.055;
        }
        return grad;
      }

      void main() {
        float x = vRoadUv.x; // -1..1 across tarmac, outside is curb shoulder
        float s = vRoadUv.y; // longitudinal distance in meters
        float absX = abs(x);

        // Micro asphalt grain & FBM wet puddles (dryer inside covered tunnel, extra glossy outdoors)
        float grain = vnoise(vWorldPos.xz * 2.8) * 0.6 + vnoise(vWorldPos.xz * 9.5) * 0.4;
        float puddleNoise = fbm(vec2(x * 3.1, s * 0.048) + vec2(3.7, 1.9));
        float wheelTracks = exp(-pow((absX - 0.24) * 5.2, 2.0)) + exp(-pow((absX - 0.68) * 5.2, 2.0));
        float puddleRaw = puddleNoise + wheelTracks * 0.14 - vTunnel * 0.24;
        float puddle = smoothstep(0.47, 0.66, puddleRaw);
        float wetness = mix(0.46, 0.96, puddle) * mix(1.0, 0.72, vTunnel);

        // Base deep obsidian-black wet tarmac albedo (rich nocturnal contrast, zero washed-out blue)
        vec3 baseCol = mix(vec3(0.015, 0.018, 0.026), vec3(0.007, 0.009, 0.014), puddle);
        baseCol *= (0.84 + grain * 0.30);

        // --- Crisp Street Markings ---
        // Double amber center lines
        float centerDouble = smoothstep(0.017, 0.008, abs(absX - 0.024));
        vec3 paintCol = vec3(0.95, 0.60, 0.12);
        float paintMask = centerDouble * 0.88;

        // Dashed white lane dividers at x = +/- 0.48
        float dashPattern = step(0.48, fract(s * 0.085));
        float laneDash = smoothstep(0.015, 0.007, abs(absX - 0.48)) * dashPattern;
        paintCol = mix(paintCol, vec3(0.84, 0.90, 0.98), laneDash);
        paintMask = max(paintMask, laneDash * 0.78);

        // Crisp solid white road-edge shoulder lines
        float edgeLine = smoothstep(0.018, 0.008, abs(absX - 0.91));
        paintCol = mix(paintCol, vec3(0.86, 0.92, 1.0), edgeLine);
        paintMask = max(paintMask, edgeLine * 0.86);

        // Painted apex drift curbs on sharp corners (neon-accented red/cyan/white)
        float sharpCurve = smoothstep(0.0042, 0.0095, abs(vCurvature));
        float onCurb = smoothstep(0.94, 0.97, absX);
        float curbStripe = step(0.5, fract(s * 0.28));
        vec3 curbCol = mix(vec3(0.92, 0.12, 0.26), vec3(0.92, 0.95, 1.0), curbStripe);
        // Subtle glowing accent strip on sharp corners
        float apexAccent = onCurb * sharpCurve;
        baseCol = mix(baseCol, curbCol * 0.72, onCurb * (0.45 + 0.55 * sharpCurve));

        // Start / Finish checkered grid band
        float dStart = abs(mod(s - uStartDist + uTotalLength * 0.5, uTotalLength) - uTotalLength * 0.5);
        if (dStart < 3.4 && absX < 0.90) {
          float cx = floor((x + 1.0) * 10.0);
          float cz = floor((s - uStartDist) * 1.15);
          float chk = mod(cx + cz, 2.0);
          vec3 chkCol = mix(vec3(0.03), vec3(0.92, 0.96, 1.0), chk);
          baseCol = mix(baseCol, chkCol * 0.78, smoothstep(3.4, 2.8, dStart));
        }
        // Subtle glowing cyan start line laser bar
        float startLaser = smoothstep(0.24, 0.03, dStart) * step(absX, 0.92);

        // Apply weathered road paint
        float paintWear = 0.76 + 0.24 * grain;
        baseCol = mix(baseCol, paintCol * 0.64, paintMask * paintWear);

        // --- Perturbed Wet Normal (Asphalt Micro-Bump + Rain Ripples) ---
        vec3 N = normalize(vWorldNormal);
        float eps = 0.15;
        float g1 = vnoise(vWorldPos.xz * 4.2);
        float g2 = vnoise((vWorldPos.xz + vec2(eps, 0.0)) * 4.2);
        float g3 = vnoise((vWorldPos.xz + vec2(0.0, eps)) * 4.2);
        vec2 microGrad = vec2(g2 - g1, g3 - g1) * (1.0 - puddle * 0.82) * 0.18;
        vec2 ripGrad = rainRipples(vWorldPos.xz * 0.72, uTime) * puddle * (1.0 - vTunnel);
        N = normalize(N + vec3(microGrad.x + ripGrad.x, 0.0, microGrad.y + ripGrad.y));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = max(dot(N, V), 0.001);
        float fresnel = pow(1.0 - NdotV, 4.0);

        // --- Ambient Midnight Sky + City Neon Puddle Reflections ---
        vec3 skyRefl = mix(vec3(0.015, 0.028, 0.068), vec3(0.045, 0.088, 0.175), fresnel);

        // Periodic roadside neon skyscraper & streetlight reflection streaks in wet tarmac
        // Creates unmistakable NFS Underground glossy wet street ribbons!
        float lampPhase = fract(s / 34.0);
        float lampDist = abs(lampPhase - 0.5) * 34.0;
        float lampPool = exp(-lampDist * lampDist * 0.018);
        float lampSpec = exp(-lampDist * lampDist * 0.065) * (0.28 + 0.72 * puddle);
        float sideBias = smoothstep(0.18, 0.94, absX);

        // Alternating cool cyan / sodium amber / magenta urban bounce along the circuit
        float blockId = floor(s / 34.0);
        float neonPick = hash21(vec2(blockId, sign(x) * 3.1 + 7.0));
        vec3 cityNeonCol = neonPick < 0.40
          ? vec3(0.08, 0.68, 1.0)    // electric cyan
          : (neonPick < 0.78
            ? vec3(1.0, 0.48, 0.14)  // warm sodium amber
            : vec3(0.95, 0.14, 0.62)); // midnight magenta

        // Stretched vertical wet reflection ribbons along view direction
        float streakNoise = vnoise(vec2(x * 9.5, s * 0.032 + vWorldPos.x * 0.008));
        float wetMirror = mix(0.10, 0.92, puddle) * (0.24 + 0.76 * fresnel);

        vec3 col = baseCol * (0.68 + 0.55 * lampPool * (1.0 - vTunnel));
        // Roadway wet sky reflection (dark obsidian puddles reflecting stormy indigo sky)
        col += skyRefl * wetness * (0.18 + 0.55 * fresnel);
        // Periodic streetlight puddles & crisp neon facade mirror bounce
        col += cityNeonCol * sideBias * lampSpec * wetMirror * 0.52 * (1.0 - vTunnel);
        col += cityNeonCol * (0.08 + 0.34 * streakNoise) * sideBias * wetMirror * 0.18 * (1.0 - vTunnel);

        // Overhead tunnel strip reflections (crisp rhythmic cool-white & amber bars!)
        if (vTunnel > 0.01) {
          float tunBay = fract(s / 14.0);
          float stripD = abs(tunBay - 0.5);
          float stripGlow = exp(-stripD * stripD * 42.0);
          float centerRefl = exp(-pow(x * 1.45, 2.0));
          float sideRefl = exp(-pow((absX - 0.82) * 5.0, 2.0));
          vec3 tunLight = mix(vec3(0.55, 0.85, 1.0), vec3(1.0, 0.62, 0.22), step(0.5, fract(floor(s / 14.0) * 0.5)));
          col += tunLight * stripGlow * (0.26 + 0.74 * wetMirror) * (centerRefl * 0.52 + sideRefl * 0.38) * vTunnel;
          col += baseCol * stripGlow * 1.15 * vTunnel;
        }

        // Start/finish laser accent (kept controlled for crisp bloom)
        col += vec3(0.15, 0.95, 1.25) * startLaser * 0.85;
        // Subtle apex curb sheen
        col += vec3(0.45, 0.08, 0.18) * apexAccent * 0.25;

        // --- Real-Time Dual Headlight Beam Projection on Wet Asphalt ---
        vec3 toFrag = vWorldPos - uHeadPos;
        float fwd = dot(toFrag, uHeadDir);
        if (fwd > 0.5 && fwd < 96.0) {
          float lat = dot(toFrag, uHeadRight);
          float spread = 2.6 + fwd * 0.26;
          float beamL = exp(-pow((lat + 0.72) / (spread * 0.52), 2.0));
          float beamR = exp(-pow((lat - 0.72) / (spread * 0.52), 2.0));
          float beam = clamp(beamL + beamR, 0.0, 1.35);
          float atten = smoothstep(96.0, 8.0, fwd) * smoothstep(0.5, 4.0, fwd);
          vec3 headLightCol = vec3(0.82, 0.92, 1.08);
          // Diffuse + wet specular forward gleam
          col += (baseCol * 3.4 + vec3(0.09, 0.11, 0.14) * wetness) * headLightCol * beam * atten * 0.95;
          // Crisp lane paint retro-reflection in headlights
          col += paintCol * paintMask * beam * atten * 0.82;
        }

        // --- Real-Time Racer Neon Underglow & Taillight Puddle Projection ---
        for (int i = 0; i < MAX_GLOWS; i++) {
          vec4 gc = uGlowColor[i];
          if (gc.a <= 0.001) continue;
          vec4 gp = uGlowPos[i];
          vec3 delta = vWorldPos - gp.xyz;
          float d2 = delta.x * delta.x + delta.z * delta.z + delta.y * delta.y * 6.0;
          float rad2 = max(gp.w * gp.w, 1.0);
          // Tight crisp underbody pool hugging chassis footprint + subtle wet puddle mirror bleed
          float core = exp(-d2 / (rad2 * 0.36));
          float halo = exp(-d2 / (rad2 * 1.45));
          float wetMirrorGlow = (0.28 + 0.72 * puddle) * (0.55 + 0.45 * fresnel);
          col += gc.rgb * gc.a * (core * 0.88 + halo * 0.26 * wetMirrorGlow);
        }

        // Slight cool cyan energy tint on road sheen during N2O surge
        col += vec3(0.02, 0.06, 0.10) * uNitroBoost * fresnel * wetness;

        // Exponential Midnight Urban Fog
        float viewDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(viewDist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

// --- Build Main Road Ribbon + Raised Sidewalk Curbs & Highway Guardrails ---
function buildRoadMeshes(track, asphaltMat) {
  const group = new THREE.Group();
  const N = track.samples.length;
  const cols = 10; // smooth camber across 23m width
  const widthPlusCurb = track.halfWidth + 0.95;

  const positions = [];
  const normals = [];
  const uvs = [];
  const curvatures = [];
  const tunnels = [];
  const indices = [];

  for (let i = 0; i <= N; i++) {
    const s = track.samples[i % N];
    const dist = i === N ? track.totalLength : s.dist;

    for (let j = 0; j <= cols; j++) {
      const frac = (j / cols) * 2 - 1; // -1..1
      const lat = frac * widthPlusCurb;
      // Slight road crown in middle, subtle step up at outer curb lip
      const absF = Math.abs(frac);
      let h = (1 - frac * frac) * 0.08;
      if (absF > 0.92) {
        h += ((absF - 0.92) / 0.08) * 0.22;
      }

      const px = s.pos.x + s.right.x * lat + s.up.x * h;
      const py = s.pos.y + s.right.y * lat + s.up.y * h;
      const pz = s.pos.z + s.right.z * lat + s.up.z * h;

      positions.push(px, py, pz);
      normals.push(s.up.x, s.up.y, s.up.z);
      uvs.push(frac * (widthPlusCurb / track.halfWidth), dist);
      curvatures.push(s.curvature);
      tunnels.push(s.isTunnel ? 1.0 : 0.0);
    }
  }

  const stride = cols + 1;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setAttribute('aCurvature', new THREE.Float32BufferAttribute(curvatures, 1));
  roadGeo.setAttribute('aTunnel', new THREE.Float32BufferAttribute(tunnels, 1));
  roadGeo.setIndex(indices);

  const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
  roadMesh.frustumCulled = false;
  group.add(roadMesh);

  // --- Side Concrete Barriers / Overpass Deck Underside & Brushed Steel Guardrails ---
  const railPos = [];
  const railNorm = [];
  const railIdx = [];
  let rVert = 0;

  const deckPos = [];
  const deckNorm = [];
  const deckIdx = [];
  let dVert = 0;

  const railOffset = track.halfWidth + 0.92;
  const railH = 1.02;
  const railThick = 0.55;

  function addSideBarrier(sideSign) {
    const baseVert = rVert;
    const latIn = sideSign * railOffset;
    const latOut = sideSign * (railOffset + railThick);
    const profiles = [
      [latIn, 0.0, -sideSign, 0],
      [latIn, railH, -sideSign, 0],
      [latOut, railH, 0, 1],
      [latOut, 0.0, sideSign, 0]
    ];

    for (let i = 0; i <= N; i++) {
      const s = track.samples[i % N];
      for (let p = 0; p < 4; p++) {
        const [lat, h, nxS, nyS] = profiles[p];
        const px = s.pos.x + s.right.x * lat + s.up.x * h;
        const py = s.pos.y + s.right.y * lat + s.up.y * h;
        const pz = s.pos.z + s.right.z * lat + s.up.z * h;
        railPos.push(px, py, pz);
        const nx = s.right.x * nxS + s.up.x * nyS;
        const ny = s.right.y * nxS + s.up.y * nyS;
        const nz = s.right.z * nxS + s.up.z * nyS;
        railNorm.push(nx, ny, nz);
        rVert++;
      }
    }

    for (let i = 0; i < N; i++) {
      const row0 = baseVert + i * 4;
      const row1 = baseVert + (i + 1) * 4;
      for (let p = 0; p < 3; p++) {
        const a = row0 + p;
        const b = row1 + p;
        const c = row1 + p + 1;
        const d = row0 + p + 1;
        if (sideSign > 0) {
          railIdx.push(a, d, b, b, d, c);
        } else {
          railIdx.push(a, b, d, b, c, d);
        }
      }
    }
  }

  addSideBarrier(-1);
  addSideBarrier(1);

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNorm, 3));
  railGeo.setIndex(railIdx);

  const railMat = new THREE.MeshStandardMaterial({
    color: 0x263042,
    roughness: 0.42,
    metalness: 0.55
  });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  railMesh.frustumCulled = false;
  group.add(railMesh);

  // Subtle glowing safety reflector strip along both barriers
  const stripPos = [];
  const stripIdx = [];
  let sVert = 0;
  function addSafetyStrip(sideSign) {
    const baseV = sVert;
    const lat = sideSign * (railOffset - 0.04);
    for (let i = 0; i <= N; i++) {
      const s = track.samples[i % N];
      for (let k = 0; k < 2; k++) {
        const h = k === 0 ? 0.58 : 0.70;
        stripPos.push(
          s.pos.x + s.right.x * lat + s.up.x * h,
          s.pos.y + s.right.y * lat + s.up.y * h,
          s.pos.z + s.right.z * lat + s.up.z * h
        );
        sVert++;
      }
    }
    for (let i = 0; i < N; i++) {
      const a = baseV + i * 2;
      const b = baseV + (i + 1) * 2;
      if (sideSign > 0) {
        stripIdx.push(a, b, a + 1, b, b + 1, a + 1);
      } else {
        stripIdx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  addSafetyStrip(-1);
  addSafetyStrip(1);
  const stripGeo = new THREE.BufferGeometry();
  stripGeo.setAttribute('position', new THREE.Float32BufferAttribute(stripPos, 3));
  stripGeo.setIndex(stripIdx);
  const stripMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.32, 0.72, 1.05),
    side: THREE.DoubleSide
  });
  group.add(new THREE.Mesh(stripGeo, stripMat));

  // Elevated Overpass Concrete Deck Slab Underside (so overpass looks thick & architectural)
  const deckW = railOffset + railThick;
  const deckDepth = 1.65;
  for (let i = 0; i <= N; i++) {
    const s = track.samples[i % N];
    const pts = [
      [-deckW, 0.0],
      [-deckW * 0.85, -deckDepth],
      [ deckW * 0.85, -deckDepth],
      [ deckW, 0.0]
    ];
    for (let p = 0; p < 4; p++) {
      const [lat, h] = pts[p];
      deckPos.push(
        s.pos.x + s.right.x * lat + s.up.x * h,
        s.pos.y + s.right.y * lat + s.up.y * h,
        s.pos.z + s.right.z * lat + s.up.z * h
      );
      deckNorm.push(0, -1, 0);
      dVert++;
    }
  }
  for (let i = 0; i < N; i++) {
    const r0 = i * 4;
    const r1 = (i + 1) * 4;
    for (let p = 0; p < 3; p++) {
      deckIdx.push(r0 + p, r1 + p, r0 + p + 1, r1 + p, r1 + p + 1, r0 + p + 1);
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
  deckGeo.setAttribute('normal', new THREE.Float32BufferAttribute(deckNorm, 3));
  deckGeo.setIndex(deckIdx);
  deckGeo.computeVertexNormals();
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x18202e,
    roughness: 0.78,
    metalness: 0.2
  });
  group.add(new THREE.Mesh(deckGeo, deckMat));

  return group;
}

// --- Glowing Animated Neon Chevron Turn-Barrier Walls (Classic NFS Underground Signature!) ---
function buildNeonChevronBarriers(track) {
  const N = track.samples.length;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  let vCount = 0;

  // Identify continuous corner runs where |curvature| exceeds threshold
  const curvThresh = 0.0044;
  let i = 0;
  let runIdx = 0;
  while (i < N) {
    const s = track.samples[i];
    if (!s.isTunnel && Math.abs(s.curvature) >= curvThresh) {
      const sign = Math.sign(s.curvature); // + = right turn -> outside barrier is on LEFT (-1)
      let j = i;
      while (j < N && !track.samples[j].isTunnel && Math.abs(track.samples[j].curvature) >= curvThresh * 0.75 && Math.sign(track.samples[j].curvature) === sign) {
        j++;
      }
      if (j - i >= 6) {
        // Place glowing holographic chevron wall on the OUTSIDE of the corner
        const outsideSide = -sign;
        const lat = outsideSide * (track.halfWidth + 0.72);
        const h0 = 0.92;
        const h1 = 3.65;
        // Alternate iconic NFS Underground Cyan & Warm Amber/Magenta per corner
        const palette = [
          new THREE.Color(0.06, 0.95, 1.38),  // Electric Cyan
          new THREE.Color(1.38, 0.56, 0.08),  // Street Amber
          new THREE.Color(1.32, 0.14, 0.78),  // Hot Magenta
        ];
        const col = palette[runIdx % palette.length];
        runIdx++;

        const startV = vCount;
        let runDist = 0;
        for (let k = i; k <= j; k++) {
          const sm = track.samples[k % N];
          if (k > i) {
            runDist += sm.pos.distanceTo(track.samples[(k - 1) % N].pos);
          }
          // UV.x runs along the barrier in direction of turn arrow
          const uCoord = runDist * 0.24 * (sign > 0 ? 1.0 : -1.0);
          const p0x = sm.pos.x + sm.right.x * lat + sm.up.x * h0;
          const p0y = sm.pos.y + sm.right.y * lat + sm.up.y * h0;
          const p0z = sm.pos.z + sm.right.z * lat + sm.up.z * h0;

          const p1x = sm.pos.x + sm.right.x * lat + sm.up.x * h1;
          const p1y = sm.pos.y + sm.right.y * lat + sm.up.y * h1;
          const p1z = sm.pos.z + sm.right.z * lat + sm.up.z * h1;

          positions.push(p0x, p0y, p0z, p1x, p1y, p1z);
          uvs.push(uCoord, 0, uCoord, 1);
          colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
          vCount += 2;
        }

        const segs = j - i;
        for (let k = 0; k < segs; k++) {
          const a = startV + k * 2;
          const b = startV + (k + 1) * 2;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      i = j + 2;
    } else {
      i++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0x060a16) },
      uFogDensity: { value: 0.00245 }
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vDist;
      void main() {
        vUv = uv;
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vDist;

      void main() {
        // Scrolling crisp >>> chevron arrows!
        float dir = sign(vUv.x == 0.0 ? 1.0 : vUv.x);
        float scrollU = abs(vUv.x) - uTime * 2.4;
        float yCenter = abs(vUv.y - 0.5) * 2.0; // 0 at center, 1 at top/bottom

        // Chevron triangle wave
        float chevCoord = fract(scrollU - yCenter * 0.42);
        float arrow = smoothstep(0.16, 0.24, chevCoord) * smoothstep(0.60, 0.52, chevCoord);
        // Secondary thinner trailing arrow
        float trailCoord = fract(scrollU - yCenter * 0.42 + 0.26);
        float arrow2 = smoothstep(0.18, 0.24, trailCoord) * smoothstep(0.36, 0.30, trailCoord) * 0.52;

        // Horizontal crisp top & bottom neon rail borders
        float topBar = smoothstep(0.88, 0.96, vUv.y);
        float botBar = smoothstep(0.12, 0.04, vUv.y);
        float scan = 0.85 + 0.15 * sin(vUv.y * 65.0 - uTime * 8.0);

        // Distance fade so distant turns stay subtle and never create clutter
        float distFade = exp(-pow(vDist * uFogDensity * 1.15, 2.0));
        float verticalMask = smoothstep(1.0, 0.88, yCenter);

        float alpha = (arrow * 0.78 + arrow2 + (topBar + botBar) * 0.55) * scan * distFade;
        // Subtle holographic backing fill
        alpha += 0.09 * verticalMask * distFade;

        // Keep HDR intensity calibrated cleanly (~1.15-1.35) so selective bloom is razor crisp
        vec3 col = vColor * (0.72 + arrow * 0.42 + (topBar + botBar) * 0.32);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, material: mat };
}

// --- Illuminated Steel-Ribbed Sub-Harbor Tunnel ---
function buildSteelRibbedTunnel(track) {
  const group = new THREE.Group();
  const N = track.samples.length;

  // Find tunnel sample range
  const tunnelIndices = [];
  for (let i = 0; i < N; i++) {
    if (track.samples[i].isTunnel) tunnelIndices.push(i);
  }
  if (tunnelIndices.length < 4) return group;

  const startIdx = tunnelIndices[0];
  const endIdx = tunnelIndices[tunnelIndices.length - 1];
  const archW = track.halfWidth + 1.45;
  const archH = 9.4;
  const archSegs = 14;

  // 1. Vaulted Tunnel Shell (dark wet concrete + illuminated recessed tile lower walls)
  const shellPos = [];
  const shellNorm = [];
  const shellUv = [];
  const shellIdx = [];

  for (let k = 0; k < tunnelIndices.length; k++) {
    const s = track.samples[tunnelIndices[k]];
    const dist = s.dist;
    for (let a = 0; a <= archSegs; a++) {
      const theta = (a / archSegs) * Math.PI; // 0 = right base -> PI = left base
      const lat = Math.cos(theta) * archW;
      const h = Math.sin(theta) * archH;

      shellPos.push(
        s.pos.x + s.right.x * lat + s.up.x * h,
        s.pos.y + s.right.y * lat + s.up.y * h,
        s.pos.z + s.right.z * lat + s.up.z * h
      );
      // Inward-pointing normal
      const nx = -s.right.x * Math.cos(theta) - s.up.x * Math.sin(theta);
      const ny = -s.right.y * Math.cos(theta) - s.up.y * Math.sin(theta);
      const nz = -s.right.z * Math.cos(theta) - s.up.z * Math.sin(theta);
      shellNorm.push(nx, ny, nz);
      shellUv.push(a / archSegs, dist);
    }
  }

  const stride = archSegs + 1;
  for (let k = 0; k < tunnelIndices.length - 1; k++) {
    for (let a = 0; a < archSegs; a++) {
      const p0 = k * stride + a;
      const p1 = (k + 1) * stride + a;
      const p2 = (k + 1) * stride + a + 1;
      const p3 = k * stride + a + 1;
      shellIdx.push(p0, p3, p1, p1, p3, p2);
    }
  }

  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(shellPos, 3));
  shellGeo.setAttribute('normal', new THREE.Float32BufferAttribute(shellNorm, 3));
  shellGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shellUv, 2));
  shellGeo.setIndex(shellIdx);

  const shellMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uFogColor: { value: new THREE.Color(0x060a16) },
      uFogDensity: { value: 0.00245 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        float theta = vUv.x; // 0 = right wall, 0.5 = crown, 1 = left wall
        float s = vUv.y;

        // Lower reflective ceramic tile band + upper dark ribbed concrete
        float lowerBand = 1.0 - smoothstep(0.18, 0.24, min(theta, 1.0 - theta));
        float tileGrid = smoothstep(0.06, 0.12, fract(s * 0.7)) * smoothstep(0.06, 0.12, fract(theta * 36.0));
        vec3 wallCol = mix(vec3(0.032, 0.042, 0.062), vec3(0.075, 0.095, 0.13) * (0.8 + 0.2 * tileGrid), lowerBand);

        // Rhythmic illuminated bays every 14 meters
        float bay = fract(s / 14.0);
        float bayGlow = exp(-pow((bay - 0.5) * 4.2, 2.0));
        float bayAlt = step(0.5, fract(floor(s / 14.0) * 0.5));
        vec3 lightTint = mix(vec3(0.45, 0.85, 1.15), vec3(1.12, 0.62, 0.20), bayAlt);

        // Overhead crown linear light strip (crisp HDR ~1.25)
        float crownStrip = smoothstep(0.042, 0.015, abs(theta - 0.5)) * smoothstep(0.15, 0.30, bay) * smoothstep(0.85, 0.70, bay);
        // Side safety amber/cyan wall dash markers
        float sideDash = smoothstep(0.014, 0.005, abs(min(theta, 1.0 - theta) - 0.11)) * smoothstep(0.32, 0.42, bay) * smoothstep(0.68, 0.58, bay);

        vec3 col = wallCol * (0.65 + bayGlow * 1.45) + lightTint * bayGlow * 0.16;
        col += lightTint * crownStrip * 1.18;
        col += vec3(1.18, 0.58, 0.12) * sideDash * 1.05;

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity * 0.85, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(shellGeo, shellMat));

  // 2. Structural Arched Steel I-Beam Ribs every ~14m inside tunnel
  const ribCurvePts = [];
  for (let a = 0; a <= 16; a++) {
    const theta = (a / 16) * Math.PI;
    ribCurvePts.push(new THREE.Vector3(Math.cos(theta) * (archW - 0.25), Math.sin(theta) * (archH - 0.22), 0));
  }
  const ribCurve = new THREE.CatmullRomCurve3(ribCurvePts);
  const ribGeo = new THREE.TubeGeometry(ribCurve, 22, 0.34, 6, false);
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x1b2434,
    roughness: 0.45,
    metalness: 0.78
  });

  const ribStep = 5; // every ~14m
  const ribMatrices = [];
  const mat4 = new THREE.Matrix4();
  const basis = new THREE.Matrix4();
  const negTan = new THREE.Vector3();

  for (let k = 0; k < tunnelIndices.length; k += ribStep) {
    const s = track.samples[tunnelIndices[k]];
    negTan.copy(s.tangent).negate();
    basis.makeBasis(s.right, s.up, negTan);
    mat4.copy(basis).setPosition(s.pos);
    ribMatrices.push(mat4.clone());
  }

  const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, ribMatrices.length);
  ribMatrices.forEach((m, idx) => ribInst.setMatrixAt(idx, m));
  ribInst.instanceMatrix.needsUpdate = true;
  group.add(ribInst);

  // 3. Dramatic Lit Tunnel Entrance & Exit Portals
  const portalMat = new THREE.MeshStandardMaterial({
    color: 0x141b28,
    roughness: 0.52,
    metalness: 0.65
  });
  const portalNeonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.18, 1.05, 1.38)
  });

  [startIdx, endIdx].forEach((idx, pIdx) => {
    const s = track.samples[idx];
    const portalGroup = new THREE.Group();
    negTan.copy(s.tangent).negate();
    const b = new THREE.Matrix4().makeBasis(s.right, s.up, negTan);
    portalGroup.position.copy(s.pos);
    portalGroup.quaternion.setFromRotationMatrix(b);

    // Heavy portal fascia box frame
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(archW * 2.25, 2.4, 2.2), portalMat);
    topBeam.position.set(0, archH + 0.6, 0);
    portalGroup.add(topBeam);

    const pillarGeo = new THREE.BoxGeometry(2.2, archH + 1.4, 2.4);
    const leftP = new THREE.Mesh(pillarGeo, portalMat);
    leftP.position.set(-archW - 0.6, (archH + 1.4) * 0.5, 0);
    portalGroup.add(leftP);
    const rightP = new THREE.Mesh(pillarGeo, portalMat);
    rightP.position.set(archW + 0.6, (archH + 1.4) * 0.5, 0);
    portalGroup.add(rightP);

    // Crisp neon portal halo bar (cyan on entry, electric amber on exit)
    const neonBar = new THREE.Mesh(
      new THREE.BoxGeometry(archW * 2.04, 0.24, 0.26),
      pIdx === 0 ? portalNeonMat : new THREE.MeshBasicMaterial({ color: new THREE.Color(1.32, 0.62, 0.14) })
    );
    neonBar.position.set(0, archH - 0.55, pIdx === 0 ? 1.15 : -1.15);
    portalGroup.add(neonBar);

    group.add(portalGroup);
  });

  return group;
}

// --- Start / Finish Overhead Neon Gantry with Live Countdown Lights ---
function buildStartFinishGantry(track) {
  const s = track.sampleAtDist(track.startDist);
  const gantry = new THREE.Group();
  const negTan = s.tangent.clone().negate();
  const basis = new THREE.Matrix4().makeBasis(s.right, s.up, negTan);
  gantry.position.copy(s.pos);
  gantry.quaternion.setFromRotationMatrix(basis);

  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x161d2b,
    roughness: 0.38,
    metalness: 0.82
  });

  const span = track.halfWidth * 2 + 3.2;
  const h = 9.2;

  // Twin side lattice towers
  const postGeo = new THREE.BoxGeometry(0.95, h + 1.2, 1.35);
  const postL = new THREE.Mesh(postGeo, trussMat);
  postL.position.set(-span * 0.5, (h + 1.2) * 0.5, 0);
  const postR = new THREE.Mesh(postGeo, trussMat);
  postR.position.set(span * 0.5, (h + 1.2) * 0.5, 0);
  gantry.add(postL, postR);

  // Horizontal span beam
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.2, 2.1, 1.35), trussMat);
  beam.position.set(0, h, 0);
  gantry.add(beam);

  // Procedural CanvasTexture banner: "REDLINE // UNDERGROUND"
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, c.width, c.height);

  // Neon cyan/magenta edge trim
  const grad = ctx.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0, '#00e5ff');
  grad.addColorStop(0.5, '#ff2a8a');
  grad.addColorStop(1, '#00e5ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, 12);
  ctx.fillRect(0, c.height - 12, c.width, 12);

  // Diagonal racing stripes
  ctx.fillStyle = 'rgba(0, 229, 255, 0.14)';
  for (let x = 24; x < 160; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, c.height - 18);
    ctx.lineTo(x + 14, c.height - 18);
    ctx.lineTo(x + 42, 18);
    ctx.lineTo(x + 28, 18);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 42, 138, 0.16)';
  for (let x = c.width - 170; x < c.width - 34; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, c.height - 18);
    ctx.lineTo(x + 14, c.height - 18);
    ctx.lineTo(x + 42, 18);
    ctx.lineTo(x + 28, 18);
    ctx.fill();
  }

  ctx.font = '700 84px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8f6ff';
  ctx.fillText('REDLINE // UNDERGROUND', c.width * 0.5, c.height * 0.52);

  const bannerTex = new THREE.CanvasTexture(c);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  bannerTex.anisotropy = 4;
  const bannerMat = new THREE.MeshBasicMaterial({
    map: bannerTex,
    color: new THREE.Color(1.05, 1.08, 1.15)
  });

  // Front (+Z facing oncoming drivers) and back (-Z) sign faces
  const signF = new THREE.Mesh(new THREE.PlaneGeometry(span - 1.6, 1.85), bannerMat);
  signF.position.set(0, h, 0.72);
  const signB = new THREE.Mesh(new THREE.PlaneGeometry(span - 1.6, 1.85), bannerMat);
  signB.position.set(0, h, -0.72);
  signB.rotation.y = Math.PI;
  gantry.add(signF, signB);

  // 4 Countdown Race Signal Pods suspended below beam
  const lights = [];
  const podGeo = new THREE.BoxGeometry(0.9, 0.9, 0.7);
  const bulbGeo = new THREE.CircleGeometry(0.32, 16);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 1.9;
    const pod = new THREE.Mesh(podGeo, trussMat);
    pod.position.set(x, h - 1.55, 0);
    gantry.add(pod);

    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 0.04, 0.04) });
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.set(x, h - 1.55, 0.38);
    gantry.add(bulb);
    lights.push(mat);
  }

  function setCountdownState(state) {
    // state: 'idle' | '3' | '2' | '1' | 'go'
    for (let i = 0; i < 4; i++) {
      if (state === 'go') {
        lights[i].color.setRGB(0.16, 1.38, 0.52);
      } else if (state === '1') {
        lights[i].color.setRGB(1.38, 0.68, 0.08);
      } else if (state === '2') {
        lights[i].color.setRGB(i < 3 ? 1.38 : 0.14, 0.12, 0.10);
      } else if (state === '3') {
        lights[i].color.setRGB(i < 2 ? 1.38 : 0.14, 0.12, 0.10);
      } else {
        lights[i].color.setRGB(0.12, 0.85, 1.15);
      }
    }
  }

  return { group: gantry, setCountdownState };
}

export function createUndergroundRoad(scene) {
  const track = buildTrackData();
  const root = new THREE.Group();

  const asphaltMat = createWetAsphaltMaterial(track.startDist, track.totalLength);
  const roadGroup = buildRoadMeshes(track, asphaltMat);
  const chevrons = buildNeonChevronBarriers(track);
  const tunnel = buildSteelRibbedTunnel(track);
  const gantry = buildStartFinishGantry(track);

  root.add(roadGroup);
  root.add(chevrons.mesh);
  root.add(tunnel);
  root.add(gantry.group);
  scene.add(root);

  function update(time, nitroBoost, underglows, headlight) {
    asphaltMat.uniforms.uTime.value = time;
    asphaltMat.uniforms.uNitroBoost.value = nitroBoost;
    chevrons.material.uniforms.uTime.value = time;

    if (headlight) {
      asphaltMat.uniforms.uHeadPos.value.copy(headlight.pos);
      asphaltMat.uniforms.uHeadDir.value.copy(headlight.dir);
      asphaltMat.uniforms.uHeadRight.value.copy(headlight.right);
    }

    const posArr = asphaltMat.uniforms.uGlowPos.value;
    const colArr = asphaltMat.uniforms.uGlowColor.value;
    const count = Math.min(underglows ? underglows.length : 0, MAX_UNDERGLOWS);
    for (let i = 0; i < MAX_UNDERGLOWS; i++) {
      if (i < count && underglows[i].intensity > 0.001) {
        const g = underglows[i];
        posArr[i].set(g.pos.x, g.pos.y, g.pos.z, g.radius);
        colArr[i].set(g.color.r, g.color.g, g.color.b, g.intensity);
      } else {
        colArr[i].set(0, 0, 0, 0);
      }
    }
  }

  return {
    track,
    root,
    asphaltMat,
    setCountdownState: gantry.setCountdownState,
    update
  };
}
