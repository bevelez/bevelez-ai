#!/usr/bin/env python3
"""
Headless Blender 4.5 LTS Hero Craft Sculpting Pipeline
for Wave 3 3D Portfolio Games (bevelez-ai):
  - Beaufort 12: Stormfoil  -> hydrofoil_trimaran.glb
  - Aether Broadside        -> aether_frigate.glb
  - Thermosphere            -> orbital_reentry_capsule.glb
  - Hadal                   -> hadal_bathyscaphe.glb
  - Caldera 1200            -> caldera_rover.glb
  - The Flying Dutchman     -> cursed_galleon.glb

Sculpts, smooth-shades (Catmull-Clark Sub-D + Weighted Normals + clean UVs),
exports uncompressed binary glTF 2.0 (.glb, export_draco_mesh_compression_enable=False,
Y-up meters, base pivot flush at Y=0, forward -Z), and renders an 1800x1000
Cycles 32spp+OIDN studio contact sheet.

Coordinate convention (Blender Z-up -> glTF Y-up with export_yup=True):
  Blender +X -> glTF +X (Starboard / Right)
  Blender -X -> glTF -X (Port / Left)
  Blender +Y -> glTF -Z (Forward / Bow / Nose — standard Three.js -Z forward!)
  Blender -Y -> glTF +Z (Aft / Stern / Rear)
  Blender +Z -> glTF +Y (Up, base flush at Y=0.000)

Run headless:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_wave3_assets.py \
      -- [--only trimaran,frigate,capsule,sub,rover,galleon] [--no-render] [--render-only] [--samples 32]
"""

import os
import sys
import math
import time
import json
import struct
import random

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion

# ==============================================================================
# CONFIGURATION & PATHS
# ==============================================================================
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS_DIR = os.path.join(REPO_ROOT, "assets", "wave3-v2", "models")
PREVIEW_DIR = (
    "/Users/brandonvelez/.gemini/antigravity/brain/"
    "daf184d4-7358-487f-a84f-b5ac49e6d1dd/screenshots_blender"
)
SHEET_PATH = os.path.join(PREVIEW_DIR, "wave3_sheet_1.png")

os.makedirs(OUT_MODELS_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {
        "only": None,
        "no_render": False,
        "render_only": False,
        "samples": 32,
    }
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--only" and i + 1 < len(argv):
            opts["only"] = set(x.strip() for x in argv[i + 1].split(",") if x.strip())
            i += 2
        elif a == "--no-render":
            opts["no_render"] = True
            i += 1
        elif a == "--render-only":
            opts["render_only"] = True
            i += 1
        elif a == "--samples" and i + 1 < len(argv):
            opts["samples"] = int(argv[i + 1])
            i += 2
        else:
            i += 1
    return opts


# ==============================================================================
# SCENE, MATERIAL & MESH UTILITIES (Blender 4.5 LTS Safe)
# ==============================================================================
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for coll in (
        bpy.data.objects,
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.curves,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.images,
    ):
        for item in list(coll):
            coll.remove(item, do_unlink=True)


def get_or_create_material(
    name,
    base_color=(0.6, 0.6, 0.6, 1.0),
    metallic=0.0,
    roughness=0.5,
    specular=0.5,
    emission_color=None,
    emission_strength=0.0,
    double_sided=False,
    coat_weight=0.0,
    coat_roughness=0.1,
    alpha=1.0,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if alpha < 0.999 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission_color is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission_color
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def smooth_step(t):
    t = clamp(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def create_mesh_object(name, bm, materials=None, collection=None):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if collection is None:
        bpy.context.scene.collection.objects.link(obj)
    else:
        collection.objects.link(obj)
    if materials:
        for m in materials:
            obj.data.materials.append(m)
    return obj


def mark_sharp_by_angle(bm, angle_deg=42.0):
    thresh = math.radians(angle_deg)
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2:
            ang = e.calc_face_angle(0.0)
            e.smooth = ang < thresh
        else:
            e.smooth = True


def apply_weighted_normals(obj, keep_sharp=True, weight=50):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mod = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    mod.keep_sharp = keep_sharp
    mod.weight = weight
    mod.mode = "FACE_AREA"
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)


def apply_all_modifiers(obj):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)


def join_objects(objs, name):
    objs = [o for o in objs if o is not None and o.type == "MESH"]
    assert len(objs) > 0
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    joined.select_set(False)
    return joined


def box_uv_continuous_bmesh(bm, scale=0.35, faces=None):
    uv_layer = bm.loops.layers.uv.verify()
    target_faces = bm.faces if faces is None else faces
    for f in target_faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        us, vs = [], []
        for l in f.loops:
            co = l.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            us.append(u)
            vs.append(v)
        ou, ov = math.floor(min(us)), math.floor(min(vs))
        for l, u, v in zip(f.loops, us, vs):
            l[uv_layer].uv = (u - ou, v - ov)


def ensure_box_uvs_on_object(obj, scale=0.35, preserve_existing=True):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        if preserve_existing:
            has_uv = any(
                abs(l[uv_layer].uv.x) > 1e-6 or abs(l[uv_layer].uv.y) > 1e-6
                for l in f.loops
            )
            if has_uv:
                continue
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        us, vs = [], []
        for l in f.loops:
            co = l.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            us.append(u)
            vs.append(v)
        ou, ov = math.floor(min(us)), math.floor(min(vs))
        for l, u, v in zip(f.loops, us, vs):
            l[uv_layer].uv = (u - ou, v - ov)
    bm.to_mesh(obj.data)
    bm.free()


def finalize_bmesh_object(name, bm, materials, sharp_deg=44.0, uv_scale=0.35, apply_wn=True, recalc_normals=True):
    if recalc_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=sharp_deg)
    obj = create_mesh_object(name, bm, materials)
    ensure_box_uvs_on_object(obj, scale=uv_scale, preserve_existing=True)
    if apply_wn:
        apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return obj


def finalize_subd_mesh(
    name,
    bm,
    materials,
    mirror_x=True,
    subsurf_levels=1,
    angle_sharp_deg=52.0,
    apply_wn=True,
    remove_doubles=0.0008,
    uv_scale=0.35,
):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=remove_doubles)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    obj = create_mesh_object(name, bm, materials)

    if mirror_x:
        m_mir = obj.modifiers.new("MirrorX", "MIRROR")
        m_mir.use_axis = (True, False, False)
        m_mir.use_clip = True
        m_mir.merge_threshold = 0.0025

    if subsurf_levels > 0:
        m_sub = obj.modifiers.new("Subsurf", "SUBSURF")
        m_sub.subdivision_type = "CATMULL_CLARK"
        m_sub.levels = subsurf_levels
        m_sub.render_levels = subsurf_levels
        m_sub.boundary_smooth = "PRESERVE_CORNERS"

    apply_all_modifiers(obj)

    bm2 = bmesh.new()
    bm2.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
    mark_sharp_by_angle(bm2, angle_deg=angle_sharp_deg)
    bm2.to_mesh(obj.data)
    bm2.free()

    ensure_box_uvs_on_object(obj, scale=uv_scale, preserve_existing=True)
    if apply_wn:
        apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return obj


def ground_objects_to_z0(objs):
    """Shift root objects in Z so the combined world-space minimum Z sits exactly at 0.000."""
    bpy.context.view_layer.update()
    min_z = 1e9
    for o in objs:
        if o.type != "MESH":
            continue
        for c in o.bound_box:
            wp = o.matrix_world @ Vector(c)
            if wp.z < min_z:
                min_z = wp.z
    if abs(min_z) > 1e-6 and min_z < 1e8:
        roots = [o for o in objs if o.parent is None]
        for r in roots:
            r.location.z -= min_z
        bpy.context.view_layer.update()
        # Bake root translation into mesh vertices if root has no children or adjust child offsets cleanly
        for r in roots:
            dz = r.location.z
            if abs(dz) > 1e-6:
                for ch in list(r.children):
                    ch.location.z += dz
                if r.type == "MESH":
                    for v in r.data.vertices:
                        v.co.z += dz
                    r.data.update()
                r.location.z = 0.0
        bpy.context.view_layer.update()


# ==============================================================================
# PROCEDURAL BMESH PRIMITIVE & SCULPTING HELPERS
# ==============================================================================
def compute_parallel_frames(points, initial_up=None):
    n = len(points)
    pts = [Vector(p) for p in points]
    tangents = []
    for i in range(n):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[i + 1] - pts[i - 1]
        if t.length < 1e-7:
            t = Vector((0, 0, 1))
        tangents.append(t.normalized())

    if initial_up is None:
        ref = Vector((0, 0, 1)) if abs(tangents[0].z) < 0.92 else Vector((1, 0, 0))
        right = tangents[0].cross(ref).normalized()
        up = right.cross(tangents[0]).normalized()
    else:
        up = (Vector(initial_up) - tangents[0] * Vector(initial_up).dot(tangents[0]))
        if up.length < 1e-6:
            ref = Vector((1, 0, 0)) if abs(tangents[0].x) < 0.9 else Vector((0, 1, 0))
            up = tangents[0].cross(ref)
        up.normalize()
        right = tangents[0].cross(up).normalized()

    frames = [(pts[0], right, up, 0.0)]
    for i in range(1, n):
        t_prev = tangents[i - 1]
        t_curr = tangents[i]
        axis = t_prev.cross(t_curr)
        if axis.length > 1e-6:
            angle = math.acos(clamp(t_prev.dot(t_curr), -1.0, 1.0))
            rot = Quaternion(axis.normalized(), angle)
            up = (rot @ up).normalized()
        up = (up - t_curr * up.dot(t_curr)).normalized()
        right = t_curr.cross(up).normalized()
        frames.append((pts[i], right, up, i / max(1, n - 1)))
    return frames


def add_loft_tube(
    bm,
    frames,
    profile_fn,
    mat_idx=0,
    cap_start=False,
    cap_end=False,
    closed_profile=True,
    smooth_ring=True,
    v_scale=1.0,
    u_scale=1.0,
):
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    for p, right, up, u in frames:
        prof = profile_fn(u)
        ring = []
        for px, py in prof:
            v = bm.verts.new(p + right * px + up * py)
            ring.append(v)
        rings.append(ring)

    n_rings = len(rings)
    m = len(rings[0])
    n_segs = m if closed_profile else m - 1

    created_faces = []
    for r_i in range(n_rings - 1):
        r0 = rings[r_i]
        r1 = rings[r_i + 1]
        v0_uv = (r_i / max(1, n_rings - 1)) * v_scale
        v1_uv = ((r_i + 1) / max(1, n_rings - 1)) * v_scale
        for s_i in range(n_segs):
            s_next = (s_i + 1) % m
            try:
                f = bm.faces.new((r0[s_i], r0[s_next], r1[s_next], r1[s_i]))
            except ValueError:
                continue
            f.material_index = mat_idx
            f.smooth = smooth_ring
            u0 = (s_i / max(1, n_segs)) * u_scale
            u1 = ((s_i + 1) / max(1, n_segs)) * u_scale
            for l, uv in zip(f.loops, ((u0, v0_uv), (u1, v0_uv), (u1, v1_uv), (u0, v1_uv))):
                l[uv_layer].uv = uv
            created_faces.append(f)

    if cap_start and closed_profile and len(rings[0]) >= 3:
        try:
            f = bm.faces.new(list(reversed(rings[0])))
            f.material_index = mat_idx
            f.smooth = False
            created_faces.append(f)
        except ValueError:
            pass
    if cap_end and closed_profile and len(rings[-1]) >= 3:
        try:
            f = bm.faces.new(rings[-1])
            f.material_index = mat_idx
            f.smooth = False
            created_faces.append(f)
        except ValueError:
            pass
    return rings, created_faces


def add_tube_curve(bm, points, radius, segs=10, mat_idx=0, cap_start=True, cap_end=True, radius_end=None):
    frames = compute_parallel_frames(points)
    r1 = radius if radius_end is None else radius_end

    def prof(u):
        r = lerp(radius, r1, u)
        return [
            (r * math.cos(2.0 * math.pi * k / segs), r * math.sin(2.0 * math.pi * k / segs))
            for k in range(segs)
        ]

    return add_loft_tube(
        bm,
        frames,
        prof,
        mat_idx=mat_idx,
        cap_start=cap_start,
        cap_end=cap_end,
        closed_profile=True,
        smooth_ring=True,
    )


def add_cylinder_strut(bm, p0, p1, r0, r1=None, segs=10, mat_idx=0, cap_start=True, cap_end=True):
    p0 = Vector(p0)
    p1 = Vector(p1)
    if (p1 - p0).length < 1e-5:
        return None
    return add_tube_curve(
        bm,
        [p0, p1],
        r0,
        segs=segs,
        mat_idx=mat_idx,
        cap_start=cap_start,
        cap_end=cap_end,
        radius_end=r0 if r1 is None else r1,
    )


def add_lathe(bm, profile_rz, segs=24, axis="Z", center=(0, 0, 0), mat_idx=0, smooth=True, close_profile=False):
    uv_layer = bm.loops.layers.uv.verify()
    cx, cy, cz = center
    rings = []
    n_p = len(profile_rz)
    for k in range(segs):
        ang = 2.0 * math.pi * k / segs
        ca, sa = math.cos(ang), math.sin(ang)
        ring = []
        for r, h in profile_rz:
            if axis == "X":
                v = bm.verts.new((cx + h, cy + r * ca, cz + r * sa))
            elif axis == "Y":
                v = bm.verts.new((cx + r * ca, cy + h, cz + r * sa))
            else:
                v = bm.verts.new((cx + r * ca, cy + r * sa, cz + h))
            ring.append(v)
        rings.append(ring)

    n_step = n_p if close_profile else n_p - 1
    faces = []
    for k in range(segs):
        r0 = rings[k]
        r1 = rings[(k + 1) % segs]
        u0 = k / segs
        u1 = (k + 1) / segs
        for p in range(n_step):
            p_next = (p + 1) % n_p
            v0 = p / max(1, n_step)
            v1 = (p + 1) / max(1, n_step)
            try:
                f = bm.faces.new((r0[p], r1[p], r1[p_next], r0[p_next]))
            except ValueError:
                continue
            f.material_index = mat_idx
            f.smooth = smooth
            for l, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                l[uv_layer].uv = uv
            faces.append(f)
    return rings, faces


def add_beveled_box(bm, center, size, bevel_w=0.015, bevel_segs=1, mat_idx=0, rot_euler=(0, 0, 0)):
    sx, sy, sz = size
    m_rot = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    m_trans = Matrix.Translation(Vector(center))
    m_scale = Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=m_trans @ m_rot @ m_scale)
    verts = res["verts"]
    vset = set(verts)
    edges = [e for e in bm.edges if e.verts[0] in vset and e.verts[1] in vset]
    faces = [f for f in bm.faces if all(v in vset for v in f.verts)]
    for f in faces:
        f.material_index = mat_idx
        f.smooth = True

    if bevel_w > 0.0:
        max_b = min(sx, sy, sz) * 0.36
        bw = min(bevel_w, max_b)
        bev = bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bw,
            offset_type="OFFSET",
            segments=bevel_segs,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
        for f in bev["faces"]:
            f.material_index = mat_idx
            f.smooth = True
        all_v = vset.union(set(bev["verts"]))
        all_f = [f for f in bm.faces if all(v in all_v for v in f.verts)]
    else:
        all_f = faces

    box_uv_continuous_bmesh(bm, scale=0.45, faces=all_f)
    return all_f


def add_uv_sphere(bm, center, radius, u_segs=18, v_segs=12, mat_idx=0, scale=(1, 1, 1)):
    m = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    res = bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius, matrix=m)
    vset = set(res["verts"])
    faces = [f for f in bm.faces if all(v in vset for v in f.verts)]
    for f in faces:
        f.material_index = mat_idx
        f.smooth = True
    box_uv_continuous_bmesh(bm, scale=0.45, faces=faces)
    return faces


def add_lofted_sections(bm, sections, mat_idx=0, mat_fn=None, cap_start=True, cap_end=True, closed_ring=True, smooth=True):
    """
    Loft arbitrary 3D vertex rings `sections[i] = [Vector, ...]`.
    All sections must have identical point count.
    Optional `mat_fn(ring_idx, seg_idx)` overrides per-face material index.
    """
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    for sec in sections:
        rings.append([bm.verts.new(Vector(p)) for p in sec])

    n_rings = len(rings)
    m = len(rings[0])
    n_segs = m if closed_ring else m - 1
    faces = []

    for r_i in range(n_rings - 1):
        r0 = rings[r_i]
        r1 = rings[r_i + 1]
        v0 = r_i / max(1, n_rings - 1)
        v1 = (r_i + 1) / max(1, n_rings - 1)
        for s_i in range(n_segs):
            s_next = (s_i + 1) % m
            try:
                f = bm.faces.new((r0[s_i], r0[s_next], r1[s_next], r1[s_i]))
            except ValueError:
                continue
            f.material_index = mat_fn(r_i, s_i) if mat_fn is not None else mat_idx
            f.smooth = smooth
            u0 = s_i / max(1, n_segs)
            u1 = (s_i + 1) / max(1, n_segs)
            for l, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                l[uv_layer].uv = uv
            faces.append(f)

    if cap_start and closed_ring and m >= 3:
        try:
            f = bm.faces.new(list(reversed(rings[0])))
            f.material_index = mat_idx
            f.smooth = False
            faces.append(f)
        except ValueError:
            pass
    if cap_end and closed_ring and m >= 3:
        try:
            f = bm.faces.new(rings[-1])
            f.material_index = mat_idx
            f.smooth = False
            faces.append(f)
        except ValueError:
            pass
    return rings, faces


def naca_airfoil_points(chord, thickness_ratio=0.16, camber=0.04, n_half=7):
    """
    Return closed 2D airfoil loop [(y_along_chord, x_thickness), ...]
    with leading edge at y = +0.35*chord and trailing edge at y = -0.65*chord.
    """
    pts_top = []
    pts_bot = []
    for k in range(n_half + 1):
        # Cosine spacing for crisp leading edge!
        beta = math.pi * k / n_half
        xc = 0.5 * (1.0 - math.cos(beta))  # 0 (LE) -> 1 (TE)
        yt = 5.0 * thickness_ratio * (
            0.2969 * math.sqrt(max(0.0, xc))
            - 0.1260 * xc
            - 0.3516 * xc * xc
            + 0.2843 * xc ** 3
            - 0.1015 * xc ** 4
        )
        # Parabolic camber line peaking at xc = 0.4
        yc = camber * 4.0 * xc * (1.0 - xc)
        y_local = (0.35 - xc) * chord
        pts_top.append((y_local, (yc + yt) * chord))
        if 0 < k < n_half:
            pts_bot.append((y_local, (yc - yt) * chord))
    pts_bot.reverse()
    return pts_top + pts_bot


# ==============================================================================
# GLB EXPORT & BINARY GLTF 2.0 VERIFIER
# ==============================================================================
def export_glb(objs, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=False,
    )
    bpy.ops.object.select_all(action="DESELECT")


def inspect_glb(filepath):
    with open(filepath, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        assert chunk_type == b"JSON"
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))

    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    accessors = gltf.get("accessors", [])
    materials = [m["name"] for m in gltf.get("materials", [])]

    parent_map = {}
    for ni, nd in enumerate(nodes):
        for ci in nd.get("children", []):
            parent_map[ci] = ni

    def node_world_matrix(ni):
        nd = nodes[ni]
        if "matrix" in nd:
            m = Matrix([nd["matrix"][0:4], nd["matrix"][4:8], nd["matrix"][8:12], nd["matrix"][12:16]]).transposed()
        else:
            t = Vector(nd.get("translation", [0, 0, 0]))
            q = nd.get("rotation", [0, 0, 0, 1])
            rot = Quaternion((q[3], q[0], q[1], q[2])).to_matrix().to_4x4()
            s = nd.get("scale", [1, 1, 1])
            sc = Matrix.Diagonal((s[0], s[1], s[2], 1.0))
            m = Matrix.Translation(t) @ rot @ sc
        if ni in parent_map:
            return node_world_matrix(parent_map[ni]) @ m
        return m

    total_tris = 0
    has_uv = True
    bmin = Vector((1e9, 1e9, 1e9))
    bmax = Vector((-1e9, -1e9, -1e9))
    node_info = []

    for ni, nd in enumerate(nodes):
        wm = node_world_matrix(ni)
        node_info.append({
            "name": nd.get("name", f"node_{ni}"),
            "translation": [round(x, 4) for x in nd.get("translation", [0, 0, 0])],
            "children": [nodes[c].get("name") for c in nd.get("children", [])],
        })
        if "mesh" in nd:
            mesh = meshes[nd["mesh"]]
            for prim in mesh.get("primitives", []):
                attrs = prim.get("attributes", {})
                if "TEXCOORD_0" not in attrs:
                    has_uv = False
                if "indices" in prim:
                    total_tris += accessors[prim["indices"]]["count"] // 3
                else:
                    total_tris += accessors[attrs["POSITION"]]["count"] // 3
                pos_acc = accessors[attrs["POSITION"]]
                if "min" in pos_acc and "max" in pos_acc:
                    pmin = pos_acc["min"]
                    pmax = pos_acc["max"]
                    for cx in (pmin[0], pmax[0]):
                        for cy in (pmin[1], pmax[1]):
                            for cz in (pmin[2], pmax[2]):
                                wp = wm @ Vector((cx, cy, cz))
                                for k in range(3):
                                    bmin[k] = min(bmin[k], wp[k])
                                    bmax[k] = max(bmax[k], wp[k])

    return {
        "file": os.path.basename(filepath),
        "bytes": os.path.getsize(filepath),
        "tris": total_tris,
        "has_uv": has_uv,
        "bbox_min": [round(v, 3) for v in bmin],
        "bbox_max": [round(v, 3) for v in bmax],
        "size": [round(bmax[k] - bmin[k], 3) for k in range(3)],
        "materials": materials,
        "nodes": [n["name"] for n in node_info],
        "node_details": node_info,
        "draco": "KHR_draco_mesh_compression" in gltf.get("extensionsUsed", []),
    }


