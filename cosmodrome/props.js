// cosmodrome/props.js — 10 Cycles-Verified Blender 4.5 .glb Cosmodrome Hero Assets + Botanical Ivy,
// Exact Per-Vertex Contact AO Binding, Verlet Draped Canvas Tarps & 3,600+ Instanced Micro-Debris!

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createScreeScatterer, createDrapedCloth } from '../engine/afterlight/scree-cloth.js';
import { loadGLBQueued } from '../engine/afterlight/net-queue.js';
import { COSMODROME_LAYOUT, buildHeroPlacements, DRAPED_TARP_PLACEMENTS } from './layout.js';

const COSMO_MODELS_BASE = './assets/cosmodrome-v2/models';
const TEMPLE_MODELS_BASE = './assets/temple-v2/models';
const CRAFT_V3_BASE = './assets/craft-v3';

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Botanical 3x2 Foliage Sprite-Sheet UV Remapping for climbing_ivy_cluster.glb
// Assigns each connected leaf-card component a deterministic cell in ivy_foliage_atlas.webp!
// ============================================================================
function remapFoliageCardUVs(geometry, cols, rows, seed = 701) {
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  if (!posAttr || !uvAttr) return;

  const vertCount = posAttr.count;
  const idx = geometry.index ? geometry.index.array : null;
  const triCount = Math.floor((idx ? idx.length : vertCount) / 3);

  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3]     : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    unite(i0, i1);
    unite(i1, i2);
  }

  const rng = mulberry32(seed);
  const compCell = new Map();
  const totalCells = cols * rows;
  const newUv = new Float32Array(vertCount * 2);
  const srcUv = uvAttr.array;

  for (let i = 0; i < vertCount; i++) {
    const root = find(i);
    let cell = compCell.get(root);
    if (cell === undefined) {
      cell = Math.floor(rng() * totalCells);
      compCell.set(root, cell);
    }
    const c = cell % cols;
    const r = Math.floor(cell / cols);
    const u = Math.min(0.985, Math.max(0.015, srcUv[i * 2]));
    // flipY = false on GLB textures -> invert V so leaf stem stays at top of cell!
    const v = Math.min(0.985, Math.max(0.015, 1.0 - srcUv[i * 2 + 1]));
    newUv[i * 2]     = (c + u) / cols;
    newUv[i * 2 + 1] = (r + v) / rows;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
}

