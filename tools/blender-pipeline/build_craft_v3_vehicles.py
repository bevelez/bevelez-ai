#!/usr/bin/env python3
"""
Craft-v3 Pack 2: Museum-Grade Hero Vehicles, Maritime & Sky Craft GLBs
----------------------------------------------------------------------
Builds 7 original Blender 4.5 LTS `.glb` hero vessels & vehicles directly under
`/Users/brandonvelez/Documents/GitHub/bevelez-ai/assets/craft-v3/`:

  1. caldera_crawler_v3.glb     (~5.4m, -Z fwd, Wheel_0..5)        -> Caldera 1200
  2. hypersonic_delta_v3.glb    (~14.0m x 8.5m, -Z fwd)            -> Thermosphere
  3. alpine_snowmobile_v3.glb   (~3.1m, -Z fwd, Handlebar_Steer, Ski_L, Ski_R) -> Whitepine
  4. beaufort_hydrofoil_v3.glb  (~15.5m, -Z fwd)                   -> Beaufort 12
  5. hadal_bathyscaphe_v3.glb   (~5.2m, -Z fwd, Arm_L/R, Thruster_L/R) -> Hadal
  6. aether_sky_frigate_v3.glb  (~18.0m, -Z fwd, Propeller_L/R)    -> Aether Broadside
  7. flying_dutchman_v3.glb     (~24.0m, -Z fwd, billowing sails)  -> Flying Dutchman

All assets feature:
  - Embedded procedural PBR WebP maps (BaseColor + Normal + Packed ORM + Alpha MASK)
  - Raytraced BVH Vertex AO (`COLOR_0`) + Tangent vectors (`TANGENT`)
  - Smooth catenary-sagged rigging/hoses & billowing high-subdivision cloth sails
  - Uncompressed glTF 2.0 (`.glb`, zero Draco, <= 3 MB each, base flush Y=0, -Z forward)

Run headless:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_craft_v3_vehicles.py \
      -- [--only crawler,delta,...] [--no-render] [--samples 20]
"""

import os
import sys
import math
import random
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
    add_uv_card,
    ensure_box_uvs,
    finalize_and_export_glb,
    update_manifest,
    render_glb_thumbnail,
    stitch_contact_sheet,
)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {"only": None, "no_render": False, "samples": 20}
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
# HELPER: CATENARY GRAVITY-SAGGED CABLE / HOSE / RIGGING ROPE
# ==============================================================================
def add_catenary_cable(bm, p0, p1, sag=0.18, radius=0.018, segs_l=10, segs_r=6, mat_idx=0):
    v0 = Vector(p0)
    v1 = Vector(p1)
    pts = []
    for i in range(segs_l + 1):
        t = i / segs_l
        p = v0.lerp(v1, t)
        p.z -= sag * 4.0 * t * (1.0 - t)
        pts.append(p)
    add_tube_along_curve(bm, pts, [radius] * len(pts), segs=segs_r, cap_ends=False, mat_idx=mat_idx)


def add_loft_sections(bm, sections, mat_idx=0, cap_start=True, cap_end=True, uv_scale=0.35):
    """Loft a closed ring sequence `sections = [[Vector, ...], ...]` with identical vertex count."""
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    for sec in sections:
        rings.append([bm.verts.new(Vector(p)) for p in sec])
    n_r = len(rings)
    n_s = len(rings[0])
    for i in range(n_r - 1):
        r0, r1 = rings[i], rings[i + 1]
        v0, v1 = i * uv_scale, (i + 1) * uv_scale
        for j in range(n_s):
            jn = (j + 1) % n_s
            try:
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                f.material_index = mat_idx
                f.smooth = True
                u0, u1 = j / n_s * 2.0, (j + 1) / n_s * 2.0
                for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass
    if cap_start:
        try:
            f = bm.faces.new(list(reversed(rings[0])))
            f.material_index = mat_idx
        except ValueError:
            pass
    if cap_end:
        try:
            f = bm.faces.new(rings[-1])
            f.material_index = mat_idx
        except ValueError:
            pass
    return rings


def _build_billowing_sail(bm, top_l, top_r, bot_l, bot_r, belly=1.25, mat_idx=0, nx=10, nz=10, wave_amp=0.14):
    """Sculpt a wind-billowing draped cloth sail with smooth parabolic belly & horizontal reef wave."""
    uv_layer = bm.loops.layers.uv.verify()
    tl, tr, bl, br = Vector(top_l), Vector(top_r), Vector(bot_l), Vector(bot_r)
    # Wind pushes forward (+Y in Blender = glTF -Z)
    grid = []
    for iz in range(nz + 1):
        v = iz / nz  # 0=bottom hem -> 1=yardarm top
        row = []
        for ix in range(nx + 1):
            u = ix / nx  # 0=port -> 1=starboard
            p = (
                bl * ((1 - u) * (1 - v))
                + br * (u * (1 - v))
                + tr * (u * v)
                + tl * ((1 - u) * v)
            )
            # Parabolic wind belly (strongest in lower-mid sail, pinned at yardarm top)
            billow = math.sin(u * math.pi) * (math.sin(v * math.pi) ** 0.72) * belly
            # Soft cloth vertical drape folds & subtle wind flutter at bottom hem
            folds = wave_amp * math.sin(u * math.pi * 5.0 + v * 1.4) * (1.0 - v)
            p.y += billow + folds
            # Slight downward catenary sag of top/bottom rope edges
            p.z -= 0.14 * math.sin(u * math.pi) * (1.0 - 0.5 * v)
            row.append(bm.verts.new(p))
        grid.append(row)

    for iz in range(nz):
        v0, v1 = iz / nz, (iz + 1) / nz
        for ix in range(nx):
            u0, u1 = ix / nx, (ix + 1) / nx
            try:
                f = bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
                f.material_index = mat_idx
                f.smooth = True
                for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass


# ==============================================================================
# 1. ARMORED 6x6 VOLCANIC CRAWLER (caldera_crawler_v3.glb — Wheel_0..5)
# ==============================================================================
def build_caldera_crawler():
    clear_scene()
    mat_armor = create_pbr_material("crawler_armor_ochre", preset="volcanic_armor_ochre", tex_res=512, normal_strength=1.30, coat_weight=0.08)
    mat_gunmetal = create_pbr_material("crawler_gunmetal", preset="gunmetal_titanium", tex_res=512, normal_strength=1.20)
    mat_tire = create_pbr_material("crawler_rubber_tread", base_color=(0.042, 0.044, 0.048, 1.0), roughness=0.92, metallic=0.0)
    mat_glass = create_pbr_material("crawler_ballistic_glass", base_color=(0.015, 0.025, 0.036, 1.0), roughness=0.04, metallic=0.25, coat_weight=1.0, coat_roughness=0.02)
    mat_vent = create_pbr_material("crawler_thermal_glow", base_color=(1.0, 0.24, 0.02, 1.0), roughness=0.35, emission_color=(1.0, 0.26, 0.03), emission_strength=1.85)
    mat_led = create_pbr_material("crawler_led_headlamp", base_color=(1.0, 0.94, 0.80, 1.0), roughness=0.15, emission_color=(1.0, 0.92, 0.74), emission_strength=6.0)
    mat_shock = create_pbr_material("crawler_shock_red", base_color=(0.76, 0.11, 0.06, 1.0), roughness=0.28, metallic=0.65)

    mats = [mat_armor, mat_gunmetal, mat_tire, mat_glass, mat_vent, mat_led, mat_shock]

    # Root Chassis (5.4m long, forward = Blender +Y -> glTF -Z)
    bm = bmesh.new()

    # Armored V-hull belly skid & tub frame (Z = 0.65..1.18)
    add_beveled_box(bm, (0.0, 0.0, 0.88), (1.72, 4.95, 0.44), bevel_w=0.06, bevel_segs=2, mat_idx=1)
    # Sculpted faceted armored upper fuselage (forward sloped nose -> cab -> armored cargo bay)
    hull_secs = [
        # y, half_w_bot, half_w_top, z_bot, z_mid, z_top
        (-2.55, 0.84, 0.76, 0.92, 1.48, 1.88),  # Rear tail bevel
        (-1.60, 1.04, 0.90, 0.88, 1.56, 2.02),  # Rear bay
        (-0.20, 1.08, 0.92, 0.86, 1.60, 2.10),  # Mid crew cab
        ( 1.05, 1.06, 0.86, 0.88, 1.56, 2.04),  # Windshield header
        ( 2.15, 0.98, 0.78, 0.92, 1.38, 1.50),  # Sloped armored hood
        ( 2.66, 0.80, 0.64, 0.96, 1.18, 1.24),  # Heavy armored prow
    ]
    sec_rings = []
    for y, wb, wt, zb, zm, zt in hull_secs:
        sec_rings.append([
            Vector((-wb * 0.82, y, zb)),
            Vector(( wb * 0.82, y, zb)),
            Vector(( wb,        y, zm)),
            Vector(( wt,        y, zt)),
            Vector((-wt,        y, zt)),
            Vector((-wb,        y, zm)),
        ])
    add_loft_sections(bm, sec_rings, mat_idx=0, uv_scale=0.55)

    # Armor flare wheel-arch sponsons over all 6 wheels
    axle_ys = [1.72, 0.0, -1.72]
    wheel_x = 1.24
    wheel_r = 0.64
    for ay in axle_ys:
        for sx in (-1.0, 1.0):
            # Heavy chamfered fender brow
            add_beveled_box(bm, (sx * 1.16, ay, 1.46), (0.48, 1.12, 0.14), bevel_w=0.03, bevel_segs=2, mat_idx=1)
            # Articulated rocker-bogie A-arm suspension struts + red coil-over shock
            add_cylinder(bm, (sx * 0.66, ay + 0.14, 0.80), (sx * 1.10, ay, wheel_r), 0.055, 0.048, segs=8, mat_idx=1)
            add_cylinder(bm, (sx * 0.66, ay - 0.14, 0.80), (sx * 1.10, ay, wheel_r), 0.055, 0.048, segs=8, mat_idx=1)
            add_cylinder(bm, (sx * 0.86, ay, 1.30), (sx * 1.04, ay, wheel_r + 0.10), 0.042, 0.042, segs=10, mat_idx=6)

    # Recessed ballistic split armored windshield + side armored viewport slits
    for sx in (-0.36, 0.36):
        add_beveled_box(bm, (sx, 1.56, 1.78), (0.64, 0.10, 0.44), bevel_w=0.02, mat_idx=3, rot_euler=(-0.54, 0, 0))
        add_beveled_box(bm, (sx, 1.59, 1.78), (0.70, 0.06, 0.50), bevel_w=0.015, mat_idx=1, rot_euler=(-0.54, 0, 0))
    for sx in (-1.0, 1.0):
        # Armored gunmetal framed recessed ballistic side viewport with vertical steel mullion
        add_beveled_box(bm, (sx * 1.00, 0.65, 1.72), (0.09, 0.88, 0.38), bevel_w=0.018, mat_idx=1, rot_euler=(0, sx * 0.24, 0))
        add_beveled_box(bm, (sx * 1.02, 0.65, 1.72), (0.04, 0.78, 0.28), bevel_w=0.010, mat_idx=3, rot_euler=(0, sx * 0.24, 0))
        add_beveled_box(bm, (sx * 1.04, 0.65, 1.72), (0.03, 0.05, 0.34), bevel_w=0.006, mat_idx=1, rot_euler=(0, sx * 0.24, 0))
        # Side recessed slatted steel radiator louver housing over warm molten thermal core (zero blown-out white boxes!)
        for ky in (-0.85, -1.15, -1.45):
            add_beveled_box(bm, (sx * 1.02, ky, 1.56), (0.09, 0.25, 0.35), bevel_w=0.012, mat_idx=1, rot_euler=(0, sx * 0.18, 0))
            add_beveled_box(bm, (sx * 1.035, ky, 1.56), (0.04, 0.19, 0.27), bevel_w=0.006, mat_idx=4, rot_euler=(0, sx * 0.18, 0))
            for lz in (-0.09, -0.03, 0.03, 0.09):
                add_beveled_box(bm, (sx * 1.065, ky, 1.56 + lz), (0.035, 0.22, 0.028), bevel_w=0.005, mat_idx=1, rot_euler=(0, sx * 0.45, 0))

    # Heavy external tubular steel roll-cage + roof equipment rack
    cage_r = 0.042
    for sx in (-1.0, 1.0):
        cage_pts = [
            Vector((sx * 0.94, 2.24, 1.38)),
            Vector((sx * 0.90, 1.08, 2.16)),
            Vector((sx * 0.92, -0.30, 2.18)),
            Vector((sx * 0.90, -2.18, 2.08)),
            Vector((sx * 0.86, -2.56, 1.46)),
        ]
        add_tube_along_curve(bm, cage_pts, [cage_r] * len(cage_pts), segs=10, mat_idx=1)
        # Mid vertical A/B/C roll-cage pillars
        add_cylinder(bm, (sx * 0.92, 1.08, 2.16), (sx * 1.04, 1.08, 1.46), cage_r * 0.9, cage_r * 0.9, segs=8, mat_idx=1)
        add_cylinder(bm, (sx * 0.92, -0.30, 2.18), (sx * 1.06, -0.30, 1.48), cage_r * 0.9, cage_r * 0.9, segs=8, mat_idx=1)
    for cy in (1.08, 0.15, -0.95, -2.18):
        add_cylinder(bm, (-0.90, cy, 2.16), (0.90, cy, 2.16), cage_r * 0.9, cage_r * 0.9, segs=8, mat_idx=1)

    # Heavy angled volcanic bullbar bumper + quad LED lamps + roof lightbar
    add_beveled_box(bm, (0.0, 2.74, 1.08), (1.88, 0.24, 0.28), bevel_w=0.03, bevel_segs=2, mat_idx=1)
    add_cylinder(bm, (-0.76, 2.84, 1.24), (0.76, 2.84, 1.24), 0.038, 0.038, segs=10, mat_idx=1)
    for sx in (-0.64, -0.44, 0.44, 0.64):
        add_beveled_box(bm, (sx, 2.76, 1.22), (0.16, 0.10, 0.11), bevel_w=0.015, mat_idx=5)
    # Roof LED bar
    add_beveled_box(bm, (0.0, 1.18, 2.22), (1.36, 0.14, 0.10), bevel_w=0.02, mat_idx=1)
    add_beveled_box(bm, (0.0, 1.24, 2.22), (1.24, 0.05, 0.06), bevel_w=0.01, mat_idx=5)

    # Rear twin pressurized cryo/thermal coolant tanks + glowing thermal core + catenary hoses
    for sx in (-0.42, 0.42):
        add_cylinder(bm, (sx, -1.25, 2.22), (sx, -2.35, 2.22), 0.26, 0.26, segs=16, mat_idx=1)
        add_torus_ring(bm, (sx, -1.55, 2.22), 0.27, 0.025, maj_segs=18, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=0)
        add_torus_ring(bm, (sx, -2.05, 2.22), 0.27, 0.025, maj_segs=18, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=0)
        add_catenary_cable(bm, (sx, -1.25, 2.22), (sx * 0.85, -0.55, 2.06), sag=0.14, radius=0.028, mat_idx=1)
    # Rear glowing volcanic brake/vent core
    add_beveled_box(bm, (0.0, -2.58, 1.48), (1.28, 0.10, 0.22), bevel_w=0.02, mat_idx=4)

    # Roof articulated volcanic LIDAR / telemetry mast
    add_cylinder(bm, (0.0, -0.25, 2.10), (0.0, -0.25, 2.62), 0.065, 0.050, segs=10, mat_idx=1)
    add_beveled_box(bm, (0.0, -0.22, 2.70), (0.34, 0.28, 0.18), bevel_w=0.025, mat_idx=0)
    add_cylinder(bm, (0.0, -0.06, 2.70), (0.0, 0.02, 2.70), 0.06, 0.06, segs=12, mat_idx=5)

    ensure_box_uvs(bm, scale=0.45)
    body_obj = bmesh_to_object("CalderaCrawlerChassis", bm, mats, auto_box_uv_scale=None)

    # 6 ARTICULATED CENTERED CHILD WHEEL NODES: Wheel_0..5 (FL, FR, ML, MR, RL, RR)
    wheel_specs = [
        ("Wheel_0", -1, (-wheel_x, axle_ys[0], wheel_r)),
        ("Wheel_1",  1, ( wheel_x, axle_ys[0], wheel_r)),
        ("Wheel_2", -1, (-wheel_x, axle_ys[1], wheel_r)),
        ("Wheel_3",  1, ( wheel_x, axle_ys[1], wheel_r)),
        ("Wheel_4", -1, (-wheel_x, axle_ys[2], wheel_r)),
        ("Wheel_5",  1, ( wheel_x, axle_ys[2], wheel_r)),
    ]
    wheel_objs = []
    for wname, side, wpos in wheel_specs:
        wbm = bmesh.new()
        w_w = 0.44
        # Sculpted tire carcass revolved around X axis
        prof = [
            (0.32, -w_w * 0.46), (0.48, -w_w * 0.50), (0.58, -w_w * 0.46),
            (0.61, -w_w * 0.32), (0.61,  w_w * 0.32), (0.58,  w_w * 0.46),
            (0.48,  w_w * 0.50), (0.32,  w_w * 0.46),
        ]
        add_lathe(wbm, prof, segs=24, center=(0, 0, 0), mat_idx=2, axis="X")
        # 18 aggressive chevron off-road tread lugs around circumference!
        for k in range(18):
            ang = 2.0 * math.pi * k / 18.0
            ca, sa = math.cos(ang), math.sin(ang)
            for lug_side in (-1.0, 1.0):
                a_off = ang + lug_side * 0.09
                ly = math.cos(a_off) * 0.615
                lz = math.sin(a_off) * 0.615
                add_beveled_box(
                    wbm,
                    (lug_side * 0.11, ly, lz),
                    (0.18, 0.075, 0.055),
                    bevel_w=0.012,
                    bevel_segs=1,
                    mat_idx=2,
                    rot_euler=(a_off - math.pi * 0.5, 0.0, lug_side * 0.32),
                )
        # Recessed gunmetal beadlock rim & 6 radial armored spokes + ochre planetary hub
        add_cylinder(wbm, (-w_w * 0.38, 0, 0), (w_w * 0.38, 0, 0), 0.34, 0.34, segs=18, mat_idx=1)
        add_torus_ring(wbm, (side * w_w * 0.36, 0, 0), 0.35, 0.032, maj_segs=20, min_segs=8, rot_euler=(0, math.pi * 0.5, 0), mat_idx=0)
        for sp in range(6):
            sa = 2.0 * math.pi * sp / 6.0
            add_cylinder(wbm, (side * 0.12, 0, 0), (side * 0.18, math.cos(sa) * 0.33, math.sin(sa) * 0.33), 0.042, 0.036, segs=6, mat_idx=1)
        add_cylinder(wbm, (side * 0.14, 0, 0), (side * 0.28, 0, 0), 0.13, 0.10, segs=12, mat_idx=0)

        ensure_box_uvs(wbm, scale=1.2)
        wobj = bmesh_to_object(wname, wbm, mats, location=wpos, auto_box_uv_scale=None)
        wobj.parent = body_obj
        wheel_objs.append(wobj)

    return finalize_and_export_glb([body_obj] + wheel_objs, "caldera_crawler_v3.glb", ao_samples=12, ao_dark_floor=0.46)


