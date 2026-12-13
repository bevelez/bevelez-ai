#!/usr/bin/env python3
"""
Headless Blender 4.5 LTS Hero Asset Pipeline for Classics V2 (bevelez-ai):
CLAIR DE LUNE · DJ KRONOS · SOLSTICE VAULT / CAUSTIC SANCTUM.

Sculpts, smooth-shades (Weighted Normals + clean UVs, uncompressed binary glTF 2.0,
Y-up meters, pivot flush at Y=0), and Cycles-verifies 9 museum-grade hero `.glb` models:
  1. concert_grand_piano.glb        (~14K-20K tris) 9-ft Steinway Model D Concert Grand
  2. conservatory_arch_window.glb   (~4K-6K tris)   Tall arched Parisian conservatory window
  3. ornate_candelabra.glb          (~3K-4K tris)   5-branch antique brass candelabra + tapers
  4. kronos_dj_booth.glb            (~10K-14K tris) Pro cyberpunk/festival DJ console
  5. kronos_truss_speaker_tower.glb (~7K-10K tris)  Concert aluminum box-truss + 5-cab line array
  6. corinthian_column_ruin.glb     (~7K-10K tris)  6.8m 24-flute Corinthian marble column
  7. corinthian_column_broken.glb   (~5K-7K tris)   3.6m jagged fractured Corinthian column ruin
  8. classical_bust_statue.glb      (~8K-12K tris)  2.2m draped classical marble oracle statue
  9. fpv_cinewhoop_drone.glb        (~5K-7K tris)   0.32m carbon cinewhoop w/ Prop_FL/FR/RL/RR

Run headless:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_classics_assets.py
"""

import os
import sys
import math
import json
import struct
import random
import traceback

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion, noise

# ==============================================================================
# CONFIGURATION & PATHS
# ==============================================================================
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS_DIR = os.path.join(REPO_ROOT, "assets", "classics-v2", "models")
SHEET_PATH = (
    "/Users/brandonvelez/.gemini/antigravity/brain/"
    "daf184d4-7358-487f-a84f-b5ac49e6d1dd/screenshots_blender/classics_sheet_1.png"
)

os.makedirs(OUT_MODELS_DIR, exist_ok=True)
os.makedirs(os.path.dirname(SHEET_PATH), exist_ok=True)

# Coordinate mapping (Blender Z-up -> glTF Y-up with export_yup=True):
#   Blender +X  -> glTF +X
#   Blender +Y  -> glTF -Z
#   Blender -Y  -> glTF +Z
#   Blender +Z  -> glTF +Y  (base pivot flush at Z=0 -> Y=0)


# ==============================================================================
# SCENE / MATERIAL / MESH UTILITIES (Blender 4.5 LTS Safe)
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
    roughness=0.55,
    specular=0.5,
    emission_color=None,
    emission_strength=0.0,
    double_sided=False,
    coat_weight=0.0,
    coat_roughness=0.15,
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
    if "Alpha" in bsdf.inputs and alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission_color is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission_color
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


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


def box_uv_continuous_bmesh(bm, scale=0.45, faces=None):
    """Deterministic triplanar continuous box UV projection."""
    uv_layer = bm.loops.layers.uv.verify()
    target_faces = faces if faces is not None else bm.faces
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
        if not us:
            continue
        ou, ov = math.floor(min(us)), math.floor(min(vs))
        for l, u, v in zip(f.loops, us, vs):
            l[uv_layer].uv = (u - ou, v - ov)