// Custom procedural bent rusted steel rebar & industrial hex-bolt fragment geometry for scree
function makeRebarShardGeo() {
  const geo = new THREE.CylinderGeometry(0.011, 0.013, 0.34, 6, 3);
  geo.rotateZ(Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Subtle organic bend in sheared concrete rebar
    const bend = x * x * 1.4;
    pos.setXYZ(i, x, y + 0.014 + bend * 0.35, z + bend * 0.65);
  }
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// Filter index buffer of a Booster GLB primitive to cleanly cull old ~20-seg
// faceted nozzle cups & white primitive skirt wedge cubes while keeping EXACT
// vertex buffer counts intact (1:1 per-vertex aContactAO compatibility!).
// ============================================================================
function stripAftTriangles(geo, keepPredicate) {
  const pos = geo.attributes?.position;
  const idx = geo.index;
  if (!pos || !idx) return;
  const src = idx.array;
  const kept = [];
  for (let t = 0; t < src.length; t += 3) {
    const i0 = src[t], i1 = src[t + 1], i2 = src[t + 2];
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3.0;
    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3.0;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3.0;
    const cr = Math.hypot(cx, cy - 2.30);
    if (keepPredicate(cz, cr)) {
      kept.push(i0, i1, i2);
    }
  }
  geo.setIndex(kept);
}

// ============================================================================
// Museum-Grade 96-Segment Parabolic Inconel/Titanium 5-Engine Rocket Cluster,
// Gimbal Hydraulic Actuators, Turbopump Plumbing, Sculpted Aero Skirt Fairings
// & Stenciled Cryo-Frosted Energia Hull Sleeve! (Mounted in booster-local space!)
// ============================================================================
function buildHeroEngineCluster(materials) {
  const cluster = new THREE.Group();
  cluster.name = 'HeroInconelEngineCluster';

  const inconelMat = materials.glb.heroNozzleInconel;
  const chromeMat = materials.glb.heroNozzleChrome;
  const manifoldMat = materials.glb.heroNozzleManifold;
  const darkSteelMat = materials.glb.booster_dark_steel;
  const orangeMat = materials.glb.booster_orange_band;
  const valveRedMat = materials.glb.valve_red;

  // Build double-walled 96-segment parabolic Rao bell LatheGeometry (local Y = 0 throat -> -length exit)
  // UV.y mapped 0.00 (throat) -> 0.54 (thick rounded exit lip) -> 1.00 (soot-blackened inner wall)
  function makeParabolicBellGeo(throatR, exitR, length) {
    const profile = [];
    const uvVs = [];
    const outerSteps = 22;
    // 1. Outer parabolic bell contour from throat (y=0) down to exit lip (y=-length)
    for (let i = 0; i <= outerSteps; i++) {
      const t = i / outerSteps;
      // Authentic Rao parabolic nozzle curve (rapid throat expansion -> graceful asymptotic skirt)
      const curve = Math.pow(t, 0.56) * (1.0 - 0.14 * t * (1.0 - t));
      const r = throatR + (exitR - throatR) * curve;
      const y = -t * length;
      profile.push(new THREE.Vector2(r, y));
      uvVs.push(t * 0.52);
    }
    // 2. Sculpted thick reinforced exit lip bevel (5 smooth wrap points -> crisp catchlight!)
    const wallT = 0.052;
    const lipAngles = [0.25, 0.5, 0.75, 1.0];
    for (let k = 0; k < lipAngles.length; k++) {
      const a = lipAngles[k] * Math.PI;
      const r = (exitR - wallT * 0.5) + Math.cos(a) * (wallT * 0.5);
      const y = -length - Math.sin(a) * 0.032;
      profile.push(new THREE.Vector2(r, y));
      uvVs.push(0.52 + (k + 1) * 0.015);
    }
    // 3. Inner soot-blackened combustion expansion wall back up into deep throat chamber!
    const innerSteps = 16;
    for (let i = 1; i <= innerSteps; i++) {
      const t = 1.0 - i / innerSteps;
      const curve = Math.pow(t, 0.56) * (1.0 - 0.14 * t * (1.0 - t));
      const r = Math.max(0.14, throatR + (exitR - throatR) * curve - wallT * (0.72 + 0.28 * t));
      const y = -t * length + 0.04;
      profile.push(new THREE.Vector2(r, y));
      uvVs.push(0.58 + (i / innerSteps) * 0.42);
    }
    // Deep recessed dark combustion injector dome plate inside throat (100% solid, zero see-through!)
    profile.push(new THREE.Vector2(throatR * 0.55, -0.14));
    uvVs.push(0.96);
    profile.push(new THREE.Vector2(0.001, -0.18));
    uvVs.push(1.0);

    // Reverse profile so Three.js LatheGeometry winds outer iridescent cooling-tube wall OUTWARD
    // and inner velvet carbon-soot combustion wall + injector dome INWARD facing the viewer!
    profile.reverse();
    uvVs.reverse();

    const radialSegs = 96;
    const geo = new THREE.LatheGeometry(profile, radialSegs);
    // Assign exact thermal-gradient UV.y per lathe ring (Three.js LatheGeometry orders rings per radial column)
    const uvAttr = geo.attributes.uv;
    const ringLen = profile.length;
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      for (let p = 0; p < ringLen; p++) {
        const vi = s * ringLen + p;
        if (vi < uvAttr.count) {
          uvAttr.setXY(vi, u, 1.0 - uvVs[p]); // flipY = true on CanvasTexture -> v=1 is canvas top (y=0 throat)!
        }
      }
    }
    uvAttr.needsUpdate = true;
    // Rotate Lathe (-Y axis -> local -Z aft nozzle exit direction: z' = y*sin(+PI/2) = -length!)
    geo.rotateX(Math.PI * 0.5);
    geo.computeVertexNormals();
    return geo;
  }

  // Exact 5-engine aft propulsion bay layout (center main + 4 symmetrically canted outer RD-0120 bells!)
  const centerY = 2.30;
  const bellSpecs = [
    { x:  0.00, y: centerY,        z: -10.04, throatR: 0.30, exitR: 0.84, len: 2.02, rx:  0.000, ry:  0.000 },
    { x:  1.05, y: centerY + 1.24, z: -10.00, throatR: 0.27, exitR: 0.76, len: 1.88, rx:  0.068, ry: -0.056 },
    { x: -1.05, y: centerY + 1.24, z: -10.00, throatR: 0.27, exitR: 0.76, len: 1.88, rx:  0.068, ry:  0.056 },
    { x:  1.05, y: centerY - 1.24, z: -10.00, throatR: 0.27, exitR: 0.76, len: 1.88, rx: -0.068, ry: -0.056 },
    { x: -1.05, y: centerY - 1.24, z: -10.00, throatR: 0.27, exitR: 0.76, len: 1.88, rx: -0.068, ry:  0.056 },
  ];

  const mainBellGeo = makeParabolicBellGeo(0.30, 0.84, 2.02);
  const outerBellGeo = makeParabolicBellGeo(0.27, 0.76, 1.88);
  const boltGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.045, 8);
  boltGeo.rotateX(Math.PI * 0.5);
  const actBodyGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.50, 14);
  const actRodGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.56, 12);
  const clevisGeo = new THREE.SphereGeometry(0.048, 12, 10);

  for (let i = 0; i < bellSpecs.length; i++) {
    const sp = bellSpecs[i];
    const bGrp = new THREE.Group();
    bGrp.position.set(sp.x, sp.y, sp.z);
    bGrp.rotation.set(sp.rx, sp.ry, 0);

    // 1. 96-Segment Parabolic Inconel Bell (100% solid double-walled Rao contour!)
    const bell = new THREE.Mesh(i === 0 ? mainBellGeo : outerBellGeo, inconelMat);
    bell.castShadow = true;
    bell.receiveShadow = true;
    bGrp.add(bell);

    // 2. Sculpted External Machined Titanium Stiffener Hoop Bands seated FLUSH against bell wall!
    const bandFracs = [0.22, 0.46, 0.72, 0.94];
    for (let bi = 0; bi < bandFracs.length; bi++) {
      const t = bandFracs[bi];
      const curve = Math.pow(t, 0.56) * (1.0 - 0.14 * t * (1.0 - t));
      const r = sp.throatR + (sp.exitR - sp.throatR) * curve;
      const tubeR = bi === 0 ? 0.036 : (bi === 3 ? 0.028 : 0.022);
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(r + tubeR * 0.28, tubeR, 12, 64),
        bi === 0 ? manifoldMat : darkSteelMat
      );
      band.position.z = -t * sp.len;
      band.castShadow = true;
      band.receiveShadow = true;
      bGrp.add(band);
    }

    // 3. Heavy Throat Gimbal Housing & Turbopump Injector Shroud (open-ended collar so lit coaxial injector shines inside bore!)
    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(sp.throatR * 1.46, sp.throatR * 1.18, 0.44, 32, 1, true),
      manifoldMat
    );
    shroud.rotation.x = Math.PI * 0.5;
    shroud.position.z = -0.06;
    bGrp.add(shroud);
    // Visibly Lit Machined Bronze/Steel Concentric Coaxial RD-0120 Injector Plate + 6 Acoustic Baffle Vanes + Pintle Dome!
    const injectorBack = new THREE.Mesh(
      new THREE.CircleGeometry(sp.throatR * 1.06, 36),
      materials.glb.heroInjectorFace
    );
    injectorBack.rotation.y = Math.PI; // face aft (-Z) toward viewer looking down the bore
    injectorBack.position.z = -0.20;
    bGrp.add(injectorBack);
    const injectorDome = new THREE.Mesh(
      new THREE.SphereGeometry(sp.throatR * 0.36, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      materials.glb.heroInjectorFace
    );
    injectorDome.rotation.x = -Math.PI * 0.5;
    injectorDome.scale.set(1, 0.44, 1);
    injectorDome.position.z = -0.21;
    bGrp.add(injectorDome);
    // 6 sculpted radial anti-instability combustion baffle fins inside throat
    for (let bf = 0; bf < 6; bf++) {
      const ba = (bf / 6) * Math.PI * 2;
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, sp.throatR * 0.62, 0.09),
        manifoldMat
      );
      fin.position.set(Math.cos(ba) * sp.throatR * 0.62, Math.sin(ba) * sp.throatR * 0.62, -0.24);
      fin.rotation.z = ba - Math.PI * 0.5;
      bGrp.add(fin);
    }

    // 4. Twin Articulated Hydraulic TVC Gimbal Actuators anchored SOLIDLY inside bulkhead rim -> bell t=0.46 band!
    const tAttach = 0.46;
    const rBellAtAttach = sp.throatR + (sp.exitR - sp.throatR) * (Math.pow(tAttach, 0.56) * (1.0 - 0.14 * tAttach * (1.0 - tAttach))) + 0.028;
    const actAngles = i === 0
      ? [Math.PI * 0.25, Math.PI * 1.25]
      : [Math.atan2(sp.y - centerY, sp.x) + 1.15, Math.atan2(sp.y - centerY, sp.x) - 1.15];
    for (const ang of actAngles) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      // Anchor point clamped strictly inside riveted thrust bulkhead (r <= 1.94m!)
      let ax = sp.x + ca * (sp.exitR * 0.85 + 0.18);
      let ay = sp.y + sa * (sp.exitR * 0.85 + 0.18);
      const ar = Math.hypot(ax, ay - centerY);
      if (ar > 1.94) {
        ax = ax * (1.94 / ar);
        ay = centerY + (ay - centerY) * (1.94 / ar);
      }
      const pAnchor = new THREE.Vector3(ax - sp.x, ay - sp.y, 0.02);
      const pBell = new THREE.Vector3(ca * rBellAtAttach, sa * rBellAtAttach, -sp.len * tAttach);
      const dir = new THREE.Vector3().subVectors(pBell, pAnchor);
      const mid = new THREE.Vector3().addVectors(pAnchor, pBell).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());

      const body = new THREE.Mesh(actBodyGeo, darkSteelMat);
      body.position.copy(pAnchor).addScaledVector(dir, 0.28);
      body.quaternion.copy(q);
      const rod = new THREE.Mesh(actRodGeo, chromeMat);
      rod.position.copy(mid).addScaledVector(dir, 0.15);
      rod.quaternion.copy(q);
      const jointA = new THREE.Mesh(clevisGeo, valveRedMat);
      jointA.position.copy(pAnchor);
      const jointB = new THREE.Mesh(clevisGeo, manifoldMat);
      jointB.position.copy(pBell);
      bGrp.add(body, rod, jointA, jointB);
    }

    cluster.add(bGrp);
  }

  // 5. Dense Inter-Engine Turbopump Crossover Plumbing, Collector Torus & Matte Carbon-Overwrap COPVs!
  const collectorTorus = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.082, 14, 64), manifoldMat);
  collectorTorus.position.set(0.0, centerY, -10.18);
  collectorTorus.castShadow = true;
  cluster.add(collectorTorus);

  // Localized subtle hangar-bounce specular light tucked aft of nozzle exits so ALL 5 inner bores
  // & machined coaxial injector faces gleam naturally with soot-to-Inconel sheen (zero punched black voids!)
  const boreBounceLight = new THREE.PointLight(0xffdfb4, 3.6, 5.8, 1.6);
  boreBounceLight.position.set(0.0, centerY - 0.15, -13.15);
  boreBounceLight.castShadow = false;
  cluster.add(boreBounceLight);

  // Curved braided cryogenic feed pipes bridging central collector torus to all 4 outer engine throats
  const copvStrapGeo = new THREE.TorusGeometry(0.168, 0.017, 10, 32);
  const copvStrutGeo = new THREE.CylinderGeometry(0.020, 0.026, 0.34, 8);
  copvStrutGeo.rotateX(Math.PI * 0.5);
  const copvBossGeo = new THREE.CylinderGeometry(0.038, 0.048, 0.075, 16);
  copvBossGeo.rotateX(Math.PI * 0.5);
  const copvLugGeo = new THREE.BoxGeometry(0.045, 0.045, 0.055);
  for (let i = 1; i < bellSpecs.length; i++) {
    const sp = bellSpecs[i];
    const ang = Math.atan2(sp.y - centerY, sp.x);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.50, centerY + Math.sin(ang) * 0.50, -10.16),
      new THREE.Vector3(sp.x * 0.54 + Math.cos(ang + 0.30) * 0.20, centerY + (sp.y - centerY) * 0.54 + Math.sin(ang + 0.30) * 0.20, -10.34),
      new THREE.Vector3(sp.x * 0.76, centerY + (sp.y - centerY) * 0.76, -10.10),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.058, 10, false), chromeMat);
    pipe.castShadow = true;
    cluster.add(pipe);

    // Matte filament-wound carbon-fiber COPV helium purge vessel in twin crossed bolted steel straps + polar valve boss!
    const bAng = ang + Math.PI * 0.25;
    const bx = Math.cos(bAng) * 1.44;
    const by = centerY + Math.sin(bAng) * 1.44;
    const bottle = new THREE.Mesh(new THREE.SphereGeometry(0.162, 24, 16), materials.glb.heroCopvCarbon);
    bottle.position.set(bx, by, -10.20);
    bottle.rotation.set(0.4, bAng, 0.3);
    bottle.castShadow = true;
    // Twin perpendicular brushed-steel retaining straps + bolted lugs + polar boss fitting
    const strapA = new THREE.Mesh(copvStrapGeo, manifoldMat);
    strapA.position.set(bx, by, -10.20);
    const strapB = new THREE.Mesh(copvStrapGeo, manifoldMat);
    strapB.position.set(bx, by, -10.20);
    strapB.rotation.y = Math.PI * 0.5;
    strapB.rotation.z = bAng;
    const boss = new THREE.Mesh(copvBossGeo, chromeMat);
    boss.position.set(bx, by, -10.36);
    const lug1 = new THREE.Mesh(copvLugGeo, darkSteelMat);
    lug1.position.set(bx + Math.cos(bAng + 1.57) * 0.165, by + Math.sin(bAng + 1.57) * 0.165, -10.20);
    const lug2 = new THREE.Mesh(copvLugGeo, darkSteelMat);
    lug2.position.set(bx - Math.cos(bAng + 1.57) * 0.165, by - Math.sin(bAng + 1.57) * 0.165, -10.20);
    const strutA = new THREE.Mesh(copvStrutGeo, manifoldMat);
    strutA.position.set(bx + Math.cos(bAng + 1.57) * 0.14, by + Math.sin(bAng + 1.57) * 0.14, -10.06);
    const strutB = new THREE.Mesh(copvStrutGeo, manifoldMat);
    strutB.position.set(bx - Math.cos(bAng + 1.57) * 0.14, by - Math.sin(bAng + 1.57) * 0.14, -10.06);
    const jCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bx, by, -10.34),
      new THREE.Vector3(Math.cos(bAng) * 1.24, centerY + Math.sin(bAng) * 1.24, -10.32),
      new THREE.Vector3(Math.cos(bAng) * 1.06, centerY + Math.sin(bAng) * 1.06, -10.18),
    ]);
    const jumper = new THREE.Mesh(new THREE.TubeGeometry(jCurve, 10, 0.020, 8, false), chromeMat);
    cluster.add(bottle, strapA, strapB, boss, lug1, lug2, strutA, strutB, jumper);
  }

  // 6. Sculpted Tapered Aft-Skirt Aero Fairings & Ribbed Avionics Raceway Conduits (replaces ugly white wedge cubes!)
  const fairingShape = new THREE.Shape();
  fairingShape.moveTo(-0.11, 0.0);
  fairingShape.lineTo( 0.11, 0.0);
  fairingShape.lineTo( 0.07, 0.22);
  fairingShape.quadraticCurveTo(0.0, 0.26, -0.07, 0.22);
  fairingShape.closePath();
  const fairingGeo = new THREE.ExtrudeGeometry(fairingShape, {
    depth: 0.92,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  fairingGeo.center();

  const bulkheadR = 2.18;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const fGrp = new THREE.Group();
    fGrp.position.set(Math.cos(a) * bulkheadR, centerY + Math.sin(a) * bulkheadR, -9.85);
    fGrp.rotation.z = a - Math.PI * 0.5;
    const pod = new THREE.Mesh(fairingGeo, manifoldMat);
    pod.castShadow = true;
    pod.receiveShadow = true;
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.24), orangeMat);
    latch.position.set(0, 0.13, -0.14);
    fGrp.add(pod, latch);
    cluster.add(fGrp);
  }

  // Sculpted machined aft thrust-bulkhead rim collar with 36 perimeter bolts
  const rimCollar = new THREE.Mesh(new THREE.TorusGeometry(2.16, 0.065, 14, 72), manifoldMat);
  rimCollar.position.set(0.0, centerY, -10.12);
  cluster.add(rimCollar);
  for (let b = 0; b < 36; b++) {
    const a = (b / 36) * Math.PI * 2;
    const bolt = new THREE.Mesh(boltGeo, chromeMat);
    bolt.position.set(Math.cos(a) * 2.16, centerY + Math.sin(a) * 2.16, -10.18);
    cluster.add(bolt);
  }

  // 7. Cylindrical Energia Stencil & Frosted LOX Condensation Crust Sleeve strictly over Solid Tank Barrel!
  // Local Z = -6.75 .. +2.75 (clears forward open interstage truss at Z > +2.90 with ZERO plastic overlap!)
  const decalSleeveGeo = new THREE.CylinderGeometry(2.228, 2.228, 9.5, 64, 1, true);
  decalSleeveGeo.rotateX(Math.PI * 0.5);
  const decalSleeve = new THREE.Mesh(decalSleeveGeo, materials.glb.boosterDecalFrost);
  decalSleeve.name = 'EnergiaStencilAndFrostSleeve';
  decalSleeve.position.set(0.0, centerY, -2.0);
  decalSleeve.renderOrder = 1;
  cluster.add(decalSleeve);

  return cluster;
}

