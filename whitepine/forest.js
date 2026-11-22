import * as THREE from 'three';
import {
  getSnowHeight,
  getTrailCenterX,
  getTrailHalfWidth,
  getCreekInfo,
} from './terrain.js';

// -----------------------------------------------------------------------------
// Deterministic PRNG for repeatable scenic forest layout
// -----------------------------------------------------------------------------

function hash11(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// -----------------------------------------------------------------------------
// Procedural Bark Texture (Zero External Assets)
// -----------------------------------------------------------------------------

function createSpruceBarkTexture() {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const u = x / w;
      const v = y / h;
      const ridge =
        Math.sin(u * Math.PI * 16.0 + Math.sin(v * Math.PI * 6.0) * 1.4) * 0.5 +
        0.5;
      const grain = hash11(x * 13.7 + y * 57.3);
      const fissure = Math.pow(ridge, 1.8) * 0.72 + grain * 0.28;
      // Windward frost dusting along one side of the trunk
      const frost = Math.max(0, Math.sin(u * Math.PI * 2.0)) * 0.28 * grain;

      const r = Math.min(255, Math.round((46 + fissure * 44 + frost * 165)));
      const g = Math.min(255, Math.round((33 + fissure * 34 + frost * 175)));
      const b = Math.min(255, Math.round((27 + fissure * 28 + frost * 195)));
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPineNeedleTexture() {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const u = x / w;
      const v = y / h;
      const needle =
        Math.sin((u * 26.0 + v * 14.0) * Math.PI) * 0.5 +
        Math.sin((u * 18.0 - v * 22.0) * Math.PI) * 0.5;
      const grain = hash11(x * 19.3 + y * 41.7);
      const shade = 0.72 + 0.24 * (needle * 0.5 + 0.5) + (grain - 0.5) * 0.22;
      // Subtle frost specks caught on evergreen needles
      const frost = grain > 0.91 && v > 0.35 ? 0.55 : 0.0;
      data[idx] = Math.min(255, Math.round((shade * 195) + frost * 215));
      data[idx + 1] = Math.min(255, Math.round((shade * 225) + frost * 225));
      data[idx + 2] = Math.min(255, Math.round((shade * 205) + frost * 240));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSnowCrustTexture() {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const u = x / w;
      const v = y / h;
      const billow =
        Math.sin(u * Math.PI * 10.0) * Math.cos(v * Math.PI * 8.0) * 0.08 +
        (hash11(x * 31.1 + y * 17.9) - 0.5) * 0.09;
      const lum = Math.max(0.76, Math.min(0.98, 0.9 + billow));
      data[idx] = Math.round(lum * 242);
      data[idx + 1] = Math.round(lum * 247);
      data[idx + 2] = Math.round(lum * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// -----------------------------------------------------------------------------
// Geometry Merger Helper (Zero External Addons Required)
// -----------------------------------------------------------------------------

function mergeIndexedGeometries(geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;

  for (const g of geos) {
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    const uv = g.attributes.uv ? g.attributes.uv.array : null;
    const col = g.attributes.color ? g.attributes.color.array : null;
    const count = g.attributes.position.count;

    positions.set(pos, vOff * 3);
    normals.set(norm, vOff * 3);
    if (uv) {
      uvs.set(uv, vOff * 2);
    }
    if (col) {
      colors.set(col, vOff * 3);
    } else {
      for (let k = 0; k < count * 3; k++) colors[vOff * 3 + k] = 1.0;
    }

    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) {
        indices[iOff + i] = idxArr[i] + vOff;
      }
      iOff += idxArr.length;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOff + i] = vOff + i;
      }
      iOff += count;
    }
    vOff += count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

// -----------------------------------------------------------------------------
// Sculptural Shaggy Multi-Tier Snow-Laden Alpine Spruce/Pine Geometries
// Normalized to height = 1.0 (base at y = 0, spire tip at y = 1.04)
// -----------------------------------------------------------------------------

function buildScallopedBoughWhorl({
  yTop,
  yBottom,
  radius,
  lobes,
  phase,
  droop,
  isSnowCap,
}) {
  const radSegs = 28;
  const rings = isSnowCap ? 3 : 4;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const innerColor = isSnowCap
    ? new THREE.Color(0xcbd9ec)
    : new THREE.Color(0x0b1d14);
  const midColor = isSnowCap
    ? new THREE.Color(0xe1ebf6)
    : new THREE.Color(0x183d29);
  const tipColor = isSnowCap
    ? new THREE.Color(0xb6cce4)
    : new THREE.Color(0x25563b);
  const underColor = isSnowCap
    ? new THREE.Color(0x7d9cc2)
    : new THREE.Color(0x08150f);

  const tmpCol = new THREE.Color();

  for (let r = 0; r <= rings; r++) {
    const rt = r / rings;
    for (let s = 0; s <= radSegs; s++) {
      const st = s / radSegs;
      const a = st * Math.PI * 2.0;

      // Asymmetric shaggy alpine spruce branch fingers (breaks horizontal striping!)
      const primaryLobe = Math.cos(a * lobes + phase);
      const asymLobe = Math.sin(a * (lobes - 2) - phase * 1.7) * 0.55;
      const frondSpray = Math.cos(a * (lobes * 2 + 1) + phase * 2.3) * 0.32;
      const lobeWave = primaryLobe * 0.34 + asymLobe * 0.16 + frondSpray * 0.08;
      const branchFactor = Math.max(0.46, 1.0 + lobeWave);

      // Individual branch vertical sag + organic snow pocket breakup
      const sag = droop * (0.45 + 0.72 * Math.max(0.0, primaryLobe * 0.65 + 0.35));
      const snowPocket = THREE.MathUtils.clamp(0.76 + primaryLobe * 0.24 + asymLobe * 0.14, 0.42, 1.02);

      let rad = 0;
      let y = yTop;

      if (isSnowCap) {
        // Thick organic pillowed snow mounds hugging individual spruce branch sprays
        if (r === 0) {
          rad = radius * 0.035;
          y = yTop + 0.024;
          tmpCol.copy(innerColor);
        } else if (r === 1) {
          rad = radius * 0.54 * branchFactor * snowPocket;
          y =
            THREE.MathUtils.lerp(yTop + 0.016, yBottom + 0.05, 0.44) +
            0.022 * Math.max(0, primaryLobe);
          tmpCol.copy(midColor);
        } else if (r === 2) {
          rad = radius * 0.90 * branchFactor * snowPocket;
          y = yBottom + 0.034 - sag * 0.95;
          tmpCol.copy(tipColor);
        } else {
          rad = radius * 0.78 * branchFactor * snowPocket;
          y = yBottom + 0.008 - sag * 1.02;
          tmpCol.copy(underColor);
        }
      } else {
        // Deep shaggy evergreen needle fronds projecting outward beneath the snow pillows
        if (r === 0) {
          rad = radius * 0.03;
          y = yTop;
          tmpCol.copy(innerColor);
        } else if (r === 1) {
          rad = radius * 0.58 * branchFactor;
          y = THREE.MathUtils.lerp(yTop, yBottom + 0.022, 0.48);
          tmpCol.copy(midColor);
        } else if (r === 2) {
          rad = radius * 1.07 * branchFactor;
          y = yBottom - sag * 1.08 + frondSpray * 0.014;
          tmpCol.copy(tipColor);
        } else if (r === 3) {
          rad = radius * 0.72 * branchFactor;
          y = yBottom - sag * 0.55 - 0.018;
          tmpCol.copy(underColor);
        } else {
          rad = radius * 0.14;
          y = yBottom + 0.02;
          tmpCol.copy(underColor);
        }
      }

      positions.push(Math.cos(a) * rad, y, Math.sin(a) * rad);
      uvs.push(st * 4.0, rt * 2.0);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const rowLen = radSegs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radSegs; s++) {
      const a = r * rowLen + s;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildAlpinePineGeometries() {
  // 1) Tapered Spruce Trunk (sunk slightly below 0 so roots anchor cleanly on steep slopes)
  const trunkGeo = new THREE.CylinderGeometry(0.018, 0.068, 0.96, 7, 5, false);
  trunkGeo.translate(0, 0.42, 0);
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const y = tPos.getY(i);
    // Subtle organic trunk flare at base & slight alpine wind bend near crown
    const flare = y < 0.08 ? 1.0 + (0.08 - y) * 3.8 : 1.0;
    const lean = Math.max(0, y - 0.25) * 0.016;
    tPos.setX(i, tPos.getX(i) * flare + lean);
    tPos.setZ(i, tPos.getZ(i) * flare);
  }
  trunkGeo.computeVertexNormals();

  // 2) 7 Multi-Tier Scalloped Boughs + Matching Draped Snow-Caps
  const tiers = [
    { yTop: 0.34, yBottom: 0.14, radius: 0.34, lobes: 9, phase: 0.2, droop: 0.048 },
    { yTop: 0.47, yBottom: 0.26, radius: 0.30, lobes: 8, phase: 1.1, droop: 0.044 },
    { yTop: 0.60, yBottom: 0.39, radius: 0.255, lobes: 8, phase: 2.3, droop: 0.040 },
    { yTop: 0.72, yBottom: 0.52, radius: 0.21, lobes: 7, phase: 0.6, droop: 0.036 },
    { yTop: 0.83, yBottom: 0.65, radius: 0.165, lobes: 7, phase: 1.9, droop: 0.030 },
    { yTop: 0.93, yBottom: 0.77, radius: 0.118, lobes: 6, phase: 3.0, droop: 0.024 },
    { yTop: 1.02, yBottom: 0.88, radius: 0.072, lobes: 5, phase: 0.9, droop: 0.018 },
  ];

  const boughParts = [];
  const snowParts = [];

  for (const t of tiers) {
    boughParts.push(buildScallopedBoughWhorl({ ...t, isSnowCap: false }));
    snowParts.push(buildScallopedBoughWhorl({ ...t, isSnowCap: true }));
  }

  // Sculptural snow spire crown cap
  const crownGeo = new THREE.ConeGeometry(0.046, 0.11, 7, 1);
  crownGeo.translate(0, 1.015, 0);
  const crownColors = new Float32Array(crownGeo.attributes.position.count * 3);
  for (let i = 0; i < crownGeo.attributes.position.count; i++) {
    crownColors[i * 3] = 0.84;
    crownColors[i * 3 + 1] = 0.89;
    crownColors[i * 3 + 2] = 0.95;
  }
  crownGeo.setAttribute('color', new THREE.BufferAttribute(crownColors, 3));
  crownGeo.computeVertexNormals();
  snowParts.push(crownGeo);

  const boughGeo = mergeIndexedGeometries(boughParts);
  const snowCapGeo = mergeIndexedGeometries(snowParts);

  return { trunkGeo, boughGeo, snowCapGeo };
}

// -----------------------------------------------------------------------------
// Snow-Dusted Alpine Granite Boulder & Fallen Snow-Blanketed Log Geometries
// -----------------------------------------------------------------------------

function buildSnowGraniteBoulderGeo() {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Faceted alpine granite displacement
    const d1 = Math.sin(v.x * 3.1 + v.z * 2.4) * Math.cos(v.y * 2.7);
    const d2 = Math.sin(v.y * 5.2 - v.x * 4.1) * 0.5;
    const scale = 0.84 + d1 * 0.16 + d2 * 0.08;
    v.multiplyScalar(scale);
    v.y *= 0.68; // Naturally broad grounded boulder silhouette
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  // Vertex-colored slope-based snow dusting over dark wet alpine granite
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const rockCol = new THREE.Color(0x2e3540);
  const snowCol = new THREE.Color(0xd5e1ef);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const py = pos.getY(i);
    const snowMask = THREE.MathUtils.smoothstep(ny + py * 0.25, 0.26, 0.62);
    tmp.lerpColors(rockCol, snowCol, snowMask);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function buildFallenSnowLogGeo() {
  const geo = new THREE.CylinderGeometry(0.22, 0.34, 4.6, 8, 6);
  geo.rotateZ(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bend = Math.sin(x * 0.7) * 0.08;
    const snowPuff = y > 0.08 ? 0.065 * Math.min(1.0, y * 4.0) : 0.0;
    pos.setXYZ(i, x, y + bend + snowPuff, z);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const barkCol = new THREE.Color(0x3a2a20);
  const snowCol = new THREE.Color(0xd4e0ee);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const snowMask = THREE.MathUtils.smoothstep(ny, 0.32, 0.72);
    tmp.lerpColors(barkCol, snowCol, snowMask);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// -----------------------------------------------------------------------------
// Custom Vertex-Shader Gusting Blizzard Wind Sway + Localized Tree-Slalom Shake
// -----------------------------------------------------------------------------

function attachWindSwayShader(material, sharedUniforms, cacheKey) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.uniforms.uWindDir = sharedUniforms.uWindDir;
    shader.uniforms.uShakeEvents = sharedUniforms.uShakeEvents;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform vec2 uWindDir;
        uniform vec4 uShakeEvents[4];
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        {
          vec3 instOrigin = vec3(0.0);
          #ifdef USE_INSTANCING
            instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #endif

          // Smooth quadratic cantilever tree bend from root (0) to crown (1)
          float hFlex = pow(clamp(transformed.y, 0.0, 1.05), 1.78);
          float phase = instOrigin.x * 0.085 + instOrigin.z * 0.062;
          float gust = sin(uTime * 1.75 + phase) * 0.65 +
                       sin(uTime * 3.45 - instOrigin.x * 0.14 + instOrigin.z * 0.11) * 0.35;
          float leanBias = 0.25 + 0.55 * uWindStrength;
          float swayAmp = (leanBias + gust * (0.28 + 0.58 * uWindStrength)) * 0.068 * hFlex;

          transformed.x += uWindDir.x * swayAmp;
          transformed.z += uWindDir.y * swayAmp;

          // Localized high-frequency Tree-Slalom recoil shake when the sled threads close!
          for (int k = 0; k < 4; k++) {
            float imp = uShakeEvents[k].w;
            if (imp > 0.005) {
              vec2 d = instOrigin.xz - uShakeEvents[k].xz;
              if (dot(d, d) < 5.5) {
                float shudder = sin(uTime * 28.0 + phase * 5.0) * imp * 0.065 * hFlex;
                transformed.x += shudder;
                transformed.z += cos(uTime * 24.0 + phase) * imp * 0.055 * hFlex;
              }
            }
          }
        }
        `
      );
  };
  material.customProgramCacheKey = () => cacheKey;
}

// -----------------------------------------------------------------------------
// Streaming Alpine Pine Forest System (< 6 InstancedMesh Draw Calls Total!)
// -----------------------------------------------------------------------------

export class AlpineForestSystem {
  constructor(scene) {
    this.scene = scene;

    // Shared wind + near-miss shake uniforms across trunk, boughs & snow-caps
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

    // Build zero-Blender geometries
    const { trunkGeo, boughGeo, snowCapGeo } = buildAlpinePineGeometries();
    const boulderGeo = buildSnowGraniteBoulderGeo();
    const logGeo = buildFallenSnowLogGeo();

    const barkTex = createSpruceBarkTexture();
    const needleTex = createPineNeedleTexture();
    const snowCrustTex = createSnowCrustTexture();

    // Materials (calibrated below HDR bloom threshold so sunlit pine snow stays crisp & sculptural)
    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkTex,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.4,
    });
    attachWindSwayShader(trunkMat, this.windUniforms, 'whitepine-trunk-sway-v1');

    const boughMat = new THREE.MeshStandardMaterial({
      map: needleTex,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.01,
      envMapIntensity: 0.35,
    });
    attachWindSwayShader(boughMat, this.windUniforms, 'whitepine-bough-sway-v1');

    const snowCapMat = new THREE.MeshStandardMaterial({
      map: snowCrustTex,
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.5,
    });
    attachWindSwayShader(snowCapMat, this.windUniforms, 'whitepine-snowcap-sway-v1');

    const boulderMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.05,
      envMapIntensity: 0.48,
    });

    const logMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.4,
    });

    // Slice streaming configuration: 58 slices * 4.4m = 255m rolling forest corridor!
    this.sliceStep = 4.4;
    this.numSlices = 58;
    this.treesPerSlice = 8;
    this.bouldersPerSlice = 1;

    this.maxTrees = this.numSlices * this.treesPerSlice; // 464 dense alpine pines!
    this.maxBoulders = this.numSlices * this.bouldersPerSlice; // 58 granite boulders
    this.maxLogs = 29; // 1 fallen snow log every 2nd slice

    this.trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, this.maxTrees);
    this.boughMesh = new THREE.InstancedMesh(boughGeo, boughMat, this.maxTrees);
    this.snowCapMesh = new THREE.InstancedMesh(snowCapGeo, snowCapMat, this.maxTrees);
    this.boulderMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, this.maxBoulders);
    this.logMesh = new THREE.InstancedMesh(logGeo, logMat, this.maxLogs);

    // Shadow setup: boughs & snow-caps cast crisp blue alpine forest shadows onto the snow!
    this.trunkMesh.castShadow = true;
    this.trunkMesh.receiveShadow = true;
    this.boughMesh.castShadow = true;
    this.boughMesh.receiveShadow = true;
    this.snowCapMesh.castShadow = false; // bough already casts the full silhouette shadow
    this.snowCapMesh.receiveShadow = true;
    this.boulderMesh.castShadow = true;
    this.boulderMesh.receiveShadow = true;
    this.logMesh.castShadow = true;
    this.logMesh.receiveShadow = true;

    for (const m of [
      this.trunkMesh,
      this.boughMesh,
      this.snowCapMesh,
      this.boulderMesh,
      this.logMesh,
    ]) {
      m.frustumCulled = false;
      scene.add(m);
    }

    // Active collision & slalom metadata
    this.trees = new Array(this.maxTrees);
    for (let i = 0; i < this.maxTrees; i++) {
      this.trees[i] = {
        active: false,
        x: 0,
        y: 0,
        z: 0,
        trunkR: 0.45,
        height: 11,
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
    this._hiddenMat = new THREE.Matrix4().makeScale(0, 0, 0);

    this.populateAround(0);
  }

  _populateSlice(slot, sliceIdx) {
    this._sliceKeys[slot] = sliceIdx;
    const baseZ = -sliceIdx * this.sliceStep;
    const centerX = getTrailCenterX(baseZ);
    const halfW = getTrailHalfWidth(baseZ);

    const treeBase = slot * this.treesPerSlice;
    const dummy = this._dummy;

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

      if (j === 0 && r4 > 0.62 && sliceIdx > 7) {
        // Tempting Slalom Sentinel Spruce inside the outer glade shoulder (never blocks center launch!)
        side = r2 > 0.5 ? 1 : -1;
        lateralOffset = side * (7.6 + r3 * Math.max(3.5, hW - 10.5));
      } else if (j < 4) {
        // Dense framing alpine treeline hugging the snowbank ridge cleanly outside the riding lane
        lateralOffset = side * (hW + 2.8 + r2 * 13.5);
      } else {
        // Deep majestic alpine forest climbing the valley walls
        lateralOffset = side * (hW + 13.5 + r2 * 44.0);
      }

      const x = cX + lateralOffset;
      const creek = getCreekInfo(x, z);

      // Keep frozen alpine creek ice completely clear of tree trunks!
      if (creek.bankCarve > 0.32) {
        this.trees[idx].active = false;
        this.trunkMesh.setMatrixAt(idx, this._hiddenMat);
        this.boughMesh.setMatrixAt(idx, this._hiddenMat);
        this.snowCapMesh.setMatrixAt(idx, this._hiddenMat);
        continue;
      }

      const y = getSnowHeight(x, z) - 0.28;
      const height = 9.0 + r3 * 8.8; // Towering 9.0m - 17.8m slender alpine spruces!
      const widthScale = height * (0.48 + r4 * 0.18); // Authentic slender snow-shedding alpine conifer proportions!

      dummy.position.set(x, y, z);
      dummy.rotation.set(
        (r1 - 0.5) * 0.06,
        r2 * Math.PI * 2.0,
        (r4 - 0.5) * 0.06
      );
      dummy.scale.set(widthScale, height, widthScale);
      dummy.updateMatrix();

      this.trunkMesh.setMatrixAt(idx, dummy.matrix);
      this.boughMesh.setMatrixAt(idx, dummy.matrix);
      this.snowCapMesh.setMatrixAt(idx, dummy.matrix);

      const rec = this.trees[idx];
      rec.active = true;
      rec.x = x;
      rec.y = y;
      rec.z = z;
      rec.height = height;
      rec.trunkR = Math.max(0.38, widthScale * 0.062);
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
      const by = getSnowHeight(bx, bz) - 0.25;
      const bRad = 1.05 + br1 * 1.45;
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
        lSide * (getTrailHalfWidth(lz) + 0.8 + lr1 * 9.0);
      const lCreek = getCreekInfo(lx, lz);

      if (lCreek.bankCarve > 0.35) {
        this.logMesh.setMatrixAt(logIdx, this._hiddenMat);
      } else {
        const ly = getSnowHeight(lx, lz) + 0.14;
        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(0, lr2 * Math.PI, (lr1 - 0.5) * 0.12);
        const lScale = 0.85 + lr1 * 0.65;
        dummy.scale.set(lScale, lScale, lScale);
        dummy.updateMatrix();
        this.logMesh.setMatrixAt(logIdx, dummy.matrix);
      }
    }
  }

  populateAround(sledZ) {
    // Slices span from behind sled (+34m) out to -220m ahead
    const startSlice = Math.floor(-(sledZ + 34.0) / this.sliceStep);
    for (let i = 0; i < this.numSlices; i++) {
      const sliceIdx = startSlice + i;
      const slot = ((sliceIdx % this.numSlices) + this.numSlices) % this.numSlices;
      this._populateSlice(slot, sliceIdx);
    }
    this._markDirty();
  }

  _markDirty() {
    this.trunkMesh.instanceMatrix.needsUpdate = true;
    this.boughMesh.instanceMatrix.needsUpdate = true;
    this.snowCapMesh.instanceMatrix.needsUpdate = true;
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

    // Decay any active tree-slalom recoil shakes
    const shakes = this.windUniforms.uShakeEvents.value;
    for (let i = 0; i < 4; i++) {
      if (shakes[i].w > 0.001) {
        shakes[i].w = Math.max(0.0, shakes[i].w - dt * 1.45);
      }
    }

    // Stream new forward slices ahead of the sled as it rockets downhill
    const startSlice = Math.floor(-(sledZ + 34.0) / this.sliceStep);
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

    // Only scan slices immediately overlapping sledZ (tiny subset of active array)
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

    // Check snow-dusted granite boulders (only when near ground)
    if (!collision) {
      for (let i = 0; i < this.maxBoulders; i++) {
        const b = this.boulders[i];
        if (!b.active) continue;
        const dz = sledZ - b.z;
        if (dz > 4.5 || dz < -4.5) continue;
        const dx = sledX - b.x;
        if (dx > 4.5 || dx < -4.5) continue;
        if (sledY > b.y + b.radius + 0.9) continue; // Can jump cleanly over boulders!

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
   * Gently nudges Chase Camera XZ clear of nearby pine canopies so boughs never clip the lens!
   */
  nudgeCameraClear(camX, camZ) {
    let outX = camX;
    let outZ = camZ;
    const minClear = 4.6;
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
   * Used by Frame-0 attract autopilot so it threads gracefully around sentinel pines!
   */
  getAutopilotAvoidance(sledX, sledZ) {
    let steerPush = 0;
    for (let i = 0; i < this.maxTrees; i++) {
      const t = this.trees[i];
      if (!t.active) continue;
      const ahead = sledZ - t.z; // positive when tree is ahead (-Z)
      if (ahead < 0.5 || ahead > 28.0) continue;
      const dx = sledX - t.x;
      if (Math.abs(dx) > 5.5) continue;
      const weight = (1.0 - ahead / 28.0) * (1.0 - Math.abs(dx) / 5.5);
      steerPush += (dx >= 0 ? 1 : -1) * weight * 2.2;
    }
    return steerPush;
  }
}