def merge_object_into_bmesh(target_bm, src_obj, mat_idx=0, uv_scale=0.5, recalc_normals=True):
    """Copy evaluated mesh of src_obj (with transforms) into target_bm cleanly with UVs."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = src_obj.evaluated_get(depsgraph)
    eval_mesh = eval_obj.to_mesh()
    tmp_bm = bmesh.new()
    tmp_bm.from_mesh(eval_mesh)
    bmesh.ops.transform(tmp_bm, matrix=src_obj.matrix_world, verts=tmp_bm.verts)
    if recalc_normals:
        bmesh.ops.recalc_face_normals(tmp_bm, faces=tmp_bm.faces)
    tmp_bm.normal_update()
    box_uv_continuous_bmesh(tmp_bm, scale=uv_scale)

    uv_src = tmp_bm.loops.layers.uv.verify()
    uv_dst = target_bm.loops.layers.uv.verify()
    vert_map = {}
    for v in tmp_bm.verts:
        vert_map[v.index] = target_bm.verts.new(v.co)
    for f in tmp_bm.faces:
        try:
            nf = target_bm.faces.new([vert_map[v.index] for v in f.verts])
        except ValueError:
            continue
        nf.material_index = mat_idx
        nf.smooth = f.smooth
        for l_src, l_dst in zip(f.loops, nf.loops):
            l_dst[uv_dst].uv = l_src[uv_src].uv.copy()
    tmp_bm.free()
    eval_obj.to_mesh_clear()


def compute_parallel_transport_frames(points, initial_up=None):
    """Compute twist-free parallel transport frames (pos, right, up, t) along 3D polyline."""
    n = len(points)
    assert n >= 2
    pts = [Vector(p) for p in points]
    tangents = []
    for i in range(n):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        tangents.append(t)

    if initial_up is None:
        ref = Vector((0, 0, 1)) if abs(tangents[0].z) < 0.92 else Vector((1, 0, 0))
        right = tangents[0].cross(ref).normalized()
        up = right.cross(tangents[0]).normalized()
    else:
        iu = Vector(initial_up)
        up = (iu - tangents[0] * iu.dot(tangents[0])).normalized()
        right = tangents[0].cross(up).normalized()

    frames = [(pts[0], right, up, 0.0)]
    for i in range(1, n):
        t_prev = tangents[i - 1]
        t_curr = tangents[i]
        axis = t_prev.cross(t_curr)
        if axis.length > 1e-6:
            angle = math.acos(max(-1.0, min(1.0, t_prev.dot(t_curr))))
            rot = Quaternion(axis.normalized(), angle)
            up = (rot @ up).normalized()
        up = (up - t_curr * up.dot(t_curr)).normalized()
        right = t_curr.cross(up).normalized()
        frames.append((pts[i], right, up, i / (n - 1)))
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
    closed_loop=False,
):
    """Loft a 2D profile along frames: (pos, right, up, t). Clean continuous UVs."""
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    n_stations = len(frames)

    for si, (pos, right, up, t) in enumerate(frames):
        prof = profile_fn(t)
        ring = []
        for px, py in prof:
            co = pos + right * px + up * py
            ring.append(bm.verts.new(co))
        rings.append(ring)

    n_prof = len(rings[0])
    n_seg = n_prof if closed_profile else (n_prof - 1)
    n_spans = n_stations if closed_loop else (n_stations - 1)

    for si in range(n_spans):
        r0 = rings[si]
        r1 = rings[(si + 1) % n_stations]
        v0 = (si / max(1, n_spans)) * v_scale
        v1 = ((si + 1) / max(1, n_spans)) * v_scale
        for pi in range(n_seg):
            pj = (pi + 1) % n_prof
            u0 = (pi / n_seg) * u_scale
            u1 = ((pi + 1) / n_seg) * u_scale
            try:
                f = bm.faces.new((r0[pi], r0[pj], r1[pj], r1[pi]))
            except ValueError:
                continue
            f.material_index = mat_idx
            f.smooth = smooth_ring
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u1, v0)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u0, v1)

    if not closed_loop and cap_start and closed_profile and len(rings[0]) >= 3:
        center = sum((v.co for v in rings[0]), Vector()) / len(rings[0])
        cv = bm.verts.new(center)
        r0 = rings[0]
        for pi in range(n_prof):
            pj = (pi + 1) % n_prof
            try:
                f = bm.faces.new((cv, r0[pj], r0[pi]))
                f.material_index = mat_idx
                f.smooth = False
                for l in f.loops:
                    l[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass

    if not closed_loop and cap_end and closed_profile and len(rings[-1]) >= 3:
        center = sum((v.co for v in rings[-1]), Vector()) / len(rings[-1])
        cv = bm.verts.new(center)
        r1 = rings[-1]
        for pi in range(n_prof):
            pj = (pi + 1) % n_prof
            try:
                f = bm.faces.new((cv, r1[pi], r1[pj]))
                f.material_index = mat_idx
                f.smooth = False
                for l in f.loops:
                    l[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass

    return rings


def add_lathe(
    bm,
    profile_rz,
    segs=24,
    center=(0.0, 0.0, 0.0),
    mat_idx=0,
    cap_bottom=True,
    cap_top=True,
    flutes=0,
    flute_depth=0.0,
    flute_z_range=None,
    v_scale=1.0,
    rot_euler=(0.0, 0.0, 0.0),
):
    """Lathe-revolve a list of (radius, z) points around local Z axis, with optional vertical flutes."""
    uv_layer = bm.loops.layers.uv.verify()
    m_xform = Matrix.Translation(Vector(center)) @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    rings = []
    n_prof = len(profile_rz)

    for pi, (r_base, z_val) in enumerate(profile_rz):
        ring = []
        in_flute = False
        flute_fade = 0.0
        if flutes > 0 and flute_depth > 0.0:
            if flute_z_range is None:
                in_flute = True
                flute_fade = 1.0
            else:
                z0, z1 = flute_z_range
                if z0 <= z_val <= z1:
                    in_flute = True
                    # Smooth semicircular rounding at flute ends
                    margin = min(0.06, (z1 - z0) * 0.06)
                    if z_val < z0 + margin:
                        s = (z_val - z0) / max(1e-5, margin)
                        flute_fade = math.sqrt(max(0.0, 1.0 - (1.0 - s) ** 2))
                    elif z_val > z1 - margin:
                        s = (z1 - z_val) / max(1e-5, margin)
                        flute_fade = math.sqrt(max(0.0, 1.0 - (1.0 - s) ** 2))
                    else:
                        flute_fade = 1.0

        for si in range(segs):
            ang = 2.0 * math.pi * si / segs
            r = r_base
            if in_flute:
                # Authentic Doric/Corinthian concave flute separated by crisp flat fillet!
                phase = (ang * flutes / (2.0 * math.pi)) % 1.0
                # Flat fillet covers [0.0..0.12] and [0.88..1.0]; concave semicircle covers [0.12..0.88]
                if 0.12 < phase < 0.88:
                    u = (phase - 0.12) / 0.76
                    groove = math.sin(u * math.pi)
                    r = max(0.002, r_base - flute_depth * flute_fade * groove)
            co = m_xform @ Vector((r * math.cos(ang), r * math.sin(ang), z_val))
            ring.append(bm.verts.new(co))
        rings.append(ring)

    for pi in range(n_prof - 1):
        r0 = rings[pi]
        r1 = rings[pi + 1]
        v0 = (pi / max(1, n_prof - 1)) * v_scale
        v1 = ((pi + 1) / max(1, n_prof - 1)) * v_scale
        for si in range(segs):
            sj = (si + 1) % segs
            u0 = si / segs
            u1 = (si + 1) / segs
            try:
                f = bm.faces.new((r0[si], r0[sj], r1[sj], r1[si]))
            except ValueError:
                continue
            f.material_index = mat_idx
            f.smooth = True
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u1, v0)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u0, v1)

    if cap_bottom and profile_rz[0][0] > 1e-4:
        c_bot = bm.verts.new(m_xform @ Vector((0.0, 0.0, profile_rz[0][1])))
        r0 = rings[0]
        for si in range(segs):
            sj = (si + 1) % segs
            try:
                f = bm.faces.new((c_bot, r0[sj], r0[si]))
                f.material_index = mat_idx
                f.smooth = False
                for l in f.loops:
                    l[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass

    if cap_top and profile_rz[-1][0] > 1e-4:
        c_top = bm.verts.new(m_xform @ Vector((0.0, 0.0, profile_rz[-1][1])))
        r1 = rings[-1]
        for si in range(segs):
            sj = (si + 1) % segs
            try:
                f = bm.faces.new((c_top, r1[si], r1[sj]))
                f.material_index = mat_idx
                f.smooth = False
                for l in f.loops:
                    l[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass

    return rings


def add_cylinder_strut(bm, p0, p1, r0, r1=None, segs=8, mat_idx=0, cap_start=True, cap_end=True):
    if r1 is None:
        r1 = r0
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = p1 - p0
    if d.length < 1e-5:
        return
    t = d.normalized()
    ref = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((1, 0, 0))
    right = t.cross(ref).normalized()
    up = right.cross(t).normalized()
    frames = [(p0, right, up, 0.0), (p1, right, up, 1.0)]

    def prof(u):
        r = r0 * (1.0 - u) + r1 * u
        return [
            (r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs))
            for i in range(segs)
        ]

    add_loft_tube(bm, frames, prof, mat_idx=mat_idx, cap_start=cap_start, cap_end=cap_end, smooth_ring=True)


def add_beveled_box(bm, center, size, bevel_w=0.015, bevel_segs=1, mat_idx=0, rot_euler=(0, 0, 0), uv_scale=0.5):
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
        max_b = min(sx, sy, sz) * 0.38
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

    box_uv_continuous_bmesh(bm, scale=uv_scale, faces=all_f)
    return all_f


def add_extruded_polygon(bm, pts_2d, z0, z1, mat_idx=0, bevel_w=0.0, rot_euler=(0, 0, 0), pivot=(0, 0, 0), uv_scale=0.5):
    """Extrude a closed 2D CCW polygon in XY from z0 to z1 with optional chamfer/bevel & UVs."""
    # Ensure CCW winding
    area2 = 0.0
    n = len(pts_2d)
    for i in range(n):
        x0, y0 = pts_2d[i]
        x1, y1 = pts_2d[(i + 1) % n]
        area2 += (x0 * y1 - x1 * y0)
    pts = list(pts_2d) if area2 >= 0 else list(reversed(pts_2d))

    m_piv = Matrix.Translation(Vector(pivot))
    m_rot = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    m_xform = m_piv @ m_rot @ Matrix.Translation(-Vector(pivot))

    bot_v = [bm.verts.new(m_xform @ Vector((x, y, z0))) for x, y in pts]
    top_v = [bm.verts.new(m_xform @ Vector((x, y, z1))) for x, y in pts]
    vset = set(bot_v) | set(top_v)

    new_faces = []
    for i in range(n):
        j = (i + 1) % n
        try:
            f = bm.faces.new((bot_v[i], bot_v[j], top_v[j], top_v[i]))
            f.material_index = mat_idx
            f.smooth = True
            new_faces.append(f)
        except ValueError:
            pass

    # Cap top & bottom with clean triangulated faces (safe for concave polygons!)
    try:
        f_top = bm.faces.new(top_v)
        f_top.material_index = mat_idx
        f_top.smooth = False
        new_faces.append(f_top)
    except ValueError:
        pass
    try:
        f_bot = bm.faces.new(list(reversed(bot_v)))
        f_bot.material_index = mat_idx
        f_bot.smooth = False
        new_faces.append(f_bot)
    except ValueError:
        pass

    # Triangulate ngons on caps so bevels and normals stay rock-solid
    cap_faces = [f for f in new_faces if len(f.verts) > 4]
    if cap_faces:
        res_t = bmesh.ops.triangulate(bm, faces=cap_faces, quad_method="BEAUTY", ngon_method="BEAUTY")
        for f in res_t["faces"]:
            f.material_index = mat_idx
            f.smooth = False
        new_faces = [f for f in new_faces if f.is_valid] + list(res_t["faces"])

    if bevel_w > 0.0:
        # Bevel only perimeter top/bottom rim edges
        rim_edges = []
        for i in range(n):
            j = (i + 1) % n
            et = bm.edges.get((top_v[i], top_v[j]))
            eb = bm.edges.get((bot_v[i], bot_v[j]))
            if et:
                rim_edges.append(et)
            if eb:
                rim_edges.append(eb)
        if rim_edges:
            bev = bmesh.ops.bevel(
                bm,
                geom=rim_edges,
                offset=bevel_w,
                offset_type="OFFSET",
                segments=1,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
            for f in bev["faces"]:
                f.material_index = mat_idx
                f.smooth = True
            new_faces = [f for f in new_faces if f.is_valid] + list(bev["faces"])

    bm.normal_update()
    box_uv_continuous_bmesh(bm, scale=uv_scale, faces=[f for f in new_faces if f.is_valid])
    return new_faces


def sample_cubic_bezier_2d(p0, p1, p2, p3, steps):
    pts = []
    for i in range(steps):
        t = i / steps
        mt = 1.0 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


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
    """Parse binary glTF 2.0 header + JSON chunk to verify Y-up bounds, nodes, materials, tris, UVs."""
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
            m = Matrix(
                [nd["matrix"][0:4], nd["matrix"][4:8], nd["matrix"][8:12], nd["matrix"][12:16]]
            ).transposed()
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

    bmin = Vector((1e9, 1e9, 1e9))
    bmax = Vector((-1e9, -1e9, -1e9))
    total_tris = 0
    has_uv = True

    for ni, nd in enumerate(nodes):
        if "mesh" not in nd:
            continue
        wm = node_world_matrix(ni)
        mesh = meshes[nd["mesh"]]
        for prim in mesh.get("primitives", []):
            attrs = prim.get("attributes", {})
            if "TEXCOORD_0" not in attrs:
                has_uv = False
            pos_acc = accessors[attrs["POSITION"]]
            pmin = pos_acc["min"]
            pmax = pos_acc["max"]
            for dx in (pmin[0], pmax[0]):
                for dy in (pmin[1], pmax[1]):
                    for dz in (pmin[2], pmax[2]):
                        w = wm @ Vector((dx, dy, dz))
                        bmin.x = min(bmin.x, w.x)
                        bmin.y = min(bmin.y, w.y)
                        bmin.z = min(bmin.z, w.z)
                        bmax.x = max(bmax.x, w.x)
                        bmax.y = max(bmax.y, w.y)
                        bmax.z = max(bmax.z, w.z)
            if "indices" in prim:
                total_tris += accessors[prim["indices"]]["count"] // 3
            else:
                total_tris += pos_acc["count"] // 3

    return {
        "file": os.path.basename(filepath),
        "bytes": os.path.getsize(filepath),
        "tris": total_tris,
        "bbox_min": [round(bmin.x, 3), round(bmin.y, 3), round(bmin.z, 3)],
        "bbox_max": [round(bmax.x, 3), round(bmax.y, 3), round(bmax.z, 3)],
        "materials": materials,
        "nodes": [nd.get("name", f"node_{i}") for i, nd in enumerate(nodes)],
        "has_uv": has_uv,
        "gltf": gltf,
    }


# ==============================================================================
# ASSET 1: CONCERT GRAND PIANO (Steinway Model D) - concert_grand_piano.glb
# ==============================================================================
def _steinway_rim_contour(inset=0.0):
    """
    Generate authentic Steinway Model D 9-foot Concert Grand outline in Blender XY:
      - Width: 1.56m (X in [-0.78, +0.78])
      - Length: 2.74m (keybed front at Y=-1.10, curved tail apex at Y=+1.64)
      - Left straight bass spine along X = -0.78 (from cheek back to tail curve)
      - Right sweeping S-curve bentside curving gracefully inward from treble cheek into waist and tail!
    Returns ordered CCW list of (x, y) coordinates.
    """
    # Outline starts at front-right corner behind keybed cheeks (Y = -0.68) and traces CCW around rim
    pts = []
    # 1. Front key-wall straight line behind cheeks: from (-0.78, -0.68) to (+0.78, -0.68)
    # Wait: let's trace the full case body (behind keyboard) + cheek extensions separately
    # Straight front face across fallboard line:
    pts.append((-0.78, -0.68))
    pts.append((0.78, -0.68))
    # 2. Short treble side forward shoulder before bentside sweep
    pts.append((0.78, -0.34))
    # 3. Famous sweeping Steinway S-curve bentside (Bezier 1: inward inflection waist)
    pts.extend(sample_cubic_bezier_2d(
        (0.78, -0.34),
        (0.78, 0.08),
        (0.30, 0.14),
        (0.24, 0.56),
        steps=16,
    ))
    # 4. Bentside sweep outward-back into tail shoulder (Bezier 2)
    pts.extend(sample_cubic_bezier_2d(
        (0.24, 0.56),
        (0.18, 0.96),
        (0.24, 1.38),
        (0.02, 1.58),
        steps=14,
    ))
    # 5. Rounded semicircular tail sweep into straight left spine (Bezier 3)
    pts.extend(sample_cubic_bezier_2d(
        (0.02, 1.58),
        (-0.24, 1.70),
        (-0.78, 1.56),
        (-0.78, 1.12),
        steps=14,
    ))
    # 6. Straight bass spine back to front-left corner
    for i in range(8):
        t = i / 8.0
        pts.append((-0.78, 1.12 * (1.0 - t) + (-0.68) * t))

    if abs(inset) < 1e-6:
        return pts

    # Offset polygon inward along averaged vertex normals
    n = len(pts)
    out = []
    for i in range(n):
        p_prev = Vector((pts[(i - 1) % n][0], pts[(i - 1) % n][1], 0.0))
        p_curr = Vector((pts[i][0], pts[i][1], 0.0))
        p_next = Vector((pts[(i + 1) % n][0], pts[(i + 1) % n][1], 0.0))
        e1 = (p_curr - p_prev)
        e2 = (p_next - p_curr)
        if e1.length > 1e-6:
            e1.normalize()
        if e2.length > 1e-6:
            e2.normalize()
        # Inward normal for CCW polygon is (-ey, ex)
        n1 = Vector((-e1.y, e1.x, 0.0))
        n2 = Vector((-e2.y, e2.x, 0.0))
        n_avg = n1 + n2
        if n_avg.length > 1e-5:
            n_avg.normalize()
            miter = max(0.65, n_avg.dot(n1))
            shift = inset / miter
        else:
            n_avg = n1
            shift = inset
        np_pt = p_curr + n_avg * shift
        out.append((np_pt.x, np_pt.y))
    return out


def _build_piano_bentwood_rim_from_curve(bm, mat_idx=0):
    """
    Build the authentic continuous Steinway S-curved bentwood ebony rim
    using Blender CURVE + Extrude + Solidify + Bevel modifiers!
    """
    pts = _steinway_rim_contour(inset=0.0)
    # Build open-front U-shaped bentwood rim curve (skipping front straight line between -0.78 and +0.78)
    rim_pts = pts[1:] + [pts[0]]  # starts at (+0.78, -0.68), sweeps around S-bentside, tail, and left spine to (-0.78, -0.68)

    curve_data = bpy.data.curves.new("SteinwayRimCurve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.extrude = 0.168  # Total height = 0.336m (Z = 0.684..1.020m)
    curve_data.resolution_u = 2

    spline = curve_data.splines.new("POLY")
    spline.points.add(len(rim_pts) - 1)
    for i, (x, y) in enumerate(rim_pts):
        spline.points[i].co = (x, y, 0.852, 1.0)
    spline.use_cyclic_u = False

    curve_obj = bpy.data.objects.new("SteinwayRimCurveObj", curve_data)
    bpy.context.scene.collection.objects.link(curve_obj)

    bpy.ops.object.select_all(action="DESELECT")
    curve_obj.select_set(True)
    bpy.context.view_layer.objects.active = curve_obj
    bpy.ops.object.convert(target="MESH")
    rim_obj = bpy.context.active_object

    # Solidify inward (authentic thick laminated maple/ebony bentwood rim wall = 4.6cm)
    sol = rim_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.046
    sol.offset = 1.0
    sol.use_even_offset = True
    sol.use_rim = True

    # Bevel top & bottom lacquer edges smoothly
    bev = rim_obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.008
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(38.0)

    merge_object_into_bmesh(bm, rim_obj, mat_idx=mat_idx, uv_scale=0.5, recalc_normals=True)
    bpy.data.objects.remove(rim_obj, do_unlink=True)


def _add_piano_leg_and_caster(bm, x, y, mat_ebony=0, mat_brass=4):
    """Turned fluted tapered Steinway concert leg with brass ferrule, caster yoke & wheel resting flush at Z=0."""
    # 1. Dual brass roller wheel resting EXACTLY flush at Z = 0.0 (align polygon bottom!)
    wheel_r = 0.026
    wheel_cz = wheel_r * math.cos(math.pi / 16.0)
    for side in (-0.014, 0.014):
        add_cylinder_strut(
            bm,
            (x + side - 0.007, y + 0.012, wheel_cz),
            (x + side + 0.007, y + 0.012, wheel_cz),
            wheel_r,
            wheel_r,
            segs=16,
            mat_idx=mat_brass,
        )
    # Brass axle pin
    add_cylinder_strut(
        bm, (x - 0.026, y + 0.012, wheel_cz), (x + 0.026, y + 0.012, wheel_cz), 0.006, 0.006, segs=8, mat_idx=mat_brass
    )
    # Brass caster fork yoke rising to swivel plate at Z = 0.072m
    for side in (-0.024, 0.024):
        add_cylinder_strut(
            bm, (x + side, y + 0.012, wheel_cz), (x + side * 0.7, y, 0.070), 0.007, 0.008, segs=6, mat_idx=mat_brass
        )
    # Swivel stem & decorative brass cup ferrule (Z = 0.068..0.125m)
    ferrule_prof = [
        (0.026, 0.068),
        (0.028, 0.078),
        (0.020, 0.084),
        (0.025, 0.092),
        (0.032, 0.118),
        (0.035, 0.125),
    ]
    add_lathe(bm, ferrule_prof, segs=16, center=(x, y, 0.0), mat_idx=mat_brass)

    # 2. Turned fluted tapered ebony concert leg (Z = 0.122..0.605m)
    leg_prof = [
        (0.033, 0.122),
        (0.039, 0.145),
        (0.035, 0.165),
        (0.040, 0.185),
        (0.044, 0.255),
        (0.050, 0.355),
        (0.055, 0.455),
        (0.059, 0.530),
        (0.064, 0.555),
        (0.056, 0.575),
        (0.066, 0.595),
        (0.064, 0.608),
    ]
    add_lathe(
        bm,
        leg_prof,
        segs=24,
        center=(x, y, 0.0),
        mat_idx=mat_ebony,
        flutes=10,
        flute_depth=0.0045,
        flute_z_range=(0.185, 0.530),
    )

    # 3. Carved beveled square capital mounting block under rim (Z = 0.605..0.692m)
    add_beveled_box(bm, (x, y, 0.648), (0.148, 0.148, 0.088), bevel_w=0.012, bevel_segs=2, mat_idx=mat_ebony)
    add_beveled_box(bm, (x, y, 0.610), (0.164, 0.164, 0.020), bevel_w=0.005, mat_idx=mat_ebony)


def build_concert_grand_piano():
    """
    Museum-grade 9-foot Steinway Model D Concert Grand Piano (~14K-20K tris):
      - Dimensions: ~2.74m long x 1.56m wide x 1.02m case height (open lid ~1.84m)
      - Keyboard bed cleanly positioned at exact Z=0.730m (glTF Y=0.730m)
      - Materials: piano_ebony_lacquer, piano_gold_harp, piano_strings,
                   piano_felt_red, piano_brass, piano_spruce_soundboard
    """
    mat_ebony = get_or_create_material(
        "piano_ebony_lacquer",
        base_color=(0.015, 0.016, 0.020, 1.0),
        metallic=0.04,
        roughness=0.08,
        specular=0.65,
        coat_weight=1.0,
        coat_roughness=0.04,
    )
    mat_harp = get_or_create_material(
        "piano_gold_harp",
        base_color=(0.76, 0.58, 0.24, 1.0),
        metallic=0.92,
        roughness=0.26,
        coat_weight=0.35,
        coat_roughness=0.14,
    )
    mat_strings = get_or_create_material(
        "piano_strings",
        base_color=(0.78, 0.62, 0.42, 1.0),
        metallic=0.96,
        roughness=0.18,
    )
    mat_felt = get_or_create_material(
        "piano_felt_red",
        base_color=(0.46, 0.04, 0.06, 1.0),
        metallic=0.0,
        roughness=0.92,
        specular=0.15,
    )
    mat_brass = get_or_create_material(
        "piano_brass",
        base_color=(0.88, 0.68, 0.26, 1.0),
        metallic=0.96,
        roughness=0.16,
    )
    mat_spruce = get_or_create_material(
        "piano_spruce_soundboard",
        base_color=(0.56, 0.34, 0.14, 1.0),
        metallic=0.0,
        roughness=0.34,
        coat_weight=0.55,
        coat_roughness=0.14,
    )
    mats = [mat_ebony, mat_harp, mat_strings, mat_felt, mat_brass, mat_spruce]

    bm = bmesh.new()

    # ------------------------------------------------------------------
    # 1. SWEEPING S-CURVED BENTWOOD EBONY RIM (CURVE + Solidify + Bevel)
    # ------------------------------------------------------------------
    _build_piano_bentwood_rim_from_curve(bm, mat_idx=0)

    # Bottom structural wooden belly / rim underplate (Z = 0.684..0.722m)
    outer_pts = _steinway_rim_contour(inset=0.008)
    add_extruded_polygon(bm, outer_pts, 0.684, 0.722, mat_idx=0, bevel_w=0.006, uv_scale=0.5)

    # Decorative lower bead molding ledge tracing the rim underside
    add_extruded_polygon(bm, _steinway_rim_contour(inset=-0.004), 0.676, 0.692, mat_idx=0, bevel_w=0.004, uv_scale=0.5)

    # Inner case rim ledge supporting the spruce soundboard & harp plate
    inner_ledge_pts = _steinway_rim_contour(inset=0.046)
    add_extruded_polygon(bm, inner_ledge_pts, 0.722, 0.772, mat_idx=5, bevel_w=0.004, uv_scale=0.6)

    # Acoustic Sitka spruce soundboard subtle wooden diagonal ribs (visible above soundboard edge)
    for ri in range(6):
        ry = -0.35 + ri * 0.30
        x_right = 0.56 if ry < 0.05 else (0.14 if ry < 0.95 else -0.08)
        add_beveled_box(
            bm,
            center=((-0.70 + x_right) * 0.5, ry, 0.775),
            size=(max(0.32, x_right + 0.70), 0.022, 0.010),
            bevel_w=0.003,
            mat_idx=5,
            rot_euler=(0.0, 0.0, math.radians(-16.0)),
        )

    # ------------------------------------------------------------------
    # 2. RECESSED KEYBED AT EXACT Z = 0.730m + CURVED CHEEK BLOCKS + FALLBOARD
    # ------------------------------------------------------------------
    # Front keybed apron & floor slab: top recessed surface EXACTLY at Z = 0.730m!
    # Keybed extends forward from Y = -0.68m to Y = -1.10m (total length -1.10 to +1.64 = 2.74m!)
    add_beveled_box(bm, (0.0, -0.890, 0.702), (1.556, 0.422, 0.056), bevel_w=0.008, bevel_segs=2, mat_idx=0)
    # Recessed dark ebony key-frame bed flush at Z = 0.730m (X in [-0.65, +0.65], Y in [-1.06, -0.74])
    add_beveled_box(bm, (0.0, -1.084, 0.736), (1.360, 0.032, 0.046), bevel_w=0.006, bevel_segs=2, mat_idx=0)  # Front keyslip rail
    # Crimson wool felt strip along the rear of the keybed & front keyslip lip (piano_felt_red)
    add_beveled_box(bm, (0.0, -0.742, 0.738), (1.280, 0.020, 0.016), bevel_w=0.003, mat_idx=3)
    add_beveled_box(bm, (0.0, -1.066, 0.734), (1.280, 0.008, 0.010), bevel_w=0.002, mat_idx=3)

    # Sculpted curved Steinway Arm Cheek Blocks flanking left & right of keyboard (X = ±0.715m)
    for sx in (-1.0, 1.0):
        cx = sx * 0.715
        # Sweeping S-profile cheek block lofted forward from case front (-0.68) to key front (-1.10)
        cheek_stations = [
            (-0.68, 0.142, 0.858),
            (-0.76, 0.136, 0.848),
            (-0.86, 0.124, 0.822),
            (-0.96, 0.110, 0.794),
            (-1.05, 0.096, 0.774),
            (-1.10, 0.084, 0.758),
        ]
        frames = []
        for idx, (cy, hw_z, cz) in enumerate(cheek_stations):
            t = idx / (len(cheek_stations) - 1)
            frames.append((Vector((cx, cy, cz)), Vector((1, 0, 0)), Vector((0, 0, 1)), t))

        def cheek_prof(t):
            w = 0.064
            h_top = 0.098 * (1.0 - 0.56 * (t ** 1.15))
            h_bot = -0.115 * (1.0 - 0.35 * t)
            return [
                (-w, h_bot),
                ( w, h_bot),
                ( w, h_top * 0.72),
                ( w * 0.78, h_top),
                (-w * 0.78, h_top),
                (-w, h_top * 0.72),
            ]

        add_loft_tube(bm, frames, cheek_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)
        # Decorative carved scroll end-cap molding & brass keylock escutcheon
        add_beveled_box(bm, (cx, -1.095, 0.745), (0.128, 0.026, 0.082), bevel_w=0.008, bevel_segs=2, mat_idx=0)

    # Brass keyhole lock plate centered on front keyslip
    add_beveled_box(bm, (0.0, -1.101, 0.735), (0.038, 0.005, 0.018), bevel_w=0.002, mat_idx=4)

    # Open Rolled-Back Fallboard & Nameboard Assembly behind keyboard (Y = -0.74..-0.61, Z = 0.74..0.93m)
    add_beveled_box(bm, (0.0, -0.715, 0.818), (1.300, 0.044, 0.156), bevel_w=0.012, bevel_segs=2, mat_idx=0)
    # Recessed brass Steinway-style gold nameplate strip on vertical fallboard
    add_beveled_box(bm, (0.0, -0.739, 0.822), (0.280, 0.004, 0.022), bevel_w=0.001, mat_idx=4)
    # Upper curved roll-top brow rail spanning between left/right rim fronts (Z = 0.90..0.96m)
    add_beveled_box(bm, (0.0, -0.662, 0.928), (1.516, 0.095, 0.062), bevel_w=0.014, bevel_segs=2, mat_idx=0)

    # ------------------------------------------------------------------
    # 3. ORNATE SCROLL-FRETWORK MUSIC DESK (Z = 0.94..1.25m)
    # ------------------------------------------------------------------
    # Music desk sliding track rails on interior case walls
    for sx in (-0.69, 0.69):
        add_beveled_box(bm, (sx, -0.52, 0.952), (0.048, 0.34, 0.024), bevel_w=0.005, mat_idx=0)
    # Bottom sheet-music ledge with beveled lip + 2 brass page-holder clips
    add_beveled_box(bm, (0.0, -0.585, 0.972), (0.980, 0.072, 0.020), bevel_w=0.005, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.618, 0.986), (0.980, 0.016, 0.022), bevel_w=0.004, mat_idx=0)
    for bx in (-0.28, 0.28):
        add_beveled_box(bm, (bx, -0.610, 0.996), (0.014, 0.016, 0.032), bevel_w=0.003, mat_idx=4)
    # Angled Music Desk Frame (tilted backward 18 deg from vertical)
    desk_rot = (math.radians(-18.0), 0.0, 0.0)
    desk_y, desk_z = -0.530, 1.125
    # Outer beveled perimeter stiles & rails (open center for pierced scroll fretwork!)
    add_beveled_box(bm, (0.0, desk_y + 0.040, desk_z + 0.132), (0.920, 0.016, 0.030), bevel_w=0.004, mat_idx=0, rot_euler=desk_rot)
    add_beveled_box(bm, (0.0, desk_y - 0.042, desk_z - 0.128), (0.920, 0.016, 0.032), bevel_w=0.004, mat_idx=0, rot_euler=desk_rot)
    for sx in (-0.445, 0.445):
        add_beveled_box(bm, (sx, desk_y, desk_z), (0.034, 0.016, 0.285), bevel_w=0.004, mat_idx=0, rot_euler=desk_rot)
    # Pierced classical lyre-and-scroll fretwork bars inside the music desk!
    for sx in (-0.22, 0.22):
        add_beveled_box(bm, (sx, desk_y, desk_z), (0.020, 0.014, 0.248), bevel_w=0.003, mat_idx=0, rot_euler=desk_rot)
    # Graceful sweeping S-scroll fretwork ribbons in left, center, and right bays
    desk_m = Matrix.Translation(Vector((0.0, desk_y, desk_z))) @ Euler(desk_rot, "XYZ").to_matrix().to_4x4()
    for bay_cx in (-0.33, 0.0, 0.33):
        for mirror in (-1.0, 1.0):
            s_pts = []
            for k in range(11):
                u = k / 10.0
                ang = u * math.pi * 1.85
                lx = bay_cx + mirror * (0.018 + 0.068 * math.sin(ang) * (1.0 - 0.28 * u))
                lz = -0.105 + 0.210 * u
                s_pts.append(desk_m @ Vector((lx, 0.0, lz)))
            frames = compute_parallel_transport_frames(s_pts, initial_up=Vector((0, 1, 0)))
            add_loft_tube(
                bm, frames, lambda t: [(-0.007, -0.006), (0.007, -0.006), (0.007, 0.006), (-0.007, 0.006)],
                mat_idx=0, cap_start=True, cap_end=True, smooth_ring=False,
            )
    # Central ornate brass lyre medallion on music desk
    add_lathe(
        bm,
        [(0.044, -0.007), (0.048, 0.0), (0.044, 0.007), (0.028, 0.007), (0.028, -0.007)],
        segs=16,
        center=(0.0, desk_y - 0.002, desk_z),
        mat_idx=4,
        rot_euler=(math.radians(72.0), 0.0, 0.0),
    )
    # Rear brass/ebony music-desk prop rack arms
    for sx in (-0.36, 0.36):
        add_cylinder_strut(bm, (sx, -0.44, 1.08), (sx, -0.35, 0.96), 0.007, 0.007, segs=6, mat_idx=4)

    # ------------------------------------------------------------------
    # 4. SCULPTED CAST-IRON GOLD HARP PLATE WITH SOUNDHOLES, RIBS & BRIDGES
    # ------------------------------------------------------------------
    # Build the cast-iron gold harp perimeter & web inside the bentwood rim (Z = 0.805..0.838m)
    # Pinblock / Wrestplank gold plate header at front (Y = -0.60..-0.28)
    add_beveled_box(bm, (-0.01, -0.44, 0.842), (1.36, 0.30, 0.036), bevel_w=0.008, mat_idx=1)

    # Rear sweeping gold harp plate perimeter apron (outer crescent following tail & bentside)
    harp_outer = _steinway_rim_contour(inset=0.068)
    # Keep rear harp rim wall & fan-ribbed plate while leaving authentic open acoustic pockets!
    # Build curved perimeter flange ring of the cast-iron harp plate (width ~14cm around tail/bentside/spine)
    harp_inner = _steinway_rim_contour(inset=0.225)
    # Create stepped cast-iron perimeter flange connecting harp_outer and harp_inner
    uv_layer = bm.loops.layers.uv.verify()
    n_h = len(harp_outer)
    o_bot = [bm.verts.new((x, y, 0.802)) for x, y in harp_outer]
    o_top = [bm.verts.new((x, y, 0.836)) for x, y in harp_outer]
    i_bot = [bm.verts.new((x, y, 0.802)) for x, y in harp_inner]
    i_top = [bm.verts.new((x, y, 0.836)) for x, y in harp_inner]
    harp_ring_faces = []
    for k in range(n_h):
        kn = (k + 1) % n_h
        for quad in (
            (o_bot[k], o_bot[kn], o_top[kn], o_top[k]),
            (i_top[k], i_top[kn], i_bot[kn], i_bot[k]),
            (o_top[k], o_top[kn], i_top[kn], i_top[k]),
            (i_bot[k], i_bot[kn], o_bot[kn], o_bot[k]),
        ):
            try:
                f = bm.faces.new(quad)
                f.material_index = 1
                f.smooth = True
                harp_ring_faces.append(f)
            except ValueError:
                pass
    box_uv_continuous_bmesh(bm, scale=0.6, faces=harp_ring_faces)

    # Sculpted Cast-Iron Harp Plate Deck with 4 Authentic Circular Soundhole Rings!
    # Structural deck patches + raised bevel-edged cast-iron porthole rings
    soundholes = [
        (-0.46, 0.92, 0.115),
        (-0.22, 1.18, 0.105),
        (-0.08, 0.72, 0.095),
        (-0.52, 0.44, 0.088),
    ]
    for shx, shy, shr in soundholes:
        # Molded bronze-gold sound-port collar ring
        ring_frames = []
        n_ring = 20
        for k in range(n_ring):
            ang = 2.0 * math.pi * k / n_ring
            pos = Vector((shx + shr * math.cos(ang), shy + shr * math.sin(ang), 0.828))
            rad = Vector((math.cos(ang), math.sin(ang), 0.0))
            ring_frames.append((pos, rad, Vector((0, 0, 1)), k / n_ring))
        add_loft_tube(
            bm, ring_frames,
            lambda t: [(-0.020, -0.016), (0.024, -0.016), (0.024, 0.014), (0.012, 0.022), (-0.012, 0.022), (-0.020, 0.012)],
            mat_idx=1, closed_loop=True, smooth_ring=True,
        )

    # Iconic Fanning Cast-Iron Tension Struts (4 heavy T-section curved structural gold beams!)
    strut_specs = [
        ((-0.66, -0.34, 0.858), (-0.64,  1.28, 0.848)),
        ((-0.34, -0.34, 0.864), (-0.52,  1.38, 0.850)),
        (( 0.04, -0.34, 0.864), (-0.12,  1.36, 0.850)),
        (( 0.46, -0.34, 0.860), ( 0.12,  0.56, 0.848)),
    ]
    for p0, p1 in strut_specs:
        v0, v1 = Vector(p0), Vector(p1)
        mid = (v0 + v1) * 0.5 + Vector((0, 0, 0.018))
        pts_s = [v0, v0.lerp(mid, 0.5), mid, mid.lerp(v1, 0.5), v1]
        fr = compute_parallel_transport_frames(pts_s, initial_up=Vector((0, 0, 1)))
        add_loft_tube(
            bm, fr,
            lambda t: [(-0.022, -0.024), (0.022, -0.024), (0.024, 0.010), (0.015, 0.024), (-0.015, 0.024), (-0.024, 0.010)],
            mat_idx=1, cap_start=True, cap_end=True, smooth_ring=True,
        )
    # Cross-arch gold brace bar over the tenor/bass transition
    add_cylinder_strut(bm, (-0.64, 0.36, 0.856), (0.20, 0.12, 0.856), 0.018, 0.018, segs=8, mat_idx=1)

    # Sculpted S-Curved Treble Tension Bridge & Elevated Overstrung Bass Bridge!
    treble_bridge_pts = []
    for k in range(14):
        u = k / 13.0
        bx = 0.54 * (1.0 - u) + (-0.42) * u
        by = -0.02 + 1.24 * (u ** 1.15) - 0.14 * math.sin(u * math.pi)
        treble_bridge_pts.append(Vector((bx, by, 0.834)))
    tb_fr = compute_parallel_transport_frames(treble_bridge_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, tb_fr,
        lambda t: [(-0.018, -0.018), (0.018, -0.018), (0.014, 0.018), (-0.014, 0.018)],
        mat_idx=5, cap_start=True, cap_end=True, smooth_ring=True,
    )
    # Overstrung diagonal Bass Bridge (higher Z so bass strings cross over tenor strings!)
    bass_bridge_pts = [
        Vector((-0.02, 1.16, 0.862)),
        Vector((-0.24, 1.32, 0.864)),
        Vector((-0.52, 1.26, 0.862)),
    ]
    bb_fr = compute_parallel_transport_frames(bass_bridge_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, bb_fr,
        lambda t: [(-0.018, -0.020), (0.018, -0.020), (0.015, 0.020), (-0.015, 0.020)],
        mat_idx=5, cap_start=True, cap_end=True, smooth_ring=True,
    )

    # Staggered Rows of Tuning Pins across the front pinblock (classic glittering metallic cluster!)
    for row in range(3):
        ry = -0.34 - row * 0.055
        n_pins = 26
        for pi in range(n_pins):
            px = -0.60 + 1.20 * (pi / (n_pins - 1))
            add_cylinder_strut(bm, (px, ry, 0.858), (px, ry, 0.888), 0.0045, 0.004, segs=6, mat_idx=2, cap_start=False)

    # ------------------------------------------------------------------
    # 5. FANNED STEEL TREBLE & OVERSTRUNG COPPER-WOUND BASS STRINGS + RED FELT DAMPER RAIL
    # ------------------------------------------------------------------
    # 34 Treble & Tenor Steel String Courses sweeping smoothly across treble bridge to rear hitch pins
    n_treble = 34
    for si in range(n_treble):
        u = si / (n_treble - 1)
        x0 = 0.60 * (1.0 - u) + (-0.36) * u
        y0 = -0.34
        # Rear hitch point tracks the S-curve bentside & tail naturally
        x1 = 0.56 * (1.0 - u) + (-0.58) * u - 0.16 * math.sin(u * math.pi)
        y1 = 0.05 + 1.36 * (u ** 0.92)
        add_cylinder_strut(bm, (x0, y0, 0.856), (x1, y1, 0.848), 0.0024, 0.0024, segs=4, mat_idx=2, cap_start=False, cap_end=False)

    # 14 Overstrung Copper-Wound Bass Strings fanning diagonally ABOVE the tenor strings!
    n_bass = 14
    for bi in range(n_bass):
        u = bi / (n_bass - 1)
        x0 = -0.62 + 0.24 * u
        y0 = -0.34
        x1 = -0.52 + 0.50 * u
        y1 = 1.36 - 0.12 * u
        add_cylinder_strut(bm, (x0, y0, 0.882), (x1, y1, 0.878), 0.0042, 0.0042, segs=4, mat_idx=2, cap_start=False, cap_end=False)

    # Red Felt Damper Rail & Row of Miniature Crimson-Lined Damper Heads (piano_felt_red)
    # Sweeping curved damper guide bar crossing strings near Y = -0.18..+0.02
    damp_pts = [
        Vector((-0.60, 0.06, 0.902)),
        Vector((-0.20, -0.06, 0.896)),
        Vector(( 0.20, -0.12, 0.892)),
        Vector(( 0.58, -0.16, 0.890)),
    ]
    d_fr = compute_parallel_transport_frames(damp_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, d_fr,
        lambda t: [(-0.022, -0.012), (0.022, -0.012), (0.018, 0.016), (-0.018, 0.016)],
        mat_idx=3, cap_start=True, cap_end=True, smooth_ring=True,
    )
    # Individual ebony+red-felt damper heads along the rail
    for di in range(22):
        u = di / 21.0
        dx = -0.56 + 1.10 * u
        dy = 0.04 * (1.0 - u) + (-0.15) * u
        add_beveled_box(bm, (dx, dy, 0.916), (0.028, 0.036, 0.018), bevel_w=0.003, mat_idx=0)
        add_beveled_box(bm, (dx, dy, 0.898), (0.026, 0.034, 0.016), bevel_w=0.003, mat_idx=3)
    # Plush crimson hitch-pin felt braid along the inner tail curve
    felt_pts = [Vector((x, y, 0.844)) for x, y in _steinway_rim_contour(inset=0.095)[12:48]]
    if len(felt_pts) >= 4:
        ffr = compute_parallel_transport_frames(felt_pts, initial_up=Vector((0, 0, 1)))
        add_loft_tube(
            bm, ffr,
            lambda t: [(-0.012, -0.008), (0.012, -0.008), (0.010, 0.010), (-0.010, 0.010)],
            mat_idx=3, cap_start=True, cap_end=True, smooth_ring=True,
        )

    # ------------------------------------------------------------------
    # 6. PROPPED-OPEN TOP LID + BEVELED BRASS HINGES + BRASS PROP STICK
    # ------------------------------------------------------------------
    # Hinged along the straight left bass spine (X = -0.78m, Z = 1.022m), opened at 34 degrees!
    lid_angle = math.radians(-34.0)  # Rotate around Y axis: +X side lifts UP (+Z)!
    lid_pivot = (-0.78, 0.0, 1.022)
    # Main rear grand lid matching exact Steinway S-curve contour (with slight 1.2cm overhang lip)
    lid_pts = _steinway_rim_contour(inset=-0.010)
    add_extruded_polygon(
        bm,
        lid_pts,
        1.022,
        1.050,
        mat_idx=0,
        bevel_w=0.007,
        rot_euler=(0.0, lid_angle, 0.0),
        pivot=lid_pivot,
        uv_scale=0.5,
    )
    # Folded-back front lid flap resting neatly atop the open main lid (classic concert position!)
    flap_pts = [(-0.78, -0.68), (0.78, -0.68), (0.78, -0.26), (-0.78, -0.26)]
    add_extruded_polygon(
        bm,
        flap_pts,
        1.052,
        1.076,
        mat_idx=0,
        bevel_w=0.006,
        rot_euler=(0.0, lid_angle, 0.0),
        pivot=lid_pivot,
        uv_scale=0.5,
    )
    # 3 Beveled Brass Barrel Hinges along the left spine (-0.782, hy, 1.022)
    for hy in (-0.42, 0.28, 0.96):
        add_cylinder_strut(bm, (-0.786, hy - 0.052, 1.022), (-0.786, hy + 0.052, 1.022), 0.011, 0.011, segs=10, mat_idx=4)
        add_beveled_box(bm, (-0.784, hy, 0.996), (0.010, 0.095, 0.044), bevel_w=0.002, mat_idx=4)
        # Upper hinge leaf rotated with lid
        add_beveled_box(
            bm, (-0.752, hy, 1.044), (0.048, 0.095, 0.009), bevel_w=0.002, mat_idx=4, rot_euler=(0.0, lid_angle, 0.0)
        )

    # Brass Lid Prop Stick supporting the open treble bentside!
    # Base seated in brass pivot cup on inner treble rim at (0.64, -0.18, 0.995)
    # Compute exact contact point on underside of open lid at x_lid_local = 0.56 -> rotated around (-0.78, 0, 1.022)
    dx_lid = 0.56 - (-0.78)  # 1.34m from hinge
    prop_top = Vector((
        -0.78 + dx_lid * math.cos(abs(lid_angle)),
        -0.18,
        1.022 + dx_lid * math.sin(abs(lid_angle)) - 0.006,
    ))
    prop_bot = Vector((0.68, -0.18, 0.985))
    add_cylinder_strut(bm, prop_bot, prop_top, 0.014, 0.010, segs=10, mat_idx=4)
    # Brass base hinge cup & rubber/brass top tip ferrule
    add_beveled_box(bm, (0.68, -0.18, 0.982), (0.045, 0.055, 0.024), bevel_w=0.005, mat_idx=4)
    add_lathe(bm, [(0.018, 0.0), (0.016, 0.018), (0.010, 0.024)], segs=10, center=prop_top - Vector((0, 0, 0.012)), mat_idx=4)

    # ------------------------------------------------------------------
    # 7. 3 TURNED FLUTED TAPERED LEGS WITH BRASS WHEEL CASTERS (Flush at Z=0!)
    # ------------------------------------------------------------------
    _add_piano_leg_and_caster(bm, -0.64, -0.82, mat_ebony=0, mat_brass=4)  # Front-left (bass)
    _add_piano_leg_and_caster(bm,  0.64, -0.82, mat_ebony=0, mat_brass=4)  # Front-right (treble)
    _add_piano_leg_and_caster(bm, -0.34,  1.34, mat_ebony=0, mat_brass=4)  # Rear tail leg

    # ------------------------------------------------------------------
    # 8. CARVED LYRE PEDAL BOX WITH 3 SOLID BRASS PEDALS
    # ------------------------------------------------------------------
    lyre_y = -0.66
    # Upper lyre mounting box attached under keybed (Z = 0.625..0.685m)
    add_beveled_box(bm, (0.0, lyre_y, 0.655), (0.34, 0.14, 0.062), bevel_w=0.008, mat_idx=0)
    # Lower carved trapezoidal pedal box (Z = 0.082..0.190m)
    add_beveled_box(bm, (0.0, lyre_y, 0.136), (0.33, 0.135, 0.106), bevel_w=0.012, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0.0, lyre_y, 0.088), (0.36, 0.155, 0.022), bevel_w=0.006, mat_idx=0)
    # Twin turned & fluted vertical lyre columns (Z = 0.185..0.630m)
    for sx in (-0.125, 0.125):
        col_prof = [
            (0.024, 0.185),
            (0.028, 0.215),
            (0.020, 0.245),
            (0.025, 0.340),
            (0.025, 0.540),
            (0.020, 0.580),
            (0.028, 0.610),
            (0.024, 0.630),
        ]
        add_lathe(bm, col_prof, segs=12, center=(sx, lyre_y, 0.0), mat_idx=0)
    # 3 Internal slender vertical brass pedal actuator rods
    for px in (-0.062, 0.0, 0.062):
        add_cylinder_strut(bm, (px, lyre_y, 0.185), (px, lyre_y, 0.635), 0.005, 0.005, segs=6, mat_idx=4)
    # Twin diagonal rear lyre stay struts bracing pedal box back into soundboard belly!
    for sx in (-0.095, 0.095):
        add_cylinder_strut(bm, (sx, lyre_y + 0.055, 0.155), (sx * 1.45, -0.14, 0.684), 0.013, 0.013, segs=8, mat_idx=0)
        add_cylinder_strut(bm, (sx, lyre_y + 0.055, 0.155), (sx * 1.05, lyre_y + 0.11, 0.205), 0.016, 0.015, segs=8, mat_idx=4)
    # 3 Ergonomically Curved Solid Brass Pedals (Una Corda, Sostenuto, Sustain)
    for px in (-0.075, 0.0, 0.075):
        ped_pts = [
            Vector((px, lyre_y - 0.04, 0.125)),
            Vector((px, lyre_y - 0.12, 0.118)),
            Vector((px, lyre_y - 0.20, 0.106)),
            Vector((px, lyre_y - 0.26, 0.102)),
        ]
        p_fr = compute_parallel_transport_frames(ped_pts, initial_up=Vector((0, 0, 1)))

        def ped_prof(t):
            w = 0.012 + 0.013 * (t ** 1.3)
            h = 0.008 * (1.0 - 0.3 * t)
            return [(-w, -h), (w, -h), (w * 0.85, h), (-w * 0.85, h)]

        add_loft_tube(bm, p_fr, ped_prof, mat_idx=4, cap_start=True, cap_end=True, smooth_ring=True)

    # Final normals & Weighted Normals pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=42.0)
    obj = create_mesh_object("ConcertGrandPiano", bm, mats)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 2: CONSERVATORY ARCH WINDOW - conservatory_arch_window.glb
# ==============================================================================
def build_conservatory_arch_window():
    """
    Tall arched Parisian conservatory French window frame (~4K-6K tris):
      - Dimensions: 2.60m wide x 5.20m tall, base of stone sill flush at Z = 0.0
      - Molded limestone sill & twin carved corbel brackets
      - Stepped architrave jambs, semicircular molded arch, keystone, impost blocks
      - Twin French casement doors w/ slender beveled mullions & decorative arched fanlight muntins
      - Translucent recessed glass panes
      - Materials: window_wood, window_glass, sill_stone
    """
    mat_wood = get_or_create_material(
        "window_wood",
        base_color=(0.14, 0.10, 0.075, 1.0),
        metallic=0.0,
        roughness=0.42,
        coat_weight=0.22,
        coat_roughness=0.26,
    )
    mat_glass = get_or_create_material(
        "window_glass",
        base_color=(0.64, 0.78, 0.94, 1.0),
        metallic=0.08,
        roughness=0.05,
        specular=0.85,
        coat_weight=0.90,
        coat_roughness=0.03,
        alpha=0.28,
        double_sided=True,
    )
    mat_stone = get_or_create_material(
        "sill_stone",
        base_color=(0.66, 0.63, 0.58, 1.0),
        metallic=0.0,
        roughness=0.78,
        specular=0.28,
    )
    mats = [mat_wood, mat_glass, mat_stone]
    bm = bmesh.new()

    W = 2.60
    half_w = W * 0.5  # 1.30m
    sill_h = 0.24
    spring_z = 3.90   # Semicircular arch center Z = 3.90m, outer R = 1.30m -> crown Z = 5.20m!
    outer_r = 1.30
    frame_w = 0.13    # Outer wood casing thickness
    inner_r = outer_r - frame_w  # 1.17m

    # ------------------------------------------------------------------
    # 1. MOLDED LIMESTONE SILL & CARVED CORBEL BRACKETS (sill_stone, Z=0.0..0.24m)
    # ------------------------------------------------------------------
    # Stepped classical stone sill with beveled nosing and undercut drip channel
    add_beveled_box(bm, (0.0, -0.02, 0.055), (W + 0.06, 0.34, 0.110), bevel_w=0.012, mat_idx=2)
    add_beveled_box(bm, (0.0, -0.04, 0.145), (W + 0.12, 0.40, 0.072), bevel_w=0.014, bevel_segs=2, mat_idx=2)
    add_beveled_box(bm, (0.0, -0.05, 0.210), (W + 0.16, 0.44, 0.060), bevel_w=0.012, bevel_segs=2, mat_idx=2)
    # Twin carved classical stone scroll corbels tucked cleanly above Z = 0.0!
    for sx in (-1.04, 1.04):
        corb_pts = [
            Vector((sx, -0.17, 0.058)),
            Vector((sx, -0.21, 0.095)),
            Vector((sx, -0.24, 0.145)),
            Vector((sx, -0.245, 0.186)),
        ]
        c_fr = compute_parallel_transport_frames(corb_pts, initial_up=Vector((1, 0, 0)))
        add_loft_tube(
            bm, c_fr,
            lambda t: [(-0.072, -0.042 * (0.65 + 0.35 * t)), (0.072, -0.042 * (0.65 + 0.35 * t)),
                       (0.072,  0.042 * (0.65 + 0.35 * t)), (-0.072,  0.042 * (0.65 + 0.35 * t))],
            mat_idx=2, cap_start=True, cap_end=True, smooth_ring=True,
        )
        # Carved volute scroll eye flanking each corbel bracket!
        add_lathe(
            bm, [(0.036, -0.068), (0.040, -0.056), (0.034, 0.0), (0.040, 0.056), (0.036, 0.068)],
            segs=12, center=(sx, -0.215, 0.135), mat_idx=2, rot_euler=(0.0, math.pi * 0.5, 0.0),
        )
    # Carved classical stone keystone with stepped crown cap & side flutes (Z = 4.98..5.20m)
    ks_f = [
        (Vector((0.0, -0.162, 5.08)), Vector((1, 0, 0)), Vector((0, 0, 1)), 0.0),
        (Vector((0.0,  0.162, 5.08)), Vector((1, 0, 0)), Vector((0, 0, 1)), 1.0),
    ]
    add_loft_tube(
        bm, ks_f,
        lambda t: [(-0.092, -0.115), (0.092, -0.115), (0.140, 0.118), (-0.140, 0.118)],
        mat_idx=2, cap_start=True, cap_end=True, smooth_ring=False,
    )
    add_beveled_box(bm, (0.0, 0.0, 5.182), (0.31, 0.34, 0.036), bevel_w=0.008, bevel_segs=2, mat_idx=2)
    add_beveled_box(bm, (0.0, -0.165, 5.08), (0.11, 0.028, 0.155), bevel_w=0.007, bevel_segs=2, mat_idx=2)

    # ------------------------------------------------------------------
    # 2. STEPPED WOODEN ARCHITRAVE JAMBS & SEMICIRCULAR MOLDED ARCH (window_wood)
    # ------------------------------------------------------------------
    # Rich Parisian ogee stepped classical casing profile (12 points!)
    def casing_prof(t):
        return [
            (0.000, -0.138),
            (0.024, -0.156),
            (0.054, -0.152),
            (0.072, -0.134),
            (0.095, -0.126),
            (0.114, -0.104),
            (0.130, -0.088),
            (0.130,  0.088),
            (0.108,  0.106),
            (0.084,  0.126),
            (0.036,  0.142),
            (0.000,  0.138),
        ]

    # Left vertical jamb (Z = 0.24..3.90m)
    lj_fr = [
        (Vector((-half_w, 0.0, sill_h)),   Vector((1, 0, 0)), Vector((0, 1, 0)), 0.0),
        (Vector((-half_w, 0.0, spring_z)), Vector((1, 0, 0)), Vector((0, 1, 0)), 1.0),
    ]
    add_loft_tube(bm, lj_fr, casing_prof, mat_idx=0, cap_start=True, cap_end=False, smooth_ring=False)

    # Right vertical jamb (Z = 0.24..3.90m)
    rj_fr = [
        (Vector((half_w, 0.0, spring_z)), Vector((-1, 0, 0)), Vector((0, 1, 0)), 0.0),
        (Vector((half_w, 0.0, sill_h)),   Vector((-1, 0, 0)), Vector((0, 1, 0)), 1.0),
    ]
    add_loft_tube(bm, rj_fr, casing_prof, mat_idx=0, cap_start=False, cap_end=True, smooth_ring=False)

    # High-resolution semicircular arched head molding (36 segments)
    n_arch = 36
    arch_fr = []
    for i in range(n_arch + 1):
        u = i / n_arch
        ang = math.pi * (1.0 - u)
        px = outer_r * math.cos(ang)
        pz = spring_z + outer_r * math.sin(ang)
        inward = Vector((-math.cos(ang), 0.0, -math.sin(ang)))
        arch_fr.append((Vector((px, 0.0, pz)), inward, Vector((0, 1, 0)), u))
    add_loft_tube(bm, arch_fr, casing_prof, mat_idx=0, cap_start=False, cap_end=False, smooth_ring=True, v_scale=2.0)

    # Molded Impost Capitals & carved plinth blocks at springline and sill
    for sx in (-1.22, 1.22):
        add_beveled_box(bm, (sx, 0.0, spring_z), (0.24, 0.33, 0.115), bevel_w=0.012, mat_idx=0)
        add_beveled_box(bm, (sx, 0.0, spring_z + 0.068), (0.28, 0.36, 0.038), bevel_w=0.008, mat_idx=0)
        add_beveled_box(bm, (sx, 0.0, sill_h + 0.095), (0.22, 0.32, 0.190), bevel_w=0.012, mat_idx=0)

    # Horizontal Molded Transom Bar at springline (Z = 3.90m)
    add_beveled_box(bm, (0.0, 0.0, spring_z), (inner_r * 2.0 + 0.02, 0.180, 0.096), bevel_w=0.012, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.090, spring_z + 0.044), (inner_r * 2.0 + 0.04, 0.052, 0.038), bevel_w=0.008, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.072, spring_z - 0.048), (inner_r * 2.0 + 0.02, 0.036, 0.026), bevel_w=0.006, mat_idx=0)

    # Bottom wooden casement threshold rail
    add_beveled_box(bm, (0.0, 0.0, sill_h + 0.038), (inner_r * 2.0 + 0.02, 0.145, 0.076), bevel_w=0.008, mat_idx=0)

    # ------------------------------------------------------------------
    # 3. TWIN FRENCH CASEMENT FRAMES + SLENDER BEVELED MULLIONS + CREMONE BOLT
    # ------------------------------------------------------------------
    add_beveled_box(bm, (0.0, 0.0, (sill_h + spring_z) * 0.5), (0.092, 0.105, spring_z - sill_h - 0.05), bevel_w=0.010, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.058, (sill_h + spring_z) * 0.5), (0.044, 0.032, spring_z - sill_h - 0.08), bevel_w=0.008, mat_idx=0)
    add_cylinder_strut(bm, (0.0, -0.082, sill_h + 0.10), (0.0, -0.082, spring_z - 0.08), 0.007, 0.007, segs=6, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.084, 1.65), (0.042, 0.034, 0.145), bevel_w=0.006, mat_idx=0)
    add_cylinder_strut(bm, (0.0, -0.102, 1.65), (0.095, -0.118, 1.62), 0.009, 0.012, segs=6, mat_idx=0)
    for gz_b in (0.75, 2.55, 3.45):
        add_beveled_box(bm, (0.0, -0.078, gz_b), (0.030, 0.022, 0.024), bevel_w=0.004, mat_idx=0)
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * (inner_r - 0.032), 0.0, (sill_h + spring_z) * 0.5), (0.058, 0.084, spring_z - sill_h - 0.06), bevel_w=0.008, mat_idx=0)
        add_beveled_box(bm, (sx * (inner_r * 0.50), 0.0, (sill_h + spring_z) * 0.5), (0.032, 0.058, spring_z - sill_h - 0.08), bevel_w=0.006, mat_idx=0)
        add_beveled_box(bm, (sx * (inner_r * 0.50), -0.022, sill_h + 0.34), (inner_r - 0.16, 0.032, 0.30), bevel_w=0.008, mat_idx=0)
    for hz in (1.14, 2.04, 2.94):
        add_beveled_box(bm, (0.0, 0.0, hz), (inner_r * 2.0 - 0.02, 0.056, 0.032), bevel_w=0.006, mat_idx=0)
    add_beveled_box(bm, (0.0, 0.0, sill_h + 0.12), (inner_r * 2.0 - 0.02, 0.078, 0.105), bevel_w=0.009, mat_idx=0)

    # ------------------------------------------------------------------
    # 4. ARCHED FANLIGHT MUNTINS (Concentric Rings + Radial Sunburst + Rosettes)
    # ------------------------------------------------------------------
    def muntin_prof(t):
        return [
            (-0.016, -0.028), (0.016, -0.028), (0.018, -0.006),
            ( 0.012,  0.028), (-0.012,  0.028), (-0.018, -0.006),
        ]

    # Concentric inner fanlight semicircular ring (R = 0.64m) & inner lunette hub (R = 0.24m)
    for r_ring, n_seg in ((0.64, 30), (0.24, 18)):
        r_fr = []
        for i in range(n_seg + 1):
            u = i / n_seg
            ang = math.pi * (1.0 - u)
            pos = Vector((r_ring * math.cos(ang), 0.0, spring_z + r_ring * math.sin(ang)))
            rad = Vector((math.cos(ang), 0.0, math.sin(ang)))
            r_fr.append((pos, rad, Vector((0, 1, 0)), u))
        add_loft_tube(bm, r_fr, muntin_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)

    # 5 Radial sunburst muntin spokes + carved circular intersection bosses!
    for k in range(1, 6):
        ang = math.pi * k / 6.0
        p0 = Vector((0.23 * math.cos(ang), 0.0, spring_z + 0.23 * math.sin(ang)))
        p1 = Vector((inner_r * math.cos(ang), 0.0, spring_z + inner_r * math.sin(ang)))
        add_cylinder_strut(bm, p0, p1, 0.018, 0.018, segs=8, mat_idx=0)
        # Carved wooden rosette boss at ring intersection R=0.64m
        add_lathe(
            bm, [(0.032, -0.034), (0.036, -0.024), (0.022, 0.0), (0.036, 0.024), (0.032, 0.034)],
            segs=10, center=(0.64 * math.cos(ang), 0.0, spring_z + 0.64 * math.sin(ang)),
            mat_idx=0, rot_euler=(math.pi * 0.5, 0.0, 0.0),
        )

    # Central carved sunburst demi-rosette medallion at fanlight springline hub!
    add_lathe(
        bm, [(0.088, -0.042), (0.095, -0.030), (0.072, 0.0), (0.095, 0.030), (0.088, 0.042)],
        segs=16, center=(0.0, 0.0, spring_z + 0.055), mat_idx=0, rot_euler=(math.pi * 0.5, 0.0, 0.0),
    )

    # Decorative Interlaced Neoclassical Arch Loops between R=0.64 and R=1.17 (6 scalloped fanlight arches!)
    for k in range(6):
        a0 = math.pi * k / 6.0
        a1 = math.pi * (k + 1) / 6.0
        loop_pts = []
        for j in range(11):
            t = j / 10.0
            a = a0 * (1.0 - t) + a1 * t
            r = 0.64 + 0.48 * math.sin(t * math.pi)
            loop_pts.append(Vector((r * math.cos(a), 0.0, spring_z + r * math.sin(a))))
        l_fr = compute_parallel_transport_frames(loop_pts, initial_up=Vector((0, 1, 0)))
        add_loft_tube(
            bm, l_fr,
            lambda t: [(-0.013, -0.022), (0.013, -0.022), (0.015, 0.0), (0.010, 0.022), (-0.010, 0.022), (-0.015, 0.0)],
            mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True,
        )

    # ------------------------------------------------------------------
    # 5. TRANSLUCENT RECESSED GLASS PANE (window_glass)
    # ------------------------------------------------------------------
    # Lower rectangular glass pane + upper semicircular fanlight glass pane at Y = 0.005
    uv_layer = bm.loops.layers.uv.verify()
    gw = inner_r - 0.01
    v_bl = bm.verts.new((-gw, 0.004, sill_h + 0.06))
    v_br = bm.verts.new(( gw, 0.004, sill_h + 0.06))
    v_tr = bm.verts.new(( gw, 0.004, spring_z))
    v_tl = bm.verts.new((-gw, 0.004, spring_z))
    fg = bm.faces.new((v_bl, v_br, v_tr, v_tl))
    fg.material_index = 1
    fg.smooth = False
    fg.loops[0][uv_layer].uv = (0, 0)
    fg.loops[1][uv_layer].uv = (1, 0)
    fg.loops[2][uv_layer].uv = (1, 1)
    fg.loops[3][uv_layer].uv = (0, 1)

    # Upper semicircular fanlight glass disc
    c_fan = bm.verts.new((0.0, 0.004, spring_z))
    fan_ring = []
    n_fg = 24
    for i in range(n_fg + 1):
        ang = math.pi * i / n_fg
        fan_ring.append(bm.verts.new((gw * math.cos(ang), 0.004, spring_z + gw * math.sin(ang))))
    for i in range(n_fg):
        f = bm.faces.new((c_fan, fan_ring[i], fan_ring[i + 1]))
        f.material_index = 1
        f.smooth = False
        f.loops[0][uv_layer].uv = (0.5, 0.0)
        f.loops[1][uv_layer].uv = (0.5 + 0.5 * math.cos(math.pi * i / n_fg), math.sin(math.pi * i / n_fg))
        f.loops[2][uv_layer].uv = (0.5 + 0.5 * math.cos(math.pi * (i + 1) / n_fg), math.sin(math.pi * (i + 1) / n_fg))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=40.0)
    obj = create_mesh_object("ConservatoryArchWindow", bm, mats)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 3: ORNATE 5-BRANCH ANTIQUE BRASS CANDELABRA - ornate_candelabra.glb
# ==============================================================================
def _add_melted_wax_taper(bm, x, y, base_z, height, radius=0.0135, seed=0, mat_wax=1, mat_brass=0):
    """Organic melted ivory wax taper candle with cupped rim, wax drip teardrops & dark wick."""
    rng = random.Random(seed)
    n_z = 9
    segs = 10
    uv_layer = bm.loops.layers.uv.verify()
    rings = []

    # Pre-generate 3 wax drip lobes at specific angular directions
    drips = [
        (rng.uniform(0, 2 * math.pi), rng.uniform(0.35, 0.72), rng.uniform(0.0032, 0.0052)),
        (rng.uniform(0, 2 * math.pi), rng.uniform(0.55, 0.85), rng.uniform(0.0025, 0.0045)),
        (rng.uniform(0, 2 * math.pi), rng.uniform(0.68, 0.90), rng.uniform(0.0022, 0.0038)),
    ]

    for zi in range(n_z):
        t = zi / (n_z - 1)
        z = base_z + height * t
        # Subtle slight organic taper + soft melted lip swell near top
        r_base = radius * (1.04 - 0.14 * t + 0.08 * math.exp(-((t - 0.94) / 0.09) ** 2))
        ring = []
        for si in range(segs):
            ang = 2.0 * math.pi * si / segs
            r = r_base
            # Add organic sculpted wax drip teardrops hanging down from top edge!
            for d_ang, d_bot, d_amp in drips:
                if t >= d_bot:
                    da = abs(math.atan2(math.sin(ang - d_ang), math.cos(ang - d_ang)))
                    if da < 0.55:
                        ang_env = math.cos(da * math.pi / 1.10) ** 2
                        # Bulbous teardrop tip at bottom of drip!
                        u_d = (t - d_bot) / max(1e-4, 1.0 - d_bot)
                        bulb = 1.0 + 0.55 * math.exp(-((u_d - 0.12) / 0.14) ** 2)
                        r += d_amp * ang_env * bulb * math.sin(min(1.0, u_d * 3.5) * math.pi * 0.5)
            # Subtle uneven melted top rim height
            dz_rim = 0.0
            if zi == n_z - 1:
                dz_rim = 0.0045 * math.sin(ang * 2.0 + seed) + 0.0025 * math.cos(ang * 3.0 - seed)
            ring.append(bm.verts.new((x + r * math.cos(ang), y + r * math.sin(ang), z + dz_rim)))
        rings.append(ring)

    # Side walls
    for zi in range(n_z - 1):
        r0, r1 = rings[zi], rings[zi + 1]
        for si in range(segs):
            sj = (si + 1) % segs
            f = bm.faces.new((r0[si], r0[sj], r1[sj], r1[si]))
            f.material_index = mat_wax
            f.smooth = True
            f.loops[0][uv_layer].uv = (si / segs, zi / (n_z - 1))
            f.loops[1][uv_layer].uv = ((si + 1) / segs, zi / (n_z - 1))
            f.loops[2][uv_layer].uv = ((si + 1) / segs, (zi + 1) / (n_z - 1))
            f.loops[3][uv_layer].uv = (si / segs, (zi + 1) / (n_z - 1))

    # Cupped melted wax pool top
    inner_ring = []
    for si in range(segs):
        ang = 2.0 * math.pi * si / segs
        ir = radius * 0.52
        inner_ring.append(bm.verts.new((x + ir * math.cos(ang), y + ir * math.sin(ang), base_z + height - 0.005)))
    c_top = bm.verts.new((x, y, base_z + height - 0.009))
    for si in range(segs):
        sj = (si + 1) % segs
        f1 = bm.faces.new((rings[-1][si], rings[-1][sj], inner_ring[sj], inner_ring[si]))
        f1.material_index = mat_wax
        f1.smooth = True
        for l in f1.loops:
            l[uv_layer].uv = (0.5, 0.95)
        f2 = bm.faces.new((inner_ring[si], inner_ring[sj], c_top))
        f2.material_index = mat_wax
        f2.smooth = True
        for l in f2.loops:
            l[uv_layer].uv = (0.5, 0.98)

    # Tiny gracefully curved dark wick emerging from melted wax cup
    wick_pts = [
        Vector((x, y, base_z + height - 0.008)),
        Vector((x + 0.001, y, base_z + height + 0.006)),
        Vector((x + 0.004, y + 0.002, base_z + height + 0.015)),
    ]
    w_fr = compute_parallel_transport_frames(wick_pts, initial_up=Vector((1, 0, 0)))
    add_loft_tube(
        bm, w_fr,
        lambda t: [(0.0016 * math.cos(2 * math.pi * k / 5), 0.0016 * math.sin(2 * math.pi * k / 5)) for k in range(5)],
        mat_idx=mat_brass, cap_start=False, cap_end=True, smooth_ring=True,
    )


def build_ornate_candelabra():
    """
    Ornate lathe-turned 5-branch Baroque antique brass candelabra (~3K-4K tris):
      - Height ~0.78m, arm span ~0.50m, base flush at Z = 0.0
      - Multi-tier stepped pedestal base, gadrooned urn knops, baluster column
      - 4 sweeping S-scroll fluted brass arms + 1 elevated central sconce (5 branches)
      - Scalloped bobeche drip saucers, turned candle cups, 5 organic melted ivory tapers
      - Materials: brass_antique, candle_wax
    """
    mat_brass = get_or_create_material(
        "brass_antique",
        base_color=(0.68, 0.50, 0.21, 1.0),
        metallic=0.92,
        roughness=0.28,
        coat_weight=0.18,
        coat_roughness=0.22,
    )
    mat_wax = get_or_create_material(
        "candle_wax",
        base_color=(0.93, 0.88, 0.78, 1.0),
        metallic=0.0,
        roughness=0.42,
        specular=0.45,
        coat_weight=0.25,
        coat_roughness=0.28,
    )
    mats = [mat_brass, mat_wax]
    bm = bmesh.new()

    # ------------------------------------------------------------------
    # 1. LATHE-TURNED BAROQUE PEDESTAL BASE & BALUSTER STEM (Z = 0.0..0.545m)
    # ------------------------------------------------------------------
    stem_prof = [
        (0.125, 0.000),  # Foot base flush at Z = 0.0!
        (0.128, 0.012),
        (0.118, 0.022),
        (0.106, 0.032),
        (0.112, 0.044),
        (0.088, 0.068),  # Domed ogee pedestal bell
        (0.062, 0.095),
        (0.046, 0.115),
        (0.056, 0.128),  # Lower collar ring
        (0.034, 0.145),
        (0.024, 0.175),
        (0.044, 0.220),  # Sculpted lower Baroque urn knop
        (0.048, 0.242),
        (0.034, 0.268),
        (0.020, 0.295),
        (0.028, 0.312),  # Mid neck ring
        (0.018, 0.335),
        (0.026, 0.385),  # Tapered upper baluster shaft
        (0.038, 0.425),  # Arm-hub boss sphere
        (0.042, 0.448),
        (0.034, 0.472),
        (0.022, 0.492),
        (0.048, 0.514),  # Central bobeche drip saucer
        (0.052, 0.522),
        (0.026, 0.524),
        (0.022, 0.545),  # Central tulip candle cup
        (0.026, 0.562),
        (0.021, 0.564),
        (0.016, 0.542),
    ]
    add_lathe(bm, stem_prof, segs=16, center=(0.0, 0.0, 0.0), mat_idx=0, cap_bottom=True, cap_top=True)

    # 4 Decorative scrolled tripod/quadrupod lion-paw base feet embellishing the pedestal skirt
    for k in range(4):
        ang = math.pi * 0.25 + k * math.pi * 0.5
        fx, fy = math.cos(ang), math.sin(ang)
        f_pts = [
            Vector((fx * 0.132, fy * 0.132, 0.008)),
            Vector((fx * 0.138, fy * 0.138, 0.026)),
            Vector((fx * 0.112, fy * 0.112, 0.054)),
            Vector((fx * 0.072, fy * 0.072, 0.088)),
        ]
        f_fr = compute_parallel_transport_frames(f_pts, initial_up=Vector((0, 0, 1)))
        add_loft_tube(
            bm, f_fr,
            lambda t: [(-0.016 * (1 - 0.35 * t), -0.012), (0.016 * (1 - 0.35 * t), -0.012),
                       (0.012 * (1 - 0.35 * t),  0.012), (-0.012 * (1 - 0.35 * t),  0.012)],
            mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True,
        )

    # ------------------------------------------------------------------
    # 2. 4 SWEEPING S-SCROLL BRASS ARMS + BOBECHES & CANDLE CUPS
    # ------------------------------------------------------------------
    cup_prof = [
        (0.012, -0.018),
        (0.018, -0.008),
        (0.044,  0.004),  # Wide flared scalloped bobeche drip saucer
        (0.048,  0.012),
        (0.024,  0.014),
        (0.020,  0.036),  # Tulip candle holder cup
        (0.024,  0.052),
        (0.019,  0.054),
        (0.015,  0.032),
    ]

    arm_endpoints = []
    for k in range(4):
        ang = k * math.pi * 0.5
        dx, dy = math.cos(ang), math.sin(ang)

        # Sweeping Baroque S-scroll arm profile (exits boss downward-outward, swoops gracefully up to bobeche!)
        arm_2d = sample_cubic_bezier_2d(
            (0.036, 0.442),
            (0.115, 0.320),
            (0.245, 0.375),
            (0.215, 0.492),
            steps=11,
        ) + [(0.215, 0.492)]
        arm_pts = [Vector((dx * r, dy * r, z)) for r, z in arm_2d]
        a_fr = compute_parallel_transport_frames(arm_pts, initial_up=Vector((-dy, dx, 0.0)))

        def scroll_arm_prof(t):
            # Fluted oval Baroque brass scroll cross-section tapering delicately toward cup
            rx = 0.0105 * (1.0 - 0.32 * t)
            ry = 0.0072 * (1.0 - 0.28 * t)
            return [
                (rx * math.cos(2 * math.pi * i / 6), ry * math.sin(2 * math.pi * i / 6))
                for i in range(6)
            ]

        add_loft_tube(bm, a_fr, scroll_arm_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)

        # Delicate ornamental volute curl tucked underneath each sweeping S-arm
        curl_pts = []
        for ci in range(7):
            u = ci / 6.0
            ca = u * math.pi * 1.65
            cr = 0.036 * (1.0 - 0.65 * u)
            r_pos = 0.132 + cr * math.cos(ca)
            z_pos = 0.374 + cr * math.sin(ca)
            curl_pts.append(Vector((dx * r_pos, dy * r_pos, z_pos)))
        c_fr = compute_parallel_transport_frames(curl_pts, initial_up=Vector((-dy, dx, 0.0)))
        add_loft_tube(
            bm, c_fr,
            lambda t: [(0.0045 * (1 - 0.4 * t) * math.cos(2 * math.pi * i / 5),
                        0.0045 * (1 - 0.4 * t) * math.sin(2 * math.pi * i / 5)) for i in range(5)],
            mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True,
        )

        # Lathe-turned bobeche drip saucer + candle cup at arm tip
        tx, ty, tz = dx * 0.215, dy * 0.215, 0.492
        add_lathe(bm, cup_prof, segs=12, center=(tx, ty, tz), mat_idx=0)
        arm_endpoints.append((tx, ty, tz + 0.034))

    # ------------------------------------------------------------------
    # 3. 5 ORGANIC MELTED IVORY WAX TAPERS (Varying Natural Burn Heights!)
    # ------------------------------------------------------------------
    # Central tall ivory taper (top reaches ~0.785m)
    _add_melted_wax_taper(bm, 0.0, 0.0, 0.546, height=0.228, radius=0.0145, seed=101, mat_wax=1, mat_brass=0)
    # 4 Outer tapers at staggered graceful heights
    outer_heights = [0.195, 0.172, 0.188, 0.164]
    for i, ((tx, ty, tz), ch) in enumerate(zip(arm_endpoints, outer_heights)):
        _add_melted_wax_taper(bm, tx, ty, tz, height=ch, radius=0.0132, seed=202 + i * 17, mat_wax=1, mat_brass=0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=44.0)
    obj = create_mesh_object("OrnateCandelabra", bm, mats)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 4: KRONOS PRO DJ BOOTH CONSOLE - kronos_dj_booth.glb
# ==============================================================================
def _add_speaker_driver(bm, center, forward_dir, outer_r, mat_cab, mat_cone, mat_trim=None, segs=18):
    """Sculpt a realistic recessed concave woofer cone + dust cap + surround ring facing forward_dir."""
    fwd = Vector(forward_dir).normalized()
    up_ref = Vector((0, 0, 1)) if abs(fwd.z) < 0.92 else Vector((1, 0, 0))
    right = fwd.cross(up_ref).normalized()
    up = right.cross(fwd).normalized()
    c = Vector(center)

    # Transform matrix mapping local +Z to fwd
    rot_m = Matrix((
        (right.x, up.x, fwd.x, 0.0),
        (right.y, up.y, fwd.y, 0.0),
        (right.z, up.z, fwd.z, 0.0),
        (0.0,     0.0,  0.0,   1.0),
    ))
    rot_euler = rot_m.to_euler("XYZ")

    # Outer mounting bezel & rolled rubber surround + deep concave cone + convex dust cap
    cone_prof = [
        (outer_r * 1.06, -0.004),
        (outer_r * 1.04,  0.013),  # Outer chassis flange & surround
        (outer_r * 0.86,  0.011),
        (outer_r * 0.56, -0.024),  # Deep conical woofer diaphragm
        (outer_r * 0.28, -0.044),  # Voice-coil throat
        (outer_r * 0.20, -0.022),  # Convex dome dust cap
        (0.002,          -0.013),
    ]
    add_lathe(bm, cone_prof, segs=segs, center=c, mat_idx=mat_cone, cap_bottom=False, cap_top=True, rot_euler=rot_euler)

    if mat_trim is not None:
        trim_prof = [
            (outer_r * 1.10, 0.006),
            (outer_r * 1.13, 0.014),
            (outer_r * 1.04, 0.016),
            (outer_r * 1.02, 0.008),
        ]
        add_lathe(bm, trim_prof, segs=segs, center=c, mat_idx=mat_trim, cap_bottom=False, cap_top=False, rot_euler=rot_euler)


def _add_pro_turntable_deck(bm, cx, cy, base_z, mat_mixer, mat_alum, mat_gold, mat_cyan):
    """Detailed hybrid Pro Turntable / CDJ deck with jog platter, S-tonearm, pitch fader & cue pads."""
    # Main beveled dark aluminum deck plinth (0.48m x 0.44m x 0.068m)
    add_beveled_box(bm, (cx, cy, base_z + 0.034), (0.48, 0.44, 0.068), bevel_w=0.010, bevel_segs=2, mat_idx=mat_mixer)
    # Recessed brushed-metal top trim plate
    add_beveled_box(bm, (cx, cy, base_z + 0.069), (0.44, 0.40, 0.006), bevel_w=0.002, mat_idx=mat_mixer)

    # Large machined aluminum Jog / Turntable Platter (radius 0.145m) with strobe dots & glowing inner ring!
    px, py = cx - 0.042, cy + 0.012
    platter_prof = [
        (0.148, 0.000),
        (0.150, 0.008),
        (0.142, 0.022),  # Angled strobe bevel skirt
        (0.136, 0.028),
        (0.125, 0.030),
        (0.052, 0.030),
        (0.046, 0.026),
        (0.010, 0.026),
        (0.008, 0.042),  # Center spindle
        (0.003, 0.045),
    ]
    add_lathe(bm, platter_prof, segs=24, center=(px, py, base_z + 0.070), mat_idx=mat_alum)
    # Dark vinyl / capacitive jog top surface ring
    add_lathe(
        bm, [(0.122, 0.0305), (0.122, 0.0335), (0.055, 0.0335), (0.055, 0.0305)],
        segs=22, center=(px, py, base_z + 0.070), mat_idx=mat_mixer, cap_bottom=False, cap_top=False,
    )
    # Glowing cyan illuminated platter BPM ring!
    add_lathe(
        bm, [(0.054, 0.031), (0.054, 0.035), (0.045, 0.035), (0.045, 0.031)],
        segs=20, center=(px, py, base_z + 0.070), mat_idx=mat_cyan, cap_bottom=False, cap_top=False,
    )

    # Authentic Curved S-Shaped Pro Tonearm + Gimbal Housing + Counterweight + Headshell!
    # Mounted at rear-right of platter (cx + 0.145, cy - 0.125) sweeping onto platter edge
    gx, gy, gz = cx + 0.142, cy - 0.118, base_z + 0.074
    # Circular tonearm gimbal base ring & height adjuster collar
    add_lathe(
        bm, [(0.044, 0.0), (0.046, 0.014), (0.036, 0.022), (0.028, 0.032), (0.022, 0.038)],
        segs=14, center=(gx, gy, gz), mat_idx=mat_alum,
    )
    # Gimbal yoke fork
    add_beveled_box(bm, (gx, gy, gz + 0.036), (0.036, 0.026, 0.026), bevel_w=0.004, mat_idx=mat_mixer)
    # Counterweight cylinder at rear of gimbal
    add_cylinder_strut(bm, (gx, gy - 0.012, gz + 0.040), (gx + 0.004, gy - 0.056, gz + 0.040), 0.014, 0.014, segs=10, mat_idx=mat_alum)
    # S-curved tonearm tube sweeping forward onto platter!
    arm_pts = [
        Vector((gx,         gy,         gz + 0.040)),
        Vector((gx + 0.014, gy + 0.075, gz + 0.044)),
        Vector((gx + 0.004, gy + 0.145, gz + 0.045)),
        Vector((gx - 0.034, gy + 0.195, gz + 0.044)),
        Vector((gx - 0.068, gy + 0.228, gz + 0.042)),
    ]
    arm_fr = compute_parallel_transport_frames(arm_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, arm_fr,
        lambda t: [(0.0042 * math.cos(2 * math.pi * k / 7), 0.0042 * math.sin(2 * math.pi * k / 7)) for k in range(7)],
        mat_idx=mat_alum, cap_start=True, cap_end=True, smooth_ring=True,
    )
    # Angled Pro Cartridge Headshell & gold finger lift
    head_pos = arm_pts[-1] + Vector((-0.014, 0.014, -0.004))
    add_beveled_box(bm, head_pos, (0.022, 0.046, 0.016), bevel_w=0.003, mat_idx=mat_mixer, rot_euler=(0, 0, math.radians(38)))
    add_beveled_box(bm, head_pos + Vector((0.012, 0.008, 0.006)), (0.018, 0.004, 0.004), bevel_w=0.001, mat_idx=mat_gold)

    # Recessed Pitch Tempo Fader track & slider cap along right edge
    fx = cx + 0.195
    add_beveled_box(bm, (fx, cy + 0.055, base_z + 0.073), (0.028, 0.165, 0.008), bevel_w=0.002, mat_idx=mat_alum)
    add_beveled_box(bm, (fx, cy + 0.072, base_z + 0.086), (0.022, 0.032, 0.018), bevel_w=0.003, mat_idx=mat_mixer)
    add_beveled_box(bm, (fx, cy + 0.072, base_z + 0.095), (0.018, 0.004, 0.003), bevel_w=0.001, mat_idx=mat_gold)

    # 8 Backlit Performance Cue Pads along front lip (2 rows x 4 pads, cyan & gold!)
    for row in range(2):
        for col in range(4):
            pad_x = cx - 0.145 + col * 0.052
            pad_y = cy + 0.162 + row * 0.032
            mat_p = mat_cyan if (row == 0) else mat_gold
            add_beveled_box(bm, (pad_x, pad_y, base_z + 0.075), (0.040, 0.022, 0.010), bevel_w=0.002, mat_idx=mat_p)

    # Circular illuminated PLAY / CUE buttons (front-left corner)
    for bi, (bx, by, bm_idx) in enumerate([
        (cx - 0.195, cy + 0.142, mat_cyan),
        (cx - 0.195, cy + 0.186, mat_gold),
    ]):
        add_lathe(bm, [(0.018, 0.0), (0.018, 0.010), (0.014, 0.013)], segs=12, center=(bx, by, base_z + 0.070), mat_idx=bm_idx)

    # Angled High-Contrast Top CDJ Waveform Display screen along rear deck brow
    add_beveled_box(bm, (cx - 0.045, cy - 0.175, base_z + 0.094), (0.24, 0.085, 0.044), bevel_w=0.006, mat_idx=mat_mixer, rot_euler=(math.radians(24), 0, 0))
    add_beveled_box(bm, (cx - 0.045, cy - 0.168, base_z + 0.114), (0.20, 0.055, 0.006), bevel_w=0.001, mat_idx=mat_cyan, rot_euler=(math.radians(24), 0, 0))


def build_kronos_dj_booth():
    """
    Pro Cyberpunk/Festival DJ Console for DJ Kronos (~10K-14K tris):
      - Dimensions: 4.20m wide x 1.35m tall x 1.50m deep, flush at Z = 0.0
      - Front crowd-facing fascia at -Y (glTF +Z), DJ operating side at +Y (glTF -Z)
      - Sculpted angled dark-steel booth fascia w/ recessed beveled gold & cyan LED equalizer channels
      - Dual pro turntables/CDJ decks, central 4-channel club mixer, twin angled booth monitor speakers
      - Materials: booth_dark_steel, booth_neon_gold, booth_neon_cyan, deck_aluminum,
                   mixer_dark, speaker_cabinet, speaker_cone
    """
    mat_steel = get_or_create_material(
        "booth_dark_steel",
        base_color=(0.07, 0.078, 0.092, 1.0),
        metallic=0.84,
        roughness=0.32,
        coat_weight=0.25,
        coat_roughness=0.18,
    )
    mat_gold = get_or_create_material(
        "booth_neon_gold",
        base_color=(1.0, 0.78, 0.22, 1.0),
        metallic=0.15,
        roughness=0.18,
        emission_color=(1.0, 0.72, 0.16, 1.0),
        emission_strength=4.8,
    )
    mat_cyan = get_or_create_material(
        "booth_neon_cyan",
        base_color=(0.14, 0.92, 1.0, 1.0),
        metallic=0.10,
        roughness=0.18,
        emission_color=(0.08, 0.88, 1.0, 1.0),
        emission_strength=5.0,
    )
    mat_alum = get_or_create_material(
        "deck_aluminum",
        base_color=(0.74, 0.76, 0.80, 1.0),
        metallic=0.94,
        roughness=0.22,
    )
    mat_mixer = get_or_create_material(
        "mixer_dark",
        base_color=(0.045, 0.048, 0.056, 1.0),
        metallic=0.55,
        roughness=0.38,
    )
    mat_cab = get_or_create_material(
        "speaker_cabinet",
        base_color=(0.055, 0.056, 0.062, 1.0),
        metallic=0.18,
        roughness=0.68,
    )
    mat_cone = get_or_create_material(
        "speaker_cone",
        base_color=(0.12, 0.125, 0.135, 1.0),
        metallic=0.12,
        roughness=0.52,
    )
    mats = [mat_steel, mat_gold, mat_cyan, mat_alum, mat_mixer, mat_cab, mat_cone]
    bm = bmesh.new()

    # ------------------------------------------------------------------
    # 1. SCULPTED ANGLED DARK-STEEL STEALTH BOOTH CHASSIS (4.20m W x 1.50m D, Z=0.0..1.16m)
    # ------------------------------------------------------------------
    # Heavy recessed structural base toe-kick plinth sitting FLUSH at Z = 0.0..0.11m
    add_beveled_box(bm, (0.0, 0.04, 0.055), (3.86, 1.18, 0.110), bevel_w=0.012, mat_idx=0)
    # Glowing lower cyan floor under-glow channel hugging the toe-kick recess
    add_beveled_box(bm, (0.0, -0.555, 0.095), (3.62, 0.032, 0.022), bevel_w=0.004, mat_idx=2)

    # Main cantilevered trapezoidal stealth booth core (sweeps forward as it rises from Z=0.11 to Z=0.96m!)
    # Loft 4 vertical cross-sections along X to sculpt iconic faceted festival DJ console wings!
    def booth_section_pts(width_half, y_front_bot, y_front_top, y_back):
        return [
            (-width_half, y_front_bot),
            ( width_half, y_front_bot),
            ( width_half, y_back),
            (-width_half, y_back),
        ]

    # Build faceted dark-steel console hull via multi-station loft along Z
    hull_stations = [
        (0.110, 1.94, -0.54, 0.62),
        (0.460, 2.06, -0.74, 0.66),  # Forward stealth prow nose at Y = -0.74m!
        (0.920, 2.09, -0.66, 0.72),  # Sweeping inward upper armor bevel
        (0.965, 2.04, -0.60, 0.74),  # Flat DJ console tabletop surface at Z = 0.965m!
    ]
    uv_layer = bm.loops.layers.uv.verify()
    hull_rings = []
    for z, hw, yf, yb in hull_stations:
        # 8-vertex chamfered octagonal footprint for sharp cyberpunk stealth facets
        ch = 0.24
        ring_xy = [
            (-hw + ch, yf),
            ( hw - ch, yf),
            ( hw,      yf + ch),
            ( hw,      yb - 0.14),
            ( hw - 0.14, yb),
            (-hw + 0.14, yb),
            (-hw,      yb - 0.14),
            (-hw,      yf + ch),
        ]
        hull_rings.append([bm.verts.new((x, y, z)) for x, y in ring_xy])

    hull_faces = []
    for ri in range(len(hull_rings) - 1):
        r0, r1 = hull_rings[ri], hull_rings[ri + 1]
        for k in range(8):
            kn = (k + 1) % 8
            f = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
            f.material_index = 0
            f.smooth = True
            hull_faces.append(f)
    # Cap tabletop & bottom cleanly
    ft = bm.faces.new(hull_rings[-1])
    ft.material_index = 0
    fb = bm.faces.new(list(reversed(hull_rings[0])))
    fb.material_index = 0
    res_tri = bmesh.ops.triangulate(bm, faces=[ft, fb], quad_method="BEAUTY", ngon_method="BEAUTY")
    for f in res_tri["faces"]:
        f.material_index = 0
        f.smooth = False
        hull_faces.append(f)
    box_uv_continuous_bmesh(bm, scale=0.45, faces=hull_faces)

    # Raised angled protective front cowling brow shielding the decks from crowd (-Y side, Z = 0.96..1.14m)
    add_beveled_box(bm, (0.0, -0.56, 1.055), (2.56, 0.14, 0.175), bevel_w=0.018, bevel_segs=2, mat_idx=0, rot_euler=(math.radians(16), 0, 0))
    # Wing shoulder armor plates at left & right ends (reaching X = ±2.10m -> exact 4.20m span!)
    for sx in (-1.0, 1.0):
        add_beveled_box(bm, (sx * 1.98, -0.04, 0.56), (0.24, 1.18, 0.86), bevel_w=0.020, bevel_segs=2, mat_idx=0, rot_euler=(0, sx * math.radians(-8), 0))
        # Structural diagonal buttress ribs on booth sides
        for by in (-0.36, 0.0, 0.36):
            add_beveled_box(bm, (sx * 2.08, by, 0.48), (0.045, 0.095, 0.68), bevel_w=0.008, mat_idx=0)
        # Side vertical cyan accent strips
        add_beveled_box(bm, (sx * 2.09, -0.18, 0.52), (0.022, 0.042, 0.54), bevel_w=0.004, mat_idx=2)

    # ------------------------------------------------------------------
    # 2. RECESSED BEVELED LED EQUALIZER CHANNELS ON FRONT FASCIA (-Y)
    # ------------------------------------------------------------------
    # Central recessed dark armored bezel frame on the sloped front upper & lower fascia
    add_beveled_box(bm, (0.0, -0.705, 0.68), (2.24, 0.075, 0.44), bevel_w=0.014, mat_idx=4, rot_euler=(math.radians(10), 0, 0))
    # 15-Column Dynamic Sculpted Graphic Equalizer LED Bars inside the recessed front channel!
    eq_heights = [0.10, 0.22, 0.36, 0.24, 0.14, 0.30, 0.42, 0.34, 0.42, 0.30, 0.14, 0.24, 0.36, 0.22, 0.10]
    for i, eq_h in enumerate(eq_heights):
        ex = -0.98 + i * 0.14
        # Stacked segmented LED cells (lower gold warm energy, upper cyan peak bars!)
        n_segs = max(1, int(round(eq_h / 0.068)))
        for si in range(n_segs):
            sz = 0.495 + si * 0.064
            sy = -0.742 + (sz - 0.46) * 0.175
            m_led = 1 if si < 4 else 2
            add_beveled_box(bm, (ex, sy, sz), (0.088, 0.022, 0.042), bevel_w=0.004, mat_idx=m_led, rot_euler=(math.radians(10), 0, 0))

    # Sweeping Angled Chevron Neon Light Channels flanking left & right front wings!
    for sx in (-1.0, 1.0):
        # Upper gold diagonal stealth chevron bar
        add_beveled_box(
            bm, (sx * 1.48, -0.715, 0.72), (0.58, 0.038, 0.036), bevel_w=0.006, mat_idx=1,
            rot_euler=(math.radians(10), sx * math.radians(-18), sx * math.radians(-8)),
        )
        # Parallel cyan lower chevron accent channel
        add_beveled_box(
            bm, (sx * 1.48, -0.735, 0.56), (0.52, 0.038, 0.030), bevel_w=0.005, mat_idx=2,
            rot_euler=(math.radians(10), sx * math.radians(-18), sx * math.radians(-8)),
        )
        # Lower angled gold rib near prow
        add_beveled_box(
            bm, (sx * 1.42, -0.660, 0.30), (0.50, 0.032, 0.026), bevel_w=0.005, mat_idx=1,
            rot_euler=(math.radians(-26), sx * math.radians(14), sx * math.radians(-8)),
        )
    # Continuous crisp gold crown LED bar running along upper front brow!
    add_beveled_box(bm, (0.0, -0.625, 1.115), (2.42, 0.028, 0.024), bevel_w=0.004, mat_idx=1, rot_euler=(math.radians(16), 0, 0))
    # Recessed lower front cyan horizon bar along prow crease
    add_beveled_box(bm, (0.0, -0.748, 0.455), (2.34, 0.032, 0.022), bevel_w=0.004, mat_idx=2)

    # ------------------------------------------------------------------
    # 3. DUAL PRO TURNTABLES / CDJ DECKS (Left & Right at X = ±0.66m, Z = 0.965m)
    # ------------------------------------------------------------------
    _add_pro_turntable_deck(bm, -0.66, 0.08, 0.965, mat_mixer=4, mat_alum=3, mat_gold=1, mat_cyan=2)
    _add_pro_turntable_deck(bm,  0.66, 0.08, 0.965, mat_mixer=4, mat_alum=3, mat_gold=1, mat_cyan=2)

    # ------------------------------------------------------------------
    # 4. CENTRAL 4-CHANNEL CLUB MIXER (X = 0.0, Z = 0.965m)
    # ------------------------------------------------------------------
    mz = 0.965
    # Beveled angled mixer console body (0.44m wide x 0.46m deep x 0.072m)
    add_beveled_box(bm, (0.0, 0.08, mz + 0.036), (0.44, 0.46, 0.072), bevel_w=0.009, bevel_segs=2, mat_idx=4)
    # Metallic brushed-aluminum channel strip divider bezel
    add_beveled_box(bm, (0.0, 0.08, mz + 0.073), (0.40, 0.42, 0.004), bevel_w=0.001, mat_idx=3)
    add_beveled_box(bm, (0.0, 0.08, mz + 0.075), (0.38, 0.40, 0.004), bevel_w=0.001, mat_idx=4)

    # 4 Channel Vertical Faders (recessed slot + machined aluminum fader cap)
    ch_xs = (-0.120, -0.042, 0.042, 0.120)
    fader_ys = (0.145, 0.118, 0.128, 0.160)
    for cx_f, fy in zip(ch_xs, fader_ys):
        add_beveled_box(bm, (cx_f, 0.145, mz + 0.078), (0.006, 0.092, 0.004), bevel_w=0.001, mat_idx=3)
        add_beveled_box(bm, (cx_f, fy,    mz + 0.089), (0.022, 0.016, 0.018), bevel_w=0.003, mat_idx=3)
        add_beveled_box(bm, (cx_f, fy,    mz + 0.098), (0.018, 0.003, 0.003), bevel_w=0.001, mat_idx=1)

    # Horizontal Magvel Crossfader at front center
    add_beveled_box(bm, (0.0, 0.242, mz + 0.078), (0.125, 0.006, 0.004), bevel_w=0.001, mat_idx=3)
    add_beveled_box(bm, (0.012, 0.242, mz + 0.089), (0.018, 0.026, 0.018), bevel_w=0.003, mat_idx=3)
    add_beveled_box(bm, (0.012, 0.242, mz + 0.098), (0.003, 0.020, 0.003), bevel_w=0.001, mat_idx=2)

    # 4 Columns x 4 Rows = 16 Machined Rotary EQ / Trim / Filter Knobs!
    knob_prof = [
        (0.0115, 0.000),
        (0.0110, 0.014),
        (0.0095, 0.018),
        (0.0075, 0.019),
    ]
    for cx_f in ch_xs:
        for ki, ky in enumerate((-0.095, -0.052, -0.009, 0.042)):
            m_k = 3 if ki == 3 else 4
            add_lathe(bm, knob_prof, segs=10, center=(cx_f, ky, mz + 0.076), mat_idx=m_k)
            # Small metallic/gold cap indicator dot on top of knob
            add_beveled_box(bm, (cx_f, ky - 0.003, mz + 0.096), (0.003, 0.008, 0.002), bevel_w=0.0005, mat_idx=1 if ki == 3 else 3)

    # Twin Vertical Glowing Master VU Meter LED Ladders flanking center!
    for vx in (-0.009, 0.009):
        for vi in range(6):
            vy = -0.075 + vi * 0.022
            add_beveled_box(bm, (vx, vy, mz + 0.079), (0.011, 0.014, 0.005), bevel_w=0.001, mat_idx=2 if vi < 4 else 1)

    # FX Section OLED Strip + Large Metallic FX Rotary Encoder on right side of mixer
    add_beveled_box(bm, (0.172, -0.065, mz + 0.079), (0.042, 0.072, 0.005), bevel_w=0.001, mat_idx=2)
    add_lathe(bm, [(0.016, 0.0), (0.015, 0.018), (0.012, 0.022)], segs=12, center=(0.172, 0.048, mz + 0.076), mat_idx=3)
    # Glowing FX ON/OFF activation pad
    add_beveled_box(bm, (0.172, 0.145, mz + 0.080), (0.036, 0.032, 0.009), bevel_w=0.002, mat_idx=1)

    # ------------------------------------------------------------------
    # 5. TWIN ANGLED BOOTH MONITOR SPEAKERS (X = ±1.66m, rising to Z = 1.350m!)
    # ------------------------------------------------------------------
    for sx in (-1.0, 1.0):
        mx = sx * 1.62
        my = 0.02
        # Heavy angled vibration-isolation steel pedestal stanchion (Z = 0.96..1.05m)
        add_beveled_box(bm, (mx, my, 0.995), (0.34, 0.36, 0.065), bevel_w=0.010, mat_idx=0)
        add_cylinder_strut(bm, (mx, my, 1.02), (mx, my, 1.08), 0.065, 0.055, segs=12, mat_idx=0)

        # Monitor cabinet angled inward toward DJ & tilted slightly up/forward (top reaches exact Z = 1.35m!)
        yaw = sx * math.radians(-26.0)
        pitch = math.radians(10.0)
        mon_rot = (pitch, 0.0, yaw)
        mon_c = Vector((mx, my, 1.205))
        add_beveled_box(bm, mon_c, (0.32, 0.34, 0.29), bevel_w=0.018, bevel_segs=2, mat_idx=5, rot_euler=mon_rot)

        # Direction vector pointing out the front face of this angled booth monitor (-Y local rotated!)
        rm = Euler(mon_rot, "XYZ").to_matrix()
        fwd_dir = rm @ Vector((0.0, -1.0, 0.0))
        up_dir = rm @ Vector((0.0, 0.0, 1.0))

        # Lower 7-inch Woofer Driver w/ glowing gold acoustic ring!
        w_center = mon_c + fwd_dir * 0.166 - up_dir * 0.048
        _add_speaker_driver(bm, w_center, fwd_dir, outer_r=0.082, mat_cab=5, mat_cone=6, mat_trim=1)
        # Upper Waveguide Horn Tweeter
        t_center = mon_c + fwd_dir * 0.168 + up_dir * 0.078
        _add_speaker_driver(bm, t_center, fwd_dir, outer_r=0.038, mat_cab=5, mat_cone=6, mat_trim=2)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=40.0)
    obj = create_mesh_object("KronosDJBooth", bm, mats)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 5: CONCERT ALUMINUM BOX-TRUSS TOWER & LINE-ARRAY STACK
#          kronos_truss_speaker_tower.glb
# ==============================================================================
def _add_box_truss_segment(bm, p0, p1, width=0.30, chord_r=0.022, brace_r=0.011, bays=8, mat_truss=0):
    """Build authentic 4-chord square aluminum box truss with 4-face diagonal zigzag tubular bracing."""
    v0, v1 = Vector(p0), Vector(p1)
    d = v1 - v0
    length = d.length
    if length < 1e-4:
        return
    t = d.normalized()
    ref = Vector((0, 1, 0)) if abs(t.y) < 0.92 else Vector((1, 0, 0))
    u_ax = t.cross(ref).normalized()
    v_ax = t.cross(u_ax).normalized()
    hw = width * 0.5

    corners = [
        (-hw, -hw),
        ( hw, -hw),
        ( hw,  hw),
        (-hw,  hw),
    ]
    # 4 Main longitudinal aluminum chord tubes
    for cu, cv in corners:
        off = u_ax * cu + v_ax * cv
        add_cylinder_strut(bm, v0 + off, v1 + off, chord_r, chord_r, segs=5, mat_idx=mat_truss)

    # End frame squares & intermediate coupler rings
    for s in (0.0, 1.0):
        c_pos = v0.lerp(v1, s)
        for k in range(4):
            c0 = c_pos + u_ax * corners[k][0] + v_ax * corners[k][1]
            c1 = c_pos + u_ax * corners[(k + 1) % 4][0] + v_ax * corners[(k + 1) % 4][1]
            add_cylinder_strut(bm, c0, c1, brace_r * 1.25, brace_r * 1.25, segs=4, mat_idx=mat_truss, cap_start=False, cap_end=False)

    # Zigzag tubular cross-bracing on all 4 truss faces!
    for bi in range(bays):
        s0 = bi / bays
        s1 = (bi + 1) / bays
        p_a = v0.lerp(v1, s0)
        p_b = v0.lerp(v1, s1)
        for face_i in range(4):
            k0 = face_i
            k1 = (face_i + 1) % 4
            if (bi + face_i) % 2 == 0:
                q0 = p_a + u_ax * corners[k0][0] + v_ax * corners[k0][1]
                q1 = p_b + u_ax * corners[k1][0] + v_ax * corners[k1][1]
            else:
                q0 = p_a + u_ax * corners[k1][0] + v_ax * corners[k1][1]
                q1 = p_b + u_ax * corners[k0][0] + v_ax * corners[k0][1]
            add_cylinder_strut(bm, q0, q1, brace_r, brace_r, segs=4, mat_idx=mat_truss, cap_start=False, cap_end=False)


def _add_moving_head_spotlight(bm, center, pitch_deg=-20.0, yaw_deg=0.0, mat_steel=4, mat_truss=0, mat_lens=3):
    """Gimballed concert moving-head beam spotlight with U-yoke, cooling fins & glowing optical lens."""
    cx, cy, cz = center
    # Fixture base box mounted to truss top (Z = cz..cz+0.11m)
    add_beveled_box(bm, (cx, cy, cz + 0.052), (0.28, 0.24, 0.104), bevel_w=0.014, mat_idx=mat_steel)
    # Pan rotating collar
    add_lathe(bm, [(0.088, 0.0), (0.088, 0.026), (0.072, 0.032)], segs=10, center=(cx, cy, cz + 0.102), mat_idx=mat_truss)

    # U-shaped dual-arm pan/tilt gimbal yoke (rotated by yaw_deg around Z)
    ym = Matrix.Translation(Vector((cx, cy, cz + 0.125))) @ Euler((0.0, 0.0, math.radians(yaw_deg)), "XYZ").to_matrix().to_4x4()
    add_beveled_box(bm, ym @ Vector((0.0, 0.0, 0.022)), (0.26, 0.075, 0.044), bevel_w=0.008, mat_idx=mat_steel, rot_euler=(0, 0, math.radians(yaw_deg)))
    for sx in (-0.115, 0.115):
        add_beveled_box(bm, ym @ Vector((sx, 0.0, 0.125)), (0.042, 0.078, 0.210), bevel_w=0.009, mat_idx=mat_steel, rot_euler=(0, 0, math.radians(yaw_deg)))
        tr_pos = ym @ Vector((sx * 1.18, 0.0, 0.205))
        add_cylinder_strut(bm, ym @ Vector((sx * 0.9, 0.0, 0.205)), tr_pos, 0.026, 0.022, segs=8, mat_idx=mat_truss)

    head_pivot = ym @ Vector((0.0, 0.0, 0.205))
    h_rot = Euler((math.radians(pitch_deg), 0.0, math.radians(yaw_deg)), "XYZ")
    hm = Matrix.Translation(head_pivot) @ h_rot.to_matrix().to_4x4()
    fwd = hm.to_3x3() @ Vector((0.0, -1.0, 0.0))

    add_beveled_box(bm, head_pivot, (0.185, 0.285, 0.185), bevel_w=0.028, bevel_segs=1, mat_idx=mat_steel, rot_euler=h_rot)
    add_cylinder_strut(bm, head_pivot + fwd * (-0.14), head_pivot + fwd * (-0.175), 0.078, 0.068, segs=10, mat_idx=mat_truss)
    add_cylinder_strut(bm, head_pivot + fwd * 0.12, head_pivot + fwd * 0.165, 0.088, 0.082, segs=12, mat_idx=mat_truss)
    lens_pos = head_pivot + fwd * 0.155
    add_cylinder_strut(bm, lens_pos, lens_pos + fwd * 0.022, 0.072, 0.056, segs=12, mat_idx=mat_lens)


def build_kronos_truss_speaker_tower():
    """
    Concert Aluminum Box-Truss Tower & Line-Array Speaker Stack (~7K-10K tris):
      - Dimensions: 1.80m wide x 7.50m tall, base flush at Z = 0.0
      - Heavy steel baseplate + twin massive dual-18" concert floor subwoofers
      - Twin 4-chord cross-braced aluminum square box-truss columns + overhead rigging goalpost
      - Rigged J-curved stack of 5 line-array PA cabinets w/ visible woofer cones & grilles
      - 3 gimballed moving-head stage beam spotlights crowning the truss top
      - Materials: truss_aluminum, speaker_cabinet, speaker_cone, light_lens,
                   booth_dark_steel, booth_neon_cyan
    """
    mat_truss = get_or_create_material(
        "truss_aluminum",
        base_color=(0.78, 0.80, 0.84, 1.0),
        metallic=0.94,
        roughness=0.26,
    )
    mat_cab = get_or_create_material(
        "speaker_cabinet",
        base_color=(0.052, 0.054, 0.060, 1.0),
        metallic=0.18,
        roughness=0.68,
    )
    mat_cone = get_or_create_material(
        "speaker_cone",
        base_color=(0.13, 0.135, 0.145, 1.0),
        metallic=0.14,
        roughness=0.50,
    )
    mat_lens = get_or_create_material(
        "light_lens",
        base_color=(0.88, 0.96, 1.0, 1.0),
        metallic=0.05,
        roughness=0.06,
        coat_weight=1.0,
        coat_roughness=0.03,
        emission_color=(0.76, 0.92, 1.0, 1.0),
        emission_strength=6.5,
    )
    mat_steel = get_or_create_material(
        "booth_dark_steel",
        base_color=(0.075, 0.082, 0.095, 1.0),
        metallic=0.84,
        roughness=0.34,
    )
    mat_cyan = get_or_create_material(
        "booth_neon_cyan",
        base_color=(0.14, 0.92, 1.0, 1.0),
        metallic=0.10,
        roughness=0.18,
        emission_color=(0.08, 0.88, 1.0, 1.0),
        emission_strength=4.5,
    )
    mats = [mat_truss, mat_cab, mat_cone, mat_lens, mat_steel, mat_cyan]
    bm = bmesh.new()

    # ------------------------------------------------------------------
    # 1. HEAVY STEEL OUTRIGGER BASEPLATE + TWIN FLOOR SUBWOOFERS (Z = 0.0..1.38m)
    # ------------------------------------------------------------------
    # Base structural steel ballast plate flush at Z = 0.0..0.055m (1.80m wide x 1.38m deep!)
    add_beveled_box(bm, (0.0, 0.04, 0.028), (1.80, 1.38, 0.056), bevel_w=0.010, mat_idx=4)
    # 4 corner steel outrigger stabilizer gussets
    for sx in (-0.82, 0.82):
        for sy in (-0.58, 0.64):
            add_beveled_box(bm, (sx, sy, 0.058), (0.14, 0.14, 0.028), bevel_w=0.006, mat_idx=0)

    # Twin Stacked Concert Dual-18" Floor Subwoofers (center between truss columns, Z = 0.056..1.36m)
    for si, sub_z in enumerate((0.38, 1.02)):
        add_beveled_box(bm, (0.0, -0.08, sub_z), (1.06, 0.84, 0.60), bevel_w=0.020, bevel_segs=1, mat_idx=1)
        # Recessed front acoustic baffle surround frame
        add_beveled_box(bm, (0.0, -0.505, sub_z + 0.275), (1.02, 0.04, 0.045), bevel_w=0.006, mat_idx=4)
        add_beveled_box(bm, (0.0, -0.505, sub_z - 0.275), (1.02, 0.04, 0.045), bevel_w=0.006, mat_idx=4)
        # Twin huge visible 18-inch woofer cones per subwoofer cabinet!
        for wx in (-0.26, 0.26):
            _add_speaker_driver(bm, (wx, -0.50, sub_z + 0.02), (0, -1, 0), outer_r=0.205, mat_cab=1, mat_cone=2, segs=12)
        # Perforated protective horizontal grille bars across subwoofer face
        for gz in (-0.16, 0.0, 0.16):
            add_beveled_box(bm, (0.0, -0.518, sub_z + gz), (0.96, 0.010, 0.012), bevel_w=0.0, mat_idx=4)
        # Bottom bass-reflex port slot & subtle cyan power LED badge
        add_beveled_box(bm, (0.0, -0.512, sub_z - 0.225), (0.84, 0.018, 0.042), bevel_w=0.004, mat_idx=4)
        add_beveled_box(bm, (0.44, -0.516, sub_z + 0.24), (0.048, 0.010, 0.012), bevel_w=0.0, mat_idx=5)

    # ------------------------------------------------------------------
    # 2. TWIN VERTICAL ALUMINUM BOX-TRUSS COLUMNS + OVERHEAD RIGGING HEADER
    # ------------------------------------------------------------------
    # Left & right vertical square box-truss towers at X = ±0.72m, Y = +0.26m, Z = 0.06..7.00m
    for sx in (-0.72, 0.72):
        add_beveled_box(bm, (sx, 0.26, 0.095), (0.38, 0.38, 0.080), bevel_w=0.008, mat_idx=4)
        _add_box_truss_segment(bm, (sx, 0.26, 0.13), (sx, 0.26, 6.76), width=0.28, chord_r=0.021, brace_r=0.010, bays=11, mat_truss=0)
        add_beveled_box(bm, (sx, 0.26, 3.45), (0.34, 0.34, 0.048), bevel_w=0.006, mat_idx=4)
        add_beveled_box(bm, (sx, 0.26, 6.92), (0.32, 0.32, 0.32), bevel_w=0.014, mat_idx=0)
        _add_box_truss_segment(bm, (sx, 0.10, 6.92), (sx, -0.64, 6.92), width=0.24, chord_r=0.018, brace_r=0.009, bays=2, mat_truss=0)
        add_cylinder_strut(bm, (sx, 0.16, 6.02), (sx, -0.52, 6.80), 0.018, 0.018, segs=6, mat_idx=0)

    # Overhead horizontal box-truss header spanning left-to-right at rear & front!
    _add_box_truss_segment(bm, (-0.56, 0.26, 6.92), (0.56, 0.26, 6.92), width=0.26, chord_r=0.019, brace_r=0.009, bays=3, mat_truss=0)
    _add_box_truss_segment(bm, (-0.72, -0.64, 6.92), (0.72, -0.64, 6.92), width=0.22, chord_r=0.018, brace_r=0.009, bays=4, mat_truss=0)
    for bz in (2.60, 4.92):
        add_cylinder_strut(bm, (-0.58, 0.26, bz), (0.58, 0.26, bz), 0.022, 0.022, segs=6, mat_idx=0)
        add_cylinder_strut(bm, (-0.58, 0.26, bz - 0.45), (0.58, 0.26, bz), 0.014, 0.014, segs=5, mat_idx=0)

    # ------------------------------------------------------------------
    # 3. RIGGED STACK OF 5 CURVED LINE-ARRAY PA CABINETS (Z = 3.25..5.95m)
    # ------------------------------------------------------------------
    add_beveled_box(bm, (0.0, -0.26, 6.14), (1.16, 0.72, 0.095), bevel_w=0.012, mat_idx=4)
    for sx in (-0.46, 0.46):
        add_cylinder_strut(bm, (sx, -0.56, 6.18), (sx, -0.56, 6.82), 0.015, 0.015, segs=5, mat_idx=0)
        add_cylinder_strut(bm, (sx,  0.04, 6.18), (sx,  0.14, 6.82), 0.015, 0.015, segs=5, mat_idx=0)

    cab_pitches_deg = [0.0, -4.5, -10.0, -16.5, -23.5]
    cur_y = -0.26
    cur_z = 5.86
    cab_h = 0.46
    for ci, p_deg in enumerate(cab_pitches_deg):
        p_rad = math.radians(p_deg)
        c_rot = (p_rad, 0.0, 0.0)
        rm = Euler(c_rot, "XYZ").to_matrix()
        fwd = rm @ Vector((0.0, -1.0, 0.0))
        up_v = rm @ Vector((0.0, 0.0, 1.0))
        center = Vector((0.0, cur_y, cur_z))

        add_beveled_box(bm, center, (1.14, 0.56, 0.41), bevel_w=0.018, bevel_segs=1, mat_idx=1, rot_euler=c_rot)
        for sx in (-0.575, 0.575):
            add_beveled_box(bm, center + Vector((sx, 0.0, 0.0)), (0.026, 0.48, 0.36), bevel_w=0.005, mat_idx=4, rot_euler=c_rot)
            add_cylinder_strut(
                bm,
                center + Vector((sx, -0.18, 0.16)),
                center + Vector((sx, -0.18, -0.24)),
                0.011, 0.011, segs=5, mat_idx=0,
            )

        for wx in (-0.34, 0.34):
            w_pos = center + fwd * 0.278 + Vector((wx, 0.0, 0.0))
            _add_speaker_driver(bm, w_pos, fwd, outer_r=0.148, mat_cab=1, mat_cone=2, segs=12)
        add_beveled_box(bm, center + fwd * 0.268, (0.20, 0.055, 0.32), bevel_w=0.006, mat_idx=4, rot_euler=c_rot)
        add_beveled_box(bm, center + fwd * 0.285, (0.07, 0.025, 0.28), bevel_w=0.0, mat_idx=2, rot_euler=c_rot)

        for gz in (-0.11, 0.0, 0.11):
            add_beveled_box(bm, center + fwd * 0.296 + up_v * gz, (1.06, 0.009, 0.012), bevel_w=0.0, mat_idx=4, rot_euler=c_rot)

        cur_z -= cab_h * math.cos(abs(p_rad))
        cur_y += cab_h * math.sin(abs(p_rad)) * 0.85

    # ------------------------------------------------------------------
    # 4. 3 GIMBALLED MOVING-HEAD STAGE BEAM SPOTLIGHTS (Top Z = 7.50m!)
    # ------------------------------------------------------------------
    _add_moving_head_spotlight(bm, (-0.58, -0.64, 7.028), pitch_deg=-24.0, yaw_deg= 14.0, mat_steel=4, mat_truss=0, mat_lens=3)
    _add_moving_head_spotlight(bm, ( 0.00, -0.64, 7.028), pitch_deg=-18.0, yaw_deg=  0.0, mat_steel=4, mat_truss=0, mat_lens=3)
    _add_moving_head_spotlight(bm, ( 0.58, -0.64, 7.028), pitch_deg=-24.0, yaw_deg=-14.0, mat_steel=4, mat_truss=0, mat_lens=3)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=40.0)
    obj = create_mesh_object("KronosTrussSpeakerTower", bm, mats)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# SHARED CLASSICAL GRECO-ROMAN MATERIALS & COLUMN HELPERS
# ==============================================================================
def _create_classical_materials():
    mat_marble = get_or_create_material(
        "marble_travertine",
        base_color=(0.82, 0.78, 0.71, 1.0),
        metallic=0.0,
        roughness=0.52,
        specular=0.45,
        coat_weight=0.12,
        coat_roughness=0.36,
    )
    mat_moss = get_or_create_material(
        "marble_moss",
        base_color=(0.13, 0.19, 0.095, 1.0),
        metallic=0.0,
        roughness=0.94,
        specular=0.12,
    )
    mat_bronze = get_or_create_material(
        "bronze_inlay",
        base_color=(0.64, 0.48, 0.24, 1.0),
        metallic=0.90,
        roughness=0.30,
        coat_weight=0.20,
        coat_roughness=0.22,
    )
    return [mat_marble, mat_moss, mat_bronze]


def _add_organic_moss_tuft(bm, center, rx, ry, rz, rot_z=0.0, mat_moss=1, seed=0):
    """Sculpt a soft organic low-profile creeping lichen/moss cushion hugging stone crevices."""
    uv_layer = bm.loops.layers.uv.verify()
    segs = 10
    rings_n = 4
    m = Matrix.Translation(Vector(center)) @ Euler((0, 0, rot_z), "XYZ").to_matrix().to_4x4()
    grid = []
    for ri in range(rings_n):
        u = ri / (rings_n - 1)  # 0 at skirt rim -> 1 near peak
        r_sc = math.cos(u * math.pi * 0.48)
        z_h = math.sin(u * math.pi * 0.5) * rz
        ring = []
        for si in range(segs):
            a = 2.0 * math.pi * si / segs
            wob = 1.0 + 0.22 * math.sin(a * 3.0 + seed) + 0.14 * math.cos(a * 5.0 - seed * 1.7)
            px = rx * r_sc * wob * math.cos(a)
            py = ry * r_sc * wob * math.sin(a)
            pz = z_h * (0.85 + 0.15 * math.sin(a * 4.0 + seed))
            ring.append(bm.verts.new(m @ Vector((px, py, pz))))
        grid.append(ring)
    c_top = bm.verts.new(m @ Vector((0, 0, rz * 1.02)))
    for ri in range(rings_n - 1):
        for si in range(segs):
            sj = (si + 1) % segs
            f = bm.faces.new((grid[ri][si], grid[ri][sj], grid[ri + 1][sj], grid[ri + 1][si]))
            f.material_index = mat_moss
            f.smooth = True
            for l in f.loops:
                l[uv_layer].uv = (si / segs, ri / rings_n)
    for si in range(segs):
        sj = (si + 1) % segs
        f = bm.faces.new((grid[-1][si], grid[-1][sj], c_top))
        f.material_index = mat_moss
        f.smooth = True
        for l in f.loops:
            l[uv_layer].uv = (0.5, 0.9)


def _add_attic_column_base(bm, mat_marble=0, mat_moss=1, mat_bronze=2):
    """Authentic Greco-Roman square chamfered plinth + Attic torus-scotia-torus base (Z = 0.0..0.54m)."""
    # Square stepped chamfered plinth resting FLUSH at Z = 0.0..0.18m
    add_beveled_box(bm, (0.0, 0.0, 0.090), (1.12, 1.12, 0.180), bevel_w=0.016, bevel_segs=2, mat_idx=mat_marble)
    add_beveled_box(bm, (0.0, 0.0, 0.185), (1.06, 1.06, 0.022), bevel_w=0.006, mat_idx=mat_marble)

    # Lathe-turned Attic Base profile: Lower Torus -> Fillet -> Concave Scotia -> Fillet -> Upper Torus -> Apophyge!
    attic_prof = [
        (0.515, 0.190),
        (0.528, 0.215),  # Lower Torus bulge
        (0.518, 0.245),
        (0.478, 0.272),
        (0.470, 0.284),  # Lower Scotia fillet
        (0.422, 0.320),  # Deep concave Scotia channel
        (0.418, 0.348),
        (0.456, 0.376),  # Upper Scotia fillet
        (0.478, 0.402),  # Upper Torus bulge
        (0.472, 0.432),
        (0.432, 0.460),
        (0.405, 0.478),  # Apophyge collar flare into shaft
        (0.372, 0.512),
        (0.362, 0.542),
    ]
    add_lathe(bm, attic_prof, segs=32, center=(0.0, 0.0, 0.0), mat_idx=mat_marble, cap_bottom=True, cap_top=False)

    # Delicate recessed bronze trim ring tucked along upper torus fillet!
    add_lathe(
        bm, [(0.456, 0.370), (0.466, 0.378), (0.456, 0.386)],
        segs=28, center=(0.0, 0.0, 0.0), mat_idx=mat_bronze, cap_bottom=False, cap_top=False,
    )

    # Organic ancient moss cushions nestled along plinth corner crevices (above Z = 0.0!)
    for idx, (mx, my, mz, rx, ry, rz, mrot) in enumerate([
        (-0.44, -0.44, 0.185, 0.13, 0.11, 0.024,  0.4),
        ( 0.43, -0.45, 0.185, 0.11, 0.10, 0.020, -0.5),
        (-0.45,  0.41, 0.185, 0.14, 0.12, 0.026,  1.0),
    ]):
        _add_organic_moss_tuft(bm, (mx, my, mz), rx, ry, rz, rot_z=mrot, mat_moss=mat_moss, seed=idx * 7 + 3)


def _add_acanthus_leaf(bm, base_z, height, base_r, angle_rad, curl_out=0.14, width=0.17, mat_idx=0):
    """Sculpt an organic ribbed, outward-curling classical Corinthian acanthus leaf."""
    uv_layer = bm.loops.layers.uv.verify()
    n_u = 7   # vertical stations along leaf spine
    n_v = 5   # transverse stations across leaf width (left edge -> mid-lobe -> center rib -> mid-lobe -> right edge)
    dx, dy = math.cos(angle_rad), math.sin(angle_rad)
    tx, ty = -dy, dx  # tangent perpendicular to radial direction

    grid = []
    for ui in range(n_u):
        u = ui / (n_u - 1)
        # Leaf rises steeply from kalathos bell, flares smoothly outward, and curls gracefully down at tip!
        z_local = height * (u - 0.14 * max(0.0, u - 0.72) ** 1.5 * 5.0)
        r_spine = base_r + 0.06 * (u ** 1.2) + curl_out * (u ** 2.6)
        # Classic lobed acanthus silhouette width tapering gently to serrated curling tip
        w_env = width * math.sin(max(0.08, u) * math.pi * 0.88) * (1.0 + 0.16 * math.sin(u * math.pi * 5.0))
        if ui == 0:
            w_env = width * 0.56
        elif ui == n_u - 1:
            w_env = width * 0.18

        row = []
        for vi in range(n_v):
            v = (vi / (n_v - 1)) * 2.0 - 1.0  # -1..+1
            # Cupped concave lobe channels + pronounced central rib ridge!
            rib_bump = 0.022 * (1.0 - abs(v)) - 0.016 * (v ** 2) * (0.4 + 0.6 * u)
            r_pt = r_spine + rib_bump * (1.0 - 0.35 * u)
            t_off = v * w_env * 0.5
            co = Vector((
                dx * r_pt + tx * t_off,
                dy * r_pt + ty * t_off,
                base_z + z_local - 0.012 * (v ** 2) * u,
            ))
            row.append(bm.verts.new(co))
        grid.append(row)

    # Front sculpted face + slight sculptural thickness back-shell so leaf never looks paper-thin!
    back_grid = []
    for ui in range(n_u):
        u = ui / (n_u - 1)
        thick = 0.026 * (1.0 - 0.55 * u)
        brow = []
        for vi in range(n_v):
            p = grid[ui][vi].co
            brow.append(bm.verts.new(p - Vector((dx * thick, dy * thick, 0.0))))
        back_grid.append(brow)

    for ui in range(n_u - 1):
        for vi in range(n_v - 1):
            # Front surface
            f = bm.faces.new((grid[ui][vi], grid[ui][vi + 1], grid[ui + 1][vi + 1], grid[ui + 1][vi]))
            f.material_index = mat_idx
            f.smooth = True
            for l, uv in zip(f.loops, ((vi / (n_v - 1), ui / (n_u - 1)), ((vi + 1) / (n_v - 1), ui / (n_u - 1)),
                                       ((vi + 1) / (n_v - 1), (ui + 1) / (n_u - 1)), (vi / (n_v - 1), (ui + 1) / (n_u - 1)))):
                l[uv_layer].uv = uv
            # Back surface
            fb = bm.faces.new((back_grid[ui][vi + 1], back_grid[ui][vi], back_grid[ui + 1][vi], back_grid[ui + 1][vi + 1]))
            fb.material_index = mat_idx
            fb.smooth = True
            for l in fb.loops:
                l[uv_layer].uv = (0.5, 0.5)

    # Stitch left/right serrated edges & curling tip cap cleanly
    for ui in range(n_u - 1):
        for edge_vi, flip in ((0, True), (n_v - 1, False)):
            verts_e = (
                (back_grid[ui][edge_vi], grid[ui][edge_vi], grid[ui + 1][edge_vi], back_grid[ui + 1][edge_vi])
                if flip else
                (grid[ui][edge_vi], back_grid[ui][edge_vi], back_grid[ui + 1][edge_vi], grid[ui + 1][edge_vi])
            )
            fe = bm.faces.new(verts_e)
            fe.material_index = mat_idx
            fe.smooth = True
            for l in fe.loops:
                l[uv_layer].uv = (0.5, 0.5)
    for vi in range(n_v - 1):
        ft = bm.faces.new((grid[-1][vi], grid[-1][vi + 1], back_grid[-1][vi + 1], back_grid[-1][vi]))
        ft.material_index = mat_idx
        ft.smooth = True
        for l in ft.loops:
            l[uv_layer].uv = (0.5, 0.95)


# ==============================================================================
# ASSET 6: CORINTHIAN COLUMN RUIN (6.8m TALL) - corinthian_column_ruin.glb
# ==============================================================================
def build_corinthian_column_ruin():
    """
    Authentic ancient 24-fluted Greco-Roman Corinthian marble column (~7K-10K tris):
      - Height: 6.80m, base plinth 1.12m x 1.12m flush at Z = 0.0
      - Molded Attic torus-scotia base plinth + bronze accent ring
      - 24 concave vertical flutes w/ classical entasis taper & drum joint lines
      - Double-tier sculpted acanthus-leaf Corinthian capital, 4 diagonal corner spiral volutes,
        bronze abacus fleurons & concave-sided chamfered Corinthian abacus
      - Materials: marble_travertine, marble_moss, bronze_inlay
    """
    mats = _create_classical_materials()
    bm = bmesh.new()

    # 1. Attic Base & Plinth (Z = 0.0..0.54m)
    _add_attic_column_base(bm, mat_marble=0, mat_moss=1, mat_bronze=2)

    # 2. 24-Fluted Marble Column Shaft with Classical Entasis (Z = 0.54..5.78m)
    shaft_z0, shaft_z1 = 0.54, 5.78
    z_samples = [
        shaft_z0, shaft_z0 + 0.05, shaft_z0 + 0.11,
        1.25, 2.00, 2.75, 3.50, 4.25, 5.00,
        shaft_z1 - 0.11, shaft_z1 - 0.05, shaft_z1,
    ]

    shaft_prof = []
    for z in z_samples:
        u = (z - shaft_z0) / (shaft_z1 - shaft_z0)
        # Authentic classical entasis: bottom R=0.362m -> gentle convex swell -> top necking R=0.312m
        r = 0.362 * (1.0 - 0.138 * (u ** 1.15)) + 0.010 * math.sin(u * math.pi)
        shaft_prof.append((r, z))

    add_lathe(
        bm,
        shaft_prof,
        segs=72,
        center=(0.0, 0.0, 0.0),
        mat_idx=0,
        cap_bottom=False,
        cap_top=True,
        flutes=24,
        flute_depth=0.0175,
        flute_z_range=(shaft_z0 + 0.04, shaft_z1 - 0.05),
        v_scale=4.0,
    )

    # Classical Necking Astragal Molding + Inlaid Bronze Collar Ring (Z = 5.76..5.88m)
    astragal_prof = [
        (0.312, 5.755),
        (0.336, 5.775),
        (0.344, 5.795),
        (0.336, 5.815),
        (0.318, 5.830),
        (0.326, 5.855),
    ]
    add_lathe(bm, astragal_prof, segs=24, center=(0.0, 0.0, 0.0), mat_idx=0, cap_bottom=False, cap_top=False)
    add_lathe(
        bm, [(0.342, 5.786), (0.350, 5.795), (0.342, 5.804)],
        segs=24, center=(0.0, 0.0, 0.0), mat_idx=2, cap_bottom=False, cap_top=False,
    )

    # ------------------------------------------------------------------
    # 3. DOUBLE-TIER ACANTHUS-LEAF & CORNER-VOLUTE CORINTHIAN CAPITAL (Z = 5.84..6.80m)
    # ------------------------------------------------------------------
    kalathos_prof = [
        (0.316, 5.840),
        (0.322, 6.020),
        (0.344, 6.240),
        (0.382, 6.460),
        (0.432, 6.600),
        (0.456, 6.645),
        (0.425, 6.660),
    ]
    add_lathe(bm, kalathos_prof, segs=24, center=(0.0, 0.0, 0.0), mat_idx=0, cap_bottom=False, cap_top=True)

    # Lower Tier: 8 Sculpted Curving Acanthus Leaves around the lower kalathos (Z = 5.84..6.26m)
    for k in range(8):
        ang = k * (2.0 * math.pi / 8.0)
        _add_acanthus_leaf(bm, base_z=5.84, height=0.42, base_r=0.318, angle_rad=ang, curl_out=0.145, width=0.22, mat_idx=0)

    # Upper Tier: 8 Taller Staggered Acanthus Leaves rising behind gaps (Z = 6.04..6.56m)
    for k in range(8):
        ang = (k + 0.5) * (2.0 * math.pi / 8.0)
        _add_acanthus_leaf(bm, base_z=6.04, height=0.52, base_r=0.338, angle_rad=ang, curl_out=0.175, width=0.23, mat_idx=0)

    # 4 Diagonal Corner Volute Helices (Sweeping paired spiral scrolls under the 4 flared abacus corners!)
    for k in range(4):
        c_ang = math.pi * 0.25 + k * (math.pi * 0.5)
        for side in (-1.0, 1.0):
            v_pts = []
            for vi in range(11):
                u = vi / 10.0
                if u < 0.55:
                    t = u / 0.55
                    r_p = 0.36 + 0.32 * t
                    z_p = 6.32 + 0.30 * (t ** 0.85)
                    lat = side * (0.09 * (1.0 - 0.55 * t))
                else:
                    t = (u - 0.55) / 0.45
                    sp_a = t * math.pi * 2.0
                    sp_r = 0.072 * (1.0 - 0.62 * t)
                    r_p = 0.64 + sp_r * math.cos(sp_a)
                    z_p = 6.56 + sp_r * math.sin(sp_a)
                    lat = side * 0.036
                dx, dy = math.cos(c_ang), math.sin(c_ang)
                tx, ty = -dy, dx
                v_pts.append(Vector((dx * r_p + tx * lat, dy * r_p + ty * lat, z_p)))
            v_fr = compute_parallel_transport_frames(v_pts, initial_up=Vector((0, 0, 1)))
            add_loft_tube(
                bm, v_fr,
                lambda t: [(0.024 * (1 - 0.45 * t) * math.cos(2 * math.pi * j / 5),
                            0.024 * (1 - 0.45 * t) * math.sin(2 * math.pi * j / 5)) for j in range(5)],
                mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True,
            )

    # 4 Carved Abacus Fleuron Medallions centered on each capital face (bronze_inlay accent!)
    for k in range(4):
        fa = k * (math.pi * 0.5)
        fx, fy = math.cos(fa) * 0.465, math.sin(fa) * 0.465
        add_lathe(
            bm, [(0.056, 0.0), (0.062, 0.018), (0.042, 0.034), (0.016, 0.042)],
            segs=10, center=(fx, fy, 6.69), mat_idx=2,
            rot_euler=(math.pi * 0.5, 0.0, fa - math.pi * 0.5),
        )

    # Concave-Sided Molded & Chamfered Classical Corinthian Abacus Slab (Z = 6.64..6.80m!)
    abacus_pts = []
    corners_ab = [(0.58, -0.58), (0.58, 0.58), (-0.58, 0.58), (-0.58, -0.58)]
    for ci in range(4):
        p0 = Vector(corners_ab[ci])
        p1 = Vector(corners_ab[(ci + 1) % 4])
        mid = (p0 + p1) * 0.5
        inward = -mid.normalized() * 0.125
        ctrl = mid + inward
        for s in range(5):
            t = s / 5.0
            mt = 1.0 - t
            pt = p0 * (mt * mt) + ctrl * (2 * mt * t) + p1 * (t * t)
            abacus_pts.append((pt.x, pt.y))
    add_extruded_polygon(bm, abacus_pts, 6.645, 6.720, mat_idx=0, bevel_w=0.010, uv_scale=0.6)
    abacus_top_pts = [(x * 1.045, y * 1.045) for x, y in abacus_pts]
    add_extruded_polygon(bm, abacus_top_pts, 6.720, 6.800, mat_idx=0, bevel_w=0.014, uv_scale=0.6)

    # Subtle organic creeping moss tuft perched on weathered capital ledge
    _add_organic_moss_tuft(bm, (0.30, -0.24, 6.61), 0.11, 0.09, 0.025, rot_z=0.5, mat_moss=1, seed=21)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=42.0)
    obj = create_mesh_object("CorinthianColumnRuin", bm, mats)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 7: CORINTHIAN COLUMN BROKEN RUIN (3.6m TALL) - corinthian_column_broken.glb
# ==============================================================================
def build_corinthian_column_broken():
    """
    Jagged fractured broken Corinthian marble column ruin (~5K-7K tris):
      - Height: 3.60m, Attic base flush at Z = 0.0
      - Authentic 24-fluted entasis column shaft snapping diagonally across Z = 2.72..3.60m
      - Sculpted multi-ring stepped jagged crystalline travertine cleavage crown (zero flat cut!)
      - Exposed ancient Greek bronze empolion dowel pin & collar emerging from broken drum core
      - Creeping moss cushions & tumbled fallen stone spall chunks resting flush at Z = 0.0
      - Materials: marble_travertine, marble_moss, bronze_inlay
    """
    mats = _create_classical_materials()
    bm = bmesh.new()

    # 1. Identical Classical Square Plinth & Attic Torus-Scotia Base (Z = 0.0..0.54m)
    _add_attic_column_base(bm, mat_marble=0, mat_moss=1, mat_bronze=2)

    # 2. 24-Fluted Shaft rising to an Asymmetric Jagged Cleavage Crown (Z = 0.54..3.60m)
    def break_height_fn(ang):
        # Diagonal main fracture plane + sharp stepped travertine cleavage teeth!
        base_h = 3.16 + 0.34 * math.cos(ang - 0.55)
        steps = (
            0.095 * math.sin(ang * 3.0 + 0.4)
            + 0.055 * math.cos(ang * 5.0 - 1.1)
            + 0.032 * math.sin(ang * 9.0 + 2.2)
        )
        return min(3.60, max(2.68, base_h + steps))

    uv_layer = bm.loops.layers.uv.verify()
    segs = 72
    n_rings = 22
    shaft_z0 = 0.54
    flutes = 24
    flute_depth = 0.0175

    rings = []
    for ri in range(n_rings):
        v_frac = ri / (n_rings - 1)
        ring = []
        for si in range(segs):
            ang = 2.0 * math.pi * si / segs
            z_top = break_height_fn(ang)
            z = shaft_z0 + (z_top - shaft_z0) * v_frac
            # Classical entasis radius matching intact 6.8m column!
            u_full = (z - shaft_z0) / (5.78 - shaft_z0)
            r_base = 0.362 * (1.0 - 0.138 * (u_full ** 1.15)) + 0.010 * math.sin(u_full * math.pi)
            # Subtle horizontal drum joint seam at Z ~ 1.65m
            if abs(z - 1.65) < 0.035:
                r_base -= 0.004 * (1.0 - abs(z - 1.65) / 0.035)
            # 24 concave vertical flutes separated by crisp fillets
            fade = min(1.0, max(0.0, (z - shaft_z0 - 0.02) / 0.05))
            phase = (ang * flutes / (2.0 * math.pi)) % 1.0
            r = r_base
            if 0.12 < phase < 0.88:
                u_fl = (phase - 0.12) / 0.76
                r -= flute_depth * fade * math.sin(u_fl * math.pi)
            # Slight rough chipped recession on the very top fractured edge!
            if ri == n_rings - 1:
                r -= 0.012 * (0.5 + 0.5 * math.sin(ang * 7.0 + 1.3))
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)

    # Shaft faces
    for ri in range(n_rings - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for si in range(segs):
            sj = (si + 1) % segs
            f = bm.faces.new((r0[si], r0[sj], r1[sj], r1[si]))
            f.material_index = 0
            f.smooth = True
            f.loops[0][uv_layer].uv = (si / segs, ri / (n_rings - 1) * 2.5)
            f.loops[1][uv_layer].uv = ((si + 1) / segs, ri / (n_rings - 1) * 2.5)
            f.loops[2][uv_layer].uv = ((si + 1) / segs, (ri + 1) / (n_rings - 1) * 2.5)
            f.loops[3][uv_layer].uv = (si / segs, (ri + 1) / (n_rings - 1) * 2.5)

    # 3. Sculpted Multi-Ring Jagged Cleaved Stone Fracture Cap (4 concentric organic fractured rings!)
    cap_rings = [rings[-1]]
    for ci, (rad_scale, z_lift, noise_amp) in enumerate([
        (0.74, -0.04, 0.055),
        (0.46,  0.02, 0.048),
        (0.20, -0.02, 0.032),
    ]):
        cring = []
        for si in range(segs):
            ang = 2.0 * math.pi * si / segs
            outer_co = rings[-1][si].co
            n_val = noise.noise(Vector((outer_co.x * 4.2 + ci, outer_co.y * 4.2, 1.7)))
            z_c = 3.10 + (outer_co.z - 3.10) * (rad_scale ** 0.85) + z_lift + noise_amp * n_val
            z_c = min(3.59, z_c)
            cring.append(bm.verts.new((outer_co.x * rad_scale, outer_co.y * rad_scale, z_c)))
        cap_rings.append(cring)

    c_center = bm.verts.new((0.0, 0.0, 3.08))
    for ci in range(len(cap_rings) - 1):
        r0, r1 = cap_rings[ci], cap_rings[ci + 1]
        for si in range(segs):
            sj = (si + 1) % segs
            f = bm.faces.new((r0[si], r0[sj], r1[sj], r1[si]))
            f.material_index = 0
            f.smooth = False  # Crisp faceted crystalline marble fracture planes!
            for l in f.loops:
                l[uv_layer].uv = (0.5 + l.vert.co.x, 0.5 + l.vert.co.y)
    for si in range(segs):
        sj = (si + 1) % segs
        f = bm.faces.new((cap_rings[-1][si], cap_rings[-1][sj], c_center))
        f.material_index = 0
        f.smooth = False
        for l in f.loops:
            l[uv_layer].uv = (0.5 + l.vert.co.x, 0.5 + l.vert.co.y)

    # 4. Exposed Ancient Bronze Empolion Drum Alignment Dowel & Square Bronze Collar (bronze_inlay)
    add_beveled_box(bm, (0.0, 0.0, 3.09), (0.105, 0.105, 0.050), bevel_w=0.008, mat_idx=2)
    add_cylinder_strut(bm, (0.0, 0.0, 3.09), (0.025, -0.018, 3.32), 0.026, 0.020, segs=10, mat_idx=2)

    # 5. Soft Organic Creeping Moss Cushions atop the broken stone cleavage shelf!
    for idx, (mx, my, mz, rx, ry, rz, mrot) in enumerate([
        (-0.14, -0.14, 2.91, 0.15, 0.12, 0.036,  0.6),
        ( 0.10,  0.10, 3.24, 0.12, 0.10, 0.032, -0.4),
        (-0.20,  0.11, 3.02, 0.11, 0.12, 0.030,  1.2),
    ]):
        _add_organic_moss_tuft(bm, (mx, my, mz), rx, ry, rz, rot_z=mrot, mat_moss=1, seed=idx * 13 + 5)

    # 6. Fallen Weathered Marble Spall Fragments resting FLUSH at Z = 0.0 beside the plinth!
    for fx, fy, fsz, frot in [
        ( 0.66, -0.36, (0.26, 0.20, 0.13), (0.0, 0.0,  0.42)),
        (-0.64, -0.44, (0.22, 0.16, 0.10), (0.0, 0.0, -0.75)),
        ( 0.54,  0.56, (0.18, 0.24, 0.09), (0.0, 0.0,  1.15)),
    ]:
        # Bottom Z flush at Z = 0.0 -> center Z = fsz[2] * 0.5
        add_beveled_box(bm, (fx, fy, fsz[2] * 0.5), fsz, bevel_w=0.024, bevel_segs=2, mat_idx=0, rot_euler=frot)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=44.0)
    obj = create_mesh_object("CorinthianColumnBroken", bm, mats)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 8: CLASSICAL MARBLE ORACLE STATUE (2.2m TALL) - classical_bust_statue.glb
# ==============================================================================
def build_classical_bust_statue():
    """
    Sculpted draped classical Greco-Roman marble oracle statue on a beveled plinth (~8K-12K tris):
      - Height: 2.20m, pedestal base 0.78m x 0.78m flush at Z = 0.0
      - Molded classical stepped plinth w/ recessed dado panels & inlaid bronze trim/laurel
      - Graceful contrapposto draped chiton & sweeping diagonal himation folds
      - Sculpted shoulders, bent arms cradling a bronze celestial astrolabe orb
      - Anatomically sculpted classical Greco-Roman head (brow, Grecian nose, lips, cheekbones,
        parted wavy hair + nape chignon bun) crowned with a bronze laurel wreath diadem!
      - Materials: marble_travertine, marble_moss, bronze_inlay
    """
    mats = _create_classical_materials()
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # ------------------------------------------------------------------
    # 1. MOLDED CLASSICAL BEVELED PEDESTAL PLINTH (Z = 0.0..0.68m)
    # ------------------------------------------------------------------
    # Lower stepped plinth resting FLUSH at Z = 0.0
    add_beveled_box(bm, (0.0, 0.0, 0.045), (0.78, 0.78, 0.090), bevel_w=0.014, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0.0, 0.0, 0.118), (0.71, 0.71, 0.062), bevel_w=0.018, bevel_segs=2, mat_idx=0)
    # Main pedestal dado shaft (Z = 0.145..0.555m)
    add_beveled_box(bm, (0.0, 0.0, 0.350), (0.58, 0.58, 0.410), bevel_w=0.014, mat_idx=0)
    # Framed recessed architectural dado moldings + inlaid bronze border fillets on all 4 faces!
    for fa in range(4):
        ang = fa * math.pi * 0.5
        dx, dy = math.sin(ang), -math.cos(ang)
        rot_z = (0.0, 0.0, ang)
        add_beveled_box(bm, (dx * 0.292, dy * 0.292, 0.350), (0.42, 0.024, 0.28), bevel_w=0.008, mat_idx=0, rot_euler=rot_z)
        # Bronze recessed inlay frame bar top & bottom
        add_beveled_box(bm, (dx * 0.298, dy * 0.298, 0.485), (0.44, 0.012, 0.016), bevel_w=0.003, mat_idx=2, rot_euler=rot_z)
        add_beveled_box(bm, (dx * 0.298, dy * 0.298, 0.215), (0.44, 0.012, 0.016), bevel_w=0.003, mat_idx=2, rot_euler=rot_z)
    # Front bronze laurel-ring oracle emblem on pedestal front (-Y)
    add_lathe(
        bm, [(0.088, 0.0), (0.094, 0.012), (0.072, 0.016), (0.068, 0.004)],
        segs=20, center=(0.0, -0.304, 0.350), mat_idx=2, rot_euler=(math.pi * 0.5, 0.0, 0.0),
    )
    # Upper molded cornice cap & circular statue socle base (Z = 0.555..0.695m)
    add_beveled_box(bm, (0.0, 0.0, 0.585), (0.68, 0.68, 0.064), bevel_w=0.016, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0.0, 0.0, 0.642), (0.74, 0.74, 0.056), bevel_w=0.014, bevel_segs=2, mat_idx=0)
    add_lathe(bm, [(0.265, 0.665), (0.270, 0.688), (0.252, 0.705)], segs=28, center=(0.0, 0.0, 0.0), mat_idx=0)

    # Subtle organic creeping ancient moss along lower plinth base crevices
    for idx, (mx, my, mz, rx, ry, rz, mrot) in enumerate([
        (-0.31, -0.30, 0.090, 0.11, 0.09, 0.020,  0.4),
        ( 0.30,  0.29, 0.090, 0.12, 0.09, 0.018, -0.5),
        (-0.27,  0.25, 0.668, 0.09, 0.08, 0.016,  0.7),
    ]):
        _add_organic_moss_tuft(bm, (mx, my, mz), rx, ry, rz, rot_z=mrot, mat_moss=1, seed=idx * 11 + 2)

    # ------------------------------------------------------------------
    # 2. SCULPTED CONTRAPPOSTO DRAPED CHITON, TORSO, TRAPEZIUS & CONTINUOUS NECK
    #    (Seamless continuous anatomy from Z = 0.695m up to Z = 1.985m inside skull base!)
    # ------------------------------------------------------------------
    n_z = 40
    segs = 40
    body_rings = []
    for zi in range(n_z):
        t = zi / (n_z - 1)  # 0 at plinth hem (0.695), 1 deep inside skull base (1.985)
        z = 0.695 + t * 1.290

        # Classical contrapposto S-curve centerline (weight on right +X leg, left -X knee softly forward!)
        cx = 0.026 * math.sin(min(1.0, t / 0.88) * math.pi * 1.25) * (1.0 - max(0.0, (t - 0.78) / 0.22))
        cy = -0.016 * math.sin(min(1.0, t / 0.90) * math.pi) - 0.012 * max(0.0, (t - 0.82) / 0.18)

        # Smooth, museum-accurate classical Greco-Roman silhouette curves (zero abrupt shoulder shelf!)
        if t < 0.12:  # Flowing pleated chiton hem pooling gracefully onto circular socle
            u = t / 0.12
            rx = 0.242 * (1.0 - 0.22 * u)
            ry = 0.212 * (1.0 - 0.22 * u)
        elif t < 0.46:  # Lower draped legs & subtle forward contrapposto knee -> hips
            u = (t - 0.12) / 0.34
            rx = 0.188 + 0.018 * math.sin(u * math.pi * 0.85)
            ry = 0.165 - 0.014 * u + 0.024 * math.exp(-((t - 0.29) / 0.09) ** 2)
        elif t < 0.64:  # Graceful belted empire waist
            u = (t - 0.46) / 0.18
            rx = 0.198 - 0.048 * math.sin(u * math.pi * 0.88)
            ry = 0.148 - 0.024 * math.sin(u * math.pi * 0.88)
        elif t < 0.80:  # Ribcage -> sculpted bust -> graceful rounded shoulders (peak at t = 0.79)
            u = (t - 0.64) / 0.16
            s = u * u * (3.0 - 2.0 * u)
            rx = 0.152 + 0.068 * s
            ry = 0.124 + 0.020 * math.sin(u * math.pi * 0.85)
        elif t < 0.895:  # Smooth anatomical sloping trapezius & clavicle transition into neck base!
            u = (t - 0.80) / 0.095
            # Smoothstep cosine taper: wide rounded shoulders smoothly sloping up into full neck!
            s = 0.5 - 0.5 * math.cos(u * math.pi)
            rx = 0.220 * (1.0 - s) + 0.058 * s
            ry = 0.132 * (1.0 - s) + 0.062 * s
        else:  # Graceful full classical marble neck rising solidly into skull/jaw base (Z = 1.85..1.985m!)
            u = (t - 0.895) / 0.105
            rx = 0.058 - 0.005 * math.sin(u * math.pi * 0.8)
            ry = 0.062 - 0.005 * math.sin(u * math.pi * 0.8)

        ring = []
        for si in range(segs):
            ang = 2.0 * math.pi * si / segs  # -pi/2 is front (-Y)!
            ca, sa = math.cos(ang), math.sin(ang)

            # Deep flowing vertical Greek chiton drapery pleats fading cleanly below the classical V-neckline!
            # Front neckline dips slightly in a graceful classical V (sa < 0)
            neck_cut = 0.805 - 0.045 * max(0.0, -sa) ** 1.5
            drapery_env = max(0.0, min(1.0, (neck_cut - t) / 0.06))
            fold_phase = ang + 0.24 * math.sin(t * math.pi * 1.4)
            pleats = (
                0.015 * math.sin(fold_phase * 11.0 + t * 1.3)
                + 0.009 * math.cos(fold_phase * 7.0 - t * 2.0)
                + 0.005 * math.sin(fold_phase * 17.0 + t * 0.7)
            ) * drapery_env * (1.22 - 0.42 * t)

            # Subtle contrapposto bent left knee pushing smoothly through the marble chiton (t ~ 0.29)
            knee_bump = (
                0.042
                * math.exp(-((t - 0.29) / 0.105) ** 2)
                * max(0.0, math.cos(ang + math.pi * 0.62)) ** 2.4
            )
            pleats *= (1.0 - 0.72 * min(1.0, knee_bump / 0.036))

            # Classical feminine bust fullness sculpted softly beneath chiton drapery (t ~ 0.72)
            bust_bump = (
                0.034
                * math.exp(-((t - 0.725) / 0.068) ** 2)
                * max(0.0, -sa) ** 1.8
                * (0.62 + 0.38 * math.cos(ca * math.pi * 2.2))
            )

            # Subtle classical clavicle ridge & suprasternal hollow near shoulder-neck base (t ~ 0.83)
            clavicle = (
                0.008
                * math.exp(-((t - 0.825) / 0.024) ** 2)
                * max(0.0, -sa) ** 1.4
                * (abs(ca) ** 0.7)
            )

            # Sculpted waist belt cinch indent at t ~ 0.61
            belt_indent = -0.011 * math.exp(-((t - 0.61) / 0.024) ** 2)

            px = cx + (rx + pleats + belt_indent) * ca
            py = cy + (ry + pleats + belt_indent + knee_bump + bust_bump + clavicle) * sa
            ring.append(bm.verts.new((px, py, z)))
        body_rings.append(ring)

    for zi in range(n_z - 1):
        r0, r1 = body_rings[zi], body_rings[zi + 1]
        for si in range(segs):
            sj = (si + 1) % segs
            f = bm.faces.new((r0[si], r0[sj], r1[sj], r1[si]))
            f.material_index = 0
            f.smooth = True
            f.loops[0][uv_layer].uv = (si / segs, zi / (n_z - 1) * 2.0)
            f.loops[1][uv_layer].uv = ((si + 1) / segs, zi / (n_z - 1) * 2.0)
            f.loops[2][uv_layer].uv = ((si + 1) / segs, (zi + 1) / (n_z - 1) * 2.0)
            f.loops[3][uv_layer].uv = (si / segs, (zi + 1) / (n_z - 1) * 2.0)

    # Bronze Classical Girdle Sash Belt wrapping the high empire waist (Z ~ 1.48m) + Twin Shoulder Fibula Clasps!
    belt_pts = []
    for si in range(28):
        ang = 2.0 * math.pi * si / 28
        bx = 0.014 + 0.155 * math.cos(ang)
        by = -0.014 + 0.132 * math.sin(ang)
        bz = 1.482 - 0.015 * math.sin(ang)
        belt_pts.append(Vector((bx, by, bz)))
    b_fr = compute_parallel_transport_frames(belt_pts + [belt_pts[0]], initial_up=Vector((0, 0, 1)))[:-1]
    add_loft_tube(
        bm, b_fr,
        lambda t: [(-0.009, -0.014), (0.011, -0.014), (0.011, 0.014), (-0.009, 0.014)],
        mat_idx=2, closed_loop=True, smooth_ring=True,
    )
    # Twin sculpted bronze chiton shoulder brooches (fibulae) framing the V-neckline
    for sx in (-0.155, 0.155):
        add_lathe(
            bm, [(0.018, 0.0), (0.020, 0.007), (0.012, 0.012)],
            segs=12, center=(sx, -0.032, 1.772), mat_idx=2, rot_euler=(math.radians(-22), sx * 1.4, 0),
        )

    # ------------------------------------------------------------------
    # 3. FLUID SWEEPING HIMATION DRAPERY SHAWL & GRACEFUL SCULPTED ARMS
    # ------------------------------------------------------------------
    # Sleek pleated classical shawl sweeping gracefully from left shoulder down the left flank & wrapping hips
    mantle_pts = [
        Vector((-0.155,  0.075, 1.77)),  # Draped softly over left shoulder
        Vector((-0.175, -0.045, 1.72)),  # Left collarbone swag
        Vector((-0.110, -0.145, 1.58)),  # Graceful diagonal fold across torso
        Vector(( 0.045, -0.165, 1.45)),  # Passing softly beneath forearms
        Vector(( 0.175, -0.105, 1.35)),  # Right hip sweep
        Vector(( 0.205,  0.035, 1.28)),  # Around right flank
        Vector(( 0.120,  0.145, 1.24)),  # Across lower back
        Vector((-0.145,  0.120, 1.28)),  # Returning to left hip
        Vector((-0.215, -0.025, 1.20)),  # Cascading pleated tail down left side
        Vector((-0.225, -0.055, 0.96)),
        Vector((-0.205, -0.045, 0.72)),
    ]
    m_fr = compute_parallel_transport_frames(mantle_pts, initial_up=Vector((0, 0, 1)))

    def mantle_prof(t):
        w = 0.046 + 0.018 * math.sin(t * math.pi)
        h = 0.026 + 0.012 * math.cos(t * math.pi * 2.0)
        pts = []
        for k in range(10):
            a = 2.0 * math.pi * k / 10
            r_mod = 1.0 + 0.18 * math.sin(a * 3.0 + t * 5.0)
            pts.append((w * r_mod * math.cos(a), h * r_mod * math.sin(a)))
        return pts

    add_loft_tube(bm, m_fr, mantle_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True, v_scale=3.0)

    # Graceful Classical Right Arm (smoothly rooted into deltoid shoulder, cradling celestial bronze orb!)
    r_arm_pts = [
        Vector((0.185, -0.008, 1.735)),  # Smooth deltoid shoulder root
        Vector((0.232, -0.025, 1.565)),  # Upper arm
        Vector((0.212, -0.088, 1.438)),  # Elbow
        Vector((0.122, -0.178, 1.462)),  # Forearm crossing forward
        Vector((0.032, -0.218, 1.492)),  # Delicate hand cradling orb
    ]
    ra_fr = compute_parallel_transport_frames(r_arm_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, ra_fr,
        lambda t: [(0.048 * (1.0 - 0.44 * t) * math.cos(2 * math.pi * k / 12),
                    0.045 * (1.0 - 0.44 * t) * math.sin(2 * math.pi * k / 12)) for k in range(12)],
        mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True,
    )

    # Graceful Classical Left Arm (smoothly rooted into left shoulder, steadying oracle sphere!)
    l_arm_pts = [
        Vector((-0.185, -0.005, 1.735)),  # Smooth deltoid shoulder root
        Vector((-0.232, -0.018, 1.555)),  # Upper arm
        Vector((-0.222, -0.072, 1.415)),  # Elbow
        Vector((-0.155, -0.168, 1.448)),  # Forearm
        Vector((-0.072, -0.212, 1.482)),  # Left hand resting delicately by orb
    ]
    la_fr = compute_parallel_transport_frames(l_arm_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, la_fr,
        lambda t: [(0.048 * (1.0 - 0.44 * t) * math.cos(2 * math.pi * k / 12),
                    0.045 * (1.0 - 0.44 * t) * math.sin(2 * math.pi * k / 12)) for k in range(12)],
        mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True,
    )

    # Bronze Celestial Oracle Astrolabe Sphere cradled delicately between hands!
    orb_c = Vector((-0.020, -0.242, 1.508))
    orb_prof = [(0.046 * math.sin(math.pi * i / 12), 0.046 * math.cos(math.pi * i / 12)) for i in range(13)]
    add_lathe(bm, orb_prof, segs=16, center=orb_c, mat_idx=2, cap_bottom=False, cap_top=False)
    for r_eul in ((0.45, 0.2, 0.0), (-0.55, 0.9, 0.4)):
        rm = Euler(r_eul, "XYZ").to_matrix()
        ring_p = [orb_c + rm @ Vector((0.066 * math.cos(2 * math.pi * k / 18), 0.066 * math.sin(2 * math.pi * k / 18), 0.0)) for k in range(18)]
        r_fr = compute_parallel_transport_frames(ring_p + [ring_p[0]], initial_up=rm @ Vector((0, 0, 1)))[:-1]
        add_loft_tube(
            bm, r_fr,
            lambda t: [(0.004 * math.cos(2 * math.pi * j / 6), 0.004 * math.sin(2 * math.pi * j / 6)) for j in range(6)],
            mat_idx=2, closed_loop=True, smooth_ring=True,
        )

    # ------------------------------------------------------------------
    # 4. MUSEUM-GRADE SCULPTED GRECO-ROMAN HEAD, FULL WAVY HAIR COIFFURE & BRONZE LAUREL DIADEM
    #    (Seated seamlessly onto the continuous neck at Z = 1.91..2.20m!)
    # ------------------------------------------------------------------
    head_c = Vector((0.0, -0.022, 2.025))
    head_tilt = Euler((math.radians(-6.0), 0.0, math.radians(4.0)), "XYZ").to_matrix()
    n_lat = 26
    n_lon = 32
    head_grid = []
    for li in range(n_lat):
        phi = -math.pi * 0.47 + (li / (n_lat - 1)) * (math.pi * 0.94)
        cp, sp = math.cos(phi), math.sin(phi)
        row = []
        for lo in range(n_lon):
            theta = 2.0 * math.pi * lo / n_lon  # -pi/2 is FACE FRONT (-Y)!
            ct, st = math.cos(theta), math.sin(theta)
            face_front = max(0.0, -st)
            ang_from_front = abs(math.atan2(ct, -st))

            # Full noble classical Greco-Roman cranium & jaw proportions
            rx_h = 0.090
            ry_h = 0.106
            rz_h = 0.130

            # Refined oval jawline narrowing gently toward chin
            if sp < 0.0:
                jaw_t = abs(sp)
                rx_h *= (1.0 - 0.30 * (jaw_t ** 1.45))
                ry_h *= (1.0 - 0.12 * (jaw_t ** 1.35))

            # Refined classical marble facial planes (serene Louvre/Parthenon proportions)
            brow = 0.011 * math.exp(-((phi - 0.24) / 0.12) ** 2) * math.exp(-(ang_from_front / 0.62) ** 2)
            eye_s = -0.013 * math.exp(-((phi - 0.08) / 0.10) ** 2) * math.exp(-((ang_from_front - 0.32) / 0.18) ** 2)
            eyelid = 0.005 * math.exp(-((phi - 0.10) / 0.035) ** 2) * math.exp(-((ang_from_front - 0.32) / 0.13) ** 2)
            nose_env = math.exp(-((phi + 0.01) / 0.19) ** 2) * (0.45 + 0.55 * (1.0 - max(0.0, phi + 0.14) / 0.44))
            nose = 0.022 * nose_env * math.exp(-(ang_from_front / 0.135) ** 2)
            cheeks = 0.011 * math.exp(-((phi + 0.11) / 0.16) ** 2) * math.exp(-((ang_from_front - 0.48) / 0.24) ** 2)
            lips = (
                0.012 * math.exp(-((phi + 0.32) / 0.058) ** 2)
                + 0.011 * math.exp(-((phi + 0.43) / 0.060) ** 2)
                - 0.007 * math.exp(-((phi + 0.375) / 0.026) ** 2)
            ) * math.exp(-(ang_from_front / 0.24) ** 2)
            chin = 0.012 * math.exp(-((phi + 0.65) / 0.14) ** 2) * math.exp(-(ang_from_front / 0.26) ** 2)

            # Lush Sculpted Parted Wavy Greco-Roman Hair Crown framing forehead & temples!
            # Hairline curves gracefully from center part (phi=0.38) down over temples (ang=0.68) & covers ears/back
            hairline_phi = 0.38 - 0.42 * min(1.0, (ang_from_front / 0.72) ** 1.4)
            h_mask = max(0.0, min(1.0, (phi - hairline_phi) / 0.14))
            if ang_from_front > 0.78 and phi > -0.68:
                h_mask = max(h_mask, max(0.0, min(1.0, (ang_from_front - 0.74) / 0.16)) * max(0.0, min(1.0, (phi + 0.70) / 0.22)))
            # Center forehead part groove + lush sculpted flowing wavy hair swells!
            part_dip = -0.008 * math.exp(-(ang_from_front / 0.10) ** 2) * (1.0 if phi > 0.30 else 0.0)
            hair_vol = h_mask * (
                0.024
                + 0.0085 * math.sin(ang_from_front * 12.0 + phi * 3.5)
                + 0.0045 * math.cos(phi * 14.0 - ang_from_front * 6.0)
                + part_dip
            )

            radial_push = (brow + eye_s + eyelid + nose + cheeks + lips + chin) * (1.0 if face_front > 0.05 else 0.0) + hair_vol

            local_p = Vector((
                (rx_h + radial_push * 0.72) * cp * ct,
                (ry_h + radial_push) * cp * st,
                (rz_h + hair_vol * 0.75) * sp,
            ))
            row.append(bm.verts.new(head_c + head_tilt @ local_p))
        head_grid.append(row)

    for li in range(n_lat - 1):
        for lo in range(n_lon):
            lon_n = (lo + 1) % n_lon
            f = bm.faces.new((head_grid[li][lo], head_grid[li][lon_n], head_grid[li + 1][lon_n], head_grid[li + 1][lo]))
            f.material_index = 0
            f.smooth = True
            for l in f.loops:
                l[uv_layer].uv = (lo / n_lon, li / (n_lat - 1))
    v_crown = bm.verts.new(head_c + head_tilt @ Vector((0, 0, 0.152)))
    v_chin = bm.verts.new(head_c + head_tilt @ Vector((0, 0, -0.125)))
    for lo in range(n_lon):
        lon_n = (lo + 1) % n_lon
        ft = bm.faces.new((head_grid[-1][lo], head_grid[-1][lon_n], v_crown))
        ft.material_index = 0
        ft.smooth = True
        for l in ft.loops:
            l[uv_layer].uv = (0.5, 1.0)
        fb = bm.faces.new((head_grid[0][lon_n], head_grid[0][lo], v_chin))
        fb.material_index = 0
        fb.smooth = True
        for l in fb.loops:
            l[uv_layer].uv = (0.5, 0.0)

    # Sculpted Voluminous Greco-Roman Side Hair Rolls sweeping from center part over temples into nape chignon!
    for sx in (-1.0, 1.0):
        wave_pts = [
            head_c + head_tilt @ Vector((sx * 0.018, -0.095,  0.098)),  # Center forehead part
            head_c + head_tilt @ Vector((sx * 0.078, -0.072,  0.074)),  # Sculpted temple wave
            head_c + head_tilt @ Vector((sx * 0.106, -0.015,  0.025)),  # Full wavy roll covering upper ear
            head_c + head_tilt @ Vector((sx * 0.095,  0.055, -0.018)),  # Sweeping behind ear
            head_c + head_tilt @ Vector((sx * 0.042,  0.112, -0.032)),  # Gathering into nape chignon
        ]
        w_fr = compute_parallel_transport_frames(wave_pts, initial_up=Vector((0, 0, 1)))
        add_loft_tube(
            bm, w_fr,
            lambda t: [(0.028 * (0.65 + 0.45 * math.sin(t * math.pi)) * (1.0 + 0.14 * math.sin(k * 2.0)) * math.cos(2 * math.pi * k / 8),
                        0.024 * (0.65 + 0.45 * math.sin(t * math.pi)) * math.sin(2 * math.pi * k / 8)) for k in range(8)],
            mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True,
        )
        # Soft cascading carved marble hair lock tucked gracefully along neck onto upper trapezius!
        lock_pts = [
            head_c + head_tilt @ Vector((sx * 0.056,  0.042, -0.052)),
            Vector((sx * 0.068,  0.010, 1.890)),
            Vector((sx * 0.095, -0.022, 1.815)),
            Vector((sx * 0.118, -0.042, 1.758)),
        ]
        lk_fr = compute_parallel_transport_frames(lock_pts, initial_up=Vector((0, 1, 0)))
        add_loft_tube(
            bm, lk_fr,
            lambda t: [(0.022 * (1.0 - 0.50 * t) * math.cos(2 * math.pi * k / 6),
                        0.016 * (1.0 - 0.50 * t) * math.sin(2 * math.pi * k / 6)) for k in range(6)],
            mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True,
        )

    # Full Twisted Classical Greco-Roman Hair Chignon Bun at the Nape (+Y back of head)
    bun_c = head_c + head_tilt @ Vector((0.0, 0.122, -0.028))
    bun_prof = [(0.068 * math.sin(math.pi * i / 10) * (1.0 + 0.09 * math.sin(i * 3.0)),
                 0.056 * math.cos(math.pi * i / 10)) for i in range(11)]
    add_lathe(bm, bun_prof, segs=16, center=bun_c, mat_idx=0, cap_bottom=False, cap_top=False, rot_euler=(math.radians(24), 0, 0))

    # Sculpted Bronze Laurel Wreath Diadem nested gracefully into the wavy hair crown (Z ~ 2.11..2.19m!)
    diadem_pts = []
    for k in range(20):
        ang = -math.pi * 0.85 + (k / 19.0) * (math.pi * 1.70)
        dx = math.sin(ang) * 0.106
        dy = -math.cos(ang) * 0.118
        dz = 0.076 + 0.032 * math.cos(ang) - 0.022 * abs(math.sin(ang))
        diadem_pts.append(head_c + head_tilt @ Vector((dx, dy, dz)))
    d_fr = compute_parallel_transport_frames(diadem_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm, d_fr,
        lambda t: [(0.007 * math.cos(2 * math.pi * j / 6), 0.007 * math.sin(2 * math.pi * j / 6)) for j in range(6)],
        mat_idx=2, cap_start=True, cap_end=True, smooth_ring=True,
    )
    for k in range(1, 18, 2):
        pt = diadem_pts[k]
        out_dir = (pt - head_c).normalized()
        for leaf_up in (0.65, -0.20):
            tip = pt + out_dir * 0.016 + Vector((0, 0, 0.030 * leaf_up + 0.016))
            add_cylinder_strut(bm, pt, tip, 0.009, 0.002, segs=5, mat_idx=2)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=48.0)
    obj = create_mesh_object("ClassicalOracleStatue", bm, mats)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 9: FPV CINEWHOOP DRONE (0.32m SPAN, 4 PROP CHILD NODES)
#          fpv_cinewhoop_drone.glb
# ==============================================================================
def _build_twisted_3blade_prop_obj(name, loc, cw=True, mat_prop=None, mat_gold=None):
    """
    Build a separate child mesh object for a 3-blade twisted cinewhoop propeller
    with its local origin EXACTLY at the motor shaft center (0, 0, 0) for clean Y-spin!
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # Central machined prop hub & anodized gold locknut spinner cap
    hub_prof = [
        (0.0085, -0.005),
        (0.0092,  0.000),
        (0.0088,  0.005),
        (0.0065,  0.008),
    ]
    add_lathe(bm, hub_prof, segs=10, center=(0, 0, 0), mat_idx=0)
    nut_prof = [
        (0.0056, 0.007),
        (0.0056, 0.011),
        (0.0038, 0.0145),
        (0.0012, 0.016),
    ]
    add_lathe(bm, nut_prof, segs=8, center=(0, 0, 0), mat_idx=1)

    # 3 Twisted, Cambered, Swept Airfoil Cinewhoop Blades (R = 0.008..0.061m!)
    spin_sign = 1.0 if cw else -1.0
    n_span = 7
    for bi in range(3):
        base_ang = bi * (2.0 * math.pi / 3.0)
        ca0, sa0 = math.cos(base_ang), math.sin(base_ang)
        frames = []
        for si in range(n_span):
            u = si / (n_span - 1)
            r = 0.008 + 0.053 * u
            sweep = spin_sign * 0.011 * math.sin(u * math.pi * 0.85)
            rad_dir = Vector((ca0, sa0, 0.0))
            tan_dir = Vector((-sa0, ca0, 0.0))
            pos = rad_dir * r + tan_dir * sweep + Vector((0, 0, 0.001 * math.sin(u * math.pi)))
            pitch = spin_sign * math.radians(34.0 * (1.0 - 0.48 * u))
            chord_ax = (tan_dir * math.cos(pitch) + Vector((0, 0, 1)) * math.sin(pitch)).normalized()
            thick_ax = rad_dir.cross(chord_ax).normalized()
            frames.append((pos, chord_ax, thick_ax, u))

        def airfoil_prof(u):
            chord = 0.0185 * (0.48 + 0.72 * math.sin(max(0.08, u) * math.pi * 0.82)) * (1.0 - 0.24 * (u ** 3))
            thick = 0.0028 * (1.0 - 0.58 * u)
            hc = chord * 0.5
            ht = thick * 0.5
            # Cambered 6-point airfoil loop
            return [
                (-hc,        0.0),
                (-hc * 0.35, ht * 1.25),
                ( hc * 0.45, ht * 0.90),
                ( hc,        0.0),
                ( hc * 0.40, -ht * 0.50),
                (-hc * 0.35, -ht * 0.65),
            ]

        add_loft_tube(bm, frames, airfoil_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=44.0)
    obj = create_mesh_object(name, bm, [mat_prop, mat_gold])
    obj.location = Vector(loc)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return obj


