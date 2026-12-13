// roads/outrun.js — Option 1 ("OUTRUN", ROAD_MODES[0], Key 1)
// Coastal Twilight Highway with Headless Blender 4.5 California Fan Palms,
// Aero-Curved Highway Lamps & Beveled Concrete Barriers, Smooth Atmospheric
// Coastal Horizon Hills & Dusk Ocean (ZERO wireframe triangle mountains!)

function createSoftPoolTexture(THREE, innerRgba, midRgba) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.42, midRgba);
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoadWorld({ THREE, scene, neonColor, v2Assets }) {
  const group = new THREE.Group();
  group.name = 'OutrunCoastalWorld';
  group.visible = false;
  scene.add(group);

  // ==========================================================================
  // 1. MODE METADATA OVERRIDES (Smooth California Coastal Twilight Palette)
  // ==========================================================================
  const modeOverrides = {
    segmentLength: 16,
    showSun: true,
    sunTexIndex: 0,
    showTerrain: false, // Completely replaces dated wireframe polygon mountain chunks!
    showStars: true,
    showCity: false,
    showMidgarCity: false,
    showMakoReactor: false,
    skyTopHex: '#0d0924',
    skyMidHex: '#281344',
    skyHorizonHex: '#7d2f5c',
    fogHex: '#331747',
    fogDensity: 0.0028,
    roadColorHex: '#2a2436',
    roadRoughness: 0.70,
    roadMetalness: 0.03,
    laneDashes: ['#ff9d4a', '#ff5ea6'],
    underglowHex: '#ff2a85',
    cssCyan: '#00e5ff',
    cssMagenta: '#ff2a85',
    cssBgDeep: '#0d0924',
    hemiSkyHex: '#7e5596',
    hemiGroundHex: '#150c1e',
    hemiIntensity: 0.56,
    sunKeyHex: '#ff9a62',
    sunKeyIntensity: 2.35,
    sunKeyDir: [-0.62, 0.42, -0.66],
    rimHex: '#60b8f0',
    rimIntensity: 0.40,
    rimDir: [0.64, 0.34, 0.68],
    lampPools: {
      spacing: 8,
      zPhaseOffset: 4.0,
      color: '#ffa462',
      intensity: 34,
      distance: 24,
      y: 6.4,
      xAlternating: 5.8
    }
  };

  // ==========================================================================
  // 2. SMOOTH ATMOSPHERIC COASTAL DUSK OCEAN & DISTANT HEADLAND SILHOUETTES
  // ==========================================================================
  // Wide atmospheric twilight coastal bay flanking both sides of the elevated coastal highway
  const oceanUniforms = {
    uTime: { value: 0 },
    uScrollZ: { value: 0 },
    uAudioBass: { value: 0 }
  };
  const oceanMat = new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uScrollZ;
      uniform float uAudioBass;
      varying vec3 vWorldPos;

      float ocHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float ocNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(ocHash(i), ocHash(i + vec2(1.0, 0.0)), u.x),
          mix(ocHash(i + vec2(0.0, 1.0)), ocHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float dist = length(vWorldPos.xz - vec2(0.0, 12.0));
        float roadDist = abs(vWorldPos.x);

        // Smooth dark twilight coastal bluff shoulder near highway (9..18m), opening into shimmering Pacific twilight ocean beyond!
        float oceanBlend = smoothstep(15.5, 22.0, roadDist);
        vec2 waveCoord = vec2(vWorldPos.x * 0.14, (vWorldPos.z - uScrollZ * 0.35) * 0.24);
        float w1 = ocNoise(waveCoord + vec2(uTime * 0.18, -uTime * 0.12));
        float w2 = ocNoise(waveCoord * 2.35 - vec2(uTime * 0.14, uTime * 0.20));
        float swell = w1 * 0.6 + w2 * 0.4;

        // Subtle warm golden-coral sunset glint path on the calm dusk bay near horizon
        float sunAz = exp(-pow(vWorldPos.x * 0.011, 2.0));
        float horizonProx = smoothstep(-40.0, -290.0, vWorldPos.z);
        float shimmer = pow(swell, 3.2) * (0.35 + 1.15 * sunAz) * (0.28 + 0.72 * horizonProx);

        vec3 bluffCol = vec3(0.045, 0.032, 0.068) * (0.85 + 0.3 * w1);
        vec3 deepSea = mix(vec3(0.024, 0.018, 0.062), vec3(0.11, 0.042, 0.14), horizonProx);
        vec3 sunGlint = vec3(1.05, 0.48, 0.34) * shimmer * (0.48 + uAudioBass * 0.10);
        vec3 skyBounce = vec3(0.28, 0.10, 0.28) * horizonProx * 0.42;

        vec3 waterCol = deepSea + skyBounce + sunGlint;
        vec3 col = mix(bluffCol, waterCol, oceanBlend);

        // Atmospheric twilight fog blend seamlessly matching scene.fog (#281140)
        float fogAmt = 1.0 - exp(-pow(dist * 0.0029, 2.0));
        vec3 fogCol = mix(vec3(0.157, 0.067, 0.251), vec3(0.48, 0.16, 0.34), horizonProx * 0.62);
        col = mix(col, fogCol, clamp(fogAmt * 0.92, 0.0, 0.94));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthWrite: true,
    fog: false
  });

  // Left and right ground/ocean planes outside road width (dropped to Y = -0.14 & |X| >= 9.25 for zero coplanar grazing)
  for (const side of [-1, 1]) {
    const flank = new THREE.Mesh(new THREE.PlaneGeometry(340, 420), oceanMat);
    flank.rotation.x = -Math.PI / 2;
    flank.position.set(side * (9.25 + 170), -0.14, -180);
    group.add(flank);
  }

  // Smooth Silhouetted California Coastal Mountain Ridges on the Far Horizon (ZERO wireframe, ZERO edge cutoff!)
  function createCoastalRidge({ side, zPos, xInner, xOuter, peaks, baseHex, crestHex, opacity = 1.0 }) {
    const ridgeGroup = new THREE.Group();
    const shape = new THREE.Shape();
    const pts = [];
    const steps = 72;
    let maxY = 1.0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const xMag = xInner + (xOuter - xInner) * t;
      let h = 0;
      for (const pk of peaks) {
        const d = (xMag - pk.x) / pk.w;
        h += pk.h * Math.exp(-d * d);
      }
      h += Math.sin(xMag * 0.048) * 1.4 + Math.cos(xMag * 0.11) * 0.7;
      const innerFade = Math.min(1, Math.pow(t / 0.16, 1.7));
      const y = -1.6 + Math.max(0, h) * innerFade;
      if (y > maxY) maxY = y;
      pts.push(new THREE.Vector2(side * xMag, y));
    }
    if (side < 0) pts.reverse();

    shape.moveTo(pts[0].x, -6.0);
    for (const p of pts) shape.lineTo(p.x, p.y);
    shape.lineTo(pts[pts.length - 1].x, -6.0);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uBaseCol: { value: new THREE.Color(baseHex) },
        uCrestCol: { value: new THREE.Color(crestHex) },
        uMaxY: { value: maxY },
        uOpacity: { value: opacity }
      },
      vertexShader: /* glsl */ `
        varying float vY;
        void main() {
          vY = position.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uBaseCol;
        uniform vec3 uCrestCol;
        uniform float uMaxY;
        uniform float uOpacity;
        varying float vY;
        void main() {
          float h = clamp((vY + 1.6) / max(uMaxY + 1.6, 1.0), 0.0, 1.0);
          vec3 col = mix(uBaseCol, uCrestCol, smoothstep(0.05, 0.92, h));
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
      transparent: opacity < 0.99,
      fog: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.z = zPos;
    mesh.renderOrder = -5;
    ridgeGroup.add(mesh);
    return ridgeGroup;
  }

  // Far misty coastal range spanning seamlessly off-screen (leaves central X in [-24, +24] open twilight ocean!)
  group.add(createCoastalRidge({
    side: -1,
    zPos: -292,
    xInner: 24,
    xOuter: 490,
    peaks: [
      { x: 76, h: 14, w: 38 },
      { x: 144, h: 28, w: 56 },
      { x: 232, h: 24, w: 68 },
      { x: 345, h: 30, w: 85 },
      { x: 455, h: 24, w: 80 }
    ],
    baseHex: '#180c30',
    crestHex: '#421d52',
    opacity: 0.92
  }));
  group.add(createCoastalRidge({
    side: 1,
    zPos: -292,
    xInner: 24,
    xOuter: 490,
    peaks: [
      { x: 82, h: 15, w: 40 },
      { x: 152, h: 30, w: 58 },
      { x: 244, h: 25, w: 68 },
      { x: 355, h: 28, w: 84 },
      { x: 465, h: 23, w: 80 }
    ],
    baseHex: '#180c30',
    crestHex: '#421d52',
    opacity: 0.92
  }));

  // Closer dark Pacific Palisades / Malibu headland silhouettes melting cleanly into the dusk bay
  group.add(createCoastalRidge({
    side: -1,
    zPos: -268,
    xInner: 34,
    xOuter: 460,
    peaks: [
      { x: 88, h: 10, w: 34 },
      { x: 162, h: 19, w: 52 },
      { x: 258, h: 16, w: 64 },
      { x: 375, h: 20, w: 78 }
    ],
    baseHex: '#0e071e',
    crestHex: '#24113d'
  }));
  group.add(createCoastalRidge({
    side: 1,
    zPos: -268,
    xInner: 34,
    xOuter: 460,
    peaks: [
      { x: 92, h: 11, w: 36 },
      { x: 168, h: 18, w: 50 },
      { x: 266, h: 15, w: 64 },
      { x: 382, h: 19, w: 78 }
    ],
    baseHex: '#0e071e',
    crestHex: '#24113d'
  }));

  // Delicate distant coastal bay city lights twinkling along the headland base
  const coastLightCount = 96;
  const coastPos = new Float32Array(coastLightCount * 3);
  const coastCol = new Float32Array(coastLightCount * 3);
  let seed = 198409;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const lightPalette = [
    new THREE.Color('#ffdca4'),
    new THREE.Color('#ff9860'),
    new THREE.Color('#ff729a'),
    new THREE.Color('#80e8ff')
  ];
  for (let i = 0; i < coastLightCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const xMag = 38 + rand() * 175;
    coastPos[i * 3] = side * xMag;
    coastPos[i * 3 + 1] = 0.2 + rand() * 5.2;
    coastPos[i * 3 + 2] = -265 + rand() * 4.0;
    const c = lightPalette[Math.floor(rand() * lightPalette.length)];
    coastCol[i * 3] = c.r;
    coastCol[i * 3 + 1] = c.g;
    coastCol[i * 3 + 2] = c.b;
  }
  const coastGeo = new THREE.BufferGeometry();
  coastGeo.setAttribute('position', new THREE.BufferAttribute(coastPos, 3));
  coastGeo.setAttribute('color', new THREE.BufferAttribute(coastCol, 3));
  const coastGlowTex = createSoftPoolTexture(THREE, 'rgba(255, 255, 255, 1.0)', 'rgba(255, 240, 220, 0.55)');
  const coastLights = new THREE.Points(
    coastGeo,
    new THREE.PointsMaterial({
      size: 1.5,
      map: coastGlowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      sizeAttenuation: true
    })
  );
  group.add(coastLights);

  // ==========================================================================
  // 3. HEADLESS BLENDER 4.5 16m HIGHWAY SEGMENTS (Lamps + Barriers + Fan Palms)
  // ==========================================================================
  const lampPoolTex = createSoftPoolTexture(THREE, 'rgba(255, 186, 118, 0.44)', 'rgba(255, 110, 88, 0.14)');
  const lampPoolMat = new THREE.MeshBasicMaterial({
    map: lampPoolTex,
    transparent: true,
    opacity: 0.20,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const lampPoolGeo = new THREE.PlaneGeometry(4.4, 5.6);
  lampPoolGeo.rotateX(-Math.PI / 2);

  // Subtle elevated promenade planter curb outside the concrete highway barrier
  const vergeMat = new THREE.MeshStandardMaterial({
    name: 'outrun_verge',
    color: 0x2c2438,
    roughness: 0.90,
    metalness: 0.02,
    envMapIntensity: 0.22
  });

  let segmentVariants = null;
  let loadPromise = null;

  function buildSegmentVariants(lampModel, palmModel) {
    // 3 organically varied 16m highway tiles (2 heroic California fan palms per 16m — classic Sunset/PCH cadence + 60 FPS!)
    const palmLayouts = [
      [
        { x: -12.8, z: -4.2, rotY: 0.45, scale: 1.04 },
        { x: 12.9,  z: 2.6,  rotY: 3.55, scale: 1.08 }
      ],
      [
        { x: -13.4, z: 3.2,  rotY: 1.85, scale: 0.96 },
        { x: 12.6,  z: -4.8, rotY: 0.95, scale: 1.02 }
      ],
      [
        { x: -12.5, z: -1.4, rotY: 3.15, scale: 1.10 },
        { x: 13.5,  z: 4.4,  rotY: 4.65, scale: 0.98 }
      ]
    ];

    return palmLayouts.map((palms, vIdx) => {
      const assembly = new THREE.Group();

      // 1. Continuous 16m beveled concrete coastal barriers + aero-curved highway lamps (2x 8m modules per side)
      // Tiny Z scale (0.9975) prevents coplanar end-cap z-fighting at z=0 and z=+-8!
      for (const side of [-1, 1]) {
        for (const zOff of [-4.0, 4.0]) {
          const lamp = lampModel.clone(true);
          // outrun_highway_lamp.glb faces -X with barrier inner face at X = -0.36;
          // at X = +9.42 inner face aligns flush at +9.06 (just outside 18m asphalt!)
          lamp.position.set(side * 9.42, 0, zOff);
          lamp.rotation.y = side > 0 ? 0 : Math.PI;
          lamp.scale.set(1, 1, 0.9975);
          assembly.add(lamp);
        }

        // Raised coastal boulevard verge strip strictly outside barrier outer face (X >= 10.0) & shrunk in Z to avoid seams
        const verge = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.22, 15.94), vergeMat);
        verge.position.set(side * 14.0, 0.11, 0);
        assembly.add(verge);
      }

      // 2. Sculpted Blender 4.5 California Fan Palms lining both coastal boulevards
      for (const pc of palms) {
        const palm = palmModel.clone(true);
        palm.position.set(pc.x, 0.14, pc.z);
        palm.rotation.y = pc.rotY;
        palm.scale.setScalar(pc.scale);
        assembly.add(palm);
      }

      const merged = v2Assets.mergeGroupByMaterial(assembly, `OutrunV2Segment_${vIdx}`);

      // Add soft grounded downward warm lamp pools cleanly above asphalt (Y=0.024, polygonOffset, clear of curb)
      for (const side of [-1, 1]) {
        for (const zOff of [-4.0, 4.0]) {
          const pool = new THREE.Mesh(lampPoolGeo, lampPoolMat);
          pool.position.set(side * 6.1, 0.024, zOff);
          pool.renderOrder = 1;
          merged.add(pool);
        }
      }

      return merged;
    });
  }

  function ensureAssetsLoaded() {
    if (segmentVariants) return Promise.resolve(true);
    if (loadPromise) return loadPromise;
    loadPromise = v2Assets.loadModels(['outrun_highway_lamp', 'la_palm_tree']).then((models) => {
      if (models.outrun_highway_lamp && models.la_palm_tree) {
        segmentVariants = buildSegmentVariants(models.outrun_highway_lamp, models.la_palm_tree);
        return true;
      }
      return false;
    });
    return loadPromise;
  }

  function createSegment(index) {
    if (!segmentVariants || segmentVariants.length === 0) return null;
    const proto = segmentVariants[index % segmentVariants.length];
    const seg = proto.clone(true);
    // Deterministic tiny alternating Y stagger prevents any adjacent 16m tile seam z-fighting
    seg.userData.yStagger = (index % 2) * 0.006;
    return seg;
  }

  let scrollAccum = 0;

  function update({ dt = 0.016, elapsed = 0, baseSpeed = 48, metrics }) {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    const bass = metrics?.bass || 0;
    scrollAccum = (scrollAccum + baseSpeed * safeDt) % 256.0;
    oceanUniforms.uTime.value = elapsed;
    oceanUniforms.uScrollZ.value = scrollAccum;
    oceanUniforms.uAudioBass.value = bass;
  }

  return {
    group,
    usesV2Segments: true,
    modeOverrides,
    ensureAssetsLoaded,
    createSegment,
    update
  };
}
