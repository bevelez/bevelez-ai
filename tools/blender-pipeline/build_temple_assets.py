#!/usr/bin/env python3
"""
Headless Blender 4.5 LTS AAA Sculpting Pipeline for TEMPLE OF TIME (bevelez-ai).

Builds high-fidelity sculpted Gothic cathedral architecture, Master Sword & Pedestal
of Time, Monumental Hylian Goddess Statue, Rose & Lancet Tracery, Medieval Oak Pews,
Forged Wrought-Iron Chandelier & Candelabra, Organic Branching Courtyard Tree &
Climbing Ivy, and Ancient Amphorae & Fractured Gothic Rubble.

Usage:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_temple_assets.py -- [--only name1 name2] [--render-only] [--no-render]
"""

import bpy
import bmesh
import math
import os
import sys
import json
import random
import time
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion, noise

# ---------------------------------------------------------------------------
# Paths & Constants
# ---------------------------------------------------------------------------
REPO_ROOT = "/Users/brandonvelez/Documents/GitHub/bevelez-ai"
OUT_DIR = os.path.join(REPO_ROOT, "assets", "temple-v2", "models")
PREVIEW_DIR = "/Users/brandonvelez/.gemini/antigravity/brain/daf184d4-7358-487f-a84f-b5ac49e6d1dd/screenshots_blender"
SHEET_1_PATH = os.path.join(PREVIEW_DIR, "temple_hero_sheet_1.png")
SHEET_2_PATH = os.path.join(PREVIEW_DIR, "temple_hero_sheet_2.png")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene & Material Utilities
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    if scene.world is None:
        w = bpy.data.worlds.new("World")
        scene.world = w


MATERIAL_DEFS = {
    # Master Sword & Pedestal
    "pedestal_stone":    {"color": (0.62, 0.59, 0.53, 1.0), "rough": 0.72, "metal": 0.0,  "coat": 0.0},
    "sword_blade_steel": {"color": (0.78, 0.82, 0.88, 1.0), "rough": 0.18, "metal": 0.96, "coat": 0.25},
    "sword_hilt_blue":   {"color": (0.11, 0.16, 0.44, 1.0), "rough": 0.26, "metal": 0.78, "coat": 0.35},
    "sword_gold":        {"color": (0.86, 0.68, 0.24, 1.0), "rough": 0.22, "metal": 0.94, "coat": 0.15},
    "sword_grip":        {"color": (0.12, 0.24, 0.21, 1.0), "rough": 0.64, "metal": 0.05, "coat": 0.0},
    "stone_emerald":     {"color": (0.05, 0.62, 0.24, 1.0), "rough": 0.06, "metal": 0.05, "coat": 0.6, "emit": (0.04, 0.45, 0.16, 1.0), "emit_str": 0.35},
    "stone_ruby":        {"color": (0.74, 0.06, 0.09, 1.0), "rough": 0.06, "metal": 0.05, "coat": 0.6, "emit": (0.55, 0.04, 0.05, 1.0), "emit_str": 0.35},
    "stone_sapphire":    {"color": (0.07, 0.24, 0.80, 1.0), "rough": 0.06, "metal": 0.05, "coat": 0.6, "emit": (0.06, 0.20, 0.65, 1.0), "emit_str": 0.35},
    # Goddess Statue
    "statue_stone":      {"color": (0.66, 0.63, 0.58, 1.0), "rough": 0.74, "metal": 0.0,  "coat": 0.0},
    "statue_moss":       {"color": (0.20, 0.30, 0.14, 1.0), "rough": 0.92, "metal": 0.0,  "coat": 0.0},
    "statue_bronze_trim":{"color": (0.48, 0.38, 0.22, 1.0), "rough": 0.38, "metal": 0.82, "coat": 0.0},
    # Cathedral Architecture & Tracery
    "cathedral_stone":   {"color": (0.61, 0.57, 0.50, 1.0), "rough": 0.78, "metal": 0.0,  "coat": 0.0},
    "cathedral_trim":    {"color": (0.68, 0.64, 0.56, 1.0), "rough": 0.68, "metal": 0.0,  "coat": 0.0},
    "cathedral_moss":    {"color": (0.19, 0.29, 0.13, 1.0), "rough": 0.94, "metal": 0.0,  "coat": 0.0},
    "tracery_stone":     {"color": (0.58, 0.54, 0.48, 1.0), "rough": 0.76, "metal": 0.0,  "coat": 0.0},
    "tracery_lead":      {"color": (0.13, 0.14, 0.16, 1.0), "rough": 0.46, "metal": 0.86, "coat": 0.0},
    # Pews
    "oak_dark":          {"color": (0.20, 0.12, 0.07, 1.0), "rough": 0.56, "metal": 0.0,  "coat": 0.08},
    "iron_hardware":     {"color": (0.12, 0.12, 0.13, 1.0), "rough": 0.44, "metal": 0.88, "coat": 0.0},
    # Chandelier & Candelabra
    "wrought_iron":      {"color": (0.14, 0.14, 0.16, 1.0), "rough": 0.38, "metal": 0.88, "coat": 0.0},
    "candle_wax":        {"color": (0.88, 0.80, 0.64, 1.0), "rough": 0.48, "metal": 0.0,  "coat": 0.10},
    "candle_wick":       {"color": (0.05, 0.04, 0.04, 1.0), "rough": 0.95, "metal": 0.0,  "coat": 0.0},
    "brazier_gold":      {"color": (0.76, 0.56, 0.22, 1.0), "rough": 0.28, "metal": 0.90, "coat": 0.0},
    # Courtyard Foliage
    "tree_bark":         {"color": (0.24, 0.18, 0.13, 1.0), "rough": 0.88, "metal": 0.0,  "coat": 0.0},
    "foliage_tree_cards":{"color": (0.24, 0.40, 0.15, 1.0), "rough": 0.58, "metal": 0.0,  "coat": 0.0, "double_sided": True},
    "ivy_stem":          {"color": (0.20, 0.22, 0.13, 1.0), "rough": 0.82, "metal": 0.0,  "coat": 0.0},
    "foliage_ivy_cards": {"color": (0.16, 0.34, 0.12, 1.0), "rough": 0.52, "metal": 0.0,  "coat": 0.08, "double_sided": True},
    # Rubble & Amphorae
    "terracotta":        {"color": (0.58, 0.28, 0.18, 1.0), "rough": 0.72, "metal": 0.0,  "coat": 0.0},
    "rubble_stone":      {"color": (0.56, 0.53, 0.48, 1.0), "rough": 0.82, "metal": 0.0,  "coat": 0.0},
    "rubble_moss":       {"color": (0.18, 0.28, 0.12, 1.0), "rough": 0.94, "metal": 0.0,  "coat": 0.0},
}


def get_material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    spec = MATERIAL_DEFS.get(name, {"color": (0.6, 0.6, 0.6, 1.0), "rough": 0.65, "metal": 0.0})
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not spec.get("double_sided", False)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = spec["color"]
        bsdf.inputs["Roughness"].default_value = spec["rough"]
        bsdf.inputs["Metallic"].default_value = spec["metal"]
        if spec.get("coat", 0.0) > 0.0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = spec["coat"]
        if "emit" in spec and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = spec["emit"]
            bsdf.inputs["Emission Strength"].default_value = spec.get("emit_str", 0.25)
    return mat


def create_mesh_object(name, bm, mat_names, collection=None):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if collection is None:
        bpy.context.scene.collection.objects.link(obj)
    else:
        collection.objects.link(obj)
    for mn in mat_names:
        obj.data.materials.append(get_material(mn))
    return obj


def set_active_and_select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    if not isinstance(objs, (list, tuple)):
        objs = [objs]
    for o in objs:
        o.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]


def apply_all_modifiers(obj):
    set_active_and_select(obj)
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception as e:
            print(f"[WARN] Could not apply modifier {mod.name} on {obj.name}: {e}")


def apply_triplanar_uvs(bm, scale=1.0, preserve_materials=None):
    """Assign clean metric triplanar box UVs to faces (optionally skipping card materials)."""
    uv_layer = bm.loops.layers.uv.verify()
    inv_s = 1.0 / max(1e-4, scale)
    for f in bm.faces:
        if preserve_materials and f.material_index in preserve_materials:
            continue
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * inv_s, co.y * inv_s
            elif ax >= ay and ax >= az:
                u, v = co.y * inv_s, co.z * inv_s
            else:
                u, v = co.x * inv_s, co.z * inv_s
            loop[uv_layer].uv = (u, v)


def finalize_object(obj, angle_sharp=42.0, weighted=True, uv_scale=1.0, preserve_uv_mats=None, recalc_normals=True):
    """Recalculate normals, apply smooth shading + angle sharp creases, weighted normals, and UVs."""
    apply_all_modifiers(obj)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if recalc_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    # Mark faces smooth and angle-threshold sharp edges
    thresh = math.radians(angle_sharp)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2:
            ang = e.calc_face_angle(0.0)
            e.smooth = (ang <= thresh)
        else:
            e.smooth = False
    apply_triplanar_uvs(bm, scale=uv_scale, preserve_materials=preserve_uv_mats)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    if weighted and len(obj.data.polygons) > 0:
        mod = obj.modifiers.new("WeightedNormal", 'WEIGHTED_NORMAL')
        mod.mode = 'FACE_AREA_WITH_ANGLE'
        mod.weight = 50
        mod.keep_sharp = True
        apply_all_modifiers(obj)


def join_objects(objs, name):
    objs = [o for o in objs if o is not None and o.type == 'MESH']
    if not objs:
        return None
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    set_active_and_select(objs)
    bpy.ops.object.join()
    res = bpy.context.active_object
    res.name = name
    return res


def ground_object(obj, center_x=True, center_y=True, target_min_z=0.0):
    """Shift mesh vertices so base sits cleanly at Z=target_min_z (Y=0 in glTF)."""
    set_active_and_select(obj)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    verts = obj.data.vertices
    if not verts:
        return
    xs = [v.co.x for v in verts]
    ys = [v.co.y for v in verts]
    zs = [v.co.z for v in verts]
    dx = -0.5 * (min(xs) + max(xs)) if center_x else 0.0
    dy = -0.5 * (min(ys) + max(ys)) if center_y else 0.0
    dz = target_min_z - min(zs)
    for v in verts:
        v.co.x += dx
        v.co.y += dy
        v.co.z += dz
    obj.data.update()


def add_stone_weathering(bm, strength=0.006, freq=3.5, seed=1, z_min=-1e9, z_max=1e9, mat_filter=None, edge_bias=False):
    """Subtle deterministic multi-octave chiseling / edge chip noise on stone vertices."""
    offset = Vector((seed * 17.3, seed * 31.7, seed * 11.1))
    bm.normal_update()
    for v in bm.verts:
        if v.co.z < z_min or v.co.z > z_max:
            continue
        if mat_filter is not None:
            if not any(f.material_index in mat_filter for f in v.link_faces):
                continue
        w = 1.0
        if edge_bias:
            # Stronger micro-chipping near sharp architectural corners
            max_ang = 0.0
            for e in v.link_faces and v.link_edges or []:
                if len(e.link_faces) == 2:
                    max_ang = max(max_ang, e.calc_face_angle(0.0))
            w = 0.25 + 0.75 * min(1.0, max_ang / 1.1)
        p = v.co * freq + offset
        n1 = noise.noise(p)
        n2 = 0.5 * noise.noise(p * 2.3 + Vector((4.1, 7.2, 1.9)))
        v.co += v.normal * (strength * w * (n1 + n2))


# ---------------------------------------------------------------------------
# High-Level Procedural Sculpting Primitives (bmesh)
# ---------------------------------------------------------------------------
def add_loft_rings(bm, rings, closed_u=True, closed_v=False, cap_start=False, cap_end=False,
                   mat_idx=0, assign_uv=False, u_scale=1.0, v_scale=1.0):
    """
    Loft a smooth surface through a sequence of 3D vertex rings (list of lists of Vectors).
    Every ring must have identical length >= 3.
    """
    n_rings = len(rings)
    n_seg = len(rings[0])
    uv_layer = bm.loops.layers.uv.verify() if assign_uv else None
    v_rings = []
    for r in rings:
        v_rings.append([bm.verts.new(Vector(p)) for p in r])

    faces = []
    ring_count = n_rings if closed_v else n_rings - 1
    seg_count = n_seg if closed_u else n_seg - 1
    for i in range(ring_count):
        ni = (i + 1) % n_rings
        r0 = v_rings[i]
        r1 = v_rings[ni]
        v0 = (i / max(1, n_rings - 1)) * v_scale
        v1 = ((i + 1) / max(1, n_rings - 1)) * v_scale
        for j in range(seg_count):
            nj = (j + 1) % n_seg
            u0 = (j / max(1, n_seg)) * u_scale
            u1 = ((j + 1) / max(1, n_seg)) * u_scale
            try:
                f = bm.faces.new((r0[j], r0[nj], r1[nj], r1[j]))
                f.material_index = mat_idx
                f.smooth = True
                if uv_layer:
                    f.loops[0][uv_layer].uv = (u0, v0)
                    f.loops[1][uv_layer].uv = (u1, v0)
                    f.loops[2][uv_layer].uv = (u1, v1)
                    f.loops[3][uv_layer].uv = (u0, v1)
                faces.append(f)
            except ValueError:
                pass

    if cap_start and not closed_v and n_seg >= 3:
        try:
            c = sum((v.co for v in v_rings[0]), Vector()) / n_seg
            cv = bm.verts.new(c)
            for j in range(n_seg):
                nj = (j + 1) % n_seg
                f = bm.faces.new((cv, v_rings[0][nj], v_rings[0][j]))
                f.material_index = mat_idx
                f.smooth = False
                faces.append(f)
        except ValueError:
            pass
    if cap_end and not closed_v and n_seg >= 3:
        try:
            c = sum((v.co for v in v_rings[-1]), Vector()) / n_seg
            cv = bm.verts.new(c)
            for j in range(n_seg):
                nj = (j + 1) % n_seg
                f = bm.faces.new((cv, v_rings[-1][j], v_rings[-1][nj]))
                f.material_index = mat_idx
                f.smooth = False
                faces.append(f)
        except ValueError:
            pass
    return v_rings, faces


def add_lathe_profile(bm, profile_rz, segments=24, center=Vector((0, 0, 0)),
                      angle_offset=0.0, mat_idx=0, cap_bottom=True, cap_top=True,
                      flutes=0, flute_amp=0.0, assign_uv=False):
    """
    Revolve a list of (radius, z) tuples around Z axis at `center`.
    Optional `flutes` carves concave classical column flutes around the circumference!
    """
    rings = []
    for r, z in profile_rz:
        ring = []
        for s in range(segments):
            th = angle_offset + 2.0 * math.pi * s / segments
            rad = r
            if flutes > 0 and flute_amp > 0.0 and r > 1e-4:
                # Smooth concave scallop flutes
                fl = abs(math.sin(0.5 * flutes * th))
                rad = r - flute_amp * (fl ** 1.4)
            ring.append(Vector((center.x + rad * math.cos(th),
                                center.y + rad * math.sin(th),
                                center.z + z)))
        rings.append(ring)
    return add_loft_rings(bm, rings, closed_u=True, closed_v=False,
                          cap_start=cap_bottom, cap_end=cap_top,
                          mat_idx=mat_idx, assign_uv=assign_uv,
                          u_scale=1.0, v_scale=1.0)


def compute_parallel_transport_frames(pts, up_hint=Vector((0, 0, 1)), closed=False):
    """Parallel-transport Bishop frames (T, N, B) along a 3D polyline — zero flip twists."""
    n = len(pts)
    tangents = []
    for i in range(n):
        if closed:
            t = pts[(i + 1) % n] - pts[(i - 1) % n]
        elif i == 0:
            t = pts[1] - pts[0]
        elif i == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[i + 1] - pts[i - 1]
        if t.length < 1e-8:
            t = Vector((0, 0, 1))
        tangents.append(t.normalized())

    frames = []
    t0 = tangents[0]
    hint = up_hint.normalized()
    if abs(t0.dot(hint)) > 0.96:
        hint = Vector((1, 0, 0)) if abs(t0.x) < 0.9 else Vector((0, 1, 0))
    b0 = t0.cross(hint).normalized()
    n0 = b0.cross(t0).normalized()
    frames.append((t0, n0, b0))

    for i in range(1, n):
        t_prev, n_prev, b_prev = frames[-1]
        t_cur = tangents[i]
        axis = t_prev.cross(t_cur)
        if axis.length > 1e-6:
            ang = math.acos(max(-1.0, min(1.0, t_prev.dot(t_cur))))
            q = Quaternion(axis.normalized(), ang)
            n_cur = (q @ n_prev).normalized()
        else:
            n_cur = n_prev.copy()
        n_cur = (n_cur - t_cur * n_cur.dot(t_cur)).normalized()
        b_cur = t_cur.cross(n_cur).normalized()
        frames.append((t_cur, n_cur, b_cur))
    return frames


def add_sweep_profile(bm, spine_pts, profile_2d, closed_spine=False, scales=None,
                      twists=None, up_hint=Vector((0, 0, 1)), cap_ends=True,
                      mat_idx=0, assign_uv=False, v_scale=1.0):
    """
    Sweep a closed 2D cross-section [(x, y), ...] along a 3D spine using parallel-transport frames.
    `x` aligns along frame N, `y` aligns along frame B.
    """
    pts = [Vector(p) for p in spine_pts]
    frames = compute_parallel_transport_frames(pts, up_hint=up_hint, closed=closed_spine)
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        T, N, B = frames[i]
        sx, sy = (1.0, 1.0)
        if scales is not None:
            sc = scales[i]
            sx, sy = (sc, sc) if isinstance(sc, (int, float)) else sc
        tw = twists[i] if twists is not None else 0.0
        ct, st = math.cos(tw), math.sin(tw)
        N2 = N * ct + B * st
        B2 = -N * st + B * ct
        ring = [p + N2 * (px * sx) + B2 * (py * sy) for (px, py) in profile_2d]
        rings.append(ring)
    return add_loft_rings(bm, rings, closed_u=True, closed_v=closed_spine,
                          cap_start=(cap_ends and not closed_spine),
                          cap_end=(cap_ends and not closed_spine),
                          mat_idx=mat_idx, assign_uv=assign_uv,
                          u_scale=1.0, v_scale=v_scale)


def circle_profile(r, segs=12, aspect=1.0):
    return [(r * math.cos(2 * math.pi * i / segs),
             r * aspect * math.sin(2 * math.pi * i / segs)) for i in range(segs)]


def chamfer_rect_profile(w, h, chamfer=0.015):
    hw, hh = w * 0.5, h * 0.5
    c = min(chamfer, hw * 0.45, hh * 0.45)
    return [
        (-hw + c, -hh), (hw - c, -hh),
        (hw, -hh + c), (hw, hh - c),
        (hw - c, hh), (-hw + c, hh),
        (-hw, hh - c), (-hw, -hh + c),
    ]


def gothic_rib_profile(w=0.22, d=0.26):
    """Authentic medieval Gothic pear-shaped keel roll + flanking cavetto hollows + stepped fillets."""
    hw, hd = w * 0.5, d * 0.5
    return [
        (-hw, -hd),
        (hw, -hd),
        (hw, -hd * 0.35),
        (hw * 0.72, -hd * 0.25),
        (hw * 0.60, hd * 0.08),
        (hw * 0.72, hd * 0.38),
        (hw * 0.48, hd * 0.74),
        (hw * 0.18, hd * 0.96),
        (0.0, hd),
        (-hw * 0.18, hd * 0.96),
        (-hw * 0.48, hd * 0.74),
        (-hw * 0.72, hd * 0.38),
        (-hw * 0.60, hd * 0.08),
        (-hw * 0.72, -hd * 0.25),
        (-hw, -hd * 0.35),
    ]


def eval_cubic_bezier(p0, p1, p2, p3, steps=16):
    p0, p1, p2, p3 = Vector(p0), Vector(p1), Vector(p2), Vector(p3)
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        p = (mt**3) * p0 + 3 * (mt**2) * t * p1 + 3 * mt * (t**2) * p2 + (t**3) * p3
        pts.append(p)
    return pts