# ==============================================================================
# ASSET 1: HYDROFOIL TRIMARAN (Beaufort 12: Stormfoil)
# Materials: hull_carbon, hull_accent_teal, foil_carbon, wing_sail, cockpit_trim
# ==============================================================================
def build_hydrofoil_trimaran():
    mat_hull = get_or_create_material(
        "hull_carbon",
        base_color=(0.044, 0.052, 0.064, 1.0),
        metallic=0.26,
        roughness=0.24,
        coat_weight=0.72,
        coat_roughness=0.06,
    )
    mat_teal = get_or_create_material(
        "hull_accent_teal",
        base_color=(0.025, 0.56, 0.62, 1.0),
        metallic=0.18,
        roughness=0.18,
        coat_weight=0.85,
        coat_roughness=0.04,
    )
    mat_foil = get_or_create_material(
        "foil_carbon",
        base_color=(0.028, 0.032, 0.040, 1.0),
        metallic=0.42,
        roughness=0.18,
        coat_weight=0.55,
        coat_roughness=0.07,
    )
    mat_sail = get_or_create_material(
        "wing_sail",
        base_color=(0.84, 0.89, 0.92, 1.0),
        metallic=0.04,
        roughness=0.28,
        coat_weight=0.28,
        coat_roughness=0.12,
    )
    mat_cockpit = get_or_create_material(
        "cockpit_trim",
        base_color=(0.14, 0.16, 0.20, 1.0),
        metallic=0.58,
        roughness=0.34,
    )
    mats = [mat_hull, mat_teal, mat_foil, mat_sail, mat_cockpit]
    # indices: 0=hull_carbon, 1=hull_accent_teal, 2=foil_carbon, 3=wing_sail, 4=cockpit_trim

    # --- PART A: SUB-D WAVE-PIERCING CENTRAL HULL & TWIN OUTRIGGER AMAS ---
    bm_hulls = bmesh.new()

    # Central hull elevated in flying-foil stance (keel at z=1.42, deck at z=2.42, length 14.2m!)
    hull_stations = [
        # (y_keel, y_deck, half_beam, z_keel, z_chine, z_deck, deck_crown)
        (-6.85, -6.78, 0.56, 1.62, 1.84, 2.26, 0.05),
        (-5.60, -5.52, 0.78, 1.52, 1.82, 2.34, 0.08),
        (-4.00, -3.92, 1.02, 1.44, 1.79, 2.42, 0.11),
        (-2.10, -2.06, 1.14, 1.40, 1.77, 2.48, 0.13),
        (-0.20, -0.20, 1.16, 1.38, 1.76, 2.52, 0.15),
        ( 1.60,  1.56, 1.02, 1.39, 1.77, 2.50, 0.14),
        ( 3.40,  3.28, 0.74, 1.41, 1.79, 2.42, 0.11),
        ( 5.00,  4.80, 0.42, 1.45, 1.81, 2.32, 0.08),
        ( 6.25,  5.92, 0.16, 1.50, 1.82, 2.20, 0.04),
        ( 7.15,  6.62, 0.024, 1.56, 1.83, 2.10, 0.01),  # Razor reverse dreadnought bow!
    ]

    def make_hull_ring(st):
        yk, yd, hb, zk, zc, zd, crown = st
        pts_half = [
            (0.0,       yk,                 zk),
            (hb * 0.44, lerp(yk, yd, 0.18), lerp(zk, zc, 0.36)),
            (hb * 0.92, lerp(yk, yd, 0.48), zc),
            (hb * 1.02, lerp(yk, yd, 0.74), lerp(zc, zd, 0.52)),
            (hb * 0.94, lerp(yk, yd, 0.92), zd - 0.04),
            (hb * 0.62, yd,                 zd + crown * 0.65),
            (0.0,       yd,                 zd + crown),
        ]
        ring = [Vector(p) for p in pts_half]
        for p in reversed(pts_half[1:-1]):
            ring.append(Vector((-p[0], p[1], p[2])))
        return ring

    hull_secs = [make_hull_ring(st) for st in hull_stations]

    def hull_mat_fn(r_i, s_i):
        if s_i in (3, 8) and 1 <= r_i <= 7:
            return 1
        if r_i >= 7 and s_i in (2, 3, 4, 7, 8, 9):
            return 1
        return 0

    add_lofted_sections(bm_hulls, hull_secs, mat_idx=0, mat_fn=hull_mat_fn, cap_start=True, cap_end=True)

    # Twin Sleek Wave-Piercing Outrigger Amas at x = +-3.80m
    ama_x = 3.80
    ama_stations = [
        (-5.45, -5.38, 0.20, 1.48, 1.70, 2.04),
        (-3.70, -3.62, 0.38, 1.38, 1.68, 2.16),
        (-1.50, -1.46, 0.48, 1.32, 1.66, 2.22),
        ( 0.85,  0.82, 0.50, 1.32, 1.67, 2.24),
        ( 2.95,  2.84, 0.38, 1.36, 1.70, 2.16),
        ( 4.75,  4.52, 0.20, 1.42, 1.72, 2.04),
        ( 5.95,  5.52, 0.02, 1.50, 1.74, 1.92),
    ]
    for sx in (-1, 1):
        ama_secs = []
        for yk, yd, hb, zk, zc, zd in ama_stations:
            pts_h = [
                (0.0,       yk,                 zk),
                (hb * 0.86, lerp(yk, yd, 0.42), zc),
                (hb * 1.00, lerp(yk, yd, 0.74), lerp(zc, zd, 0.56)),
                (hb * 0.62, yd,                 zd - 0.02),
                (0.0,       yd,                 zd + 0.07),
            ]
            ring = [Vector((sx * ama_x + p[0], p[1], p[2])) for p in pts_h]
            for p in reversed(pts_h[1:-1]):
                ring.append(Vector((sx * ama_x - p[0], p[1], p[2])))
            ama_secs.append(ring)

        def ama_mat_fn(r_i, s_i):
            if r_i >= 4 and s_i in (1, 2, 5, 6):
                return 1
            if s_i in (2, 5) and 1 <= r_i <= 4:
                return 1
            return 0

        add_lofted_sections(bm_hulls, ama_secs, mat_idx=0, mat_fn=ama_mat_fn, cap_start=True, cap_end=True)

    obj_hulls = finalize_subd_mesh(
        "Trimaran_Hulls", bm_hulls, mats, mirror_x=False, subsurf_levels=1, angle_sharp_deg=48.0, uv_scale=0.25
    )

    # --- PART B: CROSSBEAMS, FOILS, WING SAIL, COCKPITS & RIGGING ---
    bm = bmesh.new()

    # Carbon Bow Prodder + Bobstay Strut
    add_cylinder_strut(bm, (0.0, 5.95, 2.18), (0.0, 8.35, 2.34), 0.075, 0.038, segs=10, mat_idx=2)
    add_cylinder_strut(bm, (0.0, 6.95, 1.66), (0.0, 8.22, 2.28), 0.020, 0.016, segs=6, mat_idx=4)

    # Sculpted Recessed Dual-Cockpit Coaming, Windscreens, Twin Helm Wheels & Grinder Pedestals
    for sx in (-1, 1):
        coam_pts = [
            Vector((sx * 0.60, -4.80, 2.38)),
            Vector((sx * 0.74, -3.45, 2.52)),
            Vector((sx * 0.78, -1.95, 2.60)),
            Vector((sx * 0.60, -0.70, 2.64)),
            Vector((sx * 0.34, -0.15, 2.58)),
        ]
        c_frames = compute_parallel_frames(coam_pts, initial_up=Vector((0, 0, 1)))
        add_loft_tube(
            bm, c_frames,
            lambda u: [
                (-0.09 * (1.0 - 0.3 * u), -0.12),
                ( 0.10 * (1.0 - 0.25 * u), -0.12),
                ( 0.07 * (1.0 - 0.25 * u),  0.17 + 0.09 * math.sin(u * math.pi)),
                (-0.06 * (1.0 - 0.3 * u),  0.14 + 0.07 * math.sin(u * math.pi)),
            ],
            mat_idx=4, cap_start=True, cap_end=True,
        )
        # Forward tinted aero cockpit windscreen visor cowl!
        add_beveled_box(
            bm, (sx * 0.44, -0.68, 2.66), (0.42, 0.56, 0.09), bevel_w=0.02, mat_idx=1,
            rot_euler=(math.radians(24.0), sx * math.radians(-10.0), sx * math.radians(12.0))
        )
        # Cockpit trench floor & twin carbon steering helm wheels
        add_beveled_box(bm, (sx * 0.38, -2.75, 2.34), (0.36, 3.30, 0.08), bevel_w=0.015, mat_idx=4)
        add_cylinder_strut(bm, (sx * 0.40, -3.72, 2.38), (sx * 0.40, -3.60, 2.86), 0.048, 0.034, segs=8, mat_idx=4)
        w_center = Vector((sx * 0.40, -3.52, 2.90))
        w_ring = [
            w_center + Vector((0.22 * math.cos(2 * math.pi * k / 14), 0.0, 0.22 * math.sin(2 * math.pi * k / 14)))
            for k in range(15)
        ]
        add_tube_curve(bm, w_ring, 0.017, segs=6, mat_idx=2, cap_start=False, cap_end=False)
        for sp in range(3):
            ang = sp * 2.0 * math.pi / 3.0
            add_cylinder_strut(
                bm, w_center, w_center + Vector((0.21 * math.cos(ang), 0.0, 0.21 * math.sin(ang))),
                0.011, 0.009, segs=6, mat_idx=4
            )
        # Grinder winch pedestals
        for wy in (-2.48, -1.62):
            add_cylinder_strut(bm, (sx * 0.36, wy, 2.38), (sx * 0.36, wy, 2.66), 0.092, 0.080, segs=10, mat_idx=4)
            add_cylinder_strut(bm, (sx * 0.36, wy, 2.66), (sx * 0.36, wy, 2.74), 0.10, 0.088, segs=10, mat_idx=1)

    add_beveled_box(bm, (0.0, -2.50, 2.54), (0.26, 3.85, 0.22), bevel_w=0.04, mat_idx=0)
    add_beveled_box(bm, (0.0, -4.85, 2.44), (1.45, 0.12, 0.09), bevel_w=0.015, mat_idx=4)

    # Swept Gull-Wing Composite Crossbeams (Forward & Aft Aka) + Smooth Aero Wing-Deck Trampolines!
    for y_root, y_ama, z_arch, chord_root, chord_tip in (
        ( 2.05,  1.35, 2.68, 0.78, 0.50),
        (-2.95, -3.20, 2.52, 0.62, 0.42),
    ):
        beam_pts = []
        n_b = 15
        for k in range(n_b):
            t = (k / (n_b - 1)) * 2.0 - 1.0
            at = abs(t)
            xx = t * ama_x
            yy = lerp(y_root, y_ama, smooth_step(at))
            zz = lerp(z_arch, 2.10, at * at) + 0.18 * (1.0 - at * at)
            beam_pts.append(Vector((xx, yy, zz)))
        b_frames = compute_parallel_frames(beam_pts, initial_up=Vector((0, 0, 1)))

        def beam_prof(u):
            at = abs(u * 2.0 - 1.0)
            ch = lerp(chord_root, chord_tip, at)
            th = lerp(0.16, 0.105, at)
            return [
                ( ch * 0.50,  0.0),
                ( ch * 0.25,  th),
                (-ch * 0.20,  th * 0.88),
                (-ch * 0.50,  0.02),
                (-ch * 0.20, -th * 0.72),
                ( ch * 0.25, -th * 0.80),
            ]

        add_loft_tube(bm, b_frames, beam_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)

    # Sleek Continuous Tensioned Aero Mesh-Trampoline Wing Panels & Compression Struts!
    for sx in (-1, 1):
        add_cylinder_strut(bm, (sx * 0.90, 3.95, 2.34), (sx * (ama_x - 0.18), 1.45, 2.12), 0.048, 0.040, segs=8, mat_idx=2)
        add_cylinder_strut(bm, (sx * 0.92, -4.95, 2.28), (sx * (ama_x - 0.18), -3.20, 2.10), 0.042, 0.036, segs=8, mat_idx=2)
        # Continuous slim recessed carbon mesh trampoline sheet spanning between forward & aft beams!
        tramp_secs = []
        for tx_f in (0.95, 2.35, ama_x - 0.22):
            tz = lerp(2.42, 2.04, (tx_f - 0.95) / (ama_x - 1.17))
            yf = lerp(1.85, 1.32, (tx_f - 0.95) / (ama_x - 1.17))
            ya = lerp(-2.85, -3.12, (tx_f - 0.95) / (ama_x - 1.17))
            tramp_secs.append([
                Vector((sx * tx_f, yf, tz + 0.015)),
                Vector((sx * tx_f, ya, tz + 0.015)),
                Vector((sx * tx_f, ya, tz - 0.015)),
                Vector((sx * tx_f, yf, tz - 0.015)),
            ])
        if sx < 0:
            tramp_secs.reverse()
        add_lofted_sections(bm, tramp_secs, mat_idx=4, cap_start=True, cap_end=True, smooth=False)

    # BOLD SWEPT CANTED AC75/ULTIM CARBON T-FOIL HYDROFOILS & HYDRAULIC CANT RAMS (Base at Z=0.00!)
    for sx in (-1, 1):
        # Armored foil-case housing & hydraulic canting actuator ram atop ama deck!
        add_beveled_box(bm, (sx * ama_x, 0.88, 2.26), (0.36, 0.88, 0.22), bevel_w=0.04, mat_idx=4)
        add_cylinder_strut(bm, (sx * (ama_x - 0.32), 0.88, 2.24), (sx * (ama_x + 0.35), 0.88, 2.08), 0.042, 0.036, segs=8, mat_idx=1)

        # Swept Canted J/T-Foil Carbon Arm diving gracefully to Z=0.08
        foil_arm_pts = [
            Vector((sx * (ama_x - 0.05), 0.92, 2.04)),
            Vector((sx * (ama_x + 0.65), 0.84, 1.66)),
            Vector((sx * (ama_x + 1.08), 0.72, 0.96)),
            Vector((sx * (ama_x + 0.78), 0.60, 0.32)),
            Vector((sx * (ama_x + 0.28), 0.52, 0.10)),
        ]
        fa_frames = compute_parallel_frames(foil_arm_pts, initial_up=Vector((0, 1, 0)))

        def foil_strut_prof(u):
            ch = lerp(0.54, 0.38, u)
            th = lerp(0.062, 0.042, u)
            return [
                ( 0.0,        ch * 0.50),
                ( th,         ch * 0.12),
                ( th * 0.65, -ch * 0.35),
                ( 0.0,       -ch * 0.55),
                (-th * 0.65, -ch * 0.35),
                (-th,         ch * 0.12),
            ]

        add_loft_tube(bm, fa_frames, foil_strut_prof, mat_idx=2, cap_start=True, cap_end=True)

        # Wide Dihedral Horizontal T-Foil Lifting Wing w/ Upturned Winglets!
        tw_pts = [
            Vector((sx * (ama_x - 1.02), 0.40, 0.28)),
            Vector((sx * (ama_x - 0.66), 0.48, 0.06)),
            Vector((sx * (ama_x + 0.28), 0.56, 0.025)),
            Vector((sx * (ama_x + 1.16), 0.46, 0.06)),
            Vector((sx * (ama_x + 1.48), 0.36, 0.30)),
        ]
        tw_frames = compute_parallel_frames(tw_pts, initial_up=Vector((0, 0, 1)))

        def tw_prof(u):
            edge = abs(u * 2.0 - 1.0)
            ch = lerp(0.48, 0.20, edge * edge)
            th = lerp(0.042, 0.020, edge)
            return [(ch * 0.45, 0.0), (ch * 0.10, th), (-ch * 0.55, 0.0), (ch * 0.10, -th * 0.65)]

        add_loft_tube(bm, tw_frames, tw_prof, mat_idx=2, cap_start=True, cap_end=True)

        # Hydrodynamic Torpedo Bulb Fairing w/ Teal Nose Cone
        add_cylinder_strut(bm, (sx * (ama_x + 0.28), 0.14, 0.08), (sx * (ama_x + 0.28), 0.96, 0.08), 0.068, 0.068, segs=10, mat_idx=2)
        add_cylinder_strut(bm, (sx * (ama_x + 0.28), 0.96, 0.08), (sx * (ama_x + 0.28), 1.22, 0.08), 0.068, 0.012, segs=10, mat_idx=1)

    # Central Daggerboard Fin & Aft Transom T-Foil Rudder!
    cb_pts = [Vector((0.0, 0.48, 1.44)), Vector((0.0, 0.18, 0.10))]
    cb_frames = compute_parallel_frames(cb_pts, initial_up=Vector((0, 1, 0)))
    add_loft_tube(
        bm, cb_frames,
        lambda u: [(0.0, 0.34 * (1 - 0.25 * u)), (0.048, 0.06), (0.0, -0.38 * (1 - 0.25 * u)), (-0.048, 0.06)],
        mat_idx=2, cap_start=True, cap_end=True
    )
    rud_pts = [Vector((0.0, -6.88, 2.34)), Vector((0.0, -7.02, 1.40)), Vector((0.0, -7.08, 0.06))]
    rud_frames = compute_parallel_frames(rud_pts, initial_up=Vector((0, 1, 0)))
    add_loft_tube(
        bm, rud_frames,
        lambda u: [(0.0, 0.25 * (1 - 0.2 * u)), (0.036, 0.05), (0.0, -0.28 * (1 - 0.2 * u)), (-0.036, 0.05)],
        mat_idx=2, cap_start=True, cap_end=True
    )
    re_pts = [Vector((-0.72, -7.14, 0.09)), Vector((0.0, -7.04, 0.05)), Vector((0.72, -7.14, 0.09))]
    re_frames = compute_parallel_frames(re_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(bm, re_frames, lambda u: [(0.18, 0.0), (0.04, 0.026), (-0.22, 0.0), (0.04, -0.018)], mat_idx=2, cap_start=True, cap_end=True)
    add_beveled_box(bm, (0.0, -6.92, 2.22), (0.24, 0.26, 0.28), bevel_w=0.025, mat_idx=4)

    # BOLD FULL-CHORD TAPERED AIRFOIL CARBON WING SAIL W/ CAMBER BATTENS & DECK STAYS!
    sail_yaw = math.radians(-10.0)
    cy, sy = math.cos(sail_yaw), math.sin(sail_yaw)
    mast_x, mast_y = 0.0, 1.15
    z_base, z_top = 2.86, 13.85

    # Mast step pedestal, hydraulic vang, and swept racing boom
    add_cylinder_strut(bm, (mast_x, mast_y, 2.48), (mast_x, mast_y, 2.98), 0.13, 0.11, segs=12, mat_idx=2)
    add_cylinder_strut(bm, (mast_x, mast_y, 2.66), (mast_x + 1.25 * sy, mast_y - 1.25 * cy, 2.84), 0.036, 0.028, segs=8, mat_idx=1)
    boom_pts = [
        Vector((mast_x, mast_y, 2.88)),
        Vector((mast_x + 2.1 * sy, mast_y - 2.1 * cy, 2.82)),
        Vector((mast_x + 4.2 * sy, mast_y - 4.2 * cy, 2.74)),
    ]
    boom_frames = compute_parallel_frames(boom_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, boom_frames,
        lambda u: [(-0.088, -0.075), (0.088, -0.075), (0.065, 0.11), (-0.065, 0.11)],
        mat_idx=2, cap_start=True, cap_end=True
    )

    n_sail_h = 16
    sail_secs = []
    n_af_half = 8
    for hi in range(n_sail_h):
        u = hi / (n_sail_h - 1)
        zz = lerp(z_base, z_top, u)
        chord = lerp(4.15, 1.65, u ** 1.18)
        if u > 0.93:
            chord *= lerp(1.0, 0.68, (u - 0.93) / 0.07)
        rake_y = -0.62 * u
        twist = sail_yaw + math.radians(-6.5 * u)
        ct, st = math.cos(twist), math.sin(twist)
        camber = lerp(0.078, 0.036, u)
        thick = lerp(0.145, 0.095, u)

        af = naca_airfoil_points(chord, thickness_ratio=thick, camber=camber, n_half=n_af_half)
        ring = []
        for yl, xl in af:
            y_shift = yl - 0.35 * chord + 0.18 * (1.0 - 0.4 * u)
            wx = mast_x + xl * ct - y_shift * st
            wy = mast_y + rake_y + xl * st + y_shift * ct
            ring.append(Vector((wx, wy, zz)))
        sail_secs.append(ring)

    m_af = len(sail_secs[0])

    def sail_mat_fn(r_i, s_i):
        if s_i in (0, 1, m_af - 2, m_af - 1):
            return 2  # foil_carbon D-spar leading edge
        if r_i in (4, 5, 10, 11):
            return 1  # hull_accent_teal sweeping racing graphics!
        return 3  # wing_sail

    add_lofted_sections(bm, sail_secs, mat_idx=3, mat_fn=sail_mat_fn, cap_start=True, cap_end=True)

    # 7 Sculpted Curved Horizontal Camber Battens wrapping both flanks of the wing sail!
    for hi in (2, 4, 6, 8, 10, 12, 14):
        ring = sail_secs[hi]
        add_tube_curve(bm, ring[1 : n_af_half + 1], 0.025, segs=6, mat_idx=2, cap_start=True, cap_end=True)
        add_tube_curve(bm, [ring[n_af_half]] + ring[n_af_half + 1 :] + [ring[0]], 0.025, segs=6, mat_idx=2, cap_start=True, cap_end=True)

    # Masthead windex telemetry wand
    add_cylinder_strut(bm, (mast_x + 0.10, mast_y - 0.58, z_top), (mast_x + 0.10, mast_y - 0.25, z_top + 0.62), 0.020, 0.010, segs=6, mat_idx=1)

    # Standing Rigging Stays & Aerodynamic Spreaders
    hound_pt = Vector((mast_x + 0.16, mast_y - 0.42, 11.75))
    spreader_z = 8.10
    spreader_root = Vector((mast_x + 0.08, mast_y - 0.26, spreader_z))
    add_cylinder_strut(bm, hound_pt, (0.0, 8.28, 2.34), 0.016, 0.016, segs=6, mat_idx=4)
    add_cylinder_strut(bm, (mast_x + 0.06, mast_y - 0.18, 9.45), (0.0, 6.05, 2.24), 0.013, 0.013, segs=6, mat_idx=4)
    for sx in (-1, 1):
        spr_tip = Vector((sx * 1.55, mast_y - 0.52, spreader_z + 0.24))
        chainplate = Vector((sx * (ama_x - 0.16), 1.25, 2.16))
        add_cylinder_strut(bm, spreader_root, spr_tip, 0.036, 0.020, segs=6, mat_idx=2)
        add_cylinder_strut(bm, hound_pt, spr_tip, 0.016, 0.016, segs=6, mat_idx=4)
        add_cylinder_strut(bm, spr_tip, chainplate, 0.018, 0.018, segs=6, mat_idx=4)
        add_cylinder_strut(bm, spreader_root, (sx * (ama_x - 0.16), -3.12, 2.12), 0.014, 0.014, segs=6, mat_idx=4)

    obj_det = finalize_bmesh_object("Trimaran_Details", bm, mats, sharp_deg=44.0, uv_scale=0.25)
    trimaran_obj = join_objects([obj_hulls, obj_det], "Hydrofoil_Trimaran")
    ground_objects_to_z0([trimaran_obj])
    return [trimaran_obj]


# ==============================================================================
# ASSET 2: AETHER FRIGATE (Aether Broadside)
# Materials: hull_mahogany, brass_riveted, envelope_canvas, iron_cannons, cabin_glow
# ==============================================================================
def build_aether_frigate():
    mat_wood = get_or_create_material(
        "hull_mahogany",
        base_color=(0.17, 0.055, 0.024, 1.0),
        metallic=0.04,
        roughness=0.38,
        coat_weight=0.35,
        coat_roughness=0.18,
    )
    mat_brass = get_or_create_material(
        "brass_riveted",
        base_color=(0.78, 0.57, 0.21, 1.0),
        metallic=0.90,
        roughness=0.25,
    )
    mat_canvas = get_or_create_material(
        "envelope_canvas",
        base_color=(0.74, 0.66, 0.52, 1.0),
        metallic=0.0,
        roughness=0.72,
    )
    mat_iron = get_or_create_material(
        "iron_cannons",
        base_color=(0.12, 0.11, 0.105, 1.0),
        metallic=0.84,
        roughness=0.38,
    )
    mat_glow = get_or_create_material(
        "cabin_glow",
        base_color=(1.0, 0.76, 0.30, 1.0),
        metallic=0.0,
        roughness=0.14,
        emission_color=(1.0, 0.68, 0.20, 1.0),
        emission_strength=4.0,
    )
    mats = [mat_wood, mat_brass, mat_canvas, mat_iron, mat_glow]
    # 0=hull_mahogany, 1=brass_riveted, 2=envelope_canvas, 3=iron_cannons, 4=cabin_glow

    bm = bmesh.new()

    # 1. SWEEPING CURVED WOODEN NAVAL HULL (+Y = Bow -> glTF -Z forward, keel at Z=0)
    # 12 hull stations from aft stern (-6.2) to sharp bow prow (+6.4)
    frigate_stations = [
        # (y_keel, y_rail, half_beam, z_keel, z_bilge, z_deck, z_rail)
        (-5.90, -6.45, 1.22, 0.95, 1.55, 2.85, 3.65),   # Stern transom
        (-5.00, -5.30, 1.48, 0.45, 1.20, 2.78, 3.55),   # Quarterdeck
        (-3.60, -3.75, 1.72, 0.22, 1.05, 2.66, 3.38),
        (-2.00, -2.05, 1.88, 0.16, 0.98, 2.52, 3.12),   # Waist midships
        (-0.20, -0.20, 1.92, 0.15, 0.96, 2.48, 3.04),
        ( 1.60,  1.65, 1.84, 0.16, 0.98, 2.52, 3.08),
        ( 3.20,  3.40, 1.56, 0.22, 1.08, 2.62, 3.22),
        ( 4.60,  4.95, 1.04, 0.40, 1.26, 2.75, 3.40),
        ( 5.60,  6.05, 0.44, 0.78, 1.54, 2.90, 3.55),
        ( 6.15,  6.70, 0.06, 1.35, 1.95, 3.05, 3.68),   # Sharp frigate cutwater prow
    ]

    hull_secs = []
    for yk, yr, hb, zk, zb, zd, zr in frigate_stations:
        pts_h = [
            (0.0,       yk,                 zk),
            (hb * 0.56, lerp(yk, yr, 0.20), lerp(zk, zb, 0.52)),
            (hb * 0.96, lerp(yk, yr, 0.45), zb),
            (hb * 1.04, lerp(yk, yr, 0.70), lerp(zb, zd, 0.55)),
            (hb * 0.96, lerp(yk, yr, 0.88), zd),              # slight tumblehome
            (hb * 0.88, yr,                 zr),              # gunwale rail outer
            (hb * 0.76, yr,                 zr),              # gunwale caprail inner
            (hb * 0.76, lerp(yk, yr, 0.88), zd + 0.04),       # deck edge recessed inside bulwark!
            (0.0,       lerp(yk, yr, 0.88), zd + 0.08),       # deck centerline
        ]
        ring = [Vector(p) for p in pts_h]
        for p in reversed(pts_h[1:-1]):
            ring.append(Vector((-p[0], p[1], p[2])))
        hull_secs.append(ring)

    def frigate_mat_fn(r_i, s_i):
        # Brass rub-strake trim along upper wale (seg 4, 11) and brass gunwale caprail (5, 10)
        if s_i in (5, 10):
            return 1
        return 0

    add_lofted_sections(bm, hull_secs, mat_idx=0, mat_fn=frigate_mat_fn, cap_start=True, cap_end=True)

    # Heavy Keel Timber & Brass-Bound Cutwater Stem (bottom flush at Z=0.0!)
    keel_pts = [
        Vector((0.0, -5.45, 0.22)),
        Vector((0.0, -3.50, 0.06)),
        Vector((0.0,  2.80, 0.06)),
        Vector((0.0,  5.30, 0.42)),
        Vector((0.0,  6.72, 2.75)),
    ]
    k_frames = compute_parallel_frames(keel_pts, initial_up=Vector((1, 0, 0)))
    add_loft_tube(
        bm, k_frames,
        lambda u: [(-0.14, -0.14), (0.14, -0.14), (0.14, 0.14), (-0.14, 0.14)],
        mat_idx=1, cap_start=True, cap_end=True
    )

    # Sweeping Brass Armored Rub-Strake Bands along both hull flanks
    for sx in (-1, 1):
        for band_idx, rad in ((3, 0.055), (4, 0.048)):
            b_pts = [sec[band_idx] if sx > 0 else sec[len(sec) - band_idx] for sec in hull_secs]
            add_tube_curve(bm, b_pts, rad, segs=6, mat_idx=1, cap_start=True, cap_end=True)

    # 2. ORNATE CARVED GILDED STERN GALLERY W/ MULLIONED CAPTAIN'S CABIN WINDOWS
    # Raised aft Captain's Cabin poop superstructure (y = -6.35 .. -3.30, z = 2.78 .. 4.35)
    add_beveled_box(bm, (0.0, -4.85, 3.55), (2.75, 2.85, 1.48), bevel_w=0.08, mat_idx=0)
    # Ornate curved cantilevered brass gallery balcony & gilded cornice
    add_beveled_box(bm, (0.0, -6.32, 2.95), (2.92, 0.46, 0.18), bevel_w=0.04, mat_idx=1)
    add_beveled_box(bm, (0.0, -6.28, 4.30), (2.98, 0.42, 0.16), bevel_w=0.04, mat_idx=1)
    # Balcony railing posts along stern walk
    for kx in range(-4, 5):
        px = kx * 0.32
        add_cylinder_strut(bm, (px, -6.50, 3.02), (px, -6.50, 3.45), 0.022, 0.018, segs=6, mat_idx=1)
    add_cylinder_strut(bm, (-1.34, -6.50, 3.45), (1.34, -6.50, 3.45), 0.032, 0.032, segs=6, mat_idx=1)

    # 5 Glowing Warm-Amber Mullioned Stern Cabin Windows (mat 4 = cabin_glow) + Brass Arch Frames
    for wi in range(-2, 3):
        wx = wi * 0.50
        # Glowing leaded window pane
        add_beveled_box(bm, (wx, -6.26, 3.68), (0.36, 0.06, 0.72), bevel_w=0.01, mat_idx=4)
        # Brass mullion crossbars & pilaster divider
        add_beveled_box(bm, (wx, -6.29, 3.68), (0.38, 0.05, 0.045), bevel_w=0.008, mat_idx=1)
        add_beveled_box(bm, (wx, -6.29, 3.68), (0.045, 0.05, 0.74), bevel_w=0.008, mat_idx=1)
    for pi in range(-2, 4):
        px = (pi - 0.5) * 0.50
        add_cylinder_strut(bm, (px, -6.30, 3.10), (px, -6.30, 4.24), 0.042, 0.038, segs=8, mat_idx=1)

    # Flanking Side Quarter-Gallery Glowing Windows (2 per side!)
    for sx in (-1, 1):
        for wy in (-5.50, -4.55):
            add_beveled_box(bm, (sx * 1.40, wy, 3.65), (0.08, 0.52, 0.62), bevel_w=0.01, mat_idx=4)
            add_beveled_box(bm, (sx * 1.42, wy, 3.65), (0.06, 0.56, 0.045), bevel_w=0.008, mat_idx=1)
            add_beveled_box(bm, (sx * 1.42, wy, 3.65), (0.06, 0.045, 0.66), bevel_w=0.008, mat_idx=1)

    # Twin Ornate Brass Stern Lanterns on curved brackets
    for sx in (-1, 1):
        lx, ly, lz = sx * 1.05, -6.48, 4.72
        add_cylinder_strut(bm, (sx * 1.05, -6.22, 4.28), (lx, ly, lz - 0.25), 0.03, 0.025, segs=6, mat_idx=1)
        add_cylinder_strut(bm, (lx, ly, lz - 0.25), (lx, ly, lz + 0.20), 0.14, 0.16, segs=8, mat_idx=4)
        add_cylinder_strut(bm, (lx, ly, lz + 0.20), (lx, ly, lz + 0.42), 0.19, 0.02, segs=8, mat_idx=1)
        add_cylinder_strut(bm, (lx, ly, lz - 0.34), (lx, ly, lz - 0.24), 0.05, 0.15, segs=8, mat_idx=1)

    # Brass Captain's Helm Wheel & Steam Boiler Smokestack Funnel amidships
    add_beveled_box(bm, (0.0, -3.75, 4.50), (0.45, 0.35, 0.46), bevel_w=0.03, mat_idx=0)
    hw_c = Vector((0.0, -3.52, 4.86))
    hw_ring = [hw_c + Vector((0.36 * math.cos(2 * math.pi * k / 14), 0, 0.36 * math.sin(2 * math.pi * k / 14))) for k in range(15)]
    add_tube_curve(bm, hw_ring, 0.024, segs=6, mat_idx=1, cap_start=False, cap_end=False)
    for k in range(6):
        ang = k * math.pi / 3.0
        add_cylinder_strut(bm, hw_c, hw_c + Vector((0.46 * math.cos(ang), 0, 0.46 * math.sin(ang))), 0.015, 0.012, segs=5, mat_idx=1)

    # Riveted Brass Steam Aether-Furnace Stack & Vent Pipes
    add_beveled_box(bm, (0.0, -1.30, 2.86), (1.10, 1.35, 0.72), bevel_w=0.06, mat_idx=3)
    add_cylinder_strut(bm, (0.0, -1.30, 3.18), (0.0, -1.30, 4.75), 0.28, 0.25, segs=12, mat_idx=3)
    add_cylinder_strut(bm, (0.0, -1.30, 4.55), (0.0, -1.30, 4.88), 0.33, 0.36, segs=12, mat_idx=1)
    add_cylinder_strut(bm, (0.0, -1.30, 3.70), (0.0, -1.30, 3.84), 0.31, 0.31, segs=12, mat_idx=1)

    # 3. BRASS BOWSPRIT & DECK CANNON BATTERIES (8 BRONZE CANNONS ON CARRIAGES!)
    # Tapered brass-ringed bowsprit sweeping up & forward from bow to y=+9.95m
    add_cylinder_strut(bm, (0.0, 4.95, 3.22), (0.0, 9.95, 4.78), 0.18, 0.065, segs=10, mat_idx=0)
    for bt in (0.18, 0.42, 0.68, 0.92):
        p_b = Vector((0.0, lerp(4.95, 9.95, bt), lerp(3.22, 4.78, bt)))
        r_b = lerp(0.185, 0.075, bt)
        add_cylinder_strut(bm, p_b - Vector((0, 0.08, 0.025)), p_b + Vector((0, 0.08, 0.025)), r_b, r_b, segs=10, mat_idx=1)
    # Ornate brass figurehead ram & dolphin striker stay
    add_cylinder_strut(bm, (0.0, 6.65, 3.05), (0.0, 7.65, 3.45), 0.20, 0.04, segs=8, mat_idx=1)
    add_cylinder_strut(bm, (0.0, 7.25, 3.85), (0.0, 7.15, 2.75), 0.045, 0.025, segs=6, mat_idx=1)
    add_cylinder_strut(bm, (0.0, 6.20, 1.85), (0.0, 7.15, 2.75), 0.022, 0.022, segs=6, mat_idx=1)
    add_cylinder_strut(bm, (0.0, 7.15, 2.75), (0.0, 9.85, 4.72), 0.020, 0.020, segs=6, mat_idx=1)

    # 8 Detailed Naval Deck Cannons (4 Port, 4 Starboard) on stepped gun carriages!
    cannon_ys = (-2.35, -0.75, 0.85, 2.45)
    for cy_pos in cannon_ys:
        # Interpolate hull half-beam at cy_pos
        hb_c = 1.82 if abs(cy_pos) < 1.5 else 1.66
        for sx in (-1, 1):
            # Wooden carriage cheeks + 4 tiny carriage trucks
            cx_in = sx * (hb_c - 0.52)
            add_beveled_box(bm, (cx_in, cy_pos, 2.72), (0.62, 0.32, 0.30), bevel_w=0.025, mat_idx=0)
            # Brass gunport frame collar
            add_beveled_box(bm, (sx * (hb_c - 0.05), cy_pos, 2.94), (0.14, 0.44, 0.40), bevel_w=0.02, mat_idx=1)
            # Lathe-turned cast iron/bronze cannon barrel poking outboard past gunwale!
            c_prof = [
                (0.055, -0.58),  # breech cascabel knob
                (0.032, -0.50),
                (0.125, -0.44),  # breech ring
                (0.112, -0.34),
                (0.092,  0.15),  # tapered chase
                (0.102,  0.22),  # brass astragal ring
                (0.082,  0.48),
                (0.106,  0.56),  # flared muzzle swell
                (0.078,  0.60),  # muzzle face
                (0.052,  0.59),  # hollow bore recess!
                (0.048,  0.40),
            ]
            # Orient barrel outward along sx * X
            oriented_prof = [(r, sx * h) for r, h in c_prof]
            add_lathe(bm, oriented_prof, segs=10, axis="X", center=(sx * (hb_c - 0.16), cy_pos, 2.94), mat_idx=3)

    # 4. TWIN REAR BRASS-RINGED COUNTER-ROTATING PROPELLER NACELLES
    for sx in (-1, 1):
        nx, ny, nz = sx * 2.82, -3.55, 2.72
        # Cantilevered brass structural A-frame outrigger pylons from hull to nacelle
        add_cylinder_strut(bm, (sx * 1.62, -2.55, 2.30), (nx - sx * 0.25, ny + 0.35, nz), 0.10, 0.08, segs=8, mat_idx=1)
        add_cylinder_strut(bm, (sx * 1.55, -4.45, 2.35), (nx - sx * 0.25, ny - 0.35, nz), 0.10, 0.08, segs=8, mat_idx=1)
        add_cylinder_strut(bm, (sx * 1.50, -3.55, 3.20), (nx - sx * 0.15, ny, nz + 0.28), 0.07, 0.06, segs=8, mat_idx=1)

        # Streamlined teardrop engine nacelle body (mahogany + brass cowling)
        nac_prof = [
            (0.01, -1.25),
            (0.24, -0.95),
            (0.36, -0.40),
            (0.38,  0.30),
            (0.30,  0.85),
            (0.14,  1.15),
            (0.01,  1.28),
        ]
        add_lathe(bm, nac_prof, segs=14, axis="Y", center=(nx, ny, nz), mat_idx=0)
        # Riveted Brass Ducted Shroud Ring encircling the aft propellers!
        shroud_y = ny - 0.78
        shroud_r = 0.86
        shroud_prof = [
            (shroud_r - 0.04, -0.26),
            (shroud_r + 0.05, -0.18),
            (shroud_r + 0.07,  0.00),
            (shroud_r + 0.05,  0.18),
            (shroud_r - 0.03,  0.26),
            (shroud_r - 0.06,  0.16),
            (shroud_r - 0.06, -0.16),
        ]
        add_lathe(bm, shroud_prof, segs=18, axis="Y", center=(nx, shroud_y, nz), mat_idx=1, close_profile=True)
        # 4 radial brass stator struts anchoring shroud to nacelle
        for st_i in range(4):
            ang = st_i * math.pi * 0.5 + math.pi * 0.25
            p_in = Vector((nx + 0.24 * math.cos(ang), shroud_y + 0.14, nz + 0.24 * math.sin(ang)))
            p_out = Vector((nx + (shroud_r - 0.04) * math.cos(ang), shroud_y + 0.14, nz + (shroud_r - 0.04) * math.sin(ang)))
            add_cylinder_strut(bm, p_in, p_out, 0.036, 0.028, segs=6, mat_idx=1)

        # Dual Counter-Rotating 4-Blade Brass Propellers!
        for dy_prop, pitch_sign, ang_off in ((-0.02, 1.0, 0.0), (-0.22, -1.0, math.pi * 0.25)):
            py_hub = shroud_y + dy_prop
            add_cylinder_strut(bm, (nx, py_hub - 0.09, nz), (nx, py_hub + 0.09, nz), 0.14, 0.12, segs=10, mat_idx=1)
            for bi in range(4):
                ang = ang_off + bi * math.pi * 0.5
                ca, sa = math.cos(ang), math.sin(ang)
                rad_v = Vector((ca, 0.0, sa))
                tan_v = Vector((-sa, 0.0, ca))
                fwd_v = Vector((0.0, 1.0, 0.0))
                b_pts = [
                    Vector((nx, py_hub, nz)) + rad_v * 0.12,
                    Vector((nx, py_hub, nz)) + rad_v * 0.45,
                    Vector((nx, py_hub, nz)) + rad_v * 0.77,
                ]
                # Twisted airfoil-ish flat paddle blade
                p_ring0 = [
                    b_pts[0] + tan_v * 0.055 + fwd_v * 0.03 * pitch_sign,
                    b_pts[0] - tan_v * 0.055 - fwd_v * 0.03 * pitch_sign,
                    b_pts[0] - tan_v * 0.045 - fwd_v * 0.05 * pitch_sign,
                    b_pts[0] + tan_v * 0.045 + fwd_v * 0.01 * pitch_sign,
                ]
                p_ring1 = [
                    b_pts[1] + tan_v * 0.135 + fwd_v * 0.055 * pitch_sign,
                    b_pts[1] - tan_v * 0.135 - fwd_v * 0.055 * pitch_sign,
                    b_pts[1] - tan_v * 0.125 - fwd_v * 0.075 * pitch_sign,
                    b_pts[1] + tan_v * 0.125 + fwd_v * 0.035 * pitch_sign,
                ]
                p_ring2 = [
                    b_pts[2] + tan_v * 0.075 + fwd_v * 0.025 * pitch_sign,
                    b_pts[2] - tan_v * 0.075 - fwd_v * 0.025 * pitch_sign,
                    b_pts[2] - tan_v * 0.065 - fwd_v * 0.040 * pitch_sign,
                    b_pts[2] + tan_v * 0.065 + fwd_v * 0.010 * pitch_sign,
                ]
                add_lofted_sections(bm, [p_ring0, p_ring1, p_ring2], mat_idx=1, cap_start=True, cap_end=True)

    # 5. MASSIVE RIBBED-FABRIC DIRIGIBLE ENVELOPE W/ TAIL STABILIZER FINS & RIGGING!
    env_z = 8.45
    env_y_aft = -7.65
    env_y_fwd = 7.95
    env_len = env_y_fwd - env_y_aft
    n_env_u = 18
    n_ribs = 16  # 16 sculpted scalloped fabric gores around circumference!
    pts_per_gore = 2  # rib valley + puffed fabric lobe peak -> 32 verts/ring
    n_env_ring = n_ribs * pts_per_gore

    env_secs = []
    for ui in range(n_env_u):
        u = ui / (n_env_u - 1)  # 0 (stern) -> 1 (nose)
        yy = lerp(env_y_aft, env_y_fwd, u)
        # Classic aerodynamic teardrop/Zeppelin envelope radius profile (fuller forward, sleeker aft!)
        if u <= 0.001 or u >= 0.999:
            rad_base = 0.04
        else:
            # Asymmetric streamlined shape peaking around u=0.58
            rad_base = 2.48 * (math.sin(math.pi * u) ** 0.72) * (0.84 + 0.24 * u)
        # Sculpted outward fabric puff between longitudinal stiffening ribs!
        ring = []
        for k in range(n_env_ring):
            ang = 2.0 * math.pi * k / n_env_ring
            is_lobe = (k % 2 == 1)
            puff = 1.036 if (is_lobe and 0.08 < u < 0.92) else 0.985
            rr = rad_base * puff
            ring.append(Vector((rr * math.cos(ang), yy, env_z + rr * math.sin(ang))))
        env_secs.append(ring)

    def env_mat_fn(r_i, s_i):
        # Nose mooring brass cap + stern tail cone cap only on the ribbed canvas body
        if r_i == 0 or r_i == n_env_u - 2:
            return 1
        return 2  # envelope_canvas

    add_lofted_sections(bm, env_secs, mat_idx=2, mat_fn=env_mat_fn, cap_start=True, cap_end=True)

    # Smooth Raised Riveted Brass Structural Harness Belly Bands wrapping cleanly outside the ribbed canvas!
    for u_band in (0.32, 0.65):
        by = lerp(env_y_aft, env_y_fwd, u_band)
        br = 2.48 * (math.sin(math.pi * u_band) ** 0.72) * (0.84 + 0.24 * u_band) * 1.032
        band_prof = [
            (br - 0.03, -0.22),
            (br + 0.045, -0.18),
            (br + 0.055,  0.00),
            (br + 0.045,  0.18),
            (br - 0.03,   0.22),
        ]
        add_lathe(bm, band_prof, segs=28, axis="Y", center=(0.0, by, env_z), mat_idx=1)

    # Raised Brass/Mahogany Longitudinal Structural Meridian Ribs along 8 primary gores!
    for rib_k in range(0, n_env_ring, 4):
        rib_pts = [env_secs[ui][rib_k] for ui in range(1, n_env_u - 1)]
        add_tube_curve(bm, rib_pts, 0.030, segs=5, mat_idx=1, cap_start=True, cap_end=True)

    # Riveted Brass Nose Mooring Spire & Ventral Envelope Keel Truss
    add_cylinder_strut(bm, (0.0, env_y_fwd - 0.05, env_z), (0.0, env_y_fwd + 0.95, env_z), 0.22, 0.02, segs=10, mat_idx=1)
    # Ventral brass keel spine running beneath envelope
    keel_env_pts = [
        Vector((0.0, -5.80, env_z - 1.65)),
        Vector((0.0, -2.60, env_z - 2.38)),
        Vector((0.0,  1.20, env_z - 2.52)),
        Vector((0.0,  4.80, env_z - 2.15)),
        Vector((0.0,  6.40, env_z - 1.50)),
    ]
    add_tube_curve(bm, keel_env_pts, 0.14, segs=8, mat_idx=1, cap_start=True, cap_end=True)
    # Curved Brass Side Suspension Harness Rails hugging the lower envelope flanks!
    for sx in (-1, 1):
        har_pts = []
        for hy in (-4.4, -2.2, 0.0, 2.2, 4.4):
            u_h = clamp((hy - env_y_aft) / env_len, 0.14, 0.86)
            r_h = 2.48 * (math.sin(math.pi * u_h) ** 0.72) * (0.84 + 0.24 * u_h) * 1.01
            ang_h = math.radians(-38.0) if sx > 0 else math.radians(218.0)
            har_pts.append(Vector((r_h * math.cos(ang_h), hy, env_z + r_h * math.sin(ang_h))))
        add_tube_curve(bm, har_pts, 0.055, segs=6, mat_idx=1, cap_start=True, cap_end=True)

    # 4 Cruciform Braced Tail Stabilizer Fins on Dirigible Aft (Dorsal, Ventral, Port, Starboard!)
    for fin_ang in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5):
        ca, sa = math.cos(fin_ang), math.sin(fin_ang)
        rad_d = Vector((ca, 0.0, sa))
        lat_d = Vector((-sa, 0.0, ca))
        # Loft airfoil-shaped swept tail fin
        fin_secs = []
        for s_t, y_le, y_te, r_dist, th in (
            (0.0, -3.45, -6.95, 1.35, 0.11),
            (0.5, -4.65, -7.25, 2.55, 0.08),
            (1.0, -5.60, -7.20, 3.55, 0.045),
        ):
            base = Vector((0.0, 0.0, env_z)) + rad_d * r_dist
            ring = [
                base + Vector((0.0, y_le, 0.0)),
                base + Vector((0.0, lerp(y_le, y_te, 0.35), 0.0)) + lat_d * th,
                base + Vector((0.0, y_te, 0.0)) + lat_d * (th * 0.35),
                base + Vector((0.0, y_te, 0.0)) - lat_d * (th * 0.35),
                base + Vector((0.0, lerp(y_le, y_te, 0.35), 0.0)) - lat_d * th,
            ]
            fin_secs.append(ring)
        # Canvas fin body + brass leading/trailing edge frame!
        add_lofted_sections(
            bm, fin_secs, mat_idx=2,
            mat_fn=lambda r_i, s_i: 1 if s_i in (0, 2, 4) else 2,
            cap_start=True, cap_end=True
        )

    # 6. INTRICATE CATENARY RIGGING & SUSPENSION CABLES (Envelope -> Frigate Hull!)
    harness_ys = (-3.60, -1.60, 0.40, 2.40, 4.20)
    for sx in (-1, 1):
        for hi, hy in enumerate(harness_ys):
            # Attachment point high on envelope harness flank
            u_h = clamp((hy - env_y_aft) / env_len, 0.12, 0.88)
            r_h = 2.48 * (math.sin(math.pi * u_h) ** 0.72) * (0.84 + 0.24 * u_h)
            ang_h = math.radians(-34.0) if sx > 0 else math.radians(214.0)
            p_top = Vector((r_h * math.cos(ang_h), hy, env_z + r_h * math.sin(ang_h)))
            # Attachment point on hull gunwale chainplate
            hull_hb = 1.65 if abs(hy) < 2.5 else 1.38
            p_bot = Vector((sx * hull_hb, hy * 0.88, 3.10))
            add_cylinder_strut(bm, p_top, p_bot, 0.022, 0.022, segs=5, mat_idx=1)
            # Cross-braced diagonal X-shroud to neighbor station for authentic airship catenary rig!
            if hi + 1 < len(harness_ys):
                hy2 = harness_ys[hi + 1]
                hull_hb2 = 1.65 if abs(hy2) < 2.5 else 1.38
                p_bot2 = Vector((sx * hull_hb2, hy2 * 0.88, 3.10))
                add_cylinder_strut(bm, p_top, p_bot2, 0.016, 0.016, segs=5, mat_idx=1)

        # Forward & Aft heavy anchor bridles from ventral keel spine to bowsprit & stern!
        add_cylinder_strut(bm, (sx * 0.25, 6.20, env_z - 1.55), (sx * 0.45, 5.40, 3.38), 0.024, 0.024, segs=5, mat_idx=1)
        add_cylinder_strut(bm, (sx * 0.25, -5.60, env_z - 1.68), (sx * 1.15, -5.60, 3.65), 0.024, 0.024, segs=5, mat_idx=1)

    # Central brass boarding ladder & suspension mast linking deck to ventral keel
    for my_m in (-2.40, 1.85):
        add_cylinder_strut(bm, (0.0, my_m, 2.52), (0.0, my_m, env_z - 2.38), 0.11, 0.085, segs=8, mat_idx=1)

    obj = finalize_bmesh_object("Aether_Frigate", bm, mats, sharp_deg=46.0, uv_scale=0.22)
    ground_objects_to_z0([obj])
    return [obj]