# ==============================================================================
# 2. HYPERSONIC DELTA REENTRY CRAFT (hypersonic_delta_v3.glb — ~14m x 8.5m)
# ==============================================================================
def build_hypersonic_delta():
    clear_scene()
    mat_titan = create_pbr_material("delta_titanium_dorsal", preset="gunmetal_titanium", tex_res=512, normal_strength=1.1, coat_weight=0.28)
    mat_tps = create_pbr_material("delta_ceramic_tps", preset="tps_heatshield_tiles", tex_res=512, normal_strength=1.35)
    mat_canopy = create_pbr_material("delta_gold_canopy", base_color=(0.38, 0.27, 0.08, 1.0), roughness=0.05, metallic=0.82, coat_weight=1.0, coat_roughness=0.03)
    mat_nozzle = create_pbr_material("delta_scramjet_nozzle", base_color=(0.14, 0.13, 0.15, 1.0), roughness=0.26, metallic=0.92)
    mat_afterburn = create_pbr_material("delta_plasma_core", base_color=(0.45, 0.85, 1.0, 1.0), roughness=0.15, emission_color=(0.35, 0.82, 1.0), emission_strength=6.5)
    mat_trim = create_pbr_material("delta_accent_stripe", base_color=(0.86, 0.34, 0.06, 1.0), roughness=0.32, metallic=0.25)

    mats = [mat_titan, mat_tps, mat_canopy, mat_nozzle, mat_afterburn, mat_trim]
    bm = bmesh.new()

    # Blended-Wing-Body SR-72 / Darkstar hypersonic waverider loft along Blender +Y (glTF -Z forward)
    # Length = 14.0m (y from -7.0 aft to +7.0 nose), max half-span = 4.25m (8.5m full span)
    stations = [
        # (y, half_span, spine_z, belly_z, chine_z, mid_w, mid_z)
        ( 7.00, 0.05, 0.62, 0.56, 0.59, 0.03, 0.61),  # Needle nose tip
        ( 5.80, 0.48, 0.92, 0.44, 0.56, 0.24, 0.82),  # Forebody chine
        ( 4.00, 1.05, 1.34, 0.34, 0.54, 0.56, 1.16),  # Cockpit fore
        ( 2.00, 1.58, 1.56, 0.28, 0.52, 0.88, 1.28),  # Cockpit crest
        ( 0.00, 2.38, 1.52, 0.24, 0.48, 1.25, 1.18),  # Blended wing root
        (-2.40, 3.45, 1.38, 0.22, 0.42, 1.65, 1.02),  # Swept delta mid
        (-4.80, 4.25, 1.18, 0.20, 0.38, 1.85, 0.88),  # Full delta wingtip chord
        (-6.20, 3.95, 1.04, 0.22, 0.36, 1.62, 0.78),  # Elevon trailing wing
        (-6.95, 1.52, 0.92, 0.26, 0.46, 1.10, 0.78),  # Aft engine beaver-tail
    ]
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    for y, hs, sz, bz, cz, mw, mz in stations:
        # 12-vertex cross section: upper titanium dorsal vs lower ceramic TPS heatshield!
        pts = [
            Vector(( 0.0,  y, sz)),   # 0: dorsal spine
            Vector(( mw,   y, mz)),   # 1: upper stbd shoulder
            Vector(( hs*0.72, y, cz + (mz - cz) * 0.32)),  # 2: upper stbd wing
            Vector(( hs,   y, cz)),   # 3: stbd sharp chine LE
            Vector(( hs*0.72, y, bz + (cz - bz) * 0.28)),  # 4: lower stbd wing
            Vector(( mw,   y, bz)),   # 5: lower stbd belly
            Vector(( 0.0,  y, bz)),   # 6: ventral keel
            Vector((-mw,   y, bz)),   # 7: lower port belly
            Vector((-hs*0.72, y, bz + (cz - bz) * 0.28)),  # 8: lower port wing
            Vector((-hs,   y, cz)),   # 9: port sharp chine LE
            Vector((-hs*0.72, y, cz + (mz - cz) * 0.32)),  # 10: upper port wing
            Vector((-mw,   y, mz)),   # 11: upper port shoulder
        ]
        rings.append([bm.verts.new(p) for p in pts])

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        v0, v1 = i * 0.35, (i + 1) * 0.35
        for j in range(12):
            jn = (j + 1) % 12
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            # Upper panels (0,1,2,9,10,11) -> Titanium; Lower belly & nose (3..8 or nose i==0) -> RCC Ceramic TPS!
            f.material_index = 1 if (3 <= j <= 8 or i == 0) else 0
            f.smooth = True
            u0, u1 = j / 12.0 * 3.0, (j + 1) / 12.0 * 3.0
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv
    bm.faces.new(list(reversed(rings[0]))).material_index = 1
    bm.faces.new(rings[-1]).material_index = 3

    # Flush sculpted gold-tinted hypersonic cockpit canopy fairing (y = +1.4..+4.1)
    canopy_secs = [
        (4.15, 0.06, 1.32, 1.36),
        (3.45, 0.38, 1.36, 1.66),
        (2.40, 0.46, 1.46, 1.84),
        (1.30, 0.34, 1.44, 1.72),
        (0.25, 0.12, 1.42, 1.54),
    ]
    c_rings = []
    for cy, cw, zb, zt in canopy_secs:
        c_rings.append([
            Vector((-cw, cy, zb)),
            Vector((-cw * 0.65, cy, zb + (zt - zb) * 0.78)),
            Vector(( 0.0, cy, zt)),
            Vector(( cw * 0.65, cy, zb + (zt - zb) * 0.78)),
            Vector(( cw, cy, zb)),
        ])
    add_loft_sections(bm, c_rings, mat_idx=2, uv_scale=0.5)

    # Twin outward-canted swept stealth V-tail vertical stabilizers + ventral scramjet nacelles + aft nozzles!
    for sx in (-1.0, 1.0):
        # Swept canted tail fin (rises to Z ~ 2.6m)
        fin_secs = [
            # root at wing deck
            [
                Vector((sx * 1.42, -2.55, 0.92)),
                Vector((sx * 1.52, -4.35, 0.86)),
                Vector((sx * 1.48, -6.35, 0.82)),
                Vector((sx * 1.36, -6.35, 0.82)),
                Vector((sx * 1.34, -4.35, 0.86)),
            ],
            # tip canted outward by 28 deg
            [
                Vector((sx * 2.28, -4.95, 2.52)),
                Vector((sx * 2.34, -5.85, 2.50)),
                Vector((sx * 2.30, -6.72, 2.46)),
                Vector((sx * 2.24, -6.72, 2.46)),
                Vector((sx * 2.22, -5.85, 2.50)),
            ],
        ]
        add_loft_sections(bm, fin_secs, mat_idx=0, uv_scale=0.4)
        # High-vis aerospace flight-test orange accent stripe along wing dorsal rib
        add_beveled_box(bm, (sx * 2.45, -4.10, 0.72), (0.14, 2.65, 0.05), bevel_w=0.01, mat_idx=5, rot_euler=(0, sx * 0.14, sx * 0.56))

        # Dorsal conformal engine nacelle blister
        add_beveled_box(bm, (sx * 0.72, -3.65, 1.12), (0.86, 5.20, 0.52), bevel_w=0.14, bevel_segs=2, mat_idx=0)
        # Ventral scramjet intake ramp cowl
        add_beveled_box(bm, (sx * 0.74, -0.45, 0.18), (0.76, 2.15, 0.30), bevel_w=0.04, mat_idx=1)

        # Twin recessed variable-geometry aft scramjet nozzles at Blender -Y (glTF +Z)!
        ny = -6.85
        nx = sx * 0.66
        nz = 0.64
        add_lathe(
            bm,
            [(0.46, 0.35), (0.44, 0.0), (0.38, -0.42), (0.32, -0.44), (0.34, 0.15)],
            segs=20,
            center=(nx, ny, nz),
            mat_idx=3,
            axis="Y",
        )
        # Incandescent glowing Mach plasma inner liner ring
        add_cylinder(bm, (nx, ny + 0.18, nz), (nx, ny - 0.16, nz), 0.29, 0.25, segs=18, mat_idx=4)

    ensure_box_uvs(bm, scale=0.22)
    obj = bmesh_to_object("HypersonicDeltaCraft", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "hypersonic_delta_v3.glb", ao_samples=12, ao_dark_floor=0.50)


# ==============================================================================
# 3. ALPINE MOUNTAIN SNOWMOBILE (alpine_snowmobile_v3.glb — Handlebar_Steer, Ski_L/R)
# ==============================================================================
def build_alpine_snowmobile():
    clear_scene()
    mat_cowl = create_pbr_material("snowmobile_crimson_cowl", base_color=(0.78, 0.11, 0.055, 1.0), roughness=0.18, metallic=0.35, coat_weight=0.9, coat_roughness=0.05)
    mat_carbon = create_pbr_material("snowmobile_carbon", preset="woven_carbon", tex_res=512, normal_strength=1.0, coat_weight=0.55)
    mat_metal = create_pbr_material("snowmobile_aluminum", preset="gunmetal_titanium", tex_res=512, normal_strength=0.9)
    mat_track = create_pbr_material("snowmobile_rubber_track", base_color=(0.045, 0.048, 0.054, 1.0), roughness=0.86)
    mat_glass = create_pbr_material("snowmobile_windshield", base_color=(0.06, 0.10, 0.14, 1.0), roughness=0.06, metallic=0.15, coat_weight=1.0)
    mat_head = create_pbr_material("snowmobile_led_headlamp", base_color=(1.0, 0.94, 0.80, 1.0), roughness=0.1, emission_color=(1.0, 0.92, 0.72), emission_strength=6.5)
    mat_tail = create_pbr_material("snowmobile_led_taillight", base_color=(1.0, 0.10, 0.05, 1.0), roughness=0.12, emission_color=(1.0, 0.12, 0.06), emission_strength=5.0)
    mat_dash = create_pbr_material("snowmobile_dash_cyan", base_color=(0.18, 0.92, 1.0, 1.0), roughness=0.15, emission_color=(0.18, 0.90, 1.0), emission_strength=3.5)
    mat_shock = create_pbr_material("snowmobile_gold_shock", preset="brushed_engraved_brass", tex_res=512, normal_strength=0.6)

    mats = [mat_cowl, mat_carbon, mat_metal, mat_track, mat_glass, mat_head, mat_tail, mat_dash, mat_shock]
    bm = bmesh.new()

    # Rear aluminum chassis tunnel + snow-grate running boards (y = -1.45..+0.42)
    add_beveled_box(bm, (0.0, -0.56, 0.56), (0.48, 1.88, 0.16), bevel_w=0.025, mat_idx=2)
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * 0.34, -0.45, 0.46), (0.20, 1.38, 0.045), bevel_w=0.01, mat_idx=1)

    # Visible rear extruded aluminum slide-rail skid suspension + 6 spoked idler bogies + Ohlins rear coilover shock + torsion arms!
    for sx in (-0.18, 0.18):
        # Extruded slide-rail beam with upturned front tip
        rail_pts = [Vector((sx, -1.36, 0.155)), Vector((sx, -0.05, 0.155)), Vector((sx, 0.14, 0.25))]
        add_tube_along_curve(bm, rail_pts, [0.028, 0.028, 0.024], segs=8, mat_idx=2)
        for wy, wr in [(-1.30, 0.112), (-0.94, 0.072), (-0.56, 0.072), (-0.18, 0.072), (0.04, 0.098)]:
            add_cylinder(bm, (sx - 0.028, wy, 0.155), (sx + 0.028, wy, 0.155), wr, wr, segs=16, mat_idx=2)
            add_torus_ring(bm, (sx + (0.026 if sx > 0 else -0.026), wy, 0.155), wr * 0.72, 0.012, maj_segs=16, min_segs=6, rot_euler=(0, math.pi * 0.5, 0), mat_idx=0)
        # Articulated rear torsion scissor torque arms & Ohlins gold coilover rear shock spring!
        add_cylinder(bm, (sx * 0.9, -0.14, 0.48), (sx, -0.46, 0.17), 0.026, 0.024, segs=8, mat_idx=2)
        add_cylinder(bm, (sx * 0.9, -0.88, 0.48), (sx, -1.16, 0.17), 0.026, 0.024, segs=8, mat_idx=2)
        # Helical gold Ohlins coil-over rear shock
        sh_p0 = Vector((sx * 0.65, -0.34, 0.46))
        sh_p1 = Vector((sx * 0.85, -0.82, 0.19))
        add_cylinder(bm, sh_p0, sh_p1, 0.018, 0.018, segs=10, mat_idx=2)
        sh_d = (sh_p1 - sh_p0)
        for ci in range(7):
            ct = 0.16 + ci * 0.11
            add_torus_ring(bm, sh_p0 + sh_d * ct, 0.036, 0.0085, maj_segs=14, min_segs=6, rot_euler=(0.52, 0, 0), mat_idx=8)

    # Ribbed rubber track belt wrapping rear suspension + 22 deep snow paddle lugs
    track_pts = [
        (0.14, 0.38), (-1.34, 0.24), (-1.40, 0.14), (-1.26, 0.05), (0.04, 0.05), (0.22, 0.24),
    ]
    for i in range(len(track_pts)):
        y0, z0 = track_pts[i]
        y1, z1 = track_pts[(i + 1) % len(track_pts)]
        mid = (0.0, 0.5 * (y0 + y1), 0.5 * (z0 + z1))
        ln = math.hypot(y1 - y0, z1 - z0)
        ang = math.atan2(z1 - z0, y1 - y0)
        add_beveled_box(bm, mid, (0.42, ln, 0.045), bevel_w=0.008, mat_idx=3, rot_euler=(ang, 0, 0))
    for k in range(13):
        ly = -1.24 + k * 0.105
        add_beveled_box(bm, (0.0, ly, 0.024), (0.40, 0.028, 0.042), bevel_w=0.005, mat_idx=3)
    # Sleek Curved Tapered Molded Rear Snow Flap (3-station curved arc tapering down + molded stiffener ribs — ZERO flat slab!)
    flap_secs = [
        [Vector((-0.21, -1.46, 0.54)), Vector(( 0.21, -1.46, 0.54)), Vector(( 0.21, -1.49, 0.54)), Vector((-0.21, -1.49, 0.54))],
        [Vector((-0.20, -1.53, 0.36)), Vector(( 0.20, -1.53, 0.36)), Vector(( 0.20, -1.56, 0.36)), Vector((-0.20, -1.56, 0.36))],
        [Vector((-0.17, -1.58, 0.19)), Vector(( 0.17, -1.58, 0.19)), Vector(( 0.17, -1.605, 0.19)), Vector((-0.17, -1.605, 0.19))],
        [Vector((-0.13, -1.60, 0.09)), Vector(( 0.13, -1.60, 0.09)), Vector(( 0.13, -1.62, 0.09)), Vector((-0.13, -1.62, 0.09))],
    ]
    add_loft_sections(bm, flap_secs, mat_idx=3, uv_scale=1.2)
    # Recessed crimson LED brake light bar + brushed aluminum rear grab hoop bumper
    add_beveled_box(bm, (0.0, -1.48, 0.625), (0.38, 0.055, 0.058), bevel_w=0.012, mat_idx=1)
    add_beveled_box(bm, (0.0, -1.502, 0.625), (0.32, 0.022, 0.032), bevel_w=0.006, mat_idx=6)
    bump_pts = [Vector((-0.24, -1.32, 0.59)), Vector((-0.24, -1.56, 0.59)), Vector((0.24, -1.56, 0.59)), Vector((0.24, -1.32, 0.59))]
    add_tube_along_curve(bm, bump_pts, [0.018] * 4, segs=10, mat_idx=2)

    # Sculpted aggressive aerodynamic nose cowl (y = +0.18..+1.48)
    cowl_secs = [
        (0.16, 0.36, 0.30, 0.48, 0.78, 0.96),
        (0.56, 0.46, 0.38, 0.46, 0.76, 0.94),
        (0.96, 0.40, 0.28, 0.44, 0.66, 0.78),
        (1.32, 0.24, 0.14, 0.42, 0.54, 0.60),
        (1.48, 0.10, 0.06, 0.44, 0.49, 0.52),
    ]
    c_rings = []
    for y, wb, wt, zb, zm, zt in cowl_secs:
        c_rings.append([
            Vector((-wb * 0.7, y, zb)), Vector(( wb * 0.7, y, zb)),
            Vector(( wb,       y, zm)), Vector(( wt,       y, zt)),
            Vector((-wt,       y, zt)), Vector((-wb,       y, zm)),
        ])
    add_loft_sections(bm, c_rings, mat_idx=0, uv_scale=0.8)

    # Carbon-fiber hood center spline + curved 3-panel racing wind deflector + Ski-Doo/Matryx FLUSH recessed LED headlamp pods!
    add_beveled_box(bm, (0.0, 0.88, 0.85), (0.24, 0.84, 0.08), bevel_w=0.02, mat_idx=1, rot_euler=(-0.28, 0, 0))
    add_beveled_box(bm, (0.0, 0.56, 1.02), (0.30, 0.34, 0.032), bevel_w=0.012, mat_idx=4, rot_euler=(-0.98, 0, 0))
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * 0.19, 0.52, 0.99), (0.16, 0.28, 0.028), bevel_w=0.010, mat_idx=4, rot_euler=(-0.96, sx * 0.34, sx * -0.24))
        # Flush angular dark-bezel Matryx LED headlamp housing + swept DRL blade + clear dark-tinted lens (ZERO protruding white cubes!)
        add_beveled_box(bm, (sx * 0.155, 1.24, 0.605), (0.145, 0.16, 0.065), bevel_w=0.014, mat_idx=1, rot_euler=(-0.34, sx * 0.16, sx * 0.42))
        add_beveled_box(bm, (sx * 0.160, 1.29, 0.602), (0.125, 0.045, 0.030), bevel_w=0.008, mat_idx=5, rot_euler=(-0.34, sx * 0.16, sx * 0.42))
        add_beveled_box(bm, (sx * 0.162, 1.30, 0.604), (0.138, 0.028, 0.046), bevel_w=0.008, mat_idx=4, rot_euler=(-0.34, sx * 0.16, sx * 0.42))
        # Flush recessed 5-slat carbon side cooling louver intake grille (ZERO sticking-out black boxes!)
        add_beveled_box(bm, (sx * 0.375, 0.78, 0.68), (0.028, 0.42, 0.135), bevel_w=0.008, mat_idx=1, rot_euler=(-0.10, sx * 0.28, sx * -0.14))
        for vy in (0.63, 0.70, 0.77, 0.84, 0.91):
            add_beveled_box(bm, (sx * 0.390, vy, 0.68), (0.018, 0.032, 0.115), bevel_w=0.004, mat_idx=2, rot_euler=(-0.10, sx * 0.28, sx * -0.14))

    # Contoured stitched sport saddle & fuel tank bolster
    add_beveled_box(bm, (0.0, -0.32, 0.78), (0.34, 0.94, 0.24), bevel_w=0.075, bevel_segs=2, mat_idx=1)
    add_beveled_box(bm, (0.0,  0.14, 0.86), (0.38, 0.42, 0.24), bevel_w=0.065, bevel_segs=2, mat_idx=0)

    # Beefy Forged Double-Wishbone A-Arms, Piggyback Gold Ohlins Coil-Over Shocks & Tall Billet Spindles Anchored SOLIDLY into Ski_L/Ski_R!
    for sx in (-1.0, 1.0):
        # Lower forged A-arm wishbone (beefy 34mm tubes connecting bulkhead -> lower spindle ball-joint!)
        add_cylinder(bm, (sx * 0.18, 1.16, 0.44), (sx * 0.54, 1.04, 0.18), 0.032, 0.028, segs=10, mat_idx=2)
        add_cylinder(bm, (sx * 0.18, 0.76, 0.44), (sx * 0.54, 1.04, 0.18), 0.032, 0.028, segs=10, mat_idx=2)
        # Upper forged A-arm wishbone (connecting bulkhead -> upper spindle ball-joint!)
        add_cylinder(bm, (sx * 0.22, 1.10, 0.62), (sx * 0.54, 1.04, 0.42), 0.028, 0.024, segs=10, mat_idx=0)
        add_cylinder(bm, (sx * 0.22, 0.82, 0.62), (sx * 0.54, 1.04, 0.42), 0.028, 0.024, segs=10, mat_idx=0)
        # Tie-rod steering link
        add_cylinder(bm, (sx * 0.18, 0.92, 0.52), (sx * 0.50, 0.97, 0.28), 0.016, 0.016, segs=8, mat_idx=2)
        # Thick Gold Ohlins Coil-Over Shock + Helical Spring Rings + Piggyback Reservoir!
        f_p0 = Vector((sx * 0.28, 0.96, 0.68))
        f_p1 = Vector((sx * 0.51, 1.03, 0.20))
        add_cylinder(bm, f_p0, f_p1, 0.022, 0.020, segs=12, mat_idx=2)
        fd = f_p1 - f_p0
        for ci in range(7):
            ct = 0.14 + ci * 0.115
            add_torus_ring(bm, f_p0 + fd * ct, 0.042, 0.0095, maj_segs=16, min_segs=6, rot_euler=(0, sx * 0.44, 0), mat_idx=8)
        # Tall Machined Billet Aluminum Spindle Upright extending solidly DOWN into the Ski saddle (Z = 0.44 -> 0.075)!
        add_cylinder(bm, (sx * 0.54, 1.04, 0.44), (sx * 0.54, 1.04, 0.075), 0.042, 0.036, segs=12, mat_idx=2)
        add_beveled_box(bm, (sx * 0.54, 1.04, 0.115), (0.095, 0.135, 0.085), bevel_w=0.015, mat_idx=1)

    ensure_box_uvs(bm, scale=0.8)
    chassis_obj = bmesh_to_object("SnowmobileChassis", bm, mats, auto_box_uv_scale=None)

    # Articulated child node: Handlebar_Steer (pivoted at steering post!)
    hbm = bmesh.new()
    add_cylinder(hbm, (0, 0, -0.18), (0, -0.06, 0.18), 0.022, 0.020, segs=8, mat_idx=2)
    hpts = [
        Vector((-0.38, -0.14, 0.17)),
        Vector((-0.18, -0.07, 0.19)),
        Vector(( 0.00, -0.06, 0.18)),
        Vector(( 0.18, -0.07, 0.19)),
        Vector(( 0.38, -0.14, 0.17)),
    ]
    add_tube_along_curve(hbm, hpts, [0.022, 0.018, 0.018, 0.018, 0.022], segs=10, mat_idx=1)
    # Handguards & glowing cyan digital dash cluster
    for sx in (-1.0, 1.0):
        add_beveled_box(hbm, (sx * 0.30, -0.05, 0.19), (0.14, 0.04, 0.09), bevel_w=0.01, mat_idx=0)
    add_beveled_box(hbm, (0.0, 0.04, 0.14), (0.20, 0.06, 0.11), bevel_w=0.012, mat_idx=1, rot_euler=(-0.55, 0, 0))
    add_beveled_box(hbm, (0.0, 0.01, 0.15), (0.16, 0.02, 0.08), bevel_w=0.005, mat_idx=7, rot_euler=(-0.55, 0, 0))
    ensure_box_uvs(hbm, scale=1.4)
    bar_obj = bmesh_to_object("Handlebar_Steer", hbm, mats, location=(0.0, 0.36, 0.98), auto_box_uv_scale=None)
    bar_obj.parent = chassis_obj

    # Articulated child nodes: Ski_L & Ski_R (pivoted at spindle saddle!)
    skis = []
    for sname, sx in [("Ski_L", -0.54), ("Ski_R", 0.54)]:
        sbm = bmesh.new()
        # Curved deep-powder composite alpine ski + upturned tip + crimson grab loop
        ski_pts = [
            Vector((0, -0.44, 0.01)),
            Vector((0,  0.00, 0.00)),
            Vector((0,  0.34, 0.01)),
            Vector((0,  0.54, 0.09)),
            Vector((0,  0.64, 0.22)),
        ]
        for i in range(len(ski_pts) - 1):
            p0, p1 = ski_pts[i], ski_pts[i + 1]
            mid = 0.5 * (p0 + p1)
            ln = (p1 - p0).length
            ang = math.atan2(p1.z - p0.z, p1.y - p0.y)
            add_beveled_box(sbm, mid, (0.18, ln + 0.02, 0.028), bevel_w=0.008, mat_idx=1, rot_euler=(ang, 0, 0))
        # Spindle mounting saddle & crimson ski tip loop
        add_beveled_box(sbm, (0, 0.0, 0.06), (0.10, 0.18, 0.10), bevel_w=0.015, mat_idx=2)
        loop_pts = [
            Vector((0, 0.62, 0.21)), Vector((0, 0.56, 0.30)), Vector((0, 0.38, 0.26)), Vector((0, 0.28, 0.06)),
        ]
        add_tube_along_curve(sbm, loop_pts, [0.015] * 4, segs=8, mat_idx=0)
        ensure_box_uvs(sbm, scale=1.2)
        sobj = bmesh_to_object(sname, sbm, mats, location=(sx, 1.04, 0.06), auto_box_uv_scale=None)
        sobj.parent = chassis_obj
        skis.append(sobj)

    return finalize_and_export_glb([chassis_obj, bar_obj] + skis, "alpine_snowmobile_v3.glb", ao_samples=12, ao_dark_floor=0.48)


