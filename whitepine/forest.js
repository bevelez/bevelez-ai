import * as THREE from 'three';
import {
  getSnowHeight,
  getTerrainInfo,
  getTrailCenterX,
  getTrailHalfWidth,
  getCreekInfo,
} from './terrain.js';

// -----------------------------------------------------------------------------
// Deterministic PRNG for repeatable scenic alpine forest layout
// -----------------------------------------------------------------------------

function hash11(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Native height of Blender 4.5 alpine_spruce_snow.glb (~11.05m, base Y=0)
const SPRUCE_NATIVE_HEIGHT = 11.05;

// -----------------------------------------------------------------------------
// Remap each cupped bough card's UV into a random cell of the 2x2 spruce_bough_atlas.webp
// Aligns every card's stem (v=1) -> atlas stem and tip (v=0) -> atlas needle tips!
// -----------------------------------------------------------------------------

function remapSpruceBoughAtlasUVs(geo) {
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  const idxAttr = geo.index;
  if (!posAttr || !uvAttr || !idxAttr) return geo;

  const vCount = posAttr.count;
  const parent = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) parent[i] = i;

  const find = (a) => {
    let r = a;
    while (parent[r] !== r) r = parent[r];
    while (parent[a] !== r) {
      const n = parent[a];
      parent[a] = r;
      a = n;
    }
    return r;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const idx = idxAttr.array;
  for (let k = 0; k < idx.length; k += 3) {
    union(idx[k], idx[k + 1]);
    union(idx[k + 1], idx[k + 2]);
  }

  // Assign a deterministic atlas quadrant + optional mirror per connected bough card
  const compMeta = new Map();
  let compCounter = 0;
  for (let i = 0; i < vCount; i++) {
    const root = find(i);
    if (!compMeta.has(root)) {
      const cIdx = compCounter++;
      const cell = Math.floor(hash11(cIdx * 19.37 + 4.13) * 4.0) & 3;
      const col = cell & 1; // col=0: horizontal bough (stem left), col=1: vertical bough (stem bottom)
      const row = (cell >> 1) & 1;
      const mirror = hash11(cIdx * 37.91 + 1.73) > 0.5;
      compMeta.set(root, { col, row, mirror });
    }
  }

  const pad = 0.014;
  const span = 0.5 - pad * 2.0;

  for (let i = 0; i < vCount; i++) {
    const { col, row, mirror } = compMeta.get(find(i));
    const ou = THREE.MathUtils.clamp(uvAttr.getX(i), 0.0, 1.0);
    const ov = THREE.MathUtils.clamp(uvAttr.getY(i), 0.0, 1.0);
    const mu = mirror ? 1.0 - ou : ou;

    let lu, lv;
    if (col === 1) {
      // Right-column sprites (top-right, bottom-right): stem at bottom (lv=1), tip at top (lv=0)
      // Matches card UV directly (ov=1 inner stem -> ov=0 outer tip)
      lu = mu;
      lv = ov;
    } else {
      // Left-column sprites (top-left, bottom-left): stem at left (lu=0), tip at right (lu=1)
      // Rotate 90deg so card stem (ov=1) maps to left stem (lu=0) and tip (ov=0) maps to right tip (lu=1)
      lu = 1.0 - ov;
      lv = mu;
    }

    uvAttr.setXY(i, col * 0.5 + pad + lu * span, row * 0.5 + pad + lv * span);
  }
  uvAttr.needsUpdate = true;
  return geo;
}

// -----------------------------------------------------------------------------
// Snow-Dusted Alpine Granite Boulder & Fallen Snow-Blanketed Log Geometries
// -----------------------------------------------------------------------------

function buildSnowGraniteBoulderGeo() {
  // Smooth high-subdivision weathered alpine granite boulder (zero flat faceted icosahedron look!)
  const geo = new THREE.IcosahedronGeometry(1.0, 4);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const d1 = Math.sin(v.x * 2.4 + v.z * 2.1) * Math.cos(v.y * 2.2);
    const d2 = Math.sin(v.y * 4.5 - v.x * 3.6 + v.z * 1.7) * 0.45;
    const d3 = Math.cos(v.z * 7.2 + v.y * 5.8 - v.x * 4.3) * 0.18;
    const scale = 0.86 + d1 * 0.12 + d2 * 0.06 + d3 * 0.03;
    v.multiplyScalar(scale);
    v.y *= 0.56;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const rockCol = new THREE.Color(0x36404e);
  const snowCol = new THREE.Color(0xdde8f6);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const py = pos.getY(i);
    const snowMask = THREE.MathUtils.smoothstep(ny + py * 0.28, 0.14, 0.46);
    tmp.lerpColors(rockCol, snowCol, snowMask);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function buildFallenSnowLogGeo() {
  // Organic snow-buried fallen spruce trunk with naturally tapered root/broken ends (no flat cylinder caps!)
  const geo = new THREE.CylinderGeometry(0.18, 0.30, 4.4, 16, 12, false);
  geo.rotateZ(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.abs(x) / 2.2; // 0 at center, 1 at ends
    // Taper & organically splinter both ends into the snowbank
    const endPinch = t > 0.72 ? 1.0 - THREE.MathUtils.smoothstep(t, 0.72, 1.0) * 0.72 : 1.0;
    const barkFlute = 1.0 + Math.sin(Math.atan2(z, y) * 5.0 + x * 1.8) * 0.07;
    const bend = Math.sin(x * 0.65) * 0.07 - t * t * 0.16;
    const ny = y * endPinch * barkFlute;
    const nz = z * endPinch * barkFlute;
    const snowPuff = ny > 0.04 ? 0.055 * Math.min(1.0, ny * 4.5) : 0.0;
    pos.setXYZ(i, x, ny + bend + snowPuff, nz);
  }
  geo.computeVertexNormals();

  const lUv = geo.attributes.uv;
  for (let i = 0; i < lUv.count; i++) {
    lUv.setXY(i, lUv.getX(i) * 1.6, lUv.getY(i) * 3.8);
  }
  lUv.needsUpdate = true;

  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const barkCol = new THREE.Color(0xefe9e2);
  const snowCol = new THREE.Color(0xdde8f5);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const snowMask = THREE.MathUtils.smoothstep(ny, 0.30, 0.70);
    tmp.lerpColors(barkCol, snowCol, snowMask);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// -----------------------------------------------------------------------------
// Smooth & Round Low-Poly Spruce Snow-Cap Prisms (1-Pass Midpoint Subdiv + Weld)
// Eliminates sharp flat 6-tri origami wedges at 1:1 1080p if legacy spruce loads;
// preserves smooth high-poly Blender v3 snow cushions cleanly!
// -----------------------------------------------------------------------------

function smoothSpruceSnowCapGeometry(geo) {
  const posAttr = geo.attributes.position;
  if (!posAttr) return geo;

  const idxAttr = geo.index;
  const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3;
  // Already smoothly subdivided high-poly Blender v3 snow cushions -> just ensure smooth normals
  if (triCount > 7500) {
    geo.computeVertexNormals();
    return geo;
  }

  // 1) Weld coincident vertices within 2mm so disconnected flat triangles share smooth corners
  const uvAttr = geo.attributes.uv;
  const srcIdx = idxAttr ? idxAttr.array : null;
  const map = new Map();
  const wPos = [];
  const wUv = [];
  const newIndices = new Uint32Array(triCount * 3);

  for (let t = 0; t < triCount; t++) {
    for (let c = 0; c < 3; c++) {
      const oi = srcIdx ? srcIdx[t * 3 + c] : t * 3 + c;
      const x = posAttr.getX(oi);
      const y = posAttr.getY(oi);
      const z = posAttr.getZ(oi);
      const key = `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`;
      let wi = map.get(key);
      if (wi === undefined) {
        wi = wPos.length / 3;
        map.set(key, wi);
        wPos.push(x, y, z);
        if (uvAttr) wUv.push(uvAttr.getX(oi), uvAttr.getY(oi));
      }
      newIndices[t * 3 + c] = wi;
    }
  }

  // 2) Compute per-vertex smooth normal & 1-ring neighbor average for organic snow-pillow rounding
  const vCount = wPos.length / 3;
  const nAcc = new Float32Array(vCount * 3);
  const nbSum = new Float32Array(vCount * 3);
  const nbCnt = new Uint16Array(vCount);

  for (let t = 0; t < triCount; t++) {
    const a = newIndices[t * 3];
    const b = newIndices[t * 3 + 1];
    const c = newIndices[t * 3 + 2];
    const ax = wPos[a * 3], ay = wPos[a * 3 + 1], az = wPos[a * 3 + 2];
    const bx = wPos[b * 3], by = wPos[b * 3 + 1], bz = wPos[b * 3 + 2];
    const cx = wPos[c * 3], cy = wPos[c * 3 + 1], cz = wPos[c * 3 + 2];
    const ex1 = bx - ax, ey1 = by - ay, ez1 = bz - az;
    const ex2 = cx - ax, ey2 = cy - ay, ez2 = cz - az;
    const nx = ey1 * ez2 - ez1 * ey2;
    const ny = ez1 * ex2 - ex1 * ez2;
    const nz = ex1 * ey2 - ey1 * ex2;
    for (const v of [a, b, c]) {
      nAcc[v * 3] += nx;
      nAcc[v * 3 + 1] += ny;
      nAcc[v * 3 + 2] += nz;
    }
    const pairs = [[a, b], [b, c], [c, a]];
    for (const [u, v] of pairs) {
      nbSum[u * 3] += wPos[v * 3]; nbSum[u * 3 + 1] += wPos[v * 3 + 1]; nbSum[u * 3 + 2] += wPos[v * 3 + 2]; nbCnt[u]++;
      nbSum[v * 3] += wPos[u * 3]; nbSum[v * 3 + 1] += wPos[u * 3 + 1]; nbSum[v * 3 + 2] += wPos[u * 3 + 2]; nbCnt[v]++;
    }
  }

  for (let i = 0; i < vCount; i++) {
    const l = Math.hypot(nAcc[i * 3], nAcc[i * 3 + 1], nAcc[i * 3 + 2]) || 1;
    nAcc[i * 3] /= l; nAcc[i * 3 + 1] /= l; nAcc[i * 3 + 2] /= l;
  }

  // Gently round sharp corners inward toward neighbor centroid + plump top snow crown
  const rPos = new Float32Array(wPos.length);
  for (let i = 0; i < vCount; i++) {
    const cnt = Math.max(1, nbCnt[i]);
    const avgX = nbSum[i * 3] / cnt;
    const avgY = nbSum[i * 3 + 1] / cnt;
    const avgZ = nbSum[i * 3 + 2] / cnt;
    const relax = 0.28;
    const puff = Math.max(0, nAcc[i * 3 + 1]) * 0.032;
    const droop = nAcc[i * 3 + 1] < 0.25 ? -0.025 : 0.0;
    rPos[i * 3] = wPos[i * 3] * (1 - relax) + avgX * relax;
    rPos[i * 3 + 1] = wPos[i * 3 + 1] * (1 - relax) + avgY * relax + puff + droop;
    rPos[i * 3 + 2] = wPos[i * 3 + 2] * (1 - relax) + avgZ * relax;
  }

  // 3) 1-pass curved midpoint subdivision (4x triangles -> smooth billowing snow cushions!)
  const sPos = Array.from(rPos);
  const sUv = uvAttr ? Array.from(wUv) : null;
  const edgeMid = new Map();
  const getMid = (u, v) => {
    const lo = u < v ? u : v;
    const hi = u < v ? v : u;
    const key = lo * 100000 + hi;
    let m = edgeMid.get(key);
    if (m !== undefined) return m;
    m = sPos.length / 3;
    edgeMid.set(key, m);
    const ux = rPos[u * 3], uy = rPos[u * 3 + 1], uz = rPos[u * 3 + 2];
    const vx = rPos[v * 3], vy = rPos[v * 3 + 1], vz = rPos[v * 3 + 2];
    const edgeLen = Math.hypot(vx - ux, vy - uy, vz - uz);
    // Outward normal dome bulge proportional to edge length turns flat faces into plump cushions!
    const nx = (nAcc[u * 3] + nAcc[v * 3]) * 0.5;
    const ny = (nAcc[u * 3 + 1] + nAcc[v * 3 + 1]) * 0.5;
    const nz = (nAcc[u * 3 + 2] + nAcc[v * 3 + 2]) * 0.5;
    const bulge = Math.min(0.055, edgeLen * 0.14);
    sPos.push(
      (ux + vx) * 0.5 + nx * bulge,
      (uy + vy) * 0.5 + ny * bulge,
      (uz + vz) * 0.5 + nz * bulge
    );
    if (sUv) {
      sUv.push((wUv[u * 2] + wUv[v * 2]) * 0.5, (wUv[u * 2 + 1] + wUv[v * 2 + 1]) * 0.5);
    }
    return m;
  };

  const sIdx = new Uint32Array(triCount * 12);
  let out = 0;
  for (let t = 0; t < triCount; t++) {
    const a = newIndices[t * 3];
    const b = newIndices[t * 3 + 1];
    const c = newIndices[t * 3 + 2];
    const ab = getMid(a, b);
    const bc = getMid(b, c);
    const ca = getMid(c, a);
    sIdx[out++] = a;  sIdx[out++] = ab; sIdx[out++] = ca;
    sIdx[out++] = ab; sIdx[out++] = b;  sIdx[out++] = bc;
    sIdx[out++] = ca; sIdx[out++] = bc; sIdx[out++] = c;
    sIdx[out++] = ab; sIdx[out++] = bc; sIdx[out++] = ca;
  }

  const smoothGeo = new THREE.BufferGeometry();
  smoothGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  if (sUv) smoothGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  smoothGeo.setIndex(new THREE.BufferAttribute(sIdx, 1));
  smoothGeo.computeVertexNormals();
  return smoothGeo;
}

// -----------------------------------------------------------------------------
// Custom Vertex-Shader Blizzard Wind Sway + Localized Tree-Slalom Shake
// Normalized to alpine_spruce_snow.glb's native 11.05m height!
// -----------------------------------------------------------------------------

function attachAlpineWindSway(
  material,
  sharedUniforms,
  { cacheKey, isBough = false, isBark = false, isSnowCap = false, barkUniforms = null }
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.uniforms.uWindDir = sharedUniforms.uWindDir;
    shader.uniforms.uShakeEvents = sharedUniforms.uShakeEvents;
    if (barkUniforms) {
      shader.uniforms.uFrostAmount = barkUniforms.uFrostAmount;
    }

    const extraVertVars = isBark
      ? 'varying vec3 vWpWorldN;'
      : isSnowCap
      ? 'varying vec3 vSnowWorldPos; varying vec3 vSnowWorldN;'
      : isBough
      ? 'varying float vBoughH;'
      : '';

    const extraVertAssign = isBark
      ? `
        {
          vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
            wn = mat3(instanceMatrix) * wn;
          #endif
          vWpWorldN = normalize(mat3(modelMatrix) * wn);
        }
      `
      : isSnowCap
      ? `
        {
          vec3 wn = objectNormal;
          vec4 wp = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            wn = mat3(instanceMatrix) * wn;
            wp = instanceMatrix * wp;
          #endif
          vSnowWorldN = normalize(mat3(modelMatrix) * wn);
          vSnowWorldPos = (modelMatrix * wp).xyz;
        }
      `
      : isBough
      ? 'vBoughH = clamp(position.y / 11.05, 0.0, 1.0);'
      : '';

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform vec2 uWindDir;
        uniform vec4 uShakeEvents[4];
        ${extraVertVars}
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        ${extraVertAssign}
        {
          vec3 instOrigin = vec3(0.0);
          #ifdef USE_INSTANCING
            instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #endif

          // Cantilever bend normalized cleanly to 11.05m GLB spruce height
          float hNorm = clamp(transformed.y / ${SPRUCE_NATIVE_HEIGHT.toFixed(2)}, 0.0, 1.08);
          float hFlex = pow(hNorm, 1.75);
          float phase = instOrigin.x * 0.085 + instOrigin.z * 0.062;
          float gust = sin(uTime * 1.72 + phase) * 0.65 +
                       sin(uTime * 3.35 - instOrigin.x * 0.14 + instOrigin.z * 0.11) * 0.35;
          float leanBias = 0.22 + 0.52 * uWindStrength;
          float swayAmp = (leanBias + gust * (0.28 + 0.58 * uWindStrength)) * 0.58 * hFlex;

          transformed.x += uWindDir.x * swayAmp;
          transformed.z += uWindDir.y * swayAmp;

          // Subtle bough-tip flutter on outer spruce needles
          ${
            isBough
              ? `
          float radial = length(transformed.xz);
          float flutter = sin(uTime * 4.8 + phase * 3.1 + transformed.y * 1.7) * 0.045 * (0.35 + uWindStrength) * clamp(radial * 0.45, 0.0, 1.0);
          transformed.y += flutter;
          `
              : ''
          }

          // Localized high-frequency Tree-Slalom recoil shake when the sled threads close!
          for (int k = 0; k < 4; k++) {
            float imp = uShakeEvents[k].w;
            if (imp > 0.005) {
              vec2 d = instOrigin.xz - uShakeEvents[k].xz;
              if (dot(d, d) < 6.0) {
                float shudder = sin(uTime * 28.0 + phase * 5.0) * imp * 0.56 * hFlex;
                transformed.x += shudder;
                transformed.z += cos(uTime * 24.0 + phase) * imp * 0.48 * hFlex;
              }
            }
          }
        }
        `
      );

    if (isBark && barkUniforms) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uFrostAmount;
          varying vec3 vWpWorldN;
          `
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          #include <map_fragment>
          {
            vec3 wn = normalize(vWpWorldN);
            float windward = clamp(dot(wn, normalize(vec3(0.52, 0.62, 0.32))), 0.0, 1.0);
            float rime = smoothstep(0.38, 0.92, windward) * (0.12 + 0.26 * uFrostAmount);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.84, 0.94), clamp(rime, 0.0, 0.38));
          }
          `
        );
    } else if (isSnowCap) {
      // Soft powder subsurface wrap + velvet grazing rim + snow-crystal sparkle on bough snow pillows!
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying vec3 vSnowWorldPos;
          varying vec3 vSnowWorldN;
          float wpCapHash(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.12);
            return fract(p.x * p.y);
          }
          `
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          #include <map_fragment>
          {
            vec3 wn = normalize(vSnowWorldN);
            vec3 Vw = normalize(cameraPosition - vSnowWorldPos);
            // Soft pillowy normal wrap: bright winter powder crown + alpine blue-shadowed underside + warm alpenglow grazing rim
            float topMask = smoothstep(-0.30, 0.72, wn.y);
            vec3 underCol = vec3(0.50, 0.64, 0.86);
            vec3 crownCol = vec3(1.06, 1.03, 1.04);
            diffuseColor.rgb *= mix(underCol, crownCol, topMask);
            float velvetRim = pow(1.0 - clamp(dot(wn, Vw), 0.0, 1.0), 2.4);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.92, 0.88), velvetRim * 0.28);
          }
          `
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `
          #include <emissivemap_fragment>
          {
            // True pinpoint circular micro-crystal sparkles (ZERO hard-edged square quad stickers!)
            float dCam = length(cameraPosition - vSnowWorldPos);
            float sparkFade = 1.0 - smoothstep(5.0, 26.0, dCam);
            if (sparkFade > 0.01) {
              vec2 gScaled = vSnowWorldPos.xz * 48.0 + vec2(vSnowWorldPos.y * 31.0, -vSnowWorldPos.y * 23.0);
              vec2 gCell = floor(gScaled);
              vec2 gFrac = fract(gScaled);
              vec2 rnd = vec2(wpCapHash(gCell), wpCapHash(gCell + vec2(17.3, 41.7)));
              float pin = smoothstep(0.18, 0.025, length(gFrac - (0.24 + rnd * 0.52)));
              float spark = pin * step(0.84, wpCapHash(gCell + 9.1)) * smoothstep(0.20, 0.82, normalize(vSnowWorldN).y);
              totalEmissiveRadiance += vec3(1.0, 0.94, 0.88) * spark * 1.15 * sparkFade;
            }
          }
          `
        );
    } else if (isBough) {
      // Gentle vertical crown AO & subtle alpenglow needle subsurface bounce so boughs feel lush & 3D
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying float vBoughH;
          `
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          #include <map_fragment>
          {
            // Keep lower understory subtly deeper & upper sunlit crown crisp
            float crownAO = mix(0.84, 1.06, smoothstep(0.05, 0.82, vBoughH));
            diffuseColor.rgb *= crownAO;
          }
          `
        );
    }
  };
  material.customProgramCacheKey = () => cacheKey;
}

// -----------------------------------------------------------------------------
// Fallen Snow-Blanketed Timber Log Shader (Real Bark PBR + Deep Top Snow Pillow)
// -----------------------------------------------------------------------------

function attachFallenLogSnowShader(material, barkUniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFrostAmount = barkUniforms.uFrostAmount;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vLogWorldN;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        {
          vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
            wn = mat3(instanceMatrix) * wn;
          #endif
          vLogWorldN = normalize(mat3(modelMatrix) * wn);
        }
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uFrostAmount;
        varying vec3 vLogWorldN;
        `
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        {
          vec3 wn = normalize(vLogWorldN);
          float topSnow = smoothstep(0.32, 0.72, wn.y);
          float rime = smoothstep(0.35, 0.90, clamp(dot(wn, normalize(vec3(0.55, 0.55, 0.35))), 0.0, 1.0)) * (0.14 + 0.22 * uFrostAmount);
          vec3 snowCap = vec3(0.76, 0.83, 0.92);
          diffuseColor.rgb = mix(diffuseColor.rgb * 1.10, snowCap, clamp(topSnow * 0.88 + rime * 0.45, 0.0, 0.92));
        }
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        {
          float topSnowR = smoothstep(0.32, 0.72, normalize(vLogWorldN).y);
          roughnessFactor = mix(roughnessFactor, 0.54, topSnowR * 0.85);
        }
        `
      );
  };
  material.customProgramCacheKey = () => 'whitepine-log-pbr-snow-v2';
}

// -----------------------------------------------------------------------------
// Streaming Sculpted Blender 4.5 Alpine Spruce Forest System
// Only 3 InstancedMesh Draw Calls for 312 Full 8.8K-tri Snow-Laden Spruces!
// -----------------------------------------------------------------------------

export class AlpineForestSystem {
  constructor(scene, assets = null) {
    this.scene = scene;
    this.assets = assets;

    // Shared wind + near-miss shake uniforms across bark, bough cards & snow caps
    this.windUniforms = {
      uTime: { value: 0 },
      uWindStrength: { value: 0.45 },
      uWindDir: { value: new THREE.Vector2(0.86, 0.51).normalize() },
      uShakeEvents: {
        value: [
          new THREE.Vector4(0, 0, 0, 0),
          new THREE.Vector4(0, 0, 0, 0),
          new THREE.Vector4(0, 0, 0, 0),
          new THREE.Vector4(0, 0, 0, 0),
        ],
      },
    };
    this._shakeCursor = 0;

    this.barkUniforms = {
      uFrostAmount: { value: 0.45 },
    };

    // Slice streaming configuration: 52 slices * 4.8m = 250m rolling alpine forest corridor!
    this.sliceStep = 4.8;
    this.numSlices = 52;
    this.treesPerSlice = 6;
    this.bouldersPerSlice = 1;

    this.maxTrees = this.numSlices * this.treesPerSlice; // 312 lush sculpted Blender spruces!
    this.maxBoulders = this.numSlices * this.bouldersPerSlice; // 52 granite boulders
    this.maxLogs = 26; // 1 fallen snow log every 2nd slice

    // InstancedMesh handles for sculpted spruce parts (populated once alpine_spruce_snow.glb loads)
    this.trunkMesh = null;
    this.boughMesh = null;
    this.snowCapMesh = null;
    this._glbLoaded = false;

    // Pre-stored instance matrices & per-instance tint colors (applied immediately & on GLB attach)
    this._treeMatrices = new Array(this.maxTrees);
    this._boughColors = new Array(this.maxTrees);
    this._snowColors = new Array(this.maxTrees);
    this._hiddenMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxTrees; i++) {
      this._treeMatrices[i] = this._hiddenMat.clone();
      this._boughColors[i] = new THREE.Color(0xffffff);
      this._snowColors[i] = new THREE.Color(0xffffff);
    }

    // Snow-Dusted Granite Boulders & Fallen Snow-Blanketed Timber Logs
    const boulderGeo = buildSnowGraniteBoulderGeo();
    const logGeo = buildFallenSnowLogGeo();

    const boulderMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: assets?.textures?.snowCap?.normal || null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.52,
    });

    const logMat = new THREE.MeshStandardMaterial({
      map: assets?.textures?.bark?.albedo || null,
      normalMap: assets?.textures?.bark?.normal || null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: assets?.textures?.bark?.rough || null,
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.48,
    });
    attachFallenLogSnowShader(logMat, this.barkUniforms);

    this.boulderMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, this.maxBoulders);
    this.logMesh = new THREE.InstancedMesh(logGeo, logMat, this.maxLogs);
    this.boulderMesh.castShadow = true;
    this.boulderMesh.receiveShadow = true;
    this.logMesh.castShadow = true;
    this.logMesh.receiveShadow = true;
    this.boulderMesh.frustumCulled = false;
    this.logMesh.frustumCulled = false;
    scene.add(this.boulderMesh);
    scene.add(this.logMesh);

    // Active collision & slalom metadata
    this.trees = new Array(this.maxTrees);
    for (let i = 0; i < this.maxTrees; i++) {
      this.trees[i] = {
        active: false,
        x: 0,
        y: 0,
        z: 0,
        trunkR: 0.46,
        height: 12,
        nearMissed: false,
        sliceKey: null,
      };
    }

    this.boulders = new Array(this.maxBoulders);
    for (let i = 0; i < this.maxBoulders; i++) {
      this.boulders[i] = { active: false, x: 0, y: 0, z: 0, radius: 1.4 };
    }

    this._sliceKeys = new Array(this.numSlices).fill(null);
    this._dummy = new THREE.Object3D();

    this.populateAround(0);

    // Load Blender 4.5 alpine_spruce_snow.glb and build 3 InstancedMeshes (bark, bough cards, snow caps)
    if (assets?.models?.spruce) {
      assets.models.spruce.then((gltf) => {
        if (gltf?.scene) this._attachSpruceGLB(gltf.scene);
      });
    }
  }

  _attachSpruceGLB(gltfScene) {
    gltfScene.updateMatrixWorld(true);
    let barkGeo = null;
    let boughGeo = null;
    let snowCapGeo = null;

    gltfScene.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;
      const mName = (child.material?.name || '').toLowerCase();
      const g = child.geometry.clone();
      g.applyMatrix4(child.matrixWorld);
      if (mName === 'spruce_bark') {
        barkGeo = g;
      } else if (mName === 'spruce_bough_cards') {
        boughGeo = remapSpruceBoughAtlasUVs(g);
      } else if (mName === 'snow_cap') {
        snowCapGeo = smoothSpruceSnowCapGeometry(g);
      }
    });

    if (!barkGeo || !boughGeo || !snowCapGeo) {
      console.warn('[Whitepine v2] alpine_spruce_snow.glb missing expected material primitives');
      return;
    }

    const tex = this.assets.textures;

    // 1) Sculpted Alpine Spruce Bark + Real Normal & Roughness PBR
    const trunkMat = new THREE.MeshStandardMaterial({
      name: 'spruce_bark',
      map: tex.bark.albedo,
      normalMap: tex.bark.normal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: tex.bark.rough,
      color: new THREE.Color(0xe6dfd8),
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    attachAlpineWindSway(trunkMat, this.windUniforms, {
      cacheKey: 'wp-v2-spruce-bark-sway',
      isBark: true,
      barkUniforms: this.barkUniforms,
    });

    // 2) 474 Cupped Bough Cards bound to 2x2 Halo-Free RGBA Cutout spruce_bough_atlas.webp!
    const boughMat = new THREE.MeshStandardMaterial({
      name: 'spruce_bough_cards',
      map: tex.bough.albedo,
      normalMap: tex.bough.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tex.bough.rough,
      color: new THREE.Color(0xf4faf6),
      roughness: 0.70,
      metalness: 0.0,
      alphaTest: 0.35,
      transparent: false,
      side: THREE.DoubleSide,
      envMapIntensity: 0.68,
    });
    attachAlpineWindSway(boughMat, this.windUniforms, {
      cacheKey: 'wp-v2-spruce-bough-sway',
      isBough: true,
    });

    // Matching alpha-tested swaying shadow depth material so pine boughs cast crisp feathery needle shadows!
    const boughDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex.bough.albedo,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });
    attachAlpineWindSway(boughDepthMat, this.windUniforms, {
      cacheKey: 'wp-v2-spruce-bough-depth-sway',
      isBough: false,
    });

    // 3) Plump Softly-Rounded Snow Cushions draped over upper boughs (packed snow PBR + velvet subsurface sparkle!)
    const snowCapMat = new THREE.MeshStandardMaterial({
      name: 'snow_cap',
      map: tex.snowCap.albedo,
      normalMap: tex.snowCap.normal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: tex.snowCap.rough,
      color: new THREE.Color(0xeaf0fa),
      roughness: 0.64,
      metalness: 0.01,
      envMapIntensity: 0.58,
    });
    attachAlpineWindSway(snowCapMat, this.windUniforms, {
      cacheKey: 'wp-v3-spruce-snowcap-velvet-sway',
      isSnowCap: true,
    });

    this.trunkMesh = new THREE.InstancedMesh(barkGeo, trunkMat, this.maxTrees);
    this.boughMesh = new THREE.InstancedMesh(boughGeo, boughMat, this.maxTrees);
    this.snowCapMesh = new THREE.InstancedMesh(snowCapGeo, snowCapMat, this.maxTrees);

    this.trunkMesh.castShadow = true;
    this.trunkMesh.receiveShadow = true;
    this.boughMesh.castShadow = true;
    this.boughMesh.receiveShadow = true;
    this.boughMesh.customDepthMaterial = boughDepthMat;
    this.snowCapMesh.castShadow = false; // bough + bark already cast complete spruce shadow silhouette
    this.snowCapMesh.receiveShadow = true;

    for (const m of [this.trunkMesh, this.boughMesh, this.snowCapMesh]) {
      m.frustumCulled = false;
      this.scene.add(m);
    }

    // Sync all pre-populated matrices & per-tree organic color tints immediately
    for (let i = 0; i < this.maxTrees; i++) {
      const mat = this._treeMatrices[i];
      this.trunkMesh.setMatrixAt(i, mat);
      this.boughMesh.setMatrixAt(i, mat);
      this.snowCapMesh.setMatrixAt(i, mat);
      this.boughMesh.setColorAt(i, this._boughColors[i]);
      this.snowCapMesh.setColorAt(i, this._snowColors[i]);
    }
    this._markDirty();
    this._glbLoaded = true;
  }

  isLoaded() {
    return this._glbLoaded;
  }

  _setTreeInstance(idx, matrix, boughTint, snowTint) {
    this._treeMatrices[idx].copy(matrix);
    if (boughTint) this._boughColors[idx].copy(boughTint);
    if (snowTint) this._snowColors[idx].copy(snowTint);

    if (this.trunkMesh) {
      this.trunkMesh.setMatrixAt(idx, matrix);
      this.boughMesh.setMatrixAt(idx, matrix);
      this.snowCapMesh.setMatrixAt(idx, matrix);
      if (boughTint) this.boughMesh.setColorAt(idx, boughTint);
      if (snowTint) this.snowCapMesh.setColorAt(idx, snowTint);
    }
  }

  _populateSlice(slot, sliceIdx) {
    this._sliceKeys[slot] = sliceIdx;
    const baseZ = -sliceIdx * this.sliceStep;
    const treeBase = slot * this.treesPerSlice;
    const dummy = this._dummy;
    const bTint = new THREE.Color();
    const sTint = new THREE.Color();

    for (let j = 0; j < this.treesPerSlice; j++) {
      const idx = treeBase + j;
      const seed = sliceIdx * 41.3 + j * 17.9 + 3.1;
      const r1 = hash11(seed);
      const r2 = hash11(seed + 1.7);
      const r3 = hash11(seed + 3.9);
      const r4 = hash11(seed + 7.2);

      const z = baseZ + (r1 - 0.5) * this.sliceStep * 0.92;
      const cX = getTrailCenterX(z);
      const hW = getTrailHalfWidth(z);

      let side = j % 2 === 0 ? -1 : 1;
      let lateralOffset;

      if (j === 0 && r4 > 0.58 && sliceIdx > 6) {
        // Tempting Slalom Sentinel Spruce inside outer glade shoulder (never blocks center launch!)
        side = r2 > 0.5 ? 1 : -1;
        lateralOffset = side * (8.0 + r3 * Math.max(3.5, hW - 10.6));
      } else if (j < 4) {
        // Lush framing alpine treeline hugging both snowbank ridges cleanly outside the riding lane
        lateralOffset = side * (hW + 2.8 + r2 * 13.5);
      } else {
        // Deep majestic alpine spruce forest climbing both snowy valley walls
        lateralOffset = side * (hW + 14.5 + r2 * 38.0);
      }

      const x = cX + lateralOffset;
      const creek = getCreekInfo(x, z);

      // Keep frozen alpine creek ice completely clear of tree trunks!
      if (creek.bankCarve > 0.32) {
        this.trees[idx].active = false;
        this._setTreeInstance(idx, this._hiddenMat, null, null);
        continue;
      }

      // 5-point minimum snow height + deep -1.45m root burial so NO spruce trunk EVER floats above steep valley slopes!
      const tInfo = getTerrainInfo(x, z);
      const minFootY = Math.min(
        tInfo.y,
        getSnowHeight(x - 1.25, z),
        getSnowHeight(x + 1.25, z),
        getSnowHeight(x, z - 1.25),
        getSnowHeight(x, z + 1.25)
      );
      const slopeSink = (1.0 - tInfo.normal.y) * 2.2;
      const y = minFootY - (1.45 + slopeSink);
      const height = 9.8 + r3 * 7.8; // Towering 9.8m - 17.6m sculpted alpine spruces!
      const scaleY = height / SPRUCE_NATIVE_HEIGHT;
      const scaleXZ = scaleY * (0.86 + r4 * 0.24);

      dummy.position.set(x, y, z);
      dummy.rotation.set(
        (r1 - 0.5) * 0.055,
        r2 * Math.PI * 2.0,
        (r4 - 0.5) * 0.055
      );
      dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      dummy.updateMatrix();

      // Subtle per-tree alpine conifer color variation (rich spruce green <-> frosty blue-spruce)
      const lum = 0.88 + r1 * 0.22;
      bTint.setRGB(
        lum * (0.94 + r4 * 0.10),
        lum * (0.98 + r2 * 0.06),
        lum * (0.95 + (1.0 - r4) * 0.12)
      );
      const sLum = 0.92 + r3 * 0.12;
      sTint.setRGB(sLum * 0.97, sLum * 0.99, sLum * 1.02);

      this._setTreeInstance(idx, dummy.matrix, bTint, sTint);

      const rec = this.trees[idx];
      rec.active = true;
      rec.x = x;
      rec.y = y;
      rec.z = z;
      rec.height = height;
      rec.trunkR = Math.max(0.42, scaleXZ * 0.46);
      rec.nearMissed = false;
      rec.sliceKey = sliceIdx;
    }

    // 1 Snow-Dusted Granite Boulder per slice near trail shoulder or creek bank
    const bSeed = sliceIdx * 73.1 + 9.4;
    const br1 = hash11(bSeed);
    const br2 = hash11(bSeed + 2.1);
    const br3 = hash11(bSeed + 5.7);
    const bz = baseZ + (br1 - 0.5) * 3.8;
    const bSide = br2 > 0.5 ? 1 : -1;
    const bx =
      getTrailCenterX(bz) +
      bSide * (getTrailHalfWidth(bz) - 2.4 + br3 * 12.0);
    const bCreek = getCreekInfo(bx, bz);

    if (bCreek.iceMask > 0.25 || sliceIdx < 4) {
      this.boulders[slot].active = false;
      this.boulderMesh.setMatrixAt(slot, this._hiddenMat);
    } else {
      // 5-point minimum height + deep -0.85m burial so granite boulders sit deeply bedded in snowpack (ZERO floating shards!)
      const bRad = 1.0 + br1 * 1.35;
      const minBY = Math.min(
        getSnowHeight(bx, bz),
        getSnowHeight(bx - bRad, bz),
        getSnowHeight(bx + bRad, bz),
        getSnowHeight(bx, bz - bRad),
        getSnowHeight(bx, bz + bRad)
      );
      const by = minBY - 0.82;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(br1 * 0.4, br2 * Math.PI * 2.0, br3 * 0.4);
      dummy.scale.set(bRad * 1.15, bRad * 0.85, bRad);
      dummy.updateMatrix();
      this.boulderMesh.setMatrixAt(slot, dummy.matrix);

      const brec = this.boulders[slot];
      brec.active = true;
      brec.x = bx;
      brec.y = by;
      brec.z = bz;
      brec.radius = bRad * 0.85;
    }

    // Fallen snow-blanketed timber log every other slice
    if (slot % 2 === 0) {
      const logIdx = slot >> 1;
      const lSeed = sliceIdx * 29.7 + 14.2;
      const lr1 = hash11(lSeed);
      const lr2 = hash11(lSeed + 4.3);
      const lz = baseZ + (lr1 - 0.5) * 3.2;
      const lSide = lr2 > 0.5 ? 1 : -1;
      const lx =
        getTrailCenterX(lz) +
        lSide * (getTrailHalfWidth(lz) + 3.8 + lr1 * 11.0);
      const lCreek = getCreekInfo(lx, lz);

      if (lCreek.bankCarve > 0.35) {
        this.logMesh.setMatrixAt(logIdx, this._hiddenMat);
      } else {
        // Sample BOTH ends of fallen log + embed -0.52m into snowbank so zero splintered ends hover above slopes!
        const lInfo = getTerrainInfo(lx, lz);
        const yaw = lr2 * Math.PI;
        const logAxisX = Math.cos(yaw);
        const logAxisZ = -Math.sin(yaw);
        const lScale = 0.80 + lr1 * 0.55;
        const halfLen = 2.0 * lScale;
        const yEndA = getSnowHeight(lx - logAxisX * halfLen, lz - logAxisZ * halfLen);
        const yEndB = getSnowHeight(lx + logAxisX * halfLen, lz + logAxisZ * halfLen);
        const ly = Math.min(lInfo.y, (yEndA + yEndB) * 0.5) - 0.48;
        const slopeAlong = Math.atan2(yEndB - yEndA, Math.max(0.5, halfLen * 2.0));
        dummy.position.set(lx, ly, lz);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(0, yaw, THREE.MathUtils.clamp(slopeAlong, -0.42, 0.42));
        dummy.scale.set(lScale, lScale, lScale);
        dummy.updateMatrix();
        this.logMesh.setMatrixAt(logIdx, dummy.matrix);
      }
    }
  }

  populateAround(sledZ) {
    const startSlice = Math.floor(-(sledZ + 30.0) / this.sliceStep);
    for (let i = 0; i < this.numSlices; i++) {
      const sliceIdx = startSlice + i;
      const slot = ((sliceIdx % this.numSlices) + this.numSlices) % this.numSlices;
      this._populateSlice(slot, sliceIdx);
    }
    this._markDirty();
  }

  _markDirty() {
    if (this.trunkMesh) {
      this.trunkMesh.instanceMatrix.needsUpdate = true;
      this.boughMesh.instanceMatrix.needsUpdate = true;
      this.snowCapMesh.instanceMatrix.needsUpdate = true;
      if (this.boughMesh.instanceColor) this.boughMesh.instanceColor.needsUpdate = true;
      if (this.snowCapMesh.instanceColor) this.snowCapMesh.instanceColor.needsUpdate = true;
    }
    this.boulderMesh.instanceMatrix.needsUpdate = true;
    this.logMesh.instanceMatrix.needsUpdate = true;
  }

  triggerTreeShake(x, y, z) {
    const slot = this._shakeCursor % 4;
    this._shakeCursor++;
    this.windUniforms.uShakeEvents.value[slot].set(x, y, z, 1.0);
  }

  update(dt, elapsed, sledZ, windStrength) {
    this.windUniforms.uTime.value = elapsed;
    this.windUniforms.uWindStrength.value = windStrength;
    this.barkUniforms.uFrostAmount.value = Math.min(1.0, 0.28 + windStrength * 0.58);

    // Decay any active tree-slalom recoil shakes
    const shakes = this.windUniforms.uShakeEvents.value;
    for (let i = 0; i < 4; i++) {
      if (shakes[i].w > 0.001) {
        shakes[i].w = Math.max(0.0, shakes[i].w - dt * 1.45);
      }
    }

    // Stream new forward slices ahead of the sled as it rockets downhill
    const startSlice = Math.floor(-(sledZ + 30.0) / this.sliceStep);
    let dirty = false;
    for (let i = 0; i < this.numSlices; i++) {
      const sliceIdx = startSlice + i;
      const slot = ((sliceIdx % this.numSlices) + this.numSlices) % this.numSlices;
      if (this._sliceKeys[slot] !== sliceIdx) {
        this._populateSlice(slot, sliceIdx);
        dirty = true;
      }
    }
    if (dirty) this._markDirty();
  }

  /**
   * Fast spatial check for trunk/boulder collisions AND < 3.8m Tree-Slalom Near-Misses!
   */
  checkSledInteractions(sledX, sledY, sledZ, speed) {
    let collision = null;
    const nearMisses = [];

    const sledRad = 0.85;
    const nearMissDist = 3.8;

    for (let i = 0; i < this.maxTrees; i++) {
      const t = this.trees[i];
      if (!t.active) continue;
      const dz = sledZ - t.z;
      if (dz > 5.5 || dz < -5.5) continue;
      const dx = sledX - t.x;
      if (dx > 5.5 || dx < -5.5) continue;

      const distSq = dx * dx + dz * dz;
      const hitR = t.trunkR + sledRad;

      if (distSq < hitR * hitR) {
        const dist = Math.max(0.001, Math.sqrt(distSq));
        collision = {
          type: 'tree',
          nx: dx / dist,
          nz: dz / dist,
          penetration: hitR - dist,
          x: t.x,
          y: t.y,
          z: t.z,
        };
        t.nearMissed = true;
      } else if (
        !t.nearMissed &&
        speed > 12.5 &&
        distSq < nearMissDist * nearMissDist
      ) {
        t.nearMissed = true;
        this.triggerTreeShake(t.x, t.y, t.z);
        nearMisses.push({
          x: t.x,
          y: t.y + t.height * 0.52,
          z: t.z,
          height: t.height,
          dist: Math.sqrt(distSq),
        });
      }
    }

    if (!collision) {
      for (let i = 0; i < this.maxBoulders; i++) {
        const b = this.boulders[i];
        if (!b.active) continue;
        const dz = sledZ - b.z;
        if (dz > 4.5 || dz < -4.5) continue;
        const dx = sledX - b.x;
        if (dx > 4.5 || dx < -4.5) continue;
        if (sledY > b.y + b.radius + 0.9) continue;

        const distSq = dx * dx + dz * dz;
        const hitR = b.radius + sledRad * 0.85;
        if (distSq < hitR * hitR) {
          const dist = Math.max(0.001, Math.sqrt(distSq));
          collision = {
            type: 'boulder',
            nx: dx / dist,
            nz: dz / dist,
            penetration: hitR - dist,
            x: b.x,
            y: b.y,
            z: b.z,
          };
          break;
        }
      }
    }

    return { collision, nearMisses };
  }

  /**
   * Gently nudges Chase Camera XZ clear of nearby spruce canopies so boughs never clip the lens!
   */
  nudgeCameraClear(camX, camZ) {
    let outX = camX;
    let outZ = camZ;
    const minClear = 4.8;
    for (let i = 0; i < this.maxTrees; i++) {
      const t = this.trees[i];
      if (!t.active) continue;
      const dz = outZ - t.z;
      if (dz > minClear || dz < -minClear) continue;
      const dx = outX - t.x;
      if (dx > minClear || dx < -minClear) continue;
      const distSq = dx * dx + dz * dz;
      if (distSq < minClear * minClear) {
        const dist = Math.max(0.05, Math.sqrt(distSq));
        const push = minClear - dist;
        outX += (dx / dist) * push;
        outZ += (dz / dist) * push;
      }
    }
    return { x: outX, z: outZ };
  }

  /**
   * Used by Frame-0 attract autopilot so it threads gracefully around sentinel spruces!
   */
  getAutopilotAvoidance(sledX, sledZ) {
    let steerPush = 0;
    for (let i = 0; i < this.maxTrees; i++) {
      const t = this.trees[i];
      if (!t.active) continue;
      const ahead = sledZ - t.z;
      if (ahead < 0.5 || ahead > 28.0) continue;
      const dx = sledX - t.x;
      if (Math.abs(dx) > 5.5) continue;
      const weight = (1.0 - ahead / 28.0) * (1.0 - Math.abs(dx) / 5.5);
      steerPush += (dx >= 0 ? 1 : -1) * weight * 2.2;
    }
    return steerPush;
  }
}