# ==============================================================================
# ASSET 3: ORBITAL REENTRY CAPSULE (Thermosphere)
# Materials: capsule_ceramic_white, heatshield_ablative, rcs_titanium, viewport_glass, trim_gold_foil
# ==============================================================================
def build_orbital_reentry_capsule():
    mat_ceramic = get_or_create_material(
        "capsule_ceramic_white",
        base_color=(0.86, 0.87, 0.88, 1.0),
        metallic=0.04,
        roughness=0.44,
        coat_weight=0.18,
    )
    mat_heatshield = get_or_create_material(
        "heatshield_ablative",
        base_color=(0.075, 0.070, 0.068, 1.0),
        metallic=0.08,
        roughness=0.84,
    )
    mat_ti = get_or_create_material(
        "rcs_titanium",
        base_color=(0.46, 0.48, 0.52, 1.0),
        metallic=0.86,
        roughness=0.28,
    )
    mat_glass = get_or_create_material(
        "viewport_glass",
        base_color=(0.025, 0.055, 0.10, 1.0),
        metallic=0.14,
        roughness=0.04,
        coat_weight=1.0,
        coat_roughness=0.015,
    )
    mat_gold = get_or_create_material(
        "trim_gold_foil",
        base_color=(0.88, 0.65, 0.16, 1.0),
        metallic=0.93,
        roughness=0.22,
    )
    mats = [mat_ceramic, mat_heatshield, mat_ti, mat_glass, mat_gold]
    # 0=capsule_ceramic_white, 1=heatshield_ablative, 2=rcs_titanium, 3=viewport_glass, 4=trim_gold_foil

    bm = bmesh.new()

    # Exact aerospace conic/parabolic radius function z in [0.58 .. 3.22]
    def capsule_radius(z):
        t = clamp((z - 0.58) / (3.22 - 0.58), 0.0, 1.0)
        # Smooth Orion/Apollo/Dragon slight parabolic belly transitioning to 27 deg cone
        r_lin = lerp(2.18, 0.96, t)
        bulge = 0.085 * math.sin(math.pi * t) * (1.0 - 0.45 * t)
        return r_lin + bulge

    # 1. THICK CURVED CHARRED ABLATIVE HEATSHIELD BASE (Lowest point flush at Z=0.00!)
    hs_prof = []
    # Spherical-cap curved ablative heatshield from center apex z=0.0 up to thick shoulder z=0.60
    for k in range(9):
        u = k / 8.0
        r = 2.12 * math.sin(u * math.pi * 0.5)
        z = 0.42 * (1.0 - math.cos(u * math.pi * 0.5))
        hs_prof.append((max(0.004, r), z))
    # Thick chamfered charred ablative toroidal rim shoulder!
    hs_prof.extend([
        (2.22, 0.47),
        (2.24, 0.54),
        (2.20, 0.60),
        (2.14, 0.62),
    ])
    add_lathe(bm, hs_prof, segs=40, axis="Z", center=(0, 0, 0), mat_idx=1)

    # Gold Kapton Thermal Separation Seal Ring tucked at heatshield-backshell seam!
    add_lathe(
        bm,
        [(2.13, 0.595), (2.185, 0.615), (2.185, 0.665), (2.13, 0.685)],
        segs=40, axis="Z", center=(0, 0, 0), mat_idx=4
    )

    # 2. SMOOTH CONICAL/PARABOLIC PRESSURE VESSEL INNER SUBSTRATE (dark thermal gap backing)
    body_prof = []
    for k in range(13):
        z = lerp(0.66, 3.24, k / 12.0)
        body_prof.append((capsule_radius(z) - 0.015, z))
    body_prof.extend([
        (0.95, 3.26),
        (0.84, 3.30),
        (0.01, 3.30),
    ])
    add_lathe(bm, body_prof, segs=36, axis="Z", center=(0, 0, 0), mat_idx=1)

    # 3. TIGHTLY-PACKED BEVELED HEXAGONAL / SEGMENTED THERMAL PROTECTION SYSTEM (TPS) TILES!
    # Authentic NASA Orion / SpaceX Dragon ceramic backshell: crisp narrow 10mm dark thermal expansion
    # seams separating tightly interlocking beveled hexagonal/segmented ceramic TPS tiles!
    tile_bands = [
        (0.69, 1.03, 24),
        (1.04, 1.38, 24),
        (1.39, 1.73, 22),
        (1.74, 2.08, 20),
        (2.09, 2.43, 18),
        (2.44, 2.78, 16),
        (2.79, 3.16, 14),
    ]
    uv_layer = bm.loops.layers.uv.verify()
    for bi, (z0, z1, n_tiles) in enumerate(tile_bands):
        zm = 0.5 * (z0 + z1)
        dz_h = (z1 - z0) * 0.515  # tight interlocking vertical seams!
        ang_step = 2.0 * math.pi / n_tiles
        ang_off = (bi % 2) * (ang_step * 0.5)
        for ti in range(n_tiles):
            a_c = ang_off + ti * ang_step
            # Tightly interlocking hexagonal-chamfered TPS tile footprint!
            da_full = ang_step * 0.495
            da_mid = ang_step * 0.395
            hex_2d_base = [
                (-da_mid,  -dz_h),
                ( da_mid,  -dz_h),
                ( da_full,  0.0),
                ( da_mid,   dz_h),
                (-da_mid,   dz_h),
                (-da_full,  0.0),
            ]
            shrink = 0.915  # crisp narrow chamfered aerospace bevels!
            r_in_off = -0.008
            r_out_off = 0.022

            v_base = []
            v_top = []
            for da, dz in hex_2d_base:
                zz = zm + dz
                rr = capsule_radius(zz) + r_in_off
                aa = a_c + da
                v_base.append(bm.verts.new((rr * math.cos(aa), rr * math.sin(aa), zz)))

                zz_t = zm + dz * shrink
                rr_t = capsule_radius(zz_t) + r_out_off
                aa_t = a_c + da * shrink
                v_top.append(bm.verts.new((rr_t * math.cos(aa_t), rr_t * math.sin(aa_t), zz_t)))

            try:
                ft = bm.faces.new(v_top)
                ft.material_index = 0
                ft.smooth = False
                for idx_l, l in enumerate(ft.loops):
                    ang_l = idx_l * math.pi / 3.0
                    l[uv_layer].uv = (0.5 + 0.4 * math.cos(ang_l), 0.5 + 0.4 * math.sin(ang_l))
            except ValueError:
                pass
            for k in range(6):
                kn = (k + 1) % 6
                try:
                    fs = bm.faces.new((v_base[k], v_base[kn], v_top[kn], v_top[k]))
                    fs.material_index = 0
                    fs.smooth = False
                    for l, uv in zip(fs.loops, ((0, 0), (1, 0), (1, 0.2), (0, 0.2))):
                        l[uv_layer].uv = uv
                except ValueError:
                    pass

    # 4. 4 RECESSED RCS THRUSTER QUADS WITH TINY CONICAL NOZZLES!
    rcs_angles = [
        math.pi * 0.5 - math.radians(52.0),
        math.pi * 0.5 + math.radians(52.0),
        math.pi * 0.5 - math.radians(130.0),
        math.pi * 0.5 + math.radians(130.0),
    ]
    z_rcs = 1.44
    r_rcs = capsule_radius(z_rcs)
    for r_ang in rcs_angles:
        ca, sa = math.cos(r_ang), math.sin(r_ang)
        out_v = Vector((ca, sa, 0.44)).normalized()
        tan_v = Vector((-sa, ca, 0.0))
        up_v = tan_v.cross(out_v).normalized()
        pod_c = Vector((r_rcs * ca, r_rcs * sa, z_rcs)) + out_v * 0.045

        rot_m = Matrix((tan_v, up_v, out_v)).transposed().to_euler("XYZ")
        # Outer white ceramic aerodynamic blister collar blending RCS pod into tiled hull!
        add_beveled_box(bm, pod_c - out_v * 0.025, (0.54, 0.60, 0.16), bevel_w=0.06, mat_idx=0, rot_euler=rot_m)
        # Sculpted titanium RCS quad housing pod + recessed dark thermal plate
        add_beveled_box(bm, pod_c + out_v * 0.025, (0.42, 0.46, 0.20), bevel_w=0.055, mat_idx=2, rot_euler=rot_m)
        add_beveled_box(bm, pod_c + out_v * 0.10, (0.30, 0.34, 0.05), bevel_w=0.015, mat_idx=1, rot_euler=rot_m)

        # 4 crisp De Laval micro-thruster nozzles (+pitch, -pitch, +yaw, -yaw)
        for d_vec, offset_vec in (
            ( up_v,  up_v * 0.14),
            (-up_v, -up_v * 0.14),
            ( tan_v,  tan_v * 0.13),
            (-tan_v, -tan_v * 0.13),
        ):
            p_root = pod_c + out_v * 0.085 + offset_vec * 0.55
            p_tip = p_root + (d_vec * 0.85 + out_v * 0.45).normalized() * 0.17
            add_cylinder_strut(bm, p_root, p_tip, 0.024, 0.048, segs=8, mat_idx=2, cap_start=True, cap_end=False)
            add_cylinder_strut(
                bm, p_root + (p_tip - p_root) * 0.35, p_tip - (p_tip - p_root) * 0.04,
                0.015, 0.038, segs=8, mat_idx=1, cap_start=True, cap_end=False
            )

    # 5. 3 RECESSED CIRCULAR HEAT-RESISTANT VIEWPORT WINDOWS ON FORWARD (+Y / glTF -Z) FACE!
    # Seamless ceramic window surround collar + recessed titanium bezel + reflective multi-pane glass!
    viewport_specs = [
        (math.pi * 0.5,                       1.98, 0.27),  # Center commander circular viewport
        (math.pi * 0.5 - math.radians(34.0),  2.28, 0.21),  # Starboard crew viewport
        (math.pi * 0.5 + math.radians(34.0),  2.28, 0.21),  # Port crew viewport
    ]
    for v_ang, vz, v_rad in viewport_specs:
        ca, sa = math.cos(v_ang), math.sin(v_ang)
        vr = capsule_radius(vz)
        out_v = Vector((ca, sa, 0.46)).normalized()
        tan_v = Vector((-sa, ca, 0.0))
        up_v = tan_v.cross(out_v).normalized()
        wc = Vector((vr * ca, vr * sa, vz))

        # Sculpted ceramic thermal fairing collar seamlessly bridging the round window into the TPS tiles!
        add_cylinder_strut(bm, wc - out_v * 0.08, wc + out_v * 0.055, v_rad + 0.135, v_rad + 0.095, segs=20, mat_idx=0)
        # Machined titanium outer window bezel ring
        bez_pts = []
        for k in range(18):
            a = 2.0 * math.pi * k / 18.0
            p = wc + out_v * 0.068 + (tan_v * math.cos(a) + up_v * math.sin(a)) * (v_rad + 0.042)
            bez_pts.append(p)
        bez_pts.append(bez_pts[0])
        add_tube_curve(bm, bez_pts, 0.046, segs=6, mat_idx=2, cap_start=False, cap_end=False)

        # Deep dark thermal window sill + recessed gleaming thermal glass pane!
        add_cylinder_strut(bm, wc - out_v * 0.02, wc + out_v * 0.045, v_rad + 0.015, v_rad + 0.015, segs=18, mat_idx=1)
        add_cylinder_strut(bm, wc + out_v * 0.032, wc + out_v * 0.062, v_rad * 0.94, v_rad * 0.90, segs=18, mat_idx=3)

        # 8 gold-anodized perimeter thermal flange bolts
        for bi in range(8):
            a = 2.0 * math.pi * bi / 8.0
            bp = wc + out_v * 0.095 + (tan_v * math.cos(a) + up_v * math.sin(a)) * (v_rad + 0.048)
            add_cylinder_strut(bm, bp - out_v * 0.02, bp + out_v * 0.022, 0.015, 0.013, segs=6, mat_idx=4)

    # 6. DORSAL DOCKING HATCH COLLAR W/ ALIGNMENT PETALS & GOLD FOIL!
    # Forward bay titanium structural neck + gold Kapton collar
    add_lathe(
        bm,
        [
            (0.98, 3.20),
            (0.94, 3.30),
            (0.86, 3.32),
            (0.86, 3.44),
            (0.92, 3.46),
            (0.92, 3.58),
            (0.82, 3.60),
            (0.82, 3.74),
            (0.74, 3.76),
            (0.74, 3.62),
            (0.68, 3.60),
            (0.68, 3.54),
            (0.01, 3.54),
        ],
        segs=28, axis="Z", center=(0, 0, 0), mat_idx=2
    )
    # Crinkled-look Gold Kapton Thermal Collar Band around docking tunnel!
    add_lathe(
        bm,
        [(0.875, 3.31), (0.905, 3.35), (0.885, 3.39), (0.910, 3.43), (0.875, 3.46)],
        segs=24, axis="Z", center=(0, 0, 0), mat_idx=4
    )
    # Recessed pressure hatch viewport & cross-bar latch handle
    add_cylinder_strut(bm, (0.0, 0.0, 3.53), (0.0, 0.0, 3.58), 0.14, 0.13, segs=14, mat_idx=3)
    add_beveled_box(bm, (0.0, 0.34, 3.58), (0.28, 0.07, 0.06), bevel_w=0.01, mat_idx=2)

    # 3 International Docking System (IDS) Soft-Capture Alignment Petals (angled outward at 120 deg!)
    for pi in range(3):
        pang = math.pi * 0.5 + pi * (2.0 * math.pi / 3.0)
        ca, sa = math.cos(pang), math.sin(pang)
        rad_v = Vector((ca, sa, 0.0))
        tan_v = Vector((-sa, ca, 0.0))
        # Tapered trapezoidal titanium guide petal rising from z=3.68 to z=4.02 tilted inward 22 deg
        p_secs = []
        for pz, r_off, hw, th in (
            (3.66, 0.78, 0.22, 0.032),
            (3.86, 0.72, 0.16, 0.026),
            (4.02, 0.65, 0.09, 0.020),
        ):
            c_p = Vector((ca * r_off, sa * r_off, pz))
            p_secs.append([
                c_p - tan_v * hw - rad_v * th,
                c_p + tan_v * hw - rad_v * th,
                c_p + tan_v * hw + rad_v * th,
                c_p - tan_v * hw + rad_v * th,
            ])
        add_lofted_sections(bm, p_secs, mat_idx=2, cap_start=True, cap_end=True)

    # 3 Recessed Dorsal Parachute Mortar Housing Caps on upper shoulder
    for mi in range(3):
        mang = -math.pi * 0.5 + mi * (2.0 * math.pi / 3.0)
        mr = 1.06
        add_cylinder_strut(
            bm,
            (mr * math.cos(mang), mr * math.sin(mang), 3.08),
            (mr * math.cos(mang), mr * math.sin(mang), 3.30),
            0.13, 0.12, segs=10, mat_idx=2
        )

    # 7. AFT (-Y / glTF +Z) UMBILICAL SERVICE FLANGE, QUICK-DISCONNECT BLOCK & THERMAL RACEWAY!
    umb_pts = []
    for k in range(6):
        zz = lerp(0.72, 2.75, k / 5.0)
        rr = capsule_radius(zz) + 0.07
        umb_pts.append(Vector((0.0, -rr, zz)))
    u_frames = compute_parallel_frames(umb_pts, initial_up=Vector((1, 0, 0)))
    add_loft_tube(
        bm, u_frames,
        lambda u: [(-0.075, -0.17), (0.075, -0.17), (0.055, 0.17), (-0.055, 0.17)],
        mat_idx=2, cap_start=True, cap_end=True
    )
    # Rectangular armored umbilical quick-disconnect flange box + gold foil thermal blanket + twin cryo ports!
    z_fl = 1.02
    r_fl = capsule_radius(z_fl) + 0.14
    add_beveled_box(bm, (0.0, -r_fl, z_fl), (0.48, 0.24, 0.44), bevel_w=0.03, mat_idx=2, rot_euler=(math.radians(-25.0), 0, 0))
    add_beveled_box(bm, (0.0, -r_fl - 0.08, z_fl + 0.02), (0.36, 0.06, 0.30), bevel_w=0.015, mat_idx=4, rot_euler=(math.radians(-25.0), 0, 0))
    for ux in (-0.10, 0.10):
        add_cylinder_strut(bm, (ux, -r_fl - 0.05, z_fl + 0.04), (ux, -r_fl - 0.18, z_fl + 0.09), 0.042, 0.036, segs=8, mat_idx=1)

    obj = finalize_bmesh_object("Orbital_Reentry_Capsule", bm, mats, sharp_deg=44.0, uv_scale=0.35)
    ground_objects_to_z0([obj])
    return [obj]


