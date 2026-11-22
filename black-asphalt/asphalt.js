// BLACK ASPHALT: WRECKAGE — Shared Deterministic Puddle Math + Coplanar y = 0 Flooded Asphalt
// Half-Res Planar Mirror Reflections + Hash-Grid Raindrop Ripples + Tire Hydroplane Wake Rings
// + Pooled Wet Tire-Skid & Wreck Scorch Decals.
//
// CRITICAL: getPuddleFactor(x, z, wetness) in JS uses the EXACT same periodic rotated
// domain-warped FBM & viaduct crown formula as evalPuddleMask() in GLSL (zero GPU hash drift!),
// so black-mirror puddles visibly rendered on the asphalt match hydroplane physics 1:1.

import * as THREE from 'three';

export const ARENA_HALF = 74.0;
export const ARENA_CHAMFER = 118.0; // |x| + |z| <= 118
export const MAX_RIPPLES = 16;
export const MAX_CAR_LIGHTS = 10; // up to 10 dynamic ground-bounce lights (headlights/brakes/explosions)

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

// --- Shared Deterministic Puddle Field (Exact JS <-> GLSL Parity) ---
function smoothstepJS(edge0, edge1, x) {
  const t = Math.max(0.0, Math.min(1.0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3.0 - 2.0 * t);
}

/**
 * Deterministic multi-octave domain-warped puddle mask in [0, 1].
 * 0.0 = high-grip damp concrete rib; 1.0 = deep black-mirror hydroplane puddle (-45% lateral grip).
 */
export function getPuddleFactor(x, z, wetness = 0.55) {
  const px = x * 0.072;
  const pz = z * 0.072;

  // Domain warp for organic stormwater pooling
  const wx = Math.sin(pz * 1.31 + 0.7) * 0.65 + Math.cos((px - pz) * 0.87 - 0.4) * 0.42;
  const wz = Math.cos(px * 1.27 - 1.1) * 0.65 + Math.sin((px + pz) * 0.93 + 0.9) * 0.42;
  const qx = px + wx;
  const qz = pz + wz;

  // 4 rotated trigonometric FBM octaves (identical IEEE-754 <-> GLSL precision)
  let n = 0.0;
  n += 0.44 * (0.5 + 0.5 * Math.sin(qx * 1.15 + 0.3) * Math.cos(qz * 1.12 - 0.5));
  n += 0.28 * (0.5 + 0.5 * Math.sin((qx * 1.72 - qz * 1.41) + 1.4) * Math.cos((qx * 1.38 + qz * 1.85) - 0.8));
  n += 0.17 * (0.5 + 0.5 * Math.sin((qx * 3.12 + qz * 2.47) - 0.6) * Math.cos((qz * 3.31 - qx * 2.19) + 2.1));
  n += 0.11 * (0.5 + 0.5 * Math.sin((qx * 6.05 - qz * 5.21) + 0.9) * Math.cos((qx * 4.88 + qz * 6.42) - 1.7));

  // Viaduct drainage geometry bias:
  // Slight raised dry concrete deck ribs along the center cross (|x|<4.5 or |z|<4.5)
  // and deeper water pooling in mid-ring drainage troughs (r ~ 20..56m) + culvert rim.
  const crossRib =
    Math.exp(-Math.pow(x * 0.17, 2.0)) * 0.14 +
    Math.exp(-Math.pow(z * 0.17, 2.0)) * 0.14;
  const rad = Math.hypot(x, z);
  const drainageRing = Math.exp(-Math.pow((rad - 34.0) * 0.055, 2.0)) * 0.16;
  const culvertRim = smoothstepJS(56.0, 72.0, rad) * 0.18;

  const raw = n + drainageRing + culvertRim - crossRib;

  // Wetness ramps from 0.45 (Wave 1) -> 0.92 (Wave 3 downpour)
  const w = Math.max(0.15, Math.min(1.0, wetness));
  const lo = 0.84 - w * 0.58;
  const hi = lo + 0.18;
  return smoothstepJS(lo, hi, raw);
}

/**
 * Creates the coplanar y = 0 wet-asphalt deck, half-res planar reflection system,
 * dynamic ground-light uniform pools, wake ripple injector, and pooled tire-skid/scorch decals.
 */
export function createFloodedAsphalt(renderer, scene) {
  function getHalfResSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    return {
      w: Math.max(256, Math.floor(window.innerWidth * dpr * 0.5)),
      h: Math.max(256, Math.floor(window.innerHeight * dpr * 0.5))
    };
  }

  const initSize = getHalfResSize();
  const reflectionRT = new THREE.WebGLRenderTarget(initSize.w, initSize.h, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false
  });

  const virtualCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();

  // Pre-allocated scratch vectors (zero per-frame GC allocation)
  const _camPos = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _camForward = new THREE.Vector3();
  const _lookTarget = new THREE.Vector3();

  // Ripple pool: vec4(worldX, worldZ, birthTime, strength)
  const ripples = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    ripples.push(new THREE.Vector4(0, 0, -99.0, 0.0));
  }
  let rippleCursor = 0;

  // Dynamic ground-bounce lights: position/radius + RGB HDR color
  const lightPositions = [];
  const lightColors = [];
  for (let i = 0; i < MAX_CAR_LIGHTS; i++) {
    lightPositions.push(new THREE.Vector4(0, -100, 0, 1.0));
    lightColors.push(new THREE.Vector3(0, 0, 0));
  }

  const uniforms = {
    tReflection: { value: reflectionRT.texture },
    uTextureMatrix: { value: textureMatrix },
    uTime: { value: 0.0 },
    uWetness: { value: 0.48 },
    uLightning: { value: 0.0 },
    uRipples: { value: ripples },
    uLightPos: { value: lightPositions },
    uLightCol: { value: lightColors },
    uFogColor: { value: new THREE.Color(0x070b13) },
    uFogDensity: { value: 0.0088 }
  };

  const asphaltMat = new THREE.ShaderMaterial({
    transparent: false,
    uniforms,
    vertexShader: /* glsl */ `
      uniform mat4 uTextureMatrix;
      varying vec4 vProjUv;
      varying vec3 vWorldPos;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vProjUv = uTextureMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tReflection;
      uniform float uTime;
      uniform float uWetness;
      uniform float uLightning;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      uniform vec4 uLightPos[${MAX_CAR_LIGHTS}];
      uniform vec3 uLightCol[${MAX_CAR_LIGHTS}];
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec4 vProjUv;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec2 hash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      // IDENTICAL math to getPuddleFactor(x, z, wetness) in JS
      float evalPuddleMask(vec2 xz, float wetness, out float rawField) {
        float px = xz.x * 0.072;
        float pz = xz.y * 0.072;

        float wx = sin(pz * 1.31 + 0.7) * 0.65 + cos((px - pz) * 0.87 - 0.4) * 0.42;
        float wz = cos(px * 1.27 - 1.1) * 0.65 + sin((px + pz) * 0.93 + 0.9) * 0.42;
        float qx = px + wx;
        float qz = pz + wz;

        float n = 0.0;
        n += 0.44 * (0.5 + 0.5 * sin(qx * 1.15 + 0.3) * cos(qz * 1.12 - 0.5));
        n += 0.28 * (0.5 + 0.5 * sin((qx * 1.72 - qz * 1.41) + 1.4) * cos((qx * 1.38 + qz * 1.85) - 0.8));
        n += 0.17 * (0.5 + 0.5 * sin((qx * 3.12 + qz * 2.47) - 0.6) * cos((qz * 3.31 - qx * 2.19) + 2.1));
        n += 0.11 * (0.5 + 0.5 * sin((qx * 6.05 - qz * 5.21) + 0.9) * cos((qx * 4.88 + qz * 6.42) - 1.7));

        float crossRib =
          exp(-pow(xz.x * 0.17, 2.0)) * 0.14 +
          exp(-pow(xz.y * 0.17, 2.0)) * 0.14;
        float rad = length(xz);
        float drainageRing = exp(-pow((rad - 34.0) * 0.055, 2.0)) * 0.16;
        float culvertRim = smoothstep(56.0, 72.0, rad) * 0.18;

        rawField = n + drainageRing + culvertRim - crossRib;
        float w = clamp(wetness, 0.15, 1.0);
        float lo = 0.84 - w * 0.58;
        float hi = lo + 0.18;
        return smoothstep(lo, hi, rawField);
      }

      // Hash-grid concentric raindrop ring normals inside puddles
      vec2 evalRainRipples(vec2 xz, float t) {
        vec2 grad = vec2(0.0);
        for (int layer = 0; layer < 2; layer++) {
          float scale = layer == 0 ? 1.05 : 1.78;
          vec2 p = xz * scale;
          vec2 id = floor(p);
          vec2 f = fract(p) - 0.5;
          vec2 rnd = hash22(id + float(layer) * 23.7);
          float phase = fract(t * (0.95 + rnd.x * 0.55) + rnd.y);
          vec2 c = (rnd - 0.5) * 0.42;
          vec2 d = f - c;
          float r = length(d);
          float ringR = phase * 0.46;
          float env = exp(-pow((r - ringR) * 15.0, 2.0)) * (1.0 - phase) * smoothstep(0.0, 0.06, phase);
          float wave = cos((r - ringR) * 40.0);
          grad += normalize(d + vec2(0.0001)) * env * wave * 0.24;
        }
        return grad;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float camDist = length(cameraPosition - vWorldPos);

        float rawField = 0.0;
        float puddle = evalPuddleMask(xz, uWetness, rawField);
        float dampHalo = smoothstep(0.84 - uWetness * 0.58 - 0.18, 0.84 - uWetness * 0.58 + 0.02, rawField);

        // --- Procedural Asphalt Aggregate & Viaduct Concrete Deck Seams ---
        float agg1 = valueNoise(xz * 4.5);
        float agg2 = valueNoise(xz * 19.0);
        float agg3 = valueNoise(xz * 52.0);
        float grain = agg1 * 0.45 + agg2 * 0.35 + agg3 * 0.20;

        // 12m x 12m viaduct expansion joints + subtle recessed concrete deck ribs
        vec2 slabUv = abs(fract((xz + 6.0) / 12.0) - 0.5);
        float seamX = 1.0 - smoothstep(0.486, 0.498, slabUv.x);
        float seamZ = 1.0 - smoothstep(0.486, 0.498, slabUv.y);
        float seamMask = 1.0 - seamX * seamZ; // 1.0 inside expansion joint groove

        // Outer drainage culvert steel grate strips along |x| ~ 68..71 or |z| ~ 68..71
        float maxCoord = max(abs(xz.x), abs(xz.y));
        float grateBand = smoothstep(66.8, 67.2, maxCoord) * (1.0 - smoothstep(70.5, 71.0, maxCoord));
        float grateSlats = step(0.45, fract(xz.x * 3.5)) * step(0.45, fract(xz.y * 3.5));

        // Tactical worn painted viaduct lane markings (center combat ring & dry-grip ribs)
        float rad = length(xz);
        float ringPaint = smoothstep(0.32, 0.06, abs(rad - 26.0)) * step(0.32, fract(atan(xz.y, xz.x) * 6.366));
        float crossLaneX = smoothstep(0.22, 0.04, abs(abs(xz.x) - 4.4)) * step(0.4, fract(xz.y * 0.14)) * smoothstep(62.0, 52.0, abs(xz.y));
        float crossLaneZ = smoothstep(0.22, 0.04, abs(abs(xz.y) - 4.4)) * step(0.4, fract(xz.x * 0.14)) * smoothstep(62.0, 52.0, abs(xz.x));
        float paintWear = smoothstep(0.28, 0.72, grain);
        float amberPaint = clamp(ringPaint, 0.0, 1.0) * paintWear * 0.65;
        float whitePaint = clamp(crossLaneX + crossLaneZ, 0.0, 1.0) * paintWear * 0.55;

        // Base porous dark asphalt albedo
        vec3 baseColor = mix(vec3(0.055, 0.062, 0.072), vec3(0.115, 0.122, 0.132), grain);
        // Subtle lighter dry concrete strips along the viaduct structural cross ribs
        float dryRibHighlight = exp(-pow(xz.x * 0.19, 2.0)) + exp(-pow(xz.y * 0.19, 2.0));
        baseColor += vec3(0.025, 0.026, 0.028) * clamp(dryRibHighlight, 0.0, 1.0) * (1.0 - puddle * 0.85);

        // Apply worn tactical markings & culvert steel grates
        baseColor = mix(baseColor, vec3(0.55, 0.34, 0.08), amberPaint);
        baseColor = mix(baseColor, vec3(0.42, 0.45, 0.48), whitePaint);
        baseColor = mix(baseColor, vec3(0.02, 0.022, 0.026), seamMask * 0.85);
        baseColor = mix(baseColor, mix(vec3(0.03), vec3(0.14, 0.15, 0.17), grateSlats), grateBand * 0.85);

        // Darken porous asphalt sharply when damp/wet (physically plausible porosity)
        baseColor *= mix(1.0, 0.42, dampHalo);
        baseColor *= mix(1.0, 0.45, puddle);

        // --- Surface Normal: Asphalt Micro-Bump -> Flat Mirror Water + Rain & Wake Ripples ---
        float gx = valueNoise(xz * 18.0 + vec2(0.08, 0.0)) - agg2;
        float gz = valueNoise(xz * 18.0 + vec2(0.0, 0.08)) - agg2;
        vec2 microGrad = vec2(gx, gz) * 0.42 * (1.0 - puddle * 0.96);

        // Raindrop ripples inside puddles (fade subtly at distance to prevent aliasing)
        float rainDistFade = smoothstep(95.0, 14.0, camDist);
        vec2 rainGrad = evalRainRipples(xz, uTime) * (0.45 + 0.85 * uWetness) * rainDistFade;

        // Tire hydroplane wake & pillar explosion shock ripples
        vec2 wakeGrad = vec2(0.0);
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 2.2 && rp.w > 0.001) {
            vec2 dv = xz - rp.xy;
            float dist = length(dv);
            float radW = 0.6 + age * 6.8;
            float band = exp(-pow((dist - radW) * 1.15, 2.0));
            float decay = (1.0 - age / 2.2) * rp.w;
            float osc = cos((dist - radW) * 7.5);
            wakeGrad += normalize(dv + vec2(0.0001)) * band * osc * decay * 0.38;
          }
        }

        vec2 rippleGrad = (rainGrad + wakeGrad) * puddle;
        vec3 N = normalize(vec3(-(microGrad.x + rippleGrad.x), 1.0, -(microGrad.y + rippleGrad.y)));

        // Roughness drops to 0.03 in black-mirror puddles!
        float roughness = mix(0.68, 0.34, dampHalo);
        roughness = mix(roughness, 0.03, puddle);
        roughness = clamp(roughness + seamMask * 0.25, 0.03, 0.92);

        // --- Half-Res Planar Mirror Reflection ---
        vec2 projUv = vProjUv.xy / max(vProjUv.w, 0.0001);
        vec2 distUv = clamp(projUv + rippleGrad * 0.032 + microGrad * 0.014, vec2(0.002), vec2(0.998));
        vec3 reflSharp = texture2D(tReflection, distUv).rgb;
        // Soft 4-tap mip approximation for damp glossy asphalt outside full puddles
        vec2 blurOff = vec2(0.0045, 0.0075) * (1.0 - puddle * 0.88);
        vec3 reflBlur = 0.25 * (
          texture2D(tReflection, clamp(distUv + blurOff, vec2(0.002), vec2(0.998))).rgb +
          texture2D(tReflection, clamp(distUv - blurOff, vec2(0.002), vec2(0.998))).rgb +
          texture2D(tReflection, clamp(distUv + vec2(blurOff.x, -blurOff.y), vec2(0.002), vec2(0.998))).rgb +
          texture2D(tReflection, clamp(distUv + vec2(-blurOff.x, blurOff.y), vec2(0.002), vec2(0.998))).rgb
        );
        vec3 reflColor = mix(reflBlur, reflSharp, puddle);

        // Schlick Fresnel (crisp mirror at grazing angles + rich vertical puddle reflectivity)
        float ndotv = max(dot(N, V), 0.001);
        float F0 = mix(0.03, 0.055, puddle);
        float fresnel = F0 + (1.0 - F0) * pow(1.0 - ndotv, 4.2);
        float reflWeight = mix(0.14 * dampHalo, 0.94, puddle) * mix(0.55, 1.0, fresnel);

        // --- Direct Nocturnal Lighting (Moon/Storm Sky + Overhead Sodium Pools + Dynamic Vehicle Lights) ---
        vec3 moonDir = normalize(vec3(-0.35, 0.82, -0.45));
        float moonDiff = max(dot(N, moonDir), 0.0);
        vec3 ambient = baseColor * (vec3(0.22, 0.30, 0.44) + vec3(0.45, 0.58, 0.82) * uLightning);
        vec3 color = ambient + baseColor * vec3(0.18, 0.25, 0.36) * moonDiff;

        // Overhead sodium-vapor viaduct lamp grid pools (4x3 grid aligned with arena lamps)
        float specPow = mix(14.0, 260.0, 1.0 - roughness);
        vec2 lampCell = clamp(floor((xz + vec2(48.0, 48.0)) / 32.0 + 0.5), vec2(0.0), vec2(3.0));
        vec2 nearestLamp = (lampCell - vec2(1.5)) * 32.0;
        vec3 toLamp = vec3(nearestLamp.x, 15.0, nearestLamp.y) - vWorldPos;
        float lampDist = length(toLamp);
        vec3 L = toLamp / max(lampDist, 0.001);
        float lampAtten = 1.0 / (1.0 + 0.0026 * lampDist * lampDist);
        vec3 H = normalize(L + V);
        float lampSpec = pow(max(dot(N, H), 0.0), specPow) * mix(0.25, 2.2, puddle);
        vec3 sodiumCol = vec3(1.45, 0.78, 0.28);
        color += (baseColor * max(dot(N, L), 0.0) * 1.1 + sodiumCol * lampSpec * 0.28) * sodiumCol * lampAtten;

        // Dynamic vehicle headlights, crimson brake streaks, nitro flares & explosion fire
        for (int i = 0; i < ${MAX_CAR_LIGHTS}; i++) {
          vec4 lp = uLightPos[i];
          vec3 lc = uLightCol[i];
          if (lp.w > 0.01 && (lc.r + lc.g + lc.b) > 0.001) {
            vec3 toL = lp.xyz - vWorldPos;
            float d2 = dot(toL, toL) + 0.45;
            float att = 1.0 / (1.0 + d2 / (lp.w * lp.w));
            vec3 lDir = normalize(toL);
            float ndl = max(dot(N, lDir), 0.0);
            vec3 hVec = normalize(lDir + V);
            float sp = pow(max(dot(N, hVec), 0.0), mix(18.0, 220.0, puddle)) * mix(0.22, 1.85, puddle);
            color += (baseColor * ndl * 0.95 + vec3(sp * 0.55)) * lc * att;
          }
        }

        // Blend sharp planar reflection over wet black asphalt
        color = mix(color, reflColor * mix(0.88, 1.06, puddle), clamp(reflWeight, 0.0, 0.95));

        // Subtle crisp raindrop ring specular glints on black-mirror water
        float rippleGlint = clamp(length(rainGrad) * 3.8, 0.0, 1.0) * puddle * (0.25 + 0.75 * uWetness);
        color += vec3(0.45, 0.56, 0.72) * rippleGlint * 0.16;

        // Exponential distance rain-fog with distant urban sodium haze
        float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 1.55));
        vec3 hazeCol = uFogColor + vec3(0.06, 0.032, 0.012) * smoothstep(25.0, 130.0, camDist) + vec3(0.28, 0.36, 0.52) * uLightning * 0.5;
        color = mix(color, hazeCol, clamp(fogFactor, 0.0, 0.96));

        gl_FragColor = vec4(color, 1.0);
      }
    `
  });

  // Coplanar y = 0 deck mesh covering entire viaduct plus exterior apron
  const asphaltGeo = new THREE.PlaneGeometry(188, 188, 1, 1);
  asphaltGeo.rotateX(-Math.PI / 2);
  const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphaltMesh.position.y = 0.0;
  asphaltMesh.receiveShadow = false;
  asphaltMesh.renderOrder = 0;
  scene.add(asphaltMesh);

  // --- Pooled Tire Skid Marks & Wreck Scorch Decals (1 InstancedMesh draw call) ---
  const MAX_SKIDS = 280;
  const skidGeo = new THREE.PlaneGeometry(0.46, 1.55);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKIDS);
  skidMesh.frustumCulled = false;
  skidMesh.renderOrder = 1;
  const _skidDummy = new THREE.Object3D();
  const _skidCol = new THREE.Color();
  _skidDummy.scale.set(0, 0, 0);
  _skidDummy.updateMatrix();
  for (let i = 0; i < MAX_SKIDS; i++) {
    skidMesh.setMatrixAt(i, _skidDummy.matrix);
    skidMesh.setColorAt(i, _skidCol.setHex(0x060608));
  }
  skidMesh.instanceMatrix.needsUpdate = true;
  if (skidMesh.instanceColor) skidMesh.instanceColor.needsUpdate = true;
  scene.add(skidMesh);
  let skidCursor = 0;

  function addSkidMark(x, z, yaw, width = 0.45, length = 1.4, isScorch = false) {
    const idx = skidCursor;
    skidCursor = (skidCursor + 1) % MAX_SKIDS;
    _skidDummy.position.set(x, isScorch ? 0.022 : 0.016, z);
    _skidDummy.rotation.set(0, yaw, 0);
    _skidDummy.scale.set(width / 0.46, 1.0, length / 1.55);
    _skidDummy.updateMatrix();
    skidMesh.setMatrixAt(idx, _skidDummy.matrix);
    if (isScorch) {
      _skidCol.setRGB(0.18, 0.07, 0.02);
    } else {
      _skidCol.setRGB(0.025, 0.025, 0.03);
    }
    skidMesh.setColorAt(idx, _skidCol);
    skidMesh.instanceMatrix.needsUpdate = true;
    if (skidMesh.instanceColor) skidMesh.instanceColor.needsUpdate = true;
  }

  function clearSkids() {
    _skidDummy.scale.set(0, 0, 0);
    _skidDummy.updateMatrix();
    for (let i = 0; i < MAX_SKIDS; i++) {
      skidMesh.setMatrixAt(i, _skidDummy.matrix);
    }
    skidMesh.instanceMatrix.needsUpdate = true;
  }

  function addRipple(x, z, strength = 1.0) {
    const idx = rippleCursor;
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
    ripples[idx].set(x, z, uniforms.uTime.value, Math.min(2.2, strength));
  }

  function setDynamicLight(index, x, y, z, radius, r, g, b) {
    if (index < 0 || index >= MAX_CAR_LIGHTS) return;
    lightPositions[index].set(x, y, z, radius);
    lightColors[index].set(r, g, b);
  }

  function clearDynamicLights() {
    for (let i = 0; i < MAX_CAR_LIGHTS; i++) {
      lightPositions[i].set(0, -100, 0, 0.0);
      lightColors[i].set(0, 0, 0);
    }
  }

  let hasShadowBaked = false;

  /**
   * Renders the half-res planar mirror reflection across y = 0.
   * Mirrors mainCamera cleanly preserving right-handedness (det = +1) so backface culling works natively.
   */
  function renderReflection(mainCamera, extraHideList = []) {
    mainCamera.updateMatrixWorld();

    if (scene.fog) {
      uniforms.uFogColor.value.copy(scene.fog.color);
      uniforms.uFogDensity.value = scene.fog.density;
    }

    _camPos.setFromMatrixPosition(mainCamera.matrixWorld);
    _camUp.setFromMatrixColumn(mainCamera.matrixWorld, 1).normalize();
    _camForward.setFromMatrixColumn(mainCamera.matrixWorld, 2).multiplyScalar(-1).normalize();

    const camY = Math.max(0.08, _camPos.y);
    virtualCamera.position.set(_camPos.x, -camY, _camPos.z);
    virtualCamera.up.set(_camUp.x, -_camUp.y, _camUp.z);
    _lookTarget.set(
      _camPos.x + _camForward.x * 12.0,
      -camY - _camForward.y * 12.0,
      _camPos.z + _camForward.z * 12.0
    );
    virtualCamera.lookAt(_lookTarget);

    virtualCamera.fov = mainCamera.fov;
    virtualCamera.aspect = mainCamera.aspect;
    virtualCamera.near = mainCamera.near;
    virtualCamera.far = mainCamera.far;
    virtualCamera.updateProjectionMatrix();
    virtualCamera.updateMatrixWorld();

    textureMatrix.copy(BIAS_MATRIX);
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    // Hide asphalt, tire skids, and any high-frequency rain streaks during reflection pass
    asphaltMesh.visible = false;
    skidMesh.visible = false;
    const prevVis = [];
    for (let i = 0; i < extraHideList.length; i++) {
      const obj = extraHideList[i];
      if (!obj) {
        prevVis.push(false);
        continue;
      }
      prevVis.push(obj.visible);
      obj.visible = false;
    }

    // Reuse main pass directional shadow map without paying double shadow render cost
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    if (hasShadowBaked) {
      renderer.shadowMap.autoUpdate = false;
    } else {
      hasShadowBaked = true;
    }

    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(prevRT);

    renderer.shadowMap.autoUpdate = prevShadowAuto;

    asphaltMesh.visible = true;
    skidMesh.visible = true;
    for (let i = 0; i < extraHideList.length; i++) {
      const obj = extraHideList[i];
      if (obj) obj.visible = prevVis[i];
    }
  }

  function resize() {
    const s = getHalfResSize();
    reflectionRT.setSize(s.w, s.h);
  }

  function update(timeSec, wetness, lightning) {
    uniforms.uTime.value = timeSec;
    uniforms.uWetness.value = wetness;
    uniforms.uLightning.value = lightning;
  }

  function dispose() {
    reflectionRT.dispose();
    asphaltGeo.dispose();
    asphaltMat.dispose();
    skidGeo.dispose();
    skidMat.dispose();
  }

  return {
    asphaltMesh,
    skidMesh,
    uniforms,
    addRipple,
    addSkidMark,
    clearSkids,
    setDynamicLight,
    clearDynamicLights,
    renderReflection,
    resize,
    update,
    dispose
  };
}
