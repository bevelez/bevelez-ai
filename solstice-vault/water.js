// SOLSTICE VAULT & CAUSTIC SANCTUM — Coplanar y = 0 Half-Res Planar Mirror Water
// Schlick Fresnel, Beer-Lambert Emerald/Gold Absorption, Analytical Pillar-Base Contact Foam,
// Refracted Submerged Voronoi Caustics, GGX Sun Glitter & 16 Interactive Expanding Ripples.

import * as THREE from 'three';
import { MAX_RIPPLES } from './temple.js';

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

export function createPlanarWater(renderer, scene, temple) {
  const shared = temple.sharedUniforms;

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
  const _camForward = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _lookTarget = new THREE.Vector3();

  const waterMat = new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      tReflection: { value: reflectionRT.texture },
      uTextureMatrix: { value: textureMatrix },
      uTime: shared.uTime,
      uSunDir: shared.uSunDir,
      uCausticColor: shared.uCausticColor,
      uCausticIntensity: shared.uCausticIntensity,
      uRipples: shared.uRipples,
      uMood: shared.uMood,
      uRainAmount: shared.uRainAmount,
      uWaterTint: shared.uWaterTint,
      uWaterDeepTint: shared.uWaterDeepTint,
      uFogColor: { value: scene.fog.color },
      uFogDensity: { value: scene.fog.density }
    },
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
      uniform vec3 uSunDir;
      uniform vec3 uCausticColor;
      uniform float uCausticIntensity;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      uniform float uMood;
      uniform float uRainAmount;
      uniform vec3 uWaterTint;
      uniform vec3 uWaterDeepTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec4 vProjUv;
      varying vec3 vWorldPos;

      float wHash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec2 wHash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float wNoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash21(i), wHash21(i + vec2(1.0, 0.0)), f.x),
          mix(wHash21(i + vec2(0.0, 1.0)), wHash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      // Dual-layer Voronoi ridge network for crisp submerged basin floor caustics
      float wVoronoiCaustic(vec2 uv, float t) {
        vec2 n = floor(uv);
        vec2 f = fract(uv);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = wHash22(n + g);
            o = 0.5 + 0.42 * sin(t * 1.15 + 6.28318 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md1) {
              md2 = md1;
              md1 = d;
            } else if (d < md2) {
              md2 = d;
            }
          }
        }
        float edge = sqrt(md2) - sqrt(md1);
        return pow(clamp(1.0 - smoothstep(0.0, 0.27, edge), 0.0, 1.0), 2.5);
      }

      // Hash-grid analytical raindrop ring normal perturbation for Storm Rain mood
      vec2 evalRainRipples(vec2 xz, float t) {
        vec2 grad = vec2(0.0);
        for (int layer = 0; layer < 2; layer++) {
          float scale = layer == 0 ? 1.45 : 2.35;
          vec2 p = xz * scale;
          vec2 id = floor(p);
          vec2 f = fract(p) - 0.5;
          vec2 rnd = wHash22(id + float(layer) * 19.3);
          float phase = fract(t * (0.78 + rnd.x * 0.42) + rnd.y);
          vec2 c = (rnd - 0.5) * 0.45;
          vec2 d = f - c;
          float r = length(d);
          float ringR = phase * 0.48;
          float env = exp(-pow((r - ringR) * 14.0, 2.0)) * (1.0 - phase) * smoothstep(0.0, 0.06, phase);
          float w = cos((r - ringR) * 38.0);
          grad += normalize(d + vec2(0.0001)) * env * w * 0.22;
        }
        return grad;
      }

      // Analytical architectural shoreline SDF (signed distance to piers, monolith, walls & portals)
      float architecturalShoreSDF(vec2 xz) {
        float d = 100.0;
        vec2 axz = abs(xz);

        // 1. Inner fluted colonnade piers at x = ±12.5, z = ±10, ±24, ±38, ±52
        float zGrid = clamp(floor((axz.y - 3.0) / 14.0 + 0.5), 0.0, 3.0) * 14.0 + 10.0;
        vec2 pierBox = abs(axz - vec2(12.5, zGrid)) - vec2(1.58, 1.58);
        float dPier = length(max(pierBox, 0.0)) + min(max(pierBox.x, pierBox.y), 0.0);
        d = min(d, dPier);

        // 2. Central split-monolith blades at x = ±5.1, z = 0
        vec2 monoBox = abs(axz - vec2(5.1, 0.0)) - vec2(1.75, 2.65);
        float dMono = length(max(monoBox, 0.0)) + min(max(monoBox.x, monoBox.y), 0.0);
        d = min(d, dMono);

        // 3. Outer slotted wall fins at x = ±23.6, z every 10m
        if (axz.y < 64.0) {
          float zOuter = clamp(floor(axz.y / 10.0 + 0.5), 0.0, 6.0) * 10.0;
          vec2 outBox = abs(axz - vec2(23.6, zOuter)) - vec2(1.25, 2.45);
          float dOut = length(max(outBox, 0.0)) + min(max(outBox.x, outBox.y), 0.0);
          d = min(d, dOut);
        }

        // 4. North/South triumphal portal abutments at z = ±64, x ∈ [6.2..12.2]
        vec2 portalBox = abs(axz - vec2(9.2, 64.0)) - vec2(3.0, 1.5);
        float dPortal = length(max(portalBox, 0.0)) + min(max(portalBox.x, portalBox.y), 0.0);
        d = min(d, dPortal);

        // 5. Apse obelisks at x = ±14.5, z = ±76.5
        vec2 obBox = abs(axz - vec2(14.5, 76.5)) - vec2(1.38, 1.38);
        float dOb = length(max(obBox, 0.0)) + min(max(obBox.x, obBox.y), 0.0);
        d = min(d, dOb);

        return d;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float t = uTime;

        // 1. Calm architectural capillary micro-waves (3 rotated drifting sine/noise octaves)
        float calmAmp = mix(0.011, 0.024, uRainAmount);
        vec2 grad = vec2(0.0);
        grad.x += cos(xz.x * 0.65 + xz.y * 0.35 + t * 0.85) * 0.55 + cos(xz.x * 1.45 - xz.y * 1.15 - t * 1.25) * 0.32;
        grad.y += sin(xz.y * 0.72 - xz.x * 0.42 + t * 0.78) * 0.55 + sin(xz.y * 1.60 + xz.x * 1.05 - t * 1.15) * 0.32;
        grad *= calmAmp;

        // High-frequency fine shimmer
        float n0 = wNoise2(xz * 1.2 + vec2(t * 0.25, -t * 0.18));
        float nx = wNoise2((xz + vec2(0.08, 0.0)) * 1.2 + vec2(t * 0.25, -t * 0.18));
        float nz = wNoise2((xz + vec2(0.0, 0.08)) * 1.2 + vec2(t * 0.25, -t * 0.18));
        grad += vec2(n0 - nx, n0 - nz) * mix(0.045, 0.09, uRainAmount);

        // 2. Interactive expanding concentric ripple impulses (pointer clicks + drone downwash!)
        float rippleFoam = 0.0;
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 rp = uRipples[i];
          if (rp.w > 0.001) {
            float age = t - rp.z;
            if (age > 0.0 && age < 6.2) {
              vec2 diff = xz - rp.xy;
              float dist = length(diff);
              float speed = 6.8;
              float radius = age * speed;
              float bandWidth = 1.05 + age * 0.38;
              float env = exp(-pow((dist - radius) / bandWidth, 2.0)) * exp(-age * 0.58) * smoothstep(0.0, 0.07, age) * rp.w;
              float phase = (dist - radius) * 4.8;
              float dWave = cos(phase) * env;
              grad += normalize(diff + vec2(0.0001)) * dWave * 0.21;
              rippleFoam += max(0.0, sin(phase)) * env * 0.42;
            }
          }
        }

        // 3. Storm raindrop micro-rings
        if (uRainAmount > 0.05) {
          grad += evalRainRipples(xz, t) * uRainAmount;
        }

        // 4. Analytical shoreline distance & capillary meniscus waves hugging every pillar
        float shoreDist = architecturalShoreSDF(xz);
        float shoreWave = sin(shoreDist * 9.5 - t * 2.1) * exp(-max(shoreDist, 0.0) * 2.4) * 0.028;
        grad += vec2(shoreWave, shoreWave * 0.7);

        vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // 5. Distorted half-res planar mirror reflection
        vec2 projUv = vProjUv.xy / max(vProjUv.w, 0.0001);
        float distortScale = 0.062;
        vec2 reflUv = clamp(projUv + N.xz * distortScale, vec2(0.002), vec2(0.998));
        vec3 reflCol = texture2D(tReflection, reflUv).rgb;

        // 6. Submerged tiled basin floor refraction + Beer-Lambert emerald/gold absorption + Voronoi caustics
        vec3 refrDir = refract(-V, N, 0.75);
        float basinDepth = mix(1.35, 0.72, 1.0 - smoothstep(6.0, 12.0, length(xz)));
        vec2 floorXZ = xz + refrDir.xz * (basinDepth / max(-refrDir.y, 0.25));

        // Subtle stone slab grid on submerged concrete floor
        vec2 tile = fract(floorXZ / 4.0);
        float grout = smoothstep(0.0, 0.018, tile.x) * smoothstep(1.0, 0.982, tile.x)
                    * smoothstep(0.0, 0.018, tile.y) * smoothstep(1.0, 0.982, tile.y);
        float floorNoise = wNoise2(floorXZ * 0.45);
        vec3 floorBase = mix(uWaterDeepTint, uWaterTint * 1.45, floorNoise * 0.65 + 0.25) * mix(0.7, 1.0, grout);

        // Organic fluid-warped Voronoi floor caustics (brightest beneath the sunlit nave!)
        vec2 fWarp = vec2(
          sin(floorXZ.y * 0.48 + t * 0.78) * 0.42 + cos(floorXZ.x * 0.34 - t * 0.56) * 0.28,
          cos(floorXZ.x * 0.50 - t * 0.72) * 0.42 + sin(floorXZ.y * 0.36 + t * 0.62) * 0.28
        );
        vec2 cA = (floorXZ + fWarp) * 0.56 + vec2(t * 0.13, -t * 0.09);
        vec2 cB = ((floorXZ - fWarp * 0.65) * 0.84) * mat2(0.82, -0.57, 0.57, 0.82) + vec2(-t * 0.10, t * 0.14);
        float cR = wVoronoiCaustic(cA + vec2(0.016, 0.0), t) * 0.62 + wVoronoiCaustic(cB + vec2(0.012, 0.0), t * 1.2) * 0.52;
        float cG = wVoronoiCaustic(cA, t) * 0.62 + wVoronoiCaustic(cB, t * 1.2) * 0.52;
        float cB2 = wVoronoiCaustic(cA - vec2(0.016, 0.0), t) * 0.62 + wVoronoiCaustic(cB - vec2(0.012, 0.0), t * 1.2) * 0.52;
        float sunlitBasin = mix(0.28, 1.0, 1.0 - smoothstep(8.5, 22.0, abs(xz.x)));
        vec3 floorCaustics = pow(max(vec3(cR, cG, cB2), vec3(0.0)), vec3(1.32)) * uCausticColor * uCausticIntensity * sunlitBasin * 0.82;

        // Beer-Lambert optical extinction along underwater path
        float opticalDist = basinDepth / max(abs(V.y), 0.22);
        vec3 absorption = exp(-opticalDist * vec3(0.68, 0.32, 0.26));
        vec3 refrCol = mix(uWaterDeepTint, (floorBase + floorCaustics) * absorption, 0.78);

        // 7. Schlick Fresnel blending mirror reflection & translucent emerald/gold basin
        float ndv = max(dot(N, V), 0.0);
        float F0 = 0.06;
        float fresnel = F0 + (1.0 - F0) * pow(1.0 - ndv, 3.8);
        // Architectural flooded sanctuary mirror clarity boost
        float reflWeight = clamp(mix(0.36, 0.96, fresnel), 0.0, 0.97);
        vec3 waterCol = mix(refrCol, reflCol, reflWeight);

        // 8. Crisp GGX directional sun specular sparkle dancing across ripple crests
        vec3 H = normalize(L + V);
        float ndh = max(dot(N, H), 0.0);
        float ndl = max(dot(N, L), 0.0);
        float alpha = mix(0.022, 0.065, uRainAmount);
        float a2 = alpha * alpha;
        float denom = (ndh * ndh * (a2 - 1.0) + 1.0);
        float D = a2 / max(3.14159265 * denom * denom, 0.0001);
        float sunSpecMask = 1.0 - smoothstep(11.5, 22.0, abs(xz.x)); // Sun shines through nave oculi
        vec3 specCol = uCausticColor * D * ndl * mix(0.05, 0.16, sunSpecMask) * clamp(0.4 + rippleFoam * 1.4, 0.4, 2.2);
        waterCol += min(specCol, vec3(3.2));

        // 9. Pillar-base shoreline contact foam & delicate glistening meniscus ring
        float foamNoise = wNoise2(xz * 3.8 + vec2(t * 0.2, -t * 0.16));
        float meniscus = 1.0 - smoothstep(0.0, 0.46 + foamNoise * 0.22, max(shoreDist, 0.0));
        float outerRing = smoothstep(0.18, 0.34, shoreDist) * (1.0 - smoothstep(0.34, 0.62, shoreDist)) * foamNoise;
        float foamAlpha = clamp(meniscus * 0.52 + outerRing * 0.25 + rippleFoam * 0.34, 0.0, 0.85);
        vec3 foamTint = mix(vec3(0.92, 0.88, 0.80), uCausticColor * 0.95 + vec3(0.35), 0.45);
        // Tone down foam brightness slightly in Midnight mood
        foamTint *= mix(1.0, 0.58, clamp(uMood - 1.0, 0.0, 1.0));
        waterCol = mix(waterCol, foamTint, foamAlpha * 0.62);

        // 10. Exponential atmospheric horizon fog matching scene.fog seamlessly
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
        waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(waterCol, 1.0);
      }
    `
  });

  // Expansive coplanar mirror plane at y = 0 stretching cleanly to horizon
  const waterGeo = new THREE.PlaneGeometry(520, 520, 1, 1);
  waterGeo.rotateX(-Math.PI * 0.5);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.0;
  waterMesh.receiveShadow = false;
  scene.add(waterMesh);

  // Interactive ripple ring buffer (up to 16 simultaneous active expanding rings)
  let rippleCursor = 0;
  let lastAutoRainTime = 0;
  let hasShadowBaked = false;

  function addRipple(x, z, strength = 1.0) {
    const slot = shared.uRipples.value[rippleCursor];
    slot.set(x, z, shared.uTime.value, THREE.MathUtils.clamp(strength, 0.1, 1.8));
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
  }

  function resize() {
    const sz = getHalfResSize();
    reflectionRT.setSize(sz.w, sz.h);
  }

  function renderReflection(mainCamera, extraHideList = []) {
    mainCamera.updateMatrixWorld();

    // Sync scene fog values live when mood switches
    waterMat.uniforms.uFogColor.value.copy(scene.fog.color);
    waterMat.uniforms.uFogDensity.value = scene.fog.density;

    // Periodic ambient storm raindrop impulses on the mirror nave during Storm Rain mood
    if (shared.uRainAmount.value > 0.5 && shared.uTime.value - lastAutoRainTime > 0.42) {
      lastAutoRainTime = shared.uTime.value;
      const rx = (Math.random() - 0.5) * 34;
      const rz = (Math.random() - 0.5) * 86;
      addRipple(rx, rz, 0.45 + Math.random() * 0.35);
    }

    // Mirror mainCamera cleanly across horizontal plane y = 0 (preserves right-handedness det = +1!)
    _camPos.setFromMatrixPosition(mainCamera.matrixWorld);
    _camUp.setFromMatrixColumn(mainCamera.matrixWorld, 1).normalize();
    _camForward.setFromMatrixColumn(mainCamera.matrixWorld, 2).multiplyScalar(-1).normalize();

    const camY = Math.max(0.06, _camPos.y);
    virtualCamera.position.set(_camPos.x, -camY, _camPos.z);
    virtualCamera.up.set(_camUp.x, -_camUp.y, _camUp.z);
    _lookTarget.set(
      _camPos.x + _camForward.x * 10.0,
      -camY - _camForward.y * 10.0,
      _camPos.z + _camForward.z * 10.0
    );
    virtualCamera.lookAt(_lookTarget);

    virtualCamera.fov = mainCamera.fov;
    virtualCamera.aspect = mainCamera.aspect;
    virtualCamera.near = mainCamera.near;
    virtualCamera.far = mainCamera.far;
    virtualCamera.updateProjectionMatrix();
    virtualCamera.updateMatrixWorld();

    // textureMatrix = BIAS_MATRIX * P_refl * V_refl
    textureMatrix.copy(BIAS_MATRIX);
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    // Hide water itself, submerged basin floor, dust motes, and any extra objects during reflection pass
    waterMesh.visible = false;
    temple.floorMesh.visible = false;
    temple.dustMotes.visible = false;
    const prevVis = [];
    for (let i = 0; i < extraHideList.length; i++) {
      prevVis.push(extraHideList[i].visible);
      extraHideList[i].visible = false;
    }

    shared.uClipReflection.value = 1.0;

    // Reuse main pass's 2048^2 shadow map without re-rendering shadows a second time
    // (bake once on the very first frame so even frame-0 reflection has crisp shadows!)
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
    shared.uClipReflection.value = 0.0;

    waterMesh.visible = true;
    temple.floorMesh.visible = true;
    temple.dustMotes.visible = true;
    for (let i = 0; i < extraHideList.length; i++) {
      extraHideList[i].visible = prevVis[i];
    }
  }

  return {
    waterMesh,
    waterMat,
    reflectionRT,
    addRipple,
    renderReflection,
    resize,
    dispose() {
      reflectionRT.dispose();
      waterGeo.dispose();
      waterMat.dispose();
    }
  };
}
