// REDLINE UNDERGROUND — Cassette No. 17
// Arcade-Sim Street Racing Physics (6-Speed Turbo Gearbox, Handbrake Drift, Nitrous Surge),
// 3-Lap Midnight Street Race Loop, Rubber-Banded AI Rivals, Civilian City Traffic,
// NFS Underground Style/REP & Nitrous Refill System, and Live Rolling Attract Autopilot.

import * as THREE from 'three';
import {
  RACER_SPECS,
  createWidebodyTunerCar,
  createTrafficCar,
  createCarEffects
} from './cars.js';

export const TOTAL_LAPS = 3;
const MPS_TO_MPH = 2.23694;

// 6-speed gear top thresholds (m/s)
const GEAR_MAX_SPEED = [0, 21.5, 34.5, 48.5, 62.5, 76.5, 102.0];

const TRAFFIC_COLORS = [
  0xc64c12, // Burnt Orange Metallic
  0x424c5c, // Gunmetal Metallic
  0xd0d9e6, // Pearl Silver-White
  0x243044, // Midnight Slate
  0x7e1b2c, // Deep Crimson Metallic
  0x525c6c, // Titanium Grey
  0x283e4a, // Petrol Blue-Grey
  0x343944  // Satin Charcoal
];

export function createStreetRace(scene, road, audio, callbacks = {}, giRuntime = null, v2Assets = null) {
  const { track } = road;
  const fx = createCarEffects(scene);

  // Event callbacks to HUD / Main
  const onStylePopup = callbacks.onStylePopup || (() => {});
  const onBanner = callbacks.onBanner || (() => {});
  const onCountdown = callbacks.onCountdown || (() => {});
  const onFinish = callbacks.onFinish || (() => {});

  let mode = 'attract'; // 'attract' | 'countdown' | 'racing' | 'finished'
  let countdownTimer = 0;
  let lastCountdownStep = '';
  let raceTime = 0;
  let currentLapStartTime = 0;
  let bestLapTime = Infinity;
  let lapTimes = [];

  // Style / REP State
  let rep = 0;
  let comboMult = 1;
  let comboTimer = 0;
  let activeDriftScore = 0;
  let activeDriftTime = 0;
  let bestSingleDrift = 0;
  let topSpeedMph = 0;
  let nearMissCount = 0;
  let apexTimer = 0;
  let apexClean = true;
  let slipstreamTimer = 0;
  let prevRank = 4;

  // --- Instantiate 4 Widebody JDM Racers (Player + 3 Rivals) ---
  const racers = RACER_SPECS.map((spec, idx) => {
    const visual = createWidebodyTunerCar(spec, giRuntime, v2Assets);
    scene.add(visual.root);

    return {
      idx,
      spec,
      visual,
      isPlayer: spec.isPlayer,
      // Curvilinear track state & 2nd-order bicycle/drift vehicle dynamics
      dist: track.wrapDist(track.startDist - 12 - idx * 9.5),
      lateral: (idx % 2 === 0 ? -3.4 : 3.4),
      headingOffset: 0,
      yawRate: 0,
      slipAngle: 0,
      slipVel: 0,
      latAccel: 0,
      rollAngle: 0,
      rollVel: 0,
      pitchAngle: 0,
      pitchVel: 0,
      frontWheelSteer: 0,
      brakeHeat: 0,
      brakeSmoothed: 0,
      speed: 0,
      gear: 1,
      rpm: 1400,
      turboBoost: 0,
      prevThrottle: 0,
      nitro: 72,          // 0..100
      nitroActive: 0,     // 0..1 smoothed
      backfireTimer: 0,
      steerSmoothed: 0,
      drifting: false,
      braking: false,
      scrapeCooldown: 0,
      // Race progression
      lap: 1,
      progressUnwrapped: 0,
      finished: false,
      finishTime: 0,
      // Smooth continuous racing-line AI parameters (zero random lane teleports!)
      aiBaseSpeed: 64.5 + idx * 1.45,
      aiTargetLane: (idx % 2 === 0 ? -3.6 : 3.6),
      aiSmoothedLane: (idx % 2 === 0 ? -3.6 : 3.6),
      aiPhase: idx * 1.73 + 0.4,
      aiLaneTimer: 1.5 + idx * 0.9,
      aiNitroTimer: 0,
      // Cached world transform
      worldPos: new THREE.Vector3(),
      worldForward: new THREE.Vector3(0, 0, -1),
      worldRight: new THREE.Vector3(1, 0, 0),
      worldUp: new THREE.Vector3(0, 1, 0),
      worldVel: new THREE.Vector3(),
      inTunnel: false,
      tunnelBlend: 0,
      sample: {}
    };
  });

  const player = racers[0];

  // --- Instantiate 8 Sculpted Night-Cruising Street Traffic Coupes ---
  const traffic = [];
  const TRAFFIC_COUNT = 8;
  for (let i = 0; i < TRAFFIC_COUNT; i++) {
    const car = createTrafficCar(TRAFFIC_COLORS[i % TRAFFIC_COLORS.length], giRuntime, v2Assets, i);
    scene.add(car.root);
    const laneChoices = [-7.2, -3.2, 3.2, 7.2];
    const lane = laneChoices[i % laneChoices.length];
    traffic.push({
      visual: car,
      dist: track.wrapDist(track.startDist + 135 + (i / TRAFFIC_COUNT) * (track.totalLength - 180)),
      lateral: lane,
      speed: 22.5 + (i % 3) * 3.4, // 50-66 MPH urban night cruise
      nearMissCooldown: 0,
      worldPos: new THREE.Vector3(),
      sample: {}
    });
  }

  // Scratch math objects (zero per-frame GC churn!)
  const _basisMat = new THREE.Matrix4();
  const _yawQuat = new THREE.Quaternion();
  const _baseQuat = new THREE.Quaternion();
  const _negTan = new THREE.Vector3();
  const _upY = new THREE.Vector3(0, 1, 0);
  const _tmpVec = new THREE.Vector3();
  const _tmpVel = new THREE.Vector3();

  function awardRep(label, basePoints, nitroBonus = 0, accent = 'cyan') {
    if (mode !== 'racing') return;
    const pts = Math.round(basePoints * comboMult);
    rep += pts;
    comboTimer = 4.6;
    comboMult = Math.min(5, comboMult + 1);
    if (nitroBonus > 0) {
      player.nitro = Math.min(100, player.nitro + nitroBonus);
    }
    onStylePopup(label, `+${pts.toLocaleString()} REP`, accent, comboMult);
    audio.triggerChime('rep');
  }

  // Sync a car's 3D root transform cleanly from curvilinear track coordinates
  function syncRacerTransform(r) {
    const s = track.sampleAtDist(r.dist, r.sample);
    r.inTunnel = s.isTunnel;
    r.tunnelBlend = s.tunnelBlend ?? (s.isTunnel ? 1.0 : 0.0);

    // World position sits cleanly on track surface + road crown height
    const frac = r.lateral / (track.halfWidth + 0.95);
    const crown = Math.max(0, (1 - frac * frac) * 0.08);
    r.worldPos
      .copy(s.pos)
      .addScaledVector(s.right, r.lateral)
      .addScaledVector(s.up, crown);

    // Track right-handed basis: X = right, Y = up, Z = -tangent (so local -Z points along tangent!)
    _negTan.copy(s.tangent).negate();
    _basisMat.makeBasis(s.right, s.up, _negTan);
    _baseQuat.setFromRotationMatrix(_basisMat);

    // Visual yaw = headingOffset + drift slipAngle (positive = nose angled right -> -Y rotation!)
    const totalYaw = r.headingOffset + r.slipAngle;
    _yawQuat.setFromAxisAngle(_upY, -totalYaw);
    r.visual.root.position.copy(r.worldPos);
    r.visual.root.quaternion.copy(_baseQuat).multiply(_yawQuat);

    // Update car's C++ 3-bounce modular 3D L1 SH probe coordinate frame!
    if (r.visual.setTrackGI) {
      r.visual.setTrackGI(r.worldPos, s.right, s.up, s.tangent, r.dist, r.lateral, r.tunnelBlend);
    }

    // Cache world-space forward, right, up & velocity vectors
    r.worldForward.set(0, 0, -1).applyQuaternion(r.visual.root.quaternion).normalize();
    r.worldRight.set(1, 0, 0).applyQuaternion(r.visual.root.quaternion).normalize();
    r.worldUp.copy(s.up);

    // True 3D ground velocity vector pointing cleanly along travel arc (headingOffset), distinct from drifted chassis nose!
    const cosH = Math.cos(r.headingOffset);
    const sinH = Math.sin(r.headingOffset);
    const vLon = cosH * r.speed;
    const vLat = sinH * r.speed;
    r.worldVel
      .copy(s.tangent)
      .multiplyScalar(vLon)
      .addScaledVector(s.right, vLat);
  }

  function syncTrafficTransform(tc) {
    const s = track.sampleAtDist(tc.dist, tc.sample);
    const frac = tc.lateral / (track.halfWidth + 0.95);
    const crown = Math.max(0, (1 - frac * frac) * 0.08);
    tc.worldPos
      .copy(s.pos)
      .addScaledVector(s.right, tc.lateral)
      .addScaledVector(s.up, crown);
    _negTan.copy(s.tangent).negate();
    _basisMat.makeBasis(s.right, s.up, _negTan);
    tc.visual.root.position.copy(tc.worldPos);
    tc.visual.root.quaternion.setFromRotationMatrix(_basisMat);
    if (tc.visual.setTrackGI) {
      tc.visual.setTrackGI(tc.worldPos, s.right, s.up, s.tangent, tc.dist, tc.lateral, s.tunnelBlend ?? (s.isTunnel ? 1.0 : 0.0));
    }
  }

  // --- Place Cars in Live Rolling Attract Pack (Frame 0!) ---
  function initAttractMode() {
    mode = 'attract';
    raceTime = 0;
    road.setCountdownState('idle');

    // Start rolling just behind the Start/Finish gantry down the volumetric-lit Downtown Boulevard toward Turn 1!
    // Place all 3 rivals CLEANLY AHEAD of the hero car so the player chases glowing crimson taillights
    // through the midnight rain canyon and ZERO rival car ever rear-ends the chase camera!
    const baseDist = track.wrapDist(track.startDist - 24);
    const attractOffsets = [0, 32, 68, 108]; // Player at +0m, Rivals cleanly staggered +32m / +68m / +108m ahead!
    const attractLanes = [-2.6, 3.6, -4.0, 3.2];
    racers.forEach((r, i) => {
      r.dist = track.wrapDist(baseDist + attractOffsets[i]);
      r.lateral = attractLanes[i];
      r.aiSmoothedLane = attractLanes[i];
      r.headingOffset = 0;
      r.yawRate = 0;
      r.slipAngle = 0;
      r.slipVel = 0;
      r.latAccel = 0;
      r.rollAngle = 0;
      r.rollVel = 0;
      r.pitchAngle = 0;
      r.pitchVel = 0;
      r.frontWheelSteer = 0;
      r.brakeHeat = 0;
      r.brakeSmoothed = 0;
      r.steerSmoothed = 0;
      r.speed = i === 0 ? 58.0 : 57.5 + i * 0.8; // ~130 MPH rolling midnight cruise!
      r.gear = 4;
      r.rpm = 5900;
      r.nitro = 88;
      r.nitroActive = 0;
      r.lap = 1;
      r.progressUnwrapped = attractOffsets[i];
      r.finished = false;
      r.visual.root.visible = true;
      syncRacerTransform(r);
    });

    traffic.forEach((tc, i) => {
      tc.dist = track.wrapDist(baseDist + 135 + (i / TRAFFIC_COUNT) * (track.totalLength - 240));
      tc.visual.root.visible = true;
      syncTrafficTransform(tc);
    });
  }

  // --- Launch Official 3-Lap Midnight Street Race ---
  function startRace() {
    audio.unlock();
    mode = 'countdown';
    countdownTimer = 2.55;
    lastCountdownStep = '';
    raceTime = 0;
    currentLapStartTime = 0;
    bestLapTime = Infinity;
    lapTimes = [];

    rep = 0;
    comboMult = 1;
    comboTimer = 0;
    activeDriftScore = 0;
    activeDriftTime = 0;
    bestSingleDrift = 0;
    topSpeedMph = 0;
    nearMissCount = 0;
    apexTimer = 0;
    apexClean = true;
    slipstreamTimer = 0;
    prevRank = 4;

    // Staggered 2x2 Midnight Street Grid directly behind the Start/Finish Neon Gantry!
    // Player starts P4 (rear right) for maximum overtaking drama right off the launch!
    const gridOffsets = [
      { back: 28, lat:  3.3 }, // Player (P4)
      { back: 20, lat: -3.3 }, // Rival 1 (P3)
      { back: 13, lat:  3.3 }, // Rival 2 (P2)
      { back:  6, lat: -3.3 }  // Rival 3 (P1)
    ];

    racers.forEach((r, i) => {
      const g = gridOffsets[i];
      r.dist = track.wrapDist(track.startDist - g.back);
      r.lateral = g.lat;
      r.aiSmoothedLane = g.lat;
      r.headingOffset = 0;
      r.yawRate = 0;
      r.slipAngle = 0;
      r.slipVel = 0;
      r.latAccel = 0;
      r.rollAngle = 0;
      r.rollVel = 0;
      r.pitchAngle = 0;
      r.pitchVel = 0;
      r.frontWheelSteer = 0;
      r.brakeHeat = 0;
      r.brakeSmoothed = 0;
      r.steerSmoothed = 0;
      r.speed = 0;
      r.gear = 1;
      r.rpm = 1600;
      r.turboBoost = 0;
      r.nitro = 75;
      r.nitroActive = 0;
      r.backfireTimer = 0;
      r.drifting = false;
      r.braking = false;
      r.lap = 1;
      r.progressUnwrapped = -g.back;
      r.finished = false;
      r.finishTime = 0;
      r.aiTargetLane = g.lat;
      syncRacerTransform(r);
    });

    // Clear traffic away from the starting grid so launch is clean & fair
    traffic.forEach((tc, i) => {
      tc.dist = track.wrapDist(track.startDist + 185 + (i / TRAFFIC_COUNT) * (track.totalLength - 260));
      tc.nearMissCooldown = 0;
      syncTrafficTransform(tc);
    });

    road.setCountdownState('3');
  }

  // --- Continuous Racing-Line & Smooth Apex-Carving AI Controls (Zero lane snaps or zigzags!) ---
  const _lookNear = {};
  const _lookMid = {};
  const _lookFar = {};
  const BASE_CRUISE_LANES = [-1.8, 3.0, -3.4, 2.4];

  function computeAIControls(r, dt, isAttractPlayer = false) {
    // Multi-horizon track curvature lookahead for smooth outside-in-outside apex anticipation
    const sNow = track.sampleAtDist(r.dist, r.sample);
    const sNear = track.sampleAtDist(r.dist + 26, _lookNear);
    const sMid = track.sampleAtDist(r.dist + 56, _lookMid);
    const sFar = track.sampleAtDist(r.dist + 92, _lookFar);

    const curvNow = sNow.curvature;
    const curvNear = sNear.curvature;
    const curvMid = sMid.curvature;
    const curvFar = sFar.curvature;
    const curvBlend = curvNow * 0.45 + curvNear * 0.35 + curvMid * 0.20;
    const absCurvBlend = Math.abs(curvBlend);
    const maxAbsCurv = Math.max(Math.abs(curvNow), Math.abs(curvNear), Math.abs(curvMid));

    // Smooth continuous racing line (gentle cruise wave on straights -> outside setup -> inside apex -> smooth exit!)
    const baseLane = BASE_CRUISE_LANES[r.idx] ?? 0;
    const cruiseLane = baseLane + Math.sin(r.dist * 0.0052 + r.aiPhase) * 1.15;

    // Outside turn-in setup just before major bends
    const setupFactor = THREE.MathUtils.smoothstep(Math.abs(curvFar), 0.0042, 0.0085) *
      (1.0 - THREE.MathUtils.smoothstep(Math.abs(curvNow), 0.0022, 0.0052));
    const setupLane = -Math.sign(curvFar || 1) * (track.halfWidth - 4.4);

    // Inside apex hug proportional to smooth corner curvature
    const apexFactor = THREE.MathUtils.smoothstep(absCurvBlend, 0.0020, 0.0068);
    const apexLane = Math.sign(curvBlend || curvNear || 1) * (track.halfWidth - 4.1);

    let desiredLane = THREE.MathUtils.lerp(cruiseLane, setupLane, setupFactor * 0.65);
    desiredLane = THREE.MathUtils.lerp(desiredLane, apexLane, apexFactor * 0.86);

    // Smooth repulsive deflection around upcoming civilian traffic (no sudden step jumps!)
    let hasObstacle = false;
    for (let i = 0; i < traffic.length; i++) {
      const tc = traffic[i];
      let dAhead = tc.dist - r.dist;
      if (dAhead < -track.totalLength * 0.5) dAhead += track.totalLength;
      if (dAhead > track.totalLength * 0.5) dAhead -= track.totalLength;
      if (dAhead > 4 && dAhead < 68) {
        const latDiff = desiredLane - tc.lateral;
        if (Math.abs(latDiff) < 3.8) {
          hasObstacle = true;
          const prox = THREE.MathUtils.smoothstep(dAhead, 68, 16);
          const passTarget = tc.lateral > 0
            ? Math.max(-track.halfWidth + 2.7, tc.lateral - 4.6)
            : Math.min(track.halfWidth - 2.7, tc.lateral + 4.6);
          desiredLane = THREE.MathUtils.lerp(desiredLane, passTarget, prox);
        }
      }
    }

    // Generous side-by-side spacing from fellow racers (eliminates rival pack clumping!)
    for (let i = 0; i < racers.length; i++) {
      const other = racers[i];
      if (other === r) continue;
      let dAhead = other.dist - r.dist;
      if (dAhead < -track.totalLength * 0.5) dAhead += track.totalLength;
      if (dAhead > track.totalLength * 0.5) dAhead -= track.totalLength;
      if (Math.abs(dAhead) < 26 && Math.abs(r.lateral - other.lateral) < 4.5) {
        const pushDir = r.lateral >= other.lateral ? 1 : -1;
        desiredLane += pushDir * (4.5 - Math.abs(r.lateral - other.lateral)) * 0.85;
      }
    }

    desiredLane = THREE.MathUtils.clamp(desiredLane, -track.halfWidth + 2.5, track.halfWidth - 2.5);

    // Critically smoothed target lane so AI glides smoothly across the asphalt without snapping
    const laneFilterRate = hasObstacle ? 3.6 : 2.1;
    r.aiSmoothedLane = THREE.MathUtils.lerp(r.aiSmoothedLane, desiredLane, 1 - Math.exp(-dt * laneFilterRate));

    // Analytical bicycle-model curvature feedforward + drift-wash compensation + smooth lateral PD controller
    const latErr = r.aiSmoothedLane - r.lateral;
    const driftWashComp = Math.sin(r.slipAngle) * 0.068;
    const targetHeading = THREE.MathUtils.clamp(latErr * 0.056 + driftWashComp, -0.30, 0.30);
    const headErr = targetHeading - r.headingOffset;
    const speedForFF = Math.max(22.0, r.speed);
    const highSpdDampEst = 1.0 - THREE.MathUtils.smoothstep(speedForFF, 48.0, 96.0) * 0.28;
    const yawAuth = Math.max(0.75, 1.44 * highSpdDampEst);
    const curvFF = ((curvNow * 0.72 + curvNear * 0.28) * speedForFF) / yawAuth;
    const steer = THREE.MathUtils.clamp(curvFF + headErr * 2.05, -1, 1);

    // Fair competitive rubber-banding during active race + cinematic forward pack pacing in attract mode!
    let targetSpeed = isAttractPlayer ? 63.5 : r.aiBaseSpeed;
    if (!isAttractPlayer && (mode === 'attract' || mode === 'finished')) {
      // Keep rivals cleanly spaced +28m..+112m AHEAD of the hero car (zero bunching!)
      let dAhead = r.dist - player.dist;
      if (dAhead < -track.totalLength * 0.5) dAhead += track.totalLength;
      if (dAhead > track.totalLength * 0.5) dAhead -= track.totalLength;
      const desiredLead = 26.0 + r.idx * 28.0; // rival-1: +54m, rival-2: +82m, rival-3: +110m
      const paceAdjust = THREE.MathUtils.clamp((desiredLead - dAhead) * 0.55, -7.5, 12.5);
      targetSpeed = Math.max(46.0, player.speed + paceAdjust);
    } else if (!isAttractPlayer && mode === 'racing') {
      const gap = player.progressUnwrapped - r.progressUnwrapped;
      const rubber = THREE.MathUtils.clamp(gap * 0.055, -7.0, 9.5);
      targetSpeed += rubber;
    }

    // Smooth realistic cornering speed curve (fast enough to build graceful 12-20 deg wet-asphalt drifts!)
    if (maxAbsCurv > 0.0046) {
      const cornerCap = 46.5 + (0.0108 - Math.min(0.0108, maxAbsCurv)) * 2450;
      targetSpeed = Math.min(targetSpeed, cornerCap);
    }

    // Smooth analog throttle & corner-entry trail-braking (zero abrupt on/off jerks!)
    const speedErr = targetSpeed - r.speed;
    const throttle = THREE.MathUtils.clamp(0.35 + speedErr * 0.14, 0.08, 1.0);
    const brake = THREE.MathUtils.clamp((-speedErr - 3.5) / 11.0, 0.0, 0.85);
    // Gentle progressive drift assist strictly in deep corners (natural wet-road lateral G does most of the work!)
    const handbrake = maxAbsCurv > 0.0074 && r.speed > 44 && absCurvBlend > 0.0052;

    // Brief tastefully paced N2O burst strictly on straightaways in attract mode (keeps macro drifts spotless!)
    let nitro = false;
    if (isAttractPlayer) {
      r.nitro = Math.max(r.nitro, 68);
      const cycle = (r._attractTime || 0) % 11.5;
      nitro = cycle > 6.8 && cycle < 8.4 && maxAbsCurv < 0.0032;
    } else if (r.aiNitroTimer > 0) {
      r.aiNitroTimer -= dt;
      nitro = r.nitro > 8 && maxAbsCurv < 0.0048;
    } else if (mode === 'racing' && maxAbsCurv < 0.0028 && r.speed > 42 && r.nitro > 45 && Math.random() < dt * 0.32) {
      r.aiNitroTimer = 1.6 + Math.random() * 1.4;
    }

    return { throttle, brake, steer, handbrake, nitro, isAI: true };
  }

  // --- Core Physics Step: Bicycle-Model + 2nd-Order Spring-Damper Slip-Angle Drift & Suspension Dynamics ---
  function stepRacerPhysics(r, ctrl, dt, time) {
    const s = track.sampleAtDist(r.dist, r.sample);
    const prevGear = r.gear;
    const prevSpeed = r.speed;

    // 1. Nitrous Oxide Surge
    const wantsNitro = ctrl.nitro && r.nitro > 1.5 && ctrl.throttle > 0.15 && mode !== 'countdown';
    if (wantsNitro) {
      r.nitro = Math.max(0, r.nitro - dt * 23.5);
      r.nitroActive = THREE.MathUtils.lerp(r.nitroActive, 1.0, 1 - Math.exp(-dt * 9.5));
    } else {
      const regen = r.speed > 35 && !r.drifting ? dt * 2.1 : dt * 0.8;
      r.nitro = Math.min(100, r.nitro + regen);
      r.nitroActive = THREE.MathUtils.lerp(r.nitroActive, 0.0, 1 - Math.exp(-dt * 7.5));
    }

    // 2. Acceleration, Drag, Braking & Reverse
    const baseTopSpeed = r.isPlayer ? 80.5 : 79.0; // ~180 MPH normal
    const maxSpeed = baseTopSpeed + r.nitroActive * 18.5; // ~221 MPH on full N2O!

    let slipBonus = 0;
    if (r.isPlayer && mode === 'racing') {
      for (let i = 1; i < racers.length; i++) {
        const rv = racers[i];
        let dAhead = rv.dist - r.dist;
        if (dAhead < -track.totalLength * 0.5) dAhead += track.totalLength;
        if (dAhead > 5 && dAhead < 26 && Math.abs(rv.lateral - r.lateral) < 2.7 && r.speed > 38) {
          slipBonus = 6.5;
          slipstreamTimer += dt;
          if (slipstreamTimer > 1.35) {
            slipstreamTimer = 0;
            awardRep('SLIPSTREAM', 250, 8, 'cyan');
          }
          break;
        }
      }
      if (slipBonus === 0) slipstreamTimer = Math.max(0, slipstreamTimer - dt * 0.8);
    }

    const speedRatio = Math.max(0, r.speed / maxSpeed);
    const engineAccel = (26.5 * (1.0 - speedRatio * 0.68) + r.nitroActive * 17.5 + slipBonus) * ctrl.throttle;
    const brakeDecel = ctrl.brake * (r.speed > 0.5 ? 46.0 : 12.0);
    const aeroDrag = 0.0029 * r.speed * Math.abs(r.speed) + 1.45;
    const driftDrag = Math.abs(r.slipAngle) * 7.2 * Math.min(1, Math.abs(r.speed) / 30);

    if (mode === 'countdown') {
      r.speed = 0;
      const targetRpm = 1450 + ctrl.throttle * 5900 + Math.sin(time * 32) * ctrl.throttle * 260;
      r.rpm = THREE.MathUtils.lerp(r.rpm, targetRpm, 1 - Math.exp(-dt * 11));
      r.turboBoost = THREE.MathUtils.lerp(r.turboBoost, ctrl.throttle * 0.85, 1 - Math.exp(-dt * 6));
      if (r.isPlayer && r.prevThrottle > 0.6 && ctrl.throttle < 0.2 && r.turboBoost > 0.4) {
        audio.triggerTurboBOV(r.turboBoost);
        r.backfireTimer = 0.22;
      }
      r.prevThrottle = ctrl.throttle;
      return;
    }

    let accel = engineAccel - aeroDrag - driftDrag;
    if (ctrl.brake > 0.04) {
      if (r.speed > 1.2) {
        accel -= brakeDecel;
      } else {
        accel = -14.0 * ctrl.brake;
      }
    }

    r.speed = THREE.MathUtils.clamp(r.speed + accel * dt, -14.0, maxSpeed);
    if (Math.abs(r.speed) < 0.25 && ctrl.throttle < 0.05 && ctrl.brake < 0.05) {
      r.speed = 0;
    }
    const rawBrake = ctrl.brake > 0.08 && r.speed > 2.0 ? ctrl.brake : 0.0;
    r.brakeSmoothed = THREE.MathUtils.lerp(r.brakeSmoothed, rawBrake, 1 - Math.exp(-dt * 14));
    r.braking = r.brakeSmoothed > 0.16;

    // 3. COMPLETE DRIVING & DRIFT PHYSICS OVERHAUL:
    // Progressive Speed-Sensitive Steering + Real Weight-Transfer Tire Slip-Angle + Natural Counter-Steer Recovery!
    const absSpd = Math.abs(r.speed);
    const isCounterSteering = ctrl.steer !== 0 && Math.abs(r.slipAngle) > 0.07 && Math.sign(ctrl.steer) !== Math.sign(r.slipAngle);
    // Crisp faster steering rack when counter-steering into a drift; smooth progressive turn-in on highway straights!
    const steerRackRate = ctrl.isAI ? 6.4 : (isCounterSteering ? 13.8 : 7.8);
    r.steerSmoothed = THREE.MathUtils.lerp(r.steerSmoothed, ctrl.steer, 1 - Math.exp(-dt * steerRackRate));
    // Non-linear progressive steering curve eliminates twitchy digital keyboard snaps on micro-taps!
    const steerProg = ctrl.isAI
      ? r.steerSmoothed
      : Math.sign(r.steerSmoothed) * Math.pow(Math.abs(r.steerSmoothed), 1.24);

    const speedAuthority = THREE.MathUtils.smoothstep(absSpd, 0.8, 15.0);
    // Progressive speed-sensitive lock curve: agile in hairpins, composed & planted at 185+ MPH!
    const highSpeedDamp = 1.0 - THREE.MathUtils.smoothstep(absSpd, 38.0, 96.0) * 0.36;
    const steerSign = r.speed >= -0.1 ? 1 : -1;

    // Exact curvilinear travel kinematics along banked/curved 3D spline
    const vAlong = r.speed * Math.cos(r.headingOffset);
    const curveScale = Math.max(0.45, 1.0 - r.lateral * s.curvature);
    const ds = (vAlong / curveScale) * dt;
    const curveOmega = s.curvature * (vAlong / curveScale);

    // Path yaw rate with smooth chassis inertia + natural drift arc modulation when counter-steering!
    // While drifting, steering INTO the slide tightens the radius; feathering/counter-steering smoothly widens & stabilizes!
    const slipAbsPre = Math.abs(r.slipAngle);
    const driftArcBoost = 1.0 + Math.min(0.24, slipAbsPre * 0.65) + (ctrl.handbrake ? 0.16 : 0.0);
    let targetYawRate = steerProg * steerSign * 1.48 * speedAuthority * highSpeedDamp * driftArcBoost;
    if (!ctrl.isAI && slipAbsPre > 0.12 && isCounterSteering) {
      // Counter-steering holds the curved drift path smoothly instead of yanking the car backward into the inside wall!
      targetYawRate = THREE.MathUtils.lerp(targetYawRate, Math.sign(r.slipAngle) * 0.32 * speedAuthority, 0.42);
    }
    r.yawRate = THREE.MathUtils.lerp(r.yawRate, targetYawRate, 1 - Math.exp(-dt * 8.2));

    // True lateral G-load combining steering yaw + road curvature centripetal force
    const effOmega = ctrl.isAI
      ? (r.yawRate * 0.44 + curveOmega * 0.56)
      : (r.yawRate * 0.72 + curveOmega * 0.28);
    const rawLatAccel = THREE.MathUtils.clamp(r.speed * effOmega, -30.0, 30.0);
    r.latAccel = THREE.MathUtils.lerp(r.latAccel, rawLatAccel, 1 - Math.exp(-dt * 7.0));

    // Weight-Transfer & Wet-Tarmac Rear Tire Grip Model:
    // Tapping Brake or Space while turning shifts weight forward -> cleanly breaks rear traction into a controlled power-slide!
    const absLat = Math.abs(r.latAccel);
    const brakeWeightTransfer = r.brakeSmoothed * 3.4;
    const throttleOversteer = ctrl.throttle * (slipAbsPre > 0.10 ? 2.6 : 1.3);
    const rearGripThreshold = ctrl.handbrake
      ? 3.2
      : Math.max(4.4, 9.6 - brakeWeightTransfer - throttleOversteer);
    const latOverload = Math.max(0.0, absLat - rearGripThreshold);

    // Smooth saturating rear-end slip angle (~6-10 deg grip sweepers, ~16-28 deg sweeping wet-asphalt drifts!)
    const naturalSlipMag = 0.44 * Math.tanh(latOverload / 11.2);
    const handbrakeKick = (ctrl.handbrake && absSpd > 14.0)
      ? Math.min(0.26, Math.abs(steerProg) * 0.29)
      : 0.0;
    const brakeEntryKick = (r.brakeSmoothed > 0.22 && absSpd > 22.0 && Math.abs(steerProg) > 0.35)
      ? Math.min(0.16, r.brakeSmoothed * Math.abs(steerProg) * 0.22)
      : 0.0;

    const slipDir = absLat > 1.4 ? Math.sign(r.latAccel) : Math.sign(steerProg || r.slipAngle);
    let targetSlip = slipDir * Math.min(0.48, naturalSlipMag + handbrakeKick + brakeEntryKick) * speedAuthority;

    // Natural counter-steer & throttle-feather recovery:
    // Releasing steer or counter-steering smoothly unwinds slipAngle back to clean forward drive!
    if (!ctrl.isAI && isCounterSteering && !ctrl.handbrake) {
      const counterStrength = Math.abs(steerProg);
      targetSlip = r.slipAngle * Math.max(0.12, 1.0 - counterStrength * 0.72);
    } else if (!ctrl.isAI && Math.abs(ctrl.steer) < 0.08 && !ctrl.handbrake) {
      targetSlip *= 0.25;
    }
    targetSlip = THREE.MathUtils.clamp(targetSlip, -0.48, 0.48);

    // 2nd-order critically damped spring-damper slip integration (weighty, silky build, hold & exit recovery!)
    const omegaSlip = ctrl.handbrake ? 5.2 : (isCounterSteering ? 6.0 : 4.6);
    const zetaSlip = isCounterSteering ? 0.96 : 0.86;
    const slipAcc = omegaSlip * omegaSlip * (targetSlip - r.slipAngle) - 2.0 * zetaSlip * omegaSlip * r.slipVel;
    r.slipVel += slipAcc * dt;
    r.slipAngle = THREE.MathUtils.clamp(r.slipAngle + r.slipVel * dt, -0.50, 0.50);

    r.drifting = Math.abs(r.slipAngle) > 0.115 && absSpd > 15.0;

    // World-inertia travel velocity heading update relative to curving expressway tangent
    r.headingOffset += (r.yawRate - curveOmega) * dt;
    // Gentle self-aligning caster stability (keeps high-speed highway flow natural without snapping!)
    const alignRate = r.drifting ? 0.46 : 1.85;
    r.headingOffset *= Math.exp(-alignRate * dt * (1.0 - Math.abs(steerProg) * 0.58));
    r.headingOffset = THREE.MathUtils.clamp(r.headingOffset, -0.74, 0.74);

    // Advance longitudinal & lateral coordinates strictly along true travel arc!
    const prevDist = r.dist;
    r.dist = track.wrapDist(r.dist + ds);
    r.progressUnwrapped += ds;

    // Lateral velocity along travel heading + subtle physical outer drift-wash push proportional to centripetal slip
    const latStep = (r.speed * Math.sin(r.headingOffset) - Math.sin(r.slipAngle) * absSpd * 0.055) * dt;
    r.lateral += latStep;

    // 4. Smooth Tangential Guardrail Deflection + Metallic Spark Shower (ZERO Sticky Wall-Pinning!)
    const totalYawOBB = r.headingOffset + r.slipAngle;
    const effHalfW = 0.96 * Math.abs(Math.cos(totalYawOBB)) + 2.28 * Math.abs(Math.sin(totalYawOBB));
    const maxLat = Math.max(4.0, track.halfWidth - effHalfW - 0.16);
    if (r.scrapeCooldown > 0) r.scrapeCooldown -= dt;
    if (Math.abs(r.lateral) > maxLat) {
      const side = Math.sign(r.lateral);
      const impactAngle = Math.max(0, side * r.headingOffset);
      // Softly seat clear of barrier so steering into wall deflects smoothly along the rail instead of pinning!
      r.lateral = side * (maxLat - 0.06);
      if (Math.sign(r.headingOffset) === side) {
        // Elastic tangential deflection gently pushes nose back into expressway lane!
        r.headingOffset = -side * Math.min(0.15, 0.05 + impactAngle * 0.34);
      }
      // Glancing scrapes preserve speed (0.975); steeper impacts scrub momentum proportionally
      const scrub = THREE.MathUtils.clamp(0.978 - impactAngle * 0.18, 0.84, 0.978);
      r.speed *= scrub;
      r.slipAngle *= 0.62;
      r.slipVel *= 0.25;
      r.yawRate *= 0.45;

      // Cancel active clean apex on hard wall impact (forgive ultra-light glancing kiss!)
      if (r.isPlayer && mode === 'racing' && impactAngle > 0.14) {
        apexClean = false;
        if (activeDriftScore > 250 && r.scrapeCooldown <= 0) {
          activeDriftScore = Math.round(activeDriftScore * 0.65);
        }
      }

      if (absSpd > 12) {
        syncRacerTransform(r);
        // Spawn bright metallic guardrail deflection sparks!
        for (let k = 0; k < 7; k++) {
          _tmpVec.copy(r.worldPos)
            .addScaledVector(r.worldRight, side * 1.02)
            .addScaledVector(r.worldUp, 0.42 + Math.random() * 0.35);
          _tmpVel.copy(r.worldVel).multiplyScalar(0.42)
            .addScaledVector(r.worldRight, -side * (3.5 + Math.random() * 6.5))
            .addScaledVector(r.worldUp, 2.2 + Math.random() * 4.5);
          fx.spawnSpark(_tmpVec, _tmpVel, false);
        }
        if (r.isPlayer && r.scrapeCooldown <= 0) {
          audio.triggerImpact(Math.min(1, 0.32 + impactAngle * 1.4 + absSpd / 90));
          r.scrapeCooldown = 0.24;
        }
      }
    }

    // 5. 6-Speed Sequential Gearbox, RPM, Turbo Spool & Authentic BOV Flutter / Backfire!
    let gear = 1;
    for (let g = 1; g <= 6; g++) {
      if (absSpd <= GEAR_MAX_SPEED[g]) {
        gear = g;
        break;
      }
      gear = 6;
    }
    r.gear = gear;
    const gMin = gear === 1 ? 0 : GEAR_MAX_SPEED[gear - 1] * 0.72;
    const gMax = GEAR_MAX_SPEED[gear];
    const gFrac = THREE.MathUtils.clamp((absSpd - gMin) / Math.max(1, gMax - gMin), 0, 1);
    const targetRpm = 1450 + gFrac * 6850 + (r.drifting ? 420 : 0) + r.nitroActive * 350;
    r.rpm = THREE.MathUtils.lerp(r.rpm, Math.min(8450, targetRpm), Math.min(1, dt * 14));

    // Turbo boost builds under throttle at high RPM
    const boostTarget = ctrl.throttle > 0.4 ? Math.min(1, (r.rpm / 7500) * 0.95 + r.nitroActive * 0.35) : 0;
    r.turboBoost = THREE.MathUtils.lerp(r.turboBoost, boostTarget, Math.min(1, dt * (ctrl.throttle > 0.4 ? 3.5 : 8.0)));

    // Trigger authentic Turbo BOV flutter + exhaust backfire flame on upshift OR throttle lift!
    const upshifted = gear > prevGear && absSpd > 18;
    const liftedAfterBoost = r.prevThrottle > 0.65 && ctrl.throttle < 0.2 && r.turboBoost > 0.48 && absSpd > 24;
    if (upshifted || liftedAfterBoost) {
      r.backfireTimer = upshifted ? 0.24 : 0.16;
      if (r.isPlayer && mode === 'racing') {
        audio.triggerTurboBOV(Math.max(0.55, r.turboBoost));
        audio.triggerBackfire(upshifted ? 0.92 : 0.55);
      }
      // Emit crisp 3-stage hot-core-to-smoke exhaust bursts & blue/amber sparks on upshift backfire!
      syncRacerTransform(r);
      for (let k = 0; k < 6; k++) {
        _tmpVec.copy(r.worldPos)
          .addScaledVector(r.worldForward, -2.30)
          .addScaledVector(r.worldRight, (k % 2 === 0 ? -0.48 : 0.48))
          .addScaledVector(r.worldUp, 0.26);
        _tmpVel.copy(r.worldForward).multiplyScalar(-8 - Math.random() * 11)
          .addScaledVector(r.worldUp, 0.8 + Math.random() * 2.2)
          .addScaledVector(r.worldRight, (Math.random() - 0.5) * 1.6);
        fx.spawnSpark(_tmpVec, _tmpVel, r.nitroActive > 0.2);
        fx.spawnExhaustBurst(_tmpVec, _tmpVel.clone().multiplyScalar(0.55), r.nitroActive > 0.2, 0.48 + Math.random() * 0.28);
      }
    }
    r.prevThrottle = ctrl.throttle;
    if (r.backfireTimer > 0) r.backfireTimer = Math.max(0, r.backfireTimer - dt);

    // Continuous crisp 3-stage cyan-white N2O afterburner jet & metallic sparks while boosting!
    if (r.nitroActive > 0.18 && r.isPlayer) {
      syncRacerTransform(r);
      for (const exSide of [-0.46, 0.46]) {
        for (let sub = 0; sub < 2; sub++) {
          const backOff = -2.20 - sub * 0.24 - Math.random() * 0.14;
          _tmpVec.copy(r.worldPos)
            .addScaledVector(r.worldForward, backOff)
            .addScaledVector(r.worldRight, exSide + (Math.random() - 0.5) * 0.05)
            .addScaledVector(r.worldUp, 0.24 + (Math.random() - 0.5) * 0.03);
          _tmpVel.copy(r.worldVel).multiplyScalar(0.68)
            .addScaledVector(r.worldForward, -6.5 - Math.random() * 5.5)
            .addScaledVector(r.worldUp, 0.22 + Math.random() * 0.45);
          fx.spawnExhaustBurst(_tmpVec, _tmpVel, true, 0.24 + r.nitroActive * 0.20);
        }
        if (Math.random() < 0.65) {
          _tmpVel.copy(r.worldVel).multiplyScalar(0.35)
            .addScaledVector(r.worldForward, -14.0 - Math.random() * 8.0)
            .addScaledVector(r.worldRight, (Math.random() - 0.5) * 2.4)
            .addScaledVector(r.worldUp, 0.6 + Math.random() * 1.8);
          fx.spawnSpark(_tmpVec, _tmpVel, true);
        }
      }
    }

    // 6. Lap Crossing Detection (crossing startDist forward)
    if (mode === 'racing' && !r.finished) {
      const relPrev = track.wrapDist(prevDist - track.startDist);
      const relNow = track.wrapDist(r.dist - track.startDist);
      if (
        relPrev > track.totalLength * 0.75 &&
        relNow < track.totalLength * 0.25 &&
        r.progressUnwrapped > (r.lap - 0.35) * track.totalLength
      ) {
        if (r.lap < TOTAL_LAPS) {
          if (r.isPlayer) {
            const split = raceTime - currentLapStartTime;
            lapTimes.push(split);
            if (split < bestLapTime) bestLapTime = split;
            currentLapStartTime = raceTime;
          }
          r.lap++;
          if (r.isPlayer) {
            audio.triggerChime('lap');
            if (r.lap === TOTAL_LAPS) {
              onBanner('FINAL LAP', 'PUSH IT TO THE REDLINE');
            } else {
              onBanner(`LAP ${r.lap} / ${TOTAL_LAPS}`, `SPLIT ${formatTime(lapTimes[lapTimes.length - 1])}`);
            }
          }
        } else {
          // Crossed Finish Line on Final Lap!
          r.finished = true;
          r.finishTime = raceTime;
          if (r.isPlayer) {
            const split = raceTime - currentLapStartTime;
            lapTimes.push(split);
            if (split < bestLapTime) bestLapTime = split;
            mode = 'finished';
            audio.triggerChime('lap');
            const finalRank = getPlayerRank();
            onFinish({
              rank: finalRank,
              totalTime: raceTime,
              bestLap: bestLapTime,
              lapTimes,
              rep,
              bestDrift: Math.round(bestSingleDrift),
              topSpeedMph: Math.round(topSpeedMph),
              nearMisses: nearMissCount
            });
          }
        }
      }
    }

    // 7. Player Style/REP Scoring (DRIFT, CLEAN APEX)
    if (r.isPlayer && mode === 'racing') {
      const mph = absSpd * MPS_TO_MPH;
      if (mph > topSpeedMph) topSpeedMph = mph;

      // Active Drift Scoring
      const slipDeg = Math.abs(r.slipAngle) * (180 / Math.PI);
      if (slipDeg > 10.5 && mph > 42) {
        activeDriftTime += dt;
        const rate = (slipDeg * 14 + mph * 3.2) * dt;
        activeDriftScore += rate;
        r.nitro = Math.min(100, r.nitro + dt * 7.5); // Drifting refills Nitrous live!
      } else if (activeDriftScore > 0) {
        if (activeDriftTime > 0.55 && activeDriftScore >= 140) {
          const banked = Math.round(activeDriftScore);
          if (banked > bestSingleDrift) bestSingleDrift = banked;
          awardRep('DRIFT', banked, Math.min(18, banked / 90), 'magenta');
        }
        activeDriftScore = 0;
        activeDriftTime = 0;
      }

      // Clean Apex detection through sweeping corners
      if (Math.abs(s.curvature) > 0.0048 && mph > 68) {
        apexTimer += dt;
      } else {
        if (apexTimer > 1.15 && apexClean) {
          awardRep('CLEAN APEX', 400, 12, 'emerald');
        }
        apexTimer = 0;
        apexClean = true;
      }
    }

    // 8. Sync 3D Transform, 2nd-Order Suspension Roll/Pitch, Front Counter-Steer, Brake Heat & Wet Drift Mist
    syncRacerTransform(r);

    // Real front-wheel counter-steering:
    // - On grip entry: front tires turn cleanly INTO the corner (+frontWheelSteer = right)
    // - During drift: front tires sweep smoothly into OPPOSITE-LOCK counter-steer pointing down the travel arc!
    const slipAbs = Math.abs(r.slipAngle);
    const gripWheel = r.steerSmoothed * 0.36;
    const counterWheel = THREE.MathUtils.clamp(-r.slipAngle * 1.18 + r.steerSmoothed * 0.08, -0.50, 0.50);
    const counterBlend = THREE.MathUtils.smoothstep(slipAbs, 0.055, 0.185);
    const targetFrontWheel = THREE.MathUtils.lerp(gripWheel, counterWheel, counterBlend);
    r.frontWheelSteer = THREE.MathUtils.lerp(r.frontWheelSteer, targetFrontWheel, 1 - Math.exp(-dt * 11.5));

    // Real 2nd-order damped suspension body roll (leans OUTWARD onto outside tires: right turn -> +Z drops left side!)
    const targetRoll = THREE.MathUtils.clamp(
      (r.latAccel / 22.0) * 0.068 + r.slipAngle * 0.042,
      -0.078,
      0.078
    );
    const omegaR = 10.2;
    const zetaR = 0.68;
    const rollAcc = omegaR * omegaR * (targetRoll - r.rollAngle) - 2.0 * zetaR * omegaR * r.rollVel;
    r.rollVel += rollAcc * dt;
    r.rollAngle = THREE.MathUtils.clamp(r.rollAngle + r.rollVel * dt, -0.084, 0.084);

    // Real 2nd-order damped suspension pitch (+X = rear squats & nose lifts under accel/N2O; -X = nose dives under braking!)
    const accelG = THREE.MathUtils.clamp((r.speed - prevSpeed) / Math.max(dt, 0.008), -32, 32);
    const targetPitch = THREE.MathUtils.clamp(
      accelG * 0.0014 + r.nitroActive * 0.025 - r.brakeSmoothed * 0.026,
      -0.042,
      0.038
    );
    const omegaP = 11.0;
    const zetaP = 0.72;
    const pitchAcc = omegaP * omegaP * (targetPitch - r.pitchAngle) - 2.0 * zetaP * omegaP * r.pitchVel;
    r.pitchVel += pitchAcc * dt;
    r.pitchAngle = THREE.MathUtils.clamp(r.pitchAngle + r.pitchVel * dt, -0.046, 0.042);

    // Subtle suspension vertical shock compression under corner G-load & boost squat
    const bodyHeave = -Math.abs(r.rollAngle) * 0.22 - Math.max(0, r.pitchAngle) * 0.16;

    // Brake rotor heat builds under high-speed braking & hard corner drift, glows vividly on macro drift shots!
    const driftHeat = slipAbs > 0.10 ? Math.min(0.92, 0.44 + (slipAbs - 0.10) * 3.2) : 0.0;
    const heatInput = Math.max(r.brakeSmoothed * 1.25, driftHeat) * Math.min(1, absSpd / 28);
    r.brakeHeat = THREE.MathUtils.lerp(r.brakeHeat, Math.min(1, heatInput), 1 - Math.exp(-dt * (heatInput > r.brakeHeat ? 5.2 : 1.0)));

    r.visual.updateVisuals(dt, time, {
      speed: r.speed,
      steerAngle: -r.frontWheelSteer, // +frontWheelSteer (right) -> -Y rotation; counter-steer left -> +Y rotation!
      brake: r.brakeSmoothed,
      brakeHeat: r.brakeHeat,
      nitro: r.nitroActive,
      backfire: Math.min(1, r.backfireTimer * 5.0),
      roll: r.rollAngle,
      pitch: r.pitchAngle,
      heave: bodyHeave,
      dist: r.dist,
      tunnelBlend: r.tunnelBlend
    });

    // Continuous Backlit Wet-Tarmac Tire Water-Mist Plumes Outdoors (strictly OFF inside dry Sub-Harbor Tunnel!)
    const metrics = r.visual.getMetrics ? r.visual.getMetrics() : { rearAxleZ: 1.20, rearTrackHalf: 0.72 };
    const isOutdoorWet = (r.tunnelBlend ?? (r.inTunnel ? 1.0 : 0.0)) < 0.15;
    const isDriftMist = slipAbs > 0.105 && absSpd > 16;
    const wetRoost = isOutdoorWet && absSpd > 24;
    if (wetRoost) {
      const ug = r.visual.getUnderglowData();
      const slipNorm = THREE.MathUtils.clamp((slipAbs - 0.10) / 0.22, 0, 1);
      const spdNorm = THREE.MathUtils.clamp((absSpd - 24) / 48, 0, 1);
      const count = isOutdoorWet ? (isDriftMist ? 6 : 4) : 2;
      for (let t = 0; t < count; t++) {
        const isLeft = t % 2 === 0;
        const side = (isLeft ? -1 : 1) * metrics.rearTrackHalf;
        const trailStep = (t / count) * 1.45;
        _tmpVec.copy(r.worldPos)
          .addScaledVector(r.worldForward, -metrics.rearAxleZ - 0.25 - trailStep)
          .addScaledVector(r.worldRight, side + (Math.random() - 0.5) * 0.22)
          .addScaledVector(r.worldUp, 0.14 + Math.random() * 0.22);
        _tmpVel.copy(r.worldVel).multiplyScalar(0.18)
          .addScaledVector(r.worldUp, (0.75 + spdNorm * 0.95 + slipNorm * 0.75))
          .addScaledVector(r.worldRight, -Math.sin(r.slipAngle) * 2.4 + (isLeft ? -0.45 : 0.45) + (Math.random() - 0.5) * 0.8);
        fx.spawnSmoke(
          _tmpVec,
          _tmpVel,
          isOutdoorWet ? (1.15 + spdNorm * 0.75 + slipNorm * 0.65) : 0.95,
          ug.intensity > 0 ? ug.color : null
        );
      }
    }
  }

  // --- Car-to-Car & Traffic Collisions + Near Miss Detection ---
  function resolveCollisions() {
    // Racer vs Racer elastic bumps
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        const dx = b.worldPos.x - a.worldPos.x;
        const dz = b.worldPos.z - a.worldPos.z;
        const distSq = dx * dx + dz * dz;
        const minDist = 2.65;
        if (distSq < minDist * minDist && distSq > 0.001) {
          const latPush = a.lateral <= b.lateral ? -0.32 : 0.32;
          a.lateral = THREE.MathUtils.clamp(a.lateral + latPush, -track.halfWidth + 1.2, track.halfWidth - 1.2);
          b.lateral = THREE.MathUtils.clamp(b.lateral - latPush, -track.halfWidth + 1.2, track.halfWidth - 1.2);

          // Spark burst at midpoint!
          _tmpVec.copy(a.worldPos).lerp(b.worldPos, 0.5).addScaledVector(_upY, 0.55);
          for (let k = 0; k < 5; k++) {
            _tmpVel.set((Math.random() - 0.5) * 12, 3 + Math.random() * 5, (Math.random() - 0.5) * 12);
            fx.spawnSpark(_tmpVec, _tmpVel, false);
          }
          if ((a.isPlayer || b.isPlayer) && player.scrapeCooldown <= 0) {
            audio.triggerImpact(0.75);
            player.scrapeCooldown = 0.28;
          }
        }
      }
    }

    // Player vs Civilian Traffic (Collisions & NEAR MISS REP Bonus!)
    for (let i = 0; i < traffic.length; i++) {
      const tc = traffic[i];
      if (tc.nearMissCooldown > 0) continue;

      let dLong = tc.dist - player.dist;
      if (dLong < -track.totalLength * 0.5) dLong += track.totalLength;
      if (dLong > track.totalLength * 0.5) dLong -= track.totalLength;
      const dLat = Math.abs(tc.lateral - player.lateral);

      // Direct collision check
      if (Math.abs(dLong) < 4.2 && dLat < 1.95) {
        const side = player.lateral >= tc.lateral ? 1 : -1;
        player.lateral = THREE.MathUtils.clamp(player.lateral + side * 1.15, -track.halfWidth + 1.2, track.halfWidth - 1.2);
        player.speed *= 0.72;
        player.slipAngle *= 0.3;
        tc.nearMissCooldown = 1.6;
        if (mode === 'racing') {
          activeDriftScore = 0;
          apexClean = false;
        }
        _tmpVec.copy(player.worldPos).lerp(tc.worldPos, 0.5).addScaledVector(_upY, 0.6);
        for (let k = 0; k < 8; k++) {
          _tmpVel.set((Math.random() - 0.5) * 14, 3 + Math.random() * 6, (Math.random() - 0.5) * 14);
          fx.spawnSpark(_tmpVec, _tmpVel, false);
        }
        audio.triggerImpact(1.0);
        continue;
      }

      // Thrilling NEAR MISS pass at > 82 MPH!
      if (Math.abs(dLong) < 4.8 && dLat >= 1.95 && dLat < 4.45 && player.speed > 36.5) {
        tc.nearMissCooldown = 2.6;
        const pan = THREE.MathUtils.clamp((tc.lateral - player.lateral) / 4.0, -0.9, 0.9);
        audio.triggerTrafficWhoosh(pan, player.speed / 80);
        if (mode === 'racing') {
          nearMissCount++;
          awardRep('NEAR MISS', 350, 11, 'amber');
        }
      }
    }
  }

  function getSortedRacers() {
    return [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progressUnwrapped - a.progressUnwrapped;
    });
  }

  function getPlayerRank() {
    const sorted = getSortedRacers();
    return sorted.findIndex((r) => r.isPlayer) + 1;
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return '0:00.00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const cs = Math.floor((sec % 1) * 100);
    return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  }

  // --- Main Per-Frame Simulation Update ---
  const underglowPacket = racers.map(() => ({
    pos: new THREE.Vector3(),
    color: new THREE.Color(),
    radius: 4.5,
    intensity: 0
  }));
  const taillightPacket = racers.map(() => ({
    pos: new THREE.Vector3(),
    dir: new THREE.Vector3(0, 0, -1),
    intensity: 1.0
  }));
  const carContactPacket = racers.map(() => ({
    pos: new THREE.Vector3(),
    forward: new THREE.Vector3(0, 0, -1),
    right: new THREE.Vector3(1, 0, 0)
  }));

  function update(dt, time, playerInput) {
    const clampedDt = Math.min(dt, 0.05);

    // Handle 3-2-1-GO! Start Grid Countdown
    if (mode === 'countdown') {
      countdownTimer -= clampedDt;
      let step = '3';
      if (countdownTimer <= 0) {
        step = 'go';
        mode = 'racing';
        raceTime = 0;
        currentLapStartTime = 0;
      } else if (countdownTimer <= 0.85) {
        step = '1';
      } else if (countdownTimer <= 1.70) {
        step = '2';
      }
      if (step !== lastCountdownStep) {
        lastCountdownStep = step;
        road.setCountdownState(step);
        onCountdown(step);
        audio.triggerChime(step === 'go' ? 'go' : 'countdown');
      }
    } else if (mode === 'racing') {
      raceTime += clampedDt;
      if (comboTimer > 0) {
        comboTimer -= clampedDt;
        if (comboTimer <= 0) comboMult = 1;
      }
    }

    // Update Civilian Traffic Cars
    for (let i = 0; i < traffic.length; i++) {
      const tc = traffic[i];
      if (tc.nearMissCooldown > 0) tc.nearMissCooldown -= clampedDt;
      tc.dist = track.wrapDist(tc.dist + tc.speed * clampedDt);
      syncTrafficTransform(tc);
      tc.visual.update(clampedDt, tc.speed);
    }

    // Update All 4 Widebody Racers
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      r._attractTime = time;
      let ctrl;
      if (r.isPlayer) {
        if (mode === 'attract' || mode === 'finished') {
          ctrl = computeAIControls(r, clampedDt, true);
        } else {
          ctrl = playerInput;
        }
      } else {
        ctrl = computeAIControls(r, clampedDt, false);
      }
      stepRacerPhysics(r, ctrl, clampedDt, time);
    }

    if (mode !== 'countdown') {
      resolveCollisions();
    }

    // Check Overtake REP bonus when player climbs rank!
    if (mode === 'racing') {
      const rank = getPlayerRank();
      if (rank < prevRank && raceTime > 2.8) {
        awardRep(rank === 1 ? 'TAKEN THE LEAD' : 'OVERTAKE', rank === 1 ? 650 : 450, 14, 'cyan');
      }
      prevRank = rank;
    }

    // Update Particle FX
    fx.update(clampedDt);

    // Pack real-time ground underglow pools, taillight puddle streaks & chassis contact AO for Wet Asphalt!
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const vis = r.visual.root.visible !== false;
      const ug = r.visual.getUnderglowData();
      const pkt = underglowPacket[i];
      pkt.pos.copy(r.worldPos);
      pkt.color.copy(ug.color);
      pkt.radius = r.isPlayer ? 2.15 : 1.85;
      pkt.intensity = vis ? ug.intensity * 0.72 : 0.0;

      // Tail reflection emitter behind each coupe (+Z rear bumper -> -worldForward)
      const tp = taillightPacket[i];
      tp.pos.copy(r.worldPos).addScaledVector(r.worldForward, -2.25);
      tp.dir.copy(r.worldForward);
      tp.intensity = vis ? (r.braking ? 1.65 : 1.08) : 0.0;

      // Grounded chassis + 4-tire contact shadow packet
      const cp = carContactPacket[i];
      if (vis) {
        cp.pos.copy(r.worldPos);
      } else {
        cp.pos.set(0, -100, 0);
      }
      cp.forward.copy(r.worldForward);
      cp.right.copy(r.worldRight);
    }

    // Player headlight beam projection packet
    const headlight = {
      pos: player.worldPos,
      dir: player.worldForward,
      right: player.worldRight
    };

    // Update Audio Telemetry
    audio.update({
      rpmNorm: THREE.MathUtils.clamp((player.rpm - 1200) / 7200, 0, 1),
      throttle: mode === 'racing' || mode === 'countdown' ? playerInput.throttle : 0.65,
      speedNorm: THREE.MathUtils.clamp(Math.abs(player.speed) / 85, 0, 1),
      driftIntensity: THREE.MathUtils.clamp((Math.abs(player.slipAngle) - 0.14) / 0.36, 0, 1) * Math.min(1, Math.abs(player.speed) / 28),
      nitro: player.nitroActive,
      turboBoost: player.turboBoost,
      activePlay: mode === 'racing' || mode === 'countdown'
    });

    return {
      mode,
      rank: getPlayerRank(),
      lap: player.lap,
      totalLaps: TOTAL_LAPS,
      raceTime,
      speedMph: Math.round(Math.abs(player.speed) * MPS_TO_MPH),
      gear: player.gear,
      rpm: player.rpm,
      nitro: player.nitro,
      nitroActive: player.nitroActive,
      rep,
      comboMult,
      activeDriftScore: Math.round(activeDriftScore),
      drifting: player.drifting && Math.abs(player.slipAngle) > 0.18,
      underglowPreset: player.visual.getUnderglowData().preset,
      underglows: underglowPacket,
      taillights: taillightPacket,
      carContacts: carContactPacket,
      headlight,
      player,
      racers,
      traffic
    };
  }

  // --- Meridian-Drive-Style Near-Camera Separation & Cull Guard (ZERO car lens clipping!) ---
  const _camDiff = new THREE.Vector3();
  function enforceNearCameraGuard(camPos) {
    const isAttract = mode === 'attract' || mode === 'finished';

    // 1. Guard all 3 AI Rivals against ever intruding into the chase camera lens!
    for (let i = 1; i < racers.length; i++) {
      const r = racers[i];
      let dLong = r.dist - player.dist;
      if (dLong < -track.totalLength * 0.5) dLong += track.totalLength;
      if (dLong > track.totalLength * 0.5) dLong -= track.totalLength;

      if (isAttract && dLong < 7.0 && dLong > -32.0) {
        // Relocate seamlessly far ahead in the midnight pack before it can enter the camera-to-player gap!
        r.dist = track.wrapDist(player.dist + 52.0 + i * 16.0);
        r.speed = Math.max(player.speed + 2.0, 58.0);
        syncRacerTransform(r);
      }

      const distToCam = _camDiff.subVectors(r.worldPos, camPos).length();
      const minCamClear = isAttract ? 10.5 : 4.2;
      const hidden = distToCam < minCamClear;
      r.visual.root.visible = !hidden;
      if (hidden) {
        underglowPacket[i].intensity = 0;
        taillightPacket[i].intensity = 0;
        carContactPacket[i].pos.set(0, -100, 0);
      }
    }

    // 2. Guard all 8 Civilian Traffic Coupes (recycle cleanly ahead in attract mode, cull if brushing camera lens!)
    for (let i = 0; i < traffic.length; i++) {
      const tc = traffic[i];
      let dLong = tc.dist - player.dist;
      if (dLong < -track.totalLength * 0.5) dLong += track.totalLength;
      if (dLong > track.totalLength * 0.5) dLong -= track.totalLength;

      // Once traffic passes behind the player near the chase camera corridor, recycle smoothly far ahead!
      if (isAttract && dLong < 2.5 && dLong > -28.0) {
        tc.dist = track.wrapDist(player.dist + 145.0 + i * 24.0);
        syncTrafficTransform(tc);
      }

      const distToCam = _camDiff.subVectors(tc.worldPos, camPos).length();
      const minCamClear = isAttract ? 10.5 : 4.2;
      tc.visual.root.visible = distToCam >= minCamClear;
    }
  }

  initAttractMode();

  return {
    player,
    racers,
    traffic,
    startRace,
    initAttractMode,
    enforceNearCameraGuard,
    cycleUnderglow: () => {
      const preset = player.visual.cycleUnderglow();
      audio.triggerChime('rep');
      return preset;
    },
    getMode: () => mode,
    formatTime,
    update
  };
}
