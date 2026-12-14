#!/usr/bin/env python3
"""
Craft-v3 Pack 1: Organic Foliage, Geology & Living Fauna Hero GLBs
------------------------------------------------------------------
Builds 10 museum-grade original Blender 4.5 LTS `.glb` hero assets directly
under `/Users/brandonvelez/Documents/GitHub/bevelez-ai/assets/craft-v3/`:

  1. curled_fern_cluster_v3.glb    (Overlook, Komorebi, Temple of Time)
  2. mossy_boulder_cluster_v3.glb  (Overlook, Komorebi, Temple of Time)
  3. basalt_crag_v3.glb            (Caldera 1200, Pirate Frequency)
  4. mv_coastal_cypress.glb        (Mountain View, Overlook)
  5. ancient_cherry_tree_v3.glb    (Overlook, Komorebi, Clair de Lune)
  6. ancient_maple_tree_v3.glb     (Komorebi, Temple of Time)
  7. luminous_mushrooms_v3.glb     (Overlook, Komorebi, Temple macro)
  8. butterfly_hero_v3.glb         (Wing_L, Wing_R, Body — animatable)
  9. koi_hero_v3.glb               (Komorebi, Clair de Lune, Temple)
 10. conservatory_fern_urn.glb     (Clair de Lune, Solstice Vault)

Run headless:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_craft_v3_foliage.py \
      -- [--only fern,boulder,...] [--no-render] [--samples 24]
"""

import os
import sys
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from craft_v3_common import (
    CRAFT_MODELS_DIR,
    PREVIEW_DIR,
    clear_scene,
    create_pbr_material,
    bmesh_to_object,
    add_tube_along_curve,
    add_lathe,
    add_uv_card,
    add_beveled_box,
    ensure_box_uvs,
    finalize_and_export_glb,
    update_manifest,
    render_glb_thumbnail,
    stitch_contact_sheet,
)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {"only": None, "no_render": False, "samples": 24}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--only" and i + 1 < len(argv):
            opts["only"] = set(x.strip() for x in argv[i + 1].split(",") if x.strip())
            i += 2
        elif a == "--no-render":
            opts["no_render"] = True
            i += 1
        elif a == "--samples" and i + 1 < len(argv):
            opts["samples"] = int(argv[i + 1])
            i += 2
        else:
            i += 1
    return opts


# ==============================================================================
# HELPER: SCULPTED CURLED FERN FROND & FIDDLEHEAD CROZIER
# ==============================================================================
def add_fern_frond(bm, base_pos, azim, length, width, arch_h, droop, twist_rad, mat_idx, segs_l=9, segs_w=2):
    """Add a 3D gracefully arched, midrib-folded botanical fern frond strip with exact [0..1] UVs."""
    uv_layer = bm.loops.layers.uv.verify()
    ca, sa = math.cos(azim), math.sin(azim)
    fwd = Vector((ca, sa, 0.0))
    side = Vector((-sa, ca, 0.0))
    up = Vector((0.0, 0.0, 1.0))

    grid = []
    for i in range(segs_l + 1):
        t = i / segs_l
        # Parabolic arch rising from crown and curling downward at tip
        r_dist = length * (t ** 0.92)
        z_arch = arch_h * math.sin(t * math.pi * 0.78) - droop * (t ** 2.4)
        # Gentle organic lateral sway
        lat_sway = 0.06 * length * math.sin(t * math.pi * 1.3 + azim * 2.0)
        center_p = base_pos + fwd * r_dist + side * lat_sway + up * z_arch

        # Tangent & banked side vector
        tw = twist_rad * t
        s_vec = side * math.cos(tw) + up * math.sin(tw)
        n_vec = up * math.cos(tw) - side * math.sin(tw)

        row = []
        for j in range(segs_w + 1):
            u = j / segs_w  # 0..1 across width
            xu = (u - 0.5) * width
            # Subtle V-fold along central rachis midrib
            v_cup = abs(u - 0.5) * 0.065 * width * math.sin(t * math.pi)
            p = center_p + s_vec * xu + n_vec * v_cup
            row.append(bm.verts.new(p))
        grid.append(row)

    for i in range(segs_l):
        v0 = i / segs_l
        v1 = (i + 1) / segs_l
        for j in range(segs_w):
            u0 = j / segs_w
            u1 = (j + 1) / segs_w
            try:
                f = bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
                f.material_index = mat_idx
                f.smooth = True
                for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass


def add_fiddlehead_crozier(bm, base_pos, azim, height, mat_idx):
    """Sculpt a curled spiral baby fern fiddlehead (crozier) emerging from the crown."""
    ca, sa = math.cos(azim), math.sin(azim)
    fwd = Vector((ca, sa, 0.0))
    up = Vector((0.0, 0.0, 1.0))
    pts = []
    rads = []
    # Rising stem + 1.65-turn logarithmic curl at tip
    n_stem = 6
    for i in range(n_stem):
        t = i / n_stem
        pts.append(base_pos + fwd * (0.04 * height * t) + up * (height * 0.72 * t))
        rads.append(0.015 * (1.0 - 0.35 * t))
    top_base = pts[-1]
    n_curl = 14
    for i in range(n_curl):
        t = i / (n_curl - 1)
        theta = t * math.pi * 3.1
        cr = height * 0.20 * ((1.0 - 0.72 * t) ** 1.15)
        cx = fwd * (cr * math.sin(theta) + height * 0.14) + up * (height * 0.18 + cr * math.cos(theta))
        pts.append(top_base + cx)
        rads.append(0.010 * (1.0 - 0.55 * t))
    add_tube_along_curve(bm, pts, rads, segs=7, cap_ends=True, mat_idx=mat_idx)