# ==============================================================================
# 4. MUSEUM-GRADE 35K+ TRI AC75 / SAR-12 HYDROFOIL TRIMARAN (beaufort_hydrofoil_v3.glb)
# ==============================================================================
def _naca_airfoil_loop(chord, thick_ratio=0.15, camber=0.04, n_half=14):
    """Return smooth closed 2D airfoil loop [(y_along_chord, x_lateral), ...] with cosine LE spacing."""
    top, bot = [], []
    for k in range(n_half + 1):
        beta = math.pi * k / n_half
        xc = 0.5 * (1.0 - math.cos(beta))  # 0 (LE) -> 1 (TE)
        yt = 5.0 * thick_ratio * (
            0.2969 * math.sqrt(max(0.0, xc))
            - 0.1260 * xc
            - 0.3516 * xc * xc
            + 0.2843 * (xc ** 3)
            - 0.1015 * (xc ** 4)
        )
        yc = camber * 4.0 * xc * (1.0 - xc)
        y_loc = (0.30 - xc) * chord
        top.append((y_loc, (yc + yt) * chord))
        if 0 < k < n_half:
            bot.append((y_loc, (yc - yt) * chord))
    bot.reverse()
    return top + bot


def _loft_aerofoil_wing(bm, stations_fn, n_span, n_half=12, mat_idx=3, band_mats=None, uv_span_scale=0.35):
    """
    Loft a smooth 3D aerodynamic wing / hydrofoil / curved strut.
    stations_fn(t) returns (center_vec, chord_dir_vec, thick_dir_vec, chord, thick_ratio, camber).
    """
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    for iz in range(n_span):
        t = iz / max(1, n_span - 1)
        ctr, c_dir, t_dir, chord, tr, camb = stations_fn(t)
        c_dir = c_dir.normalized()
        t_dir = t_dir.normalized()
        pts_2d = _naca_airfoil_loop(chord, thick_ratio=tr, camber=camb, n_half=n_half)
        ring = [bm.verts.new(ctr + c_dir * yl + t_dir * xl) for (yl, xl) in pts_2d]
        rings.append(ring)

    n_p = len(rings[0])
    for iz in range(n_span - 1):
        r0, r1 = rings[iz], rings[iz + 1]
        tm = (iz + 0.5) / max(1, n_span - 1)
        m_i = mat_idx
        if band_mats:
            for t0, t1, bm_idx in band_mats:
                if t0 <= tm <= t1:
                    m_i = bm_idx
                    break
        v0, v1 = iz / max(1, n_span - 1) * uv_span_scale * 4.0, (iz + 1) / max(1, n_span - 1) * uv_span_scale * 4.0
        for j in range(n_p):
            jn = (j + 1) % n_p
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = m_i
            f.smooth = True
            u0, u1 = j / n_p, (j + 1) / n_p
            for lp, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_layer].uv = uv
    # Smoothly cap root & tip
    c_root = bm.verts.new(sum((v.co for v in rings[0]), Vector()) / n_p)
    c_tip = bm.verts.new(sum((v.co for v in rings[-1]), Vector()) / n_p)
    for j in range(n_p):
        jn = (j + 1) % n_p
        f0 = bm.faces.new((rings[0][jn], rings[0][j], c_root))
        f0.material_index = mat_idx
        f0.smooth = True
        f1 = bm.faces.new((rings[-1][j], rings[-1][jn], c_tip))
        f1.material_index = mat_idx
        f1.smooth = True
    return rings


def _add_sculpted_trimaran_hull(bm, cx, y_aft, y_bow, max_hw, max_h, z_keel, n_len=36, n_prof=24, mat_main=0, mat_stripe=1, mat_accent=2, is_center=True):
    """
    Loft a museum-grade 36-station x 24-point America's Cup AC75 / Ultime wave-piercing hull:
    razor reverse-bow knife stem, curved chine flare, sculpted V-keel, domed foredeck,
    and gracefully tapered streamlined sugar-scoop transom (ZERO flat-cut box ends!).
    """
    uv_layer = bm.loops.layers.uv.verify()
    length = y_bow - y_aft
    rings = []

    for i in range(n_len):
        t = i / (n_len - 1)  # 0 = aft transom tip -> 1 = bow wave-piercing knife edge
        y = y_aft + t * length

        # Smooth racing beam envelope: gently tapered stern bustle -> full midships -> razor needle bow
        if t < 0.08:
            # Streamlined tapered stern sugar-scoop fairing (no flat brick cutoff!)
            u = t / 0.08
            w_env = 0.16 + 0.60 * (math.sin(u * math.pi * 0.5) ** 0.72)
            h_env = 0.42 + 0.48 * (math.sin(u * math.pi * 0.5) ** 0.75)
            z_rock = 0.24 * ((1.0 - u) ** 1.6)
        elif t < 0.45:
            u = (t - 0.08) / 0.37
            w_env = 0.76 + 0.24 * math.sin(u * math.pi * 0.5)
            h_env = 0.90 + 0.10 * math.sin(u * math.pi * 0.5)
            z_rock = 0.05 * ((1.0 - u) ** 1.5)
        else:
            u = (t - 0.45) / 0.55  # 0 -> 1 toward wave-piercing bow
            w_env = max(0.014, (math.cos(u * math.pi * 0.5) ** 1.28))
            # Iconic reverse axe-bow sheer drop forward!
            h_env = max(0.18, 1.0 - 0.64 * (u ** 1.65))
            z_rock = 0.10 * (u ** 2.2)

        hw = max_hw * w_env
        hh = max_h * h_env
        zb = z_keel + z_rock
        # Reverse-bow forward overhang rake at bow tip
        y_top_rake = -0.58 * (t ** 6.0) * (1.0 if is_center else 0.75)

        ring = []
        for j in range(n_prof):
            a = 2.0 * math.pi * j / n_prof  # 0 = bottom keel -> pi = deck crown
            # Sculpted racing chine cross-section (sharp V bottom -> crisp spray chine -> tumblehome -> cambered deck!)
            s = math.sin(a)  # lateral -1..+1
            c = math.cos(a)  # -1 = deck crown, +1 = keel bottom
            # Normalized vertical [0=keel .. 1=deck]
            vn = 0.5 * (1.0 - c)
            # Chine pinch at bottom, widest at vn ~ 0.52, slight aerodynamic tumblehome on upper hull!
            chine_w = math.sin(vn * math.pi) ** 0.68
            if vn > 0.58:
                chine_w *= (1.0 - 0.14 * ((vn - 0.58) / 0.42))
            lx = (1.0 if s >= 0 else -1.0) * hw * (abs(s) ** 0.72) * (0.28 + 0.72 * chine_w)
            # Crowned aerodynamic foredeck dome
            deck_camber = 0.14 * hh * (vn ** 3.0) * (1.0 - (abs(lx) / max(hw, 1e-4)) ** 2)
            lz = zb + hh * (vn ** 0.92) + deck_camber
            ly = y + y_top_rake * (vn ** 1.3)
            ring.append(bm.verts.new((cx + lx, ly, lz)))
        rings.append(ring)

    for i in range(n_len - 1):
        r0, r1 = rings[i], rings[i + 1]
        tm = (i + 0.5) / (n_len - 1)
        v0, v1 = i / (n_len - 1) * 3.0, (i + 1) / (n_len - 1) * 3.0
        for j in range(n_prof):
            jn = (j + 1) % n_prof
            # Assign clean beveled livery racing stripes along upper chine & bow!
            m_idx = mat_main
            if is_center and 0.64 < tm < 0.88 and (j in (9, 10, 14, 15)):
                m_idx = mat_stripe
            elif (not is_center) and 0.66 < tm < 0.90 and (j in (8, 9, 15, 16)):
                m_idx = mat_stripe
            elif (not is_center) and 0.18 < tm < 0.54 and (j in (9, 15)):
                m_idx = mat_accent
            elif is_center and 0.16 < tm < 0.52 and (j in (8, 16)):
                m_idx = mat_accent
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = m_idx
            f.smooth = True
            u0, u1 = j / n_prof * 2.0, (j + 1) / n_prof * 2.0
            for lp, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_layer].uv = uv

    # Close stern bustle & razor bow nose smoothly to center points
    c_aft = bm.verts.new(sum((v.co for v in rings[0]), Vector()) / n_prof)
    c_bow = bm.verts.new(sum((v.co for v in rings[-1]), Vector()) / n_prof)
    for j in range(n_prof):
        jn = (j + 1) % n_prof
        fa = bm.faces.new((rings[0][jn], rings[0][j], c_aft))
        fa.material_index = mat_main
        fa.smooth = True
        fb = bm.faces.new((rings[-1][j], rings[-1][jn], c_bow))
        fb.material_index = mat_main
        fb.smooth = True