# ==============================================================================
# ASSET 4: HADAL BATHYSCAPHE (Hadal)
# Materials: sub_titanium_yellow, sub_dark_frame, viewport_acrylic, led_lens, arm_steel
# ==============================================================================
def build_hadal_bathyscaphe():
    mat_yellow = get_or_create_material(
        "sub_titanium_yellow",
        base_color=(0.92, 0.62, 0.035, 1.0),
        metallic=0.06,
        roughness=0.26,
        coat_weight=0.58,
        coat_roughness=0.07,
    )
    mat_frame = get_or_create_material(
        "sub_dark_frame",
        base_color=(0.085, 0.10, 0.125, 1.0),
        metallic=0.74,
        roughness=0.38,
    )
    mat_acrylic = get_or_create_material(
        "viewport_acrylic",
        base_color=(0.035, 0.13, 0.21, 1.0),
        metallic=0.08,
        roughness=0.035,
        specular=0.90,
        coat_weight=1.0,
        coat_roughness=0.01,
    )
    mat_led = get_or_create_material(
        "led_lens",
        base_color=(0.88, 0.96, 1.0, 1.0),
        metallic=0.0,
        roughness=0.08,
        emission_color=(0.76, 0.94, 1.0, 1.0),
        emission_strength=6.5,
    )
    mat_arm = get_or_create_material(
        "arm_steel",
        base_color=(0.60, 0.64, 0.68, 1.0),
        metallic=0.90,
        roughness=0.22,
    )
    mats = [mat_yellow, mat_frame, mat_acrylic, mat_led, mat_arm]
    # 0=sub_titanium_yellow, 1=sub_dark_frame, 2=viewport_acrylic, 3=led_lens, 4=arm_steel

    # --- PART A: SCULPTED SYNTACTIC-FOAM HYDRODYNAMIC OUTER SHELL (Sub-D!) ---
    # Limiting Factor / Alvin compact deep-ocean submersible:
    # Wide flat-bellied syntactic foam fairing tapering to a hydrodynamic rear stabilizer tail!
    bm_hull = bmesh.new()
    # 11 longitudinal stations from aft tail (y=-2.25) to forward nose bezel (y=+1.68)
    sub_stations = [
        # (y, half_width, z_bot, z_mid, z_top)
        (-2.25, 0.12, 1.25, 1.55, 1.82),  # Tail fairing tip
        (-1.85, 0.36, 1.02, 1.52, 2.04),
        (-1.35, 0.68, 0.72, 1.48, 2.24),
        (-0.75, 0.96, 0.48, 1.44, 2.38),
        (-0.10, 1.12, 0.40, 1.42, 2.45),  # Midship max syntactic-foam buoyancy beam!
        ( 0.55, 1.14, 0.40, 1.42, 2.44),
        ( 1.05, 1.04, 0.48, 1.40, 2.34),
        ( 1.42, 0.84, 0.66, 1.36, 2.12),
        ( 1.65, 0.58, 0.88, 1.34, 1.85),  # Forward nose brow framing acrylic sphere!
    ]
    hull_secs = []
    for y, hw, zb, zm, zt in sub_stations:
        # 12-point super-ellipse hydrodynamic cross-section (flat pressure-sled bottom, rounded top shoulder)
        pts_h = [
            (0.0,       y, zb),
            (hw * 0.62, y, zb + 0.04),
            (hw * 0.96, y, lerp(zb, zm, 0.42)),
            (hw * 1.00, y, zm),
            (hw * 0.94, y, lerp(zm, zt, 0.56)),
            (hw * 0.62, y, zt - 0.06),
            (0.0,       y, zt),
        ]
        ring = [Vector(p) for p in pts_h]
        for p in reversed(pts_h[1:-1]):
            ring.append(Vector((-p[0], p[1], p[2])))
        hull_secs.append(ring)

    def sub_hull_mat(r_i, s_i):
        # Dark protective lower ballast-bay skid belly & side bumper trim strip!
        if s_i in (0, 1, 10, 11):
            return 1
        return 0

    add_lofted_sections(bm_hull, hull_secs, mat_idx=0, mat_fn=sub_hull_mat, cap_start=True, cap_end=True)

    # Smooth Catmull-Clark level-1 Sub-D on outer hydrodynamic shell!
    obj_shell = finalize_subd_mesh(
        "Sub_FoamShell", bm_hull, mats, mirror_x=False, subsurf_levels=1, angle_sharp_deg=48.0, uv_scale=0.35
    )

    # --- PART B: TITANIUM DETAILS, VIEWPORT, THRUSTERS, MANIPULATORS, LEDS, BAIL ---
    bm = bmesh.new()

    # 1. HEAVY TITANIUM LANDING SKIDS & VENTRAL EXO-FRAME (Flush at Z=0.00!)
    for sx in (-1, 1):
        skid_pts = [
            Vector((sx * 0.82, -1.55, 0.16)),
            Vector((sx * 0.82, -1.25, 0.06)),
            Vector((sx * 0.82,  1.05, 0.06)),
            Vector((sx * 0.82,  1.45, 0.24)),  # Upturned front sled ski tip!
        ]
        add_tube_curve(bm, skid_pts, 0.062, segs=10, mat_idx=1, cap_start=True, cap_end=True)
        # Heavy struts linking skids to hull chassis
        for sy in (-1.05, -0.10, 0.85):
            add_cylinder_strut(bm, (sx * 0.82, sy, 0.08), (sx * 0.72, sy, 0.58), 0.052, 0.048, segs=8, mat_idx=1)
        # Side titanium rub-rail fender guard & recessed syntactic equipment bay strakes along waist!
        rail_pts = [
            Vector((sx * 1.06, -0.85, 0.96)),
            Vector((sx * 1.18,  0.00, 0.94)),
            Vector((sx * 1.14,  0.85, 0.96)),
            Vector((sx * 0.96,  1.35, 1.02)),
        ]
        add_tube_curve(bm, rail_pts, 0.044, segs=8, mat_idx=1, cap_start=True, cap_end=True)
        # Upper flank anodized equipment service panel bay + vertical lifting ribs!
        add_beveled_box(bm, (sx * 1.06, -0.35, 1.72), (0.14, 1.18, 0.42), bevel_w=0.03, mat_idx=1)
        for py in (-0.75, -0.35, 0.05):
            add_beveled_box(bm, (sx * 1.13, py, 1.72), (0.04, 0.16, 0.30), bevel_w=0.008, mat_idx=4)
        # Twin titanium acoustic sonar transducer pods tucked beneath nose chin
        add_cylinder_strut(bm, (sx * 0.42, 1.25, 0.62), (sx * 0.42, 1.54, 0.62), 0.085, 0.072, segs=10, mat_idx=1)
        add_cylinder_strut(bm, (sx * 0.42, 1.52, 0.62), (sx * 0.42, 1.56, 0.62), 0.062, 0.055, segs=10, mat_idx=4)

    # Crossbars & ventral sample basket tray between skids
    for sy in (-0.95, 0.05, 0.95):
        add_cylinder_strut(bm, (-0.82, sy, 0.16), (0.82, sy, 0.16), 0.042, 0.042, segs=8, mat_idx=1)
    # Forward drop-weight bumper & titanium sample basket frame
    add_beveled_box(bm, (0.0, 1.28, 0.36), (1.18, 0.44, 0.14), bevel_w=0.025, mat_idx=1)

    # 2. MASSIVE RECESSED HEMISPHERICAL ACRYLIC PRESSURE-SPHERE VIEWPORT W/ TITANIUM BEZEL BOLTS!
    vp_c = Vector((0.0, 1.48, 1.32))
    vp_r = 0.62
    # Deep chamfered titanium pressure-hull seating bezel collar
    bezel_prof = [
        (vp_r * 1.18, -0.18),
        (vp_r * 1.24,  0.02),
        (vp_r * 1.18,  0.14),
        (vp_r * 1.02,  0.18),
        (vp_r * 0.96,  0.08),
        (vp_r * 0.96, -0.06),
    ]
    add_lathe(bm, bezel_prof, segs=28, axis="Y", center=vp_c, mat_idx=1)

    # 16 Machined Brushed Titanium Bezel Flange Bolts around the viewport perimeter!
    for bi in range(16):
        ang = 2.0 * math.pi * bi / 16.0
        br = vp_r * 1.10
        bx = br * math.cos(ang)
        bz = vp_c.z + br * math.sin(ang)
        add_cylinder_strut(bm, (bx, vp_c.y + 0.12, bz), (bx, vp_c.y + 0.19, bz), 0.026, 0.024, segs=6, mat_idx=4)

    # Massive Gleaming Hemispherical Acrylic Pressure Dome (facing +Y forward!)
    dome_prof = []
    for k in range(11):
        ang = (k / 10.0) * math.pi * 0.5
        r = vp_r * 0.98 * math.cos(ang)
        y_off = 0.06 + vp_r * 0.72 * math.sin(ang)
        dome_prof.append((max(0.004, r), y_off))
    add_lathe(bm, dome_prof, segs=28, axis="Y", center=vp_c, mat_idx=2)

    # Dark internal cockpit console ring visible behind dome seam
    add_cylinder_strut(bm, (0.0, vp_c.y - 0.10, vp_c.z), (0.0, vp_c.y + 0.05, vp_c.z), vp_r * 0.92, vp_r * 0.92, segs=20, mat_idx=1)

    # 3. DORSAL CONNING HATCH SAIL, STABILIZER TAIL FIN & TOP RECOVERY BAIL!
    # Raised yellow syntactic sail fairing around pressure hatch
    add_beveled_box(bm, (0.0, 0.15, 2.50), (0.98, 1.25, 0.34), bevel_w=0.10, mat_idx=0)
    # Bolted circular titanium pressure access hatch lid
    add_lathe(
        bm,
        [(0.42, 0.0), (0.44, 0.08), (0.38, 0.15), (0.34, 0.18), (0.01, 0.20)],
        segs=20, axis="Z", center=(0.0, 0.18, 2.64), mat_idx=1
    )
    add_cylinder_strut(bm, (-0.18, 0.18, 2.86), (0.18, 0.18, 2.86), 0.022, 0.022, segs=6, mat_idx=4)

    # Massive Heavy Titanium Top Recovery Bail Arch (for crane launch/recovery!)
    bail_pts = [
        Vector(( 0.0, -0.78, 2.34)),
        Vector(( 0.0, -0.62, 2.94)),
        Vector(( 0.0, -0.32, 3.08)),
        Vector(( 0.0,  0.00, 3.04)),
        Vector(( 0.0,  0.22, 2.68)),
    ]
    add_tube_curve(bm, bail_pts, 0.056, segs=10, mat_idx=4, cap_start=True, cap_end=True)
    # Reinforced twin side gusset collars on recovery bail + acoustic beacon mast
    for sx in (-1, 1):
        add_cylinder_strut(bm, (sx * 0.38, -0.66, 2.36), (0.0, -0.58, 2.90), 0.036, 0.030, segs=6, mat_idx=1)
    add_cylinder_strut(bm, (-0.36, -1.10, 2.20), (-0.36, -1.10, 2.98), 0.026, 0.014, segs=8, mat_idx=4)
    add_uv_sphere(bm, (-0.36, -1.10, 3.02), 0.048, u_segs=10, v_segs=8, mat_idx=3)  # Top strobe transponder!

    # Vertical Hydrodynamic Tail Stabilizer Fin & Horizontal Aft Planes
    fin_secs = [
        [Vector((0, -1.45, 1.98)), Vector((0.08, -1.75, 1.98)), Vector((0, -2.25, 1.98)), Vector((-0.08, -1.75, 1.98))],
        [Vector((0, -1.72, 2.68)), Vector((0.045, -1.95, 2.68)), Vector((0, -2.32, 2.68)), Vector((-0.045, -1.95, 2.68))],
    ]
    add_lofted_sections(bm, fin_secs, mat_idx=0, cap_start=True, cap_end=True)
    for sx in (-1, 1):
        add_beveled_box(
            bm, (sx * 0.56, -1.98, 1.52), (0.72, 0.44, 0.07), bevel_w=0.02, mat_idx=1,
            rot_euler=(0.0, 0.0, sx * math.radians(-14.0))
        )

    # 4. 4 DUCTED SIDE THRUSTER SHROUDS (2 Midship Vectored Vertical + 2 Aft Horizontal!)
    def add_ducted_thruster(center, axis="Y", radius=0.28, length=0.34):
        cx, cy, cz = center
        prof = [
            (radius - 0.02, -length * 0.5),
            (radius + 0.04, -length * 0.35),
            (radius + 0.05,  0.0),
            (radius + 0.04,  length * 0.35),
            (radius - 0.015, length * 0.5),
            (radius - 0.045, length * 0.30),
            (radius - 0.045,-length * 0.30),
        ]
        add_lathe(bm, prof, segs=16, axis=axis, center=center, mat_idx=1, close_profile=True)
        # Central motor hub + 4 pitched propeller blades
        if axis == "Y":
            add_cylinder_strut(bm, (cx, cy - length * 0.45, cz), (cx, cy + length * 0.45, cz), 0.075, 0.065, segs=10, mat_idx=4)
            for bi in range(4):
                ang = bi * math.pi * 0.5 + 0.35
                p_tip = Vector((cx + (radius - 0.055) * math.cos(ang), cy, cz + (radius - 0.055) * math.sin(ang)))
                add_beveled_box(
                    bm, (Vector(center) + p_tip) * 0.5, (radius * 0.78, 0.032, 0.09), bevel_w=0.008, mat_idx=4,
                    rot_euler=(math.radians(28.0), -ang, 0.0)
                )
        else:  # axis == "Z"
            add_cylinder_strut(bm, (cx, cy, cz - length * 0.45), (cx, cy, cz + length * 0.45), 0.072, 0.062, segs=10, mat_idx=4)
            for bi in range(4):
                ang = bi * math.pi * 0.5
                p_tip = Vector((cx + (radius - 0.055) * math.cos(ang), cy + (radius - 0.055) * math.sin(ang), cz))
                add_beveled_box(
                    bm, (Vector(center) + p_tip) * 0.5, (radius * 0.76, 0.085, 0.028), bevel_w=0.006, mat_idx=4,
                    rot_euler=(math.radians(26.0), 0.0, ang)
                )

    for sx in (-1, 1):
        # Midship vertical/vectored hover thruster shroud mounted on sleek wing-stub outrigger
        add_beveled_box(bm, (sx * 1.18, 0.08, 1.56), (0.38, 0.42, 0.14), bevel_w=0.03, mat_idx=0)
        add_ducted_thruster((sx * 1.46, 0.08, 1.56), axis="Z", radius=0.26, length=0.34)
        # Aft main propulsion shrouded thruster pod!
        add_cylinder_strut(bm, (sx * 0.65, -1.42, 1.46), (sx * 1.10, -1.52, 1.46), 0.065, 0.055, segs=8, mat_idx=1)
        add_ducted_thruster((sx * 1.14, -1.55, 1.46), axis="Y", radius=0.29, length=0.38)

    # 5. TWIN FORWARD LED FLOODLIGHT PODS ON BROW LIGHTBAR BOOM!
    # Sweeping protective titanium brow lightbar curving above the acrylic dome
    lbar_pts = [
        Vector((-0.92, 1.32, 2.12)),
        Vector((-0.62, 1.68, 2.26)),
        Vector(( 0.00, 1.82, 2.32)),
        Vector(( 0.62, 1.68, 2.26)),
        Vector(( 0.92, 1.32, 2.12)),
    ]
    add_tube_curve(bm, lbar_pts, 0.034, segs=8, mat_idx=1, cap_start=True, cap_end=True)
    for sx in (-1, 1):
        add_cylinder_strut(bm, (sx * 0.68, 1.15, 2.28), (sx * 0.55, 1.66, 2.26), 0.030, 0.030, segs=6, mat_idx=1)
        # Main Twin High-Output Deep-Sea LED Floodlight Barrels (recessed lens inside finned shroud!)
        for ox, oy, oz, rad_l in ((0.44, 1.76, 2.26, 0.135), (0.84, 1.48, 2.08, 0.10)):
            lc = Vector((sx * ox, oy, oz))
            add_cylinder_strut(bm, lc + Vector((0, -0.18, 0.05)), lc + Vector((0, 0.07, -0.02)), rad_l * 0.96, rad_l * 1.12, segs=14, mat_idx=1)
            # Outer brushed-steel bezel protective lip
            add_cylinder_strut(bm, lc + Vector((0, 0.05, -0.015)), lc + Vector((0, 0.105, -0.03)), rad_l * 1.12, rad_l * 1.06, segs=14, mat_idx=4, cap_start=False, cap_end=False)
            # Glowing LED optical reflector recessed cleanly inside barrel!
            add_cylinder_strut(bm, lc + Vector((0, 0.04, -0.01)), lc + Vector((0, 0.075, -0.022)), rad_l * 0.84, rad_l * 0.80, segs=14, mat_idx=3)

    # 6. DUAL ARTICULATED HYDRAULIC ROBOTIC MANIPULATOR ARMS W/ 3-FINGER CLAWS (Heavy-Duty 7-DOF!)
    for sx in (-1, 1):
        dz_pose = 0.10 if sx < 0 else -0.05
        p_sh = Vector((sx * 0.80, 1.06, 0.68))
        p_el = Vector((sx * 1.02, 1.72, 0.58 + dz_pose * 0.4))
        p_wr = Vector((sx * 0.60, 2.34, 0.78 + dz_pose))

        # Heavy shoulder turret clevis & hydraulic manifold block
        add_cylinder_strut(bm, p_sh - Vector((sx * 0.18, 0.08, 0)), p_sh, 0.11, 0.098, segs=10, mat_idx=1)
        add_uv_sphere(bm, p_sh, 0.105, u_segs=10, v_segs=8, mat_idx=1)

        # Beefy upper arm boom + parallel gleaming hydraulic piston + curved dark hydraulic hose!
        add_cylinder_strut(bm, p_sh, p_el, 0.068, 0.058, segs=10, mat_idx=4)
        add_cylinder_strut(bm, p_sh + Vector((0, -0.02, 0.13)), p_el + Vector((0, -0.04, 0.10)), 0.038, 0.036, segs=8, mat_idx=1)
        add_cylinder_strut(bm, p_sh + Vector((0, -0.02, 0.13)), p_el + Vector((0, -0.02, 0.06)), 0.022, 0.022, segs=8, mat_idx=4)
        # Elbow articulation clevis + braided flex hose loop
        add_uv_sphere(bm, p_el, 0.095, u_segs=10, v_segs=8, mat_idx=1)
        hose_pts = [p_sh + Vector((sx * 0.06, 0.05, -0.07)), p_el + Vector((sx * 0.11, 0.02, -0.10)), p_wr + Vector((sx * 0.05, -0.08, -0.07))]
        add_tube_curve(bm, hose_pts, 0.016, segs=6, mat_idx=1, cap_start=True, cap_end=True)

        # Forearm boom + secondary hydraulic ram + heavy wrist rotator cuff
        add_cylinder_strut(bm, p_el, p_wr, 0.056, 0.048, segs=10, mat_idx=4)
        add_cylinder_strut(bm, p_el + Vector((0, 0, -0.09)), p_wr + Vector((0, -0.09, -0.07)), 0.028, 0.026, segs=8, mat_idx=1)
        fwd_arm = (p_wr - p_el).normalized()
        add_cylinder_strut(bm, p_wr - fwd_arm * 0.07, p_wr + fwd_arm * 0.12, 0.076, 0.068, segs=10, mat_idx=1)

        # Bold Articulated 3-Finger Deep-Sea Grasping Claw!
        up_a = Vector((0, 0, 1))
        rt_a = fwd_arm.cross(up_a).normalized()
        up_a = rt_a.cross(fwd_arm).normalized()
        palm = p_wr + fwd_arm * 0.12
        for fi in range(3):
            fang = fi * (2.0 * math.pi / 3.0) + math.radians(30.0)
            rad_f = rt_a * math.cos(fang) + up_a * math.sin(fang)
            p_f0 = palm + rad_f * 0.050
            p_f1 = palm + rad_f * 0.165 + fwd_arm * 0.18
            p_f2 = palm + rad_f * 0.065 + fwd_arm * 0.36
            add_cylinder_strut(bm, p_f0, p_f1, 0.028, 0.023, segs=6, mat_idx=4)
            add_cylinder_strut(bm, p_f1, p_f2, 0.023, 0.013, segs=6, mat_idx=4)
            add_uv_sphere(bm, p_f1, 0.028, u_segs=6, v_segs=5, mat_idx=1)

    obj_det = finalize_bmesh_object("Sub_Details", bm, mats, sharp_deg=44.0, uv_scale=0.35)
    sub_obj = join_objects([obj_shell, obj_det], "Hadal_Bathyscaphe")
    ground_objects_to_z0([sub_obj])
    return [sub_obj]