# ==============================================================================
# 1. CURLED FERN CLUSTER (curled_fern_cluster_v3.glb)
# ==============================================================================
def build_curled_fern_cluster():
    clear_scene()
    mat_frond = create_pbr_material("fern_frond", preset="fern_frond_atlas", tex_res=512, alpha_mask=True, alpha_cutoff=0.42, double_sided=True, normal_strength=1.1)
    mat_moss = create_pbr_material("fern_crown_moss", preset="velvet_moss", tex_res=512, normal_strength=1.2)
    mat_stem = create_pbr_material("fern_fiddlehead", base_color=(0.14, 0.30, 0.07, 1.0), roughness=0.52, metallic=0.0)

    bm = bmesh.new()
    rng = random.Random(101)

    # Organic mossy root rhizome mound at base
    res = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.19)
    for v in res["verts"]:
        p = v.co
        n = noise.noise(p * 5.2 + Vector((1.3, 2.7, 0.4)))
        v.co = Vector((p.x * (1.2 + 0.25 * n), p.y * (1.2 + 0.25 * n), max(0.0, (p.z + 0.12) * 0.52 + 0.03 * n)))
    vset = set(res["verts"])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = 1
            f.smooth = True
    ensure_box_uvs(bm, scale=2.5)

    # 3 lush tiers of arched botanical fern fronds (24 fronds total)
    tiers = [
        # (count, len_range, width_range, arch_h, droop, z_off, rad_off)
        (10, (0.58, 0.74), (0.24, 0.31), 0.28, 0.24, 0.04, 0.06),
        (9,  (0.46, 0.58), (0.20, 0.26), 0.38, 0.15, 0.07, 0.04),
        (5,  (0.32, 0.42), (0.15, 0.19), 0.42, 0.06, 0.09, 0.02),
    ]
    for tier_idx, (cnt, lr, wr, ah, dr, zo, ro) in enumerate(tiers):
        for k in range(cnt):
            az = (2.0 * math.pi * k / cnt) + tier_idx * 0.42 + rng.uniform(-0.18, 0.18)
            ln = rng.uniform(*lr)
            wd = rng.uniform(*wr)
            base = Vector((math.cos(az) * ro, math.sin(az) * ro, zo))
            add_fern_frond(
                bm, base, az, ln, wd,
                arch_h=ah * rng.uniform(0.88, 1.14),
                droop=dr * rng.uniform(0.85, 1.18),
                twist_rad=rng.uniform(-0.26, 0.26),
                mat_idx=0,
                segs_l=9,
                segs_w=2,
            )

    # 5 central coiled fiddlehead shoots
    for k in range(5):
        az = 2.0 * math.pi * k / 5.0 + rng.uniform(-0.3, 0.3)
        base = Vector((math.cos(az) * 0.025, math.sin(az) * 0.025, 0.08))
        add_fiddlehead_crozier(bm, base, az, rng.uniform(0.18, 0.28), mat_idx=2)

    obj = bmesh_to_object("CurledFernCluster", bm, [mat_frond, mat_moss, mat_stem], auto_box_uv_scale=None, recalc_normals=False)
    return finalize_and_export_glb([obj], "curled_fern_cluster_v3.glb", ao_samples=12, ao_dark_floor=0.58)


# ==============================================================================
# 2. MOSSY BOULDER CLUSTER (mossy_boulder_cluster_v3.glb)
# ==============================================================================
def _sculpt_rock(bm, center, radii, seed, mat_rock=0, mat_moss=1, subdivs=4, moss_thresh=0.46):
    rng = random.Random(seed)
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdivs, radius=1.0)
    verts = res["verts"]
    # Random tectonic shear planes for crisp geological facets
    planes = []
    for _ in range(5):
        n = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.4, 1.0))).normalized()
        d = rng.uniform(0.62, 0.88)
        planes.append((n, d))

    off = Vector((seed * 3.7, seed * 7.1, seed * 1.9))
    for v in verts:
        p = v.co.copy()
        # Flatten against tectonic fracture planes smoothly
        for pn, pd in planes:
            proj = p.dot(pn)
            if proj > pd:
                p -= pn * ((proj - pd) * 0.68)
        # Multi-octave rock relief
        n1 = noise.noise(p * 2.1 + off)
        n2 = noise.noise(p * 5.4 + off * 1.7)
        disp = 1.0 + 0.16 * n1 + 0.055 * n2
        p *= disp
        # Scale and flatten underside slightly so it grounds naturally
        p = Vector((p.x * radii[0], p.y * radii[1], p.z * radii[2]))
        if p.z < -radii[2] * 0.42:
            p.z = -radii[2] * 0.42 + (p.z + radii[2] * 0.42) * 0.25
        v.co = p + Vector(center)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    vset = set(verts)
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.smooth = True
            # Assign velvet moss cap to upward-facing crevices & crown
            fc = f.calc_center_median()
            mn = noise.noise(fc * 2.8 + off * 0.5)
            if f.normal.z + 0.22 * mn > moss_thresh and fc.z > center[2] - radii[2] * 0.1:
                f.material_index = mat_moss
            else:
                f.material_index = mat_rock


def build_mossy_boulder_cluster():
    clear_scene()
    mat_rock = create_pbr_material("mossy_granite_rock", preset="mossy_granite", tex_res=512, normal_strength=1.40)
    mat_moss = create_pbr_material("velvet_moss_cap", preset="velvet_moss", tex_res=512, normal_strength=1.45)

    bm = bmesh.new()
    # Sculpted granite boulders shaded uniformly with mossy_granite PBR (zero jagged face-boundary seams!)
    _sculpt_rock(bm, (-0.32, 0.10, 0.48), (0.86, 0.72, 0.62), seed=11, subdivs=4, moss_thresh=9.0)
    _sculpt_rock(bm, (0.62, -0.22, 0.34), (0.64, 0.54, 0.44), seed=23, subdivs=4, moss_thresh=9.0)
    _sculpt_rock(bm, (0.18, 0.68, 0.26), (0.48, 0.42, 0.32), seed=37, subdivs=3, moss_thresh=9.0)
    _sculpt_rock(bm, (-0.42, -0.74, 0.12), (0.58, 0.46, 0.15), seed=51, subdivs=3, moss_thresh=9.0)
    for idx, (cx, cy, r) in enumerate([(-0.98, -0.28, 0.19), (0.86, 0.42, 0.21), (0.12, -0.62, 0.14)]):
        _sculpt_rock(bm, (cx, cy, r * 0.65), (r * 1.15, r * 0.92, r * 0.72), seed=70 + idx * 7, subdivs=2, moss_thresh=9.0)
    # Organic overlapping velvety moss cushions nestled smoothly across boulder crowns & crevices!
    for idx, (mx, my, mz, rx, ry, rz) in enumerate([
        (-0.34,  0.14, 0.96, 0.52, 0.42, 0.11),
        (-0.72,  0.02, 0.74, 0.30, 0.28, 0.09),
        ( 0.60, -0.20, 0.70, 0.38, 0.32, 0.09),
        ( 0.18,  0.66, 0.52, 0.28, 0.24, 0.07),
        (-0.44, -0.72, 0.25, 0.26, 0.20, 0.045),
    ]):
        _sculpt_rock(bm, (mx, my, mz), (rx, ry, rz), seed=200 + idx * 13, mat_rock=1, mat_moss=1, subdivs=3, moss_thresh=-9.0)

    ensure_box_uvs(bm, scale=0.85)
    obj = bmesh_to_object("MossyBoulderCluster", bm, [mat_rock, mat_moss], auto_box_uv_scale=None, recalc_normals=False)
    return finalize_and_export_glb([obj], "mossy_boulder_cluster_v3.glb", ao_samples=16, ao_dark_floor=0.46)


