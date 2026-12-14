// SOLSTICE VAULT & CAUSTIC SANCTUM — Zero-Dependency Procedural Architecture & UV2 Lightmap Atlas
// Shared identically between Browser WebGL2 (temple.js) and Apple JSC C++20 GI Exporter (bake-scene.mjs).
// Generates watertight chamfered brutalist architecture with guaranteed non-overlapping [0,1]^2 UV2 charts,
// exact drone collision volumes, shoreline foam positions, and skylight oculus coordinates.

export const LIGHTMAP_SIZE = 1024;
export const LIGHTMAP_PADDING_PX = 3;

export const PROBE_BOUNDS = Object.freeze({
  dims: [24, 12, 24],
  min: [-26.0, 0.3, -80.0],
  max: [26.0, 24.0, 80.0]
});

// Golden Hour default sun orientation (elevation 28 deg, azimuth 36 + (28-30)*0.72 = 34.56 deg)
export const BAKE_SUN_ELEV_DEG = 28.0;
export const BAKE_SUN_AZIM_DEG = 36.0 + (28.0 - 30.0) * 0.72;
{
  // Computed below cleanly as exported constant
}
const _elevRad = (BAKE_SUN_ELEV_DEG * Math.PI) / 180;
const _azimRad = (BAKE_SUN_AZIM_DEG * Math.PI) / 180;
export const BAKE_SUN_DIR = Object.freeze([
  Math.sin(_azimRad) * Math.cos(_elevRad),
  Math.sin(_elevRad),
  Math.cos(_azimRad) * Math.cos(_elevRad)
]);

// ============================================================================
// Lightweight Pure-JS 3D Vector & Transform Math (Zero Three.js Dependency)
// ============================================================================
function normalize3(x, y, z) {
  const l = Math.hypot(x, y, z);
  return l > 1e-8 ? [x / l, y / l, z / l] : [0, 1, 0];
}

function cross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

// Column-major 4x4 matrix from translation + XYZ Euler rotation + scale
function composeMat4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  // R = Rx * Ry * Rz
  const ae = cy * cz;
  const af = -cy * szr;
  const ag = syr;

  const be = cx * szr + sxr * syr * cz;
  const bf = cx * cz - sxr * syr * szr;
  const bg = -sxr * cy;

  const ce = sxr * szr - cx * syr * cz;
  const cf = sxr * cz + cx * syr * szr;
  const cg = cx * cy;

  return [
    ae * sx, be * sx, ce * sx, 0,
    af * sy, bf * sy, cf * sy, 0,
    ag * sz, bg * sz, cg * sz, 0,
    x,       y,       z,       1
  ];
}

// Column-major rigid matrix: local X tilt (rx) FIRST, then world Y rotation (ry)
// Maps local +X to radial vector (cos ry, 0, -sin ry) with blade tilted around radial axis!
function composeMat4RadialTilt(x, y, z, ry, rx) {
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  return [
     cy,       0,  -sy,     0,
     sy * sx,  cx,  cy * sx, 0,
     sy * cx, -sx,  cy * cx, 0,
     x,        y,   z,       1
  ];
}

function xformPt(m, px, py, pz) {
  return [
    m[0] * px + m[4] * py + m[8]  * pz + m[12],
    m[1] * px + m[5] * py + m[9]  * pz + m[13],
    m[2] * px + m[6] * py + m[10] * pz + m[14]
  ];
}

function xformNorm(m, nx, ny, nz) {
  // All transforms in Solstice Vault are uniform-scale rigid rotations (sx=sy=sz=1)
  const rx = m[0] * nx + m[4] * ny + m[8]  * nz;
  const ry = m[1] * nx + m[5] * ny + m[9]  * nz;
  const rz = m[2] * nx + m[6] * ny + m[10] * nz;
  return normalize3(rx, ry, rz);
}

// ============================================================================
// Multi-Group Mesh Builder + Guaranteed Non-Overlapping Shelf UV2 Atlas Packer
// ============================================================================
class SolsticeMeshBuilder {
  constructor() {
    this.groups = {
      concrete: { pos: [], norm: [], uv: [], uv2: [], idx: [], replacedMask: [] },
      floor:    { pos: [], norm: [], uv: [], uv2: [], idx: [], replacedMask: [] },
      trim:     { pos: [], norm: [], uv: [], uv2: [], idx: [], replacedMask: [] }
    };
    this.charts = [];
    this._replacing = false;
  }

  beginReplaceable() {
    this._replacing = true;
  }

  endReplaceable() {
    this._replacing = false;
  }

  _beginChart(groupKey, physW, physH, priority = 1.0, receiveLightmap = true) {
    const g = this.groups[groupKey];
    return {
      groupKey,
      startVert: g.pos.length / 3,
      endVert: g.pos.length / 3,
      physW: Math.max(0.15, physW),
      physH: Math.max(0.15, physH),
      priority,
      receiveLightmap
    };
  }

  _endChart(chart) {
    const g = this.groups[chart.groupKey];
    chart.endVert = g.pos.length / 3;
    if (chart.receiveLightmap && chart.endVert > chart.startVert) {
      this.charts.push(chart);
    }
  }

  _pushVert(g, p, n, u, v, lu, lv) {
    const vi = g.pos.length / 3;
    g.pos.push(p[0], p[1], p[2]);
    g.norm.push(n[0], n[1], n[2]);
    g.uv.push(u, v);
    g.uv2.push(
      Math.max(0, Math.min(1, lu)),
      Math.max(0, Math.min(1, lv))
    );
    return vi;
  }

  _pushTri(g, i0, i1, i2) {
    g.idx.push(i0, i1, i2);
    g.replacedMask.push(this._replacing ? 1 : 0);
  }