# ==============================================================================
# ASSET 5: CALDERA ROVER (Caldera 1200)
# Materials: rover_ceramic_orange, rover_dark_steel, wheel_titanium, rover_glass, lightbar_glow
# Child Wheel Nodes: Wheel_0..5 (pivoted cleanly at each wheel hub center!)
# ==============================================================================
def build_volcanic_wheel(name, side_sign, radius, width, mat_wheel, mat_steel):
    """
    Build a rugged deep-lug titanium volcanic-terrain wheel centered at local (0, 0, 0),
    rotating cleanly around local X axis!
      side_sign = -1 (Left -X) or +1 (Right +X)
    Materials: [mat_wheel, mat_steel]
    """
    bm = bmesh.new()
    hw = width * 0.5
    s = side_sign
    r_drum = radius - 0.048  # base drum beneath chunky grouser lugs

    # 1. Chamfered Deep-Dish Titanium Wheel Drum & Armored Sidewall Rim (mat 0 = wheel_titanium)
    rim_prof = [
        (r_drum * 0.36, -s * hw * 0.85),
        (r_drum * 0.82, -s * hw * 0.85),
        (r_drum * 0.96, -s * hw * 0.98),
        (r_drum,        -s * hw * 0.88),
        (r_drum,         s * hw * 0.88),
        (r_drum * 0.96,  s * hw * 0.98),
        (r_drum * 0.80,  s * hw * 0.94),  # beadlock outer ring lip
        (r_drum * 0.72,  s * hw * 0.70),  # deep dish recess
        (r_drum * 0.34,  s * hw * 0.56),  # hub face
        (r_drum * 0.34,  s * hw * 0.86),  # protruding armored hub boss
        (0.01,           s * hw * 0.92),
    ]
    add_lathe(bm, rim_prof, segs=20, axis="X", center=(0, 0, 0), mat_idx=0)

    # Dark inner beadlock dish accent & hub center cap (mat 1 = rover_dark_steel)
    add_cylinder_strut(bm, (-s * hw * 0.86, 0, 0), (s * hw * 0.58, 0, 0), r_drum * 0.38, r_drum * 0.36, segs=12, mat_idx=1)
    add_cylinder_strut(bm, (s * hw * 0.80, 0, 0), (s * hw * 0.96, 0, 0), r_drum * 0.22, r_drum * 0.18, segs=10, mat_idx=1)

    # 6 Rugged Armored Spokes radiating from hub to beadlock lip!
    for ki in range(6):
        ang = ki * math.pi / 3.0
        ca, sa = math.cos(ang), math.sin(ang)
        add_cylinder_strut(
            bm,
            (s * hw * 0.62, r_drum * 0.32 * ca, r_drum * 0.32 * sa),
            (s * hw * 0.80, r_drum * 0.78 * ca, r_drum * 0.78 * sa),
            0.036, 0.028, segs=6, mat_idx=1
        )

    # 14 Chunky Angled Chevron Volcanic Grouser Lugs wrapping the tread circumference!
    # Keep each lug crisp & lean (8 verts beveled=0 -> 12 tris * 14 = 168 tris/wheel!)
    n_lugs = 14
    lug_h = 0.052
    lug_len = width * 0.48
    lug_thick = 0.072
    r_lug_c = r_drum + lug_h * 0.44
    for li in range(n_lugs):
        ang = 2.0 * math.pi * li / n_lugs
        # Alternating chevron V-pattern lugs left/right halves!
        for half_s in (-1, 1):
            a_l = ang + (0.08 if half_s > 0 else -0.08)
            ca, sa = math.cos(a_l), math.sin(a_l)
            cx = half_s * width * 0.23
            cy = r_lug_c * ca
            cz = r_lug_c * sa
            # Orient lug radially outward along (0, ca, sa) with angled chevron yaw!
            rad_v = Vector((0.0, ca, sa))
            tan_v = Vector((0.0, -sa, ca))
            ax_v = Vector((1.0, 0.0, 0.0))
            skew_ax = (ax_v + tan_v * (0.38 * half_s)).normalized()
            skew_tan = rad_v.cross(skew_ax).normalized()
            rot_m = Matrix((skew_ax, skew_tan, rad_v)).transposed().to_euler("XYZ")
            add_beveled_box(
                bm, (cx, cy, cz), (lug_len, lug_thick, lug_h), bevel_w=0.0, mat_idx=0, rot_euler=rot_m
            )

    obj = finalize_bmesh_object(name, bm, [mat_wheel, mat_steel], sharp_deg=44.0, uv_scale=0.55)
    return obj


