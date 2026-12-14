#!/usr/bin/env python3
"""
Craft-v3 Clair de Lune v4 Museum Hero Pack
------------------------------------------------------------------------
Builds 3 high-craft original Blender 4.5 LTS `.glb` assets directly under
`/Users/brandonvelez/Documents/GitHub/bevelez-ai/assets/craft-v3/`:

  1. clair_steinway_hero_v4.glb   (~50K-70K tris, exact concert_grand_piano.glb
     footprint X=[-0.807,0.786], Y=[0,1.936], Z=[-1.631,1.108], NO built-in keys,
     exact keybed recess at glTF Y=0.730, X=[-0.651,+0.651], Z=[0.737,1.068])
  2. clair_piano_bench_v4.glb     (~12K tris, 0.88w x 0.39d x 0.49h, base Y=0)
  3. clair_marble_pedestal_v4.glb (~11K tris, 1.00m tall, top pad 0.42x0.42, Y=0)

Run headless:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_craft_v3_clair_v4.py \
      -- [--only piano,bench,pedestal] [--no-render] [--samples 22]
"""

import os
import sys
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from craft_v3_common import (
    CRAFT_MODELS_DIR,
    PREVIEW_DIR,
    clear_scene,
    create_pbr_material,
    bmesh_to_object,
    add_beveled_box,
    add_cylinder,
    add_tube_along_curve,
    add_lathe,
    add_torus_ring,
    ensure_box_uvs,
    finalize_and_export_glb,
    update_manifest,
    render_glb_thumbnail,
    stitch_contact_sheet,
)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {"only": None, "no_render": False, "samples": 22}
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
# CURVE & CONTOUR HELPERS (EXACT STEINWAY MODEL D FOOTPRINT)
# ==============================================================================
def sample_cubic_bezier_2d(p0, p1, p2, p3, steps=24):
    pts = []
    for i in range(1, steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def steinway_outline_2d(inset=0.0):
    """High-resolution 96-point Steinway Model D 9-ft S-curve rim contour matching concert_grand_piano.glb!"""
    pts = [(-0.78, -0.68), (0.78, -0.68), (0.78, -0.34)]
    pts.extend(sample_cubic_bezier_2d((0.78, -0.34), (0.78, 0.08), (0.30, 0.14), (0.24, 0.56), steps=28))
    pts.extend(sample_cubic_bezier_2d((0.24, 0.56), (0.18, 0.96), (0.24, 1.38), (0.02, 1.58), steps=24))
    pts.extend(sample_cubic_bezier_2d((0.02, 1.58), (-0.24, 1.70), (-0.78, 1.56), (-0.78, 1.12), steps=24))
    for i in range(1, 14):
        t = i / 14.0
        pts.append((-0.78, 1.12 * (1.0 - t) + (-0.68) * t))

    if abs(inset) < 1e-6:
        return pts

    n = len(pts)
    out = []
    for i in range(n):
        p_prev = Vector((pts[(i - 1) % n][0], pts[(i - 1) % n][1], 0.0))
        p_curr = Vector((pts[i][0], pts[i][1], 0.0))
        p_next = Vector((pts[(i + 1) % n][0], pts[(i + 1) % n][1], 0.0))
        e1 = p_curr - p_prev
        e2 = p_next - p_curr
        if e1.length > 1e-6:
            e1.normalize()
        if e2.length > 1e-6:
            e2.normalize()
        n1 = Vector((-e1.y, e1.x, 0.0))
        n2 = Vector((-e2.y, e2.x, 0.0))
        na = n1 + n2
        if na.length > 1e-5:
            na.normalize()
            miter = max(0.65, na.dot(n1))
            shift = inset / miter
        else:
            na = n1
            shift = inset
        np_pt = p_curr + na * shift
        out.append((np_pt.x, np_pt.y))
    return out


def add_rounded_rim_wall(bm, outer_2d, inner_2d, z_bot, z_top, mat_idx=0, cap_bottom=True):
    """Build a thick hollow S-curve piano rim with smooth bullnose-beveled upper & lower moldings!"""
    # Cross-section around rim perimeter (10 profile points: inner bottom -> outer bottom -> outer top -> inner top)
    n = len(outer_2d)
    b = 0.012  # smooth bullnose molding radius
    # (blend_out_0_to_1, z_coord)
    prof = [
        (0.00, z_bot + b),
        (0.18, z_bot),
        (0.82, z_bot),
        (1.00, z_bot + b),
        (1.03, z_bot + b * 2.2),  # subtle lower bead molding
        (1.00, z_bot + b * 3.5),
        (1.00, z_top - b * 2.2),
        (1.02, z_top - b * 1.1),  # subtle upper lip bead
        (0.92, z_top),
        (0.08, z_top),
        (0.00, z_top - b),
    ]
    rings = []
    for k in range(n):
        ox, oy = outer_2d[k]
        ix, iy = inner_2d[k]
        ring = []
        for t, z in prof:
            px = ix + (ox - ix) * t
            py = iy + (oy - iy) * t
            ring.append(bm.verts.new((px, py, z)))
        rings.append(ring)

    np_len = len(prof)
    for k in range(n):
        kn = (k + 1) % n
        r0, r1 = rings[k], rings[kn]
        for j in range(np_len):
            jn = (j + 1) % np_len
            f = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
            f.material_index = mat_idx
            f.smooth = True

    if cap_bottom:
        # Solid bottom case belly floor closing the soundboard cavity from underneath
        bot_verts = [bm.verts.new((x, y, z_bot + 0.015)) for x, y in inner_2d]
        fb = bm.faces.new(list(reversed(bot_verts)))
        fb.material_index = mat_idx


def add_beveled_slab_contour(bm, pts_2d, z_bot, z_top, mat_side=0, mat_top=0, bevel=0.008):
    """Extrude a smooth 2D contour with rounded top & bottom bevel chamfers."""
    n = len(pts_2d)
    # Compute slightly inset contour for top/bottom chamfer lips
    inset_pts = []
    for i in range(n):
        p_prev = Vector((pts_2d[(i - 1) % n][0], pts_2d[(i - 1) % n][1], 0.0))
        p_curr = Vector((pts_2d[i][0], pts_2d[i][1], 0.0))
        p_next = Vector((pts_2d[(i + 1) % n][0], pts_2d[(i + 1) % n][1], 0.0))
        e1 = (p_curr - p_prev).normalized() if (p_curr - p_prev).length > 1e-6 else Vector((1, 0, 0))
        e2 = (p_next - p_curr).normalized() if (p_next - p_curr).length > 1e-6 else Vector((1, 0, 0))
        na = Vector((-e1.y, e1.x, 0.0)) + Vector((-e2.y, e2.x, 0.0))
        na = na.normalized() if na.length > 1e-5 else Vector((-e1.y, e1.x, 0.0))
        np_pt = p_curr + na * bevel
        inset_pts.append((np_pt.x, np_pt.y))

    r_b0 = [bm.verts.new((x, y, z_bot)) for x, y in inset_pts]
    r_b1 = [bm.verts.new((x, y, z_bot + bevel)) for x, y in pts_2d]
    r_t0 = [bm.verts.new((x, y, z_top - bevel)) for x, y in pts_2d]
    r_t1 = [bm.verts.new((x, y, z_top)) for x, y in inset_pts]
    layers = [r_b0, r_b1, r_t0, r_t1]
    for li in range(3):
        a, b = layers[li], layers[li + 1]
        for i in range(n):
            inext = (i + 1) % n
            f = bm.faces.new((a[i], a[inext], b[inext], b[i]))
            f.material_index = mat_side
            f.smooth = True
    fb = bm.faces.new(list(reversed(r_b0)))
    fb.material_index = mat_side
    ft = bm.faces.new(r_t1)
    ft.material_index = mat_top
    return r_b0, r_t1


# ==============================================================================
# 1. MUSEUM-GRADE STEINWAY MODEL D HERO (clair_steinway_hero_v4.glb)
# ==============================================================================
def build_clair_steinway_hero():
    clear_scene()
    # Exact required material names + rich interior action sub-materials!
    mat_lacq = create_pbr_material("piano_ebony_lacquer", preset="piano_obsidian_lacquer", tex_res=512, normal_strength=0.18, coat_weight=1.0, coat_roughness=0.025)
    mat_harp = create_pbr_material("piano_gold_harp", preset="gold_flake_harp", tex_res=512, normal_strength=1.1, coat_weight=0.55, coat_roughness=0.14)
    mat_strings = create_pbr_material("piano_strings", base_color=(0.86, 0.84, 0.78, 1.0), metallic=0.96, roughness=0.14)
    mat_felt = create_pbr_material("piano_felt_red", base_color=(0.58, 0.035, 0.045, 1.0), roughness=0.94, metallic=0.0)
    mat_brass = create_pbr_material("piano_brass", preset="brushed_engraved_brass", tex_res=512, tint=(1.12, 1.02, 0.76), normal_strength=0.85, coat_weight=0.45)
    mat_spruce = create_pbr_material("piano_spruce_soundboard", preset="spruce_soundboard", tex_res=512, normal_strength=0.9, coat_weight=0.25)
    mat_damper_w = create_pbr_material("piano_damper_wood", base_color=(0.04, 0.032, 0.028, 1.0), roughness=0.22, coat_weight=0.65)
    mat_pins = create_pbr_material("piano_tuning_pins", base_color=(0.48, 0.52, 0.58, 1.0), metallic=0.95, roughness=0.20)
    mat_bass_str = create_pbr_material("piano_copper_bass_strings", base_color=(0.84, 0.48, 0.24, 1.0), metallic=0.96, roughness=0.18)

    mats = [mat_lacq, mat_harp, mat_strings, mat_felt, mat_brass, mat_spruce, mat_damper_w, mat_pins, mat_bass_str]
    bm = bmesh.new()

    outer_rim = steinway_outline_2d(inset=0.0)
    inner_rim = steinway_outline_2d(inset=0.056)
    harp_rim = steinway_outline_2d(inset=0.078)

    # 1. HOLLOW SCULPTED S-CURVE STEINWAY RIM + SITKA SPRUCE SOUNDBOARD (Z = 0.675..0.978)
    add_rounded_rim_wall(bm, outer_rim, inner_rim, z_bot=0.675, z_top=0.978, mat_idx=0, cap_bottom=True)
    # Varnished Sitka spruce soundboard recessed inside rim (Z = 0.740..0.774)
    add_beveled_slab_contour(bm, inner_rim, 0.740, 0.774, mat_side=5, mat_top=5, bevel=0.004)
    # Sculpted curved maple treble & bass acoustic bridges across soundboard
    treble_bridge = [
        Vector(( 0.46, -0.20, 0.786)), Vector(( 0.26, 0.02, 0.788)),
        Vector(( 0.04,  0.34, 0.790)), Vector((-0.24, 0.72, 0.790)),
        Vector((-0.52,  1.10, 0.788)),
    ]
    add_tube_along_curve(bm, treble_bridge, [0.020] * len(treble_bridge), segs=8, mat_idx=5)
    bass_bridge = [
        Vector((-0.18, 0.88, 0.818)), Vector((-0.02, 1.12, 0.820)), Vector((0.06, 1.32, 0.818)),
    ]
    add_tube_along_curve(bm, bass_bridge, [0.022] * 3, segs=8, mat_idx=5)

    # 2. MUSEUM CAST-IRON GOLD-FLAKE HARP PLATE WITH LIGHTENING HOLES, RIBS & BOLTS!
    # Cast-iron rear plate deck + curved flanged perimeter collar
    add_beveled_slab_contour(bm, harp_rim, 0.796, 0.812, mat_side=1, mat_top=1, bevel=0.005)
    # 4 Authentic Recessed Cast-Iron Soundboard Lightening Holes (spruce dark-recessed disc + raised bronze porthole ring!)
    for hx, hy, hr in [(-0.22, 1.24, 0.135), (-0.42, 0.86, 0.115), (-0.08, 0.62, 0.095), (-0.48, 0.42, 0.085)]:
        add_cylinder(bm, (hx, hy, 0.808), (hx, hy, 0.8145), hr, hr, segs=24, mat_idx=5)
        add_torus_ring(bm, (hx, hy, 0.818), hr + 0.012, 0.018, maj_segs=28, min_segs=10, mat_idx=1)
    # 5 Bold Sculpted Radial Cast-Iron Tension Strut Bars (iconic Steinway Model D harp geometry!)
    struts = [
        ((-0.62, -0.44, 0.838), (-0.64,  1.38, 0.834), 0.026),
        ((-0.34, -0.44, 0.840), (-0.46,  1.44, 0.836), 0.024),
        ((-0.02, -0.44, 0.842), (-0.12,  1.46, 0.836), 0.028),
        (( 0.28, -0.44, 0.840), ( 0.12,  1.22, 0.836), 0.024),
        (( 0.56, -0.44, 0.838), ( 0.28,  0.42, 0.834), 0.022),
        # Cross-arch treble brace bar
        ((-0.66, -0.32, 0.848), ( 0.66, -0.32, 0.848), 0.022),
    ]
    for p0, p1, sr in struts:
        add_cylinder(bm, p0, p1, sr, sr * 0.92, segs=12, mat_idx=1)
        # Flanged cast bolt bosses at strut junctions
        add_cylinder(bm, (p0[0], p0[1], 0.812), (p0[0], p0[1], 0.862), sr * 1.45, sr * 1.25, segs=10, mat_idx=1)
        add_cylinder(bm, (p1[0], p1[1], 0.812), (p1[0], p1[1], 0.858), sr * 1.40, sr * 1.20, segs=10, mat_idx=1)
    # 18 Recessed Hex Plate Bolts & Brass Washers around harp perimeter
    for k in range(0, len(harp_rim), 5):
        bx, by = harp_rim[k]
        if by > -0.50:
            add_cylinder(bm, (bx * 0.92, by * 0.96, 0.810), (bx * 0.92, by * 0.96, 0.832), 0.014, 0.014, segs=6, mat_idx=4)
    # Cast relief Steinway medallion crest bar across center rib
    add_beveled_box(bm, (-0.12, 0.22, 0.835), (0.34, 0.075, 0.022), bevel_w=0.005, mat_idx=4, rot_euler=(0, 0, math.radians(-14.0)))

    # 3. DENSE SLANTED TUNING PIN BANK (216 pins), BRASS AGRAFFES, HITCH PINS & FELT BRAID!
    # Laminated wood/gold pinblock bar behind fallboard (Y = -0.58..-0.40)
    add_beveled_box(bm, (0.0, -0.49, 0.816), (1.36, 0.19, 0.028), bevel_w=0.005, mat_idx=1)
    # 3 dense staggered rows of 72 slanted blued-steel tuning pins (216 pins total!)
    for row_i, py in enumerate((-0.555, -0.495, -0.435)):
        for k in range(72):
            px = -0.635 + k * (1.270 / 71.0) + (0.004 if row_i % 2 else 0.0)
            # Slight authentic 7-degree backward lean on every tuning pin!
            add_cylinder(bm, (px, py, 0.822), (px, py - 0.005, 0.864), 0.0036, 0.0032, segs=6, mat_idx=7)
    # 68 Machined Brass Agraffe String-Guide Eyelets along capo d'astro bar (Y = -0.34)
    for k in range(68):
        ax = -0.630 + k * (1.260 / 67.0)
        add_cylinder(bm, (ax, -0.355, 0.814), (ax, -0.355, 0.844), 0.0045, 0.0042, segs=6, mat_idx=4)
    # Crimson Braided Wool Hitch-Pin Felt Ribbon following the rear curved harp perimeter!
    felt_pts = [Vector((x * 0.94, y * 0.97, 0.818)) for x, y in harp_rim if y > 0.02]
    if len(felt_pts) >= 4:
        add_tube_along_curve(bm, felt_pts, [0.011] * len(felt_pts), segs=6, mat_idx=3)
        # 48 steel hitch pins behind the crimson felt braid
        for idx in range(0, len(felt_pts), max(1, len(felt_pts) // 48)):
            fp = felt_pts[idx]
            add_cylinder(bm, (fp.x, fp.y, 0.812), (fp.x, fp.y + 0.004, 0.840), 0.0030, 0.0028, segs=5, mat_idx=7)

    # 4. REALISTIC INDIVIDUAL WOODEN & CRIMSON-FELT DAMPER ROW + GUIDE WIRES!
    # Brass damper lift rail spanning above damper wires (Y = -0.26)
    add_cylinder(bm, (-0.64, -0.255, 0.848), (0.38, -0.255, 0.848), 0.007, 0.007, segs=10, mat_idx=4)
    # 58 Individual Sculpted Ebony-Wood Damper Heads + Plush Crimson Felt Cushions + Steel Guide Wires!
    for k in range(58):
        dx = -0.615 + k * (0.980 / 57.0)
        dy = -0.225 + 0.055 * ((k / 57.0) ** 1.2)
        # Crimson wool felt under-cushion resting on strings
        add_beveled_box(bm, (dx, dy, 0.846), (0.0115, 0.052, 0.014), bevel_w=0.002, bevel_segs=1, mat_idx=3)
        # Beveled dark lacquered hardwood damper head sitting cleanly atop felt!
        add_beveled_box(bm, (dx, dy, 0.861), (0.0125, 0.056, 0.018), bevel_w=0.003, bevel_segs=1, mat_idx=6)
        # Vertical bright steel damper guide wire
        add_cylinder(bm, (dx, dy, 0.810), (dx, dy, 0.858), 0.0014, 0.0014, segs=4, mat_idx=7)

    # 5. ANISOTROPIC OVERSTRUNG COPPER BASS + SILVER-STEEL TREBLE STRINGS (148 STRINGS!)
    # 104 bright silver-steel treble unison strings (spanning X = -0.24..+0.62)
    for k in range(104):
        t = k / 103.0
        sx = -0.22 + t * 0.84
        # Smooth harp curve rear hitch target
        ey = 1.42 * ((1.0 - t) ** 1.32) + (-0.06) * (t ** 0.85)
        ex = sx * (0.58 + 0.36 * t) - 0.14 * (1.0 - t)
        add_cylinder(bm, (sx, -0.45, 0.834), (ex, ey, 0.824), 0.0015, 0.0015, segs=4, mat_idx=2)
    # 44 gleaming copper-wound overstrung bass strings fanning diagonally OVER the treble fan!
    for k in range(44):
        t = k / 43.0
        sx = -0.62 + t * 0.38
        ex = -0.02 + t * 0.14
        ey = 1.46 - t * 0.42
        add_cylinder(bm, (sx, -0.46, 0.856), (ex, ey, 0.838), 0.0024, 0.0024, segs=5, mat_idx=8)

    # 6. EXACT MILLIMETER RECESSED KEYBED (Z=0.730, X=[-0.651,0.651], Y=[-1.068,-0.737] — NO KEYS!)
    # Lower beveled ebony keybed floor slab (width 1.43m so it tucks cleanly inside the X=+-0.718 cheek blocks with ZERO coplanar z-fighting!)
    add_beveled_box(bm, (0.0, -0.892, 0.702), (1.430, 0.426, 0.056), bevel_w=0.008, bevel_segs=2, mat_idx=0)
    # Rounded front keyslip rail (inner lip at Y = -1.068, outer front at Y = -1.104)
    add_beveled_box(bm, (0.0, -1.086, 0.736), (1.360, 0.036, 0.048), bevel_w=0.009, bevel_segs=3, mat_idx=0)
    # Delicate brushed-brass horizontal keyslip pinstripe inlay & keyhole escutcheon
    add_cylinder(bm, (-0.655, -1.105, 0.718), (0.655, -1.105, 0.718), 0.0026, 0.0026, segs=8, mat_idx=4)
    add_beveled_box(bm, (0.0, -1.105, 0.738), (0.042, 0.006, 0.020), bevel_w=0.002, mat_idx=4)
    # Plush crimson wool felt strips lining rear keybed & front keyslip lip
    add_beveled_box(bm, (0.0, -0.742, 0.738), (1.300, 0.018, 0.015), bevel_w=0.003, mat_idx=3)
    add_beveled_box(bm, (0.0, -1.066, 0.734), (1.300, 0.008, 0.010), bevel_w=0.002, mat_idx=3)

    # High-Res 24-Station x 24-Segment Smooth Sculpted Steinway S-Curve Arm Cheek Blocks (ZERO jagged diagonals or z-fighting!)
    for sx in (-1.0, 1.0):
        cx = sx * 0.718
        n_ck_len = 24
        n_ck_prof = 24
        c_rings = []
        for idx in range(n_ck_len):
            t = idx / (n_ck_len - 1)  # 0=case front (-0.678) -> 1=front scroll volute (-1.104)
            cy = -0.678 - t * 0.426
            # Smooth S-curve top sweep from rim brow (Z=0.962) gracefully down to rounded keybed nose (Z=0.778)
            s_curve = 0.5 - 0.5 * math.cos(t * math.pi)
            z_top_c = 0.964 * (1.0 - s_curve) + 0.782 * s_curve
            z_bot_c = 0.675 * (1.0 - t * 0.14) + 0.675 * (t * 0.14)
            # Subtle graceful rounding taper right at the front tip
            tip_taper = 1.0 - 0.14 * (max(0.0, t - 0.85) / 0.15) ** 2.0
            hw_c = 0.064 * tip_taper
            z_mid_c = 0.5 * (z_top_c + z_bot_c)
            hh_c = 0.5 * (z_top_c - z_bot_c)
            ring = []
            for j in range(n_ck_prof):
                a = 2.0 * math.pi * j / n_ck_prof
                ca, sa = math.cos(a), math.sin(a)
                # Superellipse smooth rounded Steinway cheek cross-section (p=3.6: flat sides + silky rounded corners!)
                sx_e = (1.0 if ca >= 0 else -1.0) * (abs(ca) ** 0.56) * hw_c
                sz_e = (1.0 if sa >= 0 else -1.0) * (abs(sa) ** 0.56) * hh_c
                ring.append(bm.verts.new((cx + sx_e, cy, z_mid_c + sz_e)))
            c_rings.append(ring)

        for i in range(n_ck_len - 1):
            r0, r1 = c_rings[i], c_rings[i + 1]
            for j in range(n_ck_prof):
                jn = (j + 1) % n_ck_prof
                f = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
                f.material_index = 0
                f.smooth = True
        # Smooth rounded dome cap closing the front volute nose cleanly (ZERO harsh planar cutoff!)
        c_front_ctr = bm.verts.new((cx, -1.114, 0.728))
        c_back_ctr = bm.verts.new((cx, -0.675, 0.820))
        for j in range(n_ck_prof):
            jn = (j + 1) % n_ck_prof
            ff = bm.faces.new((c_rings[-1][j], c_front_ctr, c_rings[-1][jn]))
            ff.material_index = 0
            ff.smooth = True
            fb = bm.faces.new((c_rings[0][jn], c_back_ctr, c_rings[0][j]))
            fb.material_index = 0
            fb.smooth = True
        # Delicate lower brass trim pinstripe along outer cheek shoulder
        add_cylinder(bm, (cx + sx * 0.065, -0.69, 0.718), (cx + sx * 0.065, -1.08, 0.718), 0.0028, 0.0028, segs=8, mat_idx=4)

    # Open Rolled-Back Fallboard & Sculpted Rounded Nameboard Brow (Y = -0.737..-0.655)
    add_beveled_box(bm, (0.0, -0.712, 0.818), (1.304, 0.050, 0.158), bevel_w=0.016, bevel_segs=3, mat_idx=0)
    # Brushed-gold framed fallboard Steinway medallion emblem strip
    add_beveled_box(bm, (0.0, -0.738, 0.822), (0.310, 0.005, 0.024), bevel_w=0.001, mat_idx=4)
    add_cylinder(bm, (-0.755, -0.665, 0.928), (0.755, -0.665, 0.928), 0.044, 0.044, segs=22, mat_idx=0)

    # 7. HIGH-POLY SMOOTH VICTORIAN SCROLL OPENWORK MUSIC DESK (Z = 0.98..1.27, Y = -0.60..-0.48)
    for sx in (-0.69, 0.69):
        add_beveled_box(bm, (sx, -0.52, 0.956), (0.048, 0.34, 0.024), bevel_w=0.006, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.585, 0.974), (0.980, 0.072, 0.020), bevel_w=0.006, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.618, 0.988), (0.980, 0.016, 0.024), bevel_w=0.005, bevel_segs=2, mat_idx=0)
    for bx in (-0.28, 0.28):
        add_cylinder(bm, (bx, -0.612, 0.980), (bx, -0.612, 1.016), 0.006, 0.004, segs=10, mat_idx=4)

    # Outer desk molding frame tilted 18 deg + smooth 28-segment Bezier Victorian scroll tendrils!
    tilt_m = Euler((math.radians(-18.0), 0.0, 0.0), "XYZ").to_matrix()
    desk_ctr = Vector((0.0, -0.535, 1.125))
    def desk_pt(lx, lz):
        return desk_ctr + tilt_m @ Vector((lx, 0.0, lz))
    # Smooth outer rail frame
    for p0, p1 in [
        (desk_pt(-0.45,  0.135), desk_pt(0.45,  0.135)),
        (desk_pt(-0.45, -0.130), desk_pt(0.45, -0.130)),
        (desk_pt(-0.45, -0.130), desk_pt(-0.45, 0.135)),
        (desk_pt( 0.45, -0.130), desk_pt( 0.45, 0.135)),
    ]:
        add_cylinder(bm, p0, p1, 0.012, 0.012, segs=12, mat_idx=0)
    # Central classical lyre motif + mirrored double-S Victorian acanthus scroll flourishes (smooth tubes!)
    for sx in (-1.0, 1.0):
        # Inner lyre S-curve horn
        lyre_2d = sample_cubic_bezier_2d((sx * 0.015, -0.115), (sx * 0.11, -0.08), (sx * 0.12, 0.06), (sx * 0.045, 0.112), steps=22)
        add_tube_along_curve(bm, [desk_pt(x, z) for x, z in lyre_2d], [0.0085] * len(lyre_2d), segs=10, mat_idx=0)
        # Sweeping outer botanical scroll tendril 1
        sc1 = sample_cubic_bezier_2d((sx * 0.075, -0.02), (sx * 0.18, 0.13), (sx * 0.34, 0.11), (sx * 0.38, -0.01), steps=26)
        add_tube_along_curve(bm, [desk_pt(x, z) for x, z in sc1], [0.008 * (1.0 - 0.35 * (i / 25.0)) for i in range(len(sc1))], segs=10, mat_idx=0)
        # Counter-curling scroll tendril 2
        sc2 = sample_cubic_bezier_2d((sx * 0.38, -0.01), (sx * 0.40, -0.11), (sx * 0.24, -0.12), (sx * 0.18, -0.04), steps=22)
        add_tube_along_curve(bm, [desk_pt(x, z) for x, z in sc2], [0.0075] * len(sc2), segs=10, mat_idx=0)
        # Inner spiral curl flourish
        sc3 = sample_cubic_bezier_2d((sx * 0.18, -0.04), (sx * 0.15, 0.04), (sx * 0.28, 0.06), (sx * 0.29, -0.01), steps=18)
        add_tube_along_curve(bm, [desk_pt(x, z) for x, z in sc3], [0.006] * len(sc3), segs=8, mat_idx=4)
    # 3 slender brass lyre center strings
    for bx in (-0.024, 0.0, 0.024):
        add_cylinder(bm, desk_pt(bx, -0.105), desk_pt(bx, 0.108), 0.0022, 0.0022, segs=6, mat_idx=4)

    # 8. THREE TURNED & 12-FLUTED CLASSICAL SPADE LEGS + ORNATE BRASS TWIN-WHEEL CASTERS! (Z=0.000..0.675)
    leg_coords = [(-0.66, -0.66), (0.66, -0.66), (-0.28, 1.34)]
    for lx, ly in leg_coords:
        # Carved beveled upper leg mounting block under rim
        add_beveled_box(bm, (lx, ly, 0.635), (0.165, 0.165, 0.085), bevel_w=0.012, bevel_segs=2, mat_idx=0)
        # Turned acanthus neck collar (Z = 0.50..0.60)
        neck_p = [(0.068, 0.595), (0.056, 0.575), (0.072, 0.555), (0.054, 0.525), (0.064, 0.505)]
        add_lathe(bm, neck_p, segs=24, center=(lx, ly, 0), mat_idx=0)
        # 12-Fluted Classical Tapered Shaft (Z = 0.125..0.505)
        n_ang = 48
        flute_rings = []
        for iz in range(10):
            tz = iz / 9.0
            z = 0.125 + tz * 0.380
            r_base = 0.036 + tz * 0.026
            f_depth = 0.005 * math.sin(tz * math.pi)
            ring = []
            for j in range(n_ang):
                a = 2.0 * math.pi * j / n_ang
                sc = max(0.0, math.cos(a * 12.0))
                rr = r_base - f_depth * (sc ** 1.5)
                ring.append(bm.verts.new((lx + math.cos(a) * rr, ly + math.sin(a) * rr, z)))
            flute_rings.append(ring)
        for iz in range(9):
            r0, r1 = flute_rings[iz], flute_rings[iz + 1]
            for j in range(n_ang):
                jn = (j + 1) % n_ang
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                f.material_index = 0
                f.smooth = True
        # Turned brass ankle ferrule socket (Z = 0.082..0.135)
        add_lathe(bm, [(0.038, 0.135), (0.042, 0.122), (0.034, 0.105), (0.042, 0.088), (0.026, 0.080)], segs=20, center=(lx, ly, 0), mat_idx=4)
        # Ornate Brass Twin-Wheel Steinway Concert Caster (wheels flush at EXACT Z = 0.000!)
        # Swivel fork housing
        add_beveled_box(bm, (lx, ly - 0.015, 0.056), (0.058, 0.048, 0.038), bevel_w=0.006, mat_idx=4)
        # Horizontal axle pin + dual beveled solid brass wheels (radius = 0.038, center Z = 0.038 -> bottom = 0.000!)
        add_cylinder(bm, (lx - 0.036, ly - 0.024, 0.038), (lx + 0.036, ly - 0.024, 0.038), 0.008, 0.008, segs=10, mat_idx=4)
        for wx in (-0.022, 0.022):
            add_lathe(bm, [(0.010, -0.009), (0.035, -0.009), (0.038, -0.004), (0.038, 0.004), (0.035, 0.009), (0.010, 0.009)], segs=22, center=(lx + wx, ly - 0.024, 0.038), mat_idx=4, axis="X")

    # 9. SCULPTED 3-PEDAL VICTORIAN LYRE WITH CURVED BRASS PEDALS & DIAGONAL BRACES!
    add_beveled_box(bm, (0.0, -0.44, 0.652), (0.34, 0.14, 0.048), bevel_w=0.008, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.44, 0.115), (0.31, 0.115, 0.095), bevel_w=0.014, bevel_segs=2, mat_idx=0)
    # Turned decorative twin lyre columns + 3 brass pedal push-rods + 2 diagonal rear brass tension braces
    for sx in (-0.115, 0.115):
        add_lathe(bm, [(0.022, 0.155), (0.028, 0.18), (0.018, 0.36), (0.026, 0.58), (0.022, 0.64)], segs=16, center=(sx, -0.44, 0), mat_idx=0)
        add_cylinder(bm, (sx * 0.9, -0.39, 0.14), (sx * 1.1, 0.16, 0.66), 0.0085, 0.0085, segs=10, mat_idx=4)
    for px in (-0.072, 0.0, 0.072):
        add_cylinder(bm, (px, -0.44, 0.155), (px, -0.44, 0.645), 0.006, 0.006, segs=8, mat_idx=4)
        # Anatomically curved contoured brass grand piano pedal!
        p_pts = [Vector((px, -0.46, 0.105)), Vector((px, -0.54, 0.092)), Vector((px, -0.60, 0.088))]
        add_tube_along_curve(bm, p_pts, [0.011, 0.015, 0.018], segs=10, mat_idx=4)

    # 10. TURNED TAPERED BRASS LID PROP STICK + SOCKET CUP + OPEN CURVED HINGED LID + FOLDED FLAP!
    # Turned brass receiver cup seated on inner treble rim
    add_lathe(bm, [(0.022, 0.955), (0.026, 0.975), (0.018, 0.992)], segs=16, center=(0.64, -0.18, 0), mat_idx=4)
    # Turned tapered solid brass lid prop stick rising to support the open grand lid cleanly!
    lid_ang = math.radians(34.5)
    hinge_x, hinge_z = -0.785, 0.982
    prop_bot = Vector((0.64, -0.18, 0.978))
    # Compute exact point on open lid underside above X=0.46!
    lid_local_x = 0.46 - hinge_x  # 1.245m from hinge
    prop_top = Vector((hinge_x + lid_local_x * math.cos(lid_ang), -0.18, hinge_z + lid_local_x * math.sin(lid_ang) - 0.012))
    # Multi-station turned tapered brass prop with decorative mid-rings!
    p_dir = prop_top - prop_bot
    prop_pts = [prop_bot + p_dir * (i / 12.0) for i in range(13)]
    prop_rads = [0.011, 0.015, 0.013, 0.015, 0.014, 0.013, 0.012, 0.011, 0.010, 0.009, 0.011, 0.009, 0.007]
    add_tube_along_curve(bm, prop_pts, prop_rads, segs=16, mat_idx=4)

    # 3 Ornate Machined Brass Barrel Spine Hinges along left bass spine (X = -0.785)
    for hy in (-0.42, 0.34, 1.05):
        add_cylinder(bm, (-0.790, hy - 0.045, 0.980), (-0.790, hy + 0.045, 0.980), 0.011, 0.011, segs=12, mat_idx=4)
        add_beveled_box(bm, (-0.792, hy, 0.962), (0.010, 0.092, 0.036), bevel_w=0.002, mat_idx=4)

    # Sculpted High-Res Curved Mirror-Lacquer Open Lid (96-segment smooth S-curve + folded front flap!)
    bm_lid = bmesh.new()
    lid_2d = steinway_outline_2d(inset=-0.012)
    add_beveled_slab_contour(bm_lid, lid_2d, 0.0, 0.032, mat_side=0, mat_top=0, bevel=0.007)
    # Folded-back hinged front lid-flap resting gracefully atop open lid!
    flap_2d = [(-0.78, -0.68), (0.78, -0.68), (0.78, -0.34), (-0.78, -0.34)]
    add_beveled_slab_contour(bm_lid, flap_2d, 0.034, 0.062, mat_side=0, mat_top=0, bevel=0.006)
    # Transform lid vertices around left bass spine hinge (X = -0.785, Z = 0.982) by +34.5 deg (lifting treble side +X up!)
    rot_lid = Euler((0.0, -lid_ang, 0.0), "XYZ").to_matrix()
    for v in bm_lid.verts:
        rel = Vector((v.co.x - hinge_x, v.co.y, v.co.z))
        rot_p = rot_lid @ rel
        v.co = Vector((hinge_x + rot_p.x, rot_p.y, hinge_z + rot_p.z))

    # Merge lid smoothly into single hero mesh (or keep clean single mesh matching concert_grand_piano.glb!)
    ensure_box_uvs(bm, scale=0.75)
    ensure_box_uvs(bm_lid, scale=0.75)
    body_obj = bmesh_to_object("ConcertGrandPiano", bm, mats, auto_box_uv_scale=None)
    lid_obj = bmesh_to_object("Piano_Lid", bm_lid, mats, auto_box_uv_scale=None)
    lid_obj.parent = body_obj

    # CRITICAL: center_xy=False, flush_z=False so exact keybed coordinates match clair-de-lune.js 1-to-1!
    return finalize_and_export_glb(
        [body_obj, lid_obj],
        "clair_steinway_hero_v4.glb",
        center_xy=False,
        flush_z=False,
        ao_samples=10,
        ao_dark_floor=0.52,
        webp_quality=80,
    )