def build_beaufort_hydrofoil():
    clear_scene()
    # Exact squad-requested material names with 1024px museum racing PBR!
    mat_carbon = create_pbr_material("hull_carbon", preset="racing_carbon_twill", tex_res=1024, normal_strength=0.95, coat_weight=0.88, coat_roughness=0.05)
    mat_orange = create_pbr_material("hull_rescue_orange", base_color=(0.94, 0.26, 0.04, 1.0), roughness=0.16, metallic=0.22, coat_weight=0.95, coat_roughness=0.04)
    mat_teal = create_pbr_material("hull_accent_teal", base_color=(0.05, 0.74, 0.72, 1.0), roughness=0.18, metallic=0.68, coat_weight=0.85, coat_roughness=0.05)
    mat_foil = create_pbr_material("foil_carbon", preset="racing_carbon_twill", tex_res=1024, tint=(0.82, 0.86, 0.92), normal_strength=0.75, coat_weight=0.95, coat_roughness=0.03)
    mat_sail = create_pbr_material("wing_sail", preset="racing_wingsail_cloth", tex_res=1024, normal_strength=0.95, coat_weight=0.22, coat_roughness=0.26)
    mat_glass = create_pbr_material("cockpit_glass", base_color=(0.03, 0.08, 0.12, 1.0), roughness=0.03, metallic=0.18, coat_weight=1.0, coat_roughness=0.015)
    mat_helm = create_pbr_material("cockpit_helm_glow", base_color=(0.12, 0.96, 0.88, 1.0), roughness=0.12, emission_color=(0.12, 0.96, 0.88), emission_strength=4.8)

    mats = [mat_carbon, mat_orange, mat_teal, mat_foil, mat_sail, mat_glass, mat_helm]
    bm = bmesh.new()

    # 1. SCULPTED 36x24 WAVE-PIERCING AC75 / ULTIME CENTER HULL & TWIN OUTRIGGER AMAS (~15.5m long)
    _add_sculpted_trimaran_hull(bm, 0.0, -7.65, 7.85, max_hw=1.04, max_h=1.42, z_keel=1.22, n_len=40, n_prof=26, mat_main=0, mat_stripe=1, mat_accent=2, is_center=True)
    for sx in (-1.0, 1.0):
        _add_sculpted_trimaran_hull(bm, sx * 3.85, -6.35, 6.75, max_hw=0.50, max_h=0.94, z_keel=1.18, n_len=34, n_prof=22, mat_main=0, mat_stripe=1, mat_accent=2, is_center=False)
        # Forward bowsprit whisker stays & molded deck hatch fairings on amas
        add_cylinder(bm, (sx * 3.85, 6.15, 1.84), (0.0, 7.62, 1.82), 0.024, 0.024, segs=8, mat_idx=3)

    # 2. SWEPT CURVED AERODYNAMIC FOIL-SECTION CARBON AKA CROSSBEAMS + DOLPHIN STRIKER + TRAMPOLINE NETS!
    for beam_idx, (y_root, y_tip, chord_r, chord_t, z_arch) in enumerate([(2.45, 1.25, 0.86, 0.56, 2.52), (-3.15, -3.75, 0.74, 0.50, 2.44)]):
        for sx in (-1.0, 1.0):
            def aka_fn(t, sx=sx, yr=y_root, yt=y_tip, cr=chord_r, ct=chord_t, za=z_arch):
                x = sx * (0.72 + t * 3.16)
                y = yr + (yt - yr) * (t ** 1.15)
                z = 2.26 + (za - 2.26) * math.sin(t * math.pi) - 0.24 * (t ** 1.6)
                chord = cr * (1.0 - t) + ct * t
                return Vector((x, y, z)), Vector((0.0, 1.0, 0.0)), Vector((0.0, 0.0, 1.0)), chord, 0.22, 0.03
            _loft_aerofoil_wing(bm, aka_fn, n_span=20, n_half=10, mat_idx=0, band_mats=[(0.12, 0.22, 2), (0.78, 0.88, 1 if beam_idx == 0 else 2)])
            # Snug aerodynamic root fairing collar blending aka cleanly into center hull!
            add_lathe(bm, [(0.19, -0.20), (0.17, 0.0), (0.13, 0.20), (0.01, 0.20)], segs=20, center=(sx * 0.90, y_root, 2.30), mat_idx=0, axis="X")
            # Under-beam titanium dolphin-striker tension truss rod
            add_cylinder(bm, (0.0, y_root, 1.38), (sx * 3.65, y_tip, 1.98), 0.028, 0.024, segs=8, mat_idx=2)
        # Tensioned longitudinal racing trampoline deck cables between forward & aft aka beams!
        if beam_idx == 0:
            for sx in (-1.0, 1.0):
                for tx in (1.45, 2.05, 2.65, 3.20):
                    add_catenary_cable(bm, (sx * tx, 2.0, 2.24), (sx * tx, -3.45, 2.20), sag=0.04, radius=0.016, segs_l=8, segs_r=5, mat_idx=3)
                for ty in (-2.4, -1.2, 0.0, 1.1):
                    add_catenary_cable(bm, (sx * 1.05, ty, 2.22), (sx * 3.55, ty, 2.12), sag=0.05, radius=0.014, segs_l=8, segs_r=5, mat_idx=3)

    # 3. TRUE NACA-0012 HYDROFOIL-SECTION CURVED J/T-FOILS, TORPEDO BULBS & STERN ELEVATOR RUDDER!
    for sx in (-1.0, 1.0):
        # Curved swept carbon foil daggerboard arm descending from ama to submerged bulb (Z = 1.85 -> 0.14)
        def foil_strut_fn(t, sx=sx):
            x = sx * (3.76 - 0.42 * math.sin(t * math.pi * 0.72))
            y = 0.65 - 0.32 * t
            z = 1.90 * (1.0 - t) + 0.14 * t
            chord = 0.72 * (1.0 - 0.34 * t)
            return Vector((x, y, z)), Vector((0.0, 1.0, 0.0)), Vector((sx * 1.0, 0.0, 0.0)), chord, 0.14, 0.02
        _loft_aerofoil_wing(bm, foil_strut_fn, n_span=18, n_half=10, mat_idx=3, band_mats=[(0.72, 0.86, 2)])
        # Streamlined hydrodynamic torpedo junction bulb at strut-to-wing intersection!
        add_lathe(bm, [(0.006, -0.58), (0.055, -0.40), (0.095, -0.10), (0.098, 0.18), (0.072, 0.42), (0.008, 0.56)], segs=18, center=(sx * 3.44, 0.36, 0.14), mat_idx=3, axis="Y")
        # Tapered swept cambered lifting hydrofoil horizontal wing + smooth curved upturned racing winglets!
        def foil_wing_fn(t, sx=sx):
            u = t * 2.0 - 1.0  # -1 (inboard tip) .. +1 (outboard winglet tip)
            x = sx * (3.44 + u * 1.24)
            y = 0.36 - 0.24 * abs(u)
            # Smooth upturned aerodynamic winglet curve at both tips!
            z = 0.14 + 0.26 * (max(0.0, abs(u) - 0.70) / 0.30) ** 2.0
            chord = 0.48 * (1.0 - 0.55 * (abs(u) ** 1.3))
            # Tilt foil normal smoothly into winglet vertical near tip
            tilt = (max(0.0, abs(u) - 0.70) / 0.30) * 1.15 * (1.0 if u > 0 else -1.0)
            t_dir = Vector((-sx * math.sin(tilt), 0.0, math.cos(tilt)))
            return Vector((x, y, z)), Vector((0.0, 1.0, 0.0)), t_dir, chord, 0.12, 0.04
        _loft_aerofoil_wing(bm, foil_wing_fn, n_span=24, n_half=10, mat_idx=3, band_mats=[(0.88, 1.0, 1), (0.0, 0.12, 2)])

    # Stern Foil-Section Rudder Blade + Streamlined Bulb + Horizontal Elevator T-Foil!
    def rudder_fn(t):
        z = 1.65 * (1.0 - t) + 0.10 * t
        y = -7.32 - 0.18 * t
        chord = 0.62 * (1.0 - 0.32 * t)
        return Vector((0.0, y, z)), Vector((0.0, 1.0, 0.0)), Vector((1.0, 0.0, 0.0)), chord, 0.14, 0.0
    _loft_aerofoil_wing(bm, rudder_fn, n_span=16, n_half=10, mat_idx=3)
    add_lathe(bm, [(0.005, -0.44), (0.068, -0.12), (0.072, 0.16), (0.006, 0.42)], segs=16, center=(0.0, -7.46, 0.10), mat_idx=3, axis="Y")
    def elev_fn(t):
        u = t * 2.0 - 1.0
        x = u * 1.05
        y = -7.46 - 0.14 * abs(u)
        chord = 0.34 * (1.0 - 0.48 * abs(u))
        return Vector((x, y, 0.10)), Vector((0.0, 1.0, 0.0)), Vector((0.0, 0.0, 1.0)), chord, 0.12, 0.0
    _loft_aerofoil_wing(bm, elev_fn, n_span=18, n_half=9, mat_idx=3, band_mats=[(0.0, 0.14, 2), (0.86, 1.0, 2)])

    # 4. FLUSH WRAPAROUND SMOKED-ACRYLIC TEARDROP COCKPIT CANOPY + HELM WHEEL, BUCKET SEATS & GLOWING CONSOLE!
    n_ck = 20
    ck_rings = []
    for i in range(n_ck):
        t = i / (n_ck - 1)  # 0=aft (-4.4) -> 1=fore (+2.1)
        y = -4.40 + t * 6.50
        env = math.sin(t * math.pi) ** 0.68
        hw = 0.78 * env
        hh = 0.88 * (math.sin(t * math.pi) ** 0.60) * (1.0 - 0.18 * t)
        zb = 2.48
        ring = []
        for j in range(16):
            a = math.pi * j / 15.0  # 0 (stbd base) -> pi (port base) arch
            lx = math.cos(a) * hw
            lz = zb + math.sin(a) * hh
            ring.append(bm.verts.new((lx, y, lz)))
        ck_rings.append(ring)
    for i in range(n_ck - 1):
        r0, r1 = ck_rings[i], ck_rings[i + 1]
        for j in range(15):
            f = bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
            f.material_index = 5 if (0.22 < i / n_ck < 0.84) else 0
            f.smooth = True
    # Carbon canopy rollover arch bow + glowing teal twin marine HUD displays + helm steering wheel + twin deck winch drums!
    add_torus_ring(bm, (0.0, -1.35, 2.52), 0.77, 0.048, maj_segs=28, min_segs=10, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=0)
    add_beveled_box(bm, (0.0, -1.65, 2.86), (0.76, 0.32, 0.18), bevel_w=0.02, mat_idx=6)
    add_torus_ring(bm, (0.0, -2.18, 2.84), 0.24, 0.022, maj_segs=24, min_segs=8, rot_euler=(math.pi * 0.42, 0, 0), mat_idx=3)
    for sx in (-0.58, 0.58):
        # Machined carbon & teal sheet-grinder deck winches aft of cockpit
        add_lathe(bm, [(0.15, 0.0), (0.14, 0.06), (0.11, 0.14), (0.13, 0.22), (0.02, 0.23)], segs=18, center=(sx, -4.65, 2.44), mat_idx=3)
        add_torus_ring(bm, (sx, -4.65, 2.66), 0.125, 0.014, maj_segs=20, min_segs=6, mat_idx=2)

    # 5. TWO-ELEMENT SCULPTED CAMBERED ASYMMETRIC AEROFOIL WING-SAIL (FORWARD D-SPAR + SLOTTED TRAILING FLAP + TWIST!)
    mast_y = 0.72
    # Element 1: Forward High-Camber Rounded-LE D-Spar Main Wing (Z = 2.95..16.25m, 34 stations x 26 airfoil pts!)
    def wing_main_fn(t):
        z = 2.95 + t * 13.30
        # Elliptical America's Cup taper + shark-fin rounded tip
        taper = (1.0 - 0.62 * (t ** 1.15)) * (1.0 - 0.35 * (max(0.0, t - 0.88) / 0.12) ** 2.0)
        chord = 2.38 * taper
        y_le = mast_y + 0.55 - 0.82 * t
        twist = math.radians(10.0 * t + 6.0)  # Realistic aerodynamic twist up the wing!
        c_dir = Vector((math.sin(twist), math.cos(twist), 0.0))
        t_dir = Vector((math.cos(twist), -math.sin(twist), 0.0))
        return Vector((0.05 * math.sin(t * math.pi), y_le - chord * 0.30, z)), c_dir, t_dir, chord, 0.18, 0.055
    _loft_aerofoil_wing(
        bm, wing_main_fn, n_span=34, n_half=13, mat_idx=4,
        band_mats=[(0.0, 0.08, 0), (0.24, 0.38, 2), (0.58, 0.69, 1), (0.86, 1.0, 2)],
        uv_span_scale=0.35,
    )

    # Element 2: Separate Articulated Cambered Slotted Trailing-Edge Flap (with visible Venturi aero gap!)
    def wing_flap_fn(t):
        z = 3.05 + t * 12.95
        taper = (1.0 - 0.64 * (t ** 1.15)) * (1.0 - 0.35 * (max(0.0, t - 0.88) / 0.12) ** 2.0)
        main_chord = 2.38 * taper
        flap_chord = 1.55 * taper
        y_le = mast_y + 0.55 - 0.82 * t
        # Extra 9 deg camber deflection on articulated flap + 14cm crisp Venturi slot gap!
        twist = math.radians(10.0 * t + 15.0)
        c_dir = Vector((math.sin(twist), math.cos(twist), 0.0))
        t_dir = Vector((math.cos(twist), -math.sin(twist), 0.0))
        y_slot = y_le - main_chord * 1.04 - flap_chord * 0.32
        x_slot = 0.05 * math.sin(t * math.pi) + 0.16 * taper
        return Vector((x_slot, y_slot, z)), c_dir, t_dir, flap_chord, 0.11, 0.065
    _loft_aerofoil_wing(
        bm, wing_flap_fn, n_span=28, n_half=10, mat_idx=4,
        band_mats=[(0.24, 0.38, 2), (0.58, 0.69, 1), (0.86, 1.0, 2)],
        uv_span_scale=0.35,
    )

    # 6 Machined Carbon-Titanium Flap Articulation Hinges bridging the Venturi slot + Carbon Boom + Swept Spreaders!
    for hi in range(6):
        ht = 0.08 + hi * 0.155
        hz = 3.0 + ht * 13.0
        htaper = 1.0 - 0.62 * (ht ** 1.15)
        hy = mast_y + 0.55 - 0.82 * ht - 2.38 * htaper * 0.96
        add_beveled_box(bm, (0.08 * htaper, hy, hz), (0.14, 0.38 * htaper, 0.055), bevel_w=0.012, mat_idx=0)
    # Sculpted airfoil carbon boom + hydraulic kicking-strap vang ram + masthead wind sensor wand!
    add_cylinder(bm, (0.0, mast_y + 0.35, 2.86), (0.0, mast_y - 3.95, 2.82), 0.11, 0.075, segs=14, mat_idx=0)
    add_cylinder(bm, (0.0, mast_y + 0.15, 2.48), (0.0, mast_y - 1.35, 2.82), 0.048, 0.036, segs=10, mat_idx=2)
    add_cylinder(bm, (0.0, mast_y - 0.32, 16.15), (0.0, mast_y + 0.45, 16.45), 0.025, 0.012, segs=8, mat_idx=1)

    # Swept Aerodynamic Carbon Spreaders (Z = 9.4m) + Taut Braided Steel Standing Rigging Shrouds + Forestay!
    for sx in (-1.0, 1.0):
        add_cylinder(bm, (0.0, mast_y - 0.10, 9.45), (sx * 1.45, mast_y - 0.55, 9.55), 0.068, 0.032, segs=10, mat_idx=0)
        # Upper diamond cap-shroud over spreader tip -> ama chainplate
        add_catenary_cable(bm, (0.0, mast_y - 0.25, 14.8), (sx * 1.45, mast_y - 0.55, 9.55), sag=0.04, radius=0.022, segs_l=8, segs_r=6, mat_idx=3)
        add_catenary_cable(bm, (sx * 1.45, mast_y - 0.55, 9.55), (sx * 3.85, 1.25, 2.05), sag=0.06, radius=0.024, segs_l=10, segs_r=6, mat_idx=3)
        # Lower aft running backstay
        add_catenary_cable(bm, (0.0, mast_y - 0.22, 11.4), (sx * 3.85, -3.65, 2.02), sag=0.08, radius=0.022, segs_l=10, segs_r=6, mat_idx=3)
    # Taut bow forestay + masthead jib furler drum
    add_catenary_cable(bm, (0.0, mast_y - 0.28, 15.6), (0.0, 7.62, 1.85), sag=0.09, radius=0.024, segs_l=12, segs_r=6, mat_idx=3)

    ensure_box_uvs(bm, scale=0.42)
    obj = bmesh_to_object("BeaufortHydrofoil", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "beaufort_hydrofoil_v3.glb", ao_samples=10, ao_dark_floor=0.52, webp_quality=80)


# ==============================================================================
# 5. DEEP-SEA TITANIUM/OCHRE BATHYSCAPHE (hadal_bathyscaphe_v3.glb — ~5.2m)
# ==============================================================================
def build_hadal_bathyscaphe():
    clear_scene()
    # Exact squad-requested material names!
    mat_ochre = create_pbr_material("sub_titanium_ochre", preset="deep_sea_ochre", tex_res=1024, normal_strength=1.15, coat_weight=0.35)
    mat_dark = create_pbr_material("sub_titanium_dark", preset="gunmetal_titanium", tex_res=512, normal_strength=1.2)
    mat_acrylic = create_pbr_material("viewport_acrylic", base_color=(0.06, 0.24, 0.34, 1.0), roughness=0.03, metallic=0.12, coat_weight=1.0, coat_roughness=0.02)
    mat_glow = create_pbr_material("cockpit_glow", base_color=(1.0, 0.68, 0.22, 1.0), roughness=0.2, emission_color=(1.0, 0.62, 0.16), emission_strength=4.2)
    mat_led = create_pbr_material("led_lens", base_color=(0.88, 0.97, 1.0, 1.0), roughness=0.08, emission_color=(0.78, 0.95, 1.0), emission_strength=7.0)
    mat_arm = create_pbr_material("arm_steel", preset="gunmetal_titanium", tex_res=512, tint=(1.35, 1.38, 1.42), normal_strength=0.9)

    mats = [mat_ochre, mat_dark, mat_acrylic, mat_glow, mat_led, mat_arm]
    bm = bmesh.new()

    # 1. Sculpted 44-seg syntactic-foam hydrodynamic pressure hull (~5.2m long, center Z=1.35)
    hull_prof = [
        (0.01, -2.55), (0.18, -2.55), (0.68, -2.35), (1.02, -1.85), (1.22, -1.10),
        (1.28, -0.25), (1.26,  0.65), (1.16,  1.35), (0.98,  1.78),
        (0.84,  1.95),
    ]
    add_lathe(bm, hull_prof, segs=44, center=(0, 0, 1.35), mat_idx=0, uv_v_scale=0.45, axis="Y")
    # Recessed dark titanium equipment belly keel, side syntactic bumpers & recessed ballast flood louvers!
    add_beveled_box(bm, (0.0, -0.35, 0.48), (1.58, 3.25, 0.42), bevel_w=0.08, mat_idx=1)
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * 1.24, -0.20, 1.35), (0.18, 2.35, 0.34), bevel_w=0.04, mat_idx=1)
        # 5 recessed dark-titanium ballast flood vents along upper syntactic shoulder
        for vy in (-1.35, -1.05, -0.75, -0.45, -0.15):
            add_beveled_box(bm, (sx * 0.96, vy, 2.02), (0.14, 0.16, 0.08), bevel_w=0.015, mat_idx=1, rot_euler=(0, sx * 0.58, 0))

    # 2. Machined bolted titanium viewport collar + crystal hemispherical acrylic dome + glowing interior console!
    add_torus_ring(bm, (0.0, 1.88, 1.35), 0.92, 0.12, maj_segs=48, min_segs=14, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=1)
    # 16 machined bolts around pressure-sphere flange
    for k in range(16):
        a = 2.0 * math.pi * k / 16.0
        add_cylinder(bm, (math.cos(a) * 0.93, 1.94, 1.35 + math.sin(a) * 0.93), (math.cos(a) * 0.93, 2.04, 1.35 + math.sin(a) * 0.93), 0.032, 0.032, segs=6, mat_idx=5)
    # Crystal hemispherical acrylic front viewport dome (44-seg smooth!)
    dome_prof = [(0.84 * math.cos(t), 1.88 + 0.72 * math.sin(t)) for t in [i * (math.pi * 0.48 / 14.0) for i in range(15)]]
    add_lathe(bm, dome_prof, segs=44, center=(0, 0, 1.35), mat_idx=2, axis="Y")
    # Recessed glowing amber/cyan cockpit instrumentation arc gleaming inside the viewport rim
    add_torus_ring(bm, (0.0, 1.98, 1.12), 0.56, 0.055, maj_segs=24, min_segs=8, rot_euler=(0.45, 0, 0), mat_idx=3)
    add_beveled_box(bm, (0.0, 2.06, 1.06), (0.58, 0.16, 0.14), bevel_w=0.02, mat_idx=3)

    # 3. Dorsal conning tower, bolted hatch, vertical stabilizer fin & sonar mast
    add_beveled_box(bm, (0.0, 0.25, 2.52), (1.06, 1.48, 0.42), bevel_w=0.12, bevel_segs=2, mat_idx=0)
    add_cylinder(bm, (0.0, 0.30, 2.68), (0.0, 0.30, 2.82), 0.42, 0.38, segs=24, mat_idx=1)
    add_torus_ring(bm, (0.0, 0.30, 2.83), 0.24, 0.025, maj_segs=20, min_segs=8, mat_idx=5)
    # Swept dorsal tail fin
    add_beveled_box(bm, (0.0, -1.95, 2.28), (0.14, 1.05, 0.88), bevel_w=0.03, mat_idx=0, rot_euler=(-0.38, 0, 0))
    # Riveted protective titanium roll-cage rails (100% anchored fore & aft w/ bolted hull weld collars!) & heavy landing sled skids flush at Z=0
    for sx in (-1.0, 1.0):
        # Heavy curved tubular landing skid
        skid_pts = [
            Vector((sx * 0.96, -2.15, 0.10)),
            Vector((sx * 0.96,  1.65, 0.10)),
            Vector((sx * 0.96,  2.15, 0.28)),
        ]
        add_tube_along_curve(bm, skid_pts, [0.068, 0.068, 0.062], segs=12, mat_idx=1)
        for sy in (-1.55, -0.30, 1.10):
            add_cylinder(bm, (sx * 0.96, sy, 0.12), (sx * 0.72, sy, 0.56), 0.048, 0.045, segs=10, mat_idx=1)
        # Overhead protective roll-cage bar — aft end curves SOLIDLY DOWN into aft pressure hull shoulder (ZERO floating mid-air end!)
        cage_pts = [
            Vector((sx * 0.70, -1.65, 1.66)),  # Embedded solidly inside aft hull!
            Vector((sx * 0.82, -1.65, 2.24)),  # Aft shoulder bend
            Vector((sx * 0.78,  0.95, 2.66)),  # Upper brow corner
            Vector((sx * 0.86,  1.95, 2.38)),  # Forward lamp bar mount
            Vector((sx * 1.08,  1.72, 1.35)),  # Exact forward viewport collar weld point (preserved!)
        ]
        add_tube_along_curve(bm, cage_pts, [0.042] * 5, segs=12, mat_idx=1)
        # Welded machined titanium aft mounting flange & midships conning-tower brace strut!
        add_cylinder(bm, (sx * 0.74, -1.65, 1.84), (sx * 0.79, -1.65, 2.02), 0.088, 0.072, segs=12, mat_idx=5)
        add_cylinder(bm, (sx * 0.78, 0.25, 2.55), (sx * 0.48, 0.25, 2.46), 0.036, 0.036, segs=10, mat_idx=1)
        # Catenary hydraulic umbilical hoses along flanks
        add_catenary_cable(bm, (sx * 1.12, -1.35, 1.48), (sx * 1.18, 0.65, 1.18), sag=0.22, radius=0.028, mat_idx=1)

    # Quad high-output xenon LED floodlight pods mounted on forward brow bar
    add_cylinder(bm, (-0.88, 1.98, 2.34), (0.88, 1.98, 2.34), 0.036, 0.036, segs=8, mat_idx=1)
    for lx in (-0.64, -0.22, 0.22, 0.64):
        add_cylinder(bm, (lx, 1.88, 2.38), (lx, 2.16, 2.36), 0.13, 0.15, segs=14, mat_idx=1)
        add_cylinder(bm, (lx, 2.15, 2.36), (lx, 2.19, 2.36), 0.12, 0.12, segs=14, mat_idx=4)

    ensure_box_uvs(bm, scale=0.45)
    hull_obj = bmesh_to_object("HadalBathyscapheHull", bm, mats, auto_box_uv_scale=None)

    # Child Nodes: Arm_L, Arm_R (articulated 6-DOF manipulator arms with 3-finger claws!)
    children = []
    for aname, sx in [("Arm_L", -1.0), ("Arm_R", 1.0)]:
        abm = bmesh.new()
        add_cylinder(abm, (0, 0, 0), (sx * 0.16, 0.56, -0.14), 0.068, 0.056, segs=10, mat_idx=5)
        add_cylinder(abm, (sx * 0.16, 0.56, -0.14), (sx * -0.06, 1.12, 0.04), 0.054, 0.044, segs=10, mat_idx=5)
        # Hydraulic elbow piston & wrist swivel collar
        add_cylinder(abm, (sx * 0.04, 0.12, 0.08), (sx * 0.12, 0.54, -0.04), 0.024, 0.024, segs=8, mat_idx=0)
        add_cylinder(abm, (sx * -0.06, 1.08, 0.04), (sx * -0.08, 1.24, 0.06), 0.062, 0.052, segs=10, mat_idx=1)
        # 3 articulated claw pincers
        for ca in (0.0, 2.1, 4.2):
            dx, dz = math.cos(ca) * 0.06, math.sin(ca) * 0.06
            pts = [
                Vector((sx * -0.08 + dx * 0.7, 1.22, 0.06 + dz * 0.7)),
                Vector((sx * -0.08 + dx * 1.4, 1.38, 0.06 + dz * 1.4)),
                Vector((sx * -0.08 + dx * 0.4, 1.50, 0.06 + dz * 0.4)),
            ]
            add_tube_along_curve(abm, pts, [0.020, 0.016, 0.010], segs=6, mat_idx=5)
        ensure_box_uvs(abm, scale=1.5)
        aobj = bmesh_to_object(aname, abm, mats, location=(sx * 0.86, 1.48, 0.64), auto_box_uv_scale=None)
        aobj.parent = hull_obj
        children.append(aobj)

    # Child Nodes: Thruster_L, Thruster_R (ducted azimuth aft thrusters with 5-blade props)
    for tname, sx in [("Thruster_L", -1.0), ("Thruster_R", 1.0)]:
        tbm = bmesh.new()
        add_cylinder(tbm, (-sx * 0.42, 0, 0), (0, 0, 0), 0.08, 0.08, segs=10, mat_idx=1)
        # Kort duct shroud
        add_lathe(tbm, [(0.38, -0.34), (0.43, -0.18), (0.43, 0.18), (0.38, 0.34), (0.34, 0.32), (0.34, -0.32)], segs=22, center=(0, 0, 0), mat_idx=1, axis="Y")
        # Central hub & 5 angled propeller blades
        add_cylinder(tbm, (0, -0.22, 0), (0, 0.22, 0), 0.09, 0.06, segs=12, mat_idx=0)
        for b in range(5):
            ba = 2.0 * math.pi * b / 5.0
            add_beveled_box(tbm, (math.cos(ba) * 0.20, 0.0, math.sin(ba) * 0.20), (0.24, 0.03, 0.11), bevel_w=0.008, mat_idx=5, rot_euler=(0.45, ba, 0))
        ensure_box_uvs(tbm, scale=1.2)
        tobj = bmesh_to_object(tname, tbm, mats, location=(sx * 1.46, -1.55, 1.42), auto_box_uv_scale=None)
        tobj.parent = hull_obj
        children.append(tobj)

    return finalize_and_export_glb([hull_obj] + children, "hadal_bathyscaphe_v3.glb", ao_samples=14, ao_dark_floor=0.46)