  // Watertight chamfered brutalist slab (4x4 vertex grid per face, smooth 45-deg bevels)
  // Optional skipFaces: object like { ny: true } to omit faces buried inside solid concrete/floor
  addChamferedSlab(groupKey, m, W, H, D, bevel = 0.12, priority = 1.0, facePrio = null, skipFaces = null) {
    const g = this.groups[groupKey];
    const receiveLM = groupKey !== 'trim';
    const hx = W * 0.5;
    const hy = H * 0.5;
    const hz = D * 0.5;
    const b = Math.min(bevel, hx * 0.34, hy * 0.34, hz * 0.34);

    // 6 faces: [name, N, T, B, hu, hv, hw]
    // Verify right-handed T x B == N for every face!
    const faces = [
      ['px', [ 1,  0,  0], [ 0,  0, -1], [0,  1,  0], hz, hy, hx], // T x B = (0,0,-1)x(0,1,0) = (1,0,0)
      ['nx', [-1,  0,  0], [ 0,  0,  1], [0,  1,  0], hz, hy, hx], // (0,0,1)x(0,1,0) = (-1,0,0)
      ['py', [ 0,  1,  0], [ 1,  0,  0], [0,  0, -1], hx, hz, hy], // (1,0,0)x(0,0,-1) = (0,1,0)
      ['ny', [ 0, -1,  0], [ 1,  0,  0], [0,  0,  1], hx, hz, hy], // (1,0,0)x(0,0,1) = (0,-1,0)
      ['pz', [ 0,  0,  1], [ 1,  0,  0], [0,  1,  0], hx, hy, hz], // (1,0,0)x(0,1,0) = (0,0,1)
      ['nz', [ 0,  0, -1], [-1,  0,  0], [0,  1,  0], hx, hy, hz]  // (-1,0,0)x(0,1,0) = (0,0,-1)
    ];

    for (let f = 0; f < 6; f++) {
      const [fname, N, T, B, hu, hv, hw] = faces[f];
      if (skipFaces && skipFaces[fname]) continue;
      const fMul = facePrio && facePrio[fname] !== undefined ? facePrio[fname] : 1.0;
      const chart = this._beginChart(groupKey, hu * 2, hv * 2, priority * fMul, receiveLM);

      const uPos = [-hu + 0.5 * b, -hu + b, hu - b, hu - 0.5 * b];
      const vPos = [-hv + 0.5 * b, -hv + b, hv - b, hv - 0.5 * b];
      const dropU = [0.5 * b, 0, 0, 0.5 * b];
      const dropV = [0.5 * b, 0, 0, 0.5 * b];
      const tiltU = [-1, 0, 0, 1];
      const tiltV = [-1, 0, 0, 1];

      const bRatioU = Math.min(0.22, Math.max(0.05, (0.5 * b) / Math.max(hu * 2, 0.05)));
      const bRatioV = Math.min(0.22, Math.max(0.05, (0.5 * b) / Math.max(hv * 2, 0.05)));
      const luArr = [0.0, bRatioU, 1.0 - bRatioU, 1.0];
      const lvArr = [0.0, bRatioV, 1.0 - bRatioV, 1.0];

      const grid = [];
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          const cu = uPos[i];
          const cv = vPos[j];
          const cw = hw - Math.max(dropU[i], dropV[j]);

          const lx = T[0] * cu + B[0] * cv + N[0] * cw;
          const ly = T[1] * cu + B[1] * cv + N[1] * cw;
          const lz = T[2] * cu + B[2] * cv + N[2] * cw;

          const lnx = N[0] + T[0] * tiltU[i] * 0.85 + B[0] * tiltV[j] * 0.85;
          const lny = N[1] + T[1] * tiltU[i] * 0.85 + B[1] * tiltV[j] * 0.85;
          const lnz = N[2] + T[2] * tiltU[i] * 0.85 + B[2] * tiltV[j] * 0.85;

          const wp = xformPt(m, lx, ly, lz);
          const wn = xformNorm(m, lnx, lny, lnz);
          const vi = this._pushVert(g, wp, wn, (cu + hu) * 0.25, (cv + hv) * 0.25, luArr[i], lvArr[j]);
          grid.push(vi);
        }
      }

      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 3; i++) {
          const v00 = grid[j * 4 + i];
          const v10 = grid[j * 4 + i + 1];
          const v11 = grid[(j + 1) * 4 + i + 1];
          const v01 = grid[(j + 1) * 4 + i];
          this._pushTri(g, v00, v10, v11);
          this._pushTri(g, v00, v11, v01);
        }
      }

      this._endChart(chart);
    }
  }

  // Monumental 12-flute architectural pier rising along +Y (1 cylindrical shaft chart + 2 caps)
  addFlutedPier(groupKey, m, radius, height, flutes = 12, fluteDepth = 0.11, priority = 1.15) {
    const g = this.groups[groupKey];
    const receiveLM = groupKey !== 'trim';
    const steps = flutes * 4;
    const bevel = 0.08;

    const ringProfile = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wave = Math.cos(a * flutes);
      const r = radius - (0.5 - 0.5 * wave) * fluteDepth;
      // Analytical normal in XZ from dr/da = -0.5 * fluteDepth * flutes * sin(a * flutes)
      const drda = -0.5 * fluteDepth * flutes * Math.sin(a * flutes);
      const ca = Math.cos(a), sa = Math.sin(a);
      // Tangent dP/da = (drda*ca - r*sa, 0, drda*sa + r*ca); outward normal = (tz, 0, -tx)
      const tx = drda * ca - r * sa;
      const tz = drda * sa + r * ca;
      // Note: as a increases from 0 -> 2PI, (cos a, sin a) goes CCW in XZ when viewed from -Y,
      // Wait: x = cos a, z = -sin a goes CCW when viewed from +Y! Let's use x = r*cos(a), z = -r*sin(a)
      // so winding is strictly outward CCW!
      const px = r * ca;
      const pz = -r * sa;
      const dxdA = drda * ca - r * sa;
      const dzdA = -(drda * sa + r * ca);
      // Outward normal = dP/da x (0, 1, 0) = (-dzdA, 0, dxdA)
      const nXZ = normalize3(-dzdA, 0, dxdA);
      ringProfile.push({ px, pz, nx: nXZ[0], nz: nXZ[2], a, r });
    }

    // 1. Cylindrical fluted shaft (with subtle top & bottom chamfer rings)
    const yLevels = [
      { y: 0,              rScale: (radius - bevel) / radius, ny: -0.55, lv: 0.0 },
      { y: bevel,          rScale: 1.0,                       ny:  0.0,  lv: 0.015 },
      { y: height - bevel, rScale: 1.0,                       ny:  0.0,  lv: 0.985 },
      { y: height,         rScale: (radius - bevel) / radius, ny:  0.55, lv: 1.0 }
    ];

    const circ = 2 * Math.PI * radius;
    const shaftChart = this._beginChart(groupKey, circ, height, priority, receiveLM);
    const cols = steps + 1;
    const shaftGrid = [];

    for (let r = 0; r < yLevels.length; r++) {
      const yl = yLevels[r];
      for (let i = 0; i <= steps; i++) {
        const rp = ringProfile[i];
        const wp = xformPt(m, rp.px * yl.rScale, yl.y, rp.pz * yl.rScale);
        const wn = xformNorm(m, rp.nx, yl.ny, rp.nz);
        const lu = i / steps;
        const vi = this._pushVert(g, wp, wn, lu * circ * 0.25, yl.y * 0.25, lu, yl.lv);
        shaftGrid.push(vi);
      }
    }

    for (let r = 0; r < yLevels.length - 1; r++) {
      for (let i = 0; i < steps; i++) {
        const v00 = shaftGrid[r * cols + i];
        const v10 = shaftGrid[r * cols + i + 1];
        const v11 = shaftGrid[(r + 1) * cols + i + 1];
        const v01 = shaftGrid[(r + 1) * cols + i];
        this._pushTri(g, v00, v10, v11);
        this._pushTri(g, v00, v11, v01);
      }
    }
    this._endChart(shaftChart);

    // 2. Top & bottom caps (buried in plinth/capital -> low priority)
    const rScaleCap = (radius - bevel) / radius;
    for (const isTop of [true, false]) {
      const capChart = this._beginChart(groupKey, radius * 2, radius * 2, 0.2, receiveLM);
      const cy = isTop ? height : 0;
      const ny = isTop ? 1 : -1;
      const wn = xformNorm(m, 0, ny, 0);
      const cIdx = this._pushVert(g, xformPt(m, 0, cy, 0), wn, 0.5, 0.5, 0.5, 0.5);
      const rim = [];
      for (let i = 0; i < steps; i++) {
        const rp = ringProfile[i];
        const rx = rp.px * rScaleCap;
        const rz = rp.pz * rScaleCap;
        const lu = 0.5 + rx / (radius * 2);
        const lv = 0.5 + rz / (radius * 2);
        rim.push(this._pushVert(g, xformPt(m, rx, cy, rz), wn, rx * 0.25, rz * 0.25, lu, lv));
      }
      for (let i = 0; i < steps; i++) {
        const next = (i + 1) % steps;
        if (isTop) this._pushTri(g, cIdx, rim[i], rim[next]);
        else this._pushTri(g, cIdx, rim[next], rim[i]);
      }
      this._endChart(capChart);
    }
  }

  // Rectangular roof vault bay with circular skylight oculus cutout (exact polar-to-rect ring!)
  addOculusRoofBay(groupKey, m, width, length, thickness, oculusRadius, segments = 44, priority = 1.05) {
    const g = this.groups[groupKey];
    const receiveLM = groupKey !== 'trim';
    const hw = width * 0.5;
    const hl = length * 0.5;
    const bevel = 0.16;

    // Build sorted angle list in [0, 2*PI) including the 4 exact outer rectangle corner angles
    const angles = [];
    for (let i = 0; i < segments; i++) {
      angles.push((i / segments) * Math.PI * 2);
    }
    const cornerAngles = [
      Math.atan2(hl, hw),
      Math.atan2(hl, -hw),
      Math.atan2(-hl, -hw) + Math.PI * 2,
      Math.atan2(-hl, hw) + Math.PI * 2
    ];
    for (const ca of cornerAngles) {
      let dup = false;
      for (let i = 0; i < angles.length; i++) {
        if (Math.abs(angles[i] - ca) < 0.015) {
          angles[i] = ca; // Snap nearest sample to exact rectangle corner!
          dup = true;
          break;
        }
      }
      if (!dup) angles.push(ca);
    }
    angles.sort((a, b) => a - b);

    const N = angles.length;
    const ringPts = [];
    for (let i = 0; i < N; i++) {
      const a = angles[i];
      const dx = Math.cos(a);
      const dz = -Math.sin(a); // CCW in XZ viewed from +Y
      const ix = dx * oculusRadius;
      const iz = dz * oculusRadius;
      const tx = Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : 1e9;
      const tz = Math.abs(dz) > 1e-6 ? hl / Math.abs(dz) : 1e9;
      const t = Math.min(tx, tz);
      const ox = dx * t;
      const oz = dz * t;
      ringPts.push({ ix, iz, ox, oz, dx, dz, a });
    }

    // 1. Bottom soffit (-Y, hero sunlit/caustic ceiling!) & Top roof (+Y, low priority)
    for (const isTop of [false, true]) {
      const y = isTop ? thickness : 0;
      const ny = isTop ? 1 : -1;
      const prio = isTop ? priority * 0.28 : priority * 1.25;
      const chart = this._beginChart(groupKey, width, length, prio, receiveLM);
      const wn = xformNorm(m, 0, ny, 0);

      const innerV = [];
      const outerV = [];
      for (let i = 0; i < N; i++) {
        const p = ringPts[i];
        const iLu = (p.ix + hw) / width;
        const iLv = (p.iz + hl) / length;
        const oLu = (p.ox + hw) / width;
        const oLv = (p.oz + hl) / length;
        innerV.push(this._pushVert(g, xformPt(m, p.ix, y, p.iz), wn, p.ix * 0.25, p.iz * 0.25, iLu, iLv));
        outerV.push(this._pushVert(g, xformPt(m, p.ox, y, p.oz), wn, p.ox * 0.25, p.oz * 0.25, oLu, oLv));
      }

      for (let i = 0; i < N; i++) {
        const next = (i + 1) % N;
        if (isTop) {
          this._pushTri(g, innerV[i], outerV[i], outerV[next]);
          this._pushTri(g, innerV[i], outerV[next], innerV[next]);
        } else {
          this._pushTri(g, innerV[i], outerV[next], outerV[i]);
          this._pushTri(g, innerV[i], innerV[next], outerV[next]);
        }
      }
      this._endChart(chart);
    }

    // 2. Inner circular skylight oculus wall (facing inward toward hole center, catches intense sunlight!)
    const circ = 2 * Math.PI * oculusRadius;
    const holeChart = this._beginChart(groupKey, circ, thickness, priority * 1.15, receiveLM);
    const holeCols = N + 1;
    const hRows = [
      { y: 0,                rOff: bevel * 0.45, ny: -0.45, lv: 0.0 },
      { y: bevel,            rOff: 0,            ny:  0.0,  lv: 0.12 },
      { y: thickness - bevel,rOff: 0,            ny:  0.0,  lv: 0.88 },
      { y: thickness,        rOff: bevel * 0.45, ny:  0.45, lv: 1.0 }
    ];
    const holeGrid = [];
    for (let r = 0; r < hRows.length; r++) {
      const hr = hRows[r];
      for (let i = 0; i <= N; i++) {
        const p = ringPts[i % N];
        const rad = oculusRadius + hr.rOff;
        const wp = xformPt(m, p.dx * rad, hr.y, p.dz * rad);
        // Normal faces INWARD (-dx, ny, -dz)
        const wn = xformNorm(m, -p.dx, hr.ny, -p.dz);
        const lu = i / N;
        holeGrid.push(this._pushVert(g, wp, wn, lu * circ * 0.25, hr.y * 0.25, lu, hr.lv));
      }
    }
    for (let r = 0; r < hRows.length - 1; r++) {
      for (let i = 0; i < N; i++) {
        const v00 = holeGrid[r * holeCols + i];
        const v10 = holeGrid[r * holeCols + i + 1];
        const v11 = holeGrid[(r + 1) * holeCols + i + 1];
        const v01 = holeGrid[(r + 1) * holeCols + i];
        // Facing inward: flip winding relative to outward cylinder
        this._pushTri(g, v00, v11, v10);
        this._pushTri(g, v00, v01, v11);
      }
    }
    this._endChart(holeChart);

    // 3. 4 outer perimeter sides of roof slab
    const sideQuads = [
      [[ hw, 0,  hl], [ hw, 0, -hl], [ hw, thickness, -hl], [ hw, thickness,  hl], [ 1, 0,  0], length],
      [[-hw, 0, -hl], [-hw, 0,  hl], [-hw, thickness,  hl], [-hw, thickness, -hl], [-1, 0,  0], length],
      [[-hw, 0,  hl], [ hw, 0,  hl], [ hw, thickness,  hl], [-hw, thickness,  hl], [ 0, 0,  1], width],
      [[ hw, 0, -hl], [-hw, 0, -hl], [-hw, thickness, -hl], [ hw, thickness, -hl], [ 0, 0, -1], width]
    ];
    for (const [q0, q1, q2, q3, n, span] of sideQuads) {
      const sc = this._beginChart(groupKey, span, thickness, priority * 0.42, receiveLM);
      const wn = xformNorm(m, n[0], n[1], n[2]);
      const i0 = this._pushVert(g, xformPt(m, q0[0], q0[1], q0[2]), wn, 0, 0, 0, 0);
      const i1 = this._pushVert(g, xformPt(m, q1[0], q1[1], q1[2]), wn, span * 0.25, 0, 1, 0);
      const i2 = this._pushVert(g, xformPt(m, q2[0], q2[1], q2[2]), wn, span * 0.25, thickness * 0.25, 1, 1);
      const i3 = this._pushVert(g, xformPt(m, q3[0], q3[1], q3[2]), wn, 0, thickness * 0.25, 0, 1);
      this._pushTri(g, i0, i1, i2);
      this._pushTri(g, i0, i2, i3);
      this._endChart(sc);
    }
  }

  // General sculpted rotational Lathe profile (1 bijective cylindrical-lathe UV2 chart!)
  // Profile pts [[r, y], ...] must wind CCW in the (r, y) half-plane so (dy, -dr) points outward.
  addLatheProfile(groupKey, m, pts, segments = 32, priority = 0.85) {
    const g = this.groups[groupKey];
    const receiveLM = groupKey !== 'trim';

    const cumS = [0];
    let totalS = 0;
    let avgR = 0;
    for (let p = 0; p < pts.length; p++) {
      avgR += pts[p][0];
      if (p > 0) {
        totalS += Math.hypot(pts[p][0] - pts[p - 1][0], pts[p][1] - pts[p - 1][1]);
        cumS.push(totalS);
      }
    }
    avgR /= Math.max(1, pts.length);
    totalS = Math.max(totalS, 1e-4);

    const segNorms = [];
    for (let p = 0; p < pts.length - 1; p++) {
      const dr = pts[p + 1][0] - pts[p][0];
      const dy = pts[p + 1][1] - pts[p][1];
      const l = Math.hypot(dr, dy) || 1;
      segNorms.push([dy / l, -dr / l]);
    }

    const circ = 2 * Math.PI * Math.max(0.2, avgR);
    const chart = this._beginChart(groupKey, circ, totalS, priority, receiveLM);

    for (let p = 0; p < pts.length - 1; p++) {
      const [r0, y0] = pts[p];
      const [r1, y1] = pts[p + 1];
      const lv0 = cumS[p] / totalS;
      const lv1 = cumS[p + 1] / totalS;
      const [nr, ny] = segNorms[p];

      const row0 = [];
      const row1 = [];
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const ca = Math.cos(a), sa = -Math.sin(a);
        const lu = i / segments;
        const wn = xformNorm(m, nr * ca, ny, nr * sa);
        row0.push(this._pushVert(g, xformPt(m, r0 * ca, y0, r0 * sa), wn, lu * circ * 0.25, cumS[p] * 0.25, lu, lv0));
        row1.push(this._pushVert(g, xformPt(m, r1 * ca, y1, r1 * sa), wn, lu * circ * 0.25, cumS[p + 1] * 0.25, lu, lv1));
      }
      for (let i = 0; i < segments; i++) {
        this._pushTri(g, row0[i], row0[i + 1], row1[i + 1]);
        this._pushTri(g, row0[i], row1[i + 1], row1[i]);
      }
    }
    this._endChart(chart);
  }

  // Beveled coffered LatheGeometry oculus collar with recessed rooftop drainage trough & soffit drip-lip
  addOculusCollar(groupKey, m, radius, height, segments = 48, priority = 1.0) {
    const pts = [
      [radius - 0.04, 0.00],
      [radius + 0.14, -0.10],
      [radius + 0.56, -0.10],
      [radius + 0.62, 0.14],
      [radius + 0.96, 0.18],
      [radius + 1.04, 0.46],
      [radius + 0.72, height * 0.72],
      [radius + 0.98, height + 0.14],
      [radius + 0.54, height + 0.14],
      [radius + 0.48, height - 0.18],
      [radius + 0.18, height - 0.18],
      [radius + 0.14, height + 0.04],
      [radius - 0.06, height + 0.04],
      [radius - 0.22, height * 0.68],
      [radius - 0.18, height * 0.34],
      [radius - 0.04, height * 0.28],
      [radius - 0.04, 0.00]
    ];
    this.addLatheProfile(groupKey, m, pts, segments, priority);
  }

  // Monumental brutalist triumphal portal wall with arched cutout (7 clean UV2 charts!)
  addArchedPortalWall(groupKey, m, width, height, depth, archHalfW, archSpringY, archR, segments = 28, priority = 1.0) {
    const g = this.groups[groupKey];
    const receiveLM = groupKey !== 'trim';
    const hw = width * 0.5;
    const hd = depth * 0.5;

    // Arch semicircle angles from 0 (right spring) to PI (left spring), inserting exact top corners
    const angles = [];
    for (let i = 0; i <= segments; i++) {
      angles.push((i / segments) * Math.PI);
    }
    const topRightA = Math.atan2(height - archSpringY, hw);
    const topLeftA = Math.atan2(height - archSpringY, -hw);
    for (const ca of [topRightA, topLeftA]) {
      let snapped = false;
      for (let i = 1; i < angles.length - 1; i++) {
        if (Math.abs(angles[i] - ca) < 0.04) {
          angles[i] = ca;
          snapped = true;
          break;
        }
      }
      if (!snapped) angles.push(ca);
    }
    angles.sort((a, b) => a - b);

    const archPts = [];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const ix = dx * archR;
      const iy = archSpringY + dy * archR;

      // Intersect ray from (0, archSpringY) with outer rect [-hw..hw] x [archSpringY..height]
      const tx = Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : 1e9;
      const ty = dy > 1e-6 ? (height - archSpringY) / dy : 1e9;
      const t = Math.min(tx, ty);
      const ox = dx * t;
      const oy = archSpringY + dy * t;
      archPts.push({ ix, iy, ox, oy, dx, dy });
    }

    // 1. Front (+Z) & Back (-Z) planar charts
    for (const zSign of [1, -1]) {
      const z = zSign * hd;
      const wn = xformNorm(m, 0, 0, zSign);
      const chart = this._beginChart(groupKey, width, height, priority, receiveLM);

      const emitRect = (x0, y0, x1, y1) => {
        const v0 = this._pushVert(g, xformPt(m, x0, y0, z), wn, x0 * 0.25, y0 * 0.25, (x0 + hw) / width, y0 / height);
        const v1 = this._pushVert(g, xformPt(m, x1, y0, z), wn, x1 * 0.25, y0 * 0.25, (x1 + hw) / width, y0 / height);
        const v2 = this._pushVert(g, xformPt(m, x1, y1, z), wn, x1 * 0.25, y1 * 0.25, (x1 + hw) / width, y1 / height);
        const v3 = this._pushVert(g, xformPt(m, x0, y1, z), wn, x0 * 0.25, y1 * 0.25, (x0 + hw) / width, y1 / height);
        if (zSign > 0) {
          this._pushTri(g, v0, v1, v2);
          this._pushTri(g, v0, v2, v3);
        } else {
          this._pushTri(g, v0, v2, v1);
          this._pushTri(g, v0, v3, v2);
        }
      };

      // Left & right abutments up to archSpringY
      emitRect(-hw, 0, -archHalfW, archSpringY);
      emitRect(archHalfW, 0, hw, archSpringY);

      // Spandrel ring around semicircle arch
      const inIdx = [];
      const outIdx = [];
      for (let i = 0; i < archPts.length; i++) {
        const p = archPts[i];
        inIdx.push(this._pushVert(g, xformPt(m, p.ix, p.iy, z), wn, p.ix * 0.25, p.iy * 0.25, (p.ix + hw) / width, p.iy / height));
        outIdx.push(this._pushVert(g, xformPt(m, p.ox, p.oy, z), wn, p.ox * 0.25, p.oy * 0.25, (p.ox + hw) / width, p.oy / height));
      }
      for (let i = 0; i < archPts.length - 1; i++) {
        if (zSign > 0) {
          this._pushTri(g, inIdx[i], outIdx[i], outIdx[i + 1]);
          this._pushTri(g, inIdx[i], outIdx[i + 1], inIdx[i + 1]);
        } else {
          this._pushTri(g, inIdx[i], outIdx[i + 1], outIdx[i]);
          this._pushTri(g, inIdx[i], inIdx[i + 1], outIdx[i + 1]);
        }
      }
      this._endChart(chart);
    }

    // 2. Inner arch soffit ribbon (left jamb -> semicircular vault -> right jamb)
    const soffitPts = [];
    soffitPts.push({ x: -archHalfW, y: 0, nx: 1, ny: 0 });
    for (let i = archPts.length - 1; i >= 0; i--) {
      const p = archPts[i];
      soffitPts.push({ x: p.ix, y: p.iy, nx: -p.dx, ny: -p.dy });
    }
    soffitPts.push({ x: archHalfW, y: 0, nx: -1, ny: 0 });

    const sCum = [0];
    let sTot = 0;
    for (let i = 1; i < soffitPts.length; i++) {
      sTot += Math.hypot(soffitPts[i].x - soffitPts[i - 1].x, soffitPts[i].y - soffitPts[i - 1].y);
      sCum.push(sTot);
    }

    const soffitChart = this._beginChart(groupKey, sTot, depth, priority * 1.15, receiveLM);
    const sfF = [];
    const sfB = [];
    for (let i = 0; i < soffitPts.length; i++) {
      const sp = soffitPts[i];
      const lu = sCum[i] / sTot;
      const wn = xformNorm(m, sp.nx, sp.ny, 0);
      sfB.push(this._pushVert(g, xformPt(m, sp.x, sp.y, -hd), wn, sCum[i] * 0.25, 0, lu, 0));
      sfF.push(this._pushVert(g, xformPt(m, sp.x, sp.y,  hd), wn, sCum[i] * 0.25, depth * 0.25, lu, 1));
    }
    for (let i = 0; i < soffitPts.length - 1; i++) {
      // Looking from inside the arch opening outward (normal points inward toward arch axis)
      this._pushTri(g, sfB[i], sfF[i + 1], sfF[i]);
      this._pushTri(g, sfB[i], sfB[i + 1], sfF[i + 1]);
    }
    this._endChart(soffitChart);

    // 3. Outer portal perimeter edges (Top, Left, Right)
    const edges = [
      [[-hw, height,  hd], [ hw, height,  hd], [ hw, height, -hd], [-hw, height, -hd], [ 0, 1, 0], width,  0.35],
      [[-hw, 0,      -hd], [-hw, 0,       hd], [-hw, height,  hd], [-hw, height, -hd], [-1, 0, 0], height, 0.70],
      [[ hw, 0,       hd], [ hw, 0,      -hd], [ hw, height, -hd], [ hw, height,  hd], [ 1, 0, 0], height, 0.70]
    ];
    for (const [p0, p1, p2, p3, n, span, mul] of edges) {
      const ec = this._beginChart(groupKey, span, depth, priority * mul, receiveLM);
      const wn = xformNorm(m, n[0], n[1], n[2]);
      const i0 = this._pushVert(g, xformPt(m, p0[0], p0[1], p0[2]), wn, 0, 0, 0, 0);
      const i1 = this._pushVert(g, xformPt(m, p1[0], p1[1], p1[2]), wn, span * 0.25, 0, 1, 0);
      const i2 = this._pushVert(g, xformPt(m, p2[0], p2[1], p2[2]), wn, span * 0.25, depth * 0.25, 1, 1);
      const i3 = this._pushVert(g, xformPt(m, p3[0], p3[1], p3[2]), wn, 0, depth * 0.25, 0, 1);
      this._pushTri(g, i0, i1, i2);
      this._pushTri(g, i0, i2, i3);
      this._endChart(ec);
    }
  }

  // Sculpted central split-monolith angled blade (exact 6-vertex silhouette from temple.js!)
  addMonolithBlade(groupKey, mirrorSign, priority = 1.3) {
    const g = this.groups[groupKey];
    const receiveLM = groupKey !== 'trim';
    const rawPts = [
      [3.4, -1.4],
      [6.8, -1.4],
      [6.2,  6.4],
      [4.1, 10.6],
      [2.9, 10.2],
      [3.8,  5.6]
    ];
    // Apply mirrorSign; reverse order when negative so 2D polygon stays strictly CCW in XY!
    const poly = rawPts.map(([x, y]) => [x * mirrorSign, y]);
    if (mirrorSign < 0) poly.reverse();

    const hd = 2.6;
    const bevel = 0.14;

    // Bounding box + star-center for clean non-overlapping triangulation
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, cx = 0, cy = 0;
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      cx += x;
      cy += y;
    }
    cx /= poly.length;
    cy /= poly.length;
    const spanX = maxX - minX;
    const spanY = maxY - minY;

    // Inset polygon for chamfered front/back faces
    const insetPoly = poly.map(([x, y]) => {
      const dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const shrink = Math.max(0.7, (d - bevel) / d);
      return [cx + dx * shrink, cy + dy * shrink];
    });

    // 1. Front (+Z) & Back (-Z) faces including chamfer lip (1 clean chart per face!)
    for (const zSign of [1, -1]) {
      const chart = this._beginChart(groupKey, spanX, spanY, priority, receiveLM);
      const wn = [0, 0, zSign];
      const zFace = zSign * hd;
      const zRim = zSign * (hd - bevel);

      const cIdx = this._pushVert(g, [cx, cy, zFace], wn, cx * 0.25, cy * 0.25, (cx - minX) / spanX, (cy - minY) / spanY);
      const inRing = [];
      const outRing = [];
      for (let i = 0; i < poly.length; i++) {
        const [ix, iy] = insetPoly[i];
        const [ox, oy] = poly[i];
        inRing.push(this._pushVert(g, [ix, iy, zFace], wn, ix * 0.25, iy * 0.25, (ix - minX) / spanX, (iy - minY) / spanY));
        const bNorm = normalize3((ox - cx) * 0.35, (oy - cy) * 0.35, zSign);
        outRing.push(this._pushVert(g, [ox, oy, zRim], bNorm, ox * 0.25, oy * 0.25, (ox - minX) / spanX, (oy - minY) / spanY));
      }
      for (let i = 0; i < poly.length; i++) {
        const next = (i + 1) % poly.length;
        if (zSign > 0) {
          this._pushTri(g, cIdx, inRing[i], inRing[next]);
          this._pushTri(g, inRing[i], outRing[i], outRing[next]);
          this._pushTri(g, inRing[i], outRing[next], inRing[next]);
        } else {
          this._pushTri(g, cIdx, inRing[next], inRing[i]);
          this._pushTri(g, inRing[i], outRing[next], outRing[i]);
          this._pushTri(g, inRing[i], inRing[next], outRing[next]);
        }
      }
      this._endChart(chart);
    }

    // 2. 6 perimeter side walls (1 clean planar chart per edge -> zero sharp-corner bleeding!)
    const z0 = -(hd - bevel);
    const z1 = (hd - bevel);
    for (let i = 0; i < poly.length; i++) {
      const next = (i + 1) % poly.length;
      const [x0, y0] = poly[i];
      const [x1, y1] = poly[next];
      const ex = x1 - x0, ey = y1 - y0;
      const eLen = Math.hypot(ex, ey);
      // Outward normal for CCW polygon edge (ex, ey) is (ey, -ex, 0)
      const wn = normalize3(ey, -ex, 0);
      const sc = this._beginChart(groupKey, eLen, hd * 2, priority, receiveLM);
      const v0 = this._pushVert(g, [x0, y0, z0], wn, 0, 0, 0, 0);
      const v1 = this._pushVert(g, [x1, y1, z0], wn, eLen * 0.25, 0, 1, 0);
      const v2 = this._pushVert(g, [x1, y1, z1], wn, eLen * 0.25, (z1 - z0) * 0.25, 1, 1);
      const v3 = this._pushVert(g, [x0, y0, z1], wn, 0, (z1 - z0) * 0.25, 0, 1);
      this._pushTri(g, v0, v1, v2);
      this._pushTri(g, v0, v2, v3);
      this._endChart(sc);
    }
  }

  // Tapered vertical cylinder (for submerged dais disks & bronze pier collars)
  addCylinder(groupKey, m, rTop, rBot, height, segs = 32, priority = 0.5) {
    const g = this.groups[groupKey];
    const receiveLM = groupKey !== 'trim';
    const hh = height * 0.5;
    const avgR = (rTop + rBot) * 0.5;
    const slopeY = (rBot - rTop) / Math.max(height, 1e-4);

    // Side wall
    const wallChart = this._beginChart(groupKey, 2 * Math.PI * avgR, height, priority * 0.5, receiveLM);
    const botRow = [];
    const topRow = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = -Math.sin(a);
      const lu = i / segs;
      const wn = xformNorm(m, ca, slopeY, sa);
      botRow.push(this._pushVert(g, xformPt(m, rBot * ca, -hh, rBot * sa), wn, lu * 2 * Math.PI * avgR * 0.25, 0, lu, 0));
      topRow.push(this._pushVert(g, xformPt(m, rTop * ca,  hh, rTop * sa), wn, lu * 2 * Math.PI * avgR * 0.25, height * 0.25, lu, 1));
    }
    for (let i = 0; i < segs; i++) {
      this._pushTri(g, botRow[i], botRow[i + 1], topRow[i + 1]);
      this._pushTri(g, botRow[i], topRow[i + 1], topRow[i]);
    }
    this._endChart(wallChart);

    // Top cap
    const capChart = this._beginChart(groupKey, rTop * 2, rTop * 2, priority, receiveLM);
    const wnTop = xformNorm(m, 0, 1, 0);
    const cIdx = this._pushVert(g, xformPt(m, 0, hh, 0), wnTop, 0.5, 0.5, 0.5, 0.5);
    const rim = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = -Math.sin(a);
      rim.push(this._pushVert(g, xformPt(m, rTop * ca, hh, rTop * sa), wnTop, rTop * ca * 0.25, rTop * sa * 0.25, 0.5 + 0.5 * ca, 0.5 + 0.5 * sa));
    }
    for (let i = 0; i < segs; i++) {
      this._pushTri(g, cIdx, rim[i], rim[(i + 1) % segs]);
    }
    this._endChart(capChart);
  }

  // Torus ring lying flat in XZ plane (used for bronze oculus sun-rings & dais inlay)
  addHorizontalTorus(groupKey, m, majorR, minorR, radialSegs = 10, tubularSegs = 56) {
    const g = this.groups[groupKey];
    const grid = [];
    const cols = radialSegs + 1;
    for (let i = 0; i <= tubularSegs; i++) {
      const u = (i / tubularSegs) * Math.PI * 2;
      const cu = Math.cos(u), su = -Math.sin(u);
      for (let j = 0; j <= radialSegs; j++) {
        const v = (j / radialSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const r = majorR + minorR * cv;
        const px = r * cu;
        const py = minorR * sv;
        const pz = r * su;
        const wn = xformNorm(m, cv * cu, sv, cv * su);
        grid.push(this._pushVert(g, xformPt(m, px, py, pz), wn, i / tubularSegs, j / radialSegs, 0, 0));
      }
    }
    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = grid[i * cols + j];
        const b = grid[(i + 1) * cols + j];
        const c = grid[(i + 1) * cols + j + 1];
        const d = grid[i * cols + j + 1];
        this._pushTri(g, a, b, c);
        this._pushTri(g, a, c, d);
      }
    }
  }

  // Pack all lightmap charts into [0,1]^2 using binary-searched Shelf Packing with strict gutter padding!
  packAtlas(atlasSize = LIGHTMAP_SIZE, padPx = LIGHTMAP_PADDING_PX) {
    const charts = this.charts;
    if (charts.length === 0) {
      return { chartCount: 0, texelsPerMeter: 0, fillRatio: 0, atlasSize };
    }

    // Prepare chart items (prefer horizontal orientation W >= H for tight shelf packing)
    const items = charts.map((chart, id) => {
      const rot = chart.physH > chart.physW * 1.15;
      const wM = (rot ? chart.physH : chart.physW) * chart.priority;
      const hM = (rot ? chart.physW : chart.physH) * chart.priority;
      return { id, chart, rot, wM, hM };
    });

    // Sort descending by height (then width) for optimal shelf utilization
    items.sort((a, b) => (b.hM - a.hM) || (b.wM - a.wM));

    const tryPack = (scale) => {
      let curX = padPx;
      let curY = padPx;
      let shelfH = 0;
      const placements = new Array(items.length);

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const pw = Math.max(4, Math.min(atlasSize - padPx * 2, Math.ceil(it.wM * scale)));
        const ph = Math.max(4, Math.min(atlasSize - padPx * 2, Math.ceil(it.hM * scale)));

        if (curX + pw + padPx > atlasSize) {
          curX = padPx;
          curY += shelfH + padPx;
          shelfH = 0;
        }
        if (curY + ph + padPx > atlasSize) {
          return null;
        }
        placements[i] = { x: curX, y: curY, w: pw, h: ph };
        curX += pw + padPx;
        if (ph > shelfH) shelfH = ph;
      }
      return placements;
    };

    let lo = 0.25;
    let hi = 36.0;
    let bestPlacements = null;
    let bestScale = lo;

    for (let iter = 0; iter < 24; iter++) {
      const mid = (lo + hi) * 0.5;
      const res = tryPack(mid);
      if (res) {
        bestPlacements = res;
        bestScale = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    if (!bestPlacements) {
      bestPlacements = tryPack(0.1);
      bestScale = 0.1;
    }

    let usedTexels = 0;
    const invAtlas = 1.0 / atlasSize;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const pl = bestPlacements[i];
      usedTexels += pl.w * pl.h;

      // Inset by 0.5 texel on every side so hardware LinearFilter never leaks across chart borders!
      const u0 = (pl.x + 0.5) * invAtlas;
      const v0 = (pl.y + 0.5) * invAtlas;
      const uSpan = Math.max(0.5 * invAtlas, (pl.w - 1.0) * invAtlas);
      const vSpan = Math.max(0.5 * invAtlas, (pl.h - 1.0) * invAtlas);

      const g = this.groups[it.chart.groupKey];
      for (let v = it.chart.startVert; v < it.chart.endVert; v++) {
        const lu = g.uv2[v * 2];
        const lv = g.uv2[v * 2 + 1];
        if (it.rot) {
          g.uv2[v * 2]     = u0 + lv * uSpan;
          g.uv2[v * 2 + 1] = v0 + lu * vSpan;
        } else {
          g.uv2[v * 2]     = u0 + lu * uSpan;
          g.uv2[v * 2 + 1] = v0 + lv * vSpan;
        }
      }
    }

    return {
      chartCount: charts.length,
      texelsPerMeter: Number(bestScale.toFixed(2)),
      fillRatio: usedTexels / (atlasSize * atlasSize),
      atlasSize
    };
  }
}