# ==============================================================================
# 2. TUFTED CHESTERFIELD CONCERT BENCH (clair_piano_bench_v4.glb)
# ==============================================================================
def build_clair_piano_bench():
    clear_scene()
    mat_leather = create_pbr_material("bench_chesterfield_leather", preset="chesterfield_leather", tex_res=512, normal_strength=1.25, coat_weight=0.28, coat_roughness=0.22)
    mat_ebony = create_pbr_material("piano_ebony_lacquer", preset="piano_obsidian_lacquer", tex_res=512, normal_strength=0.18, coat_weight=1.0, coat_roughness=0.03)
    mat_brass = create_pbr_material("piano_brass", preset="brushed_engraved_brass", tex_res=512, tint=(1.12, 1.02, 0.76), normal_strength=0.85)

    mats = [mat_leather, mat_ebony, mat_brass]
    bm = bmesh.new()

    # Dimensions: 0.88m wide (X in [-0.44, 0.44]), 0.39m deep (Y in [-0.195, 0.195]), 0.49m tall (Z in [0, 0.49])
    # 1. Plump Sculpted Diamond-Tufted Chesterfield Leather Cushion (Z = 0.408..0.490)
    tufts = [
        (-0.30,  0.078), (-0.10,  0.078), (0.10,  0.078), (0.30,  0.078),
        (-0.20,  0.000), ( 0.00,  0.000), (0.20,  0.000),
        (-0.30, -0.078), (-0.10, -0.078), (0.10, -0.078), (0.30, -0.078),
    ]
    nx, ny = 44, 22
    hw, hd = 0.435, 0.192
    z_base = 0.408
    grid_top = []
    grid_bot = []
    uv_layer = bm.loops.layers.uv.verify()

    for iy in range(ny + 1):
        ty = iy / ny
        y = (ty * 2.0 - 1.0) * hd
        row_t = []
        row_b = []
        for ix in range(nx + 1):
            tx = ix / nx
            x = (tx * 2.0 - 1.0) * hw
            # Rounded pillow edge falloff near borders
            ex = max(0.0, 1.0 - (abs(x) / hw) ** 6.0)
            ey = max(0.0, 1.0 - (abs(y) / hd) ** 6.0)
            pillow = 0.076 * ((ex * ey) ** 0.34)
            # Sculpted deep radial button tuft wells + subtle diagonal diamond crease folds!
            well = 0.0
            for bx, by in tufts:
                d2 = (x - bx) ** 2 + (y - by) ** 2
                well += 0.028 * math.exp(-d2 / (0.044 ** 2))
            # Subtle diagonal diamond quilting creases
            diag1 = math.sin((x * 15.708 + y * 20.13) * 1.0) ** 2
            diag2 = math.sin((x * 15.708 - y * 20.13) * 1.0) ** 2
            crease = 0.0055 * (1.0 - min(diag1, diag2)) * (ex * ey)
            # Crown swell between buttons
            zt = z_base + max(0.012, pillow - well - crease)
            row_t.append(bm.verts.new((x, y, zt)))
            row_b.append(bm.verts.new((x * 0.98, y * 0.98, z_base)))
        grid_top.append(row_t)
        grid_bot.append(row_b)

    for iy in range(ny):
        for ix in range(nx):
            f = bm.faces.new((grid_top[iy][ix], grid_top[iy][ix + 1], grid_top[iy + 1][ix + 1], grid_top[iy + 1][ix]))
            f.material_index = 0
            f.smooth = True
            u0, u1 = ix / nx * 2.0, (ix + 1) / nx * 2.0
            v0, v1 = iy / ny, (iy + 1) / ny
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv
    # Close cushion sides & bottom cleanly
    for ix in range(nx):
        for r_t, r_b, flip in [(grid_top[0], grid_bot[0], True), (grid_top[ny], grid_bot[ny], False)]:
            verts = (r_b[ix], r_b[ix + 1], r_t[ix + 1], r_t[ix]) if flip else (r_t[ix], r_t[ix + 1], r_b[ix + 1], r_b[ix])
            f = bm.faces.new(verts)
            f.material_index = 0
            f.smooth = True
    for iy in range(ny):
        for col_idx, flip in [(0, False), (nx, True)]:
            verts = (grid_bot[iy][col_idx], grid_bot[iy + 1][col_idx], grid_top[iy + 1][col_idx], grid_top[iy][col_idx]) if flip else (grid_top[iy][col_idx], grid_top[iy + 1][col_idx], grid_bot[iy + 1][col_idx], grid_bot[iy][col_idx])
            f = bm.faces.new(verts)
            f.material_index = 0
            f.smooth = True
    # 11 Domed Leather-Covered Chesterfield Tuft Buttons nestled cleanly inside every dimple!
    for bx, by in tufts:
        res_btn = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0, matrix=Matrix.Translation((bx, by, z_base + 0.052)) @ Matrix.Diagonal((0.013, 0.013, 0.007, 1.0)))
        bs = set(res_btn["verts"])
        for f in bm.faces:
            if all(v in bs for v in f.verts):
                f.material_index = 0
                f.smooth = True
    # Leather welt piping trim cord encircling lower cushion perimeter
    for sx, sy, w_l, rot_z in [(0, -hd, hw * 1.98, 0), (0, hd, hw * 1.98, 0), (-hw, 0, hd * 1.98, math.pi * 0.5), (hw, 0, hd * 1.98, math.pi * 0.5)]:
        ca, sa = math.cos(rot_z), math.sin(rot_z)
        add_cylinder(bm, (sx - ca * w_l * 0.5, sy - sa * w_l * 0.5, z_base + 0.008), (sx + ca * w_l * 0.5, sy + sa * w_l * 0.5, z_base + 0.008), 0.009, 0.009, segs=8, mat_idx=0)

    # 2. Beveled Piano-Black Ebony Apron + Knurled Brass Height-Adjustment Side Knobs! (Z = 0.340..0.408)
    add_beveled_box(bm, (0.0, 0.0, 0.376), (0.848, 0.364, 0.068), bevel_w=0.008, bevel_segs=2, mat_idx=1)
    add_beveled_box(bm, (0.0, 0.0, 0.344), (0.864, 0.378, 0.014), bevel_w=0.004, mat_idx=1)
    # Twin machined knurled brass concert adjustment knobs on left & right ends
    for sx in (-1.0, 1.0):
        add_lathe(bm, [(0.016, 0.0), (0.022, 0.008), (0.014, 0.016), (0.032, 0.022), (0.035, 0.038), (0.028, 0.044), (0.004, 0.046)], segs=24, center=(sx * 0.422, 0.0, 0.374), mat_idx=2, axis="X" if sx > 0 else "X")
        if sx < 0:
            # Mirror knob geometry cleanly onto -X
            add_lathe(bm, [(0.004, -0.046), (0.028, -0.044), (0.035, -0.038), (0.032, -0.022), (0.014, -0.016), (0.022, -0.008), (0.016, 0.0)], segs=24, center=(sx * 0.422, 0.0, 0.374), mat_idx=2, axis="X")

    # 3. Four Fluted Tapered Ebony Concert Legs with Gleaming Brass Ferrules (Z = 0.000..0.344)
    for lx in (-0.372, 0.372):
        for ly in (-0.138, 0.138):
            # Turned upper collar & tapered shaft
            add_lathe(bm, [(0.024, 0.344), (0.028, 0.315), (0.022, 0.295), (0.025, 0.275), (0.016, 0.055)], segs=18, center=(lx, ly, 0.0), mat_idx=1)
            # Machined brass tapered ankle ferrule flush at Z = 0.000!
            add_lathe(bm, [(0.017, 0.062), (0.0185, 0.055), (0.0155, 0.012), (0.016, 0.000), (0.002, 0.000)], segs=18, center=(lx, ly, 0.0), mat_idx=2)

    ensure_box_uvs(bm, scale=1.6)
    obj = bmesh_to_object("ClairPianoBench", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "clair_piano_bench_v4.glb", center_xy=True, flush_z=True, ao_samples=14, ao_dark_floor=0.46)