# ==============================================================================
# 6. 1889 STEAMPUNK SKY-FRIGATE (aether_sky_frigate_v3.glb — ~19.6m, Propeller_L/R)
#    Museum-Grade R2 Upgrade: Watertight curved hull + flush curved keel (ZERO
#    floating keel bars), 1024px warm stitched oiled-linen 16-gore envelope
#    (ZERO graph-paper grid), 4 sculpted swept airfoil Victorian tail fins,
#    catenary-curved rigging shrouds w/ brass fairleads & turnbuckles, and
#    48-seg flared bronze Kort propeller shrouds (100% ships.js mount compatible).
# ==============================================================================
def build_aether_sky_frigate():
    clear_scene()
    # Exact squad-requested material names!
    mat_mahog = create_pbr_material("hull_mahogany", preset="weathered_mahogany", tex_res=512, normal_strength=1.2, coat_weight=0.25)
    mat_brass = create_pbr_material("brass_riveted", preset="brushed_engraved_brass", tex_res=512, normal_strength=1.05)
    mat_env = create_pbr_material("envelope_canvas", preset="dirigible_canvas", tex_res=1024, normal_strength=0.95)
    mat_iron = create_pbr_material("iron_cannons", preset="gunmetal_titanium", tex_res=512, tint=(0.65, 0.65, 0.68), normal_strength=1.1)
    mat_cabin = create_pbr_material("cabin_glow", base_color=(1.0, 0.78, 0.36, 1.0), roughness=0.15, emission_color=(1.0, 0.72, 0.28), emission_strength=4.8)
    mat_aether = create_pbr_material("aether_core", base_color=(0.25, 0.88, 1.0, 1.0), roughness=0.12, emission_color=(0.22, 0.85, 1.0), emission_strength=6.0)

    mats = [mat_mahog, mat_brass, mat_env, mat_iron, mat_cabin, mat_aether]
    bm = bmesh.new()

    env_z = 7.45

    def env_radius(y_val):
        t = max(0.0, min(1.0, (y_val + 9.0) / 18.0))
        if t <= 1e-4 or t >= 1.0 - 1e-4:
            return 0.03
        return max(0.03, 2.95 * (math.sin(t * math.pi) ** 0.78) * (0.86 + 0.24 * math.sin(t * math.pi * 0.75)))

    # Smooth Catmull-Rom / piecewise-cubic hull station interpolator
    hull_ctrl = [
        (-6.80, 1.35, 1.56, 0.64, 2.02, 3.32),  # High ornate stern castle
        (-4.40, 1.78, 1.98, 0.34, 1.84, 2.84),
        (-1.20, 2.05, 2.15, 0.14, 1.64, 2.54),  # Deep broadside midships
        ( 2.40, 1.84, 1.96, 0.22, 1.72, 2.64),
        ( 5.40, 0.98, 1.18, 0.48, 1.88, 2.94),
        ( 7.40, 0.12, 0.16, 0.86, 2.16, 3.16),  # Armored prow ram
    ]

    def sample_hull(y_val):
        if y_val <= hull_ctrl[0][0]:
            return hull_ctrl[0][1:]
        if y_val >= hull_ctrl[-1][0]:
            return hull_ctrl[-1][1:]
        for k in range(len(hull_ctrl) - 1):
            y0 = hull_ctrl[k][0]
            y1 = hull_ctrl[k + 1][0]
            if y0 <= y_val <= y1:
                u = (y_val - y0) / max(1e-6, y1 - y0)
                # Cosine-blended smooth interpolation
                s = 0.5 - 0.5 * math.cos(u * math.pi)
                return tuple(hull_ctrl[k][m] * (1.0 - s) + hull_ctrl[k + 1][m] * s for m in range(1, 6))
        return hull_ctrl[-1][1:]

    # ------------------------------------------------------------------
    # PART A: Box-UV structural & shipwright geometry (hull, keel, cabin,
    #         boiler, cannons, brass hoops, rigging, nacelles)
    # ------------------------------------------------------------------

    # 1. Sculpted 22-station Smooth Mahogany Tumblehome Frigate Hull
    n_hull_st = 22
    h_rings = []
    for i in range(n_hull_st):
        u = i / (n_hull_st - 1)
        y = -6.80 + u * (7.40 - (-6.80))
        wb, wt, zb, zm, zt = sample_hull(y)
        # Smooth 11-point curved tumblehome hull cross-section + recessed main deck
        h_rings.append([
            Vector(( 0.0,       y, zb)),
            Vector(( wb * 0.58, y, zb + (zm - zb) * 0.24)),
            Vector(( wb * 0.96, y, zb + (zm - zb) * 0.68)),
            Vector(( wb * 1.03, y, zm + (zt - zm) * 0.34)),
            Vector(( wt,        y, zt)),
            Vector(( wt * 0.85, y, zt - 0.14)),
            Vector((-wt * 0.85, y, zt - 0.14)),
            Vector((-wt,        y, zt)),
            Vector((-wb * 1.03, y, zm + (zt - zm) * 0.34)),
            Vector((-wb * 0.96, y, zb + (zm - zb) * 0.68)),
            Vector((-wb * 0.58, y, zb + (zm - zb) * 0.24)),
        ])
    add_loft_sections(bm, h_rings, mat_idx=0, uv_scale=0.32)

    # 2. FLUSH CURVED BRASS-SHOD SHIPWRIGHT KEEL, STERNPOST & CUTWATER PROW RAM
    #    (Follows exact hull bottom zb(y) seamlessly — ZERO floating bar below hull!)
    keel_secs = []
    n_k = 20
    for i in range(n_k):
        u = i / (n_k - 1)
        y = -6.78 + u * (7.38 - (-6.78))
        _, _, zb, _, _ = sample_hull(y)
        # Keel shoe extends 0.14m below zb (reaching exact Z=0.00 at midships zb=0.14!)
        # and embeds 0.18m UP into the hull bilge so it is 100% watertight & flush!
        kw = 0.15 if -5.5 <= y <= 5.5 else 0.11
        z_bot = max(0.0, zb - 0.14)
        z_top = zb + 0.18
        keel_secs.append([
            Vector((-kw,        y, z_top)),
            Vector(( kw,        y, z_top)),
            Vector(( kw * 0.78, y, z_bot)),
            Vector((-kw * 0.78, y, z_bot)),
        ])
    add_loft_sections(bm, keel_secs, mat_idx=1, uv_scale=0.4)

    # Curved armored bronze cutwater stempost rising cleanly from prow keel to bowsprit!
    prow_pts = [
        Vector((0.0, 6.85, 0.62)),
        Vector((0.0, 7.26, 1.15)),
        Vector((0.0, 7.46, 1.85)),
        Vector((0.0, 7.50, 2.55)),
        Vector((0.0, 7.36, 3.14)),
    ]
    add_tube_along_curve(bm, prow_pts, [0.16, 0.15, 0.14, 0.13, 0.12], segs=12, mat_idx=1)

    # Hinged curved brass-framed stern lower rudder blade mounted snugly onto sternpost
    rud_secs = [
        [Vector((-0.07, -6.72, 0.72)), Vector((0.07, -6.72, 0.72)), Vector((0.04, -7.42, 0.84)), Vector((-0.04, -7.42, 0.84))],
        [Vector((-0.07, -6.74, 1.48)), Vector((0.07, -6.74, 1.48)), Vector((0.04, -7.48, 1.56)), Vector((-0.04, -7.48, 1.56))],
        [Vector((-0.06, -6.76, 2.28)), Vector((0.06, -6.76, 2.28)), Vector((0.03, -7.26, 2.24)), Vector((-0.03, -7.26, 2.24))],
    ]
    add_loft_sections(bm, rud_secs, mat_idx=1, uv_scale=0.8)

    # Gilded bowsprit reaching EXACT (0, 10.40, 3.75) for ships.js bowsprit pennant + dolphin-striker stay!
    add_cylinder(bm, (0.0, 6.75, 2.84), (0.0, 10.40, 3.75), 0.21, 0.055, segs=16, mat_idx=1)
    add_torus_ring(bm, (0.0, 7.42, 3.01), 0.22, 0.045, maj_segs=18, min_segs=8, rot_euler=(math.pi * 0.5 - 0.24, 0, 0), mat_idx=1)
    # Dolphin-striker martingale spar & graceful catenary bobstay connecting bowsprit to cutwater
    add_cylinder(bm, (0.0, 7.85, 3.12), (0.0, 7.92, 2.28), 0.055, 0.035, segs=10, mat_idx=1)
    add_catenary_cable(bm, (0.0, 7.42, 1.65), (0.0, 7.92, 2.30), sag=0.04, radius=0.024, mat_idx=1)
    add_catenary_cable(bm, (0.0, 7.92, 2.30), (0.0, 10.18, 3.68), sag=0.08, radius=0.022, mat_idx=1)

    # Sweeping mahogany & brass gunwale cap rails + flank rub-strake molding (cleanly hugging hull!)
    for sx in (-1.0, 1.0):
        gunwale_pts = []
        rub_pts = []
        for i in range(14):
            y = -6.70 + (i / 13.0) * (7.25 - (-6.70))
            wb, wt, zb, zm, zt = sample_hull(y)
            gunwale_pts.append(Vector((sx * wt * 0.99, y, zt + 0.03)))
            rub_pts.append(Vector((sx * (wb * 1.02 + 0.04), y, zm + (zt - zm) * 0.34)))
        add_tube_along_curve(bm, gunwale_pts, [0.085] * len(gunwale_pts), segs=10, mat_idx=1)
        add_tube_along_curve(bm, rub_pts, [0.075] * len(rub_pts), segs=10, mat_idx=1)

    # 3. Ornate Captain's Stern Quarterdeck Cabin + warm glowing leaded gallery windows
    #    (Exact coordinates preserved for ships.js CabinBrassMullions & Admiralty Stern Lantern!)
    add_beveled_box(bm, (0.0, -5.20, 3.15), (2.92, 2.95, 1.28), bevel_w=0.08, mat_idx=0)
    add_beveled_box(bm, (0.0, -5.20, 3.84), (3.14, 3.20, 0.16), bevel_w=0.045, mat_idx=1)
    # Recessed brass stern roof skylight & delicate quarterdeck balustrade rails
    add_beveled_box(bm, (0.0, -5.15, 4.00), (1.42, 1.56, 0.20), bevel_w=0.04, mat_idx=0)
    add_beveled_box(bm, (0.0, -5.15, 4.10), (1.50, 1.64, 0.06), bevel_w=0.015, mat_idx=1)
    for wx in (-0.95, -0.32, 0.32, 0.95):
        add_beveled_box(bm, (wx, -6.68, 3.22), (0.44, 0.08, 0.62), bevel_w=0.015, mat_idx=4)
    for sx in (-1.0, 1.0):
        for wy in (-4.4, -5.2, -6.0):
            add_beveled_box(bm, (sx * 1.48, wy, 3.22), (0.08, 0.48, 0.54), bevel_w=0.015, mat_idx=4)

    # 4. Amidships Glowing Aether Core Furnace Boiler (exact coords for ships.js AetherCoreBrassCage!)
    #    + Twin Flared-Crown Victorian Funnel Smokestacks
    add_cylinder(bm, (0.0, 0.40, 2.35), (0.0, 0.40, 3.65), 0.78, 0.72, segs=32, mat_idx=1)
    add_cylinder(bm, (0.0, 0.40, 2.65), (0.0, 0.40, 3.35), 0.82, 0.82, segs=32, mat_idx=5)
    for sy in (-1.20, 1.80):
        add_lathe(
            bm,
            [
                (0.01, 2.40), (0.36, 2.40), (0.34, 2.58), (0.26, 2.68),
                (0.24, 3.65), (0.26, 3.70), (0.23, 3.74), (0.22, 4.14),
                (0.30, 4.28), (0.27, 4.32), (0.19, 4.24), (0.19, 4.05), (0.01, 4.05),
            ],
            segs=24,
            center=(0.0, sy, 0.0),
            mat_idx=3,
            axis="Z",
        )
        add_torus_ring(bm, (0.0, sy, 4.22), 0.27, 0.045, maj_segs=24, min_segs=10, mat_idx=1)
        add_torus_ring(bm, (0.0, sy, 3.68), 0.25, 0.032, maj_segs=24, min_segs=8, mat_idx=1)

    # 5. 6 Turned Broadside Iron & Brass Naval Cannons w/ Gunport Surrounds (3 port, 3 starboard)
    for sx in (-1.0, 1.0):
        for cy in (-2.4, -0.4, 1.6):
            wb, wt, zb, zm, zt = sample_hull(cy)
            hx = wb * 0.98
            add_beveled_box(bm, (sx * (hx - 0.04), cy, 2.16), (0.18, 0.56, 0.52), bevel_w=0.025, mat_idx=1)
            add_cylinder(bm, (sx * (hx - 0.22), cy, 2.15), (sx * (hx + 0.56), cy, 2.21), 0.16, 0.105, segs=18, mat_idx=3)
            add_torus_ring(bm, (sx * (hx + 0.50), cy, 2.20), 0.125, 0.026, maj_segs=18, min_segs=8, rot_euler=(0, math.pi * 0.5, 0), mat_idx=1)
            add_torus_ring(bm, (sx * (hx + 0.16), cy, 2.18), 0.145, 0.022, maj_segs=18, min_segs=8, rot_euler=(0, math.pi * 0.5, 0), mat_idx=1)

    # 6. Envelope Structural Brass Compression Hoops (exact env_radius fit — ZERO gap!),
    #    Belly-Hugging Curved Ventral Gondola Keel Spine (ZERO overhanging stick!),
    #    Ornate Nose Mooring Spire & Stern Tail Cone!
    hoop_ys = [-5.4, -2.2, 1.0, 4.2, 6.6]
    for y_ring in hoop_ys:
        r_fit = env_radius(y_ring) * 1.014
        add_torus_ring(
            bm, (0, y_ring, env_z), r_fit, 0.115,
            maj_segs=64, min_segs=12, rot_euler=(math.pi * 0.5, 0, 0),
            mat_idx=1, flat_band=True, band_width=0.34,
        )
        # Raised brass edge bead rails flanking each compression hoop
        for dy_b in (-0.16, 0.16):
            r_edge = env_radius(y_ring + dy_b) * 1.022
            add_torus_ring(
                bm, (0, y_ring + dy_b, env_z), r_edge, 0.036,
                maj_segs=56, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0),
                mat_idx=1,
            )

    # Curved belly-hugging ventral brass keel spine embedded cleanly into envelope underside (y = -5.4..+5.4)
    vspine_secs = []
    n_vs = 17
    for i in range(n_vs):
        u = i / (n_vs - 1)
        y = -5.40 + u * 10.80
        re = env_radius(y)
        # Curving upward along the exact balloon belly contour — ZERO detached overhang!
        z_belly = env_z - re
        w_half = 0.24 * (0.68 + 0.32 * math.sin(u * math.pi))
        vspine_secs.append([
            Vector((-w_half,        y, z_belly + 0.22)),  # embedded inside envelope
            Vector(( w_half,        y, z_belly + 0.22)),
            Vector(( w_half * 0.72, y, z_belly - 0.10)),  # crisp brass keel flange below belly
            Vector((-w_half * 0.72, y, z_belly - 0.10)),
        ])
    add_loft_sections(bm, vspine_secs, mat_idx=1, uv_scale=0.35)

    # Ornate turned brass nose mooring cone reaching exact Y = +10.60 (max_y preserved!)
    nose_prof = [
        (0.01, 8.35),
        (env_radius(8.35) * 1.03, 8.35),
        (env_radius(8.65) * 1.05, 8.65),
        (0.62, 8.95),
        (0.68, 9.04),
        (0.46, 9.18),
        (0.24, 9.75),
        (0.11, 10.25),
        (0.035, 10.60),
        (0.01, 10.60),
    ]
    add_lathe(bm, nose_prof, segs=32, center=(0.0, 0.0, env_z), mat_idx=1, axis="Y")

    # Ornate bronze stern tail cone cap (ending cleanly at Y = -9.025)
    stern_prof = [
        (0.01, -9.025),
        (0.14, -8.98),
        (0.42, -8.78),
        (env_radius(-8.45) * 1.04, -8.45),
        (0.01, -8.45),
    ]
    add_lathe(bm, stern_prof, segs=24, center=(0.0, 0.0, env_z), mat_idx=1, axis="Y")

    # 7. Graceful Catenary-Curved Suspension Shrouds + V-Bridle Crow's-Feet +
    #    Machined Brass Fairlead Collars & Turnbuckles (ZERO rigid straight vertical sticks,
    #    ZERO cables crossing glowing stern cabin windows, ZERO jackstay clipping envelope!)
    shroud_pairs = [
        (-3.55, -5.40, 0.90),  # Anchored cleanly forward of stern cabin windows!
        (-1.45, -2.20, 0.92),
        ( 1.05,  1.00, 0.92),
        ( 3.55,  4.20, 0.90),
        ( 5.45,  6.60, 0.86),
    ]
    for sx in (-1.0, 1.0):
        fairlead_pts = []
        chainplate_pts = []
        for y_hull, y_hoop, r_frac in shroud_pairs:
            _, wt, _, _, zt = sample_hull(y_hull)
            re = env_radius(y_hoop)
            p_low = Vector((sx * (wt * 0.98), y_hull, zt + 0.02))
            p_high = Vector((sx * (re * r_frac), y_hoop, env_z - re * 0.44))
            fairlead_pts.append(p_high)
            chainplate_pts.append(p_low)

            # Brass chainplate strap & machined turnbuckle barrel bolted onto gunwale rail
            add_beveled_box(bm, (p_low.x, p_low.y, p_low.z - 0.14), (0.10, 0.18, 0.32), bevel_w=0.02, mat_idx=1)
            dir_v = (p_high - p_low).normalized()
            add_cylinder(bm, p_low + dir_v * 0.08, p_low + dir_v * 0.56, 0.062, 0.054, segs=12, mat_idx=1)
            # Brass fairlead collar & shackle lug mounted directly onto the envelope compression hoop!
            add_cylinder(bm, p_high - dir_v * 0.24, p_high + dir_v * 0.08, 0.068, 0.082, segs=12, mat_idx=1)
            add_torus_ring(bm, p_high - dir_v * 0.22, 0.072, 0.022, maj_segs=14, min_segs=6, rot_euler=(0, math.pi * 0.5, 0), mat_idx=1)

            # Graceful inward-bellied catenary suspension shroud (curves visibly inward + sags naturally!)
            n_cs = 14
            c_pts = []
            for k in range(n_cs + 1):
                t = k / n_cs
                pt = p_low.lerp(p_high, t)
                arc = math.sin(t * math.pi)
                # Pull gracefully inward toward ship centerline (authentic tensioned dirigible shroud curve)
                pt.x -= sx * 0.28 * arc
                # Subtle natural droop
                pt.z -= 0.16 * arc
                c_pts.append(pt)
            add_tube_along_curve(bm, c_pts, [0.030] * len(c_pts), segs=8, mat_idx=1)

        # Diagonal V-bridle crow's-feet rigging (clean air gap below balloon — ZERO clipping into fabric!)
        for idx in range(len(fairlead_pts) - 1):
            # Swept V-bridle tension guy from gunwale chainplate to neighboring hoop fairlead
            p0 = chainplate_pts[idx]
            p1 = fairlead_pts[idx + 1]
            b_pts = []
            for k in range(11):
                t = k / 10.0
                pt = p0.lerp(p1, t)
                arc = math.sin(t * math.pi)
                pt.x -= sx * 0.16 * arc
                pt.z -= 0.24 * arc
                b_pts.append(pt)
            add_tube_along_curve(bm, b_pts, [0.020] * len(b_pts), segs=6, mat_idx=1)

    # 8. Sculpted Swept Airfoil Outrigger Pylons, Bullet Motor Nacelles & Silky 48-Seg Flared Bronze Kort Ducts
    for sx in (-1.0, 1.0):
        # Swept airfoil outrigger wing connecting hull flank (x = sx*1.90) cleanly into motor nacelle (x = sx*3.15)
        pylon_secs = [
            [
                Vector((sx * 1.78, -2.55, 2.30)), Vector((sx * 1.78, -3.10, 2.48)),
                Vector((sx * 1.78, -3.95, 2.34)), Vector((sx * 1.78, -3.95, 2.16)),
                Vector((sx * 1.78, -3.10, 2.02)), Vector((sx * 1.78, -2.55, 2.20)),
            ],
            [
                Vector((sx * 2.52, -2.85, 2.29)), Vector((sx * 2.52, -3.30, 2.42)),
                Vector((sx * 2.52, -3.95, 2.31)), Vector((sx * 2.52, -3.95, 2.19)),
                Vector((sx * 2.52, -3.30, 2.08)), Vector((sx * 2.52, -2.85, 2.21)),
            ],
            [
                Vector((sx * 3.15, -3.10, 2.28)), Vector((sx * 3.15, -3.45, 2.38)),
                Vector((sx * 3.15, -3.95, 2.29)), Vector((sx * 3.15, -3.95, 2.21)),
                Vector((sx * 3.15, -3.45, 2.12)), Vector((sx * 3.15, -3.10, 2.22)),
            ],
        ]
        add_loft_sections(bm, pylon_secs, mat_idx=1, uv_scale=0.6)
        # Angled lower tubular brace strut from bilge up to nacelle pod
        add_cylinder(bm, (sx * 1.72, -3.40, 1.18), (sx * 2.95, -3.55, 2.05), 0.068, 0.056, segs=12, mat_idx=1)
        # Streamlined bullet brass engine pod ahead of propeller
        pod_prof = [
            (0.01, -3.92), (0.28, -3.88), (0.34, -3.50), (0.32, -2.95), (0.18, -2.58), (0.01, -2.42),
        ]
        add_lathe(bm, pod_prof, segs=24, center=(sx * 3.15, 0.0, 2.25), mat_idx=1, axis="Y")
        # Silky 48-seg flared bronze Venturi Kort shroud (outer r = 0.94 -> exact max_x = 4.09 preserved!)
        shroud_prof = [
            (0.84, -4.38), (0.91, -4.22), (0.94, -3.96), (0.93, -3.66),
            (0.88, -3.48), (0.81, -3.46), (0.79, -3.64), (0.79, -4.18), (0.81, -4.36), (0.84, -4.38),
        ]
        add_lathe(bm, shroud_prof, segs=48, center=(sx * 3.15, 0.0, 2.25), mat_idx=1, axis="Y")
        # 3 radial brass stator vanes supporting the Kort duct from the motor pod
        for sa in (0.0, 2.094, 4.189):
            add_cylinder(
                bm,
                (sx * 3.15 + math.cos(sa) * 0.24, -3.62, 2.25 + math.sin(sa) * 0.24),
                (sx * 3.15 + math.cos(sa) * 0.81, -3.62, 2.25 + math.sin(sa) * 0.81),
                0.042, 0.036, segs=10, mat_idx=1,
            )

    # Apply Box UVs ONLY to Part A structural/hull faces BEFORE adding envelope & airfoil tail fins!
    ensure_box_uvs(bm, scale=0.25)

    # ------------------------------------------------------------------
    # PART B: Cleanly UV-Mapped Oiled-Linen 16-Gore Dirigible Envelope +
    #         4 Sleek Sculpted Aerodynamic Swept Victorian Tail Fins!
    # ------------------------------------------------------------------
    uv_layer = bm.loops.layers.uv.verify()

    # 9. Towering 37x48 Puffed 16-Gore Vintage Oiled-Linen Dirigible Envelope
    n_e = 37
    env_segs = 48
    env_prof = [(0.015, -9.0)]
    for i in range(1, n_e - 1):
        t = i / (n_e - 1)
        y = -9.0 + t * 18.0
        env_prof.append((env_radius(y), y))
    env_prof.append((0.015, 9.0))
    env_rings = add_lathe(bm, env_prof, segs=env_segs, center=(0, 0, env_z), mat_idx=2, uv_v_scale=0.11, axis="Y")

    # Sculpt gentle organic 16-gore silk lobe fullness between longitudinal ribs
    for ring in env_rings[2:-2]:
        for j, v in enumerate(ring):
            ang = 2.0 * math.pi * j / env_segs
            puff = 1.0 + 0.022 * abs(math.sin(ang * 8.0))
            v.co.x *= puff
            v.co.z = env_z + (v.co.z - env_z) * puff

    # 10. 4 Sleek Curved Swept Aerodynamic Victorian Rudder & Elevator Stabilizers
    #     (Multi-station cambered symmetrical airfoil loft + brass perimeter rib +
    #      cambered chordwise spars + diagonal flying-wire struts — ZERO flat square slabs!)
    def add_victorian_airfoil_fin(ang_rad):
        ca, sa = math.cos(ang_rad), math.sin(ang_rad)
        # Span normal (radially outward from envelope axis) & thickness normal (perpendicular to fin plane)
        rad_v = Vector((ca, 0.0, sa))
        thk_v = Vector((-sa, 0.0, ca))
        s_root = 0.38
        s_tip = 3.82

        n_span = 11
        # Airfoil chord stations around perimeter (LE -> upper camber -> TE -> lower camber)
        af_t = [0.0, 0.08, 0.22, 0.42, 0.65, 0.85, 1.0, 0.85, 0.65, 0.42, 0.22, 0.08]
        af_s = [0.0, 0.56, 0.90, 1.00, 0.82, 0.44, 0.0, -0.44, -0.82, -1.00, -0.90, -0.56]

        fin_rings = []
        le_pts = []
        te_pts = []
        mid_spar_pts = []

        for si in range(n_span):
            u = si / (n_span - 1)
            # Rounded elliptical tip taper on last station
            s_cur = s_root + (s_tip - s_root) * u
            # Graceful swept parabolic leading edge & scalloped Victorian trailing edge
            y_le = -4.30 - 3.35 * (u ** 1.38)
            y_te = -8.76 - 0.26 * math.sin(u * math.pi * 0.86)
            if si == n_span - 1:
                # Rounded Victorian elliptical wingtip cap
                y_le = -7.85
                y_te = -8.84
            chord = max(0.35, y_le - y_te)
            # Airfoil half-thickness (bulbous leading spar tapering to tip)
            max_thk = 0.135 * (1.0 - 0.55 * u) * (0.28 if si == n_span - 1 else 1.0)

            ring = []
            for ct, cs in zip(af_t, af_s):
                y_pt = y_le - ct * chord
                pt = Vector((0.0, y_pt, env_z)) + rad_v * s_cur + thk_v * (cs * max_thk)
                ring.append(bm.verts.new(pt))
            fin_rings.append(ring)

            le_pts.append(Vector((0.0, y_le, env_z)) + rad_v * s_cur)
            te_pts.append(Vector((0.0, y_te, env_z)) + rad_v * s_cur)
            mid_spar_pts.append(Vector((0.0, y_le - 0.36 * chord, env_z)) + rad_v * s_cur)

        # Skin the aerodynamic airfoil loft with clean linen UVs (ZERO checkerboard!)
        n_af = len(af_t)
        for si in range(n_span - 1):
            r0 = fin_rings[si]
            r1 = fin_rings[si + 1]
            v0_uv = (si / (n_span - 1)) * 0.55
            v1_uv = ((si + 1) / (n_span - 1)) * 0.55
            for j in range(n_af):
                jn = (j + 1) % n_af
                try:
                    f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                    f.material_index = 2
                    f.smooth = True
                    u0_uv = (j / n_af) * 0.50
                    u1_uv = ((j + 1) / n_af) * 0.50
                    for loop, uv in zip(f.loops, [(u0_uv, v0_uv), (u1_uv, v0_uv), (u1_uv, v1_uv), (u0_uv, v1_uv)]):
                        loop[uv_layer].uv = uv
                except ValueError:
                    pass

        # Cap airfoil root & rounded elliptical tip cleanly
        for cap_ring, flip in [(fin_rings[0], True), (fin_rings[-1], False)]:
            try:
                verts_c = list(reversed(cap_ring)) if flip else list(cap_ring)
                f = bm.faces.new(verts_c)
                f.material_index = 2
                f.smooth = True
                for loop in f.loops:
                    loop[uv_layer].uv = (0.25, 0.25)
            except ValueError:
                pass

        # Continuous curved brass perimeter binding tube wrapping LE -> rounded Victorian tip -> TE!
        rim_pts = le_pts + [
            Vector((0.0, -8.35, env_z)) + rad_v * (s_tip + 0.03),
            Vector((0.0, -8.84, env_z)) + rad_v * (s_tip - 0.04),
        ] + list(reversed(te_pts[2:]))
        add_tube_along_curve(bm, rim_pts, [0.058] * len(rim_pts), segs=10, mat_idx=1)

        # Exposed cambered brass structural airfoil ribs on both faces of the fin
        for u_rib in (0.48, 0.74):
            s_r = s_root + (s_tip - s_root) * u_rib
            y_le = -4.30 - 3.35 * (u_rib ** 1.38)
            y_te = -8.76 - 0.26 * math.sin(u_rib * math.pi * 0.86)
            chord = y_le - y_te
            m_thk = 0.145 * (1.0 - 0.55 * u_rib)
            for side_s in (-1.0, 1.0):
                rib_c = []
                for k in range(7):
                    ct = k / 6.0
                    cs = math.sin(ct * math.pi) ** 0.7
                    rib_c.append(Vector((0.0, y_le - ct * chord, env_z)) + rad_v * s_r + thk_v * (side_s * cs * m_thk))
                add_tube_along_curve(bm, rib_c, [0.032] * len(rib_c), segs=8, mat_idx=1)

        # Diagonal brass flying-wire tension bracing struts linking mid-fin spar cleanly to rear brass hoop (y = -5.4)
        p_fin = mid_spar_pts[7]
        for side_s in (-1.0, 1.0):
            # Attach onto the adjacent envelope brass hoop at +/-32 deg off the fin plane
            ang_hoop = ang_rad + side_s * 0.56
            re_h = env_radius(-5.40) * 1.01
            p_hoop = Vector((math.cos(ang_hoop) * re_h, -5.40, env_z + math.sin(ang_hoop) * re_h))
            add_cylinder(bm, p_hoop, p_fin, 0.044, 0.034, segs=10, mat_idx=1)
            add_torus_ring(bm, p_fin, 0.075, 0.022, maj_segs=12, min_segs=6, mat_idx=1)

    for fin_ang in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5):
        add_victorian_airfoil_fin(fin_ang)

    ship_obj = bmesh_to_object("AetherSkyFrigateHull", bm, mats, auto_box_uv_scale=None)

    # Separate Rotatable Child Nodes: Propeller_L & Propeller_R (4-blade swept brass scimitar propulsors!)
    props = []
    for pname, sx in [("Propeller_L", -1.0), ("Propeller_R", 1.0)]:
        pbm = bmesh.new()
        # Turned conical brass propeller hub & spinner nosecone
        hub_prof = [(0.01, -0.32), (0.09, -0.22), (0.17, -0.06), (0.18, 0.14), (0.14, 0.24), (0.01, 0.24)]
        add_lathe(pbm, hub_prof, segs=18, center=(0, 0, 0), mat_idx=1, axis="Y")
        # 4 sculpted twisted cambered brass propeller blades
        for b in range(4):
            ba = 2.0 * math.pi * b / 4.0
            ca, sa = math.cos(ba), math.sin(ba)
            r_dir = Vector((ca, 0.0, sa))
            t_dir = Vector((-sa, 0.0, ca))
            b_secs = []
            for r_st, ch_w, thk, pitch in [
                (0.14, 0.09, 0.032, 0.62),
                (0.36, 0.19, 0.028, 0.50),
                (0.58, 0.22, 0.022, 0.38),
                (0.73, 0.12, 0.014, 0.30),
            ]:
                cp, sp = math.cos(pitch), math.sin(pitch)
                c_vec = t_dir * cp + Vector((0, 1, 0)) * sp
                n_vec = -t_dir * sp + Vector((0, 1, 0)) * cp
                center_p = r_dir * r_st
                b_secs.append([
                    center_p - c_vec * ch_w,
                    center_p + n_vec * thk,
                    center_p + c_vec * ch_w,
                    center_p - n_vec * thk,
                ])
            add_loft_sections(pbm, b_secs, mat_idx=1, uv_scale=1.2)
        ensure_box_uvs(pbm, scale=1.0)
        pobj = bmesh_to_object(pname, pbm, mats, location=(sx * 3.15, -3.95, 2.25), auto_box_uv_scale=None)
        pobj.parent = ship_obj
        props.append(pobj)

    return finalize_and_export_glb([ship_obj] + props, "aether_sky_frigate_v3.glb", ao_samples=12, ao_dark_floor=0.48)