def build_caldera_rover():
    mat_orange = get_or_create_material(
        "rover_ceramic_orange",
        base_color=(0.86, 0.24, 0.04, 1.0),
        metallic=0.10,
        roughness=0.32,
        coat_weight=0.35,
        coat_roughness=0.10,
    )
    mat_steel = get_or_create_material(
        "rover_dark_steel",
        base_color=(0.105, 0.115, 0.132, 1.0),
        metallic=0.76,
        roughness=0.40,
    )
    mat_wheel = get_or_create_material(
        "wheel_titanium",
        base_color=(0.38, 0.40, 0.44, 1.0),
        metallic=0.82,
        roughness=0.38,
    )
    mat_glass = get_or_create_material(
        "rover_glass",
        base_color=(0.14, 0.11, 0.055, 1.0),
        metallic=0.32,
        roughness=0.05,
        coat_weight=1.0,
        coat_roughness=0.015,
    )
    mat_glow = get_or_create_material(
        "lightbar_glow",
        base_color=(1.0, 0.86, 0.48, 1.0),
        metallic=0.0,
        roughness=0.10,
        emission_color=(1.0, 0.74, 0.26, 1.0),
        emission_strength=5.8,
    )
    mats = [mat_orange, mat_steel, mat_wheel, mat_glass, mat_glow]
    # 0=rover_ceramic_orange, 1=rover_dark_steel, 2=wheel_titanium, 3=rover_glass, 4=lightbar_glow

    bm = bmesh.new()

    # Exact 6x6 wheel geometry layout (Blender +Y = Forward -> glTF -Z forward!)
    wheel_r = 0.56
    wheel_w = 0.42
    wheel_x = 1.36
    axle_ys = (1.72, 0.02, -1.68)  # Front, Mid, Rear axles!

    # 1. ARMORED CHAMFERED ANGULAR CHASSIS (+Y = Front, ground clearance z=0.56)
    # Main armored faceted hull lofted across 7 crisp angular cross-sections from rear cargo (-2.42) to prow (+2.58)!
    chassis_secs = [
        # (y, hw_bot, hw_mid, hw_top, z_bot, z_belt, z_roof)
        (-2.42, 0.78, 0.96, 0.82, 0.76, 1.24, 1.56),   # Rear cargo transom (low for sample drum!)
        (-1.12, 0.82, 1.02, 0.86, 0.60, 1.24, 1.58),   # Rear deck / cab bulkhead seam
        (-0.88, 0.84, 1.06, 0.86, 0.58, 1.34, 2.08),   # Rear cab bulkhead rising!
        ( 0.55, 0.86, 1.08, 0.84, 0.58, 1.36, 2.12),   # Mid armored cockpit cab
        ( 1.48, 0.84, 1.04, 0.76, 0.60, 1.36, 1.98),   # Front cab A-pillar brow
        ( 2.15, 0.76, 0.94, 0.66, 0.70, 1.28, 1.42),   # Sloped armored hood nose
        ( 2.52, 0.62, 0.78, 0.54, 0.82, 1.12, 1.22),   # Chamfered prow bumper face
    ]
    hull_rings = []
    for y, hwb, hwm, hwt, zb, zm, zt in chassis_secs:
        pts_h = [
            (0.0, y, zb),
            (hwb, y, zb + 0.04),
            (hwm, y, zm),
            (hwt, y, zt),
            (0.0, y, zt + 0.04),
        ]
        ring = [Vector(p) for p in pts_h]
        for p in reversed(pts_h[1:-1]):
            ring.append(Vector((-p[0], p[1], p[2])))
        hull_rings.append(ring)

    def rover_hull_mat(r_i, s_i):
        # Bottom armored belly & lower chine = dark steel (1); upper ceramic armor = safety orange (0)
        if s_i in (0, 1, 6, 7):
            return 1
        return 0

    add_lofted_sections(bm, hull_rings, mat_idx=0, mat_fn=rover_hull_mat, cap_start=True, cap_end=True, smooth=False)

    # 2. HEAT-SHIELDED RIBBED UNDERBODY SKID PLATE & HEAVY BUMPERS
    # Angled front bash skid plate protecting lower prow down to belly
    add_beveled_box(bm, (0.0, 2.30, 0.72), (1.34, 0.68, 0.08), bevel_w=0.02, mat_idx=1, rot_euler=(math.radians(26.0), 0, 0))
    add_beveled_box(bm, (0.0, 0.10, 0.56), (1.56, 3.85, 0.09), bevel_w=0.025, mat_idx=1)
    # Ribbed heat-shield strakes along underbody skid plate
    for rx in (-0.52, -0.18, 0.18, 0.52):
        add_beveled_box(bm, (rx, 0.10, 0.51), (0.06, 3.65, 0.05), bevel_w=0.01, mat_idx=2)
    # Heavy front bull-bar bumper + tow hooks + winch roller
    add_beveled_box(bm, (0.0, 2.60, 0.96), (1.68, 0.24, 0.24), bevel_w=0.04, mat_idx=1)
    for sx in (-1, 1):
        add_beveled_box(bm, (sx * 0.58, 2.74, 0.94), (0.10, 0.16, 0.10), bevel_w=0.015, mat_idx=0)
    # Heavy rear armored bumper
    add_beveled_box(bm, (0.0, -2.52, 0.92), (1.76, 0.22, 0.26), bevel_w=0.035, mat_idx=1)

    # 3. RECESSED ARMORED HEAT-REFLECTIVE COCKPIT WINDOWS & SIDE AIRLOCK DOORS
    # Sloped main panoramic front visor windscreen (recessed into armored bezel frame!)
    add_beveled_box(bm, (0.0, 1.84, 1.69), (1.46, 0.10, 0.58), bevel_w=0.025, mat_idx=1, rot_euler=(math.radians(44.0), 0, 0))
    add_beveled_box(bm, (0.0, 1.87, 1.70), (1.30, 0.05, 0.46), bevel_w=0.012, mat_idx=3, rot_euler=(math.radians(44.0), 0, 0))
    # Central armored windshield mullion bar
    add_beveled_box(bm, (0.0, 1.89, 1.70), (0.075, 0.08, 0.52), bevel_w=0.012, mat_idx=1, rot_euler=(math.radians(44.0), 0, 0))

    # Flanking angular side cockpit windows + armored door hatch frames & fender flares
    for sx in (-1, 1):
        # Angled upper cab side window
        add_beveled_box(
            bm, (sx * 0.97, 0.85, 1.72), (0.08, 1.05, 0.44), bevel_w=0.02, mat_idx=1,
            rot_euler=(0.0, sx * math.radians(-16.0), 0.0)
        )
        add_beveled_box(
            bm, (sx * 0.99, 0.85, 1.72), (0.05, 0.90, 0.34), bevel_w=0.01, mat_idx=3,
            rot_euler=(0.0, sx * math.radians(-16.0), 0.0)
        )
        # Side armored airlock door panel + recessed grab bar
        add_beveled_box(bm, (sx * 1.05, -0.15, 1.38), (0.08, 0.78, 0.84), bevel_w=0.025, mat_idx=0)
        add_cylinder_strut(bm, (sx * 1.13, -0.42, 1.48), (sx * 1.13, -0.42, 1.14), 0.022, 0.022, segs=6, mat_idx=1)
        # Sleeker high-clearance armored wheel-arch flare shields exposing the articulated rocker-bogie arms!
        for ay in axle_ys:
            add_beveled_box(bm, (sx * 1.18, ay, 1.32), (0.34, 0.68, 0.065), bevel_w=0.015, mat_idx=1)
            add_beveled_box(
                bm, (sx * 1.18, ay + 0.44, 1.22), (0.32, 0.24, 0.055), bevel_w=0.012, mat_idx=1,
                rot_euler=(math.radians(-38.0), 0, 0)
            )
            add_beveled_box(
                bm, (sx * 1.18, ay - 0.44, 1.22), (0.32, 0.24, 0.055), bevel_w=0.012, mat_idx=1,
                rot_euler=(math.radians(38.0), 0, 0)
            )
        # Rear thermal radiator louver vents flanking engine bay
        for lv in range(4):
            zl = 1.12 + lv * 0.11
            add_beveled_box(bm, (sx * 1.01, -1.65, zl), (0.08, 0.88, 0.055), bevel_w=0.01, mat_idx=1, rot_euler=(0, sx * math.radians(18), 0))

    # Hood armored ceramic rib accent + front recessed thermal winch hook & sensor bar
    for hx in (-0.36, 0.36):
        add_beveled_box(bm, (hx, 2.22, 1.36), (0.14, 0.56, 0.045), bevel_w=0.012, mat_idx=1, rot_euler=(math.radians(-18.0), 0, 0))

    # 4. ARTICULATED INDEPENDENT ROCKER-BOGIE SUSPENSION SYSTEM (Port & Starboard!)
    for sx in (-1, 1):
        px_pivot = Vector((sx * 0.94,  0.72, 0.86))    # Main chassis rocker differential pivot
        p_bogie_piv = Vector((sx * 1.04, -0.82, 0.82)) # Rear bogie articulation pivot
        p_w0 = Vector((sx * (wheel_x - 0.16), axle_ys[0], wheel_r))
        p_w1 = Vector((sx * (wheel_x - 0.16), axle_ys[1], wheel_r))
        p_w2 = Vector((sx * (wheel_x - 0.16), axle_ys[2], wheel_r))

        # Pivot journal bosses on chassis flank
        add_cylinder_strut(bm, (sx * 0.78, 0.72, 0.86), (sx * 1.06, 0.72, 0.86), 0.11, 0.10, segs=10, mat_idx=1)
        # Forward rocker arm (chassis pivot -> front steering knuckle!)
        add_tube_curve(bm, [px_pivot, Vector((sx * 1.06, 1.32, 0.94)), p_w0 + Vector((0, 0, 0.24)), p_w0], 0.064, segs=8, mat_idx=1)
        # Rearward rocker arm (chassis pivot -> bogie pivot!)
        add_tube_curve(bm, [px_pivot, Vector((sx * 1.02, -0.05, 0.94)), p_bogie_piv], 0.062, segs=8, mat_idx=1)
        add_uv_sphere(bm, p_bogie_piv, 0.095, u_segs=8, v_segs=6, mat_idx=2)

        # Articulated Bogie Beam linking Mid & Rear wheels!
        add_tube_curve(bm, [p_w1, p_w1 + Vector((0, 0, 0.20)), p_bogie_piv, p_w2 + Vector((0, 0, 0.20)), p_w2], 0.056, segs=8, mat_idx=1)

        # Heavy coil-over shock struts + axle drive shafts to all 3 wheels per side!
        for pw in (p_w0, p_w1, p_w2):
            add_cylinder_strut(bm, (sx * 0.78, pw.y, 0.78), pw, 0.048, 0.044, segs=8, mat_idx=2)
            # Hydraulic damper strut angling up to upper chassis mount
            add_cylinder_strut(bm, pw + Vector((-sx * 0.08, 0, 0.18)), (sx * 0.86, pw.y, 1.18), 0.045, 0.040, segs=8, mat_idx=0)
            # Steering motor actuator knuckle cylinder atop each wheel hub
            add_cylinder_strut(bm, pw + Vector((0, 0, 0.12)), pw + Vector((0, 0, 0.34)), 0.065, 0.058, segs=8, mat_idx=2)

    # 5. ROLL-BAR EXO-FRAME, FRONT LED LIGHTBAR, ROOF THERMAL LIDAR MAST & DISH!
    # External tubular steel roll-cage exo-frame wrapping cab roof & rear cargo bay
    for sx in (-1, 1):
        cage_pts = [
            Vector((sx * 0.92,  2.15, 1.38)),
            Vector((sx * 0.84,  1.45, 2.18)),
            Vector((sx * 0.88, -0.88, 2.22)),
            Vector((sx * 0.88, -1.05, 1.66)),
            Vector((sx * 0.88, -2.35, 1.66)),
            Vector((sx * 0.88, -2.42, 1.24)),
        ]
        add_tube_curve(bm, cage_pts, 0.044, segs=8, mat_idx=1, cap_start=True, cap_end=True)
    # Cross roof rack bars tying port & starboard exo-frame together
    for ry, rz in ((1.45, 2.18), (0.35, 2.20), (-0.85, 2.22), (-2.35, 1.66)):
        add_cylinder_strut(bm, (-0.88, ry, rz), (0.88, ry, rz), 0.040, 0.040, segs=8, mat_idx=1)

    # Front High-Output LED Lightbar on roof brow + dual armored bumper flood lamps!
    add_beveled_box(bm, (0.0, 1.48, 2.24), (1.36, 0.16, 0.12), bevel_w=0.025, mat_idx=1)
    add_beveled_box(bm, (0.0, 1.56, 2.24), (1.22, 0.04, 0.075), bevel_w=0.01, mat_idx=4)
    for sx in (-1, 1):
        add_beveled_box(bm, (sx * 0.56, 2.54, 1.14), (0.30, 0.10, 0.12), bevel_w=0.02, mat_idx=1)
        add_beveled_box(bm, (sx * 0.56, 2.59, 1.14), (0.24, 0.04, 0.08), bevel_w=0.008, mat_idx=4)

    # Roof-Mounted Thermal LIDAR Sensor Mast & Parabolic Telemetry Dish!
    # Telescoping tripod LIDAR mast at front-right roof (x=+0.34, y=+0.38, z=2.16..2.92)
    m_base = Vector((0.34, 0.35, 2.16))
    m_top = Vector((0.34, 0.35, 2.86))
    add_cylinder_strut(bm, m_base, m_top, 0.062, 0.048, segs=10, mat_idx=1)
    add_cylinder_strut(bm, m_base + Vector((-0.24, -0.22, 0)), m_top - Vector((0, 0, 0.22)), 0.024, 0.020, segs=6, mat_idx=1)
    add_cylinder_strut(bm, m_base + Vector(( 0.24, -0.22, 0)), m_top - Vector((0, 0, 0.22)), 0.024, 0.020, segs=6, mat_idx=1)
    # Dual-Optics Thermal Stereo Head + Spinning Cylindrical LIDAR Dome!
    add_beveled_box(bm, (0.34, 0.38, 2.88), (0.42, 0.24, 0.18), bevel_w=0.03, mat_idx=0)
    for lx in (0.22, 0.46):
        add_cylinder_strut(bm, (lx, 0.46, 2.88), (lx, 0.54, 2.88), 0.055, 0.052, segs=10, mat_idx=1)
        add_cylinder_strut(bm, (lx, 0.52, 2.88), (lx, 0.555, 2.88), 0.040, 0.038, segs=10, mat_idx=3)
    # Spinning LIDAR puck on top of sensor head
    add_cylinder_strut(bm, (0.34, 0.36, 2.97), (0.34, 0.36, 3.09), 0.088, 0.082, segs=14, mat_idx=2)
    add_cylinder_strut(bm, (0.34, 0.36, 3.00), (0.34, 0.36, 3.06), 0.091, 0.091, segs=14, mat_idx=3)

    # Parabolic High-Gain Volcanic Telemetry Dish on rear-left roof (x=-0.42, y=-0.38, z=2.16..2.75)
    add_cylinder_strut(bm, (-0.42, -0.38, 2.16), (-0.42, -0.38, 2.54), 0.052, 0.045, segs=8, mat_idx=1)
    # Parabolic dish tilted ~38 deg upward & slightly forward-left
    dish_c = Vector((-0.42, -0.38, 2.66))
    dish_dir = Vector((-0.35, 0.55, 0.76)).normalized()
    d_rt = dish_dir.cross(Vector((0, 0, 1))).normalized()
    d_up = d_rt.cross(dish_dir).normalized()
    dish_rings = []
    for ri, (rr, dd) in enumerate(((0.03, 0.0), (0.16, 0.03), (0.30, 0.09), (0.42, 0.18))):
        ring = [dish_c + dish_dir * dd + (d_rt * math.cos(2 * math.pi * k / 16) + d_up * math.sin(2 * math.pi * k / 16)) * rr for k in range(16)]
        dish_rings.append(ring)
    add_lofted_sections(bm, dish_rings, mat_idx=2, cap_start=True, cap_end=False)
    # Feedhorn tripod on dish
    horn_pt = dish_c + dish_dir * 0.36
    add_cylinder_strut(bm, dish_c, horn_pt, 0.022, 0.018, segs=6, mat_idx=1)
    add_uv_sphere(bm, horn_pt, 0.038, u_segs=8, v_segs=6, mat_idx=0)

    # 6. GLOWING MAGMA SAMPLE CONTAINMENT DRUM IN REAR CARGO CRADLE!
    drum_c = Vector((0.0, -1.72, 1.94))
    # Heavy cradle base rails & mounting saddle
    add_beveled_box(bm, (0.0, -1.72, 1.62), (1.36, 0.96, 0.14), bevel_w=0.02, mat_idx=1)
    # Cylindrical insulated titanium sample containment drum lying transversely along X!
    drum_prof = [
        (0.01, -0.72),
        (0.32, -0.68),
        (0.40, -0.60),
        (0.40, -0.44),
        (0.35, -0.42),
        (0.35,  0.42),
        (0.40,  0.44),
        (0.40,  0.60),
        (0.32,  0.68),
        (0.01,  0.72),
    ]
    add_lathe(bm, drum_prof, segs=18, axis="X", center=drum_c, mat_idx=2)
    # Glowing Molten Magma Core Glass Sleeve (mat 4 = lightbar_glow) + Glowing Side Status Rings!
    add_cylinder_strut(bm, (-0.40, drum_c.y, drum_c.z), (0.40, drum_c.y, drum_c.z), 0.372, 0.372, segs=16, mat_idx=4)
    for sx in (-1, 1):
        add_cylinder_strut(bm, (sx * 0.68, drum_c.y, drum_c.z), (sx * 0.74, drum_c.y, drum_c.z), 0.19, 0.16, segs=14, mat_idx=4)
    for ri in range(6):
        ang = ri * math.pi / 3.0
        p0 = Vector((-0.52, drum_c.y + 0.405 * math.cos(ang), drum_c.z + 0.405 * math.sin(ang)))
        p1 = Vector(( 0.52, drum_c.y + 0.405 * math.cos(ang), drum_c.z + 0.405 * math.sin(ang)))
        add_cylinder_strut(bm, p0, p1, 0.026, 0.026, segs=6, mat_idx=1)

    chassis_obj = finalize_bmesh_object("Caldera_Rover", bm, mats, sharp_deg=44.0, uv_scale=0.45)

    # 7. 6 ARTICULATED CHILD WHEEL NODES: Wheel_0..Wheel_5 (Flush at Z=0.00!)
    wheel_specs = [
        ("Wheel_0", -1, (-wheel_x, axle_ys[0], wheel_r)),  # Front-Left
        ("Wheel_1",  1, ( wheel_x, axle_ys[0], wheel_r)),  # Front-Right
        ("Wheel_2", -1, (-wheel_x, axle_ys[1], wheel_r)),  # Mid-Left
        ("Wheel_3",  1, ( wheel_x, axle_ys[1], wheel_r)),  # Mid-Right
        ("Wheel_4", -1, (-wheel_x, axle_ys[2], wheel_r)),  # Rear-Left
        ("Wheel_5",  1, ( wheel_x, axle_ys[2], wheel_r)),  # Rear-Right
    ]
    wheel_objs = []
    for wname, s_sign, wpos in wheel_specs:
        w_obj = build_volcanic_wheel(wname, s_sign, wheel_r, wheel_w, mat_wheel, mat_steel)
        w_obj.location = Vector(wpos)
        w_obj.parent = chassis_obj
        wheel_objs.append(w_obj)

    all_objs = [chassis_obj] + wheel_objs
    ground_objects_to_z0(all_objs)
    return all_objs