def build_fpv_cinewhoop_drone():
    """
    Detailed carbon-fiber FPV Cinewhoop Drone for Solstice Vault (~5K-7K tris):
      - Overall span: 0.32m (X in [-0.16, +0.16]), flush at Z = 0.0
      - Forward direction: Blender +Y -> glTF -Z (matches solstice-vault/drone.js!)
      - 4 separate child propeller nodes: Prop_FL, Prop_FR, Prop_RL, Prop_RR
      - Beveled 2-plate carbon frame + 8 anodized gold aluminum standoffs
      - 4 aerodynamic rounded prop ducts + 4 brushless motors w/ visible stator windings
      - Tilted front action-cam housing w/ multi-element glass lens, top LiPo pack & strap,
        rear circular-polarized VTX stub antenna & glowing LED status bar
      - Materials: drone_carbon, drone_gold_anodized, drone_duct_matte,
                   drone_prop, drone_lens, drone_led
    """
    mat_carbon = get_or_create_material(
        "drone_carbon",
        base_color=(0.045, 0.048, 0.055, 1.0),
        metallic=0.35,
        roughness=0.28,
        coat_weight=0.65,
        coat_roughness=0.14,
    )
    mat_gold = get_or_create_material(
        "drone_gold_anodized",
        base_color=(0.86, 0.64, 0.22, 1.0),
        metallic=0.95,
        roughness=0.20,
        coat_weight=0.25,
        coat_roughness=0.12,
    )
    mat_duct = get_or_create_material(
        "drone_duct_matte",
        base_color=(0.095, 0.100, 0.112, 1.0),
        metallic=0.06,
        roughness=0.62,
    )
    mat_prop = get_or_create_material(
        "drone_prop",
        base_color=(0.14, 0.16, 0.19, 1.0),
        metallic=0.12,
        roughness=0.26,
        coat_weight=0.45,
        coat_roughness=0.12,
    )
    mat_lens = get_or_create_material(
        "drone_lens",
        base_color=(0.04, 0.12, 0.22, 1.0),
        metallic=0.88,
        roughness=0.04,
        specular=0.95,
        coat_weight=1.0,
        coat_roughness=0.02,
    )
    mat_led = get_or_create_material(
        "drone_led",
        base_color=(0.18, 0.94, 1.0, 1.0),
        metallic=0.05,
        roughness=0.15,
        emission_color=(0.14, 0.90, 1.0, 1.0),
        emission_strength=6.5,
    )
    mats = [mat_carbon, mat_gold, mat_duct, mat_prop, mat_lens, mat_led]
    bm = bmesh.new()

    # Exact 4 motor/duct centers -> X = ±0.088m + outer duct R 0.072m = ±0.160m -> EXACT 0.320m span!
    # Forward = +Y (glTF -Z), Rear = -Y (glTF +Z), Left = -X, Right = +X!
    motor_specs = [
        ("Prop_FL", (-0.088,  0.078, 0.036), True),
        ("Prop_FR", ( 0.088,  0.078, 0.036), False),
        ("Prop_RL", (-0.088, -0.078, 0.036), False),
        ("Prop_RR", ( 0.088, -0.078, 0.036), True),
    ]

    # ------------------------------------------------------------------
    # 1. BEVELED 2-PLATE CARBON FIBER CHASSIS + 8 ANODIZED GOLD STANDOFFS
    # ------------------------------------------------------------------
    # Bottom 4mm chamfered X-brace carbon plate (Z = 0.011..0.0155m)
    bot_plate_pts = [
        (-0.036,  0.098), ( 0.036,  0.098),
        ( 0.044,  0.054), ( 0.082,  0.094), ( 0.104,  0.074), ( 0.056,  0.024),
        ( 0.056, -0.024), ( 0.104, -0.074), ( 0.082, -0.094), ( 0.044, -0.054),
        ( 0.034, -0.096), (-0.034, -0.096),
        (-0.044, -0.054), (-0.082, -0.094), (-0.104, -0.074), (-0.056, -0.024),
        (-0.056,  0.024), (-0.104,  0.074), (-0.082,  0.094), (-0.044,  0.054),
    ]
    add_extruded_polygon(bm, bot_plate_pts, 0.011, 0.0155, mat_idx=0, bevel_w=0.0012, uv_scale=4.0)

    # Top 3mm beveled carbon electronics & battery deck plate (Z = 0.042..0.0455m)
    top_plate_pts = [
        (-0.032,  0.086), ( 0.032,  0.086),
        ( 0.042,  0.032), ( 0.042, -0.036),
        ( 0.032, -0.088), (-0.032, -0.088),
        (-0.042, -0.036), (-0.042,  0.032),
    ]
    add_extruded_polygon(bm, top_plate_pts, 0.042, 0.0455, mat_idx=0, bevel_w=0.0010, uv_scale=4.0)

    # Internal Flight Controller + 4-in-1 ESC Electronics Stack + O3 Air Unit heatsink between plates!
    add_beveled_box(bm, (0.0,  0.005, 0.022), (0.048, 0.048, 0.008), bevel_w=0.0015, mat_idx=2)
    add_beveled_box(bm, (0.0,  0.005, 0.033), (0.046, 0.046, 0.009), bevel_w=0.0015, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.048, 0.029), (0.040, 0.044, 0.016), bevel_w=0.0020, mat_idx=1)

    # 8 Knurled Anodized Gold Aluminum Standoffs connecting bottom & top carbon plates!
    standoffs = [
        (-0.026,  0.076), ( 0.026,  0.076),
        (-0.034,  0.028), ( 0.034,  0.028),
        (-0.034, -0.032), ( 0.034, -0.032),
        (-0.026, -0.078), ( 0.026, -0.078),
    ]
    for sx, sy in standoffs:
        add_lathe(
            bm, [(0.0036, 0.015), (0.0044, 0.020), (0.0044, 0.037), (0.0036, 0.042)],
            segs=6, center=(sx, sy, 0.0), mat_idx=1, cap_bottom=False, cap_top=False,
        )
        add_lathe(bm, [(0.0034, 0.0455), (0.0026, 0.0480)], segs=6, center=(sx, sy, 0.0), mat_idx=1)

    # ------------------------------------------------------------------
    # 2. 4 AERODYNAMIC ROUNDED PROP DUCTS + 4 BRUSHLESS MOTORS (Flush at Z = 0.0!)
    # ------------------------------------------------------------------
    duct_prof = [
        (0.066, 0.000),
        (0.072, 0.006),
        (0.072, 0.042),
        (0.069, 0.050),
        (0.064, 0.049),
        (0.064, 0.024),
        (0.065, 0.006),
        (0.066, 0.000),
    ]
    motor_bell_prof = [
        (0.0115, 0.014),
        (0.0148, 0.018),
        (0.0132, 0.022),
        (0.0148, 0.026),
        (0.0146, 0.034),
        (0.0060, 0.0355),
        (0.0030, 0.039),
    ]

    for _, (mx, my, mz), _ in motor_specs:
        add_lathe(bm, duct_prof, segs=20, center=(mx, my, 0.0), mat_idx=2, cap_bottom=False, cap_top=False)
        add_lathe(
            bm, [(0.0722, 0.024), (0.0732, 0.027), (0.0722, 0.030)],
            segs=20, center=(mx, my, 0.0), mat_idx=1, cap_bottom=False, cap_top=False,
        )
        for k in range(3):
            sa = k * (2.0 * math.pi / 3.0) + math.atan2(-my, -mx)
            p_in = Vector((mx + 0.013 * math.cos(sa), my + 0.013 * math.sin(sa), 0.014))
            p_out = Vector((mx + 0.065 * math.cos(sa), my + 0.065 * math.sin(sa), 0.014))
            add_cylinder_strut(bm, p_in, p_out, 0.0032, 0.0032, segs=5, mat_idx=0, cap_start=False, cap_end=False)
        add_lathe(bm, motor_bell_prof, segs=12, center=(mx, my, 0.0), mat_idx=1)
        add_lathe(
            bm, [(0.0136, 0.0205), (0.0138, 0.0245)],
            segs=12, center=(mx, my, 0.0), mat_idx=0, cap_bottom=False, cap_top=False,
        )

    # ------------------------------------------------------------------
    # 3. TILTED FRONT ACTION-CAM HOUSING + MULTI-ELEMENT GLASS LENS (Facing +Y!)
    # ------------------------------------------------------------------
    cam_c = Vector((0.0, 0.062, 0.068))
    cam_tilt = math.radians(20.0)  # Tilted upward 20 deg looking forward (+Y)!
    cam_rot = (cam_tilt, 0.0, 0.0)
    cm = Matrix.Translation(cam_c) @ Euler(cam_rot, "XYZ").to_matrix().to_4x4()
    cam_fwd = cm.to_3x3() @ Vector((0, 1, 0))
    cam_up = cm.to_3x3() @ Vector((0, 0, 1))

    # Twin CNC Anodized-Gold Aluminum Side Camera Cage Plates bolting to front top deck!
    for sx in (-0.032, 0.032):
        add_beveled_box(bm, (sx, 0.060, 0.056), (0.0045, 0.038, 0.030), bevel_w=0.001, mat_idx=1, rot_euler=(math.radians(12), 0, 0))
    # Rugged beveled action-cam body (GoPro Hero Mini / DJI Action style)
    add_beveled_box(bm, cam_c, (0.056, 0.034, 0.044), bevel_w=0.005, bevel_segs=2, mat_idx=0, rot_euler=cam_rot)
    # Recessed front anodized gold machined lens bezel ring + square outer lens guard!
    lens_base = cam_c + cam_fwd * 0.018 + cam_up * 0.002 + Vector((0.009, 0.0, 0.0))
    add_beveled_box(bm, lens_base, (0.030, 0.012, 0.030), bevel_w=0.004, mat_idx=1, rot_euler=cam_rot)
    # Multi-element circular optical glass lens barrel + curved front optical glass dome (drone_lens)!
    lens_rot = (cam_tilt - math.pi * 0.5, 0.0, 0.0)
    lens_prof = [
        (0.0125, 0.000),
        (0.0132, 0.008),  # Outer anodized barrel
        (0.0110, 0.010),
        (0.0095, 0.007),
    ]
    add_lathe(bm, lens_prof, segs=20, center=lens_base + cam_fwd * 0.002, mat_idx=0, rot_euler=lens_rot)
    glass_prof = [
        (0.0102, 0.007),
        (0.0082, 0.0105),
        (0.0045, 0.0122),
        (0.0005, 0.0128),  # Curved multi-coated glass dome!
    ]
    add_lathe(bm, glass_prof, segs=18, center=lens_base + cam_fwd * 0.002, mat_idx=4, cap_bottom=False, cap_top=True, rot_euler=lens_rot)
    # Mini front status LED dot on action cam corner
    add_beveled_box(bm, cam_c + cam_fwd * 0.018 + Vector((-0.016, 0.0, 0.012)), (0.006, 0.003, 0.004), bevel_w=0.0005, mat_idx=5, rot_euler=cam_rot)

    # ------------------------------------------------------------------
    # 4. TOP LiPo BATTERY PACK, ANTI-SLIP PAD & CINCH STRAP
    # ------------------------------------------------------------------
    # Anti-slip foam pad + 4S/6S LiPo hardcase pack centered behind action-cam (Y = -0.026, Z = 0.062)
    add_beveled_box(bm, (0.0, -0.026, 0.047), (0.044, 0.072, 0.003), bevel_w=0.0006, mat_idx=2)
    add_beveled_box(bm, (0.0, -0.026, 0.064), (0.040, 0.074, 0.030), bevel_w=0.0045, bevel_segs=2, mat_idx=2)
    # Woven battery strap wrapping tightly around LiPo pack + anodized gold cinch buckle!
    add_beveled_box(bm, (0.0, -0.024, 0.063), (0.044, 0.016, 0.034), bevel_w=0.0020, mat_idx=0)
    add_beveled_box(bm, (0.022, -0.024, 0.074), (0.006, 0.018, 0.012), bevel_w=0.0015, mat_idx=1)
    # Yellow/Gold XT60 power plug stub emerging from battery rear
    add_beveled_box(bm, (-0.012, -0.068, 0.056), (0.012, 0.014, 0.009), bevel_w=0.0015, mat_idx=1)

    # ------------------------------------------------------------------
    # 5. REAR VTX STUB ANTENNA & GLOWING LED STATUS BAR (At -Y Rear!)
    # ------------------------------------------------------------------
    # Angled rear TPU antenna mount + brass/gold SMA nut + circular-polarized lollipop VTX antenna!
    ant_base = Vector((0.016, -0.084, 0.044))
    ant_mid = Vector((0.024, -0.104, 0.076))
    ant_tip = Vector((0.028, -0.114, 0.094))
    add_cylinder_strut(bm, ant_base, ant_base + Vector((0.003, -0.008, 0.012)), 0.006, 0.0055, segs=8, mat_idx=1)
    add_cylinder_strut(bm, ant_base + Vector((0.003, -0.008, 0.012)), ant_mid, 0.0032, 0.0032, segs=8, mat_idx=0)
    # Ribbed lollipop VTX antenna dome
    add_lathe(
        bm, [(0.004, -0.010), (0.0095, -0.005), (0.0105, 0.004), (0.0085, 0.011), (0.003, 0.014)],
        segs=14, center=ant_tip, mat_idx=0, rot_euler=(math.radians(-30), math.radians(12), 0),
    )
    add_lathe(
        bm, [(0.0106, -0.001), (0.0110, 0.002), (0.0106, 0.005)],
        segs=14, center=ant_tip, mat_idx=1, cap_bottom=False, cap_top=False, rot_euler=(math.radians(-30), math.radians(12), 0),
    )

    # Bright Rear LED Status Light Bar housed in beveled rear bumper strip (Y = -0.096, Z = 0.028)
    add_beveled_box(bm, (0.0, -0.092, 0.028), (0.056, 0.012, 0.014), bevel_w=0.0025, mat_idx=0)
    add_beveled_box(bm, (0.0, -0.098, 0.028), (0.048, 0.005, 0.008), bevel_w=0.0012, mat_idx=5)
    # Subtle front nose twin navigation LED pips
    for sx in (-0.022, 0.022):
        add_beveled_box(bm, (sx, 0.098, 0.014), (0.009, 0.004, 0.004), bevel_w=0.0008, mat_idx=5)

    # Finalize Drone Body root mesh
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=42.0)
    body_obj = create_mesh_object("FPVCinewhoopDrone", bm, mats)
    apply_weighted_normals(body_obj, keep_sharp=True, weight=50)

    # ------------------------------------------------------------------
    # 6. 4 SEPARATE PROPELLER CHILD NODES (Prop_FL, Prop_FR, Prop_RL, Prop_RR)
    # ------------------------------------------------------------------
    objs = [body_obj]
    for prop_name, loc, cw in motor_specs:
        prop_obj = _build_twisted_3blade_prop_obj(prop_name, loc, cw=cw, mat_prop=mat_prop, mat_gold=mat_gold)
        prop_obj.parent = body_obj
        objs.append(prop_obj)

    return objs