# ==============================================================================
# 3. COLUMNAR VOLCANIC BASALT CRAG (basalt_crag_v3.glb)
# ==============================================================================
def build_basalt_crag():
    clear_scene()
    mat_basalt = create_pbr_material("volcanic_basalt_column", preset="volcanic_basalt", tex_res=512, normal_strength=1.4)
    mat_magma = create_pbr_material(
        "basalt_thermal_fissure",
        base_color=(1.0, 0.26, 0.03, 1.0),
        roughness=0.35,
        emission_color=(1.0, 0.30, 0.04),
        emission_strength=4.2,
    )

    bm = bmesh.new()
    rng = random.Random(303)

    # 27 hexagonal & pentagonal stepped columnar basalt prisms radiating outward
    col_specs = [
        # Center towering spire cluster
        (0.0, 0.0, 7.4, 0.68, 0.04, 0.02),
        (0.85, 0.45, 6.2, 0.62, 0.06, -0.05),
        (-0.82, 0.52, 6.5, 0.64, -0.05, 0.04),
        (0.28, -0.92, 5.6, 0.60, 0.03, -0.08),
        (-0.78, -0.68, 5.3, 0.58, -0.07, -0.04),
        # Mid terraced ring
        (1.65, -0.20, 4.4, 0.58, 0.10, -0.02),
        (-1.62, -0.08, 4.7, 0.56, -0.09, 0.05),
        (1.25, 1.25, 4.1, 0.55, 0.08, 0.09),
        (-1.20, 1.32, 4.3, 0.54, -0.08, 0.07),
        (0.05, 1.55, 4.9, 0.56, 0.02, 0.09),
        (1.18, -1.35, 3.8, 0.54, 0.09, -0.09),
        (-1.25, -1.38, 3.5, 0.52, -0.08, -0.10),
        (-0.22, -1.72, 3.9, 0.52, -0.03, -0.11),
    ]
    # Outer fractured talus columns
    for k in range(14):
        ang = 2.0 * math.pi * k / 14.0 + rng.uniform(-0.14, 0.14)
        rad = rng.uniform(1.85, 2.55)
        h = rng.uniform(1.4, 3.1)
        cr = rng.uniform(0.40, 0.56)
        col_specs.append((math.cos(ang) * rad, math.sin(ang) * rad, h, cr, math.cos(ang) * 0.14, math.sin(ang) * 0.14))

    for idx, (cx, cy, h, r, tilt_x, tilt_y) in enumerate(col_specs):
        sides = 6 if idx % 4 != 3 else 5
        segs_z = 5
        ang0 = rng.uniform(0.0, math.pi)
        rings = []
        for iz in range(segs_z + 1):
            tz = iz / segs_z
            z = tz * h
            # Slight narrowing & fracture step near top
            scale_r = r * (1.06 - 0.18 * tz + 0.04 * math.sin(tz * 6.0 + idx))
            ox = cx + tilt_x * z
            oy = cy + tilt_y * z
            ring = []
            for s in range(sides):
                a = ang0 + 2.0 * math.pi * s / sides
                jr = scale_r * (1.0 + 0.07 * math.sin(s * 2.3 + idx + iz))
                # Slanted fractured top cap
                z_v = z + (0.28 * r * math.cos(a + idx) if iz == segs_z else 0.0)
                ring.append(bm.verts.new((ox + math.cos(a) * jr, oy + math.sin(a) * jr, max(0.0, z_v))))
            rings.append(ring)

        for iz in range(segs_z):
            r0, r1 = rings[iz], rings[iz + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                f.material_index = 0
                f.smooth = False
        # Fractured top & flat bottom
        ftop = bm.faces.new(rings[-1])
        ftop.material_index = 0
        ftop.smooth = False
        fbot = bm.faces.new(list(reversed(rings[0])))
        fbot.material_index = 0
        fbot.smooth = False

    # Subtle glowing magma veins nestled deep in lower fissures between central columns
    for k in range(5):
        ang = 2.0 * math.pi * k / 5.0 + 0.3
        pts = [
            Vector((math.cos(ang) * 0.45, math.sin(ang) * 0.45, 0.18)),
            Vector((math.cos(ang + 0.15) * 1.05, math.sin(ang + 0.15) * 1.05, 0.55)),
            Vector((math.cos(ang - 0.10) * 1.65, math.sin(ang - 0.10) * 1.65, 0.25)),
        ]
        add_tube_along_curve(bm, pts, [0.06, 0.045, 0.03], segs=6, mat_idx=1)

    # Crisp edge bevels on basalt facets so highlights catch the volcanic rim light!
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sharp_edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].material_index == 0 and e.calc_face_angle(0.0) > 0.45]
    if sharp_edges:
        bmesh.ops.bevel(bm, geom=sharp_edges, offset=0.045, segments=1, affect="EDGES", clamp_overlap=True)
    ensure_box_uvs(bm, scale=0.35)

    obj = bmesh_to_object("BasaltCragCluster", bm, [mat_basalt, mat_magma], auto_box_uv_scale=None, recalc_normals=False)
    return finalize_and_export_glb([obj], "basalt_crag_v3.glb", ao_samples=14, ao_dark_floor=0.42)


# ==============================================================================
# HELPER: ORGANIC GNARLED TREE BUILDER (TRUNK, ROOTS, BRANCHES, LAYERED CLOUDS)
# ==============================================================================
def _add_canopy_cloud(bm, center, rx, ry, rz, mat_idx, rng, n_cards=4, dome=0.22):
    """Build a multi-angle intersecting curved botanical foliage pad so it reads plush from every angle."""
    ctr = Vector(center)
    for k in range(n_cards):
        az = (math.pi * k / n_cards) + rng.uniform(-0.35, 0.35)
        tilt = rng.uniform(0.18, 0.62) if k > 0 else rng.uniform(0.05, 0.18)
        rot = Euler((tilt, rng.uniform(-0.22, 0.22), az), "XYZ").to_matrix()
        w = rx * rng.uniform(0.85, 1.15)
        d = ry * rng.uniform(0.85, 1.15)
        z_off = rng.uniform(-rz * 0.35, rz * 0.45)
        c0 = ctr + Vector((0, 0, z_off))
        corners = [
            c0 + rot @ Vector((-w, -d, 0)),
            c0 + rot @ Vector(( w, -d, 0)),
            c0 + rot @ Vector(( w,  d, 0)),
            c0 + rot @ Vector((-w,  d, 0)),
        ]
        add_uv_card(bm, corners, mat_idx=mat_idx, bend=dome * max(w, d), subdivisions=2)