# ==============================================================================
# 3. 20-FLUTE CLASSICAL MARBLE PEDESTAL (clair_marble_pedestal_v4.glb)
# ==============================================================================
def build_clair_marble_pedestal():
    clear_scene()
    mat_marble = create_pbr_material("pedestal_veined_marble", preset="veined_marble", tex_res=512, normal_strength=1.15, coat_weight=0.32, coat_roughness=0.16)
    mat_brass = create_pbr_material("pedestal_brass_collar", preset="brushed_engraved_brass", tex_res=512, tint=(1.12, 1.02, 0.76), normal_strength=0.9)

    mats = [mat_marble, mat_brass]
    bm = bmesh.new()

    # Exact target: 1.000m tall, base flush Y=0, beveled top pad 0.42 x 0.42m!
    # 1. Stepped Square Classical Plinth Base (Z = 0.000..0.118)
    add_beveled_box(bm, (0, 0, 0.038), (0.440, 0.440, 0.076), bevel_w=0.008, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0, 0, 0.094), (0.396, 0.396, 0.044), bevel_w=0.007, bevel_segs=2, mat_idx=0)

    # 2. Turned Classical Attic Base Molding (Lower Torus - Scotia - Upper Torus, Z = 0.114..0.228)
    attic_p = [
        (0.010, 0.114), (0.196, 0.114), (0.204, 0.132), (0.194, 0.150),
        (0.168, 0.162), (0.162, 0.178), (0.174, 0.194), (0.182, 0.208),
        (0.168, 0.222), (0.148, 0.228),
    ]
    add_lathe(bm, attic_p, segs=48, center=(0, 0, 0), mat_idx=0, uv_v_scale=1.6)
    # Lower machined brushed-brass astragal collar ring
    add_torus_ring(bm, (0, 0, 0.228), 0.152, 0.012, maj_segs=48, min_segs=10, mat_idx=1)

    # 3. 20-Flute Concave Classical Marble Shaft with Crisp Fillets (Z = 0.228..0.818)
    n_flutes = 20
    pts_per_flute = 7
    n_ang = n_flutes * pts_per_flute  # 140 angular vertices for razor-smooth concave flutes!
    n_z = 12
    shaft_rings = []
    uv_layer = bm.loops.layers.uv.verify()
    for iz in range(n_z):
        tz = iz / (n_z - 1)
        z = 0.228 + tz * 0.590
        # Classical subtle entasis swell & taper
        r_outer = 0.146 * (1.0 - 0.065 * tz + 0.018 * math.sin(tz * math.pi))
        # Flutes terminate gracefully into rounded apophyge scoops near bottom & top!
        flute_env = math.sin(min(1.0, max(0.0, (tz - 0.04) / 0.92)) * math.pi) ** 0.35
        depth = 0.0125 * flute_env
        ring = []
        for j in range(n_ang):
            a = 2.0 * math.pi * j / n_ang
            local_u = (j % pts_per_flute) / pts_per_flute  # 0..1 across one flute + fillet
            # Flat crisp classical fillet for [0..0.22], smooth semicircular concave flute for [0.22..1.0]
            if local_u < 0.22:
                carve = 0.0
            else:
                fu = (local_u - 0.22) / 0.78
                carve = math.sin(fu * math.pi) * depth
            rr = r_outer - carve
            ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z)))
        shaft_rings.append(ring)

    for iz in range(n_z - 1):
        r0, r1 = shaft_rings[iz], shaft_rings[iz + 1]
        v0, v1 = iz / (n_z - 1) * 1.4, (iz + 1) / (n_z - 1) * 1.4
        for j in range(n_ang):
            jn = (j + 1) % n_ang
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = 0
            f.smooth = True
            u0, u1 = j / n_ang * 2.0, (j + 1) / n_ang * 2.0
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv

    # 4. Upper Brass Collar Rings + Carved Classical Echinus Capital + Beveled 0.42x0.42 Abacus Pad (Z = 0.818..1.000)
    add_torus_ring(bm, (0, 0, 0.818), 0.142, 0.012, maj_segs=48, min_segs=10, mat_idx=1)
    cap_p = [
        (0.136, 0.818), (0.144, 0.842), (0.156, 0.862), (0.184, 0.892),
        (0.204, 0.922), (0.206, 0.936), (0.010, 0.936),
    ]
    add_lathe(bm, cap_p, segs=48, center=(0, 0, 0), mat_idx=0, uv_v_scale=1.6)
    add_torus_ring(bm, (0, 0, 0.858), 0.156, 0.009, maj_segs=48, min_segs=8, mat_idx=1)
    # Beveled square Abacus Top Pad: exact 0.420 x 0.420m, top surface flush at EXACT Z = 1.000m!
    add_beveled_box(bm, (0, 0, 0.966), (0.420, 0.420, 0.068), bevel_w=0.008, bevel_segs=2, mat_idx=0)

    ensure_box_uvs(bm, scale=1.4)
    obj = bmesh_to_object("ClairMarblePedestal", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "clair_marble_pedestal_v4.glb", center_xy=True, flush_z=True, ao_samples=14, ao_dark_floor=0.46)