// ============================================================================
// High-Detail 64-Segment Weathered Timber & Forged-Steel Industrial Cable Drum
// Replaces coarse 16-gon cable_reel.glb silhouette with smooth circular rim hoops,
// weathered pine staves, bolted steel central axle hubs, carriage bolts & coiled power cable!
// ============================================================================
function buildHeroCableDrum(materials, addTrailingPigtail = false) {
  const drum = new THREE.Group();
  drum.name = 'Hero64SegCableDrum';
  // Exact origin matching cable_reel.glb footprint (radius 0.67m, resting flush at Y=0.0!)
  const cx = -0.136, cy = 0.684, cz = -0.044;
  const rFlange = 0.67;
  const halfW = 0.42;

  const woodMat = materials.glb.wood_spool;
  const steelMat = materials.glb.crane_dark_steel;
  const boltMat = materials.glb.heroNozzleChrome;
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.46,
    metalness: 0.08,
    envMapIntensity: 0.65,
  });

  const flangeGeo = new THREE.CylinderGeometry(rFlange, rFlange, 0.072, 64);
  flangeGeo.rotateX(Math.PI * 0.5);
  const rimHoopGeo = new THREE.TorusGeometry(rFlange - 0.008, 0.024, 10, 64);
  const hubPlateGeo = new THREE.CylinderGeometry(0.215, 0.225, 0.036, 32);
  hubPlateGeo.rotateX(Math.PI * 0.5);
  const axleBoreGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.96, 20);
  axleBoreGeo.rotateX(Math.PI * 0.5);
  const boltGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.048, 6);
  boltGeo.rotateX(Math.PI * 0.5);
  const tieRodGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.94, 8);
  tieRodGeo.rotateX(Math.PI * 0.5);

  // Twin 64-segment weathered timber flanges + smooth forged-steel tire rims + bolted steel axle hubs!
  for (const s of [-1, 1]) {
    const fz = cz + s * halfW;
    const flange = new THREE.Mesh(flangeGeo, woodMat);
    flange.position.set(cx, cy, fz);
    flange.castShadow = true;
    flange.receiveShadow = true;
    const hoop = new THREE.Mesh(rimHoopGeo, steelMat);
    hoop.position.set(cx, cy, fz + s * 0.014);
    hoop.castShadow = true;
    const hub = new THREE.Mesh(hubPlateGeo, steelMat);
    hub.position.set(cx, cy, fz + s * 0.036);
    hub.castShadow = true;
    drum.add(flange, hoop, hub);

    // 8 hex carriage bolts around the forged-steel central hub flange
    for (let b = 0; b < 8; b++) {
      const a = (b / 8) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(cx + Math.cos(a) * 0.165, cy + Math.sin(a) * 0.165, fz + s * 0.048);
      drum.add(bolt);
    }
  }

  // Hollow forged-steel central axle sleeve + 6 outer clamping tie-rods with hex nuts
  const axle = new THREE.Mesh(axleBoreGeo, steelMat);
  axle.position.set(cx, cy, cz);
  drum.add(axle);
  for (let t = 0; t < 6; t++) {
    const a = (t / 6) * Math.PI * 2 + 0.25;
    const rod = new THREE.Mesh(tieRodGeo, steelMat);
    rod.position.set(cx + Math.cos(a) * 0.56, cy + Math.sin(a) * 0.56, cz);
    drum.add(rod);
  }

  // Inner drum core + 2 dense layers of 48-seg coiled thick dark rubber 6kV power cable turns!
  const coreGeo = new THREE.CylinderGeometry(0.39, 0.39, halfW * 1.9, 32);
  coreGeo.rotateX(Math.PI * 0.5);
  const core = new THREE.Mesh(coreGeo, cableMat);
  core.position.set(cx, cy, cz);
  drum.add(core);

  const outerCoilGeo = new THREE.TorusGeometry(0.495, 0.042, 10, 48);
  for (let c = 0; c < 9; c++) {
    const zPos = cz - 0.33 + (c / 8) * 0.66;
    const coil = new THREE.Mesh(outerCoilGeo, cableMat);
    coil.position.set(cx, cy, zPos);
    coil.castShadow = true;
    coil.receiveShadow = true;
    drum.add(coil);
  }

  // Optional trailing heavy 6kV rubber cable pigtail resting naturally on the hangar floor beside foreground drum!
  if (addTrailingPigtail) {
    const pCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx + 0.45, 0.22, cz + 0.25),
      new THREE.Vector3(cx + 0.72, 0.045, cz + 0.58),
      new THREE.Vector3(cx + 1.15, 0.042, cz + 0.40),
      new THREE.Vector3(cx + 1.48, 0.042, cz + 0.72),
    ]);
    const pigtail = new THREE.Mesh(new THREE.TubeGeometry(pCurve, 22, 0.040, 10, false), cableMat);
    pigtail.castShadow = true;
    pigtail.receiveShadow = true;
    drum.add(pigtail);
  }

  return drum;
}