def _build_organic_tree(
    name,
    filename,
    foliage_preset,
    trunk_height,
    trunk_r,
    lean_vec,
    bough_specs,
    seed,
    cloud_scale=1.0,
    bark_tint=None,
    foliage_tint=None,
):
    clear_scene()
    mat_bark = create_pbr_material(f"{name}_bark", preset="gnarled_bark", tex_res=512, tint=bark_tint, normal_strength=1.4)
    mat_leaf = create_pbr_material(
        f"{name}_foliage",
        preset=foliage_preset,
        tex_res=512,
        tint=foliage_tint,
        alpha_mask=True,
        alpha_cutoff=0.40,
        double_sided=True,
        normal_strength=1.1,
    )

    bm = bmesh.new()
    rng = random.Random(seed)

    # 1. Gnarled leaning trunk
    n_t = 12
    trunk_pts = []
    trunk_rads = []
    for i in range(n_t):
        t = i / (n_t - 1)
        sway = Vector((
            lean_vec[0] * (t ** 1.35) + 0.18 * math.sin(t * math.pi * 1.8),
            lean_vec[1] * (t ** 1.35) + 0.14 * math.cos(t * math.pi * 1.5),
            trunk_height * t,
        ))
        # Dramatic root flare at bottom
        flare = 1.65 * ((1.0 - t) ** 5.0)
        rad = trunk_r * (1.0 - 0.62 * t + flare)
        trunk_pts.append(sway)
        trunk_rads.append(rad)
    add_tube_along_curve(bm, trunk_pts, trunk_rads, segs=12, cap_ends=True, mat_idx=0, uv_v_scale=0.65, twist=0.8)

    # 2. Flared gripping surface root buttresses (6 gnarled roots)
    for k in range(6):
        az = 2.0 * math.pi * k / 6.0 + rng.uniform(-0.28, 0.28)
        rlen = trunk_r * rng.uniform(3.2, 4.8)
        rpts = [
            Vector((math.cos(az) * trunk_r * 0.45, math.sin(az) * trunk_r * 0.45, trunk_height * 0.14)),
            Vector((math.cos(az + 0.12) * rlen * 0.48, math.sin(az + 0.12) * rlen * 0.48, trunk_r * 0.55)),
            Vector((math.cos(az - 0.08) * rlen * 0.82, math.sin(az - 0.08) * rlen * 0.82, trunk_r * 0.18)),
            Vector((math.cos(az) * rlen, math.sin(az) * rlen, 0.02)),
        ]
        rrads = [trunk_r * 0.48, trunk_r * 0.30, trunk_r * 0.16, trunk_r * 0.06]
        add_tube_along_curve(bm, rpts, rrads, segs=7, cap_ends=True, mat_idx=0, uv_v_scale=0.8)

    # 3. Primary boughs -> secondary limbs -> lush multi-tier canopy pads
    for b_idx, (t_attach, az, elev, blen, br_ratio, pad_r) in enumerate(bough_specs):
        idx_f = t_attach * (n_t - 1)
        i0 = min(n_t - 2, int(idx_f))
        frac = idx_f - i0
        p_start = trunk_pts[i0].lerp(trunk_pts[i0 + 1], frac)
        r_base = trunk_rads[i0] * br_ratio

        b_dir = Vector((math.cos(az) * math.cos(elev), math.sin(az) * math.cos(elev), math.sin(elev)))
        b_pts = []
        b_rads = []
        for s in range(7):
            u = s / 6.0
            # Graceful upward arch near tip
            arch = Vector((0, 0, blen * 0.16 * math.sin(u * math.pi) - blen * 0.06 * (u ** 2)))
            wiggle = Vector((
                0.14 * blen * math.sin(u * 4.5 + b_idx),
                0.14 * blen * math.cos(u * 4.2 - b_idx),
                0.0,
            )) * u
            b_pts.append(p_start + b_dir * (blen * u) + arch + wiggle)
            b_rads.append(max(0.025, r_base * (1.0 - 0.78 * u)))
        add_tube_along_curve(bm, b_pts, b_rads, segs=8, cap_ends=True, mat_idx=0, uv_v_scale=0.8)

        # Sub-branches & canopy pads along outer 60% of each bough
        tip_p = b_pts[-1]
        _add_canopy_cloud(bm, tip_p + Vector((0, 0, pad_r * 0.25)), pad_r * cloud_scale, pad_r * 0.88 * cloud_scale, pad_r * 0.45, mat_idx=1, rng=rng, n_cards=4)

        for sb in range(3):
            su = 0.48 + sb * 0.22
            si = min(5, int(su * 6))
            sp0 = b_pts[si]
            s_az = az + (0.65 if sb % 2 == 0 else -0.65) + rng.uniform(-0.22, 0.22)
            s_len = blen * rng.uniform(0.36, 0.54)
            s_dir = Vector((math.cos(s_az) * 0.88, math.sin(s_az) * 0.88, rng.uniform(0.25, 0.55))).normalized()
            sp1 = sp0 + s_dir * (s_len * 0.55) + Vector((0, 0, 0.12))
            sp2 = sp0 + s_dir * s_len
            add_tube_along_curve(bm, [sp0, sp1, sp2], [b_rads[si] * 0.72, b_rads[si] * 0.42, 0.02], segs=6, cap_ends=True, mat_idx=0)
            pr = pad_r * rng.uniform(0.68, 0.92) * cloud_scale
            _add_canopy_cloud(bm, sp2 + Vector((0, 0, pr * 0.18)), pr, pr * 0.86, pr * 0.38, mat_idx=1, rng=rng, n_cards=3)

    # Crown apex canopy cluster
    _add_canopy_cloud(bm, trunk_pts[-1] + Vector((0, 0, 0.35 * cloud_scale)), 1.35 * cloud_scale, 1.25 * cloud_scale, 0.55 * cloud_scale, mat_idx=1, rng=rng, n_cards=5)

    obj = bmesh_to_object(name, bm, [mat_bark, mat_leaf], auto_box_uv_scale=None, recalc_normals=False)
    return finalize_and_export_glb([obj], filename, ao_samples=10, ao_dark_floor=0.58)


# ==============================================================================
# 4. CALIFORNIA MONTEREY CYPRESS (mv_coastal_cypress.glb)
# ==============================================================================
def build_coastal_cypress():
    boughs = [
        (0.46, 0.2,  0.18, 3.1, 0.62, 1.45),
        (0.55, 2.3,  0.22, 2.9, 0.58, 1.35),
        (0.62, -1.7, 0.20, 3.2, 0.56, 1.40),
        (0.72, 1.1,  0.28, 2.8, 0.52, 1.35),
        (0.78, -0.7, 0.25, 2.9, 0.50, 1.30),
        (0.86, 2.9,  0.32, 2.5, 0.46, 1.25),
        (0.92, -2.5, 0.36, 2.2, 0.44, 1.20),
        (0.97, 0.5,  0.42, 2.0, 0.42, 1.15),
    ]
    return _build_organic_tree(
        name="CoastalCypressTree",
        filename="mv_coastal_cypress.glb",
        foliage_preset="cypress_foliage_atlas",
        trunk_height=7.6,
        trunk_r=0.44,
        lean_vec=(0.95, 0.35),
        bough_specs=boughs,
        seed=404,
        cloud_scale=1.18,
        bark_tint=(0.95, 0.92, 0.88),
    )