# ==============================================================================
# ASSET 6: CURSED GALLEON (The Flying Dutchman)
# Materials: galleon_weathered_wood, galleon_tattered_sail, galleon_bronze_barnacle, lantern_ghost_glow
# ==============================================================================
def add_tattered_billowing_sail(
    bm,
    yard_center,
    yard_span,
    sail_height,
    yaw_rad=0.0,
    billow_depth=1.25,
    mat_idx=1,
    seed=1,
    taper_top=0.88,
    nx=12,
    nz=9,
    tear_severity=0.48,
):
    """
    Build a lush wind-billowing 3D curved tattered sail suspended below a yardarm,
    with smooth double-curved wind belly (+Y forward!) and organic sculpted jagged
    V-tears, ragged shreds & ripped vertical gaps along the lower hem and leeches!
    """
    rng = random.Random(seed)
    cy, sy = math.cos(yaw_rad), math.sin(yaw_rad)
    # Local right along yardarm, forward perpendicular to yardarm (+Y wind push!)
    right_v = Vector((cy, sy, 0.0))
    fwd_v = Vector((-sy, cy, 0.0))
    uv_layer = bm.loops.layers.uv.verify()

    # Generate jagged organic bottom-hem tear profile & upper-hem slight droop per column!
    hem_cut = []
    for ix in range(nx + 1):
        u = ix / nx  # 0 (port) -> 1 (starboard)
        # Dramatic jagged triangular shred waves + asymmetric wind-ripped notches!
        wave = (
            0.22 * math.sin(u * math.pi * 4.7 + seed * 1.3)
            + 0.16 * math.cos(u * math.pi * 9.3 + seed * 2.1)
            + rng.uniform(-0.14, 0.14)
        )
        # Deep dramatic claw-like V-rips at 2-3 points across the sail hem
        rip = 0.0
        for rc, rw, rd in ((0.24 + 0.06 * (seed % 3), 0.10, 0.36), (0.68 - 0.05 * (seed % 2), 0.12, 0.42)):
            dist = abs(u - rc)
            if dist < rw:
                rip = max(rip, rd * (1.0 - dist / rw))
        cut = clamp(0.10 + tear_severity * (0.35 + wave + rip), 0.04, 0.62)
        hem_cut.append(cut)

    # Create 2D grid of sculpted pillowed vertices!
    grid = []
    for iz in range(nz + 1):
        v = iz / nz  # 0 (yardarm top) -> 1 (tattered bottom hem!)
        row = []
        for ix in range(nx + 1):
            u = ix / nx
            su = u * 2.0 - 1.0  # -1 .. +1
            # Slight trapezoidal sail spread wider toward clew bottom + subtle ragged side fluttering
            half_w = yard_span * 0.5 * lerp(taper_top, 1.08, v)
            leech_flutter = 0.14 * math.sin(v * math.pi * 3.5 + seed) * (abs(su) ** 2)
            local_x = su * half_w + math.copysign(leech_flutter, su)

            # Vertical drop stops organically at the jagged tattered bottom hem!
            max_drop = sail_height * (1.0 - hem_cut[ix])
            # Gentle catenary sag along yard top + ragged strip hanging at bottom
            local_z = -v * max_drop - 0.12 * math.sin(u * math.pi) * (1.0 - v)

            # Lush aerodynamic wind billow bellies forward (+Y) strongest in mid-lower canvas!
            horiz_belly = math.sin(clamp(u, 0.0, 1.0) * math.pi) ** 0.72
            vert_belly = math.sin(clamp(v, 0.0, 1.0) * math.pi * 0.88) ** 0.78
            # Extra organic wind-whipped ripple folds near tattered lower hem!
            ripple = 0.16 * math.sin(u * math.pi * 5.0 + v * 2.5 + seed) * (v ** 1.4)
            local_fwd = billow_depth * (0.20 + 0.80 * horiz_belly) * vert_belly + ripple

            wp = yard_center + right_v * local_x + fwd_v * local_fwd + Vector((0.0, 0.0, local_z))
            row.append(bm.verts.new(wp))
        grid.append(row)

    # Selectively omit a few shredded internal tear holes & bottom-edge missing shred quads!
    hole_cells = set()
    for _ in range(max(2, nx // 3)):
        hi = rng.randint(2, nx - 3)
        hj = rng.randint(nz - 3, nz - 1)
        hole_cells.add((hj, hi))
        if hj + 1 < nz:
            hole_cells.add((hj + 1, hi))
    # Also punch 1 mid-sail cannonball/wind rip slit on larger sails
    if nx >= 10:
        rh_x = rng.randint(3, nx - 4)
        rh_z = rng.randint(3, nz - 4)
        hole_cells.add((rh_z, rh_x))

    for iz in range(nz):
        for ix in range(nx):
            if (iz, ix) in hole_cells:
                continue
            v00 = grid[iz][ix]
            v01 = grid[iz][ix + 1]
            v11 = grid[iz + 1][ix + 1]
            v10 = grid[iz + 1][ix]
            try:
                f = bm.faces.new((v00, v01, v11, v10))
            except ValueError:
                continue
            f.material_index = mat_idx
            f.smooth = True
            u0, u1 = ix / nx, (ix + 1) / nx
            vv0, vv1 = iz / nz, (iz + 1) / nz
            for l, uv in zip(f.loops, ((u0, vv0), (u1, vv0), (u1, vv1), (u0, vv1))):
                l[uv_layer].uv = uv


def build_cursed_galleon():
    mat_wood = get_or_create_material(
        "galleon_weathered_wood",
        base_color=(0.072, 0.060, 0.050, 1.0),
        metallic=0.04,
        roughness=0.76,
    )
    mat_sail = get_or_create_material(
        "galleon_tattered_sail",
        base_color=(0.52, 0.58, 0.54, 1.0),
        metallic=0.0,
        roughness=0.86,
        double_sided=True,
    )
    mat_bronze = get_or_create_material(
        "galleon_bronze_barnacle",
        base_color=(0.20, 0.44, 0.35, 1.0),
        metallic=0.72,
        roughness=0.42,
    )
    mat_ghost = get_or_create_material(
        "lantern_ghost_glow",
        base_color=(0.24, 0.98, 0.74, 1.0),
        metallic=0.0,
        roughness=0.14,
        emission_color=(0.16, 0.98, 0.68, 1.0),
        emission_strength=5.8,
    )
    mats = [mat_wood, mat_sail, mat_bronze, mat_ghost]
    # 0=galleon_weathered_wood, 1=galleon_tattered_sail, 2=galleon_bronze_barnacle, 3=lantern_ghost_glow

    bm = bmesh.new()

    # 1. HIGH SCULPTED CURVED BAROQUE TUMBLEHOME HULL (+Y = Bow -> glTF -Z forward, keel at Z=0!)
    # Classic soaring 17th-century Dutch/Spanish galleon profile: deep keel, wide belly,
    # pronounced inward tumblehome, low waist, bold forecastle, towering aft sterncastle!
    galleon_stations = [
        # (y_keel, y_rail, hb_belly, hb_rail, z_keel, z_belly, z_deck, z_rail)
        (-8.10, -9.60, 1.78, 1.32, 1.75, 3.05, 5.40, 6.85),   # Towering overhanging stern transom!
        (-7.10, -8.15, 2.24, 1.62, 0.85, 2.35, 4.95, 6.25),   # Poop castle
        (-5.60, -6.20, 2.68, 1.98, 0.36, 1.85, 4.45, 5.55),   # Quarterdeck step
        (-3.60, -3.85, 2.98, 2.24, 0.22, 1.62, 3.80, 4.72),   # Aft waist
        (-1.20, -1.25, 3.12, 2.38, 0.20, 1.54, 3.48, 4.32),   # Midship widest belly + dramatic tumblehome!
        ( 1.20,  1.25, 3.06, 2.34, 0.20, 1.56, 3.52, 4.38),
        ( 3.40,  3.60, 2.76, 2.12, 0.24, 1.68, 3.82, 4.75),   # Forward waist rising to forecastle
        ( 5.40,  5.85, 2.14, 1.68, 0.42, 1.95, 4.25, 5.25),   # Forecastle bulwark
        ( 6.90,  7.65, 1.18, 0.96, 0.88, 2.40, 4.52, 5.42),   # Bluff Baroque bow cheek
        ( 7.80,  8.85, 0.22, 0.16, 1.72, 3.00, 4.65, 5.38),   # Cutwater stem
    ]

    hull_secs = []
    for yk, yr, hbb, hbr, zk, zb, zd, zr in galleon_stations:
        pts_h = [
            (0.0,         yk,                 zk),
            (hbb * 0.58,  lerp(yk, yr, 0.18), lerp(zk, zb, 0.52)),
            (hbb * 1.00,  lerp(yk, yr, 0.42), zb),                 # Wide curved bilge belly
            (hbb * 0.96,  lerp(yk, yr, 0.65), lerp(zb, zd, 0.52)), # Lower tumblehome curve
            (hbr * 1.04,  lerp(yk, yr, 0.84), zd),                 # Upper gun-deck tumblehome
            (hbr * 0.96,  yr,                 zr),                 # Bulwark outer top rail
            (hbr * 0.84,  yr,                 zr),                 # Bulwark inner caprail
            (hbr * 0.84,  lerp(yk, yr, 0.84), zd + 0.06),          # Recessed weather deck
            (0.0,         lerp(yk, yr, 0.84), zd + 0.14),          # Cambered deck centerline
        ]
        ring = [Vector(p) for p in pts_h]
        for p in reversed(pts_h[1:-1]):
            ring.append(Vector((-p[0], p[1], p[2])))
        hull_secs.append(ring)

    def galleon_hull_mat(r_i, s_i):
        # Barnacle-encrusted verdigris bronze caprails & upper ornate sheer band!
        if s_i in (5, 10):
            return 2
        return 0

    add_lofted_sections(bm, hull_secs, mat_idx=0, mat_fn=galleon_hull_mat, cap_start=True, cap_end=True)

    # Heavy Waterlogged Keel, Sternpost & Massive Hanging Rudder Blade (Flush at Z=0.00!)
    keel_pts = [
        Vector((0.0, -7.85, 0.22)),
        Vector((0.0, -5.60, 0.10)),
        Vector((0.0,  4.80, 0.10)),
        Vector((0.0,  7.20, 0.72)),
        Vector((0.0,  8.95, 4.30)),
    ]
    kf = compute_parallel_frames(keel_pts, initial_up=Vector((1, 0, 0)))
    add_loft_tube(bm, kf, lambda u: [(-0.20, -0.20), (0.20, -0.20), (0.20, 0.20), (-0.20, 0.20)], mat_idx=0, cap_start=True, cap_end=True)
    # Massive sternpost rudder blade hanging aft of keel
    add_beveled_box(bm, (0.0, -8.38, 1.38), (0.24, 0.96, 2.45), bevel_w=0.03, mat_idx=0, rot_euler=(math.radians(-10.0), 0, 0))

    # Sweeping Protruding Wooden Wales / Rub-Strakes + Barnacle-Bronze Broadside Cannon Muzzles!
    for sx in (-1, 1):
        for idx_s, rad_w, m_i in ((2, 0.11, 0), (3, 0.095, 2), (4, 0.085, 0)):
            w_pts = [sec[idx_s] if sx > 0 else sec[len(sec) - idx_s] for sec in hull_secs]
            add_tube_curve(bm, w_pts, rad_w, segs=6, mat_idx=m_i, cap_start=True, cap_end=True)
        # Double row of cursed broadside bronze cannon barrels protruding through hull flanks!
        for gy in (-4.2, -2.4, -0.6, 1.2, 3.0, 4.6):
            # Lower gun deck muzzles
            hb_l = 2.86 if abs(gy) < 2.8 else 2.38
            add_cylinder_strut(bm, (sx * (hb_l - 0.22), gy, 2.68), (sx * (hb_l + 0.34), gy, 2.72), 0.12, 0.095, segs=8, mat_idx=2)
            # Upper weather deck muzzles
            hb_u = 2.26 if abs(gy) < 2.8 else 1.88
            add_cylinder_strut(bm, (sx * (hb_u - 0.18), gy, 3.92), (sx * (hb_u + 0.26), gy, 3.96), 0.10, 0.08, segs=8, mat_idx=2)

    # 2. TIERED AFT BAROQUE STERNCASTLE BALCONIES & ORNATE MULLIONED LANTERN WINDOWS!
    # Tiered cascading aft stern galleries (z = 4.6..7.6m) with curved Baroque crown taffrail!
    # Lower Captain's gallery balcony (y=-9.35, z=5.05) + Upper Admiral's gallery (y=-9.75, z=6.45)
    add_beveled_box(bm, (0.0, -8.45, 5.75), (3.05, 2.25, 2.35), bevel_w=0.12, mat_idx=0)
    # Tier 1 Balcony Deck & Balustrade
    add_beveled_box(bm, (0.0, -9.62, 4.78), (3.25, 0.62, 0.22), bevel_w=0.05, mat_idx=2)
    # Tier 2 Balcony Deck & Balustrade
    add_beveled_box(bm, (0.0, -9.76, 6.08), (2.92, 0.56, 0.20), bevel_w=0.05, mat_idx=2)
    # Ornate arched Baroque Crown Taffrail cornice atop sterncastle!
    crown_pts = [
        Vector((-1.42, -9.65, 7.22)),
        Vector((-0.88, -9.75, 7.68)),
        Vector(( 0.00, -9.80, 7.92)),
        Vector(( 0.88, -9.75, 7.68)),
        Vector(( 1.42, -9.65, 7.22)),
    ]
    add_tube_curve(bm, crown_pts, 0.14, segs=8, mat_idx=2, cap_start=True, cap_end=True)

    # Ornate Glowing Ghost-Emerald Mullioned Stern Windows (2 cascading tiers!)
    for tier_z, tier_y, n_win, win_sp, win_h in (
        (5.45, -9.60, 5, 0.52, 0.84),
        (6.72, -9.66, 4, 0.54, 0.78),
    ):
        for wi in range(n_win):
            wx = (wi - (n_win - 1) * 0.5) * win_sp
            # Glowing spectral seafoam-emerald glass pane (mat 3 = lantern_ghost_glow)
            add_beveled_box(bm, (wx, tier_y, tier_z), (0.36, 0.08, win_h), bevel_w=0.015, mat_idx=3)
            # Baroque bronze arched mullion lattice bars
            add_beveled_box(bm, (wx, tier_y - 0.04, tier_z), (0.38, 0.05, 0.055), bevel_w=0.01, mat_idx=2)
            add_beveled_box(bm, (wx, tier_y - 0.04, tier_z), (0.055, 0.05, win_h + 0.04), bevel_w=0.01, mat_idx=2)
        # Flanking carved Baroque pilasters between windows
        for pi in range(n_win + 1):
            px = (pi - n_win * 0.5) * win_sp
            add_cylinder_strut(bm, (px, tier_y - 0.06, tier_z - win_h * 0.58), (px, tier_y - 0.06, tier_z + win_h * 0.58), 0.055, 0.048, segs=6, mat_idx=2)

    # Side Quarter-Gallery Projecting Turret Windows (glowing eerie green!)
    for sx in (-1, 1):
        for wz, wy in ((5.42, -8.65), (6.65, -8.55)):
            add_beveled_box(bm, (sx * 1.62, wy, wz), (0.28, 1.35, 0.78), bevel_w=0.04, mat_idx=2)
            add_beveled_box(bm, (sx * 1.74, wy, wz), (0.06, 1.10, 0.58), bevel_w=0.01, mat_idx=3)
            for m_off in (-0.36, 0.0, 0.36):
                add_beveled_box(bm, (sx * 1.76, wy + m_off, wz), (0.05, 0.05, 0.62), bevel_w=0.008, mat_idx=2)

    # 3 Towering Octagonal Ornate Ghost-Glowing Stern Taffrail Lanterns!
    for lx, ly, lz, lscale in ((-1.08, -9.82, 8.22, 0.88), (0.0, -9.90, 8.62, 1.12), (1.08, -9.82, 8.22, 0.88)):
        add_cylinder_strut(bm, (lx, ly + 0.12, lz - 0.72), (lx, ly, lz - 0.30 * lscale), 0.055, 0.042, segs=6, mat_idx=2)
        # Octagonal glowing glass core
        add_cylinder_strut(bm, (lx, ly, lz - 0.30 * lscale), (lx, ly, lz + 0.32 * lscale), 0.20 * lscale, 0.26 * lscale, segs=8, mat_idx=3)
        # Ornate pointed bronze cupola cap & bottom finial
        add_cylinder_strut(bm, (lx, ly, lz + 0.30 * lscale), (lx, ly, lz + 0.74 * lscale), 0.30 * lscale, 0.02, segs=8, mat_idx=2)
        add_cylinder_strut(bm, (lx, ly, lz - 0.48 * lscale), (lx, ly, lz - 0.28 * lscale), 0.03, 0.22 * lscale, segs=8, mat_idx=2)

    # 3. CARVED FIGUREHEAD PROW & STEEVED BOWSPRIT (+Y extending to y=+14.6m!)
    # Curved Baroque Beakhead Knee Timbers & Headrails
    for sx in (-1, 1):
        beak_pts = [
            Vector((sx * 0.92,  7.45, 5.15)),
            Vector((sx * 0.52,  8.85, 4.88)),
            Vector((sx * 0.22, 10.25, 5.25)),
        ]
        add_tube_curve(bm, beak_pts, 0.085, segs=6, mat_idx=2, cap_start=True, cap_end=True)
    # Sweeping Carved Spectral Baroque Figurehead Statue leaning boldly off the cutwater!
    fig_pts = [
        Vector((0.0,  8.55, 4.10)),
        Vector((0.0,  9.35, 4.48)),
        Vector((0.0, 10.15, 4.85)),
        Vector((0.0, 10.75, 5.18)),
    ]
    ff = compute_parallel_frames(fig_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, ff,
        lambda u: [
            (-0.28 * (1 - 0.45 * u), -0.22 * (1 - 0.3 * u)),
            ( 0.28 * (1 - 0.45 * u), -0.22 * (1 - 0.3 * u)),
            ( 0.22 * (1 - 0.40 * u),  0.34 * (1 - 0.2 * u)),
            (-0.22 * (1 - 0.40 * u),  0.34 * (1 - 0.2 * u)),
        ],
        mat_idx=2, cap_start=True, cap_end=True
    )
    # Figurehead sculpted hooded skull head + sweeping spectral wings + glowing eyes/lantern!
    add_uv_sphere(bm, (0.0, 10.90, 5.38), 0.24, u_segs=10, v_segs=8, mat_idx=2)
    add_uv_sphere(bm, (0.0, 11.12, 5.05), 0.14, u_segs=8, v_segs=6, mat_idx=3)  # Spectral prow orb!
    for sx in (-1, 1):
        wing_pts = [
            Vector((sx * 0.18, 10.15, 4.95)),
            Vector((sx * 0.65,  9.65, 5.38)),
            Vector((sx * 0.92,  8.95, 5.65)),
        ]
        add_tube_curve(bm, wing_pts, 0.09, segs=6, mat_idx=2, radius_end=0.025)

    # Heavy Steeved Bowsprit & Spritsail Yardarm!
    bow_p0 = Vector((0.0, 6.80, 4.85))
    bow_p1 = Vector((0.0, 14.35, 7.95))
    add_cylinder_strut(bm, bow_p0, bow_p1, 0.26, 0.095, segs=10, mat_idx=0)
    # Small spritsail masthead top & yard
    add_cylinder_strut(bm, (0.0, 12.10, 7.02), (0.0, 12.10, 9.55), 0.10, 0.055, segs=8, mat_idx=0)
    add_cylinder_strut(bm, (-2.15, 11.55, 6.72), (2.15, 11.55, 6.72), 0.085, 0.065, segs=8, mat_idx=0)

    # 4. 3 TAPERED MASTS W/ CROW'S NESTS, YARDARMS, SHROUDS & WIND-BILLOWING TATTERED SAILS!
    # Slight yardarm brace angle (~11 deg) adds dramatic 3D sweep & reveals hull + stern together!
    yard_yaw = math.radians(-11.0)
    cy_y, sy_y = math.cos(yard_yaw), math.sin(yard_yaw)
    yard_dir = Vector((cy_y, sy_y, 0.0))

    # Mast specs: (name, y_pos, z_deck, h_top, r_base, nest_zs, yards[(z, span, sail_h, billow, seed)])
    mast_specs = [
        (
            "Fore", 4.35, 3.85, 16.30, 0.28,
            (9.80, 13.45),
            [
                ( 9.35, 7.80, 4.10, 1.35, 11),  # Fore Course
                (13.15, 5.60, 3.25, 1.05, 12),  # Fore Topsail
            ],
        ),
        (
            "Main", -0.35, 3.45, 19.35, 0.34,
            (10.85, 15.10),
            [
                (10.35, 9.60, 4.85, 1.65, 21),  # Main Course (hero grand sail!)
                (14.75, 7.10, 3.75, 1.25, 22),  # Main Topsail
                (17.95, 4.40, 2.55, 0.85, 23),  # Main Topgallant
            ],
        ),
        (
            "Mizzen", -5.25, 4.65, 14.80, 0.24,
            (10.15,),
            [
                ( 9.75, 5.80, 3.15, 1.00, 31),  # Mizzen Topsail
            ],
        ),
    ]

    mast_tops = []
    for m_name, my, z_deck, h_top, r_base, nest_zs, yards in mast_specs:
        # Gently raked tapered mast (slight aft rake of 3 deg for authentic galleon grace!)
        rake_x = 0.0
        p_bot = Vector((0.0, my, z_deck - 0.15))
        p_top = Vector((0.0, my - 0.42, h_top))
        add_cylinder_strut(bm, p_bot, p_top, r_base, r_base * 0.24, segs=10, mat_idx=0)
        mast_tops.append((my, p_bot, p_top))

        # Ribbed Octagonal Crow's Nests (Fighting Tops) w/ flared rim & knee braces!
        for ni, nz in enumerate(nest_zs):
            u_n = (nz - z_deck) / (h_top - z_deck)
            nc = p_bot.lerp(p_top, u_n)
            nr = lerp(0.95, 0.62, ni) * (r_base / 0.30)
            nest_prof = [
                (r_base * 0.72, -0.38),
                (nr * 0.92,     -0.06),
                (nr * 1.04,      0.04),
                (nr * 1.12,      0.34),  # Flared basket parapet!
                (nr * 1.00,      0.34),
                (nr * 0.92,      0.04),
                (r_base * 0.65,  0.04),
            ]
            add_lathe(bm, nest_prof, segs=10, axis="Z", center=nc, mat_idx=0)
            # Bronze-barnacle rim ring around crow's nest
            add_lathe(bm, [(nr * 1.05, 0.28), (nr * 1.15, 0.35), (nr * 1.00, 0.36)], segs=10, axis="Z", center=nc, mat_idx=2)

        # Crossed Yardarms + Wind-Billowing Jagged Tattered Sails!
        for yz, yspan, sh, billow, seed in yards:
            u_y = (yz - z_deck) / (h_top - z_deck)
            yc = p_bot.lerp(p_top, u_y) + Vector((0.0, 0.22, 0.0))  # Slung just forward of mast!
            p_yl = yc - yard_dir * (yspan * 0.5)
            p_yr = yc + yard_dir * (yspan * 0.5)
            add_cylinder_strut(bm, p_yl, yc, 0.055, 0.135, segs=8, mat_idx=0)
            add_cylinder_strut(bm, yc, p_yr, 0.135, 0.055, segs=8, mat_idx=0)

            # Lush 3D Wind-Billowing Tattered Torn Sail!
            add_tattered_billowing_sail(
                bm,
                yard_center=yc,
                yard_span=yspan * 0.92,
                sail_height=sh,
                yaw_rad=yard_yaw,
                billow_depth=billow,
                mat_idx=1,
                seed=seed,
                taper_top=0.90,
                nx=11 if yspan > 6.5 else 9,
                nz=8 if sh > 3.5 else 7,
                tear_severity=0.46,
            )

        # Standing Shroud Stays anchoring crow's nest down to port & starboard hull channels!
        u_sh = (nest_zs[0] - z_deck) / (h_top - z_deck)
        p_sh_top = p_bot.lerp(p_top, u_sh)
        hb_ch = 2.42 if abs(my) < 3.0 else 1.88
        for sx in (-1, 1):
            for dy_s in (-0.85, 0.0, 0.85):
                add_cylinder_strut(bm, p_sh_top, (sx * hb_ch, my + dy_s - 0.30, z_deck + 0.65), 0.024, 0.024, segs=5, mat_idx=0)

    # Forward Spritsail Tattered Billowing Sail + Iconic Angled Mizzen Lateen Spanker Sail!
    add_tattered_billowing_sail(
        bm,
        yard_center=Vector((0.0, 11.55, 6.68)),
        yard_span=3.85,
        sail_height=2.45,
        yaw_rad=yard_yaw * 0.6,
        billow_depth=0.72,
        mat_idx=1,
        seed=41,
        taper_top=0.92,
        nx=8,
        nz=6,
        tear_severity=0.52,
    )
    # Swept diagonal Mizzen Lateen Yard + Billowing Tattered Lateen Spanker Sail over sterncastle!
    lat_p0 = Vector((0.18, -3.45, 6.25))
    lat_p1 = Vector((-0.18, -10.25, 12.15))
    add_cylinder_strut(bm, lat_p0, lat_p1, 0.09, 0.055, segs=8, mat_idx=0)
    # Build curved tattered triangular/trapezoidal lateen spanker cloth hanging below diagonal mizzen yard!
    uv_layer = bm.loops.layers.uv.verify()
    lat_grid = []
    lat_nx, lat_nz = 9, 7
    rng_lat = random.Random(77)
    for iz in range(lat_nz + 1):
        v = iz / lat_nz
        row = []
        for ix in range(lat_nx + 1):
            u = ix / lat_nx
            top_pt = lat_p0.lerp(lat_p1, u)
            drop_h = lerp(0.85, 4.10, u) * (1.0 - 0.25 * abs(math.sin(u * 11.0)))
            tear_z = 0.42 * abs(math.sin(u * math.pi * 5.2)) + rng_lat.uniform(-0.18, 0.18)
            z_off = -v * max(0.35, drop_h - tear_z)
            # Billows sideways to starboard (+X) in the cursed gale!
            x_billow = 1.15 * math.sin(u * math.pi) * math.sin(v * math.pi * 0.85)
            row.append(bm.verts.new(top_pt + Vector((x_billow, 0.0, z_off))))
        lat_grid.append(row)
    for iz in range(lat_nz):
        for ix in range(lat_nx):
            if iz >= lat_nz - 2 and ix in (3, 6):
                continue
            try:
                f = bm.faces.new((lat_grid[iz][ix], lat_grid[iz][ix + 1], lat_grid[iz + 1][ix + 1], lat_grid[iz + 1][ix]))
                f.material_index = 1
                f.smooth = True
                for l, uv in zip(f.loops, ((ix / lat_nx, iz / lat_nz), ((ix + 1) / lat_nx, iz / lat_nz), ((ix + 1) / lat_nx, (iz + 1) / lat_nz), (ix / lat_nx, (iz + 1) / lat_nz))):
                    l[uv_layer].uv = uv
            except ValueError:
                pass

    # Hanging Weathered Iron/Bronze Anchors on Port & Starboard Catheads + Baroque Forecastle Rail!
    for sx in (-1, 1):
        add_cylinder_strut(bm, (sx * 1.45, 6.25, 5.10), (sx * 2.15, 6.65, 5.25), 0.11, 0.09, segs=6, mat_idx=0)
        # Hanging anchor shank & curved fluke arms
        anc_top = Vector((sx * 2.05, 6.58, 5.15))
        anc_bot = Vector((sx * 2.05, 6.58, 3.65))
        add_cylinder_strut(bm, anc_top, anc_bot, 0.055, 0.050, segs=6, mat_idx=2)
        add_tube_curve(bm, [anc_bot + Vector((0, -0.52, 0.35)), anc_bot, anc_bot + Vector((0, 0.52, 0.35))], 0.055, segs=6, mat_idx=2)
        # Vertical Baroque hull framing ribs along midship tumblehome flanks!
        for ry_rib in (-4.8, -3.0, -1.2, 0.6, 2.4, 4.2):
            hb_b = 2.95 if abs(ry_rib) < 2.8 else 2.42
            hb_t = 2.28 if abs(ry_rib) < 2.8 else 1.86
            add_cylinder_strut(bm, (sx * hb_b, ry_rib, 1.95), (sx * hb_t, ry_rib, 4.35), 0.065, 0.055, segs=5, mat_idx=2)

    # Standing Forestays linking Mizzen -> Main -> Fore -> Bowsprit!
    add_cylinder_strut(bm, mast_tops[0][2] - Vector((0, 0, 1.5)), bow_p1, 0.026, 0.026, segs=5, mat_idx=0)
    add_cylinder_strut(bm, mast_tops[1][2] - Vector((0, 0, 1.8)), mast_tops[0][1] + Vector((0, 0, 6.0)), 0.028, 0.028, segs=5, mat_idx=0)
    add_cylinder_strut(bm, mast_tops[2][2] - Vector((0, 0, 1.4)), mast_tops[1][1] + Vector((0, 0, 7.2)), 0.026, 0.026, segs=5, mat_idx=0)

    # Glowing Ghost Deck Lantern on Forecastle Bow & Mainmast Crow's Nest!
    add_cylinder_strut(bm, (0.0, 6.45, 5.15), (0.0, 6.45, 5.55), 0.16, 0.18, segs=8, mat_idx=3)
    add_cylinder_strut(bm, (0.0, 6.45, 5.55), (0.0, 6.45, 5.82), 0.22, 0.02, segs=8, mat_idx=2)

    obj = finalize_bmesh_object("Cursed_Galleon", bm, mats, sharp_deg=48.0, uv_scale=0.18)
    ground_objects_to_z0([obj])
    return [obj]


# ==============================================================================
# ASSET REGISTRY
# ==============================================================================
ASSET_BUILDERS = [
    ("trimaran", "hydrofoil_trimaran.glb",      build_hydrofoil_trimaran),
    ("frigate",  "aether_frigate.glb",          build_aether_frigate),
    ("capsule",  "orbital_reentry_capsule.glb", build_orbital_reentry_capsule),
    ("sub",      "hadal_bathyscaphe.glb",       build_hadal_bathyscaphe),
    ("rover",    "caldera_rover.glb",           build_caldera_rover),
    ("galleon",  "cursed_galleon.glb",          build_cursed_galleon),
]


# ==============================================================================
# CYCLES 32SPP + OIDN STUDIO CONTACT SHEET RENDERER (1800x1000 3x2 Gallery)
# Re-imports actual exported GLB files to verify real glTF 2.0 fidelity!
# ==============================================================================
def setup_studio_cycles(width, height, samples=32):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3

    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.refresh_devices()
        metal_ok = False
        for d in prefs.devices:
            if d.type == "METAL":
                d.use = True
                metal_ok = True
            else:
                d.use = False
        scene.cycles.device = "GPU" if metal_ok else "CPU"
    except Exception:
        scene.cycles.device = "CPU"

    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.25

    world = scene.world
    if world is None:
        world = bpy.data.worlds.new("StudioWorld")
        scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.045, 0.055, 0.072, 1.0)
    bg.inputs["Strength"].default_value = 0.78
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def render_tile(
    glb_fname,
    tile_w,
    tile_h,
    cam_az_deg=34.0,
    cam_el_deg=18.0,
    dist_mult=1.12,
    lens=48.0,
    samples=32,
    key_tint=(1.0, 0.92, 0.80),
    rim_tint=(0.55, 0.78, 1.0),
):
    """
    Re-import actual exported GLB and render a studio Cycles tile.
    Note: After glTF export (yup=True) and re-import into Blender:
      Blender +Y is Forward (glTF -Z), Blender -Y is Aft (glTF +Z), Blender +Z is Up (glTF +Y).
    So cam_az_deg=0 places camera directly in front (+Y looking toward origin);
    cam_az_deg=36 places camera on front-starboard (+X, +Y) 3/4 hero bow angle!
    """
    clear_scene()
    setup_studio_cycles(tile_w, tile_h, samples=samples)

    fpath = os.path.join(OUT_MODELS_DIR, glb_fname)
    bpy.ops.import_scene.gltf(filepath=fpath)
    bpy.context.view_layer.update()
    imported_meshes = [o for o in bpy.data.objects if o.type == "MESH"]

    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for obj in imported_meshes:
        for corner in obj.bound_box:
            wp = obj.matrix_world @ Vector(corner)
            mn.x = min(mn.x, wp.x); mn.y = min(mn.y, wp.y); mn.z = min(mn.z, wp.z)
            mx.x = max(mx.x, wp.x); mx.y = max(mx.y, wp.y); mx.z = max(mx.z, wp.z)

    center = 0.5 * (mn + mx)
    size = mx - mn
    radius = max(0.35, 0.5 * size.length)

    # Matte architectural slate studio sweep right under asset base (Z = mn.z)
    bpy.ops.mesh.primitive_plane_add(size=max(60.0, radius * 18.0), location=(center.x, center.y, mn.z - 0.002))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("StudioFloor")
    fmat.use_nodes = True
    fbsdf = fmat.node_tree.nodes["Principled BSDF"]
    fbsdf.inputs["Base Color"].default_value = (0.062, 0.070, 0.085, 1.0)
    fbsdf.inputs["Roughness"].default_value = 0.64
    floor.data.materials.append(fmat)

    def add_area_light(name, pos, target, energy, color, sz):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.color = color
        ld.size = sz
        lo = bpy.data.objects.new(name, ld)
        bpy.context.scene.collection.objects.link(lo)
        lo.location = pos
        lo.rotation_euler = (target - pos).to_track_quat("-Z", "Y").to_euler()
        return lo

    az = math.radians(cam_az_deg)
    el = math.radians(cam_el_deg)
    # Camera placed in +Y hemisphere looking toward origin (shows Front/Bow -Z forward!)
    cam_dir = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el))).normalized()
    right = Vector((0, 0, 1)).cross(cam_dir).normalized()
    up = cam_dir.cross(right).normalized()

    s2 = max(1.0, radius ** 2)
    # Three-point studio lighting anchored relative to camera angle so every hero pops!
    key_pos = center + (cam_dir * 1.4 - right * 1.9 + Vector((0, 0, 1.8))) * radius
    rim_pos = center + (-cam_dir * 1.6 + right * 1.6 + Vector((0, 0, 1.6))) * radius
    fill_pos = center + (cam_dir * 1.2 + right * 2.1 + Vector((0, 0, 0.6))) * radius
    add_area_light("Key",  key_pos,  center, energy=135.0 * s2, color=key_tint, sz=radius * 1.5)
    add_area_light("Rim",  rim_pos,  center, energy=105.0 * s2, color=rim_tint, sz=radius * 1.3)
    add_area_light("Fill", fill_pos, center, energy=42.0 * s2,  color=(0.84, 0.89, 0.98), sz=radius * 2.2)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = lens
    cam_data.clip_start = 0.05
    cam_data.clip_end = 800.0
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    fov_h = 2.0 * math.atan(cam_data.sensor_width / (2.0 * cam_data.lens))
    fov_v = 2.0 * math.atan((cam_data.sensor_width * (tile_h / tile_w)) / (2.0 * cam_data.lens))

    # Exact perspective-projected bounding-box camera fit so ZERO vertices ever clip!
    max_rx = 0.25
    max_ry = 0.25
    max_depth = 0.1
    for obj in imported_meshes:
        for corner in obj.bound_box:
            d = (obj.matrix_world @ Vector(corner)) - center
            max_rx = max(max_rx, abs(d.dot(right)))
            max_ry = max(max_ry, abs(d.dot(up)))
            max_depth = max(max_depth, d.dot(cam_dir))
    dist_h = max_rx / math.tan(fov_h * 0.5)
    dist_v = max_ry / math.tan(fov_v * 0.5)
    dist = max(dist_h, dist_v) * dist_mult + max_depth * 0.45

    cam_obj.location = center + cam_dir * dist
    cam_obj.rotation_euler = (center - cam_obj.location).to_track_quat("-Z", "Y").to_euler()

    tmp_png = os.path.join(PREVIEW_DIR, "_wave3_tile_tmp.png")
    bpy.context.scene.render.filepath = tmp_png
    bpy.ops.render.render(write_still=True)

    img = bpy.data.images.load(tmp_png)
    px = np.array(img.pixels[:], dtype=np.float32).reshape((tile_h, tile_w, 4))
    bpy.data.images.remove(img)
    return px