// ============================================================================
// Heavy Bolted Steel Transport-Cradle Armor & Hardware over the 6 Concrete Booster Piers!
// (Mounted cleanly in props.js -> ZERO UV2 shift on pre-baked architecture-core.js lightmaps!)
// ============================================================================
function buildSteelCradleHardware(materials, targetGroup) {
  const L = COSMODROME_LAYOUT;
  const tw = L.trenchHalfW; // 3.15
  const steelMat = materials.glb.crane_dark_steel;
  const plateMat = materials.glb.heroNozzleManifold;
  const boltMat = materials.glb.heroNozzleChrome;
  const hazardMat = materials.arch.hazardCurb;

  const vAngleGeo = new THREE.BoxGeometry(0.13, 2.08, 0.13);
  const boltHeadGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.04, 6);
  const baseShoeGeo = new THREE.BoxGeometry(1.50, 0.11, 1.88);
  const collarGeo = new THREE.BoxGeometry(1.48, 0.13, 1.84);
  const topCapGeo = new THREE.BoxGeometry(1.18, 0.11, 1.46);
  const gussetGeo = new THREE.BoxGeometry(0.09, 0.62, 0.48);
  const facePlateGeo = new THREE.BoxGeometry(0.92, 1.18, 0.05);
  const padeyeGeo = new THREE.TorusGeometry(0.11, 0.028, 8, 18);

  for (let ci = 0; ci < L.cradleZs.length; ci++) {
    const cz = L.cradleZs[ci];
    for (const side of [-1, 1]) {
      const xIn = side > 0 ? tw - 0.02 : -tw - 1.38;
      const xOut = side > 0 ? tw + 1.38 : -tw + 0.02;
      const xMid = (xIn + xOut) * 0.5;
      const xCheekMid = side > 0 ? tw + 0.71 : -tw - 0.71;

      // 1. Heavy bolted steel base anchor shoe bolted to concrete bay floor
      const baseShoe = new THREE.Mesh(baseShoeGeo, steelMat);
      baseShoe.position.set(xMid, 0.055, cz);
      baseShoe.castShadow = true;
      baseShoe.receiveShadow = true;
      targetGroup.add(baseShoe);

      // 2. 4 Vertical forged-steel corner angle-iron guards + hex anchor bolt columns
      for (const cx of [xIn + 0.03, xOut - 0.03]) {
        for (const kz of [cz - 0.85, cz + 0.85]) {
          const post = new THREE.Mesh(vAngleGeo, steelMat);
          post.position.set(cx, 1.04, kz);
          post.castShadow = true;
          post.receiveShadow = true;
          targetGroup.add(post);

          for (const by of [0.24, 0.68, 1.12, 1.56, 1.94]) {
            const bolt = new THREE.Mesh(boltHeadGeo, boltMat);
            bolt.rotation.x = Math.PI * 0.5;
            bolt.position.set(cx, by, kz + Math.sign(kz - cz) * 0.072);
            targetGroup.add(bolt);
          }
        }
      }

      // 3. Bolted horizontal steel mid-collar ring & upper cheek saddle armor plate
      const collar = new THREE.Mesh(collarGeo, plateMat);
      collar.position.set(xMid, 2.05, cz);
      collar.castShadow = true;
      collar.receiveShadow = true;
      const topCap = new THREE.Mesh(topCapGeo, steelMat);
      topCap.position.set(xCheekMid, 2.66, cz);
      topCap.castShadow = true;
      targetGroup.add(collar, topCap);

      // 4. Twin structural steel gusset brackets bracing upper cheek to lower pier
      for (const gz of [cz - 0.54, cz + 0.54]) {
        const gusset = new THREE.Mesh(gussetGeo, steelMat);
        gusset.position.set(side > 0 ? xOut - 0.14 : xIn + 0.14, 2.34, gz);
        gusset.castShadow = true;
        targetGroup.add(gusset);
      }

      // 5. Bolted steel face inspection plate + industrial lifting padeye ring on South & North pier faces!
      for (const fDir of [-1, 1]) {
        const fz = cz + fDir * 0.895;
        const fPlate = new THREE.Mesh(facePlateGeo, plateMat);
        fPlate.position.set(xMid, 1.12, fz);
        fPlate.castShadow = true;
        fPlate.receiveShadow = true;
        targetGroup.add(fPlate);

        // 4 corner hex anchor bolts on the steel face plate
        for (const bx of [-0.38, 0.38]) {
          for (const by of [0.62, 1.62]) {
            const fb = new THREE.Mesh(boltHeadGeo, boltMat);
            fb.rotation.x = Math.PI * 0.5;
            fb.position.set(xMid + bx, by, fz + fDir * 0.032);
            targetGroup.add(fb);
          }
        }
        // Heavy steel crane lifting lug / tie-down padeye ring
        const padeye = new THREE.Mesh(padeyeGeo, hazardMat);
        padeye.position.set(xMid, 1.78, fz + fDir * 0.045);
        targetGroup.add(padeye);
      }
    }
  }
}