# ==============================================================================
# STUDIO CONTACT SHEET RENDERER (1800x1000 CYCLES 32SPP + OIDN)
# ==============================================================================
_FONT_5X7 = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    "J": ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    "Z": ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
    "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    ",": ["00000", "00000", "00000", "00000", "00100", "00100", "01000"],
    ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
    "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
    "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
    "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
    ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def draw_text(img_rgba, text, x0, y0, scale=2, color=(0.96, 0.96, 0.98, 1.0)):
    H, W, _ = img_rgba.shape
    cx = x0
    for ch in text.upper():
        glyph = _FONT_5X7.get(ch, _FONT_5X7[" "])
        for row_i, row in enumerate(glyph):
            for col_i, bit in enumerate(row):
                if bit == "1":
                    py = y0 + row_i * scale
                    px = cx + col_i * scale
                    if 0 <= py < H - scale and 0 <= px < W - scale:
                        img_rgba[py : py + scale, px : px + scale] = color
        cx += 6 * scale


def setup_studio_render(tile_w=450, tile_h=500, samples=32, scale_hint=2.0):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 6

    scene.render.resolution_x = tile_w
    scene.render.resolution_y = tile_h
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.25

    # Studio Museum Cyclorama Sky World (rich slate-blue studio dome so lacquer & metals gleam!)
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.92
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.055, 0.064, 0.088, 1.0)
    ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[1].color = (0.20, 0.23, 0.30, 1.0)
    e2 = ramp.color_ramp.elements.new(0.24)
    e2.color = (0.14, 0.15, 0.20, 1.0)
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Studio Matte Floor Disc
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=max(12.0, scale_hint * 12.0), fill_type="NGON", location=(0, 0, -0.002))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    f_mat = get_or_create_material("studio_floor", base_color=(0.115, 0.125, 0.150, 1.0), roughness=0.72, specular=0.32)
    floor.data.materials.append(f_mat)

    # 3-Point Studio Lighting + Overhead Softbox Reflection Card (makes ebony lacquer & brass pop!)
    def add_sun(name, rot_deg, energy, color, angle_deg=4.0):
        ldata = bpy.data.lights.new(name, type="SUN")
        ldata.energy = energy
        ldata.color = color
        ldata.angle = math.radians(angle_deg)
        lobj = bpy.data.objects.new(name, ldata)
        lobj.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
        scene.collection.objects.link(lobj)
        return lobj

    add_sun("KeySun", (48, 16, -34), 3.4, (1.0, 0.94, 0.86), angle_deg=4.0)
    add_sun("FillSun", (42, -20, 128), 1.45, (0.68, 0.82, 1.0), angle_deg=15.0)
    add_sun("RimSun", (66, 8, 166), 2.1, (1.0, 0.78, 0.52), angle_deg=6.0)

    # Scaled overhead studio softbox area lamp so dark glossy assets catch crisp specular rim reflections
    area_data = bpy.data.lights.new("Softbox", type="AREA")
    area_data.shape = "RECTANGLE"
    area_data.size = scale_hint * 2.2
    area_data.size_y = scale_hint * 1.4
    area_data.energy = 28.0 * (scale_hint ** 2)
    area_data.color = (0.94, 0.96, 1.0)
    area_obj = bpy.data.objects.new("Softbox", area_data)
    area_obj.location = Vector((-scale_hint * 0.9, -scale_hint * 1.2, scale_hint * 2.4))
    direction = Vector((0, 0, scale_hint * 0.4)) - area_obj.location
    area_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(area_obj)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 42.0
    cam_data.clip_start = 0.01
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def point_camera(cam_obj, cam_pos, target, lens=42.0):
    cam_obj.data.lens = lens
    cam_obj.location = Vector(cam_pos)
    direction = Vector(target) - Vector(cam_pos)
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def render_tile_rgba(tmp_path, tile_w, tile_h):
    bpy.context.scene.render.filepath = tmp_path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(tmp_path)
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((tile_h, tile_w, 4))
    bpy.data.images.remove(img)
    return np.flipud(arr).copy()