# ==============================================================================
# MAIN RUNNER
# ==============================================================================
BUILDERS = [
    ("piano",    "clair_steinway_hero_v4.glb",   build_clair_steinway_hero,   (0.72, 0.84, 1.00)),
    ("bench",    "clair_piano_bench_v4.glb",     build_clair_piano_bench,     (0.88, 0.78, 0.64)),
    ("pedestal", "clair_marble_pedestal_v4.glb", build_clair_marble_pedestal, (0.78, 0.88, 1.00)),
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
            tile_png = os.path.join(PREVIEW_DIR, f"tile_clair_v4_{key}.png")
            render_glb_thumbnail(
                os.path.join(CRAFT_MODELS_DIR, fname),
                tile_png,
                res_x=720,
                res_y=540,
                samples=opts["samples"],
                azim_deg=142.0 if key == "piano" else 38.0,
                elev_deg=24.0 if key != "pedestal" else 18.0,
                accent_rgb=rim_rgb,
            )
            tiles.append(tile_png)

    if manifest_updates:
        update_manifest(manifest_updates)

    if tiles and not opts["no_render"]:
        sheet_out = os.path.join(PREVIEW_DIR, "craft_v3_sheet_clair_v4.png")
        stitch_contact_sheet(tiles, cols=3, out_png=sheet_out)


if __name__ == "__main__":
    main()