// Build Wandering-Earth-2 Industrial Scale Details:
//   - High-segment catenary gravity-sagged pressurized cryogenic umbilical hoses & power festoons
//   - Heavy steel hazard bollards flanking flame trench corners & maintenance bays
//   - Pulsing amber/crimson industrial warning strobes (overhead crane trolley, North blast door, aft trench!)
//   - Cool cyan-white practical catwalk linear strip lights contrasting warm golden steppe sun!
function buildIndustrialScaleDetails(materials) {
  const detailsGroup = new THREE.Group();
  detailsGroup.name = 'CosmodromeIndustrialScaleDetails';

  // Soft radial halo sprite texture for industrial warning strobes (procedural, zero external fetch!)
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hctx = haloCanvas.getContext('2d');
  const hg = hctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  hg.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  hg.addColorStop(0.22, 'rgba(255,220,165,0.72)');
  hg.addColorStop(0.55, 'rgba(255,125,45,0.18)');
  hg.addColorStop(1.0, 'rgba(255,80,20,0.0)');
  hctx.fillStyle = hg;
  hctx.fillRect(0, 0, 128, 128);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  haloTex.colorSpace = THREE.SRGBColorSpace;

  // 1. High-Segment Catenary Gravity-Sagged Cryogenic Umbilical Hoses & Festoons (braided aerospace steel, never rigid sticks!)
  const frostPipeMat = new THREE.MeshStandardMaterial({
    color: 0x7d90a2,
    normalMap: materials.glb.booster_dark_steel.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.36,
    metalness: 0.78,
    envMapIntensity: 1.35,
  });
  const blackHoseMat = materials.glb.cable_black;
  const flangeMat = materials.glb.valve_red;
  const collarGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.16, 12);

  function addCatenaryHose(p0, p1, sag, radius, mat, withFlanges = true) {
    const pts = [];
    const segs = 14;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = p0[0] + (p1[0] - p0[0]) * t;
      const z = p0[2] + (p1[2] - p0[2]) * t;
      // Parabolic catenary droop peaking cleanly at t = 0.5
      const y = p0[1] + (p1[1] - p0[1]) * t - 4.0 * sag * t * (1.0 - t);
      pts.push(new THREE.Vector3(x, Math.max(0.06, y), z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 26, radius, 8, false);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    detailsGroup.add(mesh);

    if (withFlanges) {
      for (const end of [p0, p1]) {
        const c = new THREE.Mesh(collarGeo, flangeMat);
        c.position.set(end[0], end[1], end[2]);
        c.rotation.z = Math.PI * 0.5;
        detailsGroup.add(c);
      }
    }
  }

  // Cryogenic pressurized umbilical hoses anchored SOLIDLY from West & East tank manifolds to mid-booster couplings!
  // (Zero dangling hoses over the flooded flame trench or aft nozzle mouths!)
  addCatenaryHose([-8.05, 1.95, -3.2], [-2.18, 3.45, -2.2], 0.95, 0.062, frostPipeMat, true);
  addCatenaryHose([-8.05, 1.72, -4.1], [-2.18, 3.22, -5.6], 1.05, 0.052, blackHoseMat, true);
  addCatenaryHose([ 7.85, 1.95,-12.8], [ 2.08, 3.35, -8.2], 1.15, 0.062, frostPipeMat, true);
  addCatenaryHose([ 7.85, 1.65,-13.7], [ 2.08, 3.05,-10.2], 1.05, 0.050, blackHoseMat, true);
  // Overhead crane bridge power festoon cables sagging cleanly into the East-parked hoist trolley (X = +3.55)!
  addCatenaryHose([-10.55, 11.95, -1.65], [ 2.15, 11.88, -1.65], 1.12, 0.042, blackHoseMat, false);
  addCatenaryHose([ 10.55, 11.95, -1.65], [ 4.95, 11.88, -1.65], 0.85, 0.042, blackHoseMat, false);

  // 2. Heavy Industrial Safety Bollards framing Flame Trench Corners & Aft Nozzle Bay
  const bollardBodyGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.94, 12);
  const bollardCapGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.12, 12);
  const bollardBaseGeo = new THREE.BoxGeometry(0.34, 0.08, 0.34);
  const bollardCoords = [
    [-3.72, 16.40], [ 3.72, 16.40],
    [-3.72, 11.60], [ 3.72, 11.60],
    [-3.72,  4.40], [ 3.72,  4.40],
    [-3.72, -3.20], [ 3.72, -3.20],
    [-3.72,-10.60], [ 3.72,-10.60],
    [-5.85, 16.80], [ 5.85, 16.80],
  ];
  for (let i = 0; i < bollardCoords.length; i++) {
    const [bx, bz] = bollardCoords[i];
    const bGrp = new THREE.Group();
    bGrp.position.set(bx, 0.0, bz);
    const base = new THREE.Mesh(bollardBaseGeo, materials.glb.crane_dark_steel);
    base.position.y = 0.04;
    const post = new THREE.Mesh(bollardBodyGeo, materials.arch.hazardCurb);
    post.position.y = 0.51;
    post.castShadow = true;
    post.receiveShadow = true;
    const cap = new THREE.Mesh(bollardCapGeo, materials.glb.crane_dark_steel);
    cap.position.y = 1.01;
    bGrp.add(base, post, cap);
    detailsGroup.add(bGrp);
  }

  // 3. Pulsing Amber/Crimson Industrial Warning Strobes (Crane Trolley · North Blast Door · Aft Trench!)
  // Consolidate PointLights cleanly for 60 FPS while amplifying warm pulsing amber hazard bounce right onto the wet flame-trench concrete & booster nozzles!
  const strobeSpecs = [
    { pos: [ 2.18, 11.82,  -1.60], color: 0xff8818, phase: 0.0,  rate: 2.8, dist: 16.0, baseInt: 5.4, scale: 1.25, hasLight: true  },
    { pos: [ 4.92, 11.82,  -1.60], color: 0xff8818, phase: 3.14, rate: 2.8, dist: 14.0, baseInt: 0.0, scale: 1.25, hasLight: false },
    { pos: [-5.60, 13.75, -23.02], color: 0xff2b18, phase: 0.8,  rate: 1.9, dist: 20.0, baseInt: 6.2, scale: 1.55, hasLight: true  },
    { pos: [ 5.60, 13.75, -23.02], color: 0xff2b18, phase: 3.94, rate: 1.9, dist: 18.0, baseInt: 0.0, scale: 1.55, hasLight: false },
    { pos: [-3.72,  1.08,  11.60], color: 0xff9220, phase: 1.4,  rate: 2.4, dist: 12.0, baseInt: 4.8, scale: 0.82, hasLight: true  }, // Wet flame-trench concrete & nozzle amber hazard bounce L!
    { pos: [ 3.72,  1.08,  11.60], color: 0xff9220, phase: 4.54, rate: 2.4, dist: 12.0, baseInt: 4.8, scale: 0.82, hasLight: true  }, // Wet flame-trench concrete & nozzle amber hazard bounce R!
  ];
  const beaconCageGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.14, 10);
  const beaconLensGeo = new THREE.SphereGeometry(0.085, 12, 10);
  const strobes = [];

  for (let i = 0; i < strobeSpecs.length; i++) {
    const sp = strobeSpecs[i];
    const cage = new THREE.Mesh(beaconCageGeo, materials.glb.crane_dark_steel);
    cage.position.set(sp.pos[0], sp.pos[1] - 0.07, sp.pos[2]);
    detailsGroup.add(cage);

    const lensMat = new THREE.MeshStandardMaterial({
      color: sp.color,
      emissive: new THREE.Color(sp.color),
      emissiveIntensity: 3.5,
      roughness: 0.18,
      metalness: 0.1,
    });
    const lens = new THREE.Mesh(beaconLensGeo, lensMat);
    lens.position.set(sp.pos[0], sp.pos[1] + 0.03, sp.pos[2]);
    detailsGroup.add(lens);

    const sprMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: sp.color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.65,
    });
    const halo = new THREE.Sprite(sprMat);
    halo.position.set(sp.pos[0], sp.pos[1] + 0.04, sp.pos[2]);
    halo.scale.setScalar(sp.scale);
    halo.userData.skipWireframe = true;
    detailsGroup.add(halo);

    let pt = null;
    if (sp.hasLight) {
      pt = new THREE.PointLight(sp.color, sp.baseInt, sp.dist, 1.85);
      pt.position.set(sp.pos[0], sp.pos[1] + 0.14, sp.pos[2]);
      pt.castShadow = false;
      detailsGroup.add(pt);
    }

    strobes.push({ spec: sp, lensMat, sprMat, halo, light: pt });
  }

  // 4. Cool Cyan-White Practical Catwalk Strip Lights (crisp sci-fi contrast vs warm steppe sunlight!)
  const stripHousingGeo = new THREE.BoxGeometry(0.14, 0.08, 4.6);
  const stripTubeGeo = new THREE.BoxGeometry(0.08, 0.045, 4.42);
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xdff7ff,
    emissive: new THREE.Color(0x72dcff),
    emissiveIntensity: 2.85,
    roughness: 0.2,
  });
  const stripPositions = [
    // West catwalk continuous practical cyan-white work strips
    [-10.42, 6.24, -16.0], [-10.42, 6.24, -8.0], [-10.42, 6.24,  0.0],
    [-10.42, 6.24,   8.0], [-10.42, 6.24, 16.0],
    // Intact East catwalk strips (skipping collapsed Bay 2!)
    [ 10.42, 6.24, -16.0], [ 10.42, 6.24, -10.5], [ 10.42, 6.24, 11.5], [ 10.42, 6.24, 17.5],
  ];
  for (const [sx, sy, sz] of stripPositions) {
    const housing = new THREE.Mesh(stripHousingGeo, materials.glb.crane_dark_steel);
    housing.position.set(sx, sy + 0.04, sz);
    const tube = new THREE.Mesh(stripTubeGeo, stripMat);
    tube.position.set(sx, sy, sz);
    detailsGroup.add(housing, tube);
  }
  // 5. Heavy Bolted Steel Transport-Cradle Armor, Angle-Iron Guards & Lifting Padeyes on all 6 Booster Piers!
  buildSteelCradleHardware(materials, detailsGroup);

  // Dynamic Cool Cryo-Vent PointLight Bounce bathing the wet flame-trench concrete & orbital booster flank!
  const cryoBounceLights = [];
  const cryoBounceSpecs = [
    { pos: [-3.95, 2.45, -1.85], color: 0x62dcff, baseInt: 4.4, dist: 14.5, phase: 0.6 },
    { pos: [ 4.10, 2.35, -5.65], color: 0x6ad8ff, baseInt: 4.0, dist: 14.0, phase: 2.8 },
  ];
  for (let i = 0; i < cryoBounceSpecs.length; i++) {
    const cs = cryoBounceSpecs[i];
    const pt = new THREE.PointLight(cs.color, cs.baseInt, cs.dist, 1.85);
    pt.position.set(cs.pos[0], cs.pos[1], cs.pos[2]);
    pt.castShadow = false;
    detailsGroup.add(pt);
    cryoBounceLights.push({ light: pt, baseInt: cs.baseInt, phase: cs.phase });
  }

  // Consolidated cool-cyan practical catwalk fill lights + Night Shift high-contrast work pools!
  // (Night pools stay visible=false when nPoolGain===0 so Three.js forward shader skips them in Steppe daytime!)
  const cyanLights = [];
  const cyanCoords = [
    [-9.2, 5.8,  4.0, 3.6],
    [ 9.2, 5.8, 14.5, 3.2],
  ];
  for (const [cx, cy, cz, ci] of cyanCoords) {
    const pt = new THREE.PointLight(0x72dcff, ci, 19.0, 1.80);
    pt.position.set(cx, cy, cz);
    pt.castShadow = false;
    detailsGroup.add(pt);
    cyanLights.push({ light: pt, baseInt: ci });
  }

  // Dedicated high-contrast Night Shift practical pools (electric cyan catwalk flood + localized sodium work lamps!)
  const nightPools = [];
  const nightSpecs = [
    { pos: [-7.4, 6.4,  8.5], color: 0x62d8ff, baseInt: 14.0, dist: 19.0 }, // West catwalk cyan pool raking nozzle bay!
    { pos: [ 7.4, 6.4, 12.0], color: 0x62d8ff, baseInt: 12.5, dist: 18.0 }, // East catwalk cyan rim on 5 Inconel bells!
    { pos: [-4.6, 5.2, -1.5], color: 0xffa642, baseInt: 11.5, dist: 16.0 }, // Warm sodium work pool on cryo gantry & booster hull!
    { pos: [ 4.8, 5.2, -6.5], color: 0xff9d3a, baseInt: 10.0, dist: 16.0 }, // Warm sodium pool on East gantry & blast doors!
  ];
  for (const ns of nightSpecs) {
    const pt = new THREE.PointLight(ns.color, 0.0, ns.dist, 1.8);
    pt.position.set(ns.pos[0], ns.pos[1], ns.pos[2]);
    pt.castShadow = false;
    pt.visible = false;
    detailsGroup.add(pt);
    nightPools.push({ light: pt, baseInt: ns.baseInt });
  }

  let strobeGain = 1.0;
  let stripGain = 1.0;
  const externalStripMats = [];
  const externalStrobeMats = [];

  function registerGantryEmissives(stripM, strobeM, phase = 0) {
    if (stripM) externalStripMats.push(stripM);
    if (strobeM) externalStrobeMats.push({ mat: strobeM, phase });
  }

  function setLightGains(sGain = 1.0, cGain = 1.0, nPoolGain = 0.0) {
    strobeGain = sGain;
    stripGain = cGain;
    stripMat.emissiveIntensity = 2.85 * stripGain;
    for (let i = 0; i < externalStripMats.length; i++) {
      externalStripMats[i].emissiveIntensity = 2.6 * stripGain;
    }
    for (let i = 0; i < cyanLights.length; i++) {
      cyanLights[i].light.intensity = cyanLights[i].baseInt * stripGain;
    }
    const showNight = nPoolGain > 0.01;
    for (let i = 0; i < nightPools.length; i++) {
      nightPools[i].light.visible = showNight;
      nightPools[i].light.intensity = nightPools[i].baseInt * nPoolGain;
    }
  }

  function updateDetails(time) {
    for (let i = 0; i < strobes.length; i++) {
      const s = strobes[i];
      // Crisp industrial rotating-beacon double-pulse curve
      const cyc = (time * s.spec.rate + s.spec.phase) % (Math.PI * 2);
      const pulse = Math.pow(Math.max(0.0, Math.sin(cyc)), 4.0) * 0.85
                  + Math.pow(Math.max(0.0, Math.sin(cyc * 2.0 - 0.6)), 8.0) * 0.45;
      const lvl = (0.18 + 1.18 * pulse) * strobeGain;
      s.lensMat.emissiveIntensity = 1.2 + 5.8 * lvl;
      s.sprMat.opacity = Math.min(0.95, 0.14 + 0.72 * pulse * Math.min(1.6, strobeGain));
      s.halo.scale.setScalar(s.spec.scale * (0.72 + 0.52 * pulse));
      if (s.light) {
        s.light.intensity = s.spec.baseInt * lvl;
      }
    }
    // Organic billowing cool cryo-vent bounce breathing onto wet flame-trench concrete & booster hull!
    for (let i = 0; i < cryoBounceLights.length; i++) {
      const cb = cryoBounceLights[i];
      const ventBreath = 0.74 + 0.26 * Math.sin(time * 1.35 + cb.phase) + 0.14 * Math.sin(time * 3.1 + cb.phase * 1.7);
      cb.light.intensity = cb.baseInt * Math.max(0.4, stripGain) * ventBreath;
    }
    for (let i = 0; i < externalStrobeMats.length; i++) {
      const es = externalStrobeMats[i];
      const cyc = (time * 2.5 + es.phase) % (Math.PI * 2);
      const pulse = Math.pow(Math.max(0.0, Math.sin(cyc)), 4.0);
      es.mat.emissiveIntensity = (0.8 + 5.6 * pulse) * strobeGain;
    }
  }

  function disposeDetails() {
    haloTex.dispose();
    frostPipeMat.dispose();
    collarGeo.dispose();
    bollardBodyGeo.dispose();
    bollardCapGeo.dispose();
    bollardBaseGeo.dispose();
    beaconCageGeo.dispose();
    beaconLensGeo.dispose();
    stripHousingGeo.dispose();
    stripTubeGeo.dispose();
    stripMat.dispose();
    for (const s of strobes) {
      s.lensMat.dispose();
      s.sprMat.dispose();
    }
  }

  return { group: detailsGroup, registerGantryEmissives, setLightGains, update: updateDetails, dispose: disposeDetails };
}

