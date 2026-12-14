// PACIFIC COAST VIADUCT · US 1 SUNSET DRIVE — 60Hz Coastal GT Racing & Drift Physics Engine
// Pure coastal racing & time-attack simulation:
// - Progressive speed-sensitive steering with natural self-centering
// - Real lateral slip-angle buildup & smooth counter-steer drift recovery
// - Weighted suspension pitch/roll dynamics & expansion-joint heave
// - Soft tangent guardrail deflection (zero hard wall pinning!)
// - 10-gate coastal time-attack lap timer, personal best storage & Drift Flow scoring

import * as THREE from 'three';

const FIXED_DT = 1 / 60;
const BEST_LAP_KEY = 'bevelez_us1_best_lap_v1';

const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
const _pMat = new THREE.Matrix4();
const _pPos = new THREE.Vector3();
const _pQuat = new THREE.Quaternion();
const _pScale = new THREE.Vector3();

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createCoastalDriveSimulation(track, coupe, arena, asphalt, callbacks = {}) {
  const onEvent = callbacks.onEvent || (() => {});

  let mode = 'tour'; // 'tour' | 'driving' | 'finished'
  let accum = 0;
  let simTime = 0;

  // Lap & Drift Flow Time-Attack State
  let lapTime = 0;
  let bestLap = null;
  try {
    const saved = parseFloat(localStorage.getItem(BEST_LAP_KEY));
    if (Number.isFinite(saved) && saved > 5 && saved < 600) bestLap = saved;
  } catch { /* noop */ }
  let activeGateIdx = 0;
  let gatesCleared = 0;
  let driftScore = 0;
  let flowMult = 1.0;
  let flowHoldTimer = 0;
  let topSpeedMph = 0;
  let lastWallTime = -10;
  let skidTimer = 0;
  let puffTimer = 0;

  // Subtle coastal drift smoke puff pool
  const puffs = Array.from({ length: arena.MAX_PUFFS }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.75, s0: 0.35, s1: 1.85
  }));
  let puffCursor = 0;

  function spawnDriftSmoke(x, z, vx, vz) {
    const p = puffs[puffCursor];
    puffCursor = (puffCursor + 1) % puffs.length;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.35;
    p.y = 0.24;
    p.z = z + (Math.random() - 0.5) * 0.35;
    p.vx = vx * 0.14 + (Math.random() - 0.5) * 1.4;
    p.vy = 0.95 + Math.random() * 0.85;
    p.vz = vz * 0.14 + (Math.random() - 0.5) * 1.4;
    p.life = 0;
    p.maxLife = 0.55 + Math.random() * 0.35;
    p.s0 = 0.32;
    p.s1 = 1.65 + Math.random() * 0.75;
  }

  // Vehicle Dynamic State (car faces +Z in local space; forward = (sin(yaw), cos(yaw)), right = (-cos(yaw), sin(yaw)))
  const car = {
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: 0,
    yawRate: 0,
    steerAngle: 0,       // -1 (left) .. +1 (right)
    visualSteer: 0,      // radians for front wheels
    speed: 0,            // signed forward m/s
    speedMph: 0,
    slipAngle: 0,        // radians
    driftIntensity: 0,   // 0..1
    braking: false,
    boosting: false,
    boostEnergy: 1.0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    heave: 0,
    gear: 1,
    trackHint: 0,
    prevS: 0
  };

  function placeCarOnStartGrid(initialSpeedMps = 30) {
    const startSample = track.sampleAtS(12);
    car.x = startSample.pos.x - startSample.right.x * 2.2;
    car.z = startSample.pos.z - startSample.right.z * 2.2;
    car.yaw = startSample.yaw;
    car.vx = Math.sin(car.yaw) * initialSpeedMps;
    car.vz = Math.cos(car.yaw) * initialSpeedMps;
    car.yawRate = 0;
    car.steerAngle = 0;
    car.visualSteer = 0;
    car.speed = initialSpeedMps;
    car.speedMph = initialSpeedMps * 2.23694;
    car.slipAngle = 0;
    car.driftIntensity = 0;
    car.braking = false;
    car.boosting = false;
    car.boostEnergy = 1.0;
    car.pitch = 0;
    car.pitchVel = 0;
    car.roll = 0;
    car.rollVel = 0;
    car.heave = 0;
    const proj = track.projectPoint(car.x, car.z, -1);
    car.trackHint = proj.index;
    car.prevS = proj.s;
    coupe.resetRibbons();
    asphalt.clearTireMarks();
  }

  placeCarOnStartGrid(29);

  function startDrive(resetGrid = false) {
    mode = 'driving';
    lapTime = 0;
    activeGateIdx = 0;
    gatesCleared = 0;
    driftScore = 0;
    flowMult = 1.0;
    flowHoldTimer = 0;
    topSpeedMph = 0;
    if (resetGrid) {
      placeCarOnStartGrid(24);
    } else {
      // Align next gate smoothly ahead of car's current position along the coastal loop!
      const proj = track.projectPoint(car.x, car.z, car.trackHint);
      car.prevS = proj.s;
      let bestGate = 0;
      let bestAhead = Infinity;
      for (let i = 0; i < track.gates.length; i++) {
        let delta = track.gates[i].s - proj.s;
        if (delta < 14) delta += track.totalLength;
        if (delta < bestAhead) {
          bestAhead = delta;
          bestGate = i;
        }
      }
      activeGateIdx = bestGate;
    }
    onEvent('drive_start', { gateName: track.gates[activeGateIdx].name });
  }

  function enterTourMode() {
    mode = 'tour';
  }

  function stepFixed(dt, rawInput) {
    simTime += dt;
    const proj = track.projectPoint(car.x, car.z, car.trackHint);
    car.trackHint = proj.index;

    let throttleIn = 0;
    let brakeIn = 0;
    let steerIn = 0; // -1 left, +1 right
    let driftBtn = false;
    let boostBtn = false;

    if (mode === 'driving') {
      throttleIn = rawInput.throttle ? 1 : 0;
      brakeIn = rawInput.brake ? 1 : 0;
      steerIn = (rawInput.right ? 1 : 0) - (rawInput.left ? 1 : 0);
      driftBtn = Boolean(rawInput.drift);
      boostBtn = Boolean(rawInput.boost);
    } else {
      // Silky Coastal Auto-Tour Showcase Cruise Pilot (follows US 1 sweeping bends at scenic 68-82 MPH!)
      const lookAhead = track.sampleAtS(proj.s + 26);
      const cruiseLat = Math.sin(proj.u * Math.PI * 4.0) * 2.4 - 1.2;
      const aimX = lookAhead.pos.x + lookAhead.right.x * cruiseLat;
      const aimZ = lookAhead.pos.z + lookAhead.right.z * cruiseLat;
      const desiredYaw = Math.atan2(aimX - car.x, aimZ - car.z);
      const yawErr = wrapAngle(desiredYaw - car.yaw);
      // Remember: positive steerIn = RIGHT = negative yaw!
      steerIn = THREE.MathUtils.clamp(-yawErr * 1.95, -0.82, 0.82);
      const targetSpd = Math.abs(proj.curvature) > 0.011 ? 28.5 : 34.5;
      throttleIn = car.speed < targetSpd ? 0.72 : 0.18;
      brakeIn = car.speed > targetSpd + 5 ? 0.35 : 0;
      driftBtn = Math.abs(yawErr) > 0.34 && car.speed > 26;
    }

    // Current local basis vectors: forward F, right R
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const rx = -fz;
    const rz = fx;

    let vFwd = car.vx * fx + car.vz * fz;
    let vLat = car.vx * rx + car.vz * rz;
    const prevVFwd = vFwd;
    const prevVLat = vLat;

    // 1. Overdrive Boost Charge & Discharge (refills naturally + faster during clean coastal drifts!)
    const canBoost = boostBtn && car.boostEnergy > 0.06 && throttleIn > 0.1;
    car.boosting = canBoost;
    if (canBoost) {
      car.boostEnergy = Math.max(0, car.boostEnergy - dt * 0.28);
    } else {
      const recharge = 0.085 + car.driftIntensity * 0.22;
      car.boostEnergy = Math.min(1, car.boostEnergy + dt * recharge);
    }

    // 2. Longitudinal GT Powertrain & Progressive Trail-Braking
    const maxSpeed = car.boosting ? 74.5 : 64.5; // ~166 MPH boost / ~144 MPH top GT cruise
    const speedRatio = THREE.MathUtils.clamp(Math.abs(vFwd) / 64.5, 0, 1.2);
    const engineAccel = (car.boosting ? 34.0 : 23.5) * (1.0 - 0.52 * Math.min(1, speedRatio * speedRatio));

    let longForce = 0;
    if (throttleIn > 0) {
      longForce += throttleIn * engineAccel;
    }
    if (brakeIn > 0) {
      if (vFwd > 1.2) {
        longForce -= brakeIn * 36.0;
      } else {
        // Gentle reverse when stopped
        longForce -= brakeIn * 14.0;
      }
    }
    // Natural aerodynamic drag + rolling resistance + subtle drift scrub
    const aeroDrag = 0.0046 * vFwd * Math.abs(vFwd) + 0.16 * vFwd;
    const driftScrub = Math.abs(vLat) * (driftBtn ? 0.18 : 0.26) * Math.sign(vFwd);
    vFwd += (longForce - aeroDrag - driftScrub) * dt;
    vFwd = THREE.MathUtils.clamp(vFwd, -14.0, maxSpeed);

    // 3. Progressive Speed-Sensitive Steering (silky low-speed turn-in, poised high-speed stability!)
    const steerRate = Math.abs(steerIn) > 0.02 ? (6.4 - speedRatio * 1.4) : (7.8 + speedRatio * 2.2);
    car.steerAngle += (steerIn - car.steerAngle) * (1 - Math.exp(-dt * steerRate));
    car.visualSteer = -car.steerAngle * THREE.MathUtils.lerp(0.46, 0.22, Math.min(1, speedRatio));

    // 4. Controlled Coastal Drift & Lateral Tire Slip Physics
    const speedAbs = Math.abs(vFwd);
    const steerScale = THREE.MathUtils.lerp(1.0, 0.56, Math.min(1, speedRatio));
    const speedTurnFade = THREE.MathUtils.smoothstep(speedAbs, 0.8, 7.5);
    const dirSign = vFwd >= -0.2 ? 1 : -1;

    // Target yaw rate driven by progressive steering + controlled drift oversteer kick when tapping Space/brake!
    const isDriftingCmd = driftBtn && speedAbs > 14.0;
    const baseTurnRate = -car.steerAngle * (isDriftingCmd ? 2.48 : 1.92) * steerScale * speedTurnFade * dirSign;

    // Natural self-stabilizing counter-steer yaw damping so coastal drifts feel silky & never spin out wildly
    const slipRad = Math.atan2(vLat, Math.max(7.5, speedAbs));
    const slipStabilize = -slipRad * (isDriftingCmd ? 0.85 : 2.15) * speedTurnFade;
    const targetYawRate = baseTurnRate + slipStabilize;
    const yawResponsiveness = isDriftingCmd ? 6.8 : 9.6;
    car.yawRate += (targetYawRate - car.yawRate) * (1 - Math.exp(-dt * yawResponsiveness));
    car.yaw = wrapAngle(car.yaw + car.yawRate * dt);

    // Pacejka-inspired lateral tire grip (smooth rear breakaway during coastal powerslides + crisp recovery!)
    const lateralGrip = isDriftingCmd ? 2.65 : (brakeIn > 0.2 && Math.abs(car.steerAngle) > 0.45 ? 4.4 : 7.6);
    const centrifugalKick = -car.yawRate * vFwd * (isDriftingCmd ? 0.46 : 0.14);
    const tireRestore = -Math.tanh(vLat / 10.5) * 10.5 * lateralGrip;
    vLat += (tireRestore + centrifugalKick) * dt;
    vLat = THREE.MathUtils.clamp(vLat, -24.0, 24.0);

    // Reconstruct world velocity from updated yaw frame
    const nfx = Math.sin(car.yaw);
    const nfz = Math.cos(car.yaw);
    const nrx = -nfz;
    const nrz = nfx;
    car.vx = nfx * vFwd + nrx * vLat;
    car.vz = nfz * vFwd + nrz * vLat;
    car.x += car.vx * dt;
    car.z += car.vz * dt;

    // 5. Soft Tangent Guardrail Deflection (ZERO hard wall pinning!)
    const postProj = track.projectPoint(car.x, car.z, car.trackHint);
    car.trackHint = postProj.index;
    const maxLat = track.roadHalfWidth - 1.25;
    const absLat = Math.abs(postProj.lateral);
    if (absLat > maxLat - 0.85) {
      const signLat = Math.sign(postProj.lateral);
      const pen = absLat - (maxLat - 0.85);
      // Gentle progressive inward cushion force
      car.vx -= postProj.rightX * signLat * pen * 14.0 * dt;
      car.vz -= postProj.rightZ * signLat * pen * 14.0 * dt;
    }
    if (absLat > maxLat) {
      const signLat = Math.sign(postProj.lateral);
      car.x = postProj.centerX + postProj.rightX * signLat * maxLat;
      car.z = postProj.centerZ + postProj.rightZ * signLat * maxLat;

      const vTan = car.vx * postProj.tangentX + car.vz * postProj.tangentZ;
      const vOut = (car.vx * postProj.rightX + car.vz * postProj.rightZ) * signLat;
      if (vOut > 0) {
        // Deflect cleanly along coastal highway tangent preserving momentum!
        const deflectedIn = -Math.max(2.2, Math.min(6.5, vOut * 0.42)) * signLat;
        const keptTan = vTan * 0.90;
        car.vx = postProj.tangentX * keptTan + postProj.rightX * deflectedIn;
        car.vz = postProj.tangentZ * keptTan + postProj.rightZ * deflectedIn;

        const yawDiff = wrapAngle(postProj.yaw - car.yaw);
        car.yaw = wrapAngle(car.yaw + yawDiff * 0.35);
        car.yawRate *= 0.35;

        if (vOut > 3.2 && simTime - lastWallTime > 0.38 && mode === 'driving') {
          lastWallTime = simTime;
          onEvent('guardrail_brush', { intensity: Math.min(1, vOut / 14) });
        }
      }
    }

    // 6. Telemetry, Weighted Suspension Pitch/Roll & Drift Flow Combo
    const finalFwd = car.vx * nfx + car.vz * nfz;
    const finalLat = car.vx * nrx + car.vz * nrz;
    car.speed = finalFwd;
    car.speedMph = Math.abs(finalFwd) * 2.23694;
    car.braking = brakeIn > 0.15 && finalFwd > 2.0;
    car.slipAngle = Math.atan2(finalLat, Math.max(6.5, Math.abs(finalFwd)));
    const rawDrift = THREE.MathUtils.clamp((Math.abs(car.slipAngle) - 0.12) / 0.36, 0, 1) * THREE.MathUtils.smoothstep(car.speedMph, 28, 52);
    car.driftIntensity += (rawDrift - car.driftIntensity) * (1 - Math.exp(-dt * 8.5));

    // Realistic 6-speed GT gear calculation
    const mph = car.speedMph;
    car.gear = mph < 26 ? 1 : mph < 50 ? 2 : mph < 76 ? 3 : mph < 104 ? 4 : mph < 132 ? 5 : 6;

    // Second-order damped spring suspension pitch (acceleration squat / brake dive) & cornering roll
    const longAccel = THREE.MathUtils.clamp((finalFwd - prevVFwd) / dt, -35, 35);
    const latAccel = THREE.MathUtils.clamp((finalLat - prevVLat) / dt - car.yawRate * finalFwd, -28, 28);
    const targetPitch = THREE.MathUtils.clamp(-longAccel * 0.0022 - (car.boosting ? 0.022 : 0), -0.055, 0.062);
    const targetRoll = THREE.MathUtils.clamp(-latAccel * 0.0042 - car.steerAngle * speedRatio * 0.025, -0.088, 0.088);
    car.pitchVel += ((targetPitch - car.pitch) * 42.0 - car.pitchVel * 9.4) * dt;
    car.pitch += car.pitchVel * dt;
    car.rollVel += ((targetRoll - car.roll) * 38.0 - car.rollVel * 8.8) * dt;
    car.roll += car.rollVel * dt;

    // Subtle concrete viaduct expansion-joint bump ripple every 18m
    const jointPhase = Math.abs((postProj.s % 18.0) - 9.0);
    const jointPulse = jointPhase < 0.45 ? Math.cos((jointPhase / 0.45) * Math.PI * 0.5) * 0.012 : 0;
    car.heave = jointPulse * Math.min(1, speedRatio * 1.4) + Math.sin(simTime * 14.0) * 0.0025 * speedRatio;

    // Drift tire marks & coastal smoke wisps
    if (car.driftIntensity > 0.22) {
      skidTimer += dt;
      if (skidTimer >= 0.032) {
        skidTimer = 0;
        const moveYaw = Math.atan2(car.vx, car.vz);
        for (const side of [-0.90, 0.90]) {
          const wx = car.x + nrx * side - nfx * 1.24;
          const wz = car.z + nrz * side - nfz * 1.24;
          asphalt.stampTireMark(wx, wz, moveYaw, Math.max(1.2, Math.hypot(car.vx, car.vz) * 0.048));
        }
      }
      puffTimer += dt;
      if (puffTimer >= 0.055) {
        puffTimer = 0;
        const side = Math.random() < 0.5 ? -0.92 : 0.92;
        spawnDriftSmoke(car.x + nrx * side - nfx * 1.32, car.z + nrz * side - nfz * 1.32, car.vx, car.vz);
      }
    }

    // 7. Time-Attack Checkpoint Gates & Drift Flow Scoring (Driving Mode)
    if (mode === 'driving') {
      lapTime += dt;
      if (car.speedMph > topSpeedMph) topSpeedMph = car.speedMph;

      if (car.driftIntensity > 0.16) {
        flowHoldTimer = 2.6;
        flowMult = Math.min(4.0, flowMult + dt * 0.35);
        driftScore += (120 + car.speedMph * 2.2) * car.driftIntensity * flowMult * dt;
      } else if (flowHoldTimer > 0) {
        flowHoldTimer -= dt;
      } else {
        flowMult = Math.max(1.0, flowMult - dt * 0.65);
      }

      // Detect forward crossing of active checkpoint gate along arc-length s
      const targetGate = track.gates[activeGateIdx];
      const prevS = car.prevS;
      const currS = postProj.s;
      const L = track.totalLength;
      const ds = ((currS - prevS + L * 1.5) % L) - L * 0.5;
      const gDeltaPrev = ((targetGate.s - prevS + L * 1.5) % L) - L * 0.5;
      const gDeltaCurr = ((targetGate.s - currS + L * 1.5) % L) - L * 0.5;

      if (ds > 0 && gDeltaPrev >= 0 && gDeltaCurr <= 0 && Math.abs(gDeltaPrev - gDeltaCurr) < 35) {
        gatesCleared++;
        const gateBonus = Math.round(500 * flowMult);
        driftScore += gateBonus;
        flowHoldTimer = Math.max(flowHoldTimer, 2.4);

        if (gatesCleared >= track.gates.length) {
          const isBest = bestLap === null || lapTime < bestLap;
          if (isBest) {
            bestLap = lapTime;
            try { localStorage.setItem(BEST_LAP_KEY, bestLap.toFixed(3)); } catch { /* noop */ }
          }
          mode = 'finished';
          onEvent('lap_complete', {
            lapTime,
            bestLap,
            isBest,
            driftScore: Math.round(driftScore),
            topSpeedMph: Math.round(topSpeedMph)
          });
        } else {
          activeGateIdx = (activeGateIdx + 1) % track.gates.length;
          onEvent('gate_clear', {
            gateNum: gatesCleared,
            totalGates: track.gates.length,
            nextGateName: track.gates[activeGateIdx].name,
            bonus: gateBonus
          });
        }
      }
    }
    car.prevS = postProj.s;

    // Update subtle drift smoke puff pool
    let puffDirty = false;
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        arena.puffMesh.setMatrixAt(i, _zeroMat);
        puffDirty = true;
        continue;
      }
      const u = p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const sc = THREE.MathUtils.lerp(p.s0, p.s1, u) * (1.0 - u * 0.45);
      _pPos.set(p.x, p.y, p.z);
      _pQuat.identity();
      _pScale.set(sc, sc * 0.65, sc);
      _pMat.compose(_pPos, _pQuat, _pScale);
      arena.puffMesh.setMatrixAt(i, _pMat);
      puffDirty = true;
    }
    if (puffDirty) arena.puffMesh.instanceMatrix.needsUpdate = true;
  }

  function step(dt, rawInput) {
    accum = Math.min(0.1, accum + dt);
    while (accum >= FIXED_DT) {
      stepFixed(FIXED_DT, rawInput);
      accum -= FIXED_DT;
    }

    coupe.updateVisuals(dt, {
      x: car.x,
      z: car.z,
      yaw: car.yaw,
      speed: car.speed,
      steerAngle: car.visualSteer,
      pitch: car.pitch,
      roll: car.roll,
      heave: car.heave,
      braking: car.braking,
      boosting: car.boosting,
      driftIntensity: car.driftIntensity
    });
    asphalt.updateCarLight(car.x, car.z, car.yaw, car.braking);

    return getState();
  }

  function getState() {
    return {
      mode,
      x: car.x,
      z: car.z,
      vx: car.vx,
      vz: car.vz,
      yaw: car.yaw,
      yawRate: car.yawRate,
      speed: car.speed,
      speedMph: car.speedMph,
      slipAngle: car.slipAngle,
      driftIntensity: car.driftIntensity,
      braking: car.braking,
      boosting: car.boosting,
      boostEnergy: car.boostEnergy,
      gear: car.gear,
      lapTime,
      bestLap,
      activeGateIdx,
      gatesCleared,
      totalGates: track.gates.length,
      nextGateName: track.gates[activeGateIdx]?.name || 'US 1 FINISH LINE',
      driftScore: Math.round(driftScore),
      flowMult,
      topSpeedMph: Math.round(topSpeedMph)
    };
  }

  return {
    step,
    startDrive,
    enterTourMode,
    resetToGrid: () => placeCarOnStartGrid(24),
    getState
  };
}