def add_beveled_box(bm, size, center=Vector((0, 0, 0)), rot_euler=(0, 0, 0),
                    bevel_width=0.015, bevel_segs=2, mat_idx=0):
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = ret["verts"]
    edges = list({e for v in verts for e in v.link_edges})
    faces = list({f for v in verts for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.smooth = True
    if bevel_width > 1e-5:
        b = bmesh.ops.bevel(bm, geom=edges, offset=bevel_width, offset_type='OFFSET',
                            segments=bevel_segs, profile=0.5, affect='EDGES', clamp_overlap=True)
        for f in b.get("faces", []):
            f.material_index = mat_idx
            f.smooth = True
    return verts


def add_faceted_gem(bm, center, radius=0.065, height=0.11, sides=8, mat_idx=0, rot_euler=(0, 0, 0)):
    """Brilliant/emerald-cut faceted gemstone with crown table, pavilion, and beveled girdle."""
    c = Vector(center)
    R = Euler(rot_euler, 'XYZ').to_matrix()
    profile = [
        (0.001, -height * 0.50),
        (radius * 0.62, -height * 0.22),
        (radius * 1.00, -height * 0.04),
        (radius * 1.00,  height * 0.06),
        (radius * 0.72,  height * 0.34),
        (radius * 0.42,  height * 0.50),
    ]
    rings = []
    for r, z in profile:
        ring = []
        for s in range(sides):
            th = 2.0 * math.pi * s / sides
            lp = Vector((r * math.cos(th), r * math.sin(th), z))
            ring.append(c + R @ lp)
        rings.append(ring)
    _, faces = add_loft_rings(bm, rings, closed_u=True, closed_v=False,
                              cap_start=False, cap_end=True, mat_idx=mat_idx)
    for f in faces:
        f.smooth = False  # Crisp sparkling jewel facets!


def add_triforce_relief(bm, center, width=0.42, depth=0.045, bar_w=0.045,
                        normal_axis='-Y', mat_idx=0, solid_triangles=False):
    """Sculpt a 3D beveled Triforce emblem (3 hollow or solid chamfered equilateral triangles)."""
    h_full = width * math.sqrt(3.0) * 0.5
    sub_w = width * 0.5
    sub_h = h_full * 0.5

    # Local 2D centers of the 3 equilateral triangles (top, bottom-left, bottom-right)
    tri_bases = [
        (0.0, 0.0),                  # Top triangle base at y=0 -> apex at sub_h
        (-sub_w * 0.5, -sub_h),      # Bottom-left
        (sub_w * 0.5, -sub_h),       # Bottom-right
    ]

    c = Vector(center)
    if normal_axis == '-Y':
        ax_u = Vector((1, 0, 0))
        ax_v = Vector((0, 0, 1))
        ax_n = Vector((0, -1, 0))
    elif normal_axis == '+Y':
        ax_u = Vector((-1, 0, 0))
        ax_v = Vector((0, 0, 1))
        ax_n = Vector((0, 1, 0))
    else:
        ax_u = Vector((1, 0, 0))
        ax_v = Vector((0, 1, 0))
        ax_n = Vector((0, 0, 1))

    def to_world(u, v, d):
        return c + ax_u * u + ax_v * v + ax_n * d

    for bx, by in tri_bases:
        # 3 outer vertices of this equilateral triangle
        p0 = (bx - sub_w * 0.5, by)
        p1 = (bx + sub_w * 0.5, by)
        p2 = (bx, by + sub_h)
        tcx = (p0[0] + p1[0] + p2[0]) / 3.0
        tcy = (p0[1] + p1[1] + p2[1]) / 3.0

        if solid_triangles:
            # Beveled pyramidal plaque triangle (back, beveled front edge, subtle raised ridge)
            back = [to_world(p[0], p[1], 0.0) for p in (p0, p1, p2)]
            mid = [to_world(p[0], p[1], depth * 0.65) for p in (p0, p1, p2)]
            front = [to_world(tcx + (p[0] - tcx) * 0.80, tcy + (p[1] - tcy) * 0.80, depth)
                     for p in (p0, p1, p2)]
            add_loft_rings(bm, [back, mid, front], closed_u=True, closed_v=False,
                           cap_start=False, cap_end=True, mat_idx=mat_idx)
        else:
            # Hollow 3D beveled stone/gold triangular frame (3 mitered beveled bars)
            scale_in = max(0.25, 1.0 - (bar_w * 3.2) / sub_w)
            outer_2d = [p0, p1, p2]
            inner_2d = [(tcx + (p[0] - tcx) * scale_in, tcy + (p[1] - tcy) * scale_in)
                        for p in outer_2d]
            # Sweep beveled cross section around the 3 triangle sides
            for s_idx in range(3):
                oa = outer_2d[s_idx]
                ob = outer_2d[(s_idx + 1) % 3]
                ia = inner_2d[s_idx]
                ib = inner_2d[(s_idx + 1) % 3]
                # Cross-section rings along the bar (chamfered front and back)
                b_frac = 0.16
                # 6-point beveled cross section between outer & inner edge
                def bar_ring(o_pt, i_pt):
                    ou, ov = o_pt
                    iu, iv = i_pt
                    mu = lambda t: ou + (iu - ou) * t
                    mv = lambda t: ov + (iv - ov) * t
                    return [
                        to_world(ou, ov, -depth * 0.5),
                        to_world(ou, ov,  depth * 0.30),
                        to_world(mu(b_frac), mv(b_frac), depth * 0.5),
                        to_world(mu(1.0 - b_frac), mv(1.0 - b_frac), depth * 0.5),
                        to_world(iu, iv,  depth * 0.30),
                        to_world(iu, iv, -depth * 0.5),
                    ]
                r_a = bar_ring(oa, ia)
                r_b = bar_ring(ob, ib)
                add_loft_rings(bm, [r_a, r_b], closed_u=True, closed_v=False,
                               cap_start=False, cap_end=False, mat_idx=mat_idx)


def add_moss_patch(bm, center, radius_x=0.14, radius_y=0.12, height=0.04,
                   normal=Vector((0, 0, 1)), seed=1, mat_idx=1, segs_u=10, segs_v=5):
    """Organic bumpy mossy cushion clinging to stone ledges/shoulders."""
    rng = random.Random(seed)
    c = Vector(center)
    n = normal.normalized()
    up = Vector((1, 0, 0)) if abs(n.z) > 0.9 else Vector((0, 0, 1))
    tx = up.cross(n).normalized()
    ty = n.cross(tx).normalized()
    rings = []
    for iv in range(segs_v):
        frac = (iv + 0.15) / segs_v  # 0.03 .. 1.0 (bottom edge to near top)
        ring_r = math.cos(frac * math.pi * 0.48)
        ring_h = math.sin(frac * math.pi * 0.5) * height
        ring = []
        for iu in range(segs_u):
            th = 2.0 * math.pi * iu / segs_u
            wobble = 0.78 + 0.34 * noise.noise(Vector((math.cos(th)*1.8 + seed, math.sin(th)*1.8, frac*2.1)))
            rx = radius_x * ring_r * wobble
            ry = radius_y * ring_r * wobble
            h_bump = ring_h * (0.75 + 0.45 * abs(noise.noise(Vector((rx*9+seed, ry*9, seed*0.7)))))
            p = c + tx * (rx * math.cos(th)) + ty * (ry * math.sin(th)) + n * h_bump
            ring.append(p)
        rings.append(ring)
    add_loft_rings(bm, rings, closed_u=True, closed_v=False, cap_start=False, cap_end=True, mat_idx=mat_idx)


# ===========================================================================
# ASSET 1: MASTER SWORD & PEDESTAL OF TIME (master_sword_pedestal.glb)
# Target: ~12K - 20K tris
# Materials: pedestal_stone, sword_blade_steel, sword_hilt_blue, sword_gold,
#            sword_grip, stone_emerald, stone_ruby, stone_sapphire
# ===========================================================================
def build_master_sword_pedestal():
    mats = [
        "pedestal_stone",     # 0
        "sword_blade_steel",  # 1
        "sword_hilt_blue",    # 2
        "sword_gold",         # 3
        "sword_grip",         # 4
        "stone_emerald",      # 5
        "stone_ruby",         # 6
        "stone_sapphire",     # 7
    ]
    bm = bmesh.new()

    # --- 1A. Multi-tiered Octagonal Pedestal of Time (with beveled arrises & moldings) ---
    # We build a 16-vertex chamfered octagon ring function so every octagonal corner has a real chamfer!
    def chamfer_oct_ring(r, z, chamfer_ratio=0.14):
        pts = []
        for k in range(8):
            a0 = (k + 0.5) * math.pi / 4.0  # Flat face facing -Y!
            a_prev = a0 - math.pi / 8.0 * chamfer_ratio
            a_next = a0 + math.pi / 8.0 * chamfer_ratio
            # Place 2 vertices straddling each octagon vertex for crisp beveled corners
            r_corner = r / math.cos(math.pi / 8.0)
            # Corner position between face k and k+1
            p_c = Vector((r_corner * math.cos(a0), r_corner * math.sin(a0), z))
            p_prev_c = Vector((r_corner * math.cos(a0 - math.pi/4.0), r_corner * math.sin(a0 - math.pi/4.0), z))
            p_next_c = Vector((r_corner * math.cos(a0 + math.pi/4.0), r_corner * math.sin(a0 + math.pi/4.0), z))
            pts.append(p_c.lerp(p_prev_c, chamfer_ratio * 0.5))
            pts.append(p_c.lerp(p_next_c, chamfer_ratio * 0.5))
        return pts

    pedestal_profile = [
        # Lower broad stepped octagonal plinth
        (1.08, 0.00),
        (1.08, 0.12),
        (1.04, 0.16),
        (0.95, 0.17),
        (0.92, 0.21),
        # Second recessed stepped tier with ogee/torus molding
        (0.86, 0.22),
        (0.86, 0.34),
        (0.82, 0.38),
        (0.75, 0.40),
        (0.77, 0.43),
        (0.74, 0.46),
        # Main octagonal pedestal body (gentle taper)
        (0.67, 0.48),
        (0.64, 0.72),
        (0.61, 0.96),
        # Projecting carved Gothic cornice cap
        (0.64, 1.00),
        (0.70, 1.05),
        (0.72, 1.11),
        (0.69, 1.15),
        (0.58, 1.16),
        # Raised sword-socket stone collar
        (0.42, 1.17),
        (0.39, 1.24),
        (0.35, 1.26),
        (0.14, 1.26),
        (0.08, 1.19),  # recessed socket funnel around blade
    ]
    ped_rings = [chamfer_oct_ring(r, z, 0.15) for (r, z) in pedestal_profile]
    add_loft_rings(bm, ped_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=0)

    # Recessed carved moldings & corner pilasters on all 8 faces of the pedestal body
    for k in range(8):
        ang = k * math.pi / 4.0  # Face k=6 is -Y (front), k=2 is +Y
        n_dir = Vector((math.cos(ang), math.sin(ang), 0.0))
        t_dir = Vector((-math.sin(ang), math.cos(ang), 0.0))
        # Flanking carved corner pilaster ribs on each octagon face
        for side in (-1.0, 1.0):
            base_p = n_dir * 0.655 + t_dir * (side * 0.20) + Vector((0, 0, 0.73))
            add_beveled_box(bm, (0.045, 0.045, 0.48), center=base_p,
                            rot_euler=(0, 0, ang), bevel_width=0.008, bevel_segs=2, mat_idx=0)
        # Carved horizontal molding frame top/bottom on each side face
        for hz in (0.52, 0.94):
            fp = n_dir * 0.648 + Vector((0, 0, hz))
            add_beveled_box(bm, (0.04, 0.36, 0.036), center=fp,
                            rot_euler=(0, 0, ang), bevel_width=0.007, bevel_segs=2, mat_idx=0)

    # Sculpted 3D Triforce Crest Relief on FRONT face (-Y, facing viewer)
    # Recessed stone tablet + deeply beveled carved border + golden Triforce inlay
    add_beveled_box(bm, (0.48, 0.055, 0.42), center=Vector((0.0, -0.652, 0.73)),
                    bevel_width=0.014, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0.40, 0.028, 0.34), center=Vector((0.0, -0.674, 0.73)),
                    bevel_width=0.008, bevel_segs=2, mat_idx=0)
    add_triforce_relief(bm, center=Vector((0.0, -0.688, 0.74)), width=0.33,
                        depth=0.032, bar_w=0.034, normal_axis='-Y', mat_idx=3, solid_triangles=True)
    # Matching carved stone Triforce crest on rear (+Y) and flanking side faces (±X)
    add_triforce_relief(bm, center=Vector((0.0, 0.660, 0.74)), width=0.26,
                        depth=0.024, bar_w=0.028, normal_axis='+Y', mat_idx=0, solid_triangles=True)

    # Ornate chamfered octagonal stone collar & gold inlaid socket surround
    add_beveled_box(bm, (0.20, 0.105, 0.036), center=Vector((0.0, 0.0, 1.262)),
                    bevel_width=0.008, bevel_segs=2, mat_idx=3)

    # Subtle weathered stone chiseling on pedestal edges (excluding gold/gem parts)
    add_stone_weathering(bm, strength=0.0045, freq=4.2, seed=7, z_min=0.02, z_max=1.25, mat_filter={0}, edge_bias=True)

    # --- 1B. THE MASTER SWORD (heroic scale! embedded vertically at X=0, Y=0, Z=1.16..2.72m) ---
    # 1) Broad Double-Edged Diamond-Section Blade with crisp central fuller groove + beveled ricasso
    def blade_ring(z, half_w, thick, fuller_d=0.0048, fuller_w=0.017, ricasso=False):
        fw = min(fuller_w, half_w * 0.42)
        if ricasso:
            return [
                Vector(( half_w,       0.0,          z)),
                Vector(( half_w*0.82,  thick*0.72,   z)),
                Vector(( fw,           thick,        z)),
                Vector(( 0.0,          thick*0.92,   z)),
                Vector((-fw,           thick,        z)),
                Vector((-half_w*0.82,  thick*0.72,   z)),
                Vector((-half_w,       0.0,          z)),
                Vector((-half_w*0.82, -thick*0.72,   z)),
                Vector((-fw,          -thick,        z)),
                Vector(( 0.0,         -thick*0.92,   z)),
                Vector(( fw,          -thick,        z)),
                Vector(( half_w*0.82, -thick*0.72,   z)),
            ]
        return [
            Vector(( half_w,       0.0,                z)),
            Vector(( half_w*0.58,  thick*0.64,         z)),
            Vector(( fw,           thick,              z)),
            Vector(( 0.0,          thick - fuller_d,   z)),
            Vector((-fw,           thick,              z)),
            Vector((-half_w*0.58,  thick*0.64,         z)),
            Vector((-half_w,       0.0,                z)),
            Vector((-half_w*0.58, -thick*0.64,         z)),
            Vector((-fw,          -thick,              z)),
            Vector(( 0.0,         -(thick - fuller_d), z)),
            Vector(( fw,          -thick,              z)),
            Vector(( half_w*0.58, -thick*0.64,         z)),
        ]

    blade_stations = [
        (1.16, 0.045, 0.0145, 0.0040, False),
        (1.30, 0.048, 0.0154, 0.0046, False),
        (1.46, 0.052, 0.0165, 0.0050, False),
        (1.62, 0.055, 0.0172, 0.0050, False),
        # Iconic Master Sword ricasso flare & twin shoulder notches
        (1.68, 0.072, 0.0182, 0.0024, True),
        (1.73, 0.058, 0.0190, 0.0014, True),
        (1.81, 0.074, 0.0205, 0.0010, True),
        (1.88, 0.066, 0.0218, 0.0005, True),
        (1.93, 0.054, 0.0235, 0.0000, True),
    ]
    b_rings = [blade_ring(z, hw, th, fd, 0.016, ric) for (z, hw, th, fd, ric) in blade_stations]
    add_loft_rings(bm, b_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=1)

    # Raised golden Triforce emblem etched onto both faces of the ricasso!
    add_triforce_relief(bm, center=Vector((0.0, -0.0202, 1.80)), width=0.054,
                        depth=0.0045, bar_w=0.006, normal_axis='-Y', mat_idx=3, solid_triangles=True)
    add_triforce_relief(bm, center=Vector((0.0,  0.0202, 1.80)), width=0.054,
                        depth=0.0045, bar_w=0.006, normal_axis='+Y', mat_idx=3, solid_triangles=True)

    # 2) Iconic Sweeping Winged Royal-Blue & Gold Crossguard (bold heroic wingspan ~0.78m!)
    hub_profile = [
        (1.86, 0.068, 0.030),
        (1.91, 0.092, 0.044),
        (1.98, 0.104, 0.052),
        (2.05, 0.094, 0.048),
        (2.11, 0.066, 0.035),
        (2.14, 0.042, 0.030),
    ]
    hub_rings = []
    for z, rx, ry in hub_profile:
        ring = [Vector((rx * math.cos(2*math.pi*s/16), ry * math.sin(2*math.pi*s/16), z)) for s in range(16)]
        hub_rings.append(ring)
    add_loft_rings(bm, hub_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=2)

    # Gold beveled bezel + faceted golden diamond jewel on BOTH front (-Y) and back (+Y) of crossguard hub
    for sgn in (-1.0, 1.0):
        bez_center = Vector((0.0, sgn * 0.051, 1.985))
        bez_r0 = [bez_center + Vector((0.044*math.cos(k*math.pi/2), 0, 0.062*math.sin(k*math.pi/2))) for k in range(4)]
        bez_r1 = [bez_center + Vector((0.032*math.cos(k*math.pi/2), sgn*0.018, 0.046*math.sin(k*math.pi/2))) for k in range(4)]
        bez_r2 = [bez_center + Vector((0.001*math.cos(k*math.pi/2), sgn*0.028, 0.001*math.sin(k*math.pi/2))) for k in range(4)]
        add_loft_rings(bm, [bez_r0, bez_r1, bez_r2], closed_u=True, closed_v=False,
                       cap_start=False, cap_end=False, mat_idx=3)

    # Twin sculpted sweeping curved blue crossguard WINGS (left & right, bold Bezier loft + faceted wing ridge)
    wing_profile_base = [
        ( 0.000,  0.044),  # Top spine ridge
        ( 0.026,  0.024),  # Front upper bevel
        ( 0.034,  0.000),  # Front center crest
        ( 0.024, -0.028),  # Front lower bevel
        ( 0.000, -0.044),  # Bottom keel edge
        (-0.024, -0.028),  # Back lower bevel
        (-0.034,  0.000),  # Back center crest
        (-0.026,  0.024),  # Back upper bevel
    ]
    for side in (-1.0, 1.0):
        spine = eval_cubic_bezier(
            (side * 0.068, 0.0, 1.985),
            (side * 0.175, 0.0, 1.905),
            (side * 0.315, 0.0, 1.995),
            (side * 0.395, 0.0, 2.185),
            steps=22
        )
        scales = []
        for i in range(len(spine)):
            t = i / (len(spine) - 1)
            sy = 1.08 * math.sin(math.pi * (0.14 + 0.80 * t)) + 0.22 * (1.0 - t)
            sx = (1.0 - 0.72 * (t ** 1.3))
            scales.append((max(0.18, sx), max(0.14, sy)))
        add_sweep_profile(bm, spine, wing_profile_base, closed_spine=False, scales=scales,
                          up_hint=Vector((0, 1, 0)), cap_ends=True, mat_idx=2)

        # Secondary scalloped lower feather-blade tier tucked cleanly beneath each wing
        spine_sub = eval_cubic_bezier(
            (side * 0.086, 0.0, 1.930),
            (side * 0.172, 0.0, 1.870),
            (side * 0.262, 0.0, 1.920),
            (side * 0.308, 0.0, 2.025),
            steps=14
        )
        scales_sub = [(0.65 * (1.0 - 0.7 * i / 14), 0.68 * (1.0 - 0.75 * i / 14)) for i in range(len(spine_sub))]
        add_sweep_profile(bm, spine_sub, wing_profile_base, closed_spine=False, scales=scales_sub,
                          up_hint=Vector((0, 1, 0)), cap_ends=True, mat_idx=2)

        # Gold ornamental accent trim ridge cradling the upper wing shoulder
        spine_gold = eval_cubic_bezier(
            (side * 0.060, 0.0, 2.045),
            (side * 0.148, 0.0, 2.008),
            (side * 0.240, 0.0, 2.060),
            (side * 0.305, 0.0, 2.165),
            steps=14
        )
        gold_prof = circle_profile(0.011, segs=8)
        g_scales = [1.0 - 0.65 * (i / 14) for i in range(len(spine_gold))]
        add_sweep_profile(bm, spine_gold, gold_prof, closed_spine=False, scales=g_scales,
                          up_hint=Vector((0, 1, 0)), cap_ends=True, mat_idx=3)

    # Gold guard-to-grip collar rings
    collar_prof = [
        (0.046, 2.12), (0.054, 2.14), (0.042, 2.165), (0.036, 2.19),
    ]
    add_lathe_profile(bm, collar_prof, segments=24, mat_idx=3, cap_bottom=True, cap_top=True)

    # 3) Leather-Wrapped Ribbed Grip (z = 2.18 .. 2.57m)
    grip_rings = []
    n_grip_z = 30
    n_grip_s = 24
    for iz in range(n_grip_z + 1):
        t = iz / n_grip_z
        z = 2.185 + t * 0.385
        waist = 1.0 + 0.12 * math.sin(math.pi * t)
        rx = 0.0315 * waist
        ry = 0.0265 * waist
        ring = []
        for s in range(n_grip_s):
            th = 2.0 * math.pi * s / n_grip_s
            h1 = math.sin(th * 4.0 + t * math.pi * 12.0)
            h2 = math.sin(th * 4.0 - t * math.pi * 12.0)
            rib = 0.0028 * max(0.0, max(h1, h2))
            ring.append(Vector(((rx + rib) * math.cos(th), (ry + rib) * math.sin(th), z)))
        grip_rings.append(ring)
    add_loft_rings(bm, grip_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=4)

    # 4) Faceted Lotus-Collar & Blue/Gold Pommel (z = 2.56 .. 2.79m)
    pommel_gold_collar = [
        (0.033, 2.565), (0.046, 2.588), (0.039, 2.612),
    ]
    add_lathe_profile(bm, pommel_gold_collar, segments=20, mat_idx=3, cap_bottom=True, cap_top=False)

    pommel_blue = [
        (0.039, 2.610), (0.056, 2.665), (0.050, 2.718),
        (0.033, 2.752), (0.015, 2.776),
    ]
    add_lathe_profile(bm, pommel_blue, segments=8, mat_idx=2, cap_bottom=False, cap_top=True)

    pommel_cap = [
        (0.030, 2.748), (0.020, 2.778), (0.005, 2.802),
    ]
    add_lathe_profile(bm, pommel_cap, segments=14, mat_idx=3, cap_bottom=True, cap_top=True)

    # --- 1C. THREE FLANKING SPIRITUAL STONE PEDESTALS + FACETED JEWELS ---
    # Positioned cleanly outside the lower octagonal dais plinth (zero step clipping!)
    stone_stations = [
        ("emerald",  Vector((-1.14, -0.82, 0.0)), 0.74, 5),
        ("ruby",     Vector(( 0.00, -1.34, 0.0)), 0.56, 6),
        ("sapphire", Vector(( 1.14, -0.82, 0.0)), 0.74, 7),
    ]
    for kind, pos, col_h, gem_mat in stone_stations:
        # Carved fluted stone column pedestal
        base_prof = [
            (0.24, 0.00),
            (0.24, 0.06),
            (0.21, 0.09),
            (0.18, 0.11),
            (0.15, 0.14),
        ]
        add_lathe_profile(bm, base_prof, segments=12, center=pos, mat_idx=0, cap_bottom=True, cap_top=False)
        # Fluted shaft (12 concave flutes)
        shaft_prof = [
            (0.140, 0.14),
            (0.132, col_h * 0.50),
            (0.125, col_h - 0.13),
        ]
        add_lathe_profile(bm, shaft_prof, segments=36, center=pos, mat_idx=0,
                          cap_bottom=False, cap_top=False, flutes=12, flute_amp=0.012)
        # Flaring carved stone capital
        cap_prof = [
            (0.135, col_h - 0.13),
            (0.165, col_h - 0.08),
            (0.215, col_h - 0.03),
            (0.220, col_h),
            (0.185, col_h + 0.01),
        ]
        add_lathe_profile(bm, cap_prof, segments=12, center=pos, mat_idx=0, cap_bottom=False, cap_top=True)
        # Ornate bronze/gold offering dish cradling the Spiritual Stone
        dish_prof = [
            (0.145, col_h + 0.008),
            (0.175, col_h + 0.032),
            (0.205, col_h + 0.068),
            (0.195, col_h + 0.075),
            (0.148, col_h + 0.044),
            (0.060, col_h + 0.032),
        ]
        add_lathe_profile(bm, dish_prof, segments=20, center=pos, mat_idx=3, cap_bottom=True, cap_top=True)

        gem_base = pos + Vector((0.0, 0.0, col_h + 0.125))
        if kind == "emerald":
            # Kokiri's Emerald: swirling golden triple-whorl setting + 3 teardrop emeralds
            for k in range(3):
                a = k * 2.0 * math.pi / 3.0 - math.pi * 0.5
                offset = Vector((0.055 * math.cos(a), 0.055 * math.sin(a), 0.015))
                # Swept gold swirl arm
                swirl = eval_cubic_bezier(
                    gem_base + Vector((0, 0, -0.055)),
                    gem_base + Vector((0.095*math.cos(a - 0.35), 0.095*math.sin(a - 0.35), -0.02)),
                    gem_base + Vector((0.105*math.cos(a + 0.25), 0.105*math.sin(a + 0.25),  0.045)),
                    gem_base + Vector((0.045*math.cos(a + 0.55), 0.045*math.sin(a + 0.55),  0.065)),
                    steps=10
                )
                add_sweep_profile(bm, swirl, circle_profile(0.012, 8),
                                  scales=[1.0 - 0.55*i/10 for i in range(11)], mat_idx=3)
                add_faceted_gem(bm, gem_base + offset, radius=0.042, height=0.092, sides=6,
                                mat_idx=gem_mat, rot_euler=(0.35*math.sin(a), -0.35*math.cos(a), a))
            add_faceted_gem(bm, gem_base + Vector((0, 0, 0.04)), radius=0.050, height=0.105, sides=6, mat_idx=gem_mat)

        elif kind == "ruby":
            # Goron's Ruby: bold golden flame-claw crest + large faceted ruby + flanking rubies
            for k in range(4):
                a = k * math.pi * 0.5 + math.pi * 0.25
                claw = eval_cubic_bezier(
                    gem_base + Vector((0.04*math.cos(a), 0.04*math.sin(a), -0.06)),
                    gem_base + Vector((0.105*math.cos(a), 0.105*math.sin(a), -0.01)),
                    gem_base + Vector((0.110*math.cos(a), 0.110*math.sin(a),  0.075)),
                    gem_base + Vector((0.055*math.cos(a), 0.055*math.sin(a),  0.115)),
                    steps=10
                )
                add_sweep_profile(bm, claw, circle_profile(0.014, 8),
                                  scales=[1.1 - 0.72*i/10 for i in range(11)], mat_idx=3)
            add_faceted_gem(bm, gem_base + Vector((0, 0, 0.032)), radius=0.072, height=0.125, sides=8, mat_idx=gem_mat)
            for sgn in (-1.0, 1.0):
                add_faceted_gem(bm, gem_base + Vector((sgn * 0.078, -0.01, -0.005)),
                                radius=0.032, height=0.068, sides=6, mat_idx=gem_mat, rot_euler=(0, sgn*0.45, 0))

        elif kind == "sapphire":
            # Zora's Sapphire: regal silver-gold crescent mount + triangular triad of oval sapphires
            crescent = eval_cubic_bezier(
                gem_base + Vector((-0.095, 0.0,  0.085)),
                gem_base + Vector((-0.085, 0.0, -0.055)),
                gem_base + Vector(( 0.085, 0.0, -0.055)),
                gem_base + Vector(( 0.095, 0.0,  0.085)),
                steps=14
            )
            add_sweep_profile(bm, crescent, circle_profile(0.014, 8),
                              scales=[0.55 + 0.55*math.sin(math.pi*i/14) for i in range(15)],
                              up_hint=Vector((0, 1, 0)), mat_idx=3)
            tri_pos = [
                Vector(( 0.000, 0.0,  0.068)),
                Vector((-0.052, 0.0, -0.004)),
                Vector(( 0.052, 0.0, -0.004)),
            ]
            for tp in tri_pos:
                add_faceted_gem(bm, gem_base + tp, radius=0.044, height=0.086, sides=8,
                                mat_idx=gem_mat, rot_euler=(math.pi * 0.12, 0, 0))

    obj = create_mesh_object("MasterSwordPedestal", bm, mats)
    finalize_object(obj, angle_sharp=38.0, weighted=True, uv_scale=1.0)
    ground_object(obj, center_x=True, center_y=False, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 2: MONUMENTAL HYLIAN GODDESS STATUE (goddess_statue.glb)
# Target: ~12K - 18K tris | ~3.45m tall
# Materials: statue_stone, statue_moss, statue_bronze_trim
# ===========================================================================
def build_goddess_statue():
    mats = ["statue_stone", "statue_moss", "statue_bronze_trim"]
    bm = bmesh.new()

    # --- 2A. Carved Gothic Stone Plinth (z = 0.00 .. 0.92m) ---
    def chamfer_sq_ring(hw, z, ch=0.12):
        c = hw * ch
        return [
            Vector((-hw + c, -hw, z)), Vector(( hw - c, -hw, z)),
            Vector(( hw, -hw + c, z)), Vector(( hw,  hw - c, z)),
            Vector(( hw - c,  hw, z)), Vector((-hw + c,  hw, z)),
            Vector((-hw,  hw - c, z)), Vector((-hw, -hw + c, z)),
        ]

    plinth_prof = [
        (0.64, 0.00), (0.64, 0.10), (0.61, 0.14), (0.56, 0.16),
        (0.54, 0.22), (0.50, 0.26), (0.48, 0.30),
        (0.47, 0.72),
        (0.50, 0.76), (0.56, 0.81), (0.58, 0.87), (0.55, 0.91), (0.50, 0.92),
    ]
    p_rings = [chamfer_sq_ring(hw, z, 0.14) for (hw, z) in plinth_prof]
    add_loft_rings(bm, p_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=0)

    # Recessed Gothic blind-arch tracery moldings on all 4 plinth dado faces
    for k in range(4):
        ang = k * math.pi * 0.5
        R = Matrix.Rotation(ang, 3, 'Z')
        # Pointed blind arch frame on face -Y rotated by k*90 deg
        arch_pts = []
        for i in range(9):
            t = i / 8.0
            x = -0.24 + 0.24 * t
            z = 0.56 + 0.14 * math.sin(t * math.pi * 0.5)
            arch_pts.append(R @ Vector((x, -0.475, z)))
        for i in range(1, 9):
            t = i / 8.0
            x = 0.24 * t
            z = 0.70 - 0.14 * (1.0 - math.cos(t * math.pi * 0.5))
            arch_pts.append(R @ Vector((x, -0.475, z)))
        # Extend down jambs
        jamb_l = [R @ Vector((-0.24, -0.475, 0.33)), R @ Vector((-0.24, -0.475, 0.56))]
        jamb_r = [R @ Vector(( 0.24, -0.475, 0.56)), R @ Vector(( 0.24, -0.475, 0.33))]
        full_arc = jamb_l + arch_pts[1:-1] + jamb_r
        add_sweep_profile(bm, full_arc, chamfer_rect_profile(0.036, 0.036, 0.008),
                          up_hint=(R @ Vector((0, -1, 0))), cap_ends=True, mat_idx=0)

    # Bronze architectural inlay band circling the plinth neck
    bronze_rings = [chamfer_sq_ring(0.505, 0.745, 0.14), chamfer_sq_ring(0.520, 0.768, 0.14),
                    chamfer_sq_ring(0.505, 0.790, 0.14)]
    add_loft_rings(bm, bronze_rings, closed_u=True, closed_v=False, mat_idx=2)

    # --- 2B. Monumental Draped Classical Robe & Torso (z = 0.90 .. 2.74m) ---
    # Smooth 36-segment anatomical loft with sculptural vertical cloth-fold drapery waves!
    robe_stations = [
        # (z, rx, ry, y_shift, fold_amp, fold_freq)
        (0.90, 0.45, 0.42,  0.02, 0.042, 9),   # Hem pooling gracefully on plinth
        (0.98, 0.43, 0.39,  0.01, 0.046, 9),
        (1.12, 0.39, 0.35,  0.00, 0.044, 9),
        (1.28, 0.35, 0.31, -0.01, 0.040, 9),
        (1.45, 0.32, 0.28, -0.02, 0.035, 8),
        (1.62, 0.29, 0.25, -0.02, 0.030, 8),
        (1.78, 0.27, 0.23, -0.01, 0.026, 8),
        (1.94, 0.24, 0.21,  0.00, 0.020, 7),
        (2.08, 0.215, 0.185, 0.00, 0.014, 7),  # Cinched high waist girdle
        (2.20, 0.245, 0.210, -0.01, 0.016, 7), # Draped bodice / ribcage
        (2.34, 0.285, 0.230, -0.02, 0.018, 7), # Chest / cloak mantle swell
        (2.48, 0.335, 0.220, -0.01, 0.018, 6), # Draped broad mantle shoulders
        (2.58, 0.295, 0.200,  0.00, 0.012, 6),
        (2.67, 0.165, 0.155,  0.01, 0.006, 5), # Cloaked neck/collar base
        (2.74, 0.115, 0.115,  0.01, 0.002, 5),
    ]
    n_seg = 40
    robe_rings = []
    for idx, (z, rx, ry, yc, famp, ffreq) in enumerate(robe_stations):
        t_z = idx / (len(robe_stations) - 1)
        ring = []
        for s in range(n_seg):
            th = 2.0 * math.pi * s / n_seg
            # Multi-harmonic catenary cloth folds: deep vertical pleats + gentle secondary creases
            # Plus subtle diagonal cloak drape wrap
            fold1 = math.sin(th * ffreq + 0.65 * math.sin(t_z * 3.1))
            fold2 = 0.45 * math.sin(th * (ffreq * 2 - 1) - 1.2 * t_z + 0.7)
            fold3 = 0.22 * math.cos(th * 3.0 + 1.8 * t_z)
            # Slightly smoother over chest front (-Y, th ~ -pi/2)
            front_soft = 1.0 - 0.35 * max(0.0, -math.sin(th)) * (1.0 if z > 2.08 else 0.3)
            dr = famp * front_soft * (fold1 + fold2 + fold3)
            # Slight graceful bell sweep backward at bottom train (+Y)
            train = 0.09 * ((1.0 - t_z) ** 2.2) * max(0.0, math.sin(th))
            x = (rx + dr) * math.cos(th)
            y = yc + (ry + dr + train) * math.sin(th)
            ring.append(Vector((x, y, z)))
        robe_rings.append(ring)
    add_loft_rings(bm, robe_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=0)

    # Ornate Sculpted Bronze Waist Girdle & Draped Stole Sash (statue_bronze_trim)
    girdle_prof = [(0.228, 2.055), (0.242, 2.082), (0.228, 2.110)]
    girdle_rings = []
    for r, gz in girdle_prof:
        ring = [Vector((r * 1.03 * math.cos(2*math.pi*s/28),
                        r * 0.90 * math.sin(2*math.pi*s/28),
                        gz - 0.032 * max(0.0, -math.sin(2*math.pi*s/28))))
                for s in range(28)]
        girdle_rings.append(ring)
    add_loft_rings(bm, girdle_rings, closed_u=True, closed_v=False, mat_idx=2)

    # Hanging front ceremonial stole tassel descending from the waist girdle
    stole_spine = [
        Vector((0.0, -0.205, 2.05)),
        Vector((0.0, -0.235, 1.82)),
        Vector((0.0, -0.285, 1.54)),
        Vector((0.0, -0.345, 1.24)),
        Vector((0.0, -0.400, 1.02)),
    ]
    stole_prof = chamfer_rect_profile(0.088, 0.022, 0.005)
    add_sweep_profile(bm, stole_spine, stole_prof,
                      scales=[(1.0 + 0.35 * i / 4.0, 1.0) for i in range(5)],
                      up_hint=Vector((1, 0, 0)), cap_ends=True, mat_idx=2)

    # --- 2C. Sculpted Serene Head & Sweeping Deep Gothic Hood/Cowl (z = 2.70 .. 3.24m) ---
    # Serene stylized carved stone head (gently bowed forward toward -Y)
    head_c = Vector((0.0, -0.035, 2.91))
    head_rings = []
    h_stacks = 14
    h_segs = 20
    for iv in range(1, h_stacks):
        phi = math.pi * iv / h_stacks  # 0 (top) to pi (chin)
        r_lat = math.sin(phi)
        z_lat = math.cos(phi)
        ring = []
        for iu in range(h_segs):
            th = 2.0 * math.pi * iu / h_segs
            rx = 0.118 * r_lat
            ry = 0.132 * r_lat
            # Taper lower jaw gracefully toward chin
            if z_lat < 0.0:
                jaw_t = 1.0 + 0.28 * z_lat
                rx *= jaw_t
                ry *= (0.94 + 0.12 * z_lat)
            lx = rx * math.cos(th)
            ly = ry * math.sin(th)
            lz = 0.155 * z_lat
            # Subtle sculpted facial planes facing -Y (nose bridge, brow arch, serene cheekbones)
            if ly < -0.02:
                front_w = max(0.0, -math.sin(th))
                # Gentle nose bridge ridge
                if -0.045 < lz < 0.038 and abs(lx) < 0.024:
                    ly -= 0.022 * math.cos((lx / 0.024) * math.pi * 0.5) * math.sin(((lz + 0.045)/0.083) * math.pi)
                # Subtle brow ridge
                if 0.022 < lz < 0.055:
                    ly -= 0.008 * front_w * math.sin(((lz - 0.022)/0.033) * math.pi)
            # Bow head gently forward 11 deg
            rot_x = Matrix.Rotation(math.radians(-11.0), 3, 'X')
            ring.append(head_c + rot_x @ Vector((lx, ly, lz)))
        head_rings.append(ring)
    add_loft_rings(bm, head_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=0)

    # Sweeping Sculpted Hood / Cowl arching cleanly over the head & cascading into shoulder cloak!
    # Built as an open-front U-shaped cowl swept along a sweeping arch from chest-left over crown to chest-right
    cowl_rings = []
    n_cowl_u = 22  # Along depth from front rim back over the skull
    n_cowl_v = 22  # Around the hood arch from left shoulder -> top crown -> right shoulder
    for iu in range(n_cowl_u):
        fu = iu / (n_cowl_u - 1)  # 0 = thick folded front hood brim, 1 = rounded back crown
        ring = []
        for iv in range(n_cowl_v):
            fv = iv / (n_cowl_v - 1)  # 0 = left shoulder, 0.5 = crown apex, 1 = right shoulder
            ang = math.pi * (1.12 - 1.24 * fv)  # +202 deg -> -22 deg around front arch
            # Front brim sits slightly forward & flared; back closes smoothly around rear skull
            arch_r_x = 0.215 * (1.0 - 0.35 * (fu ** 1.4)) + 0.075 * ((1.0 - math.sin(fv * math.pi)) ** 1.5)
            arch_r_z = 0.265 * (1.0 - 0.32 * (fu ** 1.3))
            # Soft hood folds around the brim
            fold = 0.012 * math.sin(fv * math.pi * 6.0) * (1.0 - 0.5 * fu)
            px = (arch_r_x + fold) * math.cos(ang)
            pz = 2.86 + (arch_r_z + fold) * math.sin(ang)
            # Back of hood tapers softly down into cloak shoulders
            py = -0.175 + 0.38 * math.sin(fu * math.pi * 0.52) + 0.04 * (1.0 - math.sin(fv * math.pi))
            # Pull the back tip cleanly toward the nape/occiput
            if fu > 0.65:
                back_pull = (fu - 0.65) / 0.35
                px *= (1.0 - 0.55 * back_pull)
                pz = pz * (1.0 - 0.22 * back_pull) + 2.88 * (0.22 * back_pull)
            ring.append(Vector((px, py, pz)))
        cowl_rings.append(ring)

    # Give the cowl real carved stone wall thickness by pairing outer & inner shells
    # Create an outer mesh and solidify via offset inner rings (clean watertight manifold!)
    outer_rings = cowl_rings
    inner_rings = []
    for iu, r in enumerate(cowl_rings):
        in_r = []
        for p in r:
            # Shrink gently inward toward head center
            d = (head_c - p)
            if d.length > 1e-4:
                in_r.append(p + d.normalized() * 0.032)
            else:
                in_r.append(p)
        inner_rings.append(in_r)

    # Loft outer surface, inner surface (reversed), and stitched front rim!
    add_loft_rings(bm, outer_rings, closed_u=False, closed_v=False, mat_idx=0)
    add_loft_rings(bm, [list(reversed(r)) for r in inner_rings], closed_u=False, closed_v=False, mat_idx=0)
    # Close front hood rim cleanly with a smooth rounded bead
    rim_mid = [outer_rings[0][i].lerp(inner_rings[0][i], 0.5) + Vector((0, -0.018, 0)) for i in range(n_cowl_v)]
    add_loft_rings(bm, [outer_rings[0], rim_mid, inner_rings[0]], closed_u=False, closed_v=False, mat_idx=0)

    # --- 2D. Draped Bell-Sleeved Arms, Clasped Praying Hands & Sacred Medallion ---
    for side in (-1.0, 1.0):
        # Upper draped shoulder shawl + tapered flowing sleeve curving gracefully into clasped hands
        arm_spine = eval_cubic_bezier(
            (side * 0.27,  0.01, 2.51),
            (side * 0.34, -0.07, 2.28),
            (side * 0.22, -0.22, 2.13),
            (side * 0.055, -0.25, 2.21),
            steps=14
        )
        sleeve_prof = []
        for s in range(14):
            th = 2.0 * math.pi * s / 14
            fold = 0.010 * math.sin(th * 4.0)
            px = (0.068 + fold) * math.cos(th)
            # Elegant hanging medieval sleeve drape under elbow/forearm
            py = (0.064 + fold) * math.sin(th) - (0.095 * max(0.0, -math.sin(th)) ** 1.4)
            sleeve_prof.append((px, py))
        arm_scales = [0.85 + 0.34 * math.sin(math.pi * i / 14) - 0.42 * (i / 14)**2 for i in range(len(arm_spine))]
        add_sweep_profile(bm, arm_spine, sleeve_prof, scales=arm_scales,
                          up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=0)

    # Clasped praying hands (sculpted tapered pointed prayer silhouette!)
    hand_rings = []
    hand_prof = [
        (2.14, 0.048, 0.036), (2.19, 0.056, 0.042), (2.25, 0.046, 0.036),
        (2.31, 0.030, 0.024), (2.36, 0.014, 0.012),
    ]
    for hz, rx, ry in hand_prof:
        ring = [Vector((rx * math.cos(2*math.pi*s/12), -0.265 + ry * math.sin(2*math.pi*s/12), hz)) for s in range(12)]
        hand_rings.append(ring)
    add_loft_rings(bm, hand_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=0)

    # Sacred bronze-rimmed Hylian emblem medallion nested cleanly against the chest beneath praying hands
    med_c = Vector((0.0, -0.295, 2.13))
    med_rings = [
        [med_c + Vector((0.082*math.cos(2*math.pi*s/18),  0.014, 0.082*math.sin(2*math.pi*s/18))) for s in range(18)],
        [med_c + Vector((0.088*math.cos(2*math.pi*s/18), -0.005, 0.088*math.sin(2*math.pi*s/18))) for s in range(18)],
        [med_c + Vector((0.076*math.cos(2*math.pi*s/18), -0.016, 0.076*math.sin(2*math.pi*s/18))) for s in range(18)],
    ]
    add_loft_rings(bm, med_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=2)
    add_triforce_relief(bm, center=med_c + Vector((0.0, -0.016, -0.008)), width=0.088,
                        depth=0.011, bar_w=0.011, normal_axis='-Y', mat_idx=2, solid_triangles=True)

    # --- 2E. SOLID SCULPTED LAYERED CATHEDRAL STONE WINGS (ZERO spiky gaps!) ---
    # Broad, tightly shingled Renaissance/cathedral sculpted stone feathers overlapping edge-to-edge!
    broad_feather = [
        ( 0.000,  0.026),  # Crisp central stone feather quill ridge (front)
        ( 0.072,  0.016),
        ( 0.118,  0.002),  # Broad overlapping stone vane edge (zero gaps!)
        ( 0.086, -0.018),
        ( 0.000, -0.024),  # Rear stone backing
        (-0.086, -0.018),
        (-0.118,  0.002),
        (-0.072,  0.016),
    ]
    for side in (-1.0, 1.0):
        # 1) Sculpted arched upper wing-shoulder leading edge (graceful compact cathedral arch)
        lead_curve = eval_cubic_bezier(
            (side * 0.14, 0.14, 2.48),
            (side * 0.42, 0.20, 3.04),
            (side * 0.74, 0.28, 3.24),
            (side * 0.90, 0.36, 3.06),
            steps=16
        )
        lead_scales = [1.15 - 0.60 * (i / 16) for i in range(len(lead_curve))]
        add_sweep_profile(bm, lead_curve, circle_profile(0.074, 12, aspect=0.78),
                          scales=lead_scales, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        # 2) Deep solid sculpted inner stone wing-mantle webbing extending down 78% of wing height!
        mantle_rings = []
        n_mu = 14
        for iu in range(n_mu):
            t = iu / (n_mu - 1)
            top_p = lead_curve[min(len(lead_curve) - 1, int(t * (len(lead_curve) - 1)))]
            drop = 0.76 + 0.28 * math.sin(t * math.pi * 0.85) - 0.34 * (t ** 2)
            bot_p = top_p + Vector((side * 0.05 * t, 0.06 * t, -drop))
            mid_p = top_p.lerp(bot_p, 0.50) + Vector((0, -0.022, 0))
            thick = 0.054 * (1.0 - 0.40 * t)
            mantle_rings.append([
                top_p + Vector((0, -thick * 0.7, 0.01)),
                mid_p + Vector((0, -thick,       0.0)),
                bot_p + Vector((0, -thick * 0.35, 0.0)),
                bot_p + Vector((0,  thick * 0.45, 0.0)),
                mid_p + Vector((0,  thick * 0.9, 0.0)),
                top_p + Vector((0,  thick * 0.8, 0.01)),
            ])
        add_loft_rings(bm, mantle_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=0)

        # 3) Tier 1 (Primary Long Flight Feathers): 11 broad tightly-shingled sweeping cathedral stone blades!
        n_prim = 11
        for k in range(n_prim):
            t = 0.06 + 0.90 * (k / (n_prim - 1))
            idx_a = min(len(lead_curve) - 1, int(t * (len(lead_curve) - 1)))
            root = lead_curve[idx_a] + Vector((0, 0.008, -0.14))
            f_len = 0.90 + 0.30 * math.sin(t * math.pi * 0.92) - 0.12 * (1.0 - t)
            # Tighter graceful downward cathedral sweep (feathers stay cleanly shingled right to rounded tips!)
            out_x = side * (0.02 + 0.14 * (t ** 1.15)) * f_len
            drop_z = -(0.97 - 0.16 * (t ** 1.4)) * f_len
            back_y = (0.07 + 0.11 * t) * f_len
            f_spine = eval_cubic_bezier(
                root,
                root + Vector((out_x * 0.36, back_y * 0.35, drop_z * 0.35)),
                root + Vector((out_x * 0.72, back_y * 0.75, drop_z * 0.74)),
                root + Vector((out_x,        back_y,        drop_z)),
                steps=8
            )
            f_scales = []
            for s_i in range(len(f_spine)):
                u = s_i / (len(f_spine) - 1)
                # Broad sculpted stone feather tapering only at the very tip (u > 0.78) so zero comb-slits!
                w = 1.05 * (1.0 - 0.62 * (max(0.0, (u - 0.55) / 0.45) ** 1.8))
                d = 1.0 - 0.42 * u
                f_scales.append((max(0.30, w), max(0.35, d)))
            add_sweep_profile(bm, f_spine, broad_feather, scales=f_scales,
                              up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        # 4) Tier 2 (Middle Shingled Secondary Covert Feathers): 9 broad overlapping front relief feathers!
        n_sec = 9
        for k in range(n_sec):
            t = 0.05 + 0.84 * (k / (n_sec - 1))
            idx_a = min(len(lead_curve) - 1, int(t * (len(lead_curve) - 1)))
            root = lead_curve[idx_a] + Vector((0, -0.028, -0.04))
            f_len = 0.56 + 0.16 * math.sin(t * math.pi)
            out_x = side * (0.03 + 0.14 * t) * f_len
            drop_z = -(0.96 - 0.16 * t) * f_len
            back_y = (0.05 + 0.09 * t) * f_len
            f_spine = eval_cubic_bezier(
                root,
                root + Vector((out_x * 0.42, back_y * 0.4, drop_z * 0.38)),
                root + Vector((out_x * 0.78, back_y * 0.8, drop_z * 0.76)),
                root + Vector((out_x, back_y, drop_z)),
                steps=6
            )
            f_scales = [(0.96 * (1.0 - 0.55 * (s_i/6)**2.0), 0.95 * (1.0 - 0.42 * s_i/6)) for s_i in range(len(f_spine))]
            add_sweep_profile(bm, f_spine, broad_feather, scales=f_scales,
                              up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        # 5) Tier 3 (Upper Sculpted Shoulder Covert Plumes): 7 plush scalloped shoulder feathers
        n_cov = 7
        for k in range(n_cov):
            t = 0.04 + 0.68 * (k / (n_cov - 1))
            idx_a = min(len(lead_curve) - 1, int(t * (len(lead_curve) - 1)))
            root = lead_curve[idx_a] + Vector((0, -0.048, 0.01))
            f_len = 0.32 + 0.08 * math.sin(t * math.pi)
            out_x = side * (0.04 + 0.14 * t) * f_len
            drop_z = -0.94 * f_len
            f_spine = eval_cubic_bezier(
                root,
                root + Vector((out_x * 0.45, 0.01, drop_z * 0.42)),
                root + Vector((out_x * 0.80, 0.03, drop_z * 0.78)),
                root + Vector((out_x,        0.05, drop_z)),
                steps=5
            )
            f_scales = [(0.86 * (1.0 - 0.52 * (s_i/5)**1.8), 0.85 * (1.0 - 0.45 * s_i/5)) for s_i in range(len(f_spine))]
            add_sweep_profile(bm, f_spine, broad_feather, scales=f_scales,
                              up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

    # --- 2F. Subtle Organic Moss Cushions nestled cleanly in plinth base & shoulder folds ---
    moss_spots = [
        (Vector((-0.47, -0.45, 0.912)), 0.11, 0.10, 0.022, Vector((0, 0, 1)), 11),
        (Vector(( 0.45,  0.44, 0.912)), 0.12, 0.10, 0.024, Vector((0, 0, 1)), 12),
        (Vector((-0.55,  0.22, 0.155)), 0.11, 0.09, 0.022, Vector((0, 0, 1)), 13),
        (Vector(( 0.26,  0.02, 2.54)),  0.09, 0.08, 0.020, Vector((0.25, 0.0, 1)), 14),
        (Vector((-0.24,  0.04, 2.55)),  0.09, 0.08, 0.018, Vector((-0.25, 0.0, 1)), 15),
    ]
    for mc, rx, ry, mh, mn, mseed in moss_spots:
        add_moss_patch(bm, mc, rx, ry, mh, mn, seed=mseed, mat_idx=1)

    # Subtle hand-chiseled ancient stone patina across statue stone
    add_stone_weathering(bm, strength=0.004, freq=3.6, seed=21, z_min=0.02, z_max=3.45, mat_filter={0})

    obj = create_mesh_object("GoddessStatue", bm, mats)
    finalize_object(obj, angle_sharp=44.0, weighted=True, uv_scale=1.0)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 3: GOTHIC COMPOUND PIER & POINTED LANCET ARCH RIBS (gothic_pier_arch.glb)
# Target: ~8K - 12K tris | Springline 11.4m, Arch span 5.4m (±2.7m along X)
# Materials: cathedral_stone, cathedral_trim, cathedral_moss
# ===========================================================================
def build_gothic_pier_arch():
    mats = ["cathedral_stone", "cathedral_trim", "cathedral_moss"]
    bm = bmesh.new()

    spring_z = 11.40
    cap_start_z = 10.55
    base_top_z = 1.25

    # --- 3A. Stepped Octagonal Sub-Plinth & Molded Attic Base (z = 0.00 .. 1.25m) ---
    sub_plinth = [
        (0.86, 0.00), (0.86, 0.24), (0.82, 0.28),
        (0.75, 0.30), (0.75, 0.62), (0.70, 0.68),
        (0.64, 0.72), (0.64, 0.84), (0.56, 0.90),
    ]
    add_lathe_profile(bm, sub_plinth, segments=8, angle_offset=math.pi/8.0, mat_idx=0, cap_bottom=True, cap_top=True)

    # Central stout cylindrical masonry core (with subtle ashlar course grooves)
    core_prof = [(0.52, 0.86), (0.48, 0.96), (0.44, 1.06)]
    n_courses = 9
    for ic in range(n_courses):
        z0 = 1.20 + ic * ((cap_start_z - 1.25) / n_courses)
        z1 = z0 + ((cap_start_z - 1.25) / n_courses)
        core_prof.extend([(0.435, z0), (0.422, z0 + 0.015), (0.435, z0 + 0.03), (0.435, z1 - 0.015)])
    core_prof.append((0.44, cap_start_z))
    add_lathe_profile(bm, core_prof, segments=20, mat_idx=0, cap_bottom=False, cap_top=True)

    # --- 3B. 4 Cardinal Engaged Colonnette Shafts + 4 Diagonal Nook Shafts ---
    # Each engaged shaft gets its own authentic double-torus + scotia Attic base!
    for k in range(4):
        ang = k * math.pi * 0.5
        col_c = Vector((0.46 * math.cos(ang), 0.46 * math.sin(ang), 0.0))
        attic_base = [
            (0.27, 0.70), (0.27, 0.82),
            (0.25, 0.86), (0.26, 0.92),  # Lower torus
            (0.21, 0.98), (0.19, 1.04),  # Deep scotia hollow
            (0.23, 1.10), (0.22, 1.15),  # Upper torus
            (0.18, 1.20), (0.168, 1.25),
            (0.168, cap_start_z),
        ]
        add_lathe_profile(bm, attic_base, segments=14, center=col_c, mat_idx=0, cap_bottom=True, cap_top=True)

    # 4 slender diagonal nook shafts nested in the compound pier hollows
    for k in range(4):
        ang = k * math.pi * 0.5 + math.pi * 0.25
        nook_c = Vector((0.41 * math.cos(ang), 0.41 * math.sin(ang), 0.0))
        nook_prof = [
            (0.135, 0.80), (0.135, 0.94), (0.105, 1.06),
            (0.088, 1.15), (0.088, cap_start_z),
        ]
        add_lathe_profile(bm, nook_prof, segments=10, center=nook_c, mat_idx=1, cap_bottom=True, cap_top=True)

    # Mid-height sculpted molded Annulet Shaft-Ring Band tying the compound bundle together!
    annulet_prof = [
        (0.62, 5.72), (0.68, 5.78), (0.70, 5.86),
        (0.66, 5.92), (0.70, 5.98), (0.68, 6.05), (0.62, 6.10),
    ]
    add_lathe_profile(bm, annulet_prof, segments=24, mat_idx=1, cap_bottom=True, cap_top=True)

    # --- 3C. Carved Foliate Bell Capital & Chamfered Abacus (z = 10.55 .. 11.45m) ---
    # Necking astragal + flaring foliate bell core
    cap_bell = [
        (0.60, 10.48), (0.66, 10.55), (0.62, 10.62),  # Astragal necking
        (0.64, 10.74), (0.74, 10.95), (0.86, 11.12),  # Flaring bell
        (0.84, 11.16),
    ]
    add_lathe_profile(bm, cap_bell, segments=20, mat_idx=1, cap_bottom=True, cap_top=True)

    # 12 Sculpted Curling Gothic Crocket Leaves emerging around the bell capital!
    leaf_prof = [
        ( 0.00,  0.032), ( 0.055,  0.012), ( 0.075, -0.010),
        ( 0.00, -0.024), (-0.075, -0.010), (-0.055,  0.012),
    ]
    for k in range(12):
        ang = 2.0 * math.pi * k / 12.0
        n_dir = Vector((math.cos(ang), math.sin(ang), 0.0))
        leaf_spine = eval_cubic_bezier(
            n_dir * 0.62 + Vector((0, 0, 10.60)),
            n_dir * 0.72 + Vector((0, 0, 10.82)),
            n_dir * 0.94 + Vector((0, 0, 11.02)),
            n_dir * 0.87 + Vector((0, 0, 11.12)),  # Curled Gothic volute tip!
            steps=8
        )
        l_scales = [0.70 + 0.50 * math.sin(math.pi * i / 8) - 0.35 * (i / 8)**2 for i in range(9)]
        add_sweep_profile(bm, leaf_spine, leaf_prof, scales=l_scales,
                          up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=1)

    # Multi-stepped Molded Chamfered Abacus (z = 11.14 .. 11.44m)
    abacus_prof = [
        (0.84, 11.14), (0.94, 11.20), (0.98, 11.27),
        (0.95, 11.33), (1.02, 11.38), (1.02, 11.44), (0.86, 11.44),
    ]
    add_lathe_profile(bm, abacus_prof, segments=8, angle_offset=math.pi/8.0, mat_idx=1, cap_bottom=True, cap_top=True)

    # --- 3D. Pointed Gothic Lancet Arch Molding Ribs (springing from z=11.40m to z=14.45m) ---
    # Two symmetrical half-arches along ±X spanning half-bay = 2.70m each (total 5.40m bay!)
    rib_prof_main = gothic_rib_profile(w=0.34, d=0.40)
    rib_prof_sub  = gothic_rib_profile(w=0.22, d=0.26)

    for side in (-1.0, 1.0):
        # Outer pointed Gothic arcade arch rib (true two-center pointed arc!)
        # Circle center at x = side * 0.45, radius = 3.25 -> starts steeply from pier, meets peak at x = side * 2.70!
        arch_pts = []
        n_arc = 16
        for i in range(n_arc + 1):
            t = i / n_arc
            # Smooth Gothic lancet pointed half-arch: x: 0.25 -> 2.70, z: 11.40 -> 14.35
            ang = t * math.radians(66.0)
            x = side * (0.22 + 2.48 * (1.0 - math.cos(ang)) / (1.0 - math.cos(math.radians(66.0))))
            z = spring_z + 2.95 * math.sin(ang) / math.sin(math.radians(66.0))
            arch_pts.append(Vector((x, 0.0, z)))
        add_sweep_profile(bm, arch_pts, rib_prof_main, up_hint=Vector((0, 1, 0)), cap_ends=True, mat_idx=0)

        # Recessed secondary hood-molding extrados rib offset cleanly above the main arch rib
        hood_pts = [p + Vector((0.0, 0.0, 0.34)) for p in arch_pts]
        add_sweep_profile(bm, hood_pts, rib_prof_sub, up_hint=Vector((0, 1, 0)), cap_ends=True, mat_idx=1)

    # Transverse Gothic vaulting springer rib rising toward -Y (nave vaulting start)
    vault_pts = []
    for i in range(13):
        t = i / 12.0
        ang = t * math.radians(52.0)
        y = -0.22 - 1.65 * (1.0 - math.cos(ang)) / (1.0 - math.cos(math.radians(52.0)))
        z = spring_z + 2.65 * math.sin(ang) / math.sin(math.radians(52.0))
        vault_pts.append(Vector((0.0, y, z)))
    add_sweep_profile(bm, vault_pts, rib_prof_sub, up_hint=Vector((1, 0, 0)), cap_ends=True, mat_idx=1)

    # Diagonal quadripartite groin-vault springer stubs (±X, -Y)
    for side in (-1.0, 1.0):
        diag_pts = []
        for i in range(11):
            t = i / 10.0
            ang = t * math.radians(48.0)
            dist = 0.25 + 1.45 * (1.0 - math.cos(ang)) / (1.0 - math.cos(math.radians(48.0)))
            z = spring_z + 2.35 * math.sin(ang) / math.sin(math.radians(48.0))
            diag_pts.append(Vector((side * dist * 0.707, -dist * 0.707, z)))
        add_sweep_profile(bm, diag_pts, gothic_rib_profile(w=0.18, d=0.22),
                          up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=1)

    # Organic cathedral moss pockets on plinth base ledges & capital abacus corners
    for k in range(3):
        a = k * 2.1 + 0.4
        add_moss_patch(bm, Vector((0.68 * math.cos(a), 0.68 * math.sin(a), 0.68)),
                       0.18, 0.14, 0.048, Vector((0, 0, 1)), seed=30 + k, mat_idx=2)
    add_moss_patch(bm, Vector((0.55, -0.55, 11.44)), 0.20, 0.16, 0.052, Vector((0, 0, 1)), seed=35, mat_idx=2)
    add_moss_patch(bm, Vector((-0.60, 0.42, 0.28)), 0.19, 0.15, 0.045, Vector((0, 0, 1)), seed=36, mat_idx=2)

    add_stone_weathering(bm, strength=0.008, freq=2.4, seed=41, z_min=0.05, z_max=14.5, mat_filter={0, 1}, edge_bias=True)

    obj = create_mesh_object("GothicPierArch", bm, mats)
    finalize_object(obj, angle_sharp=40.0, weighted=True, uv_scale=1.2)
    ground_object(obj, center_x=True, center_y=False, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 4: PIERCED GOTHIC ROSE WINDOW STONE TRACERY (rose_window_tracery.glb)
# Target: ~10K - 16K tris | 6.4m diameter (R=3.20m), base at Y=0 (Z=0 in Blender)
# Materials: tracery_stone, tracery_lead
# ===========================================================================
def build_rose_window_tracery():
    mats = ["tracery_stone", "tracery_lead"]
    bm = bmesh.new()

    R_outer = 3.20
    cz = R_outer  # Bottom of outer frame rests cleanly at Z=0!

    def ring_pts_xz(r, segs=72, y=0.0):
        return [Vector((r * math.cos(2*math.pi*i/segs), y, cz + r * math.sin(2*math.pi*i/segs)))
                for i in range(segs)]

    # --- 4A. Deeply Molded Outer Concentric Stone Frame (EXACT 6.40m outer diameter, 0.52m deep!) ---
    # Note: in add_sweep_profile with up_hint=(0,-1,0), frame N is radial & frame B is Y-depth!
    outer_prof = [
        (-0.18, -0.26), ( 0.18, -0.26),
        ( 0.18, -0.11), ( 0.11, -0.04),
        ( 0.15,  0.06), ( 0.18,  0.16),
        ( 0.09,  0.26), (-0.09,  0.26),
        (-0.18,  0.16), (-0.15,  0.06),
        (-0.11, -0.04), (-0.18, -0.11),
    ]
    add_sweep_profile(bm, ring_pts_xz(3.02, segs=64), outer_prof, closed_spine=True,
                      up_hint=Vector((0, -1, 0)), cap_ends=False, mat_idx=0)

    # Middle concentric tracery ring (R = 1.94m) & Inner oculus ring (R = 1.12m)
    mullion_prof = chamfer_rect_profile(0.11, 0.24, 0.025)
    mullion_thin = chamfer_rect_profile(0.072, 0.17, 0.018)
    lead_prof    = chamfer_rect_profile(0.022, 0.040, 0.005)

    add_sweep_profile(bm, ring_pts_xz(1.94, segs=48), mullion_prof, closed_spine=True,
                      up_hint=Vector((0, -1, 0)), mat_idx=0)
    add_sweep_profile(bm, ring_pts_xz(1.12, segs=40), mullion_prof, closed_spine=True,
                      up_hint=Vector((0, -1, 0)), mat_idx=0)

    # --- 4B. 12 Radiating Gothic Lancet Spokes + Trefoil Heads + Outer Quatrefoil Cusps ---
    n_petals = 12
    for k in range(n_petals):
        a0 = 2.0 * math.pi * k / n_petals
        a1 = 2.0 * math.pi * (k + 1) / n_petals
        amid = 0.5 * (a0 + a1)
        dir0 = Vector((math.cos(a0), 0.0, math.sin(a0)))

        # Radiating carved stone spoke colonnette (r = 1.12 -> 2.94m)
        spoke_pts = [
            Vector((0, 0, cz)) + dir0 * 1.10,
            Vector((0, 0, cz)) + dir0 * 1.94,
            Vector((0, 0, cz)) + dir0 * 2.96,
        ]
        add_sweep_profile(bm, spoke_pts, mullion_thin, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        # Miniature carved capital ring on each spoke at r = 1.94m & r = 1.24m
        for cap_r in (1.24, 1.94):
            cp = Vector((0, 0, cz)) + dir0 * cap_r
            add_beveled_box(bm, (0.11, 0.21, 0.13), center=cp,
                            rot_euler=(0, -a0 + math.pi * 0.5, 0), bevel_width=0.014, bevel_segs=1, mat_idx=0)

        # Pointed Gothic Trefoil-Headed Lancet Arch crowning each outer petal bay (r = 1.94 .. 2.84m)
        # Left half arc (a0 -> amid) and right half arc (a1 -> amid) curving smoothly to a pointed tip
        half_ang = 0.5 * (a1 - a0)
        arch_l = []
        arch_r = []
        for s in range(7):
            t = s / 6.0
            r_cur = 1.96 + 0.86 * math.sin(t * math.pi * 0.5)
            # Subtle trefoil cusp dimple halfway up the petal!
            cusp_in = 0.055 * math.sin(t * math.pi * 2.0) if t < 0.7 else 0.0
            al = a0 + half_ang * (t ** 1.25) + cusp_in
            ar = a1 - half_ang * (t ** 1.25) - cusp_in
            arch_l.append(Vector((r_cur * math.cos(al), 0.0, cz + r_cur * math.sin(al))))
            arch_r.append(Vector((r_cur * math.cos(ar), 0.0, cz + r_cur * math.sin(ar))))
        petal_arch = arch_l + list(reversed(arch_r[:-1]))
        add_sweep_profile(bm, petal_arch, mullion_thin, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        # Inner pointed Gothic arch cusp in the inner ring (r = 1.14 .. 1.88m)
        in_l, in_r = [], []
        for s in range(6):
            t = s / 5.0
            r_cur = 1.14 + 0.74 * math.sin(t * math.pi * 0.5)
            al = a0 + half_ang * (t ** 1.3)
            ar = a1 - half_ang * (t ** 1.3)
            in_l.append(Vector((r_cur * math.cos(al), 0.0, cz + r_cur * math.sin(al))))
            in_r.append(Vector((r_cur * math.cos(ar), 0.0, cz + r_cur * math.sin(ar))))
        add_sweep_profile(bm, in_l + list(reversed(in_r[:-1])),
                          chamfer_rect_profile(0.058, 0.14, 0.014),
                          up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        # Outer Quatrefoil Roundel nestled in the spandrel near the outer frame (r = 2.66m)
        q_c = Vector((2.64 * math.cos(amid), 0.0, cz + 2.64 * math.sin(amid)))
        q_r = 0.24
        q_pts = []
        for s in range(16):
            th = 2.0 * math.pi * s / 16.0
            # Quatrefoil 4-lobed petal contour!
            rad = q_r * (0.86 + 0.18 * math.cos(4.0 * th))
            q_pts.append(q_c + Vector((rad * math.cos(th), 0.0, rad * math.sin(th))))
        add_sweep_profile(bm, q_pts, chamfer_rect_profile(0.048, 0.13, 0.012),
                          closed_spine=True, up_hint=Vector((0, -1, 0)), mat_idx=0)

        # Delicate recessed wrought-lead glazing bars (tracery_lead, offset slightly back y = +0.06)
        lead_spoke = [
            Vector((1.12 * math.cos(amid), 0.06, cz + 1.12 * math.sin(amid))),
            Vector((2.40 * math.cos(amid), 0.06, cz + 2.40 * math.sin(amid))),
        ]
        add_sweep_profile(bm, lead_spoke, lead_prof, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=1)

    # Concentric recessed lead came rings behind stone mullions
    for lr in (1.52, 2.34):
        add_sweep_profile(bm, ring_pts_xz(lr, segs=36, y=0.06), lead_prof,
                          closed_spine=True, up_hint=Vector((0, -1, 0)), mat_idx=1)

    # --- 4C. Central Sculpted 3D TRIFORCE Stone Tracery inside Oculus (R = 1.10m) ---
    # Equilateral Triforce spanning cleanly inside the r=1.10m stone circle!
    add_triforce_relief(bm, center=Vector((0.0, 0.0, cz - 0.04)), width=1.82,
                        depth=0.22, bar_w=0.095, normal_axis='-Y', mat_idx=0, solid_triangles=False)
    # Recessed lead cross-cames framing the Triforce inner voids
    add_triforce_relief(bm, center=Vector((0.0, 0.05, cz - 0.04)), width=1.82,
                        depth=0.045, bar_w=0.025, normal_axis='-Y', mat_idx=1, solid_triangles=False)

    add_stone_weathering(bm, strength=0.005, freq=3.0, seed=51, z_min=0.05, z_max=6.4, mat_filter={0})

    obj = create_mesh_object("RoseWindowTracery", bm, mats)
    finalize_object(obj, angle_sharp=42.0, weighted=True, uv_scale=1.0)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 5: POINTED GOTHIC LANCET WINDOW TRACERY (lancet_tracery.glb)
# Target: ~5K - 8K tris | 2.20m wide × 5.80m tall, base at Y=0
# Materials: tracery_stone, tracery_lead
# ===========================================================================
def build_lancet_tracery():
    mats = ["tracery_stone", "tracery_lead"]
    bm = bmesh.new()

    W = 2.20
    H = 5.80
    hw = W * 0.5       # 1.10m
    spring_z = 3.85    # Arch springline
    arch_h = H - spring_z  # 1.95m

    # --- 5A. Molded Projecting Sloped Stone Sill (z = 0.00 .. 0.24m) ---
    add_beveled_box(bm, (W + 0.26, 0.56, 0.14), center=Vector((0.0, 0.0, 0.07)),
                    bevel_width=0.022, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (W + 0.14, 0.48, 0.12), center=Vector((0.0, 0.02, 0.19)),
                    bevel_width=0.018, bevel_segs=2, mat_idx=0)

    # --- 5B. Chamfered Splayed Stone Jambs & Pointed Gothic Arch Head ---
    jamb_prof = [
        (-0.14, -0.25), ( 0.14, -0.25),
        ( 0.14, -0.10), ( 0.09, -0.04),
        ( 0.12,  0.08), ( 0.14,  0.22),
        (-0.08,  0.25), (-0.14,  0.18),
        (-0.14, -0.25),
    ][:-1]

    def lancet_curve_pts(half_span, z_start, z_spring, apex_z, n_arch=18):
        """True two-center pointed Gothic equilateral lancet arch peaking sharply at apex_z!"""
        pts_l = [Vector((-half_span, 0.0, z_start)), Vector((-half_span, 0.0, z_spring))]
        pts_r = []
        ah = apex_z - z_spring
        # Two-center Gothic arc: left arc center at x = +c_off, passing through (-half_span, z_spring) and (0, apex_z)
        # Solve R^2 = (half_span + c)^2 = c^2 + ah^2  =>  c = (ah^2 - half_span^2) / (2 * half_span)
        c_off = (ah * ah - half_span * half_span) / (2.0 * half_span)
        R_arc = half_span + c_off
        th_end = math.atan2(ah, c_off)  # Angle at apex relative to arc center (+c_off, z_spring)
        for i in range(1, n_arch + 1):
            t = i / n_arch
            th = t * th_end
            x = c_off - R_arc * math.cos(th)
            z = z_spring + R_arc * math.sin(th)
            pts_l.append(Vector((x, 0.0, z)))
        for i in range(n_arch - 1, -1, -1):
            t = i / n_arch
            th = t * th_end
            x = -c_off + R_arc * math.cos(th)
            z = z_spring + R_arc * math.sin(th)
            pts_r.append(Vector((x, 0.0, z)))
        pts_r.append(Vector((half_span, 0.0, z_start)))
        return pts_l + pts_r

    outer_frame = lancet_curve_pts(hw - 0.11, 0.22, spring_z, H - 0.10, n_arch=20)
    add_sweep_profile(bm, outer_frame, jamb_prof, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

    # Secondary inner chamfered Gothic reveal order molding nested inside the outer jambs!
    inner_order = lancet_curve_pts(hw - 0.20, 0.22, spring_z, H - 0.22, n_arch=18)
    add_sweep_profile(bm, inner_order, chamfer_rect_profile(0.068, 0.34, 0.018),
                      up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

    # Outer projecting Gothic hood-molding dripstone around the pointed arch head + carved label-stops!
    hood_exp = lancet_curve_pts(hw + 0.03, spring_z, spring_z, H + 0.08, n_arch=18)[1:-1]
    hood_exp = [Vector((p.x, -0.20, p.z)) for p in hood_exp]
    add_sweep_profile(bm, hood_exp, chamfer_rect_profile(0.085, 0.11, 0.022),
                      up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)
    # Carved finial & label-stop corbels at arch apex and spring ends
    add_lathe_profile(bm, [(0.05, 0.0), (0.09, 0.08), (0.06, 0.16), (0.01, 0.26)],
                      segments=10, center=Vector((0.0, -0.18, H + 0.04)), mat_idx=0)
    for sgn in (-1.0, 1.0):
        add_beveled_box(bm, (0.14, 0.16, 0.14), center=Vector((sgn * (hw + 0.06), -0.18, spring_z - 0.04)),
                        bevel_width=0.025, bevel_segs=2, mat_idx=0)

    # --- 5C. Slender Central Stone Mullion + Horizontal Transom Bar ---
    mullion_prof = [
        (0.00, -0.11), (0.055, -0.05), (0.055, 0.05), (0.00, 0.11),
        (-0.055, 0.05), (-0.055, -0.05),
    ]
    add_sweep_profile(bm, [Vector((0.0, 0.0, 0.22)), Vector((0.0, 0.0, 3.92))],
                      mullion_prof, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)
    # Miniature mullion base & capital
    add_beveled_box(bm, (0.15, 0.24, 0.14), center=Vector((0.0, 0.0, 0.29)), bevel_width=0.018, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0.16, 0.24, 0.14), center=Vector((0.0, 0.0, 3.85)), bevel_width=0.018, bevel_segs=2, mat_idx=0)

    # Horizontal carved stone transom bar at z = 2.08m
    add_sweep_profile(bm, [Vector((-hw + 0.12, 0.0, 2.08)), Vector((hw - 0.12, 0.0, 2.08))],
                      chamfer_rect_profile(0.09, 0.18, 0.02), up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

    # --- 5D. Twin Pointed Trefoil Sub-Lancet Arches (z = 3.80 .. 4.68m) ---
    sub_prof = chamfer_rect_profile(0.072, 0.17, 0.018)
    for side in (-1.0, 1.0):
        cx = side * 0.47
        sub_hw = 0.45
        pts_l, pts_r = [], []
        for s in range(8):
            t = s / 7.0
            # Trefoil cusped interior pinch
            cusp = 0.042 * math.sin(t * math.pi * 2.0) if t < 0.72 else 0.0
            xl = cx - sub_hw * (math.cos(t * math.pi * 0.5) ** 0.85) + cusp
            xr = cx + sub_hw * (math.cos(t * math.pi * 0.5) ** 0.85) - cusp
            z = 3.82 + 0.82 * (math.sin(t * math.pi * 0.5) ** 0.88)
            pts_l.append(Vector((xl, 0.0, z)))
            pts_r.append(Vector((xr, 0.0, z)))
        add_sweep_profile(bm, pts_l + list(reversed(pts_r[:-1])), sub_prof,
                          up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        # Delicate interior Gothic trefoil foil cusps nestled inside each sub-lancet arch head!
        for c_side in (-1.0, 1.0):
            cusp_pts = eval_cubic_bezier(
                (cx + c_side * (sub_hw - 0.04), 0.0, 3.88),
                (cx + c_side * (sub_hw - 0.14), 0.0, 4.10),
                (cx + c_side * 0.15,            0.0, 4.16),
                (cx + c_side * 0.09,            0.0, 4.35),
                steps=8
            )
            add_sweep_profile(bm, cusp_pts, chamfer_rect_profile(0.044, 0.12, 0.010),
                              up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        # Delicate lower trefoil cusp arches right beneath the transom bar (z = 1.80 .. 2.06m)
        t_pts = []
        for s in range(11):
            t = s / 10.0
            x = cx - sub_hw + 2.0 * sub_hw * t
            z = 1.80 + 0.25 * math.sin(t * math.pi) - 0.04 * abs(math.sin(t * math.pi * 2.0))
            t_pts.append(Vector((x, 0.0, z)))
        add_sweep_profile(bm, t_pts, chamfer_rect_profile(0.052, 0.13, 0.012),
                          up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

    # --- 5E. Upper Carved Stone Quatrefoil Oculus (centered at X=0, Z=5.02m, R=0.39m) ---
    oc_z = 5.02
    oc_r = 0.39
    oc_outer = [Vector((oc_r * math.cos(2*math.pi*i/28), 0.0, oc_z + oc_r * math.sin(2*math.pi*i/28)))
                for i in range(28)]
    add_sweep_profile(bm, oc_outer, sub_prof, closed_spine=True, up_hint=Vector((0, -1, 0)), mat_idx=0)

    # Sculpted 4-lobed interior quatrefoil stone cusp foil inside the oculus!
    foil_pts = []
    for i in range(32):
        th = 2.0 * math.pi * i / 32.0
        rad = 0.275 + 0.078 * abs(math.cos(2.0 * th))  # 4 sharp inward cusps!
        foil_pts.append(Vector((rad * math.cos(th), 0.0, oc_z + rad * math.sin(th))))
    add_sweep_profile(bm, foil_pts, chamfer_rect_profile(0.048, 0.12, 0.012),
                      closed_spine=True, up_hint=Vector((0, -1, 0)), mat_idx=0)

    # --- 5F. Recessed Wrought-Lead Glazing Cames & Saddle Bars (tracery_lead) ---
    lead_p = chamfer_rect_profile(0.018, 0.032, 0.004)
    # Horizontal wrought saddle bars across both bays
    for hz in (0.85, 1.45, 2.68, 3.28):
        add_sweep_profile(bm, [Vector((-hw + 0.16, 0.05, hz)), Vector((hw - 0.16, 0.05, hz))],
                          lead_p, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=1)
    # Vertical sub-glazing lead bars in left and right lancet bays
    for vx in (-0.70, -0.25, 0.25, 0.70):
        add_sweep_profile(bm, [Vector((vx, 0.05, 0.25)), Vector((vx, 0.05, 4.30))],
                          lead_p, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=1)
    # Cross lead bars inside upper oculus
    add_sweep_profile(bm, [Vector((-0.36, 0.05, oc_z)), Vector((0.36, 0.05, oc_z))],
                      lead_p, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=1)
    add_sweep_profile(bm, [Vector((0.0, 0.05, oc_z - 0.36)), Vector((0.0, 0.05, oc_z + 0.36))],
                      lead_p, up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=1)

    add_stone_weathering(bm, strength=0.005, freq=3.2, seed=61, z_min=0.04, z_max=5.8, mat_filter={0})

    obj = create_mesh_object("LancetTracery", bm, mats)
    finalize_object(obj, angle_sharp=42.0, weighted=True, uv_scale=1.0)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 6: MEDIEVAL OAK CATHEDRAL PEW & BROKEN VARIANT
# (cathedral_pew.glb & cathedral_pew_broken.glb)
# Target: ~4K - 7K tris each | 3.80m long × 0.78m deep × 1.24m tall
# Materials: oak_dark, iron_hardware
# ===========================================================================
def add_poppyhead_bench_end(bm, x_pos, broken_finial=False, tilt_rad=0.0, mat_wood=0, mat_iron=1):
    """Build a sculpted Gothic bench cheek standard with linenfold panel & 3D poppyhead finial."""
    # Pivot at floor (x_pos, 0, 0)
    pivot = Vector((x_pos, 0.0, 0.0))
    R = Matrix.Rotation(tilt_rad, 4, 'Y')
    T = Matrix.Translation(pivot) @ R

    def add_local_box(sz, c, rot=(0, 0, 0), bev=0.009, segs=2, mat=mat_wood):
        bm_tmp = bmesh.new()
        add_beveled_box(bm_tmp, sz, center=Vector(c), rot_euler=rot, bevel_width=bev, bevel_segs=segs, mat_idx=mat)
        bmesh.ops.transform(bm_tmp, matrix=T, verts=bm_tmp.verts)
        # Merge into main bm
        v_map = {v: bm.verts.new(v.co) for v in bm_tmp.verts}
        for f in bm_tmp.faces:
            try:
                nf = bm.faces.new([v_map[v] for v in f.verts])
                nf.material_index = f.material_index
                nf.smooth = f.smooth
            except ValueError:
                pass
        bm_tmp.free()

    # Sledge foot plinth with chamfered toes
    add_local_box((0.115, 0.78, 0.075), (0.0, 0.02, 0.038), bev=0.014, segs=1)
    # Main sculpted cheek standard body (thick carved oak slab with molded edge)
    add_local_box((0.082, 0.56, 0.88), (0.0, -0.02, 0.50), bev=0.012, segs=1)
    # Molded projecting front/back edge pilasters on bench end
    for sy in (-0.295, 0.255):
        add_local_box((0.105, 0.055, 0.90), (0.0, sy, 0.51), bev=0.010, segs=1)
    # Gently sloping curved armrest shoulder scroll
    add_local_box((0.098, 0.62, 0.065), (0.0, -0.02, 0.95), bev=0.015, segs=1)

    # Carved Recessed Linenfold Flutes & Gothic Arch Tracery on outer cheek faces!
    for side_x in (-0.044, 0.044):
        for fi in range(4):
            fy = -0.18 + fi * 0.105
            # Raised vertical linenfold scroll ridge
            add_local_box((0.018, 0.048, 0.64), (side_x, fy, 0.49), bev=0.008, segs=1)
        # Top Gothic arch hood framing the linenfold panel
        add_local_box((0.020, 0.42, 0.045), (side_x, -0.02, 0.83), bev=0.008, segs=1)

    # Sculpted 3D Gothic POPPYHEAD FINIAL rising above shoulder (z = 0.96 .. 1.25m)!
    # Built as a smooth fleur-de-lis sculpted central lotus bud + twin curled side volute leaves!
    bm_fin = bmesh.new()
    if not broken_finial:
        # Necking collar
        add_lathe_profile(bm_fin, [
            (0.052, 0.96), (0.064, 0.985), (0.046, 1.015), (0.052, 1.045)
        ], segments=14, center=Vector((0.0, -0.02, 0.0)), mat_idx=mat_wood)
        # Central carved Gothic poppyhead lotus-bud apex (oval faceted foliate finial)
        bud_rings = []
        bud_prof = [
            (1.04, 0.044, 0.062),
            (1.08, 0.052, 0.082),
            (1.13, 0.048, 0.092),
            (1.18, 0.036, 0.070),
            (1.22, 0.020, 0.036),
            (1.25, 0.004, 0.008),
        ]
        for bz, rx, ry in bud_prof:
            ring = []
            for s in range(14):
                th = 2.0 * math.pi * s / 14
                fl = 1.0 + 0.10 * math.cos(4.0 * th)
                ring.append(Vector((rx * fl * math.cos(th), -0.02 + ry * fl * math.sin(th), bz)))
            bud_rings.append(ring)
        add_loft_rings(bm_fin, bud_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=mat_wood)

        # Twin curled Gothic fleur-de-lis side leaves flanking the central bud along ±Y
        leaf_p = circle_profile(0.032, 10, aspect=0.82)
        for sy in (-1.0, 1.0):
            l_spine = eval_cubic_bezier(
                (0.0, -0.02 + sy * 0.04, 1.02),
                (0.0, -0.02 + sy * 0.14, 1.06),
                (0.0, -0.02 + sy * 0.16, 1.15),
                (0.0, -0.02 + sy * 0.10, 1.17),
                steps=8
            )
            add_sweep_profile(bm_fin, l_spine, leaf_p,
                              scales=[0.85 + 0.35*math.sin(math.pi*i/8) - 0.55*(i/8)**2 for i in range(9)],
                              up_hint=Vector((1, 0, 0)), cap_ends=True, mat_idx=mat_wood)
    else:
        # Shattered broken finial stub (jagged splintered top at z = 1.05m)
        stub_rings = []
        for iz in range(4):
            z = 0.96 + iz * 0.035
            ring = []
            for s in range(12):
                th = 2.0 * math.pi * s / 12
                jag = 0.028 * math.sin(th * 3.0 + 1.2) * (iz / 3.0)
                r = 0.055 * (1.0 - 0.25 * iz / 3.0)
                ring.append(Vector((r * 0.8 * math.cos(th), -0.02 + r * 1.2 * math.sin(th), z + jag)))
            stub_rings.append(ring)
        add_loft_rings(bm_fin, stub_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=mat_wood)

    bmesh.ops.transform(bm_fin, matrix=T, verts=bm_fin.verts)
    v_map = {v: bm.verts.new(v.co) for v in bm_fin.verts}
    for f in bm_fin.faces:
        try:
            nf = bm.faces.new([v_map[v] for v in f.verts])
            nf.material_index = f.material_index
            nf.smooth = f.smooth
        except ValueError:
            pass
    bm_fin.free()

    # Forged iron corner L-bracket + square rose-head rivets securing bench end to seat/rail
    add_local_box((0.016, 0.14, 0.036), (0.048 if x_pos < 0 else -0.048, -0.08, 0.42), bev=0.003, segs=1, mat=mat_iron)
    for ry in (-0.12, -0.04):
        add_local_box((0.024, 0.018, 0.018), (0.054 if x_pos < 0 else -0.054, ry, 0.42), bev=0.003, segs=1, mat=mat_iron)


def build_cathedral_pew(broken=False):
    mats = ["oak_dark", "iron_hardware"]
    bm = bmesh.new()

    L = 3.80
    hl = L * 0.5  # 1.90m

    # Twin carved poppyhead bench ends
    add_poppyhead_bench_end(bm, -hl + 0.05, broken_finial=False, tilt_rad=0.0, mat_wood=0, mat_iron=1)
    add_poppyhead_bench_end(bm,  hl - 0.05, broken_finial=broken,
                            tilt_rad=(math.radians(6.5) if broken else 0.0), mat_wood=0, mat_iron=1)

    # Central intermediate carved knee trestle support under the long 3.8m span
    add_beveled_box(bm, (0.068, 0.44, 0.43), center=Vector((0.0, -0.03, 0.215)), bevel_width=0.010, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0.088, 0.56, 0.055), center=Vector((0.0, -0.01, 0.028)), bevel_width=0.010, bevel_segs=2, mat_idx=0)

    # Thick chamfered ergonomic oak seat plank (contoured bullnose front!)
    seat_prof = [
        (-0.21, -0.024), ( 0.16, -0.024), ( 0.21, -0.010),
        ( 0.22,  0.012), ( 0.19,  0.026), ( 0.04,  0.020),  # subtle ergonomic hollow
        (-0.18,  0.026), (-0.21,  0.016),
    ]
    if not broken:
        add_sweep_profile(bm, [Vector((-hl + 0.08, -0.06, 0.45)), Vector((hl - 0.08, -0.06, 0.45))],
                          seat_prof, up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=0)
        # Under-seat apron stretcher rail
        add_beveled_box(bm, (L - 0.16, 0.042, 0.105), center=Vector((0.0, -0.22, 0.37)),
                        bevel_width=0.008, bevel_segs=2, mat_idx=0)
    else:
        # Left intact half of cracked seat plank (x = -1.82 .. +0.32) with jagged splintered break end!
        add_sweep_profile(bm, [Vector((-hl + 0.08, -0.06, 0.45)), Vector((0.32, -0.06, 0.43))],
                          seat_prof, up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=0)
        # Right snapped & sagging seat plank slumped down toward floor (x = +0.38 .. +1.82)!
        add_sweep_profile(bm, [Vector((0.38, -0.04, 0.14)), Vector((hl - 0.06, -0.05, 0.41))],
                          seat_prof, up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=0)
        # Splintered oak break shards around the fracture zone
        for si, (sx, sy, sz, rot_z, slen) in enumerate([
            (0.32, -0.10, 0.43, 0.18, 0.22),
            (0.35,  0.02, 0.42, -0.24, 0.18),
            (0.42, -0.08, 0.14, 0.32, 0.24),
        ]):
            add_beveled_box(bm, (slen, 0.045, 0.028), center=Vector((sx, sy, sz)),
                            rot_euler=(0.12, 0.25 if si < 2 else -0.22, rot_z),
                            bevel_width=0.004, bevel_segs=1, mat_idx=0)
        # Broken hanging apron rail
        add_beveled_box(bm, (2.15, 0.042, 0.10), center=Vector((-0.75, -0.22, 0.37)),
                        bevel_width=0.008, bevel_segs=2, mat_idx=0)
        add_beveled_box(bm, (1.35, 0.040, 0.095), center=Vector((1.05, -0.24, 0.21)),
                        rot_euler=(0.08, 0.24, -0.06), bevel_width=0.007, bevel_segs=1, mat_idx=0)

    # Reclined Ergonomic Framed Backrest (paneled oak wainscot + molded top capping rail)
    back_tilt = math.radians(-11.0)
    # Lower and upper horizontal back rails
    if not broken:
        add_beveled_box(bm, (L - 0.16, 0.048, 0.075), center=Vector((0.0, 0.145, 0.53)),
                        rot_euler=(back_tilt, 0, 0), bevel_width=0.010, bevel_segs=2, mat_idx=0)
        add_beveled_box(bm, (L - 0.16, 0.068, 0.075), center=Vector((0.0, 0.238, 0.96)),
                        rot_euler=(back_tilt, 0, 0), bevel_width=0.014, bevel_segs=2, mat_idx=0)
    else:
        add_beveled_box(bm, (L - 0.16, 0.048, 0.075), center=Vector((0.0, 0.145, 0.53)),
                        rot_euler=(back_tilt, 0, 0), bevel_width=0.010, bevel_segs=2, mat_idx=0)
        # Cracked top capping rail split into 2 angled halves
        add_beveled_box(bm, (2.22, 0.068, 0.075), center=Vector((-0.72, 0.238, 0.96)),
                        rot_euler=(back_tilt, 0.015, 0), bevel_width=0.014, bevel_segs=2, mat_idx=0)
        add_beveled_box(bm, (1.36, 0.066, 0.072), center=Vector((1.12, 0.252, 0.90)),
                        rot_euler=(back_tilt - 0.06, 0.09, -0.03), bevel_width=0.012, bevel_segs=2, mat_idx=0)

    # 6 Framed Recessed Backrest Oak Panels separated by molded vertical stiles
    n_panels = 6
    span = L - 0.22
    pw = span / n_panels
    for ip in range(n_panels):
        px = -span * 0.5 + (ip + 0.5) * pw
        if broken and ip == 4:
            # Cracked missing/tilted panel board
            add_beveled_box(bm, (pw * 0.55, 0.026, 0.34), center=Vector((px - 0.08, 0.20, 0.72)),
                            rot_euler=(back_tilt - 0.15, 0.22, 0.08), bevel_width=0.005, bevel_segs=1, mat_idx=0)
            continue
        # Recessed inner oak panel
        add_beveled_box(bm, (pw - 0.055, 0.024, 0.38), center=Vector((px, 0.192, 0.745)),
                        rot_euler=(back_tilt, 0, 0), bevel_width=0.006, bevel_segs=1, mat_idx=0)
        # Vertical mullion stile between panels
        if ip < n_panels - 1:
            sx = px + pw * 0.5
            add_beveled_box(bm, (0.058, 0.044, 0.42), center=Vector((sx, 0.192, 0.745)),
                            rot_euler=(back_tilt, 0, 0), bevel_width=0.008, bevel_segs=1, mat_idx=0)

    # Rear Hymnal Book Ledge (+Y side of backrest) + raised book-stop lip + carved brackets
    add_beveled_box(bm, (L - 0.22, 0.125, 0.026), center=Vector((0.0, 0.285, 0.78)),
                    bevel_width=0.006, bevel_segs=1, mat_idx=0)
    add_beveled_box(bm, (L - 0.22, 0.020, 0.042), center=Vector((0.0, 0.345, 0.802)),
                    bevel_width=0.005, bevel_segs=1, mat_idx=0)
    for bx in (-1.2, 0.0, 1.2):
        add_beveled_box(bm, (0.038, 0.105, 0.115), center=Vector((bx, 0.265, 0.715)),
                        bevel_width=0.006, bevel_segs=1, mat_idx=0)

    # Rear Floor Kneeler Rail (+Y = 0.31m, z = 0.14m) with curved oak knees + forged iron tie-straps
    add_beveled_box(bm, (L - 0.20, 0.135, 0.036), center=Vector((0.0, 0.30, 0.145)),
                    bevel_width=0.009, bevel_segs=1, mat_idx=0)
    for kx in (-1.55, 0.0, 1.55):
        add_beveled_box(bm, (0.048, 0.12, 0.13), center=Vector((kx, 0.30, 0.065)),
                        bevel_width=0.008, bevel_segs=1, mat_idx=0)
    # Forged iron strap brackets & rivets at top rail corners
    for sx in (-hl + 0.14, hl - 0.14):
        add_beveled_box(bm, (0.14, 0.018, 0.038), center=Vector((sx, 0.275, 0.94)),
                        rot_euler=(back_tilt, 0.12 if (broken and sx > 0) else 0.0, 0),
                        bevel_width=0.003, bevel_segs=1, mat_idx=1)
        for rx_off in (-0.04, 0.04):
            add_beveled_box(bm, (0.016, 0.024, 0.016), center=Vector((sx + rx_off, 0.282, 0.94)),
                            bevel_width=0.003, bevel_segs=1, mat_idx=1)

    obj = create_mesh_object("CathedralPewBroken" if broken else "CathedralPew", bm, mats)
    finalize_object(obj, angle_sharp=38.0, weighted=True, uv_scale=0.8)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 7A: MEDIEVAL FORGED WROUGHT-IRON WHEEL CHANDELIER (wheel_chandelier.glb)
# Target: ~6K - 10K tris | 3.00m diameter (R=1.50m), chains rising 4.0m
# Materials: wrought_iron, candle_wax, candle_wick, brazier_gold
# ===========================================================================
def add_melted_candle(bm, base_pos, radius=0.036, height=0.24, seed=1, mat_wax=1, mat_wick=2, segs=10, n_drips=2):
    """Organic beeswax pillar candle with scooped melt pool, 3D wax drips, and curved wick."""
    rng = random.Random(seed)
    bp = Vector(base_pos)
    rings = []
    n_z = 5
    for iz in range(n_z):
        t = iz / (n_z - 1)
        z = bp.z + t * height
        r_base = radius * (1.0 - 0.06 * t)
        ring = []
        for s in range(segs):
            th = 2.0 * math.pi * s / segs
            rim_dip = 0.016 * math.sin(th * 2.0 + seed) * (t ** 2)
            bulge = 0.0025 * math.sin(th * 3.0 + t * 5.0 + seed)
            ring.append(Vector((bp.x + (r_base + bulge) * math.cos(th),
                                bp.y + (r_base + bulge) * math.sin(th),
                                z + rim_dip)))
        rings.append(ring)
    # Inner concave wax melt pool cup
    rings.append([Vector((bp.x + radius * 0.62 * math.cos(2*math.pi*s/segs),
                          bp.y + radius * 0.62 * math.sin(2*math.pi*s/segs),
                          bp.z + height - 0.016)) for s in range(segs)])
    add_loft_rings(bm, rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=mat_wax)

    # Real 3D sculpted melted wax-drip beads running down the candle sides!
    for d_i in range(n_drips):
        da = rng.uniform(0, 2.0 * math.pi)
        drip_len = rng.uniform(0.05, min(0.14, height * 0.62))
        nx, ny = math.cos(da), math.sin(da)
        d_spine = [
            Vector((bp.x + nx * (radius * 0.96), bp.y + ny * (radius * 0.96), bp.z + height - 0.005)),
            Vector((bp.x + nx * (radius * 1.07), bp.y + ny * (radius * 1.07), bp.z + height - drip_len * 0.50)),
            Vector((bp.x + nx * (radius * 1.10), bp.y + ny * (radius * 1.10), bp.z + height - drip_len)),
        ]
        add_sweep_profile(bm, d_spine, circle_profile(0.0058, 4),
                          scales=[0.65, 0.95, 1.25], up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=mat_wax)

    # Curved blackened cotton wick rising from the melt pool
    w_spine = [
        Vector((bp.x, bp.y, bp.z + height - 0.018)),
        Vector((bp.x + 0.004, bp.y, bp.z + height + 0.014)),
        Vector((bp.x + 0.010, bp.y + 0.004, bp.z + height + 0.032)),
    ]
    add_sweep_profile(bm, w_spine, circle_profile(0.0032, 4), cap_ends=True, mat_idx=mat_wick)


def add_chain_link_run(bm, p_start, p_end, link_len=0.25, wire_r=0.012, mat_idx=0):
    """Build interlocking forged wrought-iron square-bar oval chain links from p_start to p_end."""
    p0, p1 = Vector(p_start), Vector(p_end)
    vec = p1 - p0
    dist = vec.length
    if dist < 1e-4:
        return
    T = vec.normalized()
    up = Vector((1, 0, 0)) if abs(T.z) > 0.95 else Vector((0, 0, 1))
    N = T.cross(up).normalized()
    B = T.cross(N).normalized()

    step = link_len * 0.72
    n_links = max(2, int(dist / step))
    # Forged diamond/square iron rod cross-section (4 sides -> razor crisp silhouette at 1/3 the tris!)
    prof = [(wire_r, 0.0), (0.0, wire_r), (-wire_r, 0.0), (0.0, -wire_r)]
    for k in range(n_links):
        center = p0 + T * ((k + 0.5) * (dist / n_links))
        axis_a = N if (k % 2 == 0) else B
        axis_b = B if (k % 2 == 0) else N
        loop_pts = []
        hl = link_len * 0.50
        hw = link_len * 0.22
        for s in range(6):
            th = 2.0 * math.pi * s / 6
            loop_pts.append(center + T * (hl * math.cos(th)) + axis_a * (hw * math.sin(th)))
        add_sweep_profile(bm, loop_pts, prof, closed_spine=True, up_hint=axis_b, mat_idx=mat_idx)


def build_wheel_chandelier():
    mats = ["wrought_iron", "candle_wax", "candle_wick", "brazier_gold"]
    bm = bmesh.new()

    R = 1.50
    hoop_z_low = 0.34
    hoop_z_hi  = 0.56
    canopy_z   = 4.46  # 4m vertical iron suspension chains above rim!

    # --- 7A.1 Double-Banded Forged Wrought-Iron Wheel Rim + Forged Rivets ---
    ring_pts = lambda z, r=R, segs=32: [
        Vector((r * math.cos(2*math.pi*i/segs), r * math.sin(2*math.pi*i/segs), z)) for i in range(segs)
    ]
    # Crisp 4-sided beveled iron flat strap
    band_prof = [(-0.018, -0.044), (0.018, -0.044), (0.018, 0.044), (-0.018, 0.044)]
    add_sweep_profile(bm, ring_pts(hoop_z_low), band_prof, closed_spine=True, up_hint=Vector((0, 0, 1)), mat_idx=0)
    add_sweep_profile(bm, ring_pts(hoop_z_hi),  band_prof, closed_spine=True, up_hint=Vector((0, 0, 1)), mat_idx=0)

    # 24 vertical wrought-iron struts + forged square rivet studs around both bands!
    for k in range(24):
        a = 2.0 * math.pi * k / 24.0
        ca, sa = math.cos(a), math.sin(a)
        add_beveled_box(bm, (0.024, 0.024, hoop_z_hi - hoop_z_low + 0.02),
                        center=Vector((R * ca, R * sa, 0.5 * (hoop_z_low + hoop_z_hi))),
                        rot_euler=(0, 0, a), bevel_width=0.0, bevel_segs=1, mat_idx=0)
        for rz in (hoop_z_low, hoop_z_hi):
            add_beveled_box(bm, (0.018, 0.022, 0.022),
                            center=Vector(((R + 0.022) * ca, (R + 0.022) * sa, rz)),
                            rot_euler=(0, 0, a), bevel_width=0.0, bevel_segs=1, mat_idx=0)

    # --- 7A.2 Central Forged Hub Boss, Hanging Turned Finial (Z=0.0!) & 6 Inner Scroll Spokes ---
    finial_prof = [
        (0.004, 0.00), (0.026, 0.05), (0.018, 0.11),
        (0.056, 0.18), (0.042, 0.25), (0.092, 0.34),
        (0.118, 0.44), (0.095, 0.54), (0.048, 0.62), (0.014, 0.68),
    ]
    add_lathe_profile(bm, finial_prof, segments=12, mat_idx=0, cap_bottom=True, cap_top=True)
    add_lathe_profile(bm, [(0.112, 0.41), (0.128, 0.44), (0.112, 0.47)], segments=12, mat_idx=3)

    # 6 radiating inner wrought-iron S-scroll spider spokes connecting hub to main wheel hoop
    scroll_prof = [(-0.012, -0.016), (0.012, -0.016), (0.012, 0.016), (-0.012, 0.016)]
    for k in range(6):
        a = 2.0 * math.pi * k / 6.0
        d = Vector((math.cos(a), math.sin(a), 0.0))
        sp = eval_cubic_bezier(
            d * 0.10 + Vector((0, 0, 0.44)),
            d * 0.52 + Vector((0, 0, 0.24)),
            d * 1.05 + Vector((0, 0, 0.64)),
            d * (R - 0.02) + Vector((0, 0, hoop_z_low)),
            steps=9
        )
        add_sweep_profile(bm, sp, scroll_prof, up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=0)
        sp_top = [d * 0.09 + Vector((0, 0, 0.54)), d * (R - 0.02) + Vector((0, 0, hoop_z_hi))]
        add_sweep_profile(bm, sp_top, circle_profile(0.012, 4), cap_ends=True, mat_idx=0)

    # --- 7A.3 12 Radiating Scrolled S-Bracket Arms + Iron Drip Cups + Melted Beeswax Candles ---
    rng = random.Random(77)
    n_candles = 12
    arm_p = [(-0.011, -0.014), (0.011, -0.014), (0.011, 0.014), (-0.011, 0.014)]
    vol_p = [(-0.008, -0.010), (0.008, -0.010), (0.008, 0.010), (-0.008, 0.010)]
    for k in range(n_candles):
        a = 2.0 * math.pi * k / n_candles
        d = Vector((math.cos(a), math.sin(a), 0.0))
        side_t = Vector((-math.sin(a), math.cos(a), 0.0))

        arm_spine = eval_cubic_bezier(
            d * (R - 0.02) + Vector((0, 0, hoop_z_low - 0.04)),
            d * (R + 0.14) + Vector((0, 0, hoop_z_low - 0.14)),
            d * (R + 0.24) + Vector((0, 0, hoop_z_hi + 0.06)),
            d * (R + 0.18) + Vector((0, 0, hoop_z_hi + 0.12)),
            steps=8
        )
        add_sweep_profile(bm, arm_spine, arm_p, up_hint=side_t, cap_ends=True, mat_idx=0)

        vol_spine = eval_cubic_bezier(
            d * (R + 0.02) + Vector((0, 0, hoop_z_low)),
            d * (R + 0.14) + Vector((0, 0, hoop_z_low - 0.16)),
            d * (R + 0.05) + Vector((0, 0, hoop_z_low - 0.20)),
            d * (R + 0.02) + Vector((0, 0, hoop_z_low - 0.12)),
            steps=6
        )
        add_sweep_profile(bm, vol_spine, vol_p, up_hint=side_t, cap_ends=True, mat_idx=0)

        # Gold heraldic crest boss on outer hoop face at each candle station
        add_beveled_box(bm, (0.022, 0.052, 0.052),
                        center=d * (R + 0.024) + Vector((0, 0, 0.5 * (hoop_z_low + hoop_z_hi))),
                        rot_euler=(math.pi * 0.25, 0, a), bevel_width=0.0, bevel_segs=1, mat_idx=3)

        # Fluted iron candle drip saucer cup
        cup_c = d * (R + 0.18) + Vector((0, 0, hoop_z_hi + 0.11))
        cup_prof = [
            (0.028, 0.00), (0.054, 0.015), (0.092, 0.036),
            (0.082, 0.046), (0.042, 0.024),
        ]
        add_lathe_profile(bm, cup_prof, segments=10, center=cup_c, mat_idx=0, cap_bottom=True, cap_top=True)

        # Organic melted-wax pillar candle of varying height!
        ch = rng.uniform(0.18, 0.34)
        add_melted_candle(bm, cup_c + Vector((0, 0, 0.024)), radius=0.036, height=ch,
                          seed=100 + k, mat_wax=1, mat_wick=2, segs=8, n_drips=1)

    # --- 7A.4 4 Vertical Forged Iron Suspension Chains Rising 4.0m to Crown Canopy Ring ---
    for k in range(4):
        a = k * math.pi * 0.5 + math.pi * 0.25
        d = Vector((math.cos(a), math.sin(a), 0.0))
        p_bot = d * R + Vector((0, 0, hoop_z_hi + 0.05))
        p_top = d * 0.16 + Vector((0, 0, canopy_z - 0.08))
        add_sweep_profile(bm, [p_bot + Vector((0, 0, 0.05*math.sin(2*math.pi*s/8))) + d*(0.04*math.cos(2*math.pi*s/8))
                               for s in range(8)],
                          circle_profile(0.012, 4), closed_spine=True, up_hint=Vector((-d.y, d.x, 0)), mat_idx=0)
        add_chain_link_run(bm, p_bot + Vector((0, 0, 0.06)), p_top, link_len=0.31, wire_r=0.012, mat_idx=0)

    # Top forged iron ceiling canopy crown ring & mounting hook
    add_sweep_profile(bm, ring_pts(canopy_z - 0.06, r=0.18, segs=16),
                      circle_profile(0.022, 6), closed_spine=True, up_hint=Vector((0, 0, 1)), mat_idx=0)
    add_lathe_profile(bm, [(0.04, canopy_z - 0.06), (0.06, canopy_z + 0.02), (0.02, canopy_z + 0.12)],
                      segments=10, mat_idx=0, cap_bottom=True, cap_top=True)

    obj = create_mesh_object("WheelChandelier", bm, mats)
    finalize_object(obj, angle_sharp=40.0, weighted=True, uv_scale=0.6)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 7B: STANDING WROUGHT-IRON CANDELABRA / SACRED BRAZIER (standing_candelabra.glb)
# Target: ~3K - 5K tris | ~1.68m tall, tripod scrolled legs & carved basin
# Materials: wrought_iron, candle_wax, candle_wick, brazier_gold
# ===========================================================================
def build_standing_candelabra():
    mats = ["wrought_iron", "candle_wax", "candle_wick", "brazier_gold"]
    bm = bmesh.new()

    # --- 7B.1 Forged Tripod Scrolled S-Legs with Rolled Volute Feet (z = 0.00 .. 0.68m) ---
    leg_prof = chamfer_rect_profile(0.036, 0.046, 0.007)
    for k in range(3):
        a = k * 2.0 * math.pi / 3.0 + math.pi / 6.0
        d = Vector((math.cos(a), math.sin(a), 0.0))
        side_t = Vector((-math.sin(a), math.cos(a), 0.0))
        leg_spine = eval_cubic_bezier(
            d * 0.44 + Vector((0, 0, 0.026)),
            d * 0.40 + Vector((0, 0, 0.24)),
            d * 0.12 + Vector((0, 0, 0.36)),
            d * 0.08 + Vector((0, 0, 0.64)),
            steps=10
        )
        add_sweep_profile(bm, leg_spine, leg_prof,
                          scales=[1.15 - 0.30 * (i / 10) for i in range(11)],
                          up_hint=side_t, cap_ends=True, mat_idx=0)
        foot_spine = eval_cubic_bezier(
            d * 0.44 + Vector((0, 0, 0.026)),
            d * 0.50 + Vector((0, 0, 0.035)),
            d * 0.50 + Vector((0, 0, 0.105)),
            d * 0.43 + Vector((0, 0, 0.100)),
            steps=7
        )
        add_sweep_profile(bm, foot_spine, chamfer_rect_profile(0.026, 0.030, 0.005),
                          scales=[1.0 - 0.45 * i / 7 for i in range(8)],
                          up_hint=side_t, cap_ends=True, mat_idx=0)
        brace_spine = eval_cubic_bezier(
            d * 0.34 + Vector((0, 0, 0.18)),
            d * 0.24 + Vector((0, 0, 0.30)),
            d * 0.15 + Vector((0, 0, 0.20)),
            d * 0.07 + Vector((0, 0, 0.24)),
            steps=6
        )
        add_sweep_profile(bm, brace_spine, [(-0.009, -0.011), (0.009, -0.011), (0.009, 0.011), (-0.009, 0.011)],
                          up_hint=side_t, cap_ends=True, mat_idx=0)

    # --- 7B.2 Fluted & Twisted Central Forged Shaft with Bronze Knops (z = 0.22 .. 1.24m) ---
    shaft_prof = [
        (0.012, 0.18), (0.068, 0.24), (0.056, 0.32),
        (0.044, 0.46), (0.040, 0.62),
        (0.042, 0.72), (0.038, 0.96),
        (0.044, 1.08), (0.072, 1.18), (0.115, 1.24),
    ]
    add_lathe_profile(bm, shaft_prof, segments=16, flutes=6, flute_amp=0.005, mat_idx=0, cap_bottom=True, cap_top=True)

    for kz, kr in [(0.66, 0.074), (1.08, 0.068)]:
        knop = [
            (kr * 0.58, kz - 0.048), (kr * 0.96, kz - 0.018),
            (kr * 1.00, kz),         (kr * 0.96, kz + 0.018),
            (kr * 0.58, kz + 0.048),
        ]
        add_lathe_profile(bm, knop, segments=14, mat_idx=3, cap_bottom=True, cap_top=True)

    # --- 7B.3 Carved Gadrooned Sacred Brazier Basin (z = 1.22 .. 1.54m, R = 0.38m) ---
    basin_prof = [
        (0.11, 1.22), (0.20, 1.26), (0.30, 1.33),
        (0.37, 1.43), (0.39, 1.49), (0.36, 1.52),
        (0.32, 1.49), (0.24, 1.38), (0.12, 1.32), (0.04, 1.30),
    ]
    add_lathe_profile(bm, basin_prof, segments=24, flutes=12, flute_amp=0.012, mat_idx=0, cap_bottom=True, cap_top=True)

    gold_rim = [
        (0.380, 1.455), (0.402, 1.482), (0.395, 1.516), (0.365, 1.522),
    ]
    add_lathe_profile(bm, gold_rim, segments=22, mat_idx=3, cap_bottom=False, cap_top=False)

    for k in range(3):
        a = k * 2.0 * math.pi / 3.0 + math.pi / 6.0
        d = Vector((math.cos(a), math.sin(a), 0.0))
        side_t = Vector((-math.sin(a), math.cos(a), 0.0))
        ring_c = d * 0.395 + Vector((0, 0, 1.38))
        h_pts = [ring_c + side_t * (0.068 * math.cos(2*math.pi*s/10)) + Vector((0, 0, 0.068 * math.sin(2*math.pi*s/10)))
                 for s in range(10)]
        add_sweep_profile(bm, h_pts, circle_profile(0.011, 5), closed_spine=True, up_hint=d, mat_idx=3)

        c_arm = eval_cubic_bezier(
            d * 0.28 + Vector((0, 0, 1.30)),
            d * 0.44 + Vector((0, 0, 1.34)),
            d * 0.46 + Vector((0, 0, 1.50)),
            d * 0.41 + Vector((0, 0, 1.56)),
            steps=8
        )
        add_sweep_profile(bm, c_arm, [(-0.008, -0.010), (0.008, -0.010), (0.008, 0.010), (-0.008, 0.010)],
                          up_hint=side_t, cap_ends=True, mat_idx=0)
        cup_c = d * 0.41 + Vector((0, 0, 1.55))
        add_lathe_profile(bm, [(0.02, 0.0), (0.068, 0.022), (0.074, 0.036), (0.048, 0.020)],
                          segments=10, center=cup_c, mat_idx=3, cap_bottom=True, cap_top=True)
        add_melted_candle(bm, cup_c + Vector((0, 0, 0.020)), radius=0.030,
                          height=0.14 + 0.04 * k, seed=210 + k, mat_wax=1, mat_wick=2, segs=9, n_drips=2)

    add_melted_candle(bm, Vector((0.0, 0.0, 1.31)), radius=0.055, height=0.34, seed=220, mat_wax=1, mat_wick=2, segs=10, n_drips=3)

    obj = create_mesh_object("StandingCandelabra", bm, mats)
    finalize_object(obj, angle_sharp=40.0, weighted=True, uv_scale=0.5)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 8A: ORGANIC BRANCHING COURTYARD TREE (courtyard_tree.glb)
# Target: ~8K - 14K tris | ~6.8m tall, 3 levels of branches + ~400 curved UV cards
# Materials: tree_bark, foliage_tree_cards
# ===========================================================================
def add_curved_leaf_card(bm, center, forward, up, width, length, cup=0.16, droop=0.20, mat_idx=1):
    """
    Create a gently cupped, naturally arched 2x2 quad foliage card (8 tris)
    with EXACT [0, 1] x [0, 1] UVs so alpha-cutout leaf cluster atlases map cleanly!
    """
    uv_layer = bm.loops.layers.uv.verify()
    fwd = forward.normalized()
    right = fwd.cross(up)
    if right.length < 1e-4:
        right = fwd.cross(Vector((1, 0, 0)))
    right.normalize()
    nrm = right.cross(fwd).normalized()

    # 3x3 vertex grid -> 4 smooth curved quads
    grid = []
    for iv in range(3):
        v = iv * 0.5  # 0 (petiole base) .. 1 (tip)
        row = []
        for iu in range(3):
            u = iu * 0.5  # 0 (left) .. 1 (right)
            x_off = (u - 0.5) * width
            y_off = (v - 0.15) * length
            # Gentle transverse cup + longitudinal arch droop!
            z_cup = cup * width * (1.0 - (2.0 * u - 1.0) ** 2)
            z_droop = -droop * length * (v ** 1.8) + 0.08 * length * math.sin(v * math.pi)
            p = center + right * x_off + fwd * y_off + nrm * (z_cup + z_droop)
            row.append((bm.verts.new(p), (u, v)))
        grid.append(row)

    for iv in range(2):
        for iu in range(2):
            v00, uv00 = grid[iv][iu]
            v10, uv10 = grid[iv][iu + 1]
            v11, uv11 = grid[iv + 1][iu + 1]
            v01, uv01 = grid[iv + 1][iu]
            try:
                f = bm.faces.new((v00, v10, v11, v01))
                f.material_index = mat_idx
                f.smooth = True
                f.loops[0][uv_layer].uv = uv00
                f.loops[1][uv_layer].uv = uv10
                f.loops[2][uv_layer].uv = uv11
                f.loops[3][uv_layer].uv = uv01
            except ValueError:
                pass


def build_courtyard_tree():
    mats = ["tree_bark", "foliage_tree_cards"]
    bm = bmesh.new()
    rng = random.Random(808)

    # --- 8A.1 Gnarled Twisted Trunk with Smooth Organic Swelling Root Buttresses ---
    trunk_pts = [
        Vector(( 0.00,  0.00, 0.00)),
        Vector(( 0.03, -0.02, 0.36)),
        Vector(( 0.09, -0.04, 0.85)),
        Vector(( 0.06,  0.02, 1.42)),
        Vector((-0.02,  0.06, 1.98)),
        Vector((-0.05,  0.04, 2.52)),
        Vector(( 0.01, -0.02, 3.08)),  # Rising central leader trunk into heart of crown!
    ]
    n_tseg = 16
    t_rings = []
    for i, tp in enumerate(trunk_pts):
        t = i / (len(trunk_pts) - 1)
        r_base = 0.36 * (1.0 - 0.50 * t)
        flare_w = (1.0 - t) ** 3.2
        ring = []
        for s in range(n_tseg):
            th = 2.0 * math.pi * s / n_tseg
            # Organic rolling root swells (never pointy star spikes!) + subtle bark twist
            root_lobe = 0.24 * flare_w * (0.55 + 0.45 * math.cos(5.0 * th + 0.3))
            twist_bark = 0.022 * math.sin(6.0 * th + t * 4.8)
            r = r_base + root_lobe + twist_bark
            ring.append(Vector((tp.x + r * math.cos(th), tp.y + r * math.sin(th), tp.z)))
        t_rings.append(ring)
    add_loft_rings(bm, t_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True,
                   mat_idx=0, assign_uv=True, u_scale=2.0, v_scale=2.8)

    # 5 Smooth organically arched surface buttress roots curving into the courtyard soil
    for rk in range(5):
        ra = rk * 2.0 * math.pi / 5.0 - 0.06 + rng.uniform(-0.10, 0.10)
        rd = Vector((math.cos(ra), math.sin(ra), 0.0))
        root_sp = eval_cubic_bezier(
            rd * 0.20 + Vector((0, 0, 0.48)),
            rd * 0.42 + Vector((0, 0, 0.28)),
            rd * 0.66 + Vector((0, 0, 0.08)),
            rd * 0.88 + Vector((0, 0, 0.02)),
            steps=6
        )
        add_sweep_profile(bm, root_sp, circle_profile(0.115, 8, aspect=0.72),
                          scales=[1.05 - 0.72 * i / 6 for i in range(7)],
                          up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=0)

    # --- 8A.2 Recursive 3-Level Organic Tapered Branch Skeleton (Full Domed Crown — ZERO V-split!) ---
    twig_tips = []

    def grow_branch(p0, direction, length, r_start, r_end, level, steps=6, segs=7):
        d = direction.normalized()
        side = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.15, 0.35))).normalized()
        p1 = p0 + d * (length * 0.35) + side * (length * 0.12)
        p2 = p0 + d * (length * 0.72) - side * (length * 0.08) + Vector((0, 0, length * 0.10))
        p3 = p0 + d * length + Vector((0, 0, length * 0.12))
        spine = eval_cubic_bezier(p0, p1, p2, p3, steps=steps)
        scales = [1.0 + (r_end / max(1e-4, r_start) - 1.0) * (i / steps) for i in range(steps + 1)]
        add_sweep_profile(bm, spine, circle_profile(r_start, segs),
                          scales=scales, up_hint=Vector((0, 0, 1)), cap_ends=True,
                          mat_idx=0, assign_uv=True, v_scale=length)

        if level == 1:
            # Spawn 3-4 secondary limbs along upper 65% of primary bough
            n_sub = 4
            for k in range(n_sub):
                frac = 0.36 + 0.60 * (k / (n_sub - 1))
                idx = min(len(spine) - 2, int(frac * (len(spine) - 1)))
                sub_p = spine[idx]
                parent_t = (spine[idx + 1] - spine[idx]).normalized()
                az = rng.uniform(0, 2.0 * math.pi)
                spread = Vector((math.cos(az), math.sin(az), rng.uniform(0.28, 0.85))).normalized()
                sub_d = (parent_t * 0.50 + spread * 0.78).normalized()
                r_here = r_start + (r_end - r_start) * frac
                grow_branch(sub_p, sub_d, length * rng.uniform(0.50, 0.68),
                            r_here * 0.76, r_here * 0.32, level=2, steps=5, segs=6)
        elif level == 2:
            twig_tips.append((spine[-1], (spine[-1] - spine[-2]).normalized()))
            n_twigs = 3
            for k in range(n_twigs):
                frac = 0.42 + 0.54 * (k / (n_twigs - 1))
                idx = min(len(spine) - 2, int(frac * (len(spine) - 1)))
                tp = spine[idx]
                pt = (spine[idx + 1] - spine[idx]).normalized()
                az = rng.uniform(0, 2.0 * math.pi)
                sp = Vector((math.cos(az), math.sin(az), rng.uniform(0.12, 0.85))).normalized()
                td = (pt * 0.45 + sp * 0.80).normalized()
                r_here = r_start + (r_end - r_start) * frac
                grow_branch(tp, td, length * rng.uniform(0.44, 0.64),
                            r_here * 0.74, 0.009, level=3, steps=4, segs=5)
        else:
            twig_tips.append((spine[-1], (spine[-1] - spine[-2]).normalized()))
            twig_tips.append((spine[len(spine) // 2], (spine[-1] - spine[0]).normalized()))

    # 5 staggered radial sweeping boughs + 2 strong central upper crown leaders (lush full domed silhouette!)
    bough_specs = [
        # (start_idx, az, elev, len, r_start, r_end)
        (4, 0.15,  0.48, 2.55, 0.155, 0.058),
        (4, 1.42,  0.52, 2.40, 0.148, 0.054),
        (5, 2.68,  0.56, 2.60, 0.152, 0.056),
        (5, 3.95,  0.50, 2.45, 0.145, 0.054),
        (5, 5.20,  0.58, 2.50, 0.148, 0.056),
        (6, 0.80,  1.15, 2.75, 0.150, 0.052),  # High central dome leader A!
        (6, 3.60,  1.10, 2.60, 0.142, 0.050),  # High central dome leader B!
    ]
    for s_idx, az, elev, blen, rs, re in bough_specs:
        d = Vector((math.cos(az) * math.cos(elev), math.sin(az) * math.cos(elev), math.sin(elev)))
        start_p = trunk_pts[s_idx] + Vector((math.cos(az) * 0.06, math.sin(az) * 0.06, rng.uniform(-0.08, 0.08)))
        grow_branch(start_p, d, blen, rs, re, level=1, steps=6, segs=7)

    # --- 8A.3 ~620 Layered Billowing Curved Foliage Cards Distributed Evenly Across ALL Boughs! ---
    canopy_center = Vector((0.0, 0.0, 4.95))
    # Distribute cards uniformly across EVERY twig tip so upper crown leaders are lush & full!
    target_cards = 620
    cards_per_tip = max(2, int(round(target_cards / max(1, len(twig_tips)))))
    for tip_pos, tip_dir in twig_tips:
        for ci in range(cards_per_tip):
            out_n = (tip_pos - canopy_center)
            if out_n.length < 0.1:
                out_n = Vector((0, 0, 1))
            out_n.normalize()
            jitter = Vector((rng.uniform(-0.56, 0.56), rng.uniform(-0.56, 0.56), rng.uniform(-0.34, 0.44)))
            c_pos = tip_pos + jitter
            az = rng.uniform(0, 2.0 * math.pi)
            fwd = (out_n * 0.45 + Vector((math.cos(az), math.sin(az), rng.uniform(-0.35, 0.55))) * 0.75).normalized()
            up_v = (Vector((0, 0, 1)) + out_n * 0.35 + Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), 0))).normalized()
            cw = rng.uniform(0.54, 0.90)
            cl = rng.uniform(0.58, 0.96)
            add_curved_leaf_card(bm, c_pos, fwd, up_v, cw, cl,
                                 cup=rng.uniform(0.14, 0.24), droop=rng.uniform(0.12, 0.24), mat_idx=1)

    obj = create_mesh_object("CourtyardTree", bm, mats)
    finalize_object(obj, angle_sharp=55.0, weighted=False, uv_scale=1.0, preserve_uv_mats={0, 1}, recalc_normals=False)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 8B: CLIMBING IVY VINE CLUSTER (climbing_ivy_cluster.glb)
# Target: ~4K - 8K tris | 4.0m tall wall-clinging vines + ~340 drooping UV leaf cards
# Materials: ivy_stem, foliage_ivy_cards
# ===========================================================================
def build_climbing_ivy_cluster():
    mats = ["ivy_stem", "foliage_ivy_cards"]
    bm = bmesh.new()
    rng = random.Random(909)

    leaf_anchors = []  # (pos, tangent, scale_factor)

    # --- 8B.1 3 Sinuous Climbing Primary Woody Vine Stems (z = 0.0 -> 4.0m, clinging near Y = 0) ---
    # Note: Wall sits at Y=0 (+Z back in glTF -> wait: Blender -Y is glTF +Z front!
    # So clinging foliage protrudes toward -Y (outward from wall into room!) while back sits near Y=0!)
    main_configs = [
        (-0.28, 3.98, 0.022, 0.006, 0.16, 1.3),
        ( 0.04, 3.85, 0.025, 0.006, 0.20, 2.7),
        ( 0.32, 3.65, 0.020, 0.005, 0.18, 4.1),
    ]
    for x0, h_max, r0, r1, sway, phase in main_configs:
        pts = []
        n_st = 20
        for i in range(n_st + 1):
            t = i / n_st
            z = t * h_max
            x = x0 + sway * math.sin(t * math.pi * 2.6 + phase) + 0.14 * (t - 0.5) * math.cos(phase)
            y = -0.022 - 0.032 * (0.5 + 0.5 * math.sin(t * math.pi * 4.5 + phase))
            pts.append(Vector((x, y, z)))
        scales = [1.0 + (r1 / r0 - 1.0) * (i / n_st) for i in range(n_st + 1)]
        add_sweep_profile(bm, pts, circle_profile(r0, 6), scales=scales,
                          up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)

        for i in range(1, n_st):
            t = i / n_st
            tang = (pts[i + 1] - pts[i - 1]).normalized()
            leaf_anchors.append((pts[i], tang, 1.05 - 0.32 * t))

        # 6 Curving Lateral Runner Tendrils branching off each main vine stem!
        for k in range(6):
            frac = 0.12 + 0.78 * (k / 5.0)
            idx = min(n_st - 1, int(frac * n_st))
            p_root = pts[idx]
            side = -1.0 if (k % 2 == 0) else 1.0
            run_len = rng.uniform(0.36, 0.72) * (1.15 - 0.45 * frac)
            r_spine = eval_cubic_bezier(
                p_root,
                p_root + Vector((side * run_len * 0.35, -0.04, run_len * 0.28)),
                p_root + Vector((side * run_len * 0.74, -0.09, run_len * 0.12)),
                p_root + Vector((side * run_len,        -0.14, -run_len * 0.12)),  # Natural drooping tip!
                steps=8
            )
            add_sweep_profile(bm, r_spine, circle_profile(0.011 * (1.0 - 0.3 * frac), 5),
                              scales=[1.0 - 0.65 * i / 8 for i in range(9)],
                              up_hint=Vector((0, -1, 0)), cap_ends=True, mat_idx=0)
            for si in range(1, len(r_spine)):
                st = (r_spine[si] - r_spine[si - 1]).normalized()
                leaf_anchors.append((r_spine[si], st, 0.90 - 0.35 * (si / len(r_spine))))

    # --- 8B.2 ~410 Naturally Drooping Curved Ivy Leaf Cards (exact [0,1] UVs!) ---
    cards = 0
    for pos, tang, sc in leaf_anchors:
        n_leaves = rng.randint(2, 4)
        for li in range(n_leaves):
            if cards >= 410:
                break
            yaw = rng.uniform(-0.95, 0.95)
            droop_z = rng.uniform(-0.85, -0.25)
            fwd = Vector((math.sin(yaw) * 0.75, -0.65 - rng.uniform(0.0, 0.35), droop_z)).normalized()
            up_v = Vector((math.sin(yaw) * 0.25, -0.82, 0.48)).normalized()
            offset = Vector((rng.uniform(-0.09, 0.09), -rng.uniform(0.01, 0.08), rng.uniform(-0.07, 0.07)))
            lw = rng.uniform(0.12, 0.22) * sc
            ll = rng.uniform(0.14, 0.25) * sc
            add_curved_leaf_card(bm, pos + offset, fwd, up_v, lw, ll,
                                 cup=rng.uniform(0.16, 0.28), droop=rng.uniform(0.18, 0.32), mat_idx=1)
            cards += 1

    obj = create_mesh_object("ClimbingIvyCluster", bm, mats)
    finalize_object(obj, angle_sharp=55.0, weighted=False, uv_scale=0.5, preserve_uv_mats={1}, recalc_normals=False)
    ground_object(obj, center_x=True, center_y=False, target_min_z=0.0)
    return [obj]


# ===========================================================================
# ASSET 9: ANCIENT TERRACOTTA AMPHORAE & FRACTURED GOTHIC RUBBLE
# (rubble_and_amphorae.glb + individual amphora_intact.glb, amphora_broken.glb,
#  rubble_slab_a.glb, rubble_slab_b.glb)
# Target: ~5K - 8K tris total
# Materials: terracotta, rubble_stone, rubble_moss
# ===========================================================================
def make_amphora_intact_obj(name="Amphora_Intact"):
    mats = ["terracotta"]
    bm = bmesh.new()

    # Lathe-turned ancient Greek/Hylian amphora with real ceramic wall thickness & wheel grooves!
    profile = [
        (0.082, 0.000), (0.095, 0.015), (0.086, 0.036),
        (0.068, 0.062), (0.105, 0.140), (0.155, 0.240),
        (0.182, 0.350), (0.184, 0.430), (0.162, 0.505),
        (0.112, 0.562), (0.074, 0.605), (0.066, 0.665),
        (0.076, 0.720), (0.098, 0.752), (0.096, 0.776),
        (0.076, 0.782), (0.056, 0.762), (0.052, 0.640),
        (0.068, 0.540),
    ]
    rings = []
    segs = 28
    for idx, (r, z) in enumerate(profile):
        ridge = 0.0020 * math.sin(z * 58.0) if 0.14 < z < 0.52 else 0.0
        ring = [Vector(((r + ridge) * math.cos(2*math.pi*s/segs),
                        (r + ridge) * math.sin(2*math.pi*s/segs), z)) for s in range(segs)]
        rings.append(ring)
    add_loft_rings(bm, rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True,
                   mat_idx=0, assign_uv=True, u_scale=1.0, v_scale=1.0)

    h_prof = circle_profile(0.016, 10, aspect=0.68)
    for side in (-1.0, 1.0):
        h_spine = eval_cubic_bezier(
            (side * 0.148, 0.0, 0.485),
            (side * 0.228, 0.0, 0.555),
            (side * 0.205, 0.0, 0.725),
            (side * 0.078, 0.0, 0.725),
            steps=14
        )
        add_sweep_profile(bm, h_spine, h_prof,
                          scales=[1.15 - 0.25 * math.sin(math.pi * i / 14) for i in range(15)],
                          up_hint=Vector((0, 1, 0)), cap_ends=True, mat_idx=0)

    obj = create_mesh_object(name, bm, mats)
    finalize_object(obj, angle_sharp=42.0, weighted=True, uv_scale=0.6)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return obj


def make_amphora_broken_obj(name="Amphora_Broken"):
    mats = ["terracotta"]
    bm = bmesh.new()

    base_profile = [
        (0.082, 0.000), (0.095, 0.015), (0.086, 0.036),
        (0.068, 0.062), (0.105, 0.140), (0.155, 0.240),
        (0.182, 0.340), (0.184, 0.415), (0.172, 0.475),
    ]
    segs = 26
    outer_rings = []
    inner_rings = []
    wall_t = 0.014
    for r, z in base_profile:
        r_out, r_in = [], []
        for s in range(segs):
            th = 2.0 * math.pi * s / segs
            z_clip = 0.36 + 0.12 * math.cos(th - 0.5) + 0.032 * math.sin(th * 5.0 + 0.7) + 0.018 * math.cos(th * 9.0)
            zc = min(z, z_clip)
            r_out.append(Vector((r * math.cos(th), r * math.sin(th), zc)))
            r_in.append(Vector((max(0.015, r - wall_t) * math.cos(th),
                                max(0.015, r - wall_t) * math.sin(th),
                                max(0.025, zc))))
        outer_rings.append(r_out)
        inner_rings.append(r_in)

    all_rings = outer_rings + list(reversed(inner_rings))
    add_loft_rings(bm, all_rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=0)

    stub_spine = eval_cubic_bezier(
        (0.155, 0.0, 0.42),
        (0.215, 0.0, 0.47),
        (0.222, 0.0, 0.52),
        (0.205, 0.0, 0.56),
        steps=7
    )
    add_sweep_profile(bm, stub_spine, circle_profile(0.015, 8, aspect=0.68),
                      up_hint=Vector((0, 1, 0)), cap_ends=True, mat_idx=0)

    shard_specs = [
        (Vector(( 0.25, -0.14, 0.014)), 0.16, 0.12, 0.55),
        (Vector((-0.24, -0.18, 0.014)), 0.14, 0.10, -0.82),
        (Vector(( 0.06, -0.28, 0.014)), 0.13, 0.09, 1.35),
    ]
    for sc, sw, sl, srot in shard_specs:
        R = Matrix.Rotation(srot, 3, 'Z')
        s_out, s_in = [], []
        for iv in range(3):
            v = (iv - 1.0) * 0.5
            ro, ri = [], []
            for iu in range(3):
                u = (iu - 1.0) * 0.5
                jx = u * sw * (1.0 - 0.18 * abs(v))
                jy = v * sl * (1.0 + 0.15 * u)
                jz = 0.026 * (u * u)
                ro.append(sc + R @ Vector((jx, jy, jz)))
                ri.append(sc + R @ Vector((jx, jy, jz + 0.013)))
            s_out.append(ro)
            s_in.append(ri)
        add_loft_rings(bm, s_out, closed_u=False, closed_v=False, mat_idx=0)
        add_loft_rings(bm, [list(reversed(r)) for r in s_in], closed_u=False, closed_v=False, mat_idx=0)
        perim_o = [s_out[0][0], s_out[0][1], s_out[0][2], s_out[1][2], s_out[2][2], s_out[2][1], s_out[2][0], s_in[1][0]]
        # Clean closed outer-inner edge ring
        perim_o = [s_out[0][0], s_out[0][1], s_out[0][2], s_out[1][2], s_out[2][2], s_out[2][1], s_out[2][0], s_out[1][0]]
        perim_i = [s_in[0][0],  s_in[0][1],  s_in[0][2],  s_in[1][2],  s_in[2][2],  s_in[2][1],  s_in[2][0],  s_in[1][0]]
        add_loft_rings(bm, [perim_o, perim_i], closed_u=True, closed_v=False, mat_idx=0)

    obj = create_mesh_object(name, bm, mats)
    finalize_object(obj, angle_sharp=35.0, weighted=True, uv_scale=0.6)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return obj


def add_fractured_stone_block(bm, center, size, rot_euler=(0, 0, 0), seed=1, mat_idx=0, fracture_planes=7):
    """
    Create a jagged chiseled & fractured Gothic limestone masonry chunk:
    1) Bisect beveled block along sharp rock cleavage planes
    2) Subdivide twice and sculpt crisp stratified Voronoi rock-fracture ledges & chipped arrises!
    """
    rng = random.Random(seed)
    bm_tmp = bmesh.new()
    add_beveled_box(bm_tmp, size, center=Vector((0, 0, 0)), bevel_width=min(size) * 0.055, bevel_segs=1, mat_idx=mat_idx)
    for k in range(fracture_planes):
        n = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.12, 1.0))).normalized()
        dist = 0.35 * (abs(n.x) * size[0] + abs(n.y) * size[1] + abs(n.z) * size[2]) + rng.uniform(0.0, 0.12 * min(size))
        geom = bm_tmp.verts[:] + bm_tmp.edges[:] + bm_tmp.faces[:]
        bmesh.ops.bisect_plane(bm_tmp, geom=geom, plane_co=n * dist, plane_no=n,
                               clear_outer=True, use_snap_center=False)
        open_edges = [e for e in bm_tmp.edges if len(e.link_faces) == 1]
        if open_edges:
            ret = bmesh.ops.contextual_create(bm_tmp, geom=open_edges)
            for f in ret.get("faces", []):
                f.material_index = mat_idx

    # Triangulate & subdivide to give authentic jagged limestone fracture relief (not flat sawed boxes!)
    bmesh.ops.triangulate(bm_tmp, faces=bm_tmp.faces[:])
    bmesh.ops.subdivide_edges(bm_tmp, edges=bm_tmp.edges[:], cuts=2, use_grid_fill=False)
    bmesh.ops.triangulate(bm_tmp, faces=bm_tmp.faces[:])
    bm_tmp.normal_update()
    off = Vector((seed * 7.3, seed * 3.1, seed * 11.7))
    amp = min(size) * 0.085
    for v in bm_tmp.verts:
        p = v.co * 5.8 + off
        # Sharp ridged rock-fracture noise (1 - |noise|) creates crisp limestone cleavage facets!
        r1 = 1.0 - 2.0 * abs(noise.noise(p))
        r2 = 0.5 * (1.0 - 2.0 * abs(noise.noise(p * 2.3 + Vector((3.1, 7.4, 1.9)))))
        v.co += v.normal * (amp * (r1 + r2) * 0.55)

    M = Matrix.Translation(Vector(center)) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(bm_tmp, matrix=M, verts=bm_tmp.verts)
    for v in bm_tmp.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0

    v_map = {v: bm.verts.new(v.co) for v in bm_tmp.verts}
    for f in bm_tmp.faces:
        try:
            nf = bm.faces.new([v_map[v] for v in f.verts])
            nf.material_index = mat_idx
            nf.smooth = False
        except ValueError:
            pass
    bm_tmp.free()


def make_rubble_slab_a_obj(name="Rubble_Slab_A"):
    """Fallen Carved Gothic Arch Voussoir / Keystone Block with jagged rock fractures & crevice moss."""
    mats = ["rubble_stone", "rubble_moss"]
    bm = bmesh.new()

    bm_v = bmesh.new()
    v_prof = gothic_rib_profile(w=0.46, d=0.38)
    spine = eval_cubic_bezier(
        Vector((-0.54, -0.05, 0.19)),
        Vector((-0.18,  0.01, 0.21)),
        Vector(( 0.18,  0.02, 0.20)),
        Vector(( 0.54, -0.04, 0.18)),
        steps=12
    )
    add_sweep_profile(bm_v, spine, v_prof, up_hint=Vector((0, 0, 1)), cap_ends=True, mat_idx=0)
    cleave_planes = [
        (Vector((-0.34,  0.00, 0.20)), Vector((-0.86,  0.35,  0.36)).normalized()),
        (Vector((-0.40, -0.10, 0.12)), Vector((-0.78, -0.45, -0.42)).normalized()),
        (Vector(( 0.36,  0.04, 0.22)), Vector(( 0.85, -0.32,  0.40)).normalized()),
        (Vector(( 0.42, -0.08, 0.10)), Vector(( 0.72,  0.52, -0.35)).normalized()),
    ]
    for pco, pno in cleave_planes:
        geom = bm_v.verts[:] + bm_v.edges[:] + bm_v.faces[:]
        bmesh.ops.bisect_plane(bm_v, geom=geom, plane_co=pco, plane_no=pno, clear_outer=True)
        open_e = [e for e in bm_v.edges if len(e.link_faces) == 1]
        if open_e:
            ret = bmesh.ops.contextual_create(bm_v, geom=open_e)
            for f in ret.get("faces", []):
                f.material_index = 0

    bmesh.ops.triangulate(bm_v, faces=bm_v.faces[:])
    bmesh.ops.subdivide_edges(bm_v, edges=bm_v.edges[:], cuts=1, use_grid_fill=False)
    bmesh.ops.triangulate(bm_v, faces=bm_v.faces[:])
    bm_v.normal_update()
    for v in bm_v.verts:
        end_w = max(0.0, (abs(v.co.x) - 0.26) / 0.22)
        p = v.co * 6.5 + Vector((11.2, 5.4, 3.1))
        ridge = 1.0 - 2.0 * abs(noise.noise(p))
        v.co += v.normal * ((0.008 + 0.032 * end_w) * ridge)
        v.co.z = max(0.0, v.co.z)

    v_map = {v: bm.verts.new(v.co) for v in bm_v.verts}
    for f in bm_v.faces:
        try:
            nf = bm.faces.new([v_map[v] for v in f.verts])
            nf.material_index = 0
        except ValueError:
            pass
    bm_v.free()

    # Companion jagged fractured masonry stones nestled against the fallen arch block
    add_fractured_stone_block(bm, ( 0.44, -0.26, 0.09), (0.34, 0.24, 0.18), (0.12, -0.24, 0.55), seed=401, mat_idx=0, fracture_planes=7)
    add_fractured_stone_block(bm, (-0.42,  0.22, 0.07), (0.26, 0.20, 0.14), (-0.18, 0.14, -0.42), seed=402, mat_idx=0, fracture_planes=6)

    # Organic creeping moss nestled along lower base seam & side molding groove (never a floating green dot!)
    add_moss_patch(bm, Vector((-0.24, -0.18, 0.02)), 0.14, 0.10, 0.025, Vector((0, 0, 1)), seed=301, mat_idx=1)
    add_moss_patch(bm, Vector(( 0.28, -0.16, 0.02)), 0.12, 0.09, 0.022, Vector((0, 0, 1)), seed=302, mat_idx=1)

    obj = create_mesh_object(name, bm, mats)
    finalize_object(obj, angle_sharp=24.0, weighted=True, uv_scale=0.8)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return obj


def make_rubble_slab_b_obj(name="Rubble_Slab_B"):
    """Jagged Fractured Cathedral Ashlar Cornice Slab + 3 fractured masonry stones."""
    mats = ["rubble_stone", "rubble_moss"]
    bm = bmesh.new()

    add_fractured_stone_block(bm, (0.0, 0.0, 0.11), (0.94, 0.68, 0.22), (0.04, -0.06, 0.22), seed=410, mat_idx=0, fracture_planes=8)
    add_fractured_stone_block(bm, ( 0.32, -0.28, 0.10), (0.48, 0.36, 0.11), (0.28, -0.18, 0.68), seed=411, mat_idx=0, fracture_planes=6)
    add_fractured_stone_block(bm, (-0.36,  0.28, 0.075), (0.28, 0.22, 0.15), (-0.16, 0.25, -0.75), seed=412, mat_idx=0, fracture_planes=7)
    add_fractured_stone_block(bm, (-0.28, -0.32, 0.055), (0.22, 0.18, 0.11), ( 0.14, 0.12,  1.15), seed=413, mat_idx=0, fracture_planes=6)

    # Low creeping moss along ground/slab seam crevices
    add_moss_patch(bm, Vector(( 0.16, -0.18, 0.02)), 0.14, 0.11, 0.024, Vector((0, 0, 1)), seed=321, mat_idx=1)
    add_moss_patch(bm, Vector((-0.26,  0.14, 0.02)), 0.13, 0.09, 0.022, Vector((0, 0, 1)), seed=322, mat_idx=1)

    obj = create_mesh_object(name, bm, mats)
    finalize_object(obj, angle_sharp=24.0, weighted=True, uv_scale=0.8)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return obj


def build_rubble_and_amphorae_pack():
    """Build named modular rubble & amphora props cleanly arranged inside one pack."""
    a1 = make_amphora_intact_obj("Amphora_Intact")
    a2 = make_amphora_broken_obj("Amphora_Broken")
    r1 = make_rubble_slab_a_obj("Rubble_Slab_A")
    r2 = make_rubble_slab_b_obj("Rubble_Slab_B")

    a1.location = Vector((-0.82, -0.30, 0.0))
    a2.location = Vector((-0.20, -0.44, 0.0))
    r1.location = Vector(( 0.62,  0.04, 0.0))
    r2.location = Vector((-0.24,  0.48, 0.0))
    return [a1, a2, r1, r2]


# ---------------------------------------------------------------------------
# Export & Verification Pipeline
# ---------------------------------------------------------------------------
def measure_objects_gltf_space(objs):
    """Compute exact triangle count, material names, and Y-up glTF bounding box."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    mats = set()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))

    for obj in objs:
        if obj.type != 'MESH':
            continue
        eo = obj.evaluated_get(depsgraph)
        me = eo.to_mesh()
        me.calc_loop_triangles()
        total_tris += len(me.loop_triangles)
        for m in obj.data.materials:
            if m:
                mats.add(m.name)
        mw = obj.matrix_world
        for v in me.vertices:
            wp = mw @ v.co
            # Blender (X, Y, Z) -> glTF Y-up (X, Z, -Y)
            gx, gy, gz = wp.x, wp.z, -wp.y
            mn.x = min(mn.x, gx); mn.y = min(mn.y, gy); mn.z = min(mn.z, gz)
            mx.x = max(mx.x, gx); mx.y = max(mx.y, gy); mx.z = max(mx.z, gz)
        eo.to_mesh_clear()

    return {
        "tris": total_tris,
        "materials": sorted(mats),
        "bbox_min": [round(mn.x, 3), round(mn.y, 3), round(mn.z, 3)],
        "bbox_max": [round(mx.x, 3), round(mx.y, 3), round(mx.z, 3)],
        "size": [round(mx.x - mn.x, 3), round(mx.y - mn.y, 3), round(mx.z - mn.z, 3)],
    }


def export_glb(objs, filename):
    out_path = os.path.join(OUT_DIR, filename)
    set_active_and_select(objs)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_draco_mesh_compression_enable=False,
        export_animations=False,
    )
    stats = measure_objects_gltf_space(objs)
    stats["file"] = filename
    stats["kb"] = round(os.path.getsize(out_path) / 1024.0, 1)
    print(f"[EXPORT] {filename:28s} | {stats['tris']:6d} tris | {stats['kb']:6.1f} KB | "
          f"size={stats['size']} | minY={stats['bbox_min'][1]} | mats={stats['materials']}")
    return stats


ASSET_BUILDERS = [
    ("master_sword_pedestal.glb",  build_master_sword_pedestal),
    ("goddess_statue.glb",         build_goddess_statue),
    ("gothic_pier_arch.glb",       build_gothic_pier_arch),
    ("rose_window_tracery.glb",    build_rose_window_tracery),
    ("lancet_tracery.glb",         build_lancet_tracery),
    ("cathedral_pew.glb",          lambda: build_cathedral_pew(broken=False)),
    ("cathedral_pew_broken.glb",   lambda: build_cathedral_pew(broken=True)),
    ("wheel_chandelier.glb",       build_wheel_chandelier),
    ("standing_candelabra.glb",    build_standing_candelabra),
    ("courtyard_tree.glb",         build_courtyard_tree),
    ("climbing_ivy_cluster.glb",   build_climbing_ivy_cluster),
    ("rubble_and_amphorae.glb",    build_rubble_and_amphorae_pack),
    # Also export individual rubble/amphorae modules for plug-and-play instancing!
    ("amphora_intact.glb",         lambda: [make_amphora_intact_obj("Amphora_Intact")]),
    ("amphora_broken.glb",         lambda: [make_amphora_broken_obj("Amphora_Broken")]),
    ("rubble_slab_a.glb",          lambda: [make_rubble_slab_a_obj("Rubble_Slab_A")]),
    ("rubble_slab_b.glb",          lambda: [make_rubble_slab_b_obj("Rubble_Slab_B")]),
]


# ---------------------------------------------------------------------------
# Headless Studio Cycles Contact Sheet Renderer (Re-Imports Real Exported GLBs!)
# ---------------------------------------------------------------------------
def enhance_preview_foliage_materials():
    """
    In the studio preview ONLY, apply a clean procedural alpha leaf-cluster shader
    driven by the card's [0,1] UVs so we can visually verify foliage card orientation,
    density, silhouette, and zero stretching without modifying the exported GLBs!
    """
    for mat in bpy.data.materials:
        is_tree = mat.name.startswith("foliage_tree_cards")
        is_ivy = mat.name.startswith("foliage_ivy_cards")
        if not (is_tree or is_ivy):
            continue
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        uv_node = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(uv_node.outputs["UV"], sep.inputs["Vector"])

        # Center UV at (0.5, 0.5) and carve an organic multi-lobe leaf shape via math nodes
        sub_u = nt.nodes.new("ShaderNodeMath"); sub_u.operation = 'SUBTRACT'; sub_u.inputs[1].default_value = 0.5
        sub_v = nt.nodes.new("ShaderNodeMath"); sub_v.operation = 'SUBTRACT'; sub_v.inputs[1].default_value = 0.5
        nt.links.new(sep.outputs["X"], sub_u.inputs[0])
        nt.links.new(sep.outputs["Y"], sub_v.inputs[0])

        sq_u = nt.nodes.new("ShaderNodeMath"); sq_u.operation = 'MULTIPLY'
        sq_v = nt.nodes.new("ShaderNodeMath"); sq_v.operation = 'MULTIPLY'
        nt.links.new(sub_u.outputs[0], sq_u.inputs[0]); nt.links.new(sub_u.outputs[0], sq_u.inputs[1])
        nt.links.new(sub_v.outputs[0], sq_v.inputs[0]); nt.links.new(sub_v.outputs[0], sq_v.inputs[1])

        # Elongate slightly along V for pointed leaf silhouette
        mul_u = nt.nodes.new("ShaderNodeMath"); mul_u.operation = 'MULTIPLY'; mul_u.inputs[1].default_value = 1.45 if is_ivy else 1.15
        nt.links.new(sq_u.outputs[0], mul_u.inputs[0])
        add_r = nt.nodes.new("ShaderNodeMath"); add_r.operation = 'ADD'
        nt.links.new(mul_u.outputs[0], add_r.inputs[0]); nt.links.new(sq_v.outputs[0], add_r.inputs[1])

        # Add organic leafy noise edge breakup
        tex_n = nt.nodes.new("ShaderNodeTexNoise")
        tex_n.inputs["Scale"].default_value = 6.5 if is_tree else 4.2
        tex_n.inputs["Detail"].default_value = 4.0
        nt.links.new(uv_node.outputs["UV"], tex_n.inputs["Vector"])

        n_scale = nt.nodes.new("ShaderNodeMath"); n_scale.operation = 'MULTIPLY'; n_scale.inputs[1].default_value = 0.14 if is_tree else 0.08
        nt.links.new(tex_n.outputs["Fac"], n_scale.inputs[0])
        rad_n = nt.nodes.new("ShaderNodeMath"); rad_n.operation = 'SUBTRACT'
        nt.links.new(add_r.outputs[0], rad_n.inputs[0]); nt.links.new(n_scale.outputs[0], rad_n.inputs[1])

        alpha_cmp = nt.nodes.new("ShaderNodeMath"); alpha_cmp.operation = 'LESS_THAN'; alpha_cmp.inputs[1].default_value = 0.17 if is_tree else 0.19
        nt.links.new(rad_n.outputs[0], alpha_cmp.inputs[0])

        # Rich warm-sunlit vs deep-forest green variation via Object/Geometry position
        mix_col = nt.nodes.new("ShaderNodeMix"); mix_col.data_type = 'RGBA'
        mix_col.inputs[6].default_value = (0.14, 0.30, 0.09, 1.0) if is_ivy else (0.18, 0.34, 0.10, 1.0)
        mix_col.inputs[7].default_value = (0.28, 0.48, 0.16, 1.0) if is_ivy else (0.38, 0.54, 0.18, 1.0)
        nt.links.new(tex_n.outputs["Fac"], mix_col.inputs[0])
        nt.links.new(mix_col.outputs[2], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.50
        if "Subsurface Weight" in bsdf.inputs:
            bsdf.inputs["Subsurface Weight"].default_value = 0.25
        nt.links.new(alpha_cmp.outputs[0], bsdf.inputs["Alpha"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])


def setup_studio_cycles(width, height, samples=32):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 12

    # Try Metal GPU on Apple Silicon, clean CPU fallback
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.refresh_devices()
        metal_ok = False
        for d in prefs.devices:
            if d.type == 'METAL':
                d.use = True
                metal_ok = True
            else:
                d.use = False
        scene.cycles.device = 'GPU' if metal_ok else 'CPU'
    except Exception:
        scene.cycles.device = 'CPU'

    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    scene.view_settings.exposure = 0.25

    # Studio dark slate gradient world with soft top ambient bounce
    world = scene.world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.045, 0.052, 0.068, 1.0)
    bg.inputs["Strength"].default_value = 0.65
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def render_tile(glb_specs, tile_w, tile_h, cam_az_deg=26.0, cam_el_deg=18.0,
                dist_mult=1.35, backlight=False, wall_backdrop=False):
    """
    Re-import one or more exported .glb files, set up 3-point warm-key + cool-rim studio lighting,
    frame cleanly, render to numpy RGBA buffer (tile_h, tile_w, 4).
    glb_specs: list of (filename, offset_vec, rot_z_deg)
    """
    clear_scene()
    setup_studio_cycles(tile_w, tile_h, samples=32)

    imported_meshes = []
    for fname, offset, rot_z in glb_specs:
        fpath = os.path.join(OUT_DIR, fname)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=fpath)
        added = [o for o in bpy.data.objects if o not in before]
        # Shift root objects
        roots = [o for o in added if o.parent is None]
        for r in roots:
            r.location += Vector(offset)
            r.rotation_euler.z += math.radians(rot_z)
        bpy.context.view_layer.update()
        imported_meshes.extend([o for o in added if o.type == 'MESH'])

    enhance_preview_foliage_materials()

    # Compute combined world bbox of imported assets
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for obj in imported_meshes:
        for corner in obj.bound_box:
            wp = obj.matrix_world @ Vector(corner)
            mn.x = min(mn.x, wp.x); mn.y = min(mn.y, wp.y); mn.z = min(mn.z, wp.z)
            mx.x = max(mx.x, wp.x); mx.y = max(mx.y, wp.y); mx.z = max(mx.z, wp.z)

    center = 0.5 * (mn + mx)
    size = mx - mn
    radius = max(0.3, 0.5 * size.length)

    # Studio matte dark floor sweep right at Z = mn.z - 0.002
    bpy.ops.mesh.primitive_plane_add(size=max(30.0, radius * 16.0), location=(center.x, center.y, mn.z - 0.002))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("StudioFloor")
    fmat.use_nodes = True
    fbsdf = fmat.node_tree.nodes["Principled BSDF"]
    fbsdf.inputs["Base Color"].default_value = (0.065, 0.072, 0.088, 1.0)
    fbsdf.inputs["Roughness"].default_value = 0.72
    floor.data.materials.append(fmat)

    if wall_backdrop:
        # Subtle stone studio backdrop right behind climbing ivy
        bpy.ops.mesh.primitive_plane_add(size=max(6.0, radius * 4.0),
                                         location=(center.x, mx.y + 0.04, center.z),
                                         rotation=(math.radians(90.0), 0.0, 0.0))
        wall = bpy.context.active_object
        wmat = bpy.data.materials.new("IvyWall")
        wmat.use_nodes = True
        wbsdf = wmat.node_tree.nodes["Principled BSDF"]
        wbsdf.inputs["Base Color"].default_value = (0.28, 0.26, 0.23, 1.0)
        wbsdf.inputs["Roughness"].default_value = 0.85
        wall.data.materials.append(wmat)

    # 3-Point Warm Key + Cool Rim + Soft Fill Studio Lighting scaled to asset radius!
    def add_area_light(name, pos, target, energy, color, sz):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.energy = energy
        ld.color = color
        ld.size = sz
        lo = bpy.data.objects.new(name, ld)
        bpy.context.scene.collection.objects.link(lo)
        lo.location = pos
        lo.rotation_euler = (target - pos).to_track_quat('-Z', 'Y').to_euler()
        return lo

    s2 = (radius ** 2)
    # Warm sun-gold key light (front-left-high)
    add_area_light("Key",  center + Vector((-radius*2.2, -radius*2.4, radius*2.1)), center,
                   energy=115.0 * s2, color=(1.0, 0.90, 0.76), sz=radius * 1.4)
    # Cool cathedral-sky rim light (back-right-high)
    add_area_light("Rim",  center + Vector(( radius*2.4,  radius*2.0, radius*1.8)), center,
                   energy=85.0 * s2,  color=(0.62, 0.80, 1.0), sz=radius * 1.2)
    # Soft warm-neutral fill (front-right-low)
    add_area_light("Fill", center + Vector(( radius*2.0, -radius*2.2, radius*0.6)), center,
                   energy=30.0 * s2,  color=(0.82, 0.86, 0.95), sz=radius * 2.0)
    if backlight:
        # Warm glowing stained-glass cathedral backlight behind pierced stone tracery!
        add_area_light("BackGlow", center + Vector((0.0, radius * 1.4, 0.0)), center,
                       energy=160.0 * s2, color=(1.0, 0.80, 0.48), sz=radius * 2.2)

    # Frame camera smoothly from 3/4 front (-Y side looking toward +Y)
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 50.0
    cam_data.clip_start = 0.05
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    az = math.radians(cam_az_deg)
    el = math.radians(cam_el_deg)
    # Compute distance so projected bounding box fills ~78% of frame cleanly
    fov_v = 2.0 * math.atan((cam_data.sensor_width * (tile_h / tile_w)) / (2.0 * cam_data.lens))
    fov_h = 2.0 * math.atan(cam_data.sensor_width / (2.0 * cam_data.lens))
    fit_fov = min(fov_v, fov_h)
    dist = (radius / math.tan(fit_fov * 0.5)) * dist_mult

    # In Blender, front faces -Y; az=0 is straight along -Y!
    cam_dir = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    cam_obj.location = center + cam_dir * dist
    cam_obj.rotation_euler = (center - cam_obj.location).to_track_quat('-Z', 'Y').to_euler()

    tmp_png = os.path.join(PREVIEW_DIR, "_tile_tmp.png")
    bpy.context.scene.render.filepath = tmp_png
    bpy.ops.render.render(write_still=True)

    img = bpy.data.images.load(tmp_png)
    px = np.array(img.pixels[:], dtype=np.float32).reshape((tile_h, tile_w, 4))
    bpy.data.images.remove(img)
    return px


def save_contact_sheet(tiles_rgba, rows, cols, total_w, total_h, out_path):
    """Assemble list of (tile_h, tile_w, 4) float32 RGBA buffers into a crisp contact sheet PNG."""
    canvas = np.zeros((total_h, total_w, 4), dtype=np.float32)
    canvas[:, :, 0] = 0.03
    canvas[:, :, 1] = 0.035
    canvas[:, :, 2] = 0.045
    canvas[:, :, 3] = 1.0

    # Blender image buffers are bottom-to-top (row 0 = bottom!)
    # Place tiles top-to-bottom visually: idx 0 = top-left!
    border = 4
    idx = 0
    cell_h = total_h // rows
    cell_w = total_w // cols
    for r in range(rows):
        # Visual row r (0 = top) -> numpy Y slice from top down
        y_top = total_h - r * cell_h
        y_bot = total_h - (r + 1) * cell_h
        for c in range(cols):
            if idx >= len(tiles_rgba):
                continue
            tile = tiles_rgba[idx]
            th, tw, _ = tile.shape
            x0 = c * cell_w
            # Center inside cell with subtle dark divider border
            px0 = x0 + (cell_w - tw) // 2
            py0 = y_bot + (cell_h - th) // 2
            canvas[py0:py0 + th, px0:px0 + tw, :] = tile
            # Subtle thin gold/slate frame line around tile
            canvas[py0:py0 + 2, px0:px0 + tw, :3] = 0.16
            canvas[py0 + th - 2:py0 + th, px0:px0 + tw, :3] = 0.16
            canvas[py0:py0 + th, px0:px0 + 2, :3] = 0.16
            canvas[py0:py0 + th, px0 + tw - 2:px0 + tw, :3] = 0.16
            idx += 1

    out_img = bpy.data.images.new("ContactSheet", width=total_w, height=total_h, alpha=False)
    out_img.pixels.foreach_set(canvas.ravel())
    out_img.filepath_raw = out_path
    out_img.file_format = 'PNG'
    out_img.save()
    bpy.data.images.remove(out_img)
    print(f"[SHEET] Saved contact sheet -> {out_path} ({total_w}x{total_h})")


def render_contact_sheets():
    # --- SHEET 1 (1600x1000, 2x2 grid of 792x492 tiles) ---
    # Master Sword & Pedestal, Goddess Statue, Rose Window Tracery, Lancet Tracery
    print("[RENDER] Rendering Contact Sheet 1 (4 hero tiles)...")
    s1_tiles = [
        render_tile([("master_sword_pedestal.glb", (0, 0, 0), 0)], 792, 492,
                    cam_az_deg=22.0, cam_el_deg=17.0, dist_mult=0.96),
        render_tile([("goddess_statue.glb", (0, 0, 0), 0)], 792, 492,
                    cam_az_deg=-24.0, cam_el_deg=12.0, dist_mult=1.02),
        render_tile([("rose_window_tracery.glb", (0, 0, 0), 0)], 792, 492,
                    cam_az_deg=14.0, cam_el_deg=6.0, dist_mult=1.08, backlight=True),
        render_tile([("lancet_tracery.glb", (0, 0, 0), 0)], 792, 492,
                    cam_az_deg=-18.0, cam_el_deg=7.0, dist_mult=1.12, backlight=True),
    ]
    save_contact_sheet(s1_tiles, rows=2, cols=2, total_w=1600, total_h=1000, out_path=SHEET_1_PATH)

    # --- SHEET 2 (1600x1000, 2x3 grid of 524x492 tiles) ---
    # Gothic Pier, Oak Pews (intact+broken), Chandelier+Candelabra, Courtyard Tree, Climbing Ivy, Rubble+Amphorae
    print("[RENDER] Rendering Contact Sheet 2 (6 hero tiles)...")
    s2_tiles = [
        render_tile([("gothic_pier_arch.glb", (0, 0, 0), 0)], 524, 492,
                    cam_az_deg=28.0, cam_el_deg=10.0, dist_mult=1.04),
        render_tile([("cathedral_pew.glb", (0.0, 0.65, 0.0), 0),
                     ("cathedral_pew_broken.glb", (0.0, -0.65, 0.0), 0)], 524, 492,
                    cam_az_deg=34.0, cam_el_deg=21.0, dist_mult=1.06),
        render_tile([("wheel_chandelier.glb", (-0.55, 0.0, 0.0), 0),
                     ("standing_candelabra.glb", (1.65, -0.55, 0.0), 0)], 524, 492,
                    cam_az_deg=22.0, cam_el_deg=15.0, dist_mult=1.08),
        render_tile([("courtyard_tree.glb", (0, 0, 0), 0)], 524, 492,
                    cam_az_deg=24.0, cam_el_deg=12.0, dist_mult=1.06),
        render_tile([("climbing_ivy_cluster.glb", (0, 0, 0), 0)], 524, 492,
                    cam_az_deg=20.0, cam_el_deg=8.0, dist_mult=1.10, wall_backdrop=True),
        render_tile([("rubble_and_amphorae.glb", (0, 0, 0), 0)], 524, 492,
                    cam_az_deg=24.0, cam_el_deg=22.0, dist_mult=1.00),
    ]
    save_contact_sheet(s2_tiles, rows=2, cols=3, total_w=1600, total_h=1000, out_path=SHEET_2_PATH)

    # Clean up temporary single tile image
    tmp_png = os.path.join(PREVIEW_DIR, "_tile_tmp.png")
    if os.path.exists(tmp_png):
        os.remove(tmp_png)


# ---------------------------------------------------------------------------
# Main CLI Entry Point
# ---------------------------------------------------------------------------
def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1:] if "--" in argv else []

    render_only = "--render-only" in args
    no_render = "--no-render" in args
    only_names = []
    if "--only" in args:
        idx = args.index("--only")
        for a in args[idx + 1:]:
            if a.startswith("--"):
                break
            only_names.append(a)

    t0 = time.time()
    report = []

    if not render_only:
        for fname, builder in ASSET_BUILDERS:
            stem = fname.replace(".glb", "")
            if only_names and (fname not in only_names and stem not in only_names):
                continue
            clear_scene()
            objs = builder()
            stats = export_glb(objs, fname)
            report.append(stats)

        manifest_path = os.path.join(OUT_DIR, "_temple_manifest.json")
        # Only overwrite full manifest on full build
        if not only_names:
            with open(manifest_path, "w") as f:
                json.dump(report, f, indent=2)
            print(f"[DONE] Exported {len(report)} GLB assets in {time.time() - t0:.2f}s")

    if not no_render:
        render_contact_sheets()
        print(f"[DONE] Total pipeline runtime: {time.time() - t0:.2f}s")


if __name__ == "__main__":
    main()