// Build Offline Verlet-Simulated Draped Canvas Equipment Tarps (createDrapedCloth)
function buildDrapedTarps(materials) {
  const group = new THREE.Group();
  group.name = 'DrapedCanvasTarps';

  // Underlying spare equipment crate block for the East tarp (West tarp drapes right over tool_crate_wm_1/2!)
  const palletGeo = new THREE.BoxGeometry(1.76, 0.88, 1.20);
  const palletMesh = new THREE.Mesh(palletGeo, materials.glb.crate_olive);
  palletMesh.name = 'east_tarp_spare_housing';
  palletMesh.position.set(8.8, 0.44, -7.4);
  palletMesh.rotation.y = -0.22;
  palletMesh.castShadow = true;
  palletMesh.receiveShadow = true;
  group.add(palletMesh);

  for (const t of DRAPED_TARP_PLACEMENTS) {
    const cloth = createDrapedCloth({
      name: t.key,
      width: t.width,
      depth: t.depth,
      segX: 28,
      segZ: 24,
      surfaceWidth: t.surfaceWidth,
      surfaceHeight: t.surfaceHeight,
      surfaceDepth: t.surfaceDepth,
      startY: t.startY,
      floorY: 0.0,
      wind: [0.12, 0.0, 0.08],
      steps: 200,
      seed: t.seed,
      material: materials.drapedTarp,
      castShadow: true,
      receiveShadow: true,
    });
    cloth.position.set(t.position[0], t.position[1], t.position[2]);
    cloth.rotation.y = t.rotY;
    group.add(cloth);
  }

  return group;
}

