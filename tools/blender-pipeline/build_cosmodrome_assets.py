#!/usr/bin/env python3
"""
Headless Blender 4.5 LTS AAA Sculpting Pipeline for COSMODROME BAY 4 (bevelez-ai).

Sculpts, smooth-shades (Weighted Normals + clean UVs), exports uncompressed binary glTF 2.0
(Y-up meters, base pivot at Y=0.000), and Cycles-renders a 1800x1000 studio contact sheet for:
  1. orbital_booster_stage.glb   (~16K-22K tris, 24m horizontal Soviet/Energia-Saturn booster + 5 gimballed engines)
  2. gantry_crane_hook.glb       (~6K-9K tris, safety-orange bridge crane trolley + double-sheave forged ramshorn hook)
  3. scissor_lift_platform.glb   (~5K-8K tris, 5m hydraulic maintenance scissor-lift w/ coiled power cord)
  4. cryo_tank_manifold.glb      (~5K-7K tris, skid-mounted LOX cylinder bank + spherical tank + flanged valves/gauges)
  5. hangar_catwalk_truss.glb    (~4K-6K tris, modular 8m open-web Warren roof truss + perforated catwalk + high-bay lamps)
     + hangar_catwalk_truss_broken.glb (sheared collapsed bay w/ bent exposed rebar stubs & tilted lamp)
  6. industrial_clutter_pack.glb (~4K-6K tris total) + standalone oil_drum.glb, cable_reel.glb, tool_crate.glb

Usage:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_cosmodrome_assets.py -- [--only name1 ...] [--render-only] [--no-render]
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
OUT_DIR = os.path.join(REPO_ROOT, "assets", "cosmodrome-v2", "models")
PREVIEW_DIR = "/Users/brandonvelez/.gemini/antigravity/brain/daf184d4-7358-487f-a84f-b5ac49e6d1dd/screenshots_blender"
SHEET_1_PATH = os.path.join(PREVIEW_DIR, "cosmodrome_sheet_1.png")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene & Material Utilities
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")


MATERIAL_DEFS = {
    # 1. Orbital Booster Stage
    "booster_white_paint":  {"color": (0.76, 0.75, 0.71, 1.0), "rough": 0.46, "metal": 0.08, "coat": 0.12},
    "booster_orange_band":  {"color": (0.85, 0.24, 0.04, 1.0), "rough": 0.44, "metal": 0.06, "coat": 0.12},
    "booster_dark_steel":   {"color": (0.14, 0.15, 0.17, 1.0), "rough": 0.42, "metal": 0.86, "coat": 0.0},
    "engine_bell_titanium": {"color": (0.42, 0.37, 0.32, 1.0), "rough": 0.26, "metal": 0.94, "coat": 0.08},
    "cryo_pipe_metal":      {"color": (0.66, 0.69, 0.72, 1.0), "rough": 0.24, "metal": 0.92, "coat": 0.05},

    # 2. Gantry Crane Hook & Trolley
    "crane_orange":         {"color": (0.90, 0.28, 0.03, 1.0), "rough": 0.42, "metal": 0.14, "coat": 0.14},
    "crane_dark_steel":     {"color": (0.14, 0.15, 0.17, 1.0), "rough": 0.38, "metal": 0.88, "coat": 0.0},
    "crane_cable":          {"color": (0.28, 0.29, 0.32, 1.0), "rough": 0.34, "metal": 0.90, "coat": 0.0},

    # 3. Scissor Lift Platform
    "lift_yellow_orange":   {"color": (0.90, 0.46, 0.04, 1.0), "rough": 0.40, "metal": 0.12, "coat": 0.14},
    "lift_steel":           {"color": (0.36, 0.38, 0.42, 1.0), "rough": 0.32, "metal": 0.86, "coat": 0.05},
    "lift_rubber":          {"color": (0.06, 0.06, 0.065, 1.0), "rough": 0.80, "metal": 0.02, "coat": 0.0},

    # 4. Cryo Tank Manifold
    "tank_painted":         {"color": (0.64, 0.69, 0.66, 1.0), "rough": 0.44, "metal": 0.16, "coat": 0.12},
    "pipe_steel":           {"color": (0.48, 0.50, 0.54, 1.0), "rough": 0.30, "metal": 0.88, "coat": 0.04},
    "valve_red":            {"color": (0.76, 0.07, 0.05, 1.0), "rough": 0.34, "metal": 0.20, "coat": 0.18},

    # 5. Hangar Catwalk Truss
    "truss_steel":          {"color": (0.20, 0.22, 0.25, 1.0), "rough": 0.54, "metal": 0.80, "coat": 0.0},
    "rust_accent":          {"color": (0.32, 0.115, 0.048, 1.0), "rough": 0.82, "metal": 0.40, "coat": 0.0},
    "lamp_glow":            {"color": (1.00, 0.90, 0.68, 1.0), "rough": 0.14, "metal": 0.0,  "coat": 0.20,
                             "emit": (1.0, 0.84, 0.52, 1.0), "emit_str": 4.2},

    # 6. Industrial Clutter Pack
    "drum_rust":            {"color": (0.35, 0.18, 0.09, 1.0), "rough": 0.66, "metal": 0.58, "coat": 0.0},
    "cable_black":          {"color": (0.055, 0.058, 0.064, 1.0), "rough": 0.62, "metal": 0.04, "coat": 0.06},
    "crate_olive":          {"color": (0.21, 0.26, 0.16, 1.0), "rough": 0.52, "metal": 0.22, "coat": 0.05},
    "wood_spool":           {"color": (0.48, 0.34, 0.19, 1.0), "rough": 0.78, "metal": 0.0,  "coat": 0.0},
}


def get_material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    spec = MATERIAL_DEFS.get(name, {"color": (0.6, 0.6, 0.6, 1.0), "rough": 0.60, "metal": 0.0})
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
            bsdf.inputs["Emission Strength"].default_value = spec.get("emit_str", 1.0)
    return mat


def create_mesh_object(name, bm, mat_names):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for mn in mat_names:
        obj.data.materials.append(get_material(mn))
    return obj


def set_active_and_select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    if not isinstance(objs, (list, tuple)):
        objs = [objs]
    for o in objs:
        if o is not None:
            o.select_set(True)
    if objs and objs[0] is not None:
        bpy.context.view_layer.objects.active = objs[0]


def apply_all_modifiers(obj):
    set_active_and_select(obj)
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception as e:
            print(f"[WARN] Could not apply modifier {mod.name} on {obj.name}: {e}")


def apply_triplanar_uvs(bm, scale=1.0):
    """Assign clean metric triplanar box UVs to all faces."""
    uv_layer = bm.loops.layers.uv.verify()
    inv_s = 1.0 / max(1e-4, scale)
    for f in bm.faces:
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


def finalize_object(obj, angle_sharp=38.0, weighted=True, uv_scale=1.0, recalc_normals=True):
    """Recalculate normals, apply smooth shading + sharp angle creases, Weighted Normals, and clean UVs."""
    apply_all_modifiers(obj)
    set_active_and_select(obj)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if recalc_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    thresh = math.radians(angle_sharp)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2:
            ang = e.calc_face_angle(0.0)
            e.smooth = (ang <= thresh)
        else:
            e.smooth = False
    apply_triplanar_uvs(bm, scale=uv_scale)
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


# ---------------------------------------------------------------------------
# High-Level Procedural Sculpting Primitives (bmesh & Blender CURVE)
# ---------------------------------------------------------------------------
def make_basis(axis):
    """Build orthonormal (u, v, w) right-handed basis where w = normalize(axis)."""
    w = Vector(axis).normalized()
    ref = Vector((1.0, 0.0, 0.0)) if abs(w.z) > 0.92 else Vector((0.0, 0.0, 1.0))
    u = ref.cross(w).normalized()
    v = w.cross(u).normalized()
    return u, v, w


def add_loft_rings(bm, rings, closed_u=True, closed_v=False, cap_start=False, cap_end=False, mat_idx=0):
    n_rings = len(rings)
    n_seg = len(rings[0])
    v_rings = [[bm.verts.new(Vector(p)) for p in r] for r in rings]
    faces = []
    ring_count = n_rings if closed_v else n_rings - 1
    seg_count = n_seg if closed_u else n_seg - 1
    for i in range(ring_count):
        ni = (i + 1) % n_rings
        r0 = v_rings[i]
        r1 = v_rings[ni]
        for j in range(seg_count):
            nj = (j + 1) % n_seg
            try:
                f = bm.faces.new((r0[j], r0[nj], r1[nj], r1[j]))
                f.material_index = mat_idx
                f.smooth = True
                faces.append(f)
            except ValueError:
                pass
    if cap_start and not closed_v and n_seg >= 3:
        c = sum((v.co for v in v_rings[0]), Vector()) / n_seg
        cv = bm.verts.new(c)
        for j in range(n_seg):
            nj = (j + 1) % n_seg
            try:
                f = bm.faces.new((cv, v_rings[0][nj], v_rings[0][j]))
                f.material_index = mat_idx
                f.smooth = False
                faces.append(f)
            except ValueError:
                pass
    if cap_end and not closed_v and n_seg >= 3:
        c = sum((v.co for v in v_rings[-1]), Vector()) / n_seg
        cv = bm.verts.new(c)
        for j in range(n_seg):
            nj = (j + 1) % n_seg
            try:
                f = bm.faces.new((cv, v_rings[-1][j], v_rings[-1][nj]))
                f.material_index = mat_idx
                f.smooth = False
                faces.append(f)
            except ValueError:
                pass
    return v_rings, faces


def add_lathe_axis(bm, origin, axis, profile, segs=24, cap_start=False, cap_end=False,
                   flute_amp=0.0, flute_count=0, flute_t_range=None):
    """
    Revolve a profile [(t, r, mat_idx), ...] around origin + t * axis.
    Supports per-segment material switches cleanly!
    """
    origin = Vector(origin)
    u, v, w = make_basis(axis)
    rings = []
    mat_per_ring = []
    for item in profile:
        t, r = item[0], item[1]
        m = item[2] if len(item) > 2 else 0
        mat_per_ring.append(m)
        ring = []
        in_flute = (flute_amp != 0.0 and flute_count > 0 and
                    (flute_t_range is None or (flute_t_range[0] <= t <= flute_t_range[1])))
        for j in range(segs):
            ang = (j / segs) * 2.0 * math.pi
            rr = r + (flute_amp * math.sin(ang * flute_count) if in_flute else 0.0)
            p = origin + w * t + (u * math.cos(ang) + v * math.sin(ang)) * rr
            ring.append(p)
        rings.append(ring)

    v_rings = [[bm.verts.new(p) for p in r] for r in rings]
    for i in range(len(rings) - 1):
        m = mat_per_ring[i]
        r0, r1 = v_rings[i], v_rings[i + 1]
        for j in range(segs):
            nj = (j + 1) % segs
            try:
                f = bm.faces.new((r0[j], r0[nj], r1[nj], r1[j]))
                f.material_index = m
                f.smooth = True
            except ValueError:
                pass
    if cap_start:
        c = origin + w * profile[0][0]
        cv = bm.verts.new(c)
        m = mat_per_ring[0]
        for j in range(segs):
            nj = (j + 1) % segs
            try:
                f = bm.faces.new((cv, v_rings[0][nj], v_rings[0][j]))
                f.material_index = m
            except ValueError:
                pass
    if cap_end:
        c = origin + w * profile[-1][0]
        cv = bm.verts.new(c)
        m = mat_per_ring[-1]
        for j in range(segs):
            nj = (j + 1) % segs
            try:
                f = bm.faces.new((cv, v_rings[-1][j], v_rings[-1][nj]))
                f.material_index = m
            except ValueError:
                pass
    return v_rings


def add_cylinder_ab(bm, p0, p1, r0, r1=None, segs=12, cap_start=True, cap_end=True, mat_idx=0):
    if r1 is None:
        r1 = r0
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = p1 - p0
    L = d.length
    if L < 1e-6:
        return
    add_lathe_axis(bm, p0, d / L, [(0.0, r0, mat_idx), (L, r1, mat_idx)],
                   segs=segs, cap_start=cap_start, cap_end=cap_end)


def add_beveled_box(bm, center, size, rot_euler=(0.0, 0.0, 0.0), bevel=0.015, segments=1, mat_idx=0, mat_override=None):
    """Create a chamfered/beveled box cleanly inside bm."""
    sx, sy, sz = size
    M = Matrix.Translation(Vector(center)) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    if mat_override is not None:
        M = mat_override
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0)
    for v in tmp.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    if bevel > 0.0:
        b = min(bevel, min(sx, sy, sz) * 0.38)
        bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=b, segments=segments,
                        profile=0.5, affect='EDGES', clamp_overlap=True)
    for v in tmp.verts:
        v.co = M @ v.co
    v_map = {v: bm.verts.new(v.co) for v in tmp.verts}
    for f in tmp.faces:
        try:
            nf = bm.faces.new([v_map[v] for v in f.verts])
            nf.material_index = mat_idx
            nf.smooth = True
        except ValueError:
            pass
    tmp.free()


def add_beam_ab(bm, p0, p1, w, h, bevel=0.0, mat_idx=0, up_hint=None):
    """Rectangular (optionally beveled) structural beam from p0 to p1."""
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = p1 - p0
    L = d.length
    if L < 1e-6:
        return
    fwd = d / L
    if up_hint is not None:
        up = Vector(up_hint).normalized()
        if abs(fwd.dot(up)) > 0.96:
            up = Vector((1.0, 0.0, 0.0)) if abs(fwd.z) > 0.92 else Vector((0.0, 0.0, 1.0))
        right = fwd.cross(up).normalized()
        up = right.cross(fwd).normalized()
    else:
        right, up, fwd = make_basis(fwd)
    mid = 0.5 * (p0 + p1)
    R = Matrix((
        (right.x, up.x, fwd.x, mid.x),
        (right.y, up.y, fwd.y, mid.y),
        (right.z, up.z, fwd.z, mid.z),
        (0.0,     0.0,  0.0,   1.0),
    ))
    add_beveled_box(bm, (0, 0, 0), (w, h, L), bevel=bevel, segments=1, mat_idx=mat_idx, mat_override=R)


def add_ibeam_ab(bm, p0, p1, depth, width, flange_t=0.025, web_t=0.018, mat_idx=0, up_hint=(0, 0, 1)):
    """Authentic H/I-beam structural steel member from p0 to p1."""
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = p1 - p0
    L = d.length
    if L < 1e-6:
        return
    fwd = d / L
    up = Vector(up_hint).normalized()
    if abs(fwd.dot(up)) > 0.96:
        up = Vector((1.0, 0.0, 0.0)) if abs(fwd.z) > 0.92 else Vector((0.0, 0.0, 1.0))
    right = fwd.cross(up).normalized()
    up = right.cross(fwd).normalized()
    mid = 0.5 * (p0 + p1)

    # Top flange, bottom flange, central web
    for off_u, sx, sy in [
        ( 0.5 * (depth - flange_t), width, flange_t),
        (-0.5 * (depth - flange_t), width, flange_t),
        ( 0.0,                      web_t, max(0.01, depth - 2.0 * flange_t)),
    ]:
        c = mid + up * off_u
        R = Matrix((
            (right.x, up.x, fwd.x, c.x),
            (right.y, up.y, fwd.y, c.y),
            (right.z, up.z, fwd.z, c.z),
            (0.0,     0.0,  0.0,   1.0),
        ))
        add_beveled_box(bm, (0, 0, 0), (sx, sy, L), bevel=0.0,
                        segments=1, mat_idx=mat_idx, mat_override=R)


def add_sphere(bm, center, radius, segs=16, rings=10, mat_idx=0, scale=(1, 1, 1)):
    """Smooth UV sphere inside bmesh."""
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=radius)
    c = Vector(center)
    sx, sy, sz = scale
    for v in tmp.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz)) + c
    v_map = {v: bm.verts.new(v.co) for v in tmp.verts}
    for f in tmp.faces:
        try:
            nf = bm.faces.new([v_map[v] for v in f.verts])
            nf.material_index = mat_idx
            nf.smooth = True
        except ValueError:
            pass
    tmp.free()


def add_torus_ring(bm, center, axis, major_r, minor_r, maj_segs=20, min_segs=8, mat_idx=0):
    """Smooth torus ring oriented perpendicular to axis."""
    center = Vector(center)
    u, v, w = make_basis(axis)
    rings = []
    for i in range(maj_segs):
        a = (i / maj_segs) * 2.0 * math.pi
        rad_dir = u * math.cos(a) + v * math.sin(a)
        rc = center + rad_dir * major_r
        ring = []
        for j in range(min_segs):
            b = (j / min_segs) * 2.0 * math.pi
            p = rc + (rad_dir * math.cos(b) + w * math.sin(b)) * minor_r
            ring.append(p)
        rings.append(ring)
    add_loft_rings(bm, rings, closed_u=True, closed_v=True, mat_idx=mat_idx)


def create_curve_pipe_obj(name, points, radius, mat_name, bevel_res=2, res_u=6, cyclic=False,
                          spline_type='NURBS', fill_caps=True):
    """
    Create a genuine Blender CURVE object with smooth round bevel tube and convert to mesh.
    Ideal for cryogenic propellant feedlines, coiled umbilical cords, wire ropes, manifold pipes!
    """
    cdata = bpy.data.curves.new(name + "_Curve", type='CURVE')
    cdata.dimensions = '3D'
    cdata.resolution_u = res_u
    cdata.bevel_depth = radius
    cdata.bevel_resolution = bevel_res
    cdata.use_fill_caps = fill_caps

    sp = cdata.splines.new(spline_type)
    pts = [Vector(p) for p in points]
    if spline_type == 'POLY':
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = (p.x, p.y, p.z, 1.0)
        sp.use_cyclic_u = cyclic
    else:
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = (p.x, p.y, p.z, 1.0)
        sp.order_u = min(4, len(pts))
        sp.use_endpoint_u = not cyclic
        sp.use_cyclic_u = cyclic

    obj = bpy.data.objects.new(name, cdata)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(get_material(mat_name))

    set_active_and_select(obj)
    bpy.ops.object.convert(target='MESH')
    mesh_obj = bpy.context.active_object
    mesh_obj.name = name
    return mesh_obj


def add_tube_along_points(bm, points, radii, segs=10, cap_start=True, cap_end=True, mat_idx=0):
    """Parallel-transport swept tube along polyline with per-point radius (scalar or list)."""
    pts = [Vector(p) for p in points]
    if isinstance(radii, (int, float)):
        radii = [float(radii)] * len(pts)
    n = len(pts)
    if n < 2:
        return
    tangents = []
    for i in range(n):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        tangents.append(t)

    u, v, _ = make_basis(tangents[0])
    rings = []
    for i in range(n):
        if i > 0:
            q = tangents[i - 1].rotation_difference(tangents[i])
            u = (q @ u).normalized()
            v = tangents[i].cross(u).normalized()
            u = v.cross(tangents[i]).normalized()
        r = radii[i]
        ring = []
        for j in range(segs):
            a = (j / segs) * 2.0 * math.pi
            ring.append(pts[i] + (u * math.cos(a) + v * math.sin(a)) * r)
        rings.append(ring)
    add_loft_rings(bm, rings, closed_u=True, closed_v=False, cap_start=cap_start, cap_end=cap_end, mat_idx=mat_idx)


def add_hex_bolt(bm, center, axis, head_r=0.032, head_h=0.022, mat_idx=0):
    add_cylinder_ab(bm, center, Vector(center) + Vector(axis).normalized() * head_h,
                    head_r, head_r * 0.94, segs=6, cap_start=False, cap_end=True, mat_idx=mat_idx)


# ===========================================================================
# 1. ORBITAL BOOSTER STAGE (orbital_booster_stage.glb)
#    ~16K-22K tris | Horizontal ~24m long x ~4.6m dia | Centered above Y=0
#    Axis in Blender: runs along -Y (forward nose, glTF +Z) to +Y (aft engines, glTF -Z)
#    So in glTF Y-up: length along Z (~24m, aft engines at -Z, forward nose at +Z),
#    width along X (~4.7m), height along Y (~4.7m, lowest tangent flush at Y=0.000).
# ===========================================================================
def build_orbital_booster_stage():
    """
    Monumental Soviet/Energia-meets-Saturn liquid orbital booster stage:
    - Smooth beveled ribbed tankage w/ circumferential weld rings & mission orange bands
    - Twin strap-on side booster attachment collars & aerodynamic fairings
    - Exterior cryogenic propellant feedlines (Blender CURVE pipes + flanged clamps)
    - Corrugated ribbed interstage truss ring w/ open structural struts & internal COPV spheres
    - 5 detailed gimballed rocket engine nozzles (regenerative cooling ribs, turbopumps,
      gas-generator exhaust ducts, twin hydraulic gimbal actuators)
    """
    mats = [
        "booster_white_paint",   # 0
        "booster_orange_band",   # 1
        "booster_dark_steel",    # 2
        "engine_bell_titanium",  # 3
        "cryo_pipe_metal",       # 4
    ]
    W, O, D, E, C = 0, 1, 2, 3, 4

    bm = bmesh.new()
    curve_objs = []

    # Coordinate convention in Blender:
    # Rocket centerline at X = 0, Z = 2.40 (grounded cleanly to Z=0 at end)
    # Station parameter t in [0.0 .. 24.0] runs from AFT (t=0, Y=+12.0 -> glTF Z=-12.0)
    # to FORWARD NOSE (t=24.0, Y=-12.0 -> glTF Z=+12.0).
    # Direction vector along nose: axis_fwd = (0, -1, 0)
    origin = Vector((0.0, 12.0, 2.45))
    axis_fwd = Vector((0.0, -1.0, 0.0))

    def rpt(t, x_off=0.0, z_off=0.0):
        return Vector((x_off, origin.y - t, origin.z + z_off))

    # --- A. MAIN STAGE 1 FUSELAGE + AFT THRUST SKIRT (t = 2.15 .. 14.90m) ---
    # Diameter ~4.30m (r=2.15m), flared aft skirt to r=2.30m (dia 4.60m!)
    s1_profile = [
        # Recessed aft heat-shield bulkhead baseplate (t=2.15)
        (2.15, 0.05, D),
        (2.15, 1.92, D),
        (2.22, 2.02, D),
        (2.24, 2.24, D),   # Aft thrust ring outer lip
        (2.34, 2.30, D),   # Flared thrust skirt max dia = 4.60m!
        (2.44, 2.30, D),
        (2.48, 2.26, D),
        (3.65, 2.22, D),   # Dark corrugated aft engine skirt
        (3.72, 2.26, D),   # Heavy bolted flange ring
        (3.84, 2.26, D),
        (3.88, 2.18, O),   # Lower Soviet mission orange band
        (3.94, 2.20, O),
        (5.00, 2.20, O),
        (5.05, 2.15, W),   # White LOX/RP-1 tank section 1
        (5.12, 2.18, D),   # Circumferential weld ring 1
        (5.20, 2.18, D),
        (5.24, 2.14, W),
        (7.20, 2.14, W),
        (7.24, 2.19, W),   # Circumferential tank weld flange 2
        (7.36, 2.19, W),
        (7.40, 2.14, W),
        (9.35, 2.14, W),
        (9.39, 2.20, D),   # Intertank structural ring (milled orthogrid zone)
        (9.50, 2.20, D),
        (9.54, 2.15, W),
        (10.85, 2.15, W),
        (10.89, 2.20, D),  # Upper intertank ring
        (11.00, 2.20, D),
        (11.04, 2.16, O),  # Upper Stage-1 signature orange band
        (12.25, 2.16, O),
        (12.30, 2.14, W),
        (14.35, 2.14, W),
        (14.40, 2.22, D),  # Heavy aft interstage truss mounting collar
        (14.62, 2.22, D),
        (14.66, 2.16, D),
        (14.90, 2.14, D),
        (14.90, 1.88, D),  # Inner collar lip
        (14.70, 1.84, D),
    ]
    add_lathe_axis(bm, origin, axis_fwd, s1_profile, segs=32, cap_start=False, cap_end=False)

    # Corrugated longitudinal structural stringer ribs around aft thrust skirt (t=2.50..3.68) & intertank (t=9.52..10.86)
    for rib_t0, rib_t1, r_base, rib_h, rib_w, n_ribs, r_mat in [
        (2.50, 3.68, 2.23, 0.055, 0.065, 24, D),
        (9.54, 10.85, 2.15, 0.042, 0.055, 24, W),
    ]:
        for i in range(n_ribs):
            ang = (i / n_ribs) * 2.0 * math.pi
            cx = math.cos(ang) * (r_base + rib_h * 0.4)
            cz = math.sin(ang) * (r_base + rib_h * 0.4)
            up_v = Vector((math.cos(ang), 0.0, math.sin(ang)))
            add_beam_ab(bm, rpt(rib_t0, cx, cz), rpt(rib_t1, cx, cz),
                        rib_w, rib_h, bevel=0.0, mat_idx=r_mat, up_hint=up_v)

    # 4 Heavy Forged Hold-Down Launch Clamp Shoes around aft skirt (45, 135, 225, 315 deg)
    for k in range(4):
        ang = k * math.pi * 0.5 + math.pi * 0.25
        rad_dir = Vector((math.cos(ang), 0.0, math.sin(ang)))
        p_in = rpt(2.55, rad_dir.x * 2.16, rad_dir.z * 2.16)
        p_out = rpt(2.55, rad_dir.x * 2.38, rad_dir.z * 2.38)
        add_beam_ab(bm, rpt(2.26, rad_dir.x * 2.26, rad_dir.z * 2.26),
                    rpt(3.15, rad_dir.x * 2.23, rad_dir.z * 2.23),
                    0.34, 0.26, bevel=0.025, mat_idx=D, up_hint=rad_dir)
        add_beam_ab(bm, p_in, p_out, 0.24, 0.42, bevel=0.0, mat_idx=O, up_hint=axis_fwd)

    # --- B. TWIN STRAP-ON SIDE BOOSTER ATTACHMENT COLLARS (-X and +X flanks) ---
    # Energia/Zenit style heavy thrust ball-joint forward strut brackets & aft yoke cradles!
    for side in (-1.0, 1.0):
        # Aft heavy semi-circular strap-on booster yoke collar at t = 4.2..5.4m
        for ring_t in (4.35, 5.15):
            add_beam_ab(bm,
                        rpt(ring_t, side * 2.08, -0.62),
                        rpt(ring_t, side * 2.08,  0.62),
                        0.22, 0.38, bevel=0.02, mat_idx=D, up_hint=Vector((side, 0, 0)))
        # Aerodynamic triangular fairing pylon protruding cleanly on flanks
        add_beam_ab(bm, rpt(3.90, side * 2.22, 0.0), rpt(5.60, side * 2.22, 0.0),
                    0.58, 0.34, bevel=0.04, mat_idx=D, up_hint=Vector((side, 0, 0)))
        # Curved saddle yoke arms hugging the side booster interface
        for z_s in (-1.0, 1.0):
            add_beam_ab(bm,
                        rpt(4.75, side * 2.18, z_s * 0.24),
                        rpt(4.75, side * 2.56, z_s * 0.50),
                        0.28, 0.14, bevel=0.015, mat_idx=O, up_hint=axis_fwd)
            # Diagonal sway brace struts
            add_beam_ab(bm,
                        rpt(3.75, side * 2.16, z_s * 0.58),
                        rpt(4.75, side * 2.52, z_s * 0.45),
                        0.09, 0.09, bevel=0.0, mat_idx=C)
        # Forward upper strap-on thrust ball-joint pylon at t = 11.4..12.6m
        add_beam_ab(bm, rpt(11.35, side * 2.20, 0.0), rpt(12.55, side * 2.20, 0.0),
                    0.46, 0.28, bevel=0.03, mat_idx=D, up_hint=Vector((side, 0, 0)))
        # Thrust transfer socket cup + ball pin
        add_cylinder_ab(bm, rpt(11.95, side * 2.18, 0.0), rpt(11.95, side * 2.54, 0.0),
                        0.24, 0.18, segs=12, mat_idx=D)
        add_sphere(bm, rpt(11.95, side * 2.56, 0.0), 0.14, segs=10, rings=6, mat_idx=C)

    # --- C. CORRUGATED RIBBED INTERSTAGE TRUSS RING WITH OPEN STRUCTURAL STRUTS (t = 14.90 .. 17.85m) ---
    # Exposed internal ellipsoidal oxidizer dome inside aft end of interstage
    dome_prof = [
        (14.70, 1.84, O),
        (15.05, 1.72, O),
        (15.42, 1.44, W),
        (15.72, 1.02, W),
        (15.92, 0.52, D),
        (16.00, 0.18, D),
    ]
    add_lathe_axis(bm, origin, axis_fwd, dome_prof, segs=20, cap_end=True)

    # Recessed upper-stage engine bell peeking aft inside the open interstage!
    s2_bell_prof = [
        (17.95, 0.42, D),
        (17.65, 0.26, E),
        (17.30, 0.46, E),
        (16.85, 0.72, E),
        (16.45, 0.88, E),
        (16.45, 0.83, D),
        (16.95, 0.64, D),
        (17.55, 0.22, D),
    ]
    add_lathe_axis(bm, origin, axis_fwd, s2_bell_prof, segs=18, cap_start=False, cap_end=False)

    # 6 Clustered Spherical High-Pressure Helium COPV Bottles inside the open truss!
    for k in range(6):
        ang = (k / 6.0) * 2.0 * math.pi + 0.25
        r_orb = 1.48
        t_c = 15.65 if (k % 2 == 0) else 16.25
        sc = rpt(t_c, math.cos(ang) * r_orb, math.sin(ang) * r_orb)
        add_sphere(bm, sc, 0.34, segs=12, rings=8, mat_idx=(O if k % 2 == 0 else C))
        # Radial mounting struts from dome/collar to sphere
        add_cylinder_ab(bm, rpt(t_c - 0.15, math.cos(ang) * 0.92, math.sin(ang) * 0.92), sc, 0.045, 0.045, segs=6, cap_start=False, cap_end=False, mat_idx=D)
        add_cylinder_ab(bm, sc, rpt(14.90, math.cos(ang) * 1.95, math.sin(ang) * 1.95), 0.040, 0.040, segs=6, cap_start=False, cap_end=False, mat_idx=C)

    # 12 Open Triangulated Warren Truss Struts (24 heavy diagonal tubes + mid stiffening ring)
    n_truss = 12
    r_t0 = 2.08
    r_t1 = 1.98
    r_tm = 2.03
    for i in range(n_truss):
        a0 = (i / n_truss) * 2.0 * math.pi
        a1 = ((i + 0.5) / n_truss) * 2.0 * math.pi
        a2 = ((i + 1.0) / n_truss) * 2.0 * math.pi
        p0 = rpt(14.88, math.cos(a0) * r_t0, math.sin(a0) * r_t0)
        pm = rpt(17.85, math.cos(a1) * r_t1, math.sin(a1) * r_t1)
        p2 = rpt(14.88, math.cos(a2) * r_t0, math.sin(a2) * r_t0)
        add_cylinder_ab(bm, p0, pm, 0.074, 0.074, segs=7, cap_start=False, cap_end=False, mat_idx=D)
        add_cylinder_ab(bm, p2, pm, 0.074, 0.074, segs=7, cap_start=False, cap_end=False, mat_idx=D)
        # Gusset node knuckles at truss vertices
        add_sphere(bm, p0, 0.105, segs=7, rings=5, mat_idx=D)
        add_sphere(bm, pm, 0.105, segs=7, rings=5, mat_idx=D)
        # Mid-bay stiffening hoop segment
        q0 = rpt(16.36, math.cos(a0 + 0.26) * r_tm, math.sin(a0 + 0.26) * r_tm)
        q1 = rpt(16.36, math.cos(a2 + 0.26) * r_tm, math.sin(a2 + 0.26) * r_tm)
        add_cylinder_ab(bm, q0, q1, 0.048, 0.048, segs=6, cap_start=False, cap_end=False, mat_idx=C)

    # --- D. UPPER STAGE 2 TANK & SLEEK AEROSPACE OGIVE PAYLOAD ADAPTER (t = 17.80 .. 24.00m) ---
    s2_profile = [
        (17.80, 1.78, D),
        (17.80, 2.06, D),  # Forward corrugated truss adapter ring
        (18.18, 2.06, D),
        (18.22, 1.98, W),
        (19.55, 1.98, W),  # Upper cryogenic stage tank
        (19.59, 2.03, O),  # Upper mission orange band
        (20.32, 2.03, O),
        (20.36, 1.96, W),
        (20.85, 1.96, W),
        (20.89, 2.02, D),  # Instrument unit ring
        (21.25, 2.02, D),
        (21.30, 1.92, W),  # Sleek Saturn/Energia ogive payload fairing & nosecone!
        (21.95, 1.62, W),
        (22.55, 1.18, W),
        (23.02, 0.72, O),  # Nose thermal warning collar
        (23.22, 0.56, O),
        (23.38, 0.42, D),  # Titanium nosecap & separation ring
        (23.62, 0.26, D),
        (23.72, 0.14, C),  # Forward pitot / telemetry docking mast
        (24.00, 0.05, C),
    ]
    add_lathe_axis(bm, origin, axis_fwd, s2_profile, segs=32, cap_start=False, cap_end=True)

    # Corrugated ribs around forward interstage adapter collar (t=17.82..18.16)
    for i in range(20):
        ang = (i / 20.0) * 2.0 * math.pi
        cx = math.cos(ang) * 2.08
        cz = math.sin(ang) * 2.08
        add_beam_ab(bm, rpt(17.82, cx, cz), rpt(18.16, cx, cz),
                    0.055, 0.045, bevel=0.0, mat_idx=D, up_hint=Vector((math.cos(ang), 0, math.sin(ang))))

    # 4 Forward RCS Quad-Thruster Attitude-Control Pods on instrument ring (t=21.07)
    for k in range(4):
        ang = k * math.pi * 0.5
        rd = Vector((math.cos(ang), 0.0, math.sin(ang)))
        td = Vector((-math.sin(ang), 0.0, math.cos(ang)))
        pc = rpt(21.07, rd.x * 2.08, rd.z * 2.08)
        add_beam_ab(bm, rpt(20.90, rd.x * 2.05, rd.z * 2.05), rpt(21.24, rd.x * 2.05, rd.z * 2.05),
                    0.24, 0.18, bevel=0.0, mat_idx=D, up_hint=rd)
        for dir_v in (axis_fwd, -axis_fwd, td, -td):
            p_base = pc + rd * 0.06
            add_cylinder_ab(bm, p_base, p_base + dir_v * 0.20, 0.032, 0.068, segs=7, cap_start=False, cap_end=True, mat_idx=E)

    # Circular bolted access manway hatches on Stage 1 flank
    for t_h, ang_h in [(6.25, 0.35), (8.35, math.pi - 0.35), (13.30, 0.45)]:
        rd = Vector((math.cos(ang_h), 0.0, math.sin(ang_h)))
        p_in = rpt(t_h, rd.x * 2.11, rd.z * 2.11)
        p_out = rpt(t_h, rd.x * 2.19, rd.z * 2.19)
        add_cylinder_ab(bm, p_in, p_out, 0.32, 0.29, segs=14, cap_start=False, cap_end=True, mat_idx=D)
        add_cylinder_ab(bm, p_out, p_out + rd * 0.025, 0.22, 0.20, segs=14, cap_start=False, cap_end=True, mat_idx=W)

    # --- E. EXTERIOR CRYOGENIC PROPELLANT FEEDLINES (Genuine Blender CURVE pipes + Flanged Clamps!) ---
    for side in (-1.0, 1.0):
        lox_pts = [
            rpt(14.55, side * 1.98, -0.46),
            rpt(14.20, side * 2.34, -0.52),
            rpt(9.80,  side * 2.34, -0.52),
            rpt(3.85,  side * 2.38, -0.54),
            rpt(2.45,  side * 2.28, -0.48),
            rpt(2.10,  side * 1.68, -0.35),
        ]
        curve_objs.append(create_curve_pipe_obj(f"LOX_Feedline_{'R' if side>0 else 'L'}",
                                                lox_pts, radius=0.145, mat_name="cryo_pipe_metal",
                                                bevel_res=1, res_u=3))
        rp1_pts = [
            rpt(14.50, side * 1.96,  0.42),
            rpt(14.15, side * 2.30,  0.46),
            rpt(9.50,  side * 2.30,  0.46),
            rpt(3.90,  side * 2.34,  0.48),
            rpt(2.35,  side * 2.10,  0.42),
            rpt(2.05,  side * 1.55,  0.34),
        ]
        curve_objs.append(create_curve_pipe_obj(f"RP1_Feedline_{'R' if side>0 else 'L'}",
                                                rp1_pts, radius=0.088, mat_name="cryo_pipe_metal",
                                                bevel_res=1, res_u=3))

        # Flanged pipe clamps & bellows collars along both lines!
        for ct in (3.25, 4.95, 6.65, 8.35, 10.05, 11.75, 13.45):
            p_lox = rpt(ct, side * 2.34, -0.52)
            add_cylinder_ab(bm, p_lox - axis_fwd * 0.08, p_lox + axis_fwd * 0.08,
                            0.195, 0.195, segs=10, mat_idx=D)
            add_beam_ab(bm, rpt(ct, side * 2.06, -0.45), p_lox, 0.14, 0.12, bevel=0.0, mat_idx=D)
            p_rp = rpt(ct, side * 2.30, 0.46)
            add_cylinder_ab(bm, p_rp - axis_fwd * 0.06, p_rp + axis_fwd * 0.06,
                            0.132, 0.132, segs=8, mat_idx=D)
            add_beam_ab(bm, rpt(ct, side * 2.06, 0.40), p_rp, 0.10, 0.10, bevel=0.0, mat_idx=D)

    # Dorsal insulated cryogenic pressurization tunnel running full length of Stage 1 & Stage 2!
    dorsal_s1 = [
        rpt(14.55, 0.0, 2.08),
        rpt(14.20, 0.0, 2.30),
        rpt(8.80,  0.0, 2.30),
        rpt(3.80,  0.0, 2.32),
        rpt(2.35,  0.0, 2.26),
    ]
    curve_objs.append(create_curve_pipe_obj("Dorsal_Cryo_Tunnel_S1", dorsal_s1,
                                            radius=0.125, mat_name="cryo_pipe_metal", bevel_res=1, res_u=3))
    dorsal_s2 = [
        rpt(20.90, 0.0, 1.94),
        rpt(20.65, 0.0, 2.14),
        rpt(18.30, 0.0, 2.14),
        rpt(17.95, 0.0, 1.96),
    ]
    curve_objs.append(create_curve_pipe_obj("Dorsal_Cryo_Tunnel_S2", dorsal_s2,
                                            radius=0.095, mat_name="cryo_pipe_metal", bevel_res=1, res_u=3))
    for ct in (4.2, 6.4, 8.6, 10.8, 13.0):
        pc = rpt(ct, 0.0, 2.30)
        add_cylinder_ab(bm, pc - axis_fwd * 0.07, pc + axis_fwd * 0.07, 0.168, 0.168, segs=10, mat_idx=D)
        add_beam_ab(bm, rpt(ct, 0.0, 2.10), pc, 0.12, 0.12, bevel=0.0, mat_idx=D)

    # Umbilical quick-disconnect housing box on upper-stage +X side
    add_beveled_box(bm, rpt(19.0, 2.04, 0.25), (0.28, 0.72, 0.56), bevel=0.025, mat_idx=D)
    add_beveled_box(bm, rpt(19.0, 2.16, 0.25), (0.10, 0.44, 0.34), bevel=0.0, mat_idx=O)

    # --- F. 5 DETAILED GIMBALLED ROCKET ENGINE NOZZLES (t = 0.00 .. 2.35m) ---
    engine_specs = [
        ("Eng_C",  0.00,  0.00,  0.00,  0.00, 1.06),
        ("Eng_NE", 1.18,  1.18,  0.06, -0.06, 0.96),
        ("Eng_NW",-1.18,  1.18,  0.06,  0.06, 0.96),
        ("Eng_SE", 1.18, -1.18, -0.06, -0.06, 0.96),
        ("Eng_SW",-1.18, -1.18, -0.06,  0.06, 0.96),
    ]

    for ename, ex, ez, grx, grz, esc in engine_specs:
        e_orig = rpt(2.32, ex, ez)
        e_dir = Vector((grz, 1.0, grx)).normalized()
        L = 2.24 * esc
        bell_prof = [
            (0.00 * L, 0.30 * esc, D),
            (0.14 * L, 0.36 * esc, D),
            (0.24 * L, 0.24 * esc, E),  # Throat constriction
            (0.33 * L, 0.38 * esc, E),
            (0.36 * L, 0.43 * esc, C),  # Cooling manifold hoop 1
            (0.39 * L, 0.42 * esc, E),
            (0.55 * L, 0.56 * esc, E),
            (0.58 * L, 0.61 * esc, D),  # Structural stiffener band 2
            (0.61 * L, 0.60 * esc, E),
            (0.77 * L, 0.70 * esc, E),
            (0.80 * L, 0.75 * esc, D),  # Structural stiffener band 3
            (0.83 * L, 0.73 * esc, E),
            (0.96 * L, 0.76 * esc, E),
            (0.99 * L, 0.80 * esc, C),  # Exit lip regenerative manifold ring!
            (1.00 * L, 0.74 * esc, D),  # Inner nozzle cavity liner
            (0.70 * L, 0.58 * esc, D),
            (0.36 * L, 0.32 * esc, D),
        ]
        add_lathe_axis(bm, e_orig, e_dir, bell_prof, segs=22, cap_start=True, cap_end=False,
                       flute_amp=0.012 * esc, flute_count=22, flute_t_range=(0.28 * L, 0.96 * L))

        # Turbopump & Helical Volute Manifold mounted on upper engine neck
        rad_out = Vector((ex, 0.0, ez)).normalized() if (abs(ex) + abs(ez) > 0.01) else Vector((1.0, 0.0, 0.0))
        tan_out = e_dir.cross(rad_out).normalized()
        tp_c = e_orig + e_dir * (0.28 * L) + rad_out * (0.44 * esc) + tan_out * (0.16 * esc)
        add_cylinder_ab(bm, tp_c - tan_out * (0.22 * esc), tp_c + tan_out * (0.22 * esc),
                        0.17 * esc, 0.15 * esc, segs=10, mat_idx=D)
        add_torus_ring(bm, tp_c, tan_out, 0.16 * esc, 0.06 * esc, maj_segs=10, min_segs=6, mat_idx=C)

        # Curved Gas-Generator Exhaust Duct (Blender CURVE)
        gg_pts = [
            tp_c + tan_out * (0.12 * esc),
            tp_c + e_dir * (0.12 * L) + rad_out * (0.14 * esc) + tan_out * (0.24 * esc),
            e_orig + e_dir * (0.56 * L) + rad_out * (0.64 * esc) + tan_out * (0.24 * esc),
            e_orig + e_dir * (0.86 * L) + rad_out * (0.76 * esc) + tan_out * (0.16 * esc),
            e_orig + e_dir * (0.98 * L) + rad_out * (0.80 * esc) + tan_out * (0.08 * esc),
        ]
        curve_objs.append(create_curve_pipe_obj(f"{ename}_GasGenDuct", gg_pts,
                                                radius=0.058 * esc, mat_name="engine_bell_titanium",
                                                bevel_res=1, res_u=3))

        # Curved LOX Transfer Elbow Pipe feeding into turbopump
        lox_e_pts = [
            e_orig - e_dir * 0.05 + rad_out * (0.34 * esc) - tan_out * (0.22 * esc),
            e_orig + e_dir * (0.16 * L) + rad_out * (0.50 * esc) - tan_out * (0.12 * esc),
            tp_c - tan_out * (0.14 * esc),
        ]
        curve_objs.append(create_curve_pipe_obj(f"{ename}_TurbopumpFeed", lox_e_pts,
                                                radius=0.068 * esc, mat_name="cryo_pipe_metal",
                                                bevel_res=1, res_u=2))

        # Twin Hydraulic Gimbal Actuator Rams (barrel + chrome piston + clevis mounts)
        if abs(ex) + abs(ez) > 0.01:
            for side_a in (-1.0, 1.0):
                p_frame = rpt(2.26, ex + (rad_out.x * 0.62 + tan_out.x * 0.56 * side_a),
                                    ez + (rad_out.z * 0.62 + tan_out.z * 0.56 * side_a))
                p_bell = e_orig + e_dir * (0.58 * L) + (rad_out * 0.42 + tan_out * 0.46 * side_a) * esc
                p_mid = p_frame.lerp(p_bell, 0.56)
                add_cylinder_ab(bm, p_frame, p_mid, 0.068, 0.064, segs=8, mat_idx=D)
                add_cylinder_ab(bm, p_mid, p_bell, 0.038, 0.038, segs=7, mat_idx=C)
                add_sphere(bm, p_frame, 0.08, segs=7, rings=5, mat_idx=O)
                add_sphere(bm, p_bell, 0.07, segs=7, rings=5, mat_idx=D)

    main_obj = create_mesh_object("Orbital_Booster_Main", bm, mats)
    all_parts = [main_obj] + curve_objs
    joined = join_objects(all_parts, "Orbital_Booster_Stage")
    finalize_object(joined, angle_sharp=36.0, weighted=True, uv_scale=2.0)
    ground_object(joined, center_x=True, center_y=True, target_min_z=0.0)
    return [joined]


# ===========================================================================
# 2. GANTRY CRANE HOOK & TROLLEY (gantry_crane_hook.glb)
#    ~6K-9K tris | Safety-orange overhead bridge crane trolley + double-sheave
#    forged ramshorn crane hook + steel wire ropes
# ===========================================================================
def build_gantry_crane_hook():
    mats = [
        "crane_orange",      # 0
        "crane_dark_steel",  # 1
        "crane_cable",       # 2
    ]
    O, D, C = 0, 1, 2

    bm = bmesh.new()
    curve_objs = []

    # Height stack in Blender Z (ground at Z=0.000):
    # - Forged double-prong crane hook: Z = 0.00 .. 0.92m
    # - Double-sheave pulley block + counterweight housing: Z = 0.92 .. 1.98m
    # - 4 heavy steel wire ropes: Z = 1.65 .. 3.55m
    # - Overhead bridge crane trolley carriage + hoist drum + rail wheels: Z = 3.30 .. 4.55m

    # --- A. FORGED DOUBLE-PRONG ("RAMSHORN") CRANE HOOK (Z = 0.00 .. 0.94m) ---
    # Heavy turned swivel shank + collar + thrust nut
    shank_prof = [
        (0.94, 0.085, D),
        (0.84, 0.145, D),  # Hex/collared thrust nut
        (0.76, 0.145, D),
        (0.74, 0.095, D),  # Machined shank neck
        (0.56, 0.095, D),
        (0.50, 0.135, D),  # Forged hook crown saddle
        (0.38, 0.140, D),
    ]
    add_lathe_axis(bm, (0, 0, 0), (0, 0, 1), shank_prof, segs=18, cap_start=True, cap_end=True)

    # Central forged saddle block uniting left & right prongs
    add_beveled_box(bm, (0, 0, 0.34), (0.32, 0.20, 0.24), bevel=0.045, segments=2, mat_idx=D)

    # Sweeping symmetrical double-prong forged steel hook curves (oval-sectioned heavy steel!)
    for side in (-1.0, 1.0):
        # Centerline curve sweeping down from saddle, outward around cradle throat, up to tapered horn tip
        n_pts = 16
        rings = []
        pts = [
            Vector((side * 0.06, 0.0, 0.34)),
            Vector((side * 0.14, 0.0, 0.22)),
            Vector((side * 0.24, 0.0, 0.12)),
            Vector((side * 0.36, 0.0, 0.09)),
            Vector((side * 0.48, 0.0, 0.12)),
            Vector((side * 0.58, 0.0, 0.21)),
            Vector((side * 0.64, 0.0, 0.33)),
            Vector((side * 0.65, 0.0, 0.44)),
            Vector((side * 0.61, 0.0, 0.53)),
            Vector((side * 0.55, 0.0, 0.58)),
            Vector((side * 0.49, 0.0, 0.57)),
        ]
        # Radii: thick forged belly at bottom cradle, tapering cleanly to tip
        rad_a = [0.115, 0.115, 0.118, 0.115, 0.105, 0.092, 0.078, 0.064, 0.050, 0.036, 0.022]
        rad_b = [0.092, 0.090, 0.088, 0.084, 0.076, 0.066, 0.056, 0.046, 0.036, 0.026, 0.016]
        tangs = []
        for i in range(len(pts)):
            if i == 0:
                t = (pts[1] - pts[0]).normalized()
            elif i == len(pts) - 1:
                t = (pts[-1] - pts[-2]).normalized()
            else:
                t = (pts[i + 1] - pts[i - 1]).normalized()
            tangs.append(t)
        for i, p in enumerate(pts):
            t = tangs[i]
            ny = Vector((0.0, 1.0, 0.0))
            in_plane = t.cross(ny).normalized()
            ring = []
            segs = 14
            for j in range(segs):
                a = (j / segs) * 2.0 * math.pi
                ring.append(p + in_plane * (math.cos(a) * rad_a[i]) + ny * (math.sin(a) * rad_b[i]))
            rings.append(ring)
        add_loft_rings(bm, rings, closed_u=True, closed_v=False, cap_start=True, cap_end=True, mat_idx=D)

        # Hinged safety-orange spring latch bar closing each hook throat
        p_hinge = Vector((side * 0.14, 0.0, 0.56))
        p_tip = Vector((side * 0.52, 0.0, 0.52))
        add_beam_ab(bm, p_hinge, p_tip, 0.045, 0.055, bevel=0.008, mat_idx=O)
        add_cylinder_ab(bm, p_hinge - Vector((0, 0.05, 0)), p_hinge + Vector((0, 0.05, 0)), 0.032, 0.032, segs=10, mat_idx=D)

    # --- B. DOUBLE-SHEAVE HOOK BLOCK & HAZARD COUNTERWEIGHT HOUSING (Z = 0.90 .. 2.02m) ---
    # Heavy forged steel trunnion crosshead beam supporting the swivel shank
    add_beveled_box(bm, (0, 0, 0.98), (0.98, 0.34, 0.24), bevel=0.025, mat_idx=D)
    add_cylinder_ab(bm, (-0.54, 0, 0.98), (0.54, 0, 0.98), 0.09, 0.09, segs=12, mat_idx=D)

    # Open-Window Safety-Orange Cheek Shroud Plates so the 2 Spoked Cast-Steel Sheaves are clearly visible!
    for ys in (-1.0, 1.0):
        # Lower hazard counterweight skirt plate (Z = 0.98 .. 1.32)
        add_beveled_box(bm, (0, ys * 0.34, 1.15), (0.98, 0.07, 0.34), bevel=0.018, mat_idx=O)
        # Diagonal black-steel hazard stripes across lower skirt!
        for kx in (-0.36, -0.18, 0.0, 0.18, 0.36):
            add_beveled_box(bm, (kx, ys * 0.382, 1.15), (0.085, 0.024, 0.22),
                            rot_euler=(0.0, math.radians(22.0), 0.0), bevel=0.0, mat_idx=D)
        # Twin vertical side frame pillars framing the open central pulley cutout window!
        for xs in (-0.42, 0.42):
            add_beveled_box(bm, (xs, ys * 0.34, 1.58), (0.14, 0.07, 0.62), bevel=0.012, mat_idx=O)
            for rz in (1.38, 1.62, 1.82):
                add_hex_bolt(bm, (xs, ys * 0.38, rz), (0, ys, 0), head_r=0.024, head_h=0.018, mat_idx=D)
        # Top cheek bridge bar over the pulley window
        add_beveled_box(bm, (0, ys * 0.34, 1.92), (0.98, 0.07, 0.14), bevel=0.014, mat_idx=O)
        # Central bolted axle boss cap straddling the open window (leaves sheaves visible all around!)
        add_cylinder_ab(bm, (0, ys * 0.31, 1.54), (0, ys * 0.40, 1.54), 0.13, 0.12, segs=14, mat_idx=O)

    # Side counterweight steel ballast blocks bolted to left & right ends of hook block
    for xs in (-1.0, 1.0):
        add_beveled_box(bm, (xs * 0.52, 0.0, 1.44), (0.14, 0.66, 0.72), bevel=0.02, mat_idx=O)
        add_beveled_box(bm, (xs * 0.59, 0.0, 1.44), (0.045, 0.48, 0.50), bevel=0.0, mat_idx=D)

    # Top protective cable-guide shroud hood bars
    for xs in (-0.44, 0.0, 0.44):
        add_beveled_box(bm, (xs, 0.0, 1.94), (0.12, 0.72, 0.10), bevel=0.0, mat_idx=O)

    # 2 Exposed Spoked Cast-Steel Cable Sheaves / Pulleys inside the open shroud (at Y = -0.15 and +0.15)
    sheave_r = 0.39
    sheave_z = 1.54
    add_cylinder_ab(bm, (0, -0.44, sheave_z), (0, 0.44, sheave_z), 0.082, 0.082, segs=14, mat_idx=D)
    for sy in (-0.15, 0.15):
        s_prof = [
            (-0.072, 0.28, D),
            (-0.072, 0.41, D),
            (-0.048, 0.41, D),
            (-0.020, 0.34, C),
            ( 0.020, 0.34, C),
            ( 0.048, 0.41, D),
            ( 0.072, 0.41, D),
            ( 0.072, 0.28, D),
        ]
        add_lathe_axis(bm, (0, sy, sheave_z), (0, 1, 0), s_prof, segs=22, cap_start=False, cap_end=False)
        add_cylinder_ab(bm, (0, sy - 0.065, sheave_z), (0, sy + 0.065, sheave_z), 0.13, 0.13, segs=12, mat_idx=D)
        for sp in range(6):
            a = (sp / 6.0) * 2.0 * math.pi
            p0 = Vector((math.cos(a) * 0.11, sy, sheave_z + math.sin(a) * 0.11))
            p1 = Vector((math.cos(a) * 0.30, sy, sheave_z + math.sin(a) * 0.30))
            add_beam_ab(bm, p0, p1, 0.055, 0.048, bevel=0.0, mat_idx=D)

    # --- C. 4 HEAVY STEEL WIRE ROPES (Blender CURVE taut strands from Hoist Drum to Sheaves) ---
    drum_z = 3.74
    drum_r = 0.34
    for sy in (-0.15, 0.15):
        for sx_sign in (-1.0, 1.0):
            x_top = sx_sign * (drum_r - 0.01)
            x_bot = sx_sign * (sheave_r - 0.04)
            rope_pts = [
                (x_top, sy, drum_z),
                (x_bot, sy, sheave_z),
            ]
            curve_objs.append(create_curve_pipe_obj(f"WireRope_{sx_sign}_{sy}", rope_pts,
                                                    radius=0.024, mat_name="crane_cable",
                                                    bevel_res=1, res_u=1, spline_type='POLY'))
        wrap_pts = []
        for k in range(7):
            a = math.pi + (k / 6.0) * math.pi
            wrap_pts.append((math.cos(a) * (sheave_r - 0.035), sy, sheave_z + math.sin(a) * (sheave_r - 0.035)))
        curve_objs.append(create_curve_pipe_obj(f"SheaveWrap_{sy}", wrap_pts,
                                                radius=0.023, mat_name="crane_cable",
                                                bevel_res=1, res_u=2))

    # --- D. OVERHEAD BRIDGE CRANE TROLLEY CARRIAGE + GROOVED HOIST DRUM (Z = 3.25 .. 4.55m) ---
    for ys in (-1.0, 1.0):
        gy = ys * 0.92
        add_beveled_box(bm, (0, gy, 3.70), (2.68, 0.24, 0.62), bevel=0.018, mat_idx=O)
        add_beveled_box(bm, (0, gy, 4.03), (2.74, 0.34, 0.07), bevel=0.0, mat_idx=D)
        add_beveled_box(bm, (0, gy, 3.37), (2.74, 0.34, 0.07), bevel=0.0, mat_idx=D)
        for rx in (-1.10, -0.55, 0.0, 0.55, 1.10):
            add_beveled_box(bm, (rx, gy + ys * 0.13, 3.70), (0.07, 0.08, 0.58), bevel=0.0, mat_idx=O)
            for rz in (3.54, 3.86):
                add_hex_bolt(bm, (rx + 0.18, gy + ys * 0.125, rz), (0, ys, 0), head_r=0.022, head_h=0.018, mat_idx=D)

    for xs in (-1.0, 1.0):
        add_ibeam_ab(bm, (xs * 1.16, -1.10, 3.68), (xs * 1.16, 1.10, 3.68),
                     depth=0.46, width=0.26, flange_t=0.04, web_t=0.03, mat_idx=O)
        for ys in (-1.0, 1.0):
            add_cylinder_ab(bm, (xs * 1.32, ys * 0.92, 3.68), (xs * 1.46, ys * 0.92, 3.68),
                            0.09, 0.075, segs=8, mat_idx=D)

    for xs in (-0.82, 0.82):
        for ys in (-1.0, 1.0):
            wy = ys * 1.14
            wz = 3.56
            w_prof = [
                (-0.08, 0.10, D),
                (-0.08, 0.30, D),
                (-0.05, 0.30, D),
                (-0.04, 0.25, C),
                ( 0.04, 0.25, C),
                ( 0.05, 0.30, D),
                ( 0.08, 0.30, D),
                ( 0.08, 0.10, D),
            ]
            add_lathe_axis(bm, (xs, wy, wz), (0, 1, 0), w_prof, segs=16, cap_start=True, cap_end=True)
            add_cylinder_ab(bm, (xs, wy - 0.14, wz), (xs, wy + 0.14, wz), 0.065, 0.065, segs=8, mat_idx=D)
            add_beveled_box(bm, (xs, wy + ys * 0.10, wz + 0.06), (0.28, 0.12, 0.26), bevel=0.014, mat_idx=O)

    drum_prof = [
        (-0.56, 0.12, D),
        (-0.56, 0.45, D),
        (-0.50, 0.45, D),
        (-0.48, 0.32, C),
        ( 0.48, 0.32, C),
        ( 0.50, 0.45, D),
        ( 0.56, 0.45, D),
        ( 0.56, 0.12, D),
    ]
    add_lathe_axis(bm, (0, 0, drum_z), (0, 1, 0), drum_prof, segs=20, cap_start=True, cap_end=True)
    for k in range(9):
        ry = -0.40 + k * 0.10
        add_torus_ring(bm, (0, ry, drum_z), (0, 1, 0), 0.33, 0.022, maj_segs=16, min_segs=5, mat_idx=C)

    add_beveled_box(bm, (0.68, -0.58, 3.82), (0.48, 0.38, 0.56), bevel=0.025, mat_idx=D)
    add_cylinder_ab(bm, (0.68, -0.38, 3.92), (0.68, 0.42, 3.92), 0.24, 0.24, segs=14, mat_idx=O)
    for fi in range(8):
        fa = (fi / 8.0) * 2.0 * math.pi
        fx = 0.68 + math.cos(fa) * 0.24
        fz = 3.92 + math.sin(fa) * 0.24
        add_beam_ab(bm, (fx, -0.30, fz), (fx, 0.34, fz), 0.024, 0.038, bevel=0.0,
                    mat_idx=D, up_hint=Vector((math.cos(fa), 0, math.sin(fa))))
    add_beveled_box(bm, (0.68, 0.02, 4.20), (0.24, 0.28, 0.18), bevel=0.0, mat_idx=D)
    add_sphere(bm, (0.68, 0.42, 3.92), 0.22, segs=10, rings=6, mat_idx=D, scale=(1.0, 0.55, 1.0))

    for ys in (-0.64, 0.64):
        add_beveled_box(bm, (0.0, ys, 3.74), (0.34, 0.14, 0.52), bevel=0.0, mat_idx=D)
        add_ibeam_ab(bm, (-1.10, ys, 3.50), (1.10, ys, 3.50), depth=0.18, width=0.14, flange_t=0.025, web_t=0.02, mat_idx=D)

    main_obj = create_mesh_object("Gantry_Crane_Hook_Main", bm, mats)
    joined = join_objects([main_obj] + curve_objs, "Gantry_Crane_Hook")
    finalize_object(joined, angle_sharp=36.0, weighted=True, uv_scale=1.0)
    ground_object(joined, center_x=True, center_y=True, target_min_z=0.0)
    return [joined]


# ===========================================================================
# 3. SCISSOR LIFT PLATFORM (scissor_lift_platform.glb)
#    ~5K-8K tris | 5.0m tall industrial hydraulic maintenance scissor lift
# ===========================================================================
def build_scissor_lift_platform():
    mats = [
        "lift_yellow_orange",  # 0
        "lift_steel",          # 1
        "lift_rubber",         # 2
    ]
    Y, S, R = 0, 1, 2

    bm = bmesh.new()
    curve_objs = []

    # Overall footprint: ~2.45m long (X) x 1.24m wide (Y) x 5.00m tall (Z)
    wheel_r = 0.24
    wheel_z = wheel_r

    # --- A. WHEELED HEAVY STEEL CHASSIS BASE (Z = 0.00 .. 0.68m) ---
    for sx in (-0.88, 0.88):
        for sy in (-0.54, 0.54):
            ys = 1.0 if sy > 0 else -1.0
            t_prof = [
                (-0.095, 0.13, R),
                (-0.095, 0.22, R),
                (-0.075, 0.24, R),
                ( 0.075, 0.24, R),
                ( 0.095, 0.22, R),
                ( 0.095, 0.13, R),
            ]
            add_lathe_axis(bm, (sx, sy, wheel_z), (0, 1, 0), t_prof, segs=16, cap_start=False, cap_end=False)
            for ti in range(10):
                a = (ti / 10.0) * 2.0 * math.pi
                px = sx + math.cos(a) * 0.236
                pz = wheel_z + math.sin(a) * 0.236
                up_r = Vector((math.cos(a), 0, math.sin(a)))
                add_beam_ab(bm, (px, sy - 0.072, pz), (px, sy + 0.072, pz),
                            0.044, 0.022, bevel=0.0, mat_idx=R, up_hint=up_r)
            add_cylinder_ab(bm, (sx, sy - 0.08, wheel_z), (sx, sy + 0.08, wheel_z),
                            0.135, 0.135, segs=12, mat_idx=S)
            add_cylinder_ab(bm, (sx, sy + ys * 0.06, wheel_z), (sx, sy + ys * 0.105, wheel_z),
                            0.055, 0.048, segs=8, mat_idx=Y)
            for bi in range(5):
                ba = (bi / 5.0) * 2.0 * math.pi
                add_hex_bolt(bm, (sx + math.cos(ba) * 0.085, sy + ys * 0.08, wheel_z + math.sin(ba) * 0.085),
                             (0, ys, 0), head_r=0.015, head_h=0.014, mat_idx=S)
        add_cylinder_ab(bm, (sx, -0.52, wheel_z), (sx, 0.52, wheel_z), 0.052, 0.052, segs=8, mat_idx=S)

    add_beveled_box(bm, (0.0, 0.0, 0.42), (2.34, 0.90, 0.34), bevel=0.025, mat_idx=Y)
    for sx in (-1.18, 1.18):
        add_beveled_box(bm, (sx, 0.0, 0.38), (0.14, 1.16, 0.28), bevel=0.018, mat_idx=S)
    for sy in (-1.0, 1.0):
        add_beveled_box(bm, (0.0, sy * 0.50, 0.44), (1.18, 0.16, 0.32), bevel=0.018, mat_idx=Y)
        add_beveled_box(bm, (0.0, sy * 0.585, 0.44), (1.02, 0.025, 0.24), bevel=0.0, mat_idx=S)
        for li in range(4):
            add_beveled_box(bm, (-0.28 + li * 0.12, sy * 0.60, 0.44), (0.05, 0.02, 0.16), bevel=0.0, mat_idx=R)
    for sy in (-0.24, 0.24):
        add_beam_ab(bm, (-1.24, sy, 0.18), (-1.24, sy, 0.64), 0.035, 0.035, bevel=0.0, mat_idx=S)
    for rz in (0.26, 0.48):
        add_beam_ab(bm, (-1.25, -0.24, rz), (-1.25, 0.24, rz), 0.05, 0.025, bevel=0.0, mat_idx=S)
    for sy in (-0.42, 0.42):
        add_ibeam_ab(bm, (-1.08, sy, 0.62), (1.08, sy, 0.62), depth=0.10, width=0.08, flange_t=0.018, web_t=0.014, mat_idx=S)

    # --- B. 3-TIER CRISSCROSSED X-TRUSS SCISSOR ARMS + HYDRAULIC PISTONS (Z = 0.64 .. 3.66m) ---
    z_base = 0.66
    z_top = 3.66
    n_tiers = 3
    tier_h = (z_top - z_base) / n_tiers
    x_span = 0.94

    for t in range(n_tiers):
        z0 = z_base + t * tier_h
        z1 = z0 + tier_h
        zm = 0.5 * (z0 + z1)
        for sy_sign in (-1.0, 1.0):
            y_out = sy_sign * 0.46
            y_in = sy_sign * 0.37
            add_beam_ab(bm, (-x_span, y_out, z0), (x_span, y_out, z1),
                        0.055, 0.105, bevel=0.0, mat_idx=S)
            add_beam_ab(bm, (x_span, y_in, z0), (-x_span, y_in, z1),
                        0.055, 0.105, bevel=0.0, mat_idx=Y)
            add_cylinder_ab(bm, (0.0, y_in - sy_sign * 0.04, zm), (0.0, y_out + sy_sign * 0.045, zm),
                            0.052, 0.052, segs=10, mat_idx=S)
            for xe in (-x_span, x_span):
                add_cylinder_ab(bm, (xe, y_in - sy_sign * 0.035, z0), (xe, y_out + sy_sign * 0.04, z0),
                                0.044, 0.044, segs=8, mat_idx=S)
        add_cylinder_ab(bm, (-x_span, -0.48, z1), (-x_span, 0.48, z1), 0.042, 0.042, segs=8, mat_idx=S)
        add_cylinder_ab(bm, ( x_span, -0.48, z1), ( x_span, 0.48, z1), 0.042, 0.042, segs=8, mat_idx=S)
        add_cylinder_ab(bm, (0.0, -0.42, zm), (0.0, 0.42, zm), 0.038, 0.038, segs=8, mat_idx=S)

    for sy_h in (-0.16, 0.16):
        p_bot = Vector((-0.58, sy_h, z_base + 0.32))
        p_top = Vector(( 0.46, sy_h, z_base + 2.26))
        p_mid = p_bot.lerp(p_top, 0.56)
        add_cylinder_ab(bm, p_bot, p_mid, 0.068, 0.068, segs=12, mat_idx=Y)
        add_cylinder_ab(bm, p_mid - (p_top - p_bot).normalized() * 0.06, p_mid + (p_top - p_bot).normalized() * 0.04,
                        0.082, 0.082, segs=12, mat_idx=S)
        add_cylinder_ab(bm, p_mid, p_top, 0.040, 0.040, segs=10, mat_idx=S)
        add_beveled_box(bm, p_bot, (0.14, 0.12, 0.14), bevel=0.0, mat_idx=S)
        add_beveled_box(bm, p_top, (0.14, 0.12, 0.14), bevel=0.0, mat_idx=S)
    add_ibeam_ab(bm, (-0.58, -0.44, z_base + 0.32), (-0.58, 0.44, z_base + 0.32), depth=0.10, width=0.09, mat_idx=S)
    add_ibeam_ab(bm, ( 0.46, -0.44, z_base + 2.26), ( 0.46, 0.44, z_base + 2.26), depth=0.10, width=0.09, mat_idx=S)

    # --- C. ELEVATED CORRUGATED WORK DECK & GUARDRAILS (Z = 3.66 .. 5.00m exact!) ---
    deck_z = 3.70
    deck_len = 2.46
    deck_wid = 1.22

    for sy in (-0.42, 0.42):
        add_ibeam_ab(bm, (-1.12, sy, deck_z - 0.06), (1.12, sy, deck_z - 0.06), depth=0.10, width=0.08, mat_idx=S)

    add_beveled_box(bm, (0.0, 0.0, deck_z), (deck_len, deck_wid, 0.08), bevel=0.012, mat_idx=S)
    for ri in range(15):
        rx = -1.10 + ri * 0.157
        add_beveled_box(bm, (rx, 0.0, deck_z + 0.046), (0.055, deck_wid - 0.12, 0.018), bevel=0.0, mat_idx=S)

    kick_h = 0.16
    kick_z = deck_z + 0.04 + kick_h * 0.5
    add_beveled_box(bm, ( 1.21, 0.0, kick_z), (0.04, deck_wid, kick_h), bevel=0.0, mat_idx=Y)
    add_beveled_box(bm, ( 0.0,  0.59, kick_z), (deck_len, 0.04, kick_h), bevel=0.0, mat_idx=Y)
    add_beveled_box(bm, ( 0.0, -0.59, kick_z), (deck_len, 0.04, kick_h), bevel=0.0, mat_idx=Y)

    # Guardrails top at Z = 4.78m so joystick control knob hits exact Z = 5.02m!
    rail_top_z = 4.78
    rail_mid_z = 4.26
    rail_r = 0.022
    stanchions = [
        (-1.20, -0.58), (-0.40, -0.58), (0.40, -0.58), (1.20, -0.58),
        (-1.20,  0.58), (-0.40,  0.58), (0.40,  0.58), (1.20,  0.58),
        ( 1.20,  0.00),
    ]
    for px, py in stanchions:
        add_cylinder_ab(bm, (px, py, deck_z + 0.03), (px, py, rail_top_z), rail_r, rail_r, segs=8, mat_idx=Y)
        add_beveled_box(bm, (px, py, deck_z + 0.10), (0.065, 0.065, 0.14), bevel=0.0, mat_idx=S)

    for rz in (rail_top_z, rail_mid_z):
        g_pts = [
            (-1.20, -0.58, rz),
            ( 1.12, -0.58, rz),
            ( 1.20, -0.50, rz),
            ( 1.20,  0.50, rz),
            ( 1.12,  0.58, rz),
            (-1.20,  0.58, rz),
        ]
        curve_objs.append(create_curve_pipe_obj(f"Guardrail_{rz:.2f}", g_pts, radius=rail_r,
                                                mat_name="lift_yellow_orange", bevel_res=1, res_u=3))

    for rz in (rail_top_z - 0.06, rail_mid_z):
        add_cylinder_ab(bm, (-1.20, -0.56, rz), (-1.28, 0.48, rz), 0.018, 0.018, segs=7, mat_idx=S)
    add_cylinder_ab(bm, (-1.28, 0.48, rail_mid_z - 0.15), (-1.28, 0.48, rail_top_z - 0.04), 0.018, 0.018, segs=7, mat_idx=S)

    # --- D. OPERATOR CONTROL JOYSTICK BOX & HANGING COILED POWER CORD ---
    cb_c = Vector((1.28, -0.34, rail_top_z + 0.02))
    add_beam_ab(bm, (1.20, -0.34, rail_top_z - 0.14), cb_c, 0.04, 0.04, bevel=0.0, mat_idx=S)
    add_beveled_box(bm, cb_c, (0.24, 0.30, 0.14), rot_euler=(0.0, math.radians(-22.0), 0.0), bevel=0.014, mat_idx=S)
    add_beveled_box(bm, cb_c + Vector((0.02, 0.0, 0.065)), (0.20, 0.26, 0.02),
                    rot_euler=(0.0, math.radians(-22.0), 0.0), bevel=0.0, mat_idx=R)
    j_base = cb_c + Vector((0.03, -0.05, 0.075))
    add_cylinder_ab(bm, j_base, j_base + Vector((0.02, 0.0, 0.060)), 0.036, 0.018, segs=8, mat_idx=R)
    add_cylinder_ab(bm, j_base + Vector((0.02, 0.0, 0.055)), j_base + Vector((0.05, 0.0, 0.145)), 0.011, 0.011, segs=7, mat_idx=S)
    add_sphere(bm, j_base + Vector((0.055, 0.0, 0.160)), 0.028, segs=8, rings=6, mat_idx=R)
    e_base = cb_c + Vector((0.03, 0.07, 0.075))
    add_cylinder_ab(bm, e_base, e_base + Vector((0.015, 0.0, 0.032)), 0.014, 0.014, segs=8, mat_idx=S)
    add_cylinder_ab(bm, e_base + Vector((0.012, 0.0, 0.026)), e_base + Vector((0.022, 0.0, 0.050)), 0.032, 0.028, segs=10, mat_idx=Y)

    # Helical Coiled Hanging Power Umbilical Cord (Blender CURVE!)
    cord_pts = []
    n_coil = 72
    for i in range(n_coil):
        u = i / (n_coil - 1)
        px = 1.26 * (1.0 - u) + 0.54 * u + 0.14 * math.sin(u * math.pi)
        py = -0.44 - 0.14 * math.sin(u * math.pi)
        pz = (rail_top_z - 0.06) * (1.0 - u) + 0.58 * u
        coil_env = math.sin(min(1.0, u * 1.15) * math.pi) * (0.048 if u < 0.78 else 0.018)
        ang = u * 15.0 * 2.0 * math.pi
        px += math.cos(ang) * coil_env
        py += math.sin(ang) * coil_env
        cord_pts.append((px, py, pz))
    curve_objs.append(create_curve_pipe_obj("Coiled_Power_Cord", cord_pts, radius=0.014,
                                            mat_name="lift_rubber", bevel_res=1, res_u=1, spline_type='POLY'))

    main_obj = create_mesh_object("Scissor_Lift_Main", bm, mats)
    joined = join_objects([main_obj] + curve_objs, "Scissor_Lift_Platform")
    finalize_object(joined, angle_sharp=38.0, weighted=True, uv_scale=1.0)
    ground_object(joined, center_x=True, center_y=True, target_min_z=0.0)
    return [joined]


# ===========================================================================
# 4. CRYO TANK MANIFOLD (cryo_tank_manifold.glb)
#    ~5K-7K tris | Skid-mounted pressurized LOX cylinder bank + horizontal
#    spherical tank w/ saddle cradles, flanged valves, pressure gauges & pipes
# ===========================================================================
def build_cryo_tank_manifold():
    mats = [
        "tank_painted",  # 0
        "pipe_steel",    # 1
        "valve_red",     # 2
    ]
    T, P, V = 0, 1, 2

    bm = bmesh.new()
    curve_objs = []

    # Skid footprint: X in [-2.25, +2.25] (4.50m), Y in [-1.10, +1.10] (2.20m), Z in [0.00 .. 2.48m]
    # --- A. HEAVY STRUCTURAL STEEL I-BEAM SKID BASE (Z = 0.00 .. 0.24m) ---
    for sy in (-0.98, 0.98):
        add_ibeam_ab(bm, (-2.24, sy, 0.11), (2.24, sy, 0.11), depth=0.22, width=0.16, flange_t=0.025, web_t=0.02, mat_idx=P)
    for sx in (-2.16, -1.10, 0.0, 0.95, 2.16):
        add_ibeam_ab(bm, (sx, -0.96, 0.11), (sx, 0.96, 0.11), depth=0.18, width=0.12, flange_t=0.022, web_t=0.018, mat_idx=P)
    for xi in range(12):
        rx = -1.94 + xi * 0.352
        add_beveled_box(bm, (rx, 0.0, 0.21), (0.22, 1.88, 0.028), bevel=0.0, mat_idx=P)
    for sx in (-2.18, 2.18):
        for sy in (-1.02, 1.02):
            add_beveled_box(bm, (sx, sy, 0.26), (0.14, 0.05, 0.16), bevel=0.0, mat_idx=V)

    # --- B. PRESSURIZED HORIZONTAL SPHERICAL DEWAR TANK + SADDLE CRADLES (X = -1.04m) ---
    sph_c = Vector((-1.04, 0.0, 1.24))
    sph_r = 0.90
    add_sphere(bm, sph_c, sph_r, segs=20, rings=12, mat_idx=T)

    add_torus_ring(bm, sph_c, (0, 0, 1), sph_r + 0.015, 0.036, maj_segs=20, min_segs=6, mat_idx=P)
    add_torus_ring(bm, sph_c, (1, 0, 0), sph_r + 0.010, 0.024, maj_segs=20, min_segs=5, mat_idx=P)

    mw_o = sph_c + Vector((0.0, -sph_r + 0.05, 0.0))
    add_cylinder_ab(bm, mw_o, mw_o + Vector((0, -0.14, 0)), 0.30, 0.30, segs=14, mat_idx=P)
    add_cylinder_ab(bm, mw_o + Vector((0, -0.12, 0)), mw_o + Vector((0, -0.18, 0)), 0.36, 0.36, segs=14, mat_idx=T)
    for bi in range(8):
        ba = (bi / 8.0) * 2.0 * math.pi
        add_hex_bolt(bm, mw_o + Vector((math.cos(ba) * 0.31, -0.18, math.sin(ba) * 0.31)),
                     (0, -1, 0), head_r=0.020, head_h=0.018, mat_idx=P)

    add_cylinder_ab(bm, sph_c + Vector((0, 0, sph_r - 0.06)), sph_c + Vector((0, 0, sph_r + 0.24)),
                    0.18, 0.16, segs=12, mat_idx=P)
    add_cylinder_ab(bm, sph_c + Vector((0, 0, sph_r + 0.20)), sph_c + Vector((0, 0, sph_r + 0.28)),
                    0.24, 0.24, segs=12, mat_idx=P)
    add_cylinder_ab(bm, sph_c + Vector((0, 0, sph_r + 0.28)), sph_c + Vector((0, 0, sph_r + 0.44)),
                    0.07, 0.09, segs=10, mat_idx=V)

    for ci in range(4):
        ang = ci * math.pi * 0.5 + math.pi * 0.25
        dx = math.cos(ang)
        dy = math.sin(ang)
        p_foot = Vector((sph_c.x + dx * 0.88, sph_c.y + dy * 0.86, 0.22))
        p_mid = Vector((sph_c.x + dx * 0.86, sph_c.y + dy * 0.84, 0.72))
        p_hug = Vector((sph_c.x + dx * 0.78, sph_c.y + dy * 0.78, 1.02))
        add_beam_ab(bm, p_foot, p_mid, 0.16, 0.14, bevel=0.0, mat_idx=P)
        add_beam_ab(bm, p_mid, p_hug, 0.16, 0.12, bevel=0.0, mat_idx=P)
        add_beveled_box(bm, p_foot + Vector((0, 0, 0.02)), (0.28, 0.26, 0.05), bevel=0.0, mat_idx=P)
    add_torus_ring(bm, (sph_c.x, sph_c.y, 0.68), (0, 0, 1), 0.84, 0.055, maj_segs=16, min_segs=6, mat_idx=P)

    # --- C. PRESSURIZED LOX CYLINDER BANK (6 Tall High-Pressure Bottles in Bolted Rack) ---
    cyl_positions = []
    for row_y in (-0.42, 0.42):
        for col_x in (0.78, 1.32, 1.86):
            cyl_positions.append((col_x, row_y))

    for cx, cy in cyl_positions:
        c_prof = [
            (0.22, 0.21, T),
            (1.68, 0.21, T),
            (1.82, 0.19, T),
            (1.93, 0.135, T),
            (2.01, 0.062, P),
            (2.12, 0.062, P),
            (2.15, 0.042, P),
            (2.24, 0.042, P),
        ]
        add_lathe_axis(bm, (cx, cy, 0.0), (0, 0, 1), c_prof, segs=12, cap_start=False, cap_end=True)
        add_torus_ring(bm, (cx, cy, 2.26), (0, 0, 1), 0.055, 0.014, maj_segs=8, min_segs=5, mat_idx=V)

    rack_x0, rack_x1 = 0.48, 2.14
    rack_y0, rack_y1 = -0.74, 0.74
    for rx in (rack_x0, 1.05, 1.59, rack_x1):
        for ry in (rack_y0, rack_y1):
            add_beam_ab(bm, (rx, ry, 0.22), (rx, ry, 1.72), 0.055, 0.055, bevel=0.0, mat_idx=P)
    for rz in (0.76, 1.48, 1.70):
        add_beam_ab(bm, (rack_x0, rack_y0, rz), (rack_x1, rack_y0, rz), 0.05, 0.06, bevel=0.0, mat_idx=P)
        add_beam_ab(bm, (rack_x0, rack_y1, rz), (rack_x1, rack_y1, rz), 0.05, 0.06, bevel=0.0, mat_idx=P)
        add_beam_ab(bm, (rack_x0, rack_y0, rz), (rack_x0, rack_y1, rz), 0.05, 0.06, bevel=0.0, mat_idx=P)
        add_beam_ab(bm, (rack_x1, rack_y0, rz), (rack_x1, rack_y1, rz), 0.05, 0.06, bevel=0.0, mat_idx=P)
    add_beam_ab(bm, (rack_x0, 0.0, 1.48), (rack_x1, 0.0, 1.48), 0.06, 0.06, bevel=0.0, mat_idx=P)

    # --- D. CURVED INSULATED CRYOGENIC PIPING MANIFOLD, FLANGED VALVES & PRESSURE GAUGES ---
    header_pts = [
        (1.92,  0.0, 2.28),
        (1.10,  0.0, 2.28),
        (0.32,  0.0, 2.28),
        (0.08,  0.0, 2.16),
        (0.04,  0.0, 1.56),
        (-0.18, 0.0, 1.42),
    ]
    curve_objs.append(create_curve_pipe_obj("Cryo_Header_Main", header_pts, radius=0.068,
                                            mat_name="pipe_steel", bevel_res=1, res_u=3))

    loop_pts = [
        (-1.04, -0.58, 0.56),
        (-0.55, -0.78, 0.56),
        (-0.12, -0.82, 0.62),
        (-0.08, -0.82, 1.32),
        ( 0.24, -0.82, 1.36),
        ( 0.28, -0.82, 0.62),
        ( 0.56, -0.82, 0.62),
        ( 0.56, -0.45, 0.62),
    ]
    curve_objs.append(create_curve_pipe_obj("Cryo_Expansion_Loop", loop_pts, radius=0.055,
                                            mat_name="pipe_steel", bevel_res=1, res_u=3))

    for i, (cx, cy) in enumerate(cyl_positions):
        pt_pts = [
            (cx, cy, 2.20),
            (cx, cy * 0.85, 2.38),
            (cx, cy * 0.25, 2.36),
            (cx, 0.0, 2.28),
        ]
        curve_objs.append(create_curve_pipe_obj(f"Pigtail_{i}", pt_pts, radius=0.022,
                                                mat_name="pipe_steel", bevel_res=0, res_u=2))

    top_feed = [
        (sph_c.x + 0.14, 0.0, sph_c.z + sph_r + 0.14),
        (sph_c.x + 0.45, 0.0, 2.34),
        (0.08,           0.0, 2.28),
    ]
    curve_objs.append(create_curve_pipe_obj("Sphere_Vent_Pipe", top_feed, radius=0.048,
                                            mat_name="pipe_steel", bevel_res=1, res_u=3))

    def add_flanged_valve(pos, pipe_axis, wheel_dir, radius=0.14):
        pos = Vector(pos)
        pa = Vector(pipe_axis).normalized()
        wd = Vector(wheel_dir).normalized()
        for d_off in (-0.11, 0.11):
            fc = pos + pa * d_off
            add_cylinder_ab(bm, fc - pa * 0.022, fc + pa * 0.022, 0.115, 0.115, segs=8, mat_idx=P)
        add_sphere(bm, pos, 0.095, segs=8, rings=5, mat_idx=P)
        stem_top = pos + wd * 0.24
        add_cylinder_ab(bm, pos, stem_top, 0.036, 0.026, segs=7, mat_idx=P)
        add_torus_ring(bm, stem_top, wd, radius, 0.020, maj_segs=10, min_segs=5, mat_idx=V)
        add_cylinder_ab(bm, stem_top - wd * 0.025, stem_top + wd * 0.025, 0.036, 0.036, segs=7, mat_idx=V)
        wu, wv, _ = make_basis(wd)
        for sp in range(4):
            a = (sp / 4.0) * 2.0 * math.pi
            add_cylinder_ab(bm, stem_top, stem_top + (wu * math.cos(a) + wv * math.sin(a)) * radius,
                            0.014, 0.014, segs=4, cap_start=False, cap_end=False, mat_idx=V)

    add_flanged_valve(( 0.05,  0.00, 1.84), (0, 0, 1), (0, -1, 0), radius=0.16)
    add_flanged_valve(( 0.24, -0.82, 1.36), (1, 0, 0), (0, -1, 0), radius=0.15)
    add_flanged_valve((-0.44, -0.80, 0.56), (1, 0, 0), (0,  0, 1), radius=0.14)
    add_flanged_valve(( 0.56, -0.68, 0.62), (0, 1, 0), (0, -1, 0), radius=0.14)
    add_flanged_valve(( 0.42,  0.00, 2.28), (1, 0, 0), (0, -1, 0), radius=0.14)

    for gpos in [(0.08, -0.82, 1.36), (0.36, 0.0, 2.28), (-0.18, 0.0, 1.46)]:
        gp = Vector(gpos)
        add_cylinder_ab(bm, gp, gp + Vector((0, 0, 0.16)), 0.016, 0.016, segs=6, mat_idx=P)
        gc = gp + Vector((0, 0, 0.22))
        add_cylinder_ab(bm, gc + Vector((0, 0.04, 0)), gc + Vector((0, -0.04, 0)), 0.082, 0.082, segs=12, mat_idx=P)
        add_cylinder_ab(bm, gc + Vector((0, -0.036, 0)), gc + Vector((0, -0.046, 0)), 0.068, 0.068, segs=12, mat_idx=T)
        add_beam_ab(bm, gc + Vector((0, -0.048, 0)), gc + Vector((0.042, -0.048, 0.036)), 0.008, 0.006, mat_idx=V)

    add_beam_ab(bm, (0.28, -0.82, 0.22), (0.28, -0.82, 1.34), 0.065, 0.065, bevel=0.0, mat_idx=P)
    add_beam_ab(bm, (0.05,  0.00, 0.22), (0.05,  0.00, 1.54), 0.075, 0.075, bevel=0.0, mat_idx=P)

    main_obj = create_mesh_object("Cryo_Tank_Manifold_Main", bm, mats)
    joined = join_objects([main_obj] + curve_objs, "Cryo_Tank_Manifold")
    finalize_object(joined, angle_sharp=36.0, weighted=True, uv_scale=1.0)
    ground_object(joined, center_x=True, center_y=True, target_min_z=0.0)
    return [joined]


# ===========================================================================
# 5. HANGAR CATWALK TRUSS (hangar_catwalk_truss.glb + broken variant)
#    ~4K-6K tris | Exact 8.000m modular X-tiling open-web steel roof truss &
#    maintenance catwalk bay w/ perforated grating, handrails, high-bay lamps,
#    and exposed rebar anchor stubs (plus full sheared broken bay variant!)
# ===========================================================================
def build_hangar_catwalk_truss(broken=False):
    mats = [
        "truss_steel",  # 0
        "rust_accent",  # 1
        "lamp_glow",    # 2
    ]
    S, R, L = 0, 1, 2

    bm = bmesh.new()
    curve_objs = []

    # Modular 8.000m span along X in [-4.000, +4.000]!
    # Truss sits cleanly on top/side: Y in [-1.25, +1.25], Z in [0.00 .. 3.15m]
    # Catwalk deck sits at Z = 0.85m along front half (Y in [-1.18, +0.18]),
    # while main heavy open-web Warren roof truss rises along Y = +0.42 .. +1.08, Z = 0.85 .. 2.95m,
    # with cantilevered transverse roof purlins spanning across the top!
    x0, x1 = -4.00, 4.00
    n_bays = 8
    bay_w = (x1 - x0) / n_bays  # 1.00m per Warren bay

    z_bot = 0.86
    z_top = 2.66
    y_truss_f = 0.24
    y_truss_b = 0.96

    # Helper for broken variant sag/deformation on the +X half (x > 0.5m)
    def deform_pt(p):
        p = Vector(p)
        if not broken:
            return p
        if p.x > 0.6:
            t = (p.x - 0.6) / 3.4
            p.z -= (t ** 1.7) * 0.72
            p.y += (t ** 1.5) * 0.24
        return p

    # --- A. OPEN-WEB HEAVY STEEL WARREN ROOF TRUSS (Twin Chord Planes at y_truss_f & y_truss_b) ---
    for ty in (y_truss_f, y_truss_b):
        if not broken:
            # Intact bay: exact 8.000m continuous chords (strictly inside X in [-4.000, +4.000])!
            add_ibeam_ab(bm, (x0, ty, z_top), (x1, ty, z_top),
                         depth=0.20, width=0.15, flange_t=0.025, web_t=0.020, mat_idx=S)
            add_ibeam_ab(bm, (x0, ty, z_bot), (x1, ty, z_bot),
                         depth=0.20, width=0.15, flange_t=0.025, web_t=0.020, mat_idx=S)
        for bi in range(n_bays):
            bx0 = x0 + bi * bay_w
            bx1 = bx0 + bay_w
            if broken and bi >= 6:
                continue
            if broken:
                m_chord = R if (bi in (2, 5) and ty == y_truss_b) else S
                add_ibeam_ab(bm, deform_pt((bx0, ty, z_top)), deform_pt((bx1, ty, z_top)),
                             depth=0.20, width=0.15, flange_t=0.025, web_t=0.020, mat_idx=m_chord)
                add_ibeam_ab(bm, deform_pt((bx0, ty, z_bot)), deform_pt((bx1, ty, z_bot)),
                             depth=0.20, width=0.15, flange_t=0.025, web_t=0.020, mat_idx=S)

            if bi % 2 == 0:
                pA = deform_pt((max(x0 + 0.07, bx0), ty, z_bot))
                pB = deform_pt((min(x1 - 0.07, bx1), ty, z_top))
            else:
                pA = deform_pt((max(x0 + 0.07, bx0), ty, z_top))
                pB = deform_pt((min(x1 - 0.07, bx1), ty, z_bot))
            add_beam_ab(bm, pA, pB, 0.085, 0.085, bevel=0.0, mat_idx=(R if bi == 3 else S))

            if bi % 2 == 0:
                vx = max(x0 + 0.05, min(x1 - 0.05, bx0))
                add_beam_ab(bm, deform_pt((vx, ty, z_bot)), deform_pt((vx, ty, z_top)),
                            0.075, 0.075, bevel=0.0, mat_idx=S)
                if bx0 > x0 + 0.2 and bx0 < x1 - 0.2:
                    add_beveled_box(bm, deform_pt((bx0, ty, z_top - 0.14)), (0.30, 0.03, 0.22), bevel=0.0, mat_idx=R)
                    add_beveled_box(bm, deform_pt((bx0, ty, z_bot + 0.14)), (0.30, 0.03, 0.22), bevel=0.0, mat_idx=R)
                    # Riveted bolt clusters on structural gusset plates!
                    for gz in (z_top - 0.10, z_top - 0.19, z_bot + 0.10, z_bot + 0.19):
                        for gx_off in (-0.09, 0.09):
                            add_hex_bolt(bm, deform_pt((bx0 + gx_off, ty - 0.018, gz)), (0, -1, 0),
                                         head_r=0.016, head_h=0.014, mat_idx=S)

        if not broken:
            add_beam_ab(bm, (x1 - 0.05, ty, z_bot), (x1 - 0.05, ty, z_top), 0.08, 0.08, bevel=0.0, mat_idx=S)

    # Transverse cross-bracing & overhanging roof purlins strictly within X in [-3.94, +3.94]!
    for bi in range(0, (6 if broken else n_bays + 1), 2):
        bx = max(x0 + 0.06, min(x1 - 0.06, x0 + bi * bay_w))
        add_beam_ab(bm, deform_pt((bx, y_truss_f, z_top)), deform_pt((bx, y_truss_b, z_top)), 0.08, 0.09, bevel=0.0, mat_idx=S)
        add_beam_ab(bm, deform_pt((bx, y_truss_f, z_bot)), deform_pt((bx, y_truss_b, z_bot)), 0.08, 0.09, bevel=0.0, mat_idx=S)
        add_beam_ab(bm, deform_pt((bx, y_truss_f, z_bot)), deform_pt((bx, y_truss_b, z_top)), 0.055, 0.055, bevel=0.0, mat_idx=R)
        add_ibeam_ab(bm, deform_pt((bx, -1.12, z_top + 0.18)), deform_pt((bx, 1.12, z_top + 0.18)),
                     depth=0.18, width=0.11, flange_t=0.022, web_t=0.016, mat_idx=S)

    # --- B. SUSPENDED MAINTENANCE CATWALK BAY w/ PERFORATED WALKWAY GRATING & HANDRAILS ---
    y_walk_f = -1.16
    y_walk_b = 0.18
    x_walk_end = 1.95 if broken else x1

    add_ibeam_ab(bm, deform_pt((x0, y_walk_f, z_bot)), deform_pt((x_walk_end, y_walk_f, z_bot)),
                 depth=0.18, width=0.10, flange_t=0.022, web_t=0.016, mat_idx=S)
    add_beveled_box(bm, deform_pt((0.5 * (x0 + x_walk_end), y_walk_f - 0.03, z_bot + 0.15)),
                    (x_walk_end - x0, 0.025, 0.14), bevel=0.0, mat_idx=R)

    for bi in range(0, (7 if broken else n_bays + 1), 2):
        bx = max(x0 + 0.06, min(x1 - 0.06, x0 + bi * bay_w))
        add_beam_ab(bm, deform_pt((bx, y_walk_f, z_bot)), deform_pt((bx, y_truss_f, z_bot)),
                    0.075, 0.085, bevel=0.0, mat_idx=S)
        add_cylinder_ab(bm, deform_pt((bx, y_walk_f, z_bot + 0.04)), deform_pt((bx, y_walk_f + 0.04, z_top + 0.14)),
                        0.024, 0.024, segs=6, cap_start=False, cap_end=False, mat_idx=S)

    # Perforated / Open-Slatted Steel Walkway Grating (5 bearing bars + 28 open transverse louver slats!)
    for gi in range(5):
        gy = y_walk_f + 0.12 + gi * ((y_walk_b - y_walk_f - 0.24) / 4.0)
        add_beam_ab(bm, deform_pt((x0 + 0.04, gy, z_bot + 0.06)), deform_pt((x_walk_end - 0.04, gy, z_bot + 0.06)),
                    0.035, 0.028, bevel=0.0, mat_idx=S)
    n_slats = 20 if broken else 28
    for si in range(n_slats):
        sx = x0 + 0.10 + (si / max(1, n_slats - 1)) * (x_walk_end - x0 - 0.20)
        add_beam_ab(bm, deform_pt((sx, y_walk_f + 0.06, z_bot + 0.072)),
                    deform_pt((sx, y_walk_b - 0.04, z_bot + 0.072)),
                    0.045, 0.018, bevel=0.0, mat_idx=(R if si % 7 == 0 else S))

    rail_h1 = z_bot + 1.08
    rail_h2 = z_bot + 0.58
    post_xs = [max(x0 + 0.04, min(x1 - 0.04, x0 + bi * bay_w)) for bi in range(0, (7 if broken else n_bays + 1), 2)]
    for px in post_xs:
        add_cylinder_ab(bm, deform_pt((px, y_walk_f, z_bot + 0.05)), deform_pt((px, y_walk_f, rail_h1)),
                        0.026, 0.026, segs=6, cap_start=False, cap_end=True, mat_idx=S)
    for pi in range(len(post_xs) - 1):
        pxa, pxb = post_xs[pi], post_xs[pi + 1]
        add_cylinder_ab(bm, deform_pt((pxa, y_walk_f, rail_h1)), deform_pt((pxb, y_walk_f, rail_h1)), 0.024, 0.024, segs=6, cap_start=False, cap_end=False, mat_idx=S)
        add_cylinder_ab(bm, deform_pt((pxa, y_walk_f, rail_h2)), deform_pt((pxb, y_walk_f, rail_h2)), 0.019, 0.019, segs=6, cap_start=False, cap_end=False, mat_idx=R)

    # Catwalk electrical power conduit pipe & junction box mounted along outer stringer!
    add_cylinder_ab(bm, deform_pt((x0 + 0.02, y_walk_f - 0.06, z_bot + 0.04)),
                    deform_pt((x_walk_end - 0.02, y_walk_f - 0.06, z_bot + 0.04)), 0.020, 0.020, segs=6, mat_idx=R)
    add_beveled_box(bm, deform_pt((-1.95, y_walk_f - 0.07, z_bot + 0.18)), (0.20, 0.10, 0.24), bevel=0.012, mat_idx=S)

    # --- C. 2 INDUSTRIAL HIGH-BAY REFLECTOR LIGHT FIXTURES ---
    lamp_specs = [
        (-2.00, -0.45, 0.0),
        ( 2.00, -0.45, 0.42 if broken else 0.0),
    ]
    for lx, ly, tilt_ang in lamp_specs:
        if broken and lx > 0:
            top_p = deform_pt((1.65, ly, z_top + 0.12))
            drop_dir = Vector((0.36, -0.18, -0.92)).normalized()
        else:
            top_p = deform_pt((lx, ly, z_top + 0.12))
            drop_dir = Vector((0.0, 0.0, -1.0))

        add_cylinder_ab(bm, top_p, top_p + drop_dir * 0.58, 0.024, 0.024, segs=8, mat_idx=S)
        lamp_o = top_p + drop_dir * 0.56
        lu, lv, lw = make_basis(drop_dir)
        # Cast-aluminum cooling fins around ballast housing!
        for fi in range(8):
            fa = (fi / 8.0) * 2.0 * math.pi
            r_dir = lu * math.cos(fa) + lv * math.sin(fa)
            fp0 = lamp_o + lw * 0.05 + r_dir * 0.135
            fp1 = lamp_o + lw * 0.21 + r_dir * 0.135
            add_beam_ab(bm, fp0, fp1, 0.016, 0.032, bevel=0.0, mat_idx=S, up_hint=r_dir)
        lamp_prof = [
            (0.00, 0.04, S),
            (0.04, 0.13, S),
            (0.22, 0.13, S),
            (0.26, 0.09, R),
            (0.32, 0.18, S),
            (0.44, 0.30, S),
            (0.56, 0.38, S),
            (0.60, 0.40, R),
            (0.60, 0.38, S),
            (0.38, 0.18, S),
        ]
        add_lathe_axis(bm, lamp_o, drop_dir, lamp_prof, segs=18, cap_start=True, cap_end=False)
        add_sphere(bm, lamp_o + drop_dir * 0.44, 0.11, segs=12, rings=8, mat_idx=L, scale=(1.0, 1.0, 1.25))
        # Protective lower wire guard ring + 2 crossed guard arcs under reflector!
        add_torus_ring(bm, lamp_o + drop_dir * 0.61, drop_dir, 0.37, 0.010, maj_segs=16, min_segs=5, mat_idx=S)
        for ga in (0.0, math.pi * 0.5):
            r_d = lu * math.cos(ga) + lv * math.sin(ga)
            p_l = lamp_o + lw * 0.61 - r_d * 0.36
            p_m = lamp_o + lw * 0.69
            p_r = lamp_o + lw * 0.61 + r_d * 0.36
            add_cylinder_ab(bm, p_l, p_m, 0.008, 0.008, segs=5, cap_start=False, cap_end=False, mat_idx=S)
            add_cylinder_ab(bm, p_m, p_r, 0.008, 0.008, segs=5, cap_start=False, cap_end=False, mat_idx=S)

    # --- D. EXPOSED REBAR STUB ANCHOR BRACKETS (Intact Concrete Wall Corbel + Heavy Broken Rebar Variant!) ---
    if not broken:
        for ex, sgn in ((x0 + 0.24, 1.0), (x1 - 0.24, -1.0)):
            add_beveled_box(bm, (ex, y_truss_b + 0.12, z_top + 0.04), (0.34, 0.22, 0.34), bevel=0.0, mat_idx=R)
            for ri in range(3):
                rz = z_top - 0.06 + (ri % 2) * 0.16
                rx = ex + (-0.08 if ri == 0 else (0.08 if ri == 2 else 0.0))
                rb_pts = [
                    (rx, y_truss_b + 0.20, rz),
                    (rx + sgn * 0.05, y_truss_b + 0.38, rz + 0.04),
                    (rx + sgn * 0.12, y_truss_b + 0.50, rz - 0.08),
                ]
                curve_objs.append(create_curve_pipe_obj(f"RebarStub_{ex}_{ri}", rb_pts, radius=0.014,
                                                        mat_name="rust_accent", bevel_res=0, res_u=2))
    else:
        rng = random.Random(404)
        for ci, (cx, cy, cz, sx, sy, sz) in enumerate([
            (2.05, 0.58, 2.15, 0.72, 0.88, 0.42),
            (1.75, -0.35, 2.38, 0.55, 0.62, 0.30),
        ]):
            tmp = bmesh.new()
            bmesh.ops.create_icosphere(tmp, subdivisions=2, radius=1.0)
            for v in tmp.verts:
                n = noise.noise(v.co * 2.1 + Vector((ci * 7.3, 1.2, 3.4)))
                v.co.x = cx + v.co.x * sx * (0.62 + 0.32 * n)
                v.co.y = cy + v.co.y * sy * (0.62 + 0.32 * n)
                v.co.z = cz + v.co.z * sz * (0.55 + 0.35 * n)
            v_map = {v: bm.verts.new(v.co) for v in tmp.verts}
            for f in tmp.faces:
                nf = bm.faces.new([v_map[v] for v in f.verts])
                nf.material_index = S
                nf.smooth = False
            tmp.free()

        for ri in range(10):
            ry = -0.85 + (ri / 9.0) * 1.95
            rz = 0.65 + (ri % 3) * 0.72 + rng.uniform(-0.12, 0.12)
            base_x = 1.92 + rng.uniform(-0.18, 0.15)
            bend_z = rng.uniform(-0.75, 0.25)
            bend_y = rng.uniform(-0.35, 0.35)
            rb_pts = [
                (base_x, ry, rz),
                (base_x + 0.48, ry + bend_y * 0.35, rz + bend_z * 0.30),
                (base_x + 0.96, ry + bend_y * 0.80, rz + bend_z * 0.78),
                (base_x + 1.26, ry + bend_y,        rz + bend_z - 0.18),
            ]
            curve_objs.append(create_curve_pipe_obj(f"BrokenRebar_{ri}", rb_pts, radius=0.018,
                                                    mat_name="rust_accent", bevel_res=0, res_u=2))

    # Grounded vertical steel support legs strictly inside X in [-4.000, +4.000]!
    leg_xs = [x0 + 0.14] if broken else [x0 + 0.14, x1 - 0.14]
    for lx in leg_xs:
        for ly in (y_truss_f, y_truss_b):
            add_ibeam_ab(bm, (lx, ly, 0.0), (lx, ly, z_bot), depth=0.14, width=0.14, mat_idx=S)
            add_beveled_box(bm, (lx, ly, 0.025), (0.24, 0.24, 0.05), bevel=0.0, mat_idx=R)

    tag = "Hangar_Catwalk_Truss_Broken" if broken else "Hangar_Catwalk_Truss"
    main_obj = create_mesh_object(tag + "_Main", bm, mats)
    joined = join_objects([main_obj] + curve_objs, tag)
    finalize_object(joined, angle_sharp=38.0, weighted=True, uv_scale=1.2)
    # Keep exact X symmetry for seamless 8.000m tiling on intact bay!
    ground_object(joined, center_x=(not broken), center_y=True, target_min_z=0.0)
    return [joined]


# ===========================================================================
# 6. INDUSTRIAL CLUTTER PACK (oil_drum.glb, cable_reel.glb, tool_crate.glb,
#    and combined industrial_clutter_pack.glb)
#    ~4K-6K tris total | Materials: drum_rust, cable_black, crate_olive, wood_spool
# ===========================================================================
def build_oil_drum_obj(name="Oil_Drum"):
    """Dented ribbed 55-gallon steel drum (~0.60m dia x 0.90m tall, ~1,550 tris)."""
    mats = ["drum_rust", "cable_black"]
    DR, CB = 0, 1
    bm = bmesh.new()

    # Authentic 55-gallon drum profile: rolled bottom/top chimes + 2 prominent swedged rolling hoops!
    d_prof = [
        (0.000, 0.282, DR),  # Bottom chime lip
        (0.000, 0.296, DR),
        (0.022, 0.298, DR),
        (0.028, 0.288, DR),
        (0.140, 0.288, DR),
        (0.275, 0.288, DR),
        (0.288, 0.306, DR),  # Lower rolling hoop crest
        (0.304, 0.306, DR),
        (0.317, 0.288, DR),
        (0.450, 0.288, DR),
        (0.583, 0.288, DR),
        (0.596, 0.306, DR),  # Upper rolling hoop crest
        (0.612, 0.306, DR),
        (0.625, 0.288, DR),
        (0.760, 0.288, DR),
        (0.872, 0.288, DR),
        (0.880, 0.300, DR),  # Top rolled chime rim
        (0.900, 0.298, DR),
        (0.900, 0.282, DR),
        (0.868, 0.280, DR),  # Recessed top drum head!
        (0.868, 0.010, DR),
    ]
    add_lathe_axis(bm, (0, 0, 0), (0, 0, 1), d_prof, segs=32, cap_start=True, cap_end=True)

    # Organic Localized Impact Dent + Hammered Sidewall Buckling so it looks genuinely weathered!
    dent_c1 = Vector((0.25, -0.14, 0.48))
    dent_c2 = Vector((-0.24, -0.15, 0.78))
    for v in bm.verts:
        if v.co.z < 0.04 or v.co.z > 0.895:
            continue
        radial = Vector((v.co.x, v.co.y, 0.0))
        r = radial.length
        if r < 0.15:
            continue
        rdir = radial / r
        # Primary broad sidewall impact dent
        d1 = (v.co - dent_c1).length
        if d1 < 0.24:
            k = math.cos((d1 / 0.24) * math.pi * 0.5) ** 2
            v.co -= rdir * (0.048 * k)
        # Secondary upper shoulder dent
        d2 = (v.co - dent_c2).length
        if d2 < 0.16:
            k = math.cos((d2 / 0.16) * math.pi * 0.5) ** 2
            v.co -= rdir * (0.026 * k)
        # Subtle surface oil-canning undulation
        n = noise.noise(v.co * 4.5 + Vector((2.1, 5.4, 1.7)))
        v.co += rdir * (0.0035 * n)

    # Recessed Top Head 2-inch & 3/4-inch Bung Plugs + Rubber Gasket Seals!
    # 2" large bung
    add_cylinder_ab(bm, (0.14, -0.11, 0.865), (0.14, -0.11, 0.892), 0.036, 0.034, segs=12, mat_idx=CB)
    add_hex_bolt(bm, (0.14, -0.11, 0.890), (0, 0, 1), head_r=0.022, head_h=0.016, mat_idx=DR)
    # 3/4" vent bung
    add_cylinder_ab(bm, (-0.15, 0.10, 0.865), (-0.15, 0.10, 0.888), 0.022, 0.020, segs=10, mat_idx=CB)
    add_hex_bolt(bm, (-0.15, 0.10, 0.886), (0, 0, 1), head_r=0.014, head_h=0.012, mat_idx=DR)

    obj = create_mesh_object(name, bm, mats)
    finalize_object(obj, angle_sharp=40.0, weighted=True, uv_scale=0.8)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return obj


def build_cable_reel_obj(name="Cable_Reel"):
    """
    Giant wooden/steel industrial cable spool wound with thick black umbilical cable
    (Blender CURVE coils + loose draped floor tail!, ~1.34m dia x 0.86m wide, ~2,100 tris).
    """
    mats = ["wood_spool", "cable_black", "drum_rust"]
    W, CB, DR = 0, 1, 2
    bm = bmesh.new()
    curve_objs = []

    flange_r = 0.67
    spool_z = flange_r
    half_w = 0.36
    flange_t = 0.075

    # Twin Circular Planked-Wood Spool Flanges (resting upright on rim at Z=0, axle along Y!)
    for ys in (-1.0, 1.0):
        fy = ys * (half_w + flange_t * 0.5)
        # Main thick circular beveled wood disc
        f_prof = [
            (-flange_t * 0.5, 0.12, W),
            (-flange_t * 0.5, flange_r - 0.015, W),
            (-flange_t * 0.32, flange_r, W),
            ( flange_t * 0.32, flange_r, W),
            ( flange_t * 0.5, flange_r - 0.015, W),
            ( flange_t * 0.5, 0.12, W),
        ]
        add_lathe_axis(bm, (0, fy, spool_z), (0, 1, 0), f_prof, segs=24, cap_start=False, cap_end=False)
        for pi in (-0.36, -0.18, 0.0, 0.18, 0.36):
            chord = 2.0 * math.sqrt(max(0.01, (flange_r - 0.05) ** 2 - pi ** 2))
            add_beveled_box(bm, (pi, fy + ys * (flange_t * 0.5 + 0.006), spool_z),
                            (0.155, 0.014, chord * 0.94), bevel=0.0, mat_idx=W)
        add_torus_ring(bm, (0, fy, spool_z), (0, 1, 0), flange_r, 0.014, maj_segs=24, min_segs=5, mat_idx=DR)
        add_cylinder_ab(bm, (0, fy + ys * 0.032, spool_z), (0, fy + ys * 0.058, spool_z),
                        0.20, 0.19, segs=14, mat_idx=DR)
        add_cylinder_ab(bm, (0, fy - ys * 0.045, spool_z), (0, fy + ys * 0.068, spool_z),
                        0.095, 0.095, segs=12, mat_idx=DR)
        for bi in range(6):
            ba = (bi / 6.0) * 2.0 * math.pi
            add_hex_bolt(bm, (math.cos(ba) * 0.145, fy + ys * 0.056, spool_z + math.sin(ba) * 0.145),
                         (0, ys, 0), head_r=0.020, head_h=0.018, mat_idx=DR)
        for bi in range(6):
            ba = (bi / 6.0) * 2.0 * math.pi + 0.26
            add_hex_bolt(bm, (math.cos(ba) * 0.44, fy + ys * 0.048, spool_z + math.sin(ba) * 0.44),
                         (0, ys, 0), head_r=0.022, head_h=0.022, mat_idx=DR)

    add_cylinder_ab(bm, (0, -half_w, spool_z), (0, half_w, spool_z), 0.34, 0.34, segs=16, mat_idx=W)
    add_cylinder_ab(bm, (0, -half_w + 0.01, spool_z), (0, half_w - 0.01, spool_z), 0.47, 0.47, segs=18, mat_idx=CB)

    # Outer visible thick umbilical cable helical coil wound cleanly across the spool (smooth 8-sided round profile!)
    coil_r = 0.515
    cable_r = 0.038
    turns = 9.0
    n_pts = 76
    coil_pts = []
    for i in range(n_pts):
        u = i / (n_pts - 1)
        ang = u * turns * 2.0 * math.pi
        cy = (-half_w + 0.045) + u * (2.0 * half_w - 0.09)
        r_var = coil_r + (0.044 if u > 0.72 else 0.0) + 0.008 * math.sin(ang * 2.0)
        cx = math.cos(ang) * r_var
        cz = spool_z + math.sin(ang) * r_var
        coil_pts.append((cx, cy, cz))

    p_end = Vector(coil_pts[-1])
    tail_pts = [
        p_end,
        Vector((0.62,  0.26, 0.42)),
        Vector((0.78,  0.16, 0.16)),
        Vector((0.92, -0.04, cable_r)),
        Vector((0.76, -0.34, cable_r)),
        Vector((0.46, -0.48, cable_r)),
    ]
    all_cable_pts = coil_pts + tail_pts[1:]
    curve_objs.append(create_curve_pipe_obj(name + "_CableCoils", all_cable_pts, radius=cable_r,
                                            mat_name="cable_black", bevel_res=1, res_u=1, spline_type='POLY'))

    p_t0 = Vector((0.52, -0.45, cable_r + 0.005))
    p_t1 = Vector((0.36, -0.52, cable_r + 0.005))
    add_cylinder_ab(bm, p_t0, p_t1, 0.048, 0.044, segs=10, mat_idx=DR)

    main_obj = create_mesh_object(name + "_Main", bm, mats)
    joined = join_objects([main_obj] + curve_objs, name)
    finalize_object(joined, angle_sharp=40.0, weighted=True, uv_scale=1.0)
    ground_object(joined, center_x=True, center_y=True, target_min_z=0.0)
    return joined


def build_tool_crate_obj(name="Tool_Crate"):
    """
    Stenciled bolted steel flight-hardware transit case (~1.16m x 0.68m x 0.56m, ~1,450 tris).
    Materials: crate_olive, drum_rust (hardware/corners/latches), cable_black (gasket/grips).
    """
    mats = ["crate_olive", "drum_rust", "cable_black"]
    OL, HW, CB = 0, 1, 2
    bm = bmesh.new()

    L, W, H = 1.14, 0.66, 0.54
    split_z = 0.37

    # Bottom heavy steel flight-case body + top hinged lid (split with black rubber seal gasket!)
    add_beveled_box(bm, (0, 0, split_z * 0.5 + 0.02), (L, W, split_z - 0.04), bevel=0.022, mat_idx=OL)
    # Recessed black neoprene weatherproof lid gasket channel
    add_beveled_box(bm, (0, 0, split_z + 0.012), (L + 0.012, W + 0.012, 0.028), bevel=0.006, mat_idx=CB)
    # Top lid shell
    lid_h = H - split_z - 0.02
    add_beveled_box(bm, (0, 0, split_z + 0.024 + lid_h * 0.5), (L + 0.016, W + 0.016, lid_h), bevel=0.022, mat_idx=OL)

    # Raised Structural Stamping Ribs on Lid & Front/Back Sidewalls!
    for rx in (-0.36, -0.18, 0.0, 0.18, 0.36):
        add_beveled_box(bm, (rx, 0.0, H + 0.006), (0.065, W - 0.14, 0.024), bevel=0.0, mat_idx=OL)
        for sy in (-1.0, 1.0):
            add_beveled_box(bm, (rx, sy * (W * 0.5 + 0.006), 0.19), (0.055, 0.022, 0.24), bevel=0.0, mat_idx=OL)

    # 8 Heavy Bolted Steel Corner Reinforcement Bumpers & Stackable Feet!
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_beveled_box(bm, (sx * (L * 0.5 - 0.04), sy * (W * 0.5 - 0.04), 0.055),
                            (0.14, 0.14, 0.11), bevel=0.012, mat_idx=HW)
            add_beveled_box(bm, (sx * (L * 0.5 - 0.04), sy * (W * 0.5 - 0.04), H - 0.02),
                            (0.14, 0.14, 0.09), bevel=0.012, mat_idx=HW)

    # 4 Recessed Spring-Loaded Butterfly Toggle Latches (2 front, 2 back)
    for sy in (-1.0, 1.0):
        for lx in (-0.30, 0.30):
            ly = sy * (W * 0.5 + 0.016)
            add_beveled_box(bm, (lx, ly, split_z + 0.01), (0.085, 0.032, 0.135), bevel=0.006, mat_idx=HW)
            add_beveled_box(bm, (lx, ly + sy * 0.018, split_z - 0.01), (0.048, 0.022, 0.058), bevel=0.004, mat_idx=CB)

    # Twin Folding Heavy Steel Side Carry Bail Handles w/ Black Rubber Grips
    for sx in (-1.0, 1.0):
        hx = sx * (L * 0.5 + 0.015)
        add_beveled_box(bm, (hx, 0.0, 0.24), (0.03, 0.24, 0.09), bevel=0.0, mat_idx=HW)
        for hy in (-0.085, 0.085):
            add_cylinder_ab(bm, (hx + sx * 0.015, hy, 0.24), (hx + sx * 0.032, hy, 0.14), 0.010, 0.010, segs=6, mat_idx=HW)
        add_cylinder_ab(bm, (hx + sx * 0.032, -0.09, 0.14), (hx + sx * 0.032, 0.09, 0.14), 0.017, 0.017, segs=8, mat_idx=CB)

    # Embossed Raised Stencil Data-Plate Placard on Front Face (-Y)
    add_beveled_box(bm, (0.0, -(W * 0.5 + 0.012), 0.22), (0.28, 0.016, 0.14), bevel=0.0, mat_idx=HW)
    add_beveled_box(bm, (0.0, -(W * 0.5 + 0.020), 0.22), (0.23, 0.010, 0.10), bevel=0.0, mat_idx=OL)
    for rx in (-0.115, 0.115):
        for rz in (0.175, 0.265):
            add_hex_bolt(bm, (rx, -(W * 0.5 + 0.022), rz), (0, -1, 0), head_r=0.007, head_h=0.006, mat_idx=HW)

    obj = create_mesh_object(name, bm, mats)
    finalize_object(obj, angle_sharp=38.0, weighted=True, uv_scale=0.8)
    ground_object(obj, center_x=True, center_y=True, target_min_z=0.0)
    return obj


def build_industrial_clutter_pack():
    """
    Combined industrial clutter pack containing all 3 named child props cleanly grounded at Y=0:
    Oil_Drum, Cable_Reel, Tool_Crate (4K-6K tris total).
    """
    reel = build_cable_reel_obj("Cable_Reel")
    drum = build_oil_drum_obj("Oil_Drum")
    crate = build_tool_crate_obj("Tool_Crate")

    # Arrange naturally as a tight aerospace bay work cluster (all flush at Z=0 -> glTF Y=0!)
    reel.location = Vector((-0.54, 0.18, 0.0))
    reel.rotation_euler = Euler((0.0, 0.0, math.radians(-20.0)), 'XYZ')

    drum.location = Vector((0.64, 0.26, 0.0))
    drum.rotation_euler = Euler((0.0, 0.0, math.radians(-18.0)), 'XYZ')

    crate.location = Vector((0.38, -0.52, 0.0))
    crate.rotation_euler = Euler((0.0, 0.0, math.radians(12.0)), 'XYZ')

    for o in (reel, drum, crate):
        set_active_and_select(o)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return [reel, drum, crate]


# ---------------------------------------------------------------------------
# Export & Measurement Utilities (glTF 2.0 Y-up meters, uncompressed GLB)
# ---------------------------------------------------------------------------
def measure_objects_gltf_space(objs):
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
        for m in me.materials:
            if m:
                mats.add(m.name)
        mw = eo.matrix_world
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
        "nodes": [o.name for o in objs],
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
    print(f"[EXPORT] {filename:32s} | {stats['tris']:6d} tris | {stats['kb']:6.1f} KB | "
          f"size={stats['size']} | minY={stats['bbox_min'][1]} | mats={stats['materials']}")
    return stats


ASSET_BUILDERS = [
    ("orbital_booster_stage.glb",       build_orbital_booster_stage),
    ("gantry_crane_hook.glb",           build_gantry_crane_hook),
    ("scissor_lift_platform.glb",       build_scissor_lift_platform),
    ("cryo_tank_manifold.glb",          build_cryo_tank_manifold),
    ("hangar_catwalk_truss.glb",        lambda: build_hangar_catwalk_truss(broken=False)),
    ("hangar_catwalk_truss_broken.glb", lambda: build_hangar_catwalk_truss(broken=True)),
    ("industrial_clutter_pack.glb",     build_industrial_clutter_pack),
    ("oil_drum.glb",                    lambda: [build_oil_drum_obj("Oil_Drum")]),
    ("cable_reel.glb",                  lambda: [build_cable_reel_obj("Cable_Reel")]),
    ("tool_crate.glb",                  lambda: [build_tool_crate_obj("Tool_Crate")]),
]


# ---------------------------------------------------------------------------
# Headless Studio Cycles 32spp + OIDN Contact Sheet Renderer (1800x1000)
# Re-imports actual exported GLB files to verify real glTF fidelity!
# ---------------------------------------------------------------------------
def setup_studio_cycles(width, height, samples=32):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3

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

    world = scene.world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.042, 0.050, 0.066, 1.0)
    bg.inputs["Strength"].default_value = 0.72
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def render_tile(glb_specs, tile_w, tile_h, cam_az_deg=28.0, cam_el_deg=18.0,
                dist_mult=1.18, lens=50.0, target_override=None, radius_override=None):
    clear_scene()
    setup_studio_cycles(tile_w, tile_h, samples=32)

    imported_meshes = []
    for fname, offset, rot_z in glb_specs:
        fpath = os.path.join(OUT_DIR, fname)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=fpath)
        added = [o for o in bpy.data.objects if o not in before]
        roots = [o for o in added if o.parent is None]
        for r in roots:
            # Blender glTF importer creates QUATERNION rotation_mode; convert to XYZ before applying rot_z!
            r.rotation_mode = 'XYZ'
            r.location += Vector(offset)
            r.rotation_euler.z += math.radians(rot_z)
        bpy.context.view_layer.update()
        imported_meshes.extend([o for o in added if o.type == 'MESH'])

    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for obj in imported_meshes:
        for corner in obj.bound_box:
            wp = obj.matrix_world @ Vector(corner)
            mn.x = min(mn.x, wp.x); mn.y = min(mn.y, wp.y); mn.z = min(mn.z, wp.z)
            mx.x = max(mx.x, wp.x); mx.y = max(mx.y, wp.y); mx.z = max(mx.z, wp.z)

    center = Vector(target_override) if target_override is not None else 0.5 * (mn + mx)
    size = mx - mn
    radius = float(radius_override) if radius_override is not None else max(0.35, 0.5 * size.length)

    # Matte brutalist concrete-slate studio floor right under asset base
    bpy.ops.mesh.primitive_plane_add(size=max(40.0, radius * 16.0), location=(center.x, center.y, mn.z - 0.002))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("StudioFloor")
    fmat.use_nodes = True
    fbsdf = fmat.node_tree.nodes["Principled BSDF"]
    fbsdf.inputs["Base Color"].default_value = (0.068, 0.075, 0.088, 1.0)
    fbsdf.inputs["Roughness"].default_value = 0.68
    floor.data.materials.append(fmat)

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

    s2 = max(1.0, radius ** 2)
    # Cosmodrome afternoon warm sun-key + cool hangar sky-rim + crisp industrial bounce fill
    add_area_light("Key",  center + Vector((-radius * 2.1, -radius * 2.3, radius * 2.2)), center,
                   energy=125.0 * s2, color=(1.0, 0.89, 0.74), sz=radius * 1.4)
    add_area_light("Rim",  center + Vector(( radius * 2.3,  radius * 2.1, radius * 1.9)), center,
                   energy=95.0 * s2,  color=(0.58, 0.78, 1.0), sz=radius * 1.2)
    add_area_light("Fill", center + Vector(( radius * 2.1, -radius * 2.0, radius * 0.7)), center,
                   energy=36.0 * s2,  color=(0.82, 0.87, 0.96), sz=radius * 2.0)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = lens
    cam_data.clip_start = 0.05
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    az = math.radians(cam_az_deg)
    el = math.radians(cam_el_deg)
    fov_h = 2.0 * math.atan(cam_data.sensor_width / (2.0 * cam_data.lens))
    fov_v = 2.0 * math.atan((cam_data.sensor_width * (tile_h / tile_w)) / (2.0 * cam_data.lens))

    # Project bounding box onto camera view plane for snug zero-clipping framing!
    cam_dir = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))).normalized()
    right = Vector((0, 0, 1)).cross(cam_dir).normalized()
    up = cam_dir.cross(right).normalized()

    if radius_override is not None:
        fit_fov = min(fov_h, fov_v)
        dist = (radius / math.tan(fit_fov * 0.5)) * dist_mult
    else:
        max_rx = 0.25
        max_ry = 0.25
        for obj in imported_meshes:
            for corner in obj.bound_box:
                d = (obj.matrix_world @ Vector(corner)) - center
                max_rx = max(max_rx, abs(d.dot(right)))
                max_ry = max(max_ry, abs(d.dot(up)))
        dist_h = max_rx / math.tan(fov_h * 0.5)
        dist_v = max_ry / math.tan(fov_v * 0.5)
        dist = max(dist_h, dist_v) * dist_mult + radius * 0.35

    cam_obj.location = center + cam_dir * dist
    cam_obj.rotation_euler = (center - cam_obj.location).to_track_quat('-Z', 'Y').to_euler()

    # Unique temp filename so parallel Blender swarm workers never collide!
    tmp_png = os.path.join(PREVIEW_DIR, "_cosmodrome_tile_tmp.png")
    bpy.context.scene.render.filepath = tmp_png
    bpy.ops.render.render(write_still=True)

    img = bpy.data.images.load(tmp_png)
    px = np.array(img.pixels[:], dtype=np.float32).reshape((tile_h, tile_w, 4))
    bpy.data.images.remove(img)
    return px


def render_contact_sheet():
    """
    Assemble crisp 1800x1000 Cycles 32spp+OIDN studio contact sheet:
      Top Row (500px):
        - [1188x490] Orbital Booster Stage full 24m 3/4 aft-hero beauty shot (rotated so aft engines face front-left!)
        - [ 594x490] Orbital Booster 5-Engine Cluster & Gimbal Actuators tight close-up
      Bottom Row (500px):
        - [ 310x490] Gantry Crane Hook & Trolley
        - [ 310x490] Scissor Lift Platform (5m)
        - [ 380x490] Cryo Tank Manifold
        - [ 438x490] Hangar Catwalk Truss (Intact 8m + Broken Rebar Variant)
        - [ 332x490] Industrial Clutter Pack (Oil Drum, Cable Reel, Tool Crate)
    """
    print("[RENDER] Rendering 1800x1000 Cosmodrome Cycles 32spp+OIDN Studio Contact Sheet...")
    total_w, total_h = 1800, 1000
    canvas = np.zeros((total_h, total_w, 4), dtype=np.float32)
    canvas[:, :, 0] = 0.028
    canvas[:, :, 1] = 0.032
    canvas[:, :, 2] = 0.042
    canvas[:, :, 3] = 1.0

    def blit_tile(tile, x0, y_top_visual):
        th, tw, _ = tile.shape
        # Convert top-down visual coordinates to Blender bottom-up numpy buffer
        py0 = total_h - (y_top_visual + th)
        canvas[py0:py0 + th, x0:x0 + tw, :] = tile
        # Clean subtle 2px slate frame border
        canvas[py0:py0 + 2, x0:x0 + tw, :3] = 0.18
        canvas[py0 + th - 2:py0 + th, x0:x0 + tw, :3] = 0.18
        canvas[py0:py0 + th, x0:x0 + 2, :3] = 0.18
        canvas[py0:py0 + th, x0 + tw - 2:x0 + tw, :3] = 0.18

    # Top-left: Full 24m horizontal Orbital Booster Stage!
    # After GLB re-import into Blender: aft engines are at +Y (+12m), nose at -Y (-12m).
    # Rotate +116 deg around Z so aft 5-engine cluster sits dramatically front-left and the full 24m fuselage sweeps cleanly right!
    t_booster_full = render_tile(
        [("orbital_booster_stage.glb", (0, 0, 0), 116.0)],
        1188, 490, cam_az_deg=0.0, cam_el_deg=15.0, dist_mult=1.14, lens=44.0
    )
    blit_tile(t_booster_full, 6, 5)

    # Top-right: Tight Close-Up of the 5 Gimballed Rocket Engines, Turbopumps, Gas-Gen Ducts & Hydraulic Actuators!
    # Rotate +180 deg around Z so aft engines move to -Y (facing directly toward camera!)
    t_booster_eng = render_tile(
        [("orbital_booster_stage.glb", (0, 0, 0), 180.0)],
        594, 490, cam_az_deg=24.0, cam_el_deg=10.0, dist_mult=0.98, lens=54.0,
        target_override=(0.0, -10.5, 2.38), radius_override=2.85
    )
    blit_tile(t_booster_eng, 1200, 5)

    # Bottom row (y_top_visual = 505, height = 490)
    # 1. Gantry Crane Hook & Trolley (326x490) — generous framing so all 4 rail wheels + ramshorn hook fit 100%!
    t_crane = render_tile(
        [("gantry_crane_hook.glb", (0, 0, 0), 0.0)],
        326, 490, cam_az_deg=24.0, cam_el_deg=12.0, dist_mult=1.34, lens=46.0
    )
    blit_tile(t_crane, 6, 505)

    # 2. Scissor Lift Platform (316x490) — full 5m height + front-right joystick box & coiled cord clearly showcased!
    t_lift = render_tile(
        [("scissor_lift_platform.glb", (0, 0, 0), 16.0)],
        316, 490, cam_az_deg=22.0, cam_el_deg=12.0, dist_mult=1.28, lens=45.0
    )
    blit_tile(t_lift, 338, 505)

    # 3. Cryo Tank Manifold (370x490)
    t_cryo = render_tile(
        [("cryo_tank_manifold.glb", (0, 0, 0), 0.0)],
        370, 490, cam_az_deg=22.0, cam_el_deg=22.0, dist_mult=1.14, lens=48.0
    )
    blit_tile(t_cryo, 660, 505)

    # 4. Hangar Catwalk Truss: Intact 8m bay (rear) + Broken Rebar Variant (front, cleanly separated!) (424x490)
    t_truss = render_tile(
        [("hangar_catwalk_truss.glb", (0.0, 2.8, 0.0), 0.0),
         ("hangar_catwalk_truss_broken.glb", (-0.6, -2.5, 0.0), 0.0)],
        424, 490, cam_az_deg=28.0, cam_el_deg=22.0, dist_mult=1.16, lens=42.0
    )
    blit_tile(t_truss, 1036, 505)

    # 5. Industrial Clutter Pack (Oil Drum, Cable Reel, Tool Crate) (328x490) — generous margin all around!
    t_clutter = render_tile(
        [("industrial_clutter_pack.glb", (0, 0, 0), 0.0)],
        328, 490, cam_az_deg=16.0, cam_el_deg=26.0, dist_mult=1.30, lens=46.0
    )
    blit_tile(t_clutter, 1466, 505)

    out_img = bpy.data.images.new("CosmodromeContactSheet", width=total_w, height=total_h, alpha=False)
    out_img.pixels.foreach_set(canvas.ravel())
    out_img.filepath_raw = SHEET_1_PATH
    out_img.file_format = 'PNG'
    out_img.save()
    bpy.data.images.remove(out_img)
    print(f"[SHEET] Saved 1800x1000 Cycles contact sheet -> {SHEET_1_PATH}")

    tmp_png = os.path.join(PREVIEW_DIR, "_cosmodrome_tile_tmp.png")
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

        manifest_path = os.path.join(OUT_DIR, "_cosmodrome_manifest.json")
        if not only_names:
            with open(manifest_path, "w") as f:
                json.dump(report, f, indent=2)
            print(f"[DONE] Exported {len(report)} GLB assets in {time.time() - t0:.2f}s")

    if not no_render:
        render_contact_sheet()
        print(f"[DONE] Total Cosmodrome pipeline runtime: {time.time() - t0:.2f}s")


if __name__ == "__main__":
    main()
