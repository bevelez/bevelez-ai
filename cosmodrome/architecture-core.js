// cosmodrome/architecture-core.js — Pure-JS Watertight Brutalist Assembly Hangar Geometry & UV2 Atlas
// Zero Three.js dependency: runs identically in Apple JSC (bake-gi-v2.mjs) AND Browser (architecture.js)!
// Generates:
//   - 25.6m x 17.6m x 48.0m monumental Baikonur MIK-112 brutalist concrete assembly hangar
//   - 7 soaring ribbed concrete portal frames on exact 8.000m pitch (matching hangar_catwalk_truss.glb)
//   - Recessed flooded flame trench with exhaust deflector ramp, transporter rails & beveled hazard curbing
//   - 3 concrete & riveted-steel booster assembly cradles straddling the flame trench (hugging the 24m booster!)
//   - Shattered East-central roof skylight bays with jagged concrete lips & twisted broken steel roof purlins
//   - Towering twin North riveted-steel blast doors with recessed portal & weathered stencil header
//   - Overhead Soviet safety-orange bridge crane double box-girder & central hoist trolley
//   - South mezzanine observation control gallery (encloses hangar solidly for authentic 5-bounce GI!)
//   - Clean 2048x2048 MaxRects UV2 lightmap atlas (packUV2Atlas) on all visible interior architecture.

import { COSMODROME_LAYOUT } from './layout.js';
import {
  packUV2Atlas,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
} from '../tools/gi-baker/scene_writer_v2.js';

class MeshBuilder {
  constructor(name, matKey, opts = {}) {
    this.name = name;
    this.matKey = matKey;
    this.albedo = opts.albedo ?? [0.46, 0.45, 0.43];
    this.emissive = opts.emissive ?? [0, 0, 0];
    this.flags = opts.flags ?? (GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP);
    this.uvScale = opts.uvScale ?? 1.0;
    this.roundEdge = opts.roundEdge ?? true;
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.idx = [];
    this.postAtlasOps = [];
  }

  recordPostOp(fn, adjust) {
    const startTri = this.idx.length / 3;
    fn();
    const endTri = this.idx.length / 3;
    if (endTri > startTri) {
      this.postAtlasOps.push({ startTri, endTri, adjust });
    }
  }