# ==============================================================================
# 5. ANCIENT SAKURA CHERRY TREE (ancient_cherry_tree_v3.glb)
# ==============================================================================
def build_ancient_cherry_tree():
    boughs = [
        (0.44, 0.35, 0.32, 2.6, 0.64, 1.22),
        (0.50, 2.15, 0.36, 2.4, 0.60, 1.15),
        (0.58, -1.4, 0.28, 2.7, 0.58, 1.20),
        (0.66, -2.7, 0.38, 2.3, 0.54, 1.12),
        (0.74, 1.25, 0.42, 2.2, 0.52, 1.15),
        (0.82, -0.45, 0.44, 2.1, 0.48, 1.10),
        (0.90, 2.85, 0.48, 1.9, 0.45, 1.05),
        (0.96, 0.10, 0.52, 1.6, 0.42, 1.00),
    ]
    return _build_organic_tree(
        name="AncientCherryTree",
        filename="ancient_cherry_tree_v3.glb",
        foliage_preset="sakura_blossom_atlas",
        trunk_height=4.8,
        trunk_r=0.34,
        lean_vec=(0.75, -0.25),
        bough_specs=boughs,
        seed=505,
        cloud_scale=1.08,
        bark_tint=(0.86, 0.78, 0.74),
    )


# ==============================================================================
# 6. ANCIENT AUTUMN JAPANESE MAPLE (ancient_maple_tree_v3.glb)
# ==============================================================================
def build_ancient_maple_tree():
    boughs = [
        (0.42, 0.15, 0.20, 2.4, 0.62, 1.15),
        (0.48, 1.85, 0.24, 2.3, 0.58, 1.12),
        (0.56, -1.55, 0.18, 2.5, 0.56, 1.18),
        (0.64, 3.05, 0.26, 2.2, 0.52, 1.08),
        (0.72, -0.65, 0.30, 2.1, 0.50, 1.10),
        (0.80, 1.05, 0.34, 2.0, 0.46, 1.05),
        (0.88, -2.45, 0.36, 1.8, 0.44, 1.00),
        (0.95, 0.45, 0.40, 1.6, 0.40, 0.96),
    ]
    return _build_organic_tree(
        name="AncientMapleTree",
        filename="ancient_maple_tree_v3.glb",
        foliage_preset="maple_leaf_atlas",
        trunk_height=4.2,
        trunk_r=0.28,
        lean_vec=(-0.82, 0.32),
        bough_specs=boughs,
        seed=606,
        cloud_scale=1.05,
        bark_tint=(0.90, 0.85, 0.80),
    )


# ==============================================================================
# 7. TRANSLUCENT LUMINOUS MICRO-MUSHROOMS (luminous_mushrooms_v3.glb)
# ==============================================================================
def build_luminous_mushrooms():
    clear_scene()
    mat_cap = create_pbr_material(
        "mushroom_translucent_cap",
        preset="mushroom_cap",
        tex_res=512,
        normal_strength=1.1,
        emission_color=(0.24, 0.82, 0.78),
        emission_strength=0.45,
        coat_weight=0.35,
        coat_roughness=0.18,
    )
    mat_stem = create_pbr_material(
        "mushroom_ivory_stem",
        base_color=(0.88, 0.82, 0.68, 1.0),
        roughness=0.42,
        emission_color=(0.55, 0.72, 0.58),
        emission_strength=0.15,
    )
    mat_gills = create_pbr_material(
        "mushroom_glow_gills",
        base_color=(0.45, 0.92, 0.86, 1.0),
        roughness=0.38,
        emission_color=(0.30, 0.95, 0.88),
        emission_strength=1.65,
    )
    mat_log = create_pbr_material("mushroom_mossy_bark", preset="gnarled_bark", tex_res=512, normal_strength=1.3)
    mat_moss = create_pbr_material("mushroom_moss_bed", preset="velvet_moss", tex_res=512, normal_strength=1.3)

    bm = bmesh.new()
    rng = random.Random(707)

    # Mossy decaying nurse-log base
    log_pts = [
        Vector((-0.24, -0.04, 0.045)),
        Vector((-0.08, 0.02, 0.068)),
        Vector((0.09, 0.03, 0.062)),
        Vector((0.25, -0.02, 0.042)),
    ]
    add_tube_along_curve(bm, log_pts, [0.055, 0.078, 0.072, 0.048], segs=12, cap_ends=True, mat_idx=3)
    # Soft moss cushion blankets draped on the nurse-log
    for mx, my, mr in [(-0.08, 0.02, 0.11), (0.08, 0.01, 0.10), (0.0, -0.03, 0.09)]:
        _sculpt_rock(bm, (mx, my, 0.065), (mr * 1.2, mr * 0.9, mr * 0.42), seed=int(mx * 100) + 71, mat_rock=4, mat_moss=4, subdivs=2, moss_thresh=-1.0)

    # 13 sculpted slender curved mushrooms with fluted bell caps & glowing gills
    specs = [
        (0.00,  0.01, 0.09, 0.24, 0.088, 0.12, 0.08),
        (-0.06, 0.03, 0.09, 0.19, 0.068, -0.22, 0.14),
        (0.07,  0.02, 0.08, 0.21, 0.075, 0.25, -0.10),
        (-0.12, -0.01, 0.07, 0.15, 0.054, -0.35, -0.15),
        (0.13, -0.01, 0.07, 0.16, 0.058, 0.34, 0.12),
        (-0.03, -0.04, 0.08, 0.14, 0.050, -0.10, -0.28),
        (0.04, -0.04, 0.08, 0.13, 0.046, 0.18, -0.26),
        (-0.16, 0.02, 0.06, 0.11, 0.040, -0.42, 0.16),
        (0.17,  0.02, 0.06, 0.12, 0.044, 0.40, 0.18),
        (-0.08, 0.06, 0.07, 0.12, 0.042, -0.18, 0.32),
        (0.09,  0.05, 0.07, 0.10, 0.036, 0.22, 0.30),
        (-0.01, 0.06, 0.08, 0.09, 0.032, 0.04, 0.24),
        (0.02, -0.07, 0.06, 0.08, 0.028, 0.08, -0.36),
    ]
    uv_layer = bm.loops.layers.uv.verify()
    for idx, (bx, by, bz, h, cap_r, lean_x, lean_y) in enumerate(specs):
        # Graceful S-curved slender stem
        s_pts = []
        s_rads = []
        for s in range(7):
            t = s / 6.0
            sx = bx + lean_x * h * (t ** 1.25) + 0.012 * math.sin(t * math.pi + idx)
            sy = by + lean_y * h * (t ** 1.25)
            sz = bz + h * t
            s_pts.append(Vector((sx, sy, sz)))
            s_rads.append(cap_r * (0.19 - 0.09 * t + 0.06 * ((1 - t) ** 4)))
        add_tube_along_curve(bm, s_pts, s_rads, segs=8, cap_ends=True, mat_idx=1)

        # Bell-shaped fluted cap aligned to stem tip tangent
        tip = s_pts[-1]
        tang = (s_pts[-1] - s_pts[-2]).normalized()
        q = Vector((0, 0, 1)).rotation_difference(tang)
        rot_m = q.to_matrix()

        n_rad = 18
        n_ring = 7
        cap_rings = []
        for ir in range(n_ring):
            tv = ir / (n_ring - 1)  # 0=apex, 1=rim
            rr = cap_r * (math.sin(tv * math.pi * 0.5) ** 0.85)
            zz = cap_r * 0.52 * (math.cos(tv * math.pi * 0.52)) - cap_r * 0.12
            ring = []
            for j in range(n_rad):
                a = 2.0 * math.pi * j / n_rad
                flute = 1.0 + 0.045 * math.sin(a * 9.0 + idx) * tv
                local = Vector((math.cos(a) * rr * flute, math.sin(a) * rr * flute, zz))
                ring.append(bm.verts.new(tip + rot_m @ local))
            cap_rings.append(ring)

        for ir in range(n_ring - 1):
            r0, r1 = cap_rings[ir], cap_rings[ir + 1]
            v0, v1 = ir / (n_ring - 1), (ir + 1) / (n_ring - 1)
            for j in range(n_rad):
                jn = (j + 1) % n_rad
                f = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
                f.material_index = 0
                f.smooth = True
                u0, u1 = j / n_rad, (j + 1) / n_rad
                for loop, uv in zip(f.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                    loop[uv_layer].uv = uv

        # Glowing radial gill underside closing rim -> stem attachment
        gill_center = bm.verts.new(tip + rot_m @ Vector((0, 0, cap_r * 0.04)))
        rim_ring = cap_rings[-1]
        for j in range(n_rad):
            jn = (j + 1) % n_rad
            f = bm.faces.new((rim_ring[jn], rim_ring[j], gill_center))
            f.material_index = 2
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, 0.8)

    obj = bmesh_to_object("LuminousMushrooms", bm, [mat_cap, mat_stem, mat_gills, mat_log, mat_moss], auto_box_uv_scale=None, recalc_normals=False)
    return finalize_and_export_glb([obj], "luminous_mushrooms_v3.glb", ao_samples=12, ao_dark_floor=0.58)


