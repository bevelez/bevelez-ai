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
      // Curvilinear track state
      dist: track.wrapDist(track.startDist - 12 - idx * 9.5),
      lateral: (idx % 2 === 0 ? -3.4 : 3.4),
      headingOffset: 0,
      slipAngle: 0,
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
      // AI parameters
      aiBaseSpeed: 64.5 + idx * 1.45,
      aiTargetLane: (idx % 2 === 0 ? -3.6 : 3.6),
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

    // Velocity points along headingOffset (actual travel vector, distinct from drifted nose!)
    const cosH = Math.cos(r.headingOffset);
    const sinH = Math.sin(r.headingOffset);
    r.worldVel
      .copy(s.tangent)
      .multiplyScalar(cosH * r.speed)
      .addScaledVector(s.right, sinH * r.speed);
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

    // Start rolling down the bright neon Downtown Boulevard approaching Turn 1!
    const baseDist = track.wrapDist(track.startDist - 55);
    racers.forEach((r, i) => {
      r.dist = track.wrapDist(baseDist + (3 - i) * 14);
      r.lateral = [-3.6, 3.2, -2.4, 4.2][i];
      r.headingOffset = 0;
      r.slipAngle = 0;
      r.speed = 54 + i * 2.2; // ~125 MPH rolling start!
      r.gear = 4;
      r.rpm = 5600;
      r.nitro = 82;
      r.nitroActive = 0;
      r.lap = 1;
      r.progressUnwrapped = 0;
      r.finished = false;
      syncRacerTransform(r);
    });

    traffic.forEach((tc, i) => {
      tc.dist = track.wrapDist(track.startDist + 160 + (i / TRAFFIC_COUNT) * (track.totalLength - 220));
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
      r.headingOffset = 0;
      r.slipAngle = 0;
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

  // --- Compute AI Driving Controls (used by Rivals & Attract-Mode Player Autopilot) ---
  const _lookSample = {};
  function computeAIControls(r, dt, isAttractPlayer = false) {
    // Look ahead 42m and 82m for corner anticipation
    const sNow = track.sampleAtDist(r.dist, r.sample);
    const sAhead1 = track.sampleAtDist(r.dist + 42, _lookSample);
    const curvNow = sNow.curvature;
    const curvAhead = sAhead1.curvature;
    const maxAbsCurv = Math.max(Math.abs(curvNow), Math.abs(curvAhead));

    // Periodic lane preference variation + corner apex hugging
    r.aiLaneTimer -= dt;
    if (r.aiLaneTimer <= 0) {
      r.aiLaneTimer = 2.0 + Math.random() * 2.8;
      r.aiTargetLane = (Math.random() - 0.5) * 10.5;
    }

    // Hug inside apex on sharp corners!
    let desiredLane = r.aiTargetLane;
    if (maxAbsCurv > 0.0045) {
      desiredLane = Math.sign(curvAhead || curvNow) * (track.halfWidth - 4.2);
    }

    // Dodge upcoming civilian traffic smoothly!
    for (let i = 0; i < traffic.length; i++) {
      const tc = traffic[i];
      let dAhead = tc.dist - r.dist;
      if (dAhead < -track.totalLength * 0.5) dAhead += track.totalLength;
      if (dAhead > track.totalLength * 0.5) dAhead -= track.totalLength;
      if (dAhead > 4 && dAhead < 56) {
        const latDiff = desiredLane - tc.lateral;
        if (Math.abs(latDiff) < 3.4) {
          desiredLane = tc.lateral > 0 ? Math.max(-track.halfWidth + 2.6, tc.lateral - 4.6) : Math.min(track.halfWidth - 2.6, tc.lateral + 4.6);
        }
      }
    }

    // Avoid side-swiping fellow racers
    for (let i = 0; i < racers.length; i++) {
      const other = racers[i];
      if (other === r) continue;
      let dAhead = other.dist - r.dist;
      if (dAhead < -track.totalLength * 0.5) dAhead += track.totalLength;
      if (dAhead > track.totalLength * 0.5) dAhead -= track.totalLength;
      if (Math.abs(dAhead) < 14 && Math.abs(r.lateral - other.lateral) < 2.9) {
        desiredLane += r.lateral >= other.lateral ? 2.4 : -2.4;
      }
    }

    desiredLane = THREE.MathUtils.clamp(desiredLane, -track.halfWidth + 2.4, track.halfWidth - 2.4);

    // Steering PD controller toward desired lane + curve tangent
    const latErr = desiredLane - r.lateral;
    const targetHeading = THREE.MathUtils.clamp(latErr * 0.068, -0.36, 0.36);
    const headErr = targetHeading - r.headingOffset;
    const steer = THREE.MathUtils.clamp(headErr * 2.9 + curvNow * 42.0, -1, 1);

    // Fair competitive rubber-banding for rivals during active race
    let targetSpeed = isAttractPlayer ? 67.5 : r.aiBaseSpeed;
    if (!isAttractPlayer && mode === 'racing') {
      const gap = player.progressUnwrapped - r.progressUnwrapped; // positive = player is ahead
      // Smooth rubber-band: catch up moderately if far behind, ease slightly if way ahead
      const rubber = THREE.MathUtils.clamp(gap * 0.055, -7.0, 9.5);
      targetSpeed += rubber;
    }

    // Slow smoothly for sharp hairpins so AI carves clean drifts!
    if (maxAbsCurv > 0.0055) {
      targetSpeed = Math.min(targetSpeed, 46.0 + (0.011 - Math.min(0.011, maxAbsCurv)) * 2200);
    }

    const throttle = r.speed < targetSpeed ? 1.0 : 0.15;
    const brake = r.speed > targetSpeed + 9.0 ? 0.85 : 0.0;
    const handbrake = maxAbsCurv > 0.0068 && r.speed > 44 && Math.abs(steer) > 0.45;

    // Opportunistic straightaway N2O bursts!
    let nitro = false;
    if (r.aiNitroTimer > 0) {
      r.aiNitroTimer -= dt;
      nitro = r.nitro > 8 && maxAbsCurv < 0.005;
    } else if (maxAbsCurv < 0.0028 && r.speed > 42 && r.nitro > 45 && Math.random() < dt * (isAttractPlayer ? 0.55 : 0.32)) {
      r.aiNitroTimer = 1.6 + Math.random() * 1.4;
    }

    return { throttle, brake, steer, handbrake, nitro };
  }

  // --- Core Physics Step for Any Widebody Racer ---
  function stepRacerPhysics(r, ctrl, dt, time) {
    const s = track.sampleAtDist(r.dist, r.sample);
    const prevGear = r.gear;
    const prevSpeed = r.speed;

    // 1. Nitrous Oxide Surge
    const wantsNitro = ctrl.nitro && r.nitro > 1.5 && ctrl.throttle > 0.15 && mode !== 'countdown';
    if (wantsNitro) {
      r.nitro = Math.max(0, r.nitro - dt * 23.5);
      r.nitroActive = THREE.MathUtils.lerp(r.nitroActive, 1.0, Math.min(1, dt * 10));
    } else {
      // Gentle clean-speed passive trickle so Nitrous never permanently runs dry
      const regen = r.speed > 35 && !r.drifting ? dt * 2.1 : dt * 0.8;
      r.nitro = Math.min(100, r.nitro + regen);
      r.nitroActive = THREE.MathUtils.lerp(r.nitroActive, 0.0, Math.min(1, dt * 8));
    }

    // 2. Acceleration, Drag, Braking & Reverse
    const baseTopSpeed = r.isPlayer ? 80.5 : 79.0; // ~180 MPH normal
    const maxSpeed = baseTopSpeed + r.nitroActive * 18.5; // ~221 MPH on full N2O!

    // Punchy low-end torque curve + N2O surge + subtle slipstream boost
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
    const driftDrag = r.drifting ? Math.abs(r.slipAngle) * 8.5 : 0;

    if (mode === 'countdown') {
      // Allow turbo engine revving on the starting grid!
      r.speed = 0;
      const targetRpm = 1450 + ctrl.throttle * 5900 + Math.sin(time * 32) * ctrl.throttle * 260;
      r.rpm = THREE.MathUtils.lerp(r.rpm, targetRpm, Math.min(1, dt * 11));
      r.turboBoost = THREE.MathUtils.lerp(r.turboBoost, ctrl.throttle * 0.85, Math.min(1, dt * 6));
      if (r.isPlayer && r.prevThrottle > 0.6 && ctrl.throttle < 0.2 && r.turboBoost > 0.4) {
        audio.triggerTurboBOV(r.turboBoost);
        r.backfireTimer = 0.22;
      }
      r.prevThrottle = ctrl.throttle;
      return;
    }

    let accel = engineAccel - aeroDrag - driftDrag;
    if (ctrl.brake > 0.05) {
      if (r.speed > 1.2) {
        accel -= brakeDecel;
      } else {
        // Gentle reverse gear if holding S/Down while stopped
        accel = -14.0 * ctrl.brake;
      }
    }

    r.speed = THREE.MathUtils.clamp(r.speed + accel * dt, -14.0, maxSpeed);
    if (Math.abs(r.speed) < 0.25 && ctrl.throttle < 0.05 && ctrl.brake < 0.05) {
      r.speed = 0;
    }
    r.braking = ctrl.brake > 0.2 && r.speed > 2.0;

    // 3. Steering & Glorious Controllable Handbrake Drift
    r.steerSmoothed = THREE.MathUtils.lerp(r.steerSmoothed, ctrl.steer, Math.min(1, dt * 12));
    const absSpd = Math.abs(r.speed);
    const speedAuthority = THREE.MathUtils.smoothstep(absSpd, 0.5, 14.0);
    const highSpeedDamp = 1.0 - THREE.MathUtils.smoothstep(absSpd, 48.0, 96.0) * 0.32;

    const wantsDrift = (ctrl.handbrake && absSpd > 16.0 && Math.abs(r.steerSmoothed) > 0.14) ||
      (r.drifting && absSpd > 15.0 && Math.abs(r.steerSmoothed) > 0.22 && Math.abs(r.slipAngle) > 0.16);
    r.drifting = wantsDrift;

    const driftBonusYaw = r.drifting ? 1.38 : 1.0;
    const steerSign = r.speed >= -0.1 ? 1 : -1;
    const yawRate = r.steerSmoothed * steerSign * 1.48 * speedAuthority * highSpeedDamp * driftBonusYaw;

    // Smooth drift tail-out slip angle (authentic NFS Underground powerslide!)
    const targetSlip = r.drifting
      ? THREE.MathUtils.clamp(r.steerSmoothed * 0.54 + Math.sign(r.steerSmoothed) * 0.10, -0.60, 0.60)
      : THREE.MathUtils.clamp(r.steerSmoothed * Math.min(1, absSpd / 65) * 0.095, -0.14, 0.14);
    r.slipAngle = THREE.MathUtils.lerp(r.slipAngle, targetSlip, Math.min(1, dt * (r.drifting ? 6.8 : 8.5)));

    // Exact curvilinear kinematics along banked/curved 3D spline!
    const vAlong = r.speed * Math.cos(r.headingOffset);
    const curveScale = Math.max(0.45, 1.0 - r.lateral * s.curvature);
    const ds = (vAlong / curveScale) * dt;

    // World-inertia heading update relative to curving road tangent
    r.headingOffset += (yawRate - s.curvature * (vAlong / curveScale)) * dt;
    // Gentle self-aligning stability so players never frustratingly spin 180 backwards
    const alignRate = r.drifting ? 0.55 : 1.75;
    r.headingOffset *= Math.max(0, 1.0 - alignRate * dt * (1.0 - Math.abs(r.steerSmoothed) * 0.55));
    r.headingOffset = THREE.MathUtils.clamp(r.headingOffset, -0.82, 0.82);

    // Advance longitudinal & lateral coordinates
    const prevDist = r.dist;
    r.dist = track.wrapDist(r.dist + ds);
    r.progressUnwrapped += ds;

    // Lateral velocity + subtle drift outer slide push
    const latStep = (r.speed * Math.sin(r.headingOffset) - Math.sin(r.slipAngle) * absSpd * 0.16) * dt;
    r.lateral += latStep;

    // 4. Clean Guardrail Containment + Metallic Spark Shower!
    const maxLat = track.halfWidth - 1.18;
    if (r.scrapeCooldown > 0) r.scrapeCooldown -= dt;
    if (Math.abs(r.lateral) > maxLat) {
      const side = Math.sign(r.lateral);
      r.lateral = side * maxLat;
      // Redirect nose smoothly along wall & scrub mild speed
      if (Math.sign(r.headingOffset) === side) {
        r.headingOffset *= -0.22;
      }
      r.speed *= 0.945;
      r.slipAngle *= 0.65;

      // Cancel active clean apex / drift on hard wall slam
      if (r.isPlayer && mode === 'racing') {
        apexClean = false;
        if (activeDriftScore > 250 && r.scrapeCooldown <= 0) {
          activeDriftScore = Math.round(activeDriftScore * 0.5);
        }
      }

      if (absSpd > 14) {
        syncRacerTransform(r);
        // Spawn guardrail grind sparks at contact side!
        for (let k = 0; k < 5; k++) {
          _tmpVec.copy(r.worldPos)
            .addScaledVector(r.worldRight, side * 1.05)
            .addScaledVector(r.worldUp, 0.45 + Math.random() * 0.35);
          _tmpVel.copy(r.worldVel).multiplyScalar(0.35)
            .addScaledVector(r.worldRight, -side * (3 + Math.random() * 6))
            .addScaledVector(r.worldUp, 2.5 + Math.random() * 4.5);
          fx.spawnSpark(_tmpVec, _tmpVel, false);
        }
        if (r.isPlayer && r.scrapeCooldown <= 0) {
          audio.triggerImpact(Math.min(1, absSpd / 65));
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
      // Emit crisp blue-orange exhaust spark trail on upshift!
      syncRacerTransform(r);
      for (let k = 0; k < 4; k++) {
        _tmpVec.copy(r.worldPos)
          .addScaledVector(r.worldForward, -2.35)
          .addScaledVector(r.worldRight, (k % 2 === 0 ? -0.58 : 0.58))
          .addScaledVector(r.worldUp, 0.28);
        _tmpVel.copy(r.worldForward).multiplyScalar(-8 - Math.random() * 10)
          .addScaledVector(r.worldUp, 1.0 + Math.random() * 2.5);
        fx.spawnSpark(_tmpVec, _tmpVel, r.nitroActive > 0.2);
      }
    }
    r.prevThrottle = ctrl.throttle;
    if (r.backfireTimer > 0) r.backfireTimer = Math.max(0, r.backfireTimer - dt);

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

    // 8. Sync 3D Transform, Body Roll/Pitch & Rear Tire Wet Drift Smoke
    syncRacerTransform(r);

    const accelG = (r.speed - prevSpeed) / Math.max(dt, 0.008);
    const bodyPitch = THREE.MathUtils.clamp(-accelG * 0.0024 - r.nitroActive * 0.032, -0.055, 0.052);
    const bodyRoll = THREE.MathUtils.clamp(-r.steerSmoothed * Math.min(1, absSpd / 55) * 0.068 - r.slipAngle * 0.08, -0.095, 0.095);

    r.visual.updateVisuals(dt, time, {
      speed: r.speed,
      steerAngle: -r.steerSmoothed * 0.42,
      brake: r.braking,
      nitro: r.nitroActive,
      backfire: Math.min(1, r.backfireTimer * 5.0),
      roll: bodyRoll,
      pitch: bodyPitch
    });

    // Emit wet tire drift smoke & high-speed rain rooster-tail spray from rear tires!
    const slipAbs = Math.abs(r.slipAngle);
    if ((slipAbs > 0.16 && absSpd > 16) || (absSpd > 48 && !r.inTunnel && Math.random() < 0.35)) {
      const ug = r.visual.getUnderglowData();
      const isDriftSmoke = slipAbs > 0.16 && absSpd > 16;
      const count = isDriftSmoke ? 2 : 1;
      for (let t = 0; t < count; t++) {
        const side = t === 0 ? -0.95 : 0.95;
        _tmpVec.copy(r.worldPos)
          .addScaledVector(r.worldForward, -1.35)
          .addScaledVector(r.worldRight, side)
          .addScaledVector(r.worldUp, 0.14);
        _tmpVel.copy(r.worldVel).multiplyScalar(0.22)
          .addScaledVector(r.worldUp, isDriftSmoke ? 1.3 : 0.9)
          .addScaledVector(r.worldRight, (Math.random() - 0.5) * 1.8);
        fx.spawnSmoke(_tmpVec, _tmpVel, isDriftSmoke ? 1.15 : 0.65, ug.intensity > 0 ? ug.color : null);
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
      const ug = r.visual.getUnderglowData();
      const pkt = underglowPacket[i];
      pkt.pos.copy(r.worldPos);
      pkt.color.copy(ug.color);
      pkt.radius = r.isPlayer ? 2.35 : 2.05;
      pkt.intensity = ug.intensity * 0.86;

      // Tail reflection emitter behind each coupe (+Z rear bumper -> -worldForward)
      const tp = taillightPacket[i];
      tp.pos.copy(r.worldPos).addScaledVector(r.worldForward, -2.25);
      tp.dir.copy(r.worldForward);
      tp.intensity = r.braking ? 1.55 : 0.95;

      // Grounded chassis + 4-tire contact shadow packet
      const cp = carContactPacket[i];
      cp.pos.copy(r.worldPos);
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

  initAttractMode();

  return {
    player,
    racers,
    traffic,
    startRace,
    initAttractMode,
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