  addQuad(v0, v1, v2, v3, uv0, uv1, uv2, uv3, flip = false) {
    const base = this.pos.length / 3;
    const e1x = v1[0] - v0[0], e1y = v1[1] - v0[1], e1z = v1[2] - v0[2];
    const e2x = v2[0] - v0[0], e2y = v2[1] - v0[1], e2z = v2[2] - v0[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }

    const verts = [v0, v1, v2, v3];
    const uvs = [uv0, uv1, uv2, uv3];
    for (let i = 0; i < 4; i++) {
      this.pos.push(verts[i][0], verts[i][1], verts[i][2]);
      this.nrm.push(nx, ny, nz);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
    if (!flip) {
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    } else {
      this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }

  addTri(v0, v1, v2, uv0, uv1, uv2, flip = false) {
    const base = this.pos.length / 3;
    const e1x = v1[0] - v0[0], e1y = v1[1] - v0[1], e1z = v1[2] - v0[2];
    const e2x = v2[0] - v0[0], e2y = v2[1] - v0[1], e2z = v2[2] - v0[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }

    const verts = [v0, v1, v2];
    const uvs = [uv0, uv1, uv2];
    for (let i = 0; i < 3; i++) {
      this.pos.push(verts[i][0], verts[i][1], verts[i][2]);
      this.nrm.push(nx, ny, nz);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
    if (!flip) this.idx.push(base, base + 1, base + 2);
    else this.idx.push(base, base + 2, base + 1);
  }

  // Axis-aligned metric block (skipFaces bitmask: 1=+X, 2=-X, 4=+Y, 8=-Y, 16=+Z, 32=-Z)
  addBox(x0, y0, z0, x1, y1, z1, uvTile = 3.2, skipFaces = 0) {
    if (x1 <= x0 + 1e-5 || y1 <= y0 + 1e-5 || z1 <= z0 + 1e-5) return;
    const s = 1.0 / uvTile;
    // +Z front
    if (!(skipFaces & 16)) {
      this.addQuad(
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
        [x0 * s, y0 * s], [x1 * s, y0 * s], [x1 * s, y1 * s], [x0 * s, y1 * s]
      );
    }
    // -Z back
    if (!(skipFaces & 32)) {
      this.addQuad(
        [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
        [-x1 * s, y0 * s], [-x0 * s, y0 * s], [-x0 * s, y1 * s], [-x1 * s, y1 * s]
      );
    }
    // +X right
    if (!(skipFaces & 1)) {
      this.addQuad(
        [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
        [-z1 * s, y0 * s], [-z0 * s, y0 * s], [-z0 * s, y1 * s], [-z1 * s, y1 * s]
      );
    }
    // -X left
    if (!(skipFaces & 2)) {
      this.addQuad(
        [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
        [z0 * s, y0 * s], [z1 * s, y0 * s], [z1 * s, y1 * s], [z0 * s, y1 * s]
      );
    }
    // +Y top
    if (!(skipFaces & 4)) {
      this.addQuad(
        [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0],
        [x0 * s, -z1 * s], [x1 * s, -z1 * s], [x1 * s, -z0 * s], [x0 * s, -z0 * s]
      );
    }
    // -Y bottom
    if (!(skipFaces & 8)) {
      this.addQuad(
        [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
        [x0 * s, z0 * s], [x1 * s, z0 * s], [x1 * s, z1 * s], [x0 * s, z1 * s]
      );
    }
  }

  // Arbitrary extruded 2D profile in XY swept from z0 to z1 (profile points in CCW order!)
  addProfileZ(ptsXY, z0, z1, uvTile = 3.0, skipCaps = 0) {
    const n = ptsXY.length;
    const s = 1.0 / uvTile;
    // Extruded perimeter sides
    let perim = 0;
    for (let i = 0; i < n; i++) {
      const a = ptsXY[i];
      const b = ptsXY[(i + 1) % n];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (seg < 1e-5) continue;
      // CCW in XY: a->b crossed with (0,0,+1) points OUTWARD
      this.addQuad(
        [a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0], [a[0], a[1], z0],
        [perim * s, z1 * s], [(perim + seg) * s, z1 * s], [(perim + seg) * s, z0 * s], [perim * s, z0 * s]
      );
      perim += seg;
    }
    // Convex fan caps (use for convex haunches, corbels, cradle segments)
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { cx += ptsXY[i][0]; cy += ptsXY[i][1]; }
    cx /= n; cy /= n;
    if (!(skipCaps & 1)) {
      // +Z cap
      for (let i = 0; i < n; i++) {
        const a = ptsXY[i], b = ptsXY[(i + 1) % n];
        this.addTri(
          [cx, cy, z1], [a[0], a[1], z1], [b[0], b[1], z1],
          [cx * s, cy * s], [a[0] * s, a[1] * s], [b[0] * s, b[1] * s]
        );
      }
    }
    if (!(skipCaps & 2)) {
      // -Z cap
      for (let i = 0; i < n; i++) {
        const a = ptsXY[i], b = ptsXY[(i + 1) % n];
        this.addTri(
          [cx, cy, z0], [b[0], b[1], z0], [a[0], a[1], z0],
          [-cx * s, cy * s], [-b[0] * s, b[1] * s], [-a[0] * s, a[1] * s]
        );
      }
    }
  }

  // Rotated / angled steel beam from point A to point B (rectangular section width x height)
  addBeam(a, b, width, height, uvTile = 2.0) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const fx = dx / len, fy = dy / len, fz = dz / len;
    const refX = Math.abs(fy) < 0.92 ? 0 : 1;
    const refY = Math.abs(fy) < 0.92 ? 1 : 0;
    const refZ = 0;
    // right = normalize(cross(fwd, ref))
    let rx = fy * refZ - fz * refY;
    let ry = fz * refX - fx * refZ;
    let rz = fx * refY - fy * refX;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    // up = cross(right, fwd)
    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;

    const hw = width * 0.5, hh = height * 0.5;
    const pt = (o, sx, sy) => [
      o[0] + rx * sx + ux * sy,
      o[1] + ry * sx + uy * sy,
      o[2] + rz * sx + uz * sy,
    ];
    const a0 = pt(a, -hw, -hh), a1 = pt(a,  hw, -hh), a2 = pt(a,  hw,  hh), a3 = pt(a, -hw,  hh);
    const b0 = pt(b, -hw, -hh), b1 = pt(b,  hw, -hh), b2 = pt(b,  hw,  hh), b3 = pt(b, -hw,  hh);
    const s = 1.0 / uvTile;
    const uL = len * s, uW = width * s, uH = height * s;

    // 4 sides + 2 end caps
    this.addQuad(a0, b0, b1, a1, [0, 0], [uL, 0], [uL, uW], [0, uW]); // bottom
    this.addQuad(a1, b1, b2, a2, [0, 0], [uL, 0], [uL, uH], [0, uH]); // right
    this.addQuad(a2, b2, b3, a3, [0, 0], [uL, 0], [uL, uW], [0, uW]); // top
    this.addQuad(a3, b3, b0, a0, [0, 0], [uL, 0], [uL, uH], [0, uH]); // left
    this.addQuad(a3, a2, a1, a0, [0, 0], [uW, 0], [uW, uH], [0, uH]); // start cap
    this.addQuad(b0, b1, b2, b3, [0, 0], [uW, 0], [uW, uH], [0, uH]); // end cap
  }

  build() {
    return {
      name: this.name,
      matKey: this.matKey,
      albedo: this.albedo,
      emissive: this.emissive,
      flags: this.flags,
      uvScale: this.uvScale,
      roundEdge: this.roundEdge,
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      uvs: new Float32Array(this.uv),
      uv2s: null,
      indices: new Uint32Array(this.idx),
      postAtlasOps: this.postAtlasOps,
    };
  }
}

function applyPostAtlasOps(meshes) {
  for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
    const m = meshes[mIdx];
    const ops = m.postAtlasOps;
    if (!ops || ops.length === 0) continue;
    const pos = m.positions;
    const idx = m.indices;
    for (let o = 0; o < ops.length; o++) {
      const { startTri, endTri, adjust } = ops[o];
      const visited = new Set();
      for (let t = startTri; t < endTri; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : (t * 3 + k);
          if (visited.has(vi)) continue;
          visited.add(vi);
          adjust(pos, vi * 3);
        }
      }
    }
    delete m.postAtlasOps;
  }
}

export function generateCosmodromeArchitectureData() {
  const L = COSMODROME_LAYOUT;
  const hw = L.halfWidth;     // 12.8
  const hl = L.halfLength;    // 24.0
  const wt = L.wallThick;     // 1.0
  const roofY = L.roofY;      // 17.6
  const tw = L.trenchHalfW;   // 3.15
  const tMinZ = L.trenchMinZ; // -20.8
  const tMaxZ = L.trenchMaxZ; // +18.8
  const tFloorY = L.trenchFloorY; // -1.42

  // Static lightmapped architecture buckets (packed into 2048x2048 MaxRects UV2 atlas!)
  const hangarFloor      = new MeshBuilder('HangarFloorDeck',      'hangarFloor',      { albedo: [0.44, 0.43, 0.40], uvScale: 1.15 });
  const trenchConcrete   = new MeshBuilder('FlameTrenchConcrete',  'trenchConcrete',   { albedo: [0.34, 0.34, 0.33], uvScale: 0.90 });
  const hazardCurb       = new MeshBuilder('HazardSafetyCurb',     'hazardCurb',       { albedo: [0.74, 0.56, 0.14], uvScale: 1.05 });
  const brutalistWalls   = new MeshBuilder('BrutalistConcrete',    'brutalistConcrete',{ albedo: [0.46, 0.45, 0.43], uvScale: 1.00 });
  const vaultCeiling     = new MeshBuilder('VaultedConcreteRoof',  'vaultConcrete',    { albedo: [0.44, 0.43, 0.42], uvScale: 0.85 });
  const rivetedSteel     = new MeshBuilder('MonumentalSteel',      'rivetedSteel',     { albedo: [0.28, 0.25, 0.23], uvScale: 0.65 });
  const craneOrange      = new MeshBuilder('BridgeCraneGirder',    'craneOrange',      { albedo: [0.80, 0.31, 0.08], uvScale: 0.72 });
  const blastStencil     = new MeshBuilder('BlastDoorStencil',     'blastStencil',     { albedo: [0.42, 0.41, 0.39], uvScale: 1.15, roundEdge: false });

  // Non-lightmapped occlusion shell (exterior back walls & roof top -> casts 100% watertight GI shadows, 0 wasted atlas texels!)
  const shadowShell = new MeshBuilder('ExteriorShadowShell', 'shadowShell', {
    albedo: [0.35, 0.35, 0.34],
    flags: GI_FLAG_CAST_SHADOW,
    roundEdge: false,
  });

  // Translucent/tinted interior window glass (South control room & intact outer skylight strips)
  const controlGlass = new MeshBuilder('ControlRoomGlass', 'controlGlass', {
    albedo: [0.22, 0.28, 0.34],
    flags: GI_FLAG_DOUBLE_SIDED,
    roundEdge: false,
  });

  // =========================================================================
  // 1. HANGAR FLOOR DECK + RECESSED FLOODED FLAME TRENCH + HAZARD CURBING
  // =========================================================================
  // Main floor Y=0.0 split cleanly around the central recessed flame trench (top faces only!)
  // Left & right floor slabs
  hangarFloor.addQuad(
    [-hw, 0, hl], [-tw, 0, hl], [-tw, 0, -hl], [-hw, 0, -hl],
    [-hw / 4.2, -hl / 4.2], [-tw / 4.2, -hl / 4.2], [-tw / 4.2, hl / 4.2], [-hw / 4.2, hl / 4.2]
  );
  hangarFloor.addQuad(
    [tw, 0, hl], [hw, 0, hl], [hw, 0, -hl], [tw, 0, -hl],
    [tw / 4.2, -hl / 4.2], [hw / 4.2, -hl / 4.2], [hw / 4.2, hl / 4.2], [tw / 4.2, hl / 4.2]
  );
  // North apron (Z = -24.0..-20.8) & South apron (Z = +18.8..+24.0) bridging across trench ends
  hangarFloor.addQuad(
    [-tw, 0, tMinZ], [tw, 0, tMinZ], [tw, 0, -hl], [-tw, 0, -hl],
    [-tw / 4.2, -tMinZ / 4.2], [tw / 4.2, -tMinZ / 4.2], [tw / 4.2, hl / 4.2], [-tw / 4.2, hl / 4.2]
  );
  hangarFloor.addQuad(
    [-tw, 0, hl], [tw, 0, hl], [tw, 0, tMaxZ], [-tw, 0, tMaxZ],
    [-tw / 4.2, -hl / 4.2], [tw / 4.2, -hl / 4.2], [tw / 4.2, -tMaxZ / 4.2], [-tw / 4.2, -tMaxZ / 4.2]
  );

  // Recessed Flame Trench concrete basin (walls Y=-1.42..0.0, floor Y=-1.42, North flame deflector ramp!)
  trenchConcrete.addQuad(
    [-tw, tFloorY, tMaxZ], [tw, tFloorY, tMaxZ], [tw, tFloorY, tMinZ + 2.8], [-tw, tFloorY, tMinZ + 2.8],
    [-tw / 3.2, -tMaxZ / 3.2], [tw / 3.2, -tMaxZ / 3.2], [tw / 3.2, -(tMinZ + 2.8) / 3.2], [-tw / 3.2, -(tMinZ + 2.8) / 3.2]
  );
  // Sloped Baikonur rocket-exhaust flame deflector chute at North end of trench
  trenchConcrete.addQuad(
    [-tw, tFloorY, tMinZ + 2.8], [tw, tFloorY, tMinZ + 2.8], [tw, -0.04, tMinZ], [-tw, -0.04, tMinZ],
    [-tw / 3.2, 0], [tw / 3.2, 0], [tw / 3.2, 1.0], [-tw / 3.2, 1.0]
  );
  // Flame trench inner vertical walls (skip buried outer sides!)
  trenchConcrete.addBox(-tw - 0.35, tFloorY, tMinZ, -tw, 0.0, tMaxZ, 2.8, 2 | 4 | 8 | 16 | 32); // West trench wall (+X face)
  trenchConcrete.addBox( tw, tFloorY, tMinZ,  tw + 0.35, 0.0, tMaxZ, 2.8, 1 | 4 | 8 | 16 | 32); // East trench wall (-X face)
  trenchConcrete.addBox(-tw, tFloorY, tMaxZ,  tw, 0.0, tMaxZ + 0.35, 2.8, 1 | 2 | 4 | 8 | 16); // South trench wall (-Z face)
  trenchConcrete.addBox(-tw, -0.25, tMinZ - 0.35, tw, 0.0, tMinZ, 2.8, 1 | 2 | 4 | 8 | 32);    // North trench lip (+Z face)
  // Submerged concrete drainage channels & cross ribs inside trench floor for dark realistic depth
  for (let z = -16.0; z <= 16.0; z += 4.0) {
    trenchConcrete.addBox(-tw, tFloorY, z - 0.22, tw, tFloorY + 0.22, z + 0.22, 2.4, 8 | 1 | 2);
  }

  // Beveled Safety-Yellow / Black Hazard Curbing around the ENTIRE Flame Trench perimeter!
  const cw = L.curbWidth;   // 0.42
  const ch = L.curbHeight;  // 0.13
  hazardCurb.addBox(-tw - cw, 0.0, tMinZ - cw, -tw, ch, tMaxZ + cw, 1.4, 8); // West curb
  hazardCurb.addBox( tw,      0.0, tMinZ - cw,  tw + cw, ch, tMaxZ + cw, 1.4, 8); // East curb
  hazardCurb.addBox(-tw,      0.0, tMinZ - cw,  tw, ch, tMinZ, 1.4, 8 | 1 | 2); // North curb
  hazardCurb.addBox(-tw,      0.0, tMaxZ,       tw, ch, tMaxZ + cw, 1.4, 8 | 1 | 2); // South curb

  // Twin heavy riveted-steel booster transporter railway tracks flanking the flame trench (X = ±3.88m)
  for (const side of [-1, 1]) {
    const rx = side * 3.88;
    rivetedSteel.addBox(rx - 0.14, 0.0, -hl + 0.6, rx + 0.14, 0.055, hl - 2.0, 2.4, 8);
    rivetedSteel.addBox(rx - 0.055, 0.055, -hl + 0.6, rx + 0.055, 0.115, hl - 2.0, 2.0, 8);
  }

  // =========================================================================
  // 2. THREE HEAVY CONCRETE & STEEL BOOSTER ASSEMBLY CRADLES (Z = -6.8, +0.8, +7.4)
  //    Anchored down to trench floor, straddling the flooded flame trench cleanly with 1.5m water clearance,
  //    topped by contoured 9-segment curved steel saddle yokes hugging orbital_booster_stage.glb!
  // =========================================================================
  const cradleRadii = [2.04, 2.20, 2.20]; // exact local booster fuselage radius at Z = -6.8, +0.8, +7.4
  const boosterCenterY = 3.98;            // boosterPos.y (1.68) + local fuselage center (2.30)

  for (let ci = 0; ci < L.cradleZs.length; ci++) {
    const cz = L.cradleZs[ci];
    const r = cradleRadii[ci];
    const yBottom = boosterCenterY - r; // 1.94m or 1.78m

    // Massive stepped brutalist concrete pedestal piers standing on trench shoulders & anchored into trench floor
    for (const side of [-1, 1]) {
      const xIn = side > 0 ? tw - 0.02 : -tw - 1.38;
      const xOut = side > 0 ? tw + 1.38 : -tw + 0.02;
      // Lower submerged footing inside trench edge
      trenchConcrete.addBox(
        side > 0 ? tw - 0.55 : -tw + 0.0,
        tFloorY,
        cz - 0.92,
        side > 0 ? tw : -tw + 0.55,
        0.0,
        cz + 0.92,
        2.6,
        8
      );
      // Heavy concrete pier rising from floor to Y = 2.05m
      brutalistWalls.addBox(xIn, 0.0, cz - 0.88, xOut, 2.05, cz + 0.88, 2.6, 8);
      // Tapered upper buttress cheek supporting the steel cradle wings
      brutalistWalls.addBox(
        side > 0 ? tw + 0.18 : -tw - 1.24,
        2.05,
        cz - 0.68,
        side > 0 ? tw + 1.24 : -tw - 0.18,
        2.65,
        cz + 0.68,
        2.4,
        8
      );
      // Safety-yellow bumper stripes on outer concrete pier faces
      hazardCurb.addBox(
        side > 0 ? xOut : xIn - 0.06,
        0.05,
        cz - 0.82,
        side > 0 ? xOut + 0.06 : xIn,
        0.38,
        cz + 0.82,
        1.2,
        8
      );
    }

    // Riveted steel box cross-girder spanning high above the flooded flame trench (Y = 1.18..yBottom)
    // Leaves 1.52m open mirror-water clearance beneath so flame trench reflections run uninterrupted!
    rivetedSteel.addBox(-tw - 0.35, 1.18, cz - 0.52, tw + 0.35, yBottom + 0.02, cz + 0.52, 2.2);
    // Steel bottom flange & stiffener webs
    rivetedSteel.addBox(-tw - 0.45, 1.10, cz - 0.62, tw + 0.45, 1.18, cz + 0.62, 2.2);

    // Curved 8-segment steel cradle saddle hugging the booster cylinder from -56 deg to +56 deg!
    const segs = 8;
    const maxAng = 0.98; // ~56 degrees each side of bottom center
    const outerR = r + 0.38;
    for (let sIdx = 0; sIdx < segs; sIdx++) {
      const a0 = -maxAng + (sIdx / segs) * (maxAng * 2);
      const a1 = -maxAng + ((sIdx + 1) / segs) * (maxAng * 2);
      const ix0 = Math.sin(a0) * r, iy0 = boosterCenterY - Math.cos(a0) * r;
      const ix1 = Math.sin(a1) * r, iy1 = boosterCenterY - Math.cos(a1) * r;
      const ox0 = Math.sin(a0) * outerR, oy0 = Math.max(1.25, boosterCenterY - Math.cos(a0) * outerR);
      const ox1 = Math.sin(a1) * outerR, oy1 = Math.max(1.25, boosterCenterY - Math.cos(a1) * outerR);
      // CCW quad in XY extruded from cz-0.44 to cz+0.44
      rivetedSteel.addProfileZ(
        [[ox0, oy0], [ox1, oy1], [ix1, iy1], [ix0, iy0]],
        cz - 0.44,
        cz + 0.44,
        1.8
      );
    }
    // Side diagonal steel bracing struts from concrete pier shoulders to saddle horns
    for (const side of [-1, 1]) {
      rivetedSteel.addBeam(
        [side * (tw + 0.45), 2.55, cz],
        [side * (Math.sin(maxAng) * outerR), boosterCenterY - Math.cos(maxAng) * outerR + 0.12, cz],
        0.28, 0.34, 1.8
      );
    }
  }

  // =========================================================================
  // 3. SEVEN MONUMENTAL RIBBED BRUTALIST CONCRETE PORTAL FRAMES (8.0m PITCH)
  //    Columns + base plinths + crane-rail corbels + haunched roof vault arch ribs!
  // =========================================================================
  for (let i = 0; i < L.ribZs.length; i++) {
    const rz = L.ribZs[i];
    const halfRibW = (i === 0 || i === L.ribZs.length - 1) ? 0.65 : 0.56;
    const z0 = Math.max(-hl, rz - halfRibW);
    const z1 = Math.min( hl, rz + halfRibW);

    for (const side of [-1, 1]) {
      // Main colossal vertical concrete pier projecting 1.25m inward from perimeter wall
      const xWall = side * hw;
      const xFace = side * (hw - 1.25);
      const x0 = Math.min(xWall, xFace);
      const x1 = Math.max(xWall, xFace);
      const wallSkip = side > 0 ? (1 | 8) : (2 | 8);
      brutalistWalls.addBox(x0, 0.0, z0, x1, roofY, z1, 3.4, wallSkip);

      // Stepped brutalist lower base plinth (Y = 0..1.55m, projects extra 0.38m)
      const px0 = side > 0 ? hw - 1.62 : -hw;
      const px1 = side > 0 ? hw : -hw + 1.62;
      brutalistWalls.addBox(px0, 0.0, z0 - 0.12, px1, 1.55, z1 + 0.12, 2.8, wallSkip);

      // Heavy trapezoidal crane-rail corbel bracket at Y = 9.8..11.45m (supports crane runway girder!)
      const cPts = side < 0
        ? [[-hw + 1.25, 9.85], [-hw + 2.05, 11.05], [-hw + 2.05, 11.45], [-hw + 1.25, 11.45]]
        : [[ hw - 2.05, 11.05], [ hw - 1.25, 9.85], [ hw - 1.25, 11.45], [ hw - 2.05, 11.45]];
      brutalistWalls.addProfileZ(cPts, z0 - 0.04, z1 + 0.04, 2.8);

      // Monumental chamfered brutalist roof-haunch knee brace (10mm recessed in Z post-atlas -> ZERO z-fighting w/ ribs!)
      const hPts = side < 0
        ? [[-hw + 1.25, 13.6], [-hw + 4.4, 16.55], [-hw + 4.4, 17.25], [-hw + 1.25, 17.25]]
        : [[ hw - 4.4, 16.55], [ hw - 1.25, 13.6], [ hw - 1.25, 17.25], [ hw - 4.4, 17.25]];
      const ribMidZ = (z0 + z1) * 0.5;
      vaultCeiling.recordPostOp(
        () => vaultCeiling.addProfileZ(hPts, z0, z1, 3.4),
        (pos, p) => {
          const dz = pos[p + 2] - ribMidZ;
          if (Math.abs(dz) > 0.05) pos[p + 2] -= Math.sign(dz) * 0.010;
        }
      );
    }

    // Deep monolithic transverse roof rib spanning the full 25.6m hangar vault!
    // (Skip middle of rib Z=0 on the shattered East side? Keep rib intact — dramatic concrete rib slicing the sunbeam!)
    vaultCeiling.addBox(-hw + 1.25, 16.45, z0, hw - 1.25, roofY + 0.1, z1, 3.6, 4);
  }

  // Continuous longitudinal concrete crane-runway girder + steel crane rail along East & West walls at Y=11.45..12.15m
  for (const side of [-1, 1]) {
    const gx0 = side > 0 ? hw - 2.02 : -hw + 1.22;
    const gx1 = side > 0 ? hw - 1.22 : -hw + 2.02;
    brutalistWalls.addBox(gx0, 11.45, -hl + 0.4, gx1, 12.06, hl - 0.4, 3.2);
    // Steel crane track rail mounted atop runway beam
    const rx = side * (hw - 1.62);
    rivetedSteel.addBox(rx - 0.12, 12.06, -hl + 0.4, rx + 0.12, 12.18, hl - 0.4, 2.4, 8);
  }

  // =========================================================================
  // 4. SIDE PERIMETER WALLS (WEST SHADOWED BRUTALIST + EAST CLERESTORY BAYS)
  // =========================================================================
  // WEST WALL (X = -12.8): Solid monolithic brutalist concrete with recessed coffered vertical bay ribs
  brutalistWalls.addBox(-hw - wt, 0.0, -hl, -hw, roofY + 0.6, hl, 3.6, 2 | 4 | 8 | 16 | 32);
  shadowShell.addBox(-hw - wt, -0.5, -hl - wt, -hw - 0.05, roofY + 1.0, hl + wt, 4.0);
  // Subtle recessed architectural horizontal stringcourses along West wall (catches bouncing GI & adds scale!)
  brutalistWalls.addBox(-hw, 5.85, -hl + 0.6, -hw + 0.35, 6.22, hl - 0.6, 2.8, 2);
  brutalistWalls.addBox(-hw, 11.55, -hl + 0.6, -hw + 0.32, 11.95, hl - 0.6, 2.8, 2);

  // EAST WALL (X = +12.8): Solid concrete lower wall (Y = 0..11.8m) + dramatic tall industrial CLERESTORY WINDOWS
  // across the 4 middle bays (Z in [-15.2,-8.8], [-7.2,-0.8], [+0.8,+7.2], [+8.8,+15.2], Y = 11.9..15.8m)!
  brutalistWalls.addBox(hw, 0.0, -hl, hw + wt, 11.90, hl, 3.6, 1 | 4 | 8 | 16 | 32);
  brutalistWalls.addBox(hw, 15.80, -hl, hw + wt, roofY + 0.6, hl, 3.6, 1 | 4 | 8 | 16 | 32);
  // Solid far-North & far-South East wall bays at clerestory height
  brutalistWalls.addBox(hw, 11.90, -hl, hw + wt, 15.80, -15.3, 3.6, 1 | 4 | 8);
  brutalistWalls.addBox(hw, 11.90,  15.3, hw + wt, 15.80, hl, 3.6, 1 | 4 | 8);
  // Exterior East shadow shell matching exact clerestory cutouts!
  shadowShell.addBox(hw + 0.05, -0.5, -hl - wt, hw + wt, 11.90, hl + wt, 4.0);
  shadowShell.addBox(hw + 0.05, 15.80, -hl - wt, hw + wt, roofY + 1.0, hl + wt, 4.0);
  shadowShell.addBox(hw + 0.05, 11.90, -hl - wt, hw + wt, 15.80, -15.3, 4.0);
  shadowShell.addBox(hw + 0.05, 11.90,  15.3, hw + wt, 15.80, hl + wt, 4.0);

  // East wall stringcourses + concrete clerestory mullions & broken steel window frames
  brutalistWalls.addBox(hw - 0.35, 5.85, -hl + 0.6, hw, 6.22, hl - 0.6, 2.8, 1);
  brutalistWalls.addBox(hw - 0.36, 11.55, -hl + 0.6, hw, 11.95, hl - 0.6, 2.8, 1);
  const eastClerestoryBays = [[-15.3, -8.7], [-7.3, -0.7], [0.7, 7.3], [8.7, 15.3]];
  for (let b = 0; b < eastClerestoryBays.length; b++) {
    const [bz0, bz1] = eastClerestoryBays[b];
    // Deep recessed concrete window jambs & sill reveals (catch bright golden afternoon sun!)
    brutalistWalls.addBox(hw, 11.90, bz0 - 0.65, hw + wt, 15.80, bz0, 2.8, 1 | 4 | 8);
    brutalistWalls.addBox(hw, 11.90, bz1, hw + wt, 15.80, bz1 + 0.65, 2.8, 1 | 4 | 8);
    shadowShell.addBox(hw + 0.05, 11.90, bz0 - 0.65, hw + wt, 15.80, bz0, 4.0);
    shadowShell.addBox(hw + 0.05, 11.90, bz1, hw + wt, 15.80, bz1 + 0.65, 4.0);
    // Crisp dark steel vertical mullions & transom bars dividing each clerestory bay
    const midZ = (bz0 + bz1) * 0.5;
    for (const mz of [bz0 + 1.65, midZ, bz1 - 1.65]) {
      rivetedSteel.addBox(hw + 0.25, 11.90, mz - 0.09, hw + 0.52, 15.80, mz + 0.09, 2.0, 4 | 8);
    }
    rivetedSteel.addBox(hw + 0.28, 13.78, bz0, hw + 0.50, 13.94, bz1, 2.0, 16 | 32);
  }

  // =========================================================================
  // 5. COFFERED BRUTALIST ROOF + SHATTERED EAST-CENTRAL SKYLIGHT BREACHES!
  //    3 open shattered skylight bays along the sunlit East half:
  //      Bay A: Z in [-7.4, -0.6], X in [0.8, 10.6]  (over booster mid-front & crane)
  //      Bay B: Z in [+0.6, +7.4], X in [0.8, 10.6]  (over booster interstage & sheared catwalk)
  //      Bay C: Z in [+8.6, +15.4], X in [3.2, 10.6] (casts golden shafts directly onto 5 engine nozzles!)
  // =========================================================================
  const addRoofSlab = (x0, x1, z0, z1) => {
    // Visible underside soffit + skylight lip thickness (Y = 17.25..17.95m)
    vaultCeiling.addBox(x0, 17.25, z0, x1, 17.95, z1, 4.2, 4);
    shadowShell.addBox(x0, 17.95, z0, x1, 18.25, z1, 4.2);
  };

  // Solid West roof half (X = -12.8..+0.8, full length Z = -24..+24)
  addRoofSlab(-hw, 0.8, -hl, hl);
  // Solid Far-North roof (Z = -24.0..-7.4, East half X = 0.8..12.8)
  addRoofSlab(0.8, hw, -hl, -7.4);
  // Solid Far-South roof (Z = +15.4..+24.0, East half X = 0.8..12.8)
  addRoofSlab(0.8, hw, 15.4, hl);
  // Solid outer East eave strip (X = 10.6..12.8, Z = -7.4..+15.4)
  addRoofSlab(10.6, hw, -7.4, 15.4);
  // Solid inner strip bordering South-East skylight Bay C (X = 0.8..3.2, Z = 7.4..15.4)
  addRoofSlab(0.8, 3.2, 7.4, 15.4);
  // Transverse concrete roof bridges between the 3 skylight openings (aligning cleanly atop ribs Z=0 & Z=+8!)
  addRoofSlab(0.8, 10.6, -0.6, 0.6);
  addRoofSlab(0.8, 10.6,  7.4, 8.6);

  // Longitudinal concrete roof purlins running along the solid West vaulted ceiling (rhythmic brutalist coffers!)
  for (const px of [-9.2, -5.6, -2.0]) {
    vaultCeiling.addBox(px - 0.24, 16.65, -hl + 0.6, px + 0.24, 17.26, hl - 0.6, 3.4, 4);
  }
  // Raised brutalist skylight parapet curbs (16mm proud soffit post-atlas -> ZERO z-fighting with roof slab Y=17.25!)
  vaultCeiling.recordPostOp(
    () => {
      vaultCeiling.addBox(0.45, 17.25, -7.75, 0.85, 18.35, 7.75, 3.0);
      vaultCeiling.addBox(10.55, 17.25, -7.75, 10.95, 18.35, 15.75, 3.0);
    },
    (pos, p) => { if (pos[p + 1] < 17.30) pos[p + 1] = 17.234; }
  );
  // Jagged broken concrete chunks cantilevered along the shattered skylight lip
  const jagLips = [
    [0.8, 2.3, -7.4, -5.9],
    [7.8, 10.6, -7.4, -6.2],
    [0.8, 2.1, -1.9, -0.6],
    [8.2, 10.6, 0.6, 1.8],
    [0.8, 2.6, 5.9, 7.4],
    [8.5, 10.6, 14.0, 15.4],
  ];
  for (const [jx0, jx1, jz0, jz1] of jagLips) {
    vaultCeiling.addBox(jx0, 17.22, jz0, jx1, 17.85, jz1, 2.6);
  }

  // Exposed rusted steel roof trusses & sheared/twisted skylight purlins spanning the shattered skylight bays!
  // These cast razor-sharp diagonal industrial lattice shadows across the white booster & floor!
  const purlinXs = [3.2, 5.6, 8.1];
  for (const px of purlinXs) {
    // Intact North bay skylight purlin
    rivetedSteel.addBox(px - 0.11, 17.18, -7.5, px + 0.11, 17.52, -0.5, 2.0);
    // Partially sheared / bent steel purlins dangling across central breach Bay B (Z = +0.6..+7.4)!
    if (px === 5.6) {
      rivetedSteel.addBeam([px, 17.35, 0.55], [px + 0.45, 15.65, 3.65], 0.18, 0.28, 1.8);
      rivetedSteel.addBeam([px, 17.35, 7.45], [px - 0.35, 16.05, 5.20], 0.18, 0.28, 1.8);
    } else {
      rivetedSteel.addBox(px - 0.11, 17.18, 0.5, px + 0.11, 17.52, 7.5, 2.0);
    }
    // South-East skylight Bay C purlins
    if (px >= 5.0) {
      rivetedSteel.addBox(px - 0.11, 17.18, 8.5, px + 0.11, 17.52, 15.5, 2.0);
    }
  }
  // Cross-mullion bars across the skylight bays (casts crisp sunlit industrial window grid!)
  for (const mz of [-5.2, -2.8, 2.8, 5.2, 11.0, 13.4]) {
    const xStart = mz > 8.0 ? 3.2 : 0.8;
    const xEnd = (mz === 2.8) ? 5.1 : 10.6; // broken gap at Z=2.8 where roof collapsed onto East catwalk!
    rivetedSteel.addBox(xStart, 17.28, mz - 0.08, xEnd, 17.48, mz + 0.08, 2.0);
  }
  // Bent steel skylight strut hanging dramatically down near the sheared East bay
  rivetedSteel.addBeam([8.1, 17.28, 2.8], [9.6, 14.3, 4.1], 0.14, 0.18, 1.8);

  // =========================================================================
  // 6. MONUMENTAL NORTH WALL (Z = -24.0) & TWIN RIVETED-STEEL BLAST DOORS!
  //    Deep recessed concrete blast-door portal + 13.4m x 12.6m twin armored sliding leaves
  //    + weathered stencil header: "BAY 04 // BURAN-ENERGIA LAUNCH ASSEMBLY"
  // =========================================================================
  const nz = -hl; // -24.0
  const doorHalfW = 6.8;
  const doorH = 12.6;

  // Flanking brutalist concrete wall cheeks + massive concrete header lintel above blast doors
  brutalistWalls.addBox(-hw, 0.0, nz - wt, -doorHalfW, roofY + 0.6, nz + 0.75, 3.6, 32 | 4 | 8);
  brutalistWalls.addBox( doorHalfW, 0.0, nz - wt,  hw, roofY + 0.6, nz + 0.75, 3.6, 32 | 4 | 8);
  brutalistWalls.addBox(-doorHalfW, doorH, nz - wt, doorHalfW, roofY + 0.6, nz + 0.75, 3.6, 32 | 4);
  // Watertight North exterior shadow shell
  shadowShell.addBox(-hw - wt, -1.6, nz - wt - 0.2, hw + wt, roofY + 1.0, nz - 0.15, 4.0);

  // Deep beveled blast-door concrete frame surround + threshold safety bumpers (header 12mm proud post-atlas -> ZERO z-fighting!)
  brutalistWalls.addBox(-doorHalfW - 0.65, 0.0, nz + 0.75, -doorHalfW + 0.15, doorH + 0.75, nz + 1.15, 2.8, 8);
  brutalistWalls.addBox( doorHalfW - 0.15, 0.0, nz + 0.75,  doorHalfW + 0.65, doorH + 0.75, nz + 1.15, 2.8, 8);
  brutalistWalls.recordPostOp(
    () => brutalistWalls.addBox(-doorHalfW - 0.65, doorH, nz + 0.75, doorHalfW + 0.65, doorH + 0.85, nz + 1.15, 2.8),
    (pos, p) => { if (pos[p + 2] > nz + 1.14) pos[p + 2] = nz + 1.162; }
  );
  hazardCurb.addBox(-doorHalfW - 0.58, 0.0, nz + 1.15, -doorHalfW + 0.08, 1.45, nz + 1.24, 1.2, 8 | 32);
  hazardCurb.addBox( doorHalfW - 0.08, 0.0, nz + 1.15,  doorHalfW + 0.58, 1.45, nz + 1.24, 1.2, 8 | 32);

  // Monumental Twin Sliding Riveted-Steel Blast Doors (slightly parted by 0.14m center seam!)
  rivetedSteel.addBox(-doorHalfW - 0.1, 0.0, nz - 0.25, -0.07, doorH + 0.1, nz + 0.28, 3.2, 32 | 8);
  rivetedSteel.addBox( 0.07, 0.0, nz - 0.25,  doorHalfW + 0.1, doorH + 0.1, nz + 0.28, 3.2, 32 | 8);
  // Heavy horizontal armored steel stiffener I-beams across both blast-door leaves
  for (const by of [1.8, 4.4, 7.0, 9.6, 11.8]) {
    rivetedSteel.addBox(-doorHalfW + 0.15, by - 0.22, nz + 0.28, -0.14, by + 0.22, nz + 0.64, 2.4, 32);
    rivetedSteel.addBox( 0.14, by - 0.22, nz + 0.28,  doorHalfW - 0.15, by + 0.22, nz + 0.64, 2.4, 32);
  }
  // Vertical armored blast-door locking ribs & center hydraulic locking actuator
  for (const bx of [-5.2, -2.6, 2.6, 5.2]) {
    rivetedSteel.addBox(bx - 0.16, 0.0, nz + 0.28, bx + 0.16, doorH, nz + 0.54, 2.4, 32 | 8);
  }
  rivetedSteel.addBox(-0.34, 0.0, nz + 0.24, 0.34, doorH, nz + 0.52, 2.0, 32 | 8);
  // Subtle safety-orange locking bumper stripe at base of blast doors
  craneOrange.addBox(-doorHalfW + 0.2, 0.0, nz + 0.28, -0.35, 0.62, nz + 0.42, 2.2, 32 | 8);
  craneOrange.addBox( 0.35, 0.0, nz + 0.28,  doorHalfW - 0.2, 0.62, nz + 0.42, 2.2, 32 | 8);

  // Monumental Stencil Header Plate directly above the blast doors!
  // Exact 0..1 UVs mapped to our high-res weathered stencil texture: "BAY 04 // BURAN-ENERGIA LAUNCH ASSEMBLY"
  const stZ = nz + 0.80;
  blastStencil.addQuad(
    [-7.4, 13.55, stZ], [7.4, 13.55, stZ], [7.4, 15.85, stZ], [-7.4, 15.85, stZ],
    [0, 0], [1, 0], [1, 1], [0, 1]
  );

  // =========================================================================
  // 7. SOLID SOUTH WALL & MEZZANINE LAUNCH CONTROL GALLERY (Z = +24.0)
  //    Fully encloses behind the camera so 5-bounce C++ GI bounces organically!
  // =========================================================================
  const sz = hl; // +24.0
  brutalistWalls.addBox(-hw, 0.0, sz, hw, 6.2, sz + wt, 3.6, 16 | 4 | 8);
  brutalistWalls.addBox(-hw, 9.6, sz, hw, roofY + 0.6, sz + wt, 3.6, 16 | 4 | 8);
  brutalistWalls.addBox(-hw, 6.2, sz, -6.2, 9.6, sz + wt, 3.6, 16 | 4 | 8);
  brutalistWalls.addBox( 6.2, 6.2, sz,  hw, 9.6, sz + wt, 3.6, 16 | 4 | 8);
  shadowShell.addBox(-hw - wt, -1.6, sz + 0.15, hw + wt, roofY + 1.0, sz + wt + 0.2, 4.0);

  // South cantilevered brutalist concrete control-room observation deck (Y = 5.6..6.2m)
  brutalistWalls.addBox(-7.4, 5.55, sz - 1.55, 7.4, 6.20, sz, 3.0, 16);
  brutalistWalls.addBox(-7.4, 9.55, sz - 1.25, 7.4, 10.15, sz, 3.0, 16);
  // Steel window mullions & dark recessed observation room glass
  for (const mx of [-6.2, -3.1, 0.0, 3.1, 6.2]) {
    rivetedSteel.addBox(mx - 0.12, 6.2, sz - 0.35, mx + 0.12, 9.6, sz - 0.05, 2.0, 4 | 8);
  }
  controlGlass.addQuad(
    [6.1, 6.22, sz - 0.18], [-6.1, 6.22, sz - 0.18], [-6.1, 9.58, sz - 0.18], [6.1, 9.58, sz - 0.18],
    [0, 0], [3, 0], [3, 1], [0, 1]
  );
  // South armored personnel airlock door at floor level
  rivetedSteel.addBox(-2.2, 0.0, sz - 0.22, 2.2, 4.15, sz + 0.02, 2.4, 16 | 8);

  // =========================================================================
  // 8. OVERHEAD SOVIET SAFETY-ORANGE BRIDGE CRANE DOUBLE BOX-GIRDER (Z = -1.6)
  //    Rides flush on the Y=12.18m steel crane rails, carrying central hoist trolley
  //    directly anchoring our Blender gantry_crane_hook.glb (top at Y=12.22m)!
  // =========================================================================
  const cz = L.craneZ; // -1.6
  const gy0 = L.craneGirderBottomY; // 12.15
  const gy1 = L.craneGirderTopY;    // 13.55
  const craneSpanX = hw - 1.32;     // 11.48

  // Twin parallel weathered safety-orange riveted steel box-girders
  craneOrange.addBox(-craneSpanX, gy0, cz - 1.35, craneSpanX, gy1, cz - 0.65, 2.8);
  craneOrange.addBox(-craneSpanX, gy0, cz + 0.65, craneSpanX, gy1, cz + 1.35, 2.8);
  // End-truck bogies riding on East & West crane rails (12mm wider outer face post-atlas -> ZERO z-fighting w/ girders!)
  for (const side of [-1, 1]) {
    const ex0 = side > 0 ? craneSpanX - 0.85 : -craneSpanX;
    const ex1 = side > 0 ? craneSpanX : -craneSpanX + 0.85;
    rivetedSteel.recordPostOp(
      () => rivetedSteel.addBox(ex0, gy0 - 0.05, cz - 2.15, ex1, gy1 + 0.18, cz + 2.15, 2.2),
      (pos, p) => { if (Math.abs(pos[p]) > craneSpanX - 0.02) pos[p] += Math.sign(pos[p]) * 0.012; }
    );
  }
  // Vertical stiffener ribs along the safety-orange box girders for rich silhouette & shadow detail
  for (let gx = -9.6; gx <= 9.6; gx += 2.4) {
    craneOrange.addBox(gx - 0.09, gy0 - 0.04, cz - 1.44, gx + 0.09, gy1 + 0.04, cz - 0.56, 2.0);
    craneOrange.addBox(gx - 0.09, gy0 - 0.04, cz + 0.56, gx + 0.09, gy1 + 0.04, cz + 1.44, 2.0);
  }
  // Central Hoist Trolley Carriage & Winch Drum spanning between the twin girders directly over X=0!
  rivetedSteel.addBox(-1.95, gy0 - 0.18, cz - 1.25, 1.95, gy1 + 0.62, cz + 1.25, 2.2);
  craneOrange.addBox(-1.35, gy1 + 0.15, cz - 0.72, 1.35, gy1 + 0.98, cz + 0.72, 2.0);
  // Operator cab tucked under the West end of the bridge crane
  craneOrange.addBox(-9.4, gy0 - 2.25, cz - 1.15, -7.5, gy0, cz + 1.15, 2.2);
  rivetedSteel.addBox(-9.48, gy0 - 1.85, cz - 1.20, -7.42, gy0 - 0.35, cz + 1.20, 2.0);

  // Heavy vertical cryogenic wall feed pipes running along West & East walls behind the cryo tank skids
  for (const side of [-1, 1]) {
    const px = side * (hw - 0.42);
    for (const py of [3.4, 4.15]) {
      rivetedSteel.addBox(px - 0.16, py - 0.16, -21.0, px + 0.16, py + 0.16, 18.0, 2.6);
    }
  }

  // =========================================================================
  // 9. PACK ULTRA-CRISP 2048x2048 MAXRECTS UV2 ATLAS (IDENTICAL IN JSC & BROWSER!)
  // =========================================================================
  const staticMeshes = [
    hangarFloor.build(),
    trenchConcrete.build(),
    hazardCurb.build(),
    brutalistWalls.build(),
    vaultCeiling.build(),
    rivetedSteel.build(),
    craneOrange.build(),
    blastStencil.build(),
  ];

  const atlasStats = packUV2Atlas(staticMeshes, {
    atlasSize: L.lightmapSize,
    paddingPx: 7,
    allowRotate: true,
    autoSplitSeams: true,
  });

  // Apply post-atlas millimeter offsets so ZERO coplanar triangles exist while preserving exact baked UV2s!
  applyPostAtlasOps(staticMeshes);

  const nonLightmapMeshes = [
    shadowShell.build(),
    controlGlass.build(),
  ];

  return {
    staticMeshes,
    nonLightmapMeshes,
    allMeshes: [...staticMeshes, ...nonLightmapMeshes],
    atlasStats,
  };
}