# ==============================================================================
# 7. WEATHERED CURSED GHOST GALLEON (flying_dutchman_v3.glb — ~24m)
# ==============================================================================
def build_flying_dutchman():
    clear_scene()
    # Exact squad-requested material names!
    mat_oak = create_pbr_material("hull_weathered_oak", preset="cursed_oak_verdigris", tex_res=512, normal_strength=1.35)
    mat_verd = create_pbr_material("trim_verdigris_brass", preset="verdigris_copper", tex_res=512, normal_strength=1.2)
    mat_sail = create_pbr_material("sails_tattered", preset="tattered_sail_atlas", tex_res=512, alpha_mask=True, alpha_cutoff=0.42, double_sided=True, normal_strength=1.1)
    mat_glow = create_pbr_material("stern_lantern_glow", base_color=(0.24, 1.0, 0.78, 1.0), roughness=0.14, emission_color=(0.18, 1.0, 0.76), emission_strength=6.2)
    mat_rope = create_pbr_material("rigging_rope", base_color=(0.22, 0.21, 0.17, 1.0), roughness=0.90)
    mat_deck = create_pbr_material("deck_wet_planks", preset="cursed_oak_verdigris", tex_res=512, tint=(0.76, 0.80, 0.78), normal_strength=1.15, coat_weight=0.55, coat_roughness=0.12)

    mats = [mat_oak, mat_verd, mat_sail, mat_glow, mat_rope, mat_deck]
    bm = bmesh.new()

    # 1. Sweeping Tumblehome Baroque Galleon Hull (24m overall: hull y = -10.5..+9.2, bowsprit to +13.5)
    g_st = [
        (-10.5, 1.95, 1.65, 1.35, 3.85, 6.25),  # Soaring carved stern castle
        ( -7.4, 2.75, 2.35, 0.55, 3.05, 5.15),  # Quarterdeck rise
        ( -3.0, 3.35, 2.85, 0.22, 2.65, 4.15),  # Deep midships waist
        (  2.5, 3.25, 2.75, 0.25, 2.72, 4.25),
        (  6.4, 2.18, 1.95, 0.55, 3.05, 4.95),  # Forecastle flare
        (  9.4, 0.24, 0.20, 1.15, 3.45, 5.35),  # Sharp galleon cutwater prow
    ]
    g_rings = []
    for y, wb, wt, zb, zm, zt in g_st:
        g_rings.append([
            Vector((0.0, y, zb)),
            Vector(( wb, y, zm)),
            Vector(( wt, y, zt)),
            Vector(( wt * 0.86, y, zt - 0.18)),
            Vector((-wt * 0.86, y, zt - 0.18)),
            Vector((-wt, y, zt)),
            Vector((-wb, y, zm)),
        ])
    add_loft_sections(bm, g_rings, mat_idx=0, uv_scale=0.22)

    # Wet gleaming timber main deck & quarterdeck
    add_beveled_box(bm, (0.0, -0.5, 3.72), (5.2, 14.5, 0.22), bevel_w=0.05, mat_idx=5)
    add_beveled_box(bm, (0.0, -7.8, 5.45), (3.9, 5.4, 0.22), bevel_w=0.05, mat_idx=5)

    # Ribbed timber wale-strakes, verdigris gunport frames & barnacled keel
    add_beveled_box(bm, (0.0, -0.5, 0.28), (0.54, 18.8, 0.56), bevel_w=0.06, mat_idx=0)
    for sx in (-1.0, 1.0):
        for w_z in (2.35, 3.45):
            wpts = [Vector((sx * 2.1, -10.2, w_z + 1.2)), Vector((sx * 3.38, -2.5, w_z)), Vector((sx * 3.28, 2.8, w_z + 0.1)), Vector((sx * 0.4, 9.2, w_z + 0.8))]
            add_tube_along_curve(bm, wpts, [0.15] * 4, segs=8, mat_idx=1)
        # 5 broadside gunport frames per flank
        for gy in (-5.0, -2.5, 0.0, 2.5, 5.0):
            add_beveled_box(bm, (sx * 3.12, gy, 3.05), (0.22, 0.68, 0.62), bevel_w=0.03, mat_idx=1)

    # 2. Ornate 3-Tier Leaded Emerald-Glowing Stern Castle & Triple Baroque Aft Lanterns!
    add_beveled_box(bm, (0.0, -9.2, 6.25), (3.45, 2.75, 1.85), bevel_w=0.08, mat_idx=0)
    # 2 rows of leaded emerald-teal glowing stern gallery windows framed in verdigris brass
    for wz, wcnt in [(5.15, 5), (6.45, 4)]:
        for k in range(wcnt):
            wx = ((k - 0.5 * (wcnt - 1)) * 0.68)
            add_beveled_box(bm, (wx, -10.56, wz), (0.48, 0.12, 0.72), bevel_w=0.02, mat_idx=3)
            add_beveled_box(bm, (wx, -10.60, wz), (0.56, 0.08, 0.10), bevel_w=0.01, mat_idx=1)
    # Triple ornate wrought-verdigris stern lanterns glowing eerie emerald!
    for lx, lz, sc in [(-1.25, 7.65, 0.88), (0.0, 8.15, 1.15), (1.25, 7.65, 0.88)]:
        add_cylinder(bm, (lx, -10.55, lz - 0.58 * sc), (lx, -10.55, lz - 0.36 * sc), 0.14 * sc, 0.22 * sc, segs=8, mat_idx=1)
        add_cylinder(bm, (lx, -10.55, lz - 0.36 * sc), (lx, -10.55, lz + 0.34 * sc), 0.24 * sc, 0.30 * sc, segs=6, mat_idx=3)
        add_cylinder(bm, (lx, -10.55, lz + 0.34 * sc), (lx, -10.55, lz + 0.78 * sc), 0.34 * sc, 0.04 * sc, segs=6, mat_idx=1)

    # Sculpted curved bowsprit & spectral verdigris prow figurehead!
    add_cylinder(bm, (0.0, 7.8, 4.95), (0.0, 13.6, 6.95), 0.32, 0.11, segs=12, mat_idx=0)
    # Spectral figurehead bust + outstretched curved verdigris wings/trident
    add_cylinder(bm, (0.0, 9.2, 4.35), (0.0, 10.6, 5.25), 0.34, 0.24, segs=10, mat_idx=1)
    for sx in (-1.0, 1.0):
        f_pts = [Vector((0.0, 9.6, 4.95)), Vector((sx * 0.75, 9.1, 5.35)), Vector((sx * 1.15, 8.2, 5.05))]
        add_tube_along_curve(bm, f_pts, [0.14, 0.11, 0.04], segs=7, mat_idx=1)

    # 3. Three Tall Masts (Fore, Main, Mizzen) with Crow's Nests, Yardarms, Ratlines & Billowing Tattered Sails!
    mast_specs = [
        # (y_pos, mast_h, base_r, yards: [(z, half_w, drop_h, belly), ...])
        ( 4.4, 15.8, 0.32, [(8.6, 3.6, 3.4, 1.35), (12.6, 2.7, 2.8, 1.10), (15.0, 1.7, 1.8, 0.78)]),  # Foremast
        (-0.8, 18.8, 0.38, [(9.2, 4.4, 4.2, 1.65), (13.8, 3.3, 3.3, 1.30), (17.2, 2.1, 2.2, 0.92)]),  # Mainmast
        (-6.2, 14.8, 0.28, [(9.6, 2.8, 2.9, 1.12), (13.0, 1.9, 2.1, 0.85)]),                           # Mizzenmast
    ]
    for my, mh, mr, yards in mast_specs:
        add_cylinder(bm, (0.0, my, 3.4), (0.0, my, mh), mr, mr * 0.38, segs=12, mat_idx=0)
        # Crow's nest fighting top platform
        cn_z = yards[0][0] + 1.15
        add_cylinder(bm, (0.0, my, cn_z - 0.16), (0.0, my, cn_z + 0.34), 0.75, 0.96, segs=12, mat_idx=0)
        add_torus_ring(bm, (0.0, my, cn_z + 0.36), 0.96, 0.06, maj_segs=14, min_segs=6, mat_idx=1)
        # Yardarms + wind-billowing subdivided tattered cloth sails!
        for yz, hw, dh, belly in yards:
            add_cylinder(bm, (-hw * 1.08, my + 0.35, yz), (hw * 1.08, my + 0.35, yz), 0.11, 0.11, segs=8, mat_idx=0)
            _build_billowing_sail(
                bm,
                top_l=(-hw, my + 0.38, yz - 0.08),
                top_r=( hw, my + 0.38, yz - 0.08),
                bot_l=(-hw * 0.94, my + 0.42, yz - dh),
                bot_r=( hw * 0.94, my + 0.42, yz - dh),
                belly=belly,
                mat_idx=2,
                nx=9,
                nz=8,
                wave_amp=0.18,
            )
        # Catenary-sagged port & starboard shroud ratlines!
        for sx in (-1.0, 1.0):
            for off_y in (-0.8, 0.0, 0.8):
                add_catenary_cable(bm, (sx * 2.65, my + off_y, 4.15), (sx * 0.35, my + off_y * 0.25, cn_z), sag=0.18, radius=0.032, mat_idx=4)

    # Catenary forestays linking masts & bowsprit + billowing bowsprit jib sail!
    add_catenary_cable(bm, (0.0, -6.2, 14.2), (0.0, -0.8, 17.6), sag=0.35, radius=0.042, mat_idx=4)
    add_catenary_cable(bm, (0.0, -0.8, 17.6), (0.0,  4.4, 15.2), sag=0.35, radius=0.042, mat_idx=4)
    add_catenary_cable(bm, (0.0,  4.4, 15.2), (0.0, 13.2,  6.8), sag=0.45, radius=0.045, mat_idx=4)
    # Bow triangular staysail / jib
    _build_billowing_sail(
        bm,
        top_l=(-0.05, 4.6, 13.6),
        top_r=( 0.05, 4.6, 13.6),
        bot_l=(-0.35, 12.6, 6.8),
        bot_r=( 0.35, 7.6, 6.2),
        belly=0.85,
        mat_idx=2,
        nx=6,
        nz=6,
        wave_amp=0.14,
    )

    ensure_box_uvs(bm, scale=0.18)
    obj = bmesh_to_object("FlyingDutchmanGalleon", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "flying_dutchman_v3.glb", ao_samples=10, ao_dark_floor=0.46)