# ==============================================================================
# 8. IRIDESCENT BUTTERFLY (butterfly_hero_v3.glb — Wing_L, Wing_R, Body)
# ==============================================================================
def build_butterfly_hero():
    clear_scene()
    mat_wing = create_pbr_material(
        "butterfly_morpho_wing",
        preset="butterfly_wing_atlas",
        tex_res=512,
        alpha_mask=True,
        alpha_cutoff=0.42,
        double_sided=True,
        normal_strength=0.9,
        coat_weight=0.45,
        coat_roughness=0.14,
    )
    mat_body = create_pbr_material("butterfly_velvet_body", base_color=(0.045, 0.04, 0.055, 1.0), roughness=0.62, metallic=0.1)

    # Root Body (forward = Blender +Y -> glTF -Z)
    bm_body = bmesh.new()
    # Sculpted head + thorax + segmented tapering abdomen along Y
    prof = [
        (0.001, -0.042), (0.004, -0.036), (0.0055, -0.022), (0.0048, -0.008),
        (0.0085, 0.002), (0.0092, 0.012), (0.0062, 0.020), (0.0072, 0.026),
        (0.0052, 0.031), (0.001, 0.033),
    ]
    add_lathe(bm_body, prof, segs=12, center=(0, 0, 0.015), mat_idx=0, axis="Y")
    # Twin graceful curved antennae with club tips
    for sx in (-1.0, 1.0):
        apts = [
            Vector((sx * 0.003, 0.029, 0.018)),
            Vector((sx * 0.012, 0.044, 0.026)),
            Vector((sx * 0.024, 0.056, 0.032)),
            Vector((sx * 0.028, 0.059, 0.034)),
        ]
        add_tube_along_curve(bm_body, apts, [0.0012, 0.0008, 0.0008, 0.0019], segs=6, mat_idx=0)
    body_obj = bmesh_to_object("Body", bm_body, [mat_body], auto_box_uv_scale=8.0)

    # Separate hinged Wing_L (-X) & Wing_R (+X) so worlds can animate wing-flap directly!
    wings = []
    for wname, sx in [("Wing_R", 1.0), ("Wing_L", -1.0)]:
        bm_w = bmesh.new()
        # Subtle upward V dihedral + smooth wing camber
        c00 = Vector((0.0, -0.052, 0.0))
        c10 = Vector((sx * 0.086, -0.052, 0.016))
        c11 = Vector((sx * 0.092,  0.054, 0.026))
        c01 = Vector((0.0,  0.054, 0.0))
        if sx > 0:
            add_uv_card(bm_w, [c00, c10, c11, c01], mat_idx=0, bend=0.007, subdivisions=4)
        else:
            add_uv_card(bm_w, [c10, c00, c01, c11], mat_idx=0, uv_rect=(1.0, 0.0, 0.0, 1.0), bend=0.007, subdivisions=4)
        wobj = bmesh_to_object(wname, bm_w, [mat_wing], location=(sx * 0.005, 0.004, 0.018), auto_box_uv_scale=None, recalc_normals=False)
        wobj.parent = body_obj
        wings.append(wobj)

    return finalize_and_export_glb([body_obj] + wings, "butterfly_hero_v3.glb", center_xy=True, flush_z=True, ao_samples=8, ao_dark_floor=0.72)


