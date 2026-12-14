// temple-of-time/water.js — Live Half-Res HDR Planar Mirror Reflection Renderer
// Renders an oblique-clipped, Y-mirrored reflection of the cathedral (Triforce Rose Window,
// Sage Lancets, hanging chandeliers, Gothic arches & sunlit breach), then flips Y + applies a
// gentle 5-tap vertical reflection filter so afterlight-material.js's wetPatches Fresnel lookup
// (gl_FragCoord.xy / uResolution) matches pixel-for-pixel!

import * as THREE from 'three';

const FLIP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FLIP_BLUR_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tRaw;
  uniform vec2 uTexel;
  varying vec2 vUv;

  void main() {
    // Flip Y so mirrored right-handed camera aligns pixel-for-pixel with gl_FragCoord.xy / uResolution!
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    // Subtle vertical-biased 5-tap filter softens grazing reflections naturally like rainwater on stone
    vec3 c  = texture2D(tRaw, uv).rgb * 0.34;
    c += texture2D(tRaw, clamp(uv + vec2(0.0,  uTexel.y * 1.35), vec2(0.002), vec2(0.998))).rgb * 0.20;
    c += texture2D(tRaw, clamp(uv - vec2(0.0,  uTexel.y * 1.35), vec2(0.002), vec2(0.998))).rgb * 0.20;
    c += texture2D(tRaw, clamp(uv + vec2(uTexel.x * 1.1, 0.0),   vec2(0.002), vec2(0.998))).rgb * 0.13;
    c += texture2D(tRaw, clamp(uv - vec2(uTexel.x * 1.1, 0.0),   vec2(0.002), vec2(0.998))).rgb * 0.13;
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
  }