// ============================================================================
// Main Shared Sanctum Cathedral Architecture Generator
// ============================================================================
export function buildSolsticeTempleGeometryData() {
  const b = new SolsticeMeshBuilder();

  const colliders = {
    cylinders: [], // { x, z, r, yMin, yMax }
    boxes: []      // { minX, maxX, minY, maxY, minZ, maxZ }
  };

  function addBoxCollider(cx, cy, cz, sx, sy, sz) {
    colliders.boxes.push({
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minY: cy - sy * 0.5,
      maxY: cy + sy * 0.5,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5
    });
  }

  function addCylinderCollider(x, z, r, yMin, yMax) {
    colliders.cylinders.push({ x, z, r, yMin, yMax });
  }

  const pillarFoamPositions = [];
  const oculusSpecs = [];

  // ------------------------------------------------------------------
  // 1. SUBMERGED BASIN FLOOR (y = -1.35) + Recessed Channel Plinths
  // ------------------------------------------------------------------
  b.addChamferedSlab('floor', composeMat4(0, -1.65, 0), 140, 0.6, 200, 0.08, 0.14, {
    py: 1.4, ny: 0.1, px: 0.15, nx: 0.15, pz: 0.15, nz: 0.15
  });

  for (const sx of [-1, 1]) {
    b.addChamferedSlab('floor', composeMat4(sx * 12.5, -1.02, 0), 4.2, 0.65, 132, 0.1, 0.2, {
      py: 1.2, ny: 0.1
    });
    b.addChamferedSlab('trim', composeMat4(sx * 9.8, -1.30, 0), 0.18, 0.08, 128, 0.02, 0.1);
  }

  for (let ring = 0; ring < 2; ring++) {
    const rad = 11.2 - ring * 2.6;
    b.addCylinder('floor', composeMat4(0, -1.18 + ring * 0.28, 0), rad, rad + 0.35, 0.34, 48, 0.32);
  }
  b.addHorizontalTorus('trim', composeMat4(0, -0.74, 0), 8.5, 0.07, 8, 56);

  // ------------------------------------------------------------------
  // 2. MONUMENTAL FLUTED COLONNADE PIERS WITH STEPPED PLINTHS & CHISELED CAPITALS
  // ------------------------------------------------------------------
  const innerPierZs = [-52, -38, -24, -10, 10, 24, 38, 52];

  // Shared classical-brutalist attic base profile (y = 0.80..1.45, 1 UV2 chart per pier)
  const atticBasePts = [
    [1.10, 0.80],
    [1.48, 0.80],
    [1.48, 0.92],
    [1.42, 0.99],
    [1.30, 1.04],
    [1.28, 1.16],
    [1.37, 1.22],
    [1.37, 1.31],
    [1.25, 1.38],
    [1.23, 1.45],
    [1.10, 1.45]
  ];

  // Shared chiseled flared Doric/brutalist echinus capital profile (y = 19.66..20.60)
  const echinusCapitalPts = [
    [1.10, 19.66],
    [1.25, 19.66],
    [1.28, 19.80],
    [1.23, 19.86],
    [1.34, 19.95],
    [1.36, 20.05],
    [1.49, 20.20],
    [1.52, 20.32],
    [1.66, 20.46],
    [1.68, 20.60],
    [1.10, 20.60]
  ];

  // Helper: Multi-part weathered architectural stone bench (2 recessed legs + cantilevered beveled seat)
  function addWeatheredBench(cx, baseY, cz, axisZ = true, prio = 0.72) {
    const legH = 0.42;
    const seatH = 0.20;
    const legY = baseY + legH * 0.5;
    const seatY = baseY + legH + seatH * 0.5;
    if (axisZ) {
      for (const dz of [-0.94, 0.94]) {
        b.addChamferedSlab('concrete', composeMat4(cx, legY, cz + dz), 0.62, legH, 0.34, 0.04, prio * 0.7, null, { ny: true, py: true });
      }
      b.addChamferedSlab('concrete', composeMat4(cx, seatY, cz), 0.86, seatH, 2.86, 0.045, prio, { py: 1.15, ny: 0.55 });
    } else {
      for (const dx of [-0.94, 0.94]) {
        b.addChamferedSlab('concrete', composeMat4(cx + dx, legY, cz), 0.34, legH, 0.62, 0.04, prio * 0.7, null, { ny: true, py: true });
      }
      b.addChamferedSlab('concrete', composeMat4(cx, seatY, cz), 2.86, seatH, 0.86, 0.045, prio, { py: 1.15, ny: 0.55 });
    }
  }

  for (const sx of [-1, 1]) {
    const px = sx * 12.5;
    for (const pz of innerPierZs) {
      // Tier 1: Submerged broad masonry footing block (y = -1.38..-0.54)
      b.addChamferedSlab('concrete', composeMat4(px, -0.96, pz), 3.86, 0.84, 3.86, 0.10, 0.34, { ny: 0.1 }, { ny: true });
      // Tier 2: Water-breaking lower stepped plinth dado (y = -0.515..+0.365 — stands 2.5cm proud of +0.34m walkway to eliminate coplanar z-fighting!)
      b.addChamferedSlab('concrete', composeMat4(px, -0.075, pz), 3.36, 0.88, 3.36, 0.10, 0.88, { ny: 0.1 }, { ny: true });

      // Procedural pier shaft, attic base & Doric capital replaced at runtime by Blender 4.5 24-fluted Corinthian columns
      // (retained in UV2 atlas chart packing so existing pre-baked C++ 3-bounce GI lightmap stays 100% aligned!)
      b.beginReplaceable();
      // Tier 3: Upper stepped architectural plinth pedestal (y = +0.34..+0.82)
      b.addChamferedSlab('concrete', composeMat4(px, 0.58, pz), 2.86, 0.48, 2.86, 0.09, 0.92, { py: 1.05 }, { ny: true });
      // Tier 4: Molded classical-brutalist attic base collar (y = 0.80..1.45, 1 chart)
      b.addLatheProfile('concrete', composeMat4(px, 0, pz), atticBasePts, 28, 0.78);
      // Recessed inlaid bronze base astragal ring
      b.addHorizontalTorus('trim', composeMat4(px, 1.44, pz), 1.21, 0.055, 6, 24);
      // Subtle bronze plinth reveal collar at top of Tier 2 dado
      b.addChamferedSlab('trim', composeMat4(px, 0.345, pz), 3.04, 0.05, 3.04, 0.015, 0.1, null, { ny: true });

      // Monumental 12-flute shaft rising cleanly to capital necking (y = 1.40..19.70)
      b.addFlutedPier('concrete', composeMat4(px, 1.40, pz), 1.18, 18.32, 12, 0.115, 1.05);

      // Chiseled Capital Assembly (y = 19.66..21.82):
      // 1. Bronze necking astragal ring
      b.addHorizontalTorus('trim', composeMat4(px, 19.70, pz), 1.21, 0.055, 6, 24);
      // 2. Flared stepped Doric/brutalist echinus collar (1 chart)
      b.addLatheProfile('concrete', composeMat4(px, 0, pz), echinusCapitalPts, 28, 0.74);
      // 3. Lower carved abacus frieze block (y = 20.56..21.00)
      b.addChamferedSlab('concrete', composeMat4(px, 20.78, pz), 3.28, 0.44, 3.28, 0.09, 0.66, { ny: 0.85 }, { py: true });
      // 4. Recessed bronze shadow-reveal necking band
      b.addChamferedSlab('trim', composeMat4(px, 21.06, pz), 3.04, 0.16, 3.04, 0.02, 0.1);
      // 5. Monumental cantilevered upper abacus / impost block (y = 21.14..21.82)
      b.addChamferedSlab('concrete', composeMat4(px, 21.48, pz), 3.88, 0.68, 3.88, 0.12, 0.72, { ny: 0.90 }, { py: true });
      // 6. Chiseled stepped nave & aisle corbel brackets supporting the upper abacus overhang
      for (const dirX of [-1, 1]) {
        const skipBack = dirX > 0 ? { py: true, nx: true } : { py: true, px: true };
        b.addChamferedSlab(
          'concrete',
          composeMat4(px + dirX * 1.66, 20.88, pz),
          0.56, 0.66, 0.92, 0.07, 0.42,
          { ny: 0.85 },
          skipBack
        );
      }
      b.endReplaceable();

      addCylinderCollider(px, pz, 1.48, -1.4, 22.5);
      pillarFoamPositions.push([px, pz, 1.88]);
    }

    // Stepped Inner Colonnade Walkways linking piers (open flooded water channels at central nave z in [-8.2..8.2])
    for (const seg of [{ z1: -53.8, z2: -8.3 }, { z1: 8.3, z2: 53.8 }]) {
      const len = seg.z2 - seg.z1;
      const cz = (seg.z1 + seg.z2) * 0.5;
      // Lower wet masonry curb step (top at y = +0.10m)
      b.addChamferedSlab('concrete', composeMat4(sx * 12.15, -0.62, cz), 3.72, 1.44, len, 0.06, 0.56, { py: 1.05 }, { ny: true });
      // Upper dry stone promenade slab (top at y = +0.34m)
      b.addChamferedSlab('concrete', composeMat4(sx * 12.50, 0.21, cz), 2.72, 0.26, len, 0.05, 0.64, { py: 1.15 }, { ny: true });
      // Recessed perimeter bronze drainage runnel flush along inner walkway lip
      b.addChamferedSlab('trim', composeMat4(sx * 11.34, 0.345, cz), 0.12, 0.03, len - 0.8, 0.01, 0.1);
      for (let gz = seg.z1 + 3.0; gz <= seg.z2 - 3.0; gz += 5.5) {
        b.addChamferedSlab('trim', composeMat4(sx * 11.34, 0.352, gz), 0.16, 0.02, 0.45, 0.008, 0.1);
      }
      addBoxCollider(sx * 12.15, -0.45, cz, 3.75, 1.66, len);
    }

    // Weathered Stone Bench Blocks positioned along inner colonnade walkways between piers
    // (z = +-17, +-31 bays are cleared at runtime for museum-grade Classical Marble Oracle Statues!)
    for (const bz of [-45, -31, -17, 17, 31, 45]) {
      const statueBay = Math.abs(bz) === 17 || Math.abs(bz) === 31;
      if (statueBay) b.beginReplaceable();
      addWeatheredBench(sx * 12.12, 0.34, bz, true, 0.68);
      if (statueBay) b.endReplaceable();
    }

    // Continuous monumental longitudinal architrave beam atop inner colonnade
    b.addChamferedSlab('concrete', composeMat4(px, 21.8, 0), 3.1, 2.2, 126, 0.16, 0.68, { py: 0.18 }, { py: true });
    addBoxCollider(px, 21.8, 0, 3.2, 2.4, 126);

    // Monumental upper nave clerestory concrete walls (y = 10.6..21.4) with deep rhythmic light slits!
    const clerestoryBays = [-59, -45, -31, -17, 0, 17, 31, 45, 59];
    for (const cz of clerestoryBays) {
      if (sx > 0 && cz >= -18 && cz <= 2) continue;
      const bayWidth = cz === 0 ? 15.6 : 10.2;
      b.addChamferedSlab('concrete', composeMat4(px + sx * 0.35, 15.8, cz), 1.5, 10.4, bayWidth, 0.12, 0.82, {
        py: 0.2, ny: 0.85
      }, { py: true });
      addBoxCollider(px + sx * 0.35, 15.8, cz, 1.7, 10.6, bayWidth);
    }

    // Side-aisle lower vault soffit deck (deep shadowed crypt tunnels x in [13.5..23.5], y = 9.4)
    const aisleRoofSegments = sx > 0
      ? [
          { z1: -62, z2: -20 },
          { z1: 4, z2: 62 }
        ]
      : [
          { z1: -62, z2: 62 }
        ];
    for (const seg of aisleRoofSegments) {
      const len = seg.z2 - seg.z1;
      const cz = (seg.z1 + seg.z2) * 0.5;
      b.addChamferedSlab('concrete', composeMat4(sx * 18.2, 9.65, cz), 10.6, 1.35, len, 0.12, 0.72, {
        ny: 1.2, py: 0.25
      });
      addBoxCollider(sx * 18.2, 9.65, cz, 10.6, 1.4, len);
    }

    // Heavy transverse crypt vault ribs along the flooded side aisles
    const ribZs = [-52, -38, -24, 10, 24, 38, 52];
    for (const rz of ribZs) {
      b.addChamferedSlab('concrete', composeMat4(sx * 18.0, 8.6, rz), 9.2, 1.15, 1.05, 0.1, 0.72, null, { py: true });
    }

    // Stepped Outer Side-Aisle Walkway & Recessed Bronze Wall Drainage Channel (x = +-21.9)
    b.addChamferedSlab('concrete', composeMat4(sx * 21.85, -0.60, 0), 2.30, 1.44, 122, 0.06, 0.44, { py: 0.95 }, { ny: true });
    b.addChamferedSlab('concrete', composeMat4(sx * 22.20, 0.24, 0), 1.65, 0.30, 122, 0.05, 0.48, { py: 1.05 }, { ny: true });
    b.addChamferedSlab('trim', composeMat4(sx * 21.52, 0.395, 0), 0.11, 0.03, 120, 0.01, 0.1);
    addBoxCollider(sx * 21.9, -0.45, 0, 2.3, 1.68, 122);

    // Outer Perimeter Colonnade & Slotted Brise-Soleil Brutalist Wall (x = +-23.6)
    for (let z = -60; z <= 60; z += 10) {
      b.addChamferedSlab('concrete', composeMat4(sx * 23.6, -0.35, z), 2.4, 2.1, 4.9, 0.14, 0.50, null, { ny: true });
      b.addChamferedSlab('concrete', composeMat4(sx * 23.6, 9.8, z), 1.85, 19.5, 4.4, 0.12, 0.54, {
        py: 0.15,
        px: sx < 0 ? 1.1 : 0.35,
        nx: sx > 0 ? 1.1 : 0.35
      }, { ny: true });
      pillarFoamPositions.push([sx * 23.6, z, 1.85]);
    }

    // Recessed Stone Wall Alcoves in alternating outer wall bays (leaving z = +-15, +-35, +-55 open light slits!)
    const alcoveZs = [-45, -25, -5, 5, 25, 45];
    const skipOuterBack = sx > 0 ? { px: true, ny: true } : { nx: true, ny: true };
    for (const az of alcoveZs) {
      // Deep recessed stone alcove back wall
      b.addChamferedSlab('concrete', composeMat4(sx * 24.85, 4.4, az), 0.85, 9.2, 6.2, 0.08, 0.52, null, skipOuterBack);
      // Carved stone alcove offering sill / altar ledge
      b.addChamferedSlab('concrete', composeMat4(sx * 23.80, 0.92, az), 1.45, 1.10, 5.2, 0.07, 0.56, { py: 1.1 }, { ny: true });
      // Cantilevered stepped alcove lintel hood overhead
      b.addChamferedSlab('concrete', composeMat4(sx * 23.62, 6.85, az), 2.05, 0.78, 5.65, 0.08, 0.54, { ny: 0.95 });
      // Subtle bronze lintel reveal trim inside each recessed alcove
      b.addChamferedSlab('trim', composeMat4(sx * 23.22, 6.44, az), 0.12, 0.08, 5.2, 0.015, 0.1);
    }
    // Weathered stone benches nestled inside selected outer wall alcoves
    for (const abz of [-25, 5, 25]) {
      addWeatheredBench(sx * 22.25, 0.39, abz, true, 0.56);
    }

    b.addChamferedSlab('concrete', composeMat4(sx * 23.6, 20.6, 0), 2.1, 3.0, 134, 0.14, 0.38, { py: 0.15 }, { py: true });
    addBoxCollider(sx * 23.6, 10.5, 0, 2.2, 24.0, 136);
  }

  // ------------------------------------------------------------------
  // 3. COFFERED ROOF VAULT WITH RADIAL BRONZE SKYLIGHT LOUVER RINGS & DRAINAGE CHANNELS
  // ------------------------------------------------------------------
  const roofBays = [
    { z: 0,   len: 32, oculusR: 7.4, vanes: 18 },  // Grand Central Solstice Oculus
    { z: -34, len: 36, oculusR: 5.1, vanes: 14 },  // North Nave Oculus
    { z: 34,  len: 36, oculusR: 5.1, vanes: 14 }   // South Nave Oculus
  ];

  function addBronzeOculusLouverAssembly(cz, oculusR, vaneCount) {
    // Outer lower bronze bezel ring + upper drip-flange ring
    b.addHorizontalTorus('trim', composeMat4(0, 21.62, cz), oculusR - 0.06, 0.13, 8, 44);
    b.addHorizontalTorus('trim', composeMat4(0, 22.92, cz), oculusR - 0.04, 0.095, 6, 36);
    // Concentric inner bronze louver tension ring (preserves wide open central 74% sky & sunbeam!)
    const innerR = oculusR * 0.74;
    b.addHorizontalTorus('trim', composeMat4(0, 22.22, cz), innerR, 0.095, 8, 40);
    // Radial beveled bronze skylight louver vanes (cast authentic radial shadows in C++ GI bake!)
    const vaneLen = (oculusR - 0.06) - innerR;
    const midR = (innerR + (oculusR - 0.06)) * 0.5;
    for (let v = 0; v < vaneCount; v++) {
      const a = (v / vaneCount) * Math.PI * 2;
      const vx = Math.cos(a) * midR;
      const vz = cz - Math.sin(a) * midR;
      b.addChamferedSlab(
        'trim',
        composeMat4RadialTilt(vx, 22.22, vz, a, 0.42),
        vaneLen, 0.40, 0.075, 0.02, 0.1
      );
    }
    // 4 Cardinal bronze oculus rainwater drainage scupper spouts along the concrete drip channel
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5 + Math.PI * 0.25;
      const sx = Math.cos(a) * (oculusR + 0.12);
      const sz = cz - Math.sin(a) * (oculusR + 0.12);
      b.addChamferedSlab(
        'trim',
        composeMat4RadialTilt(sx, 21.48, sz, a, 0.0),
        0.58, 0.14, 0.24, 0.02, 0.1
      );
    }
  }

  for (const bay of roofBays) {
    b.addOculusRoofBay('concrete', composeMat4(0, 21.8, bay.z), 24.6, bay.len, 1.75, bay.oculusR, 44, 0.82);
    b.addOculusCollar('concrete', composeMat4(0, 21.45, bay.z), bay.oculusR, 2.15, 48, 0.78);
    addBronzeOculusLouverAssembly(bay.z, bay.oculusR, bay.vanes);
    oculusSpecs.push({ x: 0, y: 22.0, z: bay.z, radius: bay.oculusR });
  }

  for (const sz of [-1, 1]) {
    const oz = sz * 59.5;
    b.addOculusRoofBay('concrete', composeMat4(0, 21.8, oz), 24.6, 15.0, 1.75, 3.2, 32, 0.66);
    b.addOculusCollar('concrete', composeMat4(0, 21.45, oz), 3.2, 1.95, 32, 0.58);
    addBronzeOculusLouverAssembly(oz, 3.2, 10);
    oculusSpecs.push({ x: 0, y: 22.0, z: oz, radius: 3.2 });
  }

  for (const rz of [-52, -17, 17, 52]) {
    b.addChamferedSlab('concrete', composeMat4(0, 21.2, rz), 23.5, 2.2, 1.85, 0.14, 0.76, { py: 0.18 }, { py: true });
  }

  // Twin Cantilevered Brutalist Viewing Balconies at z = +-22
  // (Wrapped in beginReplaceable so UV2 atlas remains bit-identical while floating slabs vanish cleanly at runtime!)
  b.beginReplaceable();
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      b.addChamferedSlab('concrete', composeMat4(sx * 8.6, 10.6, sz * 22), 7.2, 1.05, 3.6, 0.12, 0.94);
      b.addChamferedSlab('trim', composeMat4(sx * 8.6, 11.45, sz * 22 - sz * 1.65), 6.8, 0.1, 0.1, 0.02, 0.1);
    }
  }
  b.endReplaceable();

  // ------------------------------------------------------------------
  // 4. CENTRAL TRIUMPHAL SANCTUARY ARCHWAY BASE + STEPPED TERRACE PLINTH (x = 0, z = 0)
  // (Leaning brutalist trapezoids & bare lintel replaced cleanly by Classical Fluted Gate Pylons + Dentil Entablature!)
  // ------------------------------------------------------------------
  for (const sx of [-1, 1]) {
    b.beginReplaceable();
    b.addMonolithBlade('concrete', sx, 1.25);
    b.endReplaceable();
    // Stepped water-breaking foundation plinth terrace grounding each classical pylon (keeps center gap clear!)
    b.addChamferedSlab('concrete', composeMat4(sx * 5.25, -0.35, 0), 4.35, 1.10, 6.40, 0.10, 0.85, { py: 1.05 }, { ny: true });
    b.addChamferedSlab('concrete', composeMat4(sx * 5.20, 0.34, 0), 3.78, 0.32, 5.68, 0.08, 0.88, { py: 1.05 }, { ny: true });
    addBoxCollider(sx * 5.35, 4.9, 0, 3.1, 11.6, 5.2);
    pillarFoamPositions.push([sx * 5.2, 0.0, 2.65]);
    b.beginReplaceable();
    b.addChamferedSlab('trim', composeMat4(sx * 3.45, 4.4, 0), 0.12, 8.8, 0.24, 0.02, 0.1);
    b.endReplaceable();
  }
  b.beginReplaceable();
  b.addChamferedSlab('concrete', composeMat4(0, 10.65, 0), 10.8, 1.15, 4.4, 0.14, 1.15);
  b.endReplaceable();
  addBoxCollider(0, 10.75, 0, 13.8, 1.65, 4.8);

  // ------------------------------------------------------------------
  // 5. FALLEN CARVED CORNICE RUBBLE CHUNKS & BROKEN FLUTED DRUMS ALONG WATER EDGES
  // ------------------------------------------------------------------
  // Placed strictly along walkway/pier margins (|x| >= 8.6 in nave, keeping all 10 FPV gates 100% unobstructed!)
  function addFallenCorniceChunk(x, y, z, rx, ry, rz, scale = 1.0) {
    // 3-tiered stepped architectural cornice molding chunk tilted partially into the water
    const mBase = composeMat4(x, y, z, rx, ry, rz, 1, 1, 1);
    const w = 1.85 * scale, h = 0.56 * scale, d = 1.12 * scale;
    b.addChamferedSlab('concrete', mBase, w, h, d, 0.06 * scale, 0.62);
    // Offset upper cantilevered cornice crown along rotated local +Y
    const offCrown = xformPt(mBase, 0, 0.38 * scale, 0.08 * scale);
    b.addChamferedSlab('concrete', composeMat4(offCrown[0], offCrown[1], offCrown[2], rx, ry, rz), w * 1.14, 0.28 * scale, d * 1.18, 0.05 * scale, 0.62);
    pillarFoamPositions.push([x, z, 1.15 * scale]);
  }

  function addFallenFlutedDrum(x, y, z, rx, ry, rz, radius = 0.86, length = 1.65) {
    const m = composeMat4(x, y, z, rx, ry, rz);
    b.addFlutedPier('concrete', m, radius, length, 12, 0.085, 0.58);
    pillarFoamPositions.push([x, z, radius * 1.25]);
  }

  // Hero foreground & midground nave rubble (replaced at runtime by Blender 4.5 broken Corinthian columns & travertine slabs!)
  b.beginReplaceable();
  addFallenCorniceChunk(-9.45, 0.14, 20.6, 0.24, 0.52, -0.34, 1.08);
  b.addChamferedSlab('concrete', composeMat4(-8.55, 0.02, 18.8, 0.32, 1.12, 0.18), 0.92, 0.48, 0.74, 0.06, 0.48);
  b.addChamferedSlab('concrete', composeMat4(-9.85, 0.18, 22.3, -0.18, 0.35, 0.22), 0.78, 0.44, 0.66, 0.05, 0.45);

  addFallenFlutedDrum(9.45, -0.12, 16.2, 1.44, 0.48, 0.22, 0.84, 1.78);
  b.addChamferedSlab('concrete', composeMat4(8.75, 0.04, 14.3, -0.26, -0.62, 0.30), 1.05, 0.52, 0.82, 0.06, 0.50);

  // Mid-nave & central sanctuary margin rubble
  addFallenCorniceChunk(-9.25, 0.06, 5.8, -0.22, -0.44, 0.32, 0.96);
  addFallenCorniceChunk(9.10, 0.10, -6.2, 0.28, 2.35, -0.26, 1.02);
  b.addChamferedSlab('concrete', composeMat4(8.45, -0.02, -4.4, 0.16, 0.85, -0.28), 0.84, 0.42, 0.68, 0.05, 0.44);

  // North nave margin rubble
  addFallenFlutedDrum(-9.60, -0.10, -17.4, 1.48, -0.58, -0.18, 0.82, 1.72);
  addFallenCorniceChunk(9.45, 0.12, -28.8, 0.22, 1.18, 0.30, 0.98);

  // South launch corridor margin rubble
  addFallenCorniceChunk(-9.35, 0.12, 32.6, -0.24, 0.68, -0.28, 1.00);
  addFallenFlutedDrum(9.55, -0.14, 35.2, 1.42, -0.36, 0.24, 0.84, 1.65);

  // Side-aisle pier-edge weathered chunks (hug inner piers, well clear of aisle gates at x = +-17.8)
  addFallenCorniceChunk(-14.9, 0.06, 15.6, 0.26, 0.92, -0.22, 0.86);
  addFallenCorniceChunk(14.9, 0.08, -14.8, -0.22, -0.82, 0.26, 0.86);

  // Portal abutment edge shards
  b.addChamferedSlab('concrete', composeMat4(-10.4, 0.12, 57.6, 0.18, 0.42, -0.26), 1.35, 0.62, 0.98, 0.07, 0.48);
  b.addChamferedSlab('concrete', composeMat4(10.4, 0.10, -57.6, -0.20, -0.54, 0.24), 1.35, 0.62, 0.98, 0.07, 0.48);
  b.endReplaceable();

  // ------------------------------------------------------------------
  // 6. NORTH & SOUTH MONUMENTAL TRIUMPHAL ARCHWAYS + RECESSED NICHE ALCOVES + FLOODED APSES
  // ------------------------------------------------------------------
  for (const sz of [-1, 1]) {
    const pz = sz * 64.0;
    b.addArchedPortalWall('concrete', composeMat4(0, -1.2, pz), 24.0, 22.8, 2.8, 6.2, 6.8, 6.2, 28, 0.84);

    // Recessed architectural niche frames on the inner nave-facing portal abutments
    const innerZ = pz - sz * 1.48;
    const skipPortalBack = sz > 0 ? { pz: true } : { nz: true };
    for (const sx of [-1, 1]) {
      const nx = sx * 9.25;
      // Niche sill & cornice hood
      b.addChamferedSlab('concrete', composeMat4(nx, 1.05, innerZ - sz * 0.22), 3.4, 0.42, 0.72, 0.05, 0.52, null, skipPortalBack);
      b.addChamferedSlab('concrete', composeMat4(nx, 6.45, innerZ - sz * 0.26), 3.6, 0.56, 0.82, 0.06, 0.52, null, skipPortalBack);
      // Flanking niche jamb pilasters
      for (const ox of [-1.45, 1.45]) {
        b.addChamferedSlab('concrete', composeMat4(nx + ox, 3.75, innerZ - sz * 0.16), 0.42, 5.1, 0.52, 0.04, 0.46, null, skipPortalBack);
      }
      b.addChamferedSlab('trim', composeMat4(nx, 1.29, innerZ - sz * 0.28), 2.8, 0.06, 0.12, 0.015, 0.1);
    }

    addBoxCollider(-9.3, 10.5, pz, 5.4, 23.0, 3.0);
    addBoxCollider(9.3, 10.5, pz, 5.4, 23.0, 3.0);
    addBoxCollider(0, 18.2, pz, 13.0, 8.8, 3.0);

    for (const sx of [-1, 1]) {
      b.beginReplaceable();
      b.addChamferedSlab('concrete', composeMat4(sx * 14.5, 6.2, sz * 76.5, 0, sx * 0.25, 0), 2.6, 14.5, 2.6, 0.15, 0.52, {
        py: 0.16
      }, { ny: true });
      b.endReplaceable();
      addCylinderCollider(sx * 14.5, sz * 76.5, 1.7, -1.4, 14.0);
      pillarFoamPositions.push([sx * 14.5, sz * 76.5, 1.9]);
    }

    for (let k = -3; k <= 3; k++) {
      const angle = k * 0.24;
      const ax = Math.sin(angle) * 26.0;
      const az = sz * (66.0 + Math.cos(angle) * 19.5);
      b.addChamferedSlab('concrete', composeMat4(ax, 7.8, az, 0, -angle * sz, 0), 2.4, 18.0, 2.4, 0.14, 0.44, {
        py: 0.15
      }, { ny: true });
      addCylinderCollider(ax, az, 1.6, -1.4, 17.5);
      pillarFoamPositions.push([ax, az, 1.7]);
    }
  }

  // Outer distant monumental horizon monoliths standing in outer mirror water
  const distantMonoliths = [
    [-46, -34, 4.2, 24.0, 4.2],
    [46,  -28, 4.2, 26.0, 4.2],
    [-48,  26, 3.8, 20.0, 3.8],
    [48,   32, 4.5, 22.0, 4.5],
    [-38, -82, 5.0, 28.0, 3.5],
    [38,   82, 5.0, 28.0, 3.5]
  ];
  for (const [mx, mz, mw, mh, md] of distantMonoliths) {
    b.addChamferedSlab('concrete', composeMat4(mx, mh * 0.5 - 1.5, mz), mw, mh, md, 0.2, 0.24, {
      py: 0.12
    }, { ny: true });
  }

  // Pack all non-overlapping UV2 charts into 1024x1024 lightmap atlas
  const atlasStats = b.packAtlas(LIGHTMAP_SIZE, LIGHTMAP_PADDING_PX);

  const groups = {};
  for (const [key, g] of Object.entries(b.groups)) {
    const filteredIdx = [];
    const triCount = g.replacedMask.length;
    for (let t = 0; t < triCount; t++) {
      if (g.replacedMask[t] === 0) {
        filteredIdx.push(g.idx[t * 3], g.idx[t * 3 + 1], g.idx[t * 3 + 2]);
      }
    }
    groups[key] = {
      positions: new Float32Array(g.pos),
      normals: new Float32Array(g.norm),
      uvs: new Float32Array(g.uv),
      uv2s: new Float32Array(g.uv2),
      indices: new Uint32Array(g.idx),
      filteredIndices: new Uint32Array(filteredIdx)
    };
  }

  return {
    groups,
    colliders,
    pillarFoamPositions,
    oculusSpecs,
    atlasStats
  };
}