def render_contact_sheet(samples=32):
    print(f"[RENDER] Rendering 1800x1000 Wave 3 Cycles {samples}spp+OIDN Studio Contact Sheet...")
    total_w, total_h = 1800, 1000
    canvas = np.zeros((total_h, total_w, 4), dtype=np.float32)
    canvas[:, :, 0] = 0.025
    canvas[:, :, 1] = 0.030
    canvas[:, :, 2] = 0.040
    canvas[:, :, 3] = 1.0

    def blit_tile(tile, x0, y_top_visual):
        th, tw, _ = tile.shape
        py0 = total_h - (y_top_visual + th)
        canvas[py0 : py0 + th, x0 : x0 + tw, :] = tile
        # Clean subtle 2px frame border
        canvas[py0 : py0 + 2, x0 : x0 + tw, :3] = 0.19
        canvas[py0 + th - 2 : py0 + th, x0 : x0 + tw, :3] = 0.19
        canvas[py0 : py0 + th, x0 : x0 + 2, :3] = 0.19
        canvas[py0 : py0 + th, x0 + tw - 2 : x0 + tw, :3] = 0.19

    tw, th = 592, 490
    tile_specs = [
        # (filename, x0, y_top, az_deg, el_deg, dist_mult, lens, key_tint, rim_tint)
        ("hydrofoil_trimaran.glb",        6,   6,  48.0, 18.0, 0.94, 44.0, (0.98, 0.96, 0.92), (0.35, 0.88, 0.98)),
        ("aether_frigate.glb",          604,   6,  54.0, 14.0, 0.98, 44.0, (1.00, 0.88, 0.72), (0.65, 0.78, 1.00)),
        ("orbital_reentry_capsule.glb",1202,   6,  24.0, 20.0, 1.02, 50.0, (1.00, 0.94, 0.86), (0.50, 0.75, 1.00)),
        ("hadal_bathyscaphe.glb",         6, 504,  38.0, 16.0, 1.02, 48.0, (0.96, 0.94, 0.88), (0.30, 0.78, 1.00)),
        ("caldera_rover.glb",           604, 504,  48.0, 18.0, 1.02, 48.0, (1.00, 0.88, 0.72), (1.00, 0.62, 0.35)),
        ("cursed_galleon.glb",         1202, 504,  62.0, 13.0, 0.94, 44.0, (0.86, 0.95, 0.96), (0.28, 0.98, 0.74)),
    ]

    for fname, x0, y0, az, el, dm, lens, kt, rt in tile_specs:
        print(f"  [TILE] Rendering {fname} ({tw}x{th}, az={az}, el={el})...")
        tile = render_tile(fname, tw, th, cam_az_deg=az, cam_el_deg=el, dist_mult=dm, lens=lens, samples=samples, key_tint=kt, rim_tint=rt)
        blit_tile(tile, x0, y0)

    out_img = bpy.data.images.new("Wave3ContactSheet", width=total_w, height=total_h, alpha=False)
    out_img.pixels.foreach_set(canvas.ravel())
    out_img.filepath_raw = SHEET_PATH
    out_img.file_format = "PNG"
    out_img.save()
    bpy.data.images.remove(out_img)
    print(f"[SHEET] Saved 1800x1000 Cycles contact sheet -> {SHEET_PATH}")

    tmp_png = os.path.join(PREVIEW_DIR, "_wave3_tile_tmp.png")
    if os.path.exists(tmp_png):
        os.remove(tmp_png)


# ==============================================================================
# CLI ENTRY POINT
# ==============================================================================
def main():
    opts = parse_args()
    t0 = time.time()
    report = []

    if not opts["render_only"]:
        for key, fname, builder in ASSET_BUILDERS:
            stem = fname.replace(".glb", "")
            if opts["only"] and (key not in opts["only"] and stem not in opts["only"] and fname not in opts["only"]):
                continue
            clear_scene()
            t_a = time.time()
            objs = builder()
            out_path = os.path.join(OUT_MODELS_DIR, fname)
            export_glb(objs, out_path)
            stats = inspect_glb(out_path)
            stats["build_sec"] = round(time.time() - t_a, 2)
            report.append(stats)
            print(
                f"[GLB] {stats['file']:30s} | tris={stats['tris']:6d} | "
                f"size={stats['size']} | min={stats['bbox_min']} | max={stats['bbox_max']} | "
                f"uv={stats['has_uv']} | draco={stats['draco']} | mats={stats['materials']} | "
                f"nodes={stats['nodes']}"
            )

        if not opts["only"]:
            manifest_path = os.path.join(OUT_MODELS_DIR, "_wave3_manifest.json")
            with open(manifest_path, "w") as f:
                json.dump(report, f, indent=2)
            print(f"[DONE] Exported {len(report)} Wave 3 GLBs in {time.time() - t0:.2f}s")

    if not opts["no_render"]:
        render_contact_sheet(samples=opts["samples"])
        print(f"[DONE] Total Wave 3 pipeline runtime: {time.time() - t0:.2f}s")


if __name__ == "__main__":
    main()