`;

export function createPlanarReflector(renderer, { waterY = 0.0, scale = 0.35, quality = 'balanced', isMobile = null } = {}) {
  const mobile = isMobile ?? (typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  ));
  let qualityTier = quality === 'ultra' ? 'ultra' : 'balanced';
  let curScale = qualityTier === 'ultra' ? (mobile ? 0.42 : 0.52) : (mobile ? 0.30 : scale);
  let maxDim = qualityTier === 'ultra' ? (mobile ? 640 : 1024) : (mobile ? 448 : 640);
  const gl = renderer.getContext?.();
  const isWebGL2 = renderer.capabilities?.isWebGL2 ?? (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext);
  const halfFloatOk = gl
    ? (isWebGL2
        ? Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
        : Boolean(gl.getExtension('EXT_color_buffer_half_float')))
    : true;
  const rtType = halfFloatOk ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const clampDims = (w, h) => {
    let rw = Math.max(128, Math.floor(w * curScale));
    let rh = Math.max(128, Math.floor(h * curScale));
    const m = Math.max(rw, rh);
    if (m > maxDim) {
      const k = maxDim / m;
      rw = Math.max(128, Math.floor(rw * k));
      rh = Math.max(128, Math.floor(rh * k));
    }
    return [rw, rh];
  };

  const drawSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(drawSize);
  let [rtW, rtH] = clampDims(drawSize.x, drawSize.y);

  const makeRT = (w, h, withDepth) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: rtType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: withDepth,
      stencilBuffer: false,
      samples: 0,
    });

  const rawRT = makeRT(rtW, rtH, true);
  const outRT = makeRT(rtW, rtH, false);

  const mirrorCam = new THREE.PerspectiveCamera();
  const forward = new THREE.Vector3();
  const target = new THREE.Vector3();
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -waterY + 0.015);
  const camPlane = new THREE.Plane();
  const qVec = new THREE.Vector4();
  const cVec = new THREE.Vector4();

  const flipGeo = new THREE.PlaneGeometry(2, 2);
  const flipMat = new THREE.ShaderMaterial({
    uniforms: {
      tRaw: { value: rawRT.texture },
      uTexel: { value: new THREE.Vector2(1 / rtW, 1 / rtH) },
    },
    vertexShader: FLIP_VERT,
    fragmentShader: FLIP_BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const flipScene = new THREE.Scene();
  const flipMesh = new THREE.Mesh(flipGeo, flipMat);
  flipMesh.frustumCulled = false;
  flipScene.add(flipMesh);
  const flipCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let enabled = true;
  let frameCounter = 0;
  let hasRenderedOnce = false;
  const lastCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const lastCamQuat = new THREE.Quaternion();

  function setSize(drawW, drawH) {
    const [nw, nh] = clampDims(drawW, drawH);
    if (nw === rtW && nh === rtH) return;
    rtW = nw;
    rtH = nh;
    rawRT.setSize(rtW, rtH);
    outRT.setSize(rtW, rtH);
    flipMat.uniforms.uTexel.value.set(1 / rtW, 1 / rtH);
    hasRenderedOnce = false;
  }

  function setQuality(tier = 'balanced') {
    qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
    curScale = qualityTier === 'ultra' ? (mobile ? 0.42 : 0.52) : (mobile ? 0.30 : 0.35);
    maxDim = qualityTier === 'ultra' ? (mobile ? 640 : 1024) : (mobile ? 448 : 640);
    renderer.getDrawingBufferSize(drawSize);
    setSize(drawSize.x, drawSize.y);
    hasRenderedOnce = false;
  }

  function invalidate() {
    hasRenderedOnce = false;
  }

  function render(scene, mainCamera, hideObjects = [], force = false) {
    if (!enabled || mainCamera.position.y <= waterY + 0.02) return;

    renderer.getDrawingBufferSize(drawSize);
    setSize(drawSize.x, drawSize.y);

    frameCounter++;
    if (!force && hasRenderedOnce && qualityTier !== 'ultra') {
      const movedSq = lastCamPos.distanceToSquared(mainCamera.position);
      const rotDelta = 1.0 - Math.abs(lastCamQuat.dot(mainCamera.quaternion));
      const camChanged = movedSq > (0.005 * 0.005) || rotDelta > 0.000015;
      // Balanced 60 FPS cadence: max every 2nd frame while moving, every 4th frame when still (for flame/banner shimmer!)
      if (camChanged) {
        if ((frameCounter % 2) !== 0) return;
      } else {
        if ((frameCounter % 4) !== 0) return;
      }
    }
    hasRenderedOnce = true;
    lastCamPos.copy(mainCamera.position);
    lastCamQuat.copy(mainCamera.quaternion);

    // Build exact right-handed Y-mirrored camera looking up from beneath waterY
    mirrorCam.fov = mainCamera.fov;
    mirrorCam.aspect = mainCamera.aspect;
    mirrorCam.near = mainCamera.near;
    mirrorCam.far = mainCamera.far;
    mirrorCam.position.set(
      mainCamera.position.x,
      2.0 * waterY - mainCamera.position.y,
      mainCamera.position.z
    );
    mainCamera.getWorldDirection(forward);
    target.set(
      mirrorCam.position.x + forward.x * 10.0,
      mirrorCam.position.y - forward.y * 10.0,
      mirrorCam.position.z + forward.z * 10.0
    );
    mirrorCam.up.set(0, 1, 0);
    mirrorCam.lookAt(target);
    mirrorCam.updateMatrixWorld(true);
    mirrorCam.updateProjectionMatrix();

    // Oblique near-plane projection clipping at y >= waterY (zero sub-floor artifacts!)
    camPlane.copy(clipPlane).applyMatrix4(mirrorCam.matrixWorldInverse);
    cVec.set(camPlane.normal.x, camPlane.normal.y, camPlane.normal.z, camPlane.constant);
    const proj = mirrorCam.projectionMatrix;
    const e = proj.elements;
    qVec.x = (Math.sign(cVec.x) + e[8]) / e[0];
    qVec.y = (Math.sign(cVec.y) + e[9]) / e[5];
    qVec.z = -1.0;
    qVec.w = (1.0 + e[10]) / e[14];
    const scaleClip = 2.0 / cVec.dot(qVec);
    e[2]  = cVec.x * scaleClip;
    e[6]  = cVec.y * scaleClip;
    e[10] = cVec.z * scaleClip + 1.0;
    e[14] = cVec.w * scaleClip;

    // Hide the reflective floor meshes themselves while capturing the reflection
    const prevVis = [];
    for (let i = 0; i < hideObjects.length; i++) {
      prevVis.push(hideObjects[i].visible);
      hideObjects[i].visible = false;
    }

    const prevTarget = renderer.getRenderTarget();
    const prevToneMapping = renderer.toneMapping;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevAutoClear = renderer.autoClear;

    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;

    // 1. Render mirrored linear HDR cathedral into rawRT
    renderer.setRenderTarget(rawRT);
    renderer.render(scene, mirrorCam);

    // 2. Flip Y + gentle vertical blur into outRT for pixel-exact screen-space puddle lookup
    renderer.setRenderTarget(outRT);
    renderer.render(flipScene, flipCam);

    renderer.setRenderTarget(prevTarget);
    renderer.toneMapping = prevToneMapping;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.autoClear = prevAutoClear;

    for (let i = 0; i < hideObjects.length; i++) {
      hideObjects[i].visible = prevVis[i];
    }
  }

  return {
    texture: outRT.texture,
    get enabled() { return enabled; },
    setEnabled(v) { enabled = Boolean(v); hasRenderedOnce = false; },
    setQuality,
    invalidate,
    setSize,
    render,
    dispose() {
      rawRT.dispose();
      outRT.dispose();
      flipGeo.dispose();
      flipMat.dispose();
    },
  };
}