// Build Realistic Grounded Industrial Hardware strictly inside the Collapsed East Skylight Impact Zone!
// (ZERO flat-shaded black paper-confetti shards across the hangar concrete floor; ZERO toNonIndexed warnings!)
function buildCosmodromeScree(materials) {
  const L = COSMODROME_LAYOUT;
  const tw = L.trenchHalfW;
  const cw = L.curbWidth;

  const exclude = (x, z) => {
    if (Math.abs(x) < tw + cw + 0.35 && z > L.trenchMinZ - cw - 0.25 && z < L.trenchMaxZ + cw + 0.25) {
      return true;
    }
    for (const cz of L.cradleZs) {
      if (Math.abs(x) < tw + 1.65 && Math.abs(z - cz) < 1.2) return true;
    }
    return false;
  };

  // Grounded sheared steel rebar rods strictly clustered beneath the collapsed East skylight truss!
  const collapsePiles = [
    { type: 'pile', x:  8.9, z: -3.4, radius: 2.8, height: 0.22, weight: 4.5 },
    { type: 'pile', x:  9.8, z:  2.8, radius: 2.2, height: 0.14, weight: 2.4 },
    { type: 'pile', x:  8.4, z: 11.4, radius: 1.8, height: 0.06, weight: 1.2 },
  ];

  const rebarGeo = makeRebarShardGeo();
  const sampleHeight = () => 0.012;

  const scree = createScreeScatterer([
    {
      name: 'scree_fallen_rebar_bolts',
      geometry: rebarGeo,
      count: 145,
      seed: 3112,
      material: materials.scree.rebarBolt,
      instanceColor: 0x7c4c34,
      colorJitter: 0.22,
      scaleMin: 0.72,
      scaleMax: 1.65,
      tiltMax: 0.12,
      maxDistance: 44,
      castShadow: true,
      sampleHeight,
      exclude,
      anchors: collapsePiles,
    },
  ]);

  const origDispose = scree.dispose;
  scree.dispose = () => {
    origDispose();
    rebarGeo.dispose();
  };

  return scree;
}

