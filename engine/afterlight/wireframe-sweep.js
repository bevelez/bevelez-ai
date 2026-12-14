// engine/afterlight/wireframe-sweep.js — Zero-Mutation Real-Time Lit <-> Wireframe Inspect Sweep
// Renders a crisp diagonal architectural wireframe & obsidian depth pass via scene.overrideMaterial
// WITHOUT mutating any original PBR materials, lightmaps, shadows, or onBeforeCompile hooks.
// Zero GPU overhead when progress <= 0.0005 or progress >= 0.9995!

import * as THREE from 'three';

const WIPE_GLSL = /* glsl */ `
  bool inWireRegion(vec2 uv, float progress) {
    float w = uv.x * 0.88 + (1.0 - uv.y) * 0.12;
    if (progress <= 0.5) {
      float edge = progress * 2.0;
      return w <= edge;
    } else {
      float edge = (progress - 0.5) * 2.0;
      return w >= edge;
    }
  }
`;

export function createWireframeSweep(renderer, scene, camera, opts = {}) {
  const accentCol = new THREE.Color(opts.accentHex ?? 0x7ec8ff);
  const secondaryCol = new THREE.Color(opts.secondaryHex ?? 0xf0c86e);
  const backdropCol = new THREE.Color(opts.backdropHex ?? 0x060b13);
  const skipSet = new Set(opts.skipObjects || []);
  const maxDist = opts.maxDist ?? 135.0;

  const sharedUniforms = {
    uProgress: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(1440, 900) },
    uTime: { value: 0.0 },
    uAccent: { value: accentCol },
    uSecondary: { value: secondaryCol },
    uBackdrop: { value: backdropCol },
    uMaxDist: { value: maxDist },
  };

  // 1. Ortho backdrop mask & glowing diagonal scanline overlay
  const orthoScene = new THREE.Scene();
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const backdropMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uProgress;
      uniform vec2 uResolution;
      uniform vec3 uBackdrop;
      uniform vec3 uAccent;
      varying vec2 vUv;
      ${WIPE_GLSL}
      void main() {
        if (!inWireRegion(vUv, uProgress)) discard;
        // Subtle architectural blueprint micro-grid over deep obsidian slate void
        vec2 px = vUv * uResolution;
        vec2 g = abs(fract(px / 48.0 - 0.5) - 0.5) / fwidth(px / 48.0);
        float line = 1.0 - min(min(g.x, g.y), 1.0);
        vec3 col = uBackdrop + uAccent * line * 0.045;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const backdropQuad = new THREE.Mesh(quadGeo, backdropMat);
  const backdropScene = new THREE.Scene();
  backdropScene.add(backdropQuad);

  const scanlineMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uProgress;
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      varying vec2 vUv;
      void main() {
        // Hide laser line cleanly when full-screen wireframe (0.5) or full lit (0 / 1)
        if (uProgress <= 0.004 || uProgress >= 0.996 || abs(uProgress - 0.5) < 0.008) discard;
        float w = vUv.x * 0.88 + (1.0 - vUv.y) * 0.12;
        float edge = uProgress <= 0.5 ? (uProgress * 2.0) : ((uProgress - 0.5) * 2.0);
        float d = abs(w - edge);
        float core = exp(-d * d * 42000.0);
        float halo = exp(-d * 42.0) * 0.42;
        vec3 col = mix(uAccent, vec3(1.0), core * 0.78) * (core * 1.45 + halo);
        col += uSecondary * exp(-d * 18.0) * 0.14;
        float alpha = clamp(core + halo, 0.0, 1.0);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const scanlineQuad = new THREE.Mesh(quadGeo, scanlineMat);
  orthoScene.add(scanlineQuad);

  // 2. Depth-writing obsidian architectural massing override material
  const solidMaskMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    side: THREE.FrontSide,
    depthTest: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
      varying vec3 vViewNorm;
      varying vec3 vViewDir;
      varying float vDist;
      void main() {
        #ifdef USE_INSTANCING
          vec4 localPos = instanceMatrix * vec4(position, 1.0);
          vec3 localNorm = mat3(instanceMatrix) * normal;
        #else
          vec4 localPos = vec4(position, 1.0);
          vec3 localNorm = normal;
        #endif
        vec4 mv = modelViewMatrix * localPos;
        vViewNorm = normalize(normalMatrix * localNorm);
        vViewDir = normalize(-mv.xyz);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uProgress;
      uniform vec2 uResolution;
      uniform vec3 uBackdrop;
      uniform vec3 uAccent;
      uniform float uMaxDist;
      varying vec3 vViewNorm;
      varying vec3 vViewDir;
      varying float vDist;
      ${WIPE_GLSL}
      void main() {
        vec2 uv = gl_FragCoord.xy / max(vec2(1.0), uResolution);
        if (!inWireRegion(uv, uProgress)) discard;
        float ndv = clamp(abs(dot(normalize(vViewNorm), normalize(vViewDir))), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.8);
        float distFade = clamp(1.0 - vDist / uMaxDist, 0.12, 1.0);
        vec3 col = uBackdrop * (0.72 + 0.55 * ndv) + uAccent * fres * 0.14 * distFade;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // 3. Crisp glowing architectural wireframe edge override material (NormalBlending prevents dense foliage whiteout!)
  const wireLineMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    wireframe: true,
    transparent: true,
    blending: THREE.NormalBlending,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vViewNorm;
      varying vec3 vViewDir;
      varying float vDist;
      void main() {
        #ifdef USE_INSTANCING
          vec4 localPos = instanceMatrix * vec4(position, 1.0);
          vec3 localNorm = mat3(instanceMatrix) * normal;
        #else
          vec4 localPos = vec4(position, 1.0);
          vec3 localNorm = normal;
        #endif
        vec4 wp = modelMatrix * localPos;
        vec4 mv = viewMatrix * wp;
        vWorldPos = wp.xyz;
        vViewNorm = normalize(normalMatrix * localNorm);
        vViewDir = normalize(-mv.xyz);
        vDist = max(0.5, -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uProgress;
      uniform vec2 uResolution;
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      uniform float uMaxDist;
      varying vec3 vWorldPos;
      varying vec3 vViewNorm;
      varying vec3 vViewDir;
      varying float vDist;
      ${WIPE_GLSL}
      void main() {
        vec2 uv = gl_FragCoord.xy / max(vec2(1.0), uResolution);
        if (!inWireRegion(uv, uProgress)) discard;
        float ndv = clamp(abs(dot(normalize(vViewNorm), normalize(vViewDir))), 0.0, 1.0);
        float rim = pow(1.0 - ndv, 1.35);
        float distAtten = smoothstep(uMaxDist, 4.0, vDist);
        float heightGrad = clamp((vWorldPos.y + 0.5) / 12.0, 0.0, 1.0);
        vec3 col = mix(uAccent, uSecondary, clamp(heightGrad * 0.55 + rim * 0.35, 0.0, 1.0));
        float alpha = (0.34 + 0.44 * rim) * (0.28 + 0.72 * distAtten);
        gl_FragColor = vec4(col * 1.12, clamp(alpha, 0.14, 0.84));
      }
    `,
  });

  let progress = 0.0;
  let animActive = false;
  let animTime = 0.0;
  const drawSize = new THREE.Vector2();

  function setProgress(p) {
    animActive = false;
    progress = Math.max(0.0, Math.min(1.0, Number(p) || 0.0));
    sharedUniforms.uProgress.value = progress;
    return progress;
  }

  function triggerSweep() {
    animActive = true;
    animTime = 0.0;
    progress = 0.001;
    sharedUniforms.uProgress.value = progress;
  }

  function update(dt, elapsedSec = 0) {
    sharedUniforms.uTime.value = elapsedSec;
    if (!animActive) return;
    animTime += dt;
    // 1.35s sweep-in (0 -> 0.5) + 0.45s full-wireframe hold + 1.35s restore sweep (0.5 -> 1.0)
    if (animTime < 1.35) {
      const t = animTime / 1.35;
      progress = (t * t * (3 - 2 * t)) * 0.5;
    } else if (animTime < 1.80) {
      progress = 0.5;
    } else if (animTime < 3.15) {
      const t = (animTime - 1.80) / 1.35;
      progress = 0.5 + (t * t * (3 - 2 * t)) * 0.5;
    } else {
      progress = 0.0;
      animActive = false;
    }
    sharedUniforms.uProgress.value = progress;
  }

  function render() {
    if (progress <= 0.0005 || progress >= 0.9995) return;

    renderer.getDrawingBufferSize(drawSize);
    sharedUniforms.uResolution.value.copy(drawSize);
    sharedUniforms.uProgress.value = progress;

    // Temporarily hide non-architectural billboards, sky domes, volumetrics & decals (zero material mutation!)
    const hidden = [];
    scene.traverse((obj) => {
      if (!obj.visible) return;
      const shouldSkip =
        skipSet.has(obj) ||
        obj.isSprite ||
        obj.isPoints ||
        obj.isLine ||
        obj.isLineSegments ||
        obj.userData?.skipWireframe === true ||
        (obj.isMesh && obj.material && (
          obj.material.visible === false ||
          obj.material.blending === THREE.AdditiveBlending ||
          obj.material.blending === THREE.MultiplyBlending
        ));
      if (shouldSkip) {
        obj.visible = false;
        hidden.push(obj);
      }
    });

    const prevAutoClear = renderer.autoClear;
    const prevOverride = scene.overrideMaterial;
    const prevBg = scene.background;
    const prevTarget = renderer.getRenderTarget();

    // Null scene.background during override passes so Three.js WebGLBackground NEVER wipes the untouched lit 3D half!
    scene.background = null;
    renderer.setRenderTarget(null);
    renderer.autoClear = false;

    // Pass A: Obsidian blueprint backdrop mask strictly inside swept region
    renderer.render(backdropScene, orthoCam);

    // Pass B: Depth-writing obsidian architectural volume strictly inside swept region
    renderer.clearDepth();
    scene.overrideMaterial = solidMaskMat;
    renderer.render(scene, camera);

    // Pass C: Crisp glowing NormalBlending wireframe edges over obsidian volume
    scene.overrideMaterial = wireLineMat;
    renderer.render(scene, camera);

    // Pass D: Luminous diagonal scanline laser seam
    scene.overrideMaterial = prevOverride;
    scene.background = prevBg;
    renderer.render(orthoScene, orthoCam);

    renderer.autoClear = prevAutoClear;
    renderer.setRenderTarget(prevTarget);

    for (let i = 0; i < hidden.length; i++) {
      hidden[i].visible = true;
    }
  }

  function setPalette(accentHex, secondaryHex, backdropHex) {
    if (accentHex !== undefined) accentCol.set(accentHex);
    if (secondaryHex !== undefined) secondaryCol.set(secondaryHex);
    if (backdropHex !== undefined) backdropCol.set(backdropHex);
  }

  function dispose() {
    quadGeo.dispose();
    backdropMat.dispose();
    scanlineMat.dispose();
    solidMaskMat.dispose();
    wireLineMat.dispose();
  }

  return {
    get progress() { return progress; },
    get active() { return progress > 0.0005 && progress < 0.9995; },
    setProgress,
    triggerSweep,
    setPalette,
    update,
    render,
    dispose,
  };
}
