// ============================================================================
// Option 6 (ROAD_MODES[5], Key 6): AMBIENT TUNNEL
// Tokyo Bay Aqua-Line x Cyberpunk 2077 x Wangan Midnight Subsea Megatunnel
// Matte-first engineering: Heavy riveted steel arch ribs, wall cable trays,
// elevated concrete inspection curbs + stainless handrails, warm recessed
// bulkhead service lamps, and whisper-subtle pelagic glass vault ripples.
// ============================================================================

import { attachWeatheredPBRAndGIShader, mergeSimpleGeometries } from './gi-nightdrive.js';

export function createRoadWorld({ THREE, scene, neonColor, giSystem = null, nanoBanana = null }) {
  const group = new THREE.Group();
  group.name = 'AmbientTunnelWorld';
  group.visible = false;
  scene.add(group);

  const modeOverrides = {
    segmentLength: 12,
    showSun: false,
    showTerrain: false,
    showStars: false,
    showCity: false,
    showMidgarCity: false,
    showMakoReactor: false,
    skyTopHex: '#02050b',
    skyMidHex: '#030812',
    skyHorizonHex: '#040b18',
    fogHex: '#050c18',
    fogDensity: 0.0054,
    roadColorHex: '#202630',
    roadRoughness: 0.66,
    roadMetalness: 0.04,
    laneDashes: ['#46d8f0', '#f0a642'],
    underglowHex: '#0099dd',
    cssCyan: '#00e5ff',
    cssMagenta: '#ffaa22',
    cssBgDeep: '#02050b',
    ambientLightHex: '#101d32',
    ambientIntensity: 1.45,
    horizonLightHex: '#1a6888',
    horizonIntensity: 0.35,
    cityRimHex: '#ffa83c',
    cityRimIntensity: 1.05
  };

  // --------------------------------------------------------------------------
  // 1. SHARED AUDIO-REACTIVE EMISSIVE WAVE MATERIALS FOR TunnelArchLED RIBS
  // --------------------------------------------------------------------------
  const NUM_ARCH_PHASES = 6;
  const archColorDeep = new THREE.Color('#0042c8');
  const archColorCrest = new THREE.Color('#18ccf0');
  const archColorBoost = new THREE.Color('#7cf0ff');
  const archTempColor = new THREE.Color();

  const archWaveMaterials = Array.from({ length: NUM_ARCH_PHASES }, () =>
    new THREE.MeshStandardMaterial({
      color: 0x06162e,
      emissive: new THREE.Color('#0068e0'),
      emissiveIntensity: 1.15,
      roughness: 0.32,
      metalness: 0.45,
      side: THREE.DoubleSide
    })
  );

  const fanRotors = [];

  // --------------------------------------------------------------------------
  // 2. SCROLLING OVERHEAD + LOW CURB BULKHEAD POINTLIGHT POOL (72m loop)
  // --------------------------------------------------------------------------
  const LIGHT_Z_MIN = -54;
  const LIGHT_Z_MAX = 18;
  const LIGHT_SPAN = LIGHT_Z_MAX - LIGHT_Z_MIN; // 72m

  const overheadLights = [
    { color: 0x22c8e8, x: -2.6, y: 7.05, z: -54, baseIntensity: 56, dist: 28 },
    { color: 0xffa030, x: 7.2,  y: 1.40, z: -36, baseIntensity: 32, dist: 18 },
    { color: 0x22c8e8, x: 2.6,  y: 7.05, z: -18, baseIntensity: 56, dist: 28 },
    { color: 0xff9e2c, x: -7.2, y: 1.40, z: 0,   baseIntensity: 32, dist: 18 }
  ].map((cfg) => {
    const light = new THREE.PointLight(cfg.color, cfg.baseIntensity, cfg.dist, 1.85);
    light.position.set(cfg.x, cfg.y, cfg.z);
    group.add(light);
    return { light, baseIntensity: cfg.baseIntensity, baseX: cfg.x };
  });

  // --------------------------------------------------------------------------
  // 3. DISTANT VANISHING-POINT PORTAL HALO AT Z = -245 (fog: false)
  // --------------------------------------------------------------------------
  const portalGroup = new THREE.Group();
  portalGroup.position.set(0, 0, -245);
  group.add(portalGroup);

  function createPortalGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);

    ctx.save();
    ctx.beginPath();
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * Math.PI;
      const c = Math.cos(theta);
      const sign = c >= 0 ? 1 : -1;
      const u = Math.abs(c);
      const nx = sign * Math.pow(u, 0.62);
      const ny = Math.pow(Math.max(0, 1 - u * u), 0.20);
      const px = 256 + nx * 246;
      const py = 252 - (0.38 + 0.58 * ny) * 244;
      if (i === 0) ctx.moveTo(256 + 246, 252);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(256 - 246, 252);
    ctx.closePath();
    ctx.clip();

    const coreGrad = ctx.createRadialGradient(256, 152, 6, 256, 152, 235);
    coreGrad.addColorStop(0.0, 'rgba(215, 248, 255, 0.90)');
    coreGrad.addColorStop(0.20, 'rgba(0, 210, 242, 0.68)');
    coreGrad.addColorStop(0.50, 'rgba(0, 118, 224, 0.28)');
    coreGrad.addColorStop(0.80, 'rgba(4, 34, 78, 0.10)');
    coreGrad.addColorStop(1.0, 'rgba(0, 12, 28, 0.0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, 0, 512, 256);

    const roadGlow = ctx.createRadialGradient(256, 236, 4, 256, 236, 165);
    roadGlow.addColorStop(0.0, 'rgba(255, 210, 132, 0.62)');
    roadGlow.addColorStop(0.35, 'rgba(255, 155, 36, 0.26)');
    roadGlow.addColorStop(1.0, 'rgba(255, 120, 20, 0.0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = roadGlow;
    ctx.fillRect(0, 110, 512, 146);
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const portalGlowMat = new THREE.MeshBasicMaterial({
    map: createPortalGlowTexture(),
    color: neonColor(0xffffff, 1.12),
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const portalGlowDisc = new THREE.Mesh(new THREE.PlaneGeometry(19.4, 8.9), portalGlowMat);
  portalGlowDisc.position.set(0, 4.45, -10);
  portalGroup.add(portalGlowDisc);

  function sampleBorePoint(theta, scaleXY = 1.0) {
    const c = Math.cos(theta);
    const sign = c >= 0 ? 1 : -1;
    const u = Math.abs(c);
    const x = sign * 9.95 * Math.pow(u, 0.62) * scaleXY;
    const y = (3.95 + 4.98 * Math.pow(Math.max(0, 1 - u * u), 0.20)) * scaleXY;
    return { x, y };
  }

  function buildBoreArchCurve(scaleXY) {
    const pts = [];
    const total = 34;
    pts.push(new THREE.Vector3(9.75 * scaleXY, 0.12, 0));
    pts.push(new THREE.Vector3(9.95 * scaleXY, 2.2, 0));
    for (let i = 0; i <= total; i++) {
      const theta = (i / total) * Math.PI;
      const p = sampleBorePoint(theta, scaleXY);
      pts.push(new THREE.Vector3(p.x, p.y, 0));
    }
    pts.push(new THREE.Vector3(-9.95 * scaleXY, 2.2, 0));
    pts.push(new THREE.Vector3(-9.75 * scaleXY, 0.12, 0));
    return new THREE.CatmullRomCurve3(pts, false);
  }

  const portalRingConfigs = [
    { zOff: 18, scale: 0.96, radius: 0.085, hex: '#14c8ea', hdr: 1.25 },
    { zOff: 6,  scale: 0.91, radius: 0.075, hex: '#f29e2c', hdr: 1.20 },
    { zOff: -4, scale: 0.85, radius: 0.075, hex: '#18d4f2', hdr: 1.32 },
    { zOff: -13, scale: 0.78, radius: 0.068, hex: '#76e8fa', hdr: 1.38 }
  ];

  const portalRings = portalRingConfigs.map((cfg, idx) => {
    const curve = buildBoreArchCurve(cfg.scale);
    const geo = new THREE.TubeGeometry(curve, 52, cfg.radius, 8, false);
    const mat = new THREE.MeshBasicMaterial({
      color: neonColor(cfg.hex, cfg.hdr),
      fog: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.z = cfg.zOff;
    portalGroup.add(mesh);
    return { mesh, mat, baseColor: new THREE.Color(cfg.hex), hdr: cfg.hdr, phase: idx * 0.9 };
  });

  // --------------------------------------------------------------------------
  // 4. WHISPER-SUBTLE DEEP-OCEAN GLASS VAULT (85% CAUSTIC REDUCTION, OUTSIDE RIBS)
  // --------------------------------------------------------------------------
  function buildSubseaGlassTubeGeometry(scaleXY = 0.986, zMin = -246, zMax = 26, arcSegs = 40, zSegs = 32) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    const profile = [];
    for (let i = 0; i <= arcSegs; i++) {
      const uArc = i / arcSegs;
      const theta = (0.04 + uArc * 0.92) * Math.PI;
      const p = sampleBorePoint(theta, scaleXY);
      profile.push({ x: p.x, y: p.y, uArc });
    }

    const profNormals = profile.map((_, i) => {
      const prev = profile[Math.max(0, i - 1)];
      const next = profile[Math.min(arcSegs, i + 1)];
      let nx = next.y - prev.y;
      let ny = -(next.x - prev.x);
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      if (nx * (-profile[i].x) + ny * (3.6 - profile[i].y) < 0) {
        nx = -nx;
        ny = -ny;
      }
      return { nx, ny };
    });

    const cols = arcSegs + 1;
    for (let iz = 0; iz <= zSegs; iz++) {
      const vZ = iz / zSegs;
      const z = zMin + (zMax - zMin) * vZ;
      for (let ia = 0; ia <= arcSegs; ia++) {
        const pt = profile[ia];
        const nm = profNormals[ia];
        positions.push(pt.x, pt.y, z);
        normals.push(nm.nx, nm.ny, 0);
        uvs.push(pt.uArc, vZ);
      }
    }

    for (let iz = 0; iz < zSegs; iz++) {
      for (let ia = 0; ia < arcSegs; ia++) {
        const a = iz * cols + ia;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  const subseaGlassUniforms = {
    uTime: { value: 0 },
    uScrollZ: { value: 0 },
    uAudioBass: { value: 0 },
    uBoostBlend: { value: 0 }
  };

  // Whisper-subtle pelagic deep-ocean light ripple strictly in the upper glass window bays
  // outside the heavy riveted steel ribs (~85% reduction, NO bright Voronoi spiderweb!)
  const subseaGlassMat = new THREE.ShaderMaterial({
    uniforms: subseaGlassUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform float uTime;
      uniform float uScrollZ;
      uniform float uAudioBass;
      uniform float uBoostBlend;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;

      float tgHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float tgNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(tgHash(i), tgHash(i + vec2(1.0, 0.0)), u.x),
          mix(tgHash(i + vec2(0.0, 1.0)), tgHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vWorldNormal);
        float ndotv = abs(dot(N, V));
        float fresnel = pow(1.0 - ndotv, 3.6);

        float zTrav = vWorldPos.z - uScrollZ;

        // Mask strictly to recessed window bays BETWEEN the 6m heavy riveted steel structural ribs
        float bayPhase = fract(zTrav / 6.0);
        float ribBayMask = smoothstep(0.06, 0.16, bayPhase) * smoothstep(0.94, 0.84, bayPhase);

        // Whisper-subtle deep-ocean pelagic light undulation (soft organic water swell, zero harsh web!)
        vec2 p = vec2(vUv.x * 7.5, zTrav * 0.14);
        float w1 = tgNoise(p + vec2(uTime * 0.16, -uTime * 0.09));
        float w2 = tgNoise(p * 1.75 - vec2(uTime * 0.11, uTime * 0.14) + vec2(3.7, 1.9));
        float gentleRipple = pow(clamp(w1 * 0.55 + w2 * 0.45, 0.0, 1.0), 2.2);

        // Confine strictly to upper ocean-facing glass crown above the cable trays
        float crownMask = smoothstep(0.18, 0.52, sin(vUv.x * 3.14159));

        vec3 abyssalBlue = mix(vec3(0.008, 0.045, 0.095), vec3(0.025, 0.18, 0.28), crownMask);
        vec3 rippleTint = vec3(0.04, 0.34, 0.44) * gentleRipple * crownMask * 0.24;
        vec3 glassFresnel = vec3(0.05, 0.28, 0.38) * fresnel * 0.18;

        vec3 col = (abyssalBlue * 0.22 + rippleTint + glassFresnel) * ribBayMask * (0.95 + uAudioBass * 0.12);

        float camDist = length(cameraPosition - vWorldPos);
        float distFade = smoothstep(225.0, 26.0, camDist) * smoothstep(2.0, 10.0, camDist);
        float lowerEdgeFade = smoothstep(0.06, 0.20, vUv.x) * smoothstep(0.94, 0.80, vUv.x);

        float alpha = clamp((0.02 + fresnel * 0.065 + gentleRipple * 0.042) * ribBayMask * distFade * lowerEdgeFade, 0.0, 0.11);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false
  });

  const subseaGlassTube = new THREE.Mesh(buildSubseaGlassTubeGeometry(), subseaGlassMat);
  subseaGlassTube.name = 'SubseaGlassFresnelTube';
  subseaGlassTube.renderOrder = 2;
  group.add(subseaGlassTube);

  // --------------------------------------------------------------------------
  // 4B. HIGH-FIDELITY MULTI-PART PROCEDURAL TUNNEL ENGINEERING ASSEMBLY (12m TILE)
  //   - Heavy riveted steel structural tunnel arch ribs + gusset plates & bolts
  //   - Longitudinal steel purlin stringers framing recessed ocean glass bays
  //   - Horizontal multi-tier wall cable-tray conduits & cantilever brackets
  //   - Elevated concrete inspection curbs + tubular stainless safety handrails
  //   - Warm recessed bulkhead service lamps + grounded localized amber curb pools
  // --------------------------------------------------------------------------
  function createWarmPoolTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0.0, 'rgba(255, 204, 118, 0.78)');
    g.addColorStop(0.35, 'rgba(255, 148, 42, 0.36)');
    g.addColorStop(0.72, 'rgba(220, 96, 18, 0.10)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildHighFidelityTunnelDetailTemplate() {
    const template = new THREE.Group();
    template.name = 'TunnelEngineeringDetail';

    const steelGeos = [];
    const cableTrayGeos = [];
    const concreteGeos = [];
    const handrailGeos = [];
    const lampLensGeos = [];
    const giUniforms = giSystem?.uniforms || null;

    // 1. Heavy Riveted Steel Structural Arch Ribs at z = -5.82 and z = 0.0 (every 6m, clear of fans at z=-3!)
    const ribZPositions = [-5.82, 0.0];
    const ribSteps = 16;
    const archPts = [];
    // Lower vertical haunch to full arch profile (scaleXY = 0.942 sits solidly inside GLB bore!)
    archPts.push({ x: 9.28, y: 0.72 });
    archPts.push({ x: 9.38, y: 2.35 });
    for (let i = 0; i <= ribSteps; i++) {
      const theta = (i / ribSteps) * Math.PI;
      archPts.push(sampleBorePoint(theta, 0.942));
    }
    archPts.push({ x: -9.38, y: 2.35 });
    archPts.push({ x: -9.28, y: 0.72 });

    const tmpMat = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const tmpPos = new THREE.Vector3();
    const tmpScale = new THREE.Vector3(1, 1, 1);
    const upY = new THREE.Vector3(0, 1, 0);

    for (const rz of ribZPositions) {
      for (let i = 0; i < archPts.length - 1; i++) {
        const a = archPts[i];
        const b = archPts[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 0.02) continue;

        const dir = new THREE.Vector3(dx / segLen, dy / segLen, 0);
        // Inward radial normal toward (0, 3.5)
        let nx = dy / segLen;
        let ny = -dx / segLen;
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        if (nx * (-mx) + ny * (3.5 - my) < 0) {
          nx = -nx;
          ny = -ny;
        }
        tmpQuat.setFromUnitVectors(upY, dir);

        // Deep riveted I-beam web
        const web = new THREE.BoxGeometry(0.46, segLen + 0.04, 0.16);
        tmpPos.set(mx, my, rz);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        web.applyMatrix4(tmpMat);
        steelGeos.push(web);

        // Wide inner steel flange plate (facing roadway)
        const innerFlange = new THREE.BoxGeometry(0.08, segLen + 0.05, 0.44);
        tmpPos.set(mx + nx * 0.23, my + ny * 0.23, rz);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        innerFlange.applyMatrix4(tmpMat);
        steelGeos.push(innerFlange);

        // Bolted splice gusset plates & 3D rivet stud rows every 3rd segment
        if (i % 3 === 1) {
          const gusset = new THREE.BoxGeometry(0.56, 0.42, 0.50);
          tmpPos.set(mx + nx * 0.04, my + ny * 0.04, rz);
          tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          gusset.applyMatrix4(tmpMat);
          steelGeos.push(gusset);

          // Twin protruding dome rivet heads on inner flange face
          for (const zOff of [-0.13, 0.13]) {
            const rivet = new THREE.BoxGeometry(0.06, 0.08, 0.08);
            tmpPos.set(mx + nx * 0.285, my + ny * 0.285, rz + zOff);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            rivet.applyMatrix4(tmpMat);
            handrailGeos.push(rivet);
          }
        }
      }
    }

    // 2. Longitudinal Steel Purlin Stringers tying ribs together along upper ocean-vault shoulders
    const purlinAngles = [0.16 * Math.PI, 0.32 * Math.PI, 0.68 * Math.PI, 0.84 * Math.PI];
    for (const th of purlinAngles) {
      const p = sampleBorePoint(th, 0.955);
      const purlin = new THREE.BoxGeometry(0.24, 0.22, 12.0);
      purlin.translate(p.x, p.y, 0);
      steelGeos.push(purlin);
    }

    // 3. Elevated Beveled Concrete Inspection Curbs along BOTH sides (|x| = 8.45..9.62, y = 0..0.72)
    for (const side of [-1, 1]) {
      // Main curb walkway block
      const curbMain = new THREE.BoxGeometry(1.12, 0.64, 12.0);
      curbMain.translate(side * 9.04, 0.32, 0);
      concreteGeos.push(curbMain);

      // Chamfered concrete coping nosing lip
      const curbTop = new THREE.BoxGeometry(1.18, 0.11, 11.96);
      curbTop.translate(side * 9.02, 0.68, 0);
      concreteGeos.push(curbTop);

      // Sloped concrete drainage toe apron along asphalt edge
      const curbToe = new THREE.BoxGeometry(0.18, 0.16, 12.0);
      curbToe.translate(side * 8.42, 0.08, 0);
      concreteGeos.push(curbToe);

      // Recessed dark steel expansion joint bands & cast-iron drain grates every 4m
      for (const ez of [-4.0, 0.0, 4.0]) {
        const seam = new THREE.BoxGeometry(1.20, 0.04, 0.08);
        seam.translate(side * 9.02, 0.735, ez);
        steelGeos.push(seam);

        const drain = new THREE.BoxGeometry(0.32, 0.03, 0.56);
        drain.translate(side * 8.20, 0.018, ez + 2.0);
        steelGeos.push(drain);
      }

      // 4. Tubular Brushed-Stainless Safety Handrail atop both inspection curbs
      // Top & mid continuous tubular stainless rails (r = 0.032)
      for (const ry of [1.22, 1.70]) {
        const rail = new THREE.CylinderGeometry(0.032, 0.032, 12.0, 8);
        rail.rotateX(Math.PI / 2);
        rail.translate(side * 8.64, ry, 0);
        handrailGeos.push(rail);
      }
      // Vertical stanchion posts & circular anchor baseplates every 2m
      for (let pz = -5.0; pz <= 5.01; pz += 2.0) {
        const post = new THREE.CylinderGeometry(0.034, 0.038, 1.02, 8);
        post.translate(side * 8.64, 1.22, pz);
        handrailGeos.push(post);

        const baseFlange = new THREE.CylinderGeometry(0.085, 0.095, 0.04, 8);
        baseFlange.translate(side * 8.64, 0.74, pz);
        steelGeos.push(baseFlange);
      }

      // 5. Horizontal Wall Cable-Tray Conduits (3 industrial tiers along lower bore wall)
      const trayHeights = [2.15, 2.68, 3.22];
      for (let ti = 0; ti < trayHeights.length; ti++) {
        const ty = trayHeights[ti];
        const tx = side * (9.24 + ti * 0.04);
        // Perforated channel tray rail
        const tray = new THREE.BoxGeometry(0.28, 0.09, 12.0);
        tray.translate(tx, ty, 0);
        cableTrayGeos.push(tray);

        // Twin heavy armored HV conduit pipes resting inside tray
        for (const pOff of [-0.07, 0.07]) {
          const pipe = new THREE.CylinderGeometry(0.052, 0.052, 12.0, 7);
          pipe.rotateX(Math.PI / 2);
          pipe.translate(tx - side * pOff, ty + 0.085, 0);
          cableTrayGeos.push(pipe);
        }

        // Steel cantilever wall support brackets every 3m
        for (const bz of [-4.5, -1.5, 1.5, 4.5]) {
          const bracket = new THREE.BoxGeometry(0.42, 0.08, 0.12);
          bracket.translate(tx + side * 0.08, ty - 0.06, bz);
          steelGeos.push(bracket);
        }
      }

      // Bolted waterproof electrical junction box at z = -3.0
      const jBox = new THREE.BoxGeometry(0.26, 0.48, 0.38);
      jBox.translate(side * 9.18, 1.58, -3.0);
      steelGeos.push(jBox);

      // 6. Warm Recessed Bulkhead Service Lamps (curb face + caged mid-wall fixtures every 6m!)
      for (const lz of [-3.0, 3.0]) {
        // Low recessed curb bulkhead housing + protective cross-bar + warm amber glass lens
        const curbFrame = new THREE.BoxGeometry(0.10, 0.24, 0.58);
        curbFrame.translate(side * 8.45, 0.44, lz);
        steelGeos.push(curbFrame);

        const curbCage = new THREE.BoxGeometry(0.12, 0.03, 0.56);
        curbCage.translate(side * 8.43, 0.44, lz);
        steelGeos.push(curbCage);

        const curbLens = new THREE.BoxGeometry(0.06, 0.16, 0.46);
        curbLens.translate(side * 8.42, 0.44, lz);
        lampLensGeos.push(curbLens);

        // Mid-wall hooded bulkhead service sconce at y = 1.92m
        const wallHood = new THREE.BoxGeometry(0.24, 0.14, 0.42);
        wallHood.translate(side * 9.04, 1.96, lz);
        steelGeos.push(wallHood);

        const wallLens = new THREE.BoxGeometry(0.14, 0.16, 0.30);
        wallLens.translate(side * 9.00, 1.84, lz);
        lampLensGeos.push(wallLens);
      }
    }

    // Shared matte-first weathered industrial materials fused with Nano Banana + C++ 3-bounce SH GI
    const ribSteelMat = new THREE.MeshStandardMaterial({
      color: 0x26313d,
      roughness: 0.62,
      metalness: 0.58,
      envMapIntensity: 0.65
    });
    const cableTrayMat = new THREE.MeshStandardMaterial({
      color: 0x38424d,
      roughness: 0.56,
      metalness: 0.66,
      envMapIntensity: 0.72
    });
    const curbConcreteMat = new THREE.MeshStandardMaterial({
      color: 0x5c626b,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.35
    });
    const stainlessRailMat = new THREE.MeshStandardMaterial({
      color: 0xb6c2cc,
      roughness: 0.32,
      metalness: 0.82,
      envMapIntensity: 0.85
    });
    const amberLampMat = new THREE.MeshBasicMaterial({
      color: neonColor('#ffaa38', 1.38)
    });

    if (nanoBanana) {
      attachWeatheredPBRAndGIShader(ribSteelMat, {
        texUniform: nanoBanana.getUniform('steel'),
        giUniforms,
        scale: 0.34,
        albedoBlend: 0.44,
        sobelStrength: 0.52,
        grimeStrength: 0.36,
        wetSheen: 0.14,
        giScale: 1.15,
        useLocalTriplanar: true,
        sampleWorldGI: Boolean(giUniforms),
        tag: 'tunnel-rib-steel'
      });
      attachWeatheredPBRAndGIShader(cableTrayMat, {
        texUniform: nanoBanana.getUniform('steel'),
        giUniforms,
        scale: 0.42,
        albedoBlend: 0.38,
        sobelStrength: 0.42,
        grimeStrength: 0.28,
        wetSheen: 0.12,
        giScale: 1.05,
        useLocalTriplanar: true,
        sampleWorldGI: Boolean(giUniforms),
        tag: 'tunnel-cable-tray'
      });
      attachWeatheredPBRAndGIShader(curbConcreteMat, {
        texUniform: nanoBanana.getUniform('concrete'),
        giUniforms,
        scale: 0.30,
        albedoBlend: 0.52,
        sobelStrength: 0.50,
        grimeStrength: 0.38,
        wetSheen: 0.10,
        giScale: 1.18,
        useLocalTriplanar: true,
        sampleWorldGI: Boolean(giUniforms),
        tag: 'tunnel-curb-concrete'
      });
    }

    template.add(new THREE.Mesh(mergeSimpleGeometries(THREE, steelGeos), ribSteelMat));
    template.add(new THREE.Mesh(mergeSimpleGeometries(THREE, cableTrayGeos), cableTrayMat));
    template.add(new THREE.Mesh(mergeSimpleGeometries(THREE, concreteGeos), curbConcreteMat));
    template.add(new THREE.Mesh(mergeSimpleGeometries(THREE, handrailGeos), stainlessRailMat));
    template.add(new THREE.Mesh(mergeSimpleGeometries(THREE, lampLensGeos), amberLampMat));

    // Grounded localized warm amber service light pools directly on the matte asphalt beside each curb lamp
    const warmPoolTex = createWarmPoolTexture();
    const warmPoolMat = new THREE.MeshBasicMaterial({
      map: warmPoolTex,
      color: new THREE.Color('#ffaa3c'),
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const poolGeo = new THREE.PlaneGeometry(3.2, 4.4);
    poolGeo.rotateX(-Math.PI / 2);
    for (const side of [-1, 1]) {
      for (const lz of [-3.0, 3.0]) {
        const pool = new THREE.Mesh(poolGeo, warmPoolMat);
        pool.position.set(side * 7.25, 0.014, lz);
        template.add(pool);
      }
    }

    return template;
  }

  const tunnelDetailTemplate = buildHighFidelityTunnelDetailTemplate();

  // --------------------------------------------------------------------------
  // 5. HIGH-VELOCITY SLIPSTREAM DUST / SPARK STREAKS (STRETCH UNDER BOOST)
  // --------------------------------------------------------------------------
  const STREAK_COUNT = 84;
  const STREAK_Z_MIN = -225;
  const STREAK_Z_MAX = 22;
  const STREAK_Z_SPAN = STREAK_Z_MAX - STREAK_Z_MIN;

  const streakPositions = new Float32Array(STREAK_COUNT * 6);
  const streakColors = new Float32Array(STREAK_COUNT * 6);
  const streakMeta = [];

  const colCyan = new THREE.Color('#22d8f0');
  const colBlue = new THREE.Color('#2d88ff');
  const colAmber = new THREE.Color('#ffaa33');

  let sSeed = 9187;
  const sRand = () => {
    sSeed = (sSeed * 16807) % 2147483647;
    return (sSeed - 1) / 2147483646;
  };

  for (let i = 0; i < STREAK_COUNT; i++) {
    let sx;
    let sy;
    if (i % 3 === 0) {
      sx = (sRand() - 0.5) * 13.8;
      sy = 6.25 + sRand() * 1.95;
    } else {
      const side = i % 2 === 0 ? 1 : -1;
      sx = side * (6.85 + sRand() * 1.35);
      sy = 0.85 + sRand() * 5.2;
    }
    const sz = STREAK_Z_MIN + sRand() * STREAK_Z_SPAN;
    const speedMul = 0.88 + sRand() * 0.42;
    const baseLen = 1.25 + sRand() * 1.05;

    streakMeta.push({ x: sx, y: sy, z: sz, speedMul, baseLen });

    const cPick = i % 5 === 0 ? colAmber : (i % 3 === 0 ? colBlue : colCyan);
    const base = i * 6;
    streakPositions[base] = sx;
    streakPositions[base + 1] = sy;
    streakPositions[base + 2] = sz;
    streakPositions[base + 3] = sx;
    streakPositions[base + 4] = sy;
    streakPositions[base + 5] = sz - baseLen;

    streakColors[base] = cPick.r * 0.95;
    streakColors[base + 1] = cPick.g * 0.95;
    streakColors[base + 2] = cPick.b * 0.95;
    streakColors[base + 3] = cPick.r * 0.06;
    streakColors[base + 4] = cPick.g * 0.06;
    streakColors[base + 5] = cPick.b * 0.06;
  }

  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
  streakGeo.setAttribute('color', new THREE.BufferAttribute(streakColors, 3));

  const streakMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const slipstreamStreaks = new THREE.LineSegments(streakGeo, streakMat);
  slipstreamStreaks.frustumCulled = false;
  group.add(slipstreamStreaks);

  // --------------------------------------------------------------------------
  // 6. SEGMENT LIFECYCLE & REAL-TIME UPDATE HOOKS
  // --------------------------------------------------------------------------
  function onResetSegments() {
    fanRotors.length = 0;
  }

  let tunnelScrollZ = 0;

  function onCloneSegment(clone, index = 0) {
    if (!clone) return;
    const phaseIdx = ((index % NUM_ARCH_PHASES) + NUM_ARCH_PHASES) % NUM_ARCH_PHASES;
    const sharedWaveMat = archWaveMaterials[phaseIdx];
    const giUniforms = giSystem?.uniforms || null;

    clone.traverse((child) => {
      if (!child.isMesh || !child.name) return;
      if (child.name.includes('TunnelFanRotor')) {
        fanRotors.push({
          mesh: child,
          dir: child.name.endsWith('_R') ? -1 : 1
        });
      } else if (child.name.includes('TunnelArchLED')) {
        child.material = sharedWaveMat;
      } else if (child.material && child.material.isMeshStandardMaterial) {
        child.material.roughness = Math.max(child.material.roughness || 0.65, 0.62);
        child.material.metalness = Math.min(child.material.metalness || 0.4, 0.45);
        if (nanoBanana) {
          attachWeatheredPBRAndGIShader(child.material, {
            texUniform: nanoBanana.getUniform('steel'),
            giUniforms,
            scale: 0.28,
            albedoBlend: 0.42,
            sobelStrength: 0.48,
            grimeStrength: 0.36,
            wetSheen: 0.14,
            giScale: 1.10,
            useLocalTriplanar: true,
            sampleWorldGI: Boolean(giUniforms),
            tag: 'tunnel-vault-matte'
          });
        }
        // NOTE: Wall Voronoi caustics intentionally removed for clean matte architectural fidelity!
      }
    });

    // Attach high-fidelity riveted steel ribs, cable trays, inspection curbs, handrails & bulkhead lamps
    clone.add(tunnelDetailTemplate.clone(true));
  }

  function smoothstep(edge0, edge1, x) {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function update({ dt, elapsed, baseSpeed, isBoosting, boostBlend = 0, metrics }) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    const t = elapsed || 0;
    const speed = baseSpeed || 48;
    const bBlend = THREE.MathUtils.clamp(boostBlend || (isBoosting ? 1 : 0), 0, 1);
    const bass = metrics?.bass || 0;
    const mid = metrics?.mid || 0;
    const high = metrics?.high || 0;
    const spectrum = metrics?.spectrum;

    // 1. Scroll Overhead & Low Curb Bulkhead PointLight Pool
    for (let i = 0; i < overheadLights.length; i++) {
      const entry = overheadLights[i];
      const light = entry.light;
      light.position.z += speed * safeDt;
      if (light.position.z > LIGHT_Z_MAX) {
        light.position.z -= LIGHT_SPAN;
      }
      const z = light.position.z;
      const env = smoothstep(LIGHT_Z_MIN, LIGHT_Z_MIN + 12, z) * (1 - smoothstep(LIGHT_Z_MAX - 9, LIGHT_Z_MAX, z));
      light.intensity = entry.baseIntensity * env * (1.0 + bass * 0.22 + bBlend * 0.18);
    }

    // 2. Spin Twin Axial Jet-Fan Booster Rotors
    if (fanRotors.length > 0) {
      const spinDelta = (5.4 + speed * 0.055 + bBlend * 4.2) * safeDt;
      for (let i = 0; i < fanRotors.length; i++) {
        const r = fanRotors[i];
        r.mesh.rotation.z += r.dir * spinDelta;
      }
    }

    // 3. Ripple Restrained Audio-Reactive Cobalt -> Cyan Light Waves down TunnelArchLEDs
    const waveFreq = 3.2 + bBlend * 3.4;
    for (let p = 0; p < NUM_ARCH_PHASES; p++) {
      const mat = archWaveMaterials[p];
      const phaseAngle = t * waveFreq - (p / NUM_ARCH_PHASES) * Math.PI * 2;
      const wave01 = 0.5 + 0.5 * Math.sin(phaseAngle);
      const specEnergy = spectrum && spectrum.length > p * 2 ? spectrum[p * 2] / 255 : mid;

      archTempColor.copy(archColorDeep).lerp(archColorCrest, Math.pow(wave01, 1.35));
      if (bBlend > 0.01) {
        archTempColor.lerp(archColorBoost, bBlend * 0.40 * wave01);
      }
      mat.emissive.copy(archTempColor);
      mat.emissiveIntensity = 0.85 + wave01 * 0.65 + bass * 0.38 + specEnergy * 0.24 + bBlend * 0.32;
    }

    // 4. Update Whisper-Subtle Deep-Ocean Glass Vault Ripple
    tunnelScrollZ += speed * safeDt;
    subseaGlassUniforms.uTime.value = t;
    subseaGlassUniforms.uScrollZ.value = tunnelScrollZ;
    subseaGlassUniforms.uAudioBass.value = bass;
    subseaGlassUniforms.uBoostBlend.value = bBlend;

    // 5. Animate Slipstream Dust/Spark Streaks
    const posAttr = streakGeo.attributes.position;
    const posArr = posAttr.array;
    const stretchFactor = 1.0 + bBlend * 3.2 + bass * 0.40;
    const streakVelocity = speed * (1.20 + bBlend * 0.55);

    for (let i = 0; i < STREAK_COUNT; i++) {
      const m = streakMeta[i];
      m.z += streakVelocity * m.speedMul * safeDt;
      if (m.z > STREAK_Z_MAX) {
        m.z -= STREAK_Z_SPAN;
      }
      const len = m.baseLen * stretchFactor;
      const base = i * 6;
      posArr[base + 2] = m.z;
      posArr[base + 5] = m.z - len;
    }
    posAttr.needsUpdate = true;
    streakMat.opacity = 0.24 + bBlend * 0.30 + high * 0.08;

    // 6. Subtle Horizon Portal Breathing
    const portalPulse = 1.0 + Math.sin(t * 2.4) * 0.03 + bass * 0.07 + bBlend * 0.05;
    portalGlowDisc.scale.set(portalPulse, 0.98 + bass * 0.05, 1);
    portalGlowMat.opacity = 0.72 + Math.sin(t * 3.1) * 0.04 + bass * 0.06;

    for (let i = 0; i < portalRings.length; i++) {
      const pr = portalRings[i];
      const ringWave = 0.92 + 0.14 * Math.sin(t * 3.2 - pr.phase) + bass * 0.18 + bBlend * 0.15;
      pr.mat.color.copy(pr.baseColor).multiplyScalar(pr.hdr * ringWave);
    }
  }

  return {
    group,
    modeOverrides,
    sunConfig: null,
    onResetSegments,
    onCloneSegment,
    update
  };
}