# ==============================================================================
# 9. NISHIKIGOI KOI HERO (koi_hero_v3.glb — Forward -Z)
# ==============================================================================
def build_koi_hero():
    clear_scene()
    mat_body = create_pbr_material("koi_scales_body", preset="koi_scales", tex_res=512, normal_strength=0.9, coat_weight=0.72, coat_roughness=0.08)
    mat_fin = create_pbr_material(
        "koi_translucent_fin",
        base_color=(0.98, 0.90, 0.82, 1.0),
        roughness=0.22,
        metallic=0.0,
        double_sided=True,
        coat_weight=0.4,
    )
    mat_eye = create_pbr_material("koi_eye_gloss", base_color=(0.02, 0.02, 0.025, 1.0), roughness=0.04, coat_weight=1.0)
    mat_barbel = create_pbr_material("koi_barbel", base_color=(0.95, 0.56, 0.34, 1.0), roughness=0.32)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # Anatomical lofted Nishikigoi body along Blender +Y (glTF -Z forward) with gentle swim S-curve!
    n_len = 22
    n_rad = 18
    body_len = 0.52
    rings = []
    for i in range(n_len):
        t = i / (n_len - 1)  # 0=tail peduncle -> 1=snout
        y = (t - 0.52) * body_len
        # Natural sinuous swimming S-curve
        x_curve = 0.022 * math.sin(t * math.pi * 1.85 - 0.4) * (1.0 - 0.45 * t)
        # Plump koi dorsal-ventral profile peaking around t=0.68
        if t > 0.72:
            u = (1.0 - t) / 0.28
            rx = 0.056 * (math.sin(u * math.pi * 0.5) ** 0.62)
            rz = 0.072 * (math.sin(u * math.pi * 0.5) ** 0.58)
        else:
            u = t / 0.72
            rx = 0.011 + 0.045 * (u ** 0.85)
            rz = 0.018 + 0.054 * (u ** 0.78)
        z_off = 0.008 * math.sin(t * math.pi)
        ring = []
        for j in range(n_rad):
            a = 2.0 * math.pi * j / n_rad
            # Slightly fuller dorsal ridge, flatter belly
            ca, sa = math.cos(a), math.sin(a)
            rrz = rz * (1.08 if sa > 0 else 0.86)
            pt = Vector((x_curve + ca * rx, y, z_off + sa * rrz))
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    for i in range(n_len - 1):
        r0, r1 = rings[i], rings[i + 1]
        v0, v1 = i / (n_len - 1), (i + 1) / (n_len - 1)
        for j in range(n_rad):
            jn = (j + 1) % n_rad
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = 0
            f.smooth = True
            u0, u1 = j / n_rad, (j + 1) / n_rad
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv
    # Cap snout & tail peduncle
    bm.faces.new(rings[-1]).material_index = 0
    bm.faces.new(list(reversed(rings[0]))).material_index = 0

    # Flowing graceful pectoral fins (left & right swept wing fans)
    for sx in (-1.0, 1.0):
        c00 = Vector((sx * 0.046,  0.03, -0.024))
        c10 = Vector((sx * 0.145, -0.02, -0.042))
        c11 = Vector((sx * 0.130,  0.09, -0.032))
        c01 = Vector((sx * 0.050,  0.10, -0.018))
        add_uv_card(bm, [c00, c10, c11, c01] if sx > 0 else [c10, c00, c01, c11], mat_idx=1, bend=-0.012, subdivisions=3)
        # Pelvic fins
        p00 = Vector((sx * 0.026, -0.08, -0.038))
        p10 = Vector((sx * 0.072, -0.12, -0.058))
        p11 = Vector((sx * 0.064, -0.05, -0.052))
        p01 = Vector((sx * 0.028, -0.04, -0.036))
        add_uv_card(bm, [p00, p10, p11, p01] if sx > 0 else [p10, p00, p01, p11], mat_idx=1, bend=-0.008, subdivisions=2)

    # Flowing dorsal fin ribbon along upper ridge
    d_grid = []
    for k in range(8):
        tk = k / 7.0
        dy = -0.12 + tk * 0.18
        dx = 0.016 * math.sin((tk * 0.35 + 0.32) * math.pi * 1.85)
        h_fin = 0.062 * math.sin(tk * math.pi * 0.88 + 0.12)
        v_bot = bm.verts.new((dx, dy, 0.056 + 0.014 * math.sin(tk * math.pi)))
        v_mid = bm.verts.new((dx + 0.010 * math.sin(tk * 4.0), dy - 0.015, 0.056 + h_fin * 0.55))
        v_top = bm.verts.new((dx + 0.018 * math.sin(tk * 4.5 + 0.5), dy - 0.032, 0.056 + h_fin))
        d_grid.append((v_bot, v_mid, v_top))
    for k in range(7):
        for r in range(2):
            f = bm.faces.new((d_grid[k][r], d_grid[k + 1][r], d_grid[k + 1][r + 1], d_grid[k][r + 1]))
            f.material_index = 1
            f.smooth = True

    # Deeply forked billowing caudal (tail) veil fin
    tail_base_y = -0.268
    t_grid = []
    for iy in range(6):
        ty = iy / 5.0  # 0=base -> 1=tip
        row = []
        for iz in range(7):
            tz = (iz / 6.0) * 2.0 - 1.0  # -1..+1 vertical lobe
            fork = 1.0 - 0.42 * (1.0 - abs(tz)) * ty
            y_p = tail_base_y - ty * 0.135 * fork
            z_p = tz * (0.018 + ty * 0.088)
            x_p = -0.012 + 0.032 * math.sin(ty * math.pi * 1.15) + 0.010 * tz * ty
            row.append(bm.verts.new((x_p, y_p, z_p)))
        t_grid.append(row)
    for iy in range(5):
        for iz in range(6):
            f = bm.faces.new((t_grid[iy][iz], t_grid[iy + 1][iz], t_grid[iy + 1][iz + 1], t_grid[iy][iz + 1]))
            f.material_index = 1
            f.smooth = True

    # Glossy eyes & twin mouth barbels
    for sx in (-1.0, 1.0):
        res_e = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.0085, matrix=Matrix.Translation((sx * 0.031, 0.192, 0.020)))
        es = set(res_e["verts"])
        for f in bm.faces:
            if all(v in es for v in f.verts):
                f.material_index = 2
                f.smooth = True
        bpts = [
            Vector((sx * 0.016, 0.232, -0.006)),
            Vector((sx * 0.032, 0.242, -0.014)),
            Vector((sx * 0.044, 0.234, -0.022)),
        ]
        add_tube_along_curve(bm, bpts, [0.0028, 0.0018, 0.0007], segs=5, mat_idx=3)

    obj = bmesh_to_object("KoiHero", bm, [mat_body, mat_fin, mat_eye, mat_barbel], auto_box_uv_scale=None, recalc_normals=False)
    return finalize_and_export_glb([obj], "koi_hero_v3.glb", center_xy=True, flush_z=True, ao_samples=10, ao_dark_floor=0.68)


