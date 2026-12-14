#!/usr/bin/env python3
"""
Craft-v3 Caldera 1200 Round 4 Hero Asset Builder (Blender 4.5 LTS)
Builds `assets/craft-v3/caldera_crawler_v4.glb`:
  - Exact coordinate system: forward -Z (Blender +Y), base Y=0, exact `Wheel_0..5`
    nodes & axle positions `[±1.24, 0.64, -1.72 / 0.0 / +1.72]` matching caldera-1200/crawler.js 1:1!
  - Integrated sloped chamfered trapezoidal armored wheel-arch fenders + inner mud-wells
    welded solidly into the side rock-sliders (ZERO floating black hockey-puck box slabs!).
  - True recessed smoked panoramic ballistic cab windshield + side cab windows framed by
    beveled gunmetal A/B-pillars, twin heavy wipers, roof exo-cage, and recessed dark interior
    with subtle dim amber dash HUD strip (ZERO opaque brown chocolate-bar blocks!).
  - Full exposed 6x6 mechanical suspension inside every wheel well: forged double-wishbone
    A-arms, CV drive axles w/ bellows boots, portal hub knuckles, and twin angled helical
    coil-over shock absorbers w/ bypass reservoirs clearly visible behind the 24K lug tires!
  - Machined dark forged gunmetal 8-spoke beadlock wheels & flat bolted planetary hubs
    (ZERO toy-red hubcaps!).
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from craft_v3_common import (
    CRAFT_MODELS_DIR,
    PREVIEW_DIR,
    add_beveled_box,
    add_cylinder,
    add_lathe,
    add_torus_ring,
    add_tube_along_curve,
    bmesh_to_object,
    clear_scene,
    create_pbr_material,
    ensure_box_uvs,
    finalize_and_export_glb,
    render_glb_thumbnail,
    update_manifest,
)
from build_craft_v3_vehicles import add_catenary_cable, add_loft_sections, parse_args


def build_caldera_crawler_v4():
    clear_scene()
    # Exact 7 crawler.js material names + recessed dim amber cockpit dash material!
    mat_armor = create_pbr_material(
        "crawler_armor_ochre",
        preset="volcanic_armor_ochre",
        tex_res=512,
        tint=(0.74, 0.62, 0.54),  # Heat-charred expedition ochre-bronze (ZERO glossy candy red!)
        normal_strength=1.25,
        coat_weight=0.06,
    )
    mat_gunmetal = create_pbr_material(
        "crawler_gunmetal",
        preset="gunmetal_titanium",
        tex_res=512,
        normal_strength=1.15,
    )
    mat_tire = create_pbr_material(
        "crawler_rubber_tread",
        base_color=(0.065, 0.068, 0.074, 1.0),
        roughness=0.88,
        metallic=0.02,
    )
    mat_glass = create_pbr_material(
        "crawler_ballistic_glass",
        base_color=(0.012, 0.024, 0.038, 1.0),
        roughness=0.035,
        metallic=0.22,
        coat_weight=1.0,
        coat_roughness=0.018,
    )
    mat_vent = create_pbr_material(
        "crawler_thermal_glow",
        base_color=(1.0, 0.24, 0.02, 1.0),
        roughness=0.35,
        emission_color=(1.0, 0.28, 0.03),
        emission_strength=2.1,
    )
    mat_led = create_pbr_material(
        "crawler_led_headlamp",
        base_color=(1.0, 0.94, 0.80, 1.0),
        roughness=0.12,
        emission_color=(1.0, 0.92, 0.74),
        emission_strength=6.2,
    )
    mat_shock = create_pbr_material(
        "crawler_shock_red",
        base_color=(0.72, 0.14, 0.05, 1.0),
        roughness=0.28,
        metallic=0.68,
    )
    mat_dash = create_pbr_material(
        "crawler_dash_amber",
        base_color=(1.0, 0.62, 0.14, 1.0),
        roughness=0.20,
        emission_color=(1.0, 0.56, 0.10),
        emission_strength=2.6,
    )

    mats = [mat_armor, mat_gunmetal, mat_tire, mat_glass, mat_vent, mat_led, mat_shock, mat_dash]
    bm = bmesh.new()

    axle_ys = [1.72, 0.0, -1.72]
    wheel_x = 1.24
    wheel_r = 0.64

    # ------------------------------------------------------------------
    # 1. Armored V-Hull Chassis Tub, Skid Plate & Differential Housings
    #    (Narrowed cleanly to X=±0.76 between wheels so deep suspension wells are 100% visible!)
    # ------------------------------------------------------------------
    v_secs = [
        [Vector((-0.64, -2.54, 0.82)), Vector((0.64, -2.54, 0.82)), Vector((0.78, -2.54, 1.08)), Vector((-0.78, -2.54, 1.08))],
        [Vector((-0.66,  0.00, 0.66)), Vector((0.66,  0.00, 0.66)), Vector((0.82,  0.00, 1.06)), Vector((-0.82,  0.00, 1.06))],
        [Vector((-0.64,  2.52, 0.78)), Vector((0.64,  2.52, 0.78)), Vector((0.78,  2.52, 1.08)), Vector((-0.78,  2.52, 1.08))],
    ]
    add_loft_sections(bm, v_secs, mat_idx=1, uv_scale=0.5)

    # Central differential pumpkins & heavy longitudinal frame rails
    for ay in axle_ys:
        add_beveled_box(bm, (0.0, ay, 0.68), (0.56, 0.44, 0.34), bevel_w=0.05, mat_idx=1)

    # ------------------------------------------------------------------
    # 2. Sculpted Multi-Section Expedition Armored Body (Lower Hull + Sloped Hood
    #    + Rear Armored Cargo Bay + TRUE RECESSED PANORAMIC CAB GREENHOUSE!)
    # ------------------------------------------------------------------
    # A. Lower armored beltline body (Z = 0.98..1.46, full length Y = -2.56..+2.64)
    lower_secs = [
        (-2.56, 0.82, 0.88, 0.98, 1.44),
        (-2.10, 0.94, 0.98, 0.94, 1.46),
        (-0.85, 0.96, 1.00, 0.92, 1.46),
        ( 1.25, 0.96, 1.00, 0.92, 1.46),
        ( 2.15, 0.92, 0.90, 0.96, 1.40),
        ( 2.64, 0.78, 0.72, 1.00, 1.22),
    ]
    low_rings = []
    for y, wb, wt, zb, zt in lower_secs:
        low_rings.append([
            Vector((-wb * 0.86, y, zb)), Vector(( wb * 0.86, y, zb)),
            Vector(( wb,        y, zb + 0.14)), Vector(( wt,        y, zt)),
            Vector((-wt,        y, zt)), Vector((-wb,        y, zb + 0.14)),
        ])
    add_loft_sections(bm, low_rings, mat_idx=0, uv_scale=0.45)

    # Sculpted armored hood power-dome + twin recessed hood louvers over engine bay (Y = 1.56..2.52)
    hood_secs = [
        [Vector((-0.62, 1.56, 1.45)), Vector((0.62, 1.56, 1.45)), Vector((0.48, 1.56, 1.53)), Vector((-0.48, 1.56, 1.53))],
        [Vector((-0.56, 2.18, 1.38)), Vector((0.56, 2.18, 1.38)), Vector((0.42, 2.18, 1.44)), Vector((-0.42, 2.18, 1.44))],
        [Vector((-0.44, 2.54, 1.24)), Vector((0.44, 2.54, 1.24)), Vector((0.32, 2.54, 1.28)), Vector((-0.32, 2.54, 1.28))],
    ]
    add_loft_sections(bm, hood_secs, mat_idx=0, uv_scale=0.6)
    for sx in (-0.28, 0.28):
        for ly in (1.76, 1.92, 2.08):
            add_beveled_box(bm, (sx, ly, 1.47 - (ly - 1.76) * 0.14), (0.30, 0.08, 0.03), bevel_w=0.006, mat_idx=1, rot_euler=(-0.18, 0, 0))

    # B. Rear Armored Equipment Bay / Aft Cabin (Y = -2.52..-0.18, Z = 1.44..2.08)
    aft_secs = [
        (-2.52, 0.88, 0.76, 1.44, 1.94),
        (-1.85, 0.99, 0.86, 1.44, 2.06),
        (-0.18, 1.00, 0.87, 1.44, 2.10),
    ]
    aft_rings = []
    for y, wb, wt, zb, zt in aft_secs:
        aft_rings.append([
            Vector((-wb, y, zb)), Vector(( wb, y, zb)),
            Vector(( wt, y, zt)), Vector((-wt, y, zt)),
        ])
    add_loft_sections(bm, aft_rings, mat_idx=0, uv_scale=0.45)

    # C. Cab Roof Canopy Slab extending cleanly forward over the recessed windshield (Y = -0.22..+1.16, Z = 2.00..2.12)
    roof_secs = [
        [Vector((-0.88, -0.22, 2.02)), Vector((0.88, -0.22, 2.02)), Vector((0.84, -0.22, 2.12)), Vector((-0.84, -0.22, 2.12))],
        [Vector((-0.86,  0.65, 2.01)), Vector((0.86,  0.65, 2.01)), Vector((0.82,  0.65, 2.10)), Vector((-0.82,  0.65, 2.10))],
        [Vector((-0.82,  1.16, 1.97)), Vector((0.82,  1.16, 1.97)), Vector((0.78,  1.16, 2.06)), Vector((-0.78,  1.16, 2.06))],
    ]
    add_loft_sections(bm, roof_secs, mat_idx=0, uv_scale=0.5)

    # ------------------------------------------------------------------
    # 3. TRUE RECESSED SMOKED BALLISTIC PANORAMIC WINDSHIELD, SIDE CAB WINDOWS,
    #    INTERIOR DASH GLINT, A/B-PILLARS & HEAVY WIPERS (ZERO Opaque Brown Visor Blocks!)
    # ------------------------------------------------------------------
    # Recessed dark interior cockpit bulkhead, dashboard cowl, amber HUD strip & dual armored headrests!
    add_beveled_box(bm, (0.0, 0.55, 1.54), (1.42, 0.85, 0.22), bevel_w=0.03, mat_idx=1)  # Dark interior dash/console
    add_beveled_box(bm, (0.0, 0.92, 1.59), (0.92, 0.14, 0.06), bevel_w=0.01, mat_idx=7)  # Subtle warm amber dash telemetry strip!
    for sx in (-0.36, 0.36):
        add_beveled_box(bm, (sx, 0.20, 1.76), (0.34, 0.16, 0.36), bevel_w=0.04, mat_idx=1)  # Crew headrest silhouettes

    # Flush Swept Panoramic Smoked-Obsidian Ballistic Windshield (angled ~34 deg from Y=1.54,Z=1.45 -> Y=1.14,Z=2.01)
    # Completely UNOBSTRUCTED glossy smoked ballistic glass pane seated cleanly inside beveled gunmetal frame!
    ws_secs = [
        [
            Vector((-0.79, 1.51, 1.46)), Vector(( 0.00, 1.56, 1.46)), Vector(( 0.79, 1.51, 1.46)),
            Vector(( 0.77, 1.47, 1.46)), Vector(( 0.00, 1.52, 1.46)), Vector((-0.77, 1.47, 1.46)),
        ],
        [
            Vector((-0.76, 1.16, 2.00)), Vector(( 0.00, 1.20, 2.00)), Vector(( 0.76, 1.16, 2.00)),
            Vector(( 0.74, 1.12, 2.00)), Vector(( 0.00, 1.16, 2.00)), Vector((-0.74, 1.12, 2.00)),
        ],
    ]
    add_loft_sections(bm, ws_secs, mat_idx=3, uv_scale=0.8)

    # Beveled Gunmetal Windshield Perimeter Frame: A-Pillars, Slender Center Ballistic Mullion, Header Brow & Lower Wiper Cowl!
    for sx in (-1.0, 1.0):
        # Swept armored A-pillar framing left & right edges of panoramic windshield
        add_cylinder(bm, (sx * 0.85, 1.50, 1.44), (sx * 0.80, 1.14, 2.02), 0.068, 0.062, segs=10, mat_idx=1)
        # B-pillar between cab side window and rear armored bay
        add_cylinder(bm, (sx * 0.96, -0.18, 1.44), (sx * 0.86, -0.18, 2.04), 0.062, 0.058, segs=10, mat_idx=1)
        # Mid-window armored mullion pillar (splitting front door & rear crew quarter window)
        add_cylinder(bm, (sx * 0.95, 0.56, 1.45), (sx * 0.85, 0.54, 2.02), 0.036, 0.034, segs=8, mat_idx=1)
        # Recessed Smoked-Obsidian Side Cab Window Glass (angled cleanly with cab tumblehome!)
        sw_secs = [
            [Vector((sx * 0.94, -0.14, 1.48)), Vector((sx * 0.91, 1.42, 1.48)),
             Vector((sx * 0.88, 1.42, 1.48)), Vector((sx * 0.91, -0.14, 1.48))],
            [Vector((sx * 0.84, -0.14, 1.98)), Vector((sx * 0.81, 1.12, 1.98)),
             Vector((sx * 0.78, 1.12, 1.98)), Vector((sx * 0.81, -0.14, 1.98))],
        ]
        add_loft_sections(bm, sw_secs, mat_idx=3, uv_scale=0.8)
        # Lower armored gunmetal window sill molding & upper rain-drip rail
        add_cylinder(bm, (sx * 0.96, -0.20, 1.47), (sx * 0.93, 1.48, 1.47), 0.032, 0.032, segs=8, mat_idx=1)
        add_cylinder(bm, (sx * 0.86, -0.20, 2.01), (sx * 0.82, 1.16, 2.00), 0.034, 0.034, segs=8, mat_idx=1)

    # Slender vertical center ballistic windshield divider + armored upper sun-visor lip + lower cowl + TWIN HEAVY WIPERS!
    add_cylinder(bm, (0.0, 1.565, 1.45), (0.0, 1.205, 2.01), 0.026, 0.024, segs=8, mat_idx=1)
    add_beveled_box(bm, (0.0, 1.21, 2.02), (1.66, 0.14, 0.075), bevel_w=0.018, mat_idx=1)  # Windshield header visor brow
    add_beveled_box(bm, (0.0, 1.54, 1.455), (1.72, 0.10, 0.055), bevel_w=0.014, mat_idx=1)  # Wiper cowl trim
    for wx in (-0.42, 0.18):
        add_cylinder(bm, (wx, 1.56, 1.47), (wx + 0.36, 1.47, 1.62), 0.012, 0.010, segs=6, mat_idx=1)
        add_beveled_box(bm, (wx + 0.26, 1.495, 1.58), (0.34, 0.022, 0.024), bevel_w=0.005, mat_idx=2, rot_euler=(-0.56, 0.34, 0))

    # ------------------------------------------------------------------
    # 4. INTEGRATED SLOPED CHAMFERED TRAPEZOIDAL ARMORED WHEEL-ARCH FENDERS
    #    & INNER MUD-WELLS WELDED SOLIDLY INTO SIDE ROCK-SLIDERS!
    #    (ZERO floating black hockey-puck boxes over wheels!)
    # ------------------------------------------------------------------
    for sx in (-1.0, 1.0):
        # Continuous heavy armored lower rock-slider step & side skirt connecting all 3 wheel arches cleanly!
        for y0, y1 in [(-0.98, -0.74), (0.74, 0.98)]:
            add_beveled_box(bm, (sx * 1.12, 0.5 * (y0 + y1), 0.96), (0.58, abs(y1 - y0) + 0.08, 0.24), bevel_w=0.03, mat_idx=1)
        # Also continuous rear & front end fender-to-bumper wrap aprons
        add_beveled_box(bm, (sx * 1.06,  2.48, 1.06), (0.48, 0.26, 0.24), bevel_w=0.03, mat_idx=1)
        add_beveled_box(bm, (sx * 1.06, -2.48, 1.08), (0.48, 0.26, 0.26), bevel_w=0.03, mat_idx=1)

        for ay in axle_ys:
            # 5-station chamfered trapezoidal steel wheel-arch shroud curving over the 0.64m tire
            # Inner edge welds SOLIDLY into the armored hull at X = sx*0.86; outer flare reaches X = sx*1.44!
            arch_pts = [
                (ay - 0.76, 0.92),  # Aft lower skirt weld
                (ay - 0.66, 1.32),  # Aft sloped chamfer corner
                (ay - 0.36, 1.46),  # Aft top brow corner
                (ay + 0.36, 1.46),  # Fore top brow corner
                (ay + 0.66, 1.32),  # Fore sloped chamfer corner
                (ay + 0.76, 0.92),  # Fore lower skirt weld
            ]
            f_secs = []
            for py, pz in arch_pts:
                # Outward normal from wheel center (ay, 0.64) so thickness is clean & angled!
                dy = py - ay
                dz = pz - 0.64
                ln = max(1e-5, math.hypot(dy, dz))
                ny, nz = dy / ln, dz / ln
                # Outer flared fender brow (X = sx*1.42) sloping smoothly up & inward to hull shoulder (X = sx*0.92)!
                f_secs.append([
                    Vector((sx * 0.86, py,            pz)),             # Inner mud-well root welded to hull!
                    Vector((sx * 1.42, py,            pz)),             # Outer wheel-arch lip inner underside
                    Vector((sx * 1.44, py + ny * 0.07, pz + nz * 0.07)), # Outer bevel brow outer crest
                    Vector((sx * 1.24, py + ny * 0.11, pz + nz * 0.11)), # Sloped armored fender deck outer
                    Vector((sx * 0.92, py + ny * 0.13, pz + nz * 0.13)), # Sloped armored fender deck inner weld!
                ])
            add_loft_sections(bm, f_secs, mat_idx=1, uv_scale=0.7)
            # Welded structural fender gusset ribs & mud-well inner splash wall
            for dy_g in (-0.42, 0.42):
                add_beveled_box(bm, (sx * 0.98, ay + dy_g, 1.36), (0.34, 0.055, 0.16), bevel_w=0.010, mat_idx=1, rot_euler=(0, sx * 0.25, 0))

            # ----------------------------------------------------------
            # 5. EXPOSED HEAVY-DUTY 6x6 MECHANICAL SUSPENSION INSIDE EVERY WHEEL WELL!
            #    (Forged double-wishbone A-arms, CV drive axle + bellows boot,
            #     portal steering knuckle & twin angled coiled titanium/crimson coil-overs!)
            # ----------------------------------------------------------
            # Heavy lower forged double-wishbone A-arm (connecting V-hull frame -> lower portal knuckle)
            add_cylinder(bm, (sx * 0.64, ay + 0.20, 0.68), (sx * 1.04, ay + 0.04, 0.56), 0.048, 0.042, segs=10, mat_idx=1)
            add_cylinder(bm, (sx * 0.64, ay - 0.20, 0.68), (sx * 1.04, ay - 0.04, 0.56), 0.048, 0.042, segs=10, mat_idx=1)
            # Heavy upper forged double-wishbone A-arm (connecting upper frame rail -> upper portal knuckle)
            add_cylinder(bm, (sx * 0.70, ay + 0.18, 0.96), (sx * 1.04, ay + 0.03, 0.80), 0.042, 0.038, segs=10, mat_idx=1)
            add_cylinder(bm, (sx * 0.70, ay - 0.18, 0.96), (sx * 1.04, ay - 0.03, 0.80), 0.042, 0.038, segs=10, mat_idx=1)
            # Machined vertical portal hub steering knuckle + heavy brake caliper housing
            add_beveled_box(bm, (sx * 1.04, ay, 0.68), (0.14, 0.22, 0.30), bevel_w=0.025, mat_idx=1)
            # Heavy CV drive axle shaft + twin ribbed rubber CV bellows boots!
            add_cylinder(bm, (sx * 0.30, ay, 0.68), (sx * 1.12, ay, wheel_r), 0.052, 0.048, segs=12, mat_idx=1)
            for cx_b in (0.52, 0.94):
                add_torus_ring(bm, (sx * cx_b, ay, 0.66), 0.068, 0.022, maj_segs=14, min_segs=6, rot_euler=(0, math.pi * 0.5, 0), mat_idx=2)
                add_torus_ring(bm, (sx * (cx_b + 0.04), ay, 0.66), 0.062, 0.018, maj_segs=14, min_segs=6, rot_euler=(0, math.pi * 0.5, 0), mat_idx=2)

            # TWIN ANGLED HEAVY-DUTY COIL-OVER SHOCK ABSORBERS (visible clearly behind every wheel!)
            for dy_sh in (-0.11, 0.11):
                p_top = Vector((sx * 0.84, ay + dy_sh, 1.34))
                p_bot = Vector((sx * 1.02, ay + dy_sh * 0.75, 0.72))
                # Titanium damper shock piston shaft + upper mounting turret
                add_cylinder(bm, p_top, p_bot, 0.028, 0.024, segs=10, mat_idx=1)
                add_beveled_box(bm, p_top, (0.12, 0.10, 0.08), bevel_w=0.015, mat_idx=1)
                # 7 crisp coiled spring rings wrapping the damper shaft!
                sh_vec = p_bot - p_top
                for ci in range(7):
                    ct = 0.18 + ci * 0.105
                    add_torus_ring(
                        bm,
                        p_top + sh_vec * ct,
                        0.052,
                        0.012,
                        maj_segs=12,
                        min_segs=5,
                        rot_euler=(0.0, sx * -0.28, 0.0),
                        mat_idx=6,
                    )

    # ------------------------------------------------------------------
    # 6. Side Recessed Slatted Steel Radiator Louvers, Heavy External Exo-Cage,
    #    Bullbar Winch Bumper, Roof Lightbar, Cryo Tanks & Thermal LIDAR Mast
    # ------------------------------------------------------------------
    for sx in (-1.0, 1.0):
        # Side recessed slatted steel radiator louvers over warm molten thermal vents (rear bay)
        for ky in (-0.82, -1.16, -1.50):
            add_beveled_box(bm, (sx * 0.96, ky, 1.66), (0.09, 0.26, 0.36), bevel_w=0.012, mat_idx=1, rot_euler=(0, sx * 0.18, 0))
            add_beveled_box(bm, (sx * 0.975, ky, 1.66), (0.04, 0.20, 0.28), bevel_w=0.006, mat_idx=4, rot_euler=(0, sx * 0.18, 0))
            for lz in (-0.09, -0.03, 0.03, 0.09):
                add_beveled_box(bm, (sx * 1.005, ky, 1.66 + lz), (0.035, 0.22, 0.026), bevel_w=0.005, mat_idx=1, rot_euler=(0, sx * 0.45, 0))

        # Heavy external welded tubular titanium exo-cage wrapping A/B/C pillars & roof rack!
        cage_r = 0.040
        cage_pts = [
            Vector((sx * 0.92,  2.26, 1.38)),
            Vector((sx * 0.90,  1.56, 1.48)),
            Vector((sx * 0.87,  1.12, 2.12)),
            Vector((sx * 0.88, -0.22, 2.16)),
            Vector((sx * 0.87, -2.14, 2.08)),
            Vector((sx * 0.84, -2.52, 1.44)),
        ]
        add_tube_along_curve(bm, cage_pts, [cage_r] * len(cage_pts), segs=12, mat_idx=1)
        add_cylinder(bm, (sx * 0.88, -0.22, 2.16), (sx * 1.00, -0.22, 1.46), cage_r * 0.88, cage_r * 0.88, segs=10, mat_idx=1)
        add_cylinder(bm, (sx * 0.87, -1.35, 2.12), (sx * 0.98, -1.35, 1.46), cage_r * 0.85, cage_r * 0.85, segs=10, mat_idx=1)

    for cy in (1.12, 0.20, -0.95, -2.14):
        add_cylinder(bm, (-0.87, cy, 2.14), (0.87, cy, 2.14), 0.036, 0.036, segs=10, mat_idx=1)

    # Heavy angled volcanic bullbar winch bumper, tow shackles & quad recessed LED headlamps
    add_beveled_box(bm, (0.0, 2.74, 1.06), (1.92, 0.26, 0.28), bevel_w=0.035, bevel_segs=2, mat_idx=1)
    add_cylinder(bm, (-0.82, 2.86, 1.24), (0.82, 2.86, 1.24), 0.040, 0.040, segs=12, mat_idx=1)
    for sx in (-1.0, 1.0):
        add_cylinder(bm, (sx * 0.82, 2.86, 1.24), (sx * 0.86, 2.74, 1.06), 0.036, 0.036, segs=10, mat_idx=1)
        add_torus_ring(bm, (sx * 0.56, 2.88, 1.00), 0.055, 0.018, maj_segs=14, min_segs=6, rot_euler=(0, math.pi * 0.5, 0), mat_idx=6)
    for sx in (-0.64, -0.44, 0.44, 0.64):
        add_beveled_box(bm, (sx, 2.74, 1.22), (0.17, 0.12, 0.12), bevel_w=0.015, mat_idx=1)
        add_beveled_box(bm, (sx, 2.79, 1.22), (0.14, 0.04, 0.09), bevel_w=0.010, mat_idx=5)
    # Roof quad-pod LED floodlight bar
    add_beveled_box(bm, (0.0, 1.18, 2.21), (1.40, 0.14, 0.11), bevel_w=0.022, mat_idx=1)
    add_beveled_box(bm, (0.0, 1.25, 2.21), (1.28, 0.04, 0.065), bevel_w=0.010, mat_idx=5)

    # Rear twin pressurized cryo/coolant tanks + armored clamps + glowing rear brake/vent bar
    for sx in (-0.42, 0.42):
        add_cylinder(bm, (sx, -1.25, 2.22), (sx, -2.35, 2.22), 0.25, 0.25, segs=20, mat_idx=1)
        add_torus_ring(bm, (sx, -1.55, 2.22), 0.26, 0.026, maj_segs=20, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=0)
        add_torus_ring(bm, (sx, -2.05, 2.22), 0.26, 0.026, maj_segs=20, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=0)
        add_catenary_cable(bm, (sx, -1.25, 2.22), (sx * 0.82, -0.55, 2.08), sag=0.14, radius=0.026, mat_idx=1)
    add_beveled_box(bm, (0.0, -2.56, 1.48), (1.32, 0.10, 0.20), bevel_w=0.02, mat_idx=1)
    add_beveled_box(bm, (0.0, -2.60, 1.48), (1.20, 0.04, 0.14), bevel_w=0.012, mat_idx=4)

    # Roof articulated volcanic thermal LIDAR turret & twin angled HF comms whip antennas
    add_cylinder(bm, (0.0, -0.25, 2.10), (0.0, -0.25, 2.60), 0.068, 0.052, segs=12, mat_idx=1)
    add_beveled_box(bm, (0.0, -0.22, 2.68), (0.34, 0.28, 0.18), bevel_w=0.025, mat_idx=1)
    add_cylinder(bm, (0.0, -0.06, 2.68), (0.0, 0.03, 2.68), 0.062, 0.062, segs=14, mat_idx=5)

    ensure_box_uvs(bm, scale=0.45)
    body_obj = bmesh_to_object("CalderaCrawlerChassis", bm, mats, auto_box_uv_scale=None)

    # ------------------------------------------------------------------
    # 7. 6 ARTICULATED AXLE-CENTERED WHEEL NODES: Wheel_0..5 (FL, FR, ML, MR, RL, RR)
    #    Exact coordinates (±1.24, 1.72/0/-1.72, 0.64) + 32-seg tire carcass +
    #    20 staggered chevron tread lugs + machined dark gunmetal 8-spoke beadlock rims
    #    + flat bolted planetary hubs (ZERO toy-red bulbous hubcaps!)
    # ------------------------------------------------------------------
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
        # Smooth 24-seg off-road balloon tire carcass with sidewall shoulder bevels
        prof = [
            (0.32, -w_w * 0.46), (0.46, -w_w * 0.50), (0.56, -w_w * 0.47),
            (0.61, -w_w * 0.34), (0.61,  w_w * 0.34), (0.56,  w_w * 0.47),
            (0.46,  w_w * 0.50), (0.32,  w_w * 0.46),
        ]
        add_lathe(wbm, prof, segs=24, center=(0, 0, 0), mat_idx=2, axis="X")
        # 16 staggered aggressive chevron volcanic rock-crawler rubber tread lugs
        for k in range(16):
            ang = 2.0 * math.pi * k / 16.0
            for lug_side in (-1.0, 1.0):
                a_off = ang + lug_side * 0.10
                ly = math.cos(a_off) * 0.614
                lz = math.sin(a_off) * 0.614
                add_beveled_box(
                    wbm,
                    (lug_side * 0.112, ly, lz),
                    (0.185, 0.082, 0.058),
                    bevel_w=0.010,
                    bevel_segs=1,
                    mat_idx=2,
                    rot_euler=(a_off - math.pi * 0.5, 0.0, lug_side * 0.32),
                )
        # Machined Dark Forged Gunmetal Beadlock Rim, 6 Armored Spokes, 8 Beadlock Bolts & Flat Bolted Planetary Hub!
        add_cylinder(wbm, (-w_w * 0.38, 0, 0), (w_w * 0.38, 0, 0), 0.345, 0.345, segs=18, mat_idx=1)
        add_torus_ring(wbm, (side * w_w * 0.37, 0, 0), 0.352, 0.032, maj_segs=20, min_segs=6, rot_euler=(0, math.pi * 0.5, 0), mat_idx=1)
        for sp in range(6):
            sa = 2.0 * math.pi * sp / 6.0
            add_cylinder(wbm, (side * 0.14, 0, 0), (side * 0.17, math.cos(sa) * 0.33, math.sin(sa) * 0.33), 0.040, 0.034, segs=6, mat_idx=1)
        # 8 machined beadlock rim bolts + 6 lug nuts around flat forged gunmetal planetary hub (ZERO red cap!)
        for kb in range(8):
            ba = 2.0 * math.pi * kb / 8.0
            add_cylinder(
                wbm,
                (side * (w_w * 0.38), math.cos(ba) * 0.35, math.sin(ba) * 0.35),
                (side * (w_w * 0.43), math.cos(ba) * 0.35, math.sin(ba) * 0.35),
                0.015, 0.015, segs=6, mat_idx=1,
            )
        add_cylinder(wbm, (side * 0.14, 0, 0), (side * 0.23, 0, 0), 0.145, 0.125, segs=14, mat_idx=1)
        for kl in range(6):
            la = 2.0 * math.pi * kl / 6.0
            add_cylinder(
                wbm,
                (side * 0.22, math.cos(la) * 0.088, math.sin(la) * 0.088),
                (side * 0.255, math.cos(la) * 0.088, math.sin(la) * 0.088),
                0.015, 0.015, segs=6, mat_idx=1,
            )

        ensure_box_uvs(wbm, scale=1.2)
        wobj = bmesh_to_object(wname, wbm, mats, location=wpos, auto_box_uv_scale=None)
        wobj.parent = body_obj
        wheel_objs.append(wobj)

    return finalize_and_export_glb(
        [body_obj] + wheel_objs,
        "caldera_crawler_v4.glb",
        ao_samples=12,
        ao_dark_floor=0.45,
    )


def main():
    opts = parse_args()
    stats = build_caldera_crawler_v4()
    update_manifest({"caldera_crawler_v4.glb": stats})
    if not opts["no_render"]:
        glb_p = os.path.join(CRAFT_MODELS_DIR, "caldera_crawler_v4.glb")
        # Hero front 3/4 view (showing panoramic smoked windshield, wipers, sloped fenders, exo-cage!)
        render_glb_thumbnail(
            glb_p,
            os.path.join(PREVIEW_DIR, "tile_caldera_v4_front.png"),
            res_x=880,
            res_y=580,
            samples=opts["samples"],
            azim_deg=36.0,
            elev_deg=18.0,
            accent_rgb=(1.00, 0.45, 0.16),
        )
        # Low side/wheel macro angle (showing integrated wheel-arch fenders + exposed coil-overs/A-arms/CV axles!)
        render_glb_thumbnail(
            glb_p,
            os.path.join(PREVIEW_DIR, "tile_caldera_v4_wheel_macro.png"),
            res_x=880,
            res_y=580,
            samples=opts["samples"],
            azim_deg=68.0,
            elev_deg=8.0,
            accent_rgb=(1.00, 0.45, 0.16),
        )


if __name__ == "__main__":
    main()