def render_contact_sheet(asset_reports):
    """
    Render crisp 1800x1000 Cycles 32spp+OIDN studio contact sheet:
      - Row 1 (Y: 0..500):   4 tiles x (450x500) = 1800x500 (Piano, Arch Window, Candelabra, DJ Booth)
      - Row 2 (Y: 500..1000): 5 tiles x (360x500) = 1800x500 (Truss Tower, Column, Broken Col, Statue, Drone)
    """
    tmp_tile = "/tmp/classics_studio_tile.png"
    tri_lookup = {r["file"]: r["tris"] for r in asset_reports}
    canvas = np.zeros((1000, 1800, 4), dtype=np.float32)
    canvas[:, :, 3] = 1.0

    # (filename, title, x0, y0, w, h, cam_pos, target, lens, scale_hint)
    tile_specs = [
        # Row 1: 4 x (450 x 500)
        ("concert_grand_piano.glb",        "1. CONCERT GRAND PIANO",     0,   0, 450, 500, ( 2.55, -2.50, 2.20), (-0.08,  0.14, 0.90), 40.0, 2.2),
        ("conservatory_arch_window.glb",   "2. ARCH CONSERVATORY WIN", 450,   0, 450, 500, ( 1.65, -6.70, 2.85), ( 0.00,  0.00, 2.55), 38.0, 4.0),
        ("ornate_candelabra.glb",          "3. ORNATE CANDELABRA",     900,   0, 450, 500, ( 0.70, -1.10, 0.56), ( 0.00,  0.00, 0.39), 44.0, 0.8),
        ("kronos_dj_booth.glb",            "4. KRONOS DJ BOOTH",      1350,   0, 450, 500, ( 2.75, -3.55, 2.50), ( 0.00,  0.04, 0.78), 36.0, 3.0),
        # Row 2: 5 x (360 x 500)
        ("kronos_truss_speaker_tower.glb", "5. KRONOS TRUSS TOWER",      0, 500, 360, 500, ( 3.45, -8.80, 4.15), ( 0.00, -0.10, 3.70), 36.0, 5.5),
        ("corinthian_column_ruin.glb",     "6. CORINTHIAN COLUMN",     360, 500, 360, 500, ( 2.20, -7.80, 3.75), ( 0.00,  0.00, 3.35), 36.0, 5.0),
        ("corinthian_column_broken.glb",   "7. BROKEN COLUMN RUIN",    720, 500, 360, 500, ( 1.65, -4.15, 2.55), ( 0.00,  0.00, 1.78), 38.0, 3.0),
        ("classical_bust_statue.glb",      "8. MARBLE ORACLE STATUE", 1080, 500, 360, 500, ( 0.86, -2.65, 1.56), ( 0.00, -0.02, 1.14), 44.0, 2.0),
        ("fpv_cinewhoop_drone.glb",        "9. FPV CINEWHOOP DRONE",  1440, 500, 360, 500, ( 0.36,  0.42, 0.31), ( 0.00,  0.00, 0.045), 42.0, 0.4),
    ]

    for fname, title, x0, y0, tw, th, cam_pos, target, lens, shint in tile_specs:
        clear_scene()
        cam_obj = setup_studio_render(tile_w=tw, tile_h=th, samples=32, scale_hint=shint)
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_MODELS_DIR, fname))

        point_camera(cam_obj, cam_pos, target, lens=lens)
        tile_arr = render_tile_rgba(tmp_tile, tile_w=tw, tile_h=th)

        # Dark studio caption ribbon at bottom of tile
        tile_arr[th - 46 : th, :, :3] *= 0.24
        tile_arr[th - 47 : th - 46, :, :3] = (0.86, 0.64, 0.28)
        scale_t = 2 if tw >= 440 else 1
        draw_text(tile_arr, title, 10, th - 36, scale=scale_t, color=(0.98, 0.96, 0.92, 1.0))
        sub_caption = f"{tri_lookup[fname]:,} TRIS"
        draw_text(tile_arr, sub_caption, 10, th - 16, scale=1, color=(0.95, 0.74, 0.36, 1.0))

        # Crisp thin grid border
        tile_arr[0:2, :, :3] = (0.20, 0.22, 0.30)
        tile_arr[:, 0:2, :3] = (0.20, 0.22, 0.30)

        canvas[y0 : y0 + th, x0 : x0 + tw] = tile_arr

    out_img = bpy.data.images.new("ClassicsContactSheet", width=1800, height=1000, alpha=True)
    out_img.pixels.foreach_set(np.flipud(canvas).ravel())
    out_img.filepath_raw = SHEET_PATH
    out_img.file_format = "PNG"
    out_img.save()
    print(f"\n[CONTACT SHEET SAVED] {SHEET_PATH} (1800x1000)")