# ==============================================================================
# 8. HAUTE-HORLOGERIE HARMONIC STAR-INTERCEPTOR (harmonic_interceptor_v3.glb)
#    Faberge / Swiss Watchmaking Aerospace Craft (~22-26K tris, centered at
#    (0, 0, 0), nose -Z [Blender +Y], wingspan ~4.6m, length ~3.8m, height ~1.2m).
#    Twin aft turbine bells aligned dead-center at X=±0.56, Y=-0.05, Z_gltf=+1.52.
# ==============================================================================
def build_harmonic_interceptor():
    clear_scene()
    # Exact 5 squad-requested material names!
    mat_hull = create_pbr_material(
        "hull_obsidian_titanium",
        preset="gunmetal_titanium",
        tex_res=1024,
        tint=(0.34, 0.37, 0.44),
        normal_strength=0.75,
        coat_weight=0.75,
        coat_roughness=0.08,
    )
    mat_brass = create_pbr_material(
        "trim_brushed_brass",
        preset="engraved_astrolabe_bronze",
        tex_res=1024,
        tint=(1.06, 0.98, 0.86),
        normal_strength=0.58,
        coat_weight=0.35,
        coat_roughness=0.12,
    )
    mat_canopy = create_pbr_material(
        "canopy_smoked_sapphire",
        base_color=(0.035, 0.10, 0.28, 1.0),
        roughness=0.035,
        metallic=0.22,
        coat_weight=1.0,
        coat_roughness=0.015,
    )
    mat_plasma = create_pbr_material(
        "thruster_plasma_core",
        base_color=(0.45, 0.96, 1.0, 1.0),
        roughness=0.08,
        metallic=0.05,
        emission_color=(0.36, 0.94, 1.0),
        emission_strength=7.8,
    )
    mat_gem = create_pbr_material(
        "accent_sapphire_gem",
        base_color=(0.04, 0.24, 0.88, 1.0),
        roughness=0.04,
        metallic=0.14,
        coat_weight=1.0,
        coat_roughness=0.015,
        emission_color=(0.08, 0.38, 1.0),
        emission_strength=0.65,
    )

    mats = [mat_hull, mat_brass, mat_canopy, mat_plasma, mat_gem]
    bm = bmesh.new()

    def _smooth_interp_table(table, y_val):
        if y_val <= table[0][0]:
            return table[0][1:]
        if y_val >= table[-1][0]:
            return table[-1][1:]
        for k in range(len(table) - 1):
            y0, y1 = table[k][0], table[k + 1][0]
            if y0 <= y_val <= y1:
                u = (y_val - y0) / max(1e-6, y1 - y0)
                s = 0.5 - 0.5 * math.cos(u * math.pi)
                return tuple(table[k][m] * (1.0 - s) + table[k + 1][m] * s for m in range(1, len(table[k])))
        return table[-1][1:]

    # ------------------------------------------------------------------
    # 1. Sculpted 34-Station Blended-Body Aerodynamic Fuselage
    #    Blender +Y = Nose (+2.18), Blender -Y = Aft (-1.52) -> length 3.70m (+0.12 pitot = 3.82m)
    #    Blender Z = glTF Y (centered cleanly around Z = 0!)
    # ------------------------------------------------------------------
    # (y, half_width, z_top, z_bot, chine_z, dorsal_ridge)
    # Tapers cleanly aft into a central horological tailbone stinger (hw=0.26) between the twin engine nacelles
    # so the twin aft turbine nozzles at X=±0.56 are 100% open & unobstructed!
    fuse_ctrl = [
        (-1.42, 0.26, 0.14, -0.11, -0.02, 0.04),   # Sleek central tailbone stinger between twin nacelles
        (-1.05, 0.52, 0.28, -0.21, -0.04, 0.11),   # Aft nacelle saddle transition
        (-0.35, 0.76, 0.32, -0.24, -0.05, 0.10),   # Area-rule midships waist
        ( 0.35, 0.72, 0.31, -0.21, -0.03, 0.06),   # Cockpit sill shoulder
        ( 0.95, 0.54, 0.22, -0.16, -0.02, 0.04),   # Forward nose cowl
        ( 1.52, 0.31, 0.12, -0.09, -0.01, 0.02),   # Tapered needle chine
        ( 1.98, 0.11, 0.045, -0.035, 0.00, 0.01),  # Fine aerodynamic radome
        ( 2.16, 0.015, 0.008, -0.008, 0.00, 0.00), # Tip cap
    ]
    n_f_st = 34
    n_f_ring = 28
    fuse_rings = []
    for i in range(n_f_st):
        u = i / (n_f_st - 1)
        y = -1.42 + u * (2.16 - (-1.42))
        hw, zt, zb, zc, dr = _smooth_interp_table(fuse_ctrl, y)
        ring = []
        for j in range(n_f_ring):
            ang = 2.0 * math.pi * j / n_f_ring  # 0 = +X chine, pi/2 = top spine, pi = -X chine, 3pi/2 = belly
            ca, sa = math.cos(ang), math.sin(ang)
            # Superellipse aerodynamic lifting-body section with crisp stealth chine crease!
            sx_c = math.copysign(abs(ca) ** 0.82, ca) * hw
            if sa >= 0.0:
                # Upper fuselage dome + subtle sculpted twin-shoulder dorsal arch
                sz_c = zc + (zt - zc) * (sa ** 0.78) + dr * (sa ** 3.2) * (0.45 + 0.55 * (1.0 - abs(ca)))
            else:
                # Sleek flat-curved aerodynamic belly
                sz_c = zc + (zb - zc) * (abs(sa) ** 0.86)
            ring.append(Vector((sx_c, y, sz_c)))
        fuse_rings.append(ring)
    add_loft_sections(bm, fuse_rings, mat_idx=0, uv_scale=0.55)

    # Turned Horological Brushed-Brass Nose Spire / Pitot Finial (reaches Y=+2.28 -> total length 3.80m!)
    nose_prof = [
        (0.008, 2.28), (0.024, 2.16), (0.058, 1.98), (0.095, 1.88),
        (0.088, 1.84), (0.112, 1.78), (0.008, 1.78),
    ]
    add_lathe(bm, nose_prof, segs=24, center=(0.0, 0.0, 0.004), mat_idx=1, axis="Y")

    # Twin Swept Brushed-Brass Dorsal Filigree Rails hugging the fuselage spine!
    for sx in (-1.0, 1.0):
        spine_pts = []
        spine_r = []
        for k in range(18):
            u = k / 17.0
            y = -1.40 + u * (1.92 - (-1.40))
            hw, zt, zb, zc, dr = _smooth_interp_table(fuse_ctrl, y)
            # Sweeps smoothly around the cockpit sill then converges gracefully toward nose & tail!
            cockpit_bulge = 0.24 * math.exp(-((y - 0.32) / 0.62) ** 2)
            x_r = sx * min(hw * 0.72, 0.14 + cockpit_bulge)
            z_r = zt + dr * 0.30 - 0.02 * (x_r / max(0.1, hw)) ** 2
            spine_pts.append(Vector((x_r, y, z_r)))
            spine_r.append(0.024 * (0.65 + 0.35 * math.sin(u * math.pi)))
        add_tube_along_curve(bm, spine_pts, spine_r, segs=10, mat_idx=1)

        # Swept Brass Side Chine Trim molding along leading nose-to-intake flank
        chine_pts = []
        for k in range(14):
            u = k / 13.0
            y = 0.25 + u * (1.94 - 0.25)
            hw, zt, zb, zc, dr = _smooth_interp_table(fuse_ctrl, y)
            chine_pts.append(Vector((sx * (hw + 0.012), y, zc)))
        add_tube_along_curve(bm, chine_pts, [0.020 * (1.0 - 0.45 * (k / 13.0)) for k in range(14)], segs=8, mat_idx=1)

        # Sculpted Swept Stealth Side Intake Cowls (diamond caret aerodynamic lips — ZERO square vertical blocks!)
        intake_secs = [
            [
                Vector((sx * 0.44, 0.68,  0.11)), Vector((sx * 0.74, 0.56,  0.04)),
                Vector((sx * 0.72, 0.54, -0.08)), Vector((sx * 0.44, 0.64, -0.13)),
            ],
            [
                Vector((sx * 0.50, 0.14,  0.17)), Vector((sx * 0.88, 0.10,  0.06)),
                Vector((sx * 0.88, 0.10, -0.10)), Vector((sx * 0.50, 0.14, -0.16)),
            ],
            [
                Vector((sx * 0.48, -0.58,  0.19)), Vector((sx * 0.88, -0.58,  0.05)),
                Vector((sx * 0.88, -0.58, -0.11)), Vector((sx * 0.48, -0.58, -0.18)),
            ],
            [
                Vector((sx * 0.42, -1.08,  0.14)), Vector((sx * 0.74, -1.08,  0.03)),
                Vector((sx * 0.74, -1.08, -0.10)), Vector((sx * 0.42, -1.08, -0.14)),
            ],
        ]
        add_loft_sections(bm, intake_secs, mat_idx=0, uv_scale=0.6)
        # Slept caret brushed-brass intake lip molding + recessed cyan harmonic stator intake slit
        caret_pts = [
            Vector((sx * 0.45, 0.69,  0.11)),
            Vector((sx * 0.75, 0.57,  0.04)),
            Vector((sx * 0.73, 0.55, -0.08)),
            Vector((sx * 0.45, 0.65, -0.13)),
        ]
        add_tube_along_curve(bm, caret_pts, [0.022, 0.024, 0.024, 0.020], segs=8, mat_idx=1)
        add_tube_along_curve(bm, [Vector((sx * 0.51, 0.64, 0.04)), Vector((sx * 0.69, 0.58, -0.01))], [0.018, 0.018], segs=8, mat_idx=3)

    # ------------------------------------------------------------------
    # 2. Deep Smoked-Sapphire Flush Teardrop Cockpit Canopy + Brass Bow Frame
    # ------------------------------------------------------------------
    n_cu, n_cv = 24, 18
    can_rings = []
    for iu in range(n_cu):
        u = iu / (n_cu - 1)  # 0 = aft (-0.36), 1 = forward (+1.18)
        y = -0.36 + u * (1.18 - (-0.36))
        # Teardrop aerodynamic canopy envelope peaking smoothly at u=0.58
        env = math.sin(u * math.pi) ** 0.72
        cw = 0.34 * env * (0.85 + 0.22 * math.sin(u * math.pi * 0.85))
        ch = 0.27 * (math.sin(u * math.pi) ** 0.68) * (0.82 + 0.28 * math.sin(u * math.pi * 0.90))
        z_base = 0.265 - 0.095 * (u ** 1.3)
        ring = []
        for iv in range(n_cv):
            ang = math.pi * iv / (n_cv - 1)  # 0 (+X) -> pi/2 (top) -> pi (-X)
            px = math.cos(ang) * max(0.008, cw)
            pz = z_base + math.sin(ang) * max(0.008, ch)
            ring.append(Vector((px, y, pz)))
        # Close smoothly under sill
        ring.append(Vector((-max(0.008, cw) * 0.85, y, z_base - 0.05)))
        ring.append(Vector(( max(0.008, cw) * 0.85, y, z_base - 0.05)))
        can_rings.append(ring)
    add_loft_sections(bm, can_rings, mat_idx=2, uv_scale=1.0)

    # Curved Brushed-Brass Canopy Sill Frame + Twin Swept Bow Arches + Glowing HUD Glint!
    for u_arch in (0.34, 0.68):
        y_a = -0.36 + u_arch * (1.18 - (-0.36))
        env = math.sin(u_arch * math.pi) ** 0.72
        cw = 0.348 * env * (0.85 + 0.22 * math.sin(u_arch * math.pi * 0.85))
        ch = 0.278 * (math.sin(u_arch * math.pi) ** 0.68) * (0.82 + 0.28 * math.sin(u_arch * math.pi * 0.90))
        z_base = 0.265 - 0.095 * (u_arch ** 1.3)
        a_pts = [
            Vector((math.cos(math.pi * k / 12.0) * cw, y_a - 0.05 * math.sin(math.pi * k / 12.0), z_base + math.sin(math.pi * k / 12.0) * ch))
            for k in range(13)
        ]
        add_tube_along_curve(bm, a_pts, [0.017] * len(a_pts), segs=8, mat_idx=1)

    # Subtle glowing inner cockpit instrument holographic strip right inside forward glass coaming
    hud_pts = [Vector((-0.14, 0.72, 0.28)), Vector((0.0, 0.78, 0.31)), Vector((0.14, 0.72, 0.28))]
    add_tube_along_curve(bm, hud_pts, [0.014, 0.016, 0.014], segs=8, mat_idx=3)

    # Haute-Horlogerie Faceted Sapphire Dorsal Jewel Medallion seated in a turned brass watch-bezel!
    add_torus_ring(bm, (0.0, -0.78, 0.39), 0.165, 0.032, maj_segs=32, min_segs=10, mat_idx=1)
    # 12-faceted brilliant-cut dorsal sapphire jewel
    gem_prof = [(0.005, 0.36), (0.145, 0.39), (0.135, 0.425), (0.088, 0.455), (0.005, 0.458)]
    add_lathe(bm, gem_prof, segs=12, center=(0.0, -0.78, 0.0), mat_idx=4, axis="Z")
    # 4 delicate curved brass jeweler claws gripping the dorsal sapphire
    for ca in (0.785, 2.356, 3.927, 5.498):
        p_c = [
            Vector((math.cos(ca) * 0.175, -0.78 + math.sin(ca) * 0.175, 0.38)),
            Vector((math.cos(ca) * 0.155, -0.78 + math.sin(ca) * 0.155, 0.43)),
            Vector((math.cos(ca) * 0.115, -0.78 + math.sin(ca) * 0.115, 0.448)),
        ]
        add_tube_along_curve(bm, p_c, [0.016, 0.014, 0.010], segs=6, mat_idx=1)

    # ------------------------------------------------------------------
    # 3. Tapered Gull-Swept Sculpted NACA-0012 Airfoil Wings (Wingspan ~4.60m!)
    #    + Brushed-Brass Leading Edges, Inset Ribs, Harmonic Sapphire Strips & Wingtip Fairings
    # ------------------------------------------------------------------
    # Airfoil profile around perimeter (LE -> upper -> TE -> lower)
    af_c = [0.0, 0.05, 0.15, 0.30, 0.50, 0.72, 0.90, 1.0, 0.90, 0.72, 0.50, 0.30, 0.15, 0.05]
    af_y = [0.0, 0.56, 0.88, 1.00, 0.88, 0.58, 0.24, 0.0, -0.22, -0.50, -0.76, -0.88, -0.78, -0.48]

    for sx in (-1.0, 1.0):
        n_w_st = 14
        w_rings = []
        le_curve = []
        te_curve = []
        strip_curve = []
        for si in range(n_w_st):
            u = si / (n_w_st - 1)  # 0 = fuselage root (X=0.52), 1 = wingtip (X=2.24)
            x_w = sx * (0.50 + u * (2.24 - 0.50))
            # Swept aerodynamic planform: crisp curved sweepback
            y_le = 0.62 - 1.38 * (u ** 1.12)
            y_te = -1.04 - 0.24 * (u ** 1.25)
            chord = max(0.38, y_le - y_te)
            # Elegant gull-wing dihedral contour: subtle upward arch mid-wing -> sleek sculpted tip
            z_w = -0.02 + 0.14 * math.sin(u * math.pi * 0.82) - 0.06 * (u ** 2.0)
            max_thk = 0.115 * (1.0 - 0.64 * (u ** 0.85))
            ring = []
            for ct, cy in zip(af_c, af_y):
                py = y_le - ct * chord
                # Gentle aerodynamic reflex twist
                pz = z_w + cy * max_thk
                ring.append(Vector((x_w, py, pz)))
            w_rings.append(ring)
            le_curve.append(Vector((x_w, y_le + 0.015, z_w)))
            te_curve.append(Vector((x_w, y_te, z_w)))
            strip_curve.append(Vector((x_w, y_le - 0.38 * chord, z_w + max_thk * 0.95)))
        add_loft_sections(bm, w_rings, mat_idx=0, uv_scale=0.55)

        # Continuous sculpted brushed-brass leading-edge spar cuff
        add_tube_along_curve(bm, le_curve, [0.036 * (1.0 - 0.45 * (k / (n_w_st - 1))) for k in range(n_w_st)], segs=10, mat_idx=1)
        # Delicate recessed glowing harmonic cyan energy vein running spanwise along upper wing!
        add_tube_along_curve(bm, strip_curve[1:-1], [0.016] * (n_w_st - 2), segs=8, mat_idx=3)

        # 2 Inset chordwise brushed-brass horological structural ribs across each wing
        for u_rib in (0.36, 0.72):
            xr = sx * (0.50 + u_rib * (2.24 - 0.50))
            yle = 0.62 - 1.38 * (u_rib ** 1.12)
            yte = -1.04 - 0.24 * (u_rib ** 1.25)
            ch = max(0.38, yle - yte)
            zr = -0.02 + 0.14 * math.sin(u_rib * math.pi * 0.82) - 0.06 * (u_rib ** 2.0)
            mt = 0.122 * (1.0 - 0.64 * (u_rib ** 0.85))
            r_pts = [Vector((xr, yle - (k / 7.0) * ch, zr + (math.sin((k / 7.0) * math.pi) ** 0.75) * mt)) for k in range(8)]
            add_tube_along_curve(bm, r_pts, [0.018] * len(r_pts), segs=8, mat_idx=1)

        # Streamlined Wingtip Horological Torpedo Fairing (X = ±2.26 -> total wingspan ~4.64m!)
        # + Turned Brass Tip Cone + Faceted Sapphire Nav Jewel + Swept Upturned Sharklet Winglet!
        tip_y0 = -1.32
        tip_y1 = -0.34
        tip_z = -0.015
        tip_prof = [
            (0.008, tip_y0), (0.045, tip_y0 + 0.12), (0.072, tip_y0 + 0.45),
            (0.074, tip_y0 + 0.72), (0.048, tip_y1 - 0.06), (0.008, tip_y1 + 0.12),
        ]
        add_lathe(bm, tip_prof, segs=18, center=(sx * 2.25, 0.0, tip_z), mat_idx=1, axis="Y")
        # Faceted sapphire wingtip resonance gem collar
        add_lathe(
            bm,
            [(0.01, -0.58), (0.088, -0.52), (0.088, -0.44), (0.01, -0.38)],
            segs=10,
            center=(sx * 2.25, 0.0, tip_z),
            mat_idx=4,
            axis="Y",
        )
        # Sleek upturned aerodynamic sharklet wingtip fin (NACA airfoil — ZERO flat square board!)
        sh_rings = []
        sh_le = []
        for si in range(7):
            u = si / 6.0
            xs = sx * (2.25 + 0.10 * u)
            zs = tip_z + 0.03 + 0.46 * u
            yle = -0.62 - 0.56 * (u ** 1.15)
            yte = -1.26 - 0.18 * u
            ch = max(0.18, yle - yte)
            mt = 0.036 * (1.0 - 0.58 * u)
            ring = []
            for ct, cy in zip(af_c[::2], af_y[::2]):
                ring.append(Vector((xs + sx * cy * mt, yle - ct * ch, zs)))
            sh_rings.append(ring)
            sh_le.append(Vector((xs, yle + 0.01, zs)))
        add_loft_sections(bm, sh_rings, mat_idx=0, uv_scale=0.8)
        add_tube_along_curve(bm, sh_le, [0.022 * (1.0 - 0.45 * (k / 6.0)) for k in range(7)], segs=8, mat_idx=1)

    # ------------------------------------------------------------------
    # 4. Twin Canted Swept Aerodynamic Vertical Tail Stabilizers + Ventral Strakes
    # ------------------------------------------------------------------
    for sx in (-1.0, 1.0):
        tail_rings = []
        tail_le = []
        for si in range(9):
            u = si / 8.0
            # Rises cleanly from engine shoulder (X=±0.72, Z=+0.16) canted outward at ~28 deg to (X=±1.14, Z=+0.82)
            xt = sx * (0.72 + 0.42 * u)
            zt = 0.16 + 0.66 * u
            yle = -0.32 - 0.92 * (u ** 1.12)
            yte = -1.42 - 0.22 * u
            ch = max(0.28, yle - yte)
            mt = 0.056 * (1.0 - 0.62 * u)
            # Thickness perpendicular to canted fin plane
            nx = -sx * 0.86
            nz = 0.50
            ring = []
            for ct, cy in zip(af_c[::2], af_y[::2]):
                ring.append(Vector((xt + nx * cy * mt, yle - ct * ch, zt + nz * cy * mt)))
            tail_rings.append(ring)
            tail_le.append(Vector((xt, yle + 0.012, zt)))
        add_loft_sections(bm, tail_rings, mat_idx=0, uv_scale=0.65)
        add_tube_along_curve(bm, tail_le, [0.026 * (1.0 - 0.45 * (k / 8.0)) for k in range(9)], segs=8, mat_idx=1)

        # Compact sleek ventral stabilizer strakes under engine nacelles
        v_rings = []
        for si in range(5):
            u = si / 4.0
            xv = sx * (0.64 + 0.14 * u)
            zv = -0.18 - 0.20 * u
            yle = -0.58 - 0.48 * u
            yte = -1.36 - 0.10 * u
            ch = max(0.18, yle - yte)
            mt = 0.028 * (1.0 - 0.5 * u)
            v_rings.append([
                Vector((xv, yle, zv)),
                Vector((xv + mt, yle - 0.35 * ch, zv)),
                Vector((xv, yte, zv)),
                Vector((xv - mt, yle - 0.35 * ch, zv)),
            ])
        add_loft_sections(bm, v_rings, mat_idx=1, uv_scale=1.0)

    # ------------------------------------------------------------------
    # 5. Twin Multi-Stage Haute-Horlogerie Turbine Thruster Bells
    #    EXACT coordinates matching harmonic-lock/world.js: X=±0.56, Z_bl=-0.05, aft exit Y_bl=-1.52!
    #    100% OPEN aft turbine cavity (ZERO fuselage wall clipping!):
    #    48-seg contoured outer shroud + hollow inner bore + 16 brass nozzle petals +
    #    watch-bezel lips + 12 pitched brass stator fan blades + turned brass shock cone +
    #    blazing multi-ring cyan harmonic plasma core visible deep inside!
    # ------------------------------------------------------------------
    for sx in (-1.0, 1.0):
        nx = sx * 0.56
        nz = -0.05
        # Single watertight double-walled 48-seg hollow engine nacelle shroud (outer shell -> aft lip -> recessed inner bore!)
        nac_hollow_prof = [
            (0.01, -0.22),
            (0.26, -0.22),
            (0.35, -0.52),
            (0.37, -0.92),
            (0.35, -1.30),
            (0.31, -1.49),
            (0.26, -1.52),   # Aft nozzle rim lip
            (0.23, -1.49),   # Inner divergent wall
            (0.21, -1.30),   # Recessed turbine throat bore
            (0.20, -1.10),   # Combustion chamber rear wall
            (0.01, -1.10),   # Closed rear plasma bulkhead deep inside (0.42m recessed!)
        ]
        add_lathe(bm, nac_hollow_prof, segs=48, center=(nx, 0.0, nz), mat_idx=0, axis="Y")

        # Concentric double brushed-gold watch-bezel thruster rings at aft exit (Y = -1.52)
        add_torus_ring(bm, (nx, -1.50, nz), 0.285, 0.040, maj_segs=48, min_segs=12, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=1)
        add_torus_ring(bm, (nx, -1.42, nz), 0.338, 0.026, maj_segs=48, min_segs=10, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=1)
        add_torus_ring(bm, (nx, -1.34, nz), 0.218, 0.018, maj_segs=36, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=1)

        # 16 beveled overlapping brushed-brass variable-exhaust nozzle turkey-feather petals!
        for p in range(16):
            pa = 2.0 * math.pi * p / 16.0
            ca, sa = math.cos(pa), math.sin(pa)
            add_beveled_box(
                bm,
                (nx + ca * 0.315, -1.36, nz + sa * 0.315),
                (0.032, 0.24, 0.082),
                bevel_w=0.006,
                mat_idx=1,
                rot_euler=(0.0, -pa, 0.0),
            )

        # 12 radial pitched brushed-brass turbine stator fan blades CLEARLY VISIBLE inside the open nozzle throat!
        for b in range(12):
            ba = 2.0 * math.pi * b / 12.0
            ca, sa = math.cos(ba), math.sin(ba)
            add_beveled_box(
                bm,
                (nx + ca * 0.145, -1.33, nz + sa * 0.145),
                (0.135, 0.056, 0.022),
                bevel_w=0.004,
                mat_idx=1,
                rot_euler=(0.45, -ba, 0.0),
            )

        # Turned central brass exhaust shock-cone bullet protruding cleanly out to Y = -1.48!
        cone_prof = [(0.006, -1.48), (0.044, -1.39), (0.082, -1.28), (0.078, -1.16), (0.006, -1.16)]
        add_lathe(bm, cone_prof, segs=24, center=(nx, 0.0, nz), mat_idx=1, axis="Y")

        # Blazing multi-ring harmonic cyan plasma reactor core disc + concentric afterburner rings behind the stator blades!
        add_cylinder(bm, (nx, -1.14, nz), (nx, -1.24, nz), 0.195, 0.188, segs=32, mat_idx=3)
        add_torus_ring(bm, (nx, -1.37, nz), 0.178, 0.020, maj_segs=36, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=3)
        add_torus_ring(bm, (nx, -1.46, nz), 0.232, 0.015, maj_segs=36, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=3)

    ensure_box_uvs(bm, scale=0.45)
    obj = bmesh_to_object("HarmonicInterceptorCraft", bm, mats, auto_box_uv_scale=None)
    # Keep exact aerodynamic center at (0, 0, 0) (nose -Z, thrusters at X=±0.56, Y=-0.05, Z=+1.52!)
    return finalize_and_export_glb(
        [obj],
        "harmonic_interceptor_v3.glb",
        center_xy=False,
        flush_z=False,
        ao_samples=14,
        ao_dark_floor=0.45,
    )


