// BLACK ASPHALT: WRECKAGE — Deterministic Fixed-60Hz 3D Arcade Drift, Hydroplaning,
// Suspension, Rigid-Body Destruction, Ballistics, Rival AI & 3-Wave Combat Simulation.

import * as THREE from 'three';
import { getPuddleFactor, ARENA_HALF, ARENA_CHAMFER } from './asphalt.js';
import { createArmoredVehicleMesh, VEHICLE_SPECS } from './vehicles.js';

const FIXED_DT = 1 / 60;
const WALL_LIMIT = ARENA_HALF - 1.65;
const CHAMFER_LIMIT = ARENA_CHAMFER - 2.3;

const _tmpMat = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();
const _tmpVec = new THREE.Vector3();
const _unitZ = new THREE.Vector3(0, 0, 1);
const _tmpCol = new THREE.Color();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Creates the full deterministic 60Hz vehicular combat & destruction simulation.
 */
export function createCombatSimulation(scene, arena, asphalt, callbacks = {}) {
  const onEvent = callbacks.onEvent || (() => {});
  const giRuntime = callbacks.giRuntime || null;

  // --- Wave Definitions (Escalating Downpour & Rivals -> Wave 3 Juggernaut Boss) ---
  const WAVES = [
    {
      num: 1,
      title: 'WAVE 01 // WET GRID',
      targetWetness: 0.48,
      spawns: [
        { type: 'scout', x: 34, z: -38, yaw: -2.4 },
        { type: 'scout', x: -38, z: -32, yaw: 2.3 },
        { type: 'bruiser', x: 0, z: -56, yaw: 0.0 }
      ]
    },
    {
      num: 2,
      title: 'WAVE 02 // HYDROPLANE SURGE',
      targetWetness: 0.72,
      spawns: [
        { type: 'scout', x: -46, z: -36, yaw: 2.2 },
        { type: 'scout', x: 46, z: 36, yaw: -0.9 },
        { type: 'bruiser', x: -42, z: 42, yaw: 0.7 },
        { type: 'bruiser', x: 42, z: -42, yaw: -2.3 }
      ]
    },
    {
      num: 3,
      title: 'WAVE 03 // JUGGERNAUT SQUALL',
      targetWetness: 0.92,
      spawns: [
        { type: 'juggernaut', x: 0, z: -58, yaw: 0.0 },
        { type: 'scout', x: -42, z: -44, yaw: 2.4 },
        { type: 'scout', x: 42, z: -44, yaw: -2.4 }
      ]
    }
  ];

  // --- Simulation State ---
  let mode = 'attract'; // 'attract' | 'playing' | 'victory' | 'wrecked'
  let simTime = 0;
  let playElapsed = 0;
  let accum = 0;
  let wetness = 0.48;
  let targetWetness = 0.48;
  let hitStopTimer = 0;

  let waveIndex = 0;
  let waveTransitionTimer = 0;
  let score = 0;
  let carnageMult = 1.0;
  let carnageTimer = 0;
  let maxCarnage = 1.0;
  let kills = 0;
  let pillarsShattered = 0;
  let totalRivalsInWave = 0;

  // Dynamic point-light flare timers
  let flareA = { x: 0, y: 2, z: 0, intensity: 0, r: 1, g: 0.45, b: 0.1 };
  let flareB = { x: 0, y: 2, z: 0, intensity: 0, r: 1, g: 0.2, b: 0.1 };

  // --- Destructible Pillars & Jersey Barriers ---
  const pillars = arena.layout.pillars.map((p, idx) => ({
    idx,
    x: p.x,
    z: p.z,
    radius: p.radius,
    height: p.height,
    intact: true,
    hp: 95
  }));

  const barriers = arena.layout.barriers.map((b, idx) => ({
    idx,
    x: b.x,
    z: b.z,
    yaw: b.yaw,
    radius: 1.95,
    intact: true,
    hp: 30
  }));

  function syncDestructibleMeshes() {
    for (let i = 0; i < pillars.length; i++) {
      arena.setPillarState(i, pillars[i].intact);
    }
    arena.flushPillarMatrices();

    for (let i = 0; i < barriers.length; i++) {
      const b = barriers[i];
      if (b.intact) {
        _tmpPos.set(b.x, 0, b.z);
        _tmpEuler.set(0, b.yaw, 0);
        _tmpQuat.setFromEuler(_tmpEuler);
        _tmpScale.set(1, 1, 1);
        _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
        arena.barrierMesh.setMatrixAt(i, _tmpMat);
      } else {
        arena.barrierMesh.setMatrixAt(i, _zeroMat);
      }
    }
    arena.barrierMesh.instanceMatrix.needsUpdate = true;
  }

  function restoreAllDestructibles() {
    for (const p of pillars) {
      p.intact = true;
      p.hp = 95;
    }
    for (const b of barriers) {
      b.intact = true;
      b.hp = 30;
    }
    syncDestructibleMeshes();
  }

  function reinforceOuterPillars() {
    let changed = false;
    for (let i = 4; i < pillars.length; i++) {
      if (!pillars[i].intact) {
        pillars[i].intact = true;
        pillars[i].hp = 95;
        changed = true;
      }
    }
    if (changed) syncDestructibleMeshes();
  }

  // --- Pre-Allocated FIFO Debris, Spark, Puff, Flak Tracer & Overcharge Core Pools ---
  const { pools } = arena;

  const slabs = Array.from({ length: pools.MAX_SLABS }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, avx: 0, avy: 0, avz: 0, scale: 1, life: 0, maxLife: 6
  }));
  let slabCursor = 0;

  const shards = Array.from({ length: pools.MAX_SHARDS }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, avx: 0, avy: 0, avz: 0, scale: 1, life: 0, maxLife: 4.5,
    r: 0.3, g: 0.32, b: 0.36
  }));
  let shardCursor = 0;

  const sparks = Array.from({ length: pools.MAX_SPARKS }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    life: 0, maxLife: 0.5, len: 1.0, r: 6.0, g: 2.5, b: 0.45
  }));
  let sparkCursor = 0;

  const puffs = Array.from({ length: pools.MAX_PUFFS }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    life: 0, maxLife: 0.8, size0: 0.6, size1: 3.0, r: 0.4, g: 0.45, b: 0.55
  }));
  let puffCursor = 0;

  const tracers = Array.from({ length: pools.MAX_TRACERS }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    yaw: 0, life: 0, ownerPlayer: true
  }));
  let tracerCursor = 0;

  const cores = Array.from({ length: pools.MAX_CORES }, () => ({
    active: false, x: 0, y: 0.85, z: 0, vx: 0, vz: 0, life: 0, bobPhase: 0
  }));
  let coreCursor = 0;

  function spawnSlab(x, y, z, vx, vy, vz, scale = 1.0) {
    const s = slabs[slabCursor];
    slabCursor = (slabCursor + 1) % slabs.length;
    s.active = true;
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.rx = Math.random() * 6.28; s.ry = Math.random() * 6.28; s.rz = Math.random() * 6.28;
    s.avx = (Math.random() - 0.5) * 11;
    s.avy = (Math.random() - 0.5) * 11;
    s.avz = (Math.random() - 0.5) * 11;
    s.scale = scale;
    s.life = 0;
    s.maxLife = 5.5 + Math.random() * 2.5;
  }

  function spawnShard(x, y, z, vx, vy, vz, colorHex = 0x353c45, scale = 1.0) {
    if (mode === 'attract') return;
    const s = shards[shardCursor];
    shardCursor = (shardCursor + 1) % shards.length;
    s.active = true;
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.rx = Math.random() * 6.28; s.ry = Math.random() * 6.28; s.rz = Math.random() * 6.28;
    s.avx = (Math.random() - 0.5) * 16;
    s.avy = (Math.random() - 0.5) * 16;
    s.avz = (Math.random() - 0.5) * 16;
    s.scale = scale;
    s.life = 0;
    s.maxLife = 3.6 + Math.random() * 1.8;
    _tmpCol.setHex(colorHex);
    s.r = _tmpCol.r; s.g = _tmpCol.g; s.b = _tmpCol.b;
  }

  function spawnSparkBurst(x, y, z, count = 16, speed = 18, dirX = 0, dirZ = 0, hot = true) {
    for (let i = 0; i < count; i++) {
      const sp = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % sparks.length;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      sp.active = true;
      sp.x = x + (Math.random() - 0.5) * 0.5;
      sp.y = Math.max(0.15, y + (Math.random() - 0.3) * 0.6);
      sp.z = z + (Math.random() - 0.5) * 0.5;
      sp.vx = Math.cos(ang) * spd + dirX * 0.42;
      sp.vy = 2.8 + Math.random() * (speed * 0.62);
      sp.vz = Math.sin(ang) * spd + dirZ * 0.42;
      sp.life = 0;
      sp.maxLife = 0.22 + Math.random() * 0.30;
      sp.len = 0.55 + Math.random() * 1.15;
      if (hot) {
        const w = Math.random();
        sp.r = 2.6 + w * 1.2;
        sp.g = 1.05 + w * 0.95;
        sp.b = 0.22 + w * 0.42;
      } else {
        sp.r = 1.5; sp.g = 1.9; sp.b = 2.6;
      }
    }
  }

  function spawnPuff(x, y, z, vx, vy, vz, size0, size1, r, g, b, maxLife = 0.75) {
    const pf = puffs[puffCursor];
    puffCursor = (puffCursor + 1) % puffs.length;
    pf.active = true;
    pf.x = x; pf.y = y; pf.z = z;
    pf.vx = vx; pf.vy = vy; pf.vz = vz;
    pf.size0 = size0; pf.size1 = size1;
    pf.r = r; pf.g = g; pf.b = b;
    pf.life = 0;
    pf.maxLife = maxLife;
  }

  function spawnOverchargeCore(x, z) {
    const c = cores[coreCursor];
    coreCursor = (coreCursor + 1) % cores.length;
    const ang = Math.random() * Math.PI * 2;
    c.active = true;
    c.x = x;
    c.y = 0.92;
    c.z = z;
    c.vx = Math.cos(ang) * 7.5;
    c.vz = Math.sin(ang) * 7.5;
    c.life = 0;
    c.bobPhase = Math.random() * 6.28;
  }

  function triggerFlare(x, y, z, intensity, r, g, b) {
    if (intensity >= flareA.intensity) {
      flareA.x = x; flareA.y = y; flareA.z = z;
      flareA.intensity = intensity;
      flareA.r = r; flareA.g = g; flareA.b = b;
    } else {
      flareB.x = x; flareB.y = y; flareB.z = z;
      flareB.intensity = intensity;
      flareB.r = r; flareB.g = g; flareB.b = b;
    }
  }

  function clearAllPools() {
    for (const arr of [slabs, shards, sparks, puffs, tracers, cores]) {
      for (const item of arr) item.active = false;
    }
    const meshPairs = [
      [arena.pools.slabMesh, slabs.length],
      [arena.pools.shardMesh, shards.length],
      [arena.pools.sparkMesh, sparks.length],
      [arena.pools.puffMesh, puffs.length],
      [arena.pools.tracerMesh, tracers.length],
      [arena.pools.coreMesh, cores.length]
    ];
    for (const [m, count] of meshPairs) {
      for (let i = 0; i < count; i++) m.setMatrixAt(i, _zeroMat);
      m.instanceMatrix.needsUpdate = true;
    }
  }

  // --- Vehicle Factory & Roster ---
  let activePlayerModelKey = 'porsche';

  function createVehicleEntity(type, x, z, yaw, isPlayer = false, opts = {}) {
    const spec = VEHICLE_SPECS[type];
    const meshRig = createArmoredVehicleMesh(type, giRuntime, opts);
    scene.add(meshRig.root);
    if (meshRig.tailRibbonGroup) scene.add(meshRig.tailRibbonGroup);
    meshRig.root.position.set(x, 0, z);
    meshRig.root.rotation.y = yaw;

    return {
      type,
      spec,
      isPlayer,
      meshRig,
      active: true,
      wrecked: false,
      wreckTimer: 0,
      x, z,
      vx: 0, vz: 0,
      yaw,
      yawRate: 0,
      steerAngle: 0,
      wheelSpin: 0,
      // Suspension state
      pitch: 0, pitchVel: 0,
      roll: 0, rollVel: 0,
      heave: 0, heaveVel: 0,
      // Combat & drift state
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      nitro: 1.0,
      nitroActive: false,
      handbrake: false,
      braking: false,
      puddle: 0,
      slipSpeed: 0,
      speed: 0,
      speedMph: 0,
      // Player gun state
      fireCooldown: 0,
      nextBarrel: 0,
      barrelRecoilL: 0,
      barrelRecoilR: 0,
      muzzleFlashL: 0,
      muzzleFlashR: 0,
      // Combat attribution
      slammedByPlayerTimer: 0,
      lastSkidDist: 0,
      sprayTimer: 0,
      // AI steering state
      aiStrafeDir: Math.random() < 0.5 ? 1 : -1,
      aiTimer: 0.6 + Math.random() * 1.4,
      aiRushTimer: 0,
      aiStuckTimer: 0
    };
  }

  const player = createVehicleEntity('player', 0, 28, Math.PI, true, { modelKey: activePlayerModelKey });
  // Start player ALREADY rolling at 70 mph (~31.3 m/s) for instant frame-0 live action!
  player.vx = Math.sin(player.yaw) * 31.3;
  player.vz = Math.cos(player.yaw) * 31.3;

  function setPlayerModelKey(modelKey) {
    activePlayerModelKey = modelKey || 'porsche';
    // Clear any stray impact sparks immediately so hero fleet swaps stay spotless!
    for (let i = 0; i < sparks.length; i++) {
      if (sparks[i].active) {
        sparks[i].active = false;
        arena.pools.sparkMesh.setMatrixAt(i, _zeroMat);
      }
    }
    arena.pools.sparkMesh.instanceMatrix.needsUpdate = true;

    const prevRig = player.meshRig;
    const nextRig = createArmoredVehicleMesh('player', giRuntime, { modelKey: activePlayerModelKey });
    nextRig.root.position.set(player.x, 0, player.z);
    nextRig.root.rotation.y = player.yaw;
    scene.add(nextRig.root);
    if (nextRig.tailRibbonGroup) scene.add(nextRig.tailRibbonGroup);
    player.meshRig = nextRig;
    if (prevRig) {
      scene.remove(prevRig.root);
      if (prevRig.tailRibbonGroup) scene.remove(prevRig.tailRibbonGroup);
      prevRig.dispose();
    }
    syncVehicleMesh(player, false);
    return nextRig.livery;
  }

  const rivals = [];

  function clearRivals() {
    for (const r of rivals) {
      scene.remove(r.meshRig.root);
      if (r.meshRig.tailRibbonGroup) scene.remove(r.meshRig.tailRibbonGroup);
      r.meshRig.dispose();
    }
    rivals.length = 0;
  }

  function spawnWave(idx) {
    clearRivals();
    const wave = WAVES[clamp(idx, 0, WAVES.length - 1)];
    waveIndex = idx;
    targetWetness = wave.targetWetness;
    totalRivalsInWave = wave.spawns.length;

    for (const sp of wave.spawns) {
      // Ensure spawn is clear of player
      let sx = sp.x;
      let sz = sp.z;
      const distP = Math.hypot(sx - player.x, sz - player.z);
      if (distP < 24) {
        sx = -sx || 42;
        sz = -sz || -42;
      }
      const r = createVehicleEntity(sp.type, sx, sz, sp.yaw, false);
      r.attractSlot = rivals.length;
      // Enter rolling cleanly into the combat deck!
      const initSpd = sp.type === 'juggernaut' ? 22 : 25;
      r.vx = Math.sin(sp.yaw) * initSpd;
      r.vz = Math.cos(sp.yaw) * initSpd;
      rivals.push(r);
    }

    if (idx > 0) {
      reinforceOuterPillars();
      arena.pulseLightning(1.0);
    }
    onEvent('wave', { wave: wave.num, title: wave.title, isBoss: idx === 2, isPlaying: mode === 'playing' });
  }

  // --- Carnage Score & Multiplier ---
  function addScore(basePoints, label = null, multBoost = 0) {
    if (mode !== 'playing') return;
    if (multBoost > 0) {
      carnageMult = Math.min(8.0, carnageMult + multBoost);
      maxCarnage = Math.max(maxCarnage, carnageMult);
    }
    carnageTimer = 6.5;
    const pts = Math.round(basePoints * carnageMult);
    score += pts;
    if (label) {
      onEvent('callout', { label, points: pts, mult: carnageMult });
    }
  }

  // --- Destruction Handlers ---
  function shatterPillar(p, impactVx, impactVz, byPlayer, victimRival = null) {
    if (!p.intact) return;
    p.intact = false;
    p.hp = 0;
    if (mode === 'playing') pillarsShattered++;
    syncDestructibleMeshes();

    const impSpd = Math.hypot(impactVx, impactVz);
    const dirX = impSpd > 0.1 ? impactVx / impSpd : 0;
    const dirZ = impSpd > 0.1 ? impactVz / impSpd : 1;

    // 12 Tumbling beveled concrete slabs exploding cleanly across the deck!
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 6 + Math.random() * 16;
      const h = 0.8 + (i / 12) * 8.5;
      spawnSlab(
        p.x + Math.cos(ang) * 0.9,
        h,
        p.z + Math.sin(ang) * 0.9,
        Math.cos(ang) * spd + dirX * Math.min(20, impSpd * 0.55),
        4.5 + Math.random() * 11.0,
        Math.sin(ang) * spd + dirZ * Math.min(20, impSpd * 0.55),
        0.72 + Math.random() * 0.85
      );
    }

    spawnSparkBurst(p.x, 1.8, p.z, 34, 24, impactVx * 0.5, impactVz * 0.5, true);
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.28;
      spawnPuff(
        p.x + Math.cos(a) * 1.4,
        1.2 + Math.random() * 3.0,
        p.z + Math.sin(a) * 1.4,
        Math.cos(a) * 5 + dirX * 4,
        2.5 + Math.random() * 4.5,
        Math.sin(a) * 5 + dirZ * 4,
        1.5, 5.2,
        0.48, 0.46, 0.44, 0.95
      );
    }

    asphalt.addRipple(p.x, p.z, 2.0);
    asphalt.addSkidMark(p.x, p.z, Math.random() * Math.PI, 3.6, 3.6, true);
    triggerFlare(p.x, 2.8, p.z, 19, 1.0, 0.52, 0.16);
    onEvent('pillar_shatter', { x: p.x, z: p.z, intensity: 1.0 });

    if (victimRival && !victimRival.wrecked) {
      const isHydroBait = victimRival.puddle > 0.42 && victimRival.slammedByPlayerTimer <= 0;
      damageVehicle(victimRival, 68, byPlayer || isHydroBait, isHydroBait ? 'HYDROPLANE BAIT' : 'PILLAR CRUSH');
      if (mode === 'playing') {
        hitStopTimer = Math.max(hitStopTimer, 0.12); // Iconic 120ms cinematic hit-stop!
        addScore(isHydroBait ? 350 : 500, isHydroBait ? 'HYDROPLANE BAIT!' : 'PILLAR CRUSH!', 0.9);
      }
    } else if (byPlayer && mode === 'playing') {
      hitStopTimer = Math.max(hitStopTimer, 0.085);
      addScore(180, 'PILLAR SHATTER', 0.35);
    }
  }

  function shatterBarrier(b, impactVx, impactVz, byPlayer) {
    if (!b.intact) return;
    b.intact = false;
    b.hp = 0;
    syncDestructibleMeshes();

    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 12;
      spawnSlab(
        b.x + (Math.random() - 0.5) * 2.2,
        0.65 + Math.random() * 0.7,
        b.z + (Math.random() - 0.5) * 2.2,
        Math.cos(ang) * spd + impactVx * 0.48,
        3.5 + Math.random() * 7.5,
        Math.sin(ang) * spd + impactVz * 0.48,
        0.55 + Math.random() * 0.42
      );
    }
    spawnSparkBurst(b.x, 0.9, b.z, 14, 15, impactVx * 0.4, impactVz * 0.4, true);
    asphalt.addRipple(b.x, b.z, 1.1);
    onEvent('barrier_shatter', { x: b.x, z: b.z });
    if (byPlayer && mode === 'playing') {
      addScore(65, null, 0.12);
    }
  }

  function damageVehicle(v, amount, fromPlayer = false, reason = '') {
    if (v.wrecked) return;
    if (v.isPlayer && mode !== 'playing') return; // Invulnerable in attract mode

    v.hp = Math.max(0, v.hp - amount);
    if (v.isPlayer && amount > 3) {
      onEvent('player_hit', { amount, hp: v.hp, maxHp: v.maxHp });
    }

    // Shear off beveled armor shards on heavy hits
    if (amount >= 14) {
      const shardCount = Math.min(5, Math.floor(amount / 12));
      for (let i = 0; i < shardCount; i++) {
        const a = Math.random() * 6.28;
        spawnShard(
          v.x + Math.cos(a) * 1.1,
          0.9 + Math.random() * 0.7,
          v.z + Math.sin(a) * 1.1,
          v.vx * 0.5 + Math.cos(a) * (7 + Math.random() * 10),
          4.5 + Math.random() * 7.5,
          v.vz * 0.5 + Math.sin(a) * (7 + Math.random() * 10),
          v.meshRig.livery ? v.meshRig.livery.paintHex : v.spec.bodyColor,
          0.85 + Math.random() * 0.55
        );
      }
    }

    if (v.hp <= 0) {
      wreckVehicle(v, fromPlayer, reason);
    }
  }

  function wreckVehicle(v, fromPlayer = false, reason = '') {
    if (v.wrecked) return;
    v.wrecked = true;
    v.wreckTimer = 0;
    v.hp = 0;
    v.nitroActive = false;

    // Dramatic upward tumble impulse + fireball explosion + armor debris shower!
    v.heaveVel += 7.5;
    v.rollVel += (Math.random() < 0.5 ? -1 : 1) * 5.2;
    v.pitchVel -= 4.2;

    for (let i = 0; i < 10; i++) {
      const a = Math.random() * 6.28;
      spawnShard(
        v.x + Math.cos(a) * 1.2,
        1.1 + Math.random() * 0.9,
        v.z + Math.sin(a) * 1.2,
        v.vx * 0.4 + Math.cos(a) * (9 + Math.random() * 15),
        6.5 + Math.random() * 11,
        v.vz * 0.4 + Math.sin(a) * (9 + Math.random() * 15),
        i % 2 === 0 ? (v.meshRig.livery ? v.meshRig.livery.paintHex : v.spec.bodyColor) : 0x262b32,
        0.95 + Math.random() * 0.75
      );
    }
    spawnSparkBurst(v.x, 1.4, v.z, 46, 26, v.vx * 0.3, v.vz * 0.3, true);
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * 6.28;
      const isFire = i < 6;
      spawnPuff(
        v.x + Math.cos(a) * 1.1,
        1.0 + Math.random() * 1.3,
        v.z + Math.sin(a) * 1.1,
        Math.cos(a) * 4.5,
        3.0 + Math.random() * 5.2,
        Math.sin(a) * 4.5,
        1.2, isFire ? 4.2 : 5.8,
        isFire ? 2.2 : 0.14, isFire ? 0.78 : 0.14, isFire ? 0.16 : 0.16,
        isFire ? 0.60 : 1.25
      );
    }
    asphalt.addRipple(v.x, v.z, 2.2);
    asphalt.addSkidMark(v.x, v.z, v.yaw, v.spec.width * 1.5, v.spec.length * 1.2, true);
    triggerFlare(v.x, 2.6, v.z, 24, 1.0, 0.42, 0.10);

    if (v.isPlayer) {
      mode = 'wrecked';
      hitStopTimer = 0.14;
      onEvent('wrecked', getSummary());
      return;
    }

    // Rival wrecked! Drop glowing Overcharge Scrap Cores!
    const coreCount = v.type === 'juggernaut' ? 3 : (v.type === 'bruiser' ? 2 : 1);
    for (let i = 0; i < coreCount; i++) {
      spawnOverchargeCore(v.x, v.z);
    }

    onEvent('rival_wrecked', { type: v.type, name: v.spec.name, x: v.x, z: v.z });

    if (mode === 'playing') {
      kills++;
      hitStopTimer = Math.max(hitStopTimer, 0.12);
      const basePts = v.type === 'juggernaut' ? 2500 : (v.type === 'bruiser' ? 750 : 450);
      const tag = v.type === 'juggernaut'
        ? 'JUGGERNAUT DESTROYED!'
        : (reason ? `${reason} WRECK!` : `${v.spec.name} WRECKED`);
      addScore(basePts, tag, v.type === 'juggernaut' ? 2.0 : 0.85);
    }
  }

  // --- Flak Autocannon Ballistics ---
  function firePlayerFlak() {
    const barrelIdx = player.nextBarrel;
    player.nextBarrel = 1 - player.nextBarrel;
    const side = barrelIdx === 0 ? 1 : -1;

    if (barrelIdx === 0) {
      player.barrelRecoilL = 1.0;
      player.muzzleFlashL = 1.0;
    } else {
      player.barrelRecoilR = 1.0;
      player.muzzleFlashR = 1.0;
    }

    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    const lx = Math.cos(player.yaw);
    const lz = -Math.sin(player.yaw);

    // Subtle smart forward convergence toward closest alive rival within narrow +-11 deg cone
    let aimYaw = player.yaw + (Math.random() - 0.5) * 0.022;
    let bestScore = 999;
    for (const r of rivals) {
      if (!r.active || r.wrecked) continue;
      const dx = r.x - player.x;
      const dz = r.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4 || dist > 64) continue;
      // Predictive lead for fast-moving targets
      const tHit = dist / 118.0;
      const lxPos = r.x + r.vx * tHit * 0.65 - player.x;
      const lzPos = r.z + r.vz * tHit * 0.65 - player.z;
      const targetAng = Math.atan2(lxPos, lzPos);
      const diff = Math.abs(wrapAngle(targetAng - player.yaw));
      if (diff < 0.21 && dist < bestScore) {
        bestScore = dist;
        aimYaw = targetAng + (Math.random() - 0.5) * 0.014;
      }
    }

    const tr = tracers[tracerCursor];
    tracerCursor = (tracerCursor + 1) % tracers.length;
    tr.active = true;
    tr.x = player.x + fx * 2.25 + lx * side * 0.66;
    tr.y = 1.18;
    tr.z = player.z + fz * 2.25 + lz * side * 0.66;
    tr.yaw = aimYaw;
    tr.vx = Math.sin(aimYaw) * 118.0 + player.vx * 0.35;
    tr.vz = Math.cos(aimYaw) * 118.0 + player.vz * 0.35;
    tr.vy = 0;
    tr.life = 0;
    tr.ownerPlayer = true;

    player.pitchVel -= 0.25; // Crisp subtle hood gun recoil
    onEvent('flak_fire', { barrel: barrelIdx });
  }

  // --- Vehicle Physics Integration (Exact Shared getPuddleFactor Hydroplaning!) ---
  function stepVehiclePhysics(v, ctrl, dt) {
    if (!v.active) return;

    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const lx = Math.cos(v.yaw);
    const lz = -Math.sin(v.yaw);

    let vFwd = v.vx * fx + v.vz * fz;
    let vLat = v.vx * lx + v.vz * lz;
    const speed = Math.hypot(v.vx, v.vz);

    // Sample EXACT same puddle field as GLSL flooded asphalt shader!
    v.puddle = getPuddleFactor(v.x, v.z, wetness);
    v.speed = speed;
    v.speedMph = speed * 2.23694;
    v.slipSpeed = Math.abs(vLat);

    if (v.wrecked) {
      // Burning hulk slides/drags to a halt while venting flames & smoke
      v.wreckTimer += dt;
      v.vx *= Math.exp(-2.1 * dt);
      v.vz *= Math.exp(-2.1 * dt);
      v.yawRate *= Math.exp(-2.8 * dt);
      v.x += v.vx * dt;
      v.z += v.vz * dt;
      v.yaw = wrapAngle(v.yaw + v.yawRate * dt);
      v.braking = false;
      v.nitroActive = false;

      // Continuous wreck fire & smoke plumes
      if (v.wreckTimer < 4.8 && Math.random() < dt * 16) {
        const isFire = Math.random() < 0.55;
        spawnPuff(
          v.x + (Math.random() - 0.5) * 1.4,
          0.95 + Math.random() * 0.5,
          v.z + (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.5,
          2.2 + Math.random() * 2.8,
          (Math.random() - 0.5) * 1.5,
          0.7, isFire ? 2.4 : 4.2,
          isFire ? 3.4 : 0.10, isFire ? 1.15 : 0.11, isFire ? 0.18 : 0.13,
          isFire ? 0.45 : 1.1
        );
      }
      stepSuspension(v, 0, 0, dt);
      return;
    }

    if (v.slammedByPlayerTimer > 0) v.slammedByPlayerTimer = Math.max(0, v.slammedByPlayerTimer - dt);

    // Nitro energy management
    const wantNitro = !!ctrl.nitro && v.nitro > (v.nitroActive ? 0.02 : 0.14) && ctrl.throttle > 0.1;
    v.nitroActive = wantNitro;
    if (wantNitro) {
      v.nitro = Math.max(0, v.nitro - dt * 0.34);
    } else {
      // Drifting over wet asphalt recharges Nitro rapidly!
      const driftCharge = v.slipSpeed > 4.5 && speed > 12 ? 0.22 : 0.0;
      v.nitro = Math.min(1.0, v.nitro + dt * (0.11 + driftCharge));
    }

    v.handbrake = !!ctrl.handbrake;
    v.braking = ctrl.throttle < -0.15 || v.handbrake;

    // Smooth steering wheel visual & physical angle
    const targetSteer = clamp(ctrl.steer, -1, 1) * (v.type === 'juggernaut' ? 0.46 : 0.56);
    v.steerAngle += (targetSteer - v.steerAngle) * Math.min(1, dt * 11.5);

    // Engine thrust, Nitro Ram surge & reverse/braking
    const topSpd = v.nitroActive ? v.spec.nitroSpeed : v.spec.topSpeed;
    const accelForce = v.spec.accel * (v.nitroActive ? 1.92 : 1.0);
    let longAccel = 0;

    if (ctrl.throttle > 0.05) {
      const speedFactor = clamp(1.0 - (vFwd / topSpd) * 0.72, 0.16, 1.0);
      longAccel = ctrl.throttle * accelForce * speedFactor;
      vFwd += longAccel * dt;
    } else if (ctrl.throttle < -0.05) {
      if (vFwd > 1.5) {
        longAccel = -42.0;
        vFwd = Math.max(0, vFwd + longAccel * dt);
      } else {
        longAccel = ctrl.throttle * 18.0;
        vFwd = Math.max(-16.0, vFwd + longAccel * dt);
      }
    } else {
      vFwd *= Math.exp(-0.95 * dt);
    }

    // Handbrake longitudinal scrub + aerodynamic drag
    if (v.handbrake && Math.abs(vFwd) > 2.0) {
      vFwd *= Math.exp(-1.15 * dt);
    }
    vFwd *= Math.exp(-0.22 * dt);

    // --- Steering & Yaw Dynamics ---
    const speedSteerRatio = clamp(speed / 9.5, 0.0, 1.0);
    const dirSign = vFwd >= -1.0 ? 1 : -1;
    const baseTurnRate = v.type === 'juggernaut' ? 1.85 : (v.type === 'scout' ? 2.72 : 2.55);
    let desiredYawRate = ctrl.steer * baseTurnRate * speedSteerRatio * dirSign;
    if (v.handbrake) {
      desiredYawRate *= 1.44;
    }
    // Slight hydroplane yaw kick when hard-turning at high speed through a black-mirror puddle
    if (v.puddle > 0.4 && Math.abs(ctrl.steer) > 0.45 && speed > 18) {
      desiredYawRate *= (1.0 + 0.16 * v.puddle);
    }

    const yawResp = v.handbrake ? 7.8 : (11.2 * (1.0 - 0.35 * v.puddle));
    v.yawRate += (desiredYawRate - v.yawRate) * Math.min(1, dt * yawResp);
    v.yaw = wrapAngle(v.yaw + v.yawRate * dt);

    // --- CORE MECHANIC: Lateral Tire Friction Coupled 1:1 to Puddle Shader (-45% grip!) ---
    let lateralGrip = v.type === 'juggernaut' ? 6.2 : 8.5;
    // Exact 45% lateral friction drop inside black-mirror puddles!
    lateralGrip *= (1.0 - 0.45 * v.puddle);
    if (v.handbrake) {
      lateralGrip *= 0.34;
    }
    // Re-project existing world velocity onto new yaw frame, then apply lateral tire friction
    const nfx = Math.sin(v.yaw);
    const nfz = Math.cos(v.yaw);
    const nlx = Math.cos(v.yaw);
    const nlz = -Math.sin(v.yaw);

    // Preserve momentum across yaw turn so drifting carries natural outward inertia!
    const preVx = fx * vFwd + lx * vLat;
    const preVz = fz * vFwd + lz * vLat;
    let newFwd = preVx * nfx + preVz * nfz;
    let newLat = preVx * nlx + preVz * nlz;

    newLat *= Math.exp(-lateralGrip * dt);
    // Keep speed bounded cleanly
    const maxCap = v.nitroActive ? v.spec.nitroSpeed * 1.06 : v.spec.topSpeed * 1.15;
    const totalSpd = Math.hypot(newFwd, newLat);
    if (totalSpd > maxCap) {
      const k = maxCap / totalSpd;
      newFwd *= k;
      newLat *= k;
    }

    v.vx = nfx * newFwd + nlx * newLat;
    v.vz = nfz * newFwd + nlz * newLat;
    v.x += v.vx * dt;
    v.z += v.vz * dt;
    v.wheelSpin += newFwd * dt * 2.25;

    // --- Visible Suspension Pitch / Roll / Heave ---
    const latG = clamp(newLat * 0.045 + v.yawRate * (newFwd * 0.009), -0.24, 0.24);
    const targetPitch = clamp(-longAccel * 0.0028 - (v.nitroActive ? 0.055 : 0) + (v.braking ? 0.065 : 0), -0.14, 0.14);
    const targetRoll = clamp(latG, -0.20, 0.20);
    stepSuspension(v, targetPitch, targetRoll, dt);

    // --- Hydroplane Tire Spray, Puddle Wake Ripples & Wet Skid Trails ---
    v.sprayTimer -= dt;
    const driftingHard = Math.abs(newLat) > 3.2 && speed > 10;
    const hydroplaning = v.puddle > 0.36 && speed > 11;

    if (hydroplaning && v.sprayTimer <= 0) {
      v.sprayTimer = 0.048;
      // Inject concentric wake ripples directly into the flooded asphalt shader!
      asphalt.addRipple(v.x - nfx * 1.4, v.z - nfz * 1.4, 0.45 + Math.min(0.85, speed * 0.025));
      // Twin rear-tire hydroplane mist plumes catching headlights & sodium lamps!
      for (const s of [-1, 1]) {
        const wx = v.x - nfx * 1.5 + nlx * s * (v.spec.width * 0.45);
        const wz = v.z - nfz * 1.5 + nlz * s * (v.spec.width * 0.45);
        spawnPuff(
          wx, 0.35, wz,
          -v.vx * 0.15 + nlx * s * 2.2 + (Math.random() - 0.5) * 1.5,
          1.4 + Math.random() * 2.2,
          -v.vz * 0.15 + nlz * s * 2.2 + (Math.random() - 0.5) * 1.5,
          0.42, 1.55,
          0.34, 0.42, 0.54, 0.36
        );
      }
    }

    // Wet rubber tire skid marks during hard drifts (and drift Carnage boost for player!)
    v.lastSkidDist += speed * dt;
    if ((driftingHard || v.handbrake) && v.lastSkidDist > 1.35) {
      v.lastSkidDist = 0;
      const halfTrack = v.spec.width * 0.42;
      asphalt.addSkidMark(v.x - nfx * 1.4 + nlx * halfTrack, v.z - nfz * 1.4 + nlz * halfTrack, v.yaw, 0.36, 1.5, false);
      asphalt.addSkidMark(v.x - nfx * 1.4 - nlx * halfTrack, v.z - nfz * 1.4 - nlz * halfTrack, v.yaw, 0.36, 1.5, false);
      if (v.isPlayer && mode === 'playing' && v.slipSpeed > 5.5 && speed > 16) {
        score += Math.round(4 * carnageMult);
        carnageTimer = Math.max(carnageTimer, 4.5);
        carnageMult = Math.min(8.0, carnageMult + 0.025);
        maxCarnage = Math.max(maxCarnage, carnageMult);
      }
    }

    // Player hood gun cooldown & recoil decay
    if (v.isPlayer) {
      v.fireCooldown = Math.max(0, v.fireCooldown - dt);
      v.barrelRecoilL = Math.max(0, v.barrelRecoilL - dt * 8.5);
      v.barrelRecoilR = Math.max(0, v.barrelRecoilR - dt * 8.5);
      v.muzzleFlashL = Math.max(0, v.muzzleFlashL - dt * 22.0);
      v.muzzleFlashR = Math.max(0, v.muzzleFlashR - dt * 22.0);
      if (ctrl.fire && v.fireCooldown <= 0) {
        v.fireCooldown = 0.086;
        firePlayerFlak();
      }
    }

    // Nitro exhaust spark embers (active combat only — keeps showcase lenses 100% crisp!)
    if (mode !== 'attract' && v.nitroActive && Math.random() < dt * 26) {
      spawnSparkBurst(v.x - nfx * 2.5, 0.55, v.z - nfz * 2.5, 1, 9, -nfx * 12, -nfz * 12, true);
    }
  }

  function stepSuspension(v, targetPitch, targetRoll, dt) {
    // Crisp damped second-order springs
    v.pitchVel += ((targetPitch - v.pitch) * 62.0 - v.pitchVel * 9.5) * dt;
    v.pitch = clamp(v.pitch + v.pitchVel * dt, -0.35, 0.35);

    v.rollVel += ((targetRoll - v.roll) * 58.0 - v.rollVel * 9.0) * dt;
    v.roll = clamp(v.roll + v.rollVel * dt, -0.45, 0.45);

    // Subtle road rumble + vertical impact bounce
    const roadJitter = v.wrecked ? 0 : Math.sin(simTime * 28.0 + v.x * 0.9) * Math.min(0.014, v.speed * 0.0005);
    v.heaveVel += ((roadJitter - v.heave) * 85.0 - v.heaveVel * 10.5) * dt;
    v.heave = clamp(v.heave + v.heaveVel * dt, -0.18, 0.85);
  }

  // --- Arena Perimeter Chamfered Blast Wall Collisions ---
  function resolveWallCollision(v) {
    const rad = v.spec.radius;
    let hitNx = 0, hitNz = 0, pen = 0;

    if (v.x > WALL_LIMIT - rad) { pen = v.x - (WALL_LIMIT - rad); hitNx = -1; }
    else if (v.x < -(WALL_LIMIT - rad)) { pen = -(WALL_LIMIT - rad) - v.x; hitNx = 1; }
    if (pen > 0) applyWallBounce(v, hitNx, 0, pen);

    pen = 0; hitNz = 0;
    if (v.z > WALL_LIMIT - rad) { pen = v.z - (WALL_LIMIT - rad); hitNz = -1; }
    else if (v.z < -(WALL_LIMIT - rad)) { pen = -(WALL_LIMIT - rad) - v.z; hitNz = 1; }
    if (pen > 0) applyWallBounce(v, 0, hitNz, pen);

    // 45-degree octagonal chamfer blast walls: |x| + |z| <= CHAMFER_LIMIT - rad * SQRT2
    const diagLim = CHAMFER_LIMIT - rad * Math.SQRT2;
    const sum = Math.abs(v.x) + Math.abs(v.z);
    if (sum > diagLim) {
      const sx = v.x >= 0 ? -Math.SQRT1_2 : Math.SQRT1_2;
      const sz = v.z >= 0 ? -Math.SQRT1_2 : Math.SQRT1_2;
      const dPen = (sum - diagLim) * Math.SQRT1_2;
      applyWallBounce(v, sx, sz, dPen);
    }
  }

  function applyWallBounce(v, nx, nz, pen) {
    v.x += nx * pen;
    v.z += nz * pen;
    const vn = v.vx * nx + v.vz * nz;
    if (vn < 0) {
      const impact = -vn;
      v.vx -= (1.38 * vn) * nx;
      v.vz -= (1.38 * vn) * nz;
      // Preserve tangential wall-grind slide speed!
      v.vx *= 0.94;
      v.vz *= 0.94;
      if (impact > 5.5) {
        const cx = v.x - nx * v.spec.radius;
        const cz = v.z - nz * v.spec.radius;
        spawnSparkBurst(cx, 0.9, cz, Math.min(20, Math.floor(impact * 0.9)), 14 + impact * 0.4, v.vx * 0.4, v.vz * 0.4, true);
        v.heaveVel += Math.min(2.2, impact * 0.08);
        if (impact > 14 && !v.wrecked) {
          damageVehicle(v, (impact - 12) * 0.65, false);
        }
        onEvent('crash', { intensity: clamp(impact / 28, 0.2, 1.0), isPlayer: v.isPlayer });
      }
    }
  }

  // --- Vehicle vs Destructible Pillars & Jersey Barriers ---
  function resolveDestructibleCollisions(v) {
    const vRad = v.spec.radius;

    // 1. Support Pillars
    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      if (!p.intact) continue;
      const dx = v.x - p.x;
      const dz = v.z - p.z;
      const minD = vRad + p.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;
        const closing = -(v.vx * nx + v.vz * nz);

        const canShatter =
          mode !== 'attract' && (
            v.type === 'juggernaut' ||
            (v.nitroActive && closing > 12.0) ||
            closing > 19.5 ||
            (v.slammedByPlayerTimer > 0 && closing > 7.5) ||
            p.hp <= 22
          );

        if (canShatter) {
          const victim = v.isPlayer ? null : v;
          shatterPillar(p, v.vx, v.vz, v.isPlayer || v.slammedByPlayerTimer > 0, victim);
          // Slight momentum punch-through slowdown (feels meaty without dead-stopping!)
          v.vx *= v.isPlayer && v.nitroActive ? 0.78 : 0.58;
          v.vz *= v.isPlayer && v.nitroActive ? 0.78 : 0.58;
          v.heaveVel += 2.6;
          if (v.isPlayer && !v.nitroActive) {
            damageVehicle(v, 8, false);
          }
        } else {
          // Solid concrete pillar deflection + spark scrape + pillar chip damage
          v.x = p.x + nx * minD;
          v.z = p.z + nz * minD;
          if (closing > 0) {
            v.vx += nx * closing * 1.48;
            v.vz += nz * closing * 1.48;
            p.hp -= closing * 2.2;
            spawnSparkBurst(p.x + nx * p.radius, 1.1, p.z + nz * p.radius, 14, 15, v.vx * 0.3, v.vz * 0.3, true);
            v.heaveVel += 1.8;
            if (closing > 8.5) {
              // Baiting a hydroplaning rival into a pillar hurts them heavily even before shatter!
              const hydroBonus = !v.isPlayer && v.puddle > 0.4 ? 1.85 : 1.0;
              damageVehicle(v, closing * 1.15 * hydroBonus, !v.isPlayer && (v.puddle > 0.4 || v.slammedByPlayerTimer > 0), 'PILLAR SLAM');
            }
            onEvent('crash', { intensity: clamp(closing / 22, 0.25, 0.9), isPlayer: v.isPlayer });
          }
        }
      }
    }

    // 2. Concrete Jersey Barriers
    for (let i = 0; i < barriers.length; i++) {
      const b = barriers[i];
      if (!b.intact) continue;
      const dx = v.x - b.x;
      const dz = v.z - b.z;
      const minD = vRad + 1.55;
      if (dx * dx + dz * dz < minD * minD) {
        const spd = Math.hypot(v.vx, v.vz);
        if (mode !== 'attract' && (spd > 9.5 || v.nitroActive || v.type === 'juggernaut')) {
          shatterBarrier(b, v.vx, v.vz, v.isPlayer);
          v.vx *= 0.88;
          v.vz *= 0.88;
          v.heaveVel += 1.4;
        } else {
          const d = Math.max(0.01, Math.hypot(dx, dz));
          const nx = dx / d;
          const nz = dz / d;
          v.x = b.x + nx * minD;
          v.z = b.z + nz * minD;
          const vn = v.vx * nx + v.vz * nz;
          if (vn < 0) {
            v.vx -= 1.4 * vn * nx;
            v.vz -= 1.4 * vn * nz;
          }
        }
      }
    }
  }

  // --- Vehicle vs Vehicle Exact 2D SAT OBB Separation + High-Impact Ramming & T-Bone Detection ---
  function resolveVehiclePair(a, b) {
    if (!a.active || !b.active) return;
    const dx = b.x - a.x;
    const dz = b.z - a.z;

    // Full vehicle half-extents (+0.12m clearance padding so meshes NEVER interpenetrate at any yaw angle!)
    const ahw = a.spec.width * 0.50 + 0.10;
    const ahl = a.spec.length * 0.51 + 0.12;
    const bhw = b.spec.width * 0.50 + 0.10;
    const bhl = b.spec.length * 0.51 + 0.12;

    // Fast broadphase circle reject
    const maxReach = Math.hypot(ahw, ahl) + Math.hypot(bhw, bhl);
    const d2 = dx * dx + dz * dz;
    if (d2 >= maxReach * maxReach) return;

    const afx = Math.sin(a.yaw), afz = Math.cos(a.yaw);
    const alx = Math.cos(a.yaw), alz = -Math.sin(a.yaw);
    const bfx = Math.sin(b.yaw), bfz = Math.cos(b.yaw);
    const blx = Math.cos(b.yaw), blz = -Math.sin(b.yaw);

    // 4-axis Separating Axis Theorem (SAT) test for exact oriented bounding boxes
    const axes = [
      [alx, alz],
      [afx, afz],
      [blx, blz],
      [bfx, bfz]
    ];

    let minOverlap = Infinity;
    let bestNx = 1;
    let bestNz = 0;

    for (let k = 0; k < 4; k++) {
      const ax = axes[k][0];
      const az = axes[k][1];
      const projA = ahw * Math.abs(alx * ax + alz * az) + ahl * Math.abs(afx * ax + afz * az);
      const projB = bhw * Math.abs(blx * ax + blz * az) + bhl * Math.abs(bfx * ax + bfz * az);
      const centerDist = dx * ax + dz * az;
      const pen = (projA + projB) - Math.abs(centerDist);
      if (pen <= 0) return; // Cleanly separated!
      if (pen < minOverlap) {
        minOverlap = pen;
        const sign = centerDist >= 0 ? 1 : -1;
        bestNx = ax * sign;
        bestNz = az * sign;
      }
    }

    const nx = bestNx;
    const nz = bestNz;
    const overlap = minOverlap + 0.04;

    const invA = 1 / a.spec.mass;
    const invB = 1 / b.spec.mass;
    const invSum = invA + invB;

    a.x -= nx * overlap * (invA / invSum);
    a.z -= nz * overlap * (invA / invSum);
    b.x += nx * overlap * (invB / invSum);
    b.z += nz * overlap * (invB / invSum);

    const rvx = b.vx - a.vx;
    const rvz = b.vz - a.vz;
    const velAlongN = rvx * nx + rvz * nz;
    if (velAlongN > 0) return;

    const closing = -velAlongN;
    const restitution = 0.56;
    const j = -(1 + restitution) * velAlongN / invSum;

    // Extra kinetic Nitro Ram battering-ram impulse!
    const boostA = a.nitroActive ? 1.72 : 1.0;
    const boostB = b.nitroActive ? 1.72 : 1.0;

    a.vx -= j * invA * nx * boostB;
    a.vz -= j * invA * nz * boostB;
    b.vx += j * invB * nx * boostA;
    b.vz += j * invB * nz * boostA;

    if (closing > 4.2) {
      const cx = (a.x + b.x) * 0.5;
      const cz = (a.z + b.z) * 0.5;
      const sparkCnt = Math.min(36, Math.floor(closing * 1.45));
      if (mode !== 'attract') {
        spawnSparkBurst(cx, 1.05, cz, sparkCnt, 14 + closing * 0.55, (a.vx + b.vx) * 0.2, (a.vz + b.vz) * 0.2, true);
      }
      asphalt.addRipple(cx, cz, 1.15);
      triggerFlare(cx, 1.8, cz, Math.min(18, closing * 0.75), 1.0, 0.55, 0.16);

      a.heaveVel += Math.min(2.0, closing * 0.08);
      b.heaveVel += Math.min(2.0, closing * 0.08);
      a.yawRate += (Math.random() - 0.5) * closing * 0.10;
      b.yawRate += (Math.random() - 0.5) * closing * 0.10;

      // Determine frontal ram vs flank T-bone alignment
      const aNoseHit = afx * nx + afz * nz;     // ~+1 if A rams with front plow
      const bNoseHit = -(bfx * nx + bfz * nz);  // ~+1 if B rams with front plow

      const aIsAttacker = aNoseHit > 0.42 && (a.nitroActive || a.speed >= b.speed * 0.85);
      const bIsAttacker = bNoseHit > 0.42 && (b.nitroActive || b.speed >= a.speed * 0.85);

      // Compute damage to B from A
      if (aIsAttacker && closing > 7.0) {
        const tBone = Math.abs(bfx * nx + bfz * nz) < 0.55; // Hit B's broadside!
        let dmgB = closing * (a.nitroActive ? 2.85 : 1.35) * (a.spec.mass / Math.max(0.9, b.spec.mass * 0.68));
        if (tBone) dmgB *= 1.38;
        if (a.isPlayer && !b.isPlayer) {
          b.slammedByPlayerTimer = 2.4; // Attribute imminent pillar crash to player!
          const label = a.nitroActive ? (tBone ? 'NITRO T-BONE!' : 'NITRO RAM!') : (tBone ? 'T-BONE SLAM' : null);
          if (a.nitroActive && closing > 13 && mode === 'playing') {
            hitStopTimer = Math.max(hitStopTimer, 0.105);
            addScore(tBone ? 400 : 250, label, 0.6);
          } else if (tBone && closing > 11 && mode === 'playing') {
            addScore(180, label, 0.35);
          }
        }
        damageVehicle(b, dmgB, a.isPlayer, a.nitroActive ? 'NITRO RAM' : 'T-BONE');
      }

      // Compute damage to A from B
      if (bIsAttacker && closing > 7.0) {
        let dmgA = closing * (b.nitroActive ? 2.2 : 1.05) * (b.spec.mass / Math.max(1.0, a.spec.mass));
        if (a.isPlayer && a.nitroActive && aNoseHit > 0.45) dmgA *= 0.38; // Plow protects player during Nitro Ram!
        if (a.isPlayer) dmgA = Math.min(26, dmgA); // Fair arcade cap so boss never 1-shots full hull
        damageVehicle(a, dmgA, b.isPlayer, 'RAM');
      }

      onEvent('crash', { intensity: clamp(closing / 24, 0.3, 1.0), isPlayer: a.isPlayer || b.isPlayer });
    }
  }

  // --- Attract-Mode Stunt Autopilot (Clean High-Speed Power-Drift Showcase — Zero Smashed Debris!) ---
  function computeAttractControls() {
    // Sweeping showcase drift ring inside the open central viaduct plaza (r = 16.5m, completely clear of all pillars at 34m & barriers at 38m!)
    const orbitAng = simTime * 0.62 + 0.55;
    const rad = 16.5 + Math.sin(simTime * 0.85) * 1.8;
    const tx = Math.sin(orbitAng) * rad;
    const tz = Math.cos(orbitAng) * rad;
    let dx = tx - player.x;
    let dz = tz - player.z;

    for (const p of pillars) {
      if (!p.intact) continue;
      const px = player.x - p.x;
      const pz = player.z - p.z;
      const pd = Math.hypot(px, pz);
      if (pd < 11.5 && pd > 0.1) {
        const push = (11.5 - pd) * 4.2;
        dx += (px / pd) * push;
        dz += (pz / pd) * push;
      }
    }

    const desiredYaw = Math.atan2(dx, dz);
    const diff = wrapAngle(desiredYaw - player.yaw);
    const steer = clamp(diff * 1.95, -1, 1);
    const driftCue = Math.abs(diff) > 0.42 && player.speed > 24;
    const nitroCue = Math.abs(diff) < 0.22 && player.speed < 31.0;

    return { throttle: 1.0, steer, handbrake: driftCue, nitro: nitroCue, fire: false };
  }

  // --- Rival AI Controller (Flanking Scouts, Ramming Bruisers, Bull-Rushing Juggernaut) ---
  function computeRivalControls(r, dt) {
    r.aiTimer -= dt;
    if (r.aiTimer <= 0) {
      r.aiTimer = 1.6 + Math.random() * 2.0;
      r.aiStrafeDir *= -1;
    }

    // Stuck recovery against walls/pillars
    if (r.speed < 3.5) {
      r.aiStuckTimer += dt;
    } else {
      r.aiStuckTimer = Math.max(0, r.aiStuckTimer - dt * 2);
    }
    if (r.aiStuckTimer > 1.2) {
      return { throttle: -0.9, steer: r.aiStrafeDir, handbrake: false, nitro: false, fire: false };
    }

    const leadSec = r.type === 'scout' ? 0.55 : (r.type === 'juggernaut' ? 0.35 : 0.45);
    let tx = player.x + player.vx * leadSec;
    let tz = player.z + player.vz * leadSec;

    const distToPlayer = Math.hypot(player.x - r.x, player.z - r.z);
    if (mode === 'attract') {
      // Showcase choreography: rivals cruise cinematically in the outer viaduct boulevard (r = 47m),
      // strictly clear of the central r = 16.5m hero showcase plaza so rivals never crash into or overlap the hero car!
      const slot = r.attractSlot || 0;
      const phase = slot * ((Math.PI * 2) / Math.max(3, rivals.length)) + 0.65;
      const curAng = Math.atan2(r.x, r.z);
      const targetAng = curAng - 0.42; // Smooth continuous clockwise tangent on outer boulevard
      const desiredAng = -simTime * 0.34 + phase;
      const blendAng = Math.abs(wrapAngle(desiredAng - curAng)) < 1.1 ? desiredAng : targetAng;
      tx = Math.sin(blendAng) * 48.0;
      tz = Math.cos(blendAng) * 48.0;

      // Hard radial plaza exclusion: keep showcase rivals strictly outside r >= 33m and >= 24m from hero car
      const rCenter = Math.hypot(r.x, r.z);
      if (rCenter < 34.0 && rCenter > 0.1) {
        const outPush = (34.0 - rCenter) * 4.5;
        tx += (r.x / rCenter) * outPush;
        tz += (r.z / rCenter) * outPush;
      }
      if (distToPlayer < 26.0 && distToPlayer > 0.1) {
        const push = (26.0 - distToPlayer) * 4.8;
        tx += ((r.x - player.x) / distToPlayer) * push;
        tz += ((r.z - player.z) / distToPlayer) * push;
      }
    } else if (r.type === 'scout' && distToPlayer < 22) {
      // Scouts orbit & flank aggressively, easily lured across wet puddles!
      const perpX = -(player.z - r.z) / Math.max(1, distToPlayer);
      const perpZ =  (player.x - r.x) / Math.max(1, distToPlayer);
      tx += perpX * r.aiStrafeDir * 11.0;
      tz += perpZ * r.aiStrafeDir * 11.0;
    }

    let dx = tx - r.x;
    let dz = tz - r.z;

    // Gentle pillar avoidance ONLY when NOT already hydroplaning hard (so hydroplane-baiting works!)
    if (r.type !== 'juggernaut' && r.puddle < 0.52) {
      for (const p of pillars) {
        if (!p.intact) continue;
        const px = r.x - p.x;
        const pz = r.z - p.z;
        const pd = Math.hypot(px, pz);
        if (pd < 8.5 && pd > 0.1) {
          const push = (8.5 - pd) * 2.2;
          dx += (px / pd) * push;
          dz += (pz / pd) * push;
        }
      }
    }

    const desiredYaw = Math.atan2(dx, dz);
    const diff = wrapAngle(desiredYaw - r.yaw);
    const steer = clamp(diff * 2.1, -1, 1);
    const handbrake = Math.abs(diff) > 1.05 && r.speed > 17;

    let nitro = false;
    if (r.type === 'juggernaut') {
      r.aiRushTimer -= dt;
      if (Math.abs(diff) < 0.34 && distToPlayer > 14 && distToPlayer < 52 && r.aiRushTimer <= 0) {
        r.aiRushTimer = 5.5;
      }
      nitro = r.aiRushTimer > 3.6 && Math.abs(diff) < 0.45;
    } else if (r.type === 'bruiser') {
      nitro = Math.abs(diff) < 0.25 && distToPlayer > 12 && distToPlayer < 32 && r.nitro > 0.45;
    }

    return { throttle: 1.0, steer, handbrake, nitro, fire: false };
  }

  // --- Debris, Sparks, Puffs, Flak Tracers & Overcharge Core Stepping ---
  function stepPools(dt, cameraQuat) {
    // 1. Tumbling 3D Rigid-Body Concrete Slabs
    let slabsDirty = false;
    for (let i = 0; i < slabs.length; i++) {
      const s = slabs[i];
      if (!s.active) continue;
      slabsDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        arena.pools.slabMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      s.vy -= 22.0 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.rx += s.avx * dt;
      s.ry += s.avy * dt;
      s.rz += s.avz * dt;
      const floorY = 0.24 * s.scale;
      if (s.y < floorY) {
        s.y = floorY;
        if (s.vy < -3.2) {
          asphalt.addRipple(s.x, s.z, 0.55);
        }
        s.vy = -s.vy * 0.34;
        s.vx *= 0.72;
        s.vz *= 0.72;
        s.avx *= 0.65;
        s.avy *= 0.65;
        s.avz *= 0.65;
      }
      const fade = s.life > s.maxLife - 0.9 ? (s.maxLife - s.life) / 0.9 : 1.0;
      _tmpPos.set(s.x, s.y, s.z);
      _tmpEuler.set(s.rx, s.ry, s.rz);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.setScalar(s.scale * fade);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      arena.pools.slabMesh.setMatrixAt(i, _tmpMat);
    }
    if (slabsDirty) arena.pools.slabMesh.instanceMatrix.needsUpdate = true;

    // 2. Sheared Beveled Armor Shards
    let shardsDirty = false;
    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      if (!s.active) continue;
      shardsDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        arena.pools.shardMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      s.vy -= 20.0 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.rx += s.avx * dt;
      s.ry += s.avy * dt;
      s.rz += s.avz * dt;
      if (s.y < 0.12) {
        s.y = 0.12;
        s.vy = -s.vy * 0.42;
        s.vx *= 0.78;
        s.vz *= 0.78;
        s.avx *= 0.7;
        s.avy *= 0.7;
        s.avz *= 0.7;
      }
      const fade = s.life > s.maxLife - 0.7 ? (s.maxLife - s.life) / 0.7 : 1.0;
      _tmpPos.set(s.x, s.y, s.z);
      _tmpEuler.set(s.rx, s.ry, s.rz);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.setScalar(s.scale * fade);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      arena.pools.shardMesh.setMatrixAt(i, _tmpMat);
      _tmpCol.setRGB(s.r, s.g, s.b);
      arena.pools.shardMesh.setColorAt(i, _tmpCol);
    }
    if (shardsDirty) {
      arena.pools.shardMesh.instanceMatrix.needsUpdate = true;
      if (arena.pools.shardMesh.instanceColor) arena.pools.shardMesh.instanceColor.needsUpdate = true;
    }

    // 3. Velocity-Stretched HDR Orange-White Sparks
    let sparksDirty = false;
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      if (!sp.active) continue;
      sparksDirty = true;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        arena.pools.sparkMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      sp.vy -= 19.5 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      if (sp.y < 0.08) {
        sp.y = 0.08;
        sp.vy = -sp.vy * 0.52;
        sp.vx *= 0.84;
        sp.vz *= 0.84;
      }
      const t = 1.0 - sp.life / sp.maxLife;
      const spd = Math.hypot(sp.vx, sp.vy, sp.vz);
      _tmpPos.set(sp.x, sp.y, sp.z);
      if (spd > 0.01) {
        _tmpVec.set(sp.vx / spd, sp.vy / spd, sp.vz / spd);
        _tmpQuat.setFromUnitVectors(_unitZ, _tmpVec);
      } else {
        _tmpQuat.identity();
      }
      _tmpScale.set(0.65 + t * 0.55, 0.65 + t * 0.55, Math.max(0.28, spd * 0.075 * sp.len * t));
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      arena.pools.sparkMesh.setMatrixAt(i, _tmpMat);
      _tmpCol.setRGB(sp.r * t, sp.g * t * t, sp.b * t * t);
      arena.pools.sparkMesh.setColorAt(i, _tmpCol);
    }
    if (sparksDirty) {
      arena.pools.sparkMesh.instanceMatrix.needsUpdate = true;
      if (arena.pools.sparkMesh.instanceColor) arena.pools.sparkMesh.instanceColor.needsUpdate = true;
    }

    // 4. Soft Volumetric Fire, Smoke & Hydroplane Spray Billboards
    let puffsDirty = false;
    for (let i = 0; i < puffs.length; i++) {
      const pf = puffs[i];
      if (!pf.active) continue;
      puffsDirty = true;
      pf.life += dt;
      if (pf.life >= pf.maxLife) {
        pf.active = false;
        arena.pools.puffMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      pf.z += pf.vz * dt;
      pf.vx *= Math.exp(-1.9 * dt);
      pf.vz *= Math.exp(-1.9 * dt);
      const u = pf.life / pf.maxLife;
      const sz = pf.size0 + (pf.size1 - pf.size0) * Math.sqrt(u);
      const fade = (1.0 - u) * Math.min(1.0, u * 7.0);
      _tmpPos.set(pf.x, Math.max(0.25, pf.y), pf.z);
      _tmpQuat.copy(cameraQuat);
      _tmpScale.set(sz, sz, 1.0);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      arena.pools.puffMesh.setMatrixAt(i, _tmpMat);
      _tmpCol.setRGB(pf.r * fade, pf.g * fade, pf.b * fade);
      arena.pools.puffMesh.setColorAt(i, _tmpCol);
    }
    if (puffsDirty) {
      arena.pools.puffMesh.instanceMatrix.needsUpdate = true;
      if (arena.pools.puffMesh.instanceColor) arena.pools.puffMesh.instanceColor.needsUpdate = true;
    }

    // 5. Dual Hood Flak Autocannon Tracer Bolts
    let tracersDirty = false;
    for (let i = 0; i < tracers.length; i++) {
      const tr = tracers[i];
      if (!tr.active) continue;
      tracersDirty = true;
      tr.life += dt;
      tr.x += tr.vx * dt;
      tr.z += tr.vz * dt;

      let hit = tr.life > 0.72 || Math.abs(tr.x) > WALL_LIMIT || Math.abs(tr.z) > WALL_LIMIT || (Math.abs(tr.x) + Math.abs(tr.z)) > CHAMFER_LIMIT;

      // Hit Rivals
      if (!hit && tr.ownerPlayer) {
        for (const r of rivals) {
          if (!r.active || r.wrecked) continue;
          const dx = tr.x - r.x;
          const dz = tr.z - r.z;
          const hitRad = r.spec.radius + 0.55;
          if (dx * dx + dz * dz < hitRad * hitRad) {
            hit = true;
            damageVehicle(r, 8.5, true, 'FLAK');
            spawnSparkBurst(tr.x, 1.15, tr.z, 7, 13, -tr.vx * 0.12, -tr.vz * 0.12, true);
            if (Math.random() < 0.38) {
              spawnShard(tr.x, 1.15, tr.z, (Math.random() - 0.5) * 10, 4 + Math.random() * 5, (Math.random() - 0.5) * 10, r.spec.bodyColor, 0.55);
            }
            if (mode === 'playing') {
              score += Math.round(12 * carnageMult);
              carnageTimer = Math.max(carnageTimer, 5.0);
              onEvent('flak_hit', { x: tr.x, z: tr.z });
            }
            break;
          }
        }
      }

      // Hit Pillars & Jersey Barriers
      if (!hit) {
        for (const p of pillars) {
          if (!p.intact) continue;
          if ((tr.x - p.x) ** 2 + (tr.z - p.z) ** 2 < (p.radius + 0.25) ** 2) {
            hit = true;
            p.hp -= 9;
            spawnSparkBurst(tr.x, 1.2, tr.z, 5, 11, -tr.vx * 0.08, -tr.vz * 0.08, true);
            if (p.hp <= 0) shatterPillar(p, tr.vx * 0.2, tr.vz * 0.2, true, null);
            break;
          }
        }
      }
      if (!hit) {
        for (const b of barriers) {
          if (!b.intact) continue;
          if ((tr.x - b.x) ** 2 + (tr.z - b.z) ** 2 < 2.25) {
            hit = true;
            b.hp -= 12;
            spawnSparkBurst(tr.x, 0.9, tr.z, 5, 10, 0, 0, true);
            if (b.hp <= 0) shatterBarrier(b, tr.vx * 0.18, tr.vz * 0.18, true);
            break;
          }
        }
      }

      if (hit) {
        tr.active = false;
        arena.pools.tracerMesh.setMatrixAt(i, _zeroMat);
      } else {
        _tmpPos.set(tr.x, tr.y, tr.z);
        _tmpEuler.set(0, tr.yaw, 0);
        _tmpQuat.setFromEuler(_tmpEuler);
        _tmpScale.set(1, 1, 1);
        _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
        arena.pools.tracerMesh.setMatrixAt(i, _tmpMat);
      }
    }
    if (tracersDirty) arena.pools.tracerMesh.instanceMatrix.needsUpdate = true;

    // 6. Glowing Overcharge Scrap Cores (Magnetic Pickup!)
    let coresDirty = false;
    for (let i = 0; i < cores.length; i++) {
      const c = cores[i];
      if (!c.active) continue;
      coresDirty = true;
      c.life += dt;
      c.vx *= Math.exp(-2.8 * dt);
      c.vz *= Math.exp(-2.8 * dt);
      c.x = clamp(c.x + c.vx * dt, -WALL_LIMIT + 3, WALL_LIMIT - 3);
      c.z = clamp(c.z + c.vz * dt, -WALL_LIMIT + 3, WALL_LIMIT - 3);

      // Magnet pull toward player when within 12.5m
      const dx = player.x - c.x;
      const dz = player.z - c.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 13.0 && dist > 0.1) {
        const pull = (13.0 - dist) * 2.8;
        c.x += (dx / dist) * pull * dt;
        c.z += (dz / dist) * pull * dt;
      }

      if (dist < 3.1 || c.life > 24.0) {
        c.active = false;
        arena.pools.coreMesh.setMatrixAt(i, _zeroMat);
        if (dist < 3.1 && !player.wrecked) {
          player.hp = Math.min(player.maxHp, player.hp + 26);
          player.nitro = Math.min(1.0, player.nitro + 0.50);
          spawnSparkBurst(player.x, 1.2, player.z, 18, 14, 0, 0, false);
          triggerFlare(player.x, 1.8, player.z, 22, 1.0, 0.78, 0.25);
          if (mode === 'playing') {
            addScore(250, 'OVERCHARGE CORE +HULL +NITRO', 0.65);
          }
          onEvent('overcharge', {});
        }
        continue;
      }

      const bobY = 0.88 + Math.sin(simTime * 4.5 + c.bobPhase) * 0.22;
      _tmpPos.set(c.x, bobY, c.z);
      _tmpEuler.set(simTime * 1.4, simTime * 2.8 + c.bobPhase, 0.35);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.setScalar(1.0 + 0.12 * Math.sin(simTime * 8.0 + c.bobPhase));
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      arena.pools.coreMesh.setMatrixAt(i, _tmpMat);
    }
    if (coresDirty) arena.pools.coreMesh.instanceMatrix.needsUpdate = true;
  }

  // --- Sync Dynamic Ground-Bounce Lights into Flooded Asphalt Shader ---
  function syncDynamicLights(dt) {
    asphalt.clearDynamicLights();
    let idx = 0;

    // Player headlights + glowing crimson brake pool (reflected & cast onto wet asphalt!)
    if (!player.wrecked) {
      const fx = Math.sin(player.yaw);
      const fz = Math.cos(player.yaw);
      asphalt.setDynamicLight(idx++, player.x + fx * 7.8, 1.3, player.z + fz * 7.8, 20.5, 2.35, 2.15, 1.85);
      const brakeGlow = (player.braking || player.slipSpeed > 5.0) ? 3.2 : 1.55;
      asphalt.setDynamicLight(idx++, player.x - fx * 3.1, 0.9, player.z - fz * 3.1, 12.0, brakeGlow, 0.14, 0.10);
      if (player.nitroActive) {
        asphalt.setDynamicLight(idx++, player.x - fx * 4.0, 1.0, player.z - fz * 4.0, 14.0, 2.4, 1.15, 0.36);
      }
    }

    // Active explosion flares
    flareA.intensity = Math.max(0, flareA.intensity - dt * 62);
    flareB.intensity = Math.max(0, flareB.intensity - dt * 55);
    arena.combatLightA.position.set(flareA.x, flareA.y, flareA.z);
    arena.combatLightA.color.setRGB(flareA.r, flareA.g, flareA.b);
    arena.combatLightA.intensity = flareA.intensity;
    arena.combatLightB.position.set(flareB.x, flareB.y, flareB.z);
    arena.combatLightB.color.setRGB(flareB.r, flareB.g, flareB.b);
    arena.combatLightB.intensity = flareB.intensity;

    if (flareA.intensity > 0.5 && idx < 10) {
      const s = flareA.intensity * 0.12;
      asphalt.setDynamicLight(idx++, flareA.x, 1.8, flareA.z, 20.0, flareA.r * s, flareA.g * s, flareA.b * s);
    }

    // Closest rivals' headlights & burning wrecks illuminate the flooded street!
    for (let i = 0; i < rivals.length && idx < 10; i++) {
      const r = rivals[i];
      if (!r.active) continue;
      if (r.wrecked) {
        asphalt.setDynamicLight(idx++, r.x, 1.4, r.z, 13.5, 2.6, 0.95, 0.16);
      } else {
        const fx = Math.sin(r.yaw);
        const fz = Math.cos(r.yaw);
        const rad = r.type === 'juggernaut' ? 22.0 : 13.0;
        asphalt.setDynamicLight(idx++, r.x + fx * 5.5, 1.3, r.z + fz * 5.5, rad, 2.1, 1.25, 0.42);
      }
    }
  }

  // --- Single Fixed-60Hz Step ---
  function fixedStep(dt, input, cameraQuat, hoodCamMode) {
    simTime += dt;
    if (mode === 'playing') playElapsed += dt;

    // Smooth storm wetness ramp
    wetness += (targetWetness - wetness) * Math.min(1, dt * 0.45);

    // Carnage multiplier decay
    if (mode === 'playing' && carnageTimer > 0) {
      carnageTimer -= dt;
      if (carnageTimer <= 0) {
        carnageMult = Math.max(1.0, carnageMult - dt * 0.65);
      }
    }

    // Player or Attract Autopilot control
    const playerCtrl = mode === 'attract'
      ? computeAttractControls()
      : (mode === 'playing' ? input : { throttle: 0, steer: 0, handbrake: true, nitro: false, fire: false });

    stepVehiclePhysics(player, playerCtrl, dt);
    resolveWallCollision(player);
    resolveDestructibleCollisions(player);

    // Step Rivals & check wave completion
    let aliveRivals = 0;
    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i];
      if (!r.active) continue;
      const rCtrl = r.wrecked ? { throttle: 0, steer: 0, handbrake: false, nitro: false } : computeRivalControls(r, dt);
      stepVehiclePhysics(r, rCtrl, dt);
      // In attract showcase mode, enforce an absolute outer-boulevard keep-out radius so rivals NEVER photobomb or clip the hero car!
      if (mode === 'attract' && !r.wrecked) {
        const rRad = Math.hypot(r.x, r.z);
        if (rRad < 32.0 && rRad > 0.01) {
          const nx = r.x / rRad;
          const nz = r.z / rRad;
          r.x = nx * 32.0;
          r.z = nz * 32.0;
          const vr = r.vx * nx + r.vz * nz;
          if (vr < 0) {
            r.vx -= vr * nx;
            r.vz -= vr * nz;
          }
        }
      }
      resolveWallCollision(r);
      resolveDestructibleCollisions(r);

      if (!r.wrecked) {
        aliveRivals++;
      } else if (r.wreckTimer > 5.0) {
        r.active = false;
        r.meshRig.root.visible = false;
      }
    }

    // Vehicle-vs-Vehicle Collisions
    for (let i = 0; i < rivals.length; i++) {
      resolveVehiclePair(player, rivals[i]);
      for (let j = i + 1; j < rivals.length; j++) {
        resolveVehiclePair(rivals[i], rivals[j]);
      }
    }

    // Wave escalation (or infinite attract renewal)
    if (mode === 'attract' && aliveRivals === 0) {
      restoreAllDestructibles();
      spawnWave(0);
    } else if (mode === 'playing' && aliveRivals === 0) {
      if (waveIndex < WAVES.length - 1) {
        waveTransitionTimer += dt;
        if (waveTransitionTimer >= 2.2) {
          waveTransitionTimer = 0;
          spawnWave(waveIndex + 1);
        }
      } else {
        mode = 'victory';
        onEvent('victory', getSummary());
      }
    }

    stepPools(dt, cameraQuat);
    syncDynamicLights(dt);

    // Sync Vehicle 3D Meshes
    syncVehicleMesh(player, hoodCamMode);
    for (let i = 0; i < rivals.length; i++) {
      if (rivals[i].active) syncVehicleMesh(rivals[i], false);
    }
  }

  function syncVehicleMesh(v, hoodCamMode) {
    v.meshRig.root.position.set(v.x, 0, v.z);
    v.meshRig.root.rotation.y = v.yaw;
    v.meshRig.setVisualState({
      pitch: v.pitch,
      roll: v.roll,
      heave: v.heave,
      spinAngle: v.wheelSpin,
      steerAngle: v.steerAngle,
      braking: v.braking,
      nitro: v.nitroActive ? 1.0 : 0.0,
      damage: 1.0 - v.hp / v.maxHp,
      isWrecked: v.wrecked,
      barrelRecoilL: v.barrelRecoilL,
      barrelRecoilR: v.barrelRecoilR,
      muzzleFlashL: v.muzzleFlashL,
      muzzleFlashR: v.muzzleFlashR,
      hoodCamMode,
      speed: v.speed,
      slipSpeed: v.slipSpeed,
      dt: FIXED_DT,
      timeSec: simTime
    });
  }

  // --- Public Control & State API ---
  function update(rawDt, input, cameraQuat, hoodCamMode) {
    const clampedDt = Math.min(rawDt, 0.05);

    // Cinematic 120ms Hit-Stop time dilation!
    let scale = 1.0;
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - clampedDt);
      scale = 0.07;
    }

    accum += clampedDt * scale;
    let subSteps = 0;
    while (accum >= FIXED_DT && subSteps < 4) {
      fixedStep(FIXED_DT, input, cameraQuat, hoodCamMode);
      accum -= FIXED_DT;
      subSteps++;
    }
  }

  function startPlay(keepRolling = true) {
    const prevX = player.x;
    const prevZ = player.z;
    const prevYaw = player.yaw;
    const prevSpd = Math.max(29.0, player.speed);

    mode = 'playing';
    playElapsed = 0;
    score = 0;
    carnageMult = 1.0;
    carnageTimer = 0;
    maxCarnage = 1.0;
    kills = 0;
    pillarsShattered = 0;
    waveTransitionTimer = 0;
    hitStopTimer = 0;
    wetness = 0.48;
    targetWetness = 0.48;

    clearAllPools();
    asphalt.clearSkids();
    restoreAllDestructibles();
    if (player.meshRig?.resetRibbons) player.meshRig.resetRibbons();

    player.active = true;
    player.wrecked = false;
    player.wreckTimer = 0;
    player.hp = player.maxHp;
    player.nitro = 1.0;
    player.meshRig.root.visible = true;
    player.pitch = 0; player.pitchVel = 0;
    player.roll = 0; player.rollVel = 0;
    player.heave = 0; player.heaveVel = 0;

    if (keepRolling) {
      player.x = clamp(prevX, -42, 42);
      player.z = clamp(prevZ, -42, 42);
      player.yaw = prevYaw;
      player.vx = Math.sin(prevYaw) * prevSpd;
      player.vz = Math.cos(prevYaw) * prevSpd;
    } else {
      player.x = 0;
      player.z = 34;
      player.yaw = Math.PI;
      player.vx = 0;
      player.vz = -31.3; // 70 mph rolling start!
    }

    spawnWave(0);
  }

  function getSummary() {
    let grade = 'C';
    if (mode === 'victory' && score >= 14000) grade = 'S';
    else if (mode === 'victory' || score >= 9500) grade = 'A';
    else if (score >= 4500) grade = 'B';
    return {
      mode,
      score,
      kills,
      pillarsShattered,
      maxCarnage,
      wave: waveIndex + 1,
      timeSec: playElapsed,
      grade
    };
  }

  function getHudState() {
    let aliveRivals = 0;
    let boss = null;
    for (const r of rivals) {
      if (r.active && !r.wrecked) {
        aliveRivals++;
        if (r.type === 'juggernaut') boss = r;
      }
    }
    return {
      mode,
      simTime,
      playElapsed,
      wetness,
      wave: waveIndex + 1,
      waveTitle: WAVES[waveIndex].title,
      aliveRivals,
      totalRivalsInWave,
      score,
      carnageMult,
      carnageTimer,
      kills,
      pillarsShattered,
      hp: player.hp,
      maxHp: player.maxHp,
      nitro: player.nitro,
      nitroActive: player.nitroActive,
      speedMph: player.speedMph,
      puddle: player.puddle,
      slipSpeed: player.slipSpeed,
      hitStopActive: hitStopTimer > 0,
      boss: boss ? { name: boss.spec.name, hp: boss.hp, maxHp: boss.maxHp } : null
    };
  }

  // Initial boot state: immediately live with intact arena & Wave 1 rivals circling!
  restoreAllDestructibles();
  spawnWave(0);

  return {
    player,
    rivals,
    pillars,
    cores,
    update,
    startPlay,
    setPlayerModelKey,
    getPlayerModelKey: () => activePlayerModelKey,
    getHudState,
    getSummary,
    getWetness: () => wetness,
    getSimTime: () => simTime,
    dispose() {
      clearRivals();
      scene.remove(player.meshRig.root);
      if (player.meshRig.tailRibbonGroup) scene.remove(player.meshRig.tailRibbonGroup);
      player.meshRig.dispose();
    }
  };
}
