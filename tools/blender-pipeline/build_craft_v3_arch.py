#!/usr/bin/env python3
"""
Craft-v3 Pack 3: Architectural Landmarks, Horology & Musical Hero Props
-----------------------------------------------------------------------
Builds 8 museum-grade original Blender 4.5 LTS `.glb` hero props directly under
`/Users/brandonvelez/Documents/GitHub/bevelez-ai/assets/craft-v3/`:

  1. celestial_armillary_v3.glb       (~3.2m, Ring_Outer/Mid/Inner, Core_Sun)   -> Solstice Vault
  2. harmonic_orrery_rings.glb        (~4.2m, Resonator_Outer/Mid/Inner, Crystal_Core) -> Harmonic Lock / Passacaglia
  3. pirate_radio_lighthouse_v3.glb   (~32.0m, Beacon_Rotor, catenary guy wires) -> Pirate Frequency
  4. cryo_gantry_umbilical_v3.glb     (~8.0m, catenary cryo hoses, valves)      -> Cosmodrome Bay 4
  5. kronos_mega_pylon.glb            (~22.0m, brutalist neon stadium pylon)    -> Kronos
  6. concert_grand_piano_v3.glb       (~2.45m, Piano_Lid, 88 keys, gold harp)   -> Clair de Lune
  7. torii_gate_v3.glb                (~5.6m, curved Myojin Shinto Torii)       -> Komorebi
  8. kasuga_lantern_v3.glb            (~2.35m, mossy carved Kasuga stone lantern) -> Komorebi / Overlook / Temple

Run headless:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_craft_v3_arch.py \
      -- [--only armillary,orrery,...] [--no-render] [--samples 18]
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
    ensure_box_uvs,
    finalize_and_export_glb,
    update_manifest,
    render_glb_thumbnail,
    stitch_contact_sheet,
)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {"only": None, "no_render": False, "samples": 18}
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


def add_catenary_cable(bm, p0, p1, sag=0.25, radius=0.025, segs_l=10, segs_r=6, mat_idx=0):
    v0, v1 = Vector(p0), Vector(p1)
    pts = []
    for i in range(segs_l + 1):
        t = i / segs_l
        p = v0.lerp(v1, t)
        p.z -= sag * 4.0 * t * (1.0 - t)
        pts.append(p)
    add_tube_along_curve(bm, pts, [radius] * len(pts), segs=segs_r, cap_ends=False, mat_idx=mat_idx)


# ==============================================================================
# 1. CELESTIAL ARMILLARY SPHERE (celestial_armillary_v3.glb — ~3.2m tall)
# ==============================================================================
def build_celestial_armillary():
    clear_scene()
    # Upgraded museum horological PBR: 1024px pure metallic engraved bronze + verdigris crevices + textured globes!
    mat_brass = create_pbr_material("armillary_engraved_brass", preset="engraved_astrolabe_bronze", tex_res=1024, normal_strength=1.35)
    mat_gold = create_pbr_material("armillary_inlaid_gold", preset="engraved_astrolabe_bronze", tex_res=1024, tint=(1.22, 1.08, 0.76), normal_strength=1.15)
    mat_trav = create_pbr_material("armillary_travertine", preset="travertine_gold", tex_res=512, normal_strength=1.2)
    mat_obsid = create_pbr_material("armillary_obsidian", preset="engraved_astrolabe_bronze", tex_res=512, tint=(0.30, 0.32, 0.34), normal_strength=1.1)
    mat_sun = create_pbr_material("armillary_sun_core", base_color=(1.0, 0.80, 0.30, 1.0), roughness=0.14, metallic=0.45, emission_color=(1.0, 0.72, 0.20), emission_strength=6.2)
    mat_planet = create_pbr_material("armillary_azure_orb", preset="celestial_planet_globe", tex_res=512, normal_strength=1.0, coat_weight=0.72, coat_roughness=0.10)
    mat_agate = create_pbr_material("armillary_saturn_orb", preset="celestial_agate_orb", tex_res=512, normal_strength=0.9, coat_weight=0.65, coat_roughness=0.12)

    mats = [mat_brass, mat_gold, mat_trav, mat_obsid, mat_sun, mat_planet, mat_agate]
    sphere_z = 2.02

    # Base Pedestal + Stationary Horizon Meridian Cradle
    bm = bmesh.new()
    ped_prof = [
        (0.01, 0.00), (0.95, 0.00), (0.95, 0.14), (0.82, 0.18), (0.78, 0.34),
        (0.60, 0.42), (0.44, 0.50), (0.36, 0.72), (0.48, 0.84), (0.56, 0.94), (0.01, 0.94),
    ]
    add_lathe(bm, ped_prof, segs=16, center=(0, 0, 0), mat_idx=2, uv_v_scale=1.2)
    add_torus_ring(bm, (0, 0, 0.16), 0.84, 0.035, maj_segs=64, min_segs=12, mat_idx=1)
    add_torus_ring(bm, (0, 0, 0.46), 0.46, 0.032, maj_segs=56, min_segs=12, mat_idx=1)
    add_torus_ring(bm, (0, 0, 0.94), 0.52, 0.042, maj_segs=64, min_segs=12, mat_idx=0)
    add_cylinder(bm, (0, 0, 0.92), (0, 0, 0.97), 0.48, 0.48, segs=36, mat_idx=3)

    # 4 Smooth 22-Point Cubic-Bezier Renaissance Scroll Cradle Arms (ZERO angular kinks!)
    horizon_r = 1.16
    for k in range(4):
        a = k * math.pi * 0.5 + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        p0, p1, p2, p3 = (0.36, 0.94), (0.98, 0.98), (1.24, 1.38), (horizon_r, sphere_z)
        cpts = []
        crads = []
        for s in range(22):
            t = s / 21.0
            mt = 1.0 - t
            rr = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
            zz = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
            cpts.append(Vector((ca * rr, sa * rr, zz)))
            crads.append(0.064 * (1.0 - 0.30 * t) + 0.010 * math.sin(t * math.pi * 3.0))
        add_tube_along_curve(bm, cpts, crads, segs=14, mat_idx=0)
        # Turned bronze finial spire crowning each cardinal support
        add_lathe(bm, [(0.048, -0.05), (0.056, 0.0), (0.042, 0.05), (0.050, 0.08), (0.022, 0.14), (0.004, 0.18)], segs=16, center=(ca * (horizon_r + 0.06), sa * (horizon_r + 0.06), sphere_z), mat_idx=1)

    # 144-Segment Silky-Smooth Engraved Horizon Ring (ZERO polygon facets at f/2.0 macro!)
    add_torus_ring(bm, (0, 0, sphere_z), horizon_r, 0.042, maj_segs=144, rot_euler=(0, 0, 0), mat_idx=0, flat_band=True, band_width=0.15)
    add_torus_ring(bm, (0, 0, sphere_z + 0.072), horizon_r + 0.032, 0.014, maj_segs=144, min_segs=10, mat_idx=1)
    add_torus_ring(bm, (0, 0, sphere_z - 0.072), horizon_r + 0.032, 0.014, maj_segs=144, min_segs=10, mat_idx=1)
    for k in range(12):
        a = 2.0 * math.pi * k / 12.0
        add_beveled_box(bm, (math.cos(a) * horizon_r, math.sin(a) * horizon_r, sphere_z + 0.080), (0.048, 0.048, 0.032), bevel_w=0.008, mat_idx=1, rot_euler=(0, 0, a))
    # Polar axis skewer needle (23.4 deg Earth axial tilt) w/ ornate arrow finial
    tilt_rad = math.radians(23.4)
    axis_v = Vector((0.0, math.sin(tilt_rad), math.cos(tilt_rad)))
    add_cylinder(bm, Vector((0, 0, sphere_z)) - axis_v * 1.12, Vector((0, 0, sphere_z)) + axis_v * 1.24, 0.022, 0.018, segs=14, mat_idx=1)
    add_cylinder(bm, Vector((0, 0, sphere_z)) + axis_v * 1.18, Vector((0, 0, sphere_z)) + axis_v * 1.38, 0.055, 0.004, segs=12, mat_idx=1)

    ensure_box_uvs(bm, scale=0.8)
    base_obj = bmesh_to_object("ArmillaryPedestal", bm, mats, auto_box_uv_scale=None)

    # Child Node 1: Ring_Outer (144-segment silky curved ecliptic & meridian bands!)
    bm_o = bmesh.new()
    add_torus_ring(bm_o, (0, 0, 0), 1.04, 0.036, maj_segs=144, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=0, flat_band=True, band_width=0.18)
    add_torus_ring(bm_o, (0, 0, 0), 1.00, 0.024, maj_segs=144, rot_euler=(math.radians(23.4), 0.0, 0.4), mat_idx=1, flat_band=True, band_width=0.15)
    for k in range(12):
        a = 2.0 * math.pi * k / 12.0
        add_beveled_box(bm_o, (math.cos(a) * 1.06, 0, math.sin(a) * 1.06), (0.048, 0.20, 0.038), bevel_w=0.008, mat_idx=1, rot_euler=(0, -a, 0))
    ring_outer = bmesh_to_object("Ring_Outer", bm_o, mats, location=(0, 0, sphere_z), auto_box_uv_scale=None)
    ring_outer.parent = base_obj

    # Child Node 2: Ring_Mid (128-segment colure meridian!)
    bm_m = bmesh.new()
    add_torus_ring(bm_m, (0, 0, 0), 0.84, 0.030, maj_segs=128, rot_euler=(math.pi * 0.5, 0.35, 0.6), mat_idx=0, flat_band=True, band_width=0.115)
    add_torus_ring(bm_m, (0, 0, 0), 0.84, 0.020, maj_segs=128, rot_euler=(0.45, -0.30, 0.0), mat_idx=1, flat_band=True, band_width=0.072)
    add_cylinder(bm_m, (0.30, 0.12, 0.09), (0.62, 0.25, 0.18), 0.014, 0.011, segs=12, mat_idx=1)
    ring_mid = bmesh_to_object("Ring_Mid", bm_m, mats, location=(0, 0, sphere_z), auto_box_uv_scale=None)
    ring_mid.parent = base_obj

    # Separate Articulated Child Node: Planet_Globe (high-res UV-mapped lapis-lazuli & gold celestial globe + brass meridian collar!)
    bm_pg = bmesh.new()
    res_p = bmesh.ops.create_uvsphere(bm_pg, u_segments=36, v_segments=20, radius=0.115)
    uv_pg = bm_pg.loops.layers.uv.verify()
    pset = set(res_p["verts"])
    for f in bm_pg.faces:
        if all(v in pset for v in f.verts):
            f.material_index = 5
            f.smooth = True
            for lp in f.loops:
                d = lp.vert.co.normalized()
                lp[uv_pg].uv = (0.5 + math.atan2(d.y, d.x) / (2.0 * math.pi), 0.5 + math.asin(max(-1.0, min(1.0, d.z))) / math.pi)
    add_torus_ring(bm_pg, (0, 0, 0), 0.128, 0.010, maj_segs=48, min_segs=10, rot_euler=(math.pi * 0.5, 0.2, 0.4), mat_idx=1)
    add_cylinder(bm_pg, (0, 0, -0.14), (0, 0, 0.14), 0.008, 0.008, segs=10, mat_idx=1)
    planet_globe = bmesh_to_object("Planet_Globe", bm_pg, mats, location=(0.62, 0.25, 0.18), auto_box_uv_scale=None)
    planet_globe.parent = ring_mid

    # Child Node 3: Ring_Inner (128-segment engraved patinated bronze vernier + banded Saturnian agate orb!)
    bm_i = bmesh.new()
    add_torus_ring(bm_i, (0, 0, 0), 0.60, 0.026, maj_segs=128, rot_euler=(0.25, 0.55, 0.0), mat_idx=1, flat_band=True, band_width=0.088)
    add_torus_ring(bm_i, (0, 0, 0), 0.44, 0.020, maj_segs=112, rot_euler=(1.2, -0.35, 0.4), mat_idx=3, flat_band=True, band_width=0.062)
    # UV-mapped banded Saturnian agate planet orb + twin concentric brass rings!
    res_s = bmesh.ops.create_uvsphere(bm_i, u_segments=28, v_segments=16, radius=0.072, matrix=Matrix.Translation((-0.44, -0.18, 0.14)))
    uv_i = bm_i.loops.layers.uv.verify()
    sset = set(res_s["verts"])
    s_ctr = Vector((-0.44, -0.18, 0.14))
    for f in bm_i.faces:
        if all(v in sset for v in f.verts):
            f.material_index = 6
            f.smooth = True
            for lp in f.loops:
                d = (lp.vert.co - s_ctr).normalized()
                lp[uv_i].uv = (0.5 + math.atan2(d.y, d.x) / (2.0 * math.pi), 0.5 + math.asin(max(-1.0, min(1.0, d.z))) / math.pi)
    add_torus_ring(bm_i, (-0.44, -0.18, 0.14), 0.118, 0.008, maj_segs=48, min_segs=8, rot_euler=(0.4, 0.2, 0), mat_idx=1, flat_band=True, band_width=0.026)
    add_torus_ring(bm_i, (-0.44, -0.18, 0.14), 0.146, 0.006, maj_segs=48, min_segs=8, rot_euler=(0.4, 0.2, 0), mat_idx=0, flat_band=True, band_width=0.016)
    ring_inner = bmesh_to_object("Ring_Inner", bm_i, mats, location=(0, 0, sphere_z), auto_box_uv_scale=None)
    ring_inner.parent = base_obj

    # Child Node 4: Core_Sun (radiant central golden sun orb + 16 Baroque corona sunbeams!)
    bm_c = bmesh.new()
    res_sun = bmesh.ops.create_icosphere(bm_c, subdivisions=3, radius=0.205)
    for f in bm_c.faces:
        f.material_index = 4
        f.smooth = True
    add_torus_ring(bm_c, (0, 0, 0), 0.265, 0.016, maj_segs=64, min_segs=10, rot_euler=(0.35, 0.15, 0), mat_idx=1)
    for k in range(16):
        a = 2.0 * math.pi * k / 16.0
        r_tip = 0.37 if k % 2 == 0 else 0.31
        add_cylinder(bm_c, (math.cos(a) * 0.19, math.sin(a) * 0.19, 0), (math.cos(a) * r_tip, math.sin(a) * r_tip, 0), 0.020, 0.003, segs=8, mat_idx=1)
    ensure_box_uvs(bm_c, scale=2.0)
    core_sun = bmesh_to_object("Core_Sun", bm_c, mats, location=(0, 0, sphere_z), auto_box_uv_scale=None)
    core_sun.parent = base_obj

    objs_arm = [base_obj, ring_outer, ring_mid, planet_globe, ring_inner, core_sun]
    stats_v3 = finalize_and_export_glb(objs_arm, "celestial_armillary_v3.glb", ao_samples=14, ao_dark_floor=0.52)
    stats_v4 = finalize_and_export_glb(objs_arm, "celestial_armillary_v4.glb", center_xy=False, flush_z=False, bake_ao=False)
    update_manifest({"celestial_armillary_v4.glb": stats_v4})
    return stats_v3


# ==============================================================================
# 2. SWISS-WATCH HARMONIC ORRERY RINGS (harmonic_orrery_rings.glb — ~4.2m)
# ==============================================================================
def _add_brilliant_gem(bm, center, radius, height, n_sides=16, mat_idx=3, rot_euler=(0, 0, 0)):
    """Sculpt a genuine multi-tier brilliant/step-cut gemstone (table + bezel crown + girdle + stepped pavilion + culet)."""
    rot_m = Euler(rot_euler, "XYZ").to_matrix()
    ctr = Vector(center)
    # 5 horizontal facet rings from pavilion culet up to crown table (crisp flat-shaded jeweler facets!)
    tiers = [
        (radius * 0.42, -height * 0.48, 0.5),  # Lower pavilion facets (staggered)
        (radius * 0.86, -height * 0.14, 0.0),  # Upper pavilion
        (radius * 1.00,  0.00,          0.0),  # Crisp girdle edge
        (radius * 0.96,  height * 0.08, 0.0),  # Upper girdle
        (radius * 0.68,  height * 0.34, 0.5),  # Star crown bevels (staggered!)
        (radius * 0.46,  height * 0.50, 0.0),  # Flat octagon/16-gon crown table!
    ]
    rings = []
    for r_t, z_t, phase in tiers:
        ring = []
        for k in range(n_sides):
            a = 2.0 * math.pi * (k + phase) / n_sides
            p = ctr + rot_m @ Vector((math.cos(a) * r_t, math.sin(a) * r_t, z_t))
            ring.append(bm.verts.new(p))
        rings.append(ring)

    v_culet = bm.verts.new(ctr + rot_m @ Vector((0, 0, -height * 0.62)))
    v_table = bm.verts.new(ctr + rot_m @ Vector((0, 0,  height * 0.50)))
    for k in range(n_sides):
        kn = (k + 1) % n_sides
        # Lower culet facets
        f0 = bm.faces.new((rings[0][kn], rings[0][k], v_culet))
        f0.material_index = mat_idx
        f0.smooth = False
        # Table facets
        ft = bm.faces.new((rings[-1][k], rings[-1][kn], v_table))
        ft.material_index = mat_idx
        ft.smooth = False
    for ti in range(len(rings) - 1):
        r0, r1 = rings[ti], rings[ti + 1]
        staggered = (tiers[ti][2] != tiers[ti + 1][2])
        for k in range(n_sides):
            kn = (k + 1) % n_sides
            if staggered:
                # Crisp triangular brilliant-cut star/kite facets!
                fa = bm.faces.new((r0[k], r0[kn], r1[k]))
                fb = bm.faces.new((r0[kn], r1[kn], r1[k]))
                fa.material_index = mat_idx; fa.smooth = False
                fb.material_index = mat_idx; fb.smooth = False
            else:
                fq = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
                fq.material_index = mat_idx
                fq.smooth = False


def build_harmonic_orrery_rings():
    clear_scene()
    # High-jewelry Swiss horology PBR (1024px engraved astronomical bronze + dark obsidian + brilliant-cut refractive sapphire!)
    mat_brass = create_pbr_material("orrery_champagne_brass", preset="engraved_astrolabe_bronze", tex_res=1024, tint=(1.12, 1.04, 0.88), normal_strength=1.25)
    mat_obsid = create_pbr_material("orrery_dark_obsidian", preset="piano_obsidian_lacquer", tex_res=512, coat_weight=1.0, coat_roughness=0.04)
    mat_titan = create_pbr_material("orrery_titanium", preset="gunmetal_titanium", tex_res=512, normal_strength=1.05)
    mat_crystal = create_pbr_material("orrery_crystal_prism", base_color=(0.42, 0.80, 1.0, 1.0), roughness=0.02, metallic=0.10, coat_weight=1.0, coat_roughness=0.01, emission_color=(0.18, 0.62, 1.0), emission_strength=0.65)
    mat_gold_glow = create_pbr_material("orrery_resonance_gold", base_color=(1.0, 0.84, 0.40, 1.0), roughness=0.12, emission_color=(1.0, 0.78, 0.28), emission_strength=5.6)

    mats = [mat_brass, mat_obsid, mat_titan, mat_crystal, mat_gold_glow]
    ctr_z = 2.15

    # Architectural obsidian & brass horological cradle ring (128-seg smooth!)
    bm = bmesh.new()
    add_torus_ring(bm, (0, 0, 0.12), 1.65, 0.12, maj_segs=128, mat_idx=1, flat_band=True, band_width=0.24)
    add_torus_ring(bm, (0, 0, 0.25), 1.65, 0.045, maj_segs=128, mat_idx=0)
    for k in range(4):
        a = k * math.pi * 0.5
        ca, sa = math.cos(a), math.sin(a)
        p0, p1, p2, p3 = (1.62, 0.22), (1.96, 0.65), (2.10, 1.45), (2.08, ctr_z)
        pts = []
        for s in range(18):
            t = s / 17.0
            mt = 1.0 - t
            rr = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
            zz = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
            pts.append(Vector((ca * rr, sa * rr, zz)))
        add_tube_along_curve(bm, pts, [0.10 * (1.0 - 0.25 * (s / 17.0)) for s in range(18)], segs=12, mat_idx=2)
        add_beveled_box(bm, (ca * 2.08, sa * 2.08, ctr_z), (0.18, 0.18, 0.28), bevel_w=0.025, mat_idx=0, rot_euler=(0, 0, a))
    ensure_box_uvs(bm, scale=0.6)
    base_obj = bmesh_to_object("OrreryBaseCradle", bm, mats, auto_box_uv_scale=None)

    # Child 1: Resonator_Outer (144-segment silky watch-gear brushed brass ring + 48 beveled escapement teeth!)
    bm_o = bmesh.new()
    add_torus_ring(bm_o, (0, 0, 0), 1.92, 0.058, maj_segs=144, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=0, flat_band=True, band_width=0.22)
    add_torus_ring(bm_o, (0, 0, 0), 1.84, 0.028, maj_segs=144, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=1, flat_band=True, band_width=0.14)
    for k in range(48):
        a = 2.0 * math.pi * k / 48.0
        add_beveled_box(bm_o, (math.cos(a) * 2.01, 0, math.sin(a) * 2.01), (0.085, 0.11, 0.055), bevel_w=0.012, mat_idx=0, rot_euler=(0, -a, 0))
    res_outer = bmesh_to_object("Resonator_Outer", bm_o, mats, location=(0, 0, ctr_z), auto_box_uv_scale=None)
    res_outer.parent = base_obj

    # Child 2: Resonator_Mid (128-segment obsidian ring + 12 BEZEL-SET STEP-CUT OCTAGONAL SAPPHIRE GEMS w/ 4 JEWELER PRONGS — ZERO CUBES!)
    bm_m = bmesh.new()
    add_torus_ring(bm_m, (0, 0, 0), 1.48, 0.048, maj_segs=128, rot_euler=(math.pi * 0.5, 0.42, 0.55), mat_idx=1, flat_band=True, band_width=0.18)
    add_torus_ring(bm_m, (0, 0, 0), 1.54, 0.020, maj_segs=128, rot_euler=(math.pi * 0.5, 0.42, 0.55), mat_idx=0)
    rot_m = Euler((math.pi * 0.5, 0.42, 0.55), "XYZ").to_matrix()
    for k in range(12):
        a = 2.0 * math.pi * k / 12.0
        ca, sa = math.cos(a), math.sin(a)
        # Outward radial direction in local ring plane -> transform to world!
        p_bezel = rot_m @ Vector((ca * 1.40, sa * 1.40, 0.0))
        p_gem = rot_m @ Vector((ca * 1.35, sa * 1.35, 0.0))
        # Orient gem & brass bezel collet pointing inward toward the central crystal core!
        inward_dir = (-p_gem).normalized()
        q_in = Vector((0, 0, 1)).rotation_difference(inward_dir)
        e_in = q_in.to_euler("XYZ")
        # Machined brushed-brass octagonal bezel collet collar seating the gem cleanly onto the obsidian band!
        add_torus_ring(bm_m, p_bezel, 0.092, 0.022, maj_segs=16, min_segs=8, rot_euler=e_in, mat_idx=0)
        # 4 delicate brushed-brass jeweler prong claws cradling the stone girdle!
        q_mat = q_in.to_matrix()
        for pk in range(4):
            pa = pk * math.pi * 0.5 + math.pi * 0.25
            pr0 = p_bezel + q_mat @ Vector((math.cos(pa) * 0.088, math.sin(pa) * 0.088, -0.02))
            pr1 = p_gem + q_mat @ Vector((math.cos(pa) * 0.072, math.sin(pa) * 0.072,  0.045))
            add_cylinder(bm_m, pr0, pr1, 0.011, 0.008, segs=6, mat_idx=0)
        # Step/Brilliant-Cut 12-sided Faceted Gemstone (ZERO flat cubes!)
        _add_brilliant_gem(bm_m, p_gem, radius=0.086, height=0.145, n_sides=12, mat_idx=3, rot_euler=e_in)
    res_mid = bmesh_to_object("Resonator_Mid", bm_m, mats, location=(0, 0, ctr_z), auto_box_uv_scale=None)
    res_mid.parent = base_obj

    # Child 3: Resonator_Inner (128-segment watch balance wheel + glowing harmonic golden resonance ring!)
    bm_i = bmesh.new()
    add_torus_ring(bm_i, (0, 0, 0), 1.02, 0.036, maj_segs=128, rot_euler=(0.35, -0.52, 0.2), mat_idx=0, flat_band=True, band_width=0.12)
    add_torus_ring(bm_i, (0, 0, 0), 0.96, 0.016, maj_segs=128, rot_euler=(0.35, -0.52, 0.2), mat_idx=4)
    rot_i = Euler((0.35, -0.52, 0.2), "XYZ").to_matrix()
    for k in range(4):
        a = k * math.pi * 0.5
        p0 = rot_i @ Vector((math.cos(a) * 0.42, math.sin(a) * 0.42, 0))
        p1 = rot_i @ Vector((math.cos(a) * 0.98, math.sin(a) * 0.98, 0))
        add_cylinder(bm_i, p0, p1, 0.028, 0.022, segs=10, mat_idx=0)
    res_inner = bmesh_to_object("Resonator_Inner", bm_i, mats, location=(0, 0, ctr_z), auto_box_uv_scale=None)
    res_inner.parent = base_obj

    # Child 4: Crystal_Core (96-FACET BRILLIANT-CUT DOUBLE-CROWN SAPPHIRE GEM + 4 CURVED BRASS JEWELER PRONGS + GLOWING INTERNAL STARBURST!)
    bm_c = bmesh.new()
    _add_brilliant_gem(bm_c, (0, 0, 0), radius=0.38, height=0.92, n_sides=16, mat_idx=3)
    # Glowing internal golden harmonic core filament suspended visibly inside the refractive gem!
    res_fil = bmesh.ops.create_icosphere(bm_c, subdivisions=2, radius=0.11)
    for f in bm_c.faces:
        if all(v in set(res_fil["verts"]) for v in f.verts):
            f.material_index = 4
            f.smooth = True
    # Equatorial brushed-brass filigree gallery bezel + 4 curved jeweler prongs cradling the brilliant-cut crystal!
    add_torus_ring(bm_c, (0, 0, 0), 0.405, 0.024, maj_segs=64, min_segs=10, mat_idx=0)
    add_torus_ring(bm_c, (0, 0, 0), 0.435, 0.012, maj_segs=64, min_segs=8, mat_idx=4)
    for k in range(4):
        a = k * math.pi * 0.5
        ca, sa = math.cos(a), math.sin(a)
        pr_pts = [
            Vector((ca * 0.16, sa * 0.16, -0.46)),
            Vector((ca * 0.36, sa * 0.36, -0.22)),
            Vector((ca * 0.42, sa * 0.42,  0.00)),
            Vector((ca * 0.34, sa * 0.34,  0.26)),
            Vector((ca * 0.18, sa * 0.18,  0.46)),
        ]
        add_tube_along_curve(bm_c, pr_pts, [0.014, 0.018, 0.020, 0.018, 0.014], segs=8, mat_idx=0)
    ensure_box_uvs(bm_c, scale=1.5)
    core_obj = bmesh_to_object("Crystal_Core", bm_c, mats, location=(0, 0, ctr_z), auto_box_uv_scale=None)
    core_obj.parent = base_obj

    return finalize_and_export_glb([base_obj, res_outer, res_mid, res_inner, core_obj], "harmonic_orrery_rings.glb", ao_samples=12, ao_dark_floor=0.50)


# ==============================================================================
# 3. PIRATE RADIO LIGHTHOUSE & MAST (pirate_radio_lighthouse_v3.glb — ~32m)
# ==============================================================================
def build_pirate_radio_lighthouse():
    clear_scene()
    # Exact squad-requested material names!
    mat_stone = create_pbr_material("tower_stone_moss", preset="lighthouse_masonry", tex_res=1024, normal_strength=1.25)
    mat_iron = create_pbr_material("iron_lattice", preset="rusted_gantry_steel", tex_res=512, normal_strength=1.2)
    mat_glass = create_pbr_material("lantern_glass", base_color=(0.76, 0.90, 0.96, 1.0), roughness=0.04, metallic=0.12, coat_weight=1.0, alpha=0.42)
    mat_cabin = create_pbr_material("warm_cabin_glow", base_color=(1.0, 0.72, 0.28, 1.0), roughness=0.15, emission_color=(1.0, 0.68, 0.22), emission_strength=5.8)
    mat_fresnel = create_pbr_material("brass_fresnel", preset="brushed_engraved_brass", tex_res=512, normal_strength=1.15)
    mat_neon = create_pbr_material("neon_accent", base_color=(0.18, 0.96, 0.90, 1.0), roughness=0.15, emission_color=(0.14, 0.96, 0.88), emission_strength=6.5)
    mat_copper = create_pbr_material("cupola_verdigris", preset="verdigris_copper", tex_res=512, normal_strength=1.2)
    mat_red = create_pbr_material("aviation_strobe_red", base_color=(1.0, 0.10, 0.08, 1.0), roughness=0.15, emission_color=(1.0, 0.12, 0.08), emission_strength=7.5)

    mats = [mat_stone, mat_iron, mat_glass, mat_cabin, mat_fresnel, mat_neon, mat_copper, mat_red]
    bm = bmesh.new()

    # 1. Weathered Mossy Octagonal Coastal Lighthouse Tower (Z = 0..17.4m)
    tower_prof = [
        (4.10, 0.00), (3.85, 2.20), (3.45, 3.00), (3.25, 6.80),
        (2.85, 11.40), (2.55, 15.60), (2.95, 16.50), (3.45, 17.35), (3.45, 17.65),
    ]
    add_lathe(bm, tower_prof, segs=8, center=(0, 0, 0), mat_idx=0, uv_v_scale=0.18)

    # Recessed arched cast-iron base doorway + 3 glowing warm 2700K tower windows + iron drip sills
    add_beveled_box(bm, (0.0, 3.72, 1.45), (1.45, 0.55, 2.55), bevel_w=0.06, mat_idx=1)
    add_beveled_box(bm, (0.0, 3.98, 1.55), (0.92, 0.14, 1.95), bevel_w=0.02, mat_idx=3)
    for wz, wang in [(6.4, 0.4), (10.6, 2.1), (14.2, -1.2)]:
        wr = 3.2 - wz * 0.042
        ca, sa = math.cos(wang), math.sin(wang)
        add_beveled_box(bm, (ca * wr, sa * wr, wz), (0.38, 0.86, 1.25), bevel_w=0.04, mat_idx=1, rot_euler=(0, 0, wang))
        add_beveled_box(bm, (ca * (wr + 0.16), sa * (wr + 0.16), wz), (0.14, 0.62, 0.96), bevel_w=0.015, mat_idx=3, rot_euler=(0, 0, wang))

    # 2. Cantilevered Iron Watch Gallery Balcony + Safety Railing + Broadcast Transceiver Shed (Z = 17.65m)
    add_torus_ring(bm, (0, 0, 17.65), 3.38, 0.14, maj_segs=24, mat_idx=1, flat_band=True, band_width=0.35)
    add_torus_ring(bm, (0, 0, 18.85), 3.40, 0.055, maj_segs=24, min_segs=8, mat_idx=1)
    add_torus_ring(bm, (0, 0, 18.30), 3.40, 0.038, maj_segs=24, min_segs=6, mat_idx=1)
    for k in range(16):
        a = 2.0 * math.pi * k / 16.0
        ca, sa = math.cos(a), math.sin(a)
        add_cylinder(bm, (ca * 3.38, sa * 3.38, 17.65), (ca * 3.38, sa * 3.38, 18.92), 0.05, 0.05, segs=6, mat_idx=1)
        if k % 2 == 0:
            # Diagonal corbel iron bracket under balcony
            add_cylinder(bm, (ca * 2.55, sa * 2.55, 16.1), (ca * 3.35, sa * 3.35, 17.55), 0.09, 0.07, segs=6, mat_idx=1)

    # Lower Pirate Radio Broadcast Cabin (Z = 17.65..19.35m) with glowing vacuum-tube & oscilloscope CRT panes!
    add_cylinder(bm, (0, 0, 17.65), (0, 0, 19.35), 2.35, 2.35, segs=12, mat_idx=1)
    for k in range(6):
        a = 2.0 * math.pi * k / 6.0
        ca, sa = math.cos(a), math.sin(a)
        # Warm glowing 2700K vacuum-tube console windows alternating with cyan oscilloscope screens
        add_beveled_box(bm, (ca * 2.34, sa * 2.34, 18.55), (0.12, 1.05, 0.78), bevel_w=0.02, mat_idx=3 if k % 2 == 0 else 5, rot_euler=(0, 0, a))

    # 3. Lantern Room Vertical Bronze Mullions + Glass Curtain + Verdigris Copper Cupola Dome (Z = 19.35..24.4m)
    for k in range(12):
        a = 2.0 * math.pi * k / 12.0
        ca, sa = math.cos(a), math.sin(a)
        add_cylinder(bm, (ca * 2.15, sa * 2.15, 19.35), (ca * 2.15, sa * 2.15, 22.15), 0.075, 0.075, segs=8, mat_idx=4)
    add_torus_ring(bm, (0, 0, 22.15), 2.24, 0.14, maj_segs=24, mat_idx=4, flat_band=True, band_width=0.28)
    # Domed ribbed verdigris copper cupola (22.2..24.5m)
    dome_p = [(2.28 * math.cos(t), 22.20 + 2.25 * math.sin(t)) for t in [i * (math.pi * 0.48 / 8.0) for i in range(9)]]
    add_lathe(bm, dome_p, segs=16, center=(0, 0, 0), mat_idx=6, uv_v_scale=0.35)
    add_cylinder(bm, (0, 0, 24.3), (0, 0, 24.85), 0.55, 0.42, segs=12, mat_idx=4)

    # 4. Soaring Galvanized Steel Cross-Braced Pirate Radio Lattice Mast (Z = 24.6..32.0m)
    n_bays = 6
    z_m0, z_m1 = 24.6, 31.6
    for i in range(n_bays):
        t0, t1 = i / n_bays, (i + 1) / n_bays
        z0 = z_m0 + (z_m1 - z_m0) * t0
        z1 = z_m0 + (z_m1 - z_m0) * t1
        r0 = 0.82 * (1.0 - 0.68 * t0)
        r1 = 0.82 * (1.0 - 0.68 * t1)
        for k in range(4):
            a0 = k * math.pi * 0.5 + math.pi * 0.25
            a1 = (k + 1) * math.pi * 0.5 + math.pi * 0.25
            p00 = (math.cos(a0) * r0, math.sin(a0) * r0, z0)
            p01 = (math.cos(a0) * r1, math.sin(a0) * r1, z1)
            p10 = (math.cos(a1) * r0, math.sin(a1) * r0, z0)
            p11 = (math.cos(a1) * r1, math.sin(a1) * r1, z1)
            add_cylinder(bm, p00, p01, 0.055, 0.048, segs=6, mat_idx=1)
            add_cylinder(bm, p01, p11, 0.036, 0.036, segs=6, mat_idx=1)
            add_cylinder(bm, p00, p11, 0.028, 0.028, segs=6, mat_idx=1)
            add_cylinder(bm, p10, p01, 0.028, 0.028, segs=6, mat_idx=1)

    # Twin parabolic microwave broadcast dish drums + FM cross-dipole whip array + neon broadcast rings + red beacon!
    for sx, dz in [(-1.0, 26.8), (1.0, 28.4)]:
        add_cylinder(bm, (sx * 0.55, 0, dz), (sx * 1.25, 0, dz), 0.06, 0.06, segs=8, mat_idx=1)
        add_cylinder(bm, (sx * 1.15, 0, dz), (sx * 1.52, 0, dz), 0.72, 0.82, segs=18, mat_idx=1)
        add_cylinder(bm, (sx * 1.50, 0, dz), (sx * 1.56, 0, dz), 0.76, 0.76, segs=18, mat_idx=5)
    # Glowing cyan-teal pirate FM neon halo rings around mast
    for nz, nr in [(25.8, 0.96), (29.6, 0.64)]:
        add_torus_ring(bm, (0, 0, nz), nr, 0.048, maj_segs=24, min_segs=8, mat_idx=5)
    # 4 horizontal dipole broadcast antenna booms + top red aviation warning beacon at Z=32.0m
    for k in range(4):
        a = k * math.pi * 0.5
        add_cylinder(bm, (0, 0, 30.8), (math.cos(a) * 1.85, math.sin(a) * 1.85, 30.8), 0.032, 0.018, segs=6, mat_idx=1)
    add_cylinder(bm, (0, 0, 31.5), (0, 0, 32.0), 0.09, 0.04, segs=10, mat_idx=1)
    res_b = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.22, matrix=Matrix.Translation((0, 0, 32.05)))
    for f in bm.faces:
        if all(v in set(res_b["verts"]) for v in f.verts):
            f.material_index = 7
            f.smooth = True

    # 4 Catenary-sagged steel guy wires anchoring radio mast down to watch gallery corners!
    for k in range(4):
        a = k * math.pi * 0.5 + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        add_catenary_cable(bm, (ca * 0.38, sa * 0.38, 30.4), (ca * 3.32, sa * 3.32, 18.85), sag=0.45, radius=0.032, mat_idx=1)

    ensure_box_uvs(bm, scale=0.14)
    tower_obj = bmesh_to_object("PirateLighthouseTower", bm, mats, auto_box_uv_scale=None)

    # Separate Rotatable Child Node: Beacon_Rotor (Catadioptric Multi-Ring Brass & Crystal Fresnel Lens!)
    fbm = bmesh.new()
    # Glowing incandescent lamp core
    res_l = bmesh.ops.create_icosphere(fbm, subdivisions=3, radius=0.48)
    for f in fbm.faces:
        f.material_index = 3
        f.smooth = True
    # Brass turntable pedestal & twin opposing catadioptric bullseye Fresnel rings!
    add_cylinder(fbm, (0, 0, -1.15), (0, 0, -0.78), 1.12, 1.05, segs=18, mat_idx=4)
    for sy in (-1.0, 1.0):
        for r_ring, thick in [(0.92, 0.075), (0.66, 0.065), (0.38, 0.055)]:
            add_torus_ring(fbm, (0, sy * 0.88, 0), r_ring, thick, maj_segs=28, min_segs=8, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=4)
        add_cylinder(fbm, (0, sy * 0.82, 0), (0, sy * 0.98, 0), 0.88, 0.72, segs=24, mat_idx=2)
    # 6 brass meridian struts framing the rotating Fresnel drum
    for k in range(6):
        a = 2.0 * math.pi * k / 6.0
        add_cylinder(fbm, (math.cos(a) * 1.02, math.sin(a) * 1.02, -0.82), (math.cos(a) * 1.02, math.sin(a) * 1.02, 0.92), 0.045, 0.045, segs=8, mat_idx=4)
    ensure_box_uvs(fbm, scale=0.8)
    beacon_obj = bmesh_to_object("Beacon_Rotor", fbm, mats, location=(0, 0, 20.75), auto_box_uv_scale=None)
    beacon_obj.parent = tower_obj

    return finalize_and_export_glb([tower_obj, beacon_obj], "pirate_radio_lighthouse_v3.glb", ao_samples=10, ao_dark_floor=0.48)


# ==============================================================================
# 4. CRYO ORBITAL GANTRY UMBILICAL TOWER (cryo_gantry_umbilical_v3.glb — ~8.0m)
# ==============================================================================
def build_cryo_gantry_umbilical():
    clear_scene()
    mat_steel = create_pbr_material("gantry_rusted_steel", preset="rusted_gantry_steel", tex_res=512, normal_strength=1.35)
    mat_hazard = create_pbr_material("gantry_hazard_ochre", preset="volcanic_armor_ochre", tex_res=512, tint=(1.15, 0.98, 0.35), normal_strength=1.1)
    mat_cryo = create_pbr_material("gantry_cryo_pipe", preset="gunmetal_titanium", tex_res=512, tint=(1.85, 1.92, 2.0), normal_strength=0.8)
    mat_valve = create_pbr_material("gantry_valve_red", base_color=(0.82, 0.10, 0.06, 1.0), roughness=0.32, metallic=0.45)
    mat_strip = create_pbr_material("gantry_strip_cyan", base_color=(0.72, 0.94, 1.0, 1.0), roughness=0.12, emission_color=(0.55, 0.88, 1.0), emission_strength=5.5)
    mat_strobe = create_pbr_material("gantry_amber_strobe", base_color=(1.0, 0.52, 0.06, 1.0), roughness=0.15, emission_color=(1.0, 0.48, 0.05), emission_strength=6.5)

    mats = [mat_steel, mat_hazard, mat_cryo, mat_valve, mat_strip, mat_strobe]
    bm = bmesh.new()

    # Heavy bolted concrete/steel plinth pad (0..0.38m)
    add_beveled_box(bm, (0, 0, 0.19), (2.45, 2.45, 0.38), bevel_w=0.05, mat_idx=0)
    add_beveled_box(bm, (0, 0, 0.42), (2.20, 2.20, 0.14), bevel_w=0.03, mat_idx=1)

    # 4 Main riveted lattice steel tower columns + 4 cross-braced structural bays (Z = 0.45..7.95m)
    col_xy = [(-0.88, -0.88), (0.88, -0.88), (0.88, 0.88), (-0.88, 0.88)]
    for cx, cy in col_xy:
        add_beveled_box(bm, (cx, cy, 4.20), (0.20, 0.20, 7.50), bevel_w=0.02, mat_idx=0)
    bay_zs = [0.48, 2.35, 4.22, 6.08, 7.90]
    for bi in range(4):
        z0, z1 = bay_zs[bi], bay_zs[bi + 1]
        for k in range(4):
            p00 = (*col_xy[k], z0)
            p01 = (*col_xy[k], z1)
            p10 = (*col_xy[(k + 1) % 4], z0)
            p11 = (*col_xy[(k + 1) % 4], z1)
            add_cylinder(bm, p01, p11, 0.065, 0.065, segs=8, mat_idx=0)
            add_cylinder(bm, p00, p11, 0.048, 0.048, segs=6, mat_idx=0)
            add_cylinder(bm, p10, p01, 0.048, 0.048, segs=6, mat_idx=0)

    # Two cantilevered perforated steel service catwalk platforms + safety railings + cool cyan strip lights
    for pz, reach in [(4.22, 2.65), (7.05, 3.25)]:
        add_beveled_box(bm, (0.0, reach * 0.5, pz), (1.85, reach + 0.85, 0.16), bevel_w=0.025, mat_idx=0)
        # Hazard nose bumper at swing-arm tip
        add_beveled_box(bm, (0.0, reach + 0.42, pz), (1.88, 0.22, 0.24), bevel_w=0.025, mat_idx=1)
        # Diagonal under-support truss struts
        for sx in (-0.82, 0.82):
            add_cylinder(bm, (sx, 0.85, pz - 1.45), (sx, reach + 0.15, pz - 0.08), 0.075, 0.068, segs=8, mat_idx=0)
            # Handrails along both sides of catwalk
            add_cylinder(bm, (sx, 0.85, pz + 1.05), (sx, reach + 0.35, pz + 1.05), 0.032, 0.032, segs=6, mat_idx=1)
            add_cylinder(bm, (sx, 0.85, pz + 0.55), (sx, reach + 0.35, pz + 0.55), 0.025, 0.025, segs=6, mat_idx=0)
            for py in (1.1, 2.0, reach + 0.32):
                add_cylinder(bm, (sx, py, pz + 0.08), (sx, py, pz + 1.08), 0.028, 0.028, segs=6, mat_idx=0)
        # Cool practical cyan-white LED strip mounted cleanly beneath catwalk deck!
        add_beveled_box(bm, (0.0, reach * 0.55, pz - 0.11), (1.35, 0.12, 0.06), bevel_w=0.01, mat_idx=4)

    # Insulated silver cryogenic LOX pipe manifold + red handwheel valves + catenary-sagged braided hoses!
    for sx in (-0.36, 0.36):
        add_cylinder(bm, (sx, 0.98, 0.45), (sx, 0.98, 7.15), 0.13, 0.13, segs=12, mat_idx=2)
        add_cylinder(bm, (sx, 0.98, 7.15), (sx, 3.45, 7.15), 0.11, 0.11, segs=12, mat_idx=2)
        # Red pressure handwheel valve
        add_torus_ring(bm, (sx, 1.24, 2.35), 0.18, 0.028, maj_segs=16, min_segs=6, rot_euler=(math.pi * 0.5, 0, 0), mat_idx=3)
        # Dramatic catenary-sagged cryo umbilical hoses hanging from upper swing arm!
        add_catenary_cable(bm, (sx, 1.25, 6.88), (sx * 1.15, 3.55, 6.65), sag=0.68, radius=0.068, mat_idx=2)
        add_catenary_cable(bm, (sx * 1.3, 1.15, 4.05), (sx * 1.25, 2.95, 3.88), sag=0.45, radius=0.055, mat_idx=0)

    # Top warning amber beacon cage at Z=8.05m
    add_cylinder(bm, (0, 0, 7.90), (0, 0, 8.22), 0.16, 0.16, segs=12, mat_idx=5)
    add_torus_ring(bm, (0, 0, 8.22), 0.20, 0.028, maj_segs=14, min_segs=6, mat_idx=0)

    ensure_box_uvs(bm, scale=0.32)
    obj = bmesh_to_object("CryoGantryUmbilical", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "cryo_gantry_umbilical_v3.glb", ao_samples=12, ao_dark_floor=0.44)


# ==============================================================================
# 5. MONUMENTAL KRONOS MEGA-PYLON (kronos_mega_pylon.glb — ~22.0m tall)
# ==============================================================================
def build_kronos_mega_pylon():
    clear_scene()
    mat_steel = create_pbr_material("pylon_brutalist_steel", preset="rusted_gantry_steel", tex_res=512, tint=(0.75, 0.80, 0.88), normal_strength=1.35)
    mat_dark = create_pbr_material("pylon_dark_titanium", preset="gunmetal_titanium", tex_res=512, normal_strength=1.2)
    mat_hazard = create_pbr_material("pylon_hazard_amber", preset="volcanic_armor_ochre", tex_res=512, tint=(1.15, 0.92, 0.35), normal_strength=1.0)
    mat_cyan = create_pbr_material("pylon_neon_cyan", base_color=(0.14, 0.96, 1.0, 1.0), roughness=0.12, emission_color=(0.10, 0.92, 1.0), emission_strength=6.5)
    mat_amber = create_pbr_material("pylon_neon_amber", base_color=(1.0, 0.56, 0.12, 1.0), roughness=0.14, emission_color=(1.0, 0.52, 0.08), emission_strength=6.0)

    mats = [mat_steel, mat_dark, mat_hazard, mat_cyan, mat_amber]
    bm = bmesh.new()

    # Splayed brutalist steel-and-armor concrete base pier (Z = 0..3.6m)
    add_beveled_box(bm, (0, 0, 0.65), (4.8, 3.8, 1.3), bevel_w=0.12, mat_idx=1)
    add_beveled_box(bm, (0, 0, 1.48), (4.4, 3.4, 0.38), bevel_w=0.06, mat_idx=2)
    for sx in (-1.0, 1.0):
        # Twin angled monumental A-frame main box girders rising from base to 19.5m
        add_cylinder(bm, (sx * 1.85, -0.95, 1.2), (sx * 1.10, -0.55, 19.8), 0.34, 0.26, segs=8, mat_idx=0)
        add_cylinder(bm, (sx * 1.85,  0.95, 1.2), (sx * 1.10,  0.55, 19.8), 0.34, 0.26, segs=8, mat_idx=0)
        # Vertical practical neon cyan accent light blade running up the outer spine!
        add_beveled_box(bm, (sx * 1.56, 0.0, 10.6), (0.14, 0.24, 15.6), bevel_w=0.02, mat_idx=3, rot_euler=(0, sx * 0.04, 0))

    # 6 heavy horizontal cross-girders & X-bracing diagonals up the 20m pylon
    for bi in range(6):
        t0, t1 = bi / 6.0, (bi + 1) / 6.0
        z0, z1 = 1.6 + t0 * 18.0, 1.6 + t1 * 18.0
        x0, x1 = 1.80 - t0 * 0.70, 1.80 - t1 * 0.70
        y0, y1 = 0.92 - t0 * 0.36, 0.92 - t1 * 0.36
        for sy in (-1.0, 1.0):
            add_cylinder(bm, (-x1, sy * y1, z1), (x1, sy * y1, z1), 0.14, 0.14, segs=6, mat_idx=1)
            add_cylinder(bm, (-x0, sy * y0, z0), (x1, sy * y1, z1), 0.09, 0.09, segs=6, mat_idx=0)
            add_cylinder(bm, ( x0, sy * y0, z0), (-x1, sy * y1, z1), 0.09, 0.09, segs=6, mat_idx=0)

    # Monumental Cantilevered Stadium Floodlight & Sound-Array Truss Boom at Z = 18.5..21.8m!
    add_beveled_box(bm, (0.0, 2.2, 19.6), (3.4, 7.6, 1.45), bevel_w=0.14, mat_idx=1)
    add_beveled_box(bm, (0.0, 5.8, 19.6), (3.6, 0.45, 1.55), bevel_w=0.06, mat_idx=2)
    # 4 massive angled stadium floodlight banks glowing amber & cyan across the front edge
    for lx in (-1.25, -0.42, 0.42, 1.25):
        add_beveled_box(bm, (lx, 5.95, 18.95), (0.68, 0.48, 0.82), bevel_w=0.05, mat_idx=1, rot_euler=(0.45, 0, 0))
        add_beveled_box(bm, (lx, 6.12, 18.82), (0.56, 0.14, 0.66), bevel_w=0.02, mat_idx=4 if abs(lx) > 0.8 else 3, rot_euler=(0.45, 0, 0))
    # Back-stay catenary tension cables supporting cantilevered boom!
    for sx in (-1.2, 1.2):
        add_catenary_cable(bm, (sx, -0.55, 22.0), (sx, 5.6, 20.3), sag=0.28, radius=0.065, mat_idx=1)
        add_cylinder(bm, (sx, -0.55, 19.6), (sx, -0.55, 22.2), 0.22, 0.12, segs=8, mat_idx=0)

    ensure_box_uvs(bm, scale=0.18)
    obj = bmesh_to_object("KronosMegaPylon", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "kronos_mega_pylon.glb", ao_samples=10, ao_dark_floor=0.44)


# ==============================================================================
# 6. STEINWAY CONCERT GRAND PIANO (concert_grand_piano_v3.glb — Piano_Lid)
# ==============================================================================
def build_concert_grand_piano():
    clear_scene()
    mat_lacq = create_pbr_material("piano_obsidian_lacquer", preset="piano_obsidian_lacquer", tex_res=512, normal_strength=0.2, coat_weight=1.0, coat_roughness=0.03)
    mat_spruce = create_pbr_material("piano_spruce_soundboard", preset="spruce_soundboard", tex_res=512, normal_strength=0.8)
    mat_harp = create_pbr_material("piano_gold_harp", preset="brushed_engraved_brass", tex_res=512, tint=(1.15, 1.02, 0.72), normal_strength=0.9, coat_weight=0.45)
    mat_ivory = create_pbr_material("piano_ivory_keys", base_color=(0.97, 0.95, 0.90, 1.0), roughness=0.14, coat_weight=0.75)
    mat_ebony = create_pbr_material("piano_ebony_keys", base_color=(0.025, 0.025, 0.030, 1.0), roughness=0.18, coat_weight=0.6)
    mat_felt = create_pbr_material("piano_crimson_felt", base_color=(0.62, 0.04, 0.05, 1.0), roughness=0.92)

    mats = [mat_lacq, mat_spruce, mat_harp, mat_ivory, mat_ebony, mat_felt]

    # Sinuous Concert Grand Rim Contour (2D XY outline: keys at -Y, tail sweeping to +Y)
    # Width ~ 1.54m (x in [-0.77, +0.77]), Length ~ 2.45m (y in [-0.95, +1.50])
    rim_2d = [
        (-0.77, -0.68), (-0.77,  0.30), (-0.76,  0.95), (-0.64,  1.32),
        (-0.34,  1.50), ( 0.04,  1.48), ( 0.34,  1.30), ( 0.44,  0.92),
        ( 0.46,  0.52), ( 0.58,  0.18), ( 0.74, -0.18), ( 0.77, -0.68),
    ]
    bm = bmesh.new()

    def extrude_rim_contour(target_bm, z0, z1, scale_xy=1.0, mat_side=0, mat_top=0, hollow_top=False):
        n = len(rim_2d)
        bot_v = [target_bm.verts.new((x * scale_xy, y * scale_xy, z0)) for x, y in rim_2d]
        top_v = [target_bm.verts.new((x * scale_xy, y * scale_xy, z1)) for x, y in rim_2d]
        for i in range(n):
            inext = (i + 1) % n
            f = target_bm.faces.new((bot_v[i], bot_v[inext], top_v[inext], top_v[i]))
            f.material_index = mat_side
            f.smooth = True
        fb = target_bm.faces.new(list(reversed(bot_v)))
        fb.material_index = mat_side
        if not hollow_top:
            ft = target_bm.faces.new(top_v)
            ft.material_index = mat_top
        return bot_v, top_v

    # Main mirror-lacquer outer body (Z = 0.68..1.00m) + golden Sitka spruce soundboard inside
    extrude_rim_contour(bm, 0.68, 0.99, scale_xy=1.00, mat_side=0, mat_top=1)
    # Recessed inner lacquer rim lip framing the soundboard & gold harp!
    extrude_rim_contour(bm, 0.98, 1.03, scale_xy=0.99, mat_side=0, mat_top=0, hollow_top=True)
    # Gleaming cast-iron gold harp plate + cross-strung brass/steel strings + crimson felt rail!
    extrude_rim_contour(bm, 0.99, 1.015, scale_xy=0.90, mat_side=2, mat_top=2)
    for k in range(22):
        tx = -0.62 + k * 0.056
        y_end = 1.32 - max(0.0, (tx + 0.35) * 0.82)
        add_cylinder(bm, (tx, -0.48, 1.022), (tx * 0.72, y_end, 1.022), 0.004, 0.004, segs=4, mat_idx=2)
    add_beveled_box(bm, (0.0, -0.45, 1.032), (1.36, 0.06, 0.025), bevel_w=0.005, mat_idx=5)

    # Keybed console extending to y = -0.98m + cheek blocks + 52 white ivory + 36 black ebony keys (88 total)!
    add_beveled_box(bm, (0.0, -0.80, 0.72), (1.54, 0.38, 0.14), bevel_w=0.015, mat_idx=0)
    for sx in (-0.72, 0.72):
        add_beveled_box(bm, (sx, -0.82, 0.84), (0.10, 0.34, 0.14), bevel_w=0.015, mat_idx=0)
    # Red keybed nameboard felt strip
    add_beveled_box(bm, (0.0, -0.71, 0.81), (1.28, 0.02, 0.02), bevel_w=0.003, mat_idx=5)
    # 52 White Ivory Keys + 36 Black Ebony Sharps (exact octave pattern!)
    white_w = 1.26 / 52.0
    for k in range(52):
        kx = -0.63 + (k + 0.5) * white_w
        add_beveled_box(bm, (kx, -0.84, 0.798), (white_w * 0.88, 0.24, 0.024), bevel_w=0.002, bevel_segs=1, mat_idx=3)
        note_in_oct = k % 7
        if note_in_oct in (0, 1, 3, 4, 5) and k < 51:
            add_beveled_box(bm, (kx + white_w * 0.5, -0.78, 0.816), (white_w * 0.56, 0.15, 0.024), bevel_w=0.002, bevel_segs=1, mat_idx=4)

    # Intricate open-fretwork music desk above keybed
    add_beveled_box(bm, (0.0, -0.58, 1.09), (0.86, 0.025, 0.24), bevel_w=0.006, mat_idx=0, rot_euler=(0.30, 0, 0))
    add_beveled_box(bm, (0.0, -0.62, 0.99), (0.90, 0.08, 0.022), bevel_w=0.005, mat_idx=0)

    # 3 Sculpted turned grand legs with brass casters flush at Z=0 + central 3-pedal brass lyre!
    for lx, ly in [(-0.66, -0.68), (0.66, -0.68), (-0.18, 1.24)]:
        leg_p = [(0.028, 0.00), (0.042, 0.06), (0.036, 0.12), (0.056, 0.52), (0.072, 0.68)]
        add_lathe(bm, leg_p, segs=12, center=(lx, ly, 0.0), mat_idx=0)
        add_cylinder(bm, (lx, ly, 0.00), (lx, ly, 0.07), 0.040, 0.040, segs=10, mat_idx=2)
    # Pedal lyre assembly
    add_beveled_box(bm, (0.0, -0.44, 0.11), (0.28, 0.10, 0.08), bevel_w=0.015, mat_idx=0)
    for sx in (-0.10, 0.10):
        add_cylinder(bm, (sx, -0.44, 0.14), (sx, -0.44, 0.68), 0.022, 0.022, segs=8, mat_idx=0)
        add_cylinder(bm, (sx * 0.5, -0.44, 0.14), (sx * 0.5, -0.44, 0.68), 0.010, 0.010, segs=6, mat_idx=2)
    for px in (-0.08, 0.0, 0.08):
        add_beveled_box(bm, (px, -0.52, 0.09), (0.034, 0.16, 0.018), bevel_w=0.004, mat_idx=2)

    # Slender brass lid prop stick rising from right inner rim to hold Piano_Lid open at 32 deg!
    add_cylinder(bm, (0.66, 0.02, 1.00), (0.44, 0.02, 1.62), 0.014, 0.012, segs=8, mat_idx=2)

    ensure_box_uvs(bm, scale=0.8)
    body_obj = bmesh_to_object("ConcertGrandBody", bm, mats, auto_box_uv_scale=None)

    # Separate Hinged Child Node: Piano_Lid (pivoted cleanly along port rim hinge at x=-0.76, z=1.01!)
    lbm = bmesh.new()
    n = len(rim_2d)
    # Shift rim coords relative to hinge x = -0.76
    bot_v = [lbm.verts.new((x + 0.76, y, 0.0)) for x, y in rim_2d]
    top_v = [lbm.verts.new((x + 0.76, y, 0.036)) for x, y in rim_2d]
    for i in range(n):
        inext = (i + 1) % n
        f = lbm.faces.new((bot_v[i], bot_v[inext], top_v[inext], top_v[i]))
        f.material_index = 0
        f.smooth = True
    lbm.faces.new(list(reversed(bot_v))).material_index = 0
    lbm.faces.new(top_v).material_index = 0
    ensure_box_uvs(lbm, scale=0.7)
    lid_obj = bmesh_to_object("Piano_Lid", lbm, mats, location=(-0.76, 0.0, 1.01), auto_box_uv_scale=None)
    lid_obj.rotation_euler = Euler((0.0, -math.radians(31.0), 0.0), "XYZ")
    lid_obj.parent = body_obj

    return finalize_and_export_glb([body_obj, lid_obj], "concert_grand_piano_v3.glb", ao_samples=12, ao_dark_floor=0.52)


# ==============================================================================
# 7. CARVED KYOTO SHINTO TORII GATE (torii_gate_v3.glb — ~5.6m tall)
# ==============================================================================
def build_torii_gate():
    clear_scene()
    mat_verm = create_pbr_material("torii_vermilion_lacquer", preset="vermilion_lacquer_wood", tex_res=512, normal_strength=1.2)
    mat_cap = create_pbr_material("torii_dark_copper_cap", preset="verdigris_copper", tex_res=512, tint=(0.45, 0.48, 0.46), normal_strength=1.1)
    mat_stone = create_pbr_material("torii_mossy_granite", preset="mossy_granite", tex_res=512, normal_strength=1.35)
    mat_gold = create_pbr_material("torii_bronze_gold", preset="brushed_engraved_brass", tex_res=512, normal_strength=1.0)

    mats = [mat_verm, mat_cap, mat_stone, mat_gold]
    bm = bmesh.new()

    # 1. Twin subtly inward-canted Hinoki Pillars + Mossy Octagonal Granite Kamebara Bases + Bronze Collars
    for sx in (-1.0, 1.0):
        # Stepped mossy granite base
        add_lathe(bm, [(0.48, 0.0), (0.44, 0.28), (0.36, 0.62), (0.32, 0.72)], segs=8, center=(sx * 1.98, 0, 0), mat_idx=2)
        # Patinated bronze lower collar sleeve (nemaki)
        add_cylinder(bm, (sx * 1.98, 0, 0.66), (sx * 1.95, 0, 1.38), 0.295, 0.280, segs=18, mat_idx=3)
        # Tapered slightly canted vermilion hinoki pillar rising to Z = 4.92m
        add_cylinder(bm, (sx * 1.95, 0, 1.32), (sx * 1.82, 0, 4.92), 0.265, 0.225, segs=20, mat_idx=0)
        # Upper bronze capital ring (daiwa)
        add_torus_ring(bm, (sx * 1.82, 0, 4.86), 0.255, 0.048, maj_segs=20, min_segs=8, mat_idx=1)

    # 2. Lower Tie Beam (Nuki) + Wedged Kusabi Joinery Blocks + Central Gakuzuka Plaque Tablet!
    add_beveled_box(bm, (0.0, 0.0, 3.92), (5.25, 0.22, 0.34), bevel_w=0.025, mat_idx=0)
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * 1.86, 0.0, 3.92), (0.58, 0.32, 0.42), bevel_w=0.025, mat_idx=1)
    # Ornate carved Gakuzuka central name tablet framed in bronze
    add_beveled_box(bm, (0.0, 0.0, 4.44), (0.68, 0.16, 0.88), bevel_w=0.025, mat_idx=1)
    add_beveled_box(bm, (0.0, 0.0, 4.44), (0.54, 0.19, 0.72), bevel_w=0.015, mat_idx=3)

    # 3. Sweeping Double-Curved Upturned Myojin Kasagi & Shimaki Upper Lintel!
    n_k = 19
    kasagi_w = 6.35
    for layer_idx, (z_off, h_l, d_l, mat_l) in enumerate([
        (4.92, 0.24, 0.38, 0),  # Vermilion shimaki under-lintel
        (5.16, 0.32, 0.56, 1),  # Dark patinated copper kasagi swept roof lintel!
    ]):
        secs = []
        for i in range(n_k):
            u = (i / (n_k - 1)) * 2.0 - 1.0  # -1..+1
            x = u * (kasagi_w * 0.5) * (1.0 if layer_idx == 1 else 0.91)
            # Graceful upward Japanese sorimashi curve at ends!
            z_curve = z_off + 0.56 * (abs(u) ** 2.45)
            flare = 1.0 + 0.22 * (abs(u) ** 2.0)
            hw = d_l * 0.5 * flare
            hh = h_l * 0.5 * (1.0 + 0.15 * abs(u))
            # Pentagonal eaves profile
            secs.append([
                Vector((x, -hw * 0.82, z_curve - hh)),
                Vector((x,  hw * 0.82, z_curve - hh)),
                Vector((x,  hw,        z_curve + hh * 0.55)),
                Vector((x,  0.0,       z_curve + hh * 1.15)),
                Vector((x, -hw,        z_curve + hh * 0.55)),
            ])
        # Loft along X
        rings = [[bm.verts.new(p) for p in s] for s in secs]
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for j in range(5):
                jn = (j + 1) % 5
                f = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
                f.material_index = mat_l
                f.smooth = False
        bm.faces.new(list(reversed(rings[0]))).material_index = 3  # Gold end-cap medallions!
        bm.faces.new(rings[-1]).material_index = 3

    ensure_box_uvs(bm, scale=0.45)
    obj = bmesh_to_object("ShintoToriiGate", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "torii_gate_v3.glb", ao_samples=14, ao_dark_floor=0.48)


# ==============================================================================
# 8. MOSSY CARVED KASUGA STONE LANTERN (kasuga_lantern_v3.glb — ~2.35m tall)
# ==============================================================================
def build_kasuga_lantern():
    clear_scene()
    mat_granite = create_pbr_material("kasuga_mossy_granite", preset="mossy_granite", tex_res=512, normal_strength=1.4)
    mat_moss = create_pbr_material("kasuga_velvet_moss", preset="velvet_moss", tex_res=512, normal_strength=1.45)
    mat_flame = create_pbr_material("kasuga_warm_flame", base_color=(1.0, 0.78, 0.34, 1.0), roughness=0.2, emission_color=(1.0, 0.72, 0.24), emission_strength=6.2)

    mats = [mat_granite, mat_moss, mat_flame]
    bm = bmesh.new()

    # 1. Stepped Hexagonal Lotus Base (Kiso: 0..0.44m)
    add_lathe(bm, [(0.44, 0.0), (0.42, 0.16), (0.36, 0.26), (0.30, 0.38), (0.22, 0.44)], segs=6, center=(0, 0, 0), mat_idx=0)
    # 2. Tapered Stone Shaft (Sao: 0.44..1.28m) with central carved Fushi ring
    add_lathe(bm, [(0.16, 0.44), (0.145, 0.78), (0.175, 0.84), (0.175, 0.90), (0.140, 0.96), (0.155, 1.28)], segs=16, center=(0, 0, 0), mat_idx=0)
    # 3. Carved Hexagonal Middle Platform (Chudai: 1.28..1.52m)
    add_lathe(bm, [(0.16, 1.28), (0.28, 1.38), (0.38, 1.46), (0.38, 1.54), (0.32, 1.56)], segs=6, center=(0, 0, 0), mat_idx=0)

    # 4. Pierced Hexagonal Firebox (Hibukuro: 1.54..1.92m) with 6 corner pillars + glowing warm flame core!
    for k in range(6):
        a = 2.0 * math.pi * k / 6.0
        add_cylinder(bm, (math.cos(a) * 0.24, math.sin(a) * 0.24, 1.54), (math.cos(a) * 0.24, math.sin(a) * 0.24, 1.94), 0.038, 0.036, segs=6, mat_idx=0)
    # Glowing translucent shoji-paper/candle core inside firebox
    add_cylinder(bm, (0, 0, 1.57), (0, 0, 1.90), 0.16, 0.15, segs=6, mat_idx=2)

    # 5. Sweeping Hexagonal Pagoda Roof (Kasa: 1.92..2.22m) + 6 Curled Warabite Corner Scrolls + Hoju Finial!
    add_lathe(bm, [(0.34, 1.92), (0.56, 1.96), (0.52, 2.02), (0.34, 2.12), (0.16, 2.22)], segs=6, center=(0, 0, 0), mat_idx=0)
    for k in range(6):
        a = 2.0 * math.pi * k / 6.0
        ca, sa = math.cos(a), math.sin(a)
        # Curled warabite corner scroll at each eave point
        wpts = [
            Vector((ca * 0.44, sa * 0.44, 1.97)),
            Vector((ca * 0.56, sa * 0.56, 1.96)),
            Vector((ca * 0.60, sa * 0.60, 2.04)),
            Vector((ca * 0.54, sa * 0.54, 2.07)),
        ]
        add_tube_along_curve(bm, wpts, [0.042, 0.036, 0.030, 0.024], segs=7, mat_idx=0)
    # Sacred lotus-bud Hoju jewel finial (2.22..2.42m)
    add_lathe(bm, [(0.15, 2.20), (0.11, 2.24), (0.13, 2.30), (0.08, 2.37), (0.006, 2.44)], segs=12, center=(0, 0, 0), mat_idx=0)

    # 6. Lush Velvet Cushion-Moss Patches draped naturally over pagoda eaves & base ledges!
    for mx, my, mz, rx, ry, rz in [
        (0.24, 0.18, 2.06, 0.16, 0.12, 0.045),
        (-0.26, 0.14, 2.05, 0.15, 0.11, 0.042),
        (0.05, -0.32, 2.03, 0.14, 0.11, 0.040),
        (0.28, -0.15, 0.24, 0.13, 0.10, 0.045),
        (-0.24, 0.22, 0.20, 0.14, 0.11, 0.048),
    ]:
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0, matrix=Matrix.Translation((mx, my, mz)) @ Matrix.Diagonal((rx, ry, rz, 1.0)))
        ms = set(res["verts"])
        for f in bm.faces:
            if all(v in ms for v in f.verts):
                f.material_index = 1
                f.smooth = True

    ensure_box_uvs(bm, scale=1.2)
    obj = bmesh_to_object("KasugaStoneLantern", bm, mats, auto_box_uv_scale=None)
    return finalize_and_export_glb([obj], "kasuga_lantern_v3.glb", ao_samples=14, ao_dark_floor=0.46)


# ==============================================================================
# MAIN RUNNER
# ==============================================================================
BUILDERS = [
    ("armillary",  "celestial_armillary_v3.glb",     build_celestial_armillary,     (1.00, 0.78, 0.36)),
    ("orrery",     "harmonic_orrery_rings.glb",      build_harmonic_orrery_rings,   (0.38, 0.85, 1.00)),
    ("lighthouse", "pirate_radio_lighthouse_v3.glb", build_pirate_radio_lighthouse, (0.24, 0.96, 0.88)),
    ("gantry",     "cryo_gantry_umbilical_v3.glb",   build_cryo_gantry_umbilical,   (0.55, 0.84, 1.00)),
    ("pylon",      "kronos_mega_pylon.glb",          build_kronos_mega_pylon,       (0.22, 0.92, 1.00)),
    ("piano",      "concert_grand_piano_v3.glb",     build_concert_grand_piano,     (0.68, 0.82, 1.00)),
    ("torii",      "torii_gate_v3.glb",              build_torii_gate,              (1.00, 0.62, 0.38)),
    ("kasuga",     "kasuga_lantern_v3.glb",          build_kasuga_lantern,          (1.00, 0.76, 0.44)),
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
            tile_png = os.path.join(PREVIEW_DIR, f"tile_arch_{key}.png")
            render_glb_thumbnail(
                os.path.join(CRAFT_MODELS_DIR, fname),
                tile_png,
                res_x=560,
                res_y=420,
                samples=opts["samples"],
                azim_deg=36.0 if key != "piano" else 142.0,
                elev_deg=20.0 if key != "lighthouse" else 14.0,
                accent_rgb=rim_rgb,
            )
            tiles.append(tile_png)

    if manifest_updates:
        update_manifest(manifest_updates)

    if tiles and not opts["no_render"]:
        sheet_out = os.path.join(PREVIEW_DIR, "craft_v3_sheet_arch.png")
        stitch_contact_sheet(tiles, cols=4, out_png=sheet_out)


if __name__ == "__main__":
    main()