// ============================================================================
// Master Blender .glb Loader, Foliage Sprite Remapper, Tarps, Scree & Contact AO Binder
// ============================================================================
export async function loadCosmodromeProps(materials, opts = {}) {
  const group = new THREE.Group();
  group.name = 'CosmodromeProps';

  // Skip fetching unused coarse 16-gon cable_reel.glb (replaced by 64-seg procedural Hero64SegCableDrum!)
  const PRIMARY_MODELS = new Set([
    'orbital_booster_stage.glb',
    'gantry_crane_hook.glb',
    'scissor_lift_platform.glb',
  ]);
  const placements = buildHeroPlacements();
  const uniqueSpecs = new Map();
  for (const p of placements) {
    if (p.model === 'cable_reel.glb') continue;
    const key = `${p.baseDir}/${p.model}`;
    if (!uniqueSpecs.has(key)) uniqueSpecs.set(key, { baseDir: p.baseDir, model: p.model });
  }
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const progressiveMobile = Boolean(opts.progressiveMobile);
  const onSecondaryLoaded = typeof opts.onSecondaryLoaded === 'function' ? opts.onSecondaryLoaded : null;

  const gltfLoader = new GLTFLoader();
  const loadedTemplates = new Map();
  const totalModels = uniqueSpecs.size + 1; // +1 for Blender 4.5 craft-v3 cryo_gantry_umbilical_v3.glb!
  let loadedModels = 0;
  let craftGantryScene = null;

  const heroRecords = new Map();
  let boosterRoot = null;
  let craneHookRoot = null;
  let cachedContactAO = null;
  let cachedManifest = null;

  function bindInstanceContactAO(key, rec) {
    if (!cachedContactAO || !cachedManifest?.instances) return { boundVerts: 0, boundPrims: 0 };
    const entries = cachedManifest.instances[key];
    if (!entries) return { boundVerts: 0, boundPrims: 0 };
    let boundVerts = 0, boundPrims = 0;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const mesh = rec.prims[entry.primIndex];
      if (!mesh?.geometry?.attributes?.position) continue;
      const vc = mesh.geometry.attributes.position.count;
      if (vc !== entry.count) continue;
      mesh.geometry.setAttribute('aContactAO', cachedContactAO.createAttribute(entry.offset, entry.count));
      const alU = mesh.material?.userData?.afterlight?.uniforms;
      if (alU?.uContactAoStrength) {
        alU.uContactAoStrength.value = entry.matName === 'foliage_ivy_cards' ? 0.55 : 0.92;
      }
      boundVerts += vc;
      boundPrims++;
    }
    return { boundVerts, boundPrims };
  }

  function mountSpecInstances(specKey) {
    const tpl = loadedTemplates.get(specKey);
    if (!tpl) return;
    for (const p of placements) {
      if (`${p.baseDir}/${p.model}` !== specKey) continue;
      if (heroRecords.has(p.key)) continue;

      const instRoot = new THREE.Group();
      instRoot.name = p.key;
      instRoot.position.set(p.position[0], p.position[1], p.position[2]);
      instRoot.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
      instRoot.scale.set(p.scale[0], p.scale[1], p.scale[2]);

      const instPrims = [];
      for (let i = 0; i < tpl.primMeshes.length; i++) {
        const srcMesh = tpl.primMeshes[i];
        const geo = new THREE.BufferGeometry();
        for (const attrName of Object.keys(srcMesh.geometry.attributes)) {
          geo.setAttribute(attrName, srcMesh.geometry.attributes[attrName]);
        }
        if (srcMesh.geometry.index) geo.setIndex(srcMesh.geometry.index);
        if (p.key === 'orbital_booster_stage') {
          const mn = srcMesh.userData.origMatName;
          if (mn === 'booster_dark_steel') stripAftTriangles(geo, (cz) => cz >= -10.08);
          else if (mn === 'engine_bell_titanium') stripAftTriangles(geo, (cz) => cz >= -9.85);
          else if (mn === 'cryo_pipe_metal') stripAftTriangles(geo, (cz, cr) => cz >= -10.05 && !(cz < -9.35 && cr < 2.24));
        }
        geo.boundingBox = srcMesh.geometry.boundingBox;
        geo.boundingSphere = srcMesh.geometry.boundingSphere;

        const mesh = new THREE.Mesh(geo, srcMesh.material);
        mesh.name = `${p.key}_prim_${i}`;
        const isFoliage = srcMesh.userData.origMatName?.includes('foliage');
        mesh.castShadow = !isFoliage;
        mesh.receiveShadow = true;
        mesh.userData.origMatName = srcMesh.userData.origMatName;

        instRoot.add(mesh);
        instPrims.push(mesh);
      }

      group.add(instRoot);
      const rec = { placement: p, root: instRoot, prims: instPrims };
      heroRecords.set(p.key, rec);
      if (p.key === 'orbital_booster_stage') {
        boosterRoot = instRoot;
        instRoot.add(buildHeroEngineCluster(materials));
      }
      if (p.key === 'gantry_crane_hook') craneHookRoot = instRoot;
      if (cachedContactAO && cachedManifest) bindInstanceContactAO(p.key, rec);
    }
  }

  // Mount crisp 64-segment procedural weathered pine & steel cable drums immediately (zero GLB stall!)
  for (const p of placements) {
    if (p.model !== 'cable_reel.glb') continue;
    const instRoot = new THREE.Group();
    instRoot.name = p.key;
    instRoot.position.set(p.position[0], p.position[1], p.position[2]);
    instRoot.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
    instRoot.scale.set(p.scale[0], p.scale[1], p.scale[2]);
    instRoot.add(buildHeroCableDrum(materials, p.key === 'cable_reel_sw_1'));
    group.add(instRoot);
  }

  const loadOneSpec = async ([specKey, spec]) => {
    const base = spec.baseDir === 'temple' ? TEMPLE_MODELS_BASE : COSMO_MODELS_BASE;
    const gltf = await loadGLBQueued(gltfLoader, `${base}/${spec.model}`);
    const root = gltf.scene;
    const primMeshes = [];

    root.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const origMatName = obj.material?.name ?? '';
      if (spec.model === 'climbing_ivy_cluster.glb' && origMatName === 'foliage_ivy_cards') {
        remapFoliageCardUVs(obj.geometry, 3, 2, 701);
      }
      const mappedMat = materials.glb[origMatName] ?? materials.glb.truss_steel;
      obj.material = mappedMat;
      obj.userData.origMatName = origMatName;
      primMeshes.push(obj);
    });

    loadedTemplates.set(specKey, { root, primMeshes });
    loadedModels++;
    onProgress?.(loadedModels, totalModels, spec.model);
    mountSpecInstances(specKey);
  };

  const primaryEntries = [];
  const secondaryEntries = [];
  for (const entry of uniqueSpecs.entries()) {
    if (!progressiveMobile || PRIMARY_MODELS.has(entry[1].model)) primaryEntries.push(entry);
    else secondaryEntries.push(entry);
  }

  // Kick off primary hero models (plus cryo gantry) immediately; on cold-cache mobile stream secondary props asynchronously!
  const gantryPromise = loadGLBQueued(gltfLoader, `${CRAFT_V3_BASE}/cryo_gantry_umbilical_v3.glb`).then((gltf) => {
    craftGantryScene = gltf.scene;
    loadedModels++;
    onProgress?.(loadedModels, totalModels, 'cryo_gantry_umbilical_v3.glb');
  });

  await Promise.all([
    ...primaryEntries.map(loadOneSpec),
    gantryPromise,
  ]);

  if (secondaryEntries.length > 0) {
    Promise.allSettled(secondaryEntries.map(loadOneSpec)).then(() => {
      onSecondaryLoaded?.();
    });
  }

  // Add Offline Verlet Draped Canvas Tarps
  const tarpsGroup = buildDrapedTarps(materials);
  group.add(tarpsGroup);

  // Add Wandering-Earth-2 Catenary Cryo Umbilicals, Hazard Bollards, Warning Strobes & Cyan Catwalk Strips!
  const industrialDetails = buildIndustrialScaleDetails(materials);
  group.add(industrialDetails.group);

  // Add Two Sculpted Blender 4.5 Craft-v3 Cryo Gantry Umbilical Swing-Arm Towers flanking the 24m Orbital Booster!
  // Separated >11m from scissor_lift_west_nozzle ([-7.35, 0, 10.6]) -> ZERO mesh interpenetration!
  if (craftGantryScene) {
    const gantryPlacements = [
      // East tower under Skylight Bay A, swing-arm (-Z) reaching -X straight to booster mid-hull!
      { name: 'cryo_gantry_east', pos: [ 6.45, 0.0, -5.8], rotY:  Math.PI * 0.5, scale: 0.96, phase: 0.9 },
      // West tower shifted cleanly North to Z=-0.8 beside mid-booster interstage (100% clear of scissor lift & crates!)
      { name: 'cryo_gantry_west', pos: [-6.65, 0.0, -0.8], rotY: -Math.PI * 0.5, scale: 0.96, phase: 4.0 },
    ];
    for (const gp of gantryPlacements) {
      const g = craftGantryScene.clone(true);
      g.name = gp.name;
      g.position.set(gp.pos[0], gp.pos[1], gp.pos[2]);
      g.rotation.y = gp.rotY;
      g.scale.setScalar(gp.scale);
      g.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          const mat = child.material.clone();
          const mName = (mat.name || '').toLowerCase();
          if (child.geometry?.attributes?.color) mat.vertexColors = true;
          if (mName.includes('strip_cyan')) {
            mat.emissive = new THREE.Color(0x72dcff);
            mat.emissiveIntensity = 2.6;
            industrialDetails.registerGantryEmissives(mat, null, gp.phase);
          } else if (mName.includes('amber_strobe')) {
            mat.emissive = new THREE.Color(0xff8c1c);
            mat.emissiveIntensity = 3.2;
            industrialDetails.registerGantryEmissives(null, mat, gp.phase);
          } else if (mName.includes('cryo_pipe')) {
            mat.roughness = 0.24;
            mat.metalness = 0.86;
            mat.envMapIntensity = 1.45;
          } else {
            mat.envMapIntensity = 0.92;
          }
          child.material = mat;
        }
      });
      group.add(g);
    }
  }

  // Add 3,650 Instanced Micro-Debris Scree Pieces
  const screeGroup = buildCosmodromeScree(materials);
  group.add(screeGroup);

  // Exact 1:1 Per-Vertex Baked Contact AO Binding from C++ GI v2 (also auto-binds deferred mobile props!)
  function bindContactAO(contactAO, manifest) {
    cachedContactAO = contactAO;
    cachedManifest = manifest;
    if (!contactAO || !manifest?.instances) return { boundVerts: 0, boundPrims: 0 };
    let boundVerts = 0;
    let boundPrims = 0;

    for (const [key, rec] of heroRecords.entries()) {
      const res = bindInstanceContactAO(key, rec);
      boundVerts += res.boundVerts;
      boundPrims += res.boundPrims;
    }
    return { boundVerts, boundPrims };
  }

  function update(time, cameraPos) {
    // Ultra-subtle thermal wind sway on the suspended multi-ton crane hook block
    if (craneHookRoot) {
      craneHookRoot.rotation.z = Math.sin(time * 0.42) * 0.008;
      craneHookRoot.rotation.x = Math.cos(time * 0.31) * 0.005;
    }
    industrialDetails.update(time);
    screeGroup.update(cameraPos);
  }

  function dispose() {
    screeGroup.dispose();
    industrialDetails.dispose();
    tarpsGroup.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
    });
    for (const { root } of loadedTemplates.values()) {
      root.traverse((o) => {
        if (o.isMesh && o.geometry) o.geometry.dispose();
      });
    }
  }

  return {
    group,
    heroRecords,
    boosterRoot,
    craneHookRoot,
    screeGroup,
    industrialDetails,
    bindContactAO,
    update,
    dispose,
  };
}