# ==============================================================================
# MAIN PIPELINE EXECUTION
# ==============================================================================
def main():
    builders = [
        ("concert_grand_piano.glb",        build_concert_grand_piano),
        ("conservatory_arch_window.glb",   build_conservatory_arch_window),
        ("ornate_candelabra.glb",          build_ornate_candelabra),
        ("kronos_dj_booth.glb",            build_kronos_dj_booth),
        ("kronos_truss_speaker_tower.glb", build_kronos_truss_speaker_tower),
        ("corinthian_column_ruin.glb",     build_corinthian_column_ruin),
        ("corinthian_column_broken.glb",   build_corinthian_column_broken),
        ("classical_bust_statue.glb",      build_classical_bust_statue),
        ("fpv_cinewhoop_drone.glb",        build_fpv_cinewhoop_drone),
    ]

    reports = []
    for filename, builder_fn in builders:
        clear_scene()
        objs = builder_fn()
        out_path = os.path.join(OUT_MODELS_DIR, filename)
        export_glb(objs, out_path)
        info = inspect_glb(out_path)
        reports.append(info)
        print(
            f"[EXPORTED] {info['file']:30s} | tris={info['tris']:5d} | "
            f"size={info['bytes']/1024:6.1f}KB | uv={info['has_uv']} | "
            f"min={info['bbox_min']} max={info['bbox_max']} | "
            f"mats={info['materials']} | nodes={info['nodes']}"
        )

    # Strict verification of the 4 separate propeller child nodes on fpv_cinewhoop_drone.glb!
    drone_rep = next(r for r in reports if r["file"] == "fpv_cinewhoop_drone.glb")
    d_nodes = drone_rep["gltf"].get("nodes", [])
    for req_prop in ("Prop_FL", "Prop_FR", "Prop_RL", "Prop_RR"):
        nd = next((n for n in d_nodes if n.get("name") == req_prop), None)
        if nd is None:
            raise RuntimeError(f"fpv_cinewhoop_drone.glb missing required child node '{req_prop}'!")
        print(f"[VERIFIED {req_prop}] translation={nd.get('translation')} rotation={nd.get('rotation')}")

    # Render mandatory 1800x1000 Cycles 32spp+OIDN studio contact sheet!
    render_contact_sheet(reports)

    clean_reports = [{k: v for k, v in r.items() if k != "gltf"} for r in reports]
    print("\n=== ASSET_SUMMARY_JSON ===")
    print(json.dumps(clean_reports, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
