// roads/traffic-arcade.js — Opt-In "Near-Miss Traffic Combo" Arcade Mode for Night Drive
// Sleek beveled procedural silhouette traffic cars, volumetric headlight/taillight streaks,
// grazing spark showers, tactile slow-pulse, combo scoring, and stereo Web Audio Doppler whoosh.

const LANE_X = [-4.5, -1.5, 1.5, 4.5];
const CAR_POOL_SIZE = 8;
const SPARK_COUNT = 72;
const PENTATONIC_RATIOS = [1, 1.125, 1.25, 1.5, 1.667, 2.0, 2.25, 2.5, 3.0];

function createStreakTexture(THREE, headRgba, midRgba, tailRgba) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0.0, headRgba);
  vGrad.addColorStop(0.28, midRgba);
  vGrad.addColorStop(1.0, tailRgba);
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 64, 256);

  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, 64, 0);
  hGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
  hGrad.addColorStop(0.32, 'rgba(0,0,0,1)');
  hGrad.addColorStop(0.68, 'rgba(0,0,0,1)');
  hGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 64, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a chamfered aerodynamic coupe/interceptor body via ExtrudeGeometry (zero raw boxes).
 * Profile sits in YZ (x = length along Z, y = height along Y), extruded across car width.
 */
function createTrafficBodyGeometry(THREE, variant = 0) {
  const shape = new THREE.Shape();
  if (variant === 0) {
    // Low-slung fastback cyberpunk GT wedge
    shape.moveTo(-2.25, 0.20);
    shape.lineTo(2.25, 0.22);
    shape.lineTo(2.18, 0.56);
    shape.lineTo(1.12, 0.62);
    shape.lineTo(0.45, 1.06);
    shape.lineTo(-0.88, 1.08);
    shape.lineTo(-1.82, 0.72);
    shape.lineTo(-2.22, 0.64);
    shape.closePath();
  } else {
    // Sleek wide cyber-interceptor coupe
    shape.moveTo(-2.32, 0.20);
    shape.lineTo(2.30, 0.22);
    shape.lineTo(2.20, 0.52);
    shape.lineTo(1.22, 0.60);
    shape.lineTo(0.36, 1.00);
    shape.lineTo(-0.74, 1.02);
    shape.lineTo(-1.58, 0.68);
    shape.lineTo(-2.28, 0.66);
    shape.closePath();
  }

  const width = variant === 0 ? 1.82 : 1.94;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.10,
    bevelSegments: 2
  });
  // Center width across Z first, then rotate so length runs along Z (+Z = rear, -Z = nose)
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createTrafficArcadeSystem({ THREE, scene, neonColor, audioEngine, onHudUpdate }) {
  const group = new THREE.Group();
  group.name = 'TrafficArcadeGroup';
  group.visible = false;
  scene.add(group);

  let enabled = false;
  let combo = 0;
  let bestStreak = 0;
  let score = 0;
  let comboTimer = 0;
  const COMBO_DURATION = 4.8;
  let slowPulseScale = 1.0;
  let slowPulseHold = 0;
  let aberrationKick = 0;
  let calloutText = '';
  let calloutKind = '';
  let calloutTimer = 0;
  let hudDirty = true;

  // Shared materials & procedural volumetric light-streak textures
  const bodyGeos = [
    createTrafficBodyGeometry(THREE, 0),
    createTrafficBodyGeometry(THREE, 1)
  ];
  const bodyPalette = [0x141824, 0x1d1628, 0x111f24, 0x221720];
  const bodyMats = bodyPalette.map((hex) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      metalness: 0.82,
      roughness: 0.24,
      envMapIntensity: 1.4
    })
  );

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x07080d, roughness: 0.85, metalness: 0.15 });

  const tailBarMat = new THREE.MeshBasicMaterial({ color: neonColor('#ff1c42', 2.4) });
  const headLampMat = new THREE.MeshBasicMaterial({ color: neonColor('#e8f6ff', 1.85) });
  const underTrimMat = new THREE.MeshBasicMaterial({ color: neonColor('#00f3ff', 1.35) });

  const tailStreakTex = createStreakTexture(
    THREE,
    'rgba(255, 65, 95, 0.96)',
    'rgba(255, 18, 56, 0.55)',
    'rgba(255, 0, 32, 0.0)'
  );
  const headBeamTex = createStreakTexture(
    THREE,
    'rgba(240, 250, 255, 0.82)',
    'rgba(180, 232, 255, 0.32)',
    'rgba(120, 200, 255, 0.0)'
  );

  const tailStreakMat = new THREE.MeshBasicMaterial({
    map: tailStreakTex,
    color: neonColor('#ff2848', 1.65),
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const headBeamMat = new THREE.MeshBasicMaterial({
    map: headBeamTex,
    color: neonColor('#d8f3ff', 1.28),
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const tailBarGeo = new THREE.BoxGeometry(1.88, 0.13, 0.09);
  const headLampGeo = new THREE.BoxGeometry(0.42, 0.11, 0.08);
  const tailRibbonGeo = new THREE.PlaneGeometry(0.54, 8.8);
  tailRibbonGeo.rotateX(-Math.PI / 2);
  tailRibbonGeo.translate(0, 0, 4.4); // extends backward (+Z) behind rear bumper

  const headBeamGeo = new THREE.PlaneGeometry(1.35, 13.5);
  headBeamGeo.rotateX(-Math.PI / 2);
  headBeamGeo.translate(0, 0, -6.75); // extends forward (-Z) onto road ahead

  const trafficCars = [];

  for (let i = 0; i < CAR_POOL_SIZE; i++) {
    const car = new THREE.Group();
    const variant = i % 2;

    const body = new THREE.Mesh(bodyGeos[variant], bodyMats[i % bodyMats.length]);
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);

    // 4 wheels tucked into wheel wells
    const wheelOffsets = [
      [-0.96, 0.34, -1.34],
      [0.96, 0.34, -1.34],
      [-0.98, 0.34, 1.32],
      [0.98, 0.34, 1.32]
    ];
    for (const [wx, wy, wz] of wheelOffsets) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, wy, wz);
      wheel.castShadow = true;
      wheel.receiveShadow = true;
      car.add(wheel);
    }

    // Full-width glowing crimson taillight bar
    const tailBar = new THREE.Mesh(tailBarGeo, tailBarMat);
    tailBar.position.set(0, 0.56, 2.28);
    car.add(tailBar);

    // Subtle lower diffuser marker
    const lowerStrip = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.05, 0.06), underTrimMat);
    lowerStrip.position.set(0, 0.25, 2.28);
    car.add(lowerStrip);

    // Twin volumetric taillight trailing streaks (horizontal + tilted fin so visible from all cameras!)
    const streakAnchors = [];
    [-0.72, 0.72].forEach((sx) => {
      const streakGroup = new THREE.Group();
      streakGroup.position.set(sx, 0.54, 2.32);

      const flatRibbon = new THREE.Mesh(tailRibbonGeo, tailStreakMat);
      streakGroup.add(flatRibbon);

      const vertRibbon = new THREE.Mesh(tailRibbonGeo, tailStreakMat);
      vertRibbon.rotation.z = Math.PI * 0.5;
      vertRibbon.scale.set(0.65, 1, 1);
      streakGroup.add(vertRibbon);

      car.add(streakGroup);
      streakAnchors.push(streakGroup);
    });

    // Twin forward headlights + volumetric road headlight beams
    [-0.68, 0.68].forEach((hx) => {
      const lamp = new THREE.Mesh(headLampGeo, headLampMat);
      lamp.position.set(hx, 0.45, -2.30);
      car.add(lamp);

      const cone = new THREE.Mesh(headBeamGeo, headBeamMat);
      cone.position.set(hx * 1.15, 0.14, -2.25);
      car.add(cone);
    });

    group.add(car);
    trafficCars.push({
      mesh: car,
      streakAnchors,
      laneIdx: i % LANE_X.length,
      speed: 22 + (i % 4) * 3.2,
      z: -60 - i * 36,
      passed: false,
      collided: false,
      minAbsDx: 99,
      passSide: 1,
      bobPhase: i * 1.37
    });
  }

  // --------------------------------------------------------------------------
  // GPU-Friendly Pre-Allocated Spark Streak Burst Pool (LineSegments)
  // --------------------------------------------------------------------------
  const sparkPositions = new Float32Array(SPARK_COUNT * 6);
  const sparkColors = new Float32Array(SPARK_COUNT * 6);
  const sparkData = Array.from({ length: SPARK_COUNT }, () => ({
    alive: false,
    life: 0,
    maxLife: 0.45,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    r: 1,
    g: 0.6,
    b: 0.1
  }));

  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
  const sparkMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sparkMesh = new THREE.LineSegments(sparkGeo, sparkMat);
  sparkMesh.frustumCulled = false;
  group.add(sparkMesh);

  let sparkCursor = 0;

  function spawnSparkBurst(originX, originY, originZ, sideDir, isBoostGraze, isCollision = false) {
    const count = isCollision ? 26 : (isBoostGraze ? 22 : 14);
    for (let k = 0; k < count; k++) {
      const sp = sparkData[sparkCursor];
      sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
      sp.alive = true;
      sp.life = 0;
      sp.maxLife = 0.28 + Math.random() * 0.36;
      sp.x = originX + (Math.random() - 0.5) * 0.35;
      sp.y = originY + Math.random() * 0.42;
      sp.z = originZ + (Math.random() - 0.5) * 1.2;

      const lateralSpread = isCollision ? (Math.random() - 0.5) * 11 : (-sideDir * (2.5 + Math.random() * 6.5));
      sp.vx = lateralSpread;
      sp.vy = 1.6 + Math.random() * (isBoostGraze ? 5.2 : 3.6);
      sp.vz = 14 + Math.random() * 24;

      if (isBoostGraze && k % 3 === 0) {
        // Electric cyan-white overdrive sparks
        sp.r = 0.45;
        sp.g = 1.65;
        sp.b = 2.0;
      } else {
        // Blazing incandescent amber-orange sparks (HDR > 1 for selective bloom)
        sp.r = 2.1;
        sp.g = 0.85 + Math.random() * 0.75;
        sp.b = 0.18;
      }
    }
  }

  // --------------------------------------------------------------------------
  // Procedural Web Audio Doppler Whoosh, Combo Chime & Scrape SFX
  // --------------------------------------------------------------------------
  let localSfxCtx = null;
  let localNoiseBuf = null;

  function getSfxContext() {
    if (audioEngine && audioEngine.ctx) {
      if (audioEngine.ctx.state === 'suspended') {
        audioEngine.ctx.resume().catch(() => {});
      }
      return audioEngine.ctx;
    }
    if (!localSfxCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      localSfxCtx = new AudioCtx({ latencyHint: 'interactive' });
    }
    if (localSfxCtx.state === 'suspended') {
      localSfxCtx.resume().catch(() => {});
    }
    return localSfxCtx;
  }

  function getNoiseBuffer(ctx) {
    if (audioEngine && audioEngine.noiseBuffer) return audioEngine.noiseBuffer;
    if (!localNoiseBuf || localNoiseBuf.sampleRate !== ctx.sampleRate) {
      const len = Math.floor(ctx.sampleRate * 1.2);
      localNoiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = localNoiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return localNoiseBuf;
  }

  function playNearMissSfx(sideDir, streak, isBoostGraze) {
    try {
      const ctx = getSfxContext();
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      // 1. Stereo-panned Doppler wind whoosh (bandpass noise sweep)
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(isBoostGraze ? 2.6 : 1.9, now);
      bp.frequency.setValueAtTime(isBoostGraze ? 1850 : 1250, now);
      bp.frequency.exponentialRampToValueAtTime(210, now + 0.34);

      const whooshGain = ctx.createGain();
      whooshGain.gain.setValueAtTime(0.001, now);
      whooshGain.gain.linearRampToValueAtTime(isBoostGraze ? 0.34 : 0.24, now + 0.045);
      whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.setValueAtTime(THREE.MathUtils.clamp(sideDir * 0.72, -0.85, 0.85), now);
        noiseSrc.connect(bp);
        bp.connect(whooshGain);
        whooshGain.connect(panner);
        panner.connect(ctx.destination);
      } else {
        noiseSrc.connect(bp);
        bp.connect(whooshGain);
        whooshGain.connect(ctx.destination);
      }
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.38);

      // 2. Crisp ascending pentatonic combo chime
      const ratio = PENTATONIC_RATIOS[Math.min(streak - 1, PENTATONIC_RATIOS.length - 1)] || 1;
      const baseFreq = (isBoostGraze ? 523.25 : 440.0) * ratio;
      const osc = ctx.createOscillator();
      osc.type = isBoostGraze ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(baseFreq, now + 0.02);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.02, now + 0.24);

      const chimeGain = ctx.createGain();
      chimeGain.gain.setValueAtTime(0.001, now + 0.02);
      chimeGain.gain.linearRampToValueAtTime(0.11, now + 0.04);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(chimeGain);
      chimeGain.connect(ctx.destination);
      osc.start(now + 0.02);
      osc.stop(now + 0.30);
    } catch {
      // Ignore Web Audio errors when autoplay locked
    }
  }

  function playGrazeClipSfx() {
    try {
      const ctx = getSfxContext();
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(640, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // ignore
    }
  }

  // --------------------------------------------------------------------------
  // Smart Anti-Wall Respawner (always guarantees >= 2 open lanes!)
  // --------------------------------------------------------------------------
  function respawnCar(tc, targetZ) {
    // Find which lanes are occupied near targetZ
    const blocked = new Set();
    for (let j = 0; j < trafficCars.length; j++) {
      const other = trafficCars[j];
      if (other === tc) continue;
      if (Math.abs(other.z - targetZ) < 34) {
        blocked.add(other.laneIdx);
      }
    }

    // Never allow > 2 cars in the same Z band so player always has clean weave room
    const candidates = [];
    for (let l = 0; l < LANE_X.length; l++) {
      if (!blocked.has(l)) candidates.push(l);
    }
    if (blocked.size >= 2) {
      targetZ -= 24 + Math.random() * 18;
    }

    const pickPool = candidates.length > 0 ? candidates : [0, 1, 2, 3];
    tc.laneIdx = pickPool[Math.floor(Math.random() * pickPool.length)];
    tc.z = targetZ;
    tc.speed = 19 + Math.random() * 12;
    tc.passed = false;
    tc.collided = false;
    tc.minAbsDx = 99;
    tc.passSide = 1;
    tc.mesh.position.set(LANE_X[tc.laneIdx], 0.0, tc.z);
  }

  function resetLayout() {
    for (let i = 0; i < trafficCars.length; i++) {
      const tc = trafficCars[i];
      tc.z = -58 - i * 33 - Math.random() * 9;
      respawnCar(tc, tc.z);
    }
    for (let i = 0; i < SPARK_COUNT; i++) {
      sparkData[i].alive = false;
      const b = i * 6;
      sparkPositions[b] = sparkPositions[b + 1] = sparkPositions[b + 2] = 0;
      sparkPositions[b + 3] = sparkPositions[b + 4] = sparkPositions[b + 5] = 0;
    }
    sparkGeo.attributes.position.needsUpdate = true;
  }

  function emitHud() {
    if (typeof onHudUpdate === 'function') {
      onHudUpdate({
        enabled,
        combo,
        bestStreak,
        score,
        comboTimerFrac: combo > 0 ? THREE.MathUtils.clamp(comboTimer / COMBO_DURATION, 0, 1) : 0,
        callout: calloutTimer > 0 ? calloutText : '',
        calloutKind: calloutTimer > 0 ? calloutKind : ''
      });
    }
  }

  function setEnabled(nextEnabled) {
    const flag = Boolean(nextEnabled);
    if (flag === enabled) return enabled;
    enabled = flag;
    group.visible = enabled;
    combo = 0;
    comboTimer = 0;
    slowPulseScale = 1.0;
    slowPulseHold = 0;
    aberrationKick = 0;
    calloutTimer = 0;
    calloutText = '';
    if (enabled) {
      resetLayout();
      // Warm up SFX context on explicit user gesture
      getSfxContext();
    }
    hudDirty = true;
    emitHud();
    return enabled;
  }

  function update({ dt, elapsed, baseSpeed, isBoosting, carGroup }) {
    if (!enabled) {
      return { timeScale: 1.0, nudgeX: 0, aberrationKick: 0 };
    }

    // Recover slow-pulse smoothly after near-miss thrill frame
    if (slowPulseHold > 0) {
      slowPulseHold -= dt;
    } else {
      slowPulseScale = THREE.MathUtils.lerp(slowPulseScale, 1.0, Math.min(1, dt * 11));
    }
    aberrationKick = Math.max(0, aberrationKick - dt * 0.018);

    // Combo decay timer
    if (combo > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 0;
        comboTimer = 0;
        hudDirty = true;
      }
    }
    if (calloutTimer > 0) {
      calloutTimer -= dt;
      if (calloutTimer <= 0) {
        calloutTimer = 0;
        calloutText = '';
        hudDirty = true;
      }
    }

    const simDt = dt * slowPulseScale;
    const playerX = carGroup ? carGroup.position.x : 0;
    const playerZ = carGroup ? carGroup.position.z : 6.5;
    let nudgeX = 0;

    // Update all traffic cars & check near-miss / graze events
    for (let i = 0; i < trafficCars.length; i++) {
      const tc = trafficCars[i];
      const relSpeed = Math.max(10, baseSpeed - tc.speed);
      tc.z += relSpeed * simDt;

      // Dynamic streak stretch proportional to overtaking speed
      const streakLen = THREE.MathUtils.clamp(0.55 + (relSpeed / 42) * (isBoosting ? 1.55 : 0.95), 0.55, 2.8);
      for (let s = 0; s < tc.streakAnchors.length; s++) {
        tc.streakAnchors[s].scale.z = streakLen;
      }

      const tx = LANE_X[tc.laneIdx];
      tc.mesh.position.set(tx, 0.02 + Math.sin(elapsed * 14 + tc.bobPhase) * 0.008, tc.z);

      // Proximity evaluation inside player longitudinal envelope
      const dz = tc.z - playerZ;
      const dx = tx - playerX;
      const absDx = Math.abs(dx);

      if (Math.abs(dz) < 3.45) {
        if (absDx < tc.minAbsDx) {
          tc.minAbsDx = absDx;
          tc.passSide = dx >= 0 ? 1 : -1;
        }

        // Soft arcade clip collision (keeps flow unbroken, resets streak)
        if (!tc.collided && absDx < 1.88 && Math.abs(dz) < 3.15) {
          tc.collided = true;
          tc.passed = true;
          nudgeX = -tc.passSide * 1.45;
          const hadCombo = combo > 0;
          combo = 0;
          comboTimer = 0;
          calloutText = hadCombo ? 'CLIP! STREAK LOST' : 'GRAZE CLIP';
          calloutKind = 'clip';
          calloutTimer = 1.25;
          aberrationKick = 0.0055;
          spawnSparkBurst((playerX + tx) * 0.5, 0.52, playerZ - 0.6, tc.passSide, false, true);
          playGrazeClipSfx();
          hudDirty = true;
        }
      }

      // Trigger crisp NEAR MISS as soon as car clears rear bumper cleanly!
      if (!tc.passed && !tc.collided && dz > 1.85) {
        tc.passed = true;
        if (tc.minAbsDx < 3.55) {
          combo += 1;
          if (combo > bestStreak) bestStreak = combo;
          comboTimer = COMBO_DURATION;

          const isTightBoost = isBoosting || tc.minAbsDx < 2.48;
          const pts = (isTightBoost ? 250 : 120) * combo;
          score += pts;

          calloutText = isBoosting
            ? `BOOST GRAZE ×${combo}  +${pts}`
            : (tc.minAbsDx < 2.48 ? `RAZOR PASS ×${combo}  +${pts}` : `NEAR MISS ×${combo}  +${pts}`);
          calloutKind = isTightBoost ? 'boost' : 'miss';
          calloutTimer = 1.45;

          // Tactile slow-pulse + chromatic thrill kick
          slowPulseScale = isBoosting ? 0.58 : 0.78;
          slowPulseHold = isBoosting ? 0.11 : 0.075;
          aberrationKick = isBoosting ? 0.0048 : 0.0026;

          const sparkX = playerX + tc.passSide * 1.12;
          spawnSparkBurst(sparkX, 0.48, playerZ + 0.4, tc.passSide, isBoosting, false);
          playNearMissSfx(tc.passSide, combo, isBoosting);
          hudDirty = true;
        }
      }

      // Wrap passed traffic far ahead on the horizon
      if (tc.z > 28) {
        respawnCar(tc, -245 - Math.random() * 48);
      }
    }

    // Update spark burst line-streaks (bouncing cleanly off y = 0 wet asphalt!)
    let anySparks = false;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const sp = sparkData[i];
      const b = i * 6;
      if (!sp.alive) {
        sparkPositions[b] = sparkPositions[b + 1] = sparkPositions[b + 2] = 0;
        sparkPositions[b + 3] = sparkPositions[b + 4] = sparkPositions[b + 5] = 0;
        continue;
      }
      anySparks = true;
      sp.life += simDt;
      if (sp.life >= sp.maxLife) {
        sp.alive = false;
        sparkPositions[b] = sparkPositions[b + 1] = sparkPositions[b + 2] = 0;
        sparkPositions[b + 3] = sparkPositions[b + 4] = sparkPositions[b + 5] = 0;
        continue;
      }

      sp.vy -= 14.5 * simDt;
      sp.x += sp.vx * simDt;
      sp.y += sp.vy * simDt;
      sp.z += sp.vz * simDt;
      if (sp.y < 0.04) {
        sp.y = 0.04;
        sp.vy = Math.abs(sp.vy) * 0.48;
        sp.vx *= 0.82;
      }

      const fade = 1.0 - sp.life / sp.maxLife;
      const tailDt = 0.032;
      sparkPositions[b] = sp.x;
      sparkPositions[b + 1] = sp.y;
      sparkPositions[b + 2] = sp.z;
      sparkPositions[b + 3] = sp.x - sp.vx * tailDt;
      sparkPositions[b + 4] = Math.max(0.02, sp.y - sp.vy * tailDt);
      sparkPositions[b + 5] = sp.z - sp.vz * tailDt;

      sparkColors[b] = sp.r * fade;
      sparkColors[b + 1] = sp.g * fade;
      sparkColors[b + 2] = sp.b * fade;
      sparkColors[b + 3] = sp.r * fade * 0.15;
      sparkColors[b + 4] = sp.g * fade * 0.15;
      sparkColors[b + 5] = sp.b * fade * 0.15;
    }

    if (anySparks) {
      sparkGeo.attributes.position.needsUpdate = true;
      sparkGeo.attributes.color.needsUpdate = true;
    }

    if (hudDirty || combo > 0 || calloutTimer > 0) {
      hudDirty = false;
      emitHud();
    }

    return {
      timeScale: slowPulseScale,
      nudgeX,
      aberrationKick
    };
  }

  return {
    group,
    isEnabled: () => enabled,
    setEnabled,
    toggle: () => setEnabled(!enabled),
    update,
    getStats: () => ({ enabled, combo, bestStreak, score })
  };
}