# ==============================================================================
# MAIN RUNNER
# ==============================================================================
BUILDERS = [
    ("crawler",     "caldera_crawler_v3.glb",       build_caldera_crawler,       (1.00, 0.45, 0.16)),
    ("delta",       "hypersonic_delta_v3.glb",      build_hypersonic_delta,      (0.42, 0.78, 1.00)),
    ("snowmobile",  "alpine_snowmobile_v3.glb",     build_alpine_snowmobile,     (0.65, 0.86, 1.00)),
    ("hydrofoil",   "beaufort_hydrofoil_v3.glb",    build_beaufort_hydrofoil,    (0.28, 0.92, 0.88)),
    ("hadal",       "hadal_bathyscaphe_v3.glb",     build_hadal_bathyscaphe,     (0.24, 0.86, 0.96)),
    ("aether",      "aether_sky_frigate_v3.glb",    build_aether_sky_frigate,    (1.00, 0.72, 0.38)),
    ("dutchman",    "flying_dutchman_v3.glb",       build_flying_dutchman,       (0.26, 1.00, 0.78)),
    ("interceptor", "harmonic_interceptor_v3.glb",  build_harmonic_interceptor,  (0.32, 0.82, 1.00)),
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
            tile_png = os.path.join(PREVIEW_DIR, f"tile_veh_{key}.png")
            render_glb_thumbnail(
                os.path.join(CRAFT_MODELS_DIR, fname),
                tile_png,
                res_x=560,
                res_y=420,
                samples=opts["samples"],
                azim_deg=36.0 if key != "delta" else 44.0,
                elev_deg=22.0 if key != "delta" else 28.0,
                accent_rgb=rim_rgb,
            )
            tiles.append(tile_png)

    if manifest_updates:
        update_manifest(manifest_updates)

    if tiles and not opts["no_render"]:
        sheet_out = os.path.join(PREVIEW_DIR, "craft_v3_sheet_vehicles.png")
        stitch_contact_sheet(tiles, cols=4, out_png=sheet_out)


if __name__ == "__main__":
    main()