# ==============================================================================
# 10. NEOCLASSICAL CONSERVATORY FERN URN (conservatory_fern_urn.glb)
# ==============================================================================
def build_conservatory_fern_urn():
    clear_scene()
    mat_marble = create_pbr_material("urn_veined_marble", preset="veined_marble", tex_res=512, normal_strength=1.0, coat_weight=0.22, coat_roughness=0.22)
    mat_brass = create_pbr_material("urn_brass_rim", preset="brushed_engraved_brass", tex_res=512, normal_strength=0.9)
    mat_moss = create_pbr_material("urn_moss_soil", preset="velvet_moss", tex_res=512, normal_strength=1.2)
    mat_frond = create_pbr_material("urn_fern_frond", preset="fern_frond_atlas", tex_res=512, alpha_mask=True, alpha_cutoff=0.42, double_sided=True, normal_strength=1.1)

    bm = bmesh.new()
    rng = random.Random(1010)

    # Stepped square neoclassical marble plinth (0..0.28m)
    add_beveled_box(bm, (0, 0, 0.055), (0.62, 0.62, 0.11), bevel_w=0.012, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0, 0, 0.16), (0.50, 0.50, 0.12), bevel_w=0.010, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0, 0, 0.24), (0.55, 0.55, 0.045), bevel_w=0.008, bevel_segs=2, mat_idx=0)
    ensure_box_uvs(bm, scale=1.4)

    # Sculpted fluted Classical Medici Urn body (0.26..0.96m)
    urn_prof = [
        (0.22, 0.26), (0.24, 0.29), (0.16, 0.33), (0.12, 0.40),
        (0.14, 0.46), (0.26, 0.54), (0.34, 0.66), (0.35, 0.78),
        (0.32, 0.86), (0.39, 0.92), (0.41, 0.96), (0.36, 0.97),
        (0.32, 0.90), (0.26, 0.84),
    ]
    rings = add_lathe(bm, urn_prof, segs=36, center=(0, 0, 0), mat_idx=0, uv_v_scale=1.6)
    # Carve crisp classical vertical fluting along the urn belly rings (indices 5..8)
    for r_idx in (5, 6, 7, 8):
        for j, v in enumerate(rings[r_idx]):
            ang = 2.0 * math.pi * j / 36.0
            flute = 1.0 - 0.045 * (0.5 + 0.5 * math.cos(ang * 18.0))
            v.co.x *= flute
            v.co.y *= flute

    # Brushed antique brass decorative rim collar & twin scrolled handles
    add_lathe(bm, [(0.34, 0.855), (0.355, 0.865), (0.355, 0.885), (0.34, 0.895)], segs=36, center=(0, 0, 0), mat_idx=1)
    for sx in (-1.0, 1.0):
        hpts = [
            Vector((sx * 0.31, 0.0, 0.62)),
            Vector((sx * 0.45, 0.0, 0.66)),
            Vector((sx * 0.47, 0.0, 0.82)),
            Vector((sx * 0.37, 0.0, 0.88)),
        ]
        add_tube_along_curve(bm, hpts, [0.022, 0.020, 0.018, 0.020], segs=10, mat_idx=1)

    # Lush mossy soil mound inside urn lip
    _sculpt_rock(bm, (0, 0, 0.90), (0.31, 0.31, 0.10), seed=99, mat_rock=2, mat_moss=2, subdivs=3, moss_thresh=-1.0)

    # Overflowing lush conservatory ferns (20 arched & cascading fronds + 4 fiddleheads)
    tiers = [
        (10, (0.52, 0.68), (0.20, 0.26), 0.20, 0.34, 0.93, 0.12),  # Cascading over rim!
        (6,  (0.46, 0.58), (0.19, 0.24), 0.38, 0.14, 0.95, 0.06),  # Spreading mid crown
        (4,  (0.36, 0.44), (0.15, 0.19), 0.46, 0.04, 0.96, 0.02),  # Upright center plumes
    ]
    for tidx, (cnt, lr, wr, ah, dr, zo, ro) in enumerate(tiers):
        for k in range(cnt):
            az = 2.0 * math.pi * k / cnt + tidx * 0.5 + rng.uniform(-0.16, 0.16)
            base = Vector((math.cos(az) * ro, math.sin(az) * ro, zo))
            add_fern_frond(
                bm, base, az, rng.uniform(*lr), rng.uniform(*wr),
                arch_h=ah * rng.uniform(0.9, 1.12),
                droop=dr * rng.uniform(0.88, 1.15),
                twist_rad=rng.uniform(-0.22, 0.22),
                mat_idx=3,
                segs_l=9,
                segs_w=2,
            )
    for k in range(4):
        az = 2.0 * math.pi * k / 4.0 + 0.4
        add_fiddlehead_crozier(bm, Vector((math.cos(az) * 0.03, math.sin(az) * 0.03, 0.95)), az, rng.uniform(0.18, 0.24), mat_idx=2)

    obj = bmesh_to_object("ConservatoryFernUrn", bm, [mat_marble, mat_brass, mat_moss, mat_frond], auto_box_uv_scale=None, recalc_normals=False)
    return finalize_and_export_glb([obj], "conservatory_fern_urn.glb", ao_samples=14, ao_dark_floor=0.52)


# ==============================================================================
# MAIN RUNNER
# ==============================================================================
BUILDERS = [
    ("fern",     "curled_fern_cluster_v3.glb",    build_curled_fern_cluster,   (0.55, 0.95, 0.65)),
    ("boulder",  "mossy_boulder_cluster_v3.glb",  build_mossy_boulder_cluster, (0.55, 0.88, 0.65)),
    ("basalt",   "basalt_crag_v3.glb",            build_basalt_crag,           (1.00, 0.48, 0.22)),
    ("cypress",  "mv_coastal_cypress.glb",        build_coastal_cypress,       (1.00, 0.76, 0.48)),
    ("cherry",   "ancient_cherry_tree_v3.glb",    build_ancient_cherry_tree,   (1.00, 0.78, 0.88)),
    ("maple",    "ancient_maple_tree_v3.glb",     build_ancient_maple_tree,    (1.00, 0.56, 0.34)),
    ("mushroom", "luminous_mushrooms_v3.glb",     build_luminous_mushrooms,    (0.32, 0.95, 0.90)),
    ("butterfly","butterfly_hero_v3.glb",         build_butterfly_hero,        (0.45, 0.82, 1.00)),
    ("koi",      "koi_hero_v3.glb",               build_koi_hero,              (1.00, 0.68, 0.46)),
    ("urn",      "conservatory_fern_urn.glb",     build_conservatory_fern_urn, (0.72, 0.88, 1.00)),
]


def main():
    opts = parse_args()
    manifest_updates = {}
    tiles = []

    for key, fname, fn, rim_rgb in BUILDERS:
        if opts["only"] and key not in opts["only"]:
            continue
        stats = fn()
        manifest_updates[fname] = stats
        if not opts["no_render"]:
            tile_png = os.path.join(PREVIEW_DIR, f"tile_foliage_{key}.png")
            render_glb_thumbnail(
                os.path.join(CRAFT_MODELS_DIR, fname),
                tile_png,
                res_x=520,
                res_y=400,
                samples=opts["samples"],
                azim_deg=40.0,
                elev_deg=20.0 if key not in ("butterfly", "koi") else 34.0,
                accent_rgb=rim_rgb,
            )
            tiles.append(tile_png)

    if manifest_updates:
        update_manifest(manifest_updates)

    if tiles and not opts["no_render"]:
        sheet_out = os.path.join(PREVIEW_DIR, "craft_v3_sheet_foliage.png")
        stitch_contact_sheet(tiles, cols=5, out_png=sheet_out)


if __name__ == "__main__":
    main()
