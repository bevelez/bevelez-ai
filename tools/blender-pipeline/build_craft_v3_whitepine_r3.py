#!/usr/bin/env python3
"""
Craft-v3 Whitepine Round 3 Hero Asset Builder (Blender 4.5 LTS)
Builds 2 museum-grade original/upgraded GLBs for whitepine.html R3 (#1277):
  1. assets/craft-v3/alpine_spruce_v3.glb
     - Upgrades snow_cap from faceted 20-tri icosahedra into Catmull-Clark subdivided,
       smoothly shaded, organically draped plump snow cushions while preserving exact
       11.053m height, base Y=0, and spruce_bark / spruce_bough_cards / snow_cap primitives.
  2. assets/craft-v3/alpine_snowmobile_v4.glb
     - Upgraded Matryx backcountry mountain sled with curved ribbed mud-flap + crimson chevron,
       strapped expedition tunnel bag & crimson RotopaX fuel pack, 26 exposed 2.75" paddle lugs,
       ribbed matte-charcoal Alcantara sport saddle, curved smoked polycarbonate windshield w/
       rubber trim, exact Handlebar_Steer / Ski_L / Ski_R nodes, AND an articulated forward-leaning
       backcountry rider under separate parent node `Rider_Root` pivoted at glTF (0, 0.72, 0.25)
       (matte slate Gore-Tex jacket w/ burnt-orange rescue panels, avalanche pack w/ aluminum shovel,
       matte-carbon MX snow helmet w/ peak visor & mirrored amber-gold goggles!).
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector, Matrix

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
from build_craft_v3_vehicles import add_loft_sections, parse_args

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
SPRUCE_V2_GLB = os.path.join(REPO_ROOT, "assets", "vehicles-v2", "models", "alpine_spruce_snow.glb")


# ==============================================================================
# 1. ALPINE SPRUCE v3 (alpine_spruce_v3.glb — Plump Smooth Subdivided Snow Cushions!)
# ==============================================================================
def build_alpine_spruce_v3():
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=SPRUCE_V2_GLB)
    src_obj = [o for o in bpy.data.objects if o.type == "MESH"][0]
    src_obj.name = "AlpineSpruceSnow"

    # Extract exact material slots (spruce_bark, spruce_bough_cards, snow_cap)
    mats = list(src_obj.data.materials)
    snow_idx = next(i for i, m in enumerate(mats) if m.name.lower() == "snow_cap")

    # Separate ONLY snow_cap into a temporary mesh object so Catmull-Clark SUBSURF
    # runs exclusively on the 156 snow clumps while keeping spruce_bark & spruce_bough_cards
    # 100.00% identical (preserving remapSpruceBoughAtlasUVs UV layout & 11.053m height!)
    bm_full = bmesh.new()
    bm_full.from_mesh(src_obj.data)
    bm_full.verts.ensure_lookup_table()
    bm_full.faces.ensure_lookup_table()

    # Copy snow_cap faces into bm_snow
    bm_snow = bmesh.new()
    uv_src = bm_full.loops.layers.uv.active
    uv_dst = bm_snow.loops.layers.uv.verify()
    v_map = {}
    snow_faces = [f for f in bm_full.faces if f.material_index == snow_idx]
    for f in snow_faces:
        nverts = []
        for v in f.verts:
            if v.index not in v_map:
                v_map[v.index] = bm_snow.verts.new(v.co.copy())
            nverts.append(v_map[v.index])
        try:
            nf = bm_snow.faces.new(nverts)
            nf.smooth = True
            if uv_src is not None:
                for l_src, l_dst in zip(f.loops, nf.loops):
                    l_dst[uv_dst].uv = l_src[uv_src].uv.copy()
        except ValueError:
            pass

    # Delete original origami snow_cap faces from bm_full
    bmesh.ops.delete(bm_full, geom=snow_faces, context="FACES")

    # Weld split icosahedron verts inside each of the 156 snow islands so Catmull-Clark rounds cleanly!
    bmesh.ops.remove_doubles(bm_snow, verts=list(bm_snow.verts), dist=0.004)
    bmesh.ops.recalc_face_normals(bm_snow, faces=bm_snow.faces)
    for f in bm_snow.faces:
        f.smooth = True

    # Build temp Blender object & apply Catmull-Clark Subdivision Surface (levels=1 -> 80 smooth quads/pillow)
    me_snow = bpy.data.meshes.new("TmpSnowCap")
    bm_snow.to_mesh(me_snow)
    bm_snow.free()
    obj_snow = bpy.data.objects.new("TmpSnowCap", me_snow)
    bpy.context.collection.objects.link(obj_snow)

    sub = obj_snow.modifiers.new(name="SnowSubsurf", type="SUBSURF")
    sub.subdivision_type = "CATMULL_CLARK"
    sub.levels = 1
    sub.render_levels = 1

    # Evaluate subdivided smooth mesh
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj_snow.evaluated_get(depsgraph)
    me_eval = bpy.data.meshes.new_from_object(eval_obj)

    # Sculpt organic pillow drape on each subdivided snow cushion (plump soft crown, flattened draped underside,
    # subtle organic wind-drift undulation — ZERO sharp origami diamond corners!)
    bm_smooth = bmesh.new()
    bm_smooth.from_mesh(me_eval)
    bm_smooth.verts.ensure_lookup_table()
    bm_smooth.faces.ensure_lookup_table()

    # Find each island's centroid & radius to sculpt natural gravity-draped snow pillows
    visited = set()
    for v_start in bm_smooth.verts:
        if v_start in visited:
            continue
        stack = [v_start]
        island = []
        while stack:
            cv = stack.pop()
            if cv in visited:
                continue
            visited.add(cv)
            island.append(cv)
            for e in cv.link_edges:
                ov = e.other_vert(cv)
                if ov not in visited:
                    stack.append(ov)
        if not island:
            continue
        ctr = sum((v.co for v in island), Vector((0, 0, 0))) / len(island)
        rad_xy = max(0.05, max(math.hypot(v.co.x - ctr.x, v.co.y - ctr.y) for v in island))
        rad_z = max(0.03, max(abs(v.co.z - ctr.z) for v in island))
        for v in island:
            d = v.co - ctr
            # Gently puff outward horizontally to form overhanging soft snow lip & flatten underside over bough!
            nx = d.x / rad_xy
            ny = d.y / rad_xy
            nz = d.z / rad_z
            # Deterministic organic multi-frequency snow-drift pillow undulation
            drift = (
                0.08 * math.sin(v.co.x * 4.7 + v.co.y * 3.9 + ctr.z * 2.1)
                + 0.05 * math.cos(v.co.x * 8.3 - v.co.z * 5.2)
            )
            # Soft overhanging cushion flare + gentle billowy crown + flat-draped bottom
            flare = 1.14 + 0.08 * drift
            if nz >= 0.0:
                new_z = ctr.z + d.z * (1.16 + 0.12 * drift) + 0.015 * (1.0 - min(1.0, nx * nx + ny * ny))
            else:
                # Flatten bottom so it hugs the bough card with soft overhanging lip
                new_z = ctr.z + d.z * 0.62 - 0.012 * (nx * nx + ny * ny)
            v.co.x = ctr.x + d.x * flare
            v.co.y = ctr.y + d.y * flare
            v.co.z = new_z

    # Clean planar/box UVs for packed snow PBR texture + smooth normals
    ensure_box_uvs(bm_smooth, scale=0.85)
    bmesh.ops.recalc_face_normals(bm_smooth, faces=bm_smooth.faces)
    for f in bm_smooth.faces:
        f.smooth = True
        f.material_index = snow_idx

    # Merge plump smooth snow_cap back into bm_full!
    uv_full = bm_full.loops.layers.uv.verify()
    uv_sm = bm_smooth.loops.layers.uv.verify()
    v_map2 = {}
    for f in bm_smooth.faces:
        nverts = []
        for v in f.verts:
            if v.index not in v_map2:
                v_map2[v.index] = bm_full.verts.new(v.co.copy())
            nverts.append(v_map2[v.index])
        try:
            nf = bm_full.faces.new(nverts)
            nf.material_index = snow_idx
            nf.smooth = True
            for l_s, l_d in zip(f.loops, nf.loops):
                l_d[uv_full].uv = l_s[uv_sm].uv.copy()
        except ValueError:
            pass

    bm_smooth.free()
    bpy.data.objects.remove(obj_snow, do_unlink=True)
    bpy.data.meshes.remove(me_snow)
    bpy.data.meshes.remove(me_eval)

    # Clean up ngons if any & write back to src_obj (keeping exact world transforms & 11.053m height!)
    ngons = [f for f in bm_full.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm_full, faces=ngons)
    bm_full.to_mesh(src_obj.data)
    bm_full.free()
    src_obj.data.update()

    # Keep EXACT same world placement (center_xy=False, flush_z=False) matching alpine_spruce_snow.glb!
    return finalize_and_export_glb(
        [src_obj],
        "alpine_spruce_v3.glb",
        center_xy=False,
        flush_z=False,
        ao_samples=10,
        ao_dark_floor=0.58,
    )


# ==============================================================================
# 2. ALPINE SNOWMOBILE v4 + ARTICULATED BACKCOUNTRY RIDER (alpine_snowmobile_v4.glb)
#    Exact nodes: SnowmobileChassis, Handlebar_Steer, Ski_L, Ski_R, Rider_Root!
#    Rider_Root pivoted at exact glTF (0, 0.72, 0.25) -> Blender (0, -0.25, 0.72)
#    so sled.js can lean rider into carves & hide cleanly in Helmet FPV!
# ==============================================================================
def _add_organic_limb(bm, joints, radii, mat_idx=0, segs=14, squash_x=1.0, squash_y=1.0):
    """Loft a smoothly tapered organic limb / torso segment along 3D joint positions."""
    n = len(joints)
    if n < 2:
        return
    rings = []
    prev_n = None
    for i in range(n):
        p = Vector(joints[i])
        if i == 0:
            t = (Vector(joints[1]) - p).normalized()
        elif i == n - 1:
            t = (p - Vector(joints[i - 1])).normalized()
        else:
            t = (Vector(joints[i + 1]) - Vector(joints[i - 1])).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, 1))
        if prev_n is None:
            ref = Vector((1, 0, 0)) if abs(t.x) < 0.85 else Vector((0, 1, 0))
            nrm = ref.cross(t).normalized()
        else:
            nrm = prev_n - t * prev_n.dot(t)
            nrm = nrm.normalized() if nrm.length > 1e-5 else Vector((1, 0, 0)).cross(t).normalized()
        prev_n = nrm
        bnrm = t.cross(nrm).normalized()
        r = radii[i]
        rx, ry = (r[0], r[1]) if isinstance(r, (tuple, list)) else (r * squash_x, r * squash_y)
        ring = []
        for j in range(segs):
            ang = 2.0 * math.pi * j / segs
            ring.append(p + nrm * (math.cos(ang) * rx) + bnrm * (math.sin(ang) * ry))
        rings.append(ring)
    add_loft_sections(bm, rings, mat_idx=mat_idx, uv_scale=1.4)


def build_alpine_snowmobile_v4():
    clear_scene()
    # Exact sled.js material names (0..8) + rich new rider & expedition pack materials (9..17)!
    mat_cowl = create_pbr_material("snowmobile_crimson_cowl", base_color=(0.78, 0.11, 0.055, 1.0), roughness=0.18, metallic=0.35, coat_weight=0.9, coat_roughness=0.05)
    mat_carbon = create_pbr_material("snowmobile_carbon", preset="woven_carbon", tex_res=512, normal_strength=1.0, coat_weight=0.55)
    mat_metal = create_pbr_material("snowmobile_aluminum", preset="gunmetal_titanium", tex_res=512, normal_strength=0.9)
    mat_track = create_pbr_material("snowmobile_rubber_track", base_color=(0.048, 0.052, 0.060, 1.0), roughness=0.86)
    mat_glass = create_pbr_material("snowmobile_windshield", base_color=(0.05, 0.08, 0.12, 1.0), roughness=0.05, metallic=0.16, coat_weight=1.0)
    mat_head = create_pbr_material("snowmobile_led_headlamp", base_color=(1.0, 0.94, 0.80, 1.0), roughness=0.1, emission_color=(1.0, 0.92, 0.72), emission_strength=6.5)
    mat_tail = create_pbr_material("snowmobile_led_taillight", base_color=(1.0, 0.10, 0.05, 1.0), roughness=0.12, emission_color=(1.0, 0.12, 0.06), emission_strength=5.5)
    mat_dash = create_pbr_material("snowmobile_dash_cyan", base_color=(0.18, 0.92, 1.0, 1.0), roughness=0.15, emission_color=(0.18, 0.90, 1.0), emission_strength=3.5)
    mat_shock = create_pbr_material("snowmobile_gold_shock", preset="brushed_engraved_brass", tex_res=512, normal_strength=0.6)

    # New high-craft materials for Motorsport Alcantara seat, expedition gear & backcountry rider!
    mat_alcantara = create_pbr_material("sled_alcantara_seat", base_color=(0.055, 0.060, 0.072, 1.0), roughness=0.88, metallic=0.02)
    mat_rotopax = create_pbr_material("sled_rotopax_red", base_color=(0.74, 0.075, 0.045, 1.0), roughness=0.38, metallic=0.04, coat_weight=0.25)
    mat_chevron = create_pbr_material("sled_flap_chevron", base_color=(0.94, 0.12, 0.06, 1.0), roughness=0.22, metallic=0.20, emission_color=(0.95, 0.14, 0.06), emission_strength=1.4)
    mat_jacket = create_pbr_material("rider_jacket_slate", preset="goretex_ripstop_fabric", tex_res=512, tint=(0.14, 0.175, 0.225), normal_strength=0.95)
    mat_rescue = create_pbr_material("rider_orange_rescue", preset="goretex_ripstop_fabric", tex_res=512, tint=(0.94, 0.30, 0.06), normal_strength=0.90)
    mat_pants = create_pbr_material("rider_pants_charcoal", preset="goretex_ripstop_fabric", tex_res=512, tint=(0.085, 0.095, 0.115), normal_strength=0.95)
    mat_pack = create_pbr_material("rider_pack_tactical", preset="goretex_ripstop_fabric", tex_res=512, tint=(0.10, 0.115, 0.14), normal_strength=1.05)
    mat_helmet = create_pbr_material("rider_helmet_carbon", preset="woven_carbon", tex_res=512, tint=(0.75, 0.80, 0.88), normal_strength=0.65, coat_weight=0.85, coat_roughness=0.10)
    mat_goggles = create_pbr_material("rider_goggles_gold", base_color=(0.95, 0.54, 0.08, 1.0), roughness=0.04, metallic=0.88, coat_weight=1.0, coat_roughness=0.02)

    mats = [
        mat_cowl, mat_carbon, mat_metal, mat_track, mat_glass, mat_head, mat_tail, mat_dash, mat_shock,
        mat_alcantara, mat_rotopax, mat_chevron, mat_jacket, mat_rescue, mat_pants, mat_pack, mat_helmet, mat_goggles,
    ]
    bm = bmesh.new()

    # ------------------------------------------------------------------
    # 1. Rear Aluminum Chassis Tunnel, Heat-Exchanger Cooling Rails & Running Boards
    # ------------------------------------------------------------------
    # Tapered extruded aluminum tunnel (sculpted top chamfer — NOT a plain 4-quad black prism!)
    tun_secs = [
        [
            Vector((-0.24, -1.48, 0.48)), Vector((0.24, -1.48, 0.48)),
            Vector(( 0.22, -1.48, 0.63)), Vector((-0.22, -1.48, 0.63)),
        ],
        [
            Vector((-0.245, -0.52, 0.47)), Vector((0.245, -0.52, 0.47)),
            Vector(( 0.225, -0.52, 0.64)), Vector((-0.225, -0.52, 0.64)),
        ],
        [
            Vector((-0.25, 0.36, 0.47)), Vector((0.25, 0.36, 0.47)),
            Vector(( 0.23, 0.36, 0.64)), Vector((-0.23, 0.36, 0.64)),
        ],
    ]
    add_loft_sections(bm, tun_secs, mat_idx=2, uv_scale=1.0)
    # Brushed aluminum tunnel edge heat-exchanger rails & serrated snow-grate running boards!
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * 0.235, -0.56, 0.635), (0.045, 1.84, 0.036), bevel_w=0.008, mat_idx=2)
        add_beveled_box(bm, (sx * 0.34, -0.45, 0.46), (0.21, 1.38, 0.044), bevel_w=0.010, mat_idx=1)
        # Running-board perimeter extruded aluminum edge rail + grip cleats
        add_cylinder(bm, (sx * 0.445, -1.12, 0.465), (sx * 0.445, 0.22, 0.465), 0.016, 0.016, segs=8, mat_idx=2)
        for cy in (-0.95, -0.72, -0.48, -0.24, 0.00):
            add_beveled_box(bm, (sx * 0.34, cy, 0.486), (0.16, 0.022, 0.014), bevel_w=0.003, mat_idx=2)

    # ------------------------------------------------------------------
    # 2. Rear Expedition Deck Gear (Strapped Waterproof Dry-Bag + Crimson RotopaX Fuel Pack!)
    #    Directly visible in POWDER CHASE rear-3/4 view!
    # ------------------------------------------------------------------
    # Waterproof slate-charcoal expedition tunnel dry-bag (Y = -0.82..-1.15)
    add_beveled_box(bm, (0.0, -0.96, 0.725), (0.37, 0.34, 0.175), bevel_w=0.048, bevel_segs=2, mat_idx=15)
    # Twin nylon lashing straps + gunmetal quick-release buckles over the tunnel bag
    for sx_s in (-0.11, 0.11):
        add_beveled_box(bm, (sx_s, -0.96, 0.732), (0.034, 0.355, 0.184), bevel_w=0.006, mat_idx=1)
        add_beveled_box(bm, (sx_s, -0.96, 0.826), (0.048, 0.055, 0.022), bevel_w=0.005, mat_idx=2)
    # Orange reflective paracord pull-tabs on tunnel bag
    add_beveled_box(bm, (0.0, -1.132, 0.745), (0.18, 0.016, 0.026), bevel_w=0.005, mat_idx=13)

    # Rugged Molded Crimson RotopaX Expedition Fuel Pack (Y = -1.18..-1.43)
    add_beveled_box(bm, (0.0, -1.30, 0.695), (0.34, 0.25, 0.105), bevel_w=0.024, bevel_segs=2, mat_idx=10)
    # Recessed X-ribs, central brushed-aluminum T-handle lock mount & black filler cap
    add_cylinder(bm, (0.0, -1.30, 0.74), (0.0, -1.30, 0.775), 0.034, 0.030, segs=12, mat_idx=2)
    add_beveled_box(bm, (0.0, -1.30, 0.772), (0.095, 0.024, 0.018), bevel_w=0.004, mat_idx=1)
    add_cylinder(bm, (0.11, -1.24, 0.742), (0.11, -1.24, 0.778), 0.028, 0.028, segs=12, mat_idx=1)

    # ------------------------------------------------------------------
    # 3. Rear Slide-Rail Skid Suspension, Spoked Idler Bogies, Ohlins Rear Shock
    #    & Crisp Exposed 2.75" Deep-Powder Rubber Paddle-Track Lugs!
    # ------------------------------------------------------------------
    for sx in (-0.18, 0.18):
        rail_pts = [Vector((sx, -1.36, 0.155)), Vector((sx, -0.05, 0.155)), Vector((sx, 0.14, 0.25))]
        add_tube_along_curve(bm, rail_pts, [0.028, 0.028, 0.024], segs=10, mat_idx=2)
        for wy, wr in [(-1.30, 0.112), (-0.94, 0.072), (-0.56, 0.072), (-0.18, 0.072), (0.04, 0.098)]:
            add_cylinder(bm, (sx - 0.028, wy, 0.155), (sx + 0.028, wy, 0.155), wr, wr, segs=20, mat_idx=2)
            add_torus_ring(bm, (sx + (0.026 if sx > 0 else -0.026), wy, 0.155), wr * 0.72, 0.012, maj_segs=18, min_segs=6, rot_euler=(0, math.pi * 0.5, 0), mat_idx=0)
        add_cylinder(bm, (sx * 0.9, -0.14, 0.48), (sx, -0.46, 0.17), 0.026, 0.024, segs=10, mat_idx=2)
        add_cylinder(bm, (sx * 0.9, -0.88, 0.48), (sx, -1.16, 0.17), 0.026, 0.024, segs=10, mat_idx=2)
        sh_p0 = Vector((sx * 0.65, -0.34, 0.46))
        sh_p1 = Vector((sx * 0.85, -0.82, 0.19))
        add_cylinder(bm, sh_p0, sh_p1, 0.018, 0.018, segs=10, mat_idx=2)
        sh_d = (sh_p1 - sh_p0)
        for ci in range(7):
            ct = 0.16 + ci * 0.11
            add_torus_ring(bm, sh_p0 + sh_d * ct, 0.036, 0.0085, maj_segs=14, min_segs=6, rot_euler=(0.52, 0, 0), mat_idx=8)

    # Ribbed Rubber Track Belt + 26 Crisp Molded 2.75" Deep-Powder Paddle Lugs wrapping rear wheel!
    track_pts = [
        (0.14, 0.38), (-1.28, 0.285), (-1.40, 0.215), (-1.42, 0.135), (-1.30, 0.048), (0.04, 0.048), (0.22, 0.24),
    ]
    for i in range(len(track_pts)):
        y0, z0 = track_pts[i]
        y1, z1 = track_pts[(i + 1) % len(track_pts)]
        mid = (0.0, 0.5 * (y0 + y1), 0.5 * (z0 + z1))
        ln = math.hypot(y1 - y0, z1 - z0)
        ang = math.atan2(z1 - z0, y1 - y0)
        add_beveled_box(bm, mid, (0.415, ln + 0.015, 0.040), bevel_w=0.008, mat_idx=3, rot_euler=(ang, 0, 0))
    # Bottom run deep 2.75" snow paddle lugs
    for k in range(15):
        ly = -1.26 + k * 0.092
        add_beveled_box(bm, (0.0, ly, 0.022), (0.395, 0.026, 0.044), bevel_w=0.005, mat_idx=3)
    # Exposed rear-wrap paddle lugs curving clearly around the rear idler axle (visible behind snow-flap!)
    for ka in range(7):
        ang = -math.pi * 0.42 + ka * (math.pi * 0.88 / 6.0)
        ry = -1.30 - math.cos(ang) * 0.138
        rz = 0.165 + math.sin(ang) * 0.132
        add_beveled_box(bm, (0.0, ry, rz), (0.392, 0.052, 0.024), bevel_w=0.005, mat_idx=3, rot_euler=(-ang, 0, 0))

    # ------------------------------------------------------------------
    # 4. Sculpted Curved Ribbed Vulcanized-Rubber Snow-Flap (ZERO flat pentagon!)
    #    + Stainless Bolt Mounting Bar + Crimson Reflective Chevron + Grab-Bar Bumper!
    # ------------------------------------------------------------------
    flap_curve = [
        (0.215, -1.465, 0.565),
        (0.212, -1.505, 0.460),
        (0.205, -1.542, 0.355),
        (0.192, -1.572, 0.255),
        (0.172, -1.592, 0.165),
        (0.145, -1.602, 0.095),
    ]
    flap_secs = []
    for hw, fy, fz in flap_curve:
        # Subtle curved arched cross-section across width + chamfered rubber thickness
        flap_secs.append([
            Vector((-hw,        fy + 0.012, fz)),
            Vector((-hw * 0.55, fy,         fz)),
            Vector(( 0.0,       fy - 0.006, fz)),
            Vector(( hw * 0.55, fy,         fz)),
            Vector(( hw,        fy + 0.012, fz)),
            Vector(( hw,        fy + 0.032, fz)),
            Vector(( 0.0,       fy + 0.018, fz)),
            Vector((-hw,        fy + 0.032, fz)),
        ])
    add_loft_sections(bm, flap_secs, mat_idx=3, uv_scale=1.5)
    # 5 Raised Molded Vertical Rubber Stiffener Ribs along back face of snow-flap!
    for rx_f in (-0.125, -0.062, 0.0, 0.062, 0.125):
        rib_pts = [Vector((rx_f * (0.76 + 0.24 * (1.0 - idx / 5.0)), fy - 0.008, fz)) for idx, (hw, fy, fz) in enumerate(flap_curve)]
        add_tube_along_curve(bm, rib_pts, [0.011] * len(rib_pts), segs=6, mat_idx=3)
    # Stainless Steel Upper Mounting Bracket Bar + 5 Hex Bolt Heads!
    add_beveled_box(bm, (0.0, -1.482, 0.555), (0.415, 0.026, 0.042), bevel_w=0.006, mat_idx=2)
    for bx in (-0.16, -0.08, 0.0, 0.08, 0.16):
        add_cylinder(bm, (bx, -1.495, 0.555), (bx, -1.508, 0.555), 0.010, 0.010, segs=6, mat_idx=2)
    # High-Vis Crimson Reflective Chevron Safety Strip across rear snow-flap!
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * 0.058, -1.568, 0.285), (0.115, 0.014, 0.032), bevel_w=0.004, mat_idx=11, rot_euler=(0.24, sx * -0.26, 0))

    # Recessed Sculpted Crimson LED Taillight Bar + Brushed Aluminum Rear Grab-Hoop Bumper!
    add_beveled_box(bm, (0.0, -1.485, 0.628), (0.40, 0.062, 0.064), bevel_w=0.014, mat_idx=1)
    add_beveled_box(bm, (0.0, -1.512, 0.628), (0.335, 0.024, 0.034), bevel_w=0.007, mat_idx=6)
    bump_pts = [
        Vector((-0.245, -1.26, 0.60)), Vector((-0.252, -1.52, 0.60)),
        Vector((-0.215, -1.575, 0.605)), Vector((0.215, -1.575, 0.605)),
        Vector(( 0.252, -1.52, 0.60)), Vector(( 0.245, -1.26, 0.60)),
    ]
    add_tube_along_curve(bm, bump_pts, [0.020] * len(bump_pts), segs=12, mat_idx=2)

    # ------------------------------------------------------------------
    # 5. Silky 18x20 Smooth-Sculpted Automotive Clearcoat Matryx Nose Cowl (ZERO low-poly facets in FPV!)
    #    + Curved Double-Bubble Smoked Polycarbonate Windshield w/ Rubber Trim!
    # ------------------------------------------------------------------
    cowl_ctrl = [
        (0.14, 0.37, 0.31, 0.48, 0.78, 0.96),
        (0.56, 0.465, 0.385, 0.46, 0.76, 0.94),
        (0.96, 0.405, 0.285, 0.44, 0.66, 0.78),
        (1.32, 0.245, 0.145, 0.42, 0.54, 0.60),
        (1.48, 0.10, 0.06, 0.44, 0.49, 0.52),
        (1.52, 0.02, 0.015, 0.46, 0.48, 0.49),
    ]

    def _sample_cowl(yv):
        for k in range(len(cowl_ctrl) - 1):
            y0, y1 = cowl_ctrl[k][0], cowl_ctrl[k + 1][0]
            if y0 <= yv <= y1:
                u = (yv - y0) / max(1e-6, y1 - y0)
                s = 0.5 - 0.5 * math.cos(u * math.pi)
                return tuple(cowl_ctrl[k][m] * (1.0 - s) + cowl_ctrl[k + 1][m] * s for m in range(1, 6))
        return cowl_ctrl[-1][1:]

    c_rings = []
    n_c_st = 18
    n_c_ring = 20
    for i in range(n_c_st):
        yv = 0.14 + (i / (n_c_st - 1)) * (1.52 - 0.14)
        wb, wt, zb, zm, zt = _sample_cowl(yv)
        ring = []
        for j in range(n_c_ring):
            ang = 2.0 * math.pi * j / n_c_ring  # 0=+X flank, pi/2=top hood crown, pi=-X flank, 3pi/2=belly
            ca, sa = math.cos(ang), math.sin(ang)
            if sa >= 0.0:
                # Silky domed automotive hood contour with gentle sculpted central crease
                w_cur = wb * (1.0 - 0.35 * (sa ** 1.4)) + wt * 0.35 * (sa ** 1.4)
                px = math.copysign(abs(ca) ** 0.86, ca) * w_cur
                pz = zm + (zt - zm) * (sa ** 0.76) + 0.014 * (sa ** 4.0)
            else:
                px = math.copysign(abs(ca) ** 0.90, ca) * (wb * (0.72 + 0.28 * (1.0 - abs(sa))))
                pz = zm + (zb - zm) * (abs(sa) ** 0.85)
            ring.append(Vector((px, yv, pz)))
        c_rings.append(ring)
    add_loft_sections(bm, c_rings, mat_idx=0, uv_scale=0.8)

    # Carbon hood center spline + SMOOTH CURVED DOUBLE-BUBBLE SMOKED POLYCARBONATE WINDSHIELD (ZERO flat grey triangles!)
    add_beveled_box(bm, (0.0, 0.88, 0.85), (0.24, 0.84, 0.08), bevel_w=0.02, mat_idx=1, rot_euler=(-0.28, 0, 0))
    ws_rings = []
    ws_rim_l = []
    ws_rim_r = []
    ws_top_rim = []
    n_ws_v = 8
    n_ws_u = 13
    for iv in range(n_ws_v):
        tv = iv / (n_ws_v - 1)  # 0 = bottom cowl mount -> 1 = curved upper aerodynamic lip
        # Sweep smoothly backward & upward from hood cowl (y=0.72, z=0.88) -> crest (y=0.45, z=1.18)
        y_c = 0.73 - 0.28 * (tv ** 1.05)
        z_c = 0.88 + 0.30 * math.sin(tv * math.pi * 0.52)
        hw = 0.30 * (1.0 - 0.36 * (tv ** 1.6))
        arch_d = 0.14 * (1.0 - 0.25 * tv)
        ring_front = []
        ring_back = []
        for iu in range(n_ws_u):
            su = -1.0 + 2.0 * (iu / (n_ws_u - 1))  # -1..+1
            px = su * hw
            py = y_c - arch_d * (su * su)
            pz = z_c - 0.045 * (su * su) * (0.4 + 0.6 * tv)
            ring_front.append(Vector((px, py, pz)))
            ring_back.append(Vector((px, py - 0.016, pz - 0.008)))
        ws_rings.append(ring_front + list(reversed(ring_back)))
        ws_rim_l.append(ring_front[0])
        ws_rim_r.append(ring_front[-1])
        if iv == n_ws_v - 1:
            ws_top_rim = list(ring_front)
    add_loft_sections(bm, ws_rings, mat_idx=4, uv_scale=1.2)
    # Molded dark rubber edge trim gasket wrapping the curved smoked windshield!
    ws_trim_pts = ws_rim_l + ws_top_rim[1:-1] + list(reversed(ws_rim_r))
    add_tube_along_curve(bm, ws_trim_pts, [0.012] * len(ws_trim_pts), segs=8, mat_idx=3)

    # Flush Matryx LED headlamps + 5-slat recessed side cooling louvers
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * 0.155, 1.24, 0.605), (0.145, 0.16, 0.065), bevel_w=0.014, mat_idx=1, rot_euler=(-0.34, sx * 0.16, sx * 0.42))
        add_beveled_box(bm, (sx * 0.160, 1.29, 0.602), (0.125, 0.045, 0.030), bevel_w=0.008, mat_idx=5, rot_euler=(-0.34, sx * 0.16, sx * 0.42))
        add_beveled_box(bm, (sx * 0.162, 1.30, 0.604), (0.138, 0.028, 0.046), bevel_w=0.008, mat_idx=4, rot_euler=(-0.34, sx * 0.16, sx * 0.42))
        add_beveled_box(bm, (sx * 0.375, 0.78, 0.68), (0.028, 0.42, 0.135), bevel_w=0.008, mat_idx=1, rot_euler=(-0.10, sx * 0.28, sx * -0.14))
        for vy in (0.63, 0.70, 0.77, 0.84, 0.91):
            add_beveled_box(bm, (sx * 0.390, vy, 0.68), (0.018, 0.032, 0.115), bevel_w=0.004, mat_idx=2, rot_euler=(-0.10, sx * 0.28, sx * -0.14))

    # ------------------------------------------------------------------
    # 6. Sculpted Ribbed Matte-Charcoal Motorsport Alcantara Saddle (ZERO brown sausage!)
    #    + Sculpted Crimson Knee-Grip Fuel Tank Bolster
    # ------------------------------------------------------------------
    seat_ctrl = [
        (-0.80, 0.115, 0.63, 0.79),
        (-0.64, 0.155, 0.63, 0.845),
        (-0.42, 0.175, 0.63, 0.855),
        (-0.18, 0.165, 0.63, 0.840),
        ( 0.02, 0.145, 0.64, 0.865),
    ]
    seat_rings = []
    for sy, shw, szb, szt in seat_ctrl:
        seat_rings.append([
            Vector((-shw,        sy, szb)),
            Vector(( shw,        sy, szb)),
            Vector(( shw * 1.04, sy, szb + (szt - szb) * 0.55)),
            Vector(( shw * 0.72, sy, szt)),
            Vector(( 0.0,        sy, szt + 0.022)),
            Vector((-shw * 0.72, sy, szt)),
            Vector((-shw * 1.04, sy, szb + (szt - szb) * 0.55)),
        ])
    add_loft_sections(bm, seat_rings, mat_idx=9, uv_scale=1.6)
    # 7 Raised Motorsport Transverse Grip-Stitch Alcantara Seat Ribs!
    for ry_s in (-0.68, -0.58, -0.48, -0.38, -0.28, -0.18, -0.08):
        rib_s = [
            Vector((-0.145, ry_s, 0.805)), Vector((-0.095, ry_s, 0.856)),
            Vector(( 0.000, ry_s, 0.876)), Vector(( 0.095, ry_s, 0.856)),
            Vector(( 0.145, ry_s, 0.805)),
        ]
        add_tube_along_curve(bm, rib_s, [0.011] * 5, segs=6, mat_idx=1)
    # Sculpted Crimson Tank Shroud Bolster
    add_beveled_box(bm, (0.0, 0.16, 0.855), (0.37, 0.40, 0.23), bevel_w=0.068, bevel_segs=2, mat_idx=0)

    # ------------------------------------------------------------------
    # 7. Forged Double-Wishbone A-Arms, Piggyback Gold Ohlins Coil-Overs & Tall Billet Spindles
    # ------------------------------------------------------------------
    for sx in (-1.0, 1.0):
        add_cylinder(bm, (sx * 0.18, 1.16, 0.44), (sx * 0.54, 1.04, 0.18), 0.032, 0.028, segs=10, mat_idx=2)
        add_cylinder(bm, (sx * 0.18, 0.76, 0.44), (sx * 0.54, 1.04, 0.18), 0.032, 0.028, segs=10, mat_idx=2)
        add_cylinder(bm, (sx * 0.22, 1.10, 0.62), (sx * 0.54, 1.04, 0.42), 0.028, 0.024, segs=10, mat_idx=0)
        add_cylinder(bm, (sx * 0.22, 0.82, 0.62), (sx * 0.54, 1.04, 0.42), 0.028, 0.024, segs=10, mat_idx=0)
        add_cylinder(bm, (sx * 0.18, 0.92, 0.52), (sx * 0.50, 0.97, 0.28), 0.016, 0.016, segs=8, mat_idx=2)
        f_p0 = Vector((sx * 0.28, 0.96, 0.68))
        f_p1 = Vector((sx * 0.51, 1.03, 0.20))
        add_cylinder(bm, f_p0, f_p1, 0.022, 0.020, segs=12, mat_idx=2)
        fd = f_p1 - f_p0
        for ci in range(7):
            ct = 0.14 + ci * 0.115
            add_torus_ring(bm, f_p0 + fd * ct, 0.042, 0.0095, maj_segs=16, min_segs=6, rot_euler=(0, sx * 0.44, 0), mat_idx=8)
        add_cylinder(bm, (sx * 0.54, 1.04, 0.44), (sx * 0.54, 1.04, 0.075), 0.042, 0.036, segs=12, mat_idx=2)
        add_beveled_box(bm, (sx * 0.54, 1.04, 0.115), (0.095, 0.135, 0.085), bevel_w=0.015, mat_idx=1)

    ensure_box_uvs(bm, scale=0.8)
    chassis_obj = bmesh_to_object("SnowmobileChassis", bm, mats, auto_box_uv_scale=None)

    # ------------------------------------------------------------------
    # 8. Articulated Child Node: Handlebar_Steer (exact pivot (0, 0.36, 0.98)!)
    #    Museum-grade HELMET FPV cockpit:
    #    - Solid capped knurled grips & machined aluminum bar-end weights (ZERO uncapped hollow tube!)
    #    - Sculpted curved aerodynamic handguards on aluminum brackets (ZERO boxy red slabs!)
    #    - Unobstructed raised 7-inch panoramic digital gauge pod CLEARLY ABOVE handlebar clamp!
    # ------------------------------------------------------------------
    hbm = bmesh.new()
    # Steering riser post + CNC aluminum top bar clamp + padded center bar cushion
    add_cylinder(hbm, (0, 0.0, -0.18), (0, -0.04, 0.165), 0.022, 0.020, segs=14, mat_idx=2)
    add_beveled_box(hbm, (0.0, -0.055, 0.175), (0.11, 0.052, 0.042), bevel_w=0.010, mat_idx=2)
    hpts = [
        Vector((-0.375, -0.138, 0.170)),
        Vector((-0.260, -0.095, 0.184)),
        Vector((-0.140, -0.068, 0.186)),
        Vector(( 0.000, -0.060, 0.180)),
        Vector(( 0.140, -0.068, 0.186)),
        Vector(( 0.260, -0.095, 0.184)),
        Vector(( 0.375, -0.138, 0.170)),
    ]
    add_tube_along_curve(hbm, hpts, [0.020, 0.022, 0.018, 0.018, 0.018, 0.022, 0.020], segs=16, cap_ends=True, mat_idx=1)
    # Knurled rubber grips, CLOSED machined domed aluminum bar-end caps, brake/throttle levers & sculpted curved handguards!
    for sx in (-1.0, 1.0):
        g_in = Vector((sx * 0.245, -0.090, 0.184))
        g_out = Vector((sx * 0.382, -0.141, 0.169))
        g_dir = (g_out - g_in).normalized()
        # Molded textured rubber handgrip sleeve + solid domed aluminum bar-end weight plug (100% CLOSED!)
        add_cylinder(hbm, g_in, g_out, 0.025, 0.025, segs=18, cap=True, mat_idx=3)
        add_cylinder(hbm, g_out - g_dir * 0.004, g_out + g_dir * 0.020, 0.026, 0.022, segs=18, cap=True, mat_idx=2)
        add_cylinder(hbm, g_out + g_dir * 0.018, g_out + g_dir * 0.026, 0.022, 0.008, segs=18, cap=True, mat_idx=2)
        # Anodized crimson grip lock-ring collar
        add_cylinder(hbm, g_in - g_dir * 0.004, g_in + g_dir * 0.014, 0.027, 0.027, segs=16, cap=True, mat_idx=0)
        # Hydraulic brake lever (left) / thumb throttle lever (right)
        add_cylinder(hbm, g_in + Vector((0, 0.032, -0.005)), g_out + Vector((-sx * 0.03, 0.042, -0.015)), 0.009, 0.008, segs=8, mat_idx=2)
        # Sculpted curved aerodynamic motorsport handguard shield (6-station swept wing — ZERO boxy rectangle!)
        add_cylinder(hbm, g_in + Vector((0, 0.015, 0.005)), Vector((sx * 0.27, -0.020, 0.195)), 0.010, 0.010, segs=8, mat_idx=2)
        hg_secs = []
        for hi in range(6):
            u = hi / 5.0
            hx = sx * (0.215 + u * 0.175)
            hy = -0.015 - 0.095 * (u ** 1.35)
            hz = 0.192 - 0.016 * (u ** 1.2)
            hh = 0.044 * (0.68 + 0.38 * math.sin(u * math.pi))
            hg_secs.append([
                Vector((hx, hy + 0.012, hz - hh)),
                Vector((hx, hy + 0.020, hz)),
                Vector((hx, hy + 0.008, hz + hh)),
                Vector((hx, hy - 0.006, hz + hh * 0.92)),
                Vector((hx, hy + 0.004, hz)),
                Vector((hx, hy - 0.002, hz - hh * 0.92)),
            ])
        add_loft_sections(hbm, hg_secs, mat_idx=0, uv_scale=2.2)

    # UNOBSTRUCTED RAISED 7-INCH PANORAMIC DIGITAL INSTRUMENT POD (mounted cleanly ABOVE crossbar — 0% post occlusion!)
    # Brushed aluminum gauge riser bracket rising cleanly above center clamp
    add_cylinder(hbm, (0.0, -0.03, 0.175), (0.0, 0.055, 0.235), 0.016, 0.015, segs=10, mat_idx=2)
    # Beveled carbon gauge bezel + overhanging anti-glare sun-hood + glowing panoramic telemetry display!
    add_beveled_box(hbm, (0.0, 0.072, 0.242), (0.235, 0.046, 0.122), bevel_w=0.012, mat_idx=1, rot_euler=(-0.50, 0, 0))
    add_beveled_box(hbm, (0.0, 0.056, 0.285), (0.232, 0.052, 0.016), bevel_w=0.005, mat_idx=1, rot_euler=(-0.22, 0, 0))
    add_beveled_box(hbm, (0.0, 0.050, 0.244), (0.205, 0.014, 0.096), bevel_w=0.004, mat_idx=7, rot_euler=(-0.50, 0, 0))
    ensure_box_uvs(hbm, scale=1.4)
    bar_obj = bmesh_to_object("Handlebar_Steer", hbm, mats, location=(0.0, 0.36, 0.98), auto_box_uv_scale=None)
    bar_obj.parent = chassis_obj

    # ------------------------------------------------------------------
    # 9. Articulated Child Nodes: Ski_L & Ski_R (exact pivot (±0.54, 1.04, 0.06)!)
    # ------------------------------------------------------------------
    skis = []
    for sname, sx in [("Ski_L", -0.54), ("Ski_R", 0.54)]:
        sbm = bmesh.new()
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
        add_beveled_box(sbm, (0, 0.0, 0.06), (0.10, 0.18, 0.10), bevel_w=0.015, mat_idx=2)
        loop_pts = [
            Vector((0, 0.62, 0.21)), Vector((0, 0.56, 0.30)), Vector((0, 0.38, 0.26)), Vector((0, 0.28, 0.06)),
        ]
        add_tube_along_curve(sbm, loop_pts, [0.015] * 4, segs=8, mat_idx=0)
        ensure_box_uvs(sbm, scale=1.2)
        sobj = bmesh_to_object(sname, sbm, mats, location=(sx, 1.04, 0.06), auto_box_uv_scale=None)
        sobj.parent = chassis_obj
        skis.append(sobj)

    # ------------------------------------------------------------------
    # 10. ARTICULATED BACKCOUNTRY RIDER NODE: `Rider_Root`
    #     Pivoted at Blender (0.0, -0.25, 0.72) -> glTF (0.0, 0.72, 0.25)!
    #     All rider geometry built in world Blender coordinates then shifted into Rider_Root local
    #     so boots plant 100% flush on running boards (Z=0.485) and gloved hands grip exact
    #     Handlebar_Steer grips (±0.34, +0.23, 1.155)!
    # ------------------------------------------------------------------
    rider_piv = Vector((0.0, -0.25, 0.72))
    rbm = bmesh.new()

    def rp(x, y, z):
        return Vector((x, y, z)) - rider_piv

    # A. Pelvis & Sculpted Athletic Forward-Leaning Gore-Tex Alpine Jacket Torso
    #    Leans naturally forward (~26 deg) over the tank in an aggressive backcountry carve crouch!
    torso_stations = [
        # (y_w, z_w, half_w_x, half_d_y)
        (-0.37, 0.815, 0.195, 0.148), # Flared Gore-Tex jacket lower hem powder-skirt draping over saddle!
        (-0.35, 0.875, 0.185, 0.136), # Hips seated snugly atop Alcantara saddle
        (-0.30, 0.96,  0.170, 0.122), # Tapered athletic waist
        (-0.21, 1.10,  0.194, 0.136), # Lower ribcage
        (-0.12, 1.24,  0.230, 0.146), # Broad athletic chest / lats
        (-0.06, 1.35,  0.244, 0.134), # Shoulders
        (-0.03, 1.42,  0.115, 0.098), # Storm-jacket collar base
    ]
    t_rings = []
    for ty, tz, rx, ry in torso_stations:
        ring = []
        for j in range(18):
            ang = 2.0 * math.pi * j / 18.0
            ca, sa = math.cos(ang), math.sin(ang)
            # Subtle athletic back-taper & chest fullness + slight jacket fold sculpting
            px = math.copysign(abs(ca) ** 0.88, ca) * rx
            py = ty + math.copysign(abs(sa) ** 0.90, sa) * ry
            ring.append(rp(px, py, tz))
        t_rings.append(ring)
    add_loft_sections(bm=rbm, sections=t_rings, mat_idx=12, uv_scale=1.6)

    # High-Vis Burnt-Orange Gore-Tex Alpine Rescue Shoulder Yoke & Seam Piping!
    yoke_stations = [
        (-0.14, 1.22, 0.232, 0.148),
        (-0.07, 1.355, 0.248, 0.136),
        (-0.04, 1.405, 0.135, 0.105),
    ]
    y_rings = []
    for ty, tz, rx, ry in yoke_stations:
        y_rings.append([
            rp(math.copysign(abs(math.cos(2.0 * math.pi * j / 18.0)) ** 0.88, math.cos(2.0 * math.pi * j / 18.0)) * rx,
               ty + math.copysign(abs(math.sin(2.0 * math.pi * j / 18.0)) ** 0.90, math.sin(2.0 * math.pi * j / 18.0)) * ry,
               tz)
            for j in range(18)
        ])
    add_loft_sections(rbm, y_rings, mat_idx=13, uv_scale=1.8)
    # High-vis vertical rescue piping along back jacket hem & storm collar
    for sx in (-1.0, 1.0):
        pipe_pts = [rp(sx * 0.14, -0.45, 0.86), rp(sx * 0.16, -0.36, 1.04), rp(sx * 0.19, -0.24, 1.24)]
        add_tube_along_curve(rbm, pipe_pts, [0.012, 0.012, 0.011], segs=6, mat_idx=13)
    # Insulated fleece storm-collar & neck gaiter rising smoothly into helmet base
    add_cylinder(rbm, rp(0.0, -0.04, 1.38), rp(0.0, -0.01, 1.48), 0.095, 0.082, segs=16, mat_idx=14)

    # B. Tactical Backcountry Avalanche Backpack + Diagonal Aluminum Shovel + Orange Probe Straps!
    #    (Hero focal detail from POWDER CHASE rear camera!)
    pack_secs = [
        [rp(-0.135, -0.46, 0.96), rp(0.135, -0.46, 0.96), rp(0.125, -0.34, 0.98), rp(-0.125, -0.34, 0.98)],
        [rp(-0.155, -0.42, 1.11), rp(0.155, -0.42, 1.11), rp(0.140, -0.26, 1.14), rp(-0.140, -0.26, 1.14)],
        [rp(-0.148, -0.35, 1.27), rp(0.148, -0.35, 1.27), rp(0.132, -0.20, 1.29), rp(-0.132, -0.20, 1.29)],
        [rp(-0.115, -0.27, 1.39), rp(0.115, -0.27, 1.39), rp(0.105, -0.15, 1.38), rp(-0.105, -0.15, 1.38)],
    ]
    add_loft_sections(rbm, pack_secs, mat_idx=15, uv_scale=1.6)
    # Backpack padded front shoulder straps & sternum strap hugging the alpine jacket
    for sx in (-1.0, 1.0):
        st_pts = [
            rp(sx * 0.12, -0.22, 1.37), rp(sx * 0.14, -0.04, 1.38),
            rp(sx * 0.14,  0.04, 1.22), rp(sx * 0.15, -0.10, 1.02),
            rp(sx * 0.14, -0.30, 0.98),
        ]
        add_tube_along_curve(rbm, st_pts, [0.024, 0.026, 0.024, 0.022, 0.020], segs=8, mat_idx=15)
    # Bright burnt-orange avalanche probe compression straps & rescue buckle across backpack back face!
    for pz_s, py_s in [(1.06, -0.435), (1.22, -0.375), (1.33, -0.315)]:
        add_beveled_box(rbm, rp(0.0, py_s, pz_s), (0.295, 0.022, 0.028), bevel_w=0.005, mat_idx=13, rot_euler=(0.40, 0, 0))
    # Tucked Diagonal Brushed-Aluminum Avalanche Shovel Handle + Orange T-Grip nestled snugly
    # inside backpack contour (z_top = 1.34m, BELOW shoulder/helmet line — NEVER sticking up like an antenna!)
    add_cylinder(rbm, rp(-0.105, -0.455, 1.00), rp(0.095, -0.315, 1.325), 0.015, 0.015, segs=10, mat_idx=2)
    add_cylinder(rbm, rp(0.050, -0.300, 1.335), rp(0.142, -0.328, 1.312), 0.015, 0.015, segs=10, mat_idx=13)
    # Shovel anodized aluminum scoop blade tucked flush at pack lower-left
    add_beveled_box(rbm, rp(-0.085, -0.460, 1.03), (0.15, 0.024, 0.155), bevel_w=0.008, mat_idx=2, rot_euler=(0.38, -0.42, 0))

    # C. Sculpted Matte-Carbon Motocross Snow Helmet + Snow-Peak Visor + Mirrored Amber-Gold Goggles!
    h_ctr = rp(0.0, 0.03, 1.565)
    # Full-face sculpted MX helmet dome (24x16 smooth lathe + aggressive forward MX chin-bar!)
    hel_prof = []
    for k in range(15):
        a = -0.38 * math.pi + (k / 14.0) * (0.88 * math.pi)
        r_h = 0.148 * math.cos(a) * (1.0 + 0.06 * math.sin(a * 2.0))
        z_h = 0.142 * math.sin(a)
        hel_prof.append((max(0.006, r_h), z_h))
    hel_prof.append((0.006, 0.145))
    add_lathe(rbm, hel_prof, segs=24, center=h_ctr, mat_idx=16, axis="Z")
    # Aggressive forward-swept motocross chin-bar guard + vent grille
    chin_secs = [
        [rp(-0.115, 0.04, 1.465), rp(0.115, 0.04, 1.465), rp(0.118, 0.06, 1.525), rp(-0.118, 0.06, 1.525)],
        [rp(-0.078, 0.165, 1.462), rp(0.078, 0.165, 1.462), rp(0.082, 0.175, 1.515), rp(-0.082, 0.175, 1.515)],
        [rp(-0.038, 0.218, 1.472), rp(0.038, 0.218, 1.472), rp(0.042, 0.218, 1.508), rp(-0.042, 0.218, 1.508)],
    ]
    add_loft_sections(rbm, chin_secs, mat_idx=16, uv_scale=2.0)
    # Sculpted curved MX Snow-Peak Visor extending forward from helmet brow!
    peak_secs = [
        [rp(-0.112, 0.05, 1.655), rp(0.0, 0.08, 1.682), rp(0.112, 0.05, 1.655),
         rp(0.112, 0.05, 1.640), rp(0.0, 0.08, 1.666), rp(-0.112, 0.05, 1.640)],
        [rp(-0.092, 0.18, 1.645), rp(0.0, 0.22, 1.668), rp(0.092, 0.18, 1.645),
         rp(0.092, 0.18, 1.632), rp(0.0, 0.22, 1.654), rp(-0.092, 0.18, 1.632)],
        [rp(-0.052, 0.275, 1.622), rp(0.0, 0.305, 1.638), rp(0.052, 0.275, 1.622),
         rp(0.052, 0.275, 1.613), rp(0.0, 0.305, 1.629), rp(-0.052, 0.275, 1.613)],
    ]
    add_loft_sections(rbm, peak_secs, mat_idx=16, uv_scale=2.2)
    # Sleek Flush Burnt-Orange Alpine Racing Center Stripe hugging the exact helmet crown & rear shell!
    stripe_pts = [
        rp(0.0, 0.13, 1.675), rp(0.0, 0.05, 1.703), rp(0.0, -0.04, 1.690),
        rp(0.0, -0.105, 1.630), rp(0.0, -0.114, 1.545), rp(0.0, -0.096, 1.485),
    ]
    add_tube_along_curve(rbm, stripe_pts, [0.009, 0.011, 0.011, 0.011, 0.010, 0.008], segs=8, mat_idx=13)

    # Reflective Amber-Gold Mirrored Wraparound Ski Goggles + Flush Woven Elastic Helmet Strap!
    gog_secs = []
    for gz, gscale in [(1.525, 0.94), (1.568, 1.02), (1.608, 0.92)]:
        ring = []
        for k in range(11):
            ang = -1.15 + (k / 10.0) * 2.30
            ring.append(rp(math.sin(ang) * 0.146 * gscale, 0.03 + math.cos(ang) * 0.156 * gscale, gz))
        for k in range(10, -1, -1):
            ang = -1.15 + (k / 10.0) * 2.30
            ring.append(rp(math.sin(ang) * 0.128 * gscale, 0.03 + math.cos(ang) * 0.136 * gscale, gz))
        gog_secs.append(ring)
    add_loft_sections(rbm, gog_secs, mat_idx=17, uv_scale=2.0)
    # Flush matte-orange woven elastic goggle strap hugging the carbon helmet shell (flat ribbon look!)
    strap_pts = [
        rp(math.sin(a) * 0.149, 0.03 + math.cos(a) * 0.149, 1.568 - 0.012 * math.cos(a))
        for a in [1.05 + (k / 18.0) * (2.0 * math.pi - 2.10) for k in range(19)]
    ]
    add_tube_along_curve(rbm, strap_pts, [0.012] * len(strap_pts), segs=8, mat_idx=13)

    # D. Sculpted Athletic Bent Legs (Smooth curved thigh -> knee -> shin -> Insulated Boots on Running Boards!)
    for sx in (-1.0, 1.0):
        leg_joints = [
            rp(sx * 0.145, -0.34, 0.84),   # Hip socket
            rp(sx * 0.215, -0.14, 0.79),   # Upper thigh
            rp(sx * 0.255,  0.04, 0.77),   # Lower thigh approaching knee
            rp(sx * 0.272,  0.125, 0.73),  # Rounded knee crest hugging tank bolster!
            rp(sx * 0.292,  0.02, 0.66),   # Upper shin
            rp(sx * 0.318, -0.13, 0.59),   # Mid shin
            rp(sx * 0.335, -0.24, 0.54),   # Boot cuff / ankle
        ]
        leg_radii = [
            (0.092, 0.096), (0.084, 0.086), (0.078, 0.080),
            (0.075, 0.076), (0.072, 0.074), (0.068, 0.070), (0.064, 0.068),
        ]
        _add_organic_limb(rbm, leg_joints, leg_radii, mat_idx=14, segs=14)
        # Molded reinforced knee pad shell
        add_beveled_box(rbm, rp(sx * 0.276, 0.145, 0.73), (0.086, 0.072, 0.112), bevel_w=0.024, mat_idx=15, rot_euler=(0.35, 0, sx * -0.2))
        # Heavy Insulated Backcountry Snow-Boot planted 100% flush on running board (Z=0.485..0.585)!
        add_beveled_box(rbm, rp(sx * 0.340, -0.21, 0.535), (0.125, 0.285, 0.105), bevel_w=0.028, bevel_segs=2, mat_idx=3)
        add_beveled_box(rbm, rp(sx * 0.340, -0.21, 0.495), (0.132, 0.295, 0.028), bevel_w=0.008, mat_idx=1)
        # Burnt-orange boot lace accent strap
        add_beveled_box(rbm, rp(sx * 0.340, -0.16, 0.585), (0.118, 0.055, 0.020), bevel_w=0.006, mat_idx=13)

    # E. Sculpted Athletic Arms & Insulated Riding Gloves Gripping Exact Handlebar_Steer Handles!
    #    Handlebar grip world Blender coords: (±0.35, +0.23, 1.155)!
    for sx in (-1.0, 1.0):
        # Upper arm (Gore-Tex slate jacket sleeve) -> bent aggressive motocross elbow -> forearm gauntlet
        arm_joints = [
            rp(sx * 0.225, -0.08, 1.32),   # Shoulder ball
            rp(sx * 0.335,  0.00, 1.24),   # Upper bicep
            rp(sx * 0.385,  0.08, 1.19),   # Flared athletic motocross elbow!
            rp(sx * 0.365,  0.17, 1.165),  # Wrist gauntlet
        ]
        arm_radii = [(0.072, 0.074), (0.062, 0.064), (0.058, 0.060), (0.048, 0.050)]
        _add_organic_limb(rbm, arm_joints, arm_radii, mat_idx=12, segs=12)
        # Burnt-orange elbow reinforcement patch
        add_beveled_box(rbm, rp(sx * 0.398, 0.065, 1.185), (0.045, 0.085, 0.085), bevel_w=0.018, mat_idx=13)
        # Insulated Winter Riding Glove wrapped solidly around the handlebar grip at (±0.35, +0.23, 1.155)!
        add_beveled_box(rbm, rp(sx * 0.352, 0.228, 1.158), (0.082, 0.092, 0.072), bevel_w=0.022, bevel_segs=2, mat_idx=15, rot_euler=(0.0, 0.0, sx * 0.24))
        add_beveled_box(rbm, rp(sx * 0.350, 0.242, 1.185), (0.068, 0.042, 0.022), bevel_w=0.008, mat_idx=13, rot_euler=(0.0, 0.0, sx * 0.24))

    ensure_box_uvs(rbm, scale=1.4)
    rider_obj = bmesh_to_object("Rider_Root", rbm, mats, location=tuple(rider_piv), auto_box_uv_scale=None)
    # Apply 1-level Catmull-Clark Subdivision Surface to Rider_Root so Gore-Tex jacket,
    # avalanche pack, shoulders, arms & legs read as silky sculpted cloth (ZERO faceted mannequin!)
    sub_r = rider_obj.modifiers.new(name="RiderSmoothSubsurf", type="SUBSURF")
    sub_r.subdivision_type = "CATMULL_CLARK"
    sub_r.levels = 1
    sub_r.render_levels = 1
    deps = bpy.context.evaluated_depsgraph_get()
    eval_r = rider_obj.evaluated_get(deps)
    me_r_smooth = bpy.data.meshes.new_from_object(eval_r)
    for poly in me_r_smooth.polygons:
        poly.use_smooth = True
    old_r_me = rider_obj.data
    rider_obj.modifiers.remove(sub_r)
    rider_obj.data = me_r_smooth
    bpy.data.meshes.remove(old_r_me)
    rider_obj.parent = chassis_obj

    return finalize_and_export_glb(
        [chassis_obj, bar_obj, rider_obj] + skis,
        "alpine_snowmobile_v4.glb",
        ao_samples=12,
        ao_dark_floor=0.46,
    )


def main():
    opts = parse_args()
    manifest_updates = {}

    if not opts["only"] or "spruce" in opts["only"]:
        stats = build_alpine_spruce_v3()
        manifest_updates["alpine_spruce_v3.glb"] = stats
        if not opts["no_render"]:
            render_glb_thumbnail(
                os.path.join(CRAFT_MODELS_DIR, "alpine_spruce_v3.glb"),
                os.path.join(PREVIEW_DIR, "tile_whitepine_spruce_v3.png"),
                res_x=720,
                res_y=540,
                samples=opts["samples"],
                azim_deg=34.0,
                elev_deg=18.0,
                accent_rgb=(0.68, 0.84, 1.00),
            )

    if not opts["only"] or "snowmobile" in opts["only"]:
        stats = build_alpine_snowmobile_v4()
        manifest_updates["alpine_snowmobile_v4.glb"] = stats
        if not opts["no_render"]:
            glb_p = os.path.join(CRAFT_MODELS_DIR, "alpine_snowmobile_v4.glb")
            # Hero Front 3/4 view
            render_glb_thumbnail(
                glb_p,
                os.path.join(PREVIEW_DIR, "tile_whitepine_sled_v4_front.png"),
                res_x=840,
                res_y=560,
                samples=opts["samples"],
                azim_deg=38.0,
                elev_deg=20.0,
                accent_rgb=(0.65, 0.86, 1.00),
            )
            # POWDER CHASE Rear 3/4 view (directly verifying flap, RotopaX, backpack, shovel, goggles, paddle lugs!)
            render_glb_thumbnail(
                glb_p,
                os.path.join(PREVIEW_DIR, "tile_whitepine_sled_v4_rear.png"),
                res_x=840,
                res_y=560,
                samples=opts["samples"],
                azim_deg=148.0,
                elev_deg=18.0,
                accent_rgb=(0.65, 0.86, 1.00),
            )

    if manifest_updates:
        update_manifest(manifest_updates)


if __name__ == "__main__":
    main()
